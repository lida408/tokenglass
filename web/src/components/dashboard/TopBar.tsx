import { useEffect, useRef, useState } from 'react';
import {
  Database,
  Download,
  EyeOff,
  FileJson,
  LayoutGrid,
  Moon,
  PlusCircle,
  RefreshCw,
  Shield,
  Sparkles,
  Sun,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type { ReportMode, TokenReport } from '@shared/types/report';
import type { DashboardRange } from '../../hooks/useTokenReport';
import type { Theme } from '../../hooks/useTheme';
import { interpolate, type Lang, type Translations } from '../../i18n/translations';

export type ActiveView = 'story' | 'dashboard' | 'share';

interface TopBarProps {
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  report: TokenReport;
  mode: ReportMode;
  onChangeMode: (mode: ReportMode) => void;
  range: DashboardRange;
  onChangeRange: (range: DashboardRange) => void;
  privacyMode: boolean;
  onTogglePrivacy: () => void;
  theme: Theme;
  onToggleTheme: () => void;
  lang: Lang;
  onToggleLang: () => void;
  apiAvailable: boolean;
  isSnapshot: boolean;
  loading: boolean;
  supplementCount: number;
  onOpenSupplement: () => void;
  onRefresh: () => void;
  onImportJson: (text: string) => Promise<{ ok: boolean }>;
  onClearSnapshot: () => void;
  onExportJson: () => void;
  onNotify: (msg: string, tone?: 'emerald' | 'error') => void;
  t: Translations;
}

const RANGES: DashboardRange[] = ['7d', '30d', '90d', 'year', 'all'];

export function TopBar({
  activeView,
  onChangeView,
  report,
  mode,
  onChangeMode,
  range,
  onChangeRange,
  privacyMode,
  onTogglePrivacy,
  theme,
  onToggleTheme,
  lang,
  onToggleLang,
  apiAvailable,
  isSnapshot,
  loading,
  supplementCount,
  onOpenSupplement,
  onRefresh,
  onImportJson,
  onClearSnapshot,
  onExportJson,
  onNotify,
  t,
}: TopBarProps) {
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const desktopMenuRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const detectedToolsCount = report.meta.scannedTools.filter((s) => s.found).length;

  useEffect(() => {
    if (!snapshotOpen) return;
    const handleClick = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = desktopMenuRef.current?.contains(target);
      const inMobile = mobileMenuRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setSnapshotOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClick);
    return () => window.removeEventListener('mousedown', handleClick);
  }, [snapshotOpen]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = await onImportJson(text);
      if (result.ok) {
        onNotify(t.nav.importSuccess, 'emerald');
      } else {
        onNotify(t.nav.importError, 'error');
      }
    } catch {
      onNotify(t.nav.importError, 'error');
    }
    setSnapshotOpen(false);
  };

  const handleExport = () => {
    onExportJson();
    onNotify(t.nav.exportSuccess, 'emerald');
    setSnapshotOpen(false);
  };

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-xl transition-colors"
      style={{
        backgroundColor:
          theme === 'dark' ? 'rgba(9, 9, 11, 0.82)' : 'rgba(246, 244, 238, 0.86)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8">
        {/* Primary Row */}
        <div className="flex h-15 items-center justify-between gap-2 sm:gap-3">
          {/* Left: Brand + Primary View Tabs */}
          <div className="flex shrink-0 items-center gap-3 lg:gap-5">
            <button
              type="button"
              onClick={() => onChangeView('story')}
              className="group flex shrink-0 items-center gap-2 sm:gap-2.5 text-left focus:outline-none cursor-pointer"
            >
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-transform duration-200 group-hover:scale-105"
                style={{
                  backgroundColor: theme === 'dark' ? '#111318' : '#111113',
                  borderColor: 'rgba(16, 185, 129, 0.35)',
                  boxShadow: '0 0 18px -6px rgba(16, 185, 129, 0.55)',
                }}
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none">
                  <path
                    d="M12 2.5L20.5 7.5V16.5L12 21.5L3.5 16.5V7.5L12 2.5Z"
                    stroke="#10B981"
                    strokeWidth="1.75"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M12 2.5V12M12 12L20.5 7.5M12 12L3.5 7.5M12 12V21.5"
                    stroke="#6EE7B7"
                    strokeWidth="1.25"
                    strokeOpacity="0.8"
                  />
                  <circle cx="12" cy="12" r="2" fill="#34D399" />
                </svg>
              </span>
              <div className="flex shrink-0 flex-col leading-none">
                <span className="tg-display whitespace-nowrap text-[15px] font-bold tracking-tight text-[var(--text-primary)]">
                  {t.brand.name}
                </span>
                <span className="hidden whitespace-nowrap font-mono text-[10px] tracking-wider text-[var(--text-muted)] sm:block">
                  {t.brand.subtitleTag}
                </span>
              </div>
            </button>

            {/* Primary View Tabs (Desktop) */}
            <nav
              aria-label="Primary view"
              className="hidden items-center rounded-lg border p-0.5 md:flex"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <button
                type="button"
                onClick={() => onChangeView('story')}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  activeView === 'story'
                    ? 'bg-[var(--bg-surface)] text-emerald-500 shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Wand2 className="h-3.5 w-3.5 shrink-0" />
                <span>{t.nav.story}</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeView('share')}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                  activeView === 'share'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>{t.nav.shareStudio}</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeView('dashboard')}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                  activeView === 'dashboard'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                <span>{t.nav.overview}</span>
              </button>
            </nav>
          </div>

          {/* Center: Mode & Range Controls (Extra-Wide Desktop >= 1536px) */}
          <div className="hidden items-center gap-2 2xl:flex">
            {/* Local / Demo Switcher */}
            {isSnapshot ? (
              <div
                className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--accent-amber-soft)',
                  borderColor: 'rgba(245, 158, 11, 0.35)',
                  color: 'var(--accent-amber)',
                }}
              >
                <FileJson className="h-3.5 w-3.5" />
                <span>{t.nav.snapshot}</span>
                <button
                  type="button"
                  onClick={onClearSnapshot}
                  className="ml-1 rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
                  title={t.nav.exitSnapshot}
                  aria-label={t.nav.exitSnapshot}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div
                className="flex items-center rounded-lg border p-0.5"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <button
                  type="button"
                  onClick={() => onChangeMode('local')}
                  title={!apiAvailable ? t.nav.staticDemoHint : undefined}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                    mode === 'local'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  } ${!apiAvailable ? 'opacity-55' : ''}`}
                >
                  <Database className="h-3 w-3 shrink-0" />
                  <span>{t.nav.local}</span>
                  {mode === 'local' && detectedToolsCount > 0 && (
                    <span className="whitespace-nowrap rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-500">
                      {interpolate(t.nav.toolsCount, { n: detectedToolsCount })}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMode('demo')}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                    mode === 'demo'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      mode === 'demo' ? 'bg-emerald-500' : 'bg-zinc-500'
                    }`}
                  />
                  <span>{t.nav.demo}</span>
                  {mode === 'demo' && detectedToolsCount > 0 && (
                    <span className="whitespace-nowrap rounded bg-zinc-500/15 px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                      {interpolate(t.nav.toolsCount, { n: detectedToolsCount })}
                    </span>
                  )}
                </button>
              </div>
            )}

            {/* Range Pills */}
            <div
              className="flex items-center rounded-lg border p-0.5"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
              }}
              role="group"
              aria-label="Time range"
            >
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onChangeRange(r)}
                  className={`tg-num rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all ${
                    range === r && !isSnapshot
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.ranges[r]}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Utilities & Primary Glowing Share CTA */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Refresh button when connected to local API */}
            {apiAvailable && !isSnapshot && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                title={t.nav.refresh}
                aria-label={t.nav.refresh}
                className="hidden h-8 w-8 items-center justify-center rounded-lg border text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:flex"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}

            {/* Year-End Supplement Trigger */}
            <button
              type="button"
              onClick={onOpenSupplement}
              title={t.nav.supplement}
              className="relative flex h-8 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-semibold transition-all cursor-pointer"
              style={{
                backgroundColor:
                  supplementCount > 0 ? 'var(--accent-amber-soft)' : 'var(--bg-surface)',
                borderColor:
                  supplementCount > 0 ? 'rgba(245, 158, 11, 0.45)' : 'var(--border-hairline)',
                color: supplementCount > 0 ? 'var(--accent-amber)' : 'var(--text-secondary)',
              }}
            >
              <PlusCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden 2xl:inline whitespace-nowrap">{t.nav.supplement}</span>
              {supplementCount > 0 && (
                <span className="tg-num rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-zinc-950">
                  {supplementCount}
                </span>
              )}
            </button>

            {/* Privacy Mask Toggle */}
            <button
              type="button"
              onClick={onTogglePrivacy}
              title={t.nav.privacyTooltip}
              aria-pressed={privacyMode}
              className="flex h-8 w-8 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-all sm:w-auto sm:px-2.5"
              style={{
                backgroundColor: privacyMode
                  ? 'var(--accent-emerald-soft)'
                  : 'var(--bg-surface)',
                borderColor: privacyMode
                  ? 'rgba(16, 185, 129, 0.45)'
                  : 'var(--border-hairline)',
                color: privacyMode ? 'var(--accent-emerald)' : 'var(--text-secondary)',
              }}
            >
              {privacyMode ? <EyeOff className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">
                {privacyMode ? t.nav.privacyOn : t.nav.privacyOff}
              </span>
            </button>

            {/* Snapshot Import / Export Menu (sm+ in primary row; moved to secondary row on <sm for 390px breathing room) */}
            <div className="relative hidden sm:block" ref={desktopMenuRef}>
              <button
                type="button"
                onClick={() => setSnapshotOpen((v) => !v)}
                aria-expanded={snapshotOpen}
                title={t.nav.snapshotMenu}
                className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <FileJson className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden 2xl:inline">{t.nav.snapshotMenu}</span>
              </button>

              {snapshotOpen && (
                <div
                  className="absolute right-0 mt-2 z-50 w-56 rounded-xl border p-1.5 shadow-xl"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
                  >
                    <Upload className="h-3.5 w-3.5 text-emerald-500" />
                    <span>{t.nav.importJson}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExport}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
                  >
                    <Download className="h-3.5 w-3.5 text-amber-500" />
                    <span>{t.nav.exportJson}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === 'dark' ? t.nav.themeDark : t.nav.themeLight}
              aria-label={theme === 'dark' ? t.nav.themeDark : t.nav.themeLight}
              className="flex h-8 w-8 items-center justify-center rounded-lg border text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            {/* Lang Toggle */}
            <button
              type="button"
              onClick={onToggleLang}
              className="tg-num flex h-8 items-center justify-center rounded-lg border px-2 text-[11px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
              aria-label="Toggle language"
            >
              {lang === 'en' ? '中文' : 'EN'}
            </button>

            {/* Glowing Primary Share CTA */}
            <button
              type="button"
              onClick={() => onChangeView('share')}
              className="tg-cta-glow flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 sm:px-3 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">{t.nav.createShareCardShort}</span>
              <span className="hidden sm:inline">{t.nav.createShareCard}</span>
            </button>
          </div>
        </div>

        {/* Secondary Control Row for Laptop, Tablet & Mobile (< 2xl) */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t py-2 2xl:hidden"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {/* Mobile View Switcher + Mode Switcher */}
          <div className="flex items-center gap-2">
            <div
              className="flex items-center rounded-lg border p-0.5 md:hidden"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <button
                type="button"
                onClick={() => onChangeView('story')}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                  activeView === 'story'
                    ? 'bg-[var(--bg-surface)] text-emerald-500 shadow-xs'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {t.nav.story}
              </button>
              <button
                type="button"
                onClick={() => onChangeView('share')}
                className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                  activeView === 'share'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {t.nav.shareStudio}
              </button>
              <button
                type="button"
                onClick={() => onChangeView('dashboard')}
                className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                  activeView === 'dashboard'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {t.nav.overview}
              </button>
            </div>

            {isSnapshot ? (
              <div
                className="flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--accent-amber-soft)',
                  borderColor: 'rgba(245, 158, 11, 0.35)',
                  color: 'var(--accent-amber)',
                }}
              >
                <span>{t.nav.snapshot}</span>
                <button
                  type="button"
                  onClick={onClearSnapshot}
                  aria-label={t.nav.exitSnapshot}
                  className="rounded p-0.5"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div
                className="flex items-center rounded-lg border p-0.5"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <button
                  type="button"
                  onClick={() => onChangeMode('local')}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                    mode === 'local'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)]'
                  } ${!apiAvailable ? 'opacity-55' : ''}`}
                >
                  {t.nav.local}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMode('demo')}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                    mode === 'demo'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {t.nav.demo}
                </button>
              </div>
            )}
          </div>

          {/* Range Pills + Mobile Snapshot Menu */}
          <div className="flex items-center gap-1.5">
            <div
              className="flex items-center rounded-lg border p-0.5"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onChangeRange(r)}
                  className={`tg-num rounded-md px-2 py-1 text-[11px] font-semibold ${
                    range === r && !isSnapshot
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {t.ranges[r]}
                </button>
              ))}
            </div>

            <div className="relative sm:hidden" ref={mobileMenuRef}>
              <button
                type="button"
                onClick={() => setSnapshotOpen((v) => !v)}
                aria-expanded={snapshotOpen}
                title={t.nav.snapshotMenu}
                aria-label={t.nav.snapshotMenu}
                className="flex h-7 w-7 items-center justify-center rounded-lg border text-[var(--text-secondary)]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <FileJson className="h-3.5 w-3.5" />
              </button>

              {snapshotOpen && (
                <div
                  className="absolute right-0 mt-2 z-50 w-52 rounded-xl border p-1.5 shadow-xl"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
                  >
                    <Upload className="h-3.5 w-3.5 text-emerald-500" />
                    <span>{t.nav.importJson}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExport}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
                  >
                    <Download className="h-3.5 w-3.5 text-amber-500" />
                    <span>{t.nav.exportJson}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
