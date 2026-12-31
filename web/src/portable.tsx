/** Local, self-contained Song-scroll snapshot viewer. No server, persistence, imports or live scans. */
import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AlertCircle, ArrowUpRight, ChevronDown, Moon, Sun } from 'lucide-react';
import { getToolLabel } from '@shared/core/pricing';
import type { ProfileReference, TokenReport } from '@shared/types/report';
import { Summary } from './components/overview/Summary';
import { Activity } from './components/overview/ActivityPanel';
import { Composition, Hours, Rankings } from './components/overview/Details';
import { SourceDialog } from './components/overview/SourceDialog';
import { exportDaily } from './components/overview/Navigation';
import { Moments } from './components/moments/Studio';
import type { ArtOptions } from './components/moments/catalog';
import { SmallStats, SourceLine } from './components/overview/LocalDetail';
import './index.css';
import './components/overview/overview.css';

// Default to Warm Ivory Xuan Paper (#F4EFE5), overriding any dark class emitted on <html>.
const initialLight =
  typeof window === 'undefined'
    ? true
    : new URLSearchParams(window.location.search).get('theme') !== 'dark';

if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', !initialLight);
  document.documentElement.dataset.theme = initialLight ? 'light' : 'dark';
}

const { reports, reference }: { reports: TokenReport[]; reference?: ProfileReference } = JSON.parse(
  document.getElementById('report-data')!.textContent!,
);
const name = (r: TokenReport) => (r.meta.selectedTool ? getToolLabel(r.meta.selectedTool) : '全部工具');
const anchor = reports.find((r) => r.meta.selectedTool === 'codex' && r.meta.range === 'all');

function formatColophonDate(iso: string) {
  return iso ? iso.replaceAll('-', '.') : '';
}

function SnapshotViewer() {
  const [selection, select] = useState(0);
  const [view, setView] = useState<'dashboard' | 'moments'>('dashboard');
  const [light, setLight] = useState(initialLight);
  const [source, setSource] = useState(false);
  const [hideCost, setHideCost] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', !light);
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
  }, [light]);

  const report = reports[selection];
  const detail = report.localDetail ?? report;
  const activeReference = !report.meta.selectedTool || report.meta.selectedTool === 'codex' ? reference : undefined;
  const { meta } = report;
  const art: ArtOptions = useMemo(
    () => ({ report, lang: 'zh', light, hideCost, privacy: true }),
    [report, light, hideCost],
  );
  const props = { report, lang: 'zh' as const, light, hideCost, art };
  const detailProps = { report: detail, lang: 'zh' as const, light, hideCost, art };
  const year = meta.endDate?.slice(0, 4) || '2026';
  const colophonRange = `${formatColophonDate(meta.startDate)} — ${formatColophonDate(meta.endDate)}`;

  return (
    <div className="tg-app">
      <div className="tg-scroll-frame">
        <div className="tg-scroll-inner">
          <header className="tg-top">
            <div className="tg-nav">
              <button className="tg-brand" onClick={() => setView('dashboard')}>
                <span className="tg-brand-title">赛博修仙</span>
                <span className="tg-brand-year">{year}</span>
              </button>

              <nav className="tg-nav-links" aria-label="主导航">
                <button aria-current={view === 'dashboard' ? 'page' : undefined} onClick={() => setView('dashboard')}>
                  用量总览
                </button>
                <span className="tg-nav-sep" aria-hidden="true">/</span>
                <button
                  aria-current={view === 'moments' ? 'page' : undefined}
                  disabled={!report.summary.totalTokens}
                  onClick={() => setView('moments')}
                >
                  朋友圈六景
                </button>
              </nav>

              <div className="tg-actions">
                {view === 'dashboard' && reports.length > 1 && (
                  <label className="tg-inline-select" title="筛选工具">
                    <span>{name(report)}</span>
                    <ChevronDown size={12} />
                    <select
                      aria-label="选择工具"
                      value={selection}
                      onChange={(e) => select(Number(e.target.value))}
                    >
                      {reports.map((r, i) => (
                        <option key={i} value={i}>
                          {name(r)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <button
                  className="tg-icon"
                  aria-label={light ? '切换松烟夜色' : '切换宣纸白昼'}
                  title={light ? '切换松烟夜色' : '切换宣纸白昼'}
                  onClick={() => setLight((v) => !v)}
                >
                  {light ? <Moon size={15} /> : <Sun size={15} />}
                </button>

                <button
                  className="tg-primary"
                  aria-label="导出每日明细 CSV"
                  title="导出每日明细 CSV"
                  onClick={() => exportDaily(report, hideCost)}
                >
                  <span>导出</span>
                </button>
              </div>
            </div>
            <div className="tg-double-rule" aria-hidden="true" />
          </header>

          <main className="tg-max tg-main">
            {view === 'moments' ? (
              <Moments
                options={art}
                close={() => setView('dashboard')}
                onToggleHideCost={() => setHideCost((v) => !v)}
              />
            ) : (
              <>
                {!meta.account && meta.accountUnavailable && (
                  <button type="button" className="tg-notice-banner" onClick={() => setSource(true)}>
                    <span>
                      <AlertCircle size={15} />
                      生成时没连上 Codex 官方账号，以下数字全部来自本机日志。
                    </span>
                    <strong>
                      为什么
                      <ArrowUpRight size={14} />
                    </strong>
                  </button>
                )}
                <Summary {...props} compare={!!activeReference} onDetails={() => setSource(true)} />
                <Activity key={selection} {...props} />
                {meta.account ? (
                  <SourceLine report={report} lang="zh" art={art} />
                ) : (
                  <div className="tg-double-rule" aria-hidden="true" />
                )}
                <div className="tg-lower">
                  <Rankings key={selection} {...detailProps} />
                  <Composition {...detailProps} onToggle={() => setHideCost((v) => !v)} />
                </div>
                <SmallStats detail={detail} lang="zh" art={art} />
                {detail.dailySeries.length > 1 && <Hours key={'hours-' + selection} {...detailProps} />}
                <footer className="tg-bottom">
                  <div className="tg-bottom-left">
                    <span className="tg-colophon-dates">{colophonRange}</span>
                    <button type="button" className="tg-bottom-source-btn" onClick={() => setSource(true)}>
                      数据来源
                      <ArrowUpRight size={13} />
                    </button>
                  </div>
                  <span className="tg-colophon-repo">github.com/lida408/tokenglass</span>
                </footer>
              </>
            )}
          </main>
        </div>
      </div>

      {source && (
        <SourceDialog
          report={report}
          lang="zh"
          calendar={meta.calendar ?? 'local'}
          art={art}
          reference={anchor ? activeReference : undefined}
          frozen={
            anchor
              ? { local: (anchor.localDetail ?? anchor).summary, timeZone: anchor.meta.timeZone || 'UTC' }
              : undefined
          }
          close={() => setSource(false)}
        />
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<SnapshotViewer />);
