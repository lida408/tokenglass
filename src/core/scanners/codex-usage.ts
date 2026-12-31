import path from 'node:path';
import type { TokenEvent } from '../../types/report.js';
import { estimateCost, resolveModelPricing } from '../pricing.js';
import type { RolloutData, RolloutSample, Usage } from './codex-rollout.js';

const same = (a: Usage, b: Usage) => a.every((n, i) => b[i] === n);
const signature = (a: Usage) => a.join(',');
const totalOnly = (a: Usage) => !a[0] && !a[1] && !a[2] && !a[3] && !a[4] && !!a[5];

function diff(next: Usage, prev: Usage): Usage | undefined {
  const delta = next.map((n, i) => n - prev[i]) as Usage;
  // Context resets start a new series. Never subtract the old cache from the new prompt.
  return delta.some(n => n < 0) ? undefined : delta;
}

export function splitUsage(u: Usage) {
  const [raw, read, write, output, reasoning, declared] = u;
  const outputTokens = output || reasoning;
  const input = raw || read + write;
  // The total is authoritative. Never add a cache subset or a reasoning subset twice.
  const room = Math.max(0, declared - outputTokens);
  const prompt = Math.min(input, room);
  const cacheReadTokens = Math.min(read, prompt);
  const cacheWriteTokens = Math.min(write, prompt - cacheReadTokens);
  const inputTokens = prompt - cacheReadTokens - cacheWriteTokens;
  return {
    inputTokens, cacheReadTokens, cacheWriteTokens,
    outputTokens: Math.min(declared, outputTokens),
    reasoningTokens: Math.min(outputTokens, declared, reasoning) || undefined,
    unclassifiedTokens: Math.max(0, room - prompt) || undefined,
  };
}

export interface CodexCounters {
  duplicates: number;
  inherited: number;
}

function requestKey(s: RolloutSample, seq: number, stem: string) {
  if (s.request) return 'resp:' + s.request;
  if (s.total) {
    // Forked histories can be re-stamped. The turn ID and cumulative usage are
    // preserved even when timestamps, physical filenames and thread IDs change.
    const owner = s.turn && !s.turn.startsWith('line-') ? 'turn:' + s.turn : s.session;
    return owner + ':' + signature(s.total);
  }
  return s.kind === 'legacy' ? undefined : s.session + ':' + stem + ':turn-' + seq;
}

export function hasEndBoundary(data: RolloutData) {
  const last = data.samples.at(-1);
  return !!last && data.boundary > last.ordinal;
}

/** Convert snapshots into disjoint request events. Each file is processed in log order. */
export function normalizeRollout(
  data: RolloutData, file: string, counters: CodexCounters, defaultModel?: string | null,
  indexed?: { created: string; updated: string },
): TokenEvent[] {
  const stem = path.basename(file).replace(/\.jsonl(?:\.(?:gz|zst))?$/, '');
  const events: TokenEvent[] = [];
  let prev: Usage | undefined;
  let lastRecord: RolloutSample | undefined;
  const seenResponses = new Set<string>();
  let previousTime: string | undefined;
  const seenTotals = new Set<string>();
  const models = new Map<string, ReturnType<typeof resolveModelPricing>>();
  const openedAt = indexed ? Date.parse(indexed.created) :
    data.opened ? Math.floor(Date.parse(data.opened)/1000)*1000 : 0;
  // Only use a turn inside a migrated prefix if there is independent
  // evidence that the turn belonged to this child and its lifetime.
  const migrated = data.forked && !!indexed && hasEndBoundary(data);
  let seq = 0;
  for (const s of data.samples) {
    const { total, last } = s;
    const old = prev;
    const oldTime = previousTime;
    // A response counter may start at a completely different baseline
    // from the legacy event counter. Only compare snapshots to snapshots.
    if (total && s.kind === 'snapshot') {
      prev = total;
      previousTime = s.time;
    }
    const ownedTurn = migrated && s.started && s.started >= indexed!.created &&
      Date.parse(s.started) < Date.parse(indexed!.updated) + 1000;
    if (data.forked && (
      (data.boundary > 0 && s.ordinal < data.boundary && !ownedTurn) ||
      (!data.boundary && data.firstTask !== undefined && s.ordinal < data.firstTask) ||
      (!data.boundary && s.started && Date.parse(s.started) < openedAt) ||
      (!data.boundary && !s.started && s.time === data.opened && s.kind === 'snapshot')
    )) {
      counters.inherited++;
      continue;
    }
    // A detailed record and the next heartbeat often carry different
    // thread totals even though the response's six usage fields are identical.
    // They can also be seconds apart. Compare content and turn, not latency.
    const paired = s.kind === 'snapshot' && lastRecord && s.turn === lastRecord.turn &&
      ((last && lastRecord.last && same(last, lastRecord.last)) ||
       (total && lastRecord.total && same(total, lastRecord.total)));
    lastRecord = s.kind === 'record' ? s : undefined;
    if (s.kind === 'snapshot' && total) {
      const sig = signature(total);
      const repeated = seenTotals.has(sig);
      seenTotals.add(sig);
      if (repeated) { counters.duplicates++; continue; }
    }
    if (paired) { counters.duplicates++; continue; }
    if (s.request) {
      if (seenResponses.has(s.request)) { counters.duplicates++; continue; }
      seenResponses.add(s.request);
    }
    const delta = total && old ? diff(total, old) : undefined;
    let usage = last?.[5] ? last : delta ?? total;
    if (s.kind === 'record' && !last?.[5]) continue;
    let incompleteRequests = !last?.[5] && s.kind === 'snapshot';
    // Fill holes between two valid checkpoints, not the inherited baseline
    // before the first request. Only use a richer delta when it reconciles.
    if (delta && delta[5] > (last?.[5] ?? 0) && !totalOnly(delta) &&
        delta[0] + delta[3] === delta[5] && delta[1] + delta[2] <= delta[0] &&
        s.kind === 'snapshot' && oldTime && oldTime <= s.time) {
      usage = delta;
      incompleteRequests = true;
    }
    if (!usage?.[5] || (!old && data.forked && !last?.[5])) continue;

    const rawModel = s.model || defaultModel || 'unknown';
    let pricing = models.get(rawModel);
    if (!pricing) {
      pricing = resolveModelPricing(rawModel);
      models.set(rawModel, pricing);
    }
    const parts = splitUsage(usage);
    const project = data.projects[s.project];
    const timeFromTurn = !!(ownedTurn && s.started && s.started > s.time);
    const ev: TokenEvent = {
      timestamp: timeFromTurn ? s.started! : s.time,
      tool: 'codex', provider: rawModel === 'unknown' ? 'openai' : pricing.provider,
      model: pricing.model, rawModel,
      sessionId: s.session, requestId: requestKey(s, ++seq, stem),
      projectHash: project.hash, projectName: project.name,
      ...parts,
      costUsd: estimateCost(pricing.model, parts).costUsd,
    };
    if (timeFromTurn) ev.timeFromTurn = true;
    if (incompleteRequests) {
      ev.incompleteRequests = true;
      if (oldTime && delta && delta[5] > (last?.[5] ?? 0) && last?.[5]) ev.rollupStart = oldTime;
    }
    events.push(ev);
  }
  return events;
}
