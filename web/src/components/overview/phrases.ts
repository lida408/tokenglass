import { resolveCultivationStatus } from '@shared/core/cultivation';
import type { ReportInsights } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import { formatPercent } from '../../utils/format';

/** About 100,000 Chinese characters (or English words). Same yardstick as the "literature" card. */
export const TOKENS_PER_BOOK = 133_333;
const ASCENSION = 1_000_000_000_000;

/** Crisp single-line book volume equivalent matching the Song monograph hero. */
export function bookLine(tokens: number, lang: Lang) {
  const books = tokens / TOKENS_PER_BOOK;
  if (lang === 'zh') {
    if (books < 1) return '尚不足 1 册十万字长篇书，才刚翻开扉页';
    const count =
      books >= 10_000
        ? `${(books / 10_000).toFixed(1)} 万册`
        : `${Math.round(books).toLocaleString('en-US')} 册`;
    return `相当于 ${count}十万字长篇书`;
  }
  if (books < 1) return 'Just opening page one — under a single 100k-word book';
  const n = Math.round(books);
  const count =
    books >= 1_000_000
      ? `${(books / 1_000_000).toFixed(2)}M`
      : n.toLocaleString('en-US');
  return `Equivalent to ${count} full-length 100k-word ${n === 1 ? 'book' : 'books'}`;
}

/** Crisp horizontal cultivation progress line using Arabic numerals only. */
export function cultivationLine(tokens: number, lang: Lang) {
  const { current, stageZh, stageEn } = resolveCultivationStatus(tokens);
  const top = current.level === 12;
  const pct = Math.min(999.9, (tokens / ASCENSION) * 100);
  const pctText = pct >= 10 ? `${pct.toFixed(1)}%` : pct >= 0.1 ? `${pct.toFixed(1)}%` : '<0.1%';
  if (lang === 'zh') {
    const baseRealm = current.realmZh.replace(/期$/, '');
    const rank = top ? current.realmZh : `${baseRealm}${stageZh}`;
    if (tokens >= ASCENSION) {
      return `若以修仙计，已入${rank} · 越过 10,000 亿飞升之境（${pctText}）`;
    }
    const distance = tokens >= ASCENSION * 0.6 ? '距 10,000 亿飞升在望' : '距 10,000 亿飞升尚远';
    return `若以修仙计，相当于${rank} · ${distance}（${pctText}）`;
  }
  const rank = top ? current.realmEn : `${current.realmEn} (${stageEn})`;
  if (tokens >= ASCENSION) {
    return `In cultivation terms: ${rank} · past 1T Ascension (${pctText})`;
  }
  const distance = tokens >= ASCENSION * 0.6 ? '1T Ascension in sight' : 'far from 1T Ascension';
  return `In cultivation terms: ${rank} · ${distance} (${pctText})`;
}

/** Grounded real-world analogy for API gross value & cache savings (matches Moments Card 02). */
export function usdAnalogy(usd: number, kind: 'total' | 'saved', lang: Lang): string {
  const v = Number.isFinite(usd) && usd > 0 ? usd : 0;
  if (lang === 'zh') {
    if (kind === 'total') {
      if (v >= 300_000) return '一线城市一套房首付';
      if (v >= 150_000) return '一台顶配保时捷 Taycan';
      if (v >= 60_000) return '一台豪华纯电轿车';
      if (v >= 15_000) return '一台顶配 Mac Studio 工作站';
      if (v >= 3_000) return '一台高配 MacBook Pro';
      if (v >= 500) return '一部旗舰手机';
      if (v >= 80) return '几顿精致晚宴';
      return '几杯手冲咖啡';
    }
    if (v >= 200_000) return '一台顶配保时捷 Taycan';
    if (v >= 80_000) return '一台高端新能源 SUV';
    if (v >= 20_000) return '一台国产豪华纯电轿车';
    if (v >= 5_000) return '一台高配 MacBook Pro';
    if (v >= 800) return '一部旗舰手机';
    if (v >= 100) return '一顿丰盛晚宴';
    return '几杯手冲咖啡';
  }
  if (kind === 'total') {
    if (v >= 300_000) return 'a tier-1 city apartment down payment';
    if (v >= 150_000) return 'a top-spec Porsche Taycan';
    if (v >= 60_000) return 'a luxury electric sedan';
    if (v >= 15_000) return 'a maxed-out Mac Studio workstation';
    if (v >= 3_000) return 'a loaded MacBook Pro';
    if (v >= 500) return 'a flagship smartphone';
    if (v >= 80) return 'a few fine dinners';
    return 'a few pour-over coffees';
  }
  if (v >= 200_000) return 'a top-spec Porsche Taycan';
  if (v >= 80_000) return 'a premium electric SUV';
  if (v >= 20_000) return 'a modern EV sedan';
  if (v >= 5_000) return 'a loaded MacBook Pro';
  if (v >= 800) return 'a flagship smartphone';
  if (v >= 100) return 'a celebratory dinner';
  return 'a few pour-over coffees';
}

/** Cache hit rate, explained cleanly. */
export function cacheLine(rate: number, lang: Lang) {
  const share = rate >= 1 ? 100 : Math.min(99, Math.round(rate * 100));
  if (lang === 'zh') {
    return share < 1
      ? '目前几乎全是第一次读的新内容，缓存还没派上用场。'
      : `AI 每读 100 份内容，约 ${share} 份直接复用既有上下文，无需从头计费。`;
  }
  return share < 1
    ? 'Nearly everything here was read fresh, so cache has yet to help.'
    : `Of every 100 tokens read, roughly ${share} came straight from cache at a steep discount.`;
}

function partOfDay(hour: number, zh: boolean) {
  if (hour < 5 || hour >= 22) return zh ? '深夜' : 'late night';
  if (hour < 9) return zh ? '清晨' : 'early morning';
  if (hour < 12) return zh ? '上午' : 'morning';
  if (hour < 14) return zh ? '正午' : 'midday';
  if (hour < 18) return zh ? '午后' : 'afternoon';
  return zh ? '晚间' : 'evening';
}

/** One readable sentence for the 24-hour circadian grid. */
export function rhythmLine(i: ReportInsights, lang: Lang) {
  const zh = lang === 'zh';
  const night = formatPercent(i.nightOwlRatio);
  const mood =
    i.nightOwlRatio >= 0.3
      ? zh
        ? '算得上半个守夜人'
        : 'a night owl by any measure'
      : i.nightOwlRatio >= 0.1
        ? zh
          ? '偶尔挑灯夜战'
          : 'the odd late lamp'
        : zh
          ? '作息相当端正'
          : 'admirably civil hours';
  return zh
    ? `最忙的时候多在${partOfDay(i.peakHour, true)}。22 点至次日 5 点占 ${night}，${mood}；周末占 ${formatPercent(i.weekendRatio)}。`
    : `Busiest in the ${partOfDay(i.peakHour, false)}. 10 pm to 5 am holds ${night}: ${mood}. Weekends hold ${formatPercent(i.weekendRatio)}.`;
}
