import { useEffect, useRef } from 'react';

export interface TribulationShieldCanvasProps {
  cacheHitRate: number; // 0..1
  isDay: boolean;
  hasSavings: boolean;
}

interface BoltPoint {
  x: number;
  y: number;
}

interface LightningBolt {
  points: BoltPoint[];
  branches: BoltPoint[][];
  age: number;
  life: number;
  impactAngle: number;
  blocked: boolean;
  width: number;
}

interface SpiritMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  kind: 'gold' | 'jade' | 'ink';
}

interface AmbientMote {
  phase: number;
  side: -1 | 1;
  offsetR: number;
  speed: number;
  size: number;
  kind: 'gold' | 'jade';
}

interface ShieldRipple {
  angle: number;
  age: number;
  life: number;
}

interface LeakDrop {
  x: number;
  y: number;
  vy: number;
  age: number;
  life: number;
}

function createAmbientMotes(): AmbientMote[] {
  const list: AmbientMote[] = [];
  for (let i = 0; i < 18; i++) {
    list.push({
      phase: (i / 18) + (i % 5) * 0.03,
      side: i % 2 === 0 ? 1 : -1,
      offsetR: 6 + (i % 6) * 5.5,
      speed: 0.14 + (i % 4) * 0.045,
      size: 1.0 + (i % 3) * 0.45,
      kind: i % 3 === 0 ? 'jade' : 'gold',
    });
  }
  return list;
}

/**
 * Draws a tapered, edge-faded arc stroke by subdividing into smooth overlapping segments
 * whose opacity fades gracefully to 0 at both ends (guaranteeing zero abrupt/clipped tips).
 */
function strokeFadedArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  startA: number,
  endA: number,
  rgb: string,
  peakAlpha: number,
  lineWidth: number,
  steps = 28,
) {
  const span = endA - startA;
  if (span <= 0.01) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = lineWidth;
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const tMid = (t0 + t1) * 0.5;
    // Smooth sin^0.75 taper to 0 at both canopy tips
    const fade = Math.pow(Math.sin(tMid * Math.PI), 0.78);
    const alpha = peakAlpha * fade;
    if (alpha <= 0.004) continue;
    ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startA + span * t0, startA + span * t1 + 0.008);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Act 2 — 【渡劫 · 聚宝青玉护阵】 Interactive Tribulation Lightning vs. Cache Shield Array.
 * Real-time 60fps Canvas2D visualizing Prompt Caching as a graceful sweeping Celadon-Jade &
 * Antique-Gold Daoist protective canopy deflecting slender calligraphic Song-ink / cinnabar
 * tribulation bolts across open sky into cascading golden spirit motes — zero edge seams.
 */
export function TribulationShieldCanvas({
  cacheHitRate,
  isDay,
  hasSavings,
}: TribulationShieldCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const propsRef = useRef({
    hitRate: Math.max(0, Math.min(1, Number.isFinite(cacheHitRate) ? cacheHitRate : 0)),
    isDay,
    hasSavings,
  });

  propsRef.current = {
    hitRate: Math.max(0, Math.min(1, Number.isFinite(cacheHitRate) ? cacheHitRate : 0)),
    isDay,
    hasSavings,
  };

  const pointerRef = useRef({
    active: false,
    normX: 0, // -1..1 horizontal offset
    pulseQueued: false,
    pulseTargetAngle: -Math.PI / 2,
    rippleQueued: false,
    rippleAngle: -Math.PI / 2,
    lastHoverRippleTs: 0,
  });
  const redrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    redrawRef.current?.();
  }, [cacheHitRate, isDay, hasSavings]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 620;
    let height = 260;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(260, Math.round(rect.width));
      height = Math.max(210, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(container);

    const bolts: LightningBolt[] = [];
    const motes: SpiritMote[] = [];
    const ripples: ShieldRipple[] = [];
    const leaks: LeakDrop[] = [];
    const ambientMotes = createAmbientMotes();

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let spawnCooldown = 0.22;
    let tilt = 0;

    // Clamping-proof Daoist canopy geometry:
    // - Canopy apex sits cleanly around y = 0.49 * height (~127px on 260px), leaving ~100px open sky
    // - Canopy endpoints mathematically stay >= 26px above bottom edge & >= 22px inside left/right edges
    const getGeometry = () => {
      const { hitRate, hasSavings: savings } = propsRef.current;
      const cx = width * 0.5;
      const apexY = height * 0.49;
      const domeRadius = Math.min(width * 0.43, height * 0.88);
      const domeCy = apexY + domeRadius;

      const bottomMargin = 26;
      const maxDrop = Math.max(24, height - bottomMargin - apexY);
      const cosLimit = Math.max(0.28, 1 - maxDrop / (domeRadius + 16));
      const maxVerticalDelta = Math.acos(Math.min(0.98, cosLimit));

      const sideMargin = 22;
      const sinLimit = Math.min(0.95, Math.max(0.35, (width * 0.5 - sideMargin) / (domeRadius + 16)));
      const maxHorizontalDelta = Math.asin(sinLimit);

      // Strictly <= 0.76 * PI/2 (~68 deg per side) minus tilt allowance (0.14 rad)
      const safeCap = Math.min(0.76 * (Math.PI * 0.5), maxVerticalDelta, maxHorizontalDelta) - 0.14;
      const maxHalfSweep = Math.max(0.34, safeCap);
      const effectiveRate = savings ? Math.max(0.22, hitRate) : Math.max(0.16, hitRate * 0.78);
      const halfSweep = maxHalfSweep * (0.44 + 0.56 * effectiveRate);

      return { cx, apexY, domeCy, domeRadius, halfSweep, maxHalfSweep };
    };

    const spawnBolt = (forcedAngle?: number) => {
      const { hitRate } = propsRef.current;
      const { cx, domeCy, domeRadius, halfSweep } = getGeometry();
      const centerAngle = -Math.PI / 2 + tilt;
      const spread = halfSweep * 0.72;

      const impactAngle =
        forcedAngle !== undefined
          ? Math.max(centerAngle - halfSweep * 0.85, Math.min(centerAngle + halfSweep * 0.85, forcedAngle))
          : centerAngle + (Math.random() - 0.5) * 2 * spread;

      const blocked = Math.random() <= Math.max(0.08, hitRate);
      // Originate cleanly inside the floating upper cloud mist (well below y = 0!)
      const startX = cx + (Math.random() - 0.5) * Math.min(130, width * 0.24);
      const startY = 20 + Math.random() * 14;

      const hitX = cx + Math.cos(impactAngle) * domeRadius;
      const hitY = domeCy + Math.sin(impactAngle) * domeRadius;
      const endX = blocked ? hitX : cx + (hitX - cx) * 0.42;
      const endY = blocked ? hitY : height - 18;

      // Slender calligraphic lightning trajectory across ~100-115px of open sky
      const segments = 10;
      const pts: BoltPoint[] = [];
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const bx = startX + (endX - startX) * t;
        const by = startY + (endY - startY) * t;
        const jitterAmp = Math.sin(t * Math.PI) * 19;
        pts.push({
          x: i === 0 || i === segments ? bx : bx + (Math.random() - 0.5) * jitterAmp,
          y: by,
        });
      }

      // 1-2 delicate calligraphic side branches forking cleanly left/right
      const branches: BoltPoint[][] = [];
      const branchCount = Math.random() < 0.7 ? 2 : 1;
      const firstDir = Math.random() < 0.5 ? -1 : 1;
      for (let b = 0; b < branchCount; b++) {
        const bIdx = 2 + Math.floor(Math.random() * 5);
        const origin = pts[bIdx];
        const dir = b === 0 ? firstDir : -firstDir;
        const dx1 = dir * (10 + Math.random() * 14);
        const dy1 = 13 + Math.random() * 11;
        const dx2 = dx1 + dir * (9 + Math.random() * 13);
        const dy2 = dy1 + 12 + Math.random() * 10;
        if (origin.y + dy2 < hitY - 4) {
          branches.push([
            origin,
            { x: origin.x + dx1, y: origin.y + dy1 },
            { x: origin.x + dx2, y: origin.y + dy2 },
          ]);
        }
      }

      bolts.push({
        points: pts,
        branches,
        age: 0,
        life: 0.48 + Math.random() * 0.2,
        impactAngle,
        blocked,
        width: 1.05 + Math.random() * 0.45,
      });

      if (blocked) {
        ripples.push({ angle: impactAngle, age: 0, life: 0.72 });

        // Cascade golden spirit motes & celadon sparks outward along the canopy tangent
        const tx = -Math.sin(impactAngle);
        const ty = Math.cos(impactAngle);
        const moteCount = Math.round(11 + hitRate * 7);
        for (let m = 0; m < moteCount; m++) {
          const side = m % 2 === 0 ? 1 : -1;
          const speed = 44 + Math.random() * 82;
          const lift = -18 - Math.random() * 34;
          motes.push({
            x: hitX + (Math.random() - 0.5) * 6,
            y: hitY + (Math.random() - 0.5) * 4,
            vx: tx * side * speed + (Math.random() - 0.5) * 24,
            vy: ty * side * speed * 0.32 + lift,
            age: 0,
            life: 0.85 + Math.random() * 0.7,
            size: 1.15 + Math.random() * 1.55,
            kind: m % 3 === 0 ? 'jade' : m % 6 === 0 ? 'ink' : 'gold',
          });
        }
      } else {
        leaks.push({
          x: hitX,
          y: hitY + 5,
          vy: 42 + Math.random() * 24,
          age: 0,
          life: 0.52,
        });
      }
    };

    const drawFrame = (dt: number) => {
      elapsed += dt;
      const { hitRate, isDay: day } = propsRef.current;
      const { cx, apexY, domeCy, domeRadius, halfSweep } = getGeometry();

      const inkRgb = day ? '34, 33, 30' : '244, 240, 228';
      const jadeRgb = day ? '61, 106, 90' : '157, 194, 176';
      const goldRgb = day ? '156, 120, 56' : '226, 195, 130';
      const cinnabarRgb = day ? '176, 42, 38' : '242, 95, 86';

      // Smooth pointer shield tilt (kept safely within +/- 0.14 rad)
      const targetTilt = pointerRef.current.active ? pointerRef.current.normX * 0.135 : 0;
      tilt += (targetTilt - tilt) * Math.min(1, dt * 6.5);

      if (!reducedMotion) {
        if (pointerRef.current.rippleQueued) {
          pointerRef.current.rippleQueued = false;
          ripples.push({
            angle: pointerRef.current.rippleAngle,
            age: 0,
            life: 0.65,
          });
        }
        spawnCooldown -= dt;
        if (pointerRef.current.pulseQueued) {
          pointerRef.current.pulseQueued = false;
          spawnBolt(pointerRef.current.pulseTargetAngle);
          spawnCooldown = Math.max(spawnCooldown, 0.18);
        } else if (spawnCooldown <= 0) {
          spawnBolt();
          // Keep 2-3 graceful bolts cycling across the sky
          spawnCooldown = 0.21 + Math.random() * 0.18;
        }
      }

      ctx.clearRect(0, 0, width, height);

      // 1. 100%-interior soft radial ink-cloud veil (strictly inside y in [6..62], zero top seam!)
      ctx.save();
      const veilCy = 34;
      const veilRx = Math.min(138, width * 0.25);
      const veilRy = 26;
      ctx.translate(cx, veilCy);
      ctx.scale(veilRx / veilRy, 1);
      const cloudGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, veilRy);
      cloudGrad.addColorStop(0, `rgba(${inkRgb}, ${day ? 0.065 : 0.095})`);
      cloudGrad.addColorStop(0.55, `rgba(${inkRgb}, ${day ? 0.025 : 0.04})`);
      cloudGrad.addColorStop(1, `rgba(${inkRgb}, 0)`);
      ctx.fillStyle = cloudGrad;
      ctx.beginPath();
      ctx.arc(0, 0, veilRy, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2. Sweeping Celadon-Jade & Antique-Gold Daoist Protective Canopy (zero bottom clipping!)
      const centerAngle = -Math.PI / 2 + tilt;
      const startA = centerAngle - halfSweep;
      const endA = centerAngle + halfSweep;

      // Soft feathered jade canopy aura (fades cleanly to alpha=0 at both tips!)
      strokeFadedArc(
        ctx,
        cx,
        domeCy,
        domeRadius,
        startA,
        endA,
        jadeRgb,
        day ? 0.12 : 0.16,
        16,
        24,
      );
      strokeFadedArc(
        ctx,
        cx,
        domeCy,
        domeRadius + 4,
        startA + 0.06,
        endA - 0.06,
        goldRgb,
        day ? 0.075 : 0.11,
        7,
        22,
      );

      // Primary brushed Celadon-Jade & Gold shield canopy spine
      if (hitRate < 0.62) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.setLineDash([16 + hitRate * 22, 10 - hitRate * 6]);
        ctx.strokeStyle = `rgba(${jadeRgb}, ${day ? 0.62 : 0.74})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx, domeCy, domeRadius, startA + 0.05, endA - 0.05);
        ctx.stroke();
        ctx.restore();
      } else {
        strokeFadedArc(
          ctx,
          cx,
          domeCy,
          domeRadius,
          startA,
          endA,
          jadeRgb,
          day ? 0.72 : 0.84,
          2.35,
          32,
        );
        // Warm antique-gold luminous crest along upper canopy ridge
        strokeFadedArc(
          ctx,
          cx,
          domeCy,
          domeRadius - 0.8,
          centerAngle - halfSweep * 0.58,
          centerAngle + halfSweep * 0.58,
          goldRgb,
          day ? 0.66 : 0.82,
          1.45,
          22,
        );
      }

      // Two counter-drifting inner Daoist meridian array rings (strictly inside canopy bounds)
      const innerR1 = domeRadius - 10;
      const innerR2 = domeRadius - 19;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(${jadeRgb}, ${day ? 0.28 : 0.36})`;
      ctx.lineWidth = 0.9;
      ctx.setLineDash([5, 8]);
      ctx.lineDashOffset = reducedMotion ? 0 : -elapsed * 18;
      ctx.beginPath();
      ctx.arc(cx, domeCy, innerR1, startA + 0.12, endA - 0.12);
      ctx.stroke();

      ctx.strokeStyle = `rgba(${goldRgb}, ${day ? 0.22 : 0.3})`;
      ctx.lineWidth = 0.75;
      ctx.setLineDash([2, 11]);
      ctx.lineDashOffset = reducedMotion ? 0 : elapsed * 12;
      ctx.beginPath();
      ctx.arc(cx, domeCy, innerR2, startA + 0.2, endA - 0.2);
      ctx.stroke();
      ctx.restore();

      // 13 Orbiting antique-gold array spirit-pearls gliding along the protective canopy
      const pearlCount = 13;
      for (let i = 0; i < pearlCount; i++) {
        const phase = ((i / pearlCount) + (reducedMotion ? 0 : elapsed * 0.065)) % 1;
        const a = startA + 0.08 + phase * (endA - startA - 0.16);
        const edgeFade = Math.sin(phase * Math.PI);
        const nx = cx + Math.cos(a) * (domeRadius - 5);
        const ny = domeCy + Math.sin(a) * (domeRadius - 5);

        ctx.fillStyle = `rgba(${i % 3 === 0 ? jadeRgb : goldRgb}, ${(edgeFade * (day ? 0.68 : 0.84)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(nx, ny, i % 3 === 0 ? 1.2 : 1.55, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Expanding gold-jade deflection ripples sweeping along the canopy curve
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.age += dt;
        if (rp.age >= rp.life) {
          ripples.splice(i, 1);
          continue;
        }
        const p = rp.age / rp.life;
        const spreadA = 0.05 + p * 0.38;
        const rStart = Math.max(startA + 0.04, rp.angle - spreadA);
        const rEnd = Math.min(endA - 0.04, rp.angle + spreadA);
        const alpha = Math.pow(1 - p, 1.15) * (day ? 0.78 : 0.92);

        strokeFadedArc(
          ctx,
          cx,
          domeCy,
          domeRadius + p * 4.5,
          rStart,
          rEnd,
          goldRgb,
          alpha,
          Math.max(0.7, (1 - p) * 3.1),
          14,
        );
      }

      // 4. Descending calligraphic Song-ink / cinnabar tribulation lightning bolts (~100px drop!)
      if (reducedMotion) {
        const impactY = domeCy - domeRadius;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = `rgba(${cinnabarRgb}, ${day ? 0.58 : 0.74})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(cx - 8, 24);
        ctx.lineTo(cx + 9, 54);
        ctx.lineTo(cx - 7, 84);
        ctx.lineTo(cx + 5, 108);
        ctx.lineTo(cx, impactY);
        ctx.stroke();

        ctx.strokeStyle = `rgba(${cinnabarRgb}, ${day ? 0.34 : 0.45})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(cx + 9, 54);
        ctx.lineTo(cx + 26, 74);
        ctx.lineTo(cx + 35, 90);
        ctx.stroke();

        strokeFadedArc(
          ctx,
          cx,
          domeCy,
          domeRadius + 2,
          -Math.PI / 2 - 0.24,
          -Math.PI / 2 + 0.24,
          goldRgb,
          day ? 0.68 : 0.84,
          2.0,
          12,
        );

        for (let i = -4; i <= 4; i++) {
          if (i === 0) continue;
          const a = -Math.PI / 2 + i * 0.14;
          ctx.fillStyle = `rgba(${i % 2 === 0 ? jadeRgb : goldRgb}, ${day ? 0.72 : 0.86})`;
          ctx.beginPath();
          ctx.arc(
            cx + Math.cos(a) * (domeRadius + 11 + Math.abs(i) * 3),
            domeCy + Math.sin(a) * (domeRadius + 9),
            1.65,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
        ctx.restore();
      } else {
        for (let i = bolts.length - 1; i >= 0; i--) {
          const b = bolts[i];
          b.age += dt;
          if (b.age >= b.life) {
            bolts.splice(i, 1);
            continue;
          }
          const fade = Math.pow(1 - b.age / b.life, 1.25);
          const first = b.points[0];
          const last = b.points[b.points.length - 1];

          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          // Vertical fade-in gradient from top cloud veil -> vivid calligraphy at shield strike
          const haloGrad = ctx.createLinearGradient(first.x, first.y, last.x, last.y);
          haloGrad.addColorStop(0, `rgba(${cinnabarRgb}, 0)`);
          haloGrad.addColorStop(0.28, `rgba(${cinnabarRgb}, ${(fade * (day ? 0.26 : 0.38)).toFixed(3)})`);
          haloGrad.addColorStop(1, `rgba(${cinnabarRgb}, ${(fade * (day ? 0.34 : 0.48)).toFixed(3)})`);

          ctx.strokeStyle = haloGrad;
          ctx.lineWidth = b.width * 3.4;
          ctx.beginPath();
          b.points.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
          ctx.stroke();

          const coreGrad = ctx.createLinearGradient(first.x, first.y, last.x, last.y);
          coreGrad.addColorStop(0, `rgba(${day ? inkRgb : cinnabarRgb}, 0)`);
          coreGrad.addColorStop(0.22, `rgba(${day ? inkRgb : cinnabarRgb}, ${(fade * 0.85).toFixed(3)})`);
          coreGrad.addColorStop(1, `rgba(${day ? cinnabarRgb : inkRgb}, ${(fade * 0.94).toFixed(3)})`);

          ctx.strokeStyle = coreGrad;
          ctx.lineWidth = b.width;
          ctx.beginPath();
          b.points.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
          ctx.stroke();

          for (const br of b.branches) {
            ctx.strokeStyle = `rgba(${cinnabarRgb}, ${(fade * 0.56).toFixed(3)})`;
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            br.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
            ctx.stroke();
          }

          if (b.blocked) {
            ctx.fillStyle = `rgba(${goldRgb}, ${(fade * 0.95).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(last.x, last.y, 2.5 * fade + 1.0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // 5. Continuous serene ambient spirit motes drifting outward along canopy flanks
      if (!reducedMotion) {
        for (let i = 0; i < ambientMotes.length; i++) {
          const am = ambientMotes[i];
          const p = (am.phase + elapsed * am.speed) % 1;
          const a = centerAngle + am.side * (0.08 + p * (halfSweep * 0.95));
          const r = domeRadius + am.offsetR + p * 16;
          const mx = cx + Math.cos(a) * r;
          const my = domeCy + Math.sin(a) * r - p * 12;
          if (mx < 12 || mx > width - 12 || my < 12 || my > height - 14) continue;
          const fade = Math.sin(p * Math.PI) * (day ? 0.58 : 0.72);
          const rgb = am.kind === 'gold' ? goldRgb : jadeRgb;
          ctx.fillStyle = `rgba(${rgb}, ${fade.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(mx, my, am.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. Cascading deflected golden spirit motes gliding left and right
      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i];
        m.age += dt;
        if (m.age >= m.life) {
          motes.splice(i, 1);
          continue;
        }
        m.vx *= Math.pow(0.32, dt);
        m.vy = m.vy * Math.pow(0.58, dt) - 10 * dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;

        // Soft interior bounds so no mote ever clips against canvas edge
        if (m.x < 10 || m.x > width - 10 || m.y < 10 || m.y > height - 12) continue;

        const fade = Math.sin((1 - m.age / m.life) * Math.PI * 0.5);
        const rgb = m.kind === 'gold' ? goldRgb : m.kind === 'jade' ? jadeRgb : inkRgb;

        ctx.fillStyle = `rgba(${rgb}, ${(fade * (day ? 0.78 : 0.9)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size * (0.45 + fade * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }

      // 7. Whisper-thin residual uncached trickle (1 - cacheHitRate) beneath canopy
      for (let i = leaks.length - 1; i >= 0; i--) {
        const l = leaks[i];
        l.age += dt;
        if (l.age >= l.life || l.y > height - 14) {
          leaks.splice(i, 1);
          continue;
        }
        l.y += l.vy * dt;
        const fade = (1 - l.age / l.life) * 0.45;
        ctx.strokeStyle = `rgba(${inkRgb}, ${fade.toFixed(3)})`;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(l.x, l.y - 9);
        ctx.lineTo(l.x, l.y);
        ctx.stroke();
      }

      // 8. Serene breathing Daoist sanctuary core anchor nestled beneath the canopy
      const coreY = Math.min(height - 34, apexY + 46);
      const pulse = reducedMotion ? 0 : Math.sin(elapsed * 2.1) * 1.8;
      ctx.strokeStyle = `rgba(${jadeRgb}, ${day ? 0.22 : 0.28})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(cx, coreY, 11 + pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(${goldRgb}, ${day ? 0.62 : 0.76})`;
      ctx.beginPath();
      ctx.arc(cx, coreY, 2.3, 0, Math.PI * 2);
      ctx.fill();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      drawFrame(dt);
      if (!reducedMotion && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      window.cancelAnimationFrame(rafId);
      lastTs = performance.now();
      if (reducedMotion) {
        drawFrame(0);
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
        drawFrame(0);
      }
    };

    // Seed 2 staggered opening bolts + golden deflection motes so frame 1 is unmistakably alive
    if (!reducedMotion) {
      spawnBolt(-Math.PI / 2 - 0.14);
      spawnBolt(-Math.PI / 2 + 0.16);
      if (bolts[0]) bolts[0].age = 0.14;
    }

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

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const clampedX = Math.max(-1, Math.min(1, relX));
    pointerRef.current.active = true;
    pointerRef.current.normX = clampedX;

    // Trigger a gentle jade deflection ripple while sweeping pointer across canopy
    const now = performance.now();
    if (now - pointerRef.current.lastHoverRippleTs > 220) {
      pointerRef.current.lastHoverRippleTs = now;
      pointerRef.current.rippleAngle = -Math.PI / 2 + clampedX * 0.48;
      pointerRef.current.rippleQueued = true;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const clampedX = Math.max(-1, Math.min(1, relX));
    pointerRef.current.active = true;
    pointerRef.current.normX = clampedX;
    pointerRef.current.pulseTargetAngle = -Math.PI / 2 + clampedX * 0.46;
    pointerRef.current.pulseQueued = true;
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
    pointerRef.current.normX = 0;
  };

  const pct = Math.round(
    Math.max(0, Math.min(1, Number.isFinite(cacheHitRate) ? cacheHitRate : 0)) * 1000,
  ) / 10;

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerLeave={handlePointerLeave}
      role="img"
      aria-label={`Daoist cache tribulation shield deflecting ${pct}% of compute lightning`}
      className="relative mx-auto h-[235px] w-[min(640px,92vw)] cursor-crosshair select-none sm:h-[260px]"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
