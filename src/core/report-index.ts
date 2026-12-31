import type { TokenEvent } from '../types/report.js';
import { deduplicateEvents } from './analytics.js';
import type { ScanAllResult } from './scanners/index.js';

/**
 * Server snapshots are immutable until a refresh. Filter by the same dimensions
 * the report exposes. Compact only homogeneous requests, after deduplication.
 * Local and UTC (also Beijing) hour boundaries and as-of cutoffs cannot be crossed.
 */
export interface IndexedEvent extends TokenEvent {
  groupedRequests?: number;
}

export interface ReportIndex extends ScanAllResult {
  rawCount: number;
  uniqueCount: number;
  asOf: Date;
}

export function indexScan(scan: ScanAllResult, asOf: Date, reference?: string): ReportIndex {
  const unique = deduplicateEvents(scan.events);
  const events: IndexedEvent[] = [];
  const buckets = new Map<string, IndexedEvent>();
  const cutoff = reference ? new Date(reference).getTime() : NaN;
  let previousHour = '';
  for (const e of unique) {
    if (e.rollupStart || e.timeFromTurn || e.unclassifiedTokens || e.incompleteRequests ||
        e.cacheWriteTokens || !(e.costUsd > 0) || !e.timestamp.endsWith('Z')) {
      events.push(e);
      continue;
    }
    const utcHour = e.timestamp.slice(0, 13);
    if (utcHour !== previousHour) {
      buckets.clear();
      previousHour = utcHour;
    }
    const time = new Date(e.timestamp);
    const stamp = time.getTime();
    // Split by local hour as well for time zones with half-hour or quarter-hour offsets.
    const key = JSON.stringify([e.tool, e.sessionId, e.projectHash, e.model, e.provider,
      time.getDate(), time.getHours(), stamp <= cutoff, stamp <= asOf.getTime(), !!e.reasoningTokens,!!e.viaCodex]);
    const bucket = buckets.get(key);
    if (!bucket) {
      const row: IndexedEvent = { ...e, requestId: undefined, groupedRequests: 1 };
      events.push(row);
      buckets.set(key, row);
    } else {
      bucket.groupedRequests!++;
      bucket.inputTokens += e.inputTokens;
      bucket.outputTokens += e.outputTokens;
      bucket.cacheReadTokens += e.cacheReadTokens;
      if (e.reasoningTokens) bucket.reasoningTokens = (bucket.reasoningTokens ?? 0) + e.reasoningTokens;
      bucket.costUsd += e.costUsd;
    }
  }
  return { events, account:scan.account, tasks: scan.tasks, scannedTools: scan.scannedTools, asOf,
    rawCount: scan.events.length, uniqueCount: unique.length };
}
