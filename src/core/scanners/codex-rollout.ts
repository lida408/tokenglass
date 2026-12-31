import { createHash } from 'node:crypto';
import path from 'node:path';
import type { TaskTiming } from '../../types/report.js';
import {
  extractProjectName, hashProject, safeNumber, safeParseTimestamp, streamJsonl,
  type JsonlStats,
} from './utils.js';

type Row = Record<string, unknown>;
const object = (v: unknown): Row | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Row : undefined;
const str = (v: unknown) => typeof v === 'string' ? v.trim().slice(0, 180) : '';
const count = (v: unknown) => {
  const n = safeNumber(v);
  return Number.isSafeInteger(n) ? n : 0;
};
const opaqueId = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 32);

/** Input and output include their cached and reasoning subsets, respectively. */
export type Usage = [input: number, read: number, write: number, output: number, reasoning: number, total: number];

function counts(raw: unknown): Usage | undefined {
  const u = object(raw);
  if (!u) return;
  const input = count(u.input_tokens ?? u.prompt_tokens);
  const output = count(u.output_tokens ?? u.completion_tokens);
  const read = count(u.cached_input_tokens ?? u.cache_read_input_tokens ??
    object(u.input_tokens_details)?.cached_tokens ?? object(u.prompt_tokens_details)?.cached_tokens);
  const write = count(u.cache_write_input_tokens);
  const reason = count(u.reasoning_output_tokens ?? object(u.output_tokens_details)?.reasoning_tokens);
  const total = count(u.total_tokens) || (input || read + write) + (output || reason);
  return [input, read, write, output, reason, total];
}

export interface RolloutSample {
  time: string;
  session: string;
  model: string;
  project: number;
  turn?: string;
  request?: string;
  started?: string;
  ordinal: number;
  kind: 'record' | 'snapshot' | 'legacy';
  last?: Usage;
  total?: Usage;
}

export interface RolloutData {
  samples: RolloutSample[];
  projects: { hash: string; name: string }[];
  tasks: TaskTiming[];
  /** Older migrations sometimes put the boundary after the last event. */
  earlyTasks?: (TaskTiming & { started: string })[];
  stats: JsonlStats;
  session: string;
  parent?: string;
  boundary: number;
  opened?: string;
  forked?: boolean;
  firstTask?: number;
}

const marker = /"type"\s*:\s*"(?:session_meta|turn_context|token_usage_record|token_count|task_started|task_complete|turn_started|turn_complete|turn_aborted|task_aborted)"/;
const ignore = /"type"\s*:\s*"(?:response_item|compacted|world_state|assistant|user|progress|system|summary)"/;

/** Keep only dates, opaque IDs, project basenames, model and numeric usage. */
export async function readRollout(file: string): Promise<RolloutData> {
  const stem = path.basename(file).replace(/\.jsonl(?:\.(?:zst|gz))?$/, '');
  let session = stem.match(/([0-9a-f-]{36})$/i)?.[1] || stem;
  let model = '';
  let turn = '';
  let project = 0;
  let cwd = 'workspace';
  let header = false;
  let firstTask: number | undefined;
  let parent: string | undefined;
  let forked = false;
  let boundary = 0;
  let opened: string | undefined;
  const samples: RolloutSample[] = [];
  const projects = [{ hash: hashProject(cwd), name: 'workspace' }];
  const tasks: TaskTiming[] = [];
  const earlyTasks: (TaskTiming & { started: string })[] = [];
  const starts = new Map<string, string>();
  function setProject(raw: unknown) {
    if (typeof raw !== 'string' || !raw || raw === cwd) return;
    cwd = raw;
    const hash = hashProject(cwd);
    project = projects.findIndex((p) => p.hash === hash);
    if (project < 0) {
      project = projects.length;
      projects.push({ hash, name: extractProjectName(cwd) });
    }
  }
  let malformedTimes = 0;
  const stats = await streamJsonl(file, (row, line) => {
    const p = object(row.payload) ?? {};
    const type = row.type === 'event_msg' ? p.type : row.type;
    const ordinal = typeof row.ordinal === 'number' ? row.ordinal : line - 1;
    if (type === 'session_meta') {
      if (!header) { // Metadata may recur when a thread resumes.
        session = str(p.id) || str(p.session_id) || session;
        header = true;
        const spawn = object(object(object(p.source)?.subagent)?.thread_spawn);
        parent = str(p.parent_thread_id) || str(spawn?.parent_thread_id) || str(p.forked_from_id) || undefined;
        forked = !!(p.forked_from_id || p.parent_thread_id || spawn);
        boundary = count(p.subagent_history_start_ordinal);
        opened = safeParseTimestamp(row.timestamp ?? p.timestamp) ?? undefined;
      }
      setProject(p.cwd);
      model = str(p.model) || str(object(object(p.base_instructions)?.provenance)?.model) || model;
      return;
    }
    if (type === 'turn_context') {
      model = str(p.model) || model;
      turn = str(p.turn_id) || turn;
      setProject(p.cwd);
      return;
    }
    const time = safeParseTimestamp(row.timestamp ?? p.timestamp);
    if (type === 'task_started' || type === 'turn_started') {
      turn = str(p.turn_id) || 'line-' + line;
      const start = safeParseTimestamp(p.started_at) ?? time;
      if (start) starts.set(turn, start);
      if (!firstTask && (!forked || ordinal >= boundary)) firstTask = ordinal;
      return;
    }
    if (type === 'turn_aborted' || type === 'task_aborted') {
      starts.delete(str(p.turn_id) || turn);
      turn = '';
      return;
    }
    if (type === 'task_complete' || type === 'turn_complete') {
      const id = str(p.turn_id) || turn;
      const start = safeParseTimestamp(p.started_at) ?? starts.get(id);
      const end = safeParseTimestamp(p.completed_at) ?? time;
      const durationMs = count(p.duration_ms) || (start && end ? Date.parse(end) - Date.parse(start) : 0);
      if (end && durationMs > 0 && (!start || start <= end)) {
        const entry: TaskTiming = { tool: 'codex', id: id || session + ':' + end, completedAt: end, durationMs, source: 'log' };
        if (forked && ordinal < boundary) {
          if (start) earlyTasks.push({ ...entry, started: start });
        } else tasks.push(entry);
      }
      starts.delete(id);
      turn = '';
      return;
    }
    if (!time) {
      if (type === 'token_count' || type === 'token_usage_record' || row.usage) malformedTimes++;
      return;
    }
    if (type === 'token_usage_record' || type === 'token_count') {
      const record = type === 'token_usage_record';
      const info = record ? p : object(p.info);
      if (!info) return;
      const total = counts(record ? info.thread_token_usage : info.total_token_usage);
      const last = counts(record ? info.usage : info.last_token_usage);
      if (!total && !last) return;
      const response = str(info.response_id ?? info.request_id);
      samples.push({
        time, session, model: str(info.model) || model, project, ordinal,
        kind: record ? 'record' : 'snapshot', total, last,
        turn: str(info.turn_id) || turn || undefined,
        started: starts.get(str(info.turn_id) || turn),
        request: response ? opaqueId(response) : undefined,
      });
      return;
    }
    const u = object(row.usage);
    if (!u || object(row.message) || ignore.test(JSON.stringify({ type: row.type })) ||
        u.cache_creation_input_tokens !== undefined || u.cacheCreationInputTokens !== undefined) return;
    const explicit = str(row.model);
    if (/claude/i.test(explicit)) return;
    if (!/^(?:openai\/)?(?:gpt-|o[134](?:-|$)|codex)/i.test(explicit) && !(header && !explicit) &&
        u.cached_input_tokens === undefined && u.reasoning_output_tokens === undefined) return;
    const last = counts(u);
    if (!last?.[5]) return;
    setProject(row.cwd);
    const response = str(row.request_id ?? row.id);
    samples.push({
      time, session: str(row.session_id ?? row.sessionId) || session, model: explicit || model,
      ordinal, project, kind: 'legacy', last,
      request: response ? opaqueId(response) : undefined,
    });
  }, (line) => marker.test(line) || line.includes('"usage"'),
  (head) => !ignore.test(head) || marker.test(head));
  stats.malformed += malformedTimes;
  return { session, samples, projects, tasks, earlyTasks, stats, boundary, parent, forked, opened, firstTask };
}
