/// <reference types="vite/client" />

import booksFriezeSrc from './books-frieze.jpg?inline';
import mountainsMistSrc from './mountains-mist.jpg?inline';
import xuanPaperSrc from './xuan-paper.jpg?inline';

export const songAssetUrls = {
  xuanPaper: xuanPaperSrc,
  mountainsMist: mountainsMistSrc,
  booksFrieze: booksFriezeSrc,
} as const;

export interface SongPlates {
  xuanPaper: HTMLImageElement | null;
  mountainsMist: HTMLImageElement | null;
  booksFrieze: HTMLImageElement | null;
}

const plates: SongPlates = {
  xuanPaper: null,
  mountainsMist: null,
  booksFrieze: null,
};

const listeners = new Set<() => void>();
let loadPromise: Promise<SongPlates> | null = null;

function notifyReady() {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  }
}

function loadImage(src: string, key: keyof SongPlates): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    const done = (ok: boolean) => {
      if (ok && img.naturalWidth > 0) {
        plates[key] = img;
        notifyReady();
        resolve(img);
      } else {
        resolve(null);
      }
    };
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(
          () => done(true),
          () => done(true),
        );
      } else {
        done(true);
      }
    };
    img.onerror = () => done(false);
    img.src = src;
    if (img.complete && img.naturalWidth > 0) {
      done(true);
    }
  });
}

export function ensureSongPlatesLoaded(): Promise<SongPlates> {
  if (!loadPromise) {
    loadPromise = Promise.all([
      loadImage(xuanPaperSrc, 'xuanPaper'),
      loadImage(mountainsMistSrc, 'mountainsMist'),
      loadImage(booksFriezeSrc, 'booksFrieze'),
    ]).then(() => plates);
  }
  return loadPromise;
}

export function getSongPlates(): SongPlates {
  if (!loadPromise && typeof Image !== 'undefined') {
    void ensureSongPlatesLoaded();
  }
  return plates;
}

export function onSongPlatesReady(cb: () => void): () => void {
  listeners.add(cb);
  if (!loadPromise && typeof Image !== 'undefined') {
    void ensureSongPlatesLoaded();
  }
  return () => {
    listeners.delete(cb);
  };
}

// Offscreen cached seamless Song plate processors
type ProcessedKey =
  | 'mountains-light'
  | 'mountains-dark'
  | 'mountains-corner-light'
  | 'mountains-corner-dark'
  | 'books-light'
  | 'books-dark';
const processedCache: Partial<Record<ProcessedKey, HTMLCanvasElement>> = {};

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  return el;
}

/**
 * Sample average RGB from the top strip of an image to estimate its paper backdrop color.
 */
function sampleBackdrop(data: Uint8ClampedArray, w: number, h: number): [number, number, number] {
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  const sampleRows = Math.min(12, Math.max(2, Math.floor(h * 0.04)));
  for (let y = 0; y < sampleRows; y++) {
    for (let x = 0; x < w; x += 4) {
      const idx = (y * w + x) * 4;
      r += data[idx];
      g += data[idx + 1];
      b += data[idx + 2];
      count++;
    }
  }
  if (!count) return [245, 243, 236];
  return [
    Math.max(210, Math.round(r / count)),
    Math.max(210, Math.round(g / count)),
    Math.max(200, Math.round(b / count)),
  ];
}

/**
 * Normalizes warm ivory backdrop to pure white (#FFFFFF) with feathered outer edges so
 * `globalCompositeOperation = 'multiply'` blends pigment seamlessly with ZERO box seam.
 */
function buildLightMultiplyPlate(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetW: number,
  targetH: number,
  featherEdges: { top: number; bottom: number; left: number; right: number },
  contrastBoost = 1.0,
): HTMLCanvasElement | null {
  const c = makeCanvas(targetW, targetH);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const d = imgData.data;
  const [bgR, bgG, bgB] = sampleBackdrop(d, targetW, targetH);
  const scaleR = 255 / bgR;
  const scaleG = 255 / bgG;
  const scaleB = 255 / bgB;

  for (let y = 0; y < targetH; y++) {
    const ny = y / Math.max(1, targetH - 1);
    let fy = 1;
    if (featherEdges.top > 0 && ny < featherEdges.top) {
      fy = Math.min(fy, ny / featherEdges.top);
    }
    if (featherEdges.bottom > 0 && 1 - ny < featherEdges.bottom) {
      fy = Math.min(fy, (1 - ny) / featherEdges.bottom);
    }
    for (let x = 0; x < targetW; x++) {
      const nx = x / Math.max(1, targetW - 1);
      let fx = 1;
      if (featherEdges.left > 0 && nx < featherEdges.left) {
        fx = Math.min(fx, nx / featherEdges.left);
      }
      if (featherEdges.right > 0 && 1 - nx < featherEdges.right) {
        fx = Math.min(fx, (1 - nx) / featherEdges.right);
      }
      const fade = Math.max(0, Math.min(1, fx * fy));
      const smooth = fade * fade * (3 - 2 * fade);
      const i = (y * targetW + x) * 4;

      // Normalize paper white point to 255 so empty paper becomes invisible under multiply
      let nr = Math.min(255, d[i] * scaleR);
      let ng = Math.min(255, d[i + 1] * scaleG);
      let nb = Math.min(255, d[i + 2] * scaleB);

      // Clip very faint residual sky dust (< 2.5% darkness) cleanly to pure white
      if (nr > 249 && ng > 249 && nb > 248) {
        nr = 255;
        ng = 255;
        nb = 255;
      } else if (contrastBoost !== 1.0) {
        nr = Math.max(0, 255 - (255 - nr) * contrastBoost);
        ng = Math.max(0, 255 - (255 - ng) * contrastBoost);
        nb = Math.max(0, 255 - (255 - nb) * contrastBoost);
      }

      // Feather toward pure white at edges so multiply dissolves invisibly
      d[i] = Math.round(255 - (255 - nr) * smooth);
      d[i + 1] = Math.round(255 - (255 - ng) * smooth);
      d[i + 2] = Math.round(255 - (255 - nb) * smooth);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return c;
}

/**
 * Converts pale ink/celadon mountains into luminous translucent Ru-ware celadon mist
 * on transparent alpha for serene Pine-soot dark mode.
 */
function buildDarkMountainsPlate(
  img: HTMLImageElement,
  sxFrac = 0,
  leftFeather = 0.05,
): HTMLCanvasElement | null {
  const sx = Math.round(img.naturalWidth * sxFrac);
  const sw = Math.max(1, img.naturalWidth - sx);
  const sy = 300;
  const sh = Math.min(500, img.naturalHeight - sy);
  const targetW = sxFrac > 0 ? 720 : 1080;
  const targetH = 380;
  const c = makeCanvas(targetW, targetH);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const d = imgData.data;
  const [bgR, bgG, bgB] = sampleBackdrop(d, targetW, targetH);
  const bgLuma = bgR * 0.299 + bgG * 0.587 + bgB * 0.114;

  for (let y = 0; y < targetH; y++) {
    const ny = y / Math.max(1, targetH - 1);
    const fyTop = ny < 0.2 ? ny / 0.2 : 1;
    const fyBot = 1 - ny < 0.1 ? (1 - ny) / 0.1 : 1;
    const fy = fyTop * fyBot;
    for (let x = 0; x < targetW; x++) {
      const nx = x / Math.max(1, targetW - 1);
      const fxLeft = leftFeather > 0 && nx < leftFeather ? nx / leftFeather : 1;
      const fxRight = 1 - nx < 0.05 ? (1 - nx) / 0.05 : 1;
      const f = Math.max(0, Math.min(1, fxLeft * fxRight * fy));
      const smooth = f * f * (3 - 2 * f);
      const i = (y * targetW + x) * 4;
      const luma = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      const inkDensity = Math.max(0, Math.min(1, (bgLuma - luma) / 140));
      const cleanDensity = inkDensity < 0.03 ? 0 : Math.pow(inkDensity, 0.9);
      const a = Math.min(255, Math.round(cleanDensity * smooth * 175));
      // Soft moonlight Ru-ware celadon silver pigment
      d[i] = 148;
      d[i + 1] = 178;
      d[i + 2] = 169;
      d[i + 3] = a;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return c;
}

/**
 * Flood-fills exterior warm-cream backdrop around the books frieze into transparent alpha
 * so the rich watercolor thread-bound books retain authentic color on dark pine-soot paper.
 */
function buildDarkBooksPlate(img: HTMLImageElement): HTMLCanvasElement | null {
  const sx = 170;
  const sy = 204;
  const sw = Math.min(940, img.naturalWidth - sx);
  const sh = Math.min(330, img.naturalHeight - sy);
  const targetW = 860;
  const targetH = Math.round((sh / sw) * targetW);
  const c = makeCanvas(targetW, targetH);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const d = imgData.data;
  const [bgR, bgG, bgB] = sampleBackdrop(d, targetW, targetH);

  const total = targetW * targetH;
  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isBg = (idx: number) => {
    const p = idx * 4;
    const dr = Math.abs(d[p] - bgR);
    const dg = Math.abs(d[p + 1] - bgG);
    const db = Math.abs(d[p + 2] - bgB);
    return dr + dg + db < 36;
  };

  const enqueue = (x: number, y: number) => {
    const idx = y * targetW + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isBg(idx)) {
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // Seed flood fill around all 4 border edges
  for (let x = 0; x < targetW; x++) {
    enqueue(x, 0);
    enqueue(x, targetH - 1);
  }
  for (let y = 0; y < targetH; y++) {
    enqueue(0, y);
    enqueue(targetW - 1, y);
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % targetW;
    const cy = (cur - cx) / targetW;
    if (cx > 0) enqueue(cx - 1, cy);
    if (cx + 1 < targetW) enqueue(cx + 1, cy);
    if (cy > 0) enqueue(cx, cy - 1);
    if (cy + 1 < targetH) enqueue(cx, cy + 1);
  }

  for (let idx = 0; idx < total; idx++) {
    const p = idx * 4;
    if (bgMask[idx]) {
      d[p + 3] = 0;
    } else {
      // Gently check 1px neighbor for anti-aliased edge softening
      const x = idx % targetW;
      const y = (idx - x) / targetW;
      let bgNeighbors = 0;
      if (x > 0 && bgMask[idx - 1]) bgNeighbors++;
      if (x + 1 < targetW && bgMask[idx + 1]) bgNeighbors++;
      if (y > 0 && bgMask[idx - targetW]) bgNeighbors++;
      if (y + 1 < targetH && bgMask[idx + targetW]) bgNeighbors++;
      // Slightly soften luminance so books sit harmoniously on dark pine-soot
      d[p] = Math.round(d[p] * 0.88);
      d[p + 1] = Math.round(d[p + 1] * 0.88);
      d[p + 2] = Math.round(d[p + 2] * 0.87);
      d[p + 3] = bgNeighbors >= 2 ? 155 : bgNeighbors === 1 ? 215 : 242;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return c;
}

export function getProcessedSongPlate(
  kind: 'mountains' | 'mountains-corner' | 'books',
  light: boolean,
): HTMLCanvasElement | null {
  const key: ProcessedKey = `${kind}-${light ? 'light' : 'dark'}`;
  const cached = processedCache[key];
  if (cached) return cached;

  const p = getSongPlates();
  let built: HTMLCanvasElement | null = null;
  if (kind === 'mountains' && p.mountainsMist) {
    built = light
      ? buildLightMultiplyPlate(
          p.mountainsMist,
          0,
          300,
          p.mountainsMist.naturalWidth,
          Math.min(500, p.mountainsMist.naturalHeight - 300),
          1080,
          380,
          { top: 0.18, bottom: 0.08, left: 0.04, right: 0.04 },
          1.12,
        )
      : buildDarkMountainsPlate(p.mountainsMist, 0, 0.05);
  } else if (kind === 'mountains-corner' && p.mountainsMist) {
    const sx = Math.round(p.mountainsMist.naturalWidth * 0.34);
    const sw = Math.max(1, p.mountainsMist.naturalWidth - sx);
    built = light
      ? buildLightMultiplyPlate(
          p.mountainsMist,
          sx,
          300,
          sw,
          Math.min(500, p.mountainsMist.naturalHeight - 300),
          720,
          380,
          // Wide smoothstep horizontal left feather (44%) eliminates any vertical crop seam completely
          { top: 0.24, bottom: 0.08, left: 0.44, right: 0.05 },
          1.08,
        )
      : buildDarkMountainsPlate(p.mountainsMist, 0.34, 0.44);
  } else if (kind === 'books' && p.booksFrieze) {
    built = light
      ? buildLightMultiplyPlate(
          p.booksFrieze,
          170,
          204,
          Math.min(940, p.booksFrieze.naturalWidth - 170),
          Math.min(330, p.booksFrieze.naturalHeight - 204),
          860,
          302,
          { top: 0.04, bottom: 0.04, left: 0.02, right: 0.02 },
          1.04,
        )
      : buildDarkBooksPlate(p.booksFrieze);
  }

  if (built) {
    processedCache[key] = built;
  }
  return built;
}

// Kick off background eager preload immediately when loaded in a browser context
if (typeof Image !== 'undefined') {
  void ensureSongPlatesLoaded();
}
