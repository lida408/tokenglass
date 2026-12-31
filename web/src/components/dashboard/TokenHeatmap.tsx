import { useMemo, useRef, useState } from 'react';
import { Flame, TrendingUp, Zap } from 'lucide-react';
import type { DailyPoint, HeatmapIntensity, TokenReport } from '@shared/types/report';
import { interpolate, type Lang, type Translations } from '../../i18n/translations';
import {
  formatDateReadable,
  formatExactInt,
  formatShortDate,
  formatTokensCompact,
  formatUsdExact,
} from '../../utils/format';

type HeatmapMetric = 'tokens' | 'cost';

interface TokenHeatmapProps {
  report: TokenReport;
  lang: Lang;
  t: Translations;
}

interface TooltipState {
  point: DailyPoint;
  xPx: number;
  yPx: number;
  below: boolean;
}

function computeIntensity(value: number, maxVal: number): HeatmapIntensity {
  if (value <= 0 || maxVal <= 0) return 0;
  const r = value / maxVal;
  if (r < 0.18) return 1;
  if (r < 0.42) return 2;
  if (r < 0.72) return 3;
  return 4;
}

function cellFillVar(metric: HeatmapMetric, intensity: HeatmapIntensity): string {
  return metric === 'tokens' ? `var(--hm-${intensity})` : `var(--hm-cost-${intensity})`;
}

export function TokenHeatmap({ report, lang, t }: TokenHeatmapProps) {
  const { dailySeries, summary } = report;
  const [metric, setMetric] = useState<HeatmapMetric>('tokens');
  const [hovered, setHovered] = useState<TooltipState | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const isAnnualGrid = dailySeries.length > 90;

  const { maxTokens, maxCost, peakByCost } = useMemo(() => {
    let mt = 0;
    let mc = 0;
    let pCost: DailyPoint | null = null;
    for (const d of dailySeries) {
      if (d.totalTokens > mt) mt = d.totalTokens;
      if (d.costUsd > mc) {
        mc = d.costUsd;
        pCost = d;
      }
    }
    return { maxTokens: mt, maxCost: mc, peakByCost: pCost };
  }, [dailySeries]);

  const activePeak =
    metric === 'cost' && peakByCost
      ? { date: peakByCost.date, value: formatUsdExact(peakByCost.costUsd) }
      : summary.peakDay
        ? { date: summary.peakDay.date, value: formatTokensCompact(summary.peakDay.totalTokens, lang) }
        : null;

  // Build 7-row calendar columns for annual heatmap
  const calendarData = useMemo(() => {
    if (!isAnnualGrid || dailySeries.length === 0) {
      return { weeks: [] as (DailyPoint | null)[][], monthLabels: [] as { col: number; label: string }[] };
    }

    const firstDate = new Date(`${dailySeries[0].date}T00:00:00Z`);
    const leadingBlanks = firstDate.getUTCDay(); // 0=Sun..6=Sat
    const padded: (DailyPoint | null)[] = [
      ...Array<null>(leadingBlanks).fill(null),
      ...dailySeries,
    ];
    while (padded.length % 7 !== 0) {
      padded.push(null);
    }

    const weeks: (DailyPoint | null)[][] = [];
    for (let i = 0; i < padded.length; i += 7) {
      weeks.push(padded.slice(i, i + 7));
    }

    const monthLabels: { col: number; label: string }[] = [];
    let lastMonth = -1;
    let lastLabelCol = -4;

    weeks.forEach((week, colIdx) => {
      for (const day of week) {
        if (!day) continue;
        const parts = day.date.split('-');
        const m = Number(parts[1]) - 1;
        const dom = Number(parts[2]);
        // Avoid placing a trailing stub month label at col 0 (e.g. Dec 29) that crowds out Jan at col 1
        if (colIdx === 0 && dom > 22) {
          lastMonth = m;
          break;
        }
        if (m !== lastMonth && (dom <= 7 || colIdx === 0)) {
          if (colIdx - lastLabelCol >= 3) {
            monthLabels.push({ col: colIdx, label: t.heatmap.months[m] ?? '' });
            lastLabelCol = colIdx;
          }
          lastMonth = m;
          break;
        }
      }
    });

    return { weeks, monthLabels };
  }, [dailySeries, isAnnualGrid, t.heatmap.months]);

  const handlePointHover = (point: DailyPoint, e: React.MouseEvent<SVGRectElement>) => {
    const container = containerRef.current;
    if (!container) return;
    const cRect = container.getBoundingClientRect();
    const tRect = e.currentTarget.getBoundingClientRect();
    const centerX = tRect.left + tRect.width / 2 - cRect.left;
    const topY = tRect.top - cRect.top;
    const halfW = 126;
    const clampedX = Math.max(halfW, Math.min(Math.max(halfW, cRect.width - halfW), centerX));
    const below = topY < 138;
    setHovered({
      point,
      xPx: clampedX,
      yPx: below ? tRect.bottom - cRect.top + 10 : topY - 10,
      below,
    });
  };

  // SVG layout constants for annual grid
  const cellSize = 13;
  const cellGap = 3;
  const pitch = cellSize + cellGap;
  const leftGutter = 34;
  const topGutter = 22;
  const annualWidth = leftGutter + Math.max(1, calendarData.weeks.length) * pitch + 4;
  const annualHeight = topGutter + 7 * pitch + 4;

  // Short-range SVG bar chart layout
  const barChartWidth = 900;
  const barChartHeight = 186;
  const barPadLeft = 44;
  const barPadRight = 14;
  const barPadTop = 18;
  const barPadBottom = 28;
  const plotW = barChartWidth - barPadLeft - barPadRight;
  const plotH = barChartHeight - barPadTop - barPadBottom;
  const barMaxVal = metric === 'tokens' ? maxTokens : maxCost;

  return (
    <section
      aria-label="Activity Heatmap"
      className="tg-card tg-fade-up relative rounded-2xl p-5 sm:p-6"
    >
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="tg-eyebrow">{t.heatmap.eyebrow}</p>
          <h2 className="tg-display mt-1 text-lg font-bold text-[var(--text-primary)] sm:text-xl">
            {isAnnualGrid ? t.heatmap.titleAnnual : t.heatmap.titleRange}
          </h2>
        </div>

        {/* Right Controls: Peak Day + Streak Pills + Metric Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          {activePeak && (
            <div
              className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              <span className="text-[var(--text-muted)]">{t.heatmap.peakDay}:</span>
              <span className="tg-num font-semibold text-[var(--text-primary)]">
                {activePeak.value}
              </span>
              <span className="tg-num hidden text-[11px] text-[var(--text-muted)] sm:inline">
                ({formatShortDate(activePeak.date, lang)})
              </span>
            </div>
          )}

          <div
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <Zap className="h-3.5 w-3.5 text-emerald-500" />
            <span className="text-[var(--text-muted)]">{t.heatmap.longestStreak}:</span>
            <span className="tg-num font-semibold text-[var(--text-primary)]">
              {summary.longestStreak}
              {t.hero.daysUnit}
            </span>
          </div>

          {/* Metric Toggle (Tokens vs Cost $) */}
          <div
            className="flex items-center rounded-lg border p-0.5"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
            role="group"
            aria-label="Heatmap metric"
          >
            <button
              type="button"
              onClick={() => setMetric('tokens')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all ${
                metric === 'tokens'
                  ? 'bg-[var(--bg-surface)] text-emerald-500 shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.heatmap.metricTokens}
            </button>
            <button
              type="button"
              onClick={() => setMetric('cost')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all ${
                metric === 'cost'
                  ? 'bg-[var(--bg-surface)] text-amber-500 shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.heatmap.metricCost}
            </button>
          </div>
        </div>
      </div>

      {/* Visualization Canvas + Floating Tooltip */}
      <div
        ref={containerRef}
        className="relative mt-5"
        onMouseLeave={() => setHovered(null)}
      >
        {isAnnualGrid ? (
          <div className="overflow-x-auto pb-1">
            <svg
              viewBox={`0 0 ${annualWidth} ${annualHeight}`}
              className="block h-auto w-full min-w-[700px] select-none"
              role="img"
              aria-label={t.heatmap.titleAnnual}
            >
              {/* Month Labels */}
              {calendarData.monthLabels.map((m) => (
                <text
                  key={`${m.col}-${m.label}`}
                  x={leftGutter + m.col * pitch}
                  y={13}
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-muted)"
                >
                  {m.label}
                </text>
              ))}

              {/* Weekday Gutter Labels (Mon, Wed, Fri) */}
              {[1, 3, 5].map((dow) => (
                <text
                  key={dow}
                  x={leftGutter - 7}
                  y={topGutter + dow * pitch + cellSize - 2.5}
                  textAnchor="end"
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-muted)"
                >
                  {t.heatmap.weekdaysShort[dow]}
                </text>
              ))}

              {/* 53 x 7 Cells */}
              {calendarData.weeks.map((week, colIdx) =>
                week.map((day, rowIdx) => {
                  if (!day) return null;
                  const intensity =
                    metric === 'tokens'
                      ? day.intensity
                      : computeIntensity(day.costUsd, maxCost);
                  const isActiveHover = hovered?.point.date === day.date;
                  const x = leftGutter + colIdx * pitch;
                  const y = topGutter + rowIdx * pitch;

                  return (
                    <rect
                      key={day.date}
                      x={x}
                      y={y}
                      width={cellSize}
                      height={cellSize}
                      rx={2.75}
                      ry={2.75}
                      fill={cellFillVar(metric, intensity)}
                      stroke={
                        isActiveHover
                          ? metric === 'tokens'
                            ? '#34D399'
                            : '#FBBF24'
                          : 'transparent'
                      }
                      strokeWidth={isActiveHover ? 1.5 : 0}
                      className="cursor-pointer transition-opacity duration-150"
                      opacity={hovered && !isActiveHover ? 0.72 : 1}
                      onMouseEnter={(e) => handlePointHover(day, e)}
                    />
                  );
                }),
              )}
            </svg>
          </div>
        ) : (
          /* Zoomed Daily Timeline Bars for 7D / 30D / 90D */
          <div className="overflow-x-auto pb-1">
            <svg
              viewBox={`0 0 ${barChartWidth} ${barChartHeight}`}
              className="block h-auto w-full min-w-[540px] select-none"
              role="img"
              aria-label={t.heatmap.titleRange}
            >
              {/* Horizontal Guide Lines */}
              {[0, 0.5, 1].map((frac) => {
                const y = barPadTop + plotH * (1 - frac);
                const val = barMaxVal * frac;
                return (
                  <g key={frac}>
                    <line
                      x1={barPadLeft}
                      x2={barChartWidth - barPadRight}
                      y1={y}
                      y2={y}
                      stroke="var(--border-hairline)"
                      strokeDasharray={frac === 0 ? undefined : '3 4'}
                    />
                    <text
                      x={barPadLeft - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fontSize="9.5"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-muted)"
                    >
                      {frac === 0
                        ? '0'
                        : metric === 'tokens'
                          ? formatTokensCompact(val, lang)
                          : `$${val.toFixed(val >= 10 ? 0 : 1)}`}
                    </text>
                  </g>
                );
              })}

              {/* Daily Bars */}
              {dailySeries.map((day, idx) => {
                const n = Math.max(1, dailySeries.length);
                const slotW = plotW / n;
                const barW = Math.max(4, Math.min(34, slotW * 0.72));
                const x = barPadLeft + idx * slotW + (slotW - barW) / 2;
                const val = metric === 'tokens' ? day.totalTokens : day.costUsd;
                const h = barMaxVal > 0 ? Math.max(val > 0 ? 4 : 2, (val / barMaxVal) * plotH) : 2;
                const y = barPadTop + plotH - h;
                const intensity =
                  metric === 'tokens' ? day.intensity : computeIntensity(day.costUsd, maxCost);
                const isHover = hovered?.point.date === day.date;
                const labelStep = n <= 10 ? 1 : n <= 35 ? 5 : 14;
                const showLabel = idx === 0 || idx === n - 1 || idx % labelStep === 0;

                return (
                  <g key={day.date}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      rx={Math.min(4, barW / 2)}
                      fill={cellFillVar(metric, intensity)}
                      opacity={hovered && !isHover ? 0.55 : 1}
                      stroke={isHover ? 'var(--text-primary)' : 'transparent'}
                      strokeWidth={isHover ? 1.2 : 0}
                      className="cursor-pointer transition-opacity duration-150"
                      onMouseEnter={(e) => handlePointHover(day, e)}
                    />
                    {showLabel && (
                      <text
                        x={x + barW / 2}
                        y={barChartHeight - 8}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontFamily="var(--font-mono)"
                        fill="var(--text-muted)"
                      >
                        {formatShortDate(day.date, lang)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        {/* Rich Floating Hover Tooltip */}
        {hovered && (
          <div
            className={`pointer-events-none absolute z-30 w-60 -translate-x-1/2 rounded-xl border p-3 shadow-2xl ${
              hovered.below ? '' : '-translate-y-full'
            }`}
            style={{
              left: `${hovered.xPx}px`,
              top: `${hovered.yPx}px`,
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div className="flex items-center justify-between gap-2 border-b pb-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
              <span className="tg-num text-xs font-semibold text-[var(--text-primary)]">
                {formatDateReadable(hovered.point.date, lang)}
              </span>
              {hovered.point.sessions > 0 && (
                <span className="tg-num rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                  {hovered.point.sessions} {t.heatmap.sessions}
                </span>
              )}
            </div>

            {hovered.point.totalTokens === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-muted)]">{t.heatmap.noActivity}</p>
            ) : (
              <div className="mt-2 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">{t.heatmap.tokens}</span>
                  <span className="tg-num font-semibold text-[var(--text-primary)]">
                    {formatTokensCompact(hovered.point.totalTokens, lang)}{' '}
                    <span className="text-[10px] font-normal text-[var(--text-muted)]">
                      ({formatExactInt(hovered.point.totalTokens)})
                    </span>
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">{t.heatmap.estCost}</span>
                  <span className="tg-num font-semibold text-amber-500">
                    {formatUsdExact(hovered.point.costUsd)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">{t.heatmap.cacheSaved}</span>
                  <span className="tg-num font-semibold text-emerald-500">
                    +{formatUsdExact(hovered.point.cacheSavedUsd)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[var(--text-muted)]">{t.heatmap.topModel}</span>
                  <span className="tg-num truncate pl-2 text-[11px] font-medium text-[var(--text-secondary)]">
                    {hovered.point.topModel}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Legend & Coverage Strip */}
      <div
        className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3.5 text-xs"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-2 text-[var(--text-secondary)]">
          <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
          <span className="tg-num">
            {interpolate(t.heatmap.activeCoverage, {
              active: summary.activeDays,
              total: summary.totalDaysInRange,
            })}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <span>{t.heatmap.less}</span>
          {([0, 1, 2, 3, 4] as HeatmapIntensity[]).map((lvl) => (
            <span
              key={lvl}
              className="h-3 w-3 rounded-[3px]"
              style={{ backgroundColor: cellFillVar(metric, lvl) }}
            />
          ))}
          <span>{t.heatmap.more}</span>
        </div>
      </div>
    </section>
  );
}
