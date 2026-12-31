import type { ProviderId, TokenReport, ToolId } from '@shared/types/report';

/**
 * Compact token formatting:
 * - en: international units (K / M / B / T), e.g. 139.7B, 26.9B, 842K
 * - zh: native Chinese units (万 / 亿), e.g. 1,396.5亿, 269.0亿, 7.33亿, 3,850万
 */
export function formatTokensCompact(n: number, lang: 'en' | 'zh' = 'en'): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (lang === 'zh') {
    if (n >= 100_000_000) {
      const yi = n / 100_000_000;
      if (yi >= 1000) {
        return `${yi.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}亿`;
      }
      if (yi >= 10) {
        return `${yi.toFixed(1)}亿`;
      }
      return `${yi.toFixed(2)}亿`;
    }
    if (n >= 10_000) {
      const wan = n / 10_000;
      if (wan >= 1000) {
        return `${Math.round(wan).toLocaleString('en-US')}万`;
      }
      return `${wan.toFixed(1)}万`;
    }
    return Math.round(n).toLocaleString('en-US');
  }
  if (n >= 1_000_000_000_000) {
    const val = n / 1_000_000_000_000;
    return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)}T`;
  }
  if (n >= 1_000_000_000) {
    const val = n / 1_000_000_000;
    return `${val >= 100 ? val.toFixed(1) : val >= 10 ? val.toFixed(1) : val.toFixed(2)}B`;
  }
  if (n >= 1_000_000) {
    const val = n / 1_000_000;
    return `${val >= 100 ? val.toFixed(1) : val >= 10 ? val.toFixed(1) : val.toFixed(2)}M`;
  }
  if (n >= 1_000) {
    const val = n / 1_000;
    return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)}K`;
  }
  return Math.round(n).toLocaleString('en-US');
}

export function formatExactInt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return Math.round(n).toLocaleString('en-US');
}

export function formatUsd(n: number, compact = false): string {
  if (!Number.isFinite(n) || n <= 0) return '$0.00';
  if (compact && n >= 1000) {
    return `$${(n / 1000).toFixed(2)}K`;
  }
  if (n >= 1000) {
    return `$${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  }
  if (n >= 100) {
    return `$${n.toFixed(0)}`;
  }
  if (n >= 1) {
    return `$${n.toFixed(2)}`;
  }
  return `$${n.toFixed(3)}`;
}

export function formatUsdExact(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '$0.00';
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatPercent(ratio: number, digits = 1): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return '0%';
  const pct = ratio * 100;
  if (pct < 0.1) return '<0.1%';
  return `${pct.toFixed(digits)}%`;
}

export function formatHour(hour: number, lang: 'en' | 'zh'): string {
  const hh = String(((hour % 24) + 24) % 24).padStart(2, '0');
  if (lang === 'zh') return `${hh}:00`;
  return `${hh}:00`;
}

export function formatHourRange(hour: number): string {
  const start = String(((hour % 24) + 24) % 24).padStart(2, '0');
  const end = String((((hour + 1) % 24) + 24) % 24).padStart(2, '0');
  return `${start}:00–${end}:00`;
}

export function formatDateReadable(isoDate: string, lang: 'en' | 'zh'): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [y, m, d] = parts;
  if (lang === 'zh') {
    return `${y}年${m}月${d}日`;
  }
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[(m - 1) % 12]} ${d}, ${y}`;
}

export function formatShortDate(isoDate: string, lang: 'en' | 'zh'): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [, m, d] = parts;
  if (lang === 'zh') {
    return `${m}/${d}`;
  }
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[(m - 1) % 12]} ${d}`;
}

export interface ProviderVisual {
  color: string;
  softBg: string;
  label: string;
}

export const PROVIDER_VISUALS: Record<ProviderId, ProviderVisual> = {
  anthropic: {
    color: '#D97757',
    softBg: 'rgba(217, 119, 87, 0.14)',
    label: 'Anthropic',
  },
  openai: {
    color: '#10B981',
    softBg: 'rgba(16, 185, 129, 0.14)',
    label: 'OpenAI',
  },
  google: {
    color: '#3B82F6',
    softBg: 'rgba(59, 130, 246, 0.14)',
    label: 'Google',
  },
  deepseek: {
    color: '#6366F1',
    softBg: 'rgba(99, 102, 241, 0.14)',
    label: 'DeepSeek',
  },
  xai: {
    color: '#A1A1AA',
    softBg: 'rgba(161, 161, 170, 0.16)',
    label: 'xAI',
  },
  meta: {
    color: '#0EA5E9',
    softBg: 'rgba(14, 165, 233, 0.14)',
    label: 'Meta',
  },
  qwen: {
    color: '#8B5CF6',
    softBg: 'rgba(139, 92, 246, 0.14)',
    label: 'Qwen 通义',
  },
  moonshot: {
    color: '#06B6D4',
    softBg: 'rgba(6, 182, 212, 0.14)',
    label: 'Moonshot Kimi',
  },
  zhipu: {
    color: '#2563EB',
    softBg: 'rgba(37, 99, 235, 0.14)',
    label: 'Zhipu 智谱',
  },
  bytedance: {
    color: '#14B8A6',
    softBg: 'rgba(20, 184, 166, 0.14)',
    label: 'Doubao 豆包',
  },
  minimax: {
    color: '#EC4899',
    softBg: 'rgba(236, 72, 153, 0.14)',
    label: 'MiniMax',
  },
  mistral: {
    color: '#F97316',
    softBg: 'rgba(249, 115, 22, 0.14)',
    label: 'Mistral',
  },
  other: {
    color: '#71717A',
    softBg: 'rgba(113, 113, 122, 0.16)',
    label: 'Other',
  },
};

export const TOOL_COLORS: Record<ToolId, string> = {
  'claude-code': '#D97757',
  codex: '#10B981',
  cursor: '#38BDF8',
  'gemini-cli': '#3B82F6',
  opencode: '#6366F1',
  cline: '#F59E0B',
  'roo-code': '#EC4899',
  windsurf: '#14B8A6',
  antigravity: '#8B5CF6',
  aider: '#22C55E',
  'qwen-code': '#A855F7',
  'kimi-cli': '#06B6D4',
  trae: '#14B8A6',
  openclaw: '#FD876C',
  other: '#71717A',
};

function isFiniteNum(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function sanitizeClientPath(rawPath: string): string {
  const trimmed = String(rawPath ?? '').trim();
  if (!trimmed) return '<redacted-dir>';
  if (trimmed === '~' || trimmed.startsWith('~/') || trimmed.startsWith('~\\')) {
    return trimmed;
  }
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('\\') ||
    /^[A-Za-z]:[\\/]/.test(trimmed)
  ) {
    return '<redacted-dir>';
  }
  return trimmed;
}

/** Runtime type guard for imported TokenReport JSON snapshots. */
export function isValidTokenReport(data: unknown): data is TokenReport {
  if (!data || typeof data !== 'object') return false;
  const obj = data as Record<string, unknown>;
  if (obj.version !== '1.0') return false;
  if (!obj.meta || typeof obj.meta !== 'object') return false;
  if (!obj.summary || typeof obj.summary !== 'object') return false;
  if (!Array.isArray(obj.dailySeries)) return false;
  if (!Array.isArray(obj.hourlyMatrix)) return false;
  if (!Array.isArray(obj.byModel)) return false;
  if (!Array.isArray(obj.byProvider)) return false;
  if (!Array.isArray(obj.byTool)) return false;
  if (!Array.isArray(obj.byProject)) return false;
  if (!obj.insights || typeof obj.insights !== 'object') return false;

  const meta = obj.meta as Record<string, unknown>;
  if (typeof meta.endDate !== 'string' || !meta.endDate.trim()) return false;
  if (!Array.isArray(meta.scannedTools)) return false;

  const summary = obj.summary as Record<string, unknown>;
  if (
    !isFiniteNum(summary.totalTokens) ||
    !isFiniteNum(summary.totalCostUsd) ||
    !isFiniteNum(summary.cacheSavedUsd) ||
    !isFiniteNum(summary.cacheHitRate) ||
    !isFiniteNum(summary.activeDays) ||
    !isFiniteNum(summary.longestStreak)
  ) {
    return false;
  }

  const insights = obj.insights as Record<string, unknown>;
  if (!insights.archetype || typeof insights.archetype !== 'object') return false;
  if (!insights.funEquivalents || typeof insights.funEquivalents !== 'object') return false;
  const fun = insights.funEquivalents as Record<string, unknown>;
  if (!isFiniteNum(fun.novelsRead)) return false;

  return true;
}

/** Client-side instant privacy mask transform using deterministic maskedName & path redaction. */
export function withClientPrivacyMask(report: TokenReport, privacyMode: boolean): TokenReport {
  if (!privacyMode) return report;
  return {
    ...report,
    ...(report.localDetail ? {localDetail:withClientPrivacyMask(report.localDetail, true)} : {}),
    meta: {
      ...report.meta,
      privacySafe: true,
      scannedTools: Array.isArray(report.meta.scannedTools)
        ? report.meta.scannedTools.map((tool) => ({
            ...tool,
            pathsChecked: Array.isArray(tool.pathsChecked)
              ? tool.pathsChecked.map(sanitizeClientPath)
              : [],
          }))
        : [],
    },
    byProject: report.byProject.map((p) => ({
      ...p,
      projectName: p.maskedName,
    })),
  };
}

/**
 * Projection for showcase templates (Share Studio posters, Wrapped Theater, social captions):
 * keeps official/primary totals, daily cadence, peak day, streaks, longest task, and tool shares,
 * while enriching models, providers, projects, hourly rhythm, cache hit rate, and API estimates
 * from `localDetail` so official-account views never render `$0 / 0% / Codex · Account`.
 * Never use for JSON/CSV export or reconciliation.
 */
export function mergeDetailForShowcase(report: TokenReport): TokenReport {
  const local = report.localDetail;
  if (!local || local.summary.totalTokens <= 0) return report;
  const ls = local.summary;
  const li = local.insights;
  return {
    ...report,
    summary: {
      ...report.summary,
      inputTokens: ls.inputTokens,
      outputTokens: ls.outputTokens,
      cacheReadTokens: ls.cacheReadTokens,
      cacheWriteTokens: ls.cacheWriteTokens,
      reasoningTokens: ls.reasoningTokens,
      fallbackPricedTokens: ls.fallbackPricedTokens,
      totalCostUsd: ls.totalCostUsd,
      uncachedCostUsd: ls.uncachedCostUsd,
      cacheSavedUsd: ls.cacheSavedUsd,
      cacheHitRate: ls.cacheHitRate,
      totalSessions: ls.totalSessions,
      totalRequests: ls.totalRequests,
    },
    hourlyMatrix: local.hourlyMatrix,
    byModel: local.byModel.length > 0 ? local.byModel : report.byModel,
    byProvider: local.byProvider.length > 0 ? local.byProvider : report.byProvider,
    byProject: local.byProject.length > 0 ? local.byProject : report.byProject,
    insights: {
      ...report.insights,
      archetype: li.archetype,
      peakHour: li.peakHour,
      peakDayOfWeek: li.peakDayOfWeek,
      nightOwlRatio: li.nightOwlRatio,
      weekendRatio: li.weekendRatio,
      avgTokensPerSession: li.avgTokensPerSession,
      mostUsedModel: li.mostUsedModel,
      funEquivalents: {
        ...report.insights.funEquivalents,
        codeLinesApprox:
          li.funEquivalents.codeLinesApprox > 0
            ? li.funEquivalents.codeLinesApprox
            : report.insights.funEquivalents.codeLinesApprox,
        coffeeCups:
          li.funEquivalents.coffeeCups > 0
            ? li.funEquivalents.coffeeCups
            : report.insights.funEquivalents.coffeeCups,
      },
    },
  };
}
