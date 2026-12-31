import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, AlertCircle, LoaderCircle, Database, Info } from 'lucide-react';
import './components/overview/overview.css';
import {
  applyManualSupplements,
  type ManualSupplementItem,
} from '@shared/core/storytelling';

import { downloadTextFile } from './components/share/utils';
import { Navigation, Filters, type View as ActiveView, type NavProps } from './components/overview/Navigation';
import { SourceDialog } from './components/overview/SourceDialog';
import { Summary } from './components/overview/Summary';
import { Activity } from './components/overview/ActivityPanel';
import { Composition, Hours, Rankings } from './components/overview/Details';
import { SmallStats, SourceLine } from './components/overview/LocalDetail';
import { Moments } from './components/moments/Studio';
import type { ArtOptions } from './components/moments/catalog';
import type { RealmAtmosphere } from './components/story/SongAtmosphereGL';
import { SupplementDrawer } from './components/story/SupplementDrawer';

import { useTheme } from './hooks/useTheme';
import { useTokenReport } from './hooks/useTokenReport';
import { useI18n } from './i18n/useI18n';
import { formatTokensCompact, mergeDetailForShowcase } from './utils/format';

const WrappedTheater = lazy(() =>
  import('./components/story/WrappedTheater').then((m) => ({ default: m.WrappedTheater })),
);
const ShareStudio = lazy(() =>
  import('./components/share/ShareStudio').then((m) => ({ default: m.ShareStudio })),
);

interface ToastState {
  message: string;
  tone: 'emerald' | 'error';
}

const SUPPLEMENTS_STORAGE_KEY = 'tokenglass-year-end-supplements-v2';

function loadSavedSupplements(): ManualSupplementItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SUPPLEMENTS_STORAGE_KEY);
    const parsed = JSON.parse(raw ?? localStorage.getItem('tokenglass-year-end-supplements-v1') ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && Number.isSafeInteger(s.tokens))
      .map((s) => ({ ...s, enabled: !!raw && !!s.enabled }));
  } catch {
    return [];
  }
}

function getInitialView(): ActiveView {
  if (typeof window === 'undefined') return 'dashboard';
  const params = new URLSearchParams(window.location.search);
  const v = params.get('view');
  if (v === 'share') return 'share';
  if (v === 'moments') return 'moments';
  if (v === 'story') return 'story';
  return 'dashboard';
}

function getInitialAtmosphere(): RealmAtmosphere {
  if (typeof window === 'undefined') return 'day';
  const raw = new URLSearchParams(window.location.search).get('realm');
  if (raw === 'night') return 'night';
  return 'day';
}

function formatColophonDate(iso: string) {
  return iso ? iso.replaceAll('-', '.') : '';
}

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLang } = useI18n();
  const [sourceOpen, setSourceOpen] = useState(false);
  const controller = useTokenReport();
  const {
    report: baseReport,
    mode,
    range,
    privacyMode,
    loading,
    apiAvailable,
    isSnapshot,
    setMode,
    togglePrivacy,
    refresh,
    exportSnapshotJson,
  } = controller;

  const [activeView, setActiveView] = useState<ActiveView>(getInitialView);
  const [atmosphere, setAtmosphere] = useState<RealmAtmosphere>(getInitialAtmosphere);
  const [flipped, setFlipped] = useState<boolean>(false);
  const [supplements, setSupplements] = useState<ManualSupplementItem[]>(loadSavedSupplements);
  const [supplementDrawerOpen, setSupplementDrawerOpen] = useState(false);
  const [hideCost, setHideCost] = useState<boolean>(false);
  const [shareHandle, setShareHandle] = useState<string>('');
  const [toast, setToast] = useState<ToastState | null>(null);

  const handleUpdateSupplements = useCallback((next: ManualSupplementItem[]) => {
    setSupplements(next);
    try {
      localStorage.setItem(SUPPLEMENTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }, []);

  const supplementsEligible = mode === 'local' && !isSnapshot && (range === 'year' || range === 'all');

  const { report, addedTokens, activeCount } = useMemo(() => {
    if (!supplementsEligible) {
      return { report: baseReport, addedTokens: 0, addedCostUsd: 0, activeCount: 0 };
    }
    const eligible = supplements.filter((item) => {
      if (controller.tool !== 'all' && controller.tool !== item.tool) return false;
      if (baseReport.meta.account && item.tool === 'codex') return false;
      return true;
    });
    const applied = applyManualSupplements(baseReport, eligible);
    if (applied.activeCount > 0 && baseReport.localDetail) {
      const localApplied = applyManualSupplements(baseReport.localDetail, eligible);
      return {
        ...applied,
        report: { ...applied.report, localDetail: localApplied.report },
      };
    }
    return applied;
  }, [baseReport, supplements, supplementsEligible, controller.tool]);

  const supplementNote = useMemo(() => {
    if (activeCount <= 0 || addedTokens <= 0) return undefined;
    return lang === 'zh'
      ? `自动统计 ${formatTokensCompact(baseReport.summary.totalTokens, 'zh')}，另有你手动补录的 ${formatTokensCompact(addedTokens, 'zh')}（${activeCount} 项）`
      : `${formatTokensCompact(baseReport.summary.totalTokens, 'en')} counted automatically, plus ${formatTokensCompact(addedTokens, 'en')} you added by hand (${activeCount})`;
  }, [activeCount, addedTokens, baseReport.summary.totalTokens, lang]);

  const notify = useCallback((message: string, tone: 'emerald' | 'error' = 'emerald') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleChangeView = useCallback((next: ActiveView) => {
    const url = new URL(window.location.href);
    url.searchParams.set('view', next);
    window.history.replaceState(null, '', url);
    setActiveView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleExportEffectiveJson = useCallback(() => {
    exportSnapshotJson(report);
  }, [exportSnapshotJson, report]);

  const handleDownloadFloatingHtml = useCallback(async () => {
    const { generateFloatingHtmlCard } = await import('@shared/cli/floating-card-html');
    const sourceLabel = isSnapshot
      ? report.meta.account
        ? lang === 'zh'
          ? '导入快照 · 含官方'
          : 'SNAPSHOT · ACCOUNT'
        : lang === 'zh'
          ? '导入快照'
          : 'IMPORTED SNAPSHOT'
      : mode === 'demo'
        ? lang === 'zh'
          ? '演示样例 · 未扫描此设备'
          : 'DEMO SAMPLE · NOT SCANNED'
        : report.meta.account
          ? report.meta.account.cached
            ? lang === 'zh'
              ? '账号快照 + 本机明细'
              : 'SAVED ACCOUNT + LOCAL'
            : report.meta.selectedTool === 'codex'
              ? lang === 'zh'
                ? 'Codex 官方 · 本机明细'
                : 'CODEX ACCOUNT · LOCAL'
              : lang === 'zh'
                ? '官方 + 本机实扫'
                : 'ACCOUNT + LOCAL'
          : activeCount > 0
            ? lang === 'zh'
              ? '本机实扫 + 补录'
              : 'LOCAL + SUPPLEMENTED'
            : lang === 'zh'
              ? '本机离线 · 0外联'
              : '100% OFFLINE';

    const html = generateFloatingHtmlCard(mergeDetailForShowcase(report), {
      lang,
      handle: shareHandle.trim() || undefined,
      privacy: privacyMode,
      hideCost,
      supplementNote,
      initialForm: 'talisman',
      initialBillTone: atmosphere === 'day' ? 'bone' : 'obsidian',
      sourceLabel,
    });
    const filename = `tokenglass-fluid-scroll-${atmosphere}-${report.meta.endDate}.html`;
    downloadTextFile(html, filename, 'text/html;charset=utf-8');
    notify(
      lang === 'zh'
        ? '动态信笺已存好。双击即可打开，断网也能看。'
        : 'Your animated letter is saved. It opens offline in any browser.',
      'emerald',
    );
  }, [
    report,
    lang,
    shareHandle,
    privacyMode,
    hideCost,
    supplementNote,
    atmosphere,
    isSnapshot,
    mode,
    activeCount,
    notify,
  ]);

  const isEmpty = report.summary.totalTokens <= 0;
  const showFullScreenTheater = activeView === 'story' && !isEmpty && !loading && !controller.failed;
  const zh = lang === 'zh';
  const reference = controller.tool === 'all' || controller.tool === 'codex' ? controller.reference : undefined;
  const detail = report.localDetail ?? report;
  const light = theme === 'light';
  const toastOnPaper = showFullScreenTheater ? atmosphere === 'day' : light;
  const art: ArtOptions = useMemo(
    () => ({ report, lang, light, hideCost, privacy: privacyMode }),
    [report, lang, light, hideCost, privacyMode],
  );
  const viewProps = { report, lang, light, hideCost };
  const detailProps = { report: detail, lang, light, hideCost, art };
  const nav: NavProps = {
    ...viewProps,
    active: activeView,
    controller,
    notify,
    onLanguage: toggleLang,
    onTheme: toggleTheme,
    onSource: () => setSourceOpen(true),
    onView: handleChangeView,
    onExport: handleExportEffectiveJson,
    onSupplement: () => setSupplementDrawerOpen(true),
  };

  const colophonRange = `${formatColophonDate(report.meta.startDate)} — ${formatColophonDate(report.meta.endDate)}`;

  return (
    <div
      className={
        showFullScreenTheater
          ? 'relative min-h-[100dvh]'
          : 'relative flex min-h-screen flex-col'
      }
    >
      {showFullScreenTheater ? (
        <Suspense fallback={<LoaderCircle className="tg-spin" />}>
          <WrappedTheater
            report={report}
            mode={mode}
            apiAvailable={apiAvailable}
            isSnapshot={isSnapshot}
            lang={lang}
            atmosphere={atmosphere}
            onToggleAtmosphere={() => setAtmosphere((prev) => (prev === 'day' ? 'night' : 'day'))}
            flipped={flipped}
            onToggleFlip={() => setFlipped((v) => !v)}
            hideCost={hideCost}
            onToggleHideCost={() => setHideCost((v) => !v)}
            supplementInfo={{ activeCount, addedTokens }}
            supplementNote={supplementNote}
            drawerOpen={supplementDrawerOpen}
            onChangeMode={setMode}
            onToggleLang={toggleLang}
            onOpenSupplement={() => setSupplementDrawerOpen(true)}
            onDownloadFloatingHtml={handleDownloadFloatingHtml}
            onOpenShareStudio={() => handleChangeView('share')}
            onOpenProMetrics={() => handleChangeView('dashboard')}
            onNotify={notify}
          />
        </Suspense>
      ) : (
        <div className="tg-app">
          <div className="tg-scroll-frame">
            <div className="tg-scroll-inner">
              <Navigation {...nav} hideCost={hideCost} />
              <main className="tg-max tg-main">
                {activeView === 'dashboard' && <Filters {...nav} art={art} />}
                {loading ? (
                  <div className="tg-message tg-panel" role="status">
                    <LoaderCircle size={26} className="tg-spin" />
                    <h2>{zh ? '正在翻阅你的记录' : 'Leafing through your logs'}</h2>
                    <p>
                      {zh
                        ? '逐页清点本机日志。存档较多时，第一次可能要几分钟，之后会快很多。'
                        : 'Counting local logs page by page. A large archive can take a few minutes the first time, and far less after that.'}
                    </p>
                  </div>
                ) : controller.failed ? (
                  <div className="tg-message tg-panel" role="alert">
                    <AlertCircle size={28} />
                    <h2>{zh ? '暂时没读到本机记录' : 'Your local report is out of reach'}</h2>
                    <p>
                      {zh
                        ? '多半是 TokenGlass 的本地服务没有运行。启动后再连一次，或打开之前保存的快照。'
                        : 'The local TokenGlass server is probably not running. Start it and reconnect, or open a snapshot you saved earlier.'}
                    </p>
                    <div>
                      <button className="tg-primary" onClick={refresh}>
                        {zh ? '重新连接' : 'Reconnect'}
                      </button>
                      <button className="tg-field" onClick={() => setMode('demo')}>
                        {zh ? '先看演示数据' : 'Browse sample data'}
                      </button>
                    </div>
                  </div>
                ) : activeView === 'moments' && !isEmpty ? (
                  <Moments
                    options={art}
                    close={() => handleChangeView('dashboard')}
                    onToggleHideCost={() => setHideCost((v) => !v)}
                    onTogglePrivacy={togglePrivacy}
                  />
                ) : activeView === 'share' && !isEmpty ? (
                  <Suspense fallback={<LoaderCircle className="tg-spin" />}>
                    <ShareStudio
                      report={report}
                      lang={lang}
                      theme={theme}
                      privacyMode={privacyMode}
                      onTogglePrivacy={togglePrivacy}
                      hideCost={hideCost}
                      onToggleHideCost={() => setHideCost((v) => !v)}
                      handle={shareHandle}
                      onChangeHandle={setShareHandle}
                      onClose={() => handleChangeView('dashboard')}
                      onDownloadFloatingHtml={handleDownloadFloatingHtml}
                    />
                  </Suspense>
                ) : (
                  <>
                    {!report.meta.account && report.meta.accountUnavailable && mode === 'local' && !isSnapshot && (
                      <button type="button" className="tg-notice-banner" onClick={nav.onSource}>
                        <span>
                          <AlertCircle size={15} />
                          {zh
                            ? '这次没连上 Codex 官方账号，以下数字全部来自本机日志。'
                            : 'The Codex account could not be reached this time. Everything below comes from local logs.'}
                        </span>
                        <strong>
                          {zh ? '为什么' : 'Why'}
                          <ArrowUpRight size={14} />
                        </strong>
                      </button>
                    )}
                    {supplementNote && (
                      <button className="tg-banner" onClick={() => setSupplementDrawerOpen(true)}>
                        <Info size={15} />
                        {supplementNote}
                      </button>
                    )}
                    {!supplementsEligible && !isSnapshot && mode === 'local' && supplements.some((s) => s.enabled) && (
                      <p className="tg-banner">
                        {zh
                          ? '手动补录没有具体日期，只在「近一年」和「全部时间」里计入。'
                          : 'Your manual additions carry no date, so they only count under Last year and All time.'}
                      </p>
                    )}
                    {isEmpty ? (
                      <div className="tg-message tg-panel">
                        <Database size={26} />
                        <h2>{zh ? '这一页还是空白' : 'This page is still blank'}</h2>
                        <p>
                          {zh
                            ? '所选的工具和时间里没有记录。换个范围，或看看扫描到了哪些来源。'
                            : 'Nothing was recorded for this tool and date range. Try another, or see which sources were scanned.'}
                        </p>
                        <div>
                          {!isSnapshot && range !== 'all' && (
                            <button className="tg-primary" onClick={() => controller.setRange('all')}>
                              {zh ? '看全部时间' : 'Show all time'}
                            </button>
                          )}
                          <button className="tg-field" onClick={nav.onSource}>
                            {zh ? '查看扫描来源' : 'See scanned sources'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <Summary {...viewProps} art={art} compare={!!reference} onDetails={nav.onSource} />
                        <Activity {...viewProps} art={art} />
                        {report.meta.account ? (
                          <SourceLine report={report} lang={lang} art={art} />
                        ) : (
                          <div className="tg-double-rule" aria-hidden="true" />
                        )}
                        <div className="tg-lower">
                          <Rankings {...detailProps} />
                          <Composition {...detailProps} onToggle={() => setHideCost((v) => !v)} />
                        </div>
                        <SmallStats detail={detail} lang={lang} art={art} />
                        {detail.dailySeries.length > 1 && <Hours {...detailProps} />}
                      </>
                    )}
                    <footer className="tg-bottom">
                      <div className="tg-bottom-left">
                        <span className="tg-colophon-dates">{colophonRange}</span>
                        <button type="button" className="tg-bottom-source-btn" onClick={nav.onSource}>
                          {zh ? '数据来源' : 'Data sources'}
                          <ArrowUpRight size={13} />
                        </button>
                      </div>
                      <a
                        className="tg-colophon-repo"
                        href="https://github.com/lida408/tokenglass"
                        target="_blank"
                        rel="noreferrer"
                      >
                        github.com/lida408/tokenglass
                      </a>
                    </footer>
                  </>
                )}
              </main>
            </div>
          </div>
          {sourceOpen && (
            <SourceDialog
              report={report}
              lang={lang}
              close={() => setSourceOpen(false)}
              reference={reference}
              calendar={controller.calendar}
              art={art}
            />
          )}
        </div>
      )}

      <SupplementDrawer
        open={supplementDrawerOpen}
        items={supplements}
        lang={lang}
        atmosphere={showFullScreenTheater ? atmosphere : theme === 'light' ? 'day' : 'night'}
        hasOfficialCodex={!!baseReport.meta.account}
        onClose={() => setSupplementDrawerOpen(false)}
        onChange={handleUpdateSupplements}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="tg-popover-rise fixed right-5 bottom-6 z-50 flex max-w-[calc(100vw-40px)] items-center gap-2.5 rounded-[3px] border px-4 py-2.5 text-[12.5px] leading-normal shadow-lg"
          style={{
            backgroundColor: toastOnPaper ? '#FAF7F0' : '#222624',
            borderColor: toast.tone === 'error' ? '#B63B2E' : toastOnPaper ? '#C2B6A3' : '#3F4642',
            color: toastOnPaper ? '#1E1D1B' : '#EFEAE0',
          }}
        >
          {toast.tone === 'emerald' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" color={toastOnPaper ? '#356154' : '#6DA696'} strokeWidth={1.6} />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" color={toastOnPaper ? '#B63B2E' : '#DF6F61'} strokeWidth={1.6} />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
