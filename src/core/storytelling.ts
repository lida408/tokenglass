/**
 * TokenGlass Storytelling Insights, Cyber Cultivation Achievements & Manual Year-End Supplement Engine.
 * Pure TypeScript — zero Node.js dependencies; shared across Web Wrapped Story, Share Studio,
 * and the standalone interactive floating HTML card generator.
 */

import type {
  ModelBreakdown,
  ProviderId,
  TokenReport,
  ToolId,
} from '../types/report.js';
import {
  formatCultivationLabel,
  getCultivationTier,
  resolveCultivationStatus,
} from './cultivation.js';
import { getProviderLabel, getToolLabel, resolveModelPricing } from './pricing.js';

export type AchievementRarity = 'mortal' | 'spirit' | 'immortal' | 'mythic';

export interface AchievementMedal {
  id: string;
  titleZh: string;
  titleEn: string;
  subtitleZh: string;
  subtitleEn: string;
  conditionZh: string;
  conditionEn: string;
  unlocked: boolean;
  rarity: AchievementRarity;
  metricTextZh: string;
  metricTextEn: string;
  sealChar: string; // Single iconic Chinese seal stamp glyph (e.g. 劫、炉、财、夜、锋、剑、道、星)
  accentColor: string;
  progress: number; // 0..1
}

export interface WeaponInsight {
  rank: number;
  model: ModelBreakdown;
  roleBadgeZh: string;
  roleBadgeEn: string;
  commentaryZh: string;
  commentaryEn: string;
  tierRealmZh: string;
  tierRealmEn: string;
  tierColor: string;
}

export interface WalletShieldStoryData {
  savedUsd: number;
  uncachedUsd: number;
  actualUsd: number;
  discountRatio: number; // 0..1 saved fraction
  foldZh: string; // e.g. "1.4 折"
  offPctEn: string; // e.g. "86%"
  metaphorZh: string;
  metaphorEn: string;
  headlineZh: string;
  headlineEn: string;
  explainZh: string;
  explainEn: string;
}

export interface StoryInsightsBundle {
  heroPoeticZh: string;
  heroPoeticEn: string;
  typingYearsApprox: number;
  walletShield: WalletShieldStoryData;
  topWeapons: WeaponInsight[];
  circadianPoeticZh: string;
  circadianPoeticEn: string;
  heatmapPoeticZh: string;
  heatmapPoeticEn: string;
  achievements: AchievementMedal[];
  unlockedCount: number;
}

export interface ManualSupplementItem {
  id: string;
  label: string;
  tool: ToolId;
  model: string;
  /** Tokens in raw integer count */
  tokens: number;
  /** Optional user-entered USD override; unknown if omitted */
  costUsd?: number;
  enabled: boolean;
}

function fmtZhUnit(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 100_000_000) {
    const yi = n / 100_000_000;
    return yi >= 1000
      ? `${yi.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}亿`
      : yi >= 10
        ? `${yi.toFixed(1)}亿`
        : `${yi.toFixed(2)}亿`;
  }
  if (n >= 10_000) {
    const wan = n / 10_000;
    return wan >= 1000
      ? `${Math.round(wan).toLocaleString('en-US')}万`
      : `${wan.toFixed(1)}万`;
  }
  return Math.round(n).toLocaleString('en-US');
}

function fmtEnUnit(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000_000_000) return `${(n / 1_000_000_000_000).toFixed(2)}T`;
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString('en-US');
}

function fmtUsdShort(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '$0';
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

function pickSavingsMetaphor(savedUsd: number): { zh: string; en: string } {
  if (!Number.isFinite(savedUsd) || savedUsd <= 0) {
    return {
      zh: '',
      en: '',
    };
  }
  if (savedUsd >= 350_000) {
    return {
      zh: '一套一线城市房产首付',
      en: 'a luxury apartment down payment',
    };
  }
  if (savedUsd >= 120_000) {
    return {
      zh: '一台顶配保时捷 Taycan',
      en: 'a top-spec Porsche Taycan',
    };
  }
  if (savedUsd >= 40_000) {
    return {
      zh: '一台高配理想 / 特斯拉电车',
      en: 'a brand-new electric SUV',
    };
  }
  if (savedUsd >= 10_000) {
    return {
      zh: '四台满血顶配 Mac Studio',
      en: 'a studio full of maxed-out Mac Studios',
    };
  }
  if (savedUsd >= 2_500) {
    return {
      zh: '一台顶配 MacBook Pro',
      en: 'a maxed-out MacBook Pro',
    };
  }
  if (savedUsd >= 500) {
    return {
      zh: '一台全新 Mac mini + 高刷屏',
      en: 'a brand-new Mac mini setup',
    };
  }
  if (savedUsd >= 80) {
    return {
      zh: '一年的精品咖啡自由',
      en: 'months of specialty coffee',
    };
  }
  if (savedUsd >= 15) {
    return {
      zh: '几顿犒劳自己的深夜宵夜',
      en: 'several late-night coding feasts',
    };
  }
  return {
    zh: '几杯提神手冲咖啡',
    en: 'a few specialty coffees',
  };
}

export function computeAchievements(report: TokenReport): AchievementMedal[] {
  const { summary, insights, byModel, byTool } = report;
  const total = summary.totalTokens;
  const peak = summary.peakDay?.totalTokens ?? 0;
  const streak = summary.longestStreak;
  const saved = summary.cacheSavedUsd;
  const hitRate = summary.cacheHitRate;
  const nightRatio = insights.nightOwlRatio;
  const weekendRatio = insights.weekendRatio;
  const codeLines = insights.funEquivalents.codeLinesApprox;
  const activeTools = byTool.length;
  const activeModels = byModel.length;

  // 1. Scale / Realm breakthrough medal
  const scaleRarity: AchievementRarity =
    total >= 600_000_000_000
      ? 'mythic'
      : total >= 100_000_000_000
        ? 'immortal'
        : total >= 100_000_000
          ? 'spirit'
          : 'mortal';
  const scaleUnlocked = total >= 100_000_000;

  // 2. Streak medal
  const streakRarity: AchievementRarity =
    streak >= 60 ? 'mythic' : streak >= 30 ? 'immortal' : streak >= 14 ? 'spirit' : 'mortal';
  const streakUnlocked = streak >= 7;

  // 3. Cache Alchemy medal
  const cacheRarity: AchievementRarity =
    saved >= 50_000
      ? 'mythic'
      : saved >= 2_000 || hitRate >= 0.9
        ? 'immortal'
        : hitRate >= 0.65 || saved >= 100
          ? 'spirit'
          : 'mortal';
  const cacheUnlocked = hitRate >= 0.55 || saved >= 50;

  // 4. Midnight Daoist medal
  const nightRarity: AchievementRarity =
    nightRatio >= 0.35 ? 'immortal' : nightRatio >= 0.2 ? 'spirit' : 'mortal';
  const nightUnlocked = nightRatio >= 0.18;

  // 5. Single-Day Peak medal
  const peakRarity: AchievementRarity =
    peak >= 1_000_000_000
      ? 'mythic'
      : peak >= 100_000_000
        ? 'immortal'
        : peak >= 10_000_000
          ? 'spirit'
          : 'mortal';
  const peakUnlocked = peak >= 5_000_000;

  // 6. Polyglot Swordmaster medal
  const polyRarity: AchievementRarity =
    activeModels >= 12 || activeTools >= 4
      ? 'immortal'
      : activeModels >= 5 || activeTools >= 2
        ? 'spirit'
        : 'mortal';
  const polyUnlocked = activeModels >= 3 || activeTools >= 2;

  // 7. Code Sovereign medal
  const codeRarity: AchievementRarity =
    codeLines >= 10_000_000
      ? 'mythic'
      : codeLines >= 1_000_000
        ? 'immortal'
        : codeLines >= 100_000
          ? 'spirit'
          : 'mortal';
  const codeUnlocked = codeLines >= 50_000;

  // 8. Weekend Ascetic medal
  const wkRarity: AchievementRarity =
    weekendRatio >= 0.28 ? 'immortal' : weekendRatio >= 0.18 ? 'spirit' : 'mortal';
  const wkUnlocked = weekendRatio >= 0.15;

  return [
    {
      id: 'scale-ascension',
      titleZh:
        total >= 1_000_000_000_000
          ? '万亿飞升'
          : total >= 600_000_000_000
            ? '六千亿渡劫'
            : total >= 100_000_000_000
              ? '千亿合体'
              : total >= 10_000_000_000
                ? '百亿化神'
                : '破亿筑基',
      titleEn:
        total >= 1_000_000_000_000
          ? '1T Ascension'
          : total >= 600_000_000_000
            ? '600B Tribulation'
            : total >= 100_000_000_000
              ? '100B Integration'
              : total >= 10_000_000_000
                ? '10B Sovereign'
                : '100M Awakening',
      subtitleZh:
        total >= 1_000_000_000_000
          ? '万亿 Token 成道，羽化登仙'
          : total >= 100_000_000_000
            ? '踏入千亿合体境，距万亿飞升尚在远行'
            : '踏破亿级门槛，灵力化海',
      subtitleEn:
        total >= 1_000_000_000_000
          ? 'Crossed the 1T token threshold to Ascension'
          : total >= 100_000_000_000
            ? 'Entered the 100B+ Body Integration realm on the road to 1T Ascension'
            : 'Crossed the 100M compute threshold',
      conditionZh: '累计满 1 亿 Token 解锁（六千亿升神话，万亿飞升）',
      conditionEn: 'Burn 100M+ tokens (600B Mythic · 1T Ascension)',
      unlocked: scaleUnlocked,
      rarity: scaleRarity,
      metricTextZh: fmtZhUnit(total),
      metricTextEn: fmtEnUnit(total),
      sealChar: total >= 1_000_000_000_000 ? '升' : total >= 600_000_000_000 ? '劫' : '合',
      accentColor: '#FB923C',
      progress: Math.min(1, total / 100_000_000),
    },
    {
      id: 'eternal-furnace',
      titleZh: streak >= 60 ? '丹炉不熄' : '连炼道心',
      titleEn: streak >= 60 ? 'Eternal Furnace' : 'Unbroken Streak',
      subtitleZh: `曾创下连续 ${streak} 天不断炉火的恐怖毅力`,
      subtitleEn: `Forged ${streak} consecutive days without missing a spark`,
      conditionZh: '连续活跃 ≥ 7 天解锁（60 天升神话）',
      conditionEn: '7+ day streak (60d for Mythic)',
      unlocked: streakUnlocked,
      rarity: streakRarity,
      metricTextZh: `${streak} 天连击`,
      metricTextEn: `${streak}d streak`,
      sealChar: '炉',
      accentColor: '#F59E0B',
      progress: Math.min(1, streak / 7),
    },
    {
      id: 'cache-alchemist',
      titleZh: '聚宝炼金手',
      titleEn: 'Cache Alchemist',
      subtitleZh: `命中率 ${Math.round(hitRate * 100)}%，把 API 账单硬生生炼成白菜价`,
      subtitleEn: `${Math.round(hitRate * 100)}% cache hit rate turning huge context into pennies`,
      conditionZh: '缓存命中 ≥ 55% 或节省 ≥ $50 解锁',
      conditionEn: '55%+ cache hit or $50+ saved',
      unlocked: cacheUnlocked,
      rarity: cacheRarity,
      metricTextZh: `省 ${fmtUsdShort(saved)}`,
      metricTextEn: `Saved ${fmtUsdShort(saved)}`,
      sealChar: '财',
      accentColor: '#10B981',
      progress: Math.min(1, Math.max(hitRate / 0.55, saved / 50)),
    },
    {
      id: 'single-day-god',
      titleZh: peak >= 1_000_000_000 ? '单日封神' : '雷劫爆发',
      titleEn: peak >= 1_000_000_000 ? 'One-Day Legend' : 'Peak Surge',
      subtitleZh: summary.peakDay
        ? `${summary.peakDay.date} 一天炼化 ${fmtZhUnit(peak)}，直冲云霄`
        : '静待单日算力爆发时刻',
      subtitleEn: summary.peakDay
        ? `Ignited ${fmtEnUnit(peak)} in a single day on ${summary.peakDay.date}`
        : 'Awaiting a peak compute eruption',
      conditionZh: '单日峰值 ≥ 500 万解锁（10 亿升神话）',
      conditionEn: '5M+ peak day (1B for Mythic)',
      unlocked: peakUnlocked,
      rarity: peakRarity,
      metricTextZh: peak > 0 ? `峰值 ${fmtZhUnit(peak)}` : '待触发',
      metricTextEn: peak > 0 ? `Peak ${fmtEnUnit(peak)}` : 'Locked',
      sealChar: '雷',
      accentColor: '#F43F5E',
      progress: Math.min(1, peak / 5_000_000),
    },
    {
      id: 'midnight-daoist',
      titleZh: '子夜问道',
      titleEn: 'Midnight Daoist',
      subtitleZh: `${Math.round(nightRatio * 100)}% 的灵感在深夜 22:00–05:00 破茧而出`,
      subtitleEn: `${Math.round(nightRatio * 100)}% of compute ignited between 10 PM and 5 AM`,
      conditionZh: '深夜时段消耗占比 ≥ 18% 解锁',
      conditionEn: '18%+ late-night burn share',
      unlocked: nightUnlocked,
      rarity: nightRarity,
      metricTextZh: `夜修 ${Math.round(nightRatio * 100)}%`,
      metricTextEn: `${Math.round(nightRatio * 100)}% Night`,
      sealChar: '夜',
      accentColor: '#A78BFA',
      progress: Math.min(1, nightRatio / 0.18),
    },
    {
      id: 'polyglot-swords',
      titleZh: '万剑归宗',
      titleEn: 'Multi-Model Sage',
      subtitleZh: `驾驭 ${activeTools} 款法器、${activeModels} 路大模型协同作战`,
      subtitleEn: `Orchestrated ${activeModels} models across ${activeTools} local tools`,
      conditionZh: '驾驭 ≥ 3 个模型或 ≥ 2 款本地工具解锁',
      conditionEn: '3+ models or 2+ local tools',
      unlocked: polyUnlocked,
      rarity: polyRarity,
      metricTextZh: `${activeModels} 模型`,
      metricTextEn: `${activeModels} models`,
      sealChar: '剑',
      accentColor: '#38BDF8',
      progress: Math.min(1, Math.max(activeModels / 3, activeTools / 2)),
    },
    {
      id: 'code-sovereign',
      titleZh: '百万行道韵',
      titleEn: 'Code Sovereign',
      subtitleZh: `累计协同产出约 ${fmtZhUnit(codeLines)} 行代码，字字生光`,
      subtitleEn: `Co-authored an estimated ${fmtEnUnit(codeLines)} lines of code`,
      conditionZh: '估算产出代码 ≥ 5 万行解锁',
      conditionEn: '50K+ estimated lines of code',
      unlocked: codeUnlocked,
      rarity: codeRarity,
      metricTextZh: `${fmtZhUnit(codeLines)} 行`,
      metricTextEn: `${fmtEnUnit(codeLines)} LOC`,
      sealChar: '道',
      accentColor: '#2DD4BF',
      progress: Math.min(1, codeLines / 50_000),
    },
    {
      id: 'weekend-ascetic',
      titleZh: '周末闭关',
      titleEn: 'Weekend Ascetic',
      subtitleZh: `周末贡献了 ${Math.round(weekendRatio * 100)}% 的修为，别人休息你在飞升`,
      subtitleEn: `${Math.round(weekendRatio * 100)}% of tokens forged on Saturdays & Sundays`,
      conditionZh: '周末消耗占比 ≥ 15% 解锁',
      conditionEn: '15%+ weekend burn share',
      unlocked: wkUnlocked,
      rarity: wkRarity,
      metricTextZh: `周末 ${Math.round(weekendRatio * 100)}%`,
      metricTextEn: `${Math.round(weekendRatio * 100)}% Wknd`,
      sealChar: '星',
      accentColor: '#FACC15',
      progress: Math.min(1, weekendRatio / 0.15),
    },
  ];
}

function buildWeaponInsight(model: ModelBreakdown, rank: number): WeaponInsight {
  const tier = getCultivationTier(model.totalTokens);
  const sharePct = Math.round(model.tokenShare * 100);
  const hitPct = Math.round(model.cacheHitRate * 100);

  if (rank === 1) {
    return {
      rank,
      model,
      roleBadgeZh: '本命主剑 · 绝对主力',
      roleBadgeEn: 'PRIMARY BLADE · WORKHORSE',
      commentaryZh: `扛下了你全年 ${sharePct}% 的重型算力工程，缓存默契高达 ${hitPct}%，是你最信赖的开山大斧。`,
      commentaryEn: `Carried ${sharePct}% of your entire compute load with ${hitPct}% cache harmony — your unmistakable flagship blade.`,
      tierRealmZh: tier.realmZh,
      tierRealmEn: tier.realmEn,
      tierColor: tier.color,
    };
  }
  if (rank === 2) {
    return {
      rank,
      model,
      roleBadgeZh: '护法双璧 · 攻坚利器',
      roleBadgeEn: 'CO-PILOT · DEEP ARCHITECT',
      commentaryZh:
        hitPct >= 90
          ? `手握 ${sharePct}% 份额且缓存命中高达 ${hitPct}%，最擅长啃下超长上下文的硬核架构难题。`
          : `稳居第二主力（占比 ${sharePct}%），与主剑一攻一守，专克棘手重构与疑难杂症。`,
      commentaryEn:
        hitPct >= 90
          ? `Commands ${sharePct}% share at an elite ${hitPct}% cache hit rate — your go-to mind for deep multi-file architecture.`
          : `Holds ${sharePct}% share as your trusted second blade for complex refactors and verification.`,
      tierRealmZh: tier.realmZh,
      tierRealmEn: tier.realmEn,
      tierColor: tier.color,
    };
  }
  return {
    rank,
    model,
    roleBadgeZh: '奇兵飞剑 · 灵动突击',
    roleBadgeEn: 'SWIFT TALISMAN · AGILE',
    commentaryZh: `贡献 ${sharePct}% 灵力（共出鞘 ${model.requests.toLocaleString('en-US')} 次），关键时刻总能精准补刀、事半功倍。`,
    commentaryEn: `Struck ${model.requests.toLocaleString('en-US')} times (${sharePct}% share) — agile precision whenever speed and breadth matter.`,
    tierRealmZh: tier.realmZh,
    tierRealmEn: tier.realmEn,
    tierColor: tier.color,
  };
}

export function generateStoryInsights(report: TokenReport): StoryInsightsBundle {
  const { summary, insights, byModel } = report;
  const cultivation = insights.cultivation ?? resolveCultivationStatus(summary.totalTokens);
  const novels = insights.funEquivalents.novelsRead;
  // ~40 tokens/min sustained human typing -> ~21M tokens/year nonstop (24/7)
  const rawTypingYears = summary.totalTokens / 21_000_000;
  const typingYearsApprox =
    summary.totalTokens <= 0
      ? 0
      : rawTypingYears >= 1
        ? Math.round(rawTypingYears)
        : summary.totalTokens < 5_000_000
          ? Math.round(rawTypingYears * 100) / 100
          : Math.round(rawTypingYears * 10) / 10;

  const heroPoeticZh =
    summary.totalTokens <= 0
      ? '暂未记录到算力消耗，开启你的第一次 AI 协同修行吧。'
      : summary.totalTokens >= 1_000_000_000
        ? `这一年，你与 AI 共同炼化了 ${fmtZhUnit(summary.totalTokens)} 粒 Token —— 相当于把 ${novels.toLocaleString('en-US')} 本《沙丘》从头精读一遍；若靠人类双手不眠不休敲击，需耗费约 ${typingYearsApprox.toLocaleString('en-US')} 年。`
        : summary.totalTokens < 250_000
          ? `这一段旅程中，你与 AI 共同吞吐了 ${fmtZhUnit(summary.totalTokens)} 粒 Token —— 约合 ${insights.funEquivalents.bookPages.toLocaleString('en-US')} 页书卷、${fmtZhUnit(insights.funEquivalents.codeLinesApprox)} 行代码，初入「${formatCultivationLabel(cultivation, 'zh')}」。`
          : `这一年，你与 AI 共同吞吐了 ${fmtZhUnit(summary.totalTokens)} 粒 Token —— 相当于精读 ${novels.toLocaleString('en-US')} 本《沙丘》，写下约 ${fmtZhUnit(insights.funEquivalents.codeLinesApprox)} 行代码，已修得「${formatCultivationLabel(cultivation, 'zh')}」。`;

  const heroPoeticEn =
    summary.totalTokens <= 0
      ? 'No token usage recorded in this window yet — ready for your first AI session.'
      : summary.totalTokens >= 1_000_000_000
        ? `This year you forged ${fmtEnUnit(summary.totalTokens)} tokens with AI — equivalent to reading Dune ${novels.toLocaleString('en-US')} times over, or typing nonstop for ~${typingYearsApprox.toLocaleString('en-US')} human years.`
        : summary.totalTokens < 250_000
          ? `You exchanged ${fmtEnUnit(summary.totalTokens)} tokens with AI — roughly ${insights.funEquivalents.bookPages.toLocaleString('en-US')} book pages and ~${fmtEnUnit(insights.funEquivalents.codeLinesApprox)} lines of code, starting at ${formatCultivationLabel(cultivation, 'en')}.`
          : `You orchestrated ${fmtEnUnit(summary.totalTokens)} tokens — equivalent to ${novels.toLocaleString('en-US')} copies of Dune and ~${fmtEnUnit(insights.funEquivalents.codeLinesApprox)} lines of code, ascending to ${formatCultivationLabel(cultivation, 'en')}.`;

  // Wallet shield story
  const uncached = Math.max(summary.uncachedCostUsd, summary.totalCostUsd, 0.01);
  const saved = Math.max(0, summary.cacheSavedUsd);
  const discountRatio = Math.min(0.99, Math.max(0, saved / uncached));
  const payFraction = Math.max(0.01, 1 - discountRatio);
  const foldNum = Math.max(0.1, Math.round(payFraction * 100) / 10);
  const foldZh = `${foldNum.toFixed(1)} 折`;
  const offPctEn = `${Math.round(discountRatio * 100)}%`;
  const metaphor = pickSavingsMetaphor(saved);

  const walletShield: WalletShieldStoryData = {
    savedUsd: saved,
    uncachedUsd: summary.uncachedCostUsd,
    actualUsd: summary.totalCostUsd,
    discountRatio,
    foldZh,
    offPctEn,
    metaphorZh: metaphor.zh,
    metaphorEn: metaphor.en,
    headlineZh:
      saved > 0
        ? `买单直接打 ${foldZh}，替你省出${metaphor.zh}`
        : `全程轻量直出，算力精打细算`,
    headlineEn:
      saved > 0
        ? `${offPctEn} off list price — enough to buy ${metaphor.en}`
        : `Lean, direct inference with minimal context overhead`,
    explainZh:
      saved > 0
        ? `提示词缓存就像你的聚宝盆：你 ${Math.round(summary.cacheHitRate * 100)}% 的历史上下文都被 AI 秒级复用，免去了重复计费，硬生生把 ${fmtUsdShort(summary.uncachedCostUsd)} 的天价原单压到 ${fmtUsdShort(summary.totalCostUsd)}。`
        : `每次对话都轻装上阵，保持极简高效的上下文节奏。`,
    explainEn:
      saved > 0
        ? `Prompt caching acted like an invisible shield: ${Math.round(summary.cacheHitRate * 100)}% of your context was reused at steep discount, compressing a ${fmtUsdShort(summary.uncachedCostUsd)} list bill down to ${fmtUsdShort(summary.totalCostUsd)}.`
        : `Clean, concise prompts kept every session nimble and focused.`,
  };

  // Top 3 Sacred Weapons
  const topWeapons = byModel.slice(0, 3).map((m, idx) => buildWeaponInsight(m, idx + 1));

  // Circadian poetic insight
  const peakH = insights.peakHour;
  const peakHH = String(peakH).padStart(2, '0');
  const nightPct = Math.round(insights.nightOwlRatio * 100);
  const circadianPoeticZh =
    peakH >= 22 || peakH <= 5
      ? `凌晨 ${peakHH}:00 是你灵力最狂暴的封神时刻，${nightPct}% 的灵感都在深夜 10 点后破茧——世界沉睡时，你在造梦。`
      : peakH >= 6 && peakH <= 11
        ? `清晨 ${peakHH}:00 是你状态最澄明的黄金窗口，当别人还在醒神时，你早已挥剑合完第一波代码。`
        : `午后 ${peakHH}:00 是你火力全开的高光主场，稳健而猛烈地把想法一块块锻造成现实。`;

  const circadianPoeticEn =
    peakH >= 22 || peakH <= 5
      ? `${peakHH}:00 is your peak flow hour — ${nightPct}% of your compute ignited after 10 PM. While the world sleeps, you build.`
      : peakH >= 6 && peakH <= 11
        ? `${peakHH}:00 is your sharpest dawn window — shipping breakthroughs before most people pour their first coffee.`
        : `${peakHH}:00 is your afternoon command peak — steady, high-voltage engineering cadence.`;

  // Heatmap poetic insight
  const heatmapPoeticZh = summary.peakDay
    ? `全年点亮了 ${summary.activeDays} 颗星辰；你在 ${summary.peakDay.date} 迎来年度最强雷劫（单日狂烧 ${fmtZhUnit(summary.peakDay.totalTokens)}），更创下连续 ${summary.longestStreak} 天不断炉火的修行纪录。`
    : `全年点亮了 ${summary.activeDays} 颗星辰，最长连续修行 ${summary.longestStreak} 天。`;

  const heatmapPoeticEn = summary.peakDay
    ? `You lit up ${summary.activeDays} days this year — peaking at ${fmtEnUnit(summary.peakDay.totalTokens)} on ${summary.peakDay.date}, with an unbroken ${summary.longestStreak}-day streak.`
    : `You lit up ${summary.activeDays} active days with a ${summary.longestStreak}-day best streak.`;

  const achievements = computeAchievements(report);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  return {
    heroPoeticZh,
    heroPoeticEn,
    typingYearsApprox,
    walletShield,
    topWeapons,
    circadianPoeticZh,
    circadianPoeticEn,
    heatmapPoeticZh,
    heatmapPoeticEn,
    achievements,
    unlockedCount,
  };
}

/**
 * Purely merges user-supplied year-end supplements (cloud / external drive / web chat)
 * into a cloned TokenReport so totals, cultivation rank, models, tools, and achievements
 * update live without mutating any local files.
 */
export function applyManualSupplements(
  baseReport: TokenReport,
  supplements: ManualSupplementItem[],
): { report: TokenReport; addedTokens: number; addedCostUsd: number; activeCount: number } {
  const active = supplements.filter((s) => s.enabled && Number.isSafeInteger(s.tokens) && s.tokens > 0);
  if (active.length === 0) {
    return { report: baseReport, addedTokens: 0, addedCostUsd: 0, activeCount: 0 };
  }

  const cloned: TokenReport = JSON.parse(JSON.stringify(baseReport)) as TokenReport;
  const baseLocalPromptTokens =
    baseReport.summary.inputTokens +
    baseReport.summary.cacheReadTokens +
    baseReport.summary.cacheWriteTokens;
  const baseCacheSavedUsd =
    baseLocalPromptTokens > 0 ? Math.max(0, baseReport.summary.cacheSavedUsd) : 0;
  const baseCacheHitRate =
    baseLocalPromptTokens > 0
      ? Math.round((baseReport.summary.cacheReadTokens / baseLocalPromptTokens) * 10000) / 10000
      : 0;

  let addedTokens = 0;
  let addedCostUsd = 0;
  let addedUncachedUsd = 0;
  // Supplementary totals have no attributable date, token class or inferred dollar cost.

  const modelMap = new Map(cloned.byModel.map((m) => [m.model, m]));
  const providerMap = new Map(cloned.byProvider.map((p) => [p.provider, p]));
  const toolMap = new Map(cloned.byTool.map((t) => [t.tool, t]));

  for (const item of active) {
    const tokens = Math.round(item.tokens);
    const pricing = resolveModelPricing(item.model || 'gpt-5-codex');
    const cost =
      typeof item.costUsd === 'number' && Number.isFinite(item.costUsd) && item.costUsd >= 0
        ? item.costUsd
        : 0;
    const uncached = cost;

    addedTokens += tokens;
    addedCostUsd += cost;
    addedUncachedUsd += uncached;

    // Merge into model breakdown (do NOT fabricate cache metrics or bump requests)
    let mRow = modelMap.get(pricing.model);
    if (!mRow) {
      mRow = {
        model: pricing.model,
        displayName: pricing.displayName,
        provider: pricing.provider,
        totalTokens: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costUsd: 0,
        cacheSavedUsd: 0,
        cacheHitRate: 0,
        tokenShare: 0,
        costShare: 0,
        requests: 0,
      };
      modelMap.set(pricing.model, mRow);
    }
    mRow.totalTokens += tokens;
    mRow.costUsd = Math.round((mRow.costUsd + cost) * 100) / 100;

    // Merge into provider breakdown (keep local cache metrics & request counts untouched)
    let pRow = providerMap.get(pricing.provider);
    if (!pRow) {
      pRow = {
        provider: pricing.provider,
        displayName: getProviderLabel(pricing.provider),
        totalTokens: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costUsd: 0,
        cacheSavedUsd: 0,
        tokenShare: 0,
        costShare: 0,
        modelsCount: 1,
        requests: 0,
      };
      providerMap.set(pricing.provider, pRow);
    }
    pRow.totalTokens += tokens;
    pRow.costUsd = Math.round((pRow.costUsd + cost) * 100) / 100;

    // Merge into tool breakdown (keep sessions & requests untouched for manual entries)
    const toolId: ToolId = item.tool || 'other';
    let tRow = toolMap.get(toolId);
    if (!tRow) {
      tRow = {
        tool: toolId,
        displayName: getToolLabel(toolId),
        totalTokens: 0,
        costUsd: 0,
        cacheSavedUsd: 0,
        tokenShare: 0,
        costShare: 0,
        sessions: 0,
        requests: 0,
        topModel: pricing.model,
      };
      toolMap.set(toolId, tRow);
    }
    tRow.totalTokens += tokens;
    tRow.costUsd = Math.round((tRow.costUsd + cost) * 100) / 100;
  }

  // Recompute summary totals & shares while preserving factual local cache stats
  const s = cloned.summary;
  s.totalTokens += addedTokens;
  cloned.meta.availableTools = [...new Set([...(cloned.meta.availableTools ?? []), ...toolMap.keys()])].sort();
  s.unclassifiedTokens = (s.unclassifiedTokens ?? 0) + addedTokens;
  s.undatedTokens = (s.undatedTokens ?? 0) + addedTokens;
  s.manualTokens = (s.manualTokens ?? 0) + addedTokens;
  s.totalCostUsd = Math.round((s.totalCostUsd + addedCostUsd) * 100) / 100;
  s.uncachedCostUsd = Math.round((s.uncachedCostUsd + addedUncachedUsd) * 100) / 100;
  s.cacheSavedUsd = Math.round(baseCacheSavedUsd * 100) / 100;
  s.cacheHitRate = baseCacheHitRate;

  const grandTok = Math.max(1, s.totalTokens);
  const grandCost = Math.max(0.01, s.totalCostUsd);

  cloned.byModel = Array.from(modelMap.values())
    .map((m) => ({
      ...m,
      tokenShare: Math.round((m.totalTokens / grandTok) * 10000) / 10000,
      costShare: Math.round((m.costUsd / grandCost) * 10000) / 10000,
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  // Recompute modelsCount per provider
  const provModelCounts = new Map<ProviderId, number>();
  for (const m of cloned.byModel) {
    provModelCounts.set(m.provider, (provModelCounts.get(m.provider) ?? 0) + 1);
  }
  cloned.byProvider = Array.from(providerMap.values())
    .map((p) => ({
      ...p,
      modelsCount: provModelCounts.get(p.provider) ?? p.modelsCount,
      tokenShare: Math.round((p.totalTokens / grandTok) * 10000) / 10000,
      costShare: Math.round((p.costUsd / grandCost) * 10000) / 10000,
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  cloned.byTool = Array.from(toolMap.values())
    .map((t) => ({
      ...t,
      tokenShare: Math.round((t.totalTokens / grandTok) * 10000) / 10000,
      costShare: Math.round((t.costUsd / grandCost) * 10000) / 10000,
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  // Recompute cultivation rank, top model/tool, highlights & fun equivalents
  const cultivation = resolveCultivationStatus(s.totalTokens);
  cloned.insights.cultivation = cultivation;
  cloned.insights.mostUsedModel =
    cloned.byModel[0]?.displayName ?? cloned.byModel[0]?.model ?? cloned.insights.mostUsedModel;
  cloned.insights.mostUsedTool = cloned.byTool[0]?.tool ?? cloned.insights.mostUsedTool;

  const hitPct = Math.round(s.cacheHitRate * 100);
  const savedFormatted = s.cacheSavedUsd.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const peakHH = String(cloned.insights.peakHour).padStart(2, '0');
  const nightPct = Math.round(cloned.insights.nightOwlRatio * 100);

  cloned.insights.highlightsEn = [
    s.cacheSavedUsd > 0
      ? `Prompt caching saved $${savedFormatted} (${hitPct}% local cache hit rate).`
      : `Tracked ${s.totalTokens.toLocaleString('en-US')} tokens across ${cloned.byModel.length} model(s).`,
    `Cyber Cultivation Rank: ${cultivation.current.realmEn} (${cultivation.current.titleEn}) · ${s.longestStreak}-day longest streak.`,
    `Top model: ${cloned.insights.mostUsedModel} · includes ${fmtEnUnit(addedTokens)} manually supplemented tokens (${active.length} item${active.length === 1 ? '' : 's'}).`,
  ];
  cloned.insights.highlightsZh = [
    s.cacheSavedUsd > 0
      ? `提示词缓存累计节省 $${savedFormatted}（本地缓存命中率 ${hitPct}%）。`
      : `已统计 ${fmtZhUnit(s.totalTokens)} Token，覆盖 ${cloned.byModel.length} 个模型。`,
    `赛博修仙境界已达「${cultivation.current.realmZh}·${cultivation.stageZh}」（${cultivation.current.titleZh}），最长连续炼丹 ${s.longestStreak} 天。`,
    `主力模型：${cloned.insights.mostUsedModel} · 含手动补录 ${fmtZhUnit(addedTokens)} Token（${active.length} 项），峰值时段 ${peakHH}:00（夜修 ${nightPct}%）。`,
  ];

  const novelsRead = s.totalTokens > 0 ? Math.max(1, Math.round(s.totalTokens / 250_000)) : 0;
  const codeLinesApprox = s.outputTokens > 0 ? Math.max(1, Math.round(s.outputTokens / 12)) : 0;
  const coffeeCups = s.totalCostUsd > 0 ? Math.max(1, Math.round(s.totalCostUsd / 5.5)) : 0;
  const kwhEst = s.totalTokens > 0 ? Math.max(0.01, Math.round((s.totalTokens / 1_000_000) * 0.048 * 100) / 100) : 0;
  const phoneCharges = kwhEst > 0 ? Math.max(1, Math.round(kwhEst / 0.015)) : 0;
  const kwhStr = kwhEst.toLocaleString('en-US', {
    minimumFractionDigits: kwhEst >= 100 ? 1 : 2,
    maximumFractionDigits: kwhEst >= 100 ? 1 : 2,
  });

  cloned.insights.funEquivalents = {
    ...cloned.insights.funEquivalents,
    novelsRead,
    codeLinesApprox,
    coffeeCups,
    bookPages: s.totalTokens > 0 ? Math.max(1, Math.round(s.totalTokens / 350)) : 0,
    co2OrEnergyNote: `≈ ${kwhStr} kWh inference energy (~${phoneCharges.toLocaleString('en-US')} smartphone charges)`,
    co2OrEnergyNoteZh: `≈ 消耗 ${kwhStr} 度推理电量（约等于给手机充满 ${phoneCharges.toLocaleString('en-US')} 次）`,
  };

  return {
    report: cloned,
    addedTokens,
    addedCostUsd: Math.round(addedCostUsd * 100) / 100,
    activeCount: active.length,
  };
}
