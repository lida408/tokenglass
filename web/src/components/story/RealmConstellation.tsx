import { useId, useMemo, useState, type CSSProperties } from 'react';
import { CULTIVATION_TIERS } from '@shared/core/cultivation';
import type { CultivationStatus } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import { formatTokensCompact } from '../../utils/format';

export interface RealmConstellationProps {
  cultivation: CultivationStatus;
  isDay: boolean;
  lang: Lang;
}

interface NodeCoord {
  x: number;
  y: number;
}

const VIEW_W = 760;
const VIEW_H = 128;

// Graceful ascending Song-dynasty celestial mountain meridian coordinates (12 realms)
function computeMeridianCoords(count: number): NodeCoord[] {
  const startX = 40;
  const endX = VIEW_W - 40;
  const coords: NodeCoord[] = [];
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0;
    const x = startX + t * (endX - startX);
    // Gentle calligraphic S-climb with organic mountain-ridge undulation
    const climb = Math.pow(t, 0.92) * 62;
    const wave = Math.sin(t * Math.PI * 1.85 - 0.35) * 8.5;
    const y = 95 - climb - wave;
    coords.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  }
  return coords;
}

// Smooth Catmull-Rom spline -> SVG cubic Bezier path
function buildSmoothPath(points: readonly NodeCoord[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function shortRealmZh(realmZh: string): string {
  const clean = realmZh.replace(/[期境]/g, '').trim();
  return clean.slice(0, 2) || realmZh.slice(0, 2);
}

/**
 * Act 1 — 【破境 · 十二重天灵脉】 Interactive 12-Realm Cultivation Meridian Arc.
 * Plots all 12 Cyber Cultivation realms along a sweeping Song-ink mountain brushstroke arc
 * with subtle interactive whisper inscriptions and zero clunky boxes.
 */
export function RealmConstellation({ cultivation, isDay, lang }: RealmConstellationProps) {
  const uid = useId().replace(/:/g, '');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const currentIdx = Math.max(
    0,
    Math.min(CULTIVATION_TIERS.length - 1, cultivation.current.level - 1),
  );

  const coords = useMemo(() => computeMeridianCoords(CULTIVATION_TIERS.length), []);
  const fullPathD = useMemo(() => buildSmoothPath(coords), [coords]);

  // Achieved path extends cleanly through currentIdx plus fractional progress toward next tier
  const achievedPathD = useMemo(() => {
    const pts: NodeCoord[] = coords.slice(0, currentIdx + 1);
    if (currentIdx < coords.length - 1 && cultivation.progress > 0.02) {
      const a = coords[currentIdx];
      const b = coords[currentIdx + 1];
      const frac = Math.min(0.92, Math.max(0, cultivation.progress));
      pts.push({
        x: Math.round((a.x + (b.x - a.x) * frac) * 10) / 10,
        y: Math.round((a.y + (b.y - a.y) * frac) * 10) / 10,
      });
    }
    return buildSmoothPath(pts);
  }, [coords, currentIdx, cultivation.progress]);

  const inkPrimary = isDay ? '#22211E' : '#F4F0E4';
  const inkMuted = isDay ? '#7A766C' : '#8A867D';
  const jadeAccent = isDay ? '#3D6A5A' : '#9DC2B0';
  const goldAccent = isDay ? '#9C7838' : '#E2C382';
  const cinnabar = isDay ? '#B02A26' : '#F25F56';

  const activeIdx = selectedIdx ?? currentIdx;
  const activeTier = CULTIVATION_TIERS[activeIdx];
  const activeCoord = coords[activeIdx];

  // Terse whisper inscription — zero verbose prose
  const whisperText = useMemo(() => {
    if (activeIdx === currentIdx) {
      if (cultivation.next) {
        return lang === 'zh'
          ? `当前 · ${activeTier.realmZh} · 距${cultivation.next.realmZh} ${formatTokensCompact(cultivation.tokensToNext, 'zh')}`
          : `Current · ${activeTier.realmEn} · ${formatTokensCompact(cultivation.tokensToNext, 'en')} to ${cultivation.next.realmEn}`;
      }
      return lang === 'zh'
        ? `当前 · ${activeTier.realmZh} · 极境圆满`
        : `Current · ${activeTier.realmEn} · Apex`;
    }

    const threshold =
      activeTier.minTokens <= 0
        ? lang === 'zh'
          ? '初入道途'
          : 'Origin'
        : `${formatTokensCompact(activeTier.minTokens, lang)}+`;

    const stateTag =
      activeIdx < currentIdx
        ? lang === 'zh'
          ? '已破'
          : 'Passed'
        : lang === 'zh'
          ? '未至'
          : 'Ahead';

    return lang === 'zh'
      ? `${activeTier.realmZh} · ${threshold} · ${stateTag}`
      : `${activeTier.realmEn} · ${threshold} · ${stateTag}`;
  }, [activeIdx, activeTier, cultivation.next, cultivation.tokensToNext, currentIdx, lang]);

  // Clamp whisper horizontal anchor on desktop while keeping centered on mobile for zero overflow
  const anchorPct = Math.max(22, Math.min(78, (activeCoord.x / VIEW_W) * 100));

  return (
    <div
      className="relative mx-auto w-[min(760px,92vw)] select-none"
      onMouseLeave={() => setSelectedIdx(null)}
    >
      {/* Floating frameless whisper inscription (centered on narrow mobile, node-anchored on desktop) */}
      <div className="relative mb-1.5 flex h-5 w-full items-center justify-center sm:block">
        <div
          className="max-w-full truncate text-[11px] tracking-[0.12em] transition-[left] duration-300 ease-out sm:absolute sm:top-0 sm:left-[var(--tg-anchor)] sm:-translate-x-1/2 sm:whitespace-nowrap"
          style={
            {
              '--tg-anchor': `${anchorPct}%`,
              color:
                activeIdx === currentIdx
                  ? cinnabar
                  : activeIdx < currentIdx
                    ? goldAccent
                    : inkMuted,
            } as CSSProperties
          }
        >
          <span className="tg-serif font-medium">{whisperText}</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label={
          lang === 'zh'
            ? `十二重天灵脉：当前 ${cultivation.current.realmZh}（第 ${cultivation.current.level} 重 / 共 12 重）`
            : `Twelve-realm cultivation arc: currently ${cultivation.current.realmEn} (Level ${cultivation.current.level} of 12)`
        }
      >
        <defs>
          <linearGradient id={`tg-arc-grad-${uid}`} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={jadeAccent} stopOpacity={isDay ? '0.62' : '0.68'} />
            <stop offset="68%" stopColor={goldAccent} stopOpacity={isDay ? '0.88' : '0.94'} />
            <stop offset="100%" stopColor={cinnabar} stopOpacity={isDay ? '0.84' : '0.92'} />
          </linearGradient>

          <linearGradient id={`tg-mist-ridge-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={jadeAccent} stopOpacity={isDay ? '0.075' : '0.09'} />
            <stop offset="100%" stopColor={jadeAccent} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Whisper-soft distant Song mountain ink wash beneath the meridian arc */}
        <path
          d={`M 24 114 Q 170 86, 305 94 T 565 62 T 736 46 L 736 122 L 24 122 Z`}
          fill={`url(#tg-mist-ridge-${uid})`}
          aria-hidden="true"
        />

        {/* Future uncharted meridian path (whisper-faint dashed mist stroke) */}
        <path
          d={fullPathD}
          fill="none"
          stroke={inkPrimary}
          strokeOpacity={isDay ? '0.16' : '0.18'}
          strokeWidth="1.15"
          strokeDasharray="2.5 5.5"
          strokeLinecap="round"
        />

        {/* Achieved meridian brushstroke aura + crisp inked core */}
        {achievedPathD && (
          <>
            <path
              d={achievedPathD}
              fill="none"
              stroke={`url(#tg-arc-grad-${uid})`}
              strokeOpacity={isDay ? '0.22' : '0.28'}
              strokeWidth="5.5"
              strokeLinecap="round"
            />
            <path
              d={achievedPathD}
              fill="none"
              stroke={`url(#tg-arc-grad-${uid})`}
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </>
        )}

        {/* Hairline vertical indicator stem from hovered node toward whisper text */}
        {selectedIdx !== null && (
          <line
            x1={activeCoord.x}
            y1={Math.max(4, activeCoord.y - 16)}
            x2={activeCoord.x}
            y2={2}
            stroke={activeIdx === currentIdx ? cinnabar : goldAccent}
            strokeOpacity="0.34"
            strokeWidth="0.85"
            strokeDasharray="2 3"
          />
        )}

        {/* 12 Interactive Cultivation Realm Nodes */}
        {CULTIVATION_TIERS.map((tier, idx) => {
          const { x, y } = coords[idx];
          const isCurrent = idx === currentIdx;
          const isAchieved = idx < currentIdx;
          const isFocused = selectedIdx === idx;

          // Anchor labels: always show first, current, and final summit cleanly without clutter
          const showAnchorLabel =
            idx === 0 ||
            isCurrent ||
            idx === CULTIVATION_TIERS.length - 1 ||
            isFocused;

          // Avoid colliding anchor text with adjacent focused or current labels
          const nearFocused =
            selectedIdx !== null && selectedIdx !== idx && Math.abs(selectedIdx - idx) === 1;
          const suppressEdgeLabel =
            nearFocused ||
            (idx === 0 && currentIdx === 1 && !isFocused) ||
            (idx === CULTIVATION_TIERS.length - 1 &&
              currentIdx === CULTIVATION_TIERS.length - 2 &&
              !isFocused);

          const labelText =
            lang === 'zh'
              ? shortRealmZh(tier.realmZh)
              : idx === 0
                ? 'I'
                : idx === CULTIVATION_TIERS.length - 1
                  ? 'XII'
                  : `LV.${tier.level}`;

          return (
            <g
              key={tier.id}
              transform={`translate(${x}, ${y})`}
              className="cursor-pointer focus:outline-none"
              role="button"
              tabIndex={0}
              aria-label={
                lang === 'zh'
                  ? `${tier.realmZh}，门槛 ${formatTokensCompact(tier.minTokens, 'zh')}`
                  : `${tier.realmEn}, threshold ${formatTokensCompact(tier.minTokens, 'en')}`
              }
              onMouseEnter={() => setSelectedIdx(idx)}
              onFocus={() => setSelectedIdx(idx)}
              onBlur={() => setSelectedIdx((prev) => (prev === idx ? null : prev))}
              onClick={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedIdx((prev) => (prev === idx ? null : idx));
                }
              }}
            >
              {/* Generous invisible hit circle for effortless hover & mobile tap */}
              <circle r="18" fill="transparent" />

              {/* Current realm double halo + gentle cinnabar pulse */}
              {isCurrent && (
                <>
                  <circle
                    r={isFocused ? 16.5 : 14}
                    fill="none"
                    stroke={goldAccent}
                    strokeOpacity={isDay ? '0.32' : '0.42'}
                    strokeWidth="0.9"
                    className="motion-safe:animate-pulse"
                  />
                  <circle
                    r={isFocused ? 10.5 : 9}
                    fill={cinnabar}
                    fillOpacity={isDay ? '0.11' : '0.16'}
                    stroke={cinnabar}
                    strokeOpacity={isDay ? '0.45' : '0.58'}
                    strokeWidth="0.95"
                  />
                  <circle r={isFocused ? 5.2 : 4.4} fill={cinnabar} />
                </>
              )}

              {/* Achieved realm antique-gold / celadon ink dot */}
              {isAchieved && (
                <>
                  <circle
                    r={isFocused ? 9.5 : 6.4}
                    fill={goldAccent}
                    fillOpacity={isFocused ? 0.2 : 0.1}
                    stroke={goldAccent}
                    strokeOpacity={isFocused ? 0.65 : 0.26}
                    strokeWidth="0.8"
                  />
                  <circle
                    r={isFocused ? 4.3 : 3.0}
                    fill={idx > currentIdx - 3 ? goldAccent : jadeAccent}
                  />
                </>
              )}

              {/* Future realm whisper-faint hollow mist dot */}
              {!isCurrent && !isAchieved && (
                <>
                  {isFocused && (
                    <circle
                      r="8.5"
                      fill="none"
                      stroke={goldAccent}
                      strokeOpacity="0.45"
                      strokeWidth="0.85"
                    />
                  )}
                  <circle
                    r={isFocused ? 3.8 : 2.7}
                    fill={isDay ? '#F5F2EB' : '#0B0C0F'}
                    fillOpacity="0.72"
                    stroke={inkPrimary}
                    strokeOpacity={isFocused ? 0.62 : 0.26}
                    strokeWidth="1.05"
                  />
                </>
              )}

              {/* Subtle 2-char calligraphy anchor beneath key / focused nodes */}
              {showAnchorLabel && !suppressEdgeLabel && (
                <text
                  y={22}
                  textAnchor="middle"
                  className={lang === 'zh' ? 'tg-serif' : 'tg-num'}
                  fontSize={isCurrent || isFocused ? '11' : '9.5'}
                  fontWeight={isCurrent ? '600' : '400'}
                  letterSpacing={lang === 'zh' ? '0.12em' : '0.08em'}
                  fill={
                    isCurrent
                      ? cinnabar
                      : isFocused
                        ? goldAccent
                        : inkMuted
                  }
                  fillOpacity={isCurrent || isFocused ? '0.96' : '0.72'}
                >
                  {labelText}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
