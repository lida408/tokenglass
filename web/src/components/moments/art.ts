import { resolveCultivationStatus, CULTIVATION_TIERS } from '@shared/core/cultivation';
import { getToolLabel } from '@shared/core/pricing';
import type { TokenReport } from '@shared/types/report';
import {
  ensureSongPlatesLoaded,
  getProcessedSongPlate,
  getSongPlates,
} from '../../assets/song';
import {
  formatExactInt,
  formatPercent,
  formatTokensCompact,
  formatUsdExact,
} from '../../utils/format';
import {
  durationLabel,
  durationParts,
  groupActivity,
  heatScale,
  periodText,
  shortDay,
  splitVolume,
  streakDates,
  weekIndex,
} from '../overview/activity';
import {
  DEFAULT_FOOTER_LINK,
  localOnly,
  titles,
  type ArtOptions,
  type Section,
} from './catalog';
import { makeZip } from './zip';

// 100% Classical Serif & Songti typography — ZERO sans-serif / Heiti anywhere!
const HERO_SERIF =
  '"Didot","Bodoni 72","Baskerville","Palatino","Georgia","Songti SC","STSong",serif';
const BODY_SERIF =
  '"Baskerville","Palatino","Georgia","Songti SC","STSong","Noto Serif SC",serif';
const SONG_SERIF =
  '"Songti SC","STSong","Noto Serif SC","Source Han Serif SC","Baskerville","Georgia",serif';

const ASCENSION_TOKENS = 1_000_000_000_000; // 10,000亿 / 1T

interface SongPalette {
  paper: string;
  ink: string;
  inkSoft: string;
  secondary: string;
  muted: string;
  rule: string;
  ruleStrong: string;
  frameOuter: string;
  frameInner: string;
  track: string;
  cinnabar: string;
  azurite: string;
  celadon: string;
  ochre: string;
  pineSoot: string;
  minerals: readonly string[];
  modelMinerals: readonly string[];
  heatDots: readonly string[];
  mat: string;
}

const XUAN_LIGHT: SongPalette = {
  paper: '#F4EFE5',
  ink: '#1C1B19',
  inkSoft: '#3A3732',
  secondary: '#59544B',
  muted: '#787267',
  rule: '#D5CDBD',
  ruleStrong: '#ABA292',
  frameOuter: '#7E786B',
  frameInner: '#B4AC9D',
  track: '#E4DDD0',
  cinnabar: '#B63B2E',
  azurite: '#37566B',
  celadon: '#2F6357',
  ochre: '#9E6C3B',
  pineSoot: '#43423E',
  minerals: ['#37566B', '#B63B2E', '#2F6357', '#9E6C3B', '#43423E'],
  modelMinerals: ['#B63B2E', '#2F6357', '#37566B', '#9E6C3B', '#43423E'],
  heatDots: ['#E3DDD1', '#C8C5BC', '#9FA39B', '#6A706A', '#3B3F3C', '#1D1E1C'],
  mat: '#D4DFD9', // Ru-ware pale sky-celadon exhibition mat
};

const PINE_DARK: SongPalette = {
  paper: '#161817',
  ink: '#EFEAE0',
  inkSoft: '#D1CBC0',
  secondary: '#A6A49C',
  muted: '#858881',
  rule: '#2F3431',
  ruleStrong: '#4A504C',
  frameOuter: '#5D645F',
  frameInner: '#393E3B',
  track: '#252927',
  cinnabar: '#D45746',
  azurite: '#6C94AE',
  celadon: '#60A291',
  ochre: '#CA9761',
  pineSoot: '#9AA09A',
  minerals: ['#6C94AE', '#D45746', '#60A291', '#CA9761', '#9AA09A'],
  modelMinerals: ['#D45746', '#60A291', '#6C94AE', '#CA9761', '#9AA09A'],
  heatDots: ['#232725', '#343A37', '#4F5954', '#78857E', '#AEBAB3', '#EFEAE0'],
  mat: '#0E1110',
};

// Cached procedural Xuan-paper fallback texture (used before xuan-paper.jpg finishes decoding or for subtle dark fiber)
const fallbackPaperCache: Partial<Record<'light' | 'dark', HTMLCanvasElement>> = {};

function getFallbackPaper(light: boolean): HTMLCanvasElement {
  const key = light ? 'light' : 'dark';
  const cached = fallbackPaperCache[key];
  if (cached) return cached;
  const off = document.createElement('canvas');
  off.width = 720;
  off.height = 720;
  const ctx = off.getContext('2d');
  if (ctx) {
    let seed = light ? 0x51a7f3 : 0x38c91d;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    if (light) {
      // Gentle Ru-ware celadon mist wash along bottom 16% matching xuan-paper.jpg
      const grad = ctx.createLinearGradient(0, 560, 0, 720);
      grad.addColorStop(0, 'rgba(192,209,202,0)');
      grad.addColorStop(1, 'rgba(182,201,194,0.32)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 560, 720, 160);
    }
    for (let i = 0; i < 2000; i++) {
      const x = rand() * 720;
      const y = rand() * 720;
      const r = 0.45 + rand() * 0.85;
      ctx.fillStyle = light
        ? `rgba(130,118,98,${(0.015 + rand() * 0.022).toFixed(3)})`
        : `rgba(235,230,218,${(0.01 + rand() * 0.016).toFixed(3)})`;
      ctx.fillRect(x, y, r, r);
    }
    ctx.lineCap = 'round';
    for (let i = 0; i < 120; i++) {
      const x = rand() * 720;
      const y = rand() * 720;
      const len = 8 + rand() * 22;
      const angle = rand() * Math.PI * 2;
      const curve = (rand() - 0.5) * 5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(
        x + Math.cos(angle) * len * 0.5 - Math.sin(angle) * curve,
        y + Math.sin(angle) * len * 0.5 + Math.cos(angle) * curve,
        x + Math.cos(angle) * len,
        y + Math.sin(angle) * len,
      );
      ctx.strokeStyle = light
        ? `rgba(145,134,114,${(0.026 + rand() * 0.03).toFixed(3)})`
        : `rgba(235,230,218,${(0.014 + rand() * 0.018).toFixed(3)})`;
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }
  }
  fallbackPaperCache[key] = off;
  return off;
}

function visibleTools(rows: TokenReport['byTool']) {
  return rows.filter((t) => t.tool !== 'openclaw');
}

function dotDate(iso: string): string {
  return iso ? iso.replaceAll('-', '.') : '';
}

function formatUsdWhole(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '$0';
  return '$' + Math.round(n).toLocaleString('en-US');
}

function formatTokensSpaced(n: number, lang: 'zh' | 'en'): string {
  const s = formatTokensCompact(n, lang);
  if (lang === 'zh') {
    return s.replace(/([0-9])([亿万])$/, '$1 $2');
  }
  return s;
}

interface AnalogyTier {
  min: number;
  zh: string;
  en: string;
}

const COST_ANALOGY_TIERS: readonly AnalogyTier[] = [
  { min: 300_000, zh: '相当于一线城市一套房的首付', en: 'Roughly a down payment on a metro apartment' },
  { min: 120_000, zh: '相当于一台顶配保时捷 Taycan', en: 'Roughly a top-spec Porsche Taycan' },
  { min: 40_000, zh: '相当于一台高配理想 / 特斯拉', en: 'Roughly a well-optioned EV' },
  { min: 10_000, zh: '相当于四台顶配 Mac Studio', en: 'Roughly four maxed-out Mac Studios' },
  { min: 2_500, zh: '相当于一台顶配 MacBook Pro', en: 'Roughly a top-spec MacBook Pro' },
  { min: 500, zh: '相当于一台全新 Mac mini', en: 'Roughly a brand-new Mac mini' },
  { min: 80, zh: '相当于两周精品手冲咖啡', en: 'Roughly two weeks of specialty coffee' },
  { min: 1, zh: '相当于几壶午后清茶', en: 'Roughly a few pots of afternoon tea' },
];

function findAnalogyIndex(usd: number): number {
  for (let i = 0; i < COST_ANALOGY_TIERS.length; i++) {
    if (usd >= COST_ANALOGY_TIERS[i].min) return i;
  }
  return COST_ANALOGY_TIERS.length - 1;
}

function totalCostAnalogy(usd: number, zh: boolean): string {
  if (!Number.isFinite(usd) || usd < 1) {
    return zh ? '尚未产生显著公开 API 估值' : 'Minimal estimated public API value';
  }
  const tier = COST_ANALOGY_TIERS[findAnalogyIndex(usd)];
  return zh ? tier.zh : tier.en;
}

function savedCostAnalogy(savedUsd: number, totalUsd: number, zh: boolean): string {
  if (!Number.isFinite(savedUsd) || savedUsd < 1) {
    return zh ? '这段时间缓存尚未派上用场' : 'Prompt cache has not kicked in yet';
  }
  const totalIdx = findAnalogyIndex(totalUsd);
  let savedIdx = findAnalogyIndex(savedUsd);
  // Keep top & bottom analogies vivid and distinct whenever both fall in the same tier
  if (savedIdx === totalIdx && savedIdx + 1 < COST_ANALOGY_TIERS.length) {
    savedIdx = totalIdx + 1;
  }
  const tier = COST_ANALOGY_TIERS[savedIdx];
  return zh ? tier.zh : tier.en;
}

function formatWan(n: number, zh: boolean): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (zh) {
    if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(2)} 亿`;
    if (n >= 10_000) {
      const wan = n / 10_000;
      if (wan >= 1000) return `${Math.round(wan).toLocaleString('en-US')} 万`;
      return `${wan.toFixed(1)} 万`;
    }
    return Math.round(n).toLocaleString('en-US');
  }
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString('en-US');
}

function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  if (h.length !== 6) return hex;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function paint(
  canvas: HTMLCanvasElement,
  key: Section,
  options: ArtOptions,
  pixels = 1440,
) {
  const { report: r, lang, light, privacy, hideCost } = options;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const c = ctx;
  canvas.width = canvas.height = pixels;
  c.save();
  c.scale(pixels / 720, pixels / 720);

  const zh = lang === 'zh';
  const T = light ? XUAN_LIGHT : PINE_DARK;
  const local = r.localDetail ?? r;
  const detail = localOnly.includes(key);
  const data = detail ? local : r;
  const s = data.summary;
  const days = data.dailySeries;
  const { meta } = data;
  const rootAcct = r.meta.account;
  const cult = resolveCultivationStatus(r.summary.totalTokens);
  const yearLabel = (r.meta.endDate || '2026').slice(0, 4);
  const footerLink =
    options.footerLink === undefined ? DEFAULT_FOOTER_LINK : options.footerLink.trim();

  const selectedToolLabel =
    meta.selectedTool && meta.selectedTool !== 'openclaw'
      ? getToolLabel(meta.selectedTool)
      : '';

  const fmt = (n: number) => formatTokensSpaced(n, lang);
  const exact = (n: number) => formatExactInt(n);
  const pct = (n: number) => formatPercent(n, 1);
  const dayLabel = (n: number) => n + (zh ? ' 天' : n === 1 ? ' day' : ' days');
  const dateShort = (v: string) => (v ? shortDay(v, lang) : '—');
  const left = 50;
  const right = 670;
  const span = right - left; // 620

  function fitFont(
    value: string,
    size: number,
    weight: number,
    limit: number,
    fontFace = BODY_SERIF,
  ) {
    c.font = `${weight} ${size}px ${fontFace}`;
    const w = c.measureText(value).width;
    if (w > limit && w > 0) {
      const scaled = Math.max(10.5, Math.floor((size * limit) / w));
      c.font = `${weight} ${scaled}px ${fontFace}`;
    }
  }

  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    fill = T.ink,
    weight = 400,
    align: CanvasTextAlign = 'left',
    limit = span,
    fontFace = BODY_SERIF,
  ) {
    fitFont(value, size, weight, limit, fontFace);
    c.fillStyle = fill;
    c.textBaseline = 'alphabetic';
    c.textAlign = align;
    c.fillText(value, x, y);
  }

  function rule(y: number, x = left, len = span, strong = false) {
    c.fillStyle = strong ? T.ruleStrong : T.rule;
    c.fillRect(x, y, len, strong ? 1.05 : 0.75);
  }

  function dot(x: number, y: number, rad: number, fill: string) {
    c.beginPath();
    c.arc(x, y, rad, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }

  // ==================== SONG WOODBLOCK DOUBLE BORDER & KEY-FRET CORNERS ====================
  function drawSongFrame() {
    const o = 18; // outer border inset
    const i = 23.5; // inner border inset
    const k = 22; // corner flourish arm length from outer edge

    c.save();
    c.lineCap = 'square';
    c.lineJoin = 'miter';

    // Outer frame straight spans stopping cleanly at the 4 corner scrolls
    c.strokeStyle = T.frameOuter;
    c.lineWidth = 1.05;
    c.beginPath();
    // Top
    c.moveTo(o + k, o);
    c.lineTo(720 - o - k, o);
    // Bottom
    c.moveTo(o + k, 720 - o);
    c.lineTo(720 - o - k, 720 - o);
    // Left
    c.moveTo(o, o + k);
    c.lineTo(o, 720 - o - k);
    // Right
    c.moveTo(720 - o, o + k);
    c.lineTo(720 - o, 720 - o - k);
    c.stroke();

    // Inner frame straight spans
    c.strokeStyle = T.frameInner;
    c.lineWidth = 0.75;
    c.beginPath();
    c.moveTo(o + k, i);
    c.lineTo(720 - o - k, i);
    c.moveTo(o + k, 720 - i);
    c.lineTo(720 - o - k, 720 - i);
    c.moveTo(i, o + k);
    c.lineTo(i, 720 - o - k);
    c.moveTo(720 - i, o + k);
    c.lineTo(720 - i, 720 - o - k);
    c.stroke();

    // Delicate symmetrical Song woodblock 拐子回纹 corner flourishes
    const corners: [number, number, number, number][] = [
      [o, o, 1, 1],
      [720 - o, o, -1, 1],
      [o, 720 - o, 1, -1],
      [720 - o, 720 - o, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      const p = (lx: number, ly: number): [number, number] => [cx + dx * lx, cy + dy * ly];
      const gap = i - o; // 5.5

      c.strokeStyle = T.frameOuter;
      c.lineWidth = 1.0;
      c.beginPath();
      // Outer corner bracket wrapping inward like a Song woodblock folio scroll
      c.moveTo(...p(k, 0));
      c.lineTo(...p(0, 0));
      c.lineTo(...p(0, k));
      // Inner step-fret hook
      c.moveTo(...p(k, gap));
      c.lineTo(...p(13, gap));
      c.lineTo(...p(13, 13));
      c.lineTo(...p(gap, 13));
      c.lineTo(...p(gap, k));
      c.stroke();

      // Tiny inner corner jewel square
      c.strokeStyle = T.frameInner;
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(...p(4.2, 4.2));
      c.lineTo(...p(9.6, 4.2));
      c.lineTo(...p(9.6, 9.6));
      c.lineTo(...p(4.2, 9.6));
      c.closePath();
      c.stroke();

      // Fine connecting ticks linking outer & inner lines cleanly at k
      c.strokeStyle = T.frameOuter;
      c.lineWidth = 0.85;
      c.beginPath();
      c.moveTo(...p(k, 0));
      c.lineTo(...p(k, gap));
      c.moveTo(...p(0, k));
      c.lineTo(...p(gap, k));
      c.stroke();
    }
    c.restore();
  }

  // ==================== CUSTOM TAPERED WATERCOLOR INK-BRUSH STROKE ====================
  function drawInkBrushStroke(
    x: number,
    y: number,
    length: number,
    maxThickness: number,
    color: string,
    seedNum: number,
  ) {
    if (length <= 3) return;
    let seed = (seedNum * 2654435761) >>> 0;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const steps = Math.max(24, Math.min(72, Math.round(length / 7)));
    const phase1 = rand() * Math.PI * 2;
    const phase2 = rand() * Math.PI * 2;

    const buildRibbon = (scaleW: number, yShift: number, lengthMult: number) => {
      const topPts: [number, number][] = [];
      const botPts: [number, number][] = [];
      const effLen = length * lengthMult;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = x + t * effLen;
        // Organic ink-brush envelope: rounded wet entry, gentle hand pressure wave, graceful dry taper to tip
        let env: number;
        if (t < 0.035) {
          env = Math.sqrt(t / 0.035) * 0.92;
        } else if (t < 0.62) {
          const u = (t - 0.035) / 0.585;
          env =
            0.94 -
            0.22 * u +
            0.09 * Math.sin(u * Math.PI * 3.1 + phase1) +
            0.05 * Math.cos(u * Math.PI * 6.3 + phase2);
        } else {
          const u = (t - 0.62) / 0.38;
          env = 0.72 * Math.pow(1 - u, 1.55);
        }
        const halfH = Math.max(0.18, (maxThickness * scaleW * env) / 2);
        const drift =
          yShift +
          0.42 * Math.sin(t * Math.PI * 2.4 + phase1) +
          0.22 * Math.sin(t * Math.PI * 5.2 + phase2);
        topPts.push([px, y + drift - halfH]);
        botPts.push([px, y + drift + halfH]);
      }

      c.beginPath();
      c.moveTo(topPts[0][0], topPts[0][1]);
      for (let i = 1; i < topPts.length; i++) {
        c.lineTo(topPts[i][0], topPts[i][1]);
      }
      for (let i = botPts.length - 1; i >= 0; i--) {
        c.lineTo(botPts[i][0], botPts[i][1]);
      }
      c.closePath();
    };

    c.save();
    // Pass 1: Soft outer watercolor bleed halo
    buildRibbon(1.36, 0.25, 1.0);
    c.fillStyle = hexToRgba(color, light ? 0.18 : 0.22);
    c.fill();

    // Pass 2: Main mineral pigment body
    buildRibbon(1.0, 0, 0.99);
    const bodyGrad = c.createLinearGradient(x, y, x + length, y);
    bodyGrad.addColorStop(0, hexToRgba(color, light ? 0.88 : 0.9));
    bodyGrad.addColorStop(0.65, hexToRgba(color, light ? 0.78 : 0.82));
    bodyGrad.addColorStop(1, hexToRgba(color, light ? 0.22 : 0.28));
    c.fillStyle = bodyGrad;
    c.fill();

    // Pass 3: Concentrated pigment core spine (left 75% where brush presses down)
    buildRibbon(0.46, -0.2, 0.76);
    c.fillStyle = hexToRgba(color, light ? 0.42 : 0.48);
    c.fill();
    c.restore();
  }

  // ==================== SONG ART PLATE COMPOSITORS (WITH PROCEDURAL FALLBACK) ====================
  function drawProceduralMountains(
    x: number,
    y: number,
    w: number,
    h: number,
    alpha: number,
  ) {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();

    const layers: {
      pts: [number, number][];
      fillTop: string;
      fillBot: string;
    }[] = [
      {
        pts: [
          [0, 0.78],
          [0.16, 0.62],
          [0.34, 0.68],
          [0.54, 0.46],
          [0.72, 0.26],
          [0.86, 0.42],
          [1.0, 0.34],
        ],
        fillTop: light ? `rgba(142,167,158,${(0.3 * alpha).toFixed(3)})` : `rgba(130,164,154,${(0.24 * alpha).toFixed(3)})`,
        fillBot: light ? 'rgba(195,212,205,0)' : 'rgba(130,164,154,0)',
      },
      {
        pts: [
          [0, 0.86],
          [0.18, 0.72],
          [0.42, 0.78],
          [0.64, 0.56],
          [0.78, 0.42],
          [0.92, 0.58],
          [1.0, 0.52],
        ],
        fillTop: light ? `rgba(104,129,122,${(0.34 * alpha).toFixed(3)})` : `rgba(148,178,169,${(0.26 * alpha).toFixed(3)})`,
        fillBot: light ? 'rgba(182,199,192,0)' : 'rgba(148,178,169,0)',
      },
      {
        pts: [
          [0, 0.94],
          [0.14, 0.78],
          [0.36, 0.88],
          [0.58, 0.76],
          [0.82, 0.82],
          [1.0, 0.72],
        ],
        fillTop: light ? `rgba(74,94,88,${(0.26 * alpha).toFixed(3)})` : `rgba(166,192,184,${(0.22 * alpha).toFixed(3)})`,
        fillBot: light ? 'rgba(170,188,181,0)' : 'rgba(166,192,184,0)',
      },
    ];

    for (const layer of layers) {
      c.beginPath();
      c.moveTo(x, y + h);
      layer.pts.forEach(([nx, ny], idx) => {
        const px = x + nx * w;
        const py = y + ny * h;
        if (idx === 0) c.lineTo(px, py);
        else {
          const [pnx, pny] = layer.pts[idx - 1];
          const ppx = x + pnx * w;
          const ppy = y + pny * h;
          const mx = (ppx + px) / 2;
          c.quadraticCurveTo(ppx + (mx - ppx) * 0.65, ppy, mx, (ppy + py) / 2);
          c.quadraticCurveTo(px - (px - mx) * 0.65, py, px, py);
        }
      });
      c.lineTo(x + w, y + h);
      c.closePath();
      const g = c.createLinearGradient(0, y + h * 0.2, 0, y + h);
      g.addColorStop(0, layer.fillTop);
      g.addColorStop(1, layer.fillBot);
      c.fillStyle = g;
      c.fill();
    }
    c.restore();
  }

  function drawMountainsWash(
    x: number,
    y: number,
    w: number,
    h: number,
    alpha = 0.84,
    mode: 'full' | 'right-corner' | 'low-mist' = 'full',
  ) {
    const plate = getProcessedSongPlate(
      mode === 'right-corner' ? 'mountains-corner' : 'mountains',
      light,
    );
    if (!plate) {
      drawProceduralMountains(x, y, w, h, alpha);
      return;
    }
    c.save();
    c.beginPath();
    // Clip cleanly inside the inner Song frame so mist never bleeds past the border
    c.rect(25, 25, 670, 670);
    c.clip();
    c.globalAlpha = alpha;
    c.globalCompositeOperation = light ? 'multiply' : 'source-over';
    if (mode === 'low-mist') {
      // Draw full feathered plate slightly lowered so top edge stays 100% seamlessly dissolved
      c.drawImage(plate, 0, 0, plate.width, plate.height, x, y - h * 0.18, w, h * 1.18);
    } else {
      c.drawImage(plate, 0, 0, plate.width, plate.height, x, y, w, h);
    }
    c.restore();
  }

  function drawProceduralBooks(x: number, y: number, w: number, h: number) {
    const colors = [
      '#D6C5A4',
      '#A8C0B8',
      '#6E8EA6',
      '#CEAC80',
      '#E2D6BE',
      '#C45949',
      '#9EB6B0',
      '#C9A473',
      '#6C8BA3',
      '#D7C7A8',
      '#C05444',
      '#9EB7B1',
      '#C7A474',
    ];
    const count = 20;
    const step = w / count;
    c.save();
    for (let i = 0; i < count; i++) {
      const bx = x + i * step + 1.5;
      const bw = Math.max(8, step - 3);
      const bh = h * (0.76 + ((i * 7 + 3) % 5) * 0.045);
      const by = y + h - bh;
      c.fillStyle = colors[i % colors.length];
      c.globalAlpha = light ? 0.85 : 0.78;
      c.fillRect(bx, by, bw, bh);
      c.strokeStyle = light ? 'rgba(65,58,48,0.45)' : 'rgba(225,220,208,0.3)';
      c.lineWidth = 0.8;
      c.strokeRect(bx + 0.4, by + 0.4, bw - 0.8, bh - 0.8);
      // Thread-binding stitch lines
      for (const frac of [0.22, 0.48, 0.74]) {
        c.beginPath();
        c.moveTo(bx + 2, by + bh * frac);
        c.lineTo(bx + bw - 2, by + bh * frac);
        c.stroke();
      }
    }
    c.restore();
  }

  function drawBooksFrieze(cx: number, topY: number, maxW: number, maxH: number) {
    const plate = getProcessedSongPlate('books', light);
    if (!plate) {
      const fw = Math.min(maxW, maxH * 2.9);
      drawProceduralBooks(cx - fw / 2, topY, fw, maxH);
      return;
    }
    const aspect = plate.width / Math.max(1, plate.height);
    let drawW = maxW;
    let drawH = drawW / aspect;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * aspect;
    }
    const dx = cx - drawW / 2;
    const dy = topY + (maxH - drawH) / 2;
    c.save();
    c.globalCompositeOperation = light ? 'multiply' : 'source-over';
    c.globalAlpha = light ? 0.96 : 0.94;
    c.drawImage(plate, dx, dy, drawW, drawH);
    c.restore();
  }

  // ==================== SHARED OPEN EDITORIAL HELPERS (ZERO SAAS BOXES) ====================
  function drawUnboxedStats(items: [string, string, string?][], topY = 516, height = 104) {
    rule(topY, left, span, false);
    const width = span / items.length;
    items.forEach(([label, value, subNote], i) => {
      const x = left + i * width + (i > 0 ? 18 : 0);
      if (i > 0) {
        c.fillStyle = T.rule;
        c.fillRect(left + i * width, topY + 18, 0.8, height - 28);
      }
      text(label, x, topY + 32, 14.5, T.muted, 400, 'left', width - 22, SONG_SERIF);
      text(value, x, topY + (subNote ? 70 : 76), 30, T.ink, 400, 'left', width - 22, HERO_SERIF);
      if (subNote) {
        text(subNote, x, topY + 95, 13, T.secondary, 400, 'left', width - 22, BODY_SERIF);
      }
    });
  }

  function heroVolumeGeneric(
    n: number,
    note: string,
    unitColor = T.cinnabar,
    numSize = 84,
    suffix = 'Tokens',
  ) {
    const { value, unit } = splitVolume(n, lang);
    const unitSize = Math.round(numSize * 0.68);
    const tokSize = Math.round(numSize * 0.34);

    c.font = `400 ${numSize}px ${HERO_SERIF}`;
    const vw = c.measureText(value).width;
    c.font = `400 ${unitSize}px ${SONG_SERIF}`;
    const uw = unit ? c.measureText(unit).width : 0;
    c.font = `400 ${tokSize}px ${BODY_SERIF}`;
    const tw = suffix ? c.measureText(suffix).width : 0;
    const gap1 = unit ? 8 : 0;
    const gap2 = suffix ? 12 : 0;
    const totalW = vw + gap1 + uw + gap2 + tw;
    const scale = totalW > span ? span / totalW : 1;

    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    let curX = left;

    c.font = `400 ${Math.floor(numSize * scale)}px ${HERO_SERIF}`;
    c.fillStyle = T.ink;
    c.fillText(value, curX, 206);
    curX += c.measureText(value).width;

    if (unit) {
      curX += gap1 * scale;
      c.font = `400 ${Math.floor(unitSize * scale)}px ${SONG_SERIF}`;
      c.fillStyle = unitColor;
      c.fillText(unit, curX, 204);
      curX += c.measureText(unit).width;
    }

    if (suffix) {
      curX += gap2 * scale;
      c.font = `400 ${Math.floor(tokSize * scale)}px ${BODY_SERIF}`;
      c.fillStyle = T.secondary;
      c.fillText(suffix, curX, 204);
    }

    text(note, left, 240, 15.5, T.inkSoft, 400, 'left', span, BODY_SERIF);
  }

  function heroTextGeneric(value: string, note: string, size = 78, fill = T.ink) {
    text(value, left, 206, size, fill, 400, 'left', span, HERO_SERIF);
    text(note, left, 242, 15.5, T.inkSoft, 400, 'left', span, BODY_SERIF);
  }

  // Serene Song ink-wash chart (smooth mountain-wash area or tapered ink columns, zero SaaS box)
  function plotSong(
    values: number[],
    top: number,
    bottom: number,
    accent: string,
    bars = false,
    highlight = -1,
    callout?: string,
  ) {
    if (!values.length) return;
    const max = values.reduce((a, v) => Math.max(a, v), 1);
    const hi = highlight === -2 ? -1 : highlight < 0 ? values.indexOf(max) : highlight;

    // Very subtle horizontal Xuan guide lines
    for (let j = 0; j < 4; j++) {
      const gy = top + ((bottom - top) * j) / 3;
      c.save();
      c.strokeStyle = j === 3 ? T.ruleStrong : T.rule;
      c.lineWidth = j === 3 ? 0.9 : 0.65;
      if (j < 3) c.setLineDash([2, 6]);
      c.beginPath();
      c.moveTo(left, gy);
      c.lineTo(right, gy);
      c.stroke();
      c.restore();
    }

    const height = bottom - top;
    const x = (i: number) =>
      bars || values.length === 1
        ? left + (span * (i + 0.5)) / values.length
        : left + (span * i) / (values.length - 1);
    const y = (i: number) => bottom - (values[i] / max) * height;

    if (bars || values.length === 1) {
      const width = Math.max(2.5, Math.min(44, (span / values.length) * 0.62));
      values.forEach((n, i) => {
        if (n <= 0) return;
        const barH = Math.max(2.5, (height * n) / max);
        const by = bottom - barH;
        const bx = x(i) - width / 2;
        const grad = c.createLinearGradient(0, by, 0, bottom);
        const col = i === hi ? T.cinnabar : accent;
        grad.addColorStop(0, hexToRgba(col, light ? 0.82 : 0.86));
        grad.addColorStop(1, hexToRgba(col, light ? 0.24 : 0.3));
        c.fillStyle = grad;
        c.fillRect(bx, by, width, barH);
      });
      if (hi >= 0 && hi < values.length && values[hi] > 0) {
        const hx = x(hi);
        const hy = y(hi);
        dot(hx, Math.max(top - 6, hy - 8), 3.4, T.cinnabar);
        if (callout) {
          const clampedX = Math.max(left + 58, Math.min(right - 58, hx));
          text(callout, clampedX, Math.max(top - 14, hy - 16), 13.5, T.cinnabar, 400, 'center', 140, BODY_SERIF);
        }
      }
    } else {
      const trace = () => {
        c.beginPath();
        c.moveTo(x(0), y(0));
        for (let i = 1; i < values.length; i++) {
          const x0 = x(i - 1);
          const y0 = y(i - 1);
          const x1 = x(i);
          const y1 = y(i);
          const k = (x1 - x0) * 0.38;
          c.bezierCurveTo(x0 + k, y0, x1 - k, y1, x1, y1);
        }
      };

      // Translucent Ru-ware celadon / mineral ink-wash mountain fill
      trace();
      c.lineTo(x(values.length - 1), bottom);
      c.lineTo(x(0), bottom);
      c.closePath();
      const wash = c.createLinearGradient(0, top, 0, bottom);
      wash.addColorStop(0, hexToRgba(accent, light ? 0.24 : 0.28));
      wash.addColorStop(1, hexToRgba(accent, 0.01));
      c.fillStyle = wash;
      c.fill();

      // Delicate fine ink ridge stroke
      trace();
      c.lineWidth = 1.85;
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.strokeStyle = accent;
      c.stroke();

      if (hi >= 0 && hi < values.length && values[hi] > 0) {
        const hx = x(hi);
        const hy = y(hi);
        c.save();
        c.strokeStyle = hexToRgba(T.cinnabar, 0.45);
        c.lineWidth = 0.9;
        c.setLineDash([2, 4]);
        c.beginPath();
        c.moveTo(hx, hy + 6);
        c.lineTo(hx, bottom);
        c.stroke();
        c.restore();
        dot(hx, hy, 4.4, T.cinnabar);
        dot(hx, hy, 1.6, T.paper);
        if (callout) {
          const clampedX = Math.max(left + 58, Math.min(right - 58, hx));
          text(callout, clampedX, Math.max(top - 12, hy - 14), 13.5, T.cinnabar, 400, 'center', 150, BODY_SERIF);
        }
      }
    }
  }

  function ringSong(
    cx: number,
    cy: number,
    radius: number,
    segments: number[],
    weight: number,
    colors: readonly string[],
  ) {
    c.beginPath();
    c.arc(cx, cy, radius, 0, Math.PI * 2);
    c.strokeStyle = T.track;
    c.lineWidth = weight;
    c.stroke();
    let a = -Math.PI / 2;
    const positive = segments.filter((f) => f > 0.0005).length;
    segments.forEach((fraction, i) => {
      if (fraction <= 0.0005) return;
      const sweep = fraction * Math.PI * 2;
      const gap = positive > 1 ? Math.min(0.026, sweep * 0.08) : 0;
      const end = a + sweep;
      c.beginPath();
      c.arc(cx, cy, radius, a + gap * 0.5, end - gap * 0.5);
      c.strokeStyle = colors[i % colors.length];
      c.lineWidth = weight;
      c.lineCap = 'butt';
      c.stroke();
      a = end;
    });
  }

  function labelEnds(first: string, last: string, y: number, mid?: string) {
    text(first, left, y, 13.5, T.muted, 400, 'left', 190, BODY_SERIF);
    if (mid) text(mid, 360, y, 13.5, T.muted, 400, 'center', 160, BODY_SERIF);
    text(last, right, y, 13.5, T.muted, 400, 'right', 190, BODY_SERIF);
  }

  // ==================== SHARED SONG XUAN-PAPER CANVAS & MASTHEAD ====================
  c.fillStyle = T.paper;
  c.fillRect(0, 0, 720, 720);

  const plates = getSongPlates();
  if (plates.xuanPaper) {
    c.save();
    if (light) {
      c.globalAlpha = 0.94;
      c.drawImage(plates.xuanPaper, 0, 0, 720, 720);
    } else {
      c.globalCompositeOperation = 'screen';
      c.globalAlpha = 0.04;
      c.drawImage(plates.xuanPaper, 0, 0, 720, 720);
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
      c.drawImage(getFallbackPaper(false), 0, 0);
    }
    c.restore();
  } else {
    c.drawImage(getFallbackPaper(light), 0, 0);
  }

  // Song woodblock double outer border + corner scrolls
  drawSongFrame();

  // Top Masthead: 「赛博修仙  2026 年度记」 — ZERO top-right cinnabar chop seal!
  const brand = zh ? '赛博修仙' : 'Cyber Cultivation';
  text(brand, left, 60, 27, T.ink, 500, 'left', 260, SONG_SERIF);
  c.font = `500 27px ${SONG_SERIF}`;
  const brandW = Math.min(260, c.measureText(brand).width);
  const yearNote = zh
    ? selectedToolLabel
      ? `${yearLabel} 年度记 · ${selectedToolLabel}`
      : `${yearLabel} 年度记`
    : selectedToolLabel
      ? `${yearLabel} Annual Record · ${selectedToolLabel}`
      : `${yearLabel} Annual Record`;
  text(yearNote, left + brandW + 12, 59, 18.5, T.inkSoft, 400, 'left', span - brandW - 16, BODY_SERIF);
  rule(82, left, span, true);

  // Section Title Line — NO 01·..06· numbering prefix, left-aligned on ALL cards!
  const dynamicTitle =
    key === 'models'
      ? zh
        ? `模型排行 · 共 ${data.byModel.length} 款模型`
        : `Model Ranking · ${data.byModel.length} Models`
      : titles[key][zh ? 0 : 1];
  text(dynamicTitle, left, 114, 20.5, T.inkSoft, 400, 'left', span, SONG_SERIF);

  const weekly = days.length > 70;
  const grouped = groupActivity(days, weekly ? 'week' : 'day');

  // ==================== 6 FLAGSHIP SONG CARDS + 18 OPTIONAL CARDS ====================
  if (key === 'total') {
    // CARD 1 — 年度总量
    // Monumental classical serif hero (e.g. "1,234.5 亿", ~210px on 1440) + noticeably SMALLER refined serif `Tokens` (~56px on 1440)
    const { value, unit } = splitVolume(s.totalTokens, lang);
    const numSize = 106; // 212px on 1440×1440 — jumps out unmistakably even at 110px Moments thumbnail
    const unitSize = 66; // 132px on 1440×1440
    const tokSize = 28; // 56px on 1440×1440 (~26% of numeral, refined light serif)
    const gap1 = unit ? 8 : 0;
    const gap2 = 12;

    c.font = `600 ${numSize}px ${HERO_SERIF}`;
    const vw = c.measureText(value).width;
    c.font = `400 ${unitSize}px ${SONG_SERIF}`;
    const uw = unit ? c.measureText(unit).width : 0;
    c.font = `400 ${tokSize}px ${BODY_SERIF}`;
    const tw = c.measureText('Tokens').width;
    const totalW = vw + gap1 + uw + gap2 + tw;
    const targetMax = span * 0.96;
    const scale = totalW > targetMax ? targetMax / totalW : 1;

    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    let curX = left;
    c.font = `600 ${Math.floor(numSize * scale)}px ${HERO_SERIF}`;
    c.fillStyle = T.ink;
    c.fillText(value, curX, 206);
    curX += c.measureText(value).width;

    if (unit) {
      curX += gap1 * scale;
      c.font = `400 ${Math.floor(unitSize * scale)}px ${SONG_SERIF}`;
      c.fillStyle = T.ink;
      c.fillText(unit, curX, 204);
      curX += c.measureText(unit).width;
    }

    curX += gap2 * scale;
    c.font = `400 ${Math.floor(tokSize * scale)}px ${BODY_SERIF}`;
    c.fillStyle = T.secondary;
    c.fillText('Tokens', curX, 204);

    // Clean 2 lines below hero
    const books100k = s.totalTokens / 133_333;
    const booksStr =
      books100k >= 10_000
        ? `${(books100k / 10_000).toFixed(1)} 万册`
        : `${Math.max(1, Math.round(books100k)).toLocaleString('en-US')} 册`;
    text(
      zh
        ? `${exact(s.totalTokens)} Tokens · 活跃日均 ${fmt(r.insights.avgTokensPerActiveDay)}`
        : `${exact(s.totalTokens)} Tokens · Avg ${fmt(r.insights.avgTokensPerActiveDay)} / active day`,
      left,
      238,
      15,
      T.inkSoft,
      400,
      'left',
      span,
      SONG_SERIF,
    );
    text(
      zh
        ? `相当于 ${booksStr}十万字长篇书`
        : `Roughly ${formatWan(books100k, false)} full-length 100K-word books`,
      left,
      263,
      15,
      T.inkSoft,
      400,
      'left',
      span,
      SONG_SERIF,
    );

    // Three unboxed entries with custom tapered watercolor mineral ink-brush strokes (ZERO OpenClaw!)
    const tools = visibleTools(data.byTool).slice(0, 3);
    const maxToolTok = Math.max(1, tools[0]?.totalTokens ?? 1);
    const brushColors = [T.azurite, T.cinnabar, T.celadon];

    if (tools.length > 0) {
      tools.forEach((t, i) => {
        const rowY = 304 + i * 42;
        const label = getToolLabel(t.tool);
        const volStr = fmt(t.totalTokens);
        const shareStr = pct(t.tokenShare);

        c.textBaseline = 'alphabetic';
        c.textAlign = 'left';
        c.font = `400 17.5px ${BODY_SERIF}`;
        c.fillStyle = T.ink;
        c.fillText(label, left, rowY);
        const lw = c.measureText(label).width;

        c.font = `400 17.5px ${BODY_SERIF}`;
        c.fillStyle = T.ink;
        c.fillText(volStr, left + lw + 14, rowY);
        const vw2 = c.measureText(volStr).width;

        c.font = `400 16px ${BODY_SERIF}`;
        c.fillStyle = T.secondary;
        c.fillText(shareStr, left + lw + 14 + vw2 + 12, rowY);

        // Tapered watercolor mineral ink-brush stroke right beneath text
        const lenFrac =
          tools.length === 1
            ? 0.78
            : Math.max(0.18, 0.12 + 0.64 * (t.totalTokens / maxToolTok));
        drawInkBrushStroke(
          left,
          rowY + 11,
          span * lenFrac,
          5.4,
          brushColors[i % brushColors.length],
          101 + i * 37,
        );
      });
    }

    // Lower section: Ru-ware celadon distant mountains + ascending cultivation ridge
    drawMountainsWash(25, 428, 670, 214, 0.84, 'full');

    const milestones =
      r.summary.totalTokens >= 30_000_000_000
        ? [
            { label: zh ? '合体 1,000 亿' : 'Body Int. 100B', tokens: 100_000_000_000 },
            { label: zh ? '大乘 3,000 亿' : 'Mahayana 300B', tokens: 300_000_000_000 },
            { label: zh ? '渡劫 6,000 亿' : 'Tribulation 600B', tokens: 600_000_000_000 },
            { label: zh ? '飞升 10,000 亿' : 'Ascension 1T', tokens: 1_000_000_000_000 },
          ]
        : [
            CULTIVATION_TIERS[Math.max(0, cult.current.level - 1)],
            CULTIVATION_TIERS[Math.min(10, cult.current.level)],
            CULTIVATION_TIERS[Math.min(10, cult.current.level + 1)],
            CULTIVATION_TIERS[10],
          ].map((tier) => ({
            label: `${zh ? tier.realmZh.replace(/[期境]$/, '') : tier.realmEn} ${fmt(tier.minTokens)}`,
            tokens: tier.minTokens,
          }));

    // Ascending ridge curve coordinates rising gracefully left-to-right across the peaks
    const ridgeAnchors: [number, number][] = [
      [left + 4, 588],
      [left + span * 0.13, 582], // milestone 0
      [left + span * 0.46, 556], // milestone 1
      [left + span * 0.71, 522], // milestone 2
      [left + span * 0.92, 488], // milestone 3
      [right - 4, 480],
    ];

    const ridgeYAtX = (px: number): number => {
      for (let i = 0; i < ridgeAnchors.length - 1; i++) {
        const [x0, y0] = ridgeAnchors[i];
        const [x1, y1] = ridgeAnchors[i + 1];
        if (px <= x1) {
          const u = x1 > x0 ? Math.max(0, Math.min(1, (px - x0) / (x1 - x0))) : 0;
          const sU = u * u * (3 - 2 * u);
          return y0 + (y1 - y0) * sU;
        }
      }
      return ridgeAnchors[ridgeAnchors.length - 1][1];
    };

    // Draw delicate fine ink ridge contour
    c.save();
    c.beginPath();
    for (let px = left + 4; px <= right - 4; px += 4) {
      const py = ridgeYAtX(px);
      if (px === left + 4) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.strokeStyle = hexToRgba(T.inkSoft, light ? 0.56 : 0.62);
    c.lineWidth = 1.35;
    c.stroke();
    c.restore();

    const mX = [
      ridgeAnchors[1][0],
      ridgeAnchors[2][0],
      ridgeAnchors[3][0],
      ridgeAnchors[4][0],
    ];

    // Map user's current totalTokens onto the piecewise milestone ridge
    const markerXFor = (val: number) => {
      if (val <= milestones[0].tokens) {
        const frac = milestones[0].tokens > 0 ? Math.max(0, val / milestones[0].tokens) : 0;
        return left + 16 + frac * (mX[0] - (left + 16));
      }
      if (val >= milestones[3].tokens) return mX[3];
      for (let i = 0; i < 3; i++) {
        const a = milestones[i].tokens;
        const b = milestones[i + 1].tokens;
        if (val <= b) {
          const localFrac = b > a ? (val - a) / (b - a) : 0;
          return mX[i] + localFrac * (mX[i + 1] - mX[i]);
        }
      }
      return mX[3];
    };

    const userX = markerXFor(r.summary.totalTokens);
    const userY = ridgeYAtX(userX);
    const ascPct = Math.min(100, (r.summary.totalTokens / ASCENSION_TOKENS) * 100);

    // Draw milestone labels with collision-free placement against cinnabar user callout
    milestones.forEach((m, i) => {
      const mx = mX[i];
      const my = ridgeYAtX(mx);
      dot(mx, my, 2.2, hexToRgba(T.inkSoft, 0.72));
      const align: CanvasTextAlign = i === 0 ? 'left' : i === 3 ? 'right' : 'center';
      const labelX = i === 0 ? Math.max(left, mx - 36) : i === 3 ? Math.min(right, mx + 22) : mx;
      const nearUser = Math.abs(mx - userX) < 92;
      const putBelow = i === 0 || (nearUser && i < 3);
      const ly = putBelow ? my + 20 : my - 13;
      text(m.label, labelX, ly, 12.5, T.inkSoft, 400, align, 140, SONG_SERIF);
    });

    // Luminous matte cinnabar dot for user's current position
    dot(userX, userY, 7.0, hexToRgba(T.paper, 0.85));
    dot(userX, userY, 4.6, T.cinnabar);
    const calloutX = Math.max(left + 68, Math.min(right - 68, userX));
    c.save();
    c.shadowColor = hexToRgba(T.paper, 0.9);
    c.shadowBlur = 4;
    text(
      `${fmt(r.summary.totalTokens)} (${ascPct.toFixed(1)}%)`,
      calloutX,
      userY - 15,
      13.5,
      T.ink,
      600,
      'center',
      170,
      BODY_SERIF,
    );
    c.restore();

    // Crisp horizontal bottom cultivation caption
    const realmClean = cult.current.realmZh.replace(/[期境]$/, '');
    const captionZh =
      r.summary.totalTokens >= ASCENSION_TOKENS
        ? `若以修仙计，已越 10,000 亿飞升 · 前路仍阔`
        : `若以修仙计，相当于${realmClean}${cult.stageZh} · ${ascPct >= 60 ? '距 10,000 亿飞升在望' : '距 10,000 亿飞升尚远'}`;
    const captionEn =
      r.summary.totalTokens >= ASCENSION_TOKENS
        ? `Cultivation rank: Past 1T Ascension`
        : `Cultivation rank: ${cult.current.realmEn} (${cult.stageEn}) · ${ascPct.toFixed(1)}% to 1T Ascension`;
    text(zh ? captionZh : captionEn, 360, 628, 13.5, T.inkSoft, 400, 'center', span, SONG_SERIF);
  } else if (key === 'value') {
    // CARD 2 — 美元折算与缓存省金 (LEFT-ALIGNED, TWO MONUMENTAL UNBOXED BLOCKS)
    const ls = local.summary;
    const uncached = Math.max(ls.uncachedCostUsd, ls.totalCostUsd);
    const saved = Math.max(0, ls.cacheSavedUsd);

    // Delicate misty celadon wash along very bottom edge
    drawMountainsWash(25, 514, 670, 128, 0.34, 'low-mist');

    if (!hideCost && uncached > 0) {
      // TOP BLOCK: 折算共计多少钱
      text(
        zh ? '按公开 API 折算共计' : 'Estimated public API value (uncached)',
        left,
        166,
        17.5,
        T.secondary,
        400,
        'left',
        span,
        SONG_SERIF,
      );
      // Giant classical serif dollar figure (~192px on 1440×1440!)
      text(formatUsdWhole(uncached), left, 274, 96, T.ink, 600, 'left', span, HERO_SERIF);
      text(
        totalCostAnalogy(uncached, zh),
        left,
        326,
        19,
        T.inkSoft,
        400,
        'left',
        span,
        SONG_SERIF,
      );

      // Single hair-thin Song horizontal rule separating top and bottom monumental blocks
      rule(368, left, span, true);

      // BOTTOM BLOCK: 缓存省下多少钱
      text(
        zh ? '提示词缓存省下' : 'Saved by prompt cache',
        left,
        416,
        17.5,
        T.secondary,
        400,
        'left',
        260,
        SONG_SERIF,
      );
      text(
        zh
          ? `缓存命中率 ${pct(ls.cacheHitRate)} · 免重读 ${fmt(ls.cacheReadTokens)}`
          : `Cache hit ${pct(ls.cacheHitRate)} · Skipped ${fmt(ls.cacheReadTokens)}`,
        right,
        416,
        14.5,
        T.muted,
        400,
        'right',
        360,
        SONG_SERIF,
      );
      // Giant cinnabar classical serif dollar figure (~192px on 1440×1440!)
      text(formatUsdWhole(saved), left, 524, 96, T.cinnabar, 600, 'left', span, HERO_SERIF);
      text(
        savedCostAnalogy(saved, uncached, zh),
        left,
        576,
        19,
        T.inkSoft,
        400,
        'left',
        span,
        SONG_SERIF,
      );
    } else {
      // hideCost mode: zero dollar figures, monumental cache hit rate + skipped tokens
      text(
        zh ? '提示词缓存命中率' : 'Prompt cache hit rate',
        left,
        166,
        17.5,
        T.secondary,
        400,
        'left',
        span,
        SONG_SERIF,
      );
      text(pct(ls.cacheHitRate), left, 274, 96, T.ink, 600, 'left', span, HERO_SERIF);
      text(
        zh
          ? '读入的上下文里，绝大多数早已为 AI 牢记'
          : 'Most incoming context was already remembered in cache',
        left,
        326,
        18,
        T.inkSoft,
        400,
        'left',
        span,
        SONG_SERIF,
      );

      rule(368, left, span, true);

      text(
        zh ? '累计免重读内容' : 'Context never re-read',
        left,
        416,
        17.5,
        T.secondary,
        400,
        'left',
        span,
        SONG_SERIF,
      );
      const { value: cv, unit: cu } = splitVolume(ls.cacheReadTokens, lang);
      c.textBaseline = 'alphabetic';
      c.textAlign = 'left';
      c.font = `600 92px ${HERO_SERIF}`;
      c.fillStyle = T.cinnabar;
      c.fillText(cv, left, 522);
      const cvW = c.measureText(cv).width;
      if (cu) {
        c.font = `400 56px ${SONG_SERIF}`;
        c.fillText(cu, left + cvW + 8, 520);
        const cuW = c.measureText(cu).width;
        c.font = `400 26px ${BODY_SERIF}`;
        c.fillStyle = T.secondary;
        c.fillText('Tokens', left + cvW + 8 + cuW + 12, 520);
      } else {
        c.font = `400 26px ${BODY_SERIF}`;
        c.fillStyle = T.secondary;
        c.fillText('Tokens', left + cvW + 12, 520);
      }
      text(
        zh ? '无需从头重读的上下文总量' : 'Total tokens served straight from prompt cache',
        left,
        576,
        18,
        T.inkSoft,
        400,
        'left',
        span,
        SONG_SERIF,
      );
    }
  } else if (key === 'literature') {
    // CARD 3 — 文献与产出换算
    const totalTok = r.summary.totalTokens;
    const outTok = local.summary.outputTokens;
    const books100k = totalTok / 133_333;
    const honglou = totalTok / 1_100_000;
    const wikiEn = totalTok / 6_000_000_000;
    const codeLines = Math.round(outTok / 30);
    const typingYears = (outTok * 0.65) / 31_536_000;

    // Subtle misty celadon corner wash bottom-right
    drawMountainsWash(300, 496, 395, 148, 0.36, 'right-corner');

    // Monumental Hero: ≈ 151.2 万册 (~208px on 1440×1440!)
    const heroNum = zh
      ? books100k >= 10_000
        ? (books100k / 10_000).toFixed(1)
        : Math.max(1, Math.round(books100k)).toLocaleString('en-US')
      : books100k >= 1_000_000
        ? (books100k / 1_000_000).toFixed(2)
        : Math.max(1, Math.round(books100k)).toLocaleString('en-US');
    const heroUnit = zh
      ? books100k >= 10_000
        ? '万册'
        : '册'
      : books100k >= 1_000_000
        ? 'M books'
        : 'books';

    const approxSize = 50;
    const numSize = 104; // 208px on 1440×1440
    const unitSize = 60; // 120px on 1440×1440

    c.font = `400 ${approxSize}px ${BODY_SERIF}`;
    const aw = c.measureText('≈').width;
    c.font = `600 ${numSize}px ${HERO_SERIF}`;
    const nw = c.measureText(heroNum).width;
    c.font = `600 ${unitSize}px ${SONG_SERIF}`;
    const uw = c.measureText(heroUnit).width;
    const totalW = aw + 10 + nw + 10 + uw;
    const scale = totalW > span ? span / totalW : 1;

    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    let curX = left;
    c.font = `400 ${Math.floor(approxSize * scale)}px ${BODY_SERIF}`;
    c.fillStyle = T.inkSoft;
    c.fillText('≈', curX, 200);
    curX += c.measureText('≈').width + 10 * scale;

    c.font = `600 ${Math.floor(numSize * scale)}px ${HERO_SERIF}`;
    c.fillStyle = T.ink;
    c.fillText(heroNum, curX, 206);
    curX += c.measureText(heroNum).width + 10 * scale;

    c.font = `600 ${Math.floor(unitSize * scale)}px ${SONG_SERIF}`;
    c.fillStyle = T.cinnabar;
    c.fillText(heroUnit, curX, 203);

    text(
      zh
        ? `把全年 ${fmt(totalTok)} Tokens 印成书，以每册 10 万字计`
        : `${fmt(totalTok)} tokens in print, at 100K words per book`,
      left,
      238,
      15.5,
      T.inkSoft,
      400,
      'left',
      span,
      SONG_SERIF,
    );

    // Centerpiece: Song watercolor thread-bound books frieze blended directly onto Xuan paper (ZERO box!)
    drawBooksFrieze(360, 250, 560, 166);

    // Unboxed 2-column row 1: 红楼梦 & 维基百科
    const col2X = left + 332;
    const formatWanCompact = (val: number) => formatWan(val, true).replace(' 万', ' 万');
    text(
      zh ? '相当于通读《红楼梦》' : 'Read as Dream of the Red Chamber',
      left,
      448,
      15.5,
      T.secondary,
      400,
      'left',
      310,
      SONG_SERIF,
    );
    text(
      zh ? `≈ ${formatWanCompact(honglou)}遍` : `≈ ${formatWan(honglou, false)}×`,
      left,
      494,
      37,
      T.ink,
      600,
      'left',
      310,
      HERO_SERIF,
    );

    text(
      zh ? '相当于英文维基百科' : 'Read as English Wikipedia',
      col2X,
      448,
      15.5,
      T.secondary,
      400,
      'left',
      288,
      SONG_SERIF,
    );
    text(
      zh
        ? `≈ ${wikiEn >= 10 ? wikiEn.toFixed(1) : wikiEn.toFixed(2)} 遍`
        : `≈ ${wikiEn >= 10 ? wikiEn.toFixed(1) : wikiEn.toFixed(2)}×`,
      col2X,
      494,
      37,
      T.ink,
      600,
      'left',
      288,
      HERO_SERIF,
    );

    // Single hair-thin Song horizontal rule -> NO red Output subheader!
    rule(518, left, span, false);

    // Direct clean unboxed 2-column row 2
    if (outTok > 0) {
      text(
        zh ? '若全是代码（30 Token/行）' : 'If all code (30 tokens / line)',
        left,
        556,
        15.5,
        T.secondary,
        400,
        'left',
        310,
        SONG_SERIF,
      );
      text(
        zh ? `≈ ${formatWanCompact(codeLines)}行` : `≈ ${formatWan(codeLines, false)} LOC`,
        left,
        604,
        37,
        T.ink,
        600,
        'left',
        310,
        HERO_SERIF,
      );

      text(
        zh ? '换人每秒一字不合眼手敲' : 'Typed by hand at 1 char/sec',
        col2X,
        556,
        15.5,
        T.secondary,
        400,
        'left',
        288,
        SONG_SERIF,
      );
      const yrText =
        typingYears >= 1
          ? `${typingYears.toFixed(1)} ${zh ? '年' : 'yrs'}`
          : `${Math.max(1, Math.round(typingYears * 365))} ${zh ? '天' : 'days'}`;
      text(
        zh ? `需 ${yrText}` : `≈ ${yrText}`,
        col2X,
        604,
        37,
        T.ink,
        600,
        'left',
        288,
        HERO_SERIF,
      );
    } else {
      text(
        zh ? '换作印刷书页' : 'Printed book pages',
        left,
        556,
        15.5,
        T.secondary,
        400,
        'left',
        span,
        SONG_SERIF,
      );
      text(
        zh
          ? `≈ ${exact(Math.round(totalTok / 350))} 页`
          : `≈ ${exact(Math.round(totalTok / 350))} pages`,
        left,
        604,
        37,
        T.ink,
        600,
        'left',
        span,
        HERO_SERIF,
      );
    }
  } else if (
    key === 'models' ||
    key === 'providers' ||
    key === 'tools' ||
    key === 'projects'
  ) {
    // CARD 4 ('models') & sibling ranking cards — Classical Unboxed Song Monograph Catalog
    const list: readonly (readonly [string, number])[] =
      key === 'models'
        ? data.byModel.map((m) => [m.displayName, m.totalTokens] as const)
        : key === 'providers'
          ? data.byProvider.map((p) => [p.displayName, p.totalTokens] as const)
          : key === 'tools'
            ? visibleTools(data.byTool).map((t) => [getToolLabel(t.tool), t.totalTokens] as const)
            : data.byProject.map(
                (p) => [privacy ? p.maskedName : p.projectName, p.totalTokens] as const,
              );

    const ranked = list.slice(0, 5);
    const base = ranked[0]?.[1] || 1;

    // Subtle misty mountain wash tucked cleanly in bottom-right corner
    drawMountainsWash(255, 492, 440, 154, 0.42, 'right-corner');

    if (!ranked.length) {
      heroTextGeneric('—', zh ? '这个范围里还没有记录' : 'Nothing recorded in this range yet', 72);
    } else if (ranked.length === 1) {
      heroTextGeneric(ranked[0][0], `${fmt(base)} Tokens · ${exact(base)}`, 68);
      plotSong(
        grouped.map((g) => g.tokens),
        304,
        464,
        T.azurite,
      );
      labelEnds(dotDate(meta.startDate), dotDate(meta.endDate), 492);
      drawUnboxedStats(
        [
          [zh ? '累计总量' : 'Total tokens', fmt(s.totalTokens)],
          [zh ? '活跃天数' : 'Active days', dayLabel(s.activeDays)],
          [zh ? '活跃日均' : 'Per active day', fmt(data.insights.avgTokensPerActiveDay)],
        ],
        518,
        104,
      );
    } else {
      // Unboxed classical Song catalog header with double hairline rule
      const colLabel =
        key === 'models'
          ? zh
            ? '位次 / 模型'
            : 'Rank / Model'
          : key === 'tools'
            ? zh
              ? '位次 / 工具'
              : 'Rank / Tool'
            : key === 'providers'
              ? zh
                ? '位次 / 服务商'
                : 'Rank / Provider'
              : zh
                ? '位次 / 项目'
                : 'Rank / Project';

      text(colLabel, left, 174, 15, T.inkSoft, 400, 'left', 260, SONG_SERIF);
      text('Tokens', 588, 174, 15, T.inkSoft, 400, 'right', 120, BODY_SERIF);
      text(zh ? '占比' : 'Share', right, 174, 15, T.inkSoft, 400, 'right', 76, SONG_SERIF);
      // Song edition double hairline rule
      rule(186, left, span, true);
      rule(190, left, span, false);

      const rowH = 72;
      ranked.forEach(([name, v], i) => {
        const yText = 236 + i * rowH;
        const brushColor = T.modelMinerals[i % T.modelMinerals.length];

        text(String(i + 1).padStart(2, '0'), left, yText, 17.5, T.inkSoft, 400, 'left', 34, BODY_SERIF);
        text(name, left + 36, yText, 20.5, T.ink, 400, 'left', 370, BODY_SERIF);
        text(fmt(v), 588, yText, 19.5, T.ink, 400, 'right', 148, BODY_SERIF);
        text(
          pct(s.totalTokens > 0 ? v / s.totalTokens : 0),
          right,
          yText,
          17.5,
          T.inkSoft,
          400,
          'right',
          74,
          BODY_SERIF,
        );

        // Tapered watercolor mineral ink-brush stroke right below each catalog entry
        const strokeFrac = Math.max(0.18, 0.08 + 0.88 * (v / base));
        drawInkBrushStroke(left, yText + 12, span * strokeFrac, 5.2, brushColor, 311 + i * 53);
      });

      const topSum = ranked.reduce((acc, [, v]) => acc + v, 0);
      const topShare = pct(s.totalTokens > 0 ? topSum / s.totalTokens : 0);
      const privacyTag =
        key === 'projects' && privacy ? (zh ? ' · 项目名已隐去' : ' · Masked') : '';
      text(
        zh
          ? `前 ${ranked.length} 名共占 ${topShare} · 合计 ${fmt(s.totalTokens)} Tokens${privacyTag}`
          : `Top ${ranked.length} account for ${topShare} · Total ${fmt(s.totalTokens)} Tokens${privacyTag}`,
        left,
        620,
        15,
        T.inkSoft,
        400,
        'left',
        span,
        SONG_SERIF,
      );
    }
  } else if (key === 'days') {
    // CARD 5 — 活跃与连续天数
    const src = days.slice(-365);
    const activeInWin = src.filter((d) => d.totalTokens > 0).length;
    const coverage = src.length > 0 ? activeInWin / src.length : 0;
    const level = heatScale(src.map((d) => d.totalTokens));
    const peakDate = s.peakDay?.date;
    const dates = streakDates(days, s);

    // Subtle misty celadon mountain wash bottom-right
    drawMountainsWash(290, 502, 405, 144, 0.36, 'right-corner');

    // Monumental Hero: `256 天` (~212px on 1440×1440!) with subtitle cleanly BELOW
    const heroNumStr = String(s.activeDays);
    const heroUnitStr = zh ? '天' : s.activeDays === 1 ? 'day' : 'days';
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    c.font = `600 106px ${HERO_SERIF}`;
    c.fillStyle = T.ink;
    c.fillText(heroNumStr, left, 206);
    const hnw = c.measureText(heroNumStr).width;
    c.font = `400 48px ${SONG_SERIF}`;
    c.fillStyle = T.inkSoft;
    c.fillText(heroUnitStr, left + hnw + 10, 204);

    // Subtitle cleanly BELOW hero so `256 天` commands full width
    text(
      zh
        ? `${s.totalDaysInRange} 天统计期内活跃率 ${pct(coverage)} · 留下 ${s.activeDays} 天共事痕迹`
        : `${pct(coverage)} active across ${s.totalDaysInRange} days · ${s.activeDays} days side by side`,
      left,
      238,
      15.5,
      T.inkSoft,
      400,
      'left',
      span,
      SONG_SERIF,
    );

    // Unboxed `墨点岁时图` — circular ink-wash dots grouped cleanly by month (Arabic numerals 2月..12月!)
    text(zh ? '墨点岁时图' : 'Ink-Wash Calendar', left, 274, 17, T.ink, 500, 'left', 240, SONG_SERIF);

    // Group src days by YYYY-MM
    const monthBuckets: { key: string; label: string; days: typeof src }[] = [];
    for (const d of src) {
      const ym = d.date.slice(0, 7);
      let bucket = monthBuckets.at(-1);
      if (!bucket || bucket.key !== ym) {
        const mNum = Number(d.date.slice(5, 7));
        const mLabel = zh
          ? `${mNum}月`
          : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][
              (mNum - 1) % 12
            ];
        bucket = { key: ym, label: mLabel, days: [] };
        monthBuckets.push(bucket);
      }
      bucket.days.push(d);
    }
    const visibleMonths = monthBuckets.slice(-12);
    const mCount = Math.max(1, visibleMonths.length);

    // Compute clean circular dot geometry that fits 1..12 months effortlessly inside `span` (620px)
    const dotCols = 5;
    const pitchX = mCount >= 11 ? 9.1 : mCount >= 9 ? 10.2 : mCount >= 6 ? 12.2 : 15;
    const pitchY = mCount >= 11 ? 9.6 : mCount >= 9 ? 10.4 : 12.2;
    const dotRad = mCount >= 11 ? 3.2 : mCount >= 9 ? 3.55 : mCount >= 6 ? 4.2 : 5.1;
    const blockW = (dotCols - 1) * pitchX + dotRad * 2;
    const rawGap = mCount > 1 ? (span - mCount * blockW) / (mCount - 1) : 0;
    const blockGap = Math.max(6, Math.min(28, rawGap));
    const totalCalW = mCount * blockW + (mCount - 1) * blockGap;
    const calStartX = mCount <= 5 ? left + (span - totalCalW) / 2 : left;
    const monthLabelY = 298;
    const dotsTopY = 313;

    visibleMonths.forEach((mb, mi) => {
      const bx = calStartX + mi * (blockW + blockGap);
      text(mb.label, bx + blockW / 2, monthLabelY, 13.5, T.inkSoft, 400, 'center', blockW + 8, BODY_SERIF);

      mb.days.forEach((d, di) => {
        const col = di % dotCols;
        const row = Math.floor(di / dotCols);
        const cx = bx + dotRad + col * pitchX;
        const cy = dotsTopY + row * pitchY;
        const isPeak = !!peakDate && d.date === peakDate && d.totalTokens > 0;
        const lv = level(d.totalTokens);

        if (isPeak) {
          dot(cx, cy, dotRad + 1.6, hexToRgba(T.cinnabar, 0.28));
          dot(cx, cy, dotRad + 0.65, T.cinnabar);
        } else {
          // Subtle ink-wash circle
          dot(cx, cy, dotRad, T.heatDots[lv]);
        }
      });
    });

    // Micro-legend directly beneath dot matrix
    const legY = 408;
    dot(left + 4.5, legY - 4.5, 4.4, T.cinnabar);
    text(
      peakDate ? `${zh ? '峰值日 ' : 'Peak '}${peakDate}` : zh ? '峰值日' : 'Peak day',
      left + 15,
      legY,
      13.5,
      T.inkSoft,
      400,
      'left',
      240,
      BODY_SERIF,
    );

    text(zh ? '浅墨' : 'Light', 544, legY, 13, T.muted, 400, 'right', 46, SONG_SERIF);
    for (let lv = 0; lv < 5; lv++) {
      dot(556 + lv * 14, legY - 4.5, 3.8, T.heatDots[lv + 1]);
    }
    text(zh ? '浓墨' : 'Deep', right, legY, 13, T.muted, 400, 'right', 46, SONG_SERIF);

    // Hair-thin Song horizontal rule
    rule(434, left, span, false);

    // Two airy unboxed streak columns with generously large landmark numerals (~128px on 1440×1440!)
    const col2X = left + 324;
    const isYearEnd = meta.endDate.slice(5, 7) === '12';

    text(zh ? '最长连续活跃' : 'Longest streak', left, 474, 17, T.inkSoft, 400, 'left', 280, SONG_SERIF);
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    c.font = `600 64px ${HERO_SERIF}`;
    c.fillStyle = T.ink;
    const longNum = String(s.longestStreak);
    c.fillText(longNum, left, 560);
    const lnw = c.measureText(longNum).width;
    c.font = `400 28px ${SONG_SERIF}`;
    c.fillStyle = T.inkSoft;
    c.fillText(zh ? '天' : 'days', left + lnw + 9, 558);
    if (dates.longest) {
      text(
        `${dotDate(dates.longest.start)} — ${dotDate(dates.longest.end)}`,
        left,
        598,
        15.5,
        T.secondary,
        400,
        'left',
        290,
        BODY_SERIF,
      );
    }

    const curStreakTitle = zh
      ? isYearEnd && s.currentStreak > 0
        ? '年末连续活跃'
        : s.currentStreak > 0
          ? '当前连续活跃'
          : '当前连续'
      : isYearEnd && s.currentStreak > 0
        ? 'Year-end streak'
        : 'Current streak';
    text(curStreakTitle, col2X, 474, 17, T.inkSoft, 400, 'left', 280, SONG_SERIF);
    c.font = `600 64px ${HERO_SERIF}`;
    c.fillStyle = T.ink;
    const curNum = String(s.currentStreak);
    c.fillText(curNum, col2X, 560);
    const cnw = c.measureText(curNum).width;
    c.font = `400 28px ${SONG_SERIF}`;
    c.fillStyle = T.inkSoft;
    c.fillText(zh ? '天' : 'days', col2X + cnw + 9, 558);
    if (dates.current) {
      text(
        `${dotDate(dates.current.start)} — ${dotDate(dates.current.end)}`,
        col2X,
        598,
        15.5,
        T.secondary,
        400,
        'left',
        290,
        BODY_SERIF,
      );
    }
  } else if (key === 'finale') {
    // CARD 6 — 岁末纪念 (Unboxed 2×2 hairline cross-grid + SINGLE-LINE closing quote over Ru-ware mountains!)
    const ls = local.summary;
    const peak = s.peakDay;
    const task = s.longestTask;
    const avgDay = Math.max(1, r.insights.avgTokensPerActiveDay);
    const hasHours = local.hourlyMatrix.some((row) => row.some((v) => v.totalTokens > 0));
    const names = zh
      ? ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    // Airy unboxed 2×2 hairline cross-grid (NO outer grey card box!)
    c.fillStyle = T.rule;
    c.fillRect(360, 158, 0.85, 272); // vertical center hairline
    c.fillRect(left + 6, 294, span - 12, 0.85); // horizontal center hairline

    const drawCenteredValue = (
      cx: number,
      y: number,
      parts: { text: string; size: number; font: string; color: string }[],
      maxW: number,
    ) => {
      const widths = parts.map((p) => {
        c.font = `400 ${p.size}px ${p.font}`;
        return c.measureText(p.text).width;
      });
      const gap = 5;
      const sumW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, parts.length - 1);
      const scale = sumW > maxW ? maxW / sumW : 1;
      let curX = cx - (sumW * scale) / 2;
      c.textBaseline = 'alphabetic';
      c.textAlign = 'left';
      parts.forEach((p, idx) => {
        c.font = `400 ${Math.floor(p.size * scale)}px ${p.font}`;
        c.fillStyle = p.color;
        c.fillText(p.text, curX, y);
        curX += widths[idx] * scale + gap * scale;
      });
    };

    const qLeft = left + span * 0.25; // 205
    const qRight = left + span * 0.75; // 515
    const qMaxW = span * 0.44;

    // Quadrant 1 (Top-left): 最忙的一天
    text(zh ? '最忙的一天' : 'Busiest day', qLeft, 186, 16, T.inkSoft, 400, 'center', qMaxW, SONG_SERIF);
    if (peak) {
      const sp = splitVolume(peak.totalTokens, lang);
      drawCenteredValue(
        qLeft,
        244,
        sp.unit
          ? [
              { text: sp.value, size: 48, font: HERO_SERIF, color: T.cinnabar },
              { text: sp.unit, size: 24, font: SONG_SERIF, color: T.cinnabar },
            ]
          : [{ text: sp.value, size: 48, font: HERO_SERIF, color: T.cinnabar }],
        qMaxW,
      );
      text(
        `${peak.date ? dotDate(peak.date) : zh ? '官方纪录' : 'Official'} · ${zh ? '日均 ' : ''}${(peak.totalTokens / avgDay).toFixed(1)}${zh ? ' 倍' : '× avg'}`,
        qLeft,
        274,
        14,
        T.secondary,
        400,
        'center',
        qMaxW,
        BODY_SERIF,
      );
    } else {
      text('—', qLeft, 244, 42, T.cinnabar, 400, 'center', qMaxW, HERO_SERIF);
    }

    // Quadrant 2 (Top-right): 最长单次运转
    text(zh ? '最长单次运转' : 'Longest run', qRight, 186, 16, T.inkSoft, 400, 'center', qMaxW, SONG_SERIF);
    const tp = durationParts(task?.durationMs);
    if (task && tp) {
      if (zh && tp.h > 0) {
        drawCenteredValue(
          qRight,
          244,
          [
            { text: String(tp.h), size: 46, font: HERO_SERIF, color: T.ink },
            { text: '小时', size: 20, font: SONG_SERIF, color: T.inkSoft },
            { text: String(tp.m), size: 46, font: HERO_SERIF, color: T.ink },
            { text: '分', size: 20, font: SONG_SERIF, color: T.inkSoft },
          ],
          qMaxW,
        );
      } else {
        text(durationLabel(task.durationMs, lang), qRight, 244, 38, T.ink, 400, 'center', qMaxW, HERO_SERIF);
      }
      text(
        `${task.date ? dotDate(task.date) : zh ? '官方纪录' : 'Official'} · ${exact(Math.floor(task.durationMs / 1000))}${zh ? ' 秒' : 's'}`,
        qRight,
        274,
        14,
        T.secondary,
        400,
        'center',
        qMaxW,
        BODY_SERIF,
      );
    } else {
      text('—', qRight, 244, 42, T.ink, 400, 'center', qMaxW, HERO_SERIF);
    }

    // Quadrant 3 (Bottom-left): 往返交互条数
    if (ls.totalRequests > 0) {
      text(zh ? '往返交互条数' : 'Total exchanges', qLeft, 336, 16, T.inkSoft, 400, 'center', qMaxW, SONG_SERIF);
      if (zh && ls.totalRequests >= 10_000) {
        const wan = ls.totalRequests / 10_000;
        const wanStr = wan >= 1000 ? Math.round(wan).toLocaleString('en-US') : wan.toFixed(1);
        drawCenteredValue(
          qLeft,
          394,
          [
            { text: wanStr, size: 46, font: HERO_SERIF, color: T.ink },
            { text: '万次', size: 22, font: SONG_SERIF, color: T.inkSoft },
          ],
          qMaxW,
        );
      } else {
        text(formatWan(ls.totalRequests, zh), qLeft, 394, 46, T.ink, 400, 'center', qMaxW, HERO_SERIF);
      }
      text(
        zh
          ? `${exact(ls.totalRequests)} 条 · ${exact(ls.totalSessions)} 场对话`
          : `${exact(ls.totalRequests)} msgs · ${exact(ls.totalSessions)} chats`,
        qLeft,
        424,
        14,
        T.secondary,
        400,
        'center',
        qMaxW,
        BODY_SERIF,
      );
    } else {
      text(zh ? '累计活跃天数' : 'Active days', qLeft, 336, 16, T.inkSoft, 400, 'center', qMaxW, SONG_SERIF);
      text(dayLabel(s.activeDays), qLeft, 394, 46, T.ink, 400, 'center', qMaxW, HERO_SERIF);
      text(`${s.totalDaysInRange}${zh ? ' 天周期' : 'd span'}`, qLeft, 424, 14, T.secondary, 400, 'center', qMaxW, BODY_SERIF);
    }

    // Quadrant 4 (Bottom-right): 深夜灯火（22:00–05:00）
    if (hasHours) {
      text(
        zh ? '深夜灯火（22:00–05:00）' : 'Late night (22:00–05:00)',
        qRight,
        336,
        16,
        T.inkSoft,
        400,
        'center',
        qMaxW,
        SONG_SERIF,
      );
      text(pct(local.insights.nightOwlRatio), qRight, 394, 46, T.ink, 400, 'center', qMaxW, HERO_SERIF);
      text(
        zh
          ? `${names[local.insights.peakDayOfWeek]} ${String(local.insights.peakHour).padStart(2, '0')}:00 最忙`
          : `Peak: ${names[local.insights.peakDayOfWeek]} ${String(local.insights.peakHour).padStart(2, '0')}:00`,
        qRight,
        424,
        14,
        T.secondary,
        400,
        'center',
        qMaxW,
        BODY_SERIF,
      );
    } else {
      text(zh ? '最长连续活跃' : 'Best streak', qRight, 336, 16, T.inkSoft, 400, 'center', qMaxW, SONG_SERIF);
      text(dayLabel(s.longestStreak), qRight, 394, 46, T.ink, 400, 'center', qMaxW, HERO_SERIF);
      text(
        zh ? `年末连续 ${s.currentStreak} 天` : `Current ${s.currentStreak}d`,
        qRight,
        424,
        14,
        T.secondary,
        400,
        'center',
        qMaxW,
        BODY_SERIF,
      );
    }

    // Delicate Song decorative horizontal divider with open scroll bracket ends
    const divY = 468;
    c.save();
    c.strokeStyle = T.ruleStrong;
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(left + 20, divY);
    c.lineTo(right - 20, divY);
    c.moveTo(left + 28, divY - 4);
    c.lineTo(right - 28, divY - 4);
    // Tiny left & right Song scroll finials
    c.moveTo(left + 20, divY - 4);
    c.lineTo(left + 12, divY - 4);
    c.lineTo(left + 12, divY + 4);
    c.lineTo(left + 20, divY + 4);
    c.moveTo(right - 20, divY - 4);
    c.lineTo(right - 12, divY - 4);
    c.lineTo(right - 12, divY + 4);
    c.lineTo(right - 20, divY + 4);
    c.stroke();
    c.restore();

    // Translucent Ru-ware celadon distant mountains beneath closing quote
    drawMountainsWash(25, 486, 670, 158, 0.72, 'full');

    // SINGLE-LINE closing quote ONLY (second cultivation line REMOVED per red-circle annotation!)
    const singleQuote = zh
      ? ls.totalRequests > 0
        ? `「${fmt(s.totalTokens)} Tokens，${formatWan(ls.totalRequests, true)}次问答。」`
        : `「${fmt(s.totalTokens)} Tokens，${s.activeDays} 个并肩日夜。」`
      : ls.totalRequests > 0
        ? `“${fmt(s.totalTokens)} Tokens, ${formatWan(ls.totalRequests, false)} exchanges.”`
        : `“${fmt(s.totalTokens)} Tokens across ${s.activeDays} active days.”`;
    text(singleQuote, 360, 548, 22, T.ink, 400, 'center', span - 24, SONG_SERIF);
  } else if (
    key === 'overview' ||
    key === 'trend' ||
    key === 'week' ||
    key === 'cumulative'
  ) {
    const rows =
      key === 'week'
        ? groupActivity(days, 'week')
        : key === 'cumulative'
          ? groupActivity(days, 'total')
          : grouped;
    const maxRow = rows.reduce(
      (best, d) => (d.tokens > best.tokens ? d : best),
      rows[0] ?? { start: '', end: '', tokens: 0 },
    );
    const max = maxRow.tokens;
    const avgBucket = rows.length
      ? Math.round(rows.reduce((sum, d) => sum + d.tokens, 0) / rows.length)
      : 0;
    const val =
      key === 'week'
        ? max
        : key === 'trend'
          ? r.insights.avgTokensPerActiveDay
          : key === 'cumulative'
            ? (rows.at(-1)?.tokens ?? s.totalTokens)
            : s.totalTokens;

    const note =
      key === 'week'
        ? (maxRow.start ? `${periodText(maxRow.start, maxRow.end, lang)} · ` : '') +
          `${exact(val)} Tokens`
        : key === 'trend'
          ? `${zh ? '活跃日均用量' : 'Avg per active day'} · ${zh ? '累计 ' : 'Total '}${fmt(s.totalTokens)}`
          : `${exact(val)} Tokens`;

    heroVolumeGeneric(val, note, T.ink, 82, 'Tokens');

    const caption =
      key === 'cumulative'
        ? zh
          ? '累计走势'
          : 'Cumulative curve'
        : key === 'week' || weekly
          ? zh
            ? '每周用量起伏'
            : 'Week by week'
          : zh
            ? '每日用量起伏'
            : 'Day by day';
    text(caption, left, 292, 15, T.muted, 400, 'left', 260, SONG_SERIF);
    if (rows.length > 1 && key !== 'week') {
      const peakBadge =
        key === 'cumulative'
          ? fmt(val)
          : key === 'trend'
            ? `${zh ? '均值 ' : 'Avg '}${fmt(avgBucket)} · ${zh ? '峰值 ' : 'Peak '}${fmt(max)}`
            : `${zh ? '最高 ' : 'Peak '}${fmt(max)}`;
      text(peakBadge, right, 292, 14.5, T.cinnabar, 400, 'right', 320, BODY_SERIF);
    }

    const chartTop = key === 'week' ? 328 : 316;
    const chartBot = 466;
    const accent = key === 'cumulative' ? T.celadon : key === 'week' ? T.ochre : T.azurite;
    plotSong(
      rows.map((d) => d.tokens),
      chartTop,
      chartBot,
      accent,
      key === 'week',
      key === 'cumulative' ? rows.length - 1 : -1,
      key === 'week' && max > 0 ? fmt(max) : undefined,
    );

    if (key === 'trend' && max > 0 && avgBucket > 0) {
      const avgY = chartBot - (avgBucket / max) * (chartBot - chartTop);
      c.save();
      c.strokeStyle = hexToRgba(T.cinnabar, 0.55);
      c.lineWidth = 1;
      c.setLineDash([5, 5]);
      c.beginPath();
      c.moveTo(left, avgY);
      c.lineTo(right, avgY);
      c.stroke();
      c.restore();
    }

    if (rows.length > 1) {
      const mid = rows.length >= 6 ? dateShort(rows[Math.floor(rows.length / 2)].end) : undefined;
      labelEnds(dateShort(rows[0].start), dateShort(rows.at(-1)!.end), 494, mid);
    }

    if (key === 'overview') {
      drawUnboxedStats(
        [
          [zh ? '最忙的一天' : 'Busiest day', fmt(s.peakDay?.totalTokens ?? 0)],
          [zh ? '最长运转' : 'Longest run', durationLabel(s.longestTask?.durationMs, lang)],
          [zh ? '最长连续' : 'Best streak', dayLabel(s.longestStreak)],
          [zh ? '当前连续' : 'Current', dayLabel(s.currentStreak)],
        ],
        522,
        104,
      );
    } else if (key === 'week') {
      const avgWeek = rows.length ? Math.round(s.totalTokens / rows.length) : 0;
      drawUnboxedStats(
        [
          [zh ? '周均用量' : 'Weekly avg', fmt(avgWeek)],
          [zh ? '活跃日均' : 'Per active day', fmt(r.insights.avgTokensPerActiveDay)],
          [zh ? '累计总量' : 'Total volume', fmt(s.totalTokens)],
        ],
        522,
        104,
      );
    } else if (key === 'cumulative') {
      const activeRatio = s.totalDaysInRange > 0 ? s.activeDays / s.totalDaysInRange : 0;
      drawUnboxedStats(
        [
          [zh ? '活跃日均' : 'Per active day', fmt(r.insights.avgTokensPerActiveDay)],
          [zh ? '累计活跃' : 'Active days', dayLabel(s.activeDays)],
          [zh ? '活跃占比' : 'Coverage', pct(activeRatio)],
        ],
        522,
        104,
      );
    } else {
      drawUnboxedStats(
        [
          [zh ? '累计总量' : 'Total tokens', fmt(s.totalTokens)],
          [zh ? '最忙的一天' : 'Busiest day', fmt(s.peakDay?.totalTokens ?? 0)],
          [zh ? '活跃天数' : 'Active days', dayLabel(s.activeDays)],
        ],
        522,
        104,
      );
    }
  } else if (key === 'peak') {
    const peak = s.peakDay;
    if (peak) {
      const matchedIdx = peak.date ? days.findIndex((d) => d.date === peak.date) : -1;
      const subtitle = peak.date
        ? `${dotDate(peak.date)} · ${exact(peak.totalTokens)} Tokens`
        : `${zh ? '单日最高纪录' : 'Daily record'} · ${exact(peak.totalTokens)} Tokens`;
      heroVolumeGeneric(peak.totalTokens, subtitle, T.cinnabar, 84, 'Tokens');

      if (matchedIdx >= 0) {
        const windowSize = Math.min(31, days.length);
        const start = Math.max(
          0,
          Math.min(days.length - windowSize, matchedIdx - Math.floor(windowSize / 2)),
        );
        const period = days.slice(start, start + windowSize);
        text(
          zh ? `那天前后的 ${period.length} 天` : `The ${period.length} days around it`,
          left,
          292,
          15,
          T.muted,
          400,
          'left',
          span,
          SONG_SERIF,
        );
        plotSong(
          period.map((d) => d.totalTokens),
          324,
          466,
          T.ochre,
          true,
          matchedIdx - start,
          dateShort(peak.date),
        );
        if (period.length) {
          labelEnds(dateShort(period[0].date), dateShort(period.at(-1)!.date), 494);
        }
      } else {
        text(
          zh ? '整段时间的起伏' : 'The whole period',
          left,
          292,
          15,
          T.muted,
          400,
          'left',
          span,
          SONG_SERIF,
        );
        plotSong(
          grouped.map((g) => g.tokens),
          324,
          466,
          T.ochre,
          false,
          -2,
        );
        if (grouped.length) {
          labelEnds(dateShort(grouped[0].start), dateShort(grouped.at(-1)!.end), 494);
        }
      }

      const avg = Math.max(data.insights.avgTokensPerActiveDay, 1);
      drawUnboxedStats(
        [
          [zh ? '占全年总量' : 'Share of total', pct(s.totalTokens > 0 ? peak.totalTokens / s.totalTokens : 0)],
          [zh ? '活跃日均' : 'Usual day', fmt(data.insights.avgTokensPerActiveDay)],
          [zh ? '是平日的' : 'Against usual', (peak.totalTokens / avg).toFixed(1) + (zh ? ' 倍' : '×')],
        ],
        522,
        104,
      );
    }
  } else if (key === 'task') {
    const task = s.longestTask;
    const ms = task?.durationMs ?? 0;
    const t = durationParts(ms);
    if (task && t && ms > 0) {
      drawMountainsWash(25, 514, 670, 128, 0.34, 'low-mist');
      const origin =
        task.source === 'account'
          ? zh
            ? 'Codex'
            : 'Codex'
          : getToolLabel(task.tool);

      const cx = 360;
      const cy = 358;
      const outerR = 178;
      const frac = Math.min(1, ms / 86_400_000);
      const endAngle = frac * Math.PI * 2 - Math.PI / 2;

      // Classical Song astronomical sundial ring
      c.beginPath();
      c.arc(cx, cy, outerR + 12, 0, Math.PI * 2);
      c.strokeStyle = T.rule;
      c.lineWidth = 0.85;
      c.stroke();

      for (let j = 0; j < 144; j++) {
        const a = (j * Math.PI * 2) / 144 - Math.PI / 2;
        const major = j % 6 === 0;
        const len = major ? 18 : 9;
        const active = a <= endAngle;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * (outerR - len), cy + Math.sin(a) * (outerR - len));
        c.lineTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR);
        c.strokeStyle = active ? (major ? T.cinnabar : T.ink) : T.rule;
        c.lineWidth = major ? 2.1 : 1.0;
        c.stroke();
      }

      c.beginPath();
      c.arc(cx, cy, outerR - 28, -Math.PI / 2, endAngle);
      c.strokeStyle = T.cinnabar;
      c.lineWidth = 2.0;
      c.stroke();

      const tx = cx + Math.cos(endAngle) * (outerR - 28);
      const ty = cy + Math.sin(endAngle) * (outerR - 28);
      dot(tx, ty, 4.4, T.cinnabar);

      const clock = [t.h, t.m, t.s].map((n) => String(n).padStart(2, '0')).join(':');
      text(clock, cx, cy + 16, 62, T.ink, 400, 'center', 274, HERO_SERIF);
      text(
        zh ? '小时 · 分钟 · 秒' : 'HRS · MIN · SEC',
        cx,
        cy + 48,
        14.5,
        T.muted,
        400,
        'center',
        250,
        SONG_SERIF,
      );

      const totalSec = Math.floor(ms / 1000);
      rule(576, left + 80, span - 160);
      text(
        task.date
          ? `${dotDate(task.date)} · ${origin} · ${exact(totalSec)} ${zh ? '秒' : 's'}`
          : `${origin} · ${exact(totalSec)} ${zh ? '秒' : 'seconds'}`,
        cx,
        610,
        15.5,
        T.inkSoft,
        400,
        'center',
        span - 40,
        BODY_SERIF,
      );
    }
  } else if (key === 'longest' || key === 'current') {
    const best = key === 'longest';
    const period = streakDates(days, s)[best ? 'longest' : 'current'];
    const n = best ? s.longestStreak : s.currentStreak;
    const tone = best ? T.ochre : T.celadon;

    const periodNote = period
      ? `${dotDate(period.start)} — ${dotDate(period.end)}`
      : zh
        ? '连续活跃纪录'
        : 'Consecutive active streak';
    heroTextGeneric(dayLabel(n), periodNote, 84);

    // Open circular ink-drop bead matrix (ZERO grey box!)
    const hasOverflow = n > 120;
    const count = Math.max(1, Math.min(120, n));
    const cols = count > 65 ? 20 : count > 30 ? 12 : count > 16 ? 8 : Math.max(4, count);
    const rowsCount = Math.ceil(count / cols);
    const areaTop = 278;
    const areaH = hasOverflow ? 196 : 216;
    const gap = cols >= 16 ? 7 : 10;
    const size = Math.min(
      38,
      (span - (cols - 1) * gap) / cols,
      (areaH - (rowsCount - 1) * gap) / rowsCount,
    );
    const startX = left + (span - (cols * size + (cols - 1) * gap)) / 2;
    const startY = areaTop + (areaH - (rowsCount * size + (rowsCount - 1) * gap)) / 2;

    for (let j = 0; j < count; j++) {
      const col = j % cols;
      const row = Math.floor(j / cols);
      const cx = startX + col * (size + gap) + size / 2;
      const cy = startY + row * (size + gap) + size / 2;
      const prog = count > 1 ? j / (count - 1) : 1;
      const isLast = j === count - 1 && n > 0;
      dot(
        cx,
        cy,
        size * 0.44,
        n === 0 ? T.track : isLast ? T.cinnabar : hexToRgba(tone, 0.28 + prog * 0.66),
      );
      if (size >= 28 && n > 0) {
        text(
          String(j + 1),
          cx,
          cy + size * 0.14,
          Math.min(13.5, Math.round(size * 0.36)),
          prog > 0.55 || isLast ? T.paper : T.ink,
          400,
          'center',
          size - 4,
          BODY_SERIF,
        );
      }
    }
    if (hasOverflow) {
      text(
        zh ? `已展示前 120 天 · 另有 ${n - 120} 天连续活跃` : `Showing 120 days · +${n - 120} more`,
        left,
        502,
        14,
        T.muted,
        400,
        'left',
        460,
        SONG_SERIF,
      );
      text(`+${n - 120} ${zh ? '天' : 'd'}`, right, 502, 14.5, T.cinnabar, 400, 'right', 110, BODY_SERIF);
    }

    const activeRatio = s.totalDaysInRange > 0 ? s.activeDays / s.totalDaysInRange : 0;
    drawUnboxedStats(
      [
        [zh ? '累计活跃' : 'Active days', dayLabel(s.activeDays)],
        [
          best ? (zh ? '年末连续' : 'Current streak') : zh ? '最长连续' : 'Best streak',
          dayLabel(best ? s.currentStreak : s.longestStreak),
        ],
        [zh ? '活跃占比' : 'Coverage', pct(activeRatio)],
      ],
      522,
      104,
    );
  } else if (key === 'day') {
    const src = days.slice(-365);
    const activeInWin = src.filter((d) => d.totalTokens > 0).length;
    const level = heatScale(src.map((d) => d.totalTokens));
    const start = weekIndex(src[0]?.date || meta.startDate);
    const cols = Math.max(1, Math.ceil((start + src.length) / 7));
    const split = cols > 26;
    const cut = split ? Math.ceil(cols / 2) : cols;
    const peakDate = s.peakDay?.date;

    heroTextGeneric(
      dayLabel(activeInWin),
      days.length > 365
        ? zh
          ? '最近 365 天里，留下共事痕迹的日子'
          : 'active days in the last 365'
        : zh
          ? '统计期内，留下共事痕迹的日子'
          : 'active days in this period',
      84,
    );

    // Open circular ink-drop weekly matrix (ZERO grey box!)
    const gap = 4.5;
    const cellW = Math.min(24, (span - (cut - 1) * gap) / Math.max(1, cut));
    const cellH = split ? 15 : 22;
    const rad = Math.min(cellW, cellH) * 0.42;
    const bandW = cut * cellW + (cut - 1) * gap;
    const originX = left + (span - bandW) / 2;
    const topBandY = split ? 298 : 334;
    const botBandY = 446;

    src.forEach((d, i) => {
      const w = Math.floor((i + start) / 7);
      const col = w % cut;
      const band = split && w >= cut ? 1 : 0;
      const row = (start + i) % 7;
      const cx = originX + col * (cellW + gap) + cellW / 2;
      const cy = (band ? botBandY : topBandY) + row * (cellH + gap) + cellH / 2;
      const isPeak = !!peakDate && d.date === peakDate && d.totalTokens > 0;
      dot(cx, cy, isPeak ? rad + 0.6 : rad, isPeak ? T.cinnabar : T.heatDots[level(d.totalTokens)]);
    });

    rule(594, left, span, false);
    const legY = 626;
    const coverage = src.length > 0 ? activeInWin / src.length : 0;
    text(
      `${zh ? '活跃率 ' : 'Active '}${pct(coverage)} · ${zh ? '峰值 ' : 'Peak '}${fmt(s.peakDay?.totalTokens ?? 0)}`,
      left,
      legY,
      14.5,
      T.inkSoft,
      400,
      'left',
      380,
      BODY_SERIF,
    );
    text(zh ? '浅墨' : 'Light', 536, legY, 13, T.muted, 400, 'right', 44, SONG_SERIF);
    for (let lv = 0; lv < 5; lv++) {
      dot(548 + lv * 14, legY - 4.5, 4, T.heatDots[lv + 1]);
    }
    text(zh ? '浓墨' : 'Deep', 618, legY, 13, T.muted, 400, 'left', 44, SONG_SERIF);
  } else if (key === 'hours') {
    const h = data.insights.peakHour;
    const w = data.insights.peakDayOfWeek;
    const names = zh
      ? ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const peakCell = data.hourlyMatrix[w]?.[h];

    heroTextGeneric(
      `${names[w]} ${String(h).padStart(2, '0')}:00`,
      `${fmt(peakCell?.totalTokens ?? 0)} Tokens · ${zh ? '一周里最忙的一小时' : 'The busiest hour of the week'}`,
      74,
    );

    // Unboxed circular ink-drop circadian matrix
    const level = heatScale(data.hourlyMatrix.flat().map((v) => v.totalTokens));
    const gridX = left + 52;
    const cellW = 20;
    const gapX = 3.8;
    const cellH = 22;
    const gapY = 4.6;
    const startY = 304;

    for (const hr of [0, 6, 12, 18, 23]) {
      text(
        String(hr).padStart(2, '0'),
        gridX + hr * (cellW + gapX) + cellW / 2,
        290,
        12.5,
        T.muted,
        400,
        'center',
        26,
        BODY_SERIF,
      );
    }

    for (let i = 0; i < 7; i++) {
      const d = (i + 1) % 7;
      const ry = startY + i * (cellH + gapY);
      text(names[d], left, ry + 15, 14, T.inkSoft, 400, 'left', 40, SONG_SERIF);
      data.hourlyMatrix[d].forEach((p, j) => {
        const cx = gridX + j * (cellW + gapX) + cellW / 2;
        const cy = ry + cellH / 2;
        const isPeak = d === w && j === h && p.totalTokens > 0;
        const lv = level(p.totalTokens);
        dot(cx, cy, isPeak ? 8.2 : lv === 0 ? 4.2 : 7.4, isPeak ? T.cinnabar : T.heatDots[lv]);
      });
    }

    drawUnboxedStats(
      [
        [zh ? '深夜灯火（22:00–05:00）' : 'Late night (22–05h)', pct(data.insights.nightOwlRatio)],
        [zh ? '周末占比' : 'Weekends', pct(data.insights.weekendRatio)],
        [zh ? '最忙钟点' : 'Peak hour', `${String(h).padStart(2, '0')}:00`],
      ],
      522,
      104,
    );
  } else if (key === 'mix' || key === 'cache') {
    const isCache = key === 'cache';
    const knownInput = s.inputTokens + s.cacheReadTokens + s.cacheWriteTokens;

    if (isCache) {
      const cx = 360;
      const cy = 324;
      const rRing = 144;
      const hitRatio = Math.max(0, Math.min(1, s.cacheHitRate));

      c.beginPath();
      c.arc(cx, cy, rRing, 0, Math.PI * 2);
      c.strokeStyle = T.track;
      c.lineWidth = 18;
      c.stroke();

      if (hitRatio > 0) {
        c.beginPath();
        c.arc(cx, cy, rRing, -Math.PI / 2, -Math.PI / 2 + hitRatio * Math.PI * 2);
        c.strokeStyle = T.celadon;
        c.lineWidth = 18;
        c.lineCap = 'butt';
        c.stroke();
      }

      const hasSaved = !hideCost && s.cacheSavedUsd > 0;
      text(pct(hitRatio), cx, cy + (hasSaved ? 8 : 20), 68, T.ink, 400, 'center', 236, HERO_SERIF);
      text(
        zh ? '早就记得，不必重读' : 'remembered, not re-read',
        cx,
        cy + (hasSaved ? 42 : 56),
        15.5,
        T.secondary,
        400,
        'center',
        220,
        SONG_SERIF,
      );
      if (hasSaved) {
        text(
          `${zh ? '省下 ' : 'Saved '}${formatUsdWhole(s.cacheSavedUsd)}`,
          cx,
          cy + 74,
          17,
          T.cinnabar,
          400,
          'center',
          210,
          BODY_SERIF,
        );
      }

      drawUnboxedStats(
        [
          [zh ? '一共读入' : 'Read in total', fmt(knownInput)],
          [zh ? '缓存复用' : 'From cache', fmt(s.cacheReadTokens)],
          [zh ? '首次读入' : 'Fresh input', fmt(s.inputTokens + s.cacheWriteTokens)],
        ],
        522,
        104,
      );
    } else {
      const rawItems = [
        { label: zh ? '缓存复用 · 早就记得' : 'From cache', v: s.cacheReadTokens, c: T.celadon },
        { label: zh ? '首次读入 · 新内容' : 'Fresh input', v: s.inputTokens, c: T.azurite },
        { label: zh ? 'AI 写出 · 回答与代码' : 'AI output', v: s.outputTokens, c: T.cinnabar },
        { label: zh ? '存入缓存 · 留待下次' : 'Saved to cache', v: s.cacheWriteTokens, c: T.ochre },
        { label: zh ? '未分类' : 'Unclassified', v: s.unclassifiedTokens ?? 0, c: T.pineSoot },
      ].filter((item, idx) => idx < 4 || item.v > 0);

      const denom = Math.max(1, s.totalTokens);
      const parts = rawItems.map((item) => item.v / denom);

      ringSong(
        360,
        276,
        106,
        parts,
        18,
        rawItems.map((item) => item.c),
      );
      text(fmt(s.totalTokens), 360, 286, 34, T.ink, 400, 'center', 180, HERO_SERIF);
      text('Tokens', 360, 314, 15, T.muted, 400, 'center', 140, BODY_SERIF);

      // Unboxed hairline list (ZERO grey box!)
      const rowH = rawItems.length === 5 ? 40 : 48;
      const listTop = 418;
      rule(listTop, left, span, true);
      rawItems.forEach((item, i) => {
        const rowTop = listTop + i * rowH;
        const textY = rowTop + rowH * 0.65;
        if (i > 0) rule(rowTop, left, span, false);
        dot(left + 6, rowTop + rowH * 0.5, 4.5, item.c);
        text(item.label, left + 22, textY, 17, T.inkSoft, 400, 'left', 280, SONG_SERIF);
        text(fmt(item.v), 564, textY, 18.5, T.ink, 400, 'right', 165, BODY_SERIF);
        text(pct(parts[i]), right, textY, 16.5, T.secondary, 400, 'right', 84, BODY_SERIF);
      });
    }
  } else if (key === 'sessions') {
    heroTextGeneric(
      exact(s.totalRequests),
      zh
        ? `次往返交互，分在 ${exact(s.totalSessions)} 场对话里`
        : `exchanges over ${exact(s.totalSessions)} conversations`,
      78,
    );
    const reqSeries = weekly
      ? groupActivity(days, 'week').map((w) => w.requests)
      : days.map((d) => d.requests);
    text(
      weekly ? (zh ? '每周交互次数' : 'Exchanges per week') : zh ? '每日交互次数' : 'Exchanges per day',
      left,
      292,
      15,
      T.muted,
      400,
      'left',
      span,
      SONG_SERIF,
    );
    plotSong(reqSeries, 322, 466, T.azurite, true);
    if (days.length > 1) {
      labelEnds(dateShort(days[0].date), dateShort(days.at(-1)!.date), 494);
    }
    drawUnboxedStats(
      [
        [zh ? '对话场次' : 'Conversations', exact(s.totalSessions)],
        [zh ? '单场均耗' : 'Per conversation', fmt(data.insights.avgTokensPerSession)],
        [zh ? '调用模型' : 'Models used', String(data.byModel.length)],
      ],
      522,
      104,
    );
  } else if (key === 'cost') {
    const discountPct =
      s.uncachedCostUsd > 0 ? Math.max(0, Math.min(1, s.cacheSavedUsd / s.uncachedCostUsd)) : 0;
    heroTextGeneric(
      formatUsdExact(s.totalCostUsd),
      zh ? '按公开 API 单价折算（计入提示词缓存后）' : 'Estimated at public API rates after prompt caching',
      74,
    );
    const costSeries = weekly
      ? groupActivity(days, 'week').map((w) => w.cost)
      : days.map((d) => d.costUsd);
    text(
      weekly ? (zh ? '每周估算费用' : 'Weekly est. cost') : zh ? '每日估算费用' : 'Daily est. cost',
      left,
      292,
      15,
      T.muted,
      400,
      'left',
      span,
      SONG_SERIF,
    );
    plotSong(costSeries, 322, 466, T.ochre, false);
    if (days.length > 1) {
      labelEnds(dateShort(days[0].date), dateShort(days.at(-1)!.date), 494);
    }
    drawUnboxedStats(
      [
        [zh ? '未缓存折算' : 'Uncached', formatUsdWhole(s.uncachedCostUsd)],
        [zh ? '缓存省下' : 'Cache saved', formatUsdWhole(s.cacheSavedUsd)],
        [zh ? '省金比例' : 'Reduction', pct(discountPct)],
      ],
      522,
      104,
    );
  } else {
    // 'source' card — unboxed classical ledger (zero OpenClaw)
    const official = rootAcct?.summary;
    const isCodexOnly = meta.selectedTool === 'codex';
    heroVolumeGeneric(
      s.totalTokens,
      `${exact(s.totalTokens)} Tokens · ${zh ? '重复部分已剔除' : 'Duplicates removed'}`,
      T.ink,
      80,
      'Tokens',
    );

    const ledger: [string, string, string?][] = [];
    if (rootAcct && official) {
      ledger.push([
        zh ? 'Codex 官方记录' : 'Codex official',
        exact(rootAcct.codexTotal),
        `${rootAcct.bucketCount} ${zh ? '个活跃日桶' : 'active buckets'}`,
      ]);
      const delta = rootAcct.codexTotal - rootAcct.localCodexTotal;
      const deltaText = fmt(Math.abs(delta));
      ledger.push([
        zh ? '本机 Codex 日志' : 'Local Codex logs',
        exact(rootAcct.localCodexTotal),
        zh
          ? `${delta === 0 ? '与官方一致' : `相差 ${deltaText}`}，以官方为准，不叠加`
          : `${delta === 0 ? 'Matches official' : `Diff ${deltaText}`}; not double-counted`,
      ]);
      if (!isCodexOnly) {
        const otherToolsTotal = Math.max(0, s.totalTokens - rootAcct.codexTotal);
        const otherCount = Math.max(0, visibleTools(data.byTool).length - 1);
        ledger.push([
          zh ? '其他工具合计' : 'Other tools',
          exact(otherToolsTotal),
          otherCount > 0 ? `${otherCount} ${zh ? '款工具' : 'tools'}` : undefined,
        ]);
      } else if (official.peakDailyTokens != null) {
        ledger.push([
          zh ? '单日峰值' : 'Peak day',
          exact(official.peakDailyTokens),
          s.peakDay?.date ? dotDate(s.peakDay.date) : undefined,
        ]);
      }
      if ((rootAcct.routedTokens ?? 0) > 0) {
        ledger.push([
          zh ? '已剔除重复用量' : 'Duplicates removed',
          exact(rootAcct.routedTokens!),
          zh ? '跨工具重复记录只计一次' : 'Counted once across tools',
        ]);
      } else if (!isCodexOnly && r.localDetail) {
        ledger.push([
          zh ? '本机细账合计' : 'Local detail total',
          exact(r.localDetail.summary.totalTokens),
          zh ? '模型、缓存与费用据此统计' : 'Used for models, cache & cost',
        ]);
      } else {
        ledger.push([
          zh ? '连续活跃纪录' : 'Streaks',
          `${official.longestStreakDays ?? s.longestStreak} / ${official.currentStreakDays ?? s.currentStreak}${zh ? ' 天' : 'd'}`,
          zh ? '最长连续 / 年末连续' : 'Best / current streak',
        ]);
      }
    } else {
      ledger.push([
        zh ? '覆盖工具 / 模型' : 'Tools / Models',
        `${visibleTools(data.byTool).length} / ${data.byModel.length}`,
      ]);
      ledger.push([zh ? '活跃项目' : 'Projects', exact(data.byProject.length)]);
      ledger.push([
        zh ? '往返交互 / 对话' : 'Exchanges / Chats',
        `${exact(s.totalRequests)} / ${exact(s.totalSessions)}`,
      ]);
      ledger.push([zh ? '无日期记录' : 'Undated tokens', exact(s.undatedTokens ?? 0)]);
    }

    const listTop = 290;
    const listH = 332;
    rule(listTop, left, span, true);
    const step = listH / ledger.length;
    ledger.forEach(([lbl, valStr, subNote], i) => {
      const top = listTop + i * step;
      if (i > 0) rule(top, left, span, false);
      const midY = top + step / 2;
      text(lbl, left, subNote ? midY - 2 : midY + 7, 18.5, T.ink, 400, 'left', 280, SONG_SERIF);
      if (subNote) text(subNote, left, midY + 20, 13.5, T.muted, 400, 'left', 300, SONG_SERIF);
      text(valStr, right, midY + 8, 22, T.ink, 400, 'right', 310, BODY_SERIF);
    });
  }

  // ==================== SHARED SONG COLOPHON FOOTER (CLEAN DATE ONLY, ZERO SCOPE SUFFIX!) ====================
  rule(648, left, span, true);
  const dateRange = `${dotDate(meta.startDate)} — ${dotDate(meta.endDate)}`;
  text(dateRange, left, 678, 13.5, T.muted, 400, 'left', 330, BODY_SERIF);
  if (footerLink) {
    text(footerLink, right, 678, 13.5, T.secondary, 400, 'right', 290, BODY_SERIF);
  }
  c.restore();
}

export const renderCard = paint;

async function waitForArtResources() {
  await ensureSongPlatesLoaded();
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font readiness failures
    }
  }
}

export async function renderCardAsync(
  canvas: HTMLCanvasElement,
  key: Section,
  options: ArtOptions,
  pixels = 1440,
) {
  await waitForArtResources();
  paint(canvas, key, options, pixels);
}

export function imageFor(key: Section, options: ArtOptions, pixels = 1440) {
  const canvas = document.createElement('canvas');
  paint(canvas, key, options, pixels);
  return canvas;
}

function blob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((ready, fail) =>
    canvas.toBlob((b) => (b ? ready(b) : fail(Error('PNG'))), 'image/png'),
  );
}

function yieldFrame() {
  return new Promise<void>((resolve) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });
}

function download(b: Blob, name: string) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(b);
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function safeFilePart(name: string) {
  return name.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '-');
}

export async function saveOne(key: Section, o: ArtOptions) {
  await waitForArtResources();
  const label = safeFilePart(titles[key][o.lang === 'zh' ? 0 : 1]);
  download(
    await blob(imageFor(key, o)),
    `赛博修仙-${label}-${o.report.meta.endDate}.png`,
  );
}

export const saveSingle = saveOne;

export async function saveSet(
  keys: Section[],
  o: ArtOptions,
  collage: boolean,
  onStep: (n: number) => void,
) {
  await waitForArtResources();
  const cols = keys.length <= 4 ? 2 : 3;
  const rows = Math.max(1, Math.ceil(keys.length / cols));
  const cell = 1080;
  const gap = 36;
  const pad = 56;
  const theme = o.light ? XUAN_LIGHT : PINE_DARK;
  const combined = document.createElement('canvas');
  if (collage) {
    combined.width = pad * 2 + cols * cell + (cols - 1) * gap;
    combined.height = pad * 2 + rows * cell + (rows - 1) * gap;
    const ctx = combined.getContext('2d')!;
    // Ru-ware pale sky-celadon / pine-soot exhibition mat backdrop
    ctx.fillStyle = theme.mat;
    ctx.fillRect(0, 0, combined.width, combined.height);
  }
  const files: { name: string; data: Uint8Array }[] = [];
  const name =
    'TokenGlass-' +
    (o.report.meta.selectedTool || 'all') +
    '-' +
    keys.length +
    '-' +
    o.report.meta.endDate;

  for (const [i, k] of keys.entries()) {
    const card = imageFor(k, o, collage ? cell : 1440);
    if (collage) {
      const ctx = combined.getContext('2d')!;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const dx = pad + col * (cell + gap);
      const dy = pad + row * (cell + gap);
      ctx.save();
      ctx.shadowColor = o.light ? 'rgba(54,66,60,0.12)' : 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = theme.paper;
      ctx.fillRect(dx, dy, cell, cell);
      ctx.restore();
      ctx.drawImage(card, dx, dy, cell, cell);
      onStep(i + 1);
      await yieldFrame();
    } else {
      files.push({
        name:
          String(i + 1).padStart(2, '0') +
          '-' +
          safeFilePart(titles[k][o.lang === 'zh' ? 0 : 1]) +
          '.png',
        data: new Uint8Array(await (await blob(card)).arrayBuffer()),
      });
      onStep(i + 1);
      await yieldFrame();
    }
  }
  if (collage) download(await blob(combined), name + '-grid.png');
  else download(makeZip(files), name + '.zip');
}
