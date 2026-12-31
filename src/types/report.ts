/**
 * Shared TokenGlass data contracts.
 * Used across core scanners, analytics engine, HTTP API, CLI, and Web UI.
 * Pure types only — zero Node.js dependencies so browser bundles stay clean.
 */

export type TimeRange = 'today' | '7d' | '30d' | '90d' | 'year' | 'all';

export type ReportMode = 'local' | 'demo';

export type ProviderId =
  | 'anthropic'
  | 'openai'
  | 'google'
  | 'deepseek'
  | 'qwen'
  | 'moonshot'
  | 'zhipu'
  | 'bytedance'
  | 'minimax'
  | 'xai'
  | 'meta'
  | 'mistral'
  | 'other';

export type ToolId =
  | 'claude-code'
  | 'codex'
  | 'gemini-cli'
  | 'opencode'
  | 'cursor'
  | 'cline'
  | 'roo-code'
  | 'windsurf'
  | 'antigravity'
  | 'aider'
  | 'qwen-code'
  | 'kimi-cli'
  | 'trae'
  | 'openclaw'
  | 'other';

export type ArchetypeId =
  | 'midnight-alchemist'
  | 'cache-wizard'
  | 'polyglot-architect'
  | 'marathon-shipper'
  | 'sprint-berserker'
  | 'reasoning-monk'
  | 'dawn-artisan'
  | 'context-titan';

export type HeatmapIntensity = 0 | 1 | 2 | 3 | 4;

/**
 * Normalized single LLM usage event extracted from local tool logs.
 * Privacy rule: NEVER stores prompt text, response text, or file contents.
 *
 * Token accounting convention across all providers:
 * - `inputTokens` = uncached input tokens only
 * - `cacheReadTokens` = cached prompt read tokens
 * - `cacheWriteTokens` = prompt cache creation/write tokens
 * - `outputTokens` = completion tokens (including reasoning tokens when billed as output)
 * - Total tokens for an event = inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens
 */
export interface TokenEvent {
  timestamp: string; // ISO-8601 UTC timestamp
  provider: ProviderId;
  model: string; // normalized canonical model name
  rawModel?: string; // optional raw model identifier from log
  tool: ToolId;
  projectHash: string; // deterministic anonymous hash (e.g. "p-8a3f1c")
  projectName: string; // folder/project display name (masked in privacy mode)
  sessionId: string;
  requestId?: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** Included in output, never added a second time. */
  reasoningTokens?: number;
  /** Counted in total only. No assumed input/output split or cost. */
  unclassifiedTokens?: number;
  /** Session rollups have no individual request or exact event time. */
  rollupStart?: string;
  /** A cumulative jump may cover more than one request. */
  incompleteRequests?: boolean;
  /** Source migration collapsed the response timestamp. Uses the recorded turn start. */
  timeFromTurn?: boolean;
  accountBucket?: boolean;
  viaCodex?: boolean;
  undated?: boolean;
  costUsd: number;
}

/** Internal only. IDs never appear in the exported summary. */
export interface TaskTiming {
  tool: ToolId;
  id: string;
  completedAt: string;
  durationMs: number;
  source: 'log' | 'history';
}

export interface LongestTask {
  tool: ToolId;
  date: string;
  durationMs: number;
  source: TaskTiming['source'] | 'demo' | 'account';
}

export interface ScanDiagnostics {
  compressedFiles?: number;
  linkedFiles?: number;
  recoveredLinks?: number;
  restoredForks?: number;
  matchedSteps?: number;
  recoveredSteps?: number;
  indexedThreads?: number;
  matchedThreads?: number;
  unreadableFiles?: number;
  malformedRows?: number;
  unsupportedCompression?: number;
  duplicateRows?: number;
  inheritedRows?: number;
  recoveredThreads?: number;
  skippedForks?: number;
  missingRoots?: number;
  cacheHits?: number;
  partialThreads?: number;
}

export interface ScannedToolStatus {
  tool: ToolId;
  label: string;
  found: boolean;
  eventsCount: number;
  filesScanned: number;
  pathsChecked: string[];
  note?: string;
  diagnostics?: ScanDiagnostics;
}

export interface PeakDayInfo {
  date: string; // YYYY-MM-DD
  totalTokens: number;
  costUsd: number;
  topModel: string;
  sessions: number;
}

export interface DailyPoint {
  /** Tokens for which a date, but no input/output split, was available. */
  unclassifiedTokens?: number;
  date: string; // YYYY-MM-DD
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
  cacheSavedUsd: number;
  sessions: number;
  requests: number;
  topModel: string;
  topTool: ToolId;
  intensity: HeatmapIntensity;
}

export interface HourlyCell {
  /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
  dayOfWeek: number;
  /** 0..23 hour of day */
  hour: number;
  totalTokens: number;
  costUsd: number;
  requests: number;
  intensity: HeatmapIntensity;
}

export interface ModelBreakdown {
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
  /** 0..1 ratio of cacheReadTokens / (inputTokens + cacheReadTokens + cacheWriteTokens) */
  cacheHitRate: number;
  /** 0..1 share of totalTokens */
  tokenShare: number;
  /** 0..1 share of totalCostUsd */
  costShare: number;
  requests: number;
}

export interface ProviderBreakdown {
  provider: ProviderId;
  displayName: string;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
  cacheSavedUsd: number;
  tokenShare: number;
  costShare: number;
  modelsCount: number;
  requests: number;
}

export interface ToolBreakdown {
  tool: ToolId;
  displayName: string;
  totalTokens: number;
  costUsd: number;
  cacheSavedUsd: number;
  tokenShare: number;
  costShare: number;
  sessions: number;
  requests: number;
  topModel: string;
}

export interface ProjectBreakdown {
  projectHash: string;
  /** Real folder basename when privacySafe=false; equals maskedName when privacySafe=true */
  projectName: string;
  /** Always-safe deterministic codename (e.g. "project-alpha") for instant client-side privacy masking */
  maskedName: string;
  totalTokens: number;
  costUsd: number;
  cacheSavedUsd: number;
  tokenShare: number;
  sessions: number;
  topModel: string;
  topTool: ToolId;
  lastActive: string; // YYYY-MM-DD
}

export interface ArchetypeInfo {
  id: ArchetypeId;
  titleEn: string;
  titleZh: string;
  taglineEn: string;
  taglineZh: string;
  stampEn: string;
  stampZh: string;
  /** Lucide icon name, e.g. 'Moon', 'Sparkles', 'Layers', 'Flame', 'Zap', 'Brain', 'Sunrise', 'Cpu' */
  badgeIcon: string;
  accentColor: string;
}

export interface CultivationTier {
  level: number; // 1..12
  id: string;
  realmZh: string;
  titleZh: string;
  realmEn: string;
  titleEn: string;
  minTokens: number;
  color: string;
  glowColor: string;
}

export interface CultivationStatus {
  current: CultivationTier;
  next: CultivationTier | null;
  stageZh: string;
  stageEn: string;
  /** 0..1 progress within current realm toward next breakthrough */
  progress: number;
  tokensToNext: number;
  totalTiers: number;
}

export interface FunEquivalents {
  novelsRead: number;
  novelReferenceEn: string;
  novelReferenceZh: string;
  codeLinesApprox: number;
  coffeeCups: number;
  bookPages: number;
  co2OrEnergyNote: string;
  co2OrEnergyNoteZh: string;
}

export interface ReportInsights {
  archetype: ArchetypeInfo;
  cultivation?: CultivationStatus;
  funEquivalents: FunEquivalents;
  peakHour: number; // 0..23
  peakDayOfWeek: number; // 0..6 (0=Sun)
  nightOwlRatio: number; // 0..1 (22:00-04:59)
  weekendRatio: number; // 0..1 (Sat/Sun)
  avgTokensPerSession: number;
  avgTokensPerActiveDay: number;
  mostUsedModel: string;
  mostUsedTool: ToolId;
  highlightsEn: string[];
  highlightsZh: string[];
}

/** Optional comparison supplied separately by the user, never added to usage. */
export interface ProfileReference {
  asOf: string;
  totalTokens: number;
  peakTokens: number;
  taskMinutes: number;
  longestStreak: number;
  currentStreak: number;
  /** Precision of the abbreviated display in the source. */
  roundingUnit: number;
}

export interface AccountSummary {
  lifetimeTokens: number;
  peakDailyTokens: number | null;
  longestRunningTurnSec: number | null;
  longestStreakDays: number | null;
  currentStreakDays: number | null;
}

export interface AccountReading {
  summary: AccountSummary;
  dailyUsageBuckets: {startDate: string; tokens: number}[];
  readAt: string;
  cached: boolean;
}

export interface AccountInfo {
  summary: AccountSummary;
  readAt: string;
  cached: boolean;
  datedTokens: number;
  bucketCount: number;
  fullPeriod: boolean;
  codexTotal: number;
  localCodexTotal: number;
  routedTokens?: number;
}

export interface ReportMeta {
  account?: AccountInfo;
  accountUnavailable?: boolean;
  generatedAt: string;
  range: TimeRange;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  mode: ReportMode;
  scannedTools: ScannedToolStatus[];
  privacySafe: boolean;
  totalEventsRaw: number;
  totalEventsDeduped: number;
  /** Counts after deduplication across all dates, before filtering. */
  uniqueEvents?: number;
  timeZone?: string;
  calendar?: 'local' | 'UTC' | 'Asia/Shanghai';
  selectedTool?: ToolId;
  /** Scanned tool choices, including those outside the selected time window. */
  availableTools?: ToolId[];
}

export interface ReportSummary {
  longestTask?: LongestTask | null;
  timedTasks?: number;
  reasoningTokens?: number;
  /** Total for which the category is not known. */
  unclassifiedTokens?: number;
  /** Part of totalTokens that cannot be placed on a particular calendar day. */
  undatedTokens?: number;
  /** Included only in total/breakdowns, where the log didn't specify the hour. */
  rollupTokens?: number;
  manualTokens?: number;
  /** Recorded volume potentially overlapping this window, excluded from the total. */
  boundaryTokens?: number;
  /** Tokens priced using model-family fallback rates. */
  fallbackPricedTokens?: number;
  turnDatedTokens?: number;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalCostUsd: number;
  uncachedCostUsd: number;
  cacheSavedUsd: number;
  /** 0..1 */
  cacheHitRate: number;
  activeDays: number;
  totalDaysInRange: number;
  longestStreak: number;
  currentStreak: number;
  peakDay: PeakDayInfo | null;
  totalSessions: number;
  totalRequests: number;
}

export interface TokenReport {
  /** Independent local detail when an account replaces Codex usage. Never add these two reports. */
  localDetail?: TokenReport;
  version: '1.0';
  meta: ReportMeta;
  summary: ReportSummary;
  dailySeries: DailyPoint[];
  /** 7 rows (0=Sun..6=Sat) x 24 columns (0..23 hour) */
  hourlyMatrix: HourlyCell[][];
  byModel: ModelBreakdown[];
  byProvider: ProviderBreakdown[];
  byTool: ToolBreakdown[];
  byProject: ProjectBreakdown[];
  insights: ReportInsights;
}

export interface ReportFilterOptions {
  range?: TimeRange;
  privacySafe?: boolean;
  tools?: ToolId[];
  models?: string[];
  tasks?: readonly TaskTiming[];
  now?: Date;
  calendar?: 'local' | 'UTC' | 'Asia/Shanghai';
}
