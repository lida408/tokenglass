import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronRight, Moon, Sun } from 'lucide-react';
import {
  formatCultivationLabel,
  resolveCultivationStatus,
} from '@shared/core/cultivation';
import { generateStoryInsights } from '@shared/core/storytelling';
import type { ReportMode, TokenReport } from '@shared/types/report';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import type { Lang } from '../../i18n/translations';
import { formatPercent, formatTokensCompact, formatUsd, mergeDetailForShowcase } from '../../utils/format';
import { CinnabarSealSvg } from './CinnabarSealSvg';
import { FloatingStageDock } from './FloatingStageDock';
import { FluidPaperCanvas, type FluidPaperHandle } from './FluidPaperCanvas';
import { QiGatherOrb } from './QiGatherOrb';
import { RealmConstellation } from './RealmConstellation';
import {
  SongAtmosphereGL,
  type RealmAtmosphere,
  type SongAtmosphereHandle,
} from './SongAtmosphereGL';
import { SwordArsenalSundial } from './SwordArsenalSundial';
import { TribulationShieldCanvas } from './TribulationShieldCanvas';
import {
  getRealmSealChars,
  resolveDisplayYear,
  splitTokensDisplay,
} from './storyFormatters';

interface WrappedTheaterProps {
  report: TokenReport;
  mode: ReportMode;
  apiAvailable: boolean;
  isSnapshot: boolean;
  lang: Lang;
  atmosphere: RealmAtmosphere;
  onToggleAtmosphere: () => void;
  flipped: boolean;
  onToggleFlip: () => void;
  hideCost: boolean;
  onToggleHideCost: () => void;
  supplementInfo: { activeCount: number; addedTokens: number };
  supplementNote?: string;
  drawerOpen: boolean;
  onChangeMode: (mode: ReportMode) => void;
  onToggleLang: () => void;
  onOpenSupplement: () => void;
  onDownloadFloatingHtml: () => void;
  onOpenShareStudio: () => void;
  onOpenProMetrics: () => void;
  onNotify: (msg: string, tone?: 'emerald' | 'error') => void;
}

const TOTAL_ACTS = 5;

function getInitialAct(): number {
  if (typeof window === 'undefined') return 0;
  const raw = new URLSearchParams(window.location.search).get('act');
  if (raw !== null) {
    const n = Number(raw);
    if (Number.isInteger(n) && n >= 0 && n < TOTAL_ACTS) return n;
  }
  return 0;
}

/**
 * Whisper-faint hand-drawn downward ink chevron replacing verbose bottom navigation copy.
 */
function InkDownChevron({
  color,
  onClick,
  label,
}: {
  color: string;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="tg-chevron-drift group flex h-9 w-12 items-center justify-center opacity-35 transition-opacity duration-300 hover:opacity-85 focus:outline-none focus-visible:opacity-90 cursor-pointer"
    >
      <svg
        viewBox="0 0 28 16"
        className="h-3.5 w-6 transition-transform duration-300 group-hover:translate-y-0.5"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M4.5 4.2 Q14 13.4 23.5 4.2"
          stroke={color}
          strokeWidth="1.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/**
 * 5-Act Interactive Xianxia Art Exhibition -> Real-Time WebGL Fluid Floating Xuan-Paper Stage.
 * - Fullscreen live GLSL FBM Song-Dynasty landscape & volumetric mist (`SongAtmosphereGL`).
 * - Acts 0–3 center on interactive Song-ink Xianxia installations with radical text reduction.
 * - Act 4 floats the pure unobstructed WebGL fluid Xuan-paper scroll over the cloud sea.
 */
export function WrappedTheater({
  report,
  mode,
  apiAvailable,
  isSnapshot,
  lang,
  atmosphere,
  onToggleAtmosphere,
  flipped,
  onToggleFlip,
  hideCost,
  onToggleHideCost,
  supplementInfo,
  supplementNote,
  drawerOpen,
  onChangeMode,
  onToggleLang,
  onOpenSupplement,
  onDownloadFloatingHtml,
  onOpenShareStudio,
  onOpenProMetrics,
  onNotify,
}: WrappedTheaterProps) {
  const [act, setAct] = useState<number>(getInitialAct);
  const [cleanMode, setCleanMode] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);

  const atmosphereRef = useRef<SongAtmosphereHandle | null>(null);
  const fluidPaperRef = useRef<FluidPaperHandle | null>(null);
  const stageScrollRef = useRef<HTMLElement | null>(null);
  const wheelLockRef = useRef<number>(0);
  const touchStartYRef = useRef<number | null>(null);

  const isDay = atmosphere === 'day';
  const showcase = useMemo(() => mergeDetailForShowcase(report), [report]);
  const story = useMemo(() => generateStoryInsights(showcase), [showcase]);
  const { summary, insights, meta } = showcase;
  const cultivation = resolveCultivationStatus(summary.totalTokens);

  const animatedTokens = useAnimatedNumber(act >= 1 ? summary.totalTokens : 0, 820);
  const animatedSaved = useAnimatedNumber(act >= 2 ? summary.cacheSavedUsd : 0, 820);

  const year = resolveDisplayYear(meta.endDate, meta.range);
  const heroSplit = splitTokensDisplay(animatedTokens, lang);
  const realmFull = formatCultivationLabel(cultivation, lang, true);
  const sealChars = getRealmSealChars(cultivation.current.realmZh);
  const hasSupplements = supplementInfo.activeCount > 0 && supplementInfo.addedTokens > 0;

  // Honest, source-verifiable data origin badge (always visible on both desktop & mobile)
  const sourceBadge = useMemo(() => {
    if (isSnapshot) {
      if (meta.account) {
        return lang === 'zh' ? '导入快照 · 含官方' : 'SNAPSHOT · ACCOUNT';
      }
      return lang === 'zh' ? '导入快照' : 'IMPORTED SNAPSHOT';
    }
    if (mode === 'demo') {
      return lang === 'zh' ? '演示样例 · 未扫描此设备' : 'DEMO SAMPLE · NOT SCANNED';
    }
    if (meta.account) {
      if (meta.account.cached) {
        return lang === 'zh' ? '账号快照 + 本机明细' : 'SAVED ACCOUNT + LOCAL';
      }
      if (meta.selectedTool === 'codex') {
        return lang === 'zh' ? 'Codex 官方 · 本机明细' : 'CODEX ACCOUNT · LOCAL';
      }
      return lang === 'zh' ? '官方 + 本机实扫' : 'ACCOUNT + LOCAL';
    }
    if (hasSupplements) {
      return lang === 'zh' ? '本机实扫 + 补录' : 'LOCAL + SUPPLEMENTED';
    }
    return lang === 'zh' ? '本机离线 · 0外联' : 'LOCAL · OFFLINE';
  }, [hasSupplements, isSnapshot, lang, meta.account, meta.selectedTool, mode]);

  // Quiet single-line Act 0 inscription floating above QiGatherOrb
  const act0Inscription = useMemo(() => {
    if (isSnapshot) {
      return lang === 'zh' ? '导入快照 · 问道' : `SNAPSHOT · ${year}`;
    }
    if (mode === 'demo') {
      return lang === 'zh' ? '演示样例 · 问道' : 'DEMO SAMPLE · SEEK DAO';
    }
    return lang === 'zh' ? `${year} 岁末 · 问道` : `${year} · SEEK THE DAO`;
  }, [isSnapshot, lang, mode, year]);

  // Terse single-chip xianxia-coding metaphor for Act 1 (zero full-sentence prose)
  const act1MetaphorChip = useMemo(() => {
    const novels = insights.funEquivalents.novelsRead;
    const codeLines = insights.funEquivalents.codeLinesApprox;
    if (novels <= 0 && codeLines <= 0) {
      return lang === 'zh' ? '灵根初醒 · 静候问道' : 'Spirit root awakened';
    }
    if (lang === 'zh') {
      const parts: string[] = [];
      if (novels > 0) parts.push(`${formatTokensCompact(novels, 'zh')}卷典籍`);
      if (codeLines > 0) parts.push(`${formatTokensCompact(codeLines, 'zh')}行道纹`);
      return `炼化灵力 ≈ ${parts.join(' · ')}`;
    }
    const parts: string[] = [];
    if (novels > 0) parts.push(`${formatTokensCompact(novels, 'en')} tomes`);
    if (codeLines > 0) parts.push(`${formatTokensCompact(codeLines, 'en')} LOC runes`);
    return `Refined Qi ≈ ${parts.join(' · ')}`;
  }, [insights.funEquivalents.codeLinesApprox, insights.funEquivalents.novelsRead, lang]);

  const goAct = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(TOTAL_ACTS - 1, next));
    setAct(clamped);
    if (clamped !== 4) {
      setCleanMode(false);
    }
    if (stageScrollRef.current) {
      stageScrollRef.current.scrollTop = 0;
    }
  }, []);

  const stepAct = useCallback((delta: number) => {
    setAct((prev) => {
      const next = Math.max(0, Math.min(TOTAL_ACTS - 1, prev + delta));
      if (next !== 4) setCleanMode(false);
      return next;
    });
    if (stageScrollRef.current) {
      stageScrollRef.current.scrollTop = 0;
    }
  }, []);

  // Keyboard shortcuts: Arrows/Space navigate, D day/night, H clean mode, F flip
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (drawerOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        stepAct(1);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        stepAct(-1);
      } else if (e.key === ' ' && act < 4) {
        e.preventDefault();
        stepAct(1);
      } else if (e.key === 'd' || e.key === 'D') {
        onToggleAtmosphere();
      } else if ((e.key === 'h' || e.key === 'H') && act === 4) {
        setCleanMode((v) => !v);
      } else if (e.key === 'Escape' && cleanMode) {
        setCleanMode(false);
      } else if ((e.key === 'f' || e.key === 'F') && act === 4) {
        onToggleFlip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [act, cleanMode, drawerOpen, onToggleAtmosphere, onToggleFlip, stepAct]);

  // Boundary-aware wheel navigation (preserves inner scroll on short mobile viewports!)
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (drawerOpen || cleanMode) return;
      if (Math.abs(e.deltaY) < 26) return;

      const scroller = stageScrollRef.current;
      if (scroller && scroller.scrollHeight > scroller.clientHeight + 4) {
        const atTop = scroller.scrollTop <= 2;
        const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
        if (e.deltaY > 0 && !atBottom) return;
        if (e.deltaY < 0 && !atTop) return;
      }

      const now = Date.now();
      if (now - wheelLockRef.current < 620) return;
      wheelLockRef.current = now;
      if (e.deltaY > 0 && act < TOTAL_ACTS - 1) {
        stepAct(1);
      } else if (e.deltaY < 0 && act > 0) {
        stepAct(-1);
      }
    },
    [act, cleanMode, drawerOpen, stepAct],
  );

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (drawerOpen || cleanMode || touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const dy = touchStartYRef.current - endY;
    touchStartYRef.current = null;
    if (Math.abs(dy) < 56) return;

    const scroller = stageScrollRef.current;
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 4) {
      const atTop = scroller.scrollTop <= 2;
      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
      if (dy > 0 && !atBottom) return;
      if (dy < 0 && !atTop) return;
    }

    stepAct(dy > 0 ? 1 : -1);
  };

  // Capture 2x Studio PNG compositing live GLSL SongAtmosphereGL backdrop + live FluidPaperCanvas
  const handleExportStudioPng = useCallback(() => {
    if (exportingPng || !fluidPaperRef.current) return;
    setExportingPng(true);
    try {
      const backdropCanvas = atmosphereRef.current?.getCanvas() ?? null;
      const dataUrl = fluidPaperRef.current.captureStudioPng(backdropCanvas);
      if (!dataUrl) throw new Error('No frame');
      const link = document.createElement('a');
      link.download = `tokenglass-${atmosphere}-${flipped ? 'back' : 'front'}-${meta.endDate}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onNotify(
        lang === 'zh'
          ? '已保存 2× 高清浮笺画作 (.png)，直接发小红书 / 朋友圈 / X！'
          : 'Saved 2x Studio Floating Paper PNG!',
        'emerald',
      );
    } catch {
      onNotify(
        lang === 'zh' ? '图片导出失败，请重试或前往海报工坊' : 'PNG capture failed — please retry',
        'error',
      );
    } finally {
      setExportingPng(false);
    }
  }, [atmosphere, exportingPng, flipped, lang, meta.endDate, onNotify]);

  const actLabels =
    lang === 'zh'
      ? ['聚灵', '破境', '渡劫', '剑匣', '浮笺']
      : ['Gather', 'Ascend', 'Shield', 'Blades', 'Scroll'];

  const inkPrimary = isDay ? '#1F1E1B' : '#F6F1E4';
  const inkSecondary = isDay ? '#56534C' : '#B5B0A4';
  const inkMuted = isDay ? '#827E74' : '#7E7A71';
  const goldAccent = isDay ? '#9C7838' : '#E2C382';
  const jadeAccent = isDay ? '#3D6A5A' : '#9DC2B0';
  const subtleGoldGlow = !isDay ? '0 0 36px rgba(226, 195, 130, 0.22)' : 'none';

  const hasSavings = summary.cacheSavedUsd > 0 && summary.cacheHitRate > 0;
  const cleanMetaphorZh = story.walletShield.metaphorZh.replace(/^一[台套份]/, '');
  const act2ShieldTag = hasSavings
    ? lang === 'zh'
      ? cleanMetaphorZh
        ? `聚宝护阵 · 省出${cleanMetaphorZh}`
        : `聚宝护阵 · 命中 ${formatPercent(summary.cacheHitRate, 1)}`
      : story.walletShield.metaphorEn
        ? `Cache Shield · ${story.walletShield.metaphorEn}`
        : `Cache Shield · ${formatPercent(summary.cacheHitRate, 1)} hit`
    : lang === 'zh'
      ? '直出炼丹 · 净算消耗'
      : 'Direct Inference · Net Compute';

  return (
    <div
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative flex h-[100dvh] w-full flex-col justify-between overflow-hidden transition-colors duration-700"
      style={{ color: inkPrimary }}
    >
      {/* Fullscreen Live GLSL FBM Song-Dynasty Mountain & Volumetric Mist Backdrop */}
      <SongAtmosphereGL ref={atmosphereRef} atmosphere={atmosphere} act={act} />

      {/* Ultra-Quiet Frameless Top Whisper HUD (subtle at rest, full on hover, zero harsh dividers) */}
      <header
        className={`relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 pt-4 pb-1.5 transition-opacity duration-500 sm:flex-nowrap sm:px-9 sm:pt-5 ${
          cleanMode
            ? 'pointer-events-none opacity-0'
            : 'opacity-[0.76] hover:opacity-100'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={() => goAct(0)}
            className="flex shrink-0 items-center text-left cursor-pointer focus:outline-none"
          >
            <span
              className="tg-num text-[11px] font-medium tracking-[0.22em] uppercase sm:tracking-[0.28em]"
              style={{ color: inkPrimary }}
            >
              TOKENGLASS
            </span>
          </button>

          {/* Honest Source Indicator — always visible on both desktop & mobile without truncation */}
          <button
            type="button"
            onClick={() => {
              if (!apiAvailable || isSnapshot) return;
              onChangeMode(mode === 'local' ? 'demo' : 'local');
            }}
            title={
              apiAvailable && !isSnapshot
                ? lang === 'zh'
                  ? '点击在本机实扫与演示样例间切换'
                  : 'Click to toggle Local vs Demo'
                : undefined
            }
            className={`inline-flex shrink-0 items-center gap-1.5 text-[10.5px] tracking-[0.04em] transition-opacity ${
              apiAvailable && !isSnapshot
                ? 'cursor-pointer opacity-90 hover:opacity-100'
                : 'cursor-default opacity-85'
            }`}
            style={{ color: inkSecondary }}
          >
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{
                backgroundColor:
                  mode === 'demo' || isSnapshot ? goldAccent : jadeAccent,
              }}
            />
            <span className="tg-num whitespace-nowrap">{sourceBadge}</span>
          </button>

          <button
            type="button"
            onClick={onToggleLang}
            className="tg-num shrink-0 text-[10.5px] tracking-[0.08em] opacity-65 transition-opacity hover:opacity-100 cursor-pointer"
            style={{ color: inkSecondary }}
          >
            {lang === 'zh' ? 'EN' : '中文'}
          </button>

          {/* Subtle Day / Night whisper toggle in Acts 0-3 (desktop) */}
          {act < 4 && (
            <button
              type="button"
              onClick={onToggleAtmosphere}
              aria-label={isDay ? 'Switch to Moonlit Night' : 'Switch to Daylight Mist'}
              className="hidden shrink-0 items-center gap-1 text-[10.5px] tracking-[0.08em] opacity-65 transition-opacity hover:opacity-100 sm:inline-flex cursor-pointer"
              style={{ color: inkSecondary }}
            >
              {isDay ? (
                <Moon className="h-3 w-3" strokeWidth={1.5} />
              ) : (
                <Sun className="h-3 w-3" strokeWidth={1.5} />
              )}
              <span>
                {isDay
                  ? lang === 'zh'
                    ? '太虚夜'
                    : 'Night'
                  : lang === 'zh'
                    ? '青岚昼'
                    : 'Day'}
              </span>
            </button>
          )}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-3.5 sm:gap-5">
          {act < 4 && (
            <button
              type="button"
              onClick={() => goAct(4)}
              className="inline-flex items-center gap-0.5 text-[11px] font-medium tracking-[0.1em] opacity-85 transition-opacity hover:opacity-100 cursor-pointer"
              style={{ color: goldAccent }}
            >
              <span>{lang === 'zh' ? '直达浮笺' : 'Scroll'}</span>
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.6} />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenProMetrics}
            className="inline-flex items-center gap-0.5 text-[11px] tracking-[0.08em] opacity-75 transition-opacity hover:opacity-100 cursor-pointer"
            style={{ color: inkPrimary }}
          >
            <span>{lang === 'zh' ? '极客明细' : 'Pro Metrics'}</span>
            <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
          </button>
        </div>
      </header>

      {/* Left 5-Dot Silk Chapter Spine (Desktop vertical chapter index — pure ink-gold rhythm) */}
      <nav
        aria-label={lang === 'zh' ? '修仙五幕' : 'Five Cultivation Acts'}
        className={`fixed top-1/2 left-6 z-30 hidden -translate-y-1/2 flex-col gap-5 transition-opacity duration-500 md:flex ${
          cleanMode
            ? 'pointer-events-none opacity-0'
            : 'opacity-65 hover:opacity-100'
        }`}
      >
        {actLabels.map((lbl, idx) => {
          const active = act === idx;
          return (
            <button
              key={lbl}
              type="button"
              onClick={() => goAct(idx)}
              aria-current={active ? 'step' : undefined}
              aria-label={lbl}
              className="group flex items-center gap-2.5 text-left cursor-pointer focus:outline-none"
            >
              <span className="flex items-center gap-1.5">
                <span
                  className={`block rounded-full transition-all duration-500 ease-out ${
                    active ? 'tg-ink-pulse h-[5px] w-[5px]' : 'h-[3.5px] w-[3.5px] group-hover:scale-125'
                  }`}
                  style={{
                    backgroundColor: active
                      ? goldAccent
                      : isDay
                        ? 'rgba(34, 33, 30, 0.28)'
                        : 'rgba(244, 240, 228, 0.28)',
                    boxShadow:
                      active && !isDay ? '0 0 8px rgba(226, 195, 130, 0.7)' : 'none',
                  }}
                />
                <span
                  className="block rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: active ? '14px' : '0px',
                    height: '1px',
                    opacity: active ? 0.72 : 0,
                    backgroundColor: goldAccent,
                  }}
                />
              </span>
              <span
                className={`tg-serif text-[11px] tracking-[0.22em] transition-all duration-300 ${
                  active ? 'opacity-100' : 'opacity-0 group-hover:opacity-75'
                }`}
                style={{ color: active ? inkPrimary : inkMuted }}
              >
                {lbl}
              </span>
            </button>
          );
        })}
      </nav>

      {/* ==================== MAIN FRAMELESS INTERACTIVE EXHIBITION STAGE ==================== */}
      {/* Symmetric padding + zero desktop scrollbar in Act 4 keeps Floating Paper optically dead-center */}
      <main
        ref={stageScrollRef}
        className={`relative z-20 flex min-h-0 flex-1 flex-col items-center ${
          act === 4
            ? 'overflow-y-auto px-2 sm:px-6 md:overflow-hidden [@media(max-height:700px)]:overflow-y-auto'
            : 'overflow-y-auto overflow-x-hidden px-4 sm:px-10 md:px-24'
        }`}
      >
        {/* ACT 0 · 【聚灵】: Live Qi Vortex floating directly in Song mountain mist */}
        {act === 0 && (
          <section
            key="act-0"
            className="tg-act-reveal my-auto flex flex-col items-center justify-center py-4 text-center"
          >
            <p
              className="tg-serif mb-3 text-[12px] tracking-[0.38em] opacity-80 sm:mb-5 sm:text-[13px]"
              style={{ color: goldAccent }}
            >
              {act0Inscription}
            </p>

            <QiGatherOrb isDay={isDay} lang={lang} onUnseal={() => goAct(1)} />
          </section>
        )}

        {/* ACT 1 · 【破境】: Monumental Volume + Carved Seal + 12-Realm Meridian Constellation */}
        {act === 1 && (
          <section
            key="act-1"
            className="tg-act-reveal my-auto flex w-full max-w-3xl flex-col items-center py-4 text-center"
          >
            <div className="flex items-baseline justify-center gap-2.5 sm:gap-3">
              <span
                className="tg-serif font-normal tracking-[-0.025em]"
                style={{
                  fontSize: 'clamp(3.6rem, 10.6vw, 6.9rem)',
                  lineHeight: 0.96,
                  color: inkPrimary,
                  textShadow: subtleGoldGlow,
                }}
              >
                {heroSplit.digits}
              </span>
              {heroSplit.unit && (
                <span
                  className="tg-serif font-medium"
                  style={{
                    fontSize: 'clamp(1.75rem, 4.2vw, 2.95rem)',
                    color: goldAccent,
                    transform: 'translateY(-5px)',
                    textShadow: !isDay ? '0 0 28px rgba(226, 195, 130, 0.35)' : 'none',
                  }}
                >
                  {heroSplit.unit}
                </span>
              )}
            </div>

            <div className="mt-4 flex items-center justify-center gap-3.5 sm:mt-5 sm:gap-4">
              <div className="text-right">
                <h2
                  className="tg-serif text-[25px] font-medium tracking-[0.16em] sm:text-[33px]"
                  style={{ color: inkPrimary }}
                >
                  {realmFull}
                </h2>
                <p
                  className="tg-num mt-0.5 text-[10.5px] tracking-[0.18em] opacity-75"
                  style={{ color: inkMuted }}
                >
                  LV.{String(cultivation.current.level).padStart(2, '0')} / {cultivation.totalTiers}
                </p>
              </div>
              <CinnabarSealSvg
                text={sealChars}
                size={52}
                variant={isDay ? 'yin' : 'yang'}
                animate
              />
            </div>

            {/* Interactive 12-Realm Celestial Meridian Arc */}
            <div className="mt-5 flex w-full justify-center sm:mt-7">
              <RealmConstellation
                cultivation={cultivation}
                isDay={isDay}
                lang={lang}
              />
            </div>

            {/* Single terse Xianxia-coding metaphor chip (zero prose sentences) */}
            <p
              className="tg-silk-fade mt-4 flex items-center gap-2.5 text-[12px] tracking-[0.14em] sm:mt-5 sm:text-[13px]"
              style={{ color: inkSecondary }}
            >
              <span
                className="hidden h-px w-5 sm:block"
                style={{ backgroundColor: goldAccent, opacity: 0.42 }}
                aria-hidden="true"
              />
              <span>{act1MetaphorChip}</span>
              <span
                className="hidden h-px w-5 sm:block"
                style={{ backgroundColor: goldAccent, opacity: 0.42 }}
                aria-hidden="true"
              />
            </p>
          </section>
        )}

        {/* ACT 2 · 【渡劫】: Interactive Tribulation Shield Canvas + Minimalist Bill Contrast */}
        {act === 2 && (
          <section
            key="act-2"
            className="tg-act-reveal my-auto flex w-full max-w-2xl flex-col items-center py-4 text-center"
          >
            <TribulationShieldCanvas
              cacheHitRate={summary.cacheHitRate}
              isDay={isDay}
              hasSavings={hasSavings}
            />

            {hideCost ? (
              <div className="mt-2 flex flex-col items-center">
                <div className="flex w-52 items-center gap-3">
                  <div
                    className="tg-slash-glow h-px flex-1"
                    style={{
                      background: `linear-gradient(90deg, transparent, ${jadeAccent})`,
                      opacity: 0.55,
                    }}
                  />
                  <span
                    className="tg-serif shrink-0 text-[11.5px] tracking-[0.22em]"
                    style={{ color: jadeAccent }}
                  >
                    {lang === 'zh' ? '聚宝护阵' : 'CACHE SHIELD'}
                  </span>
                  <div
                    className="tg-slash-glow h-px flex-1"
                    style={{
                      background: `linear-gradient(270deg, transparent, ${jadeAccent})`,
                      opacity: 0.55,
                    }}
                  />
                </div>

                <div className="mt-2 flex items-baseline justify-center gap-2.5">
                  <span
                    className="tg-serif text-[16px] tracking-[0.22em] opacity-80 sm:text-[19px]"
                    style={{ color: jadeAccent }}
                  >
                    {lang === 'zh' ? '命中' : 'HIT'}
                  </span>
                  <span
                    className="tg-serif font-normal tracking-[-0.025em]"
                    style={{
                      fontSize: 'clamp(3.0rem, 8.4vw, 5.2rem)',
                      lineHeight: 1.0,
                      color: jadeAccent,
                      textShadow: !isDay
                        ? '0 0 34px rgba(157, 194, 176, 0.24)'
                        : 'none',
                    }}
                  >
                    {formatPercent(summary.cacheHitRate, 1)}
                  </span>
                </div>

                <p
                  className="mt-3 text-[12.5px] tracking-[0.14em] sm:text-[13px]"
                  style={{ color: inkSecondary }}
                >
                  {lang === 'zh'
                    ? `复用 ${formatTokensCompact(summary.cacheReadTokens, 'zh')} 灵力 · 免去重算`
                    : `${formatTokensCompact(summary.cacheReadTokens, 'en')} Qi reused from cache`}
                </p>
              </div>
            ) : (
              <div className="mt-2 flex flex-col items-center">
                {hasSavings && (
                  <div className="flex items-center justify-center gap-3.5">
                    <span
                      className="tg-num text-[19px] line-through decoration-[#B02A26]/70 decoration-[1.5px] sm:text-[23px]"
                      style={{ color: inkMuted }}
                    >
                      {formatUsd(summary.uncachedCostUsd)}
                    </span>
                    <span
                      className="h-px w-6"
                      style={{ backgroundColor: jadeAccent, opacity: 0.5 }}
                      aria-hidden="true"
                    />
                    <span
                      className="tg-num text-[11.5px] font-medium tracking-[0.16em]"
                      style={{ color: jadeAccent }}
                    >
                      {lang === 'zh'
                        ? `直打 ${story.walletShield.foldZh}`
                        : `${story.walletShield.offPctEn} OFF`}
                    </span>
                  </div>
                )}

                <div
                  className="tg-serif mt-2 font-normal tracking-[-0.025em]"
                  style={{
                    fontSize: 'clamp(3.0rem, 8.4vw, 5.2rem)',
                    lineHeight: 1.02,
                    color: hasSavings ? jadeAccent : inkPrimary,
                    textShadow:
                      !isDay && hasSavings
                        ? '0 0 36px rgba(157, 194, 176, 0.26)'
                        : subtleGoldGlow,
                  }}
                >
                  {hasSavings
                    ? `+${formatUsd(animatedSaved)}`
                    : formatUsd(summary.totalCostUsd)}
                </div>

                <p
                  className="mt-3 text-[12.5px] tracking-[0.14em] sm:text-[13px]"
                  style={{ color: inkSecondary }}
                >
                  {act2ShieldTag}
                </p>
              </div>
            )}
          </section>
        )}

        {/* ACT 3 · 【剑匣与丹炉】: Interactive Flying Swords & 24-Hour Daoist Alchemy Sundial */}
        {act === 3 && (
          <section
            key="act-3"
            className="tg-act-reveal my-auto flex w-full max-w-5xl flex-col items-center gap-5 py-4 text-center sm:gap-7"
          >
            <p
              className="tg-serif text-[12px] tracking-[0.36em] opacity-85 sm:text-[13px]"
              style={{ color: goldAccent }}
            >
              {lang === 'zh' ? '本命剑匣 · 子午丹炉' : 'FLYING BLADES · ALCHEMY SUNDIAL'}
            </p>

            <SwordArsenalSundial
              weapons={story.topWeapons}
              hourlyMatrix={showcase.hourlyMatrix}
              peakHour={insights.peakHour}
              activeDays={summary.activeDays}
              longestStreak={summary.longestStreak}
              isDay={isDay}
              lang={lang}
            />
          </section>
        )}

        {/* ACT 4 · 【浮笺】: Pure Unobstructed Real-Time WebGL Fluid Floating Xuan-Paper Stage */}
        {act === 4 && (
          <section
            key="act-4"
            className="tg-act-reveal my-auto flex min-h-0 w-full flex-1 flex-col items-center justify-center py-0"
          >
            <FluidPaperCanvas
              ref={fluidPaperRef}
              report={showcase}
              story={story}
              lang={lang}
              atmosphere={atmosphere}
              flipped={flipped}
              hideCost={hideCost}
              sourceBadge={sourceBadge}
              supplementNote={supplementNote}
              onToggleFlip={onToggleFlip}
            />
          </section>
        )}
      </main>

      {/* Bottom Whisper Cue (Acts 0-2 Chevron / Act 3 Unfurl / Act 4 Hand-Drawn Ink Dock) */}
      <footer className="relative z-30 flex shrink-0 items-center justify-center pt-1 pb-5 sm:pb-6">
        {act === 4 ? (
          cleanMode ? (
            <button
              type="button"
              onClick={() => setCleanMode(false)}
              className="tg-num px-3.5 py-1 text-[10.5px] tracking-[0.16em] opacity-35 transition-opacity hover:opacity-85 cursor-pointer"
              style={{ color: inkSecondary }}
            >
              {lang === 'zh' ? '按 H / Esc 退出纯净录屏' : 'Press H / Esc to exit clean mode'}
            </button>
          ) : (
            <FloatingStageDock
              lang={lang}
              atmosphere={atmosphere}
              onToggleAtmosphere={onToggleAtmosphere}
              flipped={flipped}
              onToggleFlip={onToggleFlip}
              hideCost={hideCost}
              onToggleHideCost={onToggleHideCost}
              supplementCount={supplementInfo.activeCount}
              onOpenSupplement={onOpenSupplement}
              onDownloadFloatingHtml={onDownloadFloatingHtml}
              onExportStudioPng={handleExportStudioPng}
              exportingPng={exportingPng}
              onToggleCleanMode={() => setCleanMode(true)}
              onOpenShareStudio={onOpenShareStudio}
            />
          )
        ) : act === 3 ? (
          <button
            type="button"
            onClick={() => goAct(4)}
            className="tg-stationery-trigger focus:outline-none"
            style={{ color: inkPrimary }}
          >
            <span
              className="tg-stationery-stem"
              style={{ backgroundColor: goldAccent, opacity: 0.72 }}
              aria-hidden="true"
            />
            <span className="tg-serif text-[13.5px] font-medium tracking-[0.28em]">
              {lang === 'zh' ? '展开灵契' : 'Unfurl Scroll'}
            </span>
            <span
              className="tg-stationery-stem"
              style={{ backgroundColor: goldAccent, opacity: 0.72 }}
              aria-hidden="true"
            />
            <span
              className="tg-stationery-underline"
              style={{ backgroundColor: goldAccent }}
              aria-hidden="true"
            />
          </button>
        ) : (
          <InkDownChevron
            color={act === 2 ? jadeAccent : goldAccent}
            onClick={() => goAct(act + 1)}
            label={
              lang === 'zh'
                ? `前往${actLabels[act + 1]}`
                : `Next: ${actLabels[act + 1]}`
            }
          />
        )}
      </footer>
    </div>
  );
}
