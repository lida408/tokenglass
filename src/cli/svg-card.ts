/**
 * Standalone, self-contained, zero-external-font-dependency GitHub README SVG card generator.
 * Pure TypeScript (zero Node.js imports) — shared by CLI `tokenglass export --format svg`
 * AND the Web UI Share Studio "GitHub Profile Card" template.
 */

import type { DailyPoint, TokenReport } from '../types/report.js';
import { formatCultivationLabel, resolveCultivationStatus } from '../core/cultivation.js';
import {
  escapeXml,
  formatPercent,
  formatRangeLabel,
  formatTokensCompact,
  formatUsd,
  getProviderColor,
  normalizeHandle,
  safeNumber,
  sanitizeReportForExport,
  truncateText,
  type Lang,
} from './format.js';

export interface SvgCardOptions {
  theme?: 'dark' | 'light';
  lang?: Lang;
  handle?: string;
  privacy?: boolean;
  hideCost?: boolean;
}

interface Palette {
  bg: string;
  panel: string;
  panelBorder: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  amberText: string;
  pillBg: string;
  pillBorder: string;
  barTrack: string;
  heat: [string, string, string, string, string];
}

const DARK_PALETTE: Palette = {
  bg: '#0D1117',
  panel: '#161B22',
  panelBorder: '#262C36',
  border: '#30363D',
  textPrimary: '#E6EDF3',
  textSecondary: '#B1BAC4',
  textMuted: '#7D8590',
  accentBg: '#0E241C',
  accentBorder: '#1F6F4A',
  accentText: '#3FB950',
  amberText: '#F0B429',
  pillBg: '#21262D',
  pillBorder: '#30363D',
  barTrack: '#21262D',
  heat: ['#161B22', '#0E4429', '#006D32', '#26A641', '#39D353'],
};

const LIGHT_PALETTE: Palette = {
  bg: '#FFFFFF',
  panel: '#F6F8FA',
  panelBorder: '#D8DEE4',
  border: '#D0D7DE',
  textPrimary: '#1F2328',
  textSecondary: '#424A53',
  textMuted: '#656D76',
  accentBg: '#DAFBE1',
  accentBorder: '#4AC26B',
  accentText: '#1A7F37',
  amberText: '#9A6700',
  pillBg: '#EFF2F5',
  pillBorder: '#D0D7DE',
  barTrack: '#EAEEF2',
  heat: ['#EBEDF0', '#9BE9A8', '#40C463', '#30A14E', '#216E39'],
};

const FONT_SANS =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', Helvetica, Arial, sans-serif";
const FONT_MONO =
  "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace";

function renderHeatmapSection(
  dailySeries: DailyPoint[],
  p: Palette,
  theme: 'dark' | 'light',
): string {
  const parts: string[] = [];

  if (dailySeries.length === 0) {
    // Draw subtle empty 53x7 grid baseline
    const startX = 43;
    const startY = 315;
    for (let col = 0; col < 53; col++) {
      for (let row = 0; row < 7; row++) {
        const x = (startX + col * 14.3).toFixed(1);
        const y = (startY + row * 11.5).toFixed(1);
        parts.push(
          `<rect x="${x}" y="${y}" width="10.5" height="9.5" rx="2" fill="${p.heat[0]}" stroke="${p.panelBorder}" stroke-width="0.4" />`,
        );
      }
    }
    return parts.join('\n    ');
  }

  // Long ranges (>100d): classic GitHub 53-column x 7-row contribution grid
  if (dailySeries.length > 100) {
    const slice = dailySeries.slice(-371);
    const totalCols = 53;
    const totalSlots = totalCols * 7;
    const offset = Math.max(0, totalSlots - slice.length);
    const startX = 43;
    const startY = 315;
    const strokeEmpty = theme === 'dark' ? '#21262D' : '#E1E4E8';

    for (let idx = 0; idx < totalSlots; idx++) {
      const col = Math.floor(idx / 7);
      const row = idx % 7;
      const x = (startX + col * 14.3).toFixed(1);
      const y = (startY + row * 11.5).toFixed(1);
      const dataIdx = idx - offset;
      const point = dataIdx >= 0 ? slice[dataIdx] : undefined;
      const level = point ? Math.max(0, Math.min(4, Math.round(safeNumber(point.intensity)))) : 0;
      const fill = p.heat[level];
      const strokeAttr = level === 0 ? ` stroke="${strokeEmpty}" stroke-width="0.5"` : '';
      parts.push(
        `<rect x="${x}" y="${y}" width="10.5" height="9.5" rx="2" fill="${fill}"${strokeAttr} />`,
      );
    }
    return parts.join('\n    ');
  }

  // Short ranges (<=100d): sleek daily vertical spike sparkbars across 754px width
  const count = dailySeries.length;
  const maxTokens = dailySeries.reduce((m, d) => Math.max(m, safeNumber(d.totalTokens)), 0);
  const startX = 43;
  const chartW = 754;
  const baseY = 394;
  const maxBarH = 72;
  const gap = count > 40 ? 2.5 : count > 14 ? 4 : 8;
  const barW = Math.max(3, (chartW - gap * Math.max(0, count - 1)) / Math.max(1, count));

  parts.push(
    `<line x1="${startX}" y1="${baseY}" x2="${startX + chartW}" y2="${baseY}" stroke="${p.panelBorder}" stroke-width="1" />`,
  );

  for (let i = 0; i < count; i++) {
    const d = dailySeries[i];
    const val = safeNumber(d.totalTokens);
    const ratio = maxTokens > 0 ? val / maxTokens : 0;
    const barH = val > 0 ? Math.max(5, ratio * maxBarH) : 3;
    const x = (startX + i * (barW + gap)).toFixed(1);
    const y = (baseY - barH).toFixed(1);
    const level = Math.max(0, Math.min(4, Math.round(safeNumber(d.intensity))));
    const fill = val > 0 ? p.heat[Math.max(1, level)] : p.barTrack;
    const rx = Math.min(3, barW / 2).toFixed(1);
    parts.push(
      `<rect x="${x}" y="${y}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="${rx}" fill="${fill}" />`,
    );
  }

  return parts.join('\n    ');
}

/**
 * Generates a standalone, valid, zero-external-dependency SVG card for GitHub READMEs.
 */
export function generateGithubSvgCard(
  report: TokenReport,
  options: SvgCardOptions = {},
): string {
  const theme = options.theme ?? 'dark';
  const lang: Lang = options.lang ?? 'en';
  const hideCost = Boolean(options.hideCost);
  const clean = sanitizeReportForExport(report, { privacy: options.privacy });
  const p = theme === 'light' ? LIGHT_PALETTE : DARK_PALETTE;

  const { summary, insights, byTool, dailySeries, meta } = clean;
  const detail = clean.localDetail ?? clean;
  const hasAccount = Boolean(meta.account);
  const ds = detail.summary;
  const byModel = detail.byModel;
  const archetype = hasAccount && summary.rollupTokens === summary.totalTokens
    ? detail.insights.archetype
    : insights.archetype;
  const handle = normalizeHandle(options.handle);
  const safeHandle = handle ? truncateText(handle, 24) : '';
  const rangeLabel = formatRangeLabel(meta.range, lang);

  const cultivation = insights.cultivation ?? resolveCultivationStatus(safeNumber(summary.totalTokens));
  const realmBadge = formatCultivationLabel(cultivation, lang);
  const archetypeTitle = lang === 'zh' ? archetype.titleZh : archetype.titleEn;

  const totalTokens = safeNumber(summary.totalTokens);
  const detailTotalTokens = safeNumber(ds.totalTokens);
  const totalCost = safeNumber(ds.totalCostUsd);
  const cacheSaved = safeNumber(ds.cacheSavedUsd);
  const cacheHitRate = safeNumber(ds.cacheHitRate);
  const activeDays = safeNumber(summary.activeDays);
  const longestStreak = safeNumber(summary.longestStreak);
  const avgPerDay = safeNumber(insights.avgTokensPerActiveDay);
  const toolsCount = Math.max(0, byTool.length);

  // Tile 2 adapts cleanly when hideCost is enabled
  const tile1Label = lang === 'zh' ? '总消耗 TOKENS' : 'TOTAL TOKENS';
  const tile1Val = formatTokensCompact(totalTokens, lang);
  const tile1Sub =
    lang === 'zh'
      ? `${activeDays}天活跃 · ${ds.totalSessions}会话`
      : `${activeDays}d active · ${ds.totalSessions} sessions`;

  const tile2Label = hideCost
    ? lang === 'zh'
      ? '日均 TOKENS'
      : 'AVG / ACTIVE DAY'
    : lang === 'zh'
      ? '估算 API 价值'
      : 'EST. API VALUE';
  const tile2Val = hideCost ? formatTokensCompact(avgPerDay, lang) : formatUsd(totalCost, { compact: false });
  const tile2Sub =
    lang === 'zh'
      ? `横跨 ${toolsCount} 款本地 AI 工具`
      : `across ${toolsCount} local AI tools`;

  const tile3Label = hideCost
    ? lang === 'zh'
      ? '缓存命中率'
      : 'CACHE HIT RATE'
    : lang === 'zh'
      ? '缓存为你省下'
      : 'CACHE SAVED';
  const tile3Val = hideCost
    ? formatPercent(cacheHitRate, 1)
    : `+${formatUsd(cacheSaved, { compact: false })}`;
  const tile3Sub = hideCost
    ? lang === 'zh'
      ? `${formatTokensCompact(ds.cacheReadTokens, lang)} 缓存读取`
      : `${formatTokensCompact(ds.cacheReadTokens, lang)} cached read`
    : lang === 'zh'
      ? `${formatPercent(cacheHitRate, 1)} 提示词缓存命中`
      : `${formatPercent(cacheHitRate, 1)} prompt cache hit`;

  const tile4Label = lang === 'zh' ? '赛博修仙境界' : 'CULTIVATION RANK';
  const tile4Val = lang === 'zh' ? cultivation.current.realmZh : cultivation.current.realmEn;
  const tile4Sub =
    lang === 'zh'
      ? `${cultivation.current.titleZh} · 连击 ${longestStreak}天`
      : `${cultivation.current.titleEn} · ${longestStreak}d streak`;

  // Top Models stacked bar + 2x2 legend (left panel: x=24..496, inner x=40..480, width=440)
  const topModels = byModel.slice(0, 4);
  const barWidth = 440;
  let barSegmentsSvg = '';
  let modelLegendSvg = '';

  if (topModels.length > 0 && detailTotalTokens > 0) {
    let cursorX = 40;
    const usedShare = topModels.reduce((s, m) => s + Math.max(0, safeNumber(m.tokenShare)), 0);
    const otherShare = Math.max(0, 1 - usedShare);

    const segments = topModels.map((m) => ({
      share: Math.max(0, safeNumber(m.tokenShare)),
      color: getProviderColor(m.provider),
    }));
    if (otherShare > 0.005) {
      segments.push({ share: otherShare, color: p.textMuted });
    }

    const totalSegShare = segments.reduce((s, seg) => s + seg.share, 0) || 1;
    const segRects: string[] = [];
    segments.forEach((seg, idx) => {
      const isLast = idx === segments.length - 1;
      const w = isLast
        ? Math.max(0, 40 + barWidth - cursorX)
        : Math.max(2, (seg.share / totalSegShare) * barWidth);
      segRects.push(
        `<rect x="${cursorX.toFixed(1)}" y="198" width="${w.toFixed(1)}" height="9" fill="${seg.color}" />`,
      );
      cursorX += w;
    });
    barSegmentsSvg = `
    <clipPath id="tg-model-bar-clip">
      <rect x="40" y="198" width="${barWidth}" height="9" rx="4.5" />
    </clipPath>
    <rect x="40" y="198" width="${barWidth}" height="9" rx="4.5" fill="${p.barTrack}" />
    <g clip-path="url(#tg-model-bar-clip)">
      ${segRects.join('\n      ')}
    </g>`;

    const legendItems: string[] = [];
    topModels.forEach((m, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const lx = col === 0 ? 40 : 266;
      const ly = row === 0 ? 228 : 254;
      const color = getProviderColor(m.provider);
      const name = escapeXml(truncateText(m.displayName, 14));
      const statText = hideCost
        ? `${formatTokensCompact(m.totalTokens, lang)} (${formatPercent(m.tokenShare, 0)})`
        : `${formatTokensCompact(m.totalTokens, lang)} · ${formatUsd(m.costUsd, { compact: true })}`;

      legendItems.push(`
      <circle cx="${lx + 4}" cy="${ly - 4}" r="3.5" fill="${color}" />
      <text x="${lx + 13}" y="${ly}" font-family="${FONT_SANS}" font-size="11" font-weight="600" fill="${p.textPrimary}">${name}</text>
      <text x="${lx + 214}" y="${ly}" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="${p.textMuted}">${escapeXml(statText)}</text>`);
    });
    modelLegendSvg = legendItems.join('');
  } else {
    barSegmentsSvg = `<rect x="40" y="198" width="${barWidth}" height="9" rx="4.5" fill="${p.barTrack}" />`;
    modelLegendSvg = `<text x="40" y="236" font-family="${FONT_SANS}" font-size="12" fill="${p.textMuted}">${escapeXml(
      lang === 'zh' ? '该时间范围内暂无模型调用记录' : 'No model usage recorded in this range',
    )}</text>`;
  }

  // Right panel: Token Anatomy + Fun Equivalent (x=508..816, inner x=524..800, width=276)
  const anatBarW = 276;
  const anatTotal = Math.max(
    1,
    safeNumber(ds.cacheReadTokens) +
      safeNumber(ds.inputTokens) +
      safeNumber(ds.cacheWriteTokens) +
      safeNumber(ds.outputTokens),
  );
  const anatParts = [
    {
      label: lang === 'zh' ? '缓存读取' : 'Cache Read',
      val: safeNumber(ds.cacheReadTokens),
      color: p.accentText,
    },
    {
      label: lang === 'zh' ? '新增输入' : 'Input',
      val: safeNumber(ds.inputTokens),
      color: '#3B82F6',
    },
    {
      label: lang === 'zh' ? '缓存写入' : 'Cache Write',
      val: safeNumber(ds.cacheWriteTokens),
      color: '#F59E0B',
    },
    {
      label: lang === 'zh' ? '生成输出' : 'Output',
      val: safeNumber(ds.outputTokens),
      color: '#E07A5F',
    },
  ];

  let anatCursor = 524;
  const anatRects: string[] = [];
  if (detailTotalTokens > 0) {
    anatParts.forEach((seg, idx) => {
      const share = seg.val / anatTotal;
      if (share <= 0) return;
      const isLast = idx === anatParts.length - 1;
      const w = isLast
        ? Math.max(0, 524 + anatBarW - anatCursor)
        : Math.max(2, share * anatBarW);
      anatRects.push(
        `<rect x="${anatCursor.toFixed(1)}" y="198" width="${w.toFixed(1)}" height="9" fill="${seg.color}" />`,
      );
      anatCursor += w;
    });
  }

  const anatLegend = anatParts
    .map((seg, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const lx = col === 0 ? 524 : 666;
      const ly = row === 0 ? 225 : 243;
      const pct = detailTotalTokens > 0 ? formatPercent(seg.val / anatTotal, 0) : '0%';
      return `
      <rect x="${lx}" y="${ly - 7.5}" width="7" height="7" rx="1.5" fill="${seg.color}" />
      <text x="${lx + 11}" y="${ly}" font-family="${FONT_SANS}" font-size="10.5" fill="${p.textSecondary}">${escapeXml(seg.label)}</text>
      <text x="${lx + 132}" y="${ly}" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" fill="${p.textPrimary}">${pct}</text>`;
    })
    .join('');

  const funNoteRaw =
    lang === 'zh'
      ? `≈ ${insights.funEquivalents.novelsRead.toLocaleString('en-US')} ${insights.funEquivalents.novelReferenceZh} · ${formatTokensCompact(detail.insights.funEquivalents.codeLinesApprox, lang)} 行代码`
      : `≈ ${insights.funEquivalents.novelsRead.toLocaleString('en-US')} ${insights.funEquivalents.novelReferenceEn} · ${formatTokensCompact(detail.insights.funEquivalents.codeLinesApprox, lang)} LOC`;
  const funNote = escapeXml(truncateText(funNoteRaw, 40));

  // Heatmap header text
  const heatmapTitle =
    dailySeries.length > 100
      ? lang === 'zh'
        ? `全年活跃热力图（${dailySeries.length} 天）`
        : `ACTIVITY HEATMAP (${dailySeries.length}D)`
      : lang === 'zh'
        ? `每日 Token 脉冲（${rangeLabel}）`
        : `DAILY TOKEN CADENCE (${rangeLabel})`;

  const peakNote = summary.peakDay
    ? lang === 'zh'
      ? `峰值 ${formatTokensCompact(summary.peakDay.totalTokens, lang)}${summary.peakDay.date ? ` (${summary.peakDay.date})` : ''}`
      : `Peak ${formatTokensCompact(summary.peakDay.totalTokens, lang)}${summary.peakDay.date ? ` on ${summary.peakDay.date}` : ''}`
    : '';

  const heatmapSvg = renderHeatmapSection(dailySeries, p, theme);

  const legendLess = lang === 'zh' ? '少' : 'Less';
  const legendMore = lang === 'zh' ? '多' : 'More';
  const footerLeft = hasAccount
    ? lang === 'zh'
      ? `官方汇总 + 本机明细${clean.meta.privacySafe ? ' · 隐私脱敏' : ''}`
      : `account + local detail${clean.meta.privacySafe ? ' · privacy mode' : ''}`
    : lang === 'zh'
      ? `100% 本地扫描 · 零 API Key${clean.meta.privacySafe ? ' · 隐私脱敏' : ''}${meta.mode === 'demo' ? ' · DEMO' : ''}`
      : `100% local · zero API keys${clean.meta.privacySafe ? ' · privacy mode' : ''}${meta.mode === 'demo' ? ' · demo data' : ''}`;

  const handlePill = safeHandle
    ? `<g transform="translate(154, 21)">
        <rect x="0" y="0" width="${Math.min(185, safeHandle.length * 7.6 + 20).toFixed(0)}" height="24" rx="12" fill="${p.pillBg}" stroke="${p.pillBorder}" stroke-width="1" />
        <text x="10" y="16" font-family="${FONT_MONO}" font-size="11.5" font-weight="600" fill="${p.textPrimary}">${escapeXml(safeHandle)}</text>
      </g>`
    : '';

  const rangePillX = safeHandle
    ? 162 + Math.min(185, safeHandle.length * 7.6 + 20)
    : 154;
  const rangePillW = Math.max(76, rangeLabel.length * (lang === 'zh' ? 12 : 7.2) + 20);

  const ariaLabel = escapeXml(
    `TokenGlass AI Usage Card${safeHandle ? ` for ${safeHandle}` : ''}: ${tile1Val} tokens`,
  );

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="840" height="440" viewBox="0 0 840 440" role="img" aria-label="${ariaLabel}">
  <title>${ariaLabel}</title>
  <defs>
    <linearGradient id="tg-prism" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#34D399" />
      <stop offset="100%" stop-color="#10B981" />
    </linearGradient>
    <clipPath id="tg-anat-bar-clip">
      <rect x="524" y="198" width="${anatBarW}" height="9" rx="4.5" />
    </clipPath>
  </defs>

  <!-- Outer Card Frame -->
  <rect x="0.5" y="0.5" width="839" height="439" rx="14" fill="${p.bg}" stroke="${p.border}" stroke-width="1" />

  <!-- Top Header Strip -->
  <g>
    <!-- Geometric Prism Mark -->
    <g transform="translate(24, 20)">
      <rect x="0" y="0" width="26" height="26" rx="7" fill="${p.accentBg}" stroke="${p.accentBorder}" stroke-width="1" />
      <polygon points="13,5 21,13 13,21 5,13" fill="none" stroke="url(#tg-prism)" stroke-width="2" stroke-linejoin="round" />
      <circle cx="13" cy="13" r="2.2" fill="${p.accentText}" />
    </g>
    <text x="58" y="38" font-family="${FONT_SANS}" font-size="16" font-weight="700" letter-spacing="-0.3" fill="${p.textPrimary}">TokenGlass</text>
    ${handlePill}
    <g transform="translate(${rangePillX.toFixed(0)}, 21)">
      <rect x="0" y="0" width="${rangePillW.toFixed(0)}" height="24" rx="12" fill="${p.panel}" stroke="${p.panelBorder}" stroke-width="1" />
      <text x="${(rangePillW / 2).toFixed(1)}" y="16" text-anchor="middle" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" letter-spacing="0.4" fill="${p.textSecondary}">${escapeXml(rangeLabel)}</text>
    </g>

    <!-- Right Cyber Cultivation & Archetype Badge + Date Window -->
    <text x="816" y="31" text-anchor="end" font-family="${FONT_SANS}" font-size="12" font-weight="700" fill="${p.accentText}">${escapeXml(truncateText(`✦ ${realmBadge} · ${archetypeTitle}`, 48))}</text>
    <text x="816" y="48" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="${p.textMuted}">${escapeXml(`${meta.startDate} → ${meta.endDate} · Lv.${cultivation.current.level}/${cultivation.totalTiers}`)}</text>
  </g>

  <line x1="24" y1="60" x2="816" y2="60" stroke="${p.panelBorder}" stroke-width="1" />

  <!-- Hero KPI Row (4 equal tiles: 189px each, 12px gaps) -->
  <g>
    <!-- Tile 1: Total Tokens -->
    <rect x="24" y="72" width="189" height="78" rx="10" fill="${p.panel}" stroke="${p.panelBorder}" stroke-width="1" />
    <text x="38" y="92" font-family="${FONT_MONO}" font-size="10" font-weight="600" letter-spacing="0.6" fill="${p.textMuted}">${escapeXml(tile1Label)}</text>
    <text x="38" y="122" font-family="${FONT_MONO}" font-size="${tile1Val.length >= 8 ? '21' : '25'}" font-weight="700" letter-spacing="-0.6" fill="${p.textPrimary}">${escapeXml(tile1Val)}</text>
    <text x="38" y="140" font-family="${FONT_SANS}" font-size="10.5" fill="${p.textMuted}">${escapeXml(truncateText(tile1Sub, 30))}</text>

    <!-- Tile 2: Est. API Value (or Avg/Day when hideCost) -->
    <rect x="225" y="72" width="189" height="78" rx="10" fill="${p.panel}" stroke="${p.panelBorder}" stroke-width="1" />
    <text x="239" y="92" font-family="${FONT_MONO}" font-size="10" font-weight="600" letter-spacing="0.6" fill="${p.textMuted}">${escapeXml(tile2Label)}</text>
    <text x="239" y="122" font-family="${FONT_MONO}" font-size="${tile2Val.length >= 10 ? '20' : '25'}" font-weight="700" letter-spacing="-0.6" fill="${p.textPrimary}">${escapeXml(tile2Val)}</text>
    <text x="239" y="140" font-family="${FONT_SANS}" font-size="10.5" fill="${p.textMuted}">${escapeXml(truncateText(tile2Sub, 30))}</text>

    <!-- Tile 3: Cache Saved Highlight -->
    <rect x="426" y="72" width="189" height="78" rx="10" fill="${p.accentBg}" stroke="${p.accentBorder}" stroke-width="1" />
    <text x="440" y="92" font-family="${FONT_MONO}" font-size="10" font-weight="700" letter-spacing="0.6" fill="${p.accentText}">${escapeXml(tile3Label)}</text>
    <text x="440" y="122" font-family="${FONT_MONO}" font-size="${tile3Val.length >= 10 ? '20' : '25'}" font-weight="700" letter-spacing="-0.6" fill="${p.accentText}">${escapeXml(tile3Val)}</text>
    <text x="440" y="140" font-family="${FONT_SANS}" font-size="10.5" fill="${p.textSecondary}">${escapeXml(truncateText(tile3Sub, 30))}</text>

    <!-- Tile 4: Cyber Cultivation Rank -->
    <rect x="627" y="72" width="189" height="78" rx="10" fill="${p.panel}" stroke="${p.panelBorder}" stroke-width="1" />
    <text x="641" y="92" font-family="${FONT_MONO}" font-size="10" font-weight="600" letter-spacing="0.6" fill="${p.textMuted}">${escapeXml(tile4Label)}</text>
    <text x="641" y="121" font-family="${FONT_SANS}" font-size="${lang === 'zh' ? '22' : '19'}" font-weight="700" letter-spacing="-0.4" fill="${p.amberText}">${escapeXml(truncateText(tile4Val, 15))}</text>
    <text x="641" y="140" font-family="${FONT_SANS}" font-size="10.5" fill="${p.textMuted}">${escapeXml(truncateText(tile4Sub, 28))}</text>
  </g>

  <!-- Middle Row: Top Models (Left) & Token Anatomy (Right) -->
  <g>
    <!-- Top Models Panel -->
    <rect x="24" y="162" width="472" height="110" rx="10" fill="${p.panel}" stroke="${p.panelBorder}" stroke-width="1" />
    <text x="40" y="183" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" letter-spacing="0.6" fill="${p.textMuted}">${escapeXml(lang === 'zh' ? '主力模型分布' : 'TOP MODELS')}</text>
    <text x="480" y="183" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="${p.textMuted}">${escapeXml(lang === 'zh' ? `共 ${byModel.length} 个模型` : `${byModel.length} models`)}</text>
    ${barSegmentsSvg}
    ${modelLegendSvg}

    <!-- Token Anatomy Panel -->
    <rect x="508" y="162" width="308" height="110" rx="10" fill="${p.panel}" stroke="${p.panelBorder}" stroke-width="1" />
    <text x="524" y="183" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" letter-spacing="0.6" fill="${p.textMuted}">${escapeXml(lang === 'zh' ? 'TOKEN 结构构成' : 'TOKEN ANATOMY')}</text>
    <rect x="524" y="198" width="${anatBarW}" height="9" rx="4.5" fill="${p.barTrack}" />
    <g clip-path="url(#tg-anat-bar-clip)">
      ${anatRects.join('\n      ')}
    </g>
    ${anatLegend}
    <text x="524" y="262" font-family="${FONT_SANS}" font-size="10.5" fill="${p.textMuted}">${funNote}</text>
  </g>

  <!-- Bottom Row: 52-Week Activity Heatmap -->
  <g>
    <rect x="24" y="284" width="792" height="120" rx="10" fill="${p.panel}" stroke="${p.panelBorder}" stroke-width="1" />
    <text x="43" y="303" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" letter-spacing="0.6" fill="${p.textMuted}">${escapeXml(heatmapTitle)}</text>
    ${peakNote ? `<text x="560" y="303" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="${p.amberText}">${escapeXml(peakNote)}</text>` : ''}
    <!-- Heatmap Intensity Legend -->
    <g transform="translate(658, 293)">
      <text x="0" y="9" font-family="${FONT_SANS}" font-size="10" fill="${p.textMuted}">${escapeXml(legendLess)}</text>
      <rect x="28" y="1" width="9.5" height="9.5" rx="2" fill="${p.heat[0]}" stroke="${p.panelBorder}" stroke-width="0.5" />
      <rect x="41" y="1" width="9.5" height="9.5" rx="2" fill="${p.heat[1]}" />
      <rect x="54" y="1" width="9.5" height="9.5" rx="2" fill="${p.heat[2]}" />
      <rect x="67" y="1" width="9.5" height="9.5" rx="2" fill="${p.heat[3]}" />
      <rect x="80" y="1" width="9.5" height="9.5" rx="2" fill="${p.heat[4]}" />
      <text x="96" y="9" font-family="${FONT_SANS}" font-size="10" fill="${p.textMuted}">${escapeXml(legendMore)}</text>
    </g>
    ${heatmapSvg}
  </g>

  <!-- Footer Strip -->
  <g>
    <text x="24" y="426" font-family="${FONT_SANS}" font-size="11" fill="${p.textMuted}">${escapeXml(footerLeft)}</text>
    <rect x="592" y="411" width="224" height="21" rx="6" fill="${p.pillBg}" stroke="${p.pillBorder}" stroke-width="1" />
    <text x="704" y="425" text-anchor="middle" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" fill="${p.accentText}">npx -y github:lida408/tokenglass</text>
  </g>
</svg>
`;
}
