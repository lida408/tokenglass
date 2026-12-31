/**
 * TokenGlass Core Engine public API.
 */

import type { ReportFilterOptions, TokenReport, ToolId } from '../types/report.js';
import {
  ARCHETYPES,
  applyPrivacyMask,
  buildReport,
  classifyArchetype,
  computeFunEquivalents,
  deduplicateEvents,
  filterEvents,
  validateImportedReport,
} from './analytics.js';
import {
  CULTIVATION_TIERS,
  formatCultivationLabel,
  getCultivationTier,
  resolveCultivationStatus,
} from './cultivation.js';
import { buildUsageReport } from './account-report.js';
import { accountWithFallback } from './codex-account.js';
import { generateDemoReport } from './demo.js';
import {
  MODEL_PRICING_LIST,
  MODEL_PRICING_MAP,
  estimateCost,
  getProviderLabel,
  getToolLabel,
  isReasoningModel,
  normalizeModelName,
  resolveModelPricing,
} from './pricing.js';
import {
  applyManualSupplements,
  computeAchievements,
  generateStoryInsights,
} from './storytelling.js';
import type { ScanFileCache } from './scanners/types.js';
import type { ScanAllResult } from './scanners/index.js';
import { ALL_SCANNERS, scanAllLocalTools } from './scanners/index.js';

export interface LocalReportOptions extends ReportFilterOptions {
  homeDir?: string;
  platform?: NodeJS.Platform;
  customPaths?: Partial<Record<ToolId, string[]>>;
  useUtc?: boolean;
  fileCache?: ScanFileCache;
  codexAccount?: boolean;
  accountCacheDir?: string;
  onScan?: (result: ScanAllResult) => void;
}

/**
 * Scans all supported local AI coding tools (100% offline, metadata-only)
 * and builds a complete TokenReport.
 */
export async function generateLocalReport(
  options: LocalReportOptions = {},
): Promise<TokenReport> {
  const [scan,account] = await Promise.all([scanAllLocalTools({
    homeDir: options.homeDir,
    platform: options.platform,
    customPaths: options.customPaths,
    fileCache: options.fileCache,
  }), options.codexAccount ? accountWithFallback(options.accountCacheDir) : undefined]);
  scan.account = account;
  options.onScan?.(scan);
  const { events, scannedTools, tasks } = scan;

  return buildUsageReport(events, scannedTools, {
    range: options.range ?? 'year',
    privacySafe: options.privacySafe ?? false,
    tools: options.tools,
    models: options.models,
    now: options.now,
    mode: 'local',
    useUtc: options.useUtc,
    calendar: options.calendar,
    tasks,
  }, account);
}

export {
  ALL_SCANNERS,
  ARCHETYPES,
  CULTIVATION_TIERS,
  MODEL_PRICING_LIST,
  MODEL_PRICING_MAP,
  applyManualSupplements,
  applyPrivacyMask,
  buildReport,
  buildUsageReport,
  classifyArchetype,
  computeAchievements,
  computeFunEquivalents,
  deduplicateEvents,
  estimateCost,
  filterEvents,
  formatCultivationLabel,
  generateDemoReport,
  generateStoryInsights,
  getCultivationTier,
  getProviderLabel,
  getToolLabel,
  isReasoningModel,
  normalizeModelName,
  resolveCultivationStatus,
  resolveModelPricing,
  scanAllLocalTools,
  validateImportedReport,
};
export { createUsageCache } from './usage-cache.js';
export type * from '../types/report.js';
export type { DemoOptions } from './demo.js';
export type { CostEstimate, ModelPricing, TokenUsageInput } from './pricing.js';
export type {
  AchievementMedal,
  AchievementRarity,
  ManualSupplementItem,
  StoryInsightsBundle,
  WalletShieldStoryData,
  WeaponInsight,
} from './storytelling.js';
export type { ScanAllOptions, ScanAllResult, ScannerContext, ScannerResult, ToolScanner } from './scanners/index.js';
