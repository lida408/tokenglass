/** Local Codex usage. Detailed logs take precedence over overlapping SQLite totals. */
import { execFile } from 'node:child_process';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import type { ScanDiagnostics, TaskTiming, TokenEvent } from '../../types/report.js';
import { resolveModelPricing } from '../pricing.js';
import { readRollout, type RolloutData } from './codex-rollout.js';
import { hasEndBoundary, normalizeRollout } from './codex-usage.js';
import type { ToolScanner } from './types.js';
import {
  extractProjectName, hashProject, mapWithConcurrency, pathExists,
  redactHomePath, safeNumber, safeParseTimestamp, walkFiles,
} from './utils.js';

const execFileAsync = promisify(execFile);

interface SqliteThreadRow {
  id: string;
  model: string | null;
  cwd: string | null;
  tokens_used: number;
  created_at: number;
  updated_at: number;
  source: string | null;
  thread_source?: string | null;
  parent_thread_id?: string | null;
}

function extractParentIdFromSource(row: SqliteThreadRow): string | null {
  if (row.parent_thread_id && typeof row.parent_thread_id === 'string') {
    return row.parent_thread_id;
  }
  if (typeof row.source === 'string' && row.source.includes('parent_thread_id')) {
    try {
      const parsed = JSON.parse(row.source) as {
        subagent?: { thread_spawn?: { parent_thread_id?: unknown } };
      };
      const pid = parsed?.subagent?.thread_spawn?.parent_thread_id;
      if (typeof pid === 'string' && pid) return pid;
    } catch {
      // Ignore malformed source JSON
    }
  }
  return null;
}

/**
 * @deprecated Kept for legacy API consumers only. This heuristic is never used in reports.
 * Estimates net tokens burned by each SQLite thread, stripping inherited cumulative parent
 * baselines from forked-context Codex subagents (which clone parent `total_token_usage` at spawn).
 */
export function computeForkDedupedThreadTokens(
  rows: SqliteThreadRow[],
): { netById: Map<string, number>; forkedAdjustedCount: number } {
  const byId = new Map<string, SqliteThreadRow>();
  const childrenByParent = new Map<string, SqliteThreadRow[]>();
  const netById = new Map<string, number>();

  for (const r of rows) {
    if (!r || typeof r.id !== 'string' || safeNumber(r.tokens_used) <= 0) continue;
    byId.set(r.id, r);
  }

  for (const r of byId.values()) {
    const pid = extractParentIdFromSource(r);
    if (pid && byId.has(pid)) {
      let arr = childrenByParent.get(pid);
      if (!arr) {
        arr = [];
        childrenByParent.set(pid, arr);
      }
      arr.push(r);
    } else {
      netById.set(r.id, Math.round(safeNumber(r.tokens_used)));
    }
  }

  let forkedAdjustedCount = 0;

  for (const [pid, children] of childrenByParent.entries()) {
    const parent = byId.get(pid);
    if (!parent) {
      for (const c of children) netById.set(c.id, Math.round(safeNumber(c.tokens_used)));
      continue;
    }

    const parentTokens = safeNumber(parent.tokens_used);
    const parentCreated = safeNumber(parent.created_at);
    const parentUpdated = safeNumber(parent.updated_at);
    const parentSpan = Math.max(1, parentUpdated - parentCreated);

    children.sort((a, b) => safeNumber(a.created_at) - safeNumber(b.created_at));

    for (const c of children) {
      const cTokens = safeNumber(c.tokens_used);
      const cCreated = safeNumber(c.created_at);
      const cUpdated = safeNumber(c.updated_at);
      const durSec = Math.max(1, cUpdated - cCreated);
      const frac = Math.min(1, Math.max(0, (cCreated - parentCreated) / parentSpan));
      const estParentAtSpawn = parentTokens * frac;

      // Detect sibling fork clusters spawned within 1 hour carrying closely matching cumulative baselines
      let clusterMin = cTokens;
      let closeSiblings = 0;
      for (const s of children) {
        if (s === c) continue;
        const sTokens = safeNumber(s.tokens_used);
        if (Math.abs(safeNumber(s.created_at) - cCreated) <= 3600) {
          const hi = Math.max(sTokens, cTokens);
          const lo = Math.min(sTokens, cTokens);
          if (hi > 20_000_000 && lo / hi >= 0.72) {
            closeSiblings += 1;
            if (sTokens < clusterMin) clusterMin = sTokens;
          }
        }
      }

      const looksInherited =
        (closeSiblings >= 1 && cTokens > 20_000_000 && cTokens <= parentTokens * 1.25) ||
        (parentTokens > 50_000_000 &&
          cTokens > 30_000_000 &&
          cTokens / durSec > 120_000 &&
          cTokens <= parentTokens * 1.1);

      if (looksInherited) {
        forkedAdjustedCount += 1;
        const baseline =
          closeSiblings >= 1
            ? clusterMin * 0.96
            : Math.min(cTokens * 0.92, estParentAtSpawn);
        netById.set(c.id, Math.max(0, Math.round(cTokens - baseline)));
      } else {
        netById.set(c.id, Math.round(cTokens));
      }
    }
  }

  return { netById, forkedAdjustedCount };
}

interface HistoryRow {
  thread_id: string;
  turn_id: string;
  started_at: number | null;
  completed_at: number;
  duration_ms: number | null;
}

/** All queries are constant, read-only projections. No titles, messages or item_json. */
async function metadata<T>(file: string, statements: string[], archive = false): Promise<T[] | null> {
  // A detached, checkpointed WAL-format backup can have no writable directory
  // for SQLite's -shm. Only use immutable mode for such explicit archives.
  const cold = archive && !(await pathExists(file + '-wal')) &&
    !(await pathExists(file + '-shm')) && !(await pathExists(file + '-journal'));
  const location = cold ? pathToFileURL(file).href + '?mode=ro&immutable=1' : file;
  try {
    const moduleName = 'node:sqlite';
    const { DatabaseSync } = await import(moduleName);
    const db = new DatabaseSync(location, { readOnly: true });
    try {
      for (const sql of statements) {
        try { return db.prepare(sql).all() as T[]; } catch { /* older schema */ }
      }
    } finally {
      db.close();
    }
  } catch { /* sqlite3 fallback on older Node */ }
  for (const sql of statements) {
    try {
      const { stdout } = await execFileAsync('sqlite3', ['-readonly', '-json', location, sql], {
        timeout: 30_000, maxBuffer: 64 * 1024 * 1024,
      });
      return stdout.trim() ? JSON.parse(stdout) as T[] : [];
    } catch { /* older schema or unreadable DB */ }
  }
  return null;
}

const stateQueries = [
  'SELECT t.id,t.model,t.cwd,t.tokens_used,t.created_at,t.updated_at,t.source,t.thread_source,e.parent_thread_id FROM threads t LEFT JOIN thread_spawn_edges e ON e.child_thread_id=t.id WHERE tokens_used>0',
  'SELECT id,model,cwd,tokens_used,created_at,updated_at,source,thread_source FROM threads WHERE tokens_used>0',
  'SELECT t.id,t.model,t.cwd,t.tokens_used,t.created_at,t.updated_at,t.source,e.parent_thread_id FROM threads t LEFT JOIN thread_spawn_edges e ON e.child_thread_id=t.id WHERE tokens_used>0',
  'SELECT id,model,cwd,tokens_used,created_at,updated_at,source FROM threads WHERE tokens_used>0',
  'SELECT id,NULL AS model,cwd,tokens_used,created_at,updated_at,source FROM threads WHERE tokens_used>0',
];
const historyQueries = [
  "SELECT thread_id,turn_id,started_at,completed_at,duration_ms FROM thread_turns WHERE status='completed' AND completed_at IS NOT NULL",
  "SELECT thread_id,turn_id,started_at,completed_at,NULL AS duration_ms FROM thread_turns WHERE status='completed' AND completed_at IS NOT NULL",
];

function archivedTotal(row: SqliteThreadRow, volume: number): TokenEvent | undefined {
  const start = safeParseTimestamp(row.created_at);
  const end = safeParseTimestamp(row.updated_at);
  if (!start || !end || end < start || !Number.isSafeInteger(volume) || volume <= 0) return;
  const rawModel = row.model?.trim() || 'unknown';
  const pricing = resolveModelPricing(rawModel);
  const cwd = row.cwd || 'codex-workspace';
  return {
    timestamp: end, rollupStart: start,
    provider: rawModel === 'unknown' ? 'openai' : pricing.provider, model: pricing.model,
    rawModel, tool: 'codex', sessionId: row.id, requestId: 'codex-sqlite:' + row.id,
    projectHash: hashProject(cwd), projectName: extractProjectName(cwd),
    inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
    unclassifiedTokens: volume, costUsd: 0,
  };
}

function isLog(name: string) {
  return !name.startsWith('.') && /\.jsonl(?:\.(?:zst|gz))?$/.test(name);
}

const cacheable = (r: RolloutData) => !!r && Array.isArray(r.samples) &&
  Array.isArray(r.projects) && Array.isArray(r.tasks) && !!r.stats && !r.stats.failed &&
  (!r.forked || !hasEndBoundary(r) || Array.isArray(r.earlyTasks));

export const codexScanner: ToolScanner = {
  id: 'codex',
  label: 'Codex',
  async scan(ctx) {
    const home = path.resolve(ctx.homeDir, '.codex');
    const sessions = path.join(home, 'sessions');
    const archived = path.join(home, 'archived_sessions');
    const roots = ctx.customPaths?.codex ?? [sessions, archived];
    const dirs = new Set<string>();
    const stateDirs = new Set<string>();
    const paths = new Set(roots.map(root => redactHomePath(root, ctx.homeDir)));
    const diag: Required<Omit<ScanDiagnostics, 'matchedSteps' | 'recoveredSteps'>> = {
      linkedFiles: 0, recoveredLinks: 0, restoredForks: 0, indexedThreads: 0, matchedThreads: 0, compressedFiles: 0, unreadableFiles: 0, malformedRows: 0,
      duplicateRows: 0, inheritedRows: 0, recoveredThreads: 0, skippedForks: 0,
      missingRoots: 0, unsupportedCompression: 0, cacheHits: 0, partialThreads: 0,
    };
    const realHome = await fsp.realpath(home).catch(() => home);
    stateDirs.add(realHome);
    stateDirs.add(path.join(realHome, 'sqlite'));
    for (const root of new Set(roots)) {
      const dir = await fsp.realpath(root).catch(() => null);
      if (!dir) {
        if (root !== sessions && root !== archived) diag.missingRoots++;
        continue;
      }
      stateDirs.add(dir);
      if (dir === realHome || path.basename(dir) === '.codex') {
        for (const sub of [path.join(dir, 'sessions'), path.join(dir, 'archived_sessions')]) {
          if (await pathExists(sub)) dirs.add(await fsp.realpath(sub));
        }
      } else dirs.add(dir);
    }
    const stateFiles = new Set<string>();
    const historyFiles = new Set<string>();
    for (const dir of stateDirs) {
      const names = await fsp.readdir(dir, { withFileTypes: true }).catch(() => []);
      // The newest schema in each root supersedes its predecessors.
      for (const [regex, found] of [
        [/^state_(\d+)\.sqlite$/, stateFiles],
        [/^thread_history_(\d+)\.sqlite$/, historyFiles],
      ] as const) {
        const db = names.filter(e => e.isFile() && regex.test(e.name))
          .sort((a,b) => Number(b.name.match(regex)?.[1]) - Number(a.name.match(regex)?.[1]))[0];
        if (db) found.add(path.join(dir, db.name));
      }
    }
    const threads = new Map<string, SqliteThreadRow>();
    const tasks = new Map<string, TaskTiming>();
    for (const file of stateFiles) {
      paths.add(redactHomePath(file, ctx.homeDir));
      const rows = await metadata<SqliteThreadRow>(file, stateQueries, path.dirname(file) !== realHome);
      if (rows === null) diag.unreadableFiles++;
      for (const row of rows ?? []) {
        if (!row.id) continue;
        const prior = threads.get(row.id);
        if (!prior || row.updated_at > prior.updated_at ||
            (row.updated_at === prior.updated_at && row.tokens_used > prior.tokens_used)) {
          threads.set(row.id, row);
        }
      }
    }
    for (const file of historyFiles) {
      paths.add(redactHomePath(file, ctx.homeDir));
      const rows = await metadata<HistoryRow>(file, historyQueries, path.dirname(file) !== realHome);
      if (rows === null) diag.unreadableFiles++;
      for (const row of rows ?? []) {
        const start = safeParseTimestamp(row.started_at);
        const end = safeParseTimestamp(row.completed_at);
        if (!end || !row.turn_id || (start && start > end)) continue;
        const durationMs = safeNumber(row.duration_ms) || (start ? Date.parse(end) - Date.parse(start) : 0);
        if (durationMs > 0 && Number.isSafeInteger(durationMs)) {
          tasks.set(row.turn_id, { tool: 'codex', id: row.turn_id, completedAt: end, durationMs, source: 'history' });
        }
      }
    }
    diag.indexedThreads = threads.size;
    const files = new Set<string>();
    const skippedFiles: string[] = [];
    const filenameId = (file: string) => path.basename(file).match(/([0-9a-f-]{36})\.jsonl(?:\.(?:zst|gz))?$/i)?.[1];
    const matchedThreads = new Set<string>();
    for (const dir of dirs) {
      // Archive roots may also contain unrelated command history. Only
      // consider rollout files there when a Codex database is present.
      const scoped = [...stateFiles].some(file => path.dirname(file) === dir);
      const logs = await walkFiles(dir, name => isLog(name) && (!scoped || name.startsWith('rollout-')), {
        maxDepth: 12, maxFiles: Infinity, maxFileSizeBytes: Infinity, followLogLinks: true,
        onLinked: () => { diag.linkedFiles++; },
        onSkipped: file => { skippedFiles.push(file); },
      });
      for (const file of logs) files.add(file);
    }
    const counters = { duplicates: 0, inherited: 0 };
    const events: TokenEvent[] = [];
    const usageByThread = new Map<string, number>();
    const knownForks = new Set<string>();
    const seen = new Set<string>();
    // Sort to make overlap resolution independent of I/O completion order.
    const ordered = [...files].sort();
    const batchSize = 8;
    for (let offset = 0; offset < ordered.length; offset += batchSize) {
      const batch = ordered.slice(offset, offset + batchSize);
      const results = new Map<string, RolloutData>();
      await mapWithConcurrency(batch, 3, async file => {
        if (/\.(gz|zst)$/.test(file)) diag.compressedFiles++;
        const result = ctx.fileCache
          ? await ctx.fileCache.read(file, 'codex-1', () => readRollout(file), cacheable)
          : { value: await readRollout(file), hit: false };
        if (result.hit) diag.cacheHits++;
        results.set(file, result.value);
      });
      for (const file of batch) {
        const data = results.get(file)!;
        const row = threads.get(data.session);
        if (!data.stats.failed && data.samples.length) {
          const fileId = filenameId(file);
          if (fileId && threads.has(fileId)) matchedThreads.add(fileId);
          if (row) matchedThreads.add(row.id);
        }
        if (data.stats.failed) diag.unreadableFiles++;
        if (data.stats.unsupported) diag.unsupportedCompression++;
        diag.malformedRows += data.stats.malformed;
        if (data.forked || row?.thread_source === 'subagent' || (row && extractParentIdFromSource(row))) {
          knownForks.add(data.session);
          data.forked = true;
        }
        for (const task of data.tasks) {
          if (!tasks.has(task.id)) tasks.set(task.id, task);
        }
        const created = safeParseTimestamp(row?.created_at);
        const updated = safeParseTimestamp(row?.updated_at);
        const indexed = created && updated ? { created, updated } : undefined;
        const normalized = normalizeRollout(data, file, counters, row?.model, indexed);
        if (data.forked && indexed && hasEndBoundary(data) && normalized.length) {
          diag.restoredForks++;
          for (const task of data.earlyTasks ?? []) {
            if (task.started >= indexed.created && Date.parse(task.started) < Date.parse(indexed.updated) + 1000 &&
                !tasks.has(task.id)) tasks.set(task.id, task);
          }
        }
        for (const event of normalized) {
          if (event.requestId) {
            if (seen.has(event.requestId)) {
              counters.duplicates++;
              continue;
            }
            seen.add(event.requestId);
          }
          events.push(event);
          usageByThread.set(event.sessionId, (usageByThread.get(event.sessionId) || 0) +
            event.inputTokens + event.cacheReadTokens + event.cacheWriteTokens +
            event.outputTokens + (event.unclassifiedTokens || 0));
        }
      }
    }
    diag.matchedThreads = matchedThreads.size;
    for (const file of skippedFiles) {
      const id = filenameId(file);
      if (id && usageByThread.has(id)) diag.recoveredLinks++;
      else diag.unreadableFiles++;
    }
    diag.duplicateRows = counters.duplicates;
    diag.inheritedRows = counters.inherited;
    for (const row of threads.values()) {
      const detail = usageByThread.get(row.id) || 0;
      const remaining = safeNumber(row.tokens_used) - detail;
      if (remaining <= 0) continue;
      // Child counters may include an arbitrarily large parent prefix. There
      // is no reliable way to infer that prefix from a sibling's total.
      if (knownForks.has(row.id) || row.thread_source === 'subagent' || extractParentIdFromSource(row)) {
        if (!detail) diag.skippedForks++;
        continue;
      }
      const ev = archivedTotal(row, remaining);
      if (!ev) { diag.malformedRows++; continue; }
      events.push(ev);
      if (detail) diag.partialThreads++;
      else diag.recoveredThreads++;
    }
    const filesScanned = files.size + stateFiles.size + historyFiles.size;
    return {
      events, tasks: [...tasks.values()],
      status: {
        tool: 'codex', label: 'Codex', found: filesScanned > 0,
        eventsCount: events.length, filesScanned, pathsChecked: [...paths],
        diagnostics: diag,
      },
    };
  },
};
