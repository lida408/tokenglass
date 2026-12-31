import { useState } from 'react';
import {
  BookOpen,
  Brain,
  ChevronDown,
  ChevronUp,
  Code2,
  Coffee,
  Cpu,
  Flame,
  Layers,
  Moon,
  ShieldCheck,
  Sparkles,
  Sunrise,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  CULTIVATION_TIERS,
  formatCultivationLabel,
  resolveCultivationStatus,
} from '@shared/core/cultivation';
import type { TokenReport } from '@shared/types/report';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import { interpolate, type Lang, type Translations } from '../../i18n/translations';
import {
  formatExactInt,
  formatPercent,
  formatTokensCompact,
  formatUsdExact,
} from '../../utils/format';

interface HeroNarrativeProps {
  report: TokenReport;
  lang: Lang;
  privacyMode: boolean;
  isSnapshot: boolean;
  t: Translations;
}

const ARCHETYPE_ICONS: Record<string, LucideIcon> = {
  Moon,
  Sparkles,
  Layers,
  Flame,
  Zap,
  Brain,
  Sunrise,
  Cpu,
};

export function HeroNarrative({
  report,
  lang,
  privacyMode,
  isSnapshot,
  t,
}: HeroNarrativeProps) {
  const { summary, meta, insights } = report;
  const { archetype, funEquivalents } = insights;
  const [ladderOpen, setLadderOpen] = useState(false);

  const animatedTokens = useAnimatedNumber(summary.totalTokens, 620);
  const animatedCost = useAnimatedNumber(summary.totalCostUsd, 620);
  const animatedSaved = useAnimatedNumber(summary.cacheSavedUsd, 620);

  const cultivation = insights.cultivation ?? resolveCultivationStatus(summary.totalTokens);
  const realmWithStage = formatCultivationLabel(cultivation, lang, true);
  const realmTitle = lang === 'zh' ? cultivation.current.titleZh : cultivation.current.titleEn;
  const nextRealmName = cultivation.next
    ? lang === 'zh'
      ? cultivation.next.realmZh
      : cultivation.next.realmEn
    : null;

  const ArchetypeIcon = ARCHETYPE_ICONS[archetype.badgeIcon] ?? Sparkles;
  const archetypeTitle = lang === 'zh' ? archetype.titleZh : archetype.titleEn;
  const archetypeTagline = lang === 'zh' ? archetype.taglineZh : archetype.taglineEn;

  const modeEyebrow = isSnapshot
    ? t.hero.eyebrowSnapshot
    : meta.mode === 'demo'
      ? t.hero.eyebrowDemo
      : t.hero.eyebrowLocal;

  const dateSpan = `${meta.startDate.replace(/-/g, '.')} — ${meta.endDate.replace(/-/g, '.')}`;
  const novelText =
    lang === 'zh'
      ? `≈ ${formatExactInt(funEquivalents.novelsRead)} ${funEquivalents.novelReferenceZh}`
      : `≈ ${formatExactInt(funEquivalents.novelsRead)} ${funEquivalents.novelReferenceEn}`;
  const energyText =
    lang === 'zh' ? funEquivalents.co2OrEnergyNoteZh : funEquivalents.co2OrEnergyNote;

  return (
    <section
      aria-label="Hero Summary"
      className="tg-card-static tg-fade-up relative overflow-hidden rounded-2xl"
    >
      {/* Subtle architectural top accent hairline */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${cultivation.current.color}88 35%, rgba(16,185,129,0.5) 75%, transparent 100%)`,
        }}
      />

      {/* Eyebrow Telemetry Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3 sm:px-7"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span className="tg-eyebrow font-medium">{modeEyebrow}</span>
          {privacyMode && (
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold"
              style={{
                backgroundColor: 'var(--accent-emerald-soft)',
                borderColor: 'rgba(16, 185, 129, 0.35)',
                color: 'var(--accent-emerald)',
              }}
            >
              <ShieldCheck className="h-3 w-3" />
              {t.hero.privacyBadge}
            </span>
          )}
        </div>

        <span className="tg-num text-[11px] font-medium text-[var(--text-muted)]">{dateSpan}</span>
      </div>

      {/* Main 12-Col Swiss Editorial Grid */}
      <div className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Left 7 Cols: Massive Token Counter, API Value & Cache Saved Hero Pill */}
        <div className="flex flex-col justify-between p-5 sm:p-7 lg:col-span-7">
          <div>
            <p className="tg-eyebrow mb-2">{t.hero.totalTokensLabel}</p>

            {/* Giant Animated Tabular Counter */}
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
              <h1
                className="tg-num font-bold tracking-[-0.045em] text-[var(--text-primary)]"
                style={{ fontSize: 'clamp(2.8rem, 5.8vw, 4.65rem)', lineHeight: 0.98 }}
              >
                {formatTokensCompact(animatedTokens, lang)}
              </h1>
              <div className="flex flex-col">
                <span className="tg-num text-xs font-medium text-[var(--text-secondary)]">
                  {formatExactInt(summary.totalTokens)} {t.hero.exactTokensSuffix}
                </span>
                <span className="tg-num text-[11px] text-[var(--text-muted)]">
                  {formatExactInt(summary.totalSessions)} {t.hero.sessionsLabel} ·{' '}
                  {formatExactInt(summary.totalRequests)} {t.hero.requestsLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Cost & Signature Cache Savings Row */}
          <div className="mt-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="tg-eyebrow mb-1">{t.hero.estApiValue}</p>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="tg-num text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-[2.15rem]">
                  {formatUsdExact(animatedCost)}
                </span>
                {summary.uncachedCostUsd > summary.totalCostUsd && (
                  <span className="tg-num text-xs text-[var(--text-muted)] line-through decoration-rose-400/60">
                    {formatUsdExact(summary.uncachedCostUsd)} {t.hero.withoutCache}
                  </span>
                )}
              </div>
            </div>

            {/* Luminous Cache Saved Pill */}
            <div
              className="inline-flex items-center gap-3 self-start rounded-xl border px-4 py-2.5 sm:self-auto"
              style={{
                background:
                  'linear-gradient(135deg, rgba(16, 185, 129, 0.16) 0%, rgba(5, 150, 105, 0.06) 100%)',
                borderColor: 'rgba(16, 185, 129, 0.36)',
                boxShadow: '0 8px 24px -14px rgba(16, 185, 129, 0.65)',
              }}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/18 text-emerald-500">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="leading-tight">
                <div className="flex flex-wrap items-baseline gap-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    {t.hero.cacheSavedPrefix}
                  </span>
                  <span className="tg-num text-base font-bold text-emerald-500 dark:text-emerald-400">
                    {formatUsdExact(animatedSaved)}
                  </span>
                </div>
                <p className="tg-num mt-0.5 text-[11px] font-medium text-emerald-600/90 dark:text-emerald-300/85">
                  {interpolate(t.hero.cacheSavedHitRate, {
                    rate: formatPercent(summary.cacheHitRate, 1),
                  })}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Cyber Cultivation Rank + Breakthrough Meter + Archetype */}
        <div
          className="relative flex flex-col justify-between p-5 sm:p-7 lg:col-span-5"
          style={{
            background: `radial-gradient(circle at 95% 5%, ${cultivation.current.glowColor}, transparent 60%)`,
          }}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="tg-eyebrow">{t.hero.cultivationEyebrow}</span>
              <span
                className="tg-num rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wider"
                style={{
                  backgroundColor: cultivation.current.glowColor,
                  borderColor: `${cultivation.current.color}55`,
                  color: cultivation.current.color,
                }}
              >
                LV.{String(cultivation.current.level).padStart(2, '0')} / {cultivation.totalTiers} ·{' '}
                {realmTitle}
              </span>
            </div>

            <div className="mt-3.5 flex items-start gap-3.5">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: cultivation.current.glowColor,
                  borderColor: `${cultivation.current.color}66`,
                  color: cultivation.current.color,
                  boxShadow: `0 0 22px -8px ${cultivation.current.color}`,
                }}
              >
                <ArchetypeIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-2">
                  <h2
                    className="tg-display text-2xl font-bold leading-tight"
                    style={{ color: cultivation.current.color }}
                  >
                    {realmWithStage}
                  </h2>
                  <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                    {t.hero.cultivationArchetypePrefix}: {archetypeTitle}
                  </span>
                </div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                  {archetypeTagline}
                </p>
              </div>
            </div>

            {/* Realm Breakthrough Progress Meter */}
            <div
              className="mt-4 rounded-xl border px-3.5 py-2.5"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-medium text-[var(--text-secondary)]">
                  {nextRealmName
                    ? interpolate(t.hero.cultivationNext, {
                        need: formatTokensCompact(cultivation.tokensToNext, lang),
                        realm: nextRealmName,
                      })
                    : t.hero.cultivationMaxed}
                </span>
                <span
                  className="tg-num shrink-0 font-bold"
                  style={{ color: cultivation.current.color }}
                >
                  {Math.round(cultivation.progress * 100)}%
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${Math.max(4, Math.round(cultivation.progress * 100))}%`,
                    background: cultivation.next
                      ? `linear-gradient(90deg, ${cultivation.current.color}, ${cultivation.next.color})`
                      : cultivation.current.color,
                  }}
                />
              </div>

              <button
                type="button"
                onClick={() => setLadderOpen((v) => !v)}
                className="mt-2 flex w-full items-center justify-between text-[10.5px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                <span>{t.hero.cultivationLadderToggle}</span>
                {ladderOpen ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
              </button>

              {ladderOpen && (
                <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t pt-2.5 sm:grid-cols-3" style={{ borderColor: 'var(--border-hairline)' }}>
                  {CULTIVATION_TIERS.map((tier) => {
                    const isCurrent = tier.level === cultivation.current.level;
                    const isReached = tier.level <= cultivation.current.level;
                    return (
                      <div
                        key={tier.id}
                        className="rounded-lg border px-2 py-1.5 text-[10px] leading-tight transition-all"
                        style={{
                          backgroundColor: isCurrent ? tier.glowColor : 'var(--bg-surface)',
                          borderColor: isCurrent ? tier.color : 'var(--border-hairline)',
                          opacity: isReached ? 1 : 0.45,
                        }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="font-bold truncate"
                            style={{ color: isReached ? tier.color : 'var(--text-muted)' }}
                          >
                            {lang === 'zh' ? tier.realmZh : tier.realmEn}
                          </span>
                          <span className="tg-num text-[9px] text-[var(--text-muted)]">
                            {tier.minTokens === 0 ? '0' : formatTokensCompact(tier.minTokens, lang)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[9.5px] text-[var(--text-muted)]">
                          {lang === 'zh' ? tier.titleZh : tier.titleEn}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* 4-Cell Micro KPI Grid */}
          <div
            className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4"
            style={{
              backgroundColor: 'var(--border-hairline)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="bg-[var(--bg-subtle)] px-3 py-2.5">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {t.hero.activeDays}
              </p>
              <p className="tg-num mt-1 text-base font-bold text-[var(--text-primary)]">
                {summary.activeDays}
                <span className="text-[11px] font-normal text-[var(--text-muted)]">
                  /{summary.totalDaysInRange}
                </span>
              </p>
            </div>
            <div className="bg-[var(--bg-subtle)] px-3 py-2.5">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {t.hero.longestStreak}
              </p>
              <p className="tg-num mt-1 text-base font-bold text-amber-500">
                {summary.longestStreak}
                <span className="ml-0.5 text-[11px] font-normal text-[var(--text-muted)]">
                  {t.hero.daysUnit}
                </span>
              </p>
            </div>
            <div className="bg-[var(--bg-subtle)] px-3 py-2.5">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {t.hero.currentStreak}
              </p>
              <p className="tg-num mt-1 text-base font-bold text-emerald-500">
                {summary.currentStreak}
                <span className="ml-0.5 text-[11px] font-normal text-[var(--text-muted)]">
                  {t.hero.daysUnit}
                </span>
              </p>
            </div>
            <div className="bg-[var(--bg-subtle)] px-3 py-2.5">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {t.hero.avgSession}
              </p>
              <p className="tg-num mt-1 text-base font-bold text-[var(--text-primary)]">
                {formatTokensCompact(insights.avgTokensPerSession, lang)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Fun Equivalents Architectural Strip */}
      <div
        className="grid grid-cols-1 gap-px border-t sm:grid-cols-2 lg:grid-cols-4"
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center gap-3 bg-[var(--bg-subtle)] px-5 py-3.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
            <BookOpen className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {t.hero.funNovelsLabel}
            </p>
            <p className="tg-num mt-0.5 text-xs font-semibold leading-snug text-[var(--text-primary)]">
              {novelText}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 bg-[var(--bg-subtle)] px-5 py-3.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-500">
            <Code2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {t.hero.funCodeLabel}
            </p>
            <p className="tg-num mt-0.5 text-xs font-semibold leading-snug text-[var(--text-primary)]">
              ≈ {formatTokensCompact(funEquivalents.codeLinesApprox, lang)} {t.hero.funCodeSuffix}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 bg-[var(--bg-subtle)] px-5 py-3.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500">
            <Coffee className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {t.hero.funCoffeeLabel}
            </p>
            <p className="tg-num mt-0.5 text-xs font-semibold leading-snug text-[var(--text-primary)]">
              ≈ {formatExactInt(funEquivalents.coffeeCups)} {t.hero.funCoffeeSuffix}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 bg-[var(--bg-subtle)] px-5 py-3.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-400">
            <Zap className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {t.hero.funEnergyLabel}
            </p>
            <p className="tg-num mt-0.5 text-xs font-semibold leading-snug text-[var(--text-primary)]">
              {energyText}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
