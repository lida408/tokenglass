import { useState } from 'react';
import { ArrowDownRight, Layers, Sparkles } from 'lucide-react';
import type { TokenReport } from '@shared/types/report';
import type { Lang, Translations } from '../../i18n/translations';
import {
  formatExactInt,
  formatPercent,
  formatTokensCompact,
  formatUsdExact,
} from '../../utils/format';

interface TokenAnatomyProps {
  report: TokenReport;
  lang: Lang;
  t: Translations;
}

type SegmentId = 'cacheRead' | 'input' | 'cacheWrite' | 'output';

export function TokenAnatomy({ report, lang, t }: TokenAnatomyProps) {
  const { summary } = report;
  const [activeSeg, setActiveSeg] = useState<SegmentId | null>(null);

  const total = Math.max(1, summary.totalTokens);
  const segments: {
    id: SegmentId;
    label: string;
    desc: string;
    tokens: number;
    share: number;
    color: string;
    softBg: string;
  }[] = [
    {
      id: 'cacheRead',
      label: t.anatomy.cacheRead,
      desc: t.anatomy.cacheReadDesc,
      tokens: summary.cacheReadTokens,
      share: summary.cacheReadTokens / total,
      color: '#10B981',
      softBg: 'rgba(16, 185, 129, 0.13)',
    },
    {
      id: 'input',
      label: t.anatomy.promptInput,
      desc: t.anatomy.promptInputDesc,
      tokens: summary.inputTokens,
      share: summary.inputTokens / total,
      color: '#38BDF8',
      softBg: 'rgba(56, 189, 248, 0.13)',
    },
    {
      id: 'cacheWrite',
      label: t.anatomy.cacheWrite,
      desc: t.anatomy.cacheWriteDesc,
      tokens: summary.cacheWriteTokens,
      share: summary.cacheWriteTokens / total,
      color: '#F59E0B',
      softBg: 'rgba(245, 158, 11, 0.13)',
    },
    {
      id: 'output',
      label: t.anatomy.completionOutput,
      desc: t.anatomy.completionOutputDesc,
      tokens: summary.outputTokens,
      share: summary.outputTokens / total,
      color: '#FB7185',
      softBg: 'rgba(251, 113, 133, 0.13)',
    },
  ];

  // Build SVG segmented flow geometry (width 640, height 34)
  const svgW = 640;
  const svgH = 32;
  const gap = 3;
  const nonZeroCount = segments.filter((s) => s.tokens > 0).length;
  const usableW = svgW - Math.max(0, nonZeroCount - 1) * gap;

  let cursorX = 0;
  const flowRects = segments
    .filter((s) => s.tokens > 0)
    .map((s) => {
      const w = Math.max(6, s.share * usableW);
      const x = cursorX;
      cursorX += w + gap;
      return { ...s, x, w };
    });

  // Scale down gently if min-widths overflowed svgW
  const totalDrawW = cursorX > gap ? cursorX - gap : svgW;
  const scaleX = totalDrawW > svgW ? svgW / totalDrawW : 1;

  const uncachedCost = Math.max(summary.uncachedCostUsd, summary.totalCostUsd, 0.01);
  const actualCostPct = Math.min(100, Math.max(2, (summary.totalCostUsd / uncachedCost) * 100));
  const savingsRatio = uncachedCost > 0 ? summary.cacheSavedUsd / uncachedCost : 0;

  return (
    <section
      aria-label="Token Anatomy and Cache Efficiency"
      className="tg-card tg-fade-up rounded-2xl p-5 sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <p className="tg-eyebrow">{t.anatomy.eyebrow}</p>
        <h2 className="tg-display text-lg font-bold text-[var(--text-primary)] sm:text-xl">
          {t.anatomy.title}
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">{t.anatomy.subtitle}</p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 cols: Custom SVG Ribbon + 4 Segment Breakdown Cards */}
        <div className="flex flex-col justify-between gap-4 lg:col-span-7">
          {/* Custom SVG Segmented Flow Ribbon */}
          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                <Layers className="h-3.5 w-3.5 text-emerald-500" />
                <span>{formatExactInt(summary.totalTokens)}</span>
              </span>
              <span className="tg-num text-[11px] font-semibold text-emerald-500">
                {formatPercent(summary.cacheHitRate, 1)} {t.anatomy.cacheHitLabel}
              </span>
            </div>

            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="block h-8 w-full overflow-visible"
              role="img"
              aria-label={t.anatomy.title}
            >
              <g transform={`scale(${scaleX}, 1)`}>
                {flowRects.map((seg) => {
                  const isActive = activeSeg === seg.id;
                  const isDimmed = activeSeg !== null && activeSeg !== seg.id;
                  return (
                    <g
                      key={seg.id}
                      className="cursor-pointer transition-opacity duration-150"
                      opacity={isDimmed ? 0.3 : 1}
                      onMouseEnter={() => setActiveSeg(seg.id)}
                      onMouseLeave={() => setActiveSeg(null)}
                    >
                      <rect
                        x={seg.x}
                        y={isActive ? 1 : 3}
                        width={seg.w}
                        height={isActive ? svgH - 2 : svgH - 6}
                        rx={5}
                        fill={seg.color}
                      />
                      {seg.w * scaleX >= 58 && (
                        <text
                          x={seg.x + seg.w / 2}
                          y={svgH / 2 + 4}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fontFamily="var(--font-mono)"
                          fill="#09090B"
                        >
                          {formatPercent(seg.share, 0)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          {/* 4 Token Anatomy Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {segments.map((seg) => {
              const isActive = activeSeg === seg.id;
              return (
                <div
                  key={seg.id}
                  onMouseEnter={() => setActiveSeg(seg.id)}
                  onMouseLeave={() => setActiveSeg(null)}
                  className="rounded-xl border p-3.5 transition-all"
                  style={{
                    backgroundColor: isActive ? seg.softBg : 'var(--bg-subtle)',
                    borderColor: isActive ? seg.color : 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-[3px]"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {seg.label}
                      </span>
                    </div>
                    <span
                      className="tg-num rounded px-1.5 py-0.5 text-[11px] font-bold"
                      style={{ backgroundColor: seg.softBg, color: seg.color }}
                    >
                      {formatPercent(seg.share, 1)}
                    </span>
                  </div>
                  <p className="tg-num mt-2 text-xl font-bold text-[var(--text-primary)]">
                    {formatTokensCompact(seg.tokens, lang)}
                  </p>
                  <p className="mt-1 text-[11px] leading-snug text-[var(--text-muted)]">
                    {seg.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 5 cols: Prompt Caching Financial Comparison Card */}
        <div
          className="flex flex-col justify-between rounded-xl border p-5 lg:col-span-5"
          style={{
            background:
              'linear-gradient(160deg, rgba(16, 185, 129, 0.08) 0%, var(--bg-subtle) 58%)',
            borderColor: 'rgba(16, 185, 129, 0.24)',
          }}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="tg-eyebrow text-emerald-500">{t.anatomy.costImpactTitle}</span>
              <Sparkles className="h-4 w-4 text-emerald-500" />
            </div>

            <div className="mt-4 flex items-baseline gap-2.5">
              <span className="tg-num text-4xl font-bold tracking-tight text-emerald-500 dark:text-emerald-400">
                -{formatPercent(savingsRatio, 1)}
              </span>
              <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--text-secondary)]">
                <ArrowDownRight className="h-3.5 w-3.5 text-emerald-500" />
                {t.anatomy.discountLabel}
              </span>
            </div>

            {/* Visual Cost Compression Bars */}
            <div className="mt-6 space-y-4">
              {/* Uncached List Price Bar */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">
                    {t.anatomy.uncachedListPrice}
                  </span>
                  <span className="tg-num font-semibold text-[var(--text-muted)] line-through">
                    {formatUsdExact(summary.uncachedCostUsd)}
                  </span>
                </div>
                <div className="h-3.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    className="h-full w-full rounded-full opacity-45"
                    style={{
                      background:
                        'repeating-linear-gradient(135deg, #71717A, #71717A 6px, #52525B 6px, #52525B 12px)',
                    }}
                  />
                </div>
              </div>

              {/* Actual Billed + Saved Split Bar */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">
                    {t.anatomy.actualBilled}
                  </span>
                  <span className="tg-num font-bold text-[var(--text-primary)]">
                    {formatUsdExact(summary.totalCostUsd)}
                  </span>
                </div>
                <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    style={{ width: `${actualCostPct}%` }}
                    className="h-full bg-amber-500 transition-all duration-500"
                  />
                  <div
                    style={{ width: `${Math.max(0, 100 - actualCostPct)}%` }}
                    className="h-full bg-emerald-500/35 border-l border-emerald-400/70"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Net Savings Callout Footer */}
          <div
            className="mt-6 flex items-center justify-between rounded-xl border px-4 py-3"
            style={{
              backgroundColor: 'var(--accent-emerald-soft)',
              borderColor: 'rgba(16, 185, 129, 0.32)',
            }}
          >
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              {t.anatomy.netSavings}
            </span>
            <span className="tg-num text-xl font-bold text-emerald-500 dark:text-emerald-400">
              +{formatUsdExact(summary.cacheSavedUsd)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
