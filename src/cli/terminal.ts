/**
 * Screenshot-ready ANSI Terminal Receipt + 52-Week Unicode Heatmap + Model Bar Chart renderer.
 * Designed for crisp 76-column rendering across macOS, Linux, and Windows terminals,
 * with accurate ANSI-stripped & CJK double-width alignment.
 */

import type { DailyPoint, ProviderId, TokenReport } from '../types/report.js';
import { formatCultivationLabel, resolveCultivationStatus } from '../core/cultivation.js';
import {
  formatPercent,
  formatRangeLabel,
  formatTaskTime,
  formatTokensCompact,
  formatUsd,
  normalizeHandle,
  safeNumber,
  sanitizeReportForExport,
  type Lang,
} from './format.js';

export interface TerminalRenderOptions {
  color?: boolean;
  lang?: Lang;
  handle?: string;
  privacy?: boolean;
  hideCost?: boolean;
  theme?: 'dark' | 'light';
}

const BOX_WIDTH = 76;
const INNER_WIDTH = BOX_WIDTH - 4; // '│ ' + content(72) + ' │'

// eslint-disable-next-line no-control-regex
const ANSI_REGEX = /\x1B\[[0-9;]*m/g;

export function stripAnsi(input: string): string {
  return input.replace(ANSI_REGEX, '');
}

/**
 * Estimates terminal display column width (CJK / fullwidth glyphs count as 2 columns).
 */
export function visibleWidth(input: string): number {
  const plain = stripAnsi(input);
  let width = 0;
  for (const ch of plain) {
    const cp = ch.codePointAt(0) ?? 0;
    if (isWideCodePoint(cp)) {
      width += 2;
    } else {
      width += 1;
    }
  }
  return width;
}

function isWideCodePoint(cp: number): boolean {
  return (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0x303e) ||
    (cp >= 0x3041 && cp <= 0x33ff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x4e00 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe10 && cp <= 0xfe6f) ||
    (cp >= 0xff01 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x20000 && cp <= 0x2fffd)
  );
}

function truncateVisible(input: string, maxCols: number): string {
  if (visibleWidth(input) <= maxCols) return input;
  const plain = stripAnsi(input);
  let out = '';
  let w = 0;
  const target = Math.max(0, maxCols - 1);
  for (const ch of plain) {
    const cw = isWideCodePoint(ch.codePointAt(0) ?? 0) ? 2 : 1;
    if (w + cw > target) break;
    out += ch;
    w += cw;
  }
  return maxCols > 0 ? `${out}…` : '';
}

function padRightVisible(input: string, width: number): string {
  const cur = visibleWidth(input);
  if (cur >= width) return input;
  return input + ' '.repeat(width - cur);
}

function padLeftVisible(input: string, width: number): string {
  const cur = visibleWidth(input);
  if (cur >= width) return input;
  return ' '.repeat(width - cur) + input;
}

function makeStylist(enabled: boolean, theme: 'dark' | 'light') {
  const wrap = (code: string) => (text: string) => (enabled ? `\x1b[${code}m${text}\x1b[0m` : text);
  const dark = theme !== 'light';
  return {
    bold: wrap('1'),
    dim: wrap(dark ? '38;5;244' : '38;5;242'),
    border: wrap(dark ? '38;5;239' : '38;5;248'),
    muted: wrap(dark ? '38;5;246' : '38;5;243'),
    ink: wrap(dark ? '38;5;255' : '38;5;234'),
    emerald: wrap(dark ? '38;5;48' : '38;5;28'),
    emeraldBold: wrap(dark ? '1;38;5;48' : '1;38;5;28'),
    amber: wrap(dark ? '38;5;214' : '38;5;136'),
    amberBold: wrap(dark ? '1;38;5;214' : '1;38;5;136'),
    coral: wrap(dark ? '38;5;209' : '38;5;166'),
    blue: wrap(dark ? '38;5;75' : '38;5;26'),
    indigo: wrap(dark ? '38;5;105' : '38;5;62'),
    cyan: wrap(dark ? '38;5;45' : '38;5;31'),
    heat: [
      wrap(dark ? '38;5;238' : '38;5;251'),
      wrap(dark ? '38;5;22' : '38;5;114'),
      wrap(dark ? '38;5;28' : '38;5;71'),
      wrap(dark ? '38;5;41' : '38;5;35'),
      wrap(dark ? '38;5;48' : '38;5;28'),
    ],
  };
}

function providerColorFn(
  provider: ProviderId,
  s: ReturnType<typeof makeStylist>,
): (text: string) => string {
  switch (provider) {
    case 'anthropic':
      return s.coral;
    case 'openai':
      return s.emerald;
    case 'google':
      return s.blue;
    case 'deepseek':
      return s.indigo;
    case 'xai':
      return s.amber;
    case 'meta':
      return s.cyan;
    default:
      return s.muted;
  }
}

function makeBoxHelpers(s: ReturnType<typeof makeStylist>) {
  const top = () => s.border(`╭${'─'.repeat(BOX_WIDTH - 2)}╮`);
  const bottom = () => s.border(`╰${'─'.repeat(BOX_WIDTH - 2)}╯`);
  const divider = () => s.border(`├${'─'.repeat(BOX_WIDTH - 2)}┤`);
  const dotted = () => `${s.border('│')} ${s.dim('┈'.repeat(INNER_WIDTH))} ${s.border('│')}`;
  const line = (content = '') => {
    const vis = visibleWidth(content);
    const body =
      vis > INNER_WIDTH ? truncateVisible(content, INNER_WIDTH) : padRightVisible(content, INNER_WIDTH);
    return `${s.border('│')} ${body} ${s.border('│')}`;
  };
  const splitLine = (left: string, right: string) => {
    const lw = visibleWidth(left);
    const rw = visibleWidth(right);
    const gap = Math.max(1, INNER_WIDTH - lw - rw);
    if (lw + rw + 1 > INNER_WIDTH) {
      const availLeft = Math.max(4, INNER_WIDTH - rw - 1);
      const clipped = truncateVisible(left, availLeft);
      const g = Math.max(1, INNER_WIDTH - visibleWidth(clipped) - rw);
      return line(`${clipped}${' '.repeat(g)}${right}`);
    }
    return line(`${left}${' '.repeat(gap)}${right}`);
  };
  return { top, bottom, divider, dotted, line, splitLine };
}

function renderUnicodeBar(ratio: number, width: number, fillFn: (t: string) => string, s: ReturnType<typeof makeStylist>): string {
  const clamped = Math.max(0, Math.min(1, safeNumber(ratio)));
  const filled = Math.round(clamped * width);
  const empty = Math.max(0, width - filled);
  return `${filled > 0 ? fillFn('█'.repeat(filled)) : ''}${empty > 0 ? s.dim('░'.repeat(empty)) : ''}`;
}

function renderHeatmapLines(
  dailySeries: DailyPoint[],
  s: ReturnType<typeof makeStylist>,
  lang: Lang,
): string[] {
  const glyphs = ['·', '░', '▒', '▓', '█'] as const;
  const lines: string[] = [];

  if (dailySeries.length === 0) {
    lines.push(s.muted(lang === 'zh' ? '  (暂无活跃热力数据)' : '  (No daily activity recorded)'));
    return lines;
  }

  // Always show a crisp 53-week (or actual weeks) x 7-row Unicode grid
  const slice = dailySeries.slice(-365);
  const offset = new Date(slice[0].date + 'T00:00:00Z').getUTCDay();
  const cols = Math.max(7, Math.ceil((slice.length + offset) / 7));

  // Month label row above grid (compact, spaced at col positions)
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (cols >= 12) {
    const headerChars = new Array<string>(cols).fill(' ');
    let lastMonth = -1;
    let lastPlacedCol = -4;
    for (let c = 0; c < cols; c++) {
      const idx = c * 7 - offset;
      const pt = idx >= 0 ? slice[idx] : undefined;
      if (!pt) continue;
      const monthNum = Number(pt.date.slice(5, 7)) - 1;
      if (monthNum >= 0 && monthNum < 12 && monthNum !== lastMonth && c - lastPlacedCol >= 4 && c + 3 <= cols) {
        const lbl = monthNames[monthNum];
        headerChars[c] = lbl[0];
        headerChars[c + 1] = lbl[1];
        headerChars[c + 2] = lbl[2];
        lastMonth = monthNum;
        lastPlacedCol = c;
      }
    }
    lines.push(`     ${s.dim(headerChars.join(''))}`);
  }

  const dayLabels = ['   ', 'Mon', '   ', 'Wed', '   ', 'Fri', '   '];
  for (let row = 0; row < 7; row++) {
    let rowStr = '';
    for (let col = 0; col < cols; col++) {
      const slot = col * 7 + row;
      const dataIdx = slot - offset;
      const pt = dataIdx >= 0 ? slice[dataIdx] : undefined;
      const level = pt ? Math.max(0, Math.min(4, Math.round(safeNumber(pt.intensity)))) : 0;
      rowStr += s.heat[level](glyphs[level]);
    }
    lines.push(`${s.dim(dayLabels[row])}  ${rowStr}`);
  }

  return lines;
}

/**
 * Renders the full screenshot-ready ANSI Terminal Receipt + 52-Week Unicode Heatmap + Model Bar Chart.
 */
export function renderTerminalReceipt(
  report: TokenReport,
  options: TerminalRenderOptions = {},
): string {
  const color = options.color ?? true;
  const lang: Lang = options.lang ?? 'en';
  const hideCost = Boolean(options.hideCost);
  const theme = options.theme ?? 'dark';
  const clean = sanitizeReportForExport(report, { privacy: options.privacy });
  const s = makeStylist(color, theme);
  const box = makeBoxHelpers(s);

  const { summary, insights, byTool, dailySeries, meta } = clean;
  const detail = clean.localDetail ?? clean;
  const hasAccount = Boolean(meta.account);
  const ds = detail.summary;
  const byModel = detail.byModel;
  const byProject = detail.byProject;
  const archetype = hasAccount && summary.rollupTokens === summary.totalTokens
    ? detail.insights.archetype
    : insights.archetype;
  const handle = normalizeHandle(options.handle);
  const rangeLabel = formatRangeLabel(meta.range, lang);
  const badges: string[] = [rangeLabel];
  if (meta.mode === 'demo') badges.push('DEMO');
  if (hasAccount) badges.push(meta.selectedTool === 'codex' ? (lang === 'zh' ? 'Codex 官方' : 'CODEX ACCOUNT') : (lang === 'zh' ? '官方+本机' : 'ACCOUNT+LOCAL'));
  if (clean.meta.privacySafe) badges.push(lang === 'zh' ? '隐私脱敏' : 'PRIVACY');
  if (hideCost) badges.push(lang === 'zh' ? '隐藏金额' : 'GIFT RECEIPT');

  const out: string[] = [];

  // Top Header
  out.push(box.top());
  out.push(
    box.splitLine(
      `${s.emeraldBold('◈ TOKENGLASS')}${handle ? `  ${s.ink(handle)}` : ''}`,
      s.muted(badges.join(' · ')),
    ),
  );
  out.push(
    box.splitLine(
      s.dim(lang === 'zh' ? '本地 AI Token 消费热敏小票' : 'LOCAL AI TOKEN RECEIPT & HEATMAP'),
      s.dim(`${meta.startDate} → ${meta.endDate}`),
    ),
  );
  out.push(box.divider());

  // Hero KPI Strip (4 columns neatly spaced across 72 cols)
  const kpi1Lbl = lang === 'zh' ? '总 TOKENS' : 'TOTAL TOKENS';
  const kpi1Val = s.bold(s.ink(formatTokensCompact(summary.totalTokens, lang)));

  const kpi2Lbl = hideCost
    ? lang === 'zh'
      ? '日均 TOKENS'
      : 'AVG / DAY'
    : lang === 'zh'
      ? '估算 API 价值'
      : 'EST. API VALUE';
  const kpi2Val = hideCost
    ? s.bold(s.ink(formatTokensCompact(insights.avgTokensPerActiveDay, lang)))
    : s.bold(s.ink(formatUsd(ds.totalCostUsd)));

  const kpi3Lbl = hideCost
    ? lang === 'zh'
      ? '缓存命中率'
      : 'CACHE HIT'
    : lang === 'zh'
      ? '缓存省下'
      : 'CACHE SAVED';
  const kpi3Val = hideCost
    ? s.emeraldBold(formatPercent(ds.cacheHitRate, 1))
    : s.emeraldBold(`-${formatUsd(ds.cacheSavedUsd)}`);

  const kpi4Lbl = lang === 'zh' ? '最长连击' : 'STREAK';
  const kpi4Val = s.amberBold(
    lang === 'zh'
      ? `${summary.longestStreak}天 (现${summary.currentStreak}天)`
      : `${summary.longestStreak}d (${summary.currentStreak}d now)`,
  );

  const colW = 18;
  out.push(
    box.line(
      padRightVisible(s.muted(kpi1Lbl), colW) +
        padRightVisible(s.muted(kpi2Lbl), colW) +
        padRightVisible(s.emerald(kpi3Lbl), colW) +
        padRightVisible(s.muted(kpi4Lbl), colW),
    ),
  );
  out.push(
    box.line(
      padRightVisible(kpi1Val, colW) +
        padRightVisible(kpi2Val, colW) +
        padRightVisible(kpi3Val, colW) +
        padRightVisible(kpi4Val, colW),
    ),
  );
  out.push(box.divider());

  out.push(box.splitLine(
    s.muted(lang === 'zh' ? '最长任务用时' : 'LONGEST TASK'),
    s.ink(formatTaskTime(summary.longestTask?.durationMs, lang) + (summary.longestTask?.date ? ' · ' + summary.longestTask.date : '')),
  ));
  if (summary.unclassifiedTokens && !hasAccount) out.push(box.splitLine(
    s.muted(lang === 'zh' ? '未分类 Token' : 'UNCLASSIFIED TOKENS'),
    s.ink(summary.unclassifiedTokens.toLocaleString('en-US')),
  ));
  if (summary.undatedTokens) out.push(box.splitLine(
    s.muted(lang === 'zh' ? '无法归到单日（已计入总量）' : 'UNDATED (INCLUDED IN TOTAL)'),
    s.ink(summary.undatedTokens.toLocaleString('en-US')),
  ));
  out.push(box.dotted());

  // Itemized Receipt Section: Top Models
  out.push(
    box.splitLine(
      s.bold(hasAccount ? (lang === 'zh' ? '模型消耗明细 (本机)' : 'ITEMIZED MODELS (LOCAL)') : (lang === 'zh' ? '模型消耗明细' : 'ITEMIZED MODELS')),
      s.dim(
        lang === 'zh'
          ? `${ds.totalSessions} 会话 · ${ds.totalRequests.toLocaleString('en-US')} 请求`
          : `${ds.totalSessions} sessions · ${ds.totalRequests.toLocaleString('en-US')} reqs`,
      ),
    ),
  );

  if (byModel.length === 0) {
    out.push(box.line(s.muted(lang === 'zh' ? '未发现任何本地 AI 调用记录。' : 'No local AI usage events found in this range.')));
  } else {
    for (const m of byModel.slice(0, 6)) {
      const colorFn = providerColorFn(m.provider, s);
      const bullet = colorFn('●');
      const name = padRightVisible(truncateVisible(m.displayName, 21), 21);
      const bar = renderUnicodeBar(m.tokenShare, 19, colorFn, s);
      const tokStr = padLeftVisible(formatTokensCompact(m.totalTokens, lang), 9);
      const shareStr = padLeftVisible(formatPercent(m.tokenShare, 0), 5);
      const rightCol = hideCost
        ? padLeftVisible(s.emerald(`hit ${formatPercent(m.cacheHitRate, 0)}`), 10)
        : padLeftVisible(s.ink(formatUsd(m.costUsd)), 10);
      out.push(box.line(`${bullet} ${s.ink(name)} ${bar} ${s.muted(tokStr)} ${s.dim(shareStr)} ${rightCol}`));
    }
  }

  out.push(box.dotted());

  // Receipt Totals
  if (hideCost) {
    out.push(
      box.splitLine(
        s.muted(lang === 'zh' ? '缓存读取 TOKENS' : 'PROMPT CACHE READS'),
        s.emeraldBold(`${formatTokensCompact(ds.cacheReadTokens, lang)} (${formatPercent(ds.cacheHitRate, 1)})`),
      ),
    );
    out.push(
      box.splitLine(
        s.bold(lang === 'zh' ? '总计消耗（金额已隐藏）' : 'TOTAL VOLUME (PRICES HIDDEN)'),
        s.bold(s.ink(`${formatTokensCompact(summary.totalTokens, lang)} tokens`)),
      ),
    );
  } else {
    out.push(
      box.splitLine(
        s.muted(lang === 'zh' ? '小计（无缓存原价）' : 'SUBTOTAL (WITHOUT CACHE)'),
        s.muted(formatUsd(ds.uncachedCostUsd)),
      ),
    );
    out.push(
      box.splitLine(
        s.emerald(
          lang === 'zh'
            ? `提示词缓存折扣 (${formatPercent(ds.cacheHitRate, 1)} 命中)`
            : `PROMPT CACHE DISCOUNT (${formatPercent(ds.cacheHitRate, 1)} HIT)`,
        ),
        s.emeraldBold(`-${formatUsd(ds.cacheSavedUsd)}`),
      ),
    );
    out.push(
      box.splitLine(
        s.bold(s.ink(lang === 'zh' ? '已知明细 API 估算' : 'ESTIMATED TOTAL')),
        s.bold(s.ink(formatUsd(ds.totalCostUsd))),
      ),
    );
  }

  out.push(box.divider());

  // 52-Week Unicode Heatmap
  const peakText = summary.peakDay
    ? lang === 'zh'
      ? `峰值 ${formatTokensCompact(summary.peakDay.totalTokens, lang)} (${summary.peakDay.date})`
      : `Peak ${formatTokensCompact(summary.peakDay.totalTokens, lang)} (${summary.peakDay.date})`
    : '';
  const legendText = `${s.dim(lang === 'zh' ? '少' : 'Less')} ${s.heat[0]('·')}${s.heat[1]('░')}${s.heat[2]('▒')}${s.heat[3]('▓')}${s.heat[4]('█')} ${s.dim(lang === 'zh' ? '多' : 'More')}`;

  out.push(
    box.splitLine(
      s.bold(dailySeries.length > 365 ? (lang === 'zh' ? '近 365 天' : 'LAST 365D')
        : (lang === 'zh' ? '活跃热力图' : 'ACTIVITY HEATMAP')) +
        (peakText ? `  ${s.amber(peakText)}` : ''),
      legendText,
    ),
  );
  for (const hLine of renderHeatmapLines(dailySeries, s, lang)) {
    out.push(box.line(hLine));
  }

  out.push(box.divider());

  // Tools & Projects compact strip
  if (byTool.length > 0) {
    const toolsSummary = byTool
      .slice(0, 5)
      .map((t) => `${t.displayName} ${formatPercent(t.tokenShare, 0)}`)
      .join(' · ');
    out.push(
      box.line(
        `${s.muted(lang === 'zh' ? '工具  ' : 'TOOLS ')}${s.ink(truncateVisible(toolsSummary, INNER_WIDTH - 7))}`,
      ),
    );
  }

  if (byProject.length > 0) {
    const projectsSummary = byProject
      .slice(0, 4)
      .map((p) => `${p.projectName} (${formatTokensCompact(p.totalTokens, lang)})`)
      .join(' · ');
    out.push(
      box.line(
        `${s.muted(lang === 'zh' ? '项目  ' : 'REPOS ')}${s.ink(truncateVisible(projectsSummary, INNER_WIDTH - 7))}`,
      ),
    );
  }

  out.push(box.dotted());

  // Cyber Cultivation Realm + Archetype Stamp & Fun Equivalents
  const cultivation = insights.cultivation ?? resolveCultivationStatus(summary.totalTokens);
  const realmBadge = formatCultivationLabel(cultivation, lang);
  const realmTitle = lang === 'zh' ? cultivation.current.titleZh : cultivation.current.titleEn;
  const archetypeTitle = lang === 'zh' ? archetype.titleZh : archetype.titleEn;
  const archetypeStamp = lang === 'zh' ? archetype.stampZh : archetype.stampEn;
  const codeLines = detail.insights.funEquivalents.codeLinesApprox;
  const coffeeCups = detail.insights.funEquivalents.coffeeCups;
  const funLine =
    lang === 'zh'
      ? `≈ 通读 ${insights.funEquivalents.novelsRead.toLocaleString('en-US')} ${insights.funEquivalents.novelReferenceZh} · ~${formatTokensCompact(codeLines, lang)} 行代码 · ${coffeeCups} 杯咖啡`
      : `≈ ${insights.funEquivalents.novelsRead.toLocaleString('en-US')} ${insights.funEquivalents.novelReferenceEn} · ~${formatTokensCompact(codeLines, lang)} lines of code · ${coffeeCups} coffees`;

  out.push(
    box.splitLine(
      `${s.amberBold('✦')} ${s.bold(s.ink(`${realmBadge} · ${realmTitle}`))} ${s.dim(`(${archetypeTitle})`)}`,
      s.emeraldBold(`[ ${archetypeStamp} ]`),
    ),
  );
  out.push(box.line(s.muted(truncateVisible(funLine, INNER_WIDTH))));
  out.push(box.dotted());

  // Barcode + Footer
  const barcode = s.dim('┃┃▌┃▌┃┃▌▌┃┃▌┃▌┃┃▌┃▌┃┃▌');
  out.push(
    box.splitLine(
      barcode,
      `${s.dim(hasAccount ? 'local + codex account · ' : '100% local · zero API keys · ')}${s.emeraldBold('npx tokenglass')}`,
    ),
  );
  out.push(box.bottom());

  return `${out.join('\n')}\n`;
}

/**
 * Compact terminal banner printed when launching the local interactive Web UI server.
 */
export function renderCompactSummary(
  report: TokenReport,
  serverUrl: string,
  options: TerminalRenderOptions = {},
): string {
  const color = options.color ?? true;
  const lang: Lang = options.lang ?? 'en';
  const hideCost = Boolean(options.hideCost);
  const s = makeStylist(color, options.theme ?? 'dark');
  const box = makeBoxHelpers(s);
  const { summary, meta, byTool, insights } = report;
  const detail = report.localDetail ?? report;
  const hasAccount = Boolean(meta.account);
  const cultivation = insights.cultivation ?? resolveCultivationStatus(summary.totalTokens);
  const realmBadge = formatCultivationLabel(cultivation, lang);

  const foundTools = meta.scannedTools.filter((t) => t.found).length || byTool.length;
  const lines: string[] = [
    box.top(),
    box.splitLine(
      `${s.emeraldBold('◈ TOKENGLASS')}  ${s.dim(meta.mode === 'demo' ? 'DEMO MODE' : hasAccount ? 'ACCOUNT + LOCAL' : 'LOCAL SCAN')}  ${s.amberBold(`✦ ${realmBadge}`)}`,
      s.muted(formatRangeLabel(meta.range, lang)),
    ),
    box.divider(),
    box.splitLine(
      `${s.muted(lang === 'zh' ? '总消耗' : 'Tokens')}: ${s.bold(s.ink(formatTokensCompact(summary.totalTokens, lang)))}  ${s.dim('·')}  ${s.muted(lang === 'zh' ? '缓存省下' : 'Saved')}: ${s.emeraldBold(hideCost ? formatPercent(detail.summary.cacheHitRate) : formatUsd(detail.summary.cacheSavedUsd))}`,
      s.muted(lang === 'zh' ? `${foundTools} 款工具 · ${summary.activeDays} 活跃天` : `${foundTools} tools · ${summary.activeDays} active days`),
    ),
    box.line(
      `${s.emerald('➜')} ${s.bold(lang === 'zh' ? '仪表盘地址' : 'Dashboard')}: ${s.cyan(serverUrl)}`,
    ),
    box.line(
      s.dim(
        hasAccount
          ? lang === 'zh'
            ? '按 Ctrl+C 停止服务 · 本机日志不上传，仅经 Codex CLI 同步官方汇总'
            : 'Press Ctrl+C to stop · Local logs stay offline; Codex account synced'
          : lang === 'zh'
            ? '按 Ctrl+C 停止本地服务 · 100% 本地运行，不上传任何数据'
            : 'Press Ctrl+C to stop · 100% local, zero telemetry',
      ),
    ),
    box.bottom(),
  ];

  return `${lines.join('\n')}\n`;
}
