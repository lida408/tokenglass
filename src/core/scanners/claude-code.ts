/**
 * Local scanner for Claude Code (~/.claude/projects/**\/*.jsonl).
 * Reads ONLY timestamp, model, requestId/message.id, sessionId, cwd basename, and usage counts.
 */

import path from 'node:path';
import type { TokenEvent } from '../../types/report.js';
import { estimateCost, resolveModelPricing } from '../pricing.js';
import type { ScannerContext, ScannerResult, ToolScanner } from './types.js';
import {
  extractProjectName,
  hashProject,
  mapWithConcurrency,
  pathExists,
  redactHomePath,
  safeNumber,
  safeParseTimestamp,
  streamJsonl,
  walkFiles,
} from './utils.js';

export const claudeCodeScanner: ToolScanner = {
  id: 'claude-code',
  label: 'Claude Code',

  async scan(ctx: ScannerContext): Promise<ScannerResult> {
    const candidateRoots = ctx.customPaths?.['claude-code'] ?? [
      path.join(ctx.homeDir, '.claude', 'projects'),
      path.join(ctx.homeDir, '.claude-magpie-desktop', 'projects'),
      path.join(ctx.homeDir, '.config', 'claude', 'projects'),
    ];

    const existingRoots: string[] = [];
    for (const root of candidateRoots) {
      if (await pathExists(root)) existingRoots.push(root);
    }

    const pathsChecked = candidateRoots.map((p) => redactHomePath(p, ctx.homeDir));

    if (existingRoots.length === 0) {
      return {
        status: {
          tool: 'claude-code',
          label: 'Claude Code',
          found: false,
          eventsCount: 0,
          filesScanned: 0,
          pathsChecked,
        },
        events: [],
      };
    }

    const fileSet = new Set<string>();
    for (const root of existingRoots) {
      const found = await walkFiles(root, (name) => name.endsWith('.jsonl'), {
        maxDepth: 6,
        maxFiles: Infinity,
        maxFileSizeBytes: Infinity, // streaming JSONL safely handles >64MB heavy sessions
      });
      for (const f of found) fileSet.add(path.resolve(f));
    }
    const files = Array.from(fileSet);

    const events: TokenEvent[] = [];
    let unreadableFiles = 0;
    let malformedRows = 0;
    let cacheHits = 0;

    await mapWithConcurrency(files, 8, async (filePath) => {
      const parentDirName = path.basename(path.dirname(filePath));
      const fallbackSession = path.basename(filePath, '.jsonl');

      const parse = async () => {
        const records: TokenEvent[] = [];
        const stats = await streamJsonl(
        filePath,
        (rec) => {
          const recType = typeof rec.type === 'string' ? rec.type : '';
          if (
            recType === 'event_msg' ||
            recType === 'session_meta' ||
            recType === 'turn_context'
          ) {
            return;
          }

          const msg =
            rec.message && typeof rec.message === 'object'
              ? (rec.message as Record<string, unknown>)
              : null;
          const msgUsage =
            msg?.usage && typeof msg.usage === 'object'
              ? (msg.usage as Record<string, unknown>)
              : null;
          const flatUsage =
            rec.usage && typeof rec.usage === 'object'
              ? (rec.usage as Record<string, unknown>)
              : null;
          const usageRaw = msgUsage ?? flatUsage;

          if (!usageRaw) return;

          const inputTokens = safeNumber(usageRaw.input_tokens ?? usageRaw.inputTokens);
          const outputTokens = safeNumber(usageRaw.output_tokens ?? usageRaw.outputTokens);
          const cacheReadTokens = safeNumber(
            usageRaw.cache_read_input_tokens ?? usageRaw.cacheReadInputTokens,
          );
          const cacheWriteTokens = safeNumber(
            usageRaw.cache_creation_input_tokens ?? usageRaw.cacheCreationInputTokens,
          );

          if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) return;

          const rawModel =
            (typeof msg?.model === 'string' && msg.model) ||
            (typeof rec.model === 'string' && rec.model) ||
            (typeof rec.requestedModel === 'string' && rec.requestedModel) ||
            '';

          if (!rawModel || rawModel.includes('synthetic')) return;

          const pricing = resolveModelPricing(rawModel);
          const hasAnthropicFields =
            usageRaw.cache_creation_input_tokens !== undefined ||
            usageRaw.cacheCreationInputTokens !== undefined;
          const isClaudeModel =
            pricing.provider === 'anthropic' || /claude/i.test(rawModel);

          // Only accept genuine Claude Code records (nested message.usage, Anthropic cache-write fields, or Claude models)
          if (!msgUsage && !hasAnthropicFields && !isClaudeModel) {
            return;
          }

          const timestamp =
            safeParseTimestamp(rec.timestamp) ??
            safeParseTimestamp(msg?.timestamp);
          if (!timestamp) return;

          const reportedCost = safeNumber(rec.costUSD ?? rec.costUsd ?? usageRaw.cost_usd);
          const est = estimateCost(pricing.model, {
            inputTokens,
            outputTokens,
            cacheReadTokens,
            cacheWriteTokens,
          });

          const rawProject =
            (typeof rec.cwd === 'string' && rec.cwd) || parentDirName || 'workspace';
          const sessionId =
            (typeof rec.sessionId === 'string' && rec.sessionId) || fallbackSession;
          const requestId =
            (typeof rec.requestId === 'string' && rec.requestId) ||
            (typeof msg?.id === 'string' && msg.id) ||
            undefined;

          records.push({
            timestamp,
            provider: pricing.provider,
            model: pricing.model,
            rawModel,
            tool: 'claude-code',
            projectHash: hashProject(rawProject),
            projectName: extractProjectName(rawProject),
            sessionId,
            requestId,
            inputTokens,
            outputTokens,
            cacheReadTokens,
            cacheWriteTokens,
            costUsd: reportedCost > 0 ? reportedCost : est.costUsd,
          });
        },
        (line) =>
          line.includes('"usage"') &&
          (line.includes('"input_tokens"') ||
            line.includes('"inputTokens"') ||
            line.includes('"output_tokens"') ||
            line.includes('"outputTokens"') ||
            line.includes('"cache_read_input_tokens"') ||
            line.includes('"cacheReadInputTokens"') ||
            line.includes('"cache_creation_input_tokens"') ||
            line.includes('"cacheCreationInputTokens"')),
        );
        return { records, stats };
      };
      const result = ctx.fileCache
        ? await ctx.fileCache.read(filePath, 'claude-1', parse, r => Array.isArray(r.records) && !r.stats.failed)
        : { value: await parse(), hit: false };
      if (result.hit) cacheHits++;
      if (result.value.stats.failed) unreadableFiles++;
      malformedRows += result.value.stats.malformed;
      for (const record of result.value.records) events.push(record);
    });

    return {
      status: {
        tool: 'claude-code',
        label: 'Claude Code',
        found: files.length > 0 || events.length > 0,
        eventsCount: events.length,
        filesScanned: files.length,
        diagnostics: { unreadableFiles, malformedRows, cacheHits },
        pathsChecked,
      },
      events,
    };
  },
};
