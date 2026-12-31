import { useId, useMemo, useState } from 'react';
import type { WeaponInsight } from '@shared/core/storytelling';
import type { HourlyCell } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import { formatTokensCompact } from '../../utils/format';

export interface SwordArsenalSundialProps {
  weapons: WeaponInsight[];
  hourlyMatrix: readonly (readonly (number | Pick<HourlyCell, 'totalTokens'>)[])[];
  peakHour: number;
  activeDays: number;
  longestStreak: number;
  isDay: boolean;
  lang: Lang;
}

const SHICHEN_NAMES = [
  '子时',
  '丑时',
  '寅时',
  '卯时',
  '辰时',
  '巳时',
  '午时',
  '未时',
  '申时',
  '酉时',
  '戌时',
  '亥时',
] as const;

function getShichenZh(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  return SHICHEN_NAMES[Math.floor(((h + 1) % 24) / 2)];
}

function formatHourHH(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  return `${String(h).padStart(2, '0')}:00`;
}

function getSwordRankTitle(index: number, lang: Lang): string {
  if (lang === 'zh') {
    if (index === 0) return '主剑';
    if (index === 1) return '护法';
    return '飞剑';
  }
  if (index === 0) return 'PRIMARY';
  if (index === 1) return 'WARDEN';
  return 'SWIFT';
}

/**
 * Act 3 — 【剑匣与丹炉 · 本命飞剑 × 十二时辰星盘】
 * Side-by-side frameless Song-ink interactive installation:
 * - Left: Top 3 models rendered as floating calligraphic flying swords scaled to tokenShare.
 * - Right: 24-hour Daoist Alchemy Sundial aggregating hourlyMatrix with Shichen cardinal ticks.
 */
export function SwordArsenalSundial({
  weapons,
  hourlyMatrix,
  peakHour,
  activeDays,
  longestStreak,
  isDay,
  lang,
}: SwordArsenalSundialProps) {
  const uid = useId().replace(/:/g, '');
  const [activeSwordIdx, setActiveSwordIdx] = useState<number | null>(null);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  const topSwords = useMemo(() => weapons.slice(0, 3), [weapons]);
  const maxShare = useMemo(
    () => Math.max(0.01, ...topSwords.map((w) => w.model.tokenShare)),
    [topSwords],
  );

  // Aggregate 7x24 matrix (supports both number[][] and HourlyCell[][])
  const { hourTotals, maxHourTokens, totalHourTokens } = useMemo(() => {
    const totals = new Array<number>(24).fill(0);
    if (Array.isArray(hourlyMatrix)) {
      for (const row of hourlyMatrix) {
        if (!Array.isArray(row)) continue;
        for (let h = 0; h < 24 && h < row.length; h++) {
          const cell = row[h];
          const val =
            typeof cell === 'number'
              ? cell
              : cell && typeof cell === 'object' && typeof cell.totalTokens === 'number'
                ? cell.totalTokens
                : 0;
          if (Number.isFinite(val) && val > 0) {
            totals[h] += val;
          }
        }
      }
    }
    let maxVal = 0;
    let sum = 0;
    for (let h = 0; h < 24; h++) {
      if (totals[h] > maxVal) maxVal = totals[h];
      sum += totals[h];
    }
    return { hourTotals: totals, maxHourTokens: maxVal, totalHourTokens: sum };
  }, [hourlyMatrix]);

  const safePeakHour = ((Math.floor(peakHour) % 24) + 24) % 24;

  const inkPrimary = isDay ? '#22211E' : '#F4F0E4';
  const inkSecondary = isDay ? '#56534C' : '#B5B0A4';
  const inkMuted = isDay ? '#7A766C' : '#8A867D';
  const jadeAccent = isDay ? '#3D6A5A' : '#9DC2B0';
  const goldAccent = isDay ? '#9C7838' : '#E2C382';
  const cinnabar = isDay ? '#B02A26' : '#F25F56';

  // Sundial geometry inside padded 288x288 coordinate space (zero edge clipping)
  const dialCx = 144;
  const dialCy = 144;
  const innerRingR = 54;
  const outerRingR = 96;

  const focusedHour = hoveredHour;
  const focusedTokens = focusedHour !== null ? hourTotals[focusedHour] : hourTotals[safePeakHour];
  const focusedPct =
    totalHourTokens > 0 ? Math.round((focusedTokens / totalHourTokens) * 1000) / 10 : 0;

  return (
    <div className="mx-auto grid w-full max-w-[900px] grid-cols-1 items-center gap-9 md:grid-cols-12 md:gap-10">
      {/* LEFT (md:col-span-7): Three Floating Ink-Gold Flying Swords */}
      <div
        className="min-w-0 md:col-span-7"
        onMouseLeave={() => setActiveSwordIdx(null)}
      >
        <div className="mb-5 flex items-center justify-between">
          <span
            className="tg-serif text-[12px] tracking-[0.26em]"
            style={{ color: inkMuted }}
          >
            {lang === 'zh' ? '三柄本命飞剑' : 'SPIRIT BLADES'}
          </span>
          {activeSwordIdx !== null && topSwords[activeSwordIdx] && (
            <span
              className="tg-num text-[10.5px] tracking-[0.1em]"
              style={{ color: goldAccent }}
            >
              {lang === 'zh'
                ? `${topSwords[activeSwordIdx].tierRealmZh} · 护阵 ${Math.round(topSwords[activeSwordIdx].model.cacheHitRate * 100)}%`
                : `${topSwords[activeSwordIdx].tierRealmEn} · ${Math.round(topSwords[activeSwordIdx].model.cacheHitRate * 100)}% cache`}
            </span>
          )}
        </div>

        {topSwords.length === 0 ? (
          <p className="tg-serif py-8 text-[13px]" style={{ color: inkMuted }}>
            {lang === 'zh' ? '尚无出鞘记录' : 'No model blades recorded'}
          </p>
        ) : (
          <div className="flex flex-col gap-5">
            {topSwords.map((weapon, idx) => {
              const { model } = weapon;
              const isSelected = activeSwordIdx === idx;
              const isDimmed = activeSwordIdx !== null && !isSelected;

              const shareNorm = Math.max(0.18, Math.min(1, model.tokenShare / maxShare));
              const sharePct = Math.round(model.tokenShare * 100);
              const rankTitle = getSwordRankTitle(idx, lang);
              const rankColor = idx === 0 ? goldAccent : idx === 1 ? jadeAccent : inkSecondary;

              // Sword proportions inside 420x44 SVG coordinate space (aligned cleanly under rank badge)
              const hiltX = 44;
              const guardX = 78;
              const bladeLen = 136 + shareNorm * 184; // 169..320 -> tipX <= 398 (22px glide safety margin)
              const tipX = guardX + bladeLen;
              const midY = 22;
              const halfBladeW = idx === 0 ? 6.2 : idx === 1 ? 5.1 : 4.3;

              return (
                <button
                  key={`${model.model}-${idx}`}
                  type="button"
                  onMouseEnter={() => setActiveSwordIdx(idx)}
                  onFocus={() => setActiveSwordIdx(idx)}
                  onClick={() => setActiveSwordIdx((prev) => (prev === idx ? null : idx))}
                  aria-label={`${rankTitle} ${model.displayName}: ${formatTokensCompact(model.totalTokens, lang)}, ${sharePct}%`}
                  className="group w-full cursor-pointer bg-transparent text-left transition-opacity duration-300 focus:outline-none"
                  style={{ opacity: isDimmed ? 0.56 : 1 }}
                >
                  {/* Ultra-terse Xianxia blade plaque */}
                  <div className="mb-1 flex items-baseline justify-between gap-3">
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span
                        className={`${lang === 'zh' ? 'tg-serif' : 'tg-num'} shrink-0 text-[12px] font-medium tracking-[0.18em]`}
                        style={{ color: isSelected ? goldAccent : rankColor }}
                      >
                        {rankTitle}
                      </span>
                      <span
                        className="text-[11px] opacity-35"
                        style={{ color: inkMuted }}
                        aria-hidden="true"
                      >
                        ·
                      </span>
                      <span
                        className="truncate text-[13.5px] font-medium tracking-[0.02em] transition-colors duration-200"
                        style={{ color: inkPrimary }}
                      >
                        {model.displayName}
                      </span>
                    </div>

                    <div className="tg-num shrink-0 text-[12px] tracking-[0.04em]">
                      <span style={{ color: isSelected ? goldAccent : inkPrimary }}>
                        {formatTokensCompact(model.totalTokens, lang)}
                      </span>
                      <span
                        className="ml-2 text-[11px]"
                        style={{ color: isSelected ? goldAccent : inkMuted }}
                      >
                        {sharePct}%
                      </span>
                    </div>
                  </div>

                  {/* Hand-crafted minimalist calligraphic flying Jian silhouette */}
                  <div className="w-full overflow-x-clip">
                    <div
                      className="w-full transition-transform duration-500 ease-out motion-reduce:transition-none"
                      style={{
                        transform: isSelected ? 'translateX(8px)' : 'translateX(0px)',
                      }}
                    >
                      <svg
                        viewBox="0 0 420 44"
                        className="block h-[38px] w-full overflow-visible sm:h-[42px]"
                        aria-hidden="true"
                      >
                      <defs>
                        <linearGradient
                          id={`tg-blade-top-${uid}-${idx}`}
                          x1={guardX}
                          y1={midY}
                          x2={tipX}
                          y2={midY}
                          gradientUnits="userSpaceOnUse"
                        >
                          <stop
                            offset="0%"
                            stopColor={inkPrimary}
                            stopOpacity={isDay ? '0.86' : '0.92'}
                          />
                          <stop
                            offset="68%"
                            stopColor={idx === 0 ? goldAccent : jadeAccent}
                            stopOpacity={isDay ? '0.78' : '0.86'}
                          />
                          <stop
                            offset="100%"
                            stopColor={isDay ? inkPrimary : '#FFF6DF'}
                            stopOpacity="0.96"
                          />
                        </linearGradient>

                        <linearGradient
                          id={`tg-blade-bot-${uid}-${idx}`}
                          x1={guardX}
                          y1={midY}
                          x2={tipX}
                          y2={midY}
                          gradientUnits="userSpaceOnUse"
                        >
                          <stop offset="0%" stopColor={jadeAccent} stopOpacity="0.48" />
                          <stop offset="100%" stopColor={goldAccent} stopOpacity="0.22" />
                        </linearGradient>

                        <linearGradient
                          id={`tg-wake-${uid}-${idx}`}
                          x1="4"
                          y1={midY}
                          x2={hiltX}
                          y2={midY}
                          gradientUnits="userSpaceOnUse"
                        >
                          <stop offset="0%" stopColor={goldAccent} stopOpacity="0" />
                          <stop
                            offset="100%"
                            stopColor={idx === 0 ? goldAccent : jadeAccent}
                            stopOpacity={isSelected ? '0.68' : '0.36'}
                          />
                        </linearGradient>

                        <linearGradient
                          id={`tg-aura-${uid}-${idx}`}
                          x1={guardX - 10}
                          y1={midY}
                          x2={tipX + 18}
                          y2={midY}
                          gradientUnits="userSpaceOnUse"
                        >
                          <stop offset="0%" stopColor={goldAccent} stopOpacity="0" />
                          <stop
                            offset="55%"
                            stopColor={idx === 0 ? goldAccent : jadeAccent}
                            stopOpacity={isSelected ? (isDay ? '0.24' : '0.32') : '0.11'}
                          />
                          <stop offset="100%" stopColor={goldAccent} stopOpacity="0" />
                        </linearGradient>
                      </defs>

                      {/* Soft luminous Qi aura ribbon along blade */}
                      <ellipse
                        cx={(guardX + tipX) * 0.5}
                        cy={midY}
                        rx={bladeLen * 0.54}
                        ry={isSelected ? halfBladeW * 2.2 : halfBladeW * 1.45}
                        fill={`url(#tg-aura-${uid}-${idx})`}
                      />

                      {/* Drifting Qi wake trails behind pommel */}
                      <path
                        d={`M 2 ${midY - 3} Q 22 ${midY - 6}, ${hiltX - 2} ${midY - 1.5}`}
                        fill="none"
                        stroke={`url(#tg-wake-${uid}-${idx})`}
                        strokeWidth={isSelected ? '1.2' : '0.85'}
                        strokeLinecap="round"
                      />
                      <path
                        d={`M 10 ${midY + 4} Q 28 ${midY + 6.5}, ${hiltX - 4} ${midY + 1.5}`}
                        fill="none"
                        stroke={`url(#tg-wake-${uid}-${idx})`}
                        strokeWidth="0.7"
                        strokeLinecap="round"
                      />

                      {/* Antique-gold silk tassel (剑穗) + cinnabar knot on Primary blade */}
                      <path
                        d={`M ${hiltX} ${midY} C ${hiltX - 9} ${midY + 7}, ${hiltX - 19} ${midY + 3}, ${hiltX - 27} ${midY + 8.5}`}
                        fill="none"
                        stroke={goldAccent}
                        strokeOpacity={isSelected ? '0.88' : '0.62'}
                        strokeWidth="1.05"
                        strokeLinecap="round"
                      />
                      {idx === 0 && (
                        <circle
                          cx={hiltX - 2}
                          cy={midY}
                          r="2.1"
                          fill={cinnabar}
                          fillOpacity="0.92"
                        />
                      )}

                      {/* Pommel & wrapped hilt (剑柄) */}
                      <line
                        x1={hiltX}
                        y1={midY}
                        x2={guardX - 2}
                        y2={midY}
                        stroke={inkPrimary}
                        strokeOpacity="0.72"
                        strokeWidth="3.1"
                        strokeLinecap="round"
                      />
                      <line
                        x1={hiltX + 5}
                        y1={midY}
                        x2={guardX - 6}
                        y2={midY}
                        stroke={goldAccent}
                        strokeOpacity="0.75"
                        strokeWidth="1.2"
                        strokeDasharray="2 3"
                      />

                      {/* Song-style minimalist jade-gold crossguard (剑格) */}
                      <path
                        d={`M ${guardX - 3} ${midY - 9.5} L ${guardX + 4.5} ${midY} L ${guardX - 3} ${midY + 9.5} L ${guardX - 0.5} ${midY} Z`}
                        fill={goldAccent}
                        fillOpacity={isSelected ? '0.95' : '0.82'}
                      />

                      {/* Upper faceted tapered Jian blade */}
                      <path
                        d={`M ${guardX + 2} ${midY} L ${guardX + 4} ${midY - halfBladeW} L ${tipX - 22} ${midY - halfBladeW * 0.52} L ${tipX} ${midY} Z`}
                        fill={`url(#tg-blade-top-${uid}-${idx})`}
                      />

                      {/* Lower faceted celadon shadow edge */}
                      <path
                        d={`M ${guardX + 2} ${midY} L ${guardX + 4} ${midY + halfBladeW} L ${tipX - 22} ${midY + halfBladeW * 0.52} L ${tipX} ${midY} Z`}
                        fill={`url(#tg-blade-bot-${uid}-${idx})`}
                      />

                      {/* Hair-thin antique-gold central spine ridge (剑脊) */}
                      <line
                        x1={guardX + 3}
                        y1={midY}
                        x2={tipX - 2}
                        y2={midY}
                        stroke={goldAccent}
                        strokeOpacity={isSelected ? '0.96' : '0.72'}
                        strokeWidth="0.95"
                      />

                      {/* Sharp Qi glint at blade tip */}
                      <circle
                        cx={tipX}
                        cy={midY}
                        r={isSelected ? 2.1 : 1.3}
                        fill={idx === 0 ? goldAccent : jadeAccent}
                        fillOpacity={isSelected ? '0.95' : '0.68'}
                      />
                    </svg>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* RIGHT (md:col-span-5): 24-Hour Daoist Alchemy Sundial */}
      <div
        className="flex flex-col items-center justify-center md:col-span-5"
        onMouseLeave={() => setHoveredHour(null)}
      >
        <span
          className="tg-serif mb-2 text-[12px] tracking-[0.26em]"
          style={{ color: inkMuted }}
        >
          {lang === 'zh' ? '十二时辰丹炉星盘' : 'ALCHEMY SUNDIAL'}
        </span>

        <div className="relative h-[248px] w-[248px] select-none sm:h-[264px] sm:w-[264px]">
          <svg
            viewBox="0 0 288 288"
            className="block h-full w-full"
            role="img"
            aria-label={
              lang === 'zh'
                ? `十二时辰丹炉星盘：极盛时辰 ${getShichenZh(safePeakHour)} ${formatHourHH(safePeakHour)}，活跃 ${activeDays} 日，最长连炼 ${longestStreak} 日`
                : `24-hour alchemy sundial: peak at ${formatHourHH(safePeakHour)}, ${activeDays} active days, ${longestStreak}-day streak`
            }
          >
            {/* Outer delicate Song-ink celestial rings */}
            <circle
              cx={dialCx}
              cy={dialCy}
              r={outerRingR + 4}
              fill="none"
              stroke={inkPrimary}
              strokeOpacity={isDay ? '0.11' : '0.13'}
              strokeWidth="0.8"
            />
            <circle
              cx={dialCx}
              cy={dialCy}
              r={outerRingR}
              fill="none"
              stroke={goldAccent}
              strokeOpacity={isDay ? '0.2' : '0.24'}
              strokeWidth="0.7"
              strokeDasharray="2 5"
            />

            {/* Inner tranquil sanctuary circle */}
            <circle
              cx={dialCx}
              cy={dialCy}
              r={innerRingR}
              fill="none"
              stroke={jadeAccent}
              strokeOpacity={isDay ? '0.24' : '0.28'}
              strokeWidth="0.9"
            />

            {/* 12 subtle Shichen perimeter tick dots */}
            {Array.from({ length: 12 }, (_, idx) => {
              const a = (idx / 12) * Math.PI * 2 - Math.PI / 2;
              const isCardinal = idx % 3 === 0;
              const r1 = outerRingR + 1.5;
              const r2 = outerRingR + (isCardinal ? 7.5 : 4.5);
              return (
                <line
                  key={idx}
                  x1={dialCx + Math.cos(a) * r1}
                  y1={dialCy + Math.sin(a) * r1}
                  x2={dialCx + Math.cos(a) * r2}
                  y2={dialCy + Math.sin(a) * r2}
                  stroke={isCardinal ? goldAccent : inkPrimary}
                  strokeOpacity={isCardinal ? 0.65 : 0.22}
                  strokeWidth={isCardinal ? '1.1' : '0.75'}
                />
              );
            })}

            {/* Earthly Branch cardinal labels (子 00 / 卯 06 / 午 12 / 酉 18) */}
            {(
              [
                { x: dialCx, y: 24, text: lang === 'zh' ? '子 00' : '00' },
                { x: 266, y: dialCy + 3.5, text: lang === 'zh' ? '卯 06' : '06' },
                { x: dialCx, y: 272, text: lang === 'zh' ? '午 12' : '12' },
                { x: 22, y: dialCy + 3.5, text: lang === 'zh' ? '酉 18' : '18' },
              ] as const
            ).map((tick) => (
              <text
                key={tick.text}
                x={tick.x}
                y={tick.y}
                textAnchor="middle"
                className="tg-num"
                fontSize="9.5"
                letterSpacing="0.06em"
                fill={inkMuted}
              >
                {tick.text}
              </text>
            ))}

            {/* 24 Radial Qi Flame Spokes */}
            {hourTotals.map((val, hour) => {
              const angle = (hour / 24) * Math.PI * 2 - Math.PI / 2;
              const cos = Math.cos(angle);
              const sin = Math.sin(angle);
              const norm = maxHourTokens > 0 ? val / maxHourTokens : 0;

              const isPeak = hour === safePeakHour && maxHourTokens > 0;
              const isHovered = hoveredHour === hour;
              const spokeStart = innerRingR + 3.5;
              const spokeLen = 5.5 + Math.pow(norm, 0.78) * 30.5 + (isHovered ? 3.5 : 0);
              const spokeEnd = spokeStart + spokeLen;

              const x1 = dialCx + cos * spokeStart;
              const y1 = dialCy + sin * spokeStart;
              const x2 = dialCx + cos * spokeEnd;
              const y2 = dialCy + sin * spokeEnd;

              const spokeColor = isHovered
                ? cinnabar
                : isPeak
                  ? cinnabar
                  : norm >= 0.52
                    ? goldAccent
                    : norm >= 0.2
                      ? jadeAccent
                      : inkPrimary;

              const spokeOpacity = isHovered
                ? 0.98
                : isPeak
                  ? 0.94
                  : norm >= 0.52
                    ? 0.84
                    : norm >= 0.2
                      ? 0.62
                      : isDay
                        ? 0.18
                        : 0.22;

              const strokeW = isHovered ? 3.2 : isPeak ? 2.8 : 1.2 + norm * 1.45;

              return (
                <g
                  key={hour}
                  className="cursor-pointer focus:outline-none"
                  role="button"
                  tabIndex={0}
                  aria-label={
                    lang === 'zh'
                      ? `${getShichenZh(hour)} ${formatHourHH(hour)}: ${formatTokensCompact(val, lang)}`
                      : `${formatHourHH(hour)}: ${formatTokensCompact(val, lang)}`
                  }
                  onMouseEnter={() => setHoveredHour(hour)}
                  onFocus={() => setHoveredHour(hour)}
                  onBlur={() => setHoveredHour((prev) => (prev === hour ? null : prev))}
                  onClick={() => setHoveredHour((prev) => (prev === hour ? null : hour))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setHoveredHour((prev) => (prev === hour ? null : hour));
                    }
                  }}
                >
                  {/* Generous invisible radial hit spoke */}
                  <line
                    x1={dialCx + cos * (innerRingR - 2)}
                    y1={dialCy + sin * (innerRingR - 2)}
                    x2={dialCx + cos * (outerRingR + 4)}
                    y2={dialCy + sin * (outerRingR + 4)}
                    stroke="transparent"
                    strokeWidth="11"
                  />

                  {/* Qi flame spoke */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={spokeColor}
                    strokeOpacity={spokeOpacity}
                    strokeWidth={strokeW}
                    strokeLinecap="round"
                  />

                  {/* Warm ember tip on peak or hovered hour */}
                  {(isPeak || isHovered) && (
                    <circle
                      cx={dialCx + cos * (spokeEnd + 3.5)}
                      cy={dialCy + sin * (spokeEnd + 3.5)}
                      r={isHovered ? 2.3 : 1.9}
                      fill={isHovered ? goldAccent : cinnabar}
                    />
                  )}
                </g>
              );
            })}
          </svg>

          {/* Tranquil Center Inscription (peak Shichen + streak by default, exact hour on hover) */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            {focusedHour !== null ? (
              <>
                <span
                  className="tg-serif text-[13px] font-medium tracking-[0.14em]"
                  style={{ color: cinnabar }}
                >
                  {lang === 'zh'
                    ? `${getShichenZh(focusedHour)} ${formatHourHH(focusedHour)}`
                    : formatHourHH(focusedHour)}
                </span>
                <span
                  className="my-1.5 block h-px w-7"
                  style={{ backgroundColor: goldAccent, opacity: 0.45 }}
                />
                <span
                  className="tg-num text-[12px] font-medium"
                  style={{ color: inkPrimary }}
                >
                  {focusedTokens > 0
                    ? formatTokensCompact(focusedTokens, lang)
                    : lang === 'zh'
                      ? '静修'
                      : 'Idle'}
                </span>
                <span
                  className="tg-num mt-0.5 text-[10px]"
                  style={{ color: inkMuted }}
                >
                  {focusedPct}%
                </span>
              </>
            ) : (
              <>
                <span
                  className="tg-serif text-[13.5px] font-medium tracking-[0.12em]"
                  style={{ color: inkPrimary }}
                >
                  {lang === 'zh'
                    ? `${getShichenZh(safePeakHour)} ${formatHourHH(safePeakHour)}`
                    : `Peak ${formatHourHH(safePeakHour)}`}
                </span>
                <span
                  className="my-1.5 block h-px w-7"
                  style={{ backgroundColor: goldAccent, opacity: 0.45 }}
                />
                <span
                  className="tg-num text-[10.5px] tracking-[0.06em]"
                  style={{ color: goldAccent }}
                >
                  {lang === 'zh'
                    ? `${activeDays}日 · ${longestStreak}连`
                    : `${activeDays}d · ${longestStreak} streak`}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
