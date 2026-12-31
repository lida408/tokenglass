import { useRef } from 'react';
import { FolderSearch, Sparkles, Upload } from 'lucide-react';
import type { TokenReport } from '@shared/types/report';
import type { Translations } from '../../i18n/translations';

interface EmptyStateProps {
  report: TokenReport;
  onSwitchToDemo: () => void;
  onImportJson: (text: string) => Promise<{ ok: boolean }>;
  onNotify: (msg: string, tone?: 'emerald' | 'error') => void;
  t: Translations;
}

export function EmptyState({
  report,
  onSwitchToDemo,
  onImportJson,
  onNotify,
  t,
}: EmptyStateProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = await onImportJson(text);
      onNotify(res.ok ? t.nav.importSuccess : t.nav.importError, res.ok ? 'emerald' : 'error');
    } catch {
      onNotify(t.nav.importError, 'error');
    }
  };

  return (
    <section className="tg-card-static tg-fade-up mx-auto max-w-2xl rounded-2xl p-7 text-center sm:p-10">
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleFile}
      />
      <div
        className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border text-emerald-500"
        style={{
          backgroundColor: 'var(--accent-emerald-soft)',
          borderColor: 'rgba(16, 185, 129, 0.35)',
        }}
      >
        <FolderSearch className="h-6 w-6" />
      </div>

      <h2 className="tg-display mt-5 text-xl font-bold text-[var(--text-primary)]">
        {t.empty.title}
      </h2>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
        {t.empty.subtitle}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onSwitchToDemo}
          className="tg-cta-glow inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
        >
          <Sparkles className="h-4 w-4" />
          <span>{t.empty.tryDemo}</span>
        </button>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <Upload className="h-4 w-4 text-emerald-500" />
          <span>{t.empty.importSnapshot}</span>
        </button>
      </div>

      {report.meta.scannedTools.length > 0 && (
        <div
          className="mt-8 rounded-xl border p-4 text-left"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <p className="tg-eyebrow mb-2.5">{t.empty.checkedPaths}</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {report.meta.scannedTools.map((tool) => (
              <div
                key={tool.tool}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <span className="font-medium text-[var(--text-primary)]">{tool.label}</span>
                <span className="tg-num text-[11px] text-[var(--text-muted)]">
                  {t.empty.noToolsFound}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
