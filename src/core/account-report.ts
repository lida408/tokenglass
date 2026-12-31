import { buildReport, deduplicateEvents, type BuildReportOptions } from './analytics.js';
import type { AccountReading, ScannedToolStatus, TokenEvent, TokenReport } from '../types/report.js';

function instant(day: string, options: BuildReportOptions) {
  const zone = options.useUtc ? 'UTC' : options.calendar;
  const suffix = zone === 'UTC' ? 'Z' : zone === 'Asia/Shanghai' ? '+08:00' : '';
  return new Date(day + 'T00:00:00' + suffix).toISOString();
}

function utcDateKey(timestamp: string): string | null {
  const ms = Date.parse(timestamp);
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null;
}

function bucket(day: string, tokens:number, options:BuildReportOptions): TokenEvent {
  const timestamp = instant(day,options);
  return { timestamp, rollupStart:timestamp, accountBucket:true,
    tool:'codex', model:'codex-account', provider:'openai', projectHash:'account-codex',
    projectName:'Codex · Account', sessionId:'', requestId:'account:'+day,
    inputTokens:0,outputTokens:0,cacheReadTokens:0,cacheWriteTokens:0,
    unclassifiedTokens:tokens,costUsd:0 };
}

/**
 * Replace the entire local Codex stream, never add account volume to it.
 * The independent local report carries model / project / price / hour detail.
 */
export function buildUsageReport(
  events: TokenEvent[], sources: ScannedToolStatus[], opts: BuildReportOptions,
  account?: AccountReading | null,
): TokenReport {
  const now = opts.now ?? new Date();
  const options = {...opts, now};
  const relevant = !options.models?.length && (!options.tools?.length || options.tools.includes('codex'));
  const active = relevant && account != null;
  const distinct = active && options.originalEventCount === undefined ? deduplicateEvents(events) : events;
  const baseOpts = active ? {...options,originalEventCount:options.originalEventCount ?? events.length} : options;
  const local = buildReport(distinct,sources,baseOpts);
  if (relevant && account === null) local.meta.accountUnavailable = true;
  if (!active || !account) return local;
  const { summary, dailyUsageBuckets, cached, readAt } = account;
  const all = options.range === 'all';
  const datedTokens = dailyUsageBuckets.reduce((n,d) => n+d.tokens,0);
  const utcNowDate = now.toISOString().slice(0, 10);
  const maxUtcDate = utcNowDate > local.meta.endDate ? utcNowDate : local.meta.endDate;
  const earliestOfficialDay = dailyUsageBuckets.find(d => d.tokens > 0)?.startDate ?? dailyUsageBuckets[0]?.startDate;
  const onlyCodex = options.tools?.length === 1 && options.tools[0] === 'codex';
  const isCoveredViaCodex = (e: TokenEvent) => {
    if (!e.viaCodex) return false;
    if (!earliestOfficialDay) return true;
    const day = utcDateKey(e.timestamp);
    return day === null || day >= earliestOfficialDay;
  };
  const nonCodex = onlyCodex
    ? []
    : distinct.filter(e => {
        if (e.tool === 'codex' || isCoveredViaCodex(e)) return false;
        const ms = Date.parse(e.timestamp);
        return Number.isFinite(ms) && ms <= now.getTime();
      });
  // Official Codex daily buckets are UTC-aligned. In negative UTC offsets (e.g. evening EST),
  // a newly opened UTC day can be 1 calendar day ahead of local.meta.endDate; allow it in
  // range:'all' (and in range:'year' when shifting endDate by 1 day cannot drop startDate data).
  const canExtendYear = options.range === 'year' && maxUtcDate > local.meta.endDate &&
    (!earliestOfficialDay || earliestOfficialDay > local.meta.startDate) &&
    !nonCodex.some(e => {
      const day = utcDateKey(e.timestamp);
      return day !== null && day <= local.meta.startDate;
    });
  const maxBucketDate = (all || canExtendYear) ? maxUtcDate : local.meta.endDate;
  const days = dailyUsageBuckets.filter(d => d.tokens > 0 && d.startDate <= maxBucketDate &&
    (all || d.startDate >= local.meta.startDate));
  const dailyTotal = days.reduce((n,d) => n+d.tokens,0);
  if ((!all && !dailyUsageBuckets.length) || datedTokens > summary.lifetimeTokens ||
      (all && dailyTotal !== datedTokens)) {
    local.meta.accountUnavailable = true;
    return local;
  }
  const fullPeriod = all || (dailyTotal === summary.lifetimeTokens && options.range === 'year');
  const official = days.map(d => bucket(d.startDate,d.tokens,options));
  const remainder = all ? summary.lifetimeTokens - dailyTotal : 0;
  if (remainder) {
    // A missing bucket must not create a synthetic peak on the sync date.
    const aggregate = bucket(local.meta.endDate,remainder,options);
    aggregate.requestId = 'account:undated';
    aggregate.undated = true;
    official.push(aggregate);
  }
  const lastOfficialDay = days.at(-1)?.startDate;
  const primaryNow = lastOfficialDay && lastOfficialDay > local.meta.endDate
    ? new Date(Math.max(now.getTime(), Date.parse(instant(lastOfficialDay, options))))
    : now;
  const nonCodexTasks = options.tasks?.filter(t => {
    if (t.tool === 'codex') return false;
    const ms = Date.parse(t.completedAt);
    return Number.isFinite(ms) && ms <= now.getTime();
  });
  const primary = buildReport([...nonCodex,...official],sources,{
    ...baseOpts, now: primaryNow, tasks: nonCodexTasks,
  });
  if (primaryNow !== now) primary.meta.generatedAt = now.toISOString();
  const codexTotal = fullPeriod ? summary.lifetimeTokens : dailyTotal;
  const localCodexTotal = local.byTool.find(t => t.tool === 'codex')?.totalTokens ?? 0;
  primary.meta.account = {summary, readAt, cached, datedTokens, fullPeriod,
    bucketCount:dailyUsageBuckets.length, codexTotal, localCodexTotal};
  primary.meta.account.routedTokens = Math.max(0,local.summary.totalTokens-localCodexTotal+codexTotal-primary.summary.totalTokens);
  primary.meta.availableTools = [...new Set(['codex' as const,...(local.meta.availableTools ?? [])])];
  primary.meta.totalEventsRaw = local.meta.totalEventsRaw;
  primary.meta.uniqueEvents = local.meta.uniqueEvents;
  primary.localDetail = local;
  if (onlyCodex && fullPeriod) {
    const s=primary.summary;
    s.longestStreak=summary.longestStreakDays ?? s.longestStreak;
    s.currentStreak=summary.currentStreakDays ?? s.currentStreak;
    if (summary.peakDailyTokens != null && summary.peakDailyTokens > 0) {
      const matched=days.find(d => d.tokens === summary.peakDailyTokens);
      s.peakDay={date:matched?.startDate ?? '',totalTokens:summary.peakDailyTokens,
        costUsd:0,sessions:0,topModel:'codex-account'};
    }
  }
  const otherTask = primary.summary.longestTask;
  if (fullPeriod && summary.longestRunningTurnSec) {
    const durationMs=summary.longestRunningTurnSec*1000;
    if (!otherTask || durationMs >= otherTask.durationMs) {
      const detail=local.summary.longestTask;
      const date=detail?.tool==='codex' && Math.floor(detail.durationMs/1000) === summary.longestRunningTurnSec
        ? detail.date : '';
      primary.summary.longestTask={tool:'codex',durationMs,date,source:'account'};
    }
  } else {
    primary.summary.longestTask=local.summary.longestTask;
  }
  return primary;
}
