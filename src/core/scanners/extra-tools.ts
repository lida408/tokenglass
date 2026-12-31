/**
 * Best-effort graceful local scanners for Windsurf, Antigravity, and Aider.
 * Strictly reads numeric token usage metadata, timestamps, and model names.
 */

import fsp from 'node:fs/promises';
import { recoverAntigravity } from './antigravity-db.js';
import path from 'node:path';
import type { TokenEvent, ToolId } from '../../types/report.js';
import { estimateCost, resolveModelPricing } from '../pricing.js';
import type { ScannerContext, ScannerResult, ToolScanner } from './types.js';
import {
  extractProjectName,
  hashProject,
  mapWithConcurrency,
  pathExists,
  readJsonFileSafe,
  redactHomePath,
  safeNumber,
  safeParseTimestamp,
  streamJsonl,
  walkFiles,
} from './utils.js';

function extractGenericUsageRecord(
  rec: Record<string, unknown>,
  tool: ToolId,
  fallbackSession: string,
  fallbackProject: string,
): TokenEvent | null {
  const msg =
    rec.message && typeof rec.message === 'object'
      ? (rec.message as Record<string, unknown>)
      : null;
  const usage =
    (rec.usage && typeof rec.usage === 'object'
      ? (rec.usage as Record<string, unknown>)
      : null) ??
    (msg?.usage && typeof msg.usage === 'object'
      ? (msg.usage as Record<string, unknown>)
      : null) ??
    (rec.usageMetadata && typeof rec.usageMetadata === 'object'
      ? (rec.usageMetadata as Record<string, unknown>)
      : null) ??
    (msg?.usageMetadata && typeof msg.usageMetadata === 'object'
      ? (msg.usageMetadata as Record<string, unknown>)
      : null) ??
    rec;

  const rawDetails = usage.prompt_tokens_details ?? usage.input_tokens_details;
  const promptDetails = rawDetails && typeof rawDetails === 'object' ? rawDetails as Record<string, unknown> : null;

  const rawInput = safeNumber(
    usage.input_tokens ??
      usage.inputTokens ??
      usage.prompt_tokens ??
      usage.promptTokens ??
      usage.promptTokenCount,
  );
  const outputTokens = safeNumber(
    usage.output_tokens ??
      usage.outputTokens ??
      usage.completion_tokens ??
      usage.completionTokens ??
      usage.candidatesTokenCount,
  );
  const cacheReadTokens = safeNumber(
    usage.cache_read_input_tokens ??
      usage.cacheReadTokens ??
      usage.cached_tokens ??
      usage.cached_input_tokens ??
      usage.cachedContentTokenCount ??
      promptDetails?.cached_tokens,
  );
  const cacheWriteTokens = safeNumber(
    usage.cache_creation_input_tokens ?? usage.cacheWriteTokens ?? usage.cache_write_tokens,
  );

  if (rawInput + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) return null;

  const timestamp = safeParseTimestamp(
    rec.timestamp ??
      rec.created_at ??
      rec.createdAt ??
      rec.time ??
      rec.ts ??
      msg?.timestamp ??
      msg?.created_at ??
      msg?.createdAt,
  );
  if (!timestamp) return null;

  const rawModel =
    (typeof rec.model === 'string' && rec.model) ||
    (typeof rec.modelName === 'string' && rec.modelName) ||
    (typeof rec.model_name === 'string' && rec.model_name) ||
    (typeof msg?.model === 'string' && msg.model) ||
    (typeof msg?.modelName === 'string' && msg.modelName) ||
    (typeof msg?.model_name === 'string' && msg.model_name) ||
    'unknown';
  if (rawModel === 'unknown' && rawInput === 0 && outputTokens === 0) return null;

  // Avoid over-subtracting if provider logs uncached input separately, while matching
  // OpenAI (prompt_tokens/promptTokens) and Gemini (promptTokenCount) where prompt includes cached tokens
  const promptIncludesCache =
    usage.prompt_tokens !== undefined ||
    usage.promptTokens !== undefined ||
    usage.promptTokenCount !== undefined ||
    usage.cached_input_tokens !== undefined || promptDetails?.cached_tokens !== undefined;
  const inputTokens =
    promptIncludesCache && rawInput >= cacheReadTokens
      ? Math.max(0, rawInput - cacheReadTokens)
      : rawInput;

  const pricing = resolveModelPricing(rawModel);
  const reportedCost = safeNumber(rec.cost ?? rec.costUsd ?? rec.cost_usd ?? rec.total_cost);
  const est = estimateCost(pricing.model, {
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
  });

  const rawProject =
    (typeof rec.cwd === 'string' && rec.cwd) ||
    (typeof rec.project === 'string' && rec.project) ||
    fallbackProject;

  return {
    timestamp,
    provider: pricing.provider,
    model: pricing.model,
    rawModel,
    tool,
    projectHash: hashProject(rawProject),
    projectName: extractProjectName(rawProject),
    sessionId:
      (typeof rec.sessionId === 'string' && rec.sessionId) ||
      (typeof rec.session_id === 'string' && rec.session_id) ||
      fallbackSession,
    requestId:
      (typeof rec.requestId === 'string' && rec.requestId) ||
      (typeof rec.id === 'string' && rec.id) ||
      undefined,
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    costUsd: reportedCost > 0 ? reportedCost : est.costUsd,
  };
}

async function scanGenericUsageDir(
  tool: ToolId,
  label: string,
  roots: string[],
  homeDir: string,
  fileMatcher: (name: string) => boolean,
): Promise<ScannerResult> {
  const pathsChecked = roots.map((p) => redactHomePath(p, homeDir));
  const existingRoots: string[] = [];
  for (const r of roots) {
    if (await pathExists(r)) existingRoots.push(r);
  }

  if (existingRoots.length === 0) {
    return {
      status: {
        tool,
        label,
        found: false,
        eventsCount: 0,
        filesScanned: 0,
        pathsChecked,
      },
      events: [],
    };
  }

  const files: string[] = [];
  for (const root of existingRoots) {
    const found = await walkFiles(root, fileMatcher, {
      maxDepth: 4,
      maxFiles: Infinity,
      maxFileSizeBytes: Infinity,
    });
    for (const f of found) files.push(f);
  }

  const events: TokenEvent[] = [];
  for (const filePath of files) {
    const session = path.basename(filePath, path.extname(filePath));
    const fallbackProject = `${tool}-workspace`;

    if (filePath.endsWith('.jsonl')) {
      await streamJsonl(filePath, (rec) => {
        const ev = extractGenericUsageRecord(rec, tool, session, fallbackProject);
        if (ev) events.push(ev);
      });
    } else if (filePath.endsWith('.json')) {
      const parsed = await readJsonFileSafe(filePath);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object') {
            const ev = extractGenericUsageRecord(
              item as Record<string, unknown>,
              tool,
              session,
              fallbackProject,
            );
            if (ev) events.push(ev);
          }
        }
      } else if (parsed && typeof parsed === 'object') {
        const ev = extractGenericUsageRecord(
          parsed as Record<string, unknown>,
          tool,
          session,
          fallbackProject,
        );
        if (ev) events.push(ev);
      }
    }
  }

  return {
    status: {
      tool,
      label,
      found: existingRoots.length > 0 && (files.length > 0 || events.length > 0),
      eventsCount: events.length,
      filesScanned: files.length,
      pathsChecked,
    },
    events,
  };
}

export const windsurfScanner: ToolScanner = {
  id: 'windsurf',
  label: 'Windsurf',
  async scan(ctx: ScannerContext): Promise<ScannerResult> {
    const roots = ctx.customPaths?.['windsurf'] ?? [
      path.join(ctx.homeDir, '.codeium', 'windsurf'),
    ];
    return scanGenericUsageDir(
      'windsurf',
      'Windsurf',
      roots,
      ctx.homeDir,
      (name) =>
        (name.endsWith('.jsonl') || name.endsWith('.json')) &&
        /(usage|token|metric|telemetry|cascade|session)/i.test(name),
    );
  },
};

export const antigravityScanner: ToolScanner = {
  id: 'antigravity',
  label: 'Antigravity',
  async scan(ctx: ScannerContext): Promise<ScannerResult> {
    const hasCustom = Boolean(ctx.customPaths?.['antigravity']?.length);
    const usageRoots = ctx.customPaths?.['antigravity'] ?? [
      path.join(ctx.homeDir, '.gemini', 'antigravity', 'usage'),
      path.join(ctx.homeDir, '.gemini', 'antigravity', 'metrics'),
    ];
    const agRoots = ['antigravity','antigravity-cli'].map(name=>path.join(ctx.homeDir,'.gemini',name));

    const res = await scanGenericUsageDir(
      'antigravity',
      'Antigravity',
      usageRoots,
      ctx.homeDir,
      (name) => (name.endsWith('.jsonl') || name.endsWith('.json')) && !/^transcript(?:_full)?\.jsonl$/.test(name),
    );

    // Strictly read-only metadata scan of plain-text Antigravity transcript.jsonl files
    // (extracts ONLY timestamp, model, and numeric token counters — NEVER reads content/thinking/tool_calls)
    const transcriptFiles: string[] = [];
    if (hasCustom) {
      for (const root of usageRoots) {
        const found = await walkFiles(root, (name) => name === 'transcript.jsonl', {
          maxDepth: 5,
          maxFiles: Infinity,
        });
        for (const f of found) transcriptFiles.push(f);
      }
    } else for (const root of agRoots) {
      const brainRoot=path.join(root,'brain');
      res.status.pathsChecked.push(redactHomePath(brainRoot, ctx.homeDir));
      if (await pathExists(brainRoot)) {
        try {
          const entries = await fsp.readdir(brainRoot, { withFileTypes: true });
          for (const entry of entries) {
            if (!entry.isDirectory()) continue;
            const tp = path.join(
              brainRoot,
              entry.name,
              '.system_generated',
              'logs',
              'transcript.jsonl',
            );
            if (await pathExists(tp)) {
              transcriptFiles.push(tp);
            } else if(await pathExists(path.join(path.dirname(tp),'transcript_full.jsonl'))) {
              transcriptFiles.push(path.join(path.dirname(tp),'transcript_full.jsonl'));
            }
          }
        } catch {
          // Ignore unreadable brain directory cleanly
        }
      }
    }

    if (transcriptFiles.length > 0) {
      const seenFiles = new Set<string>();
      const uniqueTranscripts = transcriptFiles.filter((f) => {
        if (seenFiles.has(f)) return false;
        seenFiles.add(f);
        return true;
      });

      await mapWithConcurrency(uniqueTranscripts, 8, async (filePath) => {
        // Conversation UUID directory name (anonymous ID, never leaks raw project paths)
        const convDir = path.basename(path.dirname(path.dirname(path.dirname(filePath))));
        const sessionId = convDir || 'antigravity-session';

        await streamJsonl(
          filePath,
          (rec, lineNo) => {
            const inputTokens = safeNumber(rec.input_tokens ?? rec.inputTokens);
            const outputTokens = safeNumber(rec.output_tokens ?? rec.outputTokens);
            const cacheReadTokens = safeNumber(
              rec.cache_read_tokens ?? rec.cache_read_input_tokens ?? rec.cacheReadTokens,
            );
            const cacheWriteTokens = safeNumber(
              rec.cache_creation_tokens ?? rec.cache_creation_input_tokens ?? rec.cacheWriteTokens,
            );

            if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) return;

            const timestamp = safeParseTimestamp(
              rec.created_at ?? rec.timestamp ?? rec.createdAt,
            );
            if (!timestamp) return;

            const explicitModel =
              typeof rec.model === 'string' && rec.model.trim()
                ? rec.model.trim()
                : undefined;
            const pricing = resolveModelPricing(explicitModel ?? 'gemini-4-neon');
            const est = estimateCost(pricing.model, {
              inputTokens,
              outputTokens,
              cacheReadTokens,
              cacheWriteTokens,
            });

            const stepIdx =
              typeof rec.step_index === 'number' || typeof rec.step_index === 'string'
                ? String(rec.step_index)
                : String(lineNo);

            res.events.push({
              timestamp,
              provider: pricing.provider,
              model: pricing.model,
              rawModel: explicitModel,
              tool: 'antigravity',
              projectHash: hashProject('antigravity-workspace'),
              projectName: 'antigravity-workspace',
              sessionId,
              requestId: `${sessionId}:step-${stepIdx}`,
              inputTokens,
              outputTokens,
              cacheReadTokens,
              cacheWriteTokens,
              costUsd: est.costUsd,
            });
          },
          (line) =>
            line.includes('"input_tokens"') ||
            line.includes('"inputTokens"') ||
            line.includes('"output_tokens"') ||
            line.includes('"outputTokens"'),
        );
      });

      res.status.found = true;
      res.status.filesScanned += uniqueTranscripts.length;
      res.status.eventsCount = res.events.length;
    }

    await recoverAntigravity(ctx,hasCustom ? usageRoots.map(p=>path.join(p,'conversations')) :
      agRoots.map(p=>path.join(p,'conversations')),res);
    return res;
  },
};

export const aiderScanner: ToolScanner = {
  id: 'aider',
  label: 'Aider',
  async scan(ctx: ScannerContext): Promise<ScannerResult> {
    const roots = ctx.customPaths?.['aider'] ?? [
      path.join(ctx.homeDir, '.aider'),
    ];
    const res = await scanGenericUsageDir(
      'aider',
      'Aider',
      roots,
      ctx.homeDir,
      (name) => name.endsWith('.jsonl') || name.endsWith('.json'),
    );

    // Also check standalone ~/.aider.analytics.jsonl if present
    const standalone = path.join(ctx.homeDir, '.aider.analytics.jsonl');
    if (!ctx.customPaths?.['aider'] && (await pathExists(standalone))) {
      res.status.pathsChecked.push('~/.aider.analytics.jsonl');
      res.status.filesScanned += 1;
      res.status.found = true;
      await streamJsonl(standalone, (rec) => {
        const ev = extractGenericUsageRecord(rec, 'aider', 'aider-session', 'aider-workspace');
        if (ev) res.events.push(ev);
      });
      res.status.eventsCount = res.events.length;
    }

    return res;
  },
};

export const qwenCodeScanner: ToolScanner = {
  id: 'qwen-code',
  label: 'Qwen Code',
  async scan(ctx: ScannerContext): Promise<ScannerResult> {
    const roots = ctx.customPaths?.['qwen-code'] ?? [
      path.join(ctx.homeDir, '.qwen', 'tmp'),
      path.join(ctx.homeDir, '.qwen', 'projects'),
      path.join(ctx.homeDir, '.qwen', 'sessions'),
    ];
    return scanGenericUsageDir(
      'qwen-code',
      'Qwen Code',
      roots,
      ctx.homeDir,
      (name) => name.endsWith('.jsonl') || name.endsWith('.json'),
    );
  },
};

export const kimiCliScanner: ToolScanner = {
  id: 'kimi-cli',
  label: 'Kimi CLI',
  async scan(ctx: ScannerContext): Promise<ScannerResult> {
    const roots = ctx.customPaths?.['kimi-cli'] ?? [
      path.join(ctx.homeDir, '.kimi', 'sessions'),
      path.join(ctx.homeDir, '.kimi', 'logs'),
    ];
    return scanGenericUsageDir(
      'kimi-cli',
      'Kimi CLI',
      roots,
      ctx.homeDir,
      (name) => name.endsWith('.jsonl') || name.endsWith('.json'),
    );
  },
};

export const traeScanner: ToolScanner = {
  id: 'trae',
  label: 'Trae',
  async scan(ctx: ScannerContext): Promise<ScannerResult> {
    const defaultRoots =
      ctx.platform === 'darwin'
        ? [
            path.join(ctx.homeDir, 'Library', 'Application Support', 'Trae', 'User', 'globalStorage'),
            path.join(ctx.homeDir, 'Library', 'Application Support', 'Trae CN', 'User', 'globalStorage'),
          ]
        : ctx.platform === 'win32'
          ? [
              path.join(process.env.APPDATA || path.join(ctx.homeDir, 'AppData', 'Roaming'), 'Trae', 'User', 'globalStorage'),
              path.join(process.env.APPDATA || path.join(ctx.homeDir, 'AppData', 'Roaming'), 'Trae CN', 'User', 'globalStorage'),
            ]
          : [
              path.join(ctx.homeDir, '.config', 'Trae', 'User', 'globalStorage'),
              path.join(ctx.homeDir, '.config', 'Trae CN', 'User', 'globalStorage'),
            ];
    const roots = ctx.customPaths?.['trae'] ?? defaultRoots;
    return scanGenericUsageDir(
      'trae',
      'Trae',
      roots,
      ctx.homeDir,
      (name) =>
        (name.endsWith('.jsonl') || name.endsWith('.json')) &&
        /(usage|token|metric|session|history)/i.test(name),
    );
  },
};
