/**
 * Standalone, zero-dependency, offline dual-form 3D Collectible (.html).
 * Matches the museum-grade Obsidian-Gold 《玄玉灵契》 + 《流光银票》 aesthetic:
 * - Pure obsidian darkroom (#060608) + antique gold (#D6B36A) + celadon jade (#94B8A6) + eroded cinnabar seal (#A62626)
 * - Inline SVG feTurbulence carved stone seal + banknote Guilloché engraving + micro-grain paper/stone stock
 * - Second-order Hooke spring tilt + Lissajous weightless levitation + 1.5px conic specular rim
 * - Seamless bottom VisionOS dock toggling Obsidian Relic (3D flip) <-> Floating Anti-Counterfeit Silver Bill
 * - Strictly 0 external network requests & full HTML/XML escaping for XSS safety.
 */

import type { TokenReport } from '../types/report.js';
import { formatCultivationLabel, resolveCultivationStatus } from '../core/cultivation.js';
import { generateStoryInsights } from '../core/storytelling.js';
import {
  escapeXml,
  formatPercent,
  formatRangeLabel,
  formatTokensCompact,
  formatUsd,
  normalizeHandle,
  sanitizeReportForExport,
  type Lang,
} from './format.js';

export interface FloatingHtmlCardOptions {
  lang?: Lang;
  handle?: string;
  privacy?: boolean;
  hideCost?: boolean;
  supplementNote?: string;
  initialForm?: 'talisman' | 'bill';
  initialBillTone?: 'obsidian' | 'bone';
  sourceLabel?: string;
}

function splitCompact(full: string): { digits: string; unit: string } {
  const m = /^([0-9,.]+)\s*(.*)$/.exec(full.trim());
  if (!m) return { digits: full, unit: '' };
  return { digits: m[1], unit: m[2] };
}

function buildSealSvgMarkup(text: string, size: number, filterId: string, yin = false): string {
  const chars = Array.from(text.trim()).slice(0, 2);
  const c0 = escapeXml(chars[0] ?? '修');
  const c1 = escapeXml(chars[1] ?? '真');
  const ink = '#B22A2A';
  const inkLight = '#D9443D';
  const body = yin
    ? `<rect x="6" y="6" width="76" height="76" rx="5" fill="${ink}" fill-opacity="0.92"/>
       <rect x="10" y="10" width="68" height="68" rx="3" stroke="#F5F0E6" stroke-opacity="0.28" stroke-width="1"/>`
    : `<rect x="6" y="6" width="76" height="76" rx="5" fill="${ink}" fill-opacity="0.1" stroke="${inkLight}" stroke-width="4.2"/>
       <rect x="12" y="12" width="64" height="64" rx="2.5" stroke="${ink}" stroke-width="1.2" stroke-opacity="0.65"/>`;
  const fill = yin ? '#F6F1E7' : inkLight;
  return `<svg width="${size}" height="${size}" viewBox="0 0 88 88" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <filter id="${filterId}" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.11" numOctaves="3" seed="17" result="noise"/>
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.3" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>
    <g filter="url(#${filterId})">
      ${body}
      <text x="44" y="38" text-anchor="middle" fill="${fill}" font-size="26" font-weight="900" font-family='"Songti SC","STSong","Noto Serif SC",Georgia,serif'>${c0}</text>
      <text x="44" y="69" text-anchor="middle" fill="${fill}" font-size="26" font-weight="900" font-family='"Songti SC","STSong","Noto Serif SC",Georgia,serif'>${c1}</text>
      <circle cx="14" cy="14" r="1.4" fill="#0E0F12" fill-opacity="0.6"/>
      <circle cx="74" cy="70" r="1.8" fill="#0E0F12" fill-opacity="0.55"/>
    </g>
  </svg>`;
}

export function generateFloatingHtmlCard(
  report: TokenReport,
  options: FloatingHtmlCardOptions = {},
): string {
  const lang: Lang = options.lang ?? 'zh';
  const hideCost = Boolean(options.hideCost);
  const initialForm: 'talisman' | 'bill' = options.initialForm === 'bill' ? 'bill' : 'talisman';
  const initialBillTone: 'obsidian' | 'bone' =
    options.initialBillTone === 'bone' ? 'bone' : 'obsidian';
  const clean = sanitizeReportForExport(report, { privacy: options.privacy });
  const { summary, insights, meta } = clean;
  const cultivation = insights.cultivation ?? resolveCultivationStatus(summary.totalTokens);
  const story = generateStoryInsights(clean);

  const defaultSourceLabel =
    meta.mode === 'demo' ? 'DEMO SAMPLE · NOT SCANNED' : '100% OFFLINE';
  const sourceLabel = (options.sourceLabel && options.sourceLabel.trim()) || defaultSourceLabel;

  const handle = normalizeHandle(options.handle);
  const year = String(meta.endDate ?? '').slice(0, 4);
  const realmFull = formatCultivationLabel(cultivation, lang, true);
  const realmShort = formatCultivationLabel(cultivation, lang, false);
  const realmTitle = lang === 'zh' ? cultivation.current.titleZh : cultivation.current.titleEn;
  const archetypeTitle = lang === 'zh' ? insights.archetype.titleZh : insights.archetype.titleEn;
  const rangeLabel = formatRangeLabel(meta.range, lang);
  const totalFormatted = formatTokensCompact(summary.totalTokens, lang);
  const split = splitCompact(totalFormatted);
  const savedFormatted = formatUsd(summary.cacheSavedUsd);
  const costFormatted = formatUsd(summary.totalCostUsd);
  const uncachedFormatted = formatUsd(summary.uncachedCostUsd);
  const hitPct = formatPercent(summary.cacheHitRate, 1);
  const progressRaw = Number(cultivation.progress);
  const progressPct = Math.max(
    4,
    Math.min(100, Math.round((Number.isFinite(progressRaw) ? progressRaw : 0) * 100)),
  );
  const sealChars = cultivation.current.realmZh.replace(/[期境]/g, '').slice(0, 2) || '修真';

  const nextLine = cultivation.next
    ? lang === 'zh'
      ? `距「${cultivation.next.realmZh}」尚差 ${formatTokensCompact(cultivation.tokensToNext, 'zh')}`
      : `${formatTokensCompact(cultivation.tokensToNext, 'en')} to ${cultivation.next.realmEn}`
    : lang === 'zh'
      ? '十二重天圆满 · 证道鸿蒙'
      : 'Primordial Apex Reached';

  const shortPoetic =
    summary.totalTokens <= 0
      ? lang === 'zh'
        ? '暂未记录到算力消耗'
        : 'No compute volume recorded'
      : summary.totalTokens < 250_000
        ? lang === 'zh'
          ? `约 ${insights.funEquivalents.bookPages.toLocaleString('en-US')} 页书卷 · ~${formatTokensCompact(insights.funEquivalents.codeLinesApprox, 'zh')} 行代码`
          : `~${insights.funEquivalents.bookPages.toLocaleString('en-US')} book pages · ~${formatTokensCompact(insights.funEquivalents.codeLinesApprox, 'en')} LOC`
        : story.typingYearsApprox >= 1
          ? lang === 'zh'
            ? `相当于精读 ${insights.funEquivalents.novelsRead.toLocaleString('en-US')} 本《沙丘》 · 人类手打约 ${story.typingYearsApprox.toLocaleString('en-US')} 年`
            : `Equal to ${insights.funEquivalents.novelsRead.toLocaleString('en-US')} copies of Dune · ~${story.typingYearsApprox.toLocaleString('en-US')} yrs typing`
          : lang === 'zh'
            ? `相当于精读 ${insights.funEquivalents.novelsRead.toLocaleString('en-US')} 本《沙丘》 · 约 ${formatTokensCompact(insights.funEquivalents.codeLinesApprox, 'zh')} 行代码`
            : `Equal to ${insights.funEquivalents.novelsRead.toLocaleString('en-US')} copies of Dune · ~${formatTokensCompact(insights.funEquivalents.codeLinesApprox, 'en')} LOC`;

  const shieldSubLine = hideCost
    ? lang === 'zh'
      ? `复用 ${formatTokensCompact(summary.cacheReadTokens, 'zh')} 历史上下文（已隐藏金额）`
      : `${formatTokensCompact(summary.cacheReadTokens, 'en')} cached context reused (cost hidden)`
    : summary.cacheSavedUsd > 0
      ? lang === 'zh'
        ? `直打 ${story.walletShield.foldZh} · 省出${story.walletShield.metaphorZh}`
        : `${story.walletShield.offPctEn} off · ${story.walletShield.metaphorEn}`
      : lang === 'zh'
        ? story.walletShield.headlineZh
        : story.walletShield.headlineEn;

  const circadianLine = lang === 'zh' ? story.circadianPoeticZh : story.circadianPoeticEn;
  const topWeapon = story.topWeapons[0];
  const peakHH = String(insights.peakHour).padStart(2, '0');
  const serialNo = `TG-${year}-${String(summary.activeDays).padStart(3, '0')}-${String(cultivation.current.level).padStart(2, '0')}`;

  const unlockedMedals = story.achievements.filter((a) => a.unlocked).slice(0, 6);
  const medalsHtml = unlockedMedals
    .map((m) => {
      const rawMetric =
        hideCost && m.id === 'cache-alchemist'
          ? lang === 'zh'
            ? `命中 ${hitPct}`
            : `${hitPct} Hit`
          : lang === 'zh'
            ? m.metricTextZh
            : m.metricTextEn;
      const safeMetric = hideCost && /\$\d/.test(rawMetric) ? hitPct : rawMetric;
      return `
      <div class="medal ${m.rarity === 'mythic' ? 'mythic' : ''}">
        <div class="seal-ch">${escapeXml(m.sealChar)}</div>
        <div class="m-info">
          <div class="m-name">${escapeXml(lang === 'zh' ? m.titleZh : m.titleEn)}</div>
          <div class="m-val">${escapeXml(safeMetric)}</div>
        </div>
      </div>`;
    })
    .join('');

  const weaponsHtml = story.topWeapons
    .map(
      (w) => `
      <div class="weapon">
        <div class="w-top">
          <span class="w-rank">0${escapeXml(String(w.rank))}</span>
          <span class="w-name">${escapeXml(w.model.displayName)}</span>
          <span class="w-num">${escapeXml(formatTokensCompact(w.model.totalTokens, lang))}</span>
        </div>
        <div class="w-desc">${escapeXml(lang === 'zh' ? w.commentaryZh : w.commentaryEn)}</div>
      </div>`,
    )
    .join('');

  const billItems = [
    {
      code: '01',
      label: lang === 'zh' ? '年度算力总吞吐' : 'ANNUAL TOKEN VOLUME',
      value: totalFormatted,
      insight: shortPoetic,
      tone: 'gold',
    },
    {
      code: '02',
      label: hideCost
        ? lang === 'zh'
          ? '缓存护盾命中率'
          : 'PROMPT CACHE HIT'
        : lang === 'zh'
          ? '缓存天劫减免'
          : 'CACHE SHIELD REBATE',
      value: hideCost ? hitPct : summary.cacheSavedUsd > 0 ? `-${savedFormatted}` : savedFormatted,
      insight: hideCost
        ? lang === 'zh'
          ? `命中率 ${hitPct}，复用 ${formatTokensCompact(summary.cacheReadTokens, 'zh')} 缓存上下文（已隐藏金额）`
          : `${hitPct} hit rate · ${formatTokensCompact(summary.cacheReadTokens, 'en')} cached context reused (cost hidden)`
        : summary.cacheSavedUsd > 0
          ? lang === 'zh'
            ? `命中率 ${hitPct}，直打 ${story.walletShield.foldZh}，省出${story.walletShield.metaphorZh}`
            : `${hitPct} hit rate (${story.walletShield.offPctEn} off) — saved ${story.walletShield.metaphorEn}`
          : lang === 'zh'
            ? `命中率 ${hitPct}，${story.walletShield.headlineZh}`
            : `${hitPct} hit rate · ${story.walletShield.headlineEn}`,
      tone: 'jade',
    },
    {
      code: '03',
      label: lang === 'zh' ? '头号本命法宝' : 'FLAGSHIP MODEL',
      value: topWeapon ? topWeapon.model.displayName : '—',
      insight: topWeapon
        ? lang === 'zh'
          ? `扛下全年 ${Math.round(topWeapon.model.tokenShare * 100)}% 重型工程，出鞘 ${topWeapon.model.requests.toLocaleString('en-US')} 次`
          : `Carried ${Math.round(topWeapon.model.tokenShare * 100)}% of total load across ${topWeapon.model.requests.toLocaleString('en-US')} calls`
        : '—',
      tone: 'plain',
    },
    {
      code: '04',
      label: lang === 'zh' ? '封神爆发与续航' : 'PEAK DAY & STREAK',
      value: `${String(summary.activeDays)}d · ${String(summary.longestStreak)}d`,
      insight: summary.peakDay
        ? lang === 'zh'
          ? `${summary.peakDay.date} 单日狂烧 ${formatTokensCompact(summary.peakDay.totalTokens, 'zh')}，连炼 ${String(summary.longestStreak)} 天不熄`
          : `Peaked at ${formatTokensCompact(summary.peakDay.totalTokens, 'en')} on ${summary.peakDay.date}`
        : `${String(summary.activeDays)} active days`,
      tone: 'plain',
    },
    {
      code: '05',
      label: lang === 'zh' ? '灵魂炼丹时辰' : 'PEAK FLOW HOUR',
      value: `${peakHH}:00`,
      insight: circadianLine,
      tone: 'plain',
    },
  ];

  const billRowsHtml = billItems
    .map(
      (b) => `
      <div class="bill-row">
        <div class="bill-head">
          <span class="bill-code">${escapeXml(b.code)}</span>
          <span class="bill-lbl">${escapeXml(b.label)}</span>
          <span class="bill-val ${escapeXml(b.tone)}">${escapeXml(b.value)}</span>
        </div>
        <div class="bill-note">↳ ${escapeXml(b.insight)}</div>
      </div>`,
    )
    .join('');

  const pageTitle =
    lang === 'zh'
      ? `TokenGlass ${year} 玄玉灵契 & 流光银票 — ${realmFull}`
      : `TokenGlass ${year} Obsidian Relic & Silver Bill — ${realmFull}`;

  const suppText = options.supplementNote ? escapeXml(options.supplementNote) : '';
  const talismanSealSvg = buildSealSvgMarkup(sealChars, 50, 'sealErodeA', false);
  const billSealSvg = buildSealSvgMarkup(
    lang === 'zh' ? '验讫' : '真印',
    42,
    'sealErodeB',
    initialBillTone === 'bone',
  );
  const frontFooterLeft = suppText
    ? suppText
    : escapeXml(
        meta.mode === 'demo'
          ? lang === 'zh'
            ? `${sourceLabel} · 点击翻面 ↻`
            : `${sourceLabel} · CLICK TO FLIP ↻`
          : lang === 'zh'
            ? '100% 离线核算 · 点击翻面 ↻'
            : '100% LOCAL · CLICK TO FLIP ↻',
      );
  const billSettleLabel = hideCost
    ? meta.mode === 'demo'
      ? sourceLabel
      : lang === 'zh'
        ? '本地离线验证通过（已隐藏金额）'
        : 'LOCAL AUDIT VERIFIED (COST HIDDEN)'
    : lang === 'zh'
      ? '折合实际算力账单（缓存后）'
      : 'NET ESTIMATED VALUE';
  const initialAuxLabel =
    initialForm === 'talisman'
      ? lang === 'zh'
        ? '翻转背面 ↻'
        : 'Flip Back ↻'
      : initialBillTone === 'bone'
        ? lang === 'zh'
          ? '曜石暗银'
          : 'Obsidian'
        : lang === 'zh'
          ? '宣纸骨白'
          : 'Bone Paper';

  return `<!doctype html>
<html lang="${lang === 'zh' ? 'zh-CN' : 'en'}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeXml(pageTitle)}</title>
<style>
  :root {
    --void: #060608;
    --gold: #D6B36A;
    --gold-hi: #F7E5B7;
    --jade: #94B8A6;
    --cinnabar: #A62626;
    --ivory: #F5F4F0;
    --ash: #9E9EA8;
    --muted: #6C6C76;
    --serif: "Songti SC","STSong","Noto Serif SC","Source Han Serif SC",Georgia,serif;
    --mono: "SF Mono","JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,monospace;
    --sans: "SF Pro Text","Inter",-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%; height: 100%; overflow: hidden;
    background-color: var(--void);
    background-image: radial-gradient(ellipse 68% 52% at 50% 18%, rgba(214,179,106,0.09), rgba(148,184,166,0.025) 45%, transparent 74%);
    color: var(--ivory);
    font-family: var(--sans);
    -webkit-font-smoothing: antialiased;
    transition: background 0.6s ease, color 0.5s ease;
  }
  body.day-realm {
    background-color: #F1EFE7;
    background-image: radial-gradient(ellipse 85% 65% at 22% 8%, #FAF8F2 0%, #F1EFE7 48%, #E7E6DE 100%);
    color: #22211E;
  }
  .song-horizon {
    position: fixed; left: 0; right: 0; bottom: 0; height: 48vh; width: 100%;
    pointer-events: none; z-index: 1; opacity: 0.72;
  }
  body.day-realm .dock {
    background: rgba(250, 248, 242, 0.78);
    border-color: rgba(34, 33, 30, 0.12);
    box-shadow: 0 18px 40px -16px rgba(34, 33, 30, 0.18);
  }
  body.day-realm .dock-btn { color: #57554E; }
  body.day-realm .dock-btn:hover { color: #1D1C19; background: rgba(34, 33, 30, 0.05); }
  body.day-realm .dock-btn.active { color: #FAF8F2; background: #23221F; box-shadow: none; }
  body.day-realm .top-hud { color: #7A766C; }
  body.day-realm .top-brand { color: #9C7838; }
  body.day-realm .floor-shadow {
    background: radial-gradient(ellipse at center, rgba(64,56,44,0.22) 0%, rgba(92,82,66,0.06) 52%, transparent 76%);
  }
  canvas#spirit-canvas { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0; }
  .stage {
    position: relative; z-index: 2; width: 100%; height: 100dvh;
    display: flex; flex-direction: column; align-items: center; justify-content: space-between;
    padding: 20px 16px 22px; perspective: 1450px;
  }
  .top-hud {
    width: 100%; max-width: 1120px; display: flex; justify-content: space-between; align-items: center;
    font-family: var(--mono); font-size: 11px; letter-spacing: 0.16em; color: var(--muted);
  }
  .top-brand { display: flex; align-items: center; gap: 8px; color: var(--gold); }
  .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--jade); }
  .center-wrap {
    flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
    width: 100%;
  }
  .spring-shell { transform-style: preserve-3d; will-change: transform; }
  .floor-shadow {
    margin-top: 16px; width: 220px; height: 16px; border-radius: 50%; pointer-events: none;
    background: radial-gradient(ellipse at center, rgba(0,0,0,0.88) 0%, rgba(214,179,106,0.12) 48%, transparent 76%);
    filter: blur(12px);
  }

  /* ==================== TALISMAN CARD ==================== */
  .talisman-wrap { display: block; }
  .talisman-wrap.hidden, .bill-wrap.hidden { display: none; }
  .card-3d {
    width: min(404px, 89vw); height: clamp(510px, calc(100dvh - 170px), 576px);
    position: relative; transform-style: preserve-3d; cursor: pointer;
    transition: transform 0.78s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .card-3d.flipped { transform: rotateY(180deg); }
  .face {
    position: absolute; inset: 0; border-radius: 24px; padding: 24px 24px 20px;
    backface-visibility: hidden; -webkit-backface-visibility: hidden;
    background: radial-gradient(circle at 50% 0%, rgba(214,179,106,0.07), transparent 55%), linear-gradient(162deg, #15161B 0%, #0E0F12 52%, #0B0C0F 100%);
    box-shadow: 0 42px 95px -24px rgba(0,0,0,0.92), inset 0 1px 0 rgba(255,250,238,0.08);
    display: flex; flex-direction: column; justify-content: space-between; overflow: hidden;
  }
  .face.front { transform: translateZ(2px); }
  .face.back { transform: rotateY(180deg) translateZ(2px); }
  .bevel {
    position: absolute; inset: 0; border-radius: inherit; padding: 1.5px; pointer-events: none; z-index: 4;
    background: conic-gradient(from var(--angle, 128deg), rgba(247,229,183,0.78) 0deg, rgba(255,255,255,0.08) 72deg, rgba(148,184,166,0.42) 152deg, rgba(255,255,255,0.05) 232deg, rgba(214,179,106,0.56) 305deg, rgba(247,229,183,0.78) 360deg);
    -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor; mask-composite: exclude;
  }
  .foil {
    position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 2;
    background-image:
      linear-gradient(calc(var(--angle, 128deg) + 12deg), transparent 18%, rgba(214,179,106,0.14) 36%, rgba(255,248,228,0.24) 47%, rgba(148,184,166,0.14) 58%, transparent 76%),
      radial-gradient(circle 260px at var(--mx, 50%) var(--my, 35%), rgba(247,229,183,0.14), transparent 68%);
    mix-blend-mode: soft-light;
  }
  .guilloche { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; opacity: 0.1; }
  .z1 { position: relative; z-index: 5; transform: translateZ(14px); }
  .z2 { position: relative; z-index: 6; transform: translateZ(26px); }
  .card-head { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(214,179,106,0.14); padding-bottom: 10px; font-family: var(--mono); font-size: 10px; letter-spacing: 0.16em; }
  .stele { text-align: center; margin: auto 0; }
  .stele-eyebrow { font-family: var(--serif); font-size: 11px; letter-spacing: 0.24em; color: var(--muted); }
  .hero-split { margin-top: 8px; display: flex; align-items: baseline; justify-content: center; gap: 6px; }
  .hero-digits { font-family: var(--mono); font-size: clamp(42px, 10vw, 56px); font-weight: 600; letter-spacing: -0.045em; line-height: 1.02; color: var(--ivory); text-shadow: 0 8px 28px rgba(0,0,0,0.72); }
  .hero-unit { font-family: var(--serif); font-size: 26px; font-weight: 700; color: var(--gold); transform: translateY(-3px); }
  .poetic { margin: 10px auto 0; max-width: 300px; font-size: 11.5px; line-height: 1.6; color: var(--ash); }
  .realm-shrine {
    margin-top: 18px; padding: 13px 15px; border-radius: 16px; text-align: left;
    background: rgba(255,255,255,0.02); border: 1px solid rgba(214,179,106,0.16);
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
  }
  .realm-eyebrow { font-family: var(--mono); font-size: 9.5px; letter-spacing: 0.16em; color: rgba(214,179,106,0.82); }
  .realm-name { font-family: var(--serif); font-size: 24px; font-weight: 700; letter-spacing: 0.06em; color: var(--ivory); margin-top: 2px; }
  .realm-sub { font-size: 11px; color: var(--ash); margin-top: 2px; }
  .seal-tilt { transform: rotate(-4.5deg); flex-shrink: 0; filter: drop-shadow(0 6px 12px rgba(0,0,0,0.55)); }
  .prog-wrap { margin-top: 14px; }
  .prog-top { display: flex; justify-content: space-between; font-size: 10.5px; color: var(--muted); }
  .prog-bar { margin-top: 6px; height: 2px; border-radius: 999px; background: rgba(255,255,255,0.08); overflow: hidden; }
  .prog-fill { height: 100%; width: ${progressPct}%; background: linear-gradient(90deg, rgba(214,179,106,0.45), #F7E5B7); }
  .shield {
    border-radius: 12px; padding: 10px 13px;
    background: rgba(148,184,166,0.055); border: 1px solid rgba(148,184,166,0.2);
    display: flex; justify-content: space-between; align-items: center; gap: 8px;
  }
  .shield-k { font-size: 10px; letter-spacing: 0.1em; color: var(--jade); }
  .shield-s { font-size: 11px; color: #C2D4CA; margin-top: 2px; }
  .shield-v { font-family: var(--mono); font-size: 16px; font-weight: 600; color: #E8F3EC; white-space: nowrap; }
  .kpis {
    margin-top: 10px; display: grid; grid-template-columns: repeat(3, 1fr);
    border-top: 1px solid rgba(255,255,255,0.07); border-bottom: 1px solid rgba(255,255,255,0.07);
    padding: 9px 0; text-align: center;
  }
  .kpi + .kpi { border-left: 1px solid rgba(255,255,255,0.07); }
  .kpi-l { font-size: 9.5px; color: var(--muted); letter-spacing: 0.08em; }
  .kpi-v { font-family: var(--mono); font-size: 13.5px; font-weight: 600; margin-top: 2px; }
  .foot { margin-top: 10px; display: flex; justify-content: space-between; align-items: center; font-size: 10px; color: var(--muted); gap: 8px; }
  .sec-h { font-family: var(--mono); font-size: 9.5px; letter-spacing: 0.18em; color: var(--muted); margin-bottom: 7px; }
  .weapons { border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; background: rgba(255,255,255,0.018); overflow: hidden; }
  .weapon { padding: 9px 12px; }
  .weapon + .weapon { border-top: 1px solid rgba(255,255,255,0.06); }
  .w-top { display: flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 600; }
  .w-rank { font-family: var(--mono); font-size: 10.5px; color: var(--gold); }
  .w-name { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .w-num { font-family: var(--mono); color: var(--gold); }
  .w-desc { font-size: 10.5px; color: var(--ash); margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .medals { display: grid; grid-template-columns: repeat(2, 1fr); gap: 7px; }
  .medal { display: flex; align-items: center; gap: 8px; padding: 7px 9px; border-radius: 10px; background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.08); }
  .medal.mythic { border-color: rgba(214,179,106,0.32); }
  .seal-ch { width: 26px; height: 26px; border-radius: 6px; border: 1px solid rgba(148,184,166,0.35); color: var(--jade); font-family: var(--serif); font-size: 13px; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .medal.mythic .seal-ch { color: var(--gold); border-color: rgba(214,179,106,0.42); }
  .m-name { font-size: 11px; font-weight: 600; }
  .m-val { font-family: var(--mono); font-size: 9.5px; color: var(--muted); }
  .circ { margin-top: 12px; padding: 9px 12px; border-radius: 10px; background: rgba(214,179,106,0.045); border: 1px solid rgba(214,179,106,0.14); font-size: 11px; line-height: 1.5; color: #C4C4CD; }

  /* ==================== SILVER BILL ==================== */
  .bill-card {
    position: relative; width: min(400px, 89vw); border-radius: 16px 16px 0 0; overflow: hidden;
    background: linear-gradient(168deg, #16181E 0%, #101116 55%, #0C0D11 100%);
    color: var(--ivory);
    box-shadow: 0 40px 92px -22px rgba(0,0,0,0.92), 0 0 0 1px rgba(214,179,106,0.22);
    animation: billWave 7.4s ease-in-out infinite;
  }
  .bill-card.bone {
    background: linear-gradient(168deg, #F6F2E8 0%, #EFE9DC 55%, #E7DFCF 100%);
    color: #16161A;
    box-shadow: 0 36px 85px -20px rgba(0,0,0,0.85), 0 0 0 1px rgba(143,107,40,0.28);
  }
  @keyframes billWave {
    0%, 100% { transform: skewX(-0.35deg) rotateZ(-0.35deg); }
    50% { transform: skewX(0.45deg) rotateZ(0.42deg); }
  }
  .sec-strip {
    position: absolute; top: 0; bottom: 0; left: 0; width: 13px; z-index: 4;
    border-right: 1px solid rgba(247,229,183,0.25);
    display: flex; align-items: center; justify-content: center; overflow: hidden;
    background: linear-gradient(180deg, rgba(214,179,106,0.18), rgba(247,229,183,0.65) var(--my, 40%), rgba(148,184,166,0.55) calc(var(--my, 40%) + 18%), rgba(214,179,106,0.18));
  }
  .sec-strip span { writing-mode: vertical-rl; font-family: var(--mono); font-size: 7px; font-weight: 700; letter-spacing: 0.25em; color: rgba(10,10,14,0.72); white-space: nowrap; }
  .bill-body { position: relative; z-index: 5; padding: 18px 20px 14px 28px; }
  .bill-top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid rgba(255,255,255,0.09); padding-bottom: 11px; }
  .bill-card.bone .bill-top { border-color: rgba(22,22,26,0.14); }
  .bill-eyebrow { font-family: var(--mono); font-size: 9.5px; letter-spacing: 0.2em; color: var(--gold); }
  .bill-card.bone .bill-eyebrow { color: #8F6B28; }
  .bill-title { font-family: var(--serif); font-size: 18px; font-weight: 700; letter-spacing: 0.05em; margin-top: 2px; }
  .bill-serial { font-family: var(--mono); font-size: 9px; border: 1px solid rgba(214,179,106,0.32); border-radius: 4px; padding: 2px 6px; color: var(--gold); }
  .bill-card.bone .bill-serial { color: #8F6B28; border-color: rgba(143,107,40,0.35); }
  .bill-row { padding: 9px 0; border-bottom: 1px solid rgba(255,255,255,0.07); }
  .bill-card.bone .bill-row { border-color: rgba(22,22,26,0.1); }
  .bill-head { display: flex; align-items: baseline; gap: 7px; }
  .bill-code { font-family: var(--mono); font-size: 9.5px; color: var(--muted); }
  .bill-lbl { flex: 1; font-size: 11.5px; font-weight: 600; }
  .bill-val { font-family: var(--mono); font-size: 13px; font-weight: 700; }
  .bill-val.gold { color: var(--gold); }
  .bill-card.bone .bill-val.gold { color: #8F6B28; }
  .bill-val.jade { color: var(--jade); }
  .bill-card.bone .bill-val.jade { color: #396856; }
  .bill-note { margin-top: 3px; padding-left: 18px; font-size: 10.5px; color: var(--ash); line-height: 1.45; }
  .bill-card.bone .bill-note { color: #56555E; }
  .bill-settle { margin-top: 10px; padding-top: 10px; border-top: 1px dashed rgba(214,179,106,0.28); display: flex; justify-content: space-between; align-items: center; }
  .bill-card.bone .bill-settle { border-color: rgba(22,22,26,0.22); }
  .serrated { display: block; width: 100%; height: 10px; }

  /* ==================== VISIONOS FLOATING DOCK ==================== */
  .dock {
    display: flex; align-items: center; gap: 6px; padding: 6px; border-radius: 999px;
    background: rgba(16,17,21,0.75); border: 1px solid rgba(255,255,255,0.1);
    backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
    box-shadow: 0 20px 50px -14px rgba(0,0,0,0.85);
  }
  .dock-btn {
    border: none; background: transparent; color: #A4A4AE; font-family: var(--sans);
    font-size: 11.5px; font-weight: 500; padding: 7px 13px; border-radius: 999px; cursor: pointer;
    transition: all 0.2s ease;
  }
  .dock-btn:hover { color: var(--ivory); background: rgba(255,255,255,0.06); }
  .dock-btn.active { color: var(--gold-hi); background: rgba(214,179,106,0.18); box-shadow: inset 0 0 0 1px rgba(214,179,106,0.38); }
  .dock-sep { width: 1px; height: 16px; background: rgba(255,255,255,0.1); }
</style>
</head>
<body class="${initialBillTone === 'bone' ? 'day-realm' : ''}">
<canvas id="spirit-canvas"></canvas>
<svg class="song-horizon" viewBox="0 0 1440 520" preserveAspectRatio="none" fill="none" aria-hidden="true">
  <path d="M0 320 C90 245, 165 180, 240 220 C310 258, 360 305, 465 340 C585 380, 860 385, 995 330 C1105 285, 1185 162, 1265 178 C1340 194, 1385 248, 1440 232 L1440 520 L0 520 Z" fill="currentColor" fill-opacity="0.1"/>
</svg>
<div class="stage">
  <div class="top-hud">
    <div class="top-brand"><span>◆ TOKENGLASS · ${escapeXml(year)}</span></div>
    <div style="display:flex;align-items:center;gap:8px"><span class="dot"></span><span>${escapeXml(handle ? `${handle} · ${rangeLabel} · ${sourceLabel}` : `${rangeLabel} · ${sourceLabel}`)}</span></div>
  </div>

  <div class="center-wrap">
    <div class="spring-shell" id="springShell">
      <!-- FORM 1: OBSIDIAN TALISMAN CARD -->
      <div class="talisman-wrap${initialForm !== 'talisman' ? ' hidden' : ''}" id="talismanWrap">
        <div class="card-3d" id="relicCard">
          <div class="face front">
            <svg class="guilloche" viewBox="0 0 420 620" fill="none"><circle cx="210" cy="242" r="192" stroke="#D6B36A" stroke-width="0.6" stroke-dasharray="3 5"/><circle cx="210" cy="242" r="160" stroke="#D6B36A" stroke-width="0.5"/><circle cx="210" cy="242" r="126" stroke="#94B8A6" stroke-width="0.5" stroke-dasharray="1 6"/><rect x="14" y="14" width="392" height="592" rx="18" stroke="#D6B36A" stroke-width="0.7"/></svg>
            <div class="foil"></div>
            <div class="bevel"></div>
            <div class="card-head z1">
              <span style="color:var(--gold)">◆ TOKENGLASS · ${escapeXml(year)}</span>
              <span style="color:var(--muted)">LV.${escapeXml(String(cultivation.current.level).padStart(2, '0'))} / ${escapeXml(String(cultivation.totalTiers))}</span>
            </div>
            <div class="stele z2">
              <div class="stele-eyebrow">${escapeXml(lang === 'zh' ? '年度算力总灵力' : 'ANNUAL COMPUTE VOLUME')}</div>
              <div class="hero-split">
                <span class="hero-digits">${escapeXml(split.digits)}</span>
                ${split.unit ? `<span class="hero-unit">${escapeXml(split.unit)}</span>` : ''}
              </div>
              <p class="poetic">${escapeXml(shortPoetic)}</p>
              <div class="realm-shrine">
                <div style="min-width:0">
                  <div class="realm-eyebrow">${escapeXml(lang === 'zh' ? '修为定品' : 'CULTIVATION REALM')}</div>
                  <div class="realm-name">${escapeXml(realmFull)}</div>
                  <div class="realm-sub">${escapeXml(realmTitle)} · ${escapeXml(archetypeTitle)}</div>
                </div>
                <div class="seal-tilt">${talismanSealSvg}</div>
              </div>
              <div class="prog-wrap">
                <div class="prog-top"><span>${escapeXml(nextLine)}</span><span style="color:var(--gold);font-family:var(--mono)">${escapeXml(String(progressPct))}%</span></div>
                <div class="prog-bar"><div class="prog-fill"></div></div>
              </div>
            </div>
            <div class="z1">
              <div class="shield">
                <div>
                  <div class="shield-k">${escapeXml(hideCost ? (lang === 'zh' ? '缓存护盾命中率' : 'CACHE SHIELD') : (lang === 'zh' ? '天劫护盾 · 缓存净省' : 'CACHE SHIELD SAVED'))}</div>
                  <div class="shield-s">${escapeXml(shieldSubLine)}</div>
                </div>
                <div class="shield-v">${escapeXml(hideCost ? hitPct : `+${savedFormatted}`)}</div>
              </div>
              <div class="kpis">
                <div class="kpi"><div class="kpi-l">${escapeXml(lang === 'zh' ? '点亮星辰' : 'ACTIVE')}</div><div class="kpi-v">${escapeXml(String(summary.activeDays))}d</div></div>
                <div class="kpi"><div class="kpi-l">${escapeXml(lang === 'zh' ? '最长连炼' : 'STREAK')}</div><div class="kpi-v" style="color:var(--gold)">${escapeXml(String(summary.longestStreak))}d</div></div>
                <div class="kpi"><div class="kpi-l">${escapeXml(lang === 'zh' ? '缓存命中' : 'HIT RATE')}</div><div class="kpi-v" style="color:var(--jade)">${escapeXml(hitPct)}</div></div>
              </div>
              <div class="foot">
                <span>${frontFooterLeft}</span>
                <span style="font-family:var(--mono);color:var(--gold)">github.com/lida408/tokenglass</span>
              </div>
            </div>
          </div>

          <div class="face back">
            <svg class="guilloche" viewBox="0 0 420 620" fill="none"><circle cx="210" cy="242" r="182" stroke="#D6B36A" stroke-width="0.6" stroke-dasharray="3 5"/><rect x="14" y="14" width="392" height="592" rx="18" stroke="#D6B36A" stroke-width="0.7"/></svg>
            <div class="foil"></div>
            <div class="bevel"></div>
            <div class="card-head z1">
              <span style="font-family:var(--serif);color:var(--gold);letter-spacing:0.18em">${escapeXml(lang === 'zh' ? '灵契背面 · 剑匣与功德' : 'REVERSE · ARSENAL & SEALS')}</span>
              <span style="color:var(--muted)">${escapeXml(String(story.unlockedCount))} / ${escapeXml(String(story.achievements.length))}</span>
            </div>
            <div class="z1" style="margin:auto 0">
              <div class="sec-h">${escapeXml(lang === 'zh' ? 'TOP 3 本命法宝' : 'TOP 3 SACRED MODELS')}</div>
              <div class="weapons">${weaponsHtml}</div>
              <div class="sec-h" style="margin-top:14px">${escapeXml(lang === 'zh' ? '已点亮功德玉印' : 'UNLOCKED MERIT SEALS')}</div>
              <div class="medals">${medalsHtml}</div>
              <div class="circ">${escapeXml(circadianLine)}</div>
            </div>
            <div class="foot z1" style="border-top:1px solid rgba(255,255,255,0.07);padding-top:10px">
              <span>${escapeXml(lang === 'zh' ? '点击返回玄玉正面 ↺' : 'CLICK TO RETURN FRONT ↺')}</span>
              <span style="font-family:var(--mono);color:var(--gold)">0 OUTBOUND CALLS</span>
            </div>
          </div>
        </div>
      </div>

      <!-- FORM 2: FLOATING ANTI-COUNTERFEIT SILVER BILL -->
      <div class="bill-wrap${initialForm !== 'bill' ? ' hidden' : ''}" id="billWrap">
        <div class="bill-card${initialBillTone === 'bone' ? ' bone' : ''}" id="billCard">
          <div class="sec-strip"><span>TOKENGLASS · ${escapeXml(year)} · ${escapeXml(sourceLabel)}</span></div>
          <div class="foil"></div>
          <div class="bill-body">
            <div class="bill-top">
              <div>
                <div class="bill-eyebrow">${escapeXml(lang === 'zh' ? `${year} · 算力防伪银票` : `COMPUTE BULLION RECEIPT · ${year}`)}</div>
                <div class="bill-title">${escapeXml(lang === 'zh' ? `年度交割单 · ${realmShort}` : `Annual Ledger · ${realmShort}`)}</div>
              </div>
              <div class="bill-serial">${escapeXml(serialNo)}</div>
            </div>
            <div>${billRowsHtml}</div>
            <div class="bill-settle">
              <div>
                <div style="font-family:var(--mono);font-size:9px;letter-spacing:0.12em;color:var(--muted)">${escapeXml(billSettleLabel)}</div>
                <div style="margin-top:3px;display:flex;align-items:baseline;gap:8px">
                  <span style="font-family:var(--mono);font-size:18px;font-weight:700">${escapeXml(hideCost ? totalFormatted : costFormatted)}</span>
                  ${!hideCost && summary.uncachedCostUsd > summary.totalCostUsd ? `<span style="font-family:var(--mono);font-size:11px;color:var(--muted);text-decoration:line-through">${escapeXml(uncachedFormatted)}</span>` : ''}
                </div>
              </div>
              <div style="transform:rotate(-6deg)">${billSealSvg}</div>
            </div>
          </div>
          <svg class="serrated" viewBox="0 0 400 10" preserveAspectRatio="none"><path d="M0 0 L400 0 L400 10 L390 2 L380 10 L370 2 L360 10 L350 2 L340 10 L330 2 L320 10 L310 2 L300 10 L290 2 L280 10 L270 2 L260 10 L250 2 L240 10 L230 2 L220 10 L210 2 L200 10 L190 2 L180 10 L170 2 L160 10 L150 2 L140 10 L130 2 L120 10 L110 2 L100 10 L90 2 L80 10 L70 2 L60 10 L50 2 L40 10 L30 2 L20 10 L10 2 L0 10 Z" fill="#060608"/></svg>
        </div>
      </div>
    </div>
    <div class="floor-shadow" id="floorShadow"></div>
  </div>

  <!-- Minimalist Floating Dock -->
  <div class="dock">
    <button class="dock-btn" id="btnRealm">${escapeXml(initialBillTone === 'bone' ? (lang === 'zh' ? '太虚夜' : 'Moonlit') : (lang === 'zh' ? '青岚昼' : 'Daylight'))}</button>
    <span class="dock-sep"></span>
    <button class="dock-btn${initialForm === 'talisman' ? ' active' : ''}" id="btnTalisman">${escapeXml(lang === 'zh' ? '玄玉灵契' : 'Obsidian Relic')}</button>
    <button class="dock-btn${initialForm === 'bill' ? ' active' : ''}" id="btnBill">${escapeXml(lang === 'zh' ? '流光银票' : 'Silver Bill')}</button>
    <span class="dock-sep"></span>
    <button class="dock-btn" id="btnAux">${escapeXml(initialAuxLabel)}</button>
  </div>
</div>

<script>
(function(){
  const shell = document.getElementById('springShell');
  const shadow = document.getElementById('floorShadow');
  const relicCard = document.getElementById('relicCard');
  const talismanWrap = document.getElementById('talismanWrap');
  const billWrap = document.getElementById('billWrap');
  const billCard = document.getElementById('billCard');
  const btnRealm = document.getElementById('btnRealm');
  const btnTalisman = document.getElementById('btnTalisman');
  const btnBill = document.getElementById('btnBill');
  const btnAux = document.getElementById('btnAux');
  const isZh = ${JSON.stringify(lang === 'zh')};

  let mode = ${JSON.stringify(initialForm)};
  let flipped = false;
  let bonePaper = ${JSON.stringify(initialBillTone === 'bone')};
  let dayRealm = bonePaper;

  function syncButtons() {
    document.body.classList.toggle('day-realm', dayRealm);
    btnRealm.textContent = dayRealm ? (isZh ? '太虚夜' : 'Moonlit') : (isZh ? '青岚昼' : 'Daylight');
    btnTalisman.classList.toggle('active', mode === 'talisman');
    btnBill.classList.toggle('active', mode === 'bill');
    talismanWrap.classList.toggle('hidden', mode !== 'talisman');
    billWrap.classList.toggle('hidden', mode !== 'bill');
    billCard.classList.toggle('bone', bonePaper);
    if (mode === 'talisman') {
      btnAux.textContent = flipped ? (isZh ? '返回正面 ↺' : 'Front ↺') : (isZh ? '翻转背面 ↻' : 'Flip Back ↻');
    } else {
      btnAux.textContent = bonePaper ? (isZh ? '曜石暗银' : 'Obsidian') : (isZh ? '宣纸骨白' : 'Bone Paper');
    }
  }
  syncButtons();

  btnRealm.addEventListener('click', () => { dayRealm = !dayRealm; bonePaper = dayRealm; syncButtons(); });

  btnTalisman.addEventListener('click', () => { mode = 'talisman'; syncButtons(); });
  btnBill.addEventListener('click', () => { mode = 'bill'; syncButtons(); });
  btnAux.addEventListener('click', () => {
    if (mode === 'talisman') {
      flipped = !flipped;
      relicCard.classList.toggle('flipped', flipped);
    } else {
      bonePaper = !bonePaper;
      billCard.classList.toggle('bone', bonePaper);
    }
    syncButtons();
  });
  relicCard.addEventListener('click', () => {
    flipped = !flipped;
    relicCard.classList.toggle('flipped', flipped);
    syncButtons();
  });

  // Second-order Hooke spring tilt + Lissajous levitation
  const tgt = { rx: 0, ry: 0, mx: 50, my: 36, hovering: false };
  const cur = { rx: 0, ry: 0, vrx: 0, vry: 0, mx: 50, my: 36 };
  window.addEventListener('pointermove', (e) => {
    const px = e.clientX / Math.max(1, window.innerWidth);
    const py = e.clientY / Math.max(1, window.innerHeight);
    tgt.rx = (0.5 - py) * 20;
    tgt.ry = (px - 0.5) * 20;
    tgt.mx = px * 100;
    tgt.my = py * 100;
    tgt.hovering = true;
  });
  window.addEventListener('pointerleave', () => { tgt.rx = 0; tgt.ry = 0; tgt.hovering = false; });

  const t0 = performance.now();
  function animateSpring(now) {
    const t = (now - t0) / 1000;
    const floatY = Math.sin(t * 0.92) * 7;
    const floatX = Math.cos(t * 0.64) * 3;
    const goalRx = tgt.hovering ? tgt.rx : Math.cos(t * 0.68) * 2.8;
    const goalRy = tgt.hovering ? tgt.ry : Math.sin(t * 0.54) * 3.4;
    const goalMx = tgt.hovering ? tgt.mx : 50 + Math.sin(t * 0.54) * 18;
    const goalMy = tgt.hovering ? tgt.my : 36 + Math.cos(t * 0.68) * 14;

    cur.vrx = (cur.vrx + (goalRx - cur.rx) * 0.085) * 0.81;
    cur.vry = (cur.vry + (goalRy - cur.ry) * 0.085) * 0.81;
    cur.rx += cur.vrx;
    cur.ry += cur.vry;
    cur.mx += (goalMx - cur.mx) * 0.12;
    cur.my += (goalMy - cur.my) * 0.12;

    const angle = (128 + cur.ry * 4 - cur.rx * 2.4).toFixed(1) + 'deg';
    shell.style.transform = 'translate3d(' + floatX.toFixed(2) + 'px,' + floatY.toFixed(2) + 'px,0) rotateX(' + cur.rx.toFixed(2) + 'deg) rotateY(' + cur.ry.toFixed(2) + 'deg)';
    document.documentElement.style.setProperty('--mx', cur.mx.toFixed(1) + '%');
    document.documentElement.style.setProperty('--my', cur.my.toFixed(1) + '%');
    document.documentElement.style.setProperty('--angle', angle);
    shadow.style.transform = 'scaleX(' + (0.9 + ((floatY + 7) / 14) * 0.15).toFixed(3) + ')';
    requestAnimationFrame(animateSpring);
  }
  requestAnimationFrame(animateSpring);

  // Sparse museum darkroom gold-leaf dust motes
  const canvas = document.getElementById('spirit-canvas');
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0;
  function resize(){ w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; }
  resize();
  window.addEventListener('resize', resize);
  const palette = ['#D6B36A', '#F7E5B7', '#94B8A6', '#A8A8B3'];
  const motes = Array.from({ length: 30 }, (_, i) => ({
    x: Math.random() * w, y: Math.random() * h,
    r: 0.7 + Math.random() * 1.4,
    vx: (Math.random() - 0.5) * 0.14, vy: -0.08 - Math.random() * 0.22,
    alpha: 0.14 + Math.random() * 0.26, phase: Math.random() * Math.PI * 2,
    color: palette[i % palette.length],
  }));
  function drawDust(){
    ctx.clearRect(0, 0, w, h);
    for (const p of motes) {
      p.phase += 0.012; p.x += p.vx + Math.sin(p.phase) * 0.1; p.y += p.vy;
      if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
      if (p.x < -10) p.x = w + 10; if (p.x > w + 10) p.x = -10;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.color; ctx.globalAlpha = p.alpha * (0.55 + 0.45 * Math.sin(p.phase)); ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(drawDust);
  }
  drawDust();
})();
</script>
</body>
</html>`;
}
