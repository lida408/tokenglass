/**
 * Local scanner for Cursor IDE (state.vscdb SQLite).
 * Uses Node's built-in `node:sqlite` (Node >= 22.5) with graceful fallback to
 * the `sqlite3` CLI (strictly read-only, zero native C++ addon builds!).
 * Reads ONLY token counts, model names, and timestamps — NEVER prompt/chat text.
 */

import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import type { TokenEvent } from '../../types/report.js';
import { estimateCost, resolveModelPricing } from '../pricing.js';
import type { ScannerContext, ScannerResult, ToolScanner } from './types.js';
import {
  extractProjectName,
  hashProject,
  pathExists,
  redactHomePath,
  safeNumber,
  safeParseTimestamp,
} from './utils.js';

const execFileAsync = promisify(execFile);

interface KvRow {
  key: string;
  value: string;
}

async function queryCursorSqlite(dbPath: string): Promise<{ rows: KvRow[]; note?: string }> {
  // Project only usage and timing fields, never whole chat objects. An embedded
  // conversation and its standalone bubble rows share the same dedup key.
  const sql = `SELECT key, json_object(
    'createdAt', json_extract(value,'$.createdAt'),
    'lastUpdatedAt', json_extract(value,'$.lastUpdatedAt'),
    'timestamp', json_extract(value,'$.timestamp'),
    'workspacePath', json_extract(value,'$.workspacePath'),
    'tokenCount', json_extract(value,'$.tokenCount'),
    'usageData', json_extract(value,'$.usageData'),
    'modelName', coalesce(json_extract(value,'$.modelInfo.modelName'),json_extract(value,'$.modelConfig.modelName'),json_extract(value,'$.modelName')),
    'timingInfo', json_object('clientRpcSendTime',json_extract(value,'$.timingInfo.clientRpcSendTime'),
                              'clientStartTime',json_extract(value,'$.timingInfo.clientStartTime')),
    'conversation', json((SELECT json_group_array(json_object(
      'bubbleId',json_extract(b.value,'$.bubbleId'), 'timestamp',json_extract(b.value,'$.timestamp'),
      'createdAt',json_extract(b.value,'$.createdAt'),'tokenCount',json_extract(b.value,'$.tokenCount')))
      FROM json_each(k.value,'$.conversation') b WHERE b.type='object' AND json_type(b.value,'$.tokenCount')='object'))
    ) AS value FROM cursorDiskKV k WHERE (key LIKE 'bubbleId:%' OR key LIKE 'composerData:%')
      AND json_valid(value) AND (value LIKE '%tokenCount%' OR value LIKE '%usageData%');`;

  // Strategy 1: Node built-in `node:sqlite` (zero external process, zero native addon)
  try {
    // Dynamic specifier prevents older Node/TS bundlers from failing at load time
    const modName = 'node:sqlite';
    const sqliteMod = (await import(modName)) as {
      DatabaseSync?: new (
        location: string,
        opts?: { readOnly?: boolean; open?: boolean },
      ) => {
        prepare(query: string): { all(): KvRow[] };
        close(): void;
      };
    };

    if (sqliteMod?.DatabaseSync) {
      const db = new sqliteMod.DatabaseSync(dbPath, { readOnly: true });
      try {
        const rows = db.prepare(sql).all();
        return { rows: Array.isArray(rows) ? rows : [] };
      } finally {
        db.close();
      }
    }
  } catch {
    // Fall through to sqlite3 CLI fallback
  }

  // Strategy 2: `sqlite3 -readonly -json` CLI (no shell interpolation!)
  try {
    const { stdout } = await execFileAsync('sqlite3', ['-readonly', '-json', dbPath, sql], {
      timeout: 5000,
      maxBuffer: 32 * 1024 * 1024,
    });
    const trimmed = stdout.trim();
    if (!trimmed) return { rows: [] };
    const parsed = JSON.parse(trimmed);
    return { rows: Array.isArray(parsed) ? (parsed as KvRow[]) : [] };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      return { rows: [], note: 'sqlite3 unavailable on Node < 22.5; skipped Cursor DB safely' };
    }
    return { rows: [], note: 'Cursor DB unreadable or no token rows present' };
  }
}

function getCursorDbCandidates(ctx: ScannerContext): string[] {
  if (ctx.customPaths?.['cursor']) return ctx.customPaths['cursor'];
  if (ctx.platform === 'darwin') {
    return [
      path.join(
        ctx.homeDir,
        'Library',
        'Application Support',
        'Cursor',
        'User',
        'globalStorage',
        'state.vscdb',
      ),
    ];
  }
  if (ctx.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(ctx.homeDir, 'AppData', 'Roaming');
    return [path.join(appData, 'Cursor', 'User', 'globalStorage', 'state.vscdb')];
  }
  return [
    path.join(ctx.homeDir, '.config', 'Cursor', 'User', 'globalStorage', 'state.vscdb'),
  ];
}

export const cursorScanner: ToolScanner = {
  id: 'cursor',
  label: 'Cursor',

  async scan(ctx: ScannerContext): Promise<ScannerResult> {
    const candidates = getCursorDbCandidates(ctx);
    const pathsChecked = candidates.map((p) => redactHomePath(p, ctx.homeDir));

    const existingDbs: string[] = [];
    for (const dbPath of candidates) {
      if (await pathExists(dbPath)) existingDbs.push(dbPath);
    }

    if (existingDbs.length === 0) {
      return {
        status: {
          tool: 'cursor',
          label: 'Cursor',
          found: false,
          eventsCount: 0,
          filesScanned: 0,
          pathsChecked,
        },
        events: [],
      };
    }

    const events: TokenEvent[] = [];
    const totals = new Map<string, TokenEvent>();
    let note: string | undefined;

    for (const dbPath of existingDbs) {
      const { rows, note: queryNote } = await queryCursorSqlite(dbPath);
      if (queryNote) note = queryNote;

      for (const row of rows) {
        if (!row || typeof row.value !== 'string') continue;
        let obj: Record<string, unknown>;
        try {
          const parsed = JSON.parse(row.value);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
          obj = parsed as Record<string, unknown>;
        } catch {
          continue;
        }

        // Case 1: bubbleId:<composerId>:<bubbleId>
        if (row.key.startsWith('bubbleId:')) {
          const tc =
            obj.tokenCount && typeof obj.tokenCount === 'object'
              ? (obj.tokenCount as Record<string, unknown>)
              : null;
          if (!tc) continue;

          const inputTokens = safeNumber(tc.inputTokens ?? tc.promptTokens);
          const outputTokens = safeNumber(tc.outputTokens ?? tc.completionTokens);
          const cacheReadTokens = safeNumber(tc.cacheReadTokens ?? tc.cachedInputTokens);
          const cacheWriteTokens = safeNumber(tc.cacheWriteTokens ?? tc.cacheCreationTokens);

          if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) continue;

          const timing =
            obj.timingInfo && typeof obj.timingInfo === 'object'
              ? (obj.timingInfo as Record<string, unknown>)
              : null;
          const timestamp =
            safeParseTimestamp(
              obj.createdAt ??
                timing?.clientRpcSendTime ??
                timing?.clientStartTime ??
                obj.timestamp,
            );
          if (!timestamp) continue;

          const modelInfo =
            obj.modelInfo && typeof obj.modelInfo === 'object'
              ? (obj.modelInfo as Record<string, unknown>)
              : null;
          const rawModel =
            (typeof modelInfo?.modelName === 'string' && modelInfo.modelName) ||
            (typeof obj.modelName === 'string' && obj.modelName) ||
            'unknown';

          const parts = row.key.split(':');
          const sessionId = parts[1] || 'cursor-session';
          const requestId = row.key;
          const rawProject =
            (typeof obj.workspacePath === 'string' && obj.workspacePath) ||
            'cursor-workspace';

          const pricing = resolveModelPricing(rawModel);
          const est = estimateCost(pricing.model, {
            inputTokens,
            outputTokens,
            cacheReadTokens,
            cacheWriteTokens,
          });

          events.push({
            timestamp,
            provider: pricing.provider,
            model: pricing.model,
            rawModel,
            tool: 'cursor',
            projectHash: hashProject(rawProject),
            projectName: extractProjectName(rawProject),
            sessionId,
            requestId,
            inputTokens,
            outputTokens,
            cacheReadTokens,
            cacheWriteTokens,
            costUsd: est.costUsd,
          });
          continue;
        }

        // Case 2: composerData:<composerId> with embedded conversation bubbles or usageData
        if (row.key.startsWith('composerData:')) {
          const composerId = row.key.slice('composerData:'.length) || 'cursor-composer';
          const fallbackTs = safeParseTimestamp(obj.lastUpdatedAt ?? obj.createdAt);
          const modelCfg =
            obj.modelConfig && typeof obj.modelConfig === 'object'
              ? (obj.modelConfig as Record<string, unknown>)
              : null;
          const composerModel =
            (typeof modelCfg?.modelName === 'string' && modelCfg.modelName) ||
            (typeof obj.modelName === 'string' && obj.modelName) || 'unknown';
          const rawProject =
            (typeof obj.workspacePath === 'string' && obj.workspacePath) ||
            'cursor-workspace';

          const usage = obj.usageData && typeof obj.usageData === 'object'
            ? obj.usageData as Record<string,unknown> : null;
          if (usage && fallbackTs) {
            const inputTokens = safeNumber(usage.inputTokens ?? usage.input_tokens);
            const outputTokens = safeNumber(usage.outputTokens ?? usage.output_tokens);
            const cacheReadTokens = safeNumber(usage.cacheReadTokens ?? usage.cache_read_input_tokens);
            const cacheWriteTokens = safeNumber(usage.cacheWriteTokens ?? usage.cache_creation_input_tokens);
            const unclassifiedTokens = Math.max(0,safeNumber(usage.totalTokens ?? usage.total_tokens) -
              inputTokens - outputTokens - cacheReadTokens - cacheWriteTokens);
            if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens + unclassifiedTokens > 0) {
              const pricing = resolveModelPricing(composerModel);
              totals.set(composerId,{
                timestamp:fallbackTs, rollupStart:safeParseTimestamp(obj.createdAt) ?? fallbackTs,
                provider:pricing.provider,model:pricing.model,rawModel:composerModel,
                tool:'cursor',projectHash:hashProject(rawProject),projectName:extractProjectName(rawProject),
                sessionId:composerId,requestId:'composer:' + composerId,
                inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, unclassifiedTokens, costUsd:0,
              });
            }
          }
          if (Array.isArray(obj.conversation)) {
            for (let i = 0; i < obj.conversation.length; i++) {
              const bubble = obj.conversation[i];
              if (!bubble || typeof bubble !== 'object') continue;
              const b = bubble as Record<string, unknown>;
              const tc =
                b.tokenCount && typeof b.tokenCount === 'object'
                  ? (b.tokenCount as Record<string, unknown>)
                  : null;
              if (!tc) continue;

              const inputTokens = safeNumber(tc.inputTokens);
              const outputTokens = safeNumber(tc.outputTokens);
              const cacheReadTokens = safeNumber(tc.cacheReadTokens);
              const cacheWriteTokens = safeNumber(tc.cacheWriteTokens);
              if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) continue;

              const ts = safeParseTimestamp(b.createdAt ?? b.timestamp) ?? fallbackTs;
              if (!ts) continue;

              const pricing = resolveModelPricing(composerModel);
              const est = estimateCost(pricing.model, {
                inputTokens,
                outputTokens,
                cacheReadTokens,
                cacheWriteTokens,
              });

              events.push({
                timestamp: ts,
                provider: pricing.provider,
                model: pricing.model,
                rawModel: composerModel,
                tool: 'cursor',
                projectHash: hashProject(rawProject),
                projectName: extractProjectName(rawProject),
                sessionId: composerId,
                requestId: `bubbleId:${composerId}:${typeof b.bubbleId === 'string' ? b.bubbleId : i}`,
                inputTokens,
                outputTokens,
                cacheReadTokens,
                cacheWriteTokens,
                costUsd: est.costUsd,
              });
            }
          }
        }
      }
    }

    for (const ev of events) totals.delete(ev.sessionId);
    for (const summary of totals.values()) events.push(summary);
    return {
      status: {
        tool: 'cursor',
        label: 'Cursor',
        found: existingDbs.length > 0,
        eventsCount: events.length,
        filesScanned: existingDbs.length,
        pathsChecked,
        note,
      },
      events,
    };
  },
};
