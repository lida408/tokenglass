/**
 * Pure formatting, sanitization, Markdown export, and social caption utilities.
 * Zero Node.js imports — safe for both Node CLI and browser Share Studio.
 */

import type {
  ProviderId,
  TimeRange,
  TokenReport,
} from '../types/report.js';
import { formatCultivationLabel, resolveCultivationStatus } from '../core/cultivation.js';

export type Lang = 'en' | 'zh';

export interface FormatUsdOptions {
  hideCost?: boolean;
  compact?: boolean;
  signed?: boolean;
}

export interface SanitizeOptions {
  privacy?: boolean;
}

export interface ExportTextOptions {
  lang?: Lang;
  handle?: string;
  privacy?: boolean;
  hideCost?: boolean;
}

export const PROVIDER_COLORS: Record<ProviderId, string> = {
  anthropic: '#E07A5F',
  openai: '#10B981',
  google: '#3B82F6',
  deepseek: '#6366F1',
  qwen: '#8B5CF6',
  moonshot: '#06B6D4',
  zhipu: '#2563EB',
  bytedance: '#14B8A6',
  minimax: '#EC4899',
  xai: '#F59E0B',
  meta: '#0EA5E9',
  mistral: '#F97316',
  other: '#64748B',
};

export function safeNumber(value: number | undefined | null, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function getProviderColor(provider: ProviderId): string {
  return PROVIDER_COLORS[provider] ?? PROVIDER_COLORS.other;
}

export function formatTokensCompact(value: number, lang: Lang = 'en'): string {
  const n = Math.max(0, safeNumber(value));
  if (lang === 'zh') {
    if (n >= 100_000_000) {
      const yi = n / 100_000_000;
      if (yi >= 1000) {
        return `${yi.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}亿`;
      }
      if (yi >= 100) {
        return `${yi.toFixed(1)}亿`;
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
      if (wan >= 100) {
        return `${wan.toFixed(1)}万`;
      }
      return `${wan.toFixed(1)}万`;
    }
    return Math.round(n).toLocaleString('en-US');
  }
  if (n >= 1_000_000_000_000) {
    const t = n / 1_000_000_000_000;
    return `${t >= 100 ? t.toFixed(0) : t >= 10 ? t.toFixed(1) : t.toFixed(2)}T`;
  }
  if (n >= 1_000_000_000) {
    const b = n / 1_000_000_000;
    return `${b >= 100 ? b.toFixed(1) : b >= 10 ? b.toFixed(1) : b.toFixed(2)}B`;
  }
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `${m >= 100 ? m.toFixed(1) : m >= 10 ? m.toFixed(1) : m.toFixed(2)}M`;
  }
  if (n >= 1_000) {
    const k = n / 1_000;
    return `${k >= 100 ? k.toFixed(0) : k.toFixed(1)}K`;
  }
  return Math.round(n).toLocaleString('en-US');
}

export function formatTokensFull(value: number): string {
  return Math.round(Math.max(0, safeNumber(value))).toLocaleString('en-US');
}

export function formatUsd(value: number, options: FormatUsdOptions = {}): string {
  if (options.hideCost) {
    return '•••';
  }
  const n = safeNumber(value);
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : options.signed && n > 0 ? '+' : '';
  if (options.compact) {
    if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1)}k`;
    if (abs >= 1_000) return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
    if (abs >= 100) return `${sign}$${abs.toFixed(0)}`;
    return `${sign}$${abs.toFixed(2)}`;
  }
  return `${sign}$${abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPercent(ratio: number, decimals = 1): string {
  const pct = Math.max(0, Math.min(100, safeNumber(ratio) * 100));
  return `${pct.toFixed(decimals)}%`;
}

export function formatRangeLabel(range: TimeRange, lang: Lang = 'en'): string {
  if (lang === 'zh') {
    switch (range) {
      case 'today':
        return '今日';
      case '7d':
        return '近 7 天';
      case '30d':
        return '近 30 天';
      case '90d':
        return '近 90 天';
      case 'year':
        return '近 365 天';
      case 'all':
      default:
        return '全部时间';
    }
  }
  switch (range) {
    case 'today':
      return 'TODAY';
    case '7d':
      return 'LAST 7 DAYS';
    case '30d':
      return 'LAST 30 DAYS';
    case '90d':
      return 'LAST 90 DAYS';
    case 'year':
      return 'LAST 365 DAYS';
    case 'all':
    default:
      return 'ALL TIME';
  }
}

export function formatTaskTime(ms: number | undefined, lang: Lang): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return '—';
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor(ms / 60_000) % 60;
  const seconds = Math.floor(ms / 1_000) % 60;
  if (!h && !m) return (seconds || '<1') + (lang === 'zh' ? ' 秒' : 's');
  return lang === 'zh' ? [h && h + ' 小时', m && m + ' 分'].filter(Boolean).join(' ')
    : [h && h + 'h', m && m + 'm'].filter(Boolean).join(' ');
}

export function normalizeHandle(handle?: string): string {
  if (!handle) return '';
  const trimmed = handle.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
}

export function truncateText(input: string, maxChars: number): string {
  if (maxChars <= 0) return '';
  const chars = Array.from(input);
  if (chars.length <= maxChars) return input;
  if (maxChars === 1) return '…';
  return `${chars.slice(0, maxChars - 1).join('')}…`;
}

export function escapeXml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function redactLocalPath(rawPath: string): string {
  // Strip any concrete OS home paths like /Users/alice/..., /home/bob/..., or C:\Users\alice\...
  const stripped = rawPath
    .replace(/^\/Users\/[^/]+/, '~')
    .replace(/^\/home\/[^/]+/, '~')
    .replace(/^[A-Za-z]:[\\/]Users[\\/][^\\/]+/, '~');
  if (stripped.startsWith('~')) return stripped.replace(/\\/g, '/');
  return '<redacted-dir>';
}

/**
 * Returns a sanitized clone of TokenReport suitable for export or sharing.
 * When `privacy: true`, replaces project names with `maskedName` and strips concrete local paths.
 */
export function sanitizeReportForExport(
  report: TokenReport,
  options: SanitizeOptions = {},
): TokenReport {
  const privacy = Boolean(options.privacy || report.meta.privacySafe);
  const cloned: TokenReport = JSON.parse(JSON.stringify(report)) as TokenReport;

  cloned.meta.privacySafe = privacy;

  if (privacy) {
    if (cloned.localDetail) cloned.localDetail = sanitizeReportForExport(cloned.localDetail,{privacy:true});
    cloned.byProject = cloned.byProject.map((p, idx) => {
      const safeName = p.maskedName || `project-${idx + 1}`;
      return {
        ...p,
        projectName: safeName,
        maskedName: safeName,
      };
    });
    cloned.meta.scannedTools = cloned.meta.scannedTools.map((t) => ({
      ...t,
      pathsChecked: t.pathsChecked.map(redactLocalPath),
    }));
  }

  return cloned;
}

/**
 * Generates a clean GitHub-flavored Markdown report summary.
 */
export function generateMarkdownSummary(
  report: TokenReport,
  options: ExportTextOptions = {},
): string {
  const lang: Lang = options.lang ?? 'en';
  const hideCost = Boolean(options.hideCost);
  const clean = sanitizeReportForExport(report, { privacy: options.privacy });
  const handle = normalizeHandle(options.handle);
  const { summary, insights, byTool, meta } = clean;
  const detail = clean.localDetail ?? clean;
  const hasAccount = Boolean(meta.account);
  const ds = detail.summary;
  const byModel = detail.byModel;
  const byProject = detail.byProject;
  const archetype = hasAccount && summary.rollupTokens === summary.totalTokens
    ? detail.insights.archetype
    : insights.archetype;
  const cultivation = insights.cultivation ?? resolveCultivationStatus(summary.totalTokens);
  const realmLabel = formatCultivationLabel(cultivation, lang);
  const realmTitle = lang === 'zh' ? cultivation.current.titleZh : cultivation.current.titleEn;
  const archetypeTitle = lang === 'zh' ? archetype.titleZh : archetype.titleEn;
  const archetypeTagline = lang === 'zh' ? archetype.taglineZh : archetype.taglineEn;
  const rangeLabel = formatRangeLabel(meta.range, lang);

  const lines: string[] = [];

  if (lang === 'zh') {
    lines.push(`# TokenGlass AI Token 账单${handle ? ` — ${handle}` : ''}`);
    lines.push('');
    lines.push(
      `> **时间范围**：${rangeLabel}（\`${meta.startDate}\` → \`${meta.endDate}\`） · **修仙境界**：**${realmLabel}（${realmTitle}）** · **人格徽章**：**${archetypeTitle}**`,
    );
    lines.push(`> _${archetypeTagline}_`);
    lines.push('');
    lines.push('## 核心总览');
    lines.push('');
    lines.push('| 指标 | 数值 |');
    lines.push('| :--- | ---: |');
    lines.push(`| 总消耗 Tokens | **${formatTokensCompact(summary.totalTokens, 'zh')}** (${formatTokensFull(summary.totalTokens)}) |`);
    lines.push(`| 赛博修仙境界 | **${realmLabel}** · ${realmTitle} (Lv.${cultivation.current.level}/${cultivation.totalTiers}) |`);
    if (!hideCost) {
      lines.push(`| 估算 API 价值${hasAccount ? '（本机明细）' : ''} | **${formatUsd(ds.totalCostUsd)}** |`);
      lines.push(`| 提示词缓存省下${hasAccount ? '（本机明细）' : ''} | **+${formatUsd(ds.cacheSavedUsd)}** (${formatPercent(ds.cacheHitRate)} 命中率) |`);
    } else {
      lines.push(`| 缓存命中率${hasAccount ? '（本机明细）' : ''} | **${formatPercent(ds.cacheHitRate)}** (${formatTokensCompact(ds.cacheReadTokens, 'zh')} 缓存读取) |`);
    }
    lines.push(`| 最长任务用时 | ${formatTaskTime(summary.longestTask?.durationMs, lang)}${summary.longestTask?.date ? ' ' + summary.longestTask.date : ''} |`);
    lines.push(`| 非缓存输入 / 输出${hasAccount ? '（本机）' : ''} | ${formatTokensFull(ds.inputTokens)} / ${formatTokensFull(ds.outputTokens)} |`);
    lines.push(`| 缓存读取 / 写入${hasAccount ? '（本机）' : ''} | ${formatTokensFull(ds.cacheReadTokens)} / ${formatTokensFull(ds.cacheWriteTokens)} |`);
    if (summary.unclassifiedTokens && !hasAccount) lines.push(`| 未分类 Token | ${formatTokensFull(summary.unclassifiedTokens)} |`);
    if (summary.undatedTokens) lines.push(`| 无法归到单日（含在总量内） | ${formatTokensFull(summary.undatedTokens)} |`);
    lines.push(`| 活跃天数 / 最长连击 | **${summary.activeDays} 天** · 最长 ${summary.longestStreak} 天（当前 ${summary.currentStreak} 天） |`);
    lines.push(`| 会话数 / 请求数${hasAccount ? '（本机）' : ''} | ${ds.totalSessions.toLocaleString('en-US')} 会话 · ${ds.totalRequests.toLocaleString('en-US')} 请求 |`);
    if (summary.peakDay) {
      lines.push(`| 峰值单日 | ${summary.peakDay.date ? `\`${summary.peakDay.date}\` · ` : ''}${formatTokensCompact(summary.peakDay.totalTokens, 'zh')} tokens |`);
    }
    lines.push('');

    if (byModel.length > 0) {
      lines.push(`## 模型分布${hasAccount ? '（本机明细）' : ''}`);
      lines.push('');
      lines.push(hideCost
        ? '| 模型 | Tokens | 占比 | 缓存命中 |'
        : '| 模型 | Tokens | 占比 | 缓存命中 | 估算费用 |');
      lines.push(hideCost
        ? '| :--- | ---: | ---: | ---: |'
        : '| :--- | ---: | ---: | ---: | ---: |');
      for (const m of byModel.slice(0, 8)) {
        const row = hideCost
          ? `| ${m.displayName} | ${formatTokensCompact(m.totalTokens, 'zh')} | ${formatPercent(m.tokenShare)} | ${formatPercent(m.cacheHitRate)} |`
          : `| ${m.displayName} | ${formatTokensCompact(m.totalTokens, 'zh')} | ${formatPercent(m.tokenShare)} | ${formatPercent(m.cacheHitRate)} | ${formatUsd(m.costUsd)} |`;
        lines.push(row);
      }
      lines.push('');
    }

    if (byTool.length > 0) {
      lines.push('## 工具生态');
      lines.push('');
      for (const t of byTool.slice(0, 6)) {
        const sess = hasAccount && t.tool === 'codex'
          ? (detail.byTool.find((x) => x.tool === 'codex')?.sessions ?? t.sessions)
          : t.sessions;
        lines.push(`- **${t.displayName}**：${formatTokensCompact(t.totalTokens, 'zh')} (${formatPercent(t.tokenShare)}) · ${sess} 会话`);
      }
      lines.push('');
    }

    if (byProject.length > 0) {
      lines.push(`## 项目排行${clean.meta.privacySafe ? '（已启用隐私脱敏）' : ''}`);
      lines.push('');
      for (const p of byProject.slice(0, 5)) {
        lines.push(`- \`${p.projectName}\`：${formatTokensCompact(p.totalTokens, 'zh')} (${formatPercent(p.tokenShare)})`);
      }
      lines.push('');
    }

    lines.push('## 趣味换算');
    lines.push('');
    lines.push(
      `- 约等于通读 **${insights.funEquivalents.novelsRead.toLocaleString('en-US')}** ${insights.funEquivalents.novelReferenceZh}、产出约 **${formatTokensCompact(detail.insights.funEquivalents.codeLinesApprox, 'zh')}** 行代码。`,
    );
    lines.push(`- ${insights.funEquivalents.co2OrEnergyNoteZh}`);
    lines.push('');
    lines.push('---');
    lines.push(
      hasAccount
        ? '*由 [`npx -y github:lida408/tokenglass`](https://github.com/lida408/tokenglass) 生成 · 本机日志不上传，Codex 总量经本机 Codex CLI 同步官方汇总。*'
        : '*由 [`npx -y github:lida408/tokenglass`](https://github.com/lida408/tokenglass) 100% 本地生成 · 零 API Key · 不上传任何代码或对话。*',
    );
  } else {
    lines.push(`# TokenGlass AI Token Report${handle ? ` — ${handle}` : ''}`);
    lines.push('');
    lines.push(
      `> **Range**: ${rangeLabel} (\`${meta.startDate}\` → \`${meta.endDate}\`) · **Cultivation Rank**: **${realmLabel} (${realmTitle})** · **Archetype**: **${archetypeTitle}**`,
    );
    lines.push(`> _${archetypeTagline}_`);
    lines.push('');
    lines.push('## Summary');
    lines.push('');
    lines.push('| Metric | Value |');
    lines.push('| :--- | ---: |');
    lines.push(`| Total Tokens | **${formatTokensCompact(summary.totalTokens, 'en')}** (${formatTokensFull(summary.totalTokens)}) |`);
    lines.push(`| Cyber Cultivation Rank | **${realmLabel}** · ${realmTitle} (Lv.${cultivation.current.level}/${cultivation.totalTiers}) |`);
    if (!hideCost) {
      lines.push(`| Est. API Value${hasAccount ? ' (Local detail)' : ''} | **${formatUsd(ds.totalCostUsd)}** |`);
      lines.push(`| Cache Saved${hasAccount ? ' (Local detail)' : ''} | **+${formatUsd(ds.cacheSavedUsd)}** (${formatPercent(ds.cacheHitRate)} hit rate) |`);
    } else {
      lines.push(`| Cache Hit Rate${hasAccount ? ' (Local detail)' : ''} | **${formatPercent(ds.cacheHitRate)}** (${formatTokensCompact(ds.cacheReadTokens, 'en')} cached) |`);
    }
    lines.push(`| Longest task | ${formatTaskTime(summary.longestTask?.durationMs, lang)}${summary.longestTask?.date ? ' ' + summary.longestTask.date : ''} |`);
    lines.push(`| Uncached input / output${hasAccount ? ' (local)' : ''} | ${formatTokensFull(ds.inputTokens)} / ${formatTokensFull(ds.outputTokens)} |`);
    lines.push(`| Cache reads / writes${hasAccount ? ' (local)' : ''} | ${formatTokensFull(ds.cacheReadTokens)} / ${formatTokensFull(ds.cacheWriteTokens)} |`);
    if (summary.unclassifiedTokens && !hasAccount) lines.push(`| Unclassified tokens | ${formatTokensFull(summary.unclassifiedTokens)} |`);
    if (summary.undatedTokens) lines.push(`| Undated (included in total) | ${formatTokensFull(summary.undatedTokens)} |`);
    lines.push(`| Active Days / Streak | **${summary.activeDays}d** · ${summary.longestStreak}d longest (${summary.currentStreak}d current) |`);
    lines.push(`| Sessions / Requests${hasAccount ? ' (local)' : ''} | ${ds.totalSessions.toLocaleString('en-US')} sessions · ${ds.totalRequests.toLocaleString('en-US')} requests |`);
    if (summary.peakDay) {
      lines.push(`| Peak Day | ${summary.peakDay.date ? `\`${summary.peakDay.date}\` · ` : ''}${formatTokensCompact(summary.peakDay.totalTokens, 'en')} tokens |`);
    }
    lines.push('');

    if (byModel.length > 0) {
      lines.push(`## Model Breakdown${hasAccount ? ' (Local Detail)' : ''}`);
      lines.push('');
      lines.push(hideCost
        ? '| Model | Tokens | Share | Cache Hit |'
        : '| Model | Tokens | Share | Cache Hit | Est. Cost |');
      lines.push(hideCost
        ? '| :--- | ---: | ---: | ---: |'
        : '| :--- | ---: | ---: | ---: | ---: |');
      for (const m of byModel.slice(0, 8)) {
        const row = hideCost
          ? `| ${m.displayName} | ${formatTokensCompact(m.totalTokens, 'en')} | ${formatPercent(m.tokenShare)} | ${formatPercent(m.cacheHitRate)} |`
          : `| ${m.displayName} | ${formatTokensCompact(m.totalTokens, 'en')} | ${formatPercent(m.tokenShare)} | ${formatPercent(m.cacheHitRate)} | ${formatUsd(m.costUsd)} |`;
        lines.push(row);
      }
      lines.push('');
    }

    if (byTool.length > 0) {
      lines.push('## Coding Tools');
      lines.push('');
      for (const t of byTool.slice(0, 6)) {
        const sess = hasAccount && t.tool === 'codex'
          ? (detail.byTool.find((x) => x.tool === 'codex')?.sessions ?? t.sessions)
          : t.sessions;
        lines.push(`- **${t.displayName}**: ${formatTokensCompact(t.totalTokens, 'en')} (${formatPercent(t.tokenShare)}) · ${sess} sessions`);
      }
      lines.push('');
    }

    if (byProject.length > 0) {
      lines.push(`## Top Projects${clean.meta.privacySafe ? ' (Privacy Masked)' : ''}`);
      lines.push('');
      for (const p of byProject.slice(0, 5)) {
        lines.push(`- \`${p.projectName}\`: ${formatTokensCompact(p.totalTokens, 'en')} (${formatPercent(p.tokenShare)})`);
      }
      lines.push('');
    }

    lines.push('## Fun Equivalents');
    lines.push('');
    lines.push(
      `- Equivalent to reading **${insights.funEquivalents.novelsRead.toLocaleString('en-US')}** ${insights.funEquivalents.novelReferenceEn} and outputting ~**${formatTokensCompact(detail.insights.funEquivalents.codeLinesApprox, 'en')}** lines of code.`,
    );
    lines.push(`- ${insights.funEquivalents.co2OrEnergyNote}`);
    lines.push('');
    lines.push('---');
    lines.push(
      hasAccount
        ? '*Generated via [`npx -y github:lida408/tokenglass`](https://github.com/lida408/tokenglass) · Local logs never leave your machine; Codex totals synced via local Codex CLI.*'
        : '*Generated 100% locally via [`npx -y github:lida408/tokenglass`](https://github.com/lida408/tokenglass) · Zero API keys · Never uploads prompts or code.*',
    );
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Generates ready-to-post viral social captions (X / Twitter, WeChat Moments, Xiaohongshu).
 */
export function generateSocialCaption(
  report: TokenReport,
  options: { lang: Lang; handle?: string; hideCost?: boolean },
): string {
  const { summary, insights, byTool, meta } = report;
  const detail = report.localDetail ?? report;
  const ds = detail.summary;
  const archetype = meta.account && summary.rollupTokens === summary.totalTokens
    ? detail.insights.archetype
    : insights.archetype;
  const cultivation = insights.cultivation ?? resolveCultivationStatus(summary.totalTokens);
  const realmLabel = formatCultivationLabel(cultivation, options.lang);
  const tokens = formatTokensCompact(summary.totalTokens, options.lang);
  const topModel = detail.byModel[0]?.displayName ?? 'AI Models';
  const hitPct = formatPercent(ds.cacheHitRate, 1);
  const rangeEn = formatRangeLabel(meta.range, 'en').toLowerCase();
  const rangeZh = formatRangeLabel(meta.range, 'zh');
  const toolsCount = Math.max(1, byTool.length);
  const novels = insights.funEquivalents.novelsRead.toLocaleString('en-US');

  if (options.lang === 'zh') {
    const costPart = options.hideCost
      ? `缓存命中率高达 ${hitPct}，相当于白嫖了一大半算力`
      : `估算 API 价值 ${formatUsd(ds.totalCostUsd, { compact: true })}，光靠 Prompt Cache 就生生省下 ${formatUsd(ds.cacheSavedUsd, { compact: true })}（命中率 ${hitPct}）`;
    return [
      `刚用 TokenGlass 测了一下我的赛博修仙境界 🧾⚡`,
      ``,
      `${rangeZh}横跨 ${toolsCount} 款本地 AI 工具一共炼化了 ${tokens} Tokens，已踏入【${realmLabel} · ${cultivation.current.titleZh}】！主力法宝是 ${topModel}，${costPart}！`,
      `人格认证：「${archetype.titleZh}」— 约等于通读 ${novels} ${insights.funEquivalents.novelReferenceZh}，最长连续炼丹 ${summary.longestStreak} 天 🔥`,
      ``,
      `100% 本地扫描、不用填 API Key，终端一行直接出小票和海报：`,
      `npx -y github:lida408/tokenglass`,
      `#TokenGlass #赛博修仙 #AICoding #开发者年度账单`,
    ].join('\n');
  }

  const costLineEn = options.hideCost
    ? `Hit a ${hitPct} prompt-cache rate across ${toolsCount} local AI coding tools.`
    : `Est. API value ${formatUsd(ds.totalCostUsd, { compact: true })} — prompt caching quietly saved me ${formatUsd(ds.cacheSavedUsd, { compact: true })} (${hitPct} hit rate).`;

  return [
    `Just pulled my AI coding receipt (${rangeEn}) 🧾⚡`,
    ``,
    `• ${tokens} tokens burned · Cyber Cultivation Rank: ${realmLabel} (${cultivation.current.titleEn})`,
    `• Top driver: ${topModel} — ${costLineEn}`,
    `• Archetype: ${archetype.titleEn} · ${summary.longestStreak}-day streak (≈ ${novels} ${insights.funEquivalents.novelReferenceEn})`,
    ``,
    `100% local, zero API keys, instant receipt & Wrapped cards:`,
    `npx -y github:lida408/tokenglass`,
  ].join('\n');
}
