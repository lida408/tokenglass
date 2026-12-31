import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildReport, validateImportedReport } from '@shared/core/analytics';
import { generateDemoReport } from '@shared/core/demo';
import type {
  ProfileReference, ReportFilterOptions, ReportMode, TimeRange, TokenReport, ToolId,
} from '@shared/types/report';
import { isValidTokenReport, withClientPrivacyMask } from '../utils/format';

export type DashboardRange = Exclude<TimeRange, 'today'>;
export type Calendar = NonNullable<ReportFilterOptions['calendar']>;
export type ToolSelection = ToolId | 'all';

type Query = {
  mode: ReportMode;
  range: TimeRange;
  tool: ToolSelection;
  privacy: boolean;
  calendar: Calendar;
};

function initialState() {
  const url = new URL(window.location.href);
  const params = url.searchParams;
  const forceStatic =
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_STATIC_DEMO === 'true' ||
    params.get('static') === '1' || url.protocol === 'file:';
  const mode = params.get('mode');
  const range = params.get('range');
  const cal = params.get('calendar');
  const tool = params.get('tool');
  const initial: Partial<Query> = {};
  if (forceStatic || mode === 'demo') initial.mode = 'demo';
  else if (mode === 'local') initial.mode = 'local';
  if (range && ['today', '7d', '30d', '90d', 'year', 'all'].includes(range)) initial.range = range as TimeRange;
  if (params.has('privacy')) initial.privacy = ['true', '1'].includes(params.get('privacy')!);
  if (tool && /^[a-z-]+$/.test(tool)) initial.tool = tool as ToolSelection;
  if (cal === 'local' || cal === 'UTC' || cal === 'Asia/Shanghai') initial.calendar = cal;
  return { initial, forceStatic };
}

const defaults: Query = { mode: 'local', range: 'year', privacy: false, tool: 'all', calendar: 'local' };
const MAX_IMPORT = 5 * 1024 * 1024;

export function useTokenReport() {
  const [{ initial, forceStatic }] = useState(initialState);
  const [query, setQuery] = useState<Query>({ ...defaults, ...initial });
  const [ready, setReady] = useState(forceStatic);
  const [reference, setReference] = useState<ProfileReference>();
  const [rawReport, setReport] = useState(() => buildReport([], [], { mode: query.mode, range: query.range }));
  const [snapshot, setSnapshot] = useState<TokenReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [apiAvailable, setApiAvailable] = useState(!forceStatic);
  const [reload, setReload] = useState(0);
  const refreshOnce = useRef(false);

  useEffect(() => {
    if (ready) return;
    const controller = new AbortController();
    const { signal } = controller;
    void (async () => {
      try {
        const res = await fetch('/api/health', { signal });
        if (!res.ok) throw Error();
        const data = await res.json();
        if (signal.aborted) return;
        setReference(data.reference);
        setQuery({
          range: data.defaultRange ?? 'year', mode: data.defaultMode ?? 'local',
          privacy: !!data.defaultPrivacy, tool: data.defaultTool ?? 'all',
          calendar: data.calendar ?? 'local', ...initial,
        });
      } catch {
        if (signal.aborted) return;
        setApiAvailable(false);
      }
      setReady(true);
    })();
    return () => controller.abort();
  }, [initial, ready]);

  useEffect(() => {
    if (!ready || snapshot) return;
    const controller = new AbortController();
    const { signal } = controller;
    const params = new URLSearchParams({
      mode: query.mode, range: query.range, tool: query.tool,
      calendar: query.calendar, privacy: query.privacy ? '1' : '0',
    });
    const url = new URL(window.location.href);
    params.forEach((v, k) => url.searchParams.set(k, v));
    window.history.replaceState(null, '', url);
    if (refreshOnce.current) params.set('refresh', '1');
    refreshOnce.current = false;
    setLoading(true);
    setFailed(false);
    void (async () => {
      try {
        if (query.mode === 'demo') {
          setReport(generateDemoReport(query.range, {
            privacySafe: query.privacy, tool: query.tool === 'all' ? undefined : query.tool,
          }));
          return;
        }
        const res = await fetch('/api/report?' + params.toString(), { signal, cache: 'no-store' });
        if (!res.ok) throw Error();
        const data = await res.json();
        if (signal.aborted) return;
        if (!isValidTokenReport(data) || data.meta.mode !== 'local') throw Error();
        setApiAvailable(true);
        setReport(data);
      } catch {
        if (!signal.aborted) {
          setApiAvailable(false);
          setFailed(true);
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [query, ready, snapshot, reload]);

  const update = useCallback((change: Partial<Query>) => {
    setSnapshot(null);
    setLoading(true);
    setQuery(prev => ({ ...prev, ...change }));
  }, []);

  const importSnapshotJson = useCallback(async (text: string) => {
    if (typeof text !== 'string' || text.length > MAX_IMPORT) return { ok: false };
    try {
      const report = validateImportedReport(JSON.parse(text));
      if (!isValidTokenReport(report)) return { ok: false };
      // Keep imports tab-local. They cannot replace another tab's live scan.
      setSnapshot(report);
      setLoading(false);
      setFailed(false);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }, []);

  const report = useMemo(() => withClientPrivacyMask(snapshot ?? rawReport, query.privacy),
    [snapshot, rawReport, query.privacy]);
  const exportSnapshotJson = useCallback((override?: TokenReport) => {
    const target = withClientPrivacyMask(override ?? report, query.privacy);
    const blob = new Blob([JSON.stringify(target, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'tokenglass-' + (target.meta.selectedTool || 'all') + '-' + target.meta.endDate + '.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, [report, query.privacy]);

  return {
    report, mode: query.mode, range: snapshot?.meta.range ?? query.range,
    tool: snapshot ? (snapshot.meta.selectedTool ?? 'all') : query.tool,
    calendar: snapshot?.meta.calendar ?? query.calendar,
    privacyMode: query.privacy, apiAvailable, forceStatic, failed, isSnapshot: !!snapshot, loading,
    reference: !snapshot && query.mode === 'local' ? reference : undefined,
    setMode: (mode: ReportMode) => update({ mode, tool: 'all' }),
    setRange: (range: TimeRange) => update({ range }),
    setTool: (tool: ToolSelection) => update({ tool }),
    setCalendar: (calendar: Calendar) => update({ calendar }),
    togglePrivacy: () => setQuery(prev => ({ ...prev, privacy: !prev.privacy })),
    refresh: () => { refreshOnce.current = true; setReload(n => n + 1); },
    clearSnapshot: () => { setLoading(true); setSnapshot(null); },
    importSnapshotJson, exportSnapshotJson,
  };
}

export type ReportController = ReturnType<typeof useTokenReport>;
