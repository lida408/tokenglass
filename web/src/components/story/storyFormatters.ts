import type { TimeRange } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import { formatTokensCompact } from '../../utils/format';

/**
 * Resolves the display year for annual recaps so opening a 365-day recap in early January
 * (Jan 1–15) still labels the completed prior year cleanly (e.g. Jan 1, 2027 -> "2026").
 */
export function resolveDisplayYear(endDate: string, range: TimeRange): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((endDate ?? '').trim());
  if (!match) {
    const fallback = (endDate ?? '').slice(0, 4);
    return /^\d{4}$/.test(fallback) ? fallback : String(new Date().getFullYear());
  }
  const [, yyyy, mm, dd] = match;
  if (range === 'year' && mm === '01' && Number(dd) <= 15) {
    return String(Number(yyyy) - 1);
  }
  return yyyy;
}

/**
 * Splits a compact token readout like "1,476.8亿" or "147.7B" into numeric digits and unit
 * so numbers can render in precision mono while Chinese units render in Songti Serif.
 */
export function splitTokensDisplay(
  tokens: number,
  lang: Lang,
): { digits: string; unit: string; full: string } {
  const full = formatTokensCompact(tokens, lang);
  const match = /^([0-9,.]+)\s*(.*)$/.exec(full.trim());
  if (!match) {
    return { digits: full, unit: '', full };
  }
  return {
    digits: match[1],
    unit: match[2],
    full,
  };
}

const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

/**
 * Returns the authentic sexagenary cycle year name (e.g., 2026 -> "丙午").
 */
export function getGanzhiYear(yearInput: string | number): string {
  const year = Number(yearInput);
  if (!Number.isFinite(year) || year < 1900) return '岁末';
  const offset = ((year - 4) % 60 + 60) % 60;
  return `${HEAVENLY_STEMS[offset % 10]}${EARTHLY_BRANCHES[offset % 12]}`;
}

/**
 * Derives crisp 2-character seal calligraphy for the carved cinnabar stone stamp.
 */
export function getRealmSealChars(realmZh: string): string {
  const clean = realmZh.replace(/[期境]/g, '').trim();
  if (clean.length >= 2) return clean.slice(0, 2);
  return realmZh.slice(0, 2) || '修真';
}
