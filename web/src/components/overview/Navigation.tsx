import { useEffect, useRef, useState } from 'react';
import {
  Check, ChevronDown, Database, Download, Ellipsis, FileDown, Globe2, Grid3x3,
  HardDrive, MonitorCog, Moon, PanelTop, Plus, RefreshCw, ScanLine, Share2,
  ShieldCheck, ShieldOff, Sun, Upload,
} from 'lucide-react';
import type { TokenReport, TimeRange, ToolId } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import type { Calendar, ReportController, ToolSelection } from '../../hooks/useTokenReport';
import { getToolLabel } from '@shared/core/pricing';
import { SaveSquare } from '../moments/Studio';
import type { ArtOptions } from '../moments/catalog';
import { downloadTextFile } from '../share/utils';

export type View = 'story' | 'dashboard' | 'share' | 'moments';
export type NavProps = {
  controller: ReportController;
  lang: Lang;
  light: boolean;
  active: View;
  report: TokenReport;
  onTheme: () => void;
  onLanguage: () => void;
  onView: (v: View) => void;
  onSource: () => void;
  onSupplement: () => void;
  onExport: () => void;
  notify: (text: string, tone?: 'emerald' | 'error') => void;
};

const ranges: TimeRange[] = ['today', '7d', '30d', '90d', 'year', 'all'];
const calendars: Calendar[] = ['local', 'UTC', 'Asia/Shanghai'];

export function exportDaily(report: TokenReport, hideCost: boolean) {
  if (report.meta.account) {
    const detail = new Map(report.localDetail?.dailySeries.map((d) => [d.date, d]));
    const rows: (string | number)[][] = [
      [
        'date',
        'tokens',
        'local_tokens',
        'local_uncached_input',
        'local_cache_read',
        'local_cache_write',
        'local_output',
        'local_unclassified',
        'local_sessions',
        'local_requests',
        ...(hideCost ? [] : ['estimated_usd', 'estimated_savings_usd']),
      ],
      ...report.dailySeries.map((d) => {
        const l = detail.get(d.date);
        return [
          d.date,
          d.totalTokens,
          l?.totalTokens ?? '',
          l?.inputTokens ?? '',
          l?.cacheReadTokens ?? '',
          l?.cacheWriteTokens ?? '',
          l?.outputTokens ?? '',
          l?.unclassifiedTokens ?? '',
          l?.sessions ?? '',
          l?.requests ?? '',
          ...(hideCost ? [] : [l?.costUsd ?? '', l?.cacheSavedUsd ?? '']),
        ];
      }),
    ];
    for (const d of detail.values()) {
      if (d.date < report.meta.startDate || d.date > report.meta.endDate) {
        rows.push([
          d.date,
          '',
          d.totalTokens,
          d.inputTokens,
          d.cacheReadTokens,
          d.cacheWriteTokens,
          d.outputTokens,
          d.unclassifiedTokens ?? 0,
          d.sessions,
          d.requests,
          ...(hideCost ? [] : [d.costUsd, d.cacheSavedUsd]),
        ]);
      }
    }
    const head = rows.shift()!;
    rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    rows.unshift(head);
    if (report.summary.undatedTokens || report.localDetail?.summary.undatedTokens) {
      rows.push([
        'undated',
        report.summary.undatedTokens ?? 0,
        report.localDetail?.summary.undatedTokens ?? 0,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        ...(hideCost ? [] : ['', '']),
      ]);
    }
    const csv = rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    downloadTextFile(
      '\uFEFF' + csv,
      'tokenglass-account-' + (report.meta.selectedTool || 'all') + '-' + report.meta.endDate + '.csv',
      'text/csv;charset=utf-8',
    );
    return;
  }
  const rows: (string | number)[][] = [
    [
      'date',
      'tokens',
      'uncached_input',
      'cache_read',
      'cache_write',
      'output',
      'unclassified',
      'sessions',
      'requests',
      ...(hideCost ? [] : ['estimated_usd', 'estimated_savings_usd']),
    ],
    ...report.dailySeries.map((d) => [
      d.date,
      d.totalTokens,
      d.inputTokens,
      d.cacheReadTokens,
      d.cacheWriteTokens,
      d.outputTokens,
      d.unclassifiedTokens ?? 0,
      d.sessions,
      d.requests,
      ...(hideCost ? [] : [d.costUsd, d.cacheSavedUsd]),
    ]),
  ];
  if (report.summary.undatedTokens) {
    rows.push(['undated', report.summary.undatedTokens, '', '', '', '', '', '', '', ...(hideCost ? [] : ['', ''])]);
  }
  const csv = rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
  downloadTextFile(
    '\uFEFF' + csv,
    'tokenglass-' + report.meta.mode + '-' + (report.meta.selectedTool || 'all') + '-' + report.meta.endDate + '.csv',
    'text/csv;charset=utf-8',
  );
}

function RangeLabel(range: TimeRange, zh: boolean) {
  const labels = zh
    ? ['今天', '近 7 天', '近 30 天', '近 90 天', '近一年', '全部时间']
    : ['Today', '7d', '30d', '90d', '1y', 'All time'];
  return labels[ranges.indexOf(range)] ?? (zh ? '全部时间' : 'All time');
}

function ToolOptions(report: TokenReport, selected: ToolSelection) {
  const tools = new Set<ToolId>(report.meta.availableTools ?? report.byTool.map((t) => t.tool));
  for (const row of report.byTool) tools.add(row.tool);
  if (selected !== 'all') tools.add(selected);
  return [...tools].sort((a, b) => (a === 'codex' ? -1 : b === 'codex' ? 1 : a.localeCompare(b)));
}

export function Navigation(props: NavProps & { hideCost: boolean }) {
  const {
    controller: c,
    lang,
    light,
    active,
    report,
    onTheme,
    onLanguage,
    onView,
    onSource,
    onSupplement,
    onExport,
    notify,
  } = props;
  const zh = lang === 'zh';
  const [open, setOpen] = useState<'more' | 'export' | null>(null);
  const header = useRef<HTMLElement>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function close(e: PointerEvent) {
      if (!header.current?.contains(e.target as Node)) setOpen(null);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(null);
    }
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', escape);
    };
  }, []);

  const darkLabel = zh ? '切换松烟夜色' : 'Switch to dark ink';
  const lightLabel = zh ? '切换宣纸白昼' : 'Switch to Xuan paper';
  const masked = c.privacyMode;
  const lockViews = c.loading || c.failed || !report.summary.totalTokens;
  const item = (action: () => void) => () => {
    setOpen(null);
    action();
  };
  const menu = (key: NonNullable<typeof open>) => () => setOpen((o) => (o === key ? null : key));
  const year = report.meta.endDate?.slice(0, 4) || '2026';
  const tools = ToolOptions(report, c.tool);
  const showSelectors = active === 'dashboard' && !c.isSnapshot;

  return (
    <header className="tg-top" ref={header}>
      <div className="tg-nav">
        <button className="tg-brand" onClick={item(() => onView('dashboard'))}>
          <span className="tg-brand-title">{zh ? '赛博修仙' : 'TokenGlass'}</span>
          <span className="tg-brand-year">{year}</span>
        </button>

        <nav className="tg-nav-links" aria-label={zh ? '主导航' : 'Main'}>
          <button aria-current={active === 'dashboard' ? 'page' : undefined} onClick={item(() => onView('dashboard'))}>
            {zh ? '用量总览' : 'Overview'}
          </button>
          <span className="tg-nav-sep" aria-hidden="true">/</span>
          <button disabled={lockViews} onClick={item(() => onView('story'))}>
            {zh ? '年度回顾' : 'Year in review'}
          </button>
          <span className="tg-nav-sep" aria-hidden="true">/</span>
          <button
            aria-current={active === 'moments' ? 'page' : undefined}
            disabled={lockViews}
            onClick={item(() => onView('moments'))}
          >
            {zh ? '朋友圈六景' : 'Moments'}
          </button>
          <span className="tg-nav-sep" aria-hidden="true">/</span>
          <button
            aria-current={active === 'share' ? 'page' : undefined}
            disabled={lockViews}
            onClick={item(() => onView('share'))}
          >
            {zh ? '分享卡片' : 'Share cards'}
          </button>
        </nav>

        <div className="tg-actions">
          <input
            hidden
            type="file"
            ref={file}
            accept="application/json,.json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                if (f.size > 5 * 1024 * 1024 || !(await c.importSnapshotJson(await f.text())).ok) throw Error();
                onView('dashboard');
                notify(zh ? '快照已打开，现在看到的是当时的数字。' : 'Snapshot opened.');
              } catch {
                notify(
                  zh
                    ? '这个文件打不开。请选 5 MB 以内、由 TokenGlass 导出的快照。'
                    : 'Could not open file. Pick a TokenGlass snapshot under 5 MB.',
                  'error',
                );
              }
            }}
          />

          {showSelectors && (
            <div className="tg-nav-selectors">
              <label className="tg-inline-select" title={zh ? '筛选工具' : 'Filter tool'}>
                <span>{c.tool === 'all' ? (zh ? '全部工具' : 'All tools') : getToolLabel(c.tool)}</span>
                <ChevronDown size={12} />
                <select
                  aria-label={zh ? '选择工具' : 'Tool'}
                  value={c.tool}
                  onChange={(e) => c.setTool(e.target.value as ToolSelection)}
                >
                  <option value="all">{zh ? '全部工具' : 'All tools'}</option>
                  {tools.map((t) => (
                    <option key={t} value={t}>
                      {getToolLabel(t)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="tg-inline-select" title={zh ? '时间范围' : 'Time range'}>
                <span>{RangeLabel(c.range, zh)}</span>
                <ChevronDown size={12} />
                <select
                  aria-label={zh ? '时间范围' : 'Date range'}
                  value={c.range}
                  onChange={(e) => c.setRange(e.target.value as TimeRange)}
                >
                  {ranges.map((v, i) => (
                    <option key={v} value={v}>
                      {(zh
                        ? ['今天', '近 7 天', '近 30 天', '近 90 天', '近一年（365 天）', '全部时间']
                        : ['Today', 'Last 7 days', 'Last 30 days', 'Last 90 days', 'Last 365 days', 'All time'])[i]}
                    </option>
                  ))}
                </select>
              </label>

              {c.mode === 'local' && (
                <label className="tg-inline-select tg-zone" title={report.meta.timeZone}>
                  <span>
                    {c.calendar === 'local'
                      ? zh
                        ? '本机时区'
                        : 'Local'
                      : c.calendar === 'UTC'
                        ? 'UTC'
                        : zh
                          ? '北京时间'
                          : 'Beijing'}
                  </span>
                  <ChevronDown size={12} />
                  <select
                    aria-label={zh ? '时区' : 'Time zone'}
                    value={c.calendar}
                    onChange={(e) => c.setCalendar(e.target.value as Calendar)}
                  >
                    {calendars.map((v, i) => (
                      <option key={v} value={v}>
                        {(zh ? ['本机时区', 'UTC', '北京时间'] : ['Local', 'UTC', 'Beijing'])[i]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          {c.isSnapshot && active === 'dashboard' && (
            <button className="tg-inline-btn" onClick={c.clearSnapshot}>
              {zh ? '退出快照' : 'Close snapshot'}
            </button>
          )}

          <button
            className="tg-icon tg-theme"
            onClick={item(onTheme)}
            aria-label={light ? darkLabel : lightLabel}
            title={light ? darkLabel : lightLabel}
          >
            {light ? <Moon size={15} /> : <Sun size={15} />}
          </button>

          <button
            className="tg-icon tg-priv"
            onClick={item(c.togglePrivacy)}
            aria-pressed={masked}
            title={zh ? '隐私模式：隐去项目名' : 'Privacy mode: mask project names'}
            aria-label={zh ? '隐私模式：隐去项目名' : 'Privacy mode: mask project names'}
          >
            <ShieldCheck size={15} />
          </button>

          <div className="tg-nav-menu">
            <button
              className="tg-icon"
              onClick={menu('more')}
              aria-expanded={open === 'more'}
              aria-label={zh ? '更多设置' : 'Settings'}
              title={zh ? '更多设置与数据源' : 'Settings & data source'}
            >
              <Ellipsis size={15} />
            </button>
            {open === 'more' && (
              <div className="tg-popup">
                {c.isSnapshot && (
                  <button onClick={item(c.clearSnapshot)}>
                    <PanelTop />
                    {zh ? '退出快照' : 'Close snapshot'}
                  </button>
                )}
                {!c.forceStatic && (
                  <button onClick={item(() => c.setMode('local'))}>
                    <HardDrive />
                    {zh ? '本机数据' : 'Local data'}
                    {c.mode === 'local' && !c.isSnapshot && <Check />}
                  </button>
                )}
                <button onClick={item(() => c.setMode('demo'))}>
                  <MonitorCog />
                  {zh ? '演示样例' : 'Sample data'}
                  {c.mode === 'demo' && !c.isSnapshot && <Check />}
                </button>
                <button onClick={item(() => file.current?.click())}>
                  <Upload />
                  {zh ? '打开快照 JSON' : 'Open snapshot JSON'}
                </button>
                {c.mode === 'local' && !c.isSnapshot && (
                  <button onClick={item(c.refresh)} disabled={c.loading}>
                    <RefreshCw className={c.loading ? 'tg-spin' : ''} />
                    {zh ? '重新扫描日志' : 'Rescan logs'}
                  </button>
                )}
                <button onClick={item(onLanguage)}>
                  <Globe2 />
                  {zh ? 'English' : '简体中文'}
                </button>
                <button className="tg-mobile-item" onClick={item(onTheme)}>
                  {light ? <Moon /> : <Sun />}
                  {light ? darkLabel : lightLabel}
                </button>
                <button onClick={item(c.togglePrivacy)}>
                  {masked ? <ShieldOff /> : <ShieldCheck />}
                  {masked ? (zh ? '显示项目名' : 'Show project names') : zh ? '隐去项目名' : 'Mask project names'}
                </button>
                <button onClick={item(onSource)} disabled={c.failed || c.loading}>
                  <ScanLine />
                  {zh ? '数字从哪来，怎么算' : 'Data sources'}
                </button>
                {c.mode === 'local' && !c.isSnapshot && (
                  <button onClick={item(onSupplement)}>
                    <Plus />
                    {zh ? '补录别处用量' : 'Add manual usage'}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="tg-nav-menu">
            <button
              className="tg-primary"
              aria-expanded={open === 'export'}
              disabled={c.failed || c.loading}
              onClick={menu('export')}
              aria-label={zh ? '导出' : 'Export'}
            >
              <span>{zh ? '导出' : 'Export'}</span>
            </button>
            {open === 'export' && (
              <div className="tg-popup">
                <button disabled={lockViews} onClick={item(() => onView('moments'))}>
                  <Grid3x3 />
                  {zh ? '朋友圈六景 · 4 / 6 / 9' : 'Moments grids · 4 / 6 / 9'}
                </button>
                <button onClick={item(() => exportDaily(report, props.hideCost))}>
                  <FileDown />
                  {zh ? '每日明细 CSV' : 'Daily CSV'}
                </button>
                <button onClick={item(onExport)}>
                  <Download />
                  {zh ? '完整快照 JSON' : 'Full snapshot JSON'}
                </button>
                <button disabled={lockViews} onClick={item(() => onView('share'))}>
                  <Share2 />
                  {zh ? '制作分享卡片' : 'Create share card'}
                </button>
                <p>
                  {zh ? '快照包含估算费用。' : 'Snapshots include cost estimates.'}
                  <br />
                  {masked
                    ? zh
                      ? '项目名已隐去。'
                      : 'Project names are masked.'
                    : zh
                      ? '项目名原样保留，转发前请留意。'
                      : 'Project names remain visible.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="tg-double-rule" aria-hidden="true" />
    </header>
  );
}

/** Mobile & narrow-viewport filter strip; desktop keeps selectors seamlessly inside the header. */
export function Filters({ controller: c, lang, report, onSource, art }: NavProps & { art?: ArtOptions }) {
  const zh = lang === 'zh';
  const tools = ToolOptions(report, c.tool);
  return (
    <div className="tg-mobile-filters">
      <div className="tg-filters">
        {c.isSnapshot ? (
          <button className="tg-field" onClick={c.clearSnapshot}>
            {zh ? '返回原始数据' : 'Close snapshot'}
          </button>
        ) : (
          <>
            <label className="tg-field">
              <span>{c.tool === 'all' ? (zh ? '全部工具' : 'All tools') : getToolLabel(c.tool)}</span>
              <ChevronDown size={13} />
              <select
                aria-label={zh ? '选择工具' : 'Tool'}
                value={c.tool}
                onChange={(e) => c.setTool(e.target.value as ToolSelection)}
              >
                <option value="all">{zh ? '全部工具' : 'All tools'}</option>
                {tools.map((t) => (
                  <option key={t} value={t}>
                    {getToolLabel(t)}
                  </option>
                ))}
              </select>
            </label>
            <label className="tg-field">
              <span>{RangeLabel(c.range, zh)}</span>
              <ChevronDown size={13} />
              <select
                aria-label={zh ? '时间范围' : 'Date range'}
                value={c.range}
                onChange={(e) => c.setRange(e.target.value as TimeRange)}
              >
                {ranges.map((v, i) => (
                  <option key={v} value={v}>
                    {(zh
                      ? ['今天', '近 7 天', '近 30 天', '近 90 天', '近一年（365 天）', '全部时间']
                      : ['Today', 'Last 7 days', 'Last 30 days', 'Last 90 days', 'Last 365 days', 'All time'])[i]}
                  </option>
                ))}
              </select>
            </label>
            {c.mode === 'local' && (
              <>
                <label className="tg-field tg-zone" title={report.meta.timeZone}>
                  <span>
                    {c.calendar === 'local'
                      ? zh
                        ? '本机时区'
                        : 'Local'
                      : c.calendar === 'UTC'
                        ? 'UTC'
                        : zh
                          ? '北京时间'
                          : 'Beijing'}
                  </span>
                  <ChevronDown size={13} />
                  <select
                    aria-label={zh ? '时区' : 'Time zone'}
                    value={c.calendar}
                    onChange={(e) => c.setCalendar(e.target.value as Calendar)}
                  >
                    {calendars.map((v, i) => (
                      <option key={v} value={v}>
                        {(zh ? ['本机时区', 'UTC', '北京时间'] : ['Local', 'UTC', 'Beijing'])[i]}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="tg-field tg-refresh"
                  disabled={c.loading}
                  aria-label={zh ? '重新扫描' : 'Rescan'}
                  title={zh ? '重新扫描' : 'Rescan'}
                  onClick={c.refresh}
                >
                  <RefreshCw size={14} className={c.loading ? 'tg-spin' : ''} />
                </button>
              </>
            )}
          </>
        )}
        {(c.isSnapshot || c.mode === 'demo') && (
          <button className="tg-field tg-method" onClick={onSource}>
            <Database size={14} />
            <span>{zh ? '数字从哪来' : 'Sources'}</span>
          </button>
        )}
        {art && report.summary.totalTokens > 0 && (
          <span className="tg-mobile-saves">
            <SaveSquare id="overview" options={art} />
            <SaveSquare id="finale" options={art} label={zh ? '岁末' : 'Finale'} />
          </span>
        )}
      </div>
    </div>
  );
}
