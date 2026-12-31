/**
 * TokenGlass Core Analytics, Deduplication, Privacy Masking & Archetype Engine.
 * Pure TypeScript (zero Node.js dependencies) so reports can be analyzed,
 * validated, or privacy-masked identically on server, CLI, or browser.
 */

import type { IndexedEvent } from './report-index.js';
import type {
  ArchetypeId,
  ArchetypeInfo,
  DailyPoint,
  FunEquivalents,
  HeatmapIntensity,
  LongestTask,
  HourlyCell,
  ModelBreakdown,
  PeakDayInfo,
  ProjectBreakdown,
  ProviderBreakdown,
  ProviderId,
  ReportFilterOptions,
  ReportMode,
  ScannedToolStatus,
  TimeRange,
  TokenEvent,
  TokenReport,
  ToolBreakdown,
  ToolId,
} from '../types/report.js';
import {
  resolveCultivationStatus,
} from './cultivation.js';
import {
  MODEL_PRICING_MAP,
  estimateCost,
  getProviderLabel,
  getToolLabel,
  resolveModelPricing,
} from './pricing.js';

export const ARCHETYPES: Record<ArchetypeId, ArchetypeInfo> = {
  'midnight-alchemist': {
    id: 'midnight-alchemist',
    titleEn: 'Midnight Alchemist',
    titleZh: '深夜炼丹师',
    taglineEn: 'Transmuting late-night caffeine and cached context into shipped code after 10 PM.',
    taglineZh: '深夜十点后的咖啡因与高命中缓存，正是你把灵感炼成代码的黄金时刻。',
    stampEn: 'CERTIFIED NIGHT OWL',
    stampZh: '认证深夜炼丹师',
    badgeIcon: 'Moon',
    accentColor: '#10B981',
  },
  'dawn-artisan': {
    id: 'dawn-artisan',
    titleEn: 'Dawn Artisan',
    titleZh: '破晓工匠',
    taglineEn: 'Shipping clean commits before the rest of the world finishes its first coffee.',
    taglineZh: '当世界还在冲第一杯咖啡时，你已经合完了今天的第一个 PR。',
    stampEn: 'EARLY BIRD BUILDER',
    stampZh: '认证破晓工匠',
    badgeIcon: 'Sunrise',
    accentColor: '#F59E0B',
  },
  'cache-wizard': {
    id: 'cache-wizard',
    titleEn: 'Cache Sorcerer',
    titleZh: '缓存省钱大师',
    taglineEn: 'Master of prompt cache hits — bending context reuse to slash API bills in half.',
    taglineZh: '深谙提示词缓存复用的炼金术，用超高命中率把账单砍到骨折。',
    stampEn: 'CACHE SORCERER',
    stampZh: '认证缓存大师',
    badgeIcon: 'Sparkles',
    accentColor: '#34D399',
  },
  'polyglot-architect': {
    id: 'polyglot-architect',
    titleEn: 'Polyglot Architect',
    titleZh: '多模型架构师',
    taglineEn: 'Orchestrating Claude, GPT, Gemini, and DeepSeek like a symphonic engineering studio.',
    taglineZh: '左手 Claude 右手 Codex，多厂商多模型切换如交响乐指挥家般丝滑。',
    stampEn: 'MULTI-MODEL PRO',
    stampZh: '多模型指挥官',
    badgeIcon: 'Layers',
    accentColor: '#38BDF8',
  },
  'reasoning-monk': {
    id: 'reasoning-monk',
    titleEn: 'Reasoning Monk',
    titleZh: '深度推理苦行僧',
    taglineEn: 'Favoring heavyweight reasoning & frontier models for the hardest architectural puzzles.',
    taglineZh: '偏爱重型推理与旗舰模型，专挑最难的底层架构与硬骨头下手。',
    stampEn: 'DEEP THINKER',
    stampZh: '深度推理专家',
    badgeIcon: 'Brain',
    accentColor: '#A78BFA',
  },
  'marathon-shipper': {
    id: 'marathon-shipper',
    titleEn: 'Marathon Shipper',
    titleZh: '马拉松交付王',
    taglineEn: 'Relentless day-after-day consistency turning steady token flow into compounding software.',
    taglineZh: '日复一日的稳健输出与超长连击，把每一粒 Token 都复利成上线产品。',
    stampEn: 'UNSTOPPABLE STREAK',
    stampZh: '连击交付王者',
    badgeIcon: 'Flame',
    accentColor: '#FB923C',
  },
  'sprint-berserker': {
    id: 'sprint-berserker',
    titleEn: 'Sprint Berserker',
    titleZh: '冲刺狂战士',
    taglineEn: 'Quiet until inspiration strikes — then unleashing volcanic multi-million-token shipping bursts.',
    taglineZh: '平日蓄力，灵感一来便开启百万 Token 级的火山爆发式冲刺。',
    stampEn: 'HIGH-OUTPUT SPRINTER',
    stampZh: '极限冲刺狂魔',
    badgeIcon: 'Zap',
    accentColor: '#F43F5E',
  },
  'context-titan': {
    id: 'context-titan',
    titleEn: 'Context Titan',
    titleZh: '上下文泰坦',
    taglineEn: 'Feeding entire repositories into frontier windows and emerging with working systems.',
    taglineZh: '整库喂进上下文窗口，谈笑间重构整片代码江山。',
    stampEn: 'CONTEXT TITAN',
    stampZh: '上下文巨兽',
    badgeIcon: 'Cpu',
    accentColor: '#10B981',
  },
};

const GREEK_CODENAMES = [
  'alpha',
  'beta',
  'gamma',
  'delta',
  'epsilon',
  'zeta',
  'eta',
  'theta',
  'iota',
  'kappa',
  'lambda',
  'mu',
  'nu',
  'xi',
  'omicron',
  'pi',
  'rho',
  'sigma',
  'tau',
  'upsilon',
  'phi',
  'chi',
  'psi',
  'omega',
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function eventTotalTokens(e: TokenEvent): number {
  return (
    Math.max(0, e.inputTokens) +
    Math.max(0, e.outputTokens) +
    Math.max(0, e.cacheReadTokens) +
    Math.max(0, e.cacheWriteTokens) +
    Math.max(0, e.unclassifiedTokens ?? 0)
  );
}

type Calendar = NonNullable<ReportFilterOptions['calendar']>;

// All supported log timestamps are from 2020 onwards. Shanghai has no DST in this period.
// Keep local civil dates independent of host offset and calendar iteration independent of DST.
function civilDate(value: string | Date, calendar: Calendar) {
  const date = new Date(value);
  if (calendar === 'Asia/Shanghai') date.setTime(date.getTime() + 8 * 3_600_000);
  return date;
}

function civilKey(value: string | Date, calendar: Calendar) {
  return formatDateKey(civilDate(value, calendar), calendar !== 'local');
}

function formatDateKey(d: Date, useUtc: boolean): string {
  const y = useUtc ? d.getUTCFullYear() : d.getFullYear();
  const m = String((useUtc ? d.getUTCMonth() : d.getMonth()) + 1).padStart(2, '0');
  const day = String(useUtc ? d.getUTCDate() : d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateKeyUTC(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function addDaysUTC(base: Date, delta: number): Date {
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + delta));
}

function bucketIntensity(value: number, maxVal: number): HeatmapIntensity {
  if (value <= 0 || maxVal <= 0) return 0;
  const ratio = value / maxVal;
  if (ratio < 0.18) return 1;
  if (ratio < 0.42) return 2;
  if (ratio < 0.72) return 3;
  return 4;
}

/**
 * Deduplicates raw scanned events:
 * 1. If `requestId` is present, deduplicates on `(tool, requestId)` keeping the event
 *    with the largest token total (critical for streaming logs like Claude Code JSONL).
 * 2. Otherwise deduplicates on composite `(tool, sessionId, timestamp, model, token counts)`.
 */
export function deduplicateEvents(events: TokenEvent[]): TokenEvent[] {
  const byKey = new Map<string, TokenEvent>();

  for (const ev of events) {
    const total = eventTotalTokens(ev);
    if (total <= 0) continue;

    const key =
      ev.requestId && ev.requestId.trim()
        ? `req:${ev.tool}:${ev.requestId.trim()}`
        : `cmp:${ev.tool}:${ev.sessionId}:${ev.timestamp}:${ev.model}:${ev.inputTokens}:${ev.outputTokens}:${ev.cacheReadTokens}:${ev.cacheWriteTokens}:${ev.unclassifiedTokens ?? 0}`;

    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, ev);
    } else {
      const existingTotal = eventTotalTokens(existing);
      if (
        total > existingTotal ||
        (total === existingTotal && ev.timestamp > existing.timestamp)
      ) {
        byKey.set(key, ev);
      }
    }
  }

  return Array.from(byKey.values()).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

function getRangeWindow(
  range: TimeRange,
  now: Date,
  events: TokenEvent[],
  calendar: Calendar,
  tasks?: ReportFilterOptions['tasks'],
): { startDate: Date; endDate: Date } {
  const endDateKey = civilKey(now, calendar);
  const endDate = parseDateKeyUTC(endDateKey);

  if (range === 'today') {
    return { startDate: endDate, endDate };
  }
  if (range === '7d') {
    return { startDate: addDaysUTC(endDate, -6), endDate };
  }
  if (range === '30d') {
    return { startDate: addDaysUTC(endDate, -29), endDate };
  }
  if (range === '90d') {
    return { startDate: addDaysUTC(endDate, -89), endDate };
  }
  if (range === 'year') {
    return { startDate: addDaysUTC(endDate, -364), endDate };
  }

  // The reporting window must never truncate history to fit a chart.
  let earliest = now.toISOString();
  for (const ev of events) {
    const stamp = ev.rollupStart || ev.timestamp;
    if (stamp < earliest && Number.isFinite(Date.parse(stamp))) earliest = stamp;
  }
  for (const task of tasks ?? []) {
    if (task.completedAt < earliest && Number.isFinite(Date.parse(task.completedAt))) earliest = task.completedAt;
  }
  return { startDate: parseDateKeyUTC(civilKey(earliest, calendar)), endDate };
}

function selectEvents(events: TokenEvent[], options: ReportFilterOptions & { useUtc?: boolean }) {
  const calendar: Calendar = options.useUtc ? 'UTC' : options.calendar ?? 'local';
  const now = options.now ?? new Date();
  const range = options.range ?? 'year';
  const toolSet = options.tools?.length ? new Set(options.tools) : null;
  const modelSet = options.models?.length ? new Set(options.models.map(m => m.toLowerCase())) : null;
  const scoped = toolSet || modelSet ? events.filter(ev =>
    (!toolSet || toolSet.has(ev.tool)) && (!modelSet || modelSet.has(ev.model.toLowerCase()))) : events;
  const tasks = modelSet ? [] : (options.tasks ?? []).filter(t => !toolSet || toolSet.has(t.tool));
  const { startDate, endDate } = getRangeWindow(range, now, scoped, calendar, tasks);
  const startKey = formatDateKey(startDate, true);
  const endKey = formatDateKey(endDate, true);
  let boundaryTokens = 0;
  const filtered = scoped.filter(ev => {
    const ms = Date.parse(ev.timestamp);
    if (!Number.isFinite(ms)) return false;
    const end = civilKey(ev.timestamp, calendar);
    const start = ev.rollupStart ? civilKey(ev.rollupStart, calendar) : end;
    if (end < startKey || start > endKey) return false;
    if (start < startKey || end > endKey || ms > now.getTime()) {
      if (ev.rollupStart && Date.parse(ev.rollupStart) <= now.getTime()) boundaryTokens += eventTotalTokens(ev);
      return false;
    }
    return true;
  });
  let longestTask: LongestTask | null = null;
  const ids = new Set<string>();
  for (const task of tasks) {
    if (!Number.isSafeInteger(task.durationMs) || task.durationMs <= 0) continue;
    const ms = Date.parse(task.completedAt);
    if (!Number.isFinite(ms) || ms > now.getTime()) continue;
    const date = civilKey(task.completedAt, calendar);
    const key = task.tool + ':' + task.id;
    if (date < startKey || date > endKey || ids.has(key)) continue;
    ids.add(key);
    if (!longestTask || task.durationMs > longestTask.durationMs) {
      longestTask = { tool: task.tool, date, durationMs: task.durationMs, source: task.source };
    }
  }
  return { filtered, calendar, startDate, endDate, longestTask, timedTasks: ids.size, boundaryTokens };
}

export function filterEvents(
  events: TokenEvent[],
  options: ReportFilterOptions & { useUtc?: boolean } = {},
): TokenEvent[] {
  return selectEvents(events, options).filtered;
}

export interface ArchetypeSignals {
  nightOwlRatio: number;
  morningRatio: number;
  cacheHitRate: number;
  cacheSavedUsd: number;
  providersCount: number;
  modelsCount: number;
  reasoningShare: number;
  longestStreak: number;
  activeDays: number;
  peakDayShare: number;
  avgTokensPerSession: number;
}

export function classifyArchetype(signals: ArchetypeSignals): ArchetypeInfo {
  if (signals.nightOwlRatio >= 0.3) return ARCHETYPES['midnight-alchemist'];
  if (signals.morningRatio >= 0.32) return ARCHETYPES['dawn-artisan'];
  if (signals.cacheHitRate >= 0.72 && signals.cacheSavedUsd >= 25) {
    return ARCHETYPES['cache-wizard'];
  }
  if (signals.providersCount >= 3 && signals.modelsCount >= 5) {
    return ARCHETYPES['polyglot-architect'];
  }
  if (signals.reasoningShare >= 0.38) return ARCHETYPES['reasoning-monk'];
  if (signals.longestStreak >= 14 || signals.activeDays >= 60) {
    return ARCHETYPES['marathon-shipper'];
  }
  if (signals.peakDayShare >= 0.22 && signals.activeDays >= 4) {
    return ARCHETYPES['sprint-berserker'];
  }
  return ARCHETYPES['context-titan'];
}

export function computeFunEquivalents(
  totalTokens: number,
  outputTokens: number,
  totalCostUsd: number,
): FunEquivalents {
  const novelsRead = totalTokens > 0 ? Math.max(1, Math.round(totalTokens / 250_000)) : 0;
  const codeLinesApprox = outputTokens > 0 ? Math.max(1, Math.round(outputTokens / 12)) : 0;
  const coffeeCups = totalCostUsd > 0 ? Math.max(1, Math.round(totalCostUsd / 5.5)) : 0;
  const bookPages = totalTokens > 0 ? Math.max(1, Math.round(totalTokens / 350)) : 0;
  const kwhEst = totalTokens > 0 ? Math.max(0.01, round2((totalTokens / 1_000_000) * 0.048)) : 0;
  const phoneCharges = kwhEst > 0 ? Math.max(1, Math.round(kwhEst / 0.015)) : 0;

  const kwhStr = kwhEst.toLocaleString('en-US', {
    minimumFractionDigits: kwhEst >= 100 ? 1 : 2,
    maximumFractionDigits: kwhEst >= 100 ? 1 : 2,
  });

  return {
    novelsRead,
    novelReferenceEn: 'copies of Dune',
    novelReferenceZh: '本《沙丘》小说',
    codeLinesApprox,
    coffeeCups,
    bookPages,
    co2OrEnergyNote: `≈ ${kwhStr} kWh inference energy (~${phoneCharges.toLocaleString('en-US')} smartphone charges)`,
    co2OrEnergyNoteZh: `≈ 消耗 ${kwhStr} 度推理电量（约等于给手机充满 ${phoneCharges.toLocaleString('en-US')} 次）`,
  };
}

export interface BuildReportOptions extends ReportFilterOptions {
  mode?: ReportMode;
  useUtc?: boolean;
  /** Supplied only with a previously deduplicated server snapshot. */
  originalEventCount?: number;
  uniqueEventCount?: number;
}

/**
 * Compiles raw scanned TokenEvents into a complete, UI- & CLI-ready TokenReport.
 */
export function buildReport(
  rawEvents: TokenEvent[],
  scannedTools: ScannedToolStatus[],
  options: BuildReportOptions = {},
): TokenReport {
  const range: TimeRange = options.range ?? 'year';
  const mode: ReportMode = options.mode ?? 'local';
  const privacySafe = Boolean(options.privacySafe);
  const now = options.now ?? new Date();
  const dedupedAll = options.originalEventCount === undefined ? deduplicateEvents(rawEvents) : rawEvents;
  const { filtered, calendar, startDate, endDate, longestTask, timedTasks, boundaryTokens } =
    selectEvents(dedupedAll, { ...options, range, now });
  const useUtc = calendar !== 'local';

  // Build contiguous calendar map
  interface DayAcc {
    date: string;
    unclassifiedTokens: number;
    totalTokens: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    costUsd: number;
    cacheSavedUsd: number;
    sessions: Set<string>;
    requests: number;
    modelTokens: Map<string, number>;
    toolTokens: Map<ToolId, number>;
  }

  const dayMap = new Map<string, DayAcc>();
  const cursorDate = new Date(startDate.getTime());
  while (cursorDate <= endDate) {
    const key = formatDateKey(cursorDate, true);
    dayMap.set(key, {
      date: key,
      unclassifiedTokens: 0,
      totalTokens: 0,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0,
      cacheSavedUsd: 0,
      sessions: new Set(),
      requests: 0,
      modelTokens: new Map(),
      toolTokens: new Map(),
    });
    cursorDate.setUTCDate(cursorDate.getUTCDate() + 1);
  }

  // 7x24 circadian accumulator
  const hourlyRaw: { tokens: number; cost: number; requests: number }[][] = Array.from(
    { length: 7 },
    () => Array.from({ length: 24 }, () => ({ tokens: 0, cost: 0, requests: 0 })),
  );

  // Dimension accumulators
  const modelMap = new Map<
    string,
    {
      model: string;
      displayName: string;
      provider: ProviderId;
      totalTokens: number;
      inputTokens: number;
      outputTokens: number;
      cacheReadTokens: number;
      cacheWriteTokens: number;
      costUsd: number;
      cacheSavedUsd: number;
      requests: number;
    }
  >();

  const toolMap = new Map<
    ToolId,
    {
      tool: ToolId;
      totalTokens: number;
      costUsd: number;
      cacheSavedUsd: number;
      sessions: Set<string>;
      requests: number;
      modelTokens: Map<string, number>;
    }
  >();

  const projectMap = new Map<
    string,
    {
      projectHash: string;
      projectName: string;
      totalTokens: number;
      costUsd: number;
      cacheSavedUsd: number;
      sessions: Set<string>;
      modelTokens: Map<string, number>;
      toolTokens: Map<ToolId, number>;
      lastActive: string;
    }
  >();

  const allSessions = new Set<string>();
  let sessionTokens = 0;
  let totalTokens = 0;
  let totalInput = 0;
  let totalOutput = 0;
  let totalCacheRead = 0;
  let totalCacheWrite = 0;
  let unclassifiedTokens = 0;
  let turnDatedTokens = 0;
  let rollupTokens = 0;
  let undatedTokens = 0;
  let fallbackPricedTokens = 0;
  let totalRequests = 0;
  let includedEvents = 0;
  let reasoningTokens = 0;
  let totalCostUsd = 0;
  let totalUncachedUsd = 0;
  let totalCacheSavedUsd = 0;
  let reasoningTokensTotal = 0;
  let nightTokens = 0;
  let morningTokens = 0;
  let weekendTokens = 0;

  const pricingCache = new Map<string, ReturnType<typeof resolveModelPricing>>();
  for (const ev of filtered) {
    let pricing = pricingCache.get(ev.model);
    if (!pricing) {
      pricing = resolveModelPricing(ev.model);
      pricingCache.set(ev.model, pricing);
    }
    const est = estimateCost(pricing.model, {
      inputTokens: ev.inputTokens,
      outputTokens: ev.outputTokens,
      cacheReadTokens: ev.cacheReadTokens,
      cacheWriteTokens: ev.cacheWriteTokens,
    });
    const evCost = ev.costUsd > 0 ? ev.costUsd : est.costUsd;
    const evSaved =
      ev.cacheReadTokens > 0 ? Math.max(0, est.uncachedCostUsd - est.costUsd) : 0;
    const evUncached = evCost + evSaved;
    const evTokens = eventTotalTokens(ev);
    const weight = (options.uniqueEventCount !== undefined && (ev as IndexedEvent).groupedRequests) || 1;
    includedEvents += weight;
    const requests = ev.rollupStart || ev.incompleteRequests ? 0 : weight;
    totalRequests += requests;
    reasoningTokens += Math.min(ev.reasoningTokens || 0, ev.outputTokens);
    unclassifiedTokens += ev.unclassifiedTokens ?? 0;
    if (ev.timeFromTurn) turnDatedTokens += evTokens;
    if (ev.rollupStart) rollupTokens += evTokens;
    if (!MODEL_PRICING_MAP.has(ev.model)) fallbackPricedTokens += evTokens - (ev.unclassifiedTokens ?? 0);
    const sessionKey = `${ev.tool}:${ev.sessionId || 'default'}`;

    if (!ev.accountBucket) {
      allSessions.add(sessionKey);
      sessionTokens += evTokens;
    }
    totalTokens += evTokens;
    totalInput += ev.inputTokens;
    totalOutput += ev.outputTokens;
    totalCacheRead += ev.cacheReadTokens;
    totalCacheWrite += ev.cacheWriteTokens;
    totalCostUsd += evCost;
    totalUncachedUsd += evUncached;
    totalCacheSavedUsd += evSaved;

    if (pricing.isReasoning || (ev.reasoningTokens && ev.reasoningTokens > 0)) {
      reasoningTokensTotal += evTokens;
    }

    const d = civilDate(ev.timestamp, calendar);
    const dayKey = formatDateKey(d, useUtc);
    const dow = useUtc ? d.getUTCDay() : d.getDay();
    const hour = useUtc ? d.getUTCHours() : d.getHours();

    // A thread summary establishes at most a day, never a precise hour.
    if (!ev.rollupStart) {
      if (hour >= 22 || hour <= 4) nightTokens += evTokens;
      if (hour >= 5 && hour <= 9) morningTokens += evTokens;
      if (dow === 0 || dow === 6) weekendTokens += evTokens;
      const cell = hourlyRaw[dow][hour];
      cell.tokens += evTokens;
      cell.cost += evCost;
      cell.requests += requests;
    }

    const spansDates = ev.undated || ev.rollupStart && civilKey(ev.rollupStart, calendar) !== dayKey;
    if (spansDates) undatedTokens += evTokens;
    const dayAcc = spansDates ? undefined : dayMap.get(dayKey);
    if (dayAcc) {
      dayAcc.totalTokens += evTokens;
      dayAcc.unclassifiedTokens += ev.unclassifiedTokens ?? 0;
      dayAcc.inputTokens += ev.inputTokens;
      dayAcc.outputTokens += ev.outputTokens;
      dayAcc.cacheReadTokens += ev.cacheReadTokens;
      dayAcc.cacheWriteTokens += ev.cacheWriteTokens;
      dayAcc.costUsd += evCost;
      dayAcc.cacheSavedUsd += evSaved;
      if (!ev.accountBucket) dayAcc.sessions.add(sessionKey);
      dayAcc.requests += requests;
      dayAcc.modelTokens.set(
        pricing.model,
        (dayAcc.modelTokens.get(pricing.model) ?? 0) + evTokens,
      );
      dayAcc.toolTokens.set(ev.tool, (dayAcc.toolTokens.get(ev.tool) ?? 0) + evTokens);
    }

    // Model bucket
    let mAcc = modelMap.get(pricing.model);
    if (!mAcc) {
      mAcc = {
        model: pricing.model,
        displayName: pricing.displayName,
        provider: ev.provider,
        totalTokens: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costUsd: 0,
        cacheSavedUsd: 0,
        requests: 0,
      };
      modelMap.set(pricing.model, mAcc);
    }
    mAcc.totalTokens += evTokens;
    mAcc.inputTokens += ev.inputTokens;
    mAcc.outputTokens += ev.outputTokens;
    mAcc.cacheReadTokens += ev.cacheReadTokens;
    mAcc.cacheWriteTokens += ev.cacheWriteTokens;
    mAcc.costUsd += evCost;
    mAcc.cacheSavedUsd += evSaved;
    mAcc.requests += requests;

    // Tool bucket
    let tAcc = toolMap.get(ev.tool);
    if (!tAcc) {
      tAcc = {
        tool: ev.tool,
        totalTokens: 0,
        costUsd: 0,
        cacheSavedUsd: 0,
        sessions: new Set(),
        requests: 0,
        modelTokens: new Map(),
      };
      toolMap.set(ev.tool, tAcc);
    }
    tAcc.totalTokens += evTokens;
    tAcc.costUsd += evCost;
    tAcc.cacheSavedUsd += evSaved;
    if (!ev.accountBucket) tAcc.sessions.add(sessionKey);
    tAcc.requests += requests;
    tAcc.modelTokens.set(pricing.model, (tAcc.modelTokens.get(pricing.model) ?? 0) + evTokens);

    // Project bucket
    let pAcc = projectMap.get(ev.projectHash);
    if (!pAcc) {
      pAcc = {
        projectHash: ev.projectHash,
        projectName: ev.projectName || 'workspace',
        totalTokens: 0,
        costUsd: 0,
        cacheSavedUsd: 0,
        sessions: new Set(),
        modelTokens: new Map(),
        toolTokens: new Map(),
        lastActive: dayKey,
      };
      projectMap.set(ev.projectHash, pAcc);
    }
    pAcc.totalTokens += evTokens;
    pAcc.costUsd += evCost;
    pAcc.cacheSavedUsd += evSaved;
    if (!ev.accountBucket) pAcc.sessions.add(sessionKey);
    pAcc.modelTokens.set(pricing.model, (pAcc.modelTokens.get(pricing.model) ?? 0) + evTokens);
    pAcc.toolTokens.set(ev.tool, (pAcc.toolTokens.get(ev.tool) ?? 0) + evTokens);
    if (dayKey > pAcc.lastActive) pAcc.lastActive = dayKey;
  }

  // Build dailySeries
  const dayList = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const maxDailyTokens = dayList.reduce((m, d) => Math.max(m, d.totalTokens), 0);

  let activeDays = 0;
  let longestStreak = 0;
  let runningStreak = 0;
  let peakDay: PeakDayInfo | null = null;

  const pickTopKey = <K>(map: Map<K, number>, fallback: K): K => {
    let bestKey = fallback;
    let bestVal = -1;
    for (const [k, v] of map.entries()) {
      if (v > bestVal) {
        bestVal = v;
        bestKey = k;
      }
    }
    return bestKey;
  };

  const dailySeries: DailyPoint[] = dayList.map((d) => {
    const topModel = pickTopKey(d.modelTokens, 'unknown');
    const topTool = pickTopKey(d.toolTokens, 'other' as ToolId);
    if (d.totalTokens > 0) {
      activeDays += 1;
      runningStreak += 1;
      if (runningStreak > longestStreak) longestStreak = runningStreak;
      if (!peakDay || d.totalTokens > peakDay.totalTokens) {
        peakDay = {
          date: d.date,
          totalTokens: d.totalTokens,
          costUsd: round2(d.costUsd),
          topModel,
          sessions: d.sessions.size,
        };
      }
    } else {
      runningStreak = 0;
    }

    return {
      date: d.date,
      unclassifiedTokens: d.unclassifiedTokens,
      totalTokens: d.totalTokens,
      inputTokens: d.inputTokens,
      outputTokens: d.outputTokens,
      cacheReadTokens: d.cacheReadTokens,
      cacheWriteTokens: d.cacheWriteTokens,
      costUsd: round2(d.costUsd),
      cacheSavedUsd: round2(d.cacheSavedUsd),
      sessions: d.sessions.size,
      requests: d.requests,
      topModel,
      topTool,
      intensity: bucketIntensity(d.totalTokens, maxDailyTokens),
    };
  });

  // Current streak counting backwards from latest day (allow today to be 0 if yesterday was active)
  let currentStreak = 0;
  let endIdx = dailySeries.length - 1;
  if (endIdx > 0 && dailySeries[endIdx].totalTokens === 0 && dailySeries[endIdx - 1].totalTokens > 0) {
    endIdx -= 1;
  }
  for (let i = endIdx; i >= 0; i--) {
    if (dailySeries[i].totalTokens > 0) currentStreak += 1;
    else break;
  }

  // Hourly matrix
  let maxCellTokens = 0;
  let peakHour = 0;
  let peakDayOfWeek = 0;
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      if (hourlyRaw[d][h].tokens > maxCellTokens) {
        maxCellTokens = hourlyRaw[d][h].tokens;
        peakHour = h;
        peakDayOfWeek = d;
      }
    }
  }
  const hourlyMatrix: HourlyCell[][] = hourlyRaw.map((row, d) =>
    row.map((c, h) => ({
      dayOfWeek: d,
      hour: h,
      totalTokens: c.tokens,
      costUsd: round2(c.cost),
      requests: c.requests,
      intensity: bucketIntensity(c.tokens, maxCellTokens),
    })),
  );

  // Model breakdown
  const byModel: ModelBreakdown[] = Array.from(modelMap.values())
    .map((m) => {
      const promptTokens = m.inputTokens + m.cacheReadTokens + m.cacheWriteTokens;
      return {
        model: m.model,
        displayName: m.displayName,
        provider: m.provider,
        totalTokens: m.totalTokens,
        inputTokens: m.inputTokens,
        outputTokens: m.outputTokens,
        cacheReadTokens: m.cacheReadTokens,
        cacheWriteTokens: m.cacheWriteTokens,
        costUsd: round2(m.costUsd),
        cacheSavedUsd: round2(m.cacheSavedUsd),
        cacheHitRate: promptTokens > 0 ? round4(m.cacheReadTokens / promptTokens) : 0,
        tokenShare: totalTokens > 0 ? round4(m.totalTokens / totalTokens) : 0,
        costShare: totalCostUsd > 0 ? round4(m.costUsd / totalCostUsd) : 0,
        requests: m.requests,
      };
    })
    .sort((a, b) => b.totalTokens - a.totalTokens);

  // Provider breakdown
  const providerAcc = new Map<ProviderId, ProviderBreakdown>();
  for (const m of byModel) {
    const existing = providerAcc.get(m.provider);
    if (!existing) {
      providerAcc.set(m.provider, {
        provider: m.provider,
        displayName: getProviderLabel(m.provider),
        totalTokens: m.totalTokens,
        inputTokens: m.inputTokens,
        outputTokens: m.outputTokens,
        cacheReadTokens: m.cacheReadTokens,
        cacheWriteTokens: m.cacheWriteTokens,
        costUsd: m.costUsd,
        cacheSavedUsd: m.cacheSavedUsd,
        tokenShare: 0,
        costShare: 0,
        modelsCount: 1,
        requests: m.requests,
      });
    } else {
      existing.totalTokens += m.totalTokens;
      existing.inputTokens += m.inputTokens;
      existing.outputTokens += m.outputTokens;
      existing.cacheReadTokens += m.cacheReadTokens;
      existing.cacheWriteTokens += m.cacheWriteTokens;
      existing.costUsd = round2(existing.costUsd + m.costUsd);
      existing.cacheSavedUsd = round2(existing.cacheSavedUsd + m.cacheSavedUsd);
      existing.modelsCount += 1;
      existing.requests += m.requests;
    }
  }
  const byProvider = Array.from(providerAcc.values())
    .map((p) => ({
      ...p,
      tokenShare: totalTokens > 0 ? round4(p.totalTokens / totalTokens) : 0,
      costShare: totalCostUsd > 0 ? round4(p.costUsd / totalCostUsd) : 0,
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  // Tool breakdown
  const byTool: ToolBreakdown[] = Array.from(toolMap.values())
    .map((t) => ({
      tool: t.tool,
      displayName: getToolLabel(t.tool),
      totalTokens: t.totalTokens,
      costUsd: round2(t.costUsd),
      cacheSavedUsd: round2(t.cacheSavedUsd),
      tokenShare: totalTokens > 0 ? round4(t.totalTokens / totalTokens) : 0,
      costShare: totalCostUsd > 0 ? round4(t.costUsd / totalCostUsd) : 0,
      sessions: t.sessions.size,
      requests: t.requests,
      topModel: pickTopKey(t.modelTokens, 'unknown'),
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  // Project breakdown (sorted by burn; deterministic masked codenames)
  const sortedProjects = Array.from(projectMap.values()).sort(
    (a, b) => b.totalTokens - a.totalTokens,
  );
  const byProject: ProjectBreakdown[] = sortedProjects.map((p, idx) => {
    const suffix = GREEK_CODENAMES[idx] ?? String(idx + 1);
    const maskedName = `project-${suffix}`;
    return {
      projectHash: p.projectHash,
      projectName: privacySafe ? maskedName : p.projectName,
      maskedName,
      totalTokens: p.totalTokens,
      costUsd: round2(p.costUsd),
      cacheSavedUsd: round2(p.cacheSavedUsd),
      tokenShare: totalTokens > 0 ? round4(p.totalTokens / totalTokens) : 0,
      sessions: p.sessions.size,
      topModel: pickTopKey(p.modelTokens, 'unknown'),
      topTool: pickTopKey(p.toolTokens, 'other' as ToolId),
      lastActive: p.lastActive,
    };
  });

  const totalPromptTokens = totalInput + totalCacheRead + totalCacheWrite;
  const cacheHitRate = totalPromptTokens > 0 ? round4(totalCacheRead / totalPromptTokens) : 0;
  const timedTokens = totalTokens - rollupTokens;
  const nightOwlRatio = timedTokens > 0 ? round4(nightTokens / timedTokens) : 0;
  const morningRatio = timedTokens > 0 ? round4(morningTokens / timedTokens) : 0;
  const weekendRatio = timedTokens > 0 ? round4(weekendTokens / timedTokens) : 0;
  const reasoningShare = totalTokens > 0 ? round4(reasoningTokensTotal / totalTokens) : 0;
  const peakDayShare =
    peakDay && totalTokens > 0 ? round4((peakDay as PeakDayInfo).totalTokens / totalTokens) : 0;
  const totalSessions = allSessions.size;
  const avgTokensPerSession = totalSessions > 0 ? Math.round(sessionTokens / totalSessions) : 0;
  const avgTokensPerActiveDay = activeDays > 0 ? Math.round((totalTokens - undatedTokens) / activeDays) : 0;

  const archetype = classifyArchetype({
    nightOwlRatio,
    morningRatio,
    cacheHitRate,
    cacheSavedUsd: round2(totalCacheSavedUsd),
    providersCount: byProvider.length,
    modelsCount: byModel.length,
    reasoningShare,
    longestStreak,
    activeDays,
    peakDayShare,
    avgTokensPerSession,
  });

  const cultivation = resolveCultivationStatus(totalTokens);
  const funEquivalents = computeFunEquivalents(totalTokens, totalOutput, round2(totalCostUsd));
  const hitPct = Math.round(cacheHitRate * 100);
  const roundedSaved = round2(totalCacheSavedUsd);
  const savedFormatted = roundedSaved.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const formatZhCount = (n: number) =>
    n >= 100_000_000
      ? `${(n / 100_000_000).toLocaleString('en-US', {
          minimumFractionDigits: n >= 1_000_000_000 ? 1 : 2,
          maximumFractionDigits: n >= 1_000_000_000 ? 1 : 2,
        })} 亿`
      : n >= 10_000
        ? `${(n / 10_000).toLocaleString('en-US', {
            maximumFractionDigits: 1,
          })} 万`
        : n.toLocaleString('en-US');
  const totalZh = formatZhCount(totalTokens);
  const accountOnly = totalTokens > 0 && byModel.length === 1 && byModel[0].model === 'codex-account';
  const peakDayInfo = peakDay as PeakDayInfo | null;

  const report: TokenReport = {
    version: '1.0',
    meta: {
      generatedAt: now.toISOString(),
      range,
      startDate: dailySeries[0]?.date ?? formatDateKey(startDate, true),
      endDate: dailySeries[dailySeries.length - 1]?.date ?? formatDateKey(endDate, true),
      mode,
      scannedTools: scannedTools.map((t) => ({ ...t, pathsChecked: [...t.pathsChecked] })),
      privacySafe,
      totalEventsRaw: options.originalEventCount ?? rawEvents.length,
      uniqueEvents: options.uniqueEventCount ?? dedupedAll.length,
      calendar,
      timeZone: calendar === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : calendar,
      selectedTool: options.tools?.length === 1 ? options.tools[0] : undefined,
      availableTools: [...new Set(dedupedAll.map(e => e.tool))].sort(),
      totalEventsDeduped: includedEvents,
    },
    summary: {
      totalTokens,
      inputTokens: totalInput,
      outputTokens: totalOutput,
      cacheReadTokens: totalCacheRead,
      cacheWriteTokens: totalCacheWrite,
      totalCostUsd: round2(totalCostUsd),
      uncachedCostUsd: round2(totalUncachedUsd),
      cacheSavedUsd: roundedSaved,
      cacheHitRate,
      activeDays,
      totalDaysInRange: dailySeries.length,
      longestStreak,
      currentStreak,
      peakDay,
      totalSessions,
      totalRequests,
      longestTask,
      timedTasks,
      reasoningTokens,
      unclassifiedTokens,
      rollupTokens,
      undatedTokens,
      boundaryTokens,
      fallbackPricedTokens,
      turnDatedTokens,
    },
    dailySeries,
    hourlyMatrix,
    byModel,
    byProvider,
    byTool,
    byProject,
    insights: {
      archetype,
      cultivation,
      funEquivalents,
      peakHour,
      peakDayOfWeek,
      nightOwlRatio,
      weekendRatio,
      avgTokensPerSession,
      avgTokensPerActiveDay,
      mostUsedModel: byModel[0]?.model ?? 'unknown',
      mostUsedTool: byTool[0]?.tool ?? 'other',
      highlightsEn: [
        roundedSaved > 0
          ? `Prompt caching saved $${savedFormatted} (${hitPct}% cache hit rate).`
          : accountOnly
            ? `Tracked ${totalTokens.toLocaleString('en-US')} tokens across ${activeDays} active day(s) (official account summary).`
            : `Tracked ${totalTokens.toLocaleString('en-US')} tokens across ${byModel.length} model(s).`,
        `Cyber Cultivation Rank: ${cultivation.current.realmEn} (${cultivation.current.titleEn}) · ${longestStreak}-day longest streak.`,
        maxCellTokens > 0
          ? `Peak activity hits at ${String(peakHour).padStart(2, '0')}:00 (${Math.round(nightOwlRatio * 100)}% burned after 10 PM).`
          : peakDayInfo
            ? `Peak day reached ${peakDayInfo.totalTokens.toLocaleString('en-US')} tokens${peakDayInfo.date ? ` on ${peakDayInfo.date}` : ''}.`
            : 'No hourly activity breakdown available in this range.',
      ],
      highlightsZh: [
        roundedSaved > 0
          ? `提示词缓存累计节省 $${savedFormatted}（缓存命中率 ${hitPct}%）。`
          : accountOnly
            ? `已统计 ${totalZh} Token，覆盖 ${activeDays} 个活跃日（官方账号汇总）。`
            : `已统计 ${totalZh} Token，覆盖 ${byModel.length} 个模型。`,
        `赛博修仙境界已达「${cultivation.current.realmZh}·${cultivation.stageZh}」（${cultivation.current.titleZh}），最长连续炼丹 ${longestStreak} 天。`,
        maxCellTokens > 0
          ? `编码节奏在 ${String(peakHour).padStart(2, '0')}:00 达到高峰（${Math.round(nightOwlRatio * 100)}% 燃烧在 22:00 后）。`
          : peakDayInfo
            ? `单日峰值达 ${formatZhCount(peakDayInfo.totalTokens)} Token${peakDayInfo.date ? `（${peakDayInfo.date}）` : ''}。`
            : '当前统计范围暂无分时段活跃明细。',
      ],
    },
  };

  return privacySafe ? applyPrivacyMask(report) : report;
}

function redactPathForPrivacy(rawPath: string): string {
  const homeNormalized = rawPath.replace(
    /^(\/Users\/[^/]+|\/home\/[^/]+|[A-Za-z]:\\Users\\[^\\]+)/,
    '~',
  );
  if (
    /^~[\\/]\./.test(homeNormalized) ||
    /^~[\\/]Library[\\/]Application Support(?:[\\/]|$)/i.test(homeNormalized) ||
    /^~[\\/]AppData[\\/]Roaming(?:[\\/]|$)/i.test(homeNormalized)
  ) {
    return homeNormalized;
  }
  return '<redacted-dir>';
}

/**
 * Returns a privacy-masked clone of any TokenReport:
 * - sets `meta.privacySafe = true`
 * - replaces every `projectName` with its deterministic `maskedName`
 * - preserves standard `~` home-relative tool paths while redacting any custom or non-home absolute paths
 */
export function applyPrivacyMask(report: TokenReport): TokenReport {
  return {
    ...report,
    ...(report.localDetail ? { localDetail: applyPrivacyMask(report.localDetail) } : {}),
    meta: {
      ...report.meta,
      privacySafe: true,
      scannedTools: report.meta.scannedTools.map((t) => ({
        ...t,
        pathsChecked: t.pathsChecked.map(redactPathForPrivacy),
      })),
    },
    byProject: report.byProject.map((p, idx) => {
      const fallbackMask = `project-${GREEK_CODENAMES[idx] ?? idx + 1}`;
      const masked = /^project-(?:[a-z]+|[0-9]+)$/.test(p.maskedName) ? p.maskedName : fallbackMask;
      return {
        ...p,
        projectName: masked,
        maskedName: masked,
      };
    }),
  };
}

/**
 * Validates an uploaded/imported JSON snapshot as a well-formed TokenReport.
 * Throws a descriptive Error if the structure is invalid.
 */
export function validateImportedReport(payload: unknown): TokenReport {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid TokenReport: root must be a JSON object.');
  }
  const obj = payload as Record<string, unknown>;
  if (obj.version !== '1.0') {
    throw new Error(`Unsupported TokenReport version: ${String(obj.version ?? 'missing')}`);
  }
  if (!obj.meta || typeof obj.meta !== 'object' || Array.isArray(obj.meta)) {
    throw new Error('Invalid TokenReport: missing meta object.');
  }
  const meta = obj.meta as Record<string, unknown>;
  if (typeof meta.endDate !== 'string' || meta.endDate.trim() === '') {
    throw new Error('Invalid TokenReport: meta.endDate must be a non-empty string.');
  }
  if (!obj.summary || typeof obj.summary !== 'object' || Array.isArray(obj.summary)) {
    throw new Error('Invalid TokenReport: missing summary object.');
  }
  const summary = obj.summary as Record<string, unknown>;
  for (const key of [
    'totalTokens',
    'inputTokens',
    'outputTokens',
    'cacheReadTokens',
    'cacheWriteTokens',
    'currentStreak',
    'totalCostUsd',
    'uncachedCostUsd',
    'cacheSavedUsd',
    'cacheHitRate',
    'activeDays',
    'longestStreak',
    'totalSessions',
    'totalRequests',
  ]) {
    if (typeof summary[key] !== 'number' || !Number.isFinite(summary[key] as number) || Number(summary[key]) < 0) {
      throw new Error(`Invalid TokenReport: summary.${key} must be a finite number.`);
    }
  }
  if (!Array.isArray(obj.dailySeries)) {
    throw new Error('Invalid TokenReport: dailySeries must be an array.');
  }
  if (
    !Array.isArray(obj.hourlyMatrix) ||
    obj.hourlyMatrix.length !== 7 ||
    !obj.hourlyMatrix.every((row) => Array.isArray(row) && row.length === 24)
  ) {
    throw new Error('Invalid TokenReport: hourlyMatrix must be a 7x24 matrix.');
  }
  for (const arrKey of ['byModel', 'byProvider', 'byTool', 'byProject']) {
    if (!Array.isArray(obj[arrKey])) {
      throw new Error(`Invalid TokenReport: ${arrKey} must be an array.`);
    }
  }
  if (!obj.insights || typeof obj.insights !== 'object' || Array.isArray(obj.insights)) {
    throw new Error('Invalid TokenReport: missing insights object.');
  }
  const insights = obj.insights as Record<string, unknown>;
  if (
    !insights.archetype ||
    typeof insights.archetype !== 'object' ||
    Array.isArray(insights.archetype)
  ) {
    throw new Error('Invalid TokenReport: missing insights.archetype.');
  }
  if (
    !insights.funEquivalents ||
    typeof insights.funEquivalents !== 'object' ||
    Array.isArray(insights.funEquivalents)
  ) {
    throw new Error('Invalid TokenReport: missing insights.funEquivalents.');
  }
  const funEquivalents = insights.funEquivalents as Record<string, unknown>;
  for (const key of ['novelsRead', 'codeLinesApprox']) {
    if (
      typeof funEquivalents[key] !== 'number' ||
      !Number.isFinite(funEquivalents[key] as number)
    ) {
      throw new Error(
        `Invalid TokenReport: insights.funEquivalents.${key} must be a finite number.`,
      );
    }
  }
  const report = payload as TokenReport;
  if (report.localDetail !== undefined) {
    if (!report.localDetail || report.localDetail.localDetail !== undefined) throw new Error('Invalid local detail nesting');
    validateImportedReport(report.localDetail);
  }
  if (report.meta.account && (!report.localDetail || !Number.isSafeInteger(report.meta.account.codexTotal) ||
      !Number.isFinite(Date.parse(report.meta.account.readAt)))) throw new Error('Invalid account data');
  const validDate = (date: unknown) => typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date)
    && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
  const count = (n: unknown) => Number.isSafeInteger(n) && Number(n) >= 0;
  const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  if (!validDate(meta.startDate) || !validDate(meta.endDate) || !Array.isArray(meta.scannedTools) ||
      !meta.scannedTools.every(t => t && typeof t.label === 'string' && Array.isArray(t.pathsChecked)
        && t.pathsChecked.every((p: unknown) => typeof p === 'string') && (!t.note || typeof t.note === 'string'))) {
    throw new Error('Invalid TokenReport: dates or scannedTools metadata.');
  }
  if (summary.cacheHitRate as number > 1 || !count(summary.totalTokens) ||
      Object.entries(summary).some(([key,n]) => key.endsWith('Tokens') && !count(n))) {
    throw new Error('Invalid TokenReport: token count or cache hit ratio.');
  }
  if (report.summary.longestTask && (!count(report.summary.longestTask.durationMs) ||
      !(report.summary.longestTask.source === 'account' && !report.summary.longestTask.date) && !validDate(report.summary.longestTask.date))) throw new Error('Invalid TokenReport: longestTask.');
  if (report.summary.peakDay && (!count(report.summary.peakDay.totalTokens) ||
      !(report.meta.account && !report.summary.peakDay.date) && !validDate(report.summary.peakDay.date))) throw new Error('Invalid TokenReport: peakDay.');
  const days = report.dailySeries;
  if (!days.every((d,i) => d && validDate(d.date) && (!i || Date.parse(d.date) - Date.parse(days[i-1].date) === 86400000)
      && [d.totalTokens,d.requests,d.sessions,d.cacheReadTokens,d.inputTokens,d.outputTokens,d.cacheWriteTokens].every(count)
      && finite(d.costUsd)) || (days.length && (days[0].date !== meta.startDate || days.at(-1)!.date !== meta.endDate))) {
    throw new Error('Invalid TokenReport: dailySeries must contain consecutive dates with valid counts.');
  }
  if (!report.hourlyMatrix.every((row, day) => row.every((h, hour) => h && h.dayOfWeek === day &&
        h.hour === hour && count(h.totalTokens) && count(h.requests))) ||
      !report.byProject.every(p => p && typeof p.projectName === 'string' && typeof p.maskedName === 'string' &&
        count(p.totalTokens) && count(p.sessions)) ||
      ![...report.byModel,...report.byTool,...report.byProvider].every(t => t && typeof t.displayName === 'string' &&
        count(t.totalTokens) && count(t.requests) && finite(t.costUsd))) {
    throw new Error('Invalid TokenReport: invalid hourly or breakdown row.');
  }
  // Legacy snapshots may round dimensions independently or include manual
  // entries with no coverage metadata. New snapshots must reconcile exactly.
  if (report.summary.undatedTokens !== undefined) {
    const s = report.summary;
    const classified = s.inputTokens + s.cacheReadTokens + s.cacheWriteTokens + s.outputTokens;
    if (classified + (s.unclassifiedTokens ?? 0) !== s.totalTokens ||
        days.reduce((a,d) => a + d.totalTokens,0) + (s.undatedTokens ?? 0) !== s.totalTokens ||
        [report.byTool,report.byModel,report.byProvider].some(rows =>
          rows.reduce((a,r) => a + r.totalTokens,0) !== s.totalTokens)) {
      throw new Error('Invalid TokenReport: token totals do not reconcile.');
    }
  }
  return report;
}
