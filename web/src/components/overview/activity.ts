import type { DailyPoint, ReportSummary } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import { formatTaskTime } from '@shared/cli/format';
import { formatTokensCompact } from '../../utils/format';

export type Grouping = 'day' | 'week' | 'total';

export function isoDay(day: string) {
  return new Date(day + 'T00:00:00Z');
}

export function weekIndex(day: string) {
  return (isoDay(day).getUTCDay() + 6) % 7;
}

export function monthName(day: string, lang: Lang) {
  const n = Number(day.slice(5, 7));
  return lang === 'zh' ? n + '月' : 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[n - 1];
}

export function shortDay(day: string, lang: Lang) {
  const m = monthName(day, lang);
  const n = Number(day.slice(8, 10));
  return lang === 'zh' ? m + n + '日' : m + ' ' + n;
}

export function periodText(start: string, end: string, lang: Lang) {
  if (start === end) return start;
  return start.slice(0, 4) === end.slice(0, 4) ?
    [shortDay(start, lang), shortDay(end, lang)].join(' – ') : start + ' – ' + end;
}

export function durationParts(ms?: number) {
  if (!ms) return null;
  return { h: Math.floor(ms / 3600000), m: Math.floor(ms / 60000) % 60, s: Math.floor(ms / 1000) % 60 };
}

export const durationLabel = formatTaskTime;

export function splitVolume(n: number, lang: Lang) {
  const compact = formatTokensCompact(n, lang);
  const unit = compact.match(/[亿万KMBT]$/)?.[0] ?? '';
  return { value: unit ? compact.slice(0, -1) : compact, unit };
}

export interface ActivityPoint {
  hour?: string;
  start: string;
  end: string;
  tokens: number;
  requests: number;
  cache: number;
  cost: number;
  active: number;
  unclassified: number;
}

export function groupActivity(days: DailyPoint[], mode: Grouping): ActivityPoint[] {
  const rows: ActivityPoint[] = [];
  for (const day of days) {
    const previous = rows.at(-1);
    const accumulate = mode === 'total' || (mode === 'week' && weekIndex(day.date) !== 0);
    const bucket = accumulate && previous ? { ...previous } : {
      start: day.date, end: day.date, tokens: 0, requests: 0, cache: 0, cost: 0, active: 0, unclassified: 0,
    };
    bucket.end = day.date;
    bucket.tokens += day.totalTokens;
    bucket.cost += day.costUsd;
    bucket.cache += day.cacheReadTokens;
    bucket.requests += day.requests;
    bucket.unclassified += day.unclassifiedTokens ?? 0;
    if (day.totalTokens > 0) bucket.active++;
    if (mode === 'week' && previous && accumulate) rows[rows.length - 1] = bucket;
    else rows.push(bucket);
  }
  return rows;
}

export function streakDates(days: DailyPoint[], summary: ReportSummary) {
  let run = 0, longest = '', current = '';
  for (let i = 0; i < days.length; i++) {
    run = days[i].totalTokens > 0 ? run + 1 : 0;
    if (run === summary.longestStreak && run && !longest) longest = days[i].date;
    if (run > 0) current = days[i].date;
  }
  const span = (end: string, n: number) => {
    const first = days[days.findIndex(d => d.date === end) - n + 1];
    return !n || !end || !first ? null : { start: first.date, end };
  };
  return { longest: span(longest, summary.longestStreak), current: span(current, summary.currentStreak) };
}

/** Quantile colors keep small active days legible in the presence of rare spikes. */
export function heatScale(values: number[]) {
  const active = values.filter(t => t > 0).sort((a, b) => a - b);
  const cuts = [.2, .4, .6, .8].map(p => active[Math.floor(active.length * p)]);
  return (value: number) => value > 0 ? 1 + cuts.filter(c => value >= c).length : 0;
}

export function formatSigned(n: number) {
  return (n > 0 ? '+' : '') + n.toLocaleString('en-US');
}
