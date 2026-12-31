import { useMemo, useRef, useState } from 'react';
import { Calendar, Clock, Moon, Sparkles, Sun } from 'lucide-react';
import type { HourlyCell, TokenReport } from '@shared/types/report';
import type { Lang, Translations } from '../../i18n/translations';
import {
  formatExactInt,
  formatHour,
  formatHourRange,
  formatPercent,
  formatTokensCompact,
  formatUsdExact,
} from '../../utils/format';

interface CircadianMatrixProps {
  report: TokenReport;
  lang: Lang;
  t: Translations;
}

interface CellTooltip {
  cell: HourlyCell;
  xPx: number;
  yPx: number;
  below: boolean;
}

export function CircadianMatrix({ report, lang, t }: CircadianMatrixProps) {
  const { hourlyMatrix, insights } = report;
  const [hovered, setHovered] = useState<CellTooltip | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const maxCellTokens = useMemo(() => {
    let m = 0;
    for (const row of hourlyMatrix) {
      for (const cell of row) {
        if (cell.totalTokens > m) m = cell.totalTokens;
      }
    }
    return Math.max(1, m);
  }, [hourlyMatrix]);

  const highlights = lang === 'zh' ? insights.highlightsZh : insights.highlightsEn;

  // SVG Bubble Matrix Geometry (7 rows x 24 columns)
  const leftGutter = 46;
  const topGutter = 30;
  const colStep = 34;
  const rowStep = 30;
  const svgW = leftGutter + 24 * colStep + 10;
  const svgH = topGutter + 7 * rowStep + 14;

  const isNightHour = (h: number) => h >= 22 || h <= 4;

  const handleEnter = (cell: HourlyCell, e: React.MouseEvent<SVGGElement>) => {
    const container = containerRef.current;
    if (!container) return;
    const cRect = container.getBoundingClientRect();
    const tRect = e.currentTarget.getBoundingClientRect();
    const centerX = tRect.left + tRect.width / 2 - cRect.left;
    const topY = tRect.top - cRect.top;
    const halfW = 110;
    const clampedX = Math.max(halfW, Math.min(Math.max(halfW, cRect.width - halfW), centerX));
    const below = topY < 118;
    setHovered({
      cell,
      xPx: clampedX,
      yPx: below ? tRect.bottom - cRect.top + 8 : topY - 8,
      below,
    });
  };

  return (
    <section
      aria-label="Circadian Rhythm Matrix"
      className="tg-card tg-fade-up rounded-2xl p-5 sm:p-6"
    >
      {/* Header + 4 Callout KPI Pills */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="tg-eyebrow">{t.circadian.eyebrow}</p>
          <h2 className="tg-display mt-1 text-lg font-bold text-[var(--text-primary)] sm:text-xl">
            {t.circadian.title}
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{t.circadian.subtitle}</p>
        </div>

        {/* 4 Rhythm Stat Chips */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div
            className="rounded-xl border px-3 py-2"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              <Clock className="h-3 w-3 text-amber-500" />
              <span>{t.circadian.peakHour}</span>
            </div>
            <p className="tg-num mt-1 text-base font-bold text-[var(--text-primary)]">
              {formatHour(insights.peakHour, lang)}
            </p>
          </div>

          <div
            className="rounded-xl border px-3 py-2"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              <Calendar className="h-3 w-3 text-emerald-500" />
              <span>{t.circadian.peakDay}</span>
            </div>
            <p className="tg-num mt-1 text-base font-bold text-[var(--text-primary)]">
              {t.heatmap.weekdaysFull[insights.peakDayOfWeek] ??
                t.heatmap.weekdaysShort[insights.peakDayOfWeek]}
            </p>
          </div>

          <div
            className="rounded-xl border px-3 py-2"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              <Moon className="h-3 w-3 text-indigo-400" />
              <span>{t.circadian.nightOwlIndex}</span>
            </div>
            <p className="tg-num mt-1 text-base font-bold text-indigo-400">
              {formatPercent(insights.nightOwlRatio, 0)}
            </p>
          </div>

          <div
            className="rounded-xl border px-3 py-2"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              <Sun className="h-3 w-3 text-sky-400" />
              <span>{t.circadian.weekendShare}</span>
            </div>
            <p className="tg-num mt-1 text-base font-bold text-[var(--text-primary)]">
              {formatPercent(insights.weekendRatio, 0)}
            </p>
          </div>
        </div>
      </div>

      {/* Custom SVG 7x24 Bubble-Heat Matrix */}
      <div
        ref={containerRef}
        className="relative mt-5"
        onMouseLeave={() => setHovered(null)}
      >
        <div className="overflow-x-auto pb-1">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="block h-auto w-full min-w-[680px] select-none"
            role="img"
            aria-label={t.circadian.title}
          >
            {/* Subtle Night-Owl Band Highlights (00..04 and 22..23) */}
            <rect
              x={leftGutter}
              y={topGutter - 4}
              width={5 * colStep}
              height={7 * rowStep + 4}
              rx={8}
              fill="rgba(99, 102, 241, 0.06)"
            />
            <rect
              x={leftGutter + 22 * colStep}
              y={topGutter - 4}
              width={2 * colStep}
              height={7 * rowStep + 4}
              rx={8}
              fill="rgba(99, 102, 241, 0.06)"
            />

            {/* Hour Column Headers (every 2 hours + 23) */}
            {Array.from({ length: 24 }, (_, h) => {
              const cx = leftGutter + h * colStep + colStep / 2;
              const isPeakCol = h === insights.peakHour;
              const showLabel = h % 2 === 0 || isPeakCol;
              return (
                <text
                  key={h}
                  x={cx}
                  y={16}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight={isPeakCol ? '700' : '400'}
                  fontFamily="var(--font-mono)"
                  fill={isPeakCol ? '#F59E0B' : 'var(--text-muted)'}
                >
                  {showLabel ? String(h).padStart(2, '0') : ''}
                </text>
              );
            })}

            {/* Row Labels + Subtle Horizontal Hairlines */}
            {Array.from({ length: 7 }, (_, d) => {
              const cy = topGutter + d * rowStep + rowStep / 2;
              const isPeakRow = d === insights.peakDayOfWeek;
              return (
                <g key={d}>
                  <line
                    x1={leftGutter}
                    x2={svgW - 10}
                    y1={cy}
                    y2={cy}
                    stroke="var(--border-hairline)"
                    strokeWidth="0.75"
                  />
                  <text
                    x={leftGutter - 10}
                    y={cy + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fontWeight={isPeakRow ? '700' : '500'}
                    fontFamily="var(--font-mono)"
                    fill={isPeakRow ? 'var(--text-primary)' : 'var(--text-muted)'}
                  >
                    {t.heatmap.weekdaysShort[d]}
                  </text>
                </g>
              );
            })}

            {/* 7 x 24 Bubble Nodes */}
            {hourlyMatrix.map((row, d) =>
              row.map((cell) => {
                const cx = leftGutter + cell.hour * colStep + colStep / 2;
                const cy = topGutter + d * rowStep + rowStep / 2;
                const ratio = cell.totalTokens / maxCellTokens;
                const isPeak =
                  cell.dayOfWeek === insights.peakDayOfWeek && cell.hour === insights.peakHour;
                const isHover =
                  hovered?.cell.dayOfWeek === cell.dayOfWeek &&
                  hovered?.cell.hour === cell.hour;

                const radius =
                  cell.totalTokens <= 0
                    ? 2.2
                    : Math.max(3.2, Math.min(11.5, 3 + Math.sqrt(ratio) * 8.5));

                const fill =
                  cell.totalTokens <= 0
                    ? 'var(--hm-0)'
                    : isPeak
                      ? '#F59E0B'
                      : ratio > 0.72
                        ? '#34D399'
                        : ratio > 0.42
                          ? '#10B981'
                          : isNightHour(cell.hour)
                            ? '#6366F1'
                            : '#059669';

                const opacity =
                  cell.totalTokens <= 0
                    ? 0.55
                    : Math.max(0.32, Math.min(1, 0.28 + ratio * 0.72));

                return (
                  <g
                    key={`${d}-${cell.hour}`}
                    className="cursor-pointer"
                    onMouseEnter={(e) => handleEnter(cell, e)}
                  >
                    {/* Invisible comfortable hit target */}
                    <rect
                      x={cx - colStep / 2}
                      y={cy - rowStep / 2}
                      width={colStep}
                      height={rowStep}
                      fill="transparent"
                    />

                    {/* Ambient halo on peak or hovered bubble */}
                    {(isPeak || isHover) && cell.totalTokens > 0 && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={radius + 4}
                        fill={isPeak ? '#F59E0B' : '#10B981'}
                        opacity={0.22}
                      />
                    )}

                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHover ? radius + 1.2 : radius}
                      fill={fill}
                      opacity={hovered && !isHover ? opacity * 0.65 : opacity}
                      stroke={isHover ? 'var(--text-primary)' : 'none'}
                      strokeWidth={isHover ? 1.5 : 0}
                    />
                  </g>
                );
              }),
            )}
          </svg>
        </div>

        {/* Floating Tooltip */}
        {hovered && (
          <div
            className={`pointer-events-none absolute z-30 w-52 -translate-x-1/2 rounded-xl border p-3 shadow-2xl ${
              hovered.below ? '' : '-translate-y-full'
            }`}
            style={{
              left: `${hovered.xPx}px`,
              top: `${hovered.yPx}px`,
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <p className="tg-num text-xs font-semibold text-[var(--text-primary)]">
              {t.heatmap.weekdaysFull[hovered.cell.dayOfWeek]} ·{' '}
              {formatHourRange(hovered.cell.hour)}
            </p>
            {hovered.cell.totalTokens <= 0 ? (
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">{t.circadian.quietHour}</p>
            ) : (
              <div className="mt-1.5 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">{t.heatmap.tokens}</span>
                  <span className="tg-num font-semibold text-emerald-500">
                    {formatTokensCompact(hovered.cell.totalTokens, lang)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">{t.heatmap.estCost}</span>
                  <span className="tg-num font-semibold text-amber-500">
                    {formatUsdExact(hovered.cell.costUsd)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">{t.circadian.tooltipRequests}</span>
                  <span className="tg-num text-[var(--text-secondary)]">
                    {formatExactInt(hovered.cell.requests)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Legend + Editorial Behavioral Insights Strip */}
      <div
        className="mt-4 flex flex-col gap-4 border-t pt-4"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-500/75" />
              {t.circadian.nightZoneLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              {t.circadian.peakHour} ({formatHour(insights.peakHour, lang)})
            </span>
          </div>
          <span className="tg-num">
            {formatPercent(insights.nightOwlRatio, 1)} {t.circadian.afterTenPm}
          </span>
        </div>

        {highlights.length > 0 && (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {highlights.map((line, i) => (
              <div
                key={i}
                className="flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>{line}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
