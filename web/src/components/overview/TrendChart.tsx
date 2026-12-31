import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { DailyPoint, ReportSummary } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import { formatExactInt, formatTokensCompact } from '../../utils/format';
import { groupActivity, monthName, periodText, shortDay, type ActivityPoint } from './activity';
import { pigments, wash } from './palette';

interface ChartProps {
  points: ActivityPoint[];
  lang: Lang;
  variant: 'ribbon' | 'bars' | 'total';
  label: string;
  light: boolean;
  peakDay?: ReportSummary['peakDay'];
}

/** Smooth cubic Bezier path for organic Song misty mountain contours. */
function traceMountain(
  ctx: CanvasRenderingContext2D,
  ys: number[],
  w: number,
  base: number,
  xShift: number,
  scaleY: number,
) {
  const padX = 8;
  const usableW = Math.max(10, w - padX * 2);
  const advance = usableW / Math.max(ys.length - 1, 1);
  const xy = (i: number): [number, number] => {
    const x = Math.max(0, Math.min(w, padX + advance * i + xShift));
    const h = Math.max(0, base - ys[i]);
    return [x, base - h * scaleY];
  };
  ctx.beginPath();
  ctx.moveTo(...xy(0));
  for (let i = 1; i < ys.length; i++) {
    const [x0, y0] = xy(i - 1);
    const [x1, y1] = xy(i);
    const dx = (x1 - x0) * 0.44;
    ctx.bezierCurveTo(x0 + dx, y0, x1 - dx, y1, x1, y1);
  }
}

/** Soft background mountain silhouette — gentle secondary Song peaks behind the main curve. */
function buildDistantSilhouette(ys: number[], base: number): number[] {
  const n = ys.length;
  if (n < 3) return ys;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / Math.max(1, n - 1);
    // Shift and soften the real series so distant peaks echo the rhythm without fighting the primary ridge
    const shiftedIdx = Math.min(n - 1, Math.max(0, Math.round((t * 0.86 + 0.09) * (n - 1))));
    const leftIdx = Math.max(0, shiftedIdx - 2);
    const rightIdx = Math.min(n - 1, shiftedIdx + 2);
    const avg = (ys[leftIdx] + ys[shiftedIdx] * 2 + ys[rightIdx]) / 4;
    const h = Math.max(0, base - avg);
    // Add a delicate mist-ridge wave on the left shoulder like proof-07-webui.jpg
    const leftShoulder = Math.exp(-Math.pow((t - 0.16) / 0.12, 2)) * (base * 0.36);
    const farShoulder = Math.exp(-Math.pow((t - 0.86) / 0.13, 2)) * (base * 0.24);
    const combinedH = Math.min(base - 14, Math.max(h * 0.68, leftShoulder, farShoulder));
    out.push(base - combinedH);
  }
  return out;
}

function computeAxisTicks(points: ActivityPoint[], lang: Lang): { idx: number; label: string }[] {
  if (!points.length) return [];
  if (points.length === 1) {
    return [{ idx: 0, label: points[0].hour ?? monthName(points[0].end, lang) }];
  }
  if (points[0].hour) {
    return [0, 6, 12, 18, 23]
      .filter((i) => i < points.length)
      .map((idx) => ({ idx, label: points[idx].hour ?? '' }));
  }

  // Collect month-change indices so we can show crisp Song Arabic month markers (2月 4月 6月 8月 10月 12月)
  const seen = new Set<string>();
  const monthStarts: { idx: number; month: number; label: string }[] = [];
  points.forEach((p, idx) => {
    const ym = p.end.slice(0, 7);
    if (!seen.has(ym)) {
      seen.add(ym);
      const m = Number(p.end.slice(5, 7));
      monthStarts.push({ idx, month: m, label: monthName(p.end, lang) });
    }
  });

  if (monthStarts.length >= 6) {
    // Prefer clean even-spaced months (e.g. 2月 4月 6月 8月 10月 12月)
    const step = Math.max(1, Math.round(monthStarts.length / 6));
    const picked = monthStarts.filter((_, i) => i % step === 0);
    const last = monthStarts[monthStarts.length - 1];
    if (picked.length && last && last.idx - picked[picked.length - 1].idx >= Math.max(2, Math.floor(points.length * 0.08))) {
      picked.push(last);
    }
    return picked.map(({ idx, label }) => ({ idx, label }));
  }

  if (monthStarts.length >= 3) {
    return monthStarts.map(({ idx, label }) => ({ idx, label }));
  }

  const indices = [...new Set(Array.from({ length: 5 }, (_, i) => Math.round((points.length - 1) * (i / 4))))];
  return indices.map((idx) => ({ idx, label: shortDay(points[idx].end, lang) }));
}

function plot(
  canvas: HTMLCanvasElement,
  props: ChartProps,
  selected: number,
  ticks: { idx: number; label: string }[],
  exportScale?: number,
) {
  const { points, variant, light } = props;
  const ctx = canvas.getContext('2d');
  if (!ctx || !points.length) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const dpr = exportScale ?? Math.min(3, window.devicePixelRatio || 1);
  if (w < 5 || h < 5) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.scale(dpr, dpr);

  const P = pigments(light);
  const max = points.reduce((m, d) => Math.max(m, d.tokens), 1);
  const topPad = variant === 'ribbon' ? 36 : 14;
  const base = h - 10;
  const ys = points.map((d) => base - (d.tokens / max) * (base - topPad));
  const bars = variant === 'bars' || points.length === 1;
  const peak = ys.indexOf(Math.min(...ys));

  if (bars) {
    // Minimal hairline baseline + soft Song celadon/ink bars
    ctx.strokeStyle = P.baseline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, base);
    ctx.lineTo(w, base);
    ctx.stroke();

    const step = w / points.length;
    const width = Math.min(step * 0.66, 36);
    const radius = Math.min(2, width / 2);
    const lit = selected >= 0 ? selected : peak;
    ys.forEach((y, i) => {
      if (points[i].tokens <= 0) return;
      ctx.fillStyle = lit === i ? P.cinnabar : wash(P.celadon, light ? 0.52 : 0.62);
      ctx.beginPath();
      ctx.roundRect((i + 0.5) * step - width / 2, Math.min(base - 1, y), width, Math.max(base - y, 1), [
        radius,
        radius,
        0,
        0,
      ]);
      ctx.fill();
    });
    return;
  }

  const padX = 8;
  const usableW = Math.max(10, w - padX * 2);

  if (variant === 'ribbon') {
    // Layer 1: Distant Ru-ware sky-celadon mist silhouette behind main range
    const farYs = buildDistantSilhouette(ys, base);
    const farGrad = ctx.createLinearGradient(0, topPad, 0, base);
    if (light) {
      farGrad.addColorStop(0, 'rgba(176, 198, 191, 0.30)');
      farGrad.addColorStop(0.65, 'rgba(199, 213, 207, 0.14)');
      farGrad.addColorStop(1, 'rgba(244, 239, 229, 0)');
    } else {
      farGrad.addColorStop(0, 'rgba(116, 158, 146, 0.22)');
      farGrad.addColorStop(0.7, 'rgba(72, 102, 94, 0.08)');
      farGrad.addColorStop(1, 'rgba(22, 24, 23, 0)');
    }
    traceMountain(ctx, farYs, w, base, 0, 1);
    ctx.lineTo(w - padX, base);
    ctx.lineTo(padX, base);
    ctx.closePath();
    ctx.fillStyle = farGrad;
    ctx.fill();

    // Layer 2: Real data ridge soft Ru-ware celadon mountain wash
    const mainGrad = ctx.createLinearGradient(0, topPad, 0, base);
    if (light) {
      mainGrad.addColorStop(0, 'rgba(125, 162, 150, 0.34)');
      mainGrad.addColorStop(0.48, 'rgba(168, 194, 186, 0.20)');
      mainGrad.addColorStop(0.86, 'rgba(210, 222, 216, 0.08)');
      mainGrad.addColorStop(1, 'rgba(244, 239, 229, 0)');
    } else {
      mainGrad.addColorStop(0, 'rgba(112, 168, 152, 0.32)');
      mainGrad.addColorStop(0.55, 'rgba(75, 114, 103, 0.16)');
      mainGrad.addColorStop(1, 'rgba(22, 24, 23, 0)');
    }
    traceMountain(ctx, ys, w, base, 0, 1);
    ctx.lineTo(w - padX, base);
    ctx.lineTo(padX, base);
    ctx.closePath();
    ctx.fillStyle = mainGrad;
    ctx.fill();

    // Layer 3: Subtle translucent inner mist-valley washes (2 soft ridges, zero noisy contour clutter)
    ctx.save();
    traceMountain(ctx, ys, w, base, 0, 1);
    ctx.lineTo(w - padX, base);
    ctx.lineTo(padX, base);
    ctx.closePath();
    ctx.clip();

    const subGrad = ctx.createLinearGradient(0, topPad + 24, 0, base);
    subGrad.addColorStop(0, light ? 'rgba(105, 140, 130, 0.14)' : 'rgba(136, 180, 167, 0.12)');
    subGrad.addColorStop(1, 'rgba(244, 239, 229, 0)');
    traceMountain(ctx, ys, w, base, -14, 0.56);
    ctx.lineTo(w, base);
    ctx.lineTo(0, base);
    ctx.closePath();
    ctx.fillStyle = subGrad;
    ctx.fill();

    ctx.strokeStyle = light ? 'rgba(122, 154, 144, 0.22)' : 'rgba(136, 180, 167, 0.18)';
    ctx.lineWidth = 0.85;
    traceMountain(ctx, ys, w, base, 10, 0.34);
    ctx.stroke();
    ctx.restore();
  } else {
    // Cumulative running total area wash
    const totalGrad = ctx.createLinearGradient(0, topPad, 0, base);
    totalGrad.addColorStop(0, wash(P.celadon, light ? 0.2 : 0.24));
    totalGrad.addColorStop(1, wash(P.celadon, 0.01));
    traceMountain(ctx, ys, w, base, 0, 1);
    ctx.lineTo(w - padX, base);
    ctx.lineTo(padX, base);
    ctx.closePath();
    ctx.fillStyle = totalGrad;
    ctx.fill();
  }

  // Primary serene mountain ridge stroke
  ctx.strokeStyle = light ? '#6C9185' : '#7FAEA0';
  ctx.lineWidth = variant === 'ribbon' ? 1.85 : 1.7;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceMountain(ctx, ys, w, base, 0, 1);
  ctx.stroke();

  // Clean horizontal baseline & delicate downward month ticks
  ctx.strokeStyle = P.baseline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, base);
  ctx.lineTo(w - padX, base);
  ctx.stroke();

  if (variant === 'ribbon' && ticks.length > 1) {
    ctx.strokeStyle = P.baseline;
    ctx.lineWidth = 1;
    for (const tick of ticks) {
      const tx = padX + (usableW * tick.idx) / Math.max(1, points.length - 1);
      ctx.beginPath();
      ctx.moveTo(tx, base);
      ctx.lineTo(tx, base + 5);
      ctx.stroke();
    }
  }

  // ONE matte cinnabar peak dot (or hovered point)
  const index = selected >= 0 ? selected : variant === 'ribbon' ? peak : -1;
  if (index >= 0 && points[index]?.tokens) {
    const x = padX + (usableW * index) / Math.max(1, points.length - 1);
    const y = ys[index];
    const cx = Math.max(7, Math.min(w - 7, x));

    // Soft paper halo around cinnabar seal dot
    ctx.beginPath();
    ctx.arc(cx, y, 7, 0, Math.PI * 2);
    ctx.fillStyle = wash(P.page, 0.82);
    ctx.fill();

    // Matte cinnabar peak dot
    ctx.beginPath();
    ctx.arc(cx, y, 4.8, 0, Math.PI * 2);
    ctx.fillStyle = P.cinnabar;
    ctx.fill();
  }
}

export function CardTrend({
  days,
  light,
  width,
  height,
}: {
  days: DailyPoint[];
  light: boolean;
  width: number;
  height: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const pts = groupActivity(days, days.length > 70 ? 'week' : 'day');
    if (ref.current) {
      plot(ref.current, { points: pts, light, variant: 'ribbon', lang: 'zh', label: '' }, -1, [], 2);
    }
  }, [days, light, width, height]);
  return <canvas aria-hidden="true" ref={ref} style={{ width, height, display: 'block' }} />;
}

export function TrendChart(props: ChartProps) {
  const { points, lang, variant, label, light, peakDay } = props;
  const ref = useRef<HTMLCanvasElement>(null);
  const [index, setIndex] = useState(-1);
  const focused = points[index];
  const bars = variant === 'bars';
  const idx = Math.max(0, Math.min(index, points.length - 1));
  const x = (idx + (bars ? 0.5 : 0)) / Math.max(1, points.length - (bars ? 0 : 1));
  const text = (p: ActivityPoint) =>
    p.hour ?? (variant === 'total' ? shortDay(p.end, lang) : periodText(p.start, p.end, lang));
  const ticks = useMemo(() => computeAxisTicks(points, lang), [points, lang]);

  const peakInfo = useMemo(() => {
    if (!points.length) return null;
    let peakIdx = 0;
    for (let i = 1; i < points.length; i++) {
      if (points[i].tokens > points[peakIdx].tokens) peakIdx = i;
    }
    const peakPoint = points[peakIdx];
    if (!peakPoint || peakPoint.tokens <= 0) return null;
    const pct = points.length > 1 ? (peakIdx / (points.length - 1)) * 100 : 50;
    // If real peakDay falls inside the peak bucket, display the exact peak day callout (e.g. "08-30 · 28.6 亿")
    const usePeakDay =
      peakDay &&
      peakDay.totalTokens > 0 &&
      peakDay.date >= peakPoint.start &&
      peakDay.date <= peakPoint.end;
    const md = usePeakDay ? peakDay.date.slice(5) : peakPoint.end.slice(5);
    const val = formatTokensCompact(usePeakDay ? peakDay.totalTokens : peakPoint.tokens, lang);
    const spacedVal = lang === 'zh' ? val.replace(/([亿万])$/, ' $1') : val;
    return { pct, label: `${md} · ${spacedVal}` };
  }, [points, peakDay, lang]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const draw = () => plot(el, { points, lang, variant, label, light, peakDay }, index, ticks);
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [points, index, lang, variant, label, light, peakDay, ticks]);

  function onKey(e: KeyboardEvent<HTMLCanvasElement>) {
    if (e.key === 'Escape') {
      setIndex(-1);
      return;
    }
    if (!['ArrowLeft', 'ArrowRight', 'End', 'Home'].includes(e.key)) return;
    e.preventDefault();
    setIndex(
      e.key === 'End'
        ? points.length - 1
        : e.key === 'Home'
          ? 0
          : Math.min(points.length - 1, Math.max(0, idx + (e.key === 'ArrowLeft' ? -1 : 1))),
    );
  }

  if (!points.length) return null;

  return (
    <div className={'tg-trend ' + variant}>
      {variant !== 'ribbon' && (
        <div className="tg-chart-label">
          <span>{label}</span>
          <span>
            {lang === 'zh' ? '峰值 ' : 'Peak '}
            {formatTokensCompact(
              points.reduce((m, p) => Math.max(m, p.tokens), 0),
              lang,
            )}
          </span>
        </div>
      )}

      <div className="tg-plot">
        {variant === 'ribbon' && <div className="tg-trend-mist" aria-hidden="true" />}

        {variant === 'ribbon' && peakInfo && !focused && (
          <div
            className="tg-peak-callout"
            style={{ left: `clamp(64px, ${peakInfo.pct}%, calc(100% - 64px))` }}
          >
            {peakInfo.label}
          </div>
        )}

        <canvas
          ref={ref}
          tabIndex={0}
          role="slider"
          aria-label={label}
          aria-valuemin={1}
          aria-valuemax={points.length}
          aria-valuenow={idx + 1}
          aria-valuetext={text(points[idx]) + ' · ' + formatExactInt(points[idx].tokens) + ' Tokens'}
          onPointerMove={(e) => {
            const b = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - b.left) / b.width;
            const n = bars ? Math.floor(ratio * points.length) : Math.round(ratio * (points.length - 1));
            setIndex(Math.max(0, Math.min(n, points.length - 1)));
          }}
          onPointerLeave={() => setIndex(-1)}
          onFocus={() => setIndex((i) => (i < 0 ? points.length - 1 : i))}
          onBlur={() => setIndex(-1)}
          onKeyDown={onKey}
        />

        {focused && (
          <div className="tg-flyout" style={{ left: 'clamp(92px, ' + 100 * x + '%, 100% - 92px)' }}>
            <span>{text(focused)}</span>
            <strong>
              {formatExactInt(focused.tokens)} <small>Tokens</small>
            </strong>
          </div>
        )}
      </div>

      <div className="tg-axis">
        {ticks.map((t) => (
          <span key={t.idx}>{t.label}</span>
        ))}
      </div>
    </div>
  );
}

export function OverviewTrend({
  days,
  peakDay,
  lang,
  light,
}: {
  days: DailyPoint[];
  peakDay?: ReportSummary['peakDay'];
  lang: Lang;
  light: boolean;
}) {
  const weekly = days.length > 70;
  const series = useMemo(() => groupActivity(days, weekly ? 'week' : 'day'), [days, weekly]);
  return (
    <TrendChart
      label={lang === 'zh' ? (weekly ? '每周用量山势' : '每日用量起伏') : weekly ? 'Week by week' : 'Day by day'}
      points={series}
      peakDay={peakDay}
      lang={lang}
      variant="ribbon"
      light={light}
    />
  );
}
