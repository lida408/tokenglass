import { toBlob } from 'html-to-image';
import type { DailyPoint, TokenReport } from '@shared/types/report';
import {
  formatCultivationLabel,
  getCultivationTier,
  resolveCultivationStatus,
} from '@shared/core/cultivation';
import {
  formatPercent,
  formatRangeLabel,
  formatTokensCompact,
  formatTokensFull,
  formatUsd,
  generateSocialCaption,
  getProviderColor,
  normalizeHandle,
  safeNumber,
  sanitizeReportForExport,
  truncateText,
} from '@shared/cli/format';
import { generateGithubSvgCard } from '@shared/cli/svg-card';

export {
  formatCultivationLabel,
  formatPercent,
  formatRangeLabel,
  formatTokensCompact,
  formatTokensFull,
  formatUsd,
  generateGithubSvgCard,
  generateSocialCaption,
  getCultivationTier,
  getProviderColor,
  normalizeHandle,
  resolveCultivationStatus,
  safeNumber,
  sanitizeReportForExport,
  truncateText,
};

export const CARD_FONT_SANS =
  "'Songti SC', 'STSong', 'Noto Serif SC', 'Source Han Serif SC', 'Baskerville', 'Georgia', serif";

export const CARD_FONT_MONO =
  "'Baskerville', 'Palatino', 'Georgia', 'Songti SC', 'STSong', serif";

export const CARD_FONT_DISPLAY =
  "'Didot', 'Bodoni 72', 'Baskerville', 'Palatino', 'Georgia', 'Songti SC', 'STSong', serif";

/**
 * Exports a canonical (untransformed) card DOM element to a crisp 2x PNG and triggers download.
 * Automatically retries with `skipFonts: true` if external font CSS rules throw a CORS error.
 */
export async function exportCardToPng(
  element: HTMLElement,
  width: number,
  height: number,
  filename: string,
): Promise<void> {
  const baseOptions = {
    width,
    height,
    pixelRatio: 2,
    cacheBust: true,
    style: {
      transform: 'none',
      transformOrigin: 'top left',
      margin: '0',
    },
  };

  let blob: Blob | null;
  try {
    blob = await toBlob(element, baseOptions);
  } catch {
    // Fallback if a browser blocks cross-origin stylesheet font rules
    blob = await toBlob(element, { ...baseOptions, skipFonts: true });
  }

  if (!blob || !blob.size) throw new Error('No PNG data');
  downloadBlob(blob,filename);
}

export function downloadTextFile(content: string, filename: string, mimeType: string): void {
  downloadBlob(new Blob([content], { type: mimeType }), filename);
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to textarea fallback
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function buildGithubMarkdownSnippet(handle?: string): string {
  const cleanHandle = normalizeHandle(handle);
  const alt = cleanHandle ? `TokenGlass AI Usage — ${cleanHandle}` : 'TokenGlass AI Token Usage';
  return [
    `<!-- Generated locally with \`npx -y github:lida408/tokenglass export --format svg -o tokenglass.svg\` -->`,
    `<p align="center">`,
    `  <a href="https://github.com/lida408/tokenglass">`,
    `    <img src="./tokenglass.svg" alt="${alt}" width="840" />`,
    `  </a>`,
    `</p>`,
  ].join('\n');
}

/**
 * Prepares a right-aligned grid of intensity values (0..4) for a `cols x 7` heatmap sparkgrid.
 */
export function buildHeatmapGrid(dailySeries: DailyPoint[], cols: number): number[][] {
  const totalSlots = cols * 7;
  const slice = dailySeries.slice(-totalSlots);
  const offset = Math.max(0, totalSlots - slice.length);
  const grid: number[][] = [];
  for (let col = 0; col < cols; col++) {
    const column: number[] = [];
    for (let row = 0; row < 7; row++) {
      const slot = col * 7 + row;
      const idx = slot - offset;
      const pt = idx >= 0 ? slice[idx] : undefined;
      column.push(pt ? Math.max(0, Math.min(4, Math.round(safeNumber(pt.intensity)))) : 0);
    }
    grid.push(column);
  }
  return grid;
}

/**
 * Deterministic pseudo-barcode bar widths for the Thermal Receipt footer.
 */
export function buildBarcodeBars(seedText: string, barCount = 54): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < barCount; i++) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const v = Math.abs(hash) % 10;
    bars.push(v < 4 ? 1 : v < 8 ? 2 : 3);
  }
  return bars;
}

export function getDisplayProjects(report: TokenReport, privacyMode: boolean) {
  return report.byProject.map((p, idx) => ({
    ...p,
    displayName: privacyMode || report.meta.privacySafe ? p.maskedName || `project-${idx + 1}` : p.projectName,
  }));
}
