/**
 * TokenGlass Cyber Cultivation Tier Engine (赛博修仙境界体系).
 * Pure TypeScript — zero Node.js dependencies; shared across Core, CLI, Web Dashboard & Share Studio.
 *
 * Maps any token volume (from < 10M up to 5T+ / 50,000亿+) onto a 12-realm
 * Cyber Cultivation progression ladder (10,000亿 / 1T = Ascension), usable for
 * both personal total power and ranked leaderboards (projects, models, tools).
 */

import type { CultivationStatus, CultivationTier } from '../types/report.js';

export const CULTIVATION_TIERS: readonly CultivationTier[] = [
  {
    level: 1,
    id: 'mortal',
    realmZh: '凡人境',
    titleZh: '灵根初醒',
    realmEn: 'Mortal Realm',
    titleEn: 'Silicon Spark',
    minTokens: 0,
    color: '#94A3B8',
    glowColor: 'rgba(148, 163, 184, 0.22)',
  },
  {
    level: 2,
    id: 'qi-condensation',
    realmZh: '炼气期',
    titleZh: '赛博散修',
    realmEn: 'Qi Condensation',
    titleEn: 'Cyber Wanderer',
    minTokens: 10_000_000, // 10M / 1,000万
    color: '#64748B',
    glowColor: 'rgba(100, 116, 139, 0.24)',
  },
  {
    level: 3,
    id: 'foundation',
    realmZh: '筑基期',
    titleZh: '提示词修士',
    realmEn: 'Foundation',
    titleEn: 'Prompt Cultivator',
    minTokens: 100_000_000, // 100M / 1亿
    color: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.24)',
  },
  {
    level: 4,
    id: 'golden-core',
    realmZh: '金丹期',
    titleZh: '上下文真人',
    realmEn: 'Golden Core',
    titleEn: 'Context Adept',
    minTokens: 500_000_000, // 500M / 5亿
    color: '#06B6D4',
    glowColor: 'rgba(6, 182, 212, 0.25)',
  },
  {
    level: 5,
    id: 'nascent-soul',
    realmZh: '元婴期',
    titleZh: '缓存真君',
    realmEn: 'Nascent Soul',
    titleEn: 'Cache Sovereign',
    minTokens: 2_000_000_000, // 2B / 20亿
    color: '#10B981',
    glowColor: 'rgba(16, 185, 129, 0.28)',
  },
  {
    level: 6,
    id: 'spirit-severing',
    realmZh: '化神期',
    titleZh: '算力尊者',
    realmEn: 'Spirit Severing',
    titleEn: 'Compute Venerable',
    minTokens: 10_000_000_000, // 10B / 100亿
    color: '#34D399',
    glowColor: 'rgba(52, 211, 153, 0.28)',
  },
  {
    level: 7,
    id: 'void-refining',
    realmZh: '炼虚期',
    titleZh: '代理剑仙',
    realmEn: 'Void Refining',
    titleEn: 'Agent Swordmaster',
    minTokens: 30_000_000_000, // 30B / 300亿
    color: '#A78BFA',
    glowColor: 'rgba(167, 139, 250, 0.28)',
  },
  {
    level: 8,
    id: 'body-integration',
    realmZh: '合体期',
    titleZh: '神经魔尊',
    realmEn: 'Body Integration',
    titleEn: 'Neural Overlord',
    minTokens: 100_000_000_000, // 100B / 1,000亿
    color: '#C084FC',
    glowColor: 'rgba(192, 132, 252, 0.28)',
  },
  {
    level: 9,
    id: 'mahayana',
    realmZh: '大乘期',
    titleZh: '硅基天尊',
    realmEn: 'Mahayana',
    titleEn: 'Silicon Celestial',
    minTokens: 300_000_000_000, // 300B / 3,000亿
    color: '#F59E0B',
    glowColor: 'rgba(245, 158, 11, 0.30)',
  },
  {
    level: 10,
    id: 'tribulation',
    realmZh: '渡劫期',
    titleZh: '算力圣祖',
    realmEn: 'Tribulation',
    titleEn: 'Compute Patriarch',
    minTokens: 600_000_000_000, // 600B / 6,000亿
    color: '#FB923C',
    glowColor: 'rgba(251, 146, 60, 0.32)',
  },
  {
    level: 11,
    id: 'ascension',
    realmZh: '飞升期',
    titleZh: '赛博真仙',
    realmEn: 'Ascension',
    titleEn: 'Cyber Immortal',
    minTokens: 1_000_000_000_000, // 1T / 10,000亿
    color: '#F43F5E',
    glowColor: 'rgba(244, 63, 94, 0.32)',
  },
  {
    level: 12,
    id: 'primordial-dao',
    realmZh: '鸿蒙道祖',
    titleZh: '硅基创世神',
    realmEn: 'Primordial Dao',
    titleEn: 'Genesis Architect',
    minTokens: 5_000_000_000_000, // 5T / 50,000亿
    color: '#FACC15',
    glowColor: 'rgba(250, 204, 21, 0.36)',
  },
] as const;

/**
 * Resolves the Cyber Cultivation tier for any token count (user total, project, model, or tool).
 */
export function getCultivationTier(tokens: number): CultivationTier {
  const n = Number.isFinite(tokens) && tokens > 0 ? tokens : 0;
  let matched = CULTIVATION_TIERS[0];
  for (let i = CULTIVATION_TIERS.length - 1; i >= 0; i--) {
    if (n >= CULTIVATION_TIERS[i].minTokens) {
      matched = CULTIVATION_TIERS[i];
      break;
    }
  }
  return matched;
}

/**
 * Computes full Cyber Cultivation status including sub-stage (初期 / 中期 / 后期 / 圆满),
 * progress bar fraction to next realm, and remaining tokens needed to break through.
 */
export function resolveCultivationStatus(totalTokens: number): CultivationStatus {
  const n = Number.isFinite(totalTokens) && totalTokens > 0 ? totalTokens : 0;
  let idx = 0;
  for (let i = CULTIVATION_TIERS.length - 1; i >= 0; i--) {
    if (n >= CULTIVATION_TIERS[i].minTokens) {
      idx = i;
      break;
    }
  }

  const current = CULTIVATION_TIERS[idx];
  const next = idx + 1 < CULTIVATION_TIERS.length ? CULTIVATION_TIERS[idx + 1] : null;

  let progress = 1;
  let tokensToNext = 0;
  if (next) {
    const span = Math.max(1, next.minTokens - current.minTokens);
    progress = Math.max(0, Math.min(1, (n - current.minTokens) / span));
    tokensToNext = Math.max(0, next.minTokens - n);
  }

  const stageZh =
    !next
      ? '大圆满'
      : progress < 0.33
        ? '初期'
        : progress < 0.66
          ? '中期'
          : progress < 0.9
            ? '后期'
            : '大圆满';

  const stageEn =
    !next
      ? 'Peak'
      : progress < 0.33
        ? 'Early'
        : progress < 0.66
          ? 'Mid'
          : progress < 0.9
            ? 'Late'
            : 'Peak';

  return {
    current,
    next,
    stageZh,
    stageEn,
    progress: Math.round(progress * 10000) / 10000,
    tokensToNext,
    totalTiers: CULTIVATION_TIERS.length,
  };
}

/**
 * Formats a concise localized Cyber Cultivation rank label.
 * e.g. zh -> "渡劫期·后期", en -> "Tribulation · Late"
 */
export function formatCultivationLabel(
  status: CultivationStatus,
  lang: 'en' | 'zh',
  withStage = true,
): string {
  if (lang === 'zh') {
    if (!withStage || status.current.level === 12) {
      return status.current.realmZh;
    }
    return `${status.current.realmZh}·${status.stageZh}`;
  }
  if (!withStage || status.current.level === 12) {
    return status.current.realmEn;
  }
  return `${status.current.realmEn} · ${status.stageEn}`;
}
