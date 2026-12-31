import { useCallback, useEffect, useRef, useState } from 'react';
import type { Lang } from '../../i18n/translations';

export interface QiGatherOrbProps {
  isDay: boolean;
  lang: Lang;
  onUnseal: () => void;
}

interface QiFilament {
  angle: number;
  radius: number;
  baseSpeed: number;
  inwardSpeed: number;
  width: number;
  length: number;
  kind: 'ink' | 'jade' | 'gold';
  alpha: number;
  wobblePhase: number;
  wobbleAmp: number;
}

interface BurstMote {
  angle: number;
  dist: number;
  speed: number;
  size: number;
  kind: 'gold' | 'jade' | 'ink';
}

const FILAMENT_COUNT = 92;
const BURST_DURATION_MS = 380;

// 8 classical Bagua dash rhythms (yang solid arc vs yin broken twin-arc)
const BAGUA_SLOTS: readonly boolean[] = [true, false, true, false, false, true, false, true];

function createFilaments(): QiFilament[] {
  const list: QiFilament[] = [];
  for (let i = 0; i < FILAMENT_COUNT; i++) {
    const t = i / FILAMENT_COUNT;
    const roll = (i * 37) % 100;
    const kind: QiFilament['kind'] = roll < 16 ? 'gold' : roll < 52 ? 'jade' : 'ink';
    list.push({
      angle: t * Math.PI * 2 + (i % 7) * 0.43,
      radius: 0.17 + ((i * 0.6180339) % 1) * 0.31,
      baseSpeed: 0.34 + ((i * 19) % 17) * 0.026,
      inwardSpeed: 0.026 + ((i * 13) % 11) * 0.0028,
      width: kind === 'gold' ? 1.2 : 0.8 + (i % 3) * 0.34,
      length: 0.24 + ((i * 23) % 13) * 0.024,
      kind,
      alpha: kind === 'gold' ? 0.78 : kind === 'jade' ? 0.66 : 0.54,
      wobblePhase: (i * 1.37) % (Math.PI * 2),
      wobbleAmp: 0.004 + (i % 5) * 0.0018,
    });
  }
  return list;
}

function createBurstMotes(): BurstMote[] {
  const motes: BurstMote[] = [];
  for (let i = 0; i < 32; i++) {
    motes.push({
      angle: (i / 32) * Math.PI * 2 + ((i % 5) - 2) * 0.06,
      dist: 0.12 + (i % 4) * 0.015,
      speed: 0.36 + (i % 7) * 0.055,
      size: 1.1 + (i % 3) * 0.65,
      kind: i % 3 === 0 ? 'gold' : i % 3 === 1 ? 'jade' : 'ink',
    });
  }
  return motes;
}

/**
 * Act 0 — 【聚灵 · 引气入体】 Interactive Spiritual Qi Vortex.
 * Pure Canvas2D Song-dynasty ink-wash & antique-gold vortex with counter-rotating
 * Bagua meridian hairlines, cursor Qi pull, hover swirl acceleration, and a 380ms
 * Qi condensation shockwave on unseal.
 */
export function QiGatherOrb({ isDay, lang, onUnseal }: QiGatherOrbProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const isDayRef = useRef(isDay);
  const onUnsealRef = useRef(onUnseal);
  const redrawRef = useRef<(() => void) | null>(null);
  const hoveredRef = useRef(false);
  const pressedRef = useRef(false);
  const pointerRef = useRef({ active: false, x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 });
  const burstStartRef = useRef<number | null>(null);
  const unsealFiredRef = useRef(false);
  const unsealTimerRef = useRef<number | null>(null);

  const [hovered, setHovered] = useState(false);
  const [bursting, setBursting] = useState(false);

  isDayRef.current = isDay;
  onUnsealRef.current = onUnseal;

  useEffect(() => {
    redrawRef.current?.();
  }, [isDay]);

  useEffect(() => {
    return () => {
      if (unsealTimerRef.current !== null) {
        window.clearTimeout(unsealTimerRef.current);
      }
    };
  }, []);

  const triggerUnseal = useCallback(() => {
    if (unsealFiredRef.current || burstStartRef.current !== null) return;
    setBursting(true);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      unsealFiredRef.current = true;
      unsealTimerRef.current = window.setTimeout(() => {
        onUnsealRef.current();
      }, 90);
      return;
    }

    burstStartRef.current = performance.now();
    unsealTimerRef.current = window.setTimeout(() => {
      if (!unsealFiredRef.current) {
        unsealFiredRef.current = true;
        onUnsealRef.current();
      }
    }, BURST_DURATION_MS);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const filaments = createFilaments();
    const burstMotes = createBurstMotes();

    let width = 340;
    let height = 340;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(200, Math.round(rect.width));
      height = Math.max(200, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(container);

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let swirlBoost = 1;

    const drawFrame = (now: number, dt: number) => {
      elapsed += dt;
      const day = isDayRef.current;

      // Palette tokens — Song ink-wash, celadon-jade, antique gold, cinnabar
      const inkRgb = day ? '34, 33, 30' : '244, 240, 228';
      const jadeRgb = day ? '61, 106, 90' : '157, 194, 176';
      const goldRgb = day ? '156, 120, 56' : '226, 195, 130';
      const cinnabarRgb = day ? '176, 42, 38' : '242, 95, 86';

      const cx = width * 0.5;
      const cy = height * 0.5;
      const dim = Math.min(width, height);

      // Smooth pointer & hover velocity
      const ptr = pointerRef.current;
      ptr.x += (ptr.tx - ptr.x) * Math.min(1, dt * 7.5);
      ptr.y += (ptr.ty - ptr.y) * Math.min(1, dt * 7.5);

      const targetBoost = pressedRef.current ? 2.55 : hoveredRef.current ? 1.95 : 1.0;
      swirlBoost += (targetBoost - swirlBoost) * Math.min(1, dt * 4.5);

      // Burst progress (0..1 across 380ms)
      let burstP = 0;
      if (burstStartRef.current !== null) {
        burstP = Math.min(1, (now - burstStartRef.current) / BURST_DURATION_MS);
      }

      // Phase 1 (0..0.34): condensation pull-in; Phase 2 (0.34..1): shockwave expansion
      const condense = burstP > 0 ? (burstP < 0.34 ? burstP / 0.34 : Math.max(0, 1 - (burstP - 0.34) / 0.25)) : 0;
      const expand = burstP > 0.32 ? Math.min(1, (burstP - 0.32) / 0.68) : 0;
      const easeOutExpand = 1 - Math.pow(1 - expand, 3);

      ctx.clearRect(0, 0, width, height);

      // 1. Soft atmospheric spirit core wash (subtle Song mist, zero RPG neon)
      const breath = reducedMotion ? 0 : Math.sin(elapsed * 1.45) * 0.018;
      const coreScale = 1 - condense * 0.24 + easeOutExpand * 0.28 + breath;
      const coreR = dim * 0.22 * coreScale;

      const coreWash = ctx.createRadialGradient(cx, cy, dim * 0.02, cx, cy, coreR * 1.48);
      if (day) {
        coreWash.addColorStop(0, `rgba(${goldRgb}, ${0.14 + (hoveredRef.current ? 0.05 : 0)})`);
        coreWash.addColorStop(0.45, `rgba(${jadeRgb}, ${0.1 + (hoveredRef.current ? 0.04 : 0)})`);
        coreWash.addColorStop(1, `rgba(${jadeRgb}, 0)`);
      } else {
        coreWash.addColorStop(0, `rgba(${goldRgb}, ${0.19 + (hoveredRef.current ? 0.06 : 0)})`);
        coreWash.addColorStop(0.46, `rgba(${jadeRgb}, ${0.11 + (hoveredRef.current ? 0.04 : 0)})`);
        coreWash.addColorStop(1, `rgba(${jadeRgb}, 0)`);
      }
      ctx.fillStyle = coreWash;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 1.48, 0, Math.PI * 2);
      ctx.fill();

      // 2. Counter-rotating Bagua / meridian brushed-ink rings
      const outerRingR = dim * (0.415 - condense * 0.055 + easeOutExpand * 0.04);
      const midRingR = dim * (0.335 - condense * 0.042 + easeOutExpand * 0.025);
      const innerRingR = dim * (0.168 - condense * 0.032 + easeOutExpand * 0.03 + breath * 0.45);

      const rotA = elapsed * 0.11 * (0.7 + swirlBoost * 0.3);
      const rotB = -elapsed * 0.085 * (0.7 + swirlBoost * 0.3);

      // Outer meridian ring with delicate calligraphic Bagua arc breaks
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotA);
      ctx.lineCap = 'round';
      for (let s = 0; s < 8; s++) {
        const start = (s / 8) * Math.PI * 2 + 0.075;
        const span = Math.PI / 4 - 0.15;
        ctx.strokeStyle = `rgba(${inkRgb}, ${day ? 0.22 : 0.24})`;
        ctx.lineWidth = 0.95;
        if (BAGUA_SLOTS[s]) {
          ctx.beginPath();
          ctx.arc(0, 0, outerRingR, start, start + span);
          ctx.stroke();
        } else {
          const half = span * 0.42;
          ctx.beginPath();
          ctx.arc(0, 0, outerRingR, start, start + half);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, outerRingR, start + span - half, start + span);
          ctx.stroke();
        }

        // Tiny antique-gold cardinal meridian dot
        if (s % 2 === 0) {
          const tickAngle = (s / 8) * Math.PI * 2;
          ctx.fillStyle = `rgba(${goldRgb}, ${day ? 0.42 : 0.56})`;
          ctx.beginPath();
          ctx.arc(
            Math.cos(tickAngle) * (outerRingR + 3.5),
            Math.sin(tickAngle) * (outerRingR + 3.5),
            1.2,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
      ctx.restore();

      // Middle counter-rotating whisper jade-gold meridian ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotB);
      ctx.strokeStyle = `rgba(${goldRgb}, ${day ? 0.3 : 0.34})`;
      ctx.lineWidth = 0.85;
      ctx.setLineDash([28, 12, 6, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, midRingR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 12 delicate orbiting gold meridian dust specks
      const dustR = dim * (0.255 - condense * 0.036 + easeOutExpand * 0.02);
      for (let d = 0; d < 12; d++) {
        const a = (d / 12) * Math.PI * 2;
        ctx.fillStyle = `rgba(${d % 3 === 0 ? goldRgb : jadeRgb}, ${day ? 0.44 : 0.54})`;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * dustR, Math.sin(a) * dustR, d % 3 === 0 ? 1.35 : 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 3. ~92 Logarithmic spiraling spiritual Qi filaments
      const ptrPx = ptr.x * width;
      const ptrPy = ptr.y * height;

      ctx.lineCap = 'round';
      for (let i = 0; i < filaments.length; i++) {
        const f = filaments[i];

        if (!reducedMotion) {
          const angularVel = (f.baseSpeed * swirlBoost) / Math.max(0.24, f.radius * 1.75);
          f.angle += angularVel * dt;
          const radialPull = f.inwardSpeed * (0.75 + swirlBoost * 0.45) + condense * 0.55;
          f.radius -= radialPull * dt;

          if (f.radius < 0.145) {
            f.radius = 0.46 + ((i * 0.314159 + elapsed * 0.17) % 0.045);
          }
        }

        // Smooth edge fade at outer birth and inner dantian absorption
        const outerFade = Math.min(1, Math.max(0, (0.49 - f.radius) / 0.08));
        const innerFade = Math.min(1, Math.max(0, (f.radius - 0.145) / 0.065));
        const fade = outerFade * innerFade * (1 - easeOutExpand * 0.65);
        if (fade <= 0.01) continue;

        const rgb = f.kind === 'gold' ? goldRgb : f.kind === 'jade' ? jadeRgb : inkRgb;
        const opacity = f.alpha * fade * (day ? 0.92 : 1.0);

        // Compute 4 curved points along logarithmic spiral tail -> head
        const steps = 4;
        const ptsX: number[] = [];
        const ptsY: number[] = [];

        for (let k = 0; k < steps; k++) {
          const frac = k / (steps - 1); // 0 = tail, 1 = head
          const lagAngle = f.angle - (1 - frac) * f.length * (0.85 + swirlBoost * 0.25);
          const lagRadius =
            (f.radius + (1 - frac) * 0.032 + Math.sin(elapsed * 1.8 + f.wobblePhase) * f.wobbleAmp) *
            (1 - condense * 0.28 + easeOutExpand * 0.18);

          let px = cx + Math.cos(lagAngle) * lagRadius * dim;
          let py = cy + Math.sin(lagAngle) * lagRadius * dim;

          // Gentle pointer Qi attraction
          if (ptr.active && !reducedMotion) {
            const dx = ptrPx - px;
            const dy = ptrPy - py;
            const distSq = dx * dx + dy * dy;
            const reach = dim * 0.42;
            if (distSq > 4 && distSq < reach * reach) {
              const dist = Math.sqrt(distSq);
              const pull = Math.pow(1 - dist / reach, 2) * (15 + frac * 11);
              px += (dx / dist) * pull;
              py += (dy / dist) * pull;
            }
          }

          ptsX.push(px);
          ptsY.push(py);
        }

        const grad = ctx.createLinearGradient(ptsX[0], ptsY[0], ptsX[3], ptsY[3]);
        grad.addColorStop(0, `rgba(${rgb}, 0)`);
        grad.addColorStop(0.55, `rgba(${rgb}, ${(opacity * 0.55).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rgb}, ${opacity.toFixed(3)})`);

        ctx.strokeStyle = grad;
        ctx.lineWidth = f.width;
        ctx.beginPath();
        ctx.moveTo(ptsX[0], ptsY[0]);
        ctx.quadraticCurveTo(ptsX[1], ptsY[1], ptsX[2], ptsY[2]);
        ctx.quadraticCurveTo(ptsX[2], ptsY[2], ptsX[3], ptsY[3]);
        ctx.stroke();

        // Delicate gold-dust head speck on gold filaments
        if (f.kind === 'gold') {
          ctx.fillStyle = `rgba(${goldRgb}, ${(opacity * 1.15).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(ptsX[3], ptsY[3], 1.15, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Inner Dantian Jade-Gold Perimeter & Orbiting Cinnabar Spirit Pearl
      ctx.save();
      ctx.strokeStyle = `rgba(${goldRgb}, ${day ? 0.52 : 0.65})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, innerRingR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(${jadeRgb}, ${day ? 0.28 : 0.34})`;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.arc(cx, cy, innerRingR + 5.5, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny orbiting mineral cinnabar pearl along the spirit core rim
      const pearlAngle = elapsed * 0.62 * swirlBoost - Math.PI * 0.35;
      const pearlX = cx + Math.cos(pearlAngle) * (innerRingR + 5.5);
      const pearlY = cy + Math.sin(pearlAngle) * (innerRingR + 5.5);
      ctx.fillStyle = `rgba(${cinnabarRgb}, ${day ? 0.84 : 0.92})`;
      ctx.beginPath();
      ctx.arc(pearlX, pearlY, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 5. Crisp 380ms Qi condensation & ink-gold shockwave burst
      if (expand > 0) {
        const ringAlpha = Math.max(0, (1 - expand) * 0.85);
        const primaryWaveR = dim * (0.14 + easeOutExpand * 0.35);
        const echoWaveR = dim * (0.11 + Math.pow(expand, 0.75) * 0.31);

        ctx.strokeStyle = `rgba(${goldRgb}, ${ringAlpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(0.6, (1 - expand) * 2.4);
        ctx.beginPath();
        ctx.arc(cx, cy, primaryWaveR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(${jadeRgb}, ${(ringAlpha * 0.65).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.5, (1 - expand) * 1.4);
        ctx.beginPath();
        ctx.arc(cx, cy, echoWaveR, 0, Math.PI * 2);
        ctx.stroke();

        for (let m = 0; m < burstMotes.length; m++) {
          const bm = burstMotes[m];
          const r = dim * (bm.dist + easeOutExpand * bm.speed);
          const mx = cx + Math.cos(bm.angle) * r;
          const my = cy + Math.sin(bm.angle) * r;
          const mRgb = bm.kind === 'gold' ? goldRgb : bm.kind === 'jade' ? jadeRgb : inkRgb;
          ctx.fillStyle = `rgba(${mRgb}, ${(ringAlpha * 0.9).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(mx, my, bm.size * (1 - expand * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      drawFrame(now, dt);
      if (!reducedMotion && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      window.cancelAnimationFrame(rafId);
      lastTs = performance.now();
      if (reducedMotion) {
        drawFrame(lastTs, 0);
      } else if (!document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(rafId);
      } else {
        startLoop();
      }
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      startLoop();
    };

    redrawRef.current = () => {
      if (reducedMotion) {
        drawFrame(performance.now(), 0);
      }
    };

    startLoop();
    document.addEventListener('visibilitychange', onVisibility);
    motionQuery.addEventListener('change', onMotionChange);

    return () => {
      redrawRef.current = null;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerRef.current.active = true;
    pointerRef.current.tx = (e.clientX - rect.left) / rect.width;
    pointerRef.current.ty = (e.clientY - rect.top) / rect.height;
  };

  const handlePointerEnter = () => {
    hoveredRef.current = true;
    setHovered(true);
  };

  const handlePointerLeave = () => {
    hoveredRef.current = false;
    pressedRef.current = false;
    pointerRef.current.active = false;
    pointerRef.current.tx = 0.5;
    pointerRef.current.ty = 0.5;
    setHovered(false);
  };

  const inkPrimary = isDay ? '#22211E' : '#F4F0E4';
  const goldAccent = isDay ? '#9C7838' : '#E2C382';

  return (
    <div
      ref={containerRef}
      className="relative flex h-[min(340px,80vw)] w-[min(340px,80vw)] select-none items-center justify-center"
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none block h-full w-full"
        aria-hidden="true"
      />

      {/* Borderless transparent interactive trigger over the spirit core */}
      <button
        type="button"
        onClick={triggerUnseal}
        onPointerDown={() => {
          pressedRef.current = true;
        }}
        onPointerUp={() => {
          pressedRef.current = false;
        }}
        onPointerMove={handlePointerMove}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        aria-label={lang === 'zh' ? '启封灵契，进入年度画卷' : 'Unseal annual cultivation scroll'}
        className="group absolute inset-0 flex cursor-pointer items-center justify-center rounded-full bg-transparent focus:outline-none focus-visible:ring-1 focus-visible:ring-[#9C7838]/60"
      >
        <span
          className={`tg-serif transition-all duration-300 ${
            lang === 'zh'
              ? 'pl-[0.22em] text-[25px] font-medium tracking-[0.22em] sm:text-[27px]'
              : 'pl-[0.34em] text-[12.5px] font-medium tracking-[0.34em] uppercase sm:text-[13.5px]'
          }`}
          style={{
            color: hovered ? goldAccent : inkPrimary,
            transform: bursting
              ? 'scale(1.12)'
              : hovered
                ? 'scale(1.05)'
                : 'scale(1)',
            opacity: bursting ? 0.25 : 1,
            textShadow: !isDay
              ? '0 0 24px rgba(226, 195, 130, 0.32)'
              : '0 1px 12px rgba(245, 242, 235, 0.72)',
          }}
        >
          {lang === 'zh' ? '启封' : 'UNSEAL'}
        </span>
      </button>
    </div>
  );
}
