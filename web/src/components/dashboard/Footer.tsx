import { useState } from 'react';
import { Check, Copy, Lock } from 'lucide-react';
import type { TokenReport } from '@shared/types/report';
import { interpolate, type Translations } from '../../i18n/translations';
import { formatExactInt } from '../../utils/format';

interface FooterProps {
  report: TokenReport;
  t: Translations;
}

export function Footer({ report, t }: FooterProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText('npx -y github:lida408/tokenglass');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <footer
      className="mt-12 border-t py-6"
      style={{ borderColor: 'var(--border-hairline)' }}
    >
      <div className="mx-auto flex max-w-[1380px] flex-col items-start justify-between gap-4 px-4 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <Lock className="h-3.5 w-3.5 text-emerald-500" />
          <span>{t.footer.privacyStatement}</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="tg-num text-[11px]">
            {interpolate(t.footer.dedupedNote, {
              deduped: formatExactInt(report.meta.totalEventsDeduped),
            })}
          </span>

          <button
            type="button"
            onClick={handleCopy}
            className="tg-num inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            {copied ? (
              <Check className="h-3 w-3 text-emerald-500" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            <span>{copied ? t.footer.copied : t.footer.copyCmd}</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
