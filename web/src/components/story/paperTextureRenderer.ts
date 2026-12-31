import {
  formatCultivationLabel,
  resolveCultivationStatus,
} from '@shared/core/cultivation';
import type { StoryInsightsBundle } from '@shared/core/storytelling';
import type { TokenReport } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import {
  formatPercent,
  formatTokensCompact,
  formatUsd,
  formatUsdExact,
} from '../../utils/format';
import { buildBarcodeBars } from '../share/utils';
import {
  getRealmSealChars,
  resolveDisplayYear,
  splitTokensDisplay,
} from './storyFormatters';

export type RealmAtmosphere = 'day' | 'night';

export interface PaperTextureInput {
  report: TokenReport;
  story: StoryInsightsBundle;
  lang: Lang;
  atmosphere: RealmAtmosphere;
  hideCost: boolean;
  sourceBadge: string;
  supplementNote?: string;
}

export interface FluidPaperTextures {
  frontCanvas: HTMLCanvasElement;
  backCanvas: HTMLCanvasElement;
  /** R = 24K gold-leaf / gilded foil metallic reflectance (0..255), G = paper fiber & ink micro-bump (0..255), B = subtle ink-wash mist mask */
  frontFoilCanvas: HTMLCanvasElement;
  backFoilCanvas: HTMLCanvasElement;
}

const CANVAS_W = 2048;
const CANVAS_H = 1360;

const SERIF_FONT =
  '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", "Iowan Old Style", Georgia, serif';
const MONO_FONT =
  '"SF Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
const SANS_FONT =
  '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", "Baskerville", Georgia, serif';

/** Deterministic PRNG for reproducible paper pulp, fibers, gold-leaf shards, mountains & seal erosion */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic smooth 1D hash for organic Song ink-wash mountain FBM generation */
function hash1D(n: number, seed: number): number {
  let x = Math.imul(n ^ seed, 0x27d4eb2d);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x = x ^ (x >>> 13);
  return (x >>> 0) / 4294967296;
}

function valueNoise1D(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  // Quintic smoothstep for silky organic C2-continuous hills (zero sharp polygonal spikes)
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  const a = hash1D(i, seed);
  const b = hash1D(i + 1, seed);
  return a + (b - a) * u;
}

/** Smooth multi-octave FBM noise (organic rounded mountain undulations) */
function fbm1D(x: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.54;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise1D(x * freq, seed + o * 131) * amp;
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return norm > 0 ? sum / norm : 0.5;
}

/**
 * Domain-warped Song landscape profile: blends poetic granite massifs with
 * natural craggy limestone cliff steps & micro-ridges (zero origami cones, zero rubbery domes!).
 */
function songMountainNoise(x: number, seed: number): number {
  const warp = (fbm1D(x * 1.35 + 3.7, 3, seed + 17) - 0.5) * 0.78;
  const smoothMass = fbm1D(x + warp, 4, seed);
  // Subtle natural Song rocky ridge crags (higher frequency, soft amplitude so crests look genuinely rocky)
  const cragMid = 1 - Math.abs(fbm1D(x * 2.75 + warp * 0.8, 3, seed + 97) * 2 - 1);
  const cragFine = fbm1D(x * 6.2 - warp * 0.4, 3, seed + 59);
  const sculpted = Math.pow(smoothMass, 1.12) * 0.54 + cragMid * cragMid * 0.28 + cragFine * 0.18;
  return sculpted;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Asymmetric Gaussian mountain shaping lobe (steeper sunward slope, graceful trailing shoulder) */
function asymmetricLobe(x: number, center: number, leftW: number, rightW: number): number {
  const w = x < center ? leftW : rightW;
  const d = (x - center) / w;
  return Math.exp(-d * d);
}

/** Measures string width with explicit optical character tracking */
function measureTrackedWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacing: number,
): number {
  const chars = Array.from(text);
  if (chars.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < chars.length; i++) {
    total += ctx.measureText(chars[i]).width;
    if (i < chars.length - 1) total += letterSpacing;
  }
  return total;
}

/** Draws optically tracked text (wide Songti calligraphy or quiet engraved headers) */
function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacing: number,
  align: 'left' | 'center' | 'right' = 'left',
): number {
  const chars = Array.from(text);
  const totalWidth = measureTrackedWidth(ctx, text, letterSpacing);
  let cursor =
    align === 'center' ? x - totalWidth / 2 : align === 'right' ? x - totalWidth : x;

  ctx.save();
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + letterSpacing;
  }
  ctx.restore();
  return totalWidth;
}

/**
 * Draws a single-line text fitting cleanly inside maxWidth by gently scaling font size
 * rather than inserting ugly '...' ellipsis truncation.
 */
function drawFittedSingleLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  baseFontSize: number,
  minFontSize: number,
  weight: number,
  family: string,
  align: 'left' | 'center' | 'right' = 'left',
) {
  let fontSize = baseFontSize;
  while (fontSize > minFontSize) {
    ctx.font = `${weight} ${fontSize}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    fontSize -= 1;
  }
  ctx.save();
  ctx.textAlign = align;
  ctx.font = `${weight} ${fontSize}px ${family}`;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * Stage 1: Museum-Grade Handmade Mulberry Xuan Paper Stock (宣纸底胎) + Micro-Bump G-Channel Bake.
 * Paints luminous warm alabaster / velvety obsidian-ink mulberry paper, subtle laid-screen bamboo lines (帘纹),
 * multi-scale organic pulp clouds, and 860 curved silk/bark fibers mirrored onto the Green channel
 * of foilCanvas for tactile WebGL normal mapping.
 */
function paintXuanPaperBaseAndFibers(
  ctx: CanvasRenderingContext2D,
  foilCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isDay: boolean,
  seed: number,
) {
  const rand = mulberry32(seed);

  // Initialize Foil Canvas: R=0 (matte), G=128 (neutral micro-height), B=0 (no mist), A=255
  foilCtx.save();
  foilCtx.globalCompositeOperation = 'source-over';
  foilCtx.fillStyle = 'rgb(0, 128, 0)';
  foilCtx.fillRect(0, 0, w, h);

  // 1. Rich multi-stop handmade Xuan paper base stock
  const baseGrad = ctx.createLinearGradient(0, 0, w * 0.92, h);
  if (isDay) {
    baseGrad.addColorStop(0, '#FBF8F0');
    baseGrad.addColorStop(0.42, '#F6F0E3');
    baseGrad.addColorStop(0.78, '#EFE7D6');
    baseGrad.addColorStop(1, '#E8DEC9');
  } else {
    baseGrad.addColorStop(0, '#1B1C22');
    baseGrad.addColorStop(0.45, '#121318');
    baseGrad.addColorStop(0.82, '#0D0E13');
    baseGrad.addColorStop(1, '#0A0B0F');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // 2. Gallery radial luminance (airy luminous center, delicate antique warm edge patina)
  const centerLight = ctx.createRadialGradient(
    w * 0.48,
    h * 0.34,
    w * 0.04,
    w * 0.5,
    h * 0.46,
    w * 0.66,
  );
  if (isDay) {
    centerLight.addColorStop(0, 'rgba(255, 254, 249, 0.64)');
    centerLight.addColorStop(0.55, 'rgba(250, 245, 234, 0.14)');
    centerLight.addColorStop(1, 'rgba(192, 173, 140, 0.19)');
  } else {
    centerLight.addColorStop(0, 'rgba(236, 222, 188, 0.08)');
    centerLight.addColorStop(0.52, 'rgba(26, 28, 36, 0.04)');
    centerLight.addColorStop(1, 'rgba(4, 5, 8, 0.36)');
  }
  ctx.fillStyle = centerLight;
  ctx.fillRect(0, 0, w, h);

  // Subtle top-left diagonal sunlight warmth (Day) or overhead moon veil (Night)
  if (isDay) {
    const sunWash = ctx.createLinearGradient(0, 0, w * 0.68, h * 0.58);
    sunWash.addColorStop(0, 'rgba(255, 251, 238, 0.38)');
    sunWash.addColorStop(0.55, 'rgba(255, 251, 238, 0.06)');
    sunWash.addColorStop(1, 'rgba(255, 251, 238, 0)');
    ctx.fillStyle = sunWash;
    ctx.fillRect(0, 0, w, h);
  } else {
    const moonTop = ctx.createRadialGradient(w * 0.5, h * 0.02, 10, w * 0.5, h * 0.12, w * 0.5);
    moonTop.addColorStop(0, 'rgba(246, 232, 194, 0.11)');
    moonTop.addColorStop(0.55, 'rgba(218, 206, 178, 0.03)');
    moonTop.addColorStop(1, 'rgba(12, 13, 18, 0)');
    ctx.fillStyle = moonTop;
    ctx.fillRect(0, 0, w, h);
  }

  // 3. Multi-scale organic mulberry pulp clouds (宣纸云浆厚薄肌理) -> BOTH Albedo & Foil Green
  ctx.save();
  for (let i = 0; i < 76; i++) {
    const cx = rand() * w;
    const cy = rand() * h;
    const rx = 90 + rand() * 290;
    const ry = rx * (0.45 + rand() * 0.65);
    const rot = rand() * Math.PI;
    const isLight = rand() > 0.46;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(1, ry / rx);
    const pGrad = ctx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
    if (isDay) {
      if (isLight) {
        pGrad.addColorStop(0, 'rgba(255, 253, 247, 0.19)');
        pGrad.addColorStop(1, 'rgba(255, 253, 247, 0)');
      } else {
        pGrad.addColorStop(0, 'rgba(186, 166, 134, 0.075)');
        pGrad.addColorStop(1, 'rgba(186, 166, 134, 0)');
      }
    } else {
      if (isLight) {
        pGrad.addColorStop(0, 'rgba(224, 214, 190, 0.04)');
        pGrad.addColorStop(1, 'rgba(224, 214, 190, 0)');
      } else {
        pGrad.addColorStop(0, 'rgba(4, 5, 8, 0.19)');
        pGrad.addColorStop(1, 'rgba(4, 5, 8, 0)');
      }
    }
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Matching organic pulp height undulation in Foil G channel (R=0, B=0)
    foilCtx.save();
    foilCtx.translate(cx, cy);
    foilCtx.rotate(rot);
    foilCtx.scale(1, ry / rx);
    const hGrad = foilCtx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx);
    if (isLight) {
      hGrad.addColorStop(0, 'rgba(0, 168, 0, 0.16)');
      hGrad.addColorStop(1, 'rgba(0, 168, 0, 0)');
    } else {
      hGrad.addColorStop(0, 'rgba(0, 90, 0, 0.15)');
      hGrad.addColorStop(1, 'rgba(0, 90, 0, 0)');
    }
    foilCtx.fillStyle = hGrad;
    foilCtx.beginPath();
    foilCtx.arc(0, 0, rx, 0, Math.PI * 2);
    foilCtx.fill();
    foilCtx.restore();
  }
  ctx.restore();

  // 4. Whisper-subtle horizontal bamboo-mould laid paper screen lines (手工宣纸帘纹)
  ctx.save();
  ctx.lineWidth = 1;
  foilCtx.lineWidth = 1;
  for (let y = 10; y < h; y += 11) {
    const jitter = (rand() - 0.5) * 1.4;
    const alpha = isDay ? 0.014 + rand() * 0.009 : 0.011 + rand() * 0.008;
    ctx.strokeStyle = isDay
      ? `rgba(162, 144, 114, ${alpha.toFixed(4)})`
      : `rgba(218, 208, 186, ${alpha.toFixed(4)})`;
    ctx.beginPath();
    ctx.moveTo(0, y + jitter);
    ctx.lineTo(w, y - jitter * 0.6);
    ctx.stroke();

    if (y % 22 === 10) {
      foilCtx.strokeStyle = 'rgba(0, 142, 0, 0.06)';
      foilCtx.beginPath();
      foilCtx.moveTo(0, y + jitter);
      foilCtx.lineTo(w, y - jitter * 0.6);
      foilCtx.stroke();
    }
  }
  ctx.restore();

  // 5. 860 Organic Curved Mulberry Bark & Long Silk Fibers (桑皮长纤维) + G-channel Micro-Bump
  ctx.save();
  ctx.lineCap = 'round';
  foilCtx.lineCap = 'round';

  const totalFibers = 860;
  for (let i = 0; i < totalFibers; i++) {
    const tier = i < 280 ? 0 : i < 660 ? 1 : 2;
    const x0 = rand() * w;
    const y0 = rand() * h;
    const len =
      tier === 0 ? 28 + rand() * 62 : tier === 1 ? 14 + rand() * 30 : 8 + rand() * 19;
    const ang = rand() * Math.PI * 2;
    const dx = Math.cos(ang) * len;
    const dy = Math.sin(ang) * len;
    const perpX = -Math.sin(ang);
    const perpY = Math.cos(ang);
    const curve1 = (rand() - 0.5) * len * 0.44;
    const curve2 = (rand() - 0.5) * len * 0.36;

    const cx1 = x0 + dx * 0.33 + perpX * curve1;
    const cy1 = y0 + dy * 0.33 + perpY * curve1;
    const cx2 = x0 + dx * 0.68 + perpX * curve2;
    const cy2 = y0 + dy * 0.68 + perpY * curve2;
    const x1 = x0 + dx;
    const y1 = y0 + dy;

    const lw =
      tier === 0 ? 0.72 + rand() * 0.72 : tier === 1 ? 0.58 + rand() * 0.55 : 0.48 + rand() * 0.46;

    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
    ctx.lineWidth = lw;

    if (isDay) {
      if (tier === 0) {
        ctx.strokeStyle = `rgba(154, 132, 98, ${(0.058 + rand() * 0.075).toFixed(3)})`;
      } else if (tier === 1) {
        ctx.strokeStyle = `rgba(255, 253, 246, ${(0.16 + rand() * 0.18).toFixed(3)})`;
      } else {
        ctx.strokeStyle = `rgba(122, 102, 76, ${(0.045 + rand() * 0.058).toFixed(3)})`;
      }
    } else {
      if (tier === 0) {
        ctx.strokeStyle = `rgba(224, 212, 188, ${(0.04 + rand() * 0.058).toFixed(3)})`;
      } else if (tier === 1) {
        ctx.strokeStyle = `rgba(244, 236, 214, ${(0.025 + rand() * 0.042).toFixed(3)})`;
      } else {
        ctx.strokeStyle = `rgba(168, 166, 174, ${(0.025 + rand() * 0.036).toFixed(3)})`;
      }
    }
    ctx.stroke();

    // Matching micro-bump fiber relief baked into Foil G channel
    const bumpVal = tier === 0 ? 204 : tier === 1 ? 182 : 92;
    const bumpAlpha = tier === 0 ? 0.42 : tier === 1 ? 0.3 : 0.24;
    foilCtx.beginPath();
    foilCtx.moveTo(x0, y0);
    foilCtx.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
    foilCtx.lineWidth = lw + 0.45;
    foilCtx.strokeStyle = `rgba(0, ${bumpVal}, 0, ${bumpAlpha})`;
    foilCtx.stroke();
  }

  // 6. Subtle natural mineral pulp speckles
  for (let i = 0; i < 1100; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 0.55 + rand() * 1.15;
    ctx.fillStyle = isDay
      ? `rgba(132, 114, 88, ${(0.024 + rand() * 0.042).toFixed(3)})`
      : `rgba(235, 224, 198, ${(0.015 + rand() * 0.028).toFixed(3)})`;
    ctx.fillRect(x, y, r, r);

    if (i % 3 === 0) {
      foilCtx.fillStyle = i % 6 === 0 ? 'rgba(0, 170, 0, 0.25)' : 'rgba(0, 94, 0, 0.22)';
      foilCtx.fillRect(x, y, r + 0.4, r + 0.4);
    }
  }
  ctx.restore();

  // 7. Gentle outer perimeter warm paper patina (smooth all around, zero hard vertical bars!)
  ctx.save();
  const topEdge = ctx.createLinearGradient(0, 0, 0, 92);
  const botEdge = ctx.createLinearGradient(0, h - 104, 0, h);
  if (isDay) {
    topEdge.addColorStop(0, 'rgba(202, 184, 148, 0.22)');
    topEdge.addColorStop(1, 'rgba(202, 184, 148, 0)');
    botEdge.addColorStop(0, 'rgba(196, 178, 144, 0)');
    botEdge.addColorStop(1, 'rgba(196, 178, 144, 0.22)');
  } else {
    topEdge.addColorStop(0, 'rgba(228, 210, 168, 0.065)');
    topEdge.addColorStop(1, 'rgba(228, 210, 168, 0)');
    botEdge.addColorStop(0, 'rgba(218, 202, 168, 0)');
    botEdge.addColorStop(1, 'rgba(218, 202, 168, 0.06)');
  }
  ctx.fillStyle = topEdge;
  ctx.fillRect(0, 0, w, 92);
  ctx.fillStyle = botEdge;
  ctx.fillRect(0, h - 104, w, 104);
  ctx.restore();

  foilCtx.restore();
}

/**
 * Paints a soft, painterly Song-dynasty ink-wash pine canopy silhouette perched along a mountain crest.
 * Uses feathered layered horizontal ink-wash clouds rather than sharp digital lines — matching
 * the delicate atmospheric ridge pines in `final-a-celadon-mist.png`.
 */
function paintSongInkPine(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  lean: number,
  isDay: boolean,
  alpha: number,
  rand: () => number,
) {
  ctx.save();
  ctx.translate(x, y);

  const height = 10 * scale;
  const topX = lean * height * 0.32;
  const topY = -height;

  // Soft ink bleed into Xuan paper fibers
  ctx.shadowColor = isDay
    ? `rgba(88, 110, 102, ${(alpha * 0.45).toFixed(3)})`
    : `rgba(188, 184, 176, ${(alpha * 0.22).toFixed(3)})`;
  ctx.shadowBlur = 2.4;

  // Delicate muted trunk blending harmoniously with mountain ink
  ctx.strokeStyle = isDay
    ? `rgba(78, 98, 90, ${(alpha * 0.72).toFixed(3)})`
    : `rgba(28, 32, 40, ${(alpha * 0.85).toFixed(3)})`;
  ctx.lineWidth = Math.max(0.9, 1.3 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 2.5);
  ctx.quadraticCurveTo(topX * 0.4, topY * 0.5, topX, topY * 0.86);
  ctx.stroke();

  // Layered feathered horizontal umbrella bough tufts (Mi-style wet ink wash)
  const boughs = scale >= 0.9 ? 3 : 2;
  for (let b = 0; b < boughs; b++) {
    const frac = 0.46 + (b / Math.max(1, boughs - 1)) * 0.52;
    const bx = topX * frac + (rand() - 0.5) * 3.0;
    const by = topY * frac;
    const span = (9.5 - b * 2.4) * scale * (0.82 + rand() * 0.35);
    const thick = (2.7 - b * 0.42) * scale;

    ctx.fillStyle = isDay
      ? `rgba(84, 106, 98, ${(alpha * (0.68 - b * 0.08)).toFixed(3)})`
      : `rgba(26, 30, 38, ${(alpha * (0.82 - b * 0.08)).toFixed(3)})`;

    // Multi-dab organic horizontal needle canopy
    for (let d = -1; d <= 1; d++) {
      const dx = d * span * 0.42 + (rand() - 0.5) * 1.8;
      const dy = Math.abs(d) * 0.9 + (rand() - 0.5) * 1.1;
      ctx.beginPath();
      ctx.ellipse(
        bx + dx,
        by + dy,
        span * (d === 0 ? 0.56 : 0.44),
        thick * (d === 0 ? 1.0 : 0.82),
        lean * 0.14 + (rand() - 0.5) * 0.12,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  ctx.restore();
}

/** Paints billowing organic watercolor cloud-mist veils weaving softly between mountain layers */
function paintFeatheredMistVeil(
  ctx: CanvasRenderingContext2D,
  foilCtx: CanvasRenderingContext2D,
  w: number,
  baseY: number,
  bandHeight: number,
  isDay: boolean,
  intensity: number,
  seed: number,
) {
  const rand = mulberry32(seed);
  ctx.save();
  foilCtx.save();
  foilCtx.globalCompositeOperation = 'lighter';

  const puffCount = 28;
  for (let i = 0; i < puffCount; i++) {
    const t = i / (puffCount - 1);
    const cx = t * w + (rand() - 0.5) * 150;
    const cy = baseY + (rand() - 0.5) * bandHeight * 0.65;
    const rx = 160 + rand() * 290;
    const ry = 38 + rand() * (bandHeight * 0.54);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const mGrad = ctx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
    if (isDay) {
      mGrad.addColorStop(0, `rgba(248, 244, 234, ${(0.64 * intensity).toFixed(3)})`);
      mGrad.addColorStop(0.55, `rgba(245, 240, 228, ${(0.28 * intensity).toFixed(3)})`);
      mGrad.addColorStop(1, 'rgba(244, 239, 228, 0)');
    } else {
      // Billowing pale moonlit silver-mist clouds rising softly at the foot of dark ink mountains
      mGrad.addColorStop(0, `rgba(212, 212, 218, ${(0.24 * intensity).toFixed(3)})`);
      mGrad.addColorStop(0.52, `rgba(128, 134, 148, ${(0.115 * intensity).toFixed(3)})`);
      mGrad.addColorStop(1, 'rgba(14, 15, 20, 0)');
    }
    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Soft mist density baked into Foil B channel
    foilCtx.save();
    foilCtx.translate(cx, cy);
    foilCtx.scale(1, ry / rx);
    const bGrad = foilCtx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
    bGrad.addColorStop(0, `rgba(0, 0, 255, ${(0.16 * intensity).toFixed(3)})`);
    bGrad.addColorStop(1, 'rgba(0, 0, 255, 0)');
    foilCtx.fillStyle = bGrad;
    foilCtx.beginPath();
    foilCtx.arc(0, 0, rx, 0, Math.PI * 2);
    foilCtx.fill();
    foilCtx.restore();
  }

  foilCtx.restore();
  ctx.restore();
}

interface SongMountainLayer {
  seed: number;
  baseY: number;
  peaks: Array<{ center: number; leftW: number; rightW: number; height: number }>;
  noiseFreq: number;
  topDay: string;
  midDay: string;
  topNight: string;
  midNight: string;
  innerWashDay: string;
  innerWashNight: string;
  moonGlowNight: string;
  dabColorDay: string;
  dabColorNight: string;
  bleedBlur: number;
  hasPines: boolean;
  pineScale: number;
  foilBlueAlpha: number;
}

/**
 * Stage 2: Authentic Song-Dynasty Wet-on-Wet Ink-Wash Mountain Painting (宋代泼墨青绿山水).
 * Uses domain-warped organic multi-octave FBM massifs (ZERO geometric triangles or wireframes!),
 * soft wet-ink bleed feathering, layered internal misty sub-ridges & Mi-Fu ink-wash foliage dabs (米点皴),
 * billowing mist veils between layers, and hazy painterly Song pines perched on the ridge shoulders —
 * faithfully capturing the delicate museum brushwork of `final-a-celadon-mist.png` and `final-b-moonlit-ink.png`.
 */
function paintSongInkMountains(
  ctx: CanvasRenderingContext2D,
  foilCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isDay: boolean,
  variant: 'front' | 'back',
  seed: number,
) {
  const isFront = variant === 'front';
  const hScale = isFront ? 1.0 : 0.58;
  const opScale = isFront ? 1.0 : 0.54;

  const layers: SongMountainLayer[] = [
    // Layer 1: Far atmospheric misty range sweeping continuously from left across bottom-center into right peaks
    {
      seed: seed + 101,
      baseY: h * (isFront ? 0.968 : 0.99),
      peaks: [
        { center: 0.13, leftW: 0.15, rightW: 0.2, height: 240 * hScale },
        { center: 0.34, leftW: 0.15, rightW: 0.17, height: 150 * hScale },
        { center: 0.56, leftW: 0.16, rightW: 0.16, height: 158 * hScale },
        { center: 0.74, leftW: 0.16, rightW: 0.13, height: 240 * hScale },
        { center: 0.87, leftW: 0.15, rightW: 0.17, height: 358 * hScale },
      ],
      noiseFreq: 3.8,
      topDay: `rgba(130, 150, 142, ${(0.28 * opScale).toFixed(3)})`,
      midDay: `rgba(164, 179, 172, ${(0.12 * opScale).toFixed(3)})`,
      topNight: `rgba(132, 138, 150, ${(0.34 * opScale).toFixed(3)})`,
      midNight: `rgba(74, 80, 92, ${(0.14 * opScale).toFixed(3)})`,
      innerWashDay: `rgba(104, 126, 118, ${(0.13 * opScale).toFixed(3)})`,
      innerWashNight: `rgba(40, 44, 54, ${(0.28 * opScale).toFixed(3)})`,
      moonGlowNight: `rgba(232, 228, 214, ${(0.22 * opScale).toFixed(3)})`,
      dabColorDay: `rgba(96, 118, 110, ${(0.13 * opScale).toFixed(3)})`,
      dabColorNight: `rgba(48, 52, 62, ${(0.26 * opScale).toFixed(3)})`,
      bleedBlur: 8,
      hasPines: false,
      pineScale: 0.7,
      foilBlueAlpha: 0.24 * opScale,
    },
    // Layer 2: Hero Song ink-wash peaks with wet-on-wet inner sub-ridges, Mi-dots & delicate pines
    {
      seed: seed + 313,
      baseY: h * (isFront ? 0.992 : 1.0),
      peaks: [
        { center: isDay ? 0.11 : 0.14, leftW: 0.12, rightW: 0.17, height: (isDay ? 228 : 302) * hScale },
        { center: 0.3, leftW: 0.13, rightW: 0.14, height: (isDay ? 132 : 128) * hScale },
        { center: 0.65, leftW: 0.12, rightW: 0.12, height: (isDay ? 182 : 178) * hScale },
        { center: 0.79, leftW: 0.13, rightW: 0.14, height: (isDay ? 336 : 332) * hScale },
        { center: 0.93, leftW: 0.11, rightW: 0.13, height: (isDay ? 244 : 238) * hScale },
      ],
      noiseFreq: 4.9,
      topDay: `rgba(96, 118, 110, ${(0.38 * opScale).toFixed(3)})`,
      midDay: `rgba(140, 158, 150, ${(0.17 * opScale).toFixed(3)})`,
      topNight: `rgba(68, 73, 86, ${(0.78 * opScale).toFixed(3)})`,
      midNight: `rgba(34, 38, 48, ${(0.42 * opScale).toFixed(3)})`,
      innerWashDay: `rgba(74, 96, 88, ${(0.19 * opScale).toFixed(3)})`,
      innerWashNight: `rgba(14, 17, 24, ${(0.32 * opScale).toFixed(3)})`,
      moonGlowNight: `rgba(244, 238, 222, ${(0.36 * opScale).toFixed(3)})`,
      dabColorDay: `rgba(68, 90, 82, ${(0.2 * opScale).toFixed(3)})`,
      dabColorNight: `rgba(16, 19, 26, ${(0.4 * opScale).toFixed(3)})`,
      bleedBlur: 4.5,
      hasPines: isFront,
      pineScale: 1.0,
      foilBlueAlpha: 0.36 * opScale,
    },
    // Layer 3: Continuous misty near foothills sweeping gracefully across the lower hem
    {
      seed: seed + 619,
      baseY: h * 1.015,
      peaks: [
        { center: 0.05, leftW: 0.09, rightW: 0.13, height: 158 * hScale },
        { center: 0.24, leftW: 0.14, rightW: 0.16, height: 142 * hScale },
        { center: 0.48, leftW: 0.17, rightW: 0.18, height: (isDay ? 118 : 112) * hScale },
        { center: 0.72, leftW: 0.14, rightW: 0.13, height: 154 * hScale },
        { center: 0.88, leftW: 0.13, rightW: 0.15, height: 204 * hScale },
      ],
      noiseFreq: 5.4,
      topDay: `rgba(84, 106, 98, ${(0.29 * opScale).toFixed(3)})`,
      midDay: `rgba(134, 151, 144, ${(0.11 * opScale).toFixed(3)})`,
      topNight: `rgba(58, 63, 75, ${(0.64 * opScale).toFixed(3)})`,
      midNight: `rgba(26, 30, 38, ${(0.26 * opScale).toFixed(3)})`,
      innerWashDay: `rgba(66, 86, 78, ${(0.16 * opScale).toFixed(3)})`,
      innerWashNight: `rgba(12, 14, 20, ${(0.34 * opScale).toFixed(3)})`,
      moonGlowNight: `rgba(238, 232, 216, ${(0.28 * opScale).toFixed(3)})`,
      dabColorDay: `rgba(66, 86, 78, ${(0.17 * opScale).toFixed(3)})`,
      dabColorNight: `rgba(18, 21, 28, ${(0.36 * opScale).toFixed(3)})`,
      bleedBlur: 5,
      hasPines: isFront,
      pineScale: 0.82,
      foilBlueAlpha: 0.26 * opScale,
    },
  ];

  const step = 4;
  const sampleCount = Math.floor(w / step) + 1;

  layers.forEach((cfg, layerIdx) => {
    const rand = mulberry32(cfg.seed + 77);
    const xs = new Float32Array(sampleCount);
    const ys = new Float32Array(sampleCount);
    const envs = new Float32Array(sampleCount);
    let minPeakY = h;

    for (let i = 0; i < sampleCount; i++) {
      const px = i * step;
      const u = px / w;

      // Soft poetic Song mountain composition: generous peaks on wings, luminous mist valley in center
      let envSum = 0;
      let envMax = 0;
      for (const pk of cfg.peaks) {
        const val = asymmetricLobe(u, pk.center, pk.leftW, pk.rightW) * pk.height;
        envSum += val;
        if (val > envMax) envMax = val;
      }
      // Continuous Song landscape sweep: majestic wing peaks connected by a gentle low misty valley ridge
      const dipStrength = layerIdx === 1 ? 0.64 : 0.42;
      const centerDip = 1 - dipStrength * asymmetricLobe(u, 0.47, 0.17, 0.19);
      const envelope = (envMax * 0.76 + envSum * 0.24) * centerDip;

      // Organic domain-warped FBM profile (silky rolling Song ridges + natural granite texture)
      const organic = songMountainNoise(u * cfg.noiseFreq + layerIdx * 2.1, cfg.seed);
      const elevation = envelope * (0.52 + 0.68 * organic);

      const py = Math.min(h + 12, cfg.baseY - elevation);
      xs[i] = px;
      ys[i] = py;
      envs[i] = elevation;
      if (py < minPeakY) minPeakY = py;
    }

    const traceProfile = (targetCtx: CanvasRenderingContext2D, yOffset = 0, scaleY = 1) => {
      targetCtx.beginPath();
      targetCtx.moveTo(0, h + 16);
      targetCtx.lineTo(xs[0], ys[0] * scaleY + yOffset);
      for (let i = 1; i < sampleCount; i++) {
        const py = h - (h - ys[i]) * scaleY + yOffset;
        targetCtx.lineTo(xs[i], py);
      }
      targetCtx.lineTo(w, h + 16);
      targetCtx.closePath();
    };

    // Pass A: Soft wet-ink bleed edge (authentic water-diluted ink diffusing softly into Xuan fibers)
    ctx.save();
    ctx.shadowColor = isDay ? cfg.topDay : cfg.moonGlowNight;
    ctx.shadowBlur = cfg.bleedBlur;
    ctx.shadowOffsetY = isDay ? 1 : -1.5;
    traceProfile(ctx);
    const baseWash = ctx.createLinearGradient(0, minPeakY, 0, h);
    if (isDay) {
      baseWash.addColorStop(0, cfg.topDay);
      baseWash.addColorStop(0.56, cfg.midDay);
      baseWash.addColorStop(0.88, 'rgba(238, 232, 218, 0.03)');
      baseWash.addColorStop(1, 'rgba(235, 228, 213, 0)');
    } else {
      baseWash.addColorStop(0, cfg.topNight);
      baseWash.addColorStop(0.54, cfg.midNight);
      baseWash.addColorStop(0.88, 'rgba(18, 20, 26, 0.14)');
      baseWash.addColorStop(1, 'rgba(11, 12, 16, 0.03)');
    }
    ctx.fillStyle = baseWash;
    ctx.fill();
    ctx.restore();

    // Pass B: Internal wet-on-wet sub-ridges & soft Mi-Fu ink-wash foliage/rock dabs (米点皴)
    ctx.save();
    traceProfile(ctx);
    ctx.clip();

    // 2 gentle internal misty sub-ridge washes cascading inside the massif (creates real 3D painterly depth!)
    for (let sub = 0; sub < 2; sub++) {
      const subShiftX = (sub === 0 ? 18 : -16) * (layerIdx % 2 === 0 ? 1 : -1);
      const subDrop = (36 + sub * 44) * hScale;
      ctx.save();
      ctx.shadowColor = isDay ? cfg.innerWashDay : cfg.innerWashNight;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(0, h + 16);
      for (let i = 0; i < sampleCount; i++) {
        const u = xs[i] / w;
        const subRipple = (fbm1D(u * (cfg.noiseFreq * 1.45) + sub * 3.1, 3, cfg.seed + 221 + sub * 47) - 0.5) * 44 * hScale;
        const sy = ys[i] + subDrop + subRipple;
        ctx.lineTo(xs[i] + subShiftX, sy);
      }
      ctx.lineTo(w, h + 16);
      ctx.closePath();

      const subGrad = ctx.createLinearGradient(0, minPeakY + subDrop, 0, h);
      subGrad.addColorStop(0, isDay ? cfg.innerWashDay : cfg.innerWashNight);
      subGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = subGrad;
      ctx.fill();
      ctx.restore();
    }

    // Whisper-delicate moonlit silver rim grazing the upper rocky cliff edge in Night (zero thick halo band!)
    if (!isDay) {
      ctx.save();
      ctx.shadowColor = cfg.moonGlowNight;
      ctx.shadowBlur = 6;
      ctx.strokeStyle = cfg.moonGlowNight;
      ctx.lineWidth = layerIdx === 1 ? 2.15 : 1.35;
      ctx.lineCap = 'round';
      for (let i = 2; i < sampleCount - 2; i += 2) {
        const fade = smoothstep(42 * hScale, 128 * hScale, envs[i]);
        if (fade < 0.05) continue;
        const slope = (ys[i + 2] - ys[i - 2]) / (step * 4);
        const moonCatch = smoothstep(-0.7, 0.45, -slope * 0.42 + 0.55);
        ctx.globalAlpha = fade * moonCatch * 0.58;
        ctx.beginPath();
        ctx.moveTo(xs[i - 2], ys[i - 2] + 0.5);
        ctx.lineTo(xs[i], ys[i] + 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Delicate Mi-Fu wet ink-wash brush dabs (米点皴 / 苔点) along upper ridge textures & mossy hollows
    ctx.save();
    ctx.shadowColor = isDay ? cfg.dabColorDay : cfg.dabColorNight;
    ctx.shadowBlur = 4;
    ctx.fillStyle = isDay ? cfg.dabColorDay : cfg.dabColorNight;
    for (let i = 6; i < sampleCount - 6; i += 3) {
      const elev = envs[i];
      if (elev < 55 * hScale) continue;
      if (rand() > 0.52) continue;

      const depthDown = rand() * Math.min(elev * 0.55, 110 * hScale);
      const dx = xs[i] + (rand() - 0.5) * 14;
      const dy = ys[i] + 6 + depthDown;
      const rx = 5 + rand() * 14;
      const ry = 2 + rand() * 5;
      const slopeAng = Math.atan2(ys[i + 3] - ys[i - 3], step * 6) * 0.45;
      ctx.globalAlpha = (1 - depthDown / Math.max(1, elev * 0.72)) * (0.35 + rand() * 0.45);
      ctx.beginPath();
      ctx.ellipse(dx, dy, rx, ry, slopeAng + (rand() - 0.5) * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Whisper-soft mid-mountain horizontal mist ribbon (山腰云带) inside the peak
    const midBandY = minPeakY + (h - minPeakY) * 0.56;
    const ribbonGrad = ctx.createLinearGradient(0, midBandY - 46 * hScale, 0, midBandY + 52 * hScale);
    if (isDay) {
      ribbonGrad.addColorStop(0, 'rgba(247, 243, 233, 0)');
      ribbonGrad.addColorStop(0.5, `rgba(247, 243, 233, ${(0.34 * opScale).toFixed(3)})`);
      ribbonGrad.addColorStop(1, 'rgba(247, 243, 233, 0)');
    } else {
      ribbonGrad.addColorStop(0, 'rgba(186, 184, 180, 0)');
      ribbonGrad.addColorStop(0.5, `rgba(176, 176, 182, ${(0.1 * opScale).toFixed(3)})`);
      ribbonGrad.addColorStop(1, 'rgba(186, 184, 180, 0)');
    }
    ctx.fillStyle = ribbonGrad;
    ctx.fillRect(0, midBandY - 46 * hScale, w, 98 * hScale);

    ctx.restore();

    // Pass C: Soft atmospheric Song brushstroke pine groves perched delicately along shoulder ridges
    if (cfg.hasPines) {
      for (let i = 14; i < sampleCount - 14; i += 6) {
        const u = xs[i] / w;
        if (u > 0.29 && u < 0.66) continue; // Keep central valley completely open & tranquil
        if (envs[i] < 92 * hScale) continue;

        const slope = Math.abs(ys[i + 3] - ys[i - 3]) / (step * 6);
        if (slope < 0.72 && rand() < 0.36) {
          const clusterSize = 2 + (rand() < 0.42 ? 1 : 0);
          for (let c = 0; c < clusterSize; c++) {
            const ci = Math.min(sampleCount - 2, Math.max(1, i + (c - 1) * 3));
            const px = xs[ci] + (rand() - 0.5) * 8;
            const py = ys[ci] + 2;
            const pScale = (0.72 + rand() * 0.55) * cfg.pineScale;
            const lean = (rand() - 0.5) * 0.7;
            paintSongInkPine(
              ctx,
              px,
              py,
              pScale,
              lean,
              isDay,
              (0.42 + rand() * 0.22) * opScale,
              rand,
            );
          }
          i += 7;
        }
      }
    }

    // Pass D: Bake organic ink-wash mountain mask into Foil B channel
    foilCtx.save();
    foilCtx.globalCompositeOperation = 'lighter';
    traceProfile(foilCtx);
    const bGrad = foilCtx.createLinearGradient(0, minPeakY, 0, h);
    bGrad.addColorStop(0, `rgba(0, 0, 255, ${cfg.foilBlueAlpha.toFixed(3)})`);
    bGrad.addColorStop(0.72, `rgba(0, 0, 255, ${(cfg.foilBlueAlpha * 0.42).toFixed(3)})`);
    bGrad.addColorStop(1, 'rgba(0, 0, 255, 0)');
    foilCtx.fillStyle = bGrad;
    foilCtx.fill();
    foilCtx.restore();

    // Pass E: Weave soft cloud-mist sea between layers 1->2 and 2->3
    if (layerIdx === 0) {
      paintFeatheredMistVeil(
        ctx,
        foilCtx,
        w,
        h * (isFront ? 0.905 : 0.945),
        145 * hScale,
        isDay,
        0.88 * opScale,
        seed + 901,
      );
    } else if (layerIdx === 1) {
      paintFeatheredMistVeil(
        ctx,
        foilCtx,
        w,
        h * (isFront ? 0.955 : 0.972),
        130 * hScale,
        isDay,
        0.95 * opScale,
        seed + 947,
      );
    }
  });

  // Final delicate whisper mist along the very bottom hem so mountain bases melt effortlessly into paper
  const hemMist = ctx.createLinearGradient(0, h - 128 * hScale, 0, h);
  if (isDay) {
    hemMist.addColorStop(0, 'rgba(244, 239, 228, 0)');
    hemMist.addColorStop(1, `rgba(241, 235, 222, ${(0.56 * opScale).toFixed(3)})`);
  } else {
    hemMist.addColorStop(0, 'rgba(202, 202, 208, 0)');
    hemMist.addColorStop(0.5, `rgba(186, 188, 198, ${(0.2 * opScale).toFixed(3)})`);
    hemMist.addColorStop(1, `rgba(18, 20, 26, ${(0.34 * opScale).toFixed(3)})`);
  }
  ctx.fillStyle = hemMist;
  ctx.fillRect(0, h - 128 * hScale, w, 128 * hScale);
}

/**
 * Stage 3: Refined Aristocratic Scattered 24K Gold-Leaf Flecks (洒金宣纸).
 * Paints ~98 delicate hand-torn gold-foil shards & dust specks embedded gently into the paper grain
 * (subtle champagne-gold on Albedo, bright R=225..255 on Foil Red channel so WebGL lighting makes
 * each gold flake genuinely sparkle and twinkle as the paper billows!).
 */
function paintGoldLeafFlecks(
  ctx: CanvasRenderingContext2D,
  foilCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isDay: boolean,
  variant: 'front' | 'back',
  seed: number,
) {
  const rand = mulberry32(seed);
  const isFront = variant === 'front';

  ctx.save();
  foilCtx.save();
  foilCtx.globalCompositeOperation = 'lighter';

  const targetCount = isFront ? 98 : 88;
  let placed = 0;
  let attempts = 0;

  while (placed < targetCount && attempts < 900) {
    attempts += 1;
    const u = rand();
    const v = rand();

    // Central reading safe zone: keep typography 100% pristine & uncluttered
    const inSafeZone = isFront
      ? u > 0.16 && u < 0.84 && v > 0.11 && v < 0.78
      : u > 0.08 && u < 0.92 && v > 0.1 && v < 0.86;

    if (inSafeZone) {
      // Allow only occasional ultra-fine whisper gold dust (~6% of attempts)
      if (rand() > 0.06) continue;
    } else {
      // Favor outer corners & gentle edge frame; keep mountain crests tasteful rather than speckled
      const distCenter = Math.hypot((u - 0.5) * 1.18, (v - 0.48) * 1.28);
      if (distCenter < 0.44 && rand() > 0.38) continue;
    }

    const cx = u * w;
    const cy = v * h;

    // Refined aristocratic torn foil shard sizing (2px–10.5px; fine gold dust mostly, few delicate shards)
    const sizeRoll = rand();
    const radius = inSafeZone
      ? 1.3 + rand() * 1.6
      : sizeRoll < 0.64
        ? 1.7 + rand() * 2.6
        : sizeRoll < 0.92
          ? 4.2 + rand() * 3.4
          : 7.4 + rand() * 3.4;

    // Irregular hand-torn gold-leaf polygon (4..7 jagged facets)
    const verts = 4 + Math.floor(rand() * 4);
    const stretch = 0.48 + rand() * 0.9;
    const rot = rand() * Math.PI * 2;
    const pts: Array<[number, number]> = [];
    for (let k = 0; k < verts; k++) {
      const a = (k / verts) * Math.PI * 2 + (rand() - 0.5) * 0.48;
      const r = radius * (0.56 + rand() * 0.56);
      const lx = Math.cos(a) * r;
      const ly = Math.sin(a) * r * stretch;
      const rx = lx * Math.cos(rot) - ly * Math.sin(rot);
      const ry = lx * Math.sin(rot) + ly * Math.cos(rot);
      pts.push([cx + rx, cy + ry]);
    }

    // Subtle aristocratic champagne-antique 24K gold Albedo (integrated into paper, never loud confetti!)
    const gGrad = ctx.createLinearGradient(
      cx - radius,
      cy - radius,
      cx + radius,
      cy + radius,
    );
    const alpha = inSafeZone
      ? isDay
        ? 0.24 + rand() * 0.18
        : 0.28 + rand() * 0.22
      : isDay
        ? 0.4 + rand() * 0.28
        : 0.44 + rand() * 0.32;

    if (isDay) {
      gGrad.addColorStop(0, `rgba(238, 217, 152, ${alpha.toFixed(3)})`);
      gGrad.addColorStop(0.5, `rgba(206, 172, 98, ${(alpha * 0.94).toFixed(3)})`);
      gGrad.addColorStop(1, `rgba(170, 136, 68, ${(alpha * 0.85).toFixed(3)})`);
    } else {
      gGrad.addColorStop(0, `rgba(248, 232, 182, ${alpha.toFixed(3)})`);
      gGrad.addColorStop(0.5, `rgba(218, 186, 114, ${(alpha * 0.92).toFixed(3)})`);
      gGrad.addColorStop(1, `rgba(166, 134, 72, ${(alpha * 0.82).toFixed(3)})`);
    }

    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
    ctx.closePath();
    ctx.fillStyle = gGrad;
    ctx.fill();

    // Bake bright 24K metallic reflectance onto Foil R channel (plus tiny foil relief in G)
    const foilIntensity = inSafeZone ? 0.65 : 0.88 + rand() * 0.12;
    foilCtx.beginPath();
    foilCtx.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) foilCtx.lineTo(pts[k][0], pts[k][1]);
    foilCtx.closePath();
    foilCtx.fillStyle = `rgba(255, 30, 0, ${foilIntensity.toFixed(3)})`;
    foilCtx.fill();

    placed += 1;
  }

  foilCtx.restore();
  ctx.restore();
}

/** Traces an organic hand-chiseled stone square perimeter with subtle irregular edge carving */
function traceCarvedStoneRect(
  ctx: CanvasRenderingContext2D,
  half: number,
  rand: () => number,
  jitterScale: number,
) {
  const segs = 12;
  const corner = half * 0.11;
  const pts: Array<[number, number]> = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = -half + corner + (2 * half - 2 * corner) * t;
    const y = -half + (rand() - 0.5) * jitterScale;
    pts.push([x, y]);
  }
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = half + (rand() - 0.5) * jitterScale;
    const y = -half + corner + (2 * half - 2 * corner) * t;
    pts.push([x, y]);
  }
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = half - corner - (2 * half - 2 * corner) * t;
    const y = half + (rand() - 0.5) * jitterScale;
    pts.push([x, y]);
  }
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = -half + (rand() - 0.5) * jitterScale;
    const y = half - corner - (2 * half - 2 * corner) * t;
    pts.push([x, y]);
  }

  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

/**
 * Ultra-Authentic Hand-Carved Mineral Cinnabar Stone Seal (朱砂篆刻残印).
 * Features irregular hand-chiseled borders, subtle cinnabar oil-bleed aura into Xuan fibers,
 * mineral paste tonal mottling, and edge-biased dry-ink voids (飞白残破) keeping glyphs razor-clear.
 */
function paintCinnabarSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  text: string,
  isDay: boolean,
  seed = 99173,
) {
  const rand = mulberry32(seed);
  const chars = Array.from(text.trim()).slice(0, 2);
  const half = size / 2;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.052);

  // 1. Whisper-soft cinnabar oil-bleed aura (八宝印泥微晕) kissing the Xuan paper fibers
  const aura = ctx.createRadialGradient(0, 0, half * 0.45, 0, 0, half * 1.52);
  if (isDay) {
    aura.addColorStop(0, 'rgba(176, 38, 32, 0.1)');
    aura.addColorStop(0.65, 'rgba(176, 38, 32, 0.03)');
    aura.addColorStop(1, 'rgba(176, 38, 32, 0)');
  } else {
    aura.addColorStop(0, 'rgba(242, 95, 86, 0.22)');
    aura.addColorStop(0.62, 'rgba(220, 56, 48, 0.07)');
    aura.addColorStop(1, 'rgba(220, 56, 48, 0)');
  }
  ctx.fillStyle = aura;
  ctx.fillRect(-half * 1.6, -half * 1.6, size * 1.6, size * 1.6);

  if (isDay) {
    // Classic mineral vermilion Yin seal (白文印) on white Xuan paper
    ctx.save();
    traceCarvedStoneRect(ctx, half, rand, size * 0.026);

    const inkGrad = ctx.createLinearGradient(-half, -half, half, half);
    inkGrad.addColorStop(0, '#BC2F28');
    inkGrad.addColorStop(0.5, '#A9231E');
    inkGrad.addColorStop(1, '#951C18');
    ctx.fillStyle = inkGrad;
    ctx.fill();
    ctx.clip();

    // Organic mineral paste mottling
    for (let i = 0; i < 14; i++) {
      const mx = (rand() - 0.5) * size;
      const my = (rand() - 0.5) * size;
      const mr = size * (0.08 + rand() * 0.15);
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(128, 22, 18, 0.14)' : 'rgba(218, 72, 60, 0.12)';
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine broken inner carved hairline frame
    ctx.strokeStyle = 'rgba(248, 243, 232, 0.34)';
    ctx.lineWidth = Math.max(1.4, size * 0.022);
    traceCarvedStoneRect(ctx, half - size * 0.068, rand, size * 0.014);
    ctx.stroke();

    // Carved ivory bone calligraphy glyphs
    ctx.fillStyle = '#FAF5EC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(size * 0.39)}px ${SERIF_FONT}`;
    if (chars.length === 1) {
      ctx.fillText(chars[0], 0, 1);
    } else {
      ctx.fillText(chars[0] ?? '修', 0, -size * 0.21);
      ctx.fillText(chars[1] ?? '真', 0, size * 0.225);
    }
    ctx.restore();

    // Hand-carved dry-paste voids biased 78% toward perimeter/corners so glyphs stay ultra-crisp
    ctx.fillStyle = 'rgba(246, 240, 228, 0.72)';
    for (let i = 0; i < 38; i++) {
      const edgeBias = rand() < 0.78;
      let px: number;
      let py: number;
      if (edgeBias) {
        const side = Math.floor(rand() * 4);
        const along = (rand() - 0.5) * size * 0.96;
        const inset = half - rand() * size * 0.08;
        px = side === 0 ? along : side === 1 ? inset : side === 2 ? along : -inset;
        py = side === 0 ? -inset : side === 1 ? along : side === 2 ? inset : along;
      } else {
        px = (rand() - 0.5) * size * 0.84;
        py = (rand() - 0.5) * size * 0.84;
      }
      const pw = 1.0 + rand() * 2.7;
      const ph = 0.8 + rand() * 2.0;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rand() * Math.PI);
      ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
      ctx.restore();
    }
  } else {
    // Luminous mineral vermilion Yang seal (朱文印) gleaming crisply on moonlit obsidian paper
    ctx.save();
    traceCarvedStoneRect(ctx, half, rand, size * 0.026);
    ctx.fillStyle = 'rgba(218, 56, 48, 0.24)';
    ctx.fill();

    const borderGrad = ctx.createLinearGradient(-half, -half, half, half);
    borderGrad.addColorStop(0, '#FF786F');
    borderGrad.addColorStop(0.5, '#F25F56');
    borderGrad.addColorStop(1, '#DC463E');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = Math.max(4.4, size * 0.072);
    ctx.lineJoin = 'round';
    ctx.stroke();

    traceCarvedStoneRect(ctx, half - size * 0.095, rand, size * 0.014);
    ctx.strokeStyle = 'rgba(242, 95, 86, 0.44)';
    ctx.lineWidth = Math.max(1.2, size * 0.018);
    ctx.stroke();

    ctx.fillStyle = '#FF766D';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(size * 0.38)}px ${SERIF_FONT}`;
    if (chars.length === 1) {
      ctx.fillText(chars[0], 0, 1);
    } else {
      ctx.fillText(chars[0] ?? '修', 0, -size * 0.21);
      ctx.fillText(chars[1] ?? '真', 0, size * 0.225);
    }
    ctx.restore();

    // Dry-ink stone notches biased along the chiseled border revealing dark obsidian beneath
    ctx.fillStyle = 'rgba(15, 16, 21, 0.8)';
    for (let i = 0; i < 34; i++) {
      const side = Math.floor(rand() * 4);
      const along = (rand() - 0.5) * size * 0.96;
      const inset = rand() < 0.8 ? half - rand() * size * 0.08 : (rand() - 0.5) * size * 0.78;
      const px = side === 0 || side === 2 ? along : side === 1 ? inset : -inset;
      const py = side === 1 || side === 3 ? along : side === 0 ? -inset : inset;
      const pw = 1.0 + rand() * 2.6;
      const ph = 0.8 + rand() * 1.9;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rand() * Math.PI);
      ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
      ctx.restore();
    }
  }

  ctx.restore();
}

/** Paints a delicate fading horizontal hairline with optional tiny 24K gold center diamond */
function paintWhisperDivider(
  ctx: CanvasRenderingContext2D,
  foilCtx: CanvasRenderingContext2D | null,
  x1: number,
  x2: number,
  y: number,
  isDay: boolean,
  withDiamond: boolean,
) {
  const grad = ctx.createLinearGradient(x1, y, x2, y);
  const midColor = isDay ? 'rgba(42, 40, 35, 0.16)' : 'rgba(244, 236, 216, 0.2)';
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(0.22, midColor);
  grad.addColorStop(0.78, midColor);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.save();
  ctx.strokeStyle = grad;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();

  if (withDiamond) {
    const cx = (x1 + x2) / 2;
    const d = 4.6;
    ctx.fillStyle = isDay ? '#A27B34' : '#E9CC89';
    ctx.beginPath();
    ctx.moveTo(cx, y - d);
    ctx.lineTo(cx + d, y);
    ctx.lineTo(cx, y + d);
    ctx.lineTo(cx - d, y);
    ctx.closePath();
    ctx.fill();

    if (foilCtx) {
      foilCtx.save();
      foilCtx.globalCompositeOperation = 'lighter';
      foilCtx.fillStyle = 'rgba(230, 18, 0, 0.92)';
      foilCtx.beginPath();
      foilCtx.moveTo(cx, y - d);
      foilCtx.lineTo(cx + d, y);
      foilCtx.lineTo(cx, y + d);
      foilCtx.lineTo(cx - d, y);
      foilCtx.closePath();
      foilCtx.fill();
      foilCtx.restore();
    }
  }
  ctx.restore();
}

/** Sanitizes optional supplement note if hideCost is strictly enabled */
function sanitizeNoteForHideCost(note: string, hideCost: boolean): string {
  if (!hideCost) return note;
  return note.replace(/\$[0-9,.]+(?:\s*[KMBTkmbt])?/g, '').replace(/\s{2,}/g, ' ').trim();
}

const SHICHEN_LABELS = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const;

/** Maps a 0..23 hour to its traditional Chinese two-hour shichen name (十二时辰). */
function getShichenLabel(hour: number): string {
  const normalized = ((Math.round(hour) % 24) + 24) % 24;
  const idx = Math.floor(((normalized + 1) % 24) / 2);
  return `${SHICHEN_LABELS[idx]}时`;
}

/** Formats ISO date range cleanly (e.g. "2025.12 – 2026.12" for multi-month, full dates for short windows). */
function formatCompactDateRange(startDate: string, endDate: string): string {
  const s = (startDate ?? '').trim();
  const e = (endDate ?? '').trim();
  if (!s || !e) return s || e;
  if (s.length >= 7 && e.length >= 7 && s.slice(0, 7) !== e.slice(0, 7)) {
    return `${s.slice(0, 7).replace('-', '.')} – ${e.slice(0, 7).replace('-', '.')}`;
  }
  return `${s.replace(/-/g, '.')} – ${e.replace(/-/g, '.')}`;
}

/** Paints a whisper-fine fading vertical hairline separating the 3-pillar Xianxia ledger */
function paintVerticalHairline(
  ctx: CanvasRenderingContext2D,
  x: number,
  y1: number,
  y2: number,
  isDay: boolean,
) {
  const grad = ctx.createLinearGradient(x, y1, x, y2);
  const mid = isDay ? 'rgba(42, 40, 35, 0.14)' : 'rgba(244, 236, 216, 0.16)';
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(0.2, mid);
  grad.addColorStop(0.8, mid);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.save();
  ctx.strokeStyle = grad;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y1);
  ctx.lineTo(x, y2);
  ctx.stroke();
  ctx.restore();
}

/** Paints whisper-delicate minimalist Daoist vector emblems (护阵 / 主剑 / 丹炉) above each pillar */
function paintPillarMicroGlyph(
  ctx: CanvasRenderingContext2D,
  foilCtx: CanvasRenderingContext2D,
  kind: 'shield' | 'sword' | 'furnace',
  cx: number,
  cy: number,
  color: string,
) {
  const drawGlyph = (target: CanvasRenderingContext2D, stroke: string, lw: number) => {
    target.save();
    target.translate(cx, cy);
    target.strokeStyle = stroke;
    target.fillStyle = stroke;
    target.lineWidth = lw;
    target.lineCap = 'round';
    target.lineJoin = 'round';

    if (kind === 'shield') {
      // Delicate concentric Bagua-diamond protective array ring
      target.beginPath();
      target.arc(0, 0, 10.5, 0, Math.PI * 2);
      target.stroke();
      target.beginPath();
      target.moveTo(0, -6.5);
      target.lineTo(6.5, 0);
      target.lineTo(0, 6.5);
      target.lineTo(-6.5, 0);
      target.closePath();
      target.stroke();
    } else if (kind === 'sword') {
      // Slender vertical flying-sword glyph with delicate crossguard
      target.beginPath();
      target.moveTo(0, -12);
      target.lineTo(0, 11);
      target.moveTo(-6.5, 4);
      target.lineTo(6.5, 4);
      target.stroke();
      target.beginPath();
      target.moveTo(0, -13);
      target.lineTo(2.6, -7.5);
      target.lineTo(0, -6);
      target.lineTo(-2.6, -7.5);
      target.closePath();
      target.fill();
    } else {
      // Minimalist Daoist alchemy tripod furnace bowl + rising Qi spark
      target.beginPath();
      target.arc(0, 2.5, 8.2, 0.12 * Math.PI, 0.88 * Math.PI);
      target.stroke();
      target.beginPath();
      target.moveTo(-9, 3);
      target.lineTo(9, 3);
      target.moveTo(-4.5, 10.5);
      target.lineTo(-6, 13);
      target.moveTo(4.5, 10.5);
      target.lineTo(6, 13);
      target.stroke();
      target.beginPath();
      target.moveTo(0, -1.5);
      target.quadraticCurveTo(3.5, -6, 0, -10.5);
      target.quadraticCurveTo(-3.5, -6, 0, -1.5);
      target.fill();
    }
    target.restore();
  };

  drawGlyph(ctx, color, 1.5);
  foilCtx.save();
  foilCtx.globalCompositeOperation = 'lighter';
  drawGlyph(foilCtx, 'rgba(180, 16, 0, 0.72)', 1.7);
  foilCtx.restore();
}

/**
 * Paints a calligraphic flying-sword / ink-bar Qi meter scaled proportionally to real `tokenShare`.
 * Features a slender pommel & hilt, carved crossguard, tapered calligraphic double-edged blade with
 * luminous central ridge (剑脊), trailing Qi dust specks, and 24K foil gleam baked onto backFoilCanvas!
 */
function paintCalligraphicSwordMeter(
  ctx: CanvasRenderingContext2D,
  foilCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  trackWidth: number,
  fillRatio: number,
  rank: number,
  isDay: boolean,
) {
  const clamped = Math.max(0.11, Math.min(1, fillRatio));
  const totalSwordLen = Math.max(96, Math.round(trackWidth * clamped));

  // 1. Subtle scabbard guide hairline with quartile measurement ticks
  ctx.save();
  const trackGrad = ctx.createLinearGradient(x, y, x + trackWidth, y);
  const trackStroke = isDay ? 'rgba(42, 40, 35, 0.11)' : 'rgba(244, 236, 216, 0.13)';
  trackGrad.addColorStop(0, trackStroke);
  trackGrad.addColorStop(0.86, trackStroke);
  trackGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.strokeStyle = trackGrad;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + trackWidth, y);
  ctx.stroke();

  ctx.strokeStyle = isDay ? 'rgba(42, 40, 35, 0.14)' : 'rgba(244, 236, 216, 0.15)';
  ctx.lineWidth = 1;
  for (const frac of [0.25, 0.5, 0.75]) {
    const tx = x + trackWidth * frac;
    ctx.beginPath();
    ctx.moveTo(tx, y - 4);
    ctx.lineTo(tx, y + 4);
    ctx.stroke();
  }
  ctx.restore();

  // Sword anatomy coordinates
  const pommelX = x + 5;
  const hiltStartX = pommelX + 4;
  const guardX = hiltStartX + 24;
  const bladeStartX = guardX + 5;
  const tipX = Math.max(bladeStartX + 46, x + totalSwordLen);
  const bladeLen = tipX - bladeStartX;
  const halfBase = rank === 1 ? 6.2 : rank === 2 ? 5.2 : 4.5;

  // Color palette per sword rank (Primary = 24K Gold / Guardian = Celadon Jade / Swift = Pine-Slate Ink)
  const bladeGrad = ctx.createLinearGradient(bladeStartX, y, tipX, y);
  let hiltColor: string;
  let guardColor: string;
  let spineColor: string;
  let glowColor: string;
  let foilBlade: string | null = null;

  if (rank === 1) {
    if (isDay) {
      bladeGrad.addColorStop(0, '#8C6420');
      bladeGrad.addColorStop(0.55, '#B78C3A');
      bladeGrad.addColorStop(1, '#DFBE72');
      hiltColor = '#6B4C19';
      guardColor = '#9B7127';
      spineColor = 'rgba(255, 249, 232, 0.74)';
      glowColor = 'rgba(176, 134, 52, 0.28)';
    } else {
      bladeGrad.addColorStop(0, '#B98D3B');
      bladeGrad.addColorStop(0.5, '#E9C97E');
      bladeGrad.addColorStop(1, '#FFF3CC');
      hiltColor = '#C99E4C';
      guardColor = '#F3D68C';
      spineColor = 'rgba(255, 253, 244, 0.88)';
      glowColor = 'rgba(244, 212, 132, 0.36)';
    }
    foilBlade = isDay ? 'rgba(244, 26, 0, 0.94)' : 'rgba(255, 28, 0, 0.96)';
  } else if (rank === 2) {
    if (isDay) {
      bladeGrad.addColorStop(0, '#234C40');
      bladeGrad.addColorStop(0.58, '#3B7362');
      bladeGrad.addColorStop(1, '#79A998');
      hiltColor = '#1E3F35';
      guardColor = '#2E6050';
      spineColor = 'rgba(242, 250, 246, 0.68)';
      glowColor = 'rgba(43, 91, 76, 0.22)';
    } else {
      bladeGrad.addColorStop(0, '#4E8574');
      bladeGrad.addColorStop(0.55, '#8BC5B0');
      bladeGrad.addColorStop(1, '#D6F2E7');
      hiltColor = '#68A491';
      guardColor = '#A4D8C4';
      spineColor = 'rgba(242, 255, 250, 0.82)';
      glowColor = 'rgba(148, 212, 188, 0.28)';
    }
    foilBlade = 'rgba(128, 12, 0, 0.72)';
  } else {
    if (isDay) {
      bladeGrad.addColorStop(0, '#3C3A35');
      bladeGrad.addColorStop(0.6, '#6A655C');
      bladeGrad.addColorStop(1, '#A49D91');
      hiltColor = '#34322E';
      guardColor = '#5B564D';
      spineColor = 'rgba(248, 245, 238, 0.62)';
      glowColor = 'rgba(60, 58, 53, 0.16)';
    } else {
      bladeGrad.addColorStop(0, '#6B6D78');
      bladeGrad.addColorStop(0.55, '#A7AAB4');
      bladeGrad.addColorStop(1, '#E2E0D8');
      hiltColor = '#84868F';
      guardColor = '#C2C1BC';
      spineColor = 'rgba(255, 252, 246, 0.72)';
      glowColor = 'rgba(190, 194, 206, 0.22)';
    }
    foilBlade = 'rgba(72, 8, 0, 0.55)';
  }

  const traceBlade = (target: CanvasRenderingContext2D) => {
    const midX = bladeStartX + bladeLen * 0.68;
    target.beginPath();
    target.moveTo(bladeStartX, y - halfBase);
    target.quadraticCurveTo(midX, y - halfBase * 0.76, tipX, y);
    target.quadraticCurveTo(midX, y + halfBase * 0.76, bladeStartX, y + halfBase);
    target.closePath();
  };

  // 2. Pommel & wrapped hilt
  ctx.save();
  ctx.fillStyle = hiltColor;
  ctx.beginPath();
  ctx.arc(pommelX, y, 3.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = hiltColor;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hiltStartX, y);
  ctx.lineTo(guardX - 1, y);
  ctx.stroke();

  // 3. Carved diamond crossguard (剑格)
  ctx.fillStyle = guardColor;
  ctx.beginPath();
  ctx.moveTo(guardX, y - 11.5);
  ctx.lineTo(guardX + 4.4, y);
  ctx.lineTo(guardX, y + 11.5);
  ctx.lineTo(guardX - 4.4, y);
  ctx.closePath();
  ctx.fill();

  // 4. Calligraphic tapered blade with soft Qi glow
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 9;
  traceBlade(ctx);
  ctx.fillStyle = bladeGrad;
  ctx.fill();
  ctx.shadowBlur = 0;

  // 5. Luminous central blade ridge (剑脊)
  ctx.strokeStyle = spineColor;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(bladeStartX + 4, y);
  ctx.lineTo(tipX - 8, y);
  ctx.stroke();

  // 6. Subtle trailing Qi motes streaming ahead of blade tip
  const trailSpan = Math.min(48, Math.max(0, x + trackWidth - tipX - 8));
  if (trailSpan > 12) {
    ctx.fillStyle = guardColor;
    for (let k = 0; k < 3; k++) {
      const mx = tipX + 9 + (k / 2.5) * trailSpan * 0.72;
      const my = y + (k === 1 ? -2.2 : k === 2 ? 1.8 : 0);
      ctx.globalAlpha = 0.55 - k * 0.16;
      ctx.beginPath();
      ctx.arc(mx, my, 2.0 - k * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 7. Bake metallic blade & crossguard glint onto backFoilCanvas R channel!
  if (foilBlade) {
    foilCtx.save();
    foilCtx.globalCompositeOperation = 'lighter';
    foilCtx.fillStyle = foilBlade;
    traceBlade(foilCtx);
    foilCtx.fill();

    foilCtx.beginPath();
    foilCtx.moveTo(guardX, y - 11.5);
    foilCtx.lineTo(guardX + 4.4, y);
    foilCtx.lineTo(guardX, y + 11.5);
    foilCtx.lineTo(guardX - 4.4, y);
    foilCtx.closePath();
    foilCtx.fill();
    foilCtx.restore();
  }
}

/**
 * Renders Museum-Grade Front & Back 2048 × 1360 Retina Canvas textures + matching R/G/B Foil & Micro-Bump
 * canvases (`frontFoilCanvas`, `backFoilCanvas`) for the WebGL Fluid Floating Xuan-Paper mesh.
 * - Pure Xianxia stele inscriptions & graphic-led data visualizations (ZERO verbose prose or cheesy poems).
 * - Zero external fonts, zero external images.
 * - Strict `hideCost: true` compliance (zero `$` anywhere on front or back).
 * - Zero truncation (`...`) and guaranteed ≥ 92px barcode-to-seal clearance.
 */
export function renderFluidPaperTextures(input: PaperTextureInput): FluidPaperTextures {
  const W = CANVAS_W;
  const H = CANVAS_H;
  const { report, story, lang, atmosphere, hideCost, sourceBadge, supplementNote } = input;
  const isDay = atmosphere === 'day';
  const { summary, insights, meta } = report;
  const cultivation = resolveCultivationStatus(summary.totalTokens);
  const year = resolveDisplayYear(meta.endDate, meta.range);
  const split = splitTokensDisplay(summary.totalTokens, lang);
  const realmFull = formatCultivationLabel(cultivation, lang, false);
  const sealChars = getRealmSealChars(cultivation.current.realmZh);
  const topWeapon = story.topWeapons[0];
  const peakHH = String(insights.peakHour).padStart(2, '0');
  const peakShichen = getShichenLabel(insights.peakHour);
  const compactRange = formatCompactDateRange(meta.startDate, meta.endDate);
  const isDemo = meta.mode === 'demo';

  // Refined Museum Song Palette
  const inkPrimary = isDay ? '#1A1916' : '#FBF7EC';
  const inkMuted = isDay ? '#6F6A60' : '#9E988B';
  const goldAccent = isDay ? '#966D27' : '#EACD8A';
  const jadeAccent = isDay ? '#2B5B4C' : '#9FD0B9';
  const savingsAccent = isDay ? '#255849' : '#E8C982';

  // ==================== FRONT CANVAS + FRONT FOIL CANVAS ====================
  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = W;
  frontCanvas.height = H;
  const fctx = frontCanvas.getContext('2d')!;

  const frontFoilCanvas = document.createElement('canvas');
  frontFoilCanvas.width = W;
  frontFoilCanvas.height = H;
  const ffctx = frontFoilCanvas.getContext('2d')!;

  // 1. Handmade mulberry Xuan paper stock + G-channel fiber micro-bump
  paintXuanPaperBaseAndFibers(fctx, ffctx, W, H, isDay, 20261231);
  // 2. Wet-on-wet Song ink-wash mountains + painterly pines + feathered mist + B-channel mist mask
  paintSongInkMountains(fctx, ffctx, W, H, isDay, 'front', 20260409);
  // 3. Refined scattered 24K gold-leaf flecks (洒金) -> Albedo + R-channel metallic foil mask
  paintGoldLeafFlecks(fctx, ffctx, W, H, isDay, 'front', 20268811);

  // 4. Ultra-terse Regal Stele Header (pure Xianxia title; verbose metadata moved to bottom whisper colophon)
  fctx.save();
  fctx.textBaseline = 'middle';
  fctx.fillStyle = inkMuted;
  fctx.font = `500 27px ${SERIF_FONT}`;
  const headerText =
    lang === 'zh'
      ? isDemo
        ? `${year} 岁末 · 演示灵契`
        : `${year} 岁末 · ${sealChars}灵契`
      : isDemo
        ? `${year} · DEMO CULTIVATION SCROLL`
        : `${year} · CULTIVATION SCROLL`;
  const headerTracking = lang === 'zh' ? 5.2 : 3.6;
  const headerW = drawTrackedText(fctx, headerText, W / 2, 162, headerTracking, 'center');

  // Whisper-thin stele flanking hairlines framing the top inscription
  const flankGap = 28;
  const flankLen = 48;
  const flankColor = isDay ? 'rgba(111, 106, 96, 0.28)' : 'rgba(234, 205, 138, 0.28)';
  fctx.strokeStyle = flankColor;
  fctx.lineWidth = 1.25;
  fctx.beginPath();
  fctx.moveTo(W / 2 - headerW / 2 - flankGap - flankLen, 162);
  fctx.lineTo(W / 2 - headerW / 2 - flankGap, 162);
  fctx.moveTo(W / 2 + headerW / 2 + flankGap, 162);
  fctx.lineTo(W / 2 + headerW / 2 + flankGap + flankLen, 162);
  fctx.stroke();
  fctx.restore();

  // 5. Monumental Centerpiece: "1,482.6" (232px Songti) + gilded "亿" (126px on Front Foil R) + subtle vertical "灵力" / "TOKENS"
  fctx.save();
  let digitsSize = 232;
  let unitSize = 126;
  let unitGap = split.unit ? 28 : 0;

  fctx.font = `500 ${digitsSize}px ${SERIF_FONT}`;
  let digitsWidth = fctx.measureText(split.digits).width;
  fctx.font = `600 ${unitSize}px ${SERIF_FONT}`;
  let unitWidth = split.unit ? fctx.measureText(split.unit).width : 0;

  const maxHeroWidth = W - 440;
  if (digitsWidth + unitGap + unitWidth > maxHeroWidth) {
    const scale = maxHeroWidth / Math.max(1, digitsWidth + unitGap + unitWidth);
    digitsSize = Math.round(digitsSize * scale);
    unitSize = Math.round(unitSize * scale);
    unitGap = Math.round(unitGap * scale);
    fctx.font = `500 ${digitsSize}px ${SERIF_FONT}`;
    digitsWidth = fctx.measureText(split.digits).width;
    fctx.font = `600 ${unitSize}px ${SERIF_FONT}`;
    unitWidth = split.unit ? fctx.measureText(split.unit).width : 0;
  }

  const totalHeroW = digitsWidth + unitGap + unitWidth;
  const heroStartX = W / 2 - totalHeroW / 2;
  const heroBaselineY = 468;

  fctx.textAlign = 'left';
  fctx.textBaseline = 'alphabetic';
  fctx.font = `500 ${digitsSize}px ${SERIF_FONT}`;
  if (isDay) {
    fctx.fillStyle = '#1A1916';
    fctx.shadowColor = 'rgba(26, 25, 22, 0.13)';
    fctx.shadowBlur = 2.2;
  } else {
    const nightDigitsGrad = fctx.createLinearGradient(0, heroBaselineY - digitsSize * 0.8, 0, heroBaselineY);
    nightDigitsGrad.addColorStop(0, '#FFFDF6');
    nightDigitsGrad.addColorStop(0.55, '#FBF4E2');
    nightDigitsGrad.addColorStop(1, '#E9D9B5');
    fctx.fillStyle = nightDigitsGrad;
    fctx.shadowColor = 'rgba(248, 232, 188, 0.18)';
    fctx.shadowBlur = 6;
  }
  fctx.fillText(split.digits, heroStartX, heroBaselineY);
  fctx.shadowBlur = 0;

  if (!isDay) {
    ffctx.save();
    ffctx.globalCompositeOperation = 'lighter';
    ffctx.textAlign = 'left';
    ffctx.textBaseline = 'alphabetic';
    ffctx.font = `500 ${digitsSize}px ${SERIF_FONT}`;
    ffctx.fillStyle = 'rgba(54, 0, 0, 1)';
    ffctx.fillText(split.digits, heroStartX, heroBaselineY);
    ffctx.restore();
  }

  if (split.unit) {
    const unitX = heroStartX + digitsWidth + unitGap;
    const unitY = heroBaselineY - 14;
    fctx.font = `600 ${unitSize}px ${SERIF_FONT}`;
    const unitGoldGrad = fctx.createLinearGradient(unitX, unitY - unitSize * 0.85, unitX + unitWidth, unitY);
    if (isDay) {
      unitGoldGrad.addColorStop(0, '#B88D3D');
      unitGoldGrad.addColorStop(0.45, '#996E24');
      unitGoldGrad.addColorStop(1, '#7D581B');
    } else {
      unitGoldGrad.addColorStop(0, '#FFF0C2');
      unitGoldGrad.addColorStop(0.48, '#E7C578');
      unitGoldGrad.addColorStop(1, '#C9A252');
    }
    fctx.fillStyle = unitGoldGrad;
    fctx.shadowColor = isDay ? 'rgba(153, 110, 36, 0.16)' : 'rgba(245, 214, 138, 0.28)';
    fctx.shadowBlur = isDay ? 2 : 8;
    fctx.fillText(split.unit, unitX, unitY);
    fctx.shadowBlur = 0;

    // Bake gilded unit onto frontFoilCanvas R channel so WebGL makes '亿' catch living 24K metallic light!
    ffctx.save();
    ffctx.globalCompositeOperation = 'lighter';
    ffctx.textAlign = 'left';
    ffctx.textBaseline = 'alphabetic';
    ffctx.font = `600 ${unitSize}px ${SERIF_FONT}`;
    ffctx.fillStyle = isDay ? 'rgba(245, 28, 0, 0.97)' : 'rgba(255, 30, 0, 0.99)';
    ffctx.fillText(split.unit, unitX, unitY);
    ffctx.restore();
  }

  // Subtle vertical calligraphic marginalia glyph ("灵力" / "TOKENS") poised beside the gilded unit
  const microX = heroStartX + totalHeroW + 26;
  if (microX < W - 150) {
    fctx.save();
    fctx.fillStyle = isDay ? 'rgba(111, 106, 96, 0.72)' : 'rgba(234, 205, 138, 0.62)';
    fctx.strokeStyle = isDay ? 'rgba(150, 109, 39, 0.34)' : 'rgba(234, 205, 138, 0.34)';
    fctx.lineWidth = 1.15;

    if (lang === 'zh') {
      fctx.beginPath();
      fctx.moveTo(microX - 11, heroBaselineY - 102);
      fctx.lineTo(microX - 11, heroBaselineY - 40);
      fctx.stroke();

      fctx.textAlign = 'center';
      fctx.textBaseline = 'middle';
      fctx.font = `500 22px ${SERIF_FONT}`;
      fctx.fillText('灵', microX + 4, heroBaselineY - 86);
      fctx.fillText('力', microX + 4, heroBaselineY - 56);
    } else {
      fctx.translate(microX + 6, heroBaselineY - 72);
      fctx.rotate(Math.PI / 2);
      fctx.textAlign = 'center';
      fctx.textBaseline = 'middle';
      fctx.font = `500 17px ${MONO_FONT}`;
      drawTrackedText(fctx, 'TOKENS', 0, 0, 3.2, 'center');
    }
    fctx.restore();
  }
  fctx.restore();

  // 6. Cultivation Realm Calligraphy ("渡 劫 期", 88px Songti) + Hand-Carved Eroded Cinnabar Stone Seal ("渡劫")
  fctx.save();
  const realmTracking = lang === 'zh' ? 20 : 4.2;
  let realmFontSize = 88;
  fctx.font = `600 ${realmFontSize}px ${SERIF_FONT}`;
  let realmW = measureTrackedWidth(fctx, realmFull, realmTracking);
  const sealSize = 94;
  const sealGap = 38;

  if (realmW + sealGap + sealSize > W - 460) {
    const scale = (W - 460 - sealGap - sealSize) / Math.max(1, realmW);
    realmFontSize = Math.max(50, Math.round(realmFontSize * scale));
    fctx.font = `600 ${realmFontSize}px ${SERIF_FONT}`;
    realmW = measureTrackedWidth(fctx, realmFull, realmTracking);
  }

  const pairW = realmW + sealGap + sealSize;
  const realmX = W / 2 - pairW / 2;
  const realmY = 610;

  fctx.textBaseline = 'middle';
  if (isDay) {
    fctx.fillStyle = '#24221E';
    fctx.shadowColor = 'rgba(36, 34, 30, 0.1)';
    fctx.shadowBlur = 1.6;
  } else {
    const nightRealmGrad = fctx.createLinearGradient(0, realmY - 40, 0, realmY + 40);
    nightRealmGrad.addColorStop(0, '#F7EED7');
    nightRealmGrad.addColorStop(1, '#DFC896');
    fctx.fillStyle = nightRealmGrad;
    fctx.shadowColor = 'rgba(235, 212, 158, 0.16)';
    fctx.shadowBlur = 4;
  }
  drawTrackedText(fctx, realmFull, realmX, realmY, realmTracking, 'left');
  fctx.shadowBlur = 0;

  paintCinnabarSeal(
    fctx,
    realmX + realmW + sealGap + sealSize / 2,
    realmY - 2,
    sealSize,
    sealChars,
    isDay,
    99173,
  );
  fctx.restore();

  // 7. Whisper-Quiet Horizontal Hairline with Delicate 24K Gold Center Diamond
  paintWhisperDivider(fctx, ffctx, W * 0.27, W * 0.73, 706, isDay, true);

  // 8. Horizontal 3-Pillar Xianxia Ledger Strip (pure graphic-led typography, ZERO boxes, ZERO prose!)
  const hasSavings = summary.cacheSavedUsd > 0 && summary.cacheHitRate > 0;
  const topModelName = topWeapon ? topWeapon.model.displayName : 'AI';
  const topModelSharePct = topWeapon ? Math.round(topWeapon.model.tokenShare * 100) : 0;
  const topModelShareText =
    topWeapon && topWeapon.model.tokenShare > 0 && topModelSharePct === 0
      ? '<1%'
      : `${topModelSharePct}%`;
  const furnaceValue =
    summary.longestStreak > 0
      ? lang === 'zh'
        ? `${summary.longestStreak} 日不熄`
        : `${summary.longestStreak}d Unbroken`
      : lang === 'zh'
        ? `${summary.activeDays} 日修行`
        : `${summary.activeDays}d Active`;

  // Strict hideCost: true compliance — zero '$' anywhere!
  const shieldValue = hideCost
    ? lang === 'zh'
      ? `命中 ${formatPercent(summary.cacheHitRate, 1)}`
      : `${formatPercent(summary.cacheHitRate, 1)} Hit`
    : hasSavings
      ? lang === 'zh'
        ? `省 ${formatUsd(summary.cacheSavedUsd)}`
        : `Saved ${formatUsd(summary.cacheSavedUsd)}`
      : formatUsd(summary.totalCostUsd);

  const shieldSub = hideCost
    ? lang === 'zh'
      ? `复用 ${formatTokensCompact(summary.cacheReadTokens, 'zh')}`
      : `${formatTokensCompact(summary.cacheReadTokens, 'en')} Reused`
    : hasSavings
      ? lang === 'zh'
        ? `直打 ${story.walletShield.foldZh}`
        : `${story.walletShield.offPctEn} Off List`
      : lang === 'zh'
        ? '轻装直出'
        : 'Direct Inference';

  const pillars: Array<{
    kind: 'shield' | 'sword' | 'furnace';
    label: string;
    value: string;
    sub: string;
    valueColor: string;
    subColor: string;
    glyphColor: string;
    valueFamily: string;
    foilValue?: boolean;
  }> = [
    {
      kind: 'shield',
      label: lang === 'zh' ? '聚宝护阵' : 'CACHE SHIELD',
      value: shieldValue,
      sub: shieldSub,
      valueColor: savingsAccent,
      subColor: jadeAccent,
      glyphColor: savingsAccent,
      valueFamily: lang === 'zh' ? SERIF_FONT : MONO_FONT,
      foilValue: !isDay,
    },
    {
      kind: 'sword',
      label: lang === 'zh' ? '本命主剑' : 'PRIMARY BLADE',
      value: topModelName,
      sub: lang === 'zh' ? `独扛 ${topModelShareText} 灵力` : `${topModelShareText} Share`,
      valueColor: inkPrimary,
      subColor: goldAccent,
      glyphColor: goldAccent,
      valueFamily: SANS_FONT,
    },
    {
      kind: 'furnace',
      label: lang === 'zh' ? '丹炉续航' : 'FURNACE STREAK',
      value: furnaceValue,
      sub:
        lang === 'zh'
          ? `${peakShichen} ${peakHH}:00 最盛`
          : `Peak ${peakHH}:00 · ${summary.activeDays}d`,
      valueColor: inkPrimary,
      subColor: jadeAccent,
      glyphColor: jadeAccent,
      valueFamily: lang === 'zh' ? SERIF_FONT : MONO_FONT,
    },
  ];

  const stripLeft = 334;
  const stripWidth = 1380;
  const pillarW = stripWidth / 3; // 460px each
  const pillarMaxTextW = pillarW - 44;

  paintVerticalHairline(fctx, stripLeft + pillarW, 762, 916, isDay);
  paintVerticalHairline(fctx, stripLeft + pillarW * 2, 762, 916, isDay);

  pillars.forEach((p, idx) => {
    const cx = stripLeft + pillarW * (idx + 0.5);

    // Whisper Daoist micro-glyph above label
    paintPillarMicroGlyph(fctx, ffctx, p.kind, cx, 754, p.glyphColor);

    // Tiny muted Xianxia pillar label
    fctx.save();
    fctx.textBaseline = 'middle';
    fctx.fillStyle = inkMuted;
    fctx.font = `500 ${lang === 'zh' ? 23 : 19}px ${lang === 'zh' ? SERIF_FONT : MONO_FONT}`;
    drawTrackedText(fctx, p.label, cx, 792, lang === 'zh' ? 3.8 : 2.2, 'center');

    // Monumental focal datum
    fctx.fillStyle = p.valueColor;
    drawFittedSingleLine(
      fctx,
      p.value,
      cx,
      852,
      pillarMaxTextW,
      46,
      27,
      600,
      p.valueFamily,
      'center',
    );

    if (p.foilValue) {
      ffctx.save();
      ffctx.globalCompositeOperation = 'lighter';
      ffctx.textBaseline = 'middle';
      ffctx.fillStyle = 'rgba(130, 12, 0, 0.72)';
      drawFittedSingleLine(
        ffctx,
        p.value,
        cx,
        852,
        pillarMaxTextW,
        46,
        27,
        600,
        p.valueFamily,
        'center',
      );
      ffctx.restore();
    }

    // Tiny jade / gold sub-tag
    fctx.fillStyle = p.subColor;
    drawFittedSingleLine(
      fctx,
      p.sub,
      cx,
      904,
      pillarMaxTextW,
      23,
      18,
      500,
      lang === 'zh' ? SERIF_FONT : MONO_FONT,
      'center',
    );
    fctx.restore();
  });

  // 9. Tiny Whisper Bottom Colophon resting serenely above the misty Song ink-wash mountains
  fctx.save();
  fctx.textBaseline = 'middle';
  fctx.fillStyle = isDay ? 'rgba(111, 106, 96, 0.82)' : 'rgba(158, 152, 139, 0.84)';
  const cleanSupplement = supplementNote ? sanitizeNoteForHideCost(supplementNote, hideCost) : '';
  const bottomLine = cleanSupplement
    ? `${compactRange}  ·  ${cleanSupplement}  ·  github.com/lida408/tokenglass`
    : `${compactRange}  ·  ${sourceBadge}  ·  github.com/lida408/tokenglass`;
  drawFittedSingleLine(
    fctx,
    bottomLine,
    W / 2,
    1042,
    W - 500,
    22,
    17,
    500,
    MONO_FONT,
    'center',
  );
  fctx.restore();

  // ==================== BACK CANVAS + BACK FOIL CANVAS (XIANXIA SWORD CASE & JADE SEALS) ====================
  const backCanvas = document.createElement('canvas');
  backCanvas.width = W;
  backCanvas.height = H;
  const bctx = backCanvas.getContext('2d')!;

  const backFoilCanvas = document.createElement('canvas');
  backFoilCanvas.width = W;
  backFoilCanvas.height = H;
  const bfctx = backFoilCanvas.getContext('2d')!;

  paintXuanPaperBaseAndFibers(bctx, bfctx, W, H, isDay, 20269999);
  paintSongInkMountains(bctx, bfctx, W, H, isDay, 'back', 20267741);
  paintGoldLeafFlecks(bctx, bfctx, W, H, isDay, 'back', 20265533);

  const padX = 168;
  const rightEdge = W - padX; // 1880

  // Back Header (y = 166)
  bctx.save();
  bctx.textBaseline = 'middle';
  bctx.fillStyle = isDay ? '#6A5E4B' : goldAccent;
  const backHeaderFontFamily = lang === 'zh' ? SERIF_FONT : MONO_FONT;
  const backHeaderLeft =
    lang === 'zh'
      ? isDemo
        ? `灵契玉册  ·  ${sourceBadge}`
        : `灵契玉册  ·  ${year} 岁末`
      : isDemo
        ? `CULTIVATION LEDGER  ·  ${sourceBadge}`
        : `CULTIVATION LEDGER  ·  ${year}`;

  bctx.fillStyle = isDay ? '#6A5E4B' : inkMuted;
  bctx.font = `500 23px ${MONO_FONT}`;
  const ledgerSerial = `TG-${year}-${String(summary.activeDays).padStart(3, '0')}-${String(cultivation.current.level).padStart(2, '0')}`;
  const serialW = drawTrackedText(bctx, ledgerSerial, rightEdge, 166, 1.2, 'right');

  const headerBudgetW = Math.max(420, rightEdge - padX - serialW - 48);
  bctx.fillStyle = isDay ? '#6A5E4B' : goldAccent;
  let backHeaderSize = 26;
  let backHeaderTrack = 2.0;
  bctx.font = `600 ${backHeaderSize}px ${backHeaderFontFamily}`;
  if (measureTrackedWidth(bctx, backHeaderLeft, backHeaderTrack) > headerBudgetW) {
    backHeaderTrack = 0.8;
  }
  while (
    backHeaderSize > 19 &&
    measureTrackedWidth(bctx, backHeaderLeft, backHeaderTrack) > headerBudgetW
  ) {
    backHeaderSize -= 1;
    bctx.font = `600 ${backHeaderSize}px ${backHeaderFontFamily}`;
  }
  drawTrackedText(bctx, backHeaderLeft, padX, 166, backHeaderTrack, 'left');

  if (!isDay) {
    bfctx.save();
    bfctx.globalCompositeOperation = 'lighter';
    bfctx.textBaseline = 'middle';
    bfctx.fillStyle = 'rgba(138, 12, 0, 0.85)';
    bfctx.font = `600 ${backHeaderSize}px ${backHeaderFontFamily}`;
    drawTrackedText(bfctx, backHeaderLeft, padX, 166, backHeaderTrack, 'left');
    bfctx.restore();
  }
  bctx.restore();

  paintWhisperDivider(bctx, bfctx, padX, rightEdge, 214, isDay, false);

  // Two-Column Gallery Exhibition Ledger
  const colSplitX = 1132;
  const leftEndX = colSplitX - 50; // 1082
  const rightStartX = colSplitX + 54; // 1186
  const rightColW = rightEdge - rightStartX; // 694

  // Left Column Heading: 剑匣 · 本命飞剑
  bctx.save();
  bctx.textBaseline = 'middle';
  bctx.fillStyle = inkMuted;
  bctx.font = `600 24px ${lang === 'zh' ? SERIF_FONT : MONO_FONT}`;
  drawTrackedText(
    bctx,
    lang === 'zh' ? '剑匣 · 本命飞剑' : 'SWORD CASE · SPIRIT BLADES',
    padX,
    264,
    2.8,
    'left',
  );
  bctx.restore();

  const top3 = story.topWeapons.slice(0, 3);
  if (top3.length === 0) {
    bctx.save();
    bctx.textAlign = 'left';
    bctx.textBaseline = 'middle';
    bctx.fillStyle = inkMuted;
    bctx.font = `400 27px ${SERIF_FONT}`;
    bctx.fillText(
      lang === 'zh' ? '剑匣尚空 · 待铸首柄飞剑' : 'Sword case empty · awaiting first blade',
      padX,
      364,
    );
    bctx.restore();
  } else {
    const rankTitlesZh = ['主剑', '护法', '奇兵'] as const;
    const rankTitlesEn = ['PRIMARY', 'GUARDIAN', 'SWIFT'] as const;
    const topShare = Math.max(0.01, top3[0]?.model.tokenShare ?? 0.5);
    const shareScaleDenom = Math.max(0.52, topShare * 1.15);

    top3.forEach((weapon, idx) => {
      const rowY = 348 + idx * 194;
      const rankNum = `0${weapon.rank}`;
      const rankTitle =
        lang === 'zh'
          ? (rankTitlesZh[idx] ?? '飞剑')
          : (rankTitlesEn[idx] ?? 'BLADE');
      const rankColor = idx === 0 ? goldAccent : idx === 1 ? jadeAccent : inkMuted;
      const sharePct = Math.round(weapon.model.tokenShare * 100);
      const sharePctText =
        weapon.model.tokenShare > 0 && sharePct === 0 ? '<1%' : `${sharePct}%`;
      const hitPct = Math.round(weapon.model.cacheHitRate * 100);

      // Gilded rank index + terse Xianxia role tag (主剑 / 护法 / 奇兵)
      bctx.save();
      bctx.textAlign = 'left';
      bctx.textBaseline = 'middle';
      bctx.font = `600 28px ${MONO_FONT}`;
      bctx.fillStyle = rankColor;
      bctx.fillText(rankNum, padX, rowY);

      const rankTagX = padX + 48;
      bctx.font = `600 ${lang === 'zh' ? 23 : 18}px ${lang === 'zh' ? SERIF_FONT : MONO_FONT}`;
      bctx.fillStyle = rankColor;
      const rankTagW = drawTrackedText(bctx, rankTitle, rankTagX, rowY, lang === 'zh' ? 2.2 : 1.0, 'left');
      bctx.restore();

      if (idx === 0) {
        bfctx.save();
        bfctx.globalCompositeOperation = 'lighter';
        bfctx.textAlign = 'left';
        bfctx.textBaseline = 'middle';
        bfctx.font = `600 28px ${MONO_FONT}`;
        bfctx.fillStyle = 'rgba(242, 24, 0, 0.96)';
        bfctx.fillText(rankNum, padX, rowY);
        bfctx.restore();
      }

      // Compact right-aligned token volume + cache hit ("583.2亿 · 命中 99%") — ZERO prose!
      const volText = formatTokensCompact(weapon.model.totalTokens, lang);
      const hitSuffix =
        hitPct > 0
          ? lang === 'zh'
            ? ` · 命中 ${hitPct}%`
            : ` · ${hitPct}% hit`
          : '';

      bctx.save();
      bctx.textAlign = 'right';
      bctx.textBaseline = 'middle';
      bctx.font = `500 22px ${lang === 'zh' ? SERIF_FONT : MONO_FONT}`;
      const hitSuffixW = hitSuffix ? bctx.measureText(hitSuffix).width : 0;
      if (hitSuffix) {
        bctx.fillStyle = jadeAccent;
        bctx.fillText(hitSuffix, leftEndX, rowY + 1);
      }

      bctx.font = `600 28px ${MONO_FONT}`;
      const volW = bctx.measureText(volText).width;
      bctx.fillStyle = idx === 0 ? goldAccent : inkPrimary;
      bctx.fillText(volText, leftEndX - hitSuffixW, rowY);
      bctx.restore();

      // Model Display Name — cleanly fitted between rank tag and right readout (ZERO '...' truncation!)
      const nameX = rankTagX + rankTagW + 22;
      const nameMaxW = Math.max(160, leftEndX - hitSuffixW - volW - 24 - nameX);
      bctx.save();
      bctx.textBaseline = 'middle';
      bctx.fillStyle = inkPrimary;
      drawFittedSingleLine(
        bctx,
        weapon.model.displayName,
        nameX,
        rowY,
        nameMaxW,
        33,
        22,
        600,
        SANS_FONT,
        'left',
      );
      bctx.restore();

      // Visual Calligraphic Flying-Sword / Ink-Bar Qi Meter scaled to real tokenShare!
      const swordY = rowY + 62;
      const shareColW = 86;
      const meterTrackW = leftEndX - padX - shareColW;
      const fillRatio = weapon.model.tokenShare / shareScaleDenom;
      paintCalligraphicSwordMeter(
        bctx,
        bfctx,
        padX,
        swordY,
        meterTrackW,
        fillRatio,
        idx + 1,
        isDay,
      );

      // Right-aligned share percentage beside the flying sword
      bctx.save();
      bctx.textAlign = 'right';
      bctx.textBaseline = 'middle';
      bctx.font = `600 25px ${MONO_FONT}`;
      bctx.fillStyle = rankColor;
      bctx.fillText(sharePctText, leftEndX, swordY);
      bctx.restore();

      if (idx < top3.length - 1) {
        paintWhisperDivider(bctx, null, padX, leftEndX, rowY + 128, isDay, false);
      }
    });
  }

  // Soft vertical fading divider between Left & Right columns
  paintVerticalHairline(bctx, colSplitX, 244, 906, isDay);

  // Right Column Heading: 玉印 · 证道功德
  bctx.save();
  bctx.textBaseline = 'middle';
  bctx.fillStyle = inkMuted;
  bctx.font = `600 24px ${lang === 'zh' ? SERIF_FONT : MONO_FONT}`;
  drawTrackedText(
    bctx,
    lang === 'zh'
      ? `玉印 · 证道功德 (${story.unlockedCount}/${story.achievements.length})`
      : `JADE SEALS · MERIT (${story.unlockedCount}/${story.achievements.length})`,
    rightStartX,
    264,
    2.6,
    'left',
  );
  bctx.restore();

  // 6 Crisp Engraved Square Seal Medallions (Mythic seals painted onto backFoilCanvas R channel so they glint in gold!)
  const medals = story.achievements.filter((a) => a.unlocked).slice(0, 6);
  const cellGapX = 28;
  const cellW = (rightColW - cellGapX) / 2;

  if (medals.length === 0) {
    bctx.save();
    bctx.textAlign = 'left';
    bctx.textBaseline = 'middle';
    bctx.fillStyle = inkMuted;
    bctx.font = `400 25px ${SERIF_FONT}`;
    bctx.fillText(
      lang === 'zh' ? '玉印未启 · 持续炼丹即可点亮' : 'No jade seals lit in this window',
      rightStartX,
      364,
    );
    bctx.restore();
  }

  medals.forEach((m, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const mx = rightStartX + col * (cellW + cellGapX);
    const my = 354 + row * 142;
    const isMythic = m.rarity === 'mythic';
    const isImmortal = m.rarity === 'immortal';
    const sealColor = isMythic ? goldAccent : jadeAccent;

    const boxS = 58;
    const bx = mx;
    const by = my - boxS / 2;

    bctx.save();
    // Subtle carved jade / gold mineral patina wash inside medallion
    bctx.fillStyle = isMythic
      ? isDay
        ? 'rgba(150, 109, 39, 0.065)'
        : 'rgba(234, 205, 138, 0.08)'
      : isDay
        ? 'rgba(43, 91, 76, 0.055)'
        : 'rgba(159, 208, 185, 0.075)';
    bctx.beginPath();
    bctx.roundRect(bx, by, boxS, boxS, 8);
    bctx.fill();

    bctx.strokeStyle = sealColor;
    bctx.lineWidth = isMythic ? 2.15 : 1.75;
    bctx.beginPath();
    bctx.roundRect(bx, by, boxS, boxS, 8);
    bctx.stroke();

    bctx.strokeStyle = isMythic
      ? isDay
        ? 'rgba(151, 110, 40, 0.36)'
        : 'rgba(234, 205, 138, 0.4)'
      : isDay
        ? 'rgba(43, 91, 76, 0.3)'
        : 'rgba(159, 208, 185, 0.34)';
    bctx.lineWidth = 1;
    bctx.beginPath();
    bctx.roundRect(bx + 4.5, by + 4.5, boxS - 9, boxS - 9, 4.5);
    bctx.stroke();

    bctx.fillStyle = sealColor;
    bctx.font = `700 31px ${SERIF_FONT}`;
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.fillText(m.sealChar, bx + boxS / 2, my + 2);
    bctx.restore();

    if (isMythic || isImmortal) {
      bfctx.save();
      bfctx.globalCompositeOperation = 'lighter';
      const foilR = isMythic ? 'rgba(252, 26, 0, 0.97)' : 'rgba(132, 12, 0, 0.8)';
      bfctx.strokeStyle = foilR;
      bfctx.lineWidth = isMythic ? 2.4 : 1.8;
      bfctx.beginPath();
      bfctx.roundRect(bx, by, boxS, boxS, 8);
      bfctx.stroke();

      bfctx.fillStyle = foilR;
      bfctx.font = `700 31px ${SERIF_FONT}`;
      bfctx.textAlign = 'center';
      bfctx.textBaseline = 'middle';
      bfctx.fillText(m.sealChar, bx + boxS / 2, my + 2);
      bfctx.restore();
    }

    const textX = mx + boxS + 18;
    const textMaxW = cellW - boxS - 20;
    bctx.save();
    bctx.textBaseline = 'middle';
    bctx.fillStyle = inkPrimary;
    drawFittedSingleLine(
      bctx,
      lang === 'zh' ? m.titleZh : m.titleEn,
      textX,
      my - 12,
      textMaxW,
      26,
      20,
      600,
      lang === 'zh' ? SERIF_FONT : SANS_FONT,
      'left',
    );

    // STRICT hideCost: true check — NEVER expose '$' on cache-alchemist or any other medal!
    const rawMetric = lang === 'zh' ? m.metricTextZh : m.metricTextEn;
    const metricLabel =
      hideCost && (m.id === 'cache-alchemist' || rawMetric.includes('$'))
        ? lang === 'zh'
          ? `命中 ${formatPercent(summary.cacheHitRate, 1)}`
          : `${formatPercent(summary.cacheHitRate, 1)} Hit`
        : rawMetric;

    bctx.fillStyle = inkMuted;
    drawFittedSingleLine(
      bctx,
      metricLabel,
      textX,
      my + 21,
      textMaxW,
      22,
      17,
      500,
      MONO_FONT,
      'left',
    );
    bctx.restore();
  });

  // Right Column Lower Terse Peak-Day Inscription ("单日极峰 2026-08-23 · 55.8亿")
  paintWhisperDivider(bctx, null, rightStartX, rightEdge, 762, isDay, false);

  bctx.save();
  bctx.textBaseline = 'middle';
  const peakMainLine = summary.peakDay
    ? lang === 'zh'
      ? `单日极峰 ${summary.peakDay.date} · ${formatTokensCompact(summary.peakDay.totalTokens, 'zh')}`
      : `PEAK DAY ${summary.peakDay.date} · ${formatTokensCompact(summary.peakDay.totalTokens, 'en')}`
    : lang === 'zh'
      ? `炉火 ${summary.activeDays} 日 · ${peakShichen} ${peakHH}:00 最盛`
      : `${summary.activeDays} Active Days · Peak ${peakHH}:00`;

  bctx.fillStyle = inkPrimary;
  drawFittedSingleLine(
    bctx,
    peakMainLine,
    rightStartX,
    812,
    rightColW,
    27,
    20,
    600,
    lang === 'zh' ? SERIF_FONT : MONO_FONT,
    'left',
  );

  if (summary.peakDay) {
    const peakSubLine =
      lang === 'zh'
        ? `炉火 ${summary.activeDays} 日 · ${peakShichen} ${peakHH}:00 灵力最盛`
        : `${summary.activeDays} Active Days · Peak Hour ${peakHH}:00`;
    bctx.fillStyle = inkMuted;
    drawFittedSingleLine(
      bctx,
      peakSubLine,
      rightStartX,
      856,
      rightColW,
      22,
      18,
      500,
      lang === 'zh' ? SERIF_FONT : MONO_FONT,
      'left',
    );
  }
  bctx.restore();

  // ==================== BOTTOM SETTLEMENT BAR, BARCODE & '验讫' SEAL ====================
  paintWhisperDivider(bctx, bfctx, padX, rightEdge, 944, isDay, false);

  // Guaranteed ≥ 92px clearance between barcode & cinnabar verification seal!
  const backSealSize = 98;
  const backSealHalfBound = Math.ceil((backSealSize / 2) * 1.1); // ~54px accounting for rotation
  const backSealCx = rightEdge - backSealHalfBound; // 1826
  const backSealCy = 1070;
  const backSealLeftEdge = backSealCx - backSealHalfBound; // 1772

  const minSealClearance = 94; // Strictly ≥ 92px required!
  const barcodeEndX = backSealLeftEdge - minSealClearance; // 1678

  const bars = buildBarcodeBars(`${summary.totalTokens}-${meta.endDate}-${realmFull}`, 36);
  const barUnit = 2.5;
  const barGap = 3.3;
  let totalBarcodeW = 0;
  for (let i = 0; i < bars.length; i++) {
    totalBarcodeW += bars[i] * barUnit + (i < bars.length - 1 ? barGap : 0);
  }
  const barcodeStartX = Math.round(barcodeEndX - totalBarcodeW);
  const barcodeCenterX = barcodeStartX + totalBarcodeW / 2;

  // Left Settlement Readout (ultra-terse Xianxia stele phrasing + strict hideCost zero-'$')
  const leftBudgetW = barcodeStartX - padX - 64;
  bctx.save();
  bctx.textAlign = 'left';
  bctx.textBaseline = 'middle';
  bctx.fillStyle = inkMuted;
  drawFittedSingleLine(
    bctx,
    hideCost
      ? lang === 'zh'
        ? '灵力总契 · 隐金模式'
        : 'SPIRIT LEDGER · COST HIDDEN'
      : lang === 'zh'
        ? '护阵后实付灵石折算'
        : 'NET COMPUTE SETTLEMENT',
    padX,
    1012,
    leftBudgetW,
    23,
    18,
    500,
    lang === 'zh' ? SERIF_FONT : MONO_FONT,
    'left',
  );

  const settleVal = hideCost
    ? `${formatTokensCompact(summary.totalTokens, lang)} · ${formatPercent(summary.cacheHitRate, 1)}`
    : formatUsdExact(summary.totalCostUsd);

  bctx.fillStyle = inkPrimary;
  let settleFontSize = 52;
  const settleFamily = hideCost ? SANS_FONT : MONO_FONT;
  bctx.font = `600 ${settleFontSize}px ${settleFamily}`;
  while (settleFontSize > 34 && bctx.measureText(settleVal).width > leftBudgetW) {
    settleFontSize -= 2;
    bctx.font = `600 ${settleFontSize}px ${settleFamily}`;
  }
  const settleValW = bctx.measureText(settleVal).width;
  bctx.fillText(settleVal, padX, 1084);

  if (!hideCost && summary.uncachedCostUsd > summary.totalCostUsd) {
    const oldText = formatUsdExact(summary.uncachedCostUsd);
    bctx.fillStyle = inkMuted;
    bctx.font = `400 30px ${MONO_FONT}`;
    const oldW = bctx.measureText(oldText).width;
    const oldX = padX + settleValW + 28;
    if (oldX + oldW < barcodeStartX - 54) {
      bctx.fillText(oldText, oldX, 1089);
      bctx.strokeStyle = inkMuted;
      bctx.lineWidth = 2.2;
      bctx.beginPath();
      bctx.moveTo(oldX - 3, 1088);
      bctx.lineTo(oldX + oldW + 3, 1088);
      bctx.stroke();
    }
  }
  bctx.restore();

  // Crisp Deterministic Barcode
  bctx.save();
  let bx = barcodeStartX;
  const barTopY = 1020;
  for (let i = 0; i < bars.length; i++) {
    const bw = bars[i] * barUnit;
    const isGuard = i === 0 || i === bars.length - 1 || i % 7 === 0;
    const bh = isGuard ? 74 : 60;
    bctx.fillStyle = isDay ? 'rgba(30, 29, 25, 0.72)' : 'rgba(246, 240, 224, 0.76)';
    bctx.fillRect(bx, barTopY, bw, bh);
    bx += bw + barGap;
  }

  // Concise caption centered cleanly directly underneath the bars (NEVER touches the seal!)
  bctx.textBaseline = 'middle';
  bctx.fillStyle = inkMuted;
  bctx.font = `500 18px ${MONO_FONT}`;
  drawTrackedText(bctx, 'github.com/lida408/tokenglass', barcodeCenterX, 1128, 0.8, 'center');
  bctx.restore();

  // Authentic Hand-Carved Verification Cinnabar Seal ("验讫" / "真印")
  paintCinnabarSeal(
    bctx,
    backSealCx,
    backSealCy,
    backSealSize,
    lang === 'zh' ? '验讫' : '真印',
    isDay,
    99409,
  );

  return {
    frontCanvas,
    backCanvas,
    frontFoilCanvas,
    backFoilCanvas,
  };
}
