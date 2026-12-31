/**
 * Local scanner for Google Gemini CLI (~/.gemini/tmp/**\/*.json & chat sessions).
 * Reads ONLY session/message timestamps, model IDs, and numeric token usage fields.
 */

import path from 'node:path';
import type { TokenEvent } from '../../types/report.js';
import { estimateCost, resolveModelPricing } from '../pricing.js';
import type { ScannerContext, ScannerResult, ToolScanner } from './types.js';
import {
  extractProjectName,
  hashProject,
  pathExists,
  readJsonFileSafe,
  redactHomePath,
  safeNumber,
  safeParseTimestamp,
  streamJsonl,
  walkFiles,
} from './utils.js';

function parseGeminiTokenBlock(
  obj: Record<string, unknown>,
): {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  reasoningTokens: number;
} | null {
  const tokens =
    obj.tokens && typeof obj.tokens === 'object'
      ? (obj.tokens as Record<string, unknown>)
      : null;
  if (tokens) {
    const rawInput = safeNumber(tokens.input ?? tokens.inputTokens ?? tokens.prompt);
    const outBase = safeNumber(tokens.output ?? tokens.outputTokens ?? tokens.candidates);
    const cached = safeNumber(tokens.cached ?? tokens.cacheRead ?? tokens.cachedTokens);
    const thoughts = safeNumber(tokens.thoughts ?? tokens.reasoning);
    const toolToks = safeNumber(tokens.tool);
    const total = safeNumber(tokens.total);

    // Determine whether `input` already includes `cached`
    const sumWithSeparateCache = rawInput + outBase + cached + thoughts + toolToks;
    const sumWithIncludedCache = rawInput + outBase + thoughts + toolToks;
    const inputIncludesCache =
      cached > 0 &&
      rawInput >= cached &&
      total > 0 &&
      Math.abs(sumWithIncludedCache - total) < Math.abs(sumWithSeparateCache - total);

    // Some CLI versions include the tool-use prompt only in the declared total.
    const toolInput = total && (total === sumWithIncludedCache || total === sumWithSeparateCache) ? toolToks : 0;
    const inputTokens = (inputIncludesCache ? Math.max(0, rawInput - cached) : rawInput) + toolInput;
    const outputTokens = outBase + thoughts;
    if (inputTokens + outputTokens + cached > 0) {
      return {
        inputTokens,
        outputTokens,
        cacheReadTokens: cached,
        cacheWriteTokens: 0,
        reasoningTokens: thoughts,
      };
    }
  }

  const meta =
    (obj.usageMetadata && typeof obj.usageMetadata === 'object'
      ? (obj.usageMetadata as Record<string, unknown>)
      : null) ??
    (obj.usage && typeof obj.usage === 'object'
      ? (obj.usage as Record<string, unknown>)
      : null);

  if (meta) {
    const promptCount = safeNumber(meta.promptTokenCount ?? meta.input_tokens ?? meta.inputTokens);
    const cachedCount = safeNumber(
      meta.cachedContentTokenCount ?? meta.cached_tokens ?? meta.cacheReadTokens,
    );
    const candidatesCount = safeNumber(
      meta.candidatesTokenCount ?? meta.output_tokens ?? meta.outputTokens,
    );
    const thoughtsCount = safeNumber(meta.thoughtsTokenCount ?? meta.reasoning_tokens);
    const toolInput = safeNumber(meta.toolUsePromptTokenCount);
    const total = safeNumber(meta.totalTokenCount ?? meta.total_tokens);
    const included = total > 0 && total === promptCount + candidatesCount + toolInput;
    const inputTokens = Math.max(0, promptCount - cachedCount) + toolInput;
    const outputTokens = candidatesCount + (included ? 0 : thoughtsCount);
    if (inputTokens + outputTokens + cachedCount > 0) {
      return {
        inputTokens,
        outputTokens,
        cacheReadTokens: cachedCount,
        cacheWriteTokens: 0,
        reasoningTokens: thoughtsCount,
      };
    }
  }

  return null;
}

export const geminiCliScanner: ToolScanner = {
  id: 'gemini-cli',
  label: 'Gemini CLI',

  async scan(ctx: ScannerContext): Promise<ScannerResult> {
    const candidateRoots = ctx.customPaths?.['gemini-cli'] ?? [
      path.join(ctx.homeDir, '.gemini', 'tmp'),
      path.join(ctx.homeDir, '.gemini', 'history'),
    ];

    const existingRoots: string[] = [];
    for (const root of candidateRoots) {
      if (await pathExists(root)) existingRoots.push(root);
    }

    const pathsChecked = candidateRoots.map((p) => redactHomePath(p, ctx.homeDir));

    if (existingRoots.length === 0) {
      return {
        status: {
          tool: 'gemini-cli',
          label: 'Gemini CLI',
          found: false,
          eventsCount: 0,
          filesScanned: 0,
          pathsChecked,
        },
        events: [],
      };
    }

    const files = new Set<string>();
    let unreadableFiles = 0;
    let malformedRows = 0;
    for (const root of existingRoots) {
      const found = await walkFiles(root, (name) => /\.jsonl?$/.test(name) &&
        !/^(?:auth|settings|config|credentials|secrets?)\./i.test(name), {
        maxDepth: 5,
        maxFiles: Infinity,
        maxFileSizeBytes: Infinity,
      });
      for (const f of found) files.add(f);
    }

    const events: TokenEvent[] = [];

    for (const filePath of files) {
      let sessionId = path.basename(filePath).replace(/\.jsonl?$/, '');
      let project = path.basename(path.dirname(path.dirname(filePath))) || 'gemini-workspace';
      let model = '';
      let fallback: string | null = null;
      function accept(msg: Record<string, unknown>, i: number) {
        if (typeof msg.sessionId === 'string' && msg.sessionId) sessionId = msg.sessionId;
        if (typeof msg.projectPath === 'string') project = msg.projectPath;
        else if (typeof msg.cwd === 'string') project = msg.cwd;
        else if (typeof msg.projectHash === 'string') project = 'gemini-' + msg.projectHash.slice(0, 8);
        if (typeof msg.model === 'string') model = msg.model;
        fallback = safeParseTimestamp(msg.lastUpdated ?? msg.startTime) ?? fallback;
        const usage = parseGeminiTokenBlock(msg);
        const timestamp = safeParseTimestamp(msg.timestamp ?? msg.createdAt ?? msg.time) ?? fallback;
        if (!usage || !timestamp || msg.type === 'user') return;
        const rawModel = model || 'gemini-unknown';
        const pricing = resolveModelPricing(rawModel);
        const id = typeof msg.id === 'string' && msg.id ? msg.id : 'msg-' + i;
        events.push({
          timestamp, provider: pricing.provider, model: pricing.model, rawModel, tool: 'gemini-cli',
          projectHash: hashProject(project), projectName: extractProjectName(project), sessionId,
          requestId: sessionId + ':' + id, ...usage,
          costUsd: estimateCost(pricing.model, usage).costUsd,
        });
      }
      if (filePath.endsWith('.jsonl')) {
        const stats = await streamJsonl(filePath, accept,
          line => /"(?:sessionId|tokens|usageMetadata|usage|model)"/.test(line));
        if (stats.failed) unreadableFiles++;
        malformedRows += stats.malformed;
        continue;
      }
      const parsed = await readJsonFileSafe(filePath);
      if (!parsed || typeof parsed !== 'object') { unreadableFiles++; continue; }
      const obj = parsed as Record<string, unknown>;
      const messages = Array.isArray(obj.messages) ? obj.messages : Array.isArray(parsed) ? parsed : null;
      if (messages?.length) {
        // Never add the session rollup on top of the individual messages.
        accept({sessionId:obj.sessionId, projectPath:obj.projectPath, cwd:obj.cwd,
          projectHash:obj.projectHash, model:obj.model, startTime:obj.startTime, lastUpdated:obj.lastUpdated}, 0);
        messages.forEach((m,i) => {
          if (m && typeof m === 'object') accept(m as Record<string,unknown>,i);
        });
      } else accept(obj,0);
    }

    return {
      status: {
        tool: 'gemini-cli',
        label: 'Gemini CLI',
        found: files.size > 0 || events.length > 0,
        eventsCount: events.length,
        filesScanned: files.size,
        diagnostics: { unreadableFiles, malformedRows },
        pathsChecked,
      },
      events,
    };
  },
};
