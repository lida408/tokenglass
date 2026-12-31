import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FolderGit2,
  Lock,
  Terminal,
  Wrench,
} from 'lucide-react';
import { getCultivationTier } from '@shared/core/cultivation';
import type { TokenReport } from '@shared/types/report';
import type { Lang, Translations } from '../../i18n/translations';
import {
  TOOL_COLORS,
  formatExactInt,
  formatPercent,
  formatShortDate,
  formatTokensCompact,
  formatUsdExact,
} from '../../utils/format';

interface EcosystemProjectsProps {
  report: TokenReport;
  lang: Lang;
  privacyMode: boolean;
  t: Translations;
}

export function EcosystemProjects({
  report,
  lang,
  privacyMode,
  t,
}: EcosystemProjectsProps) {
  const { byTool, byProject, meta } = report;
  const [sourcesExpanded, setSourcesExpanded] = useState(false);

  const maxToolTokens = byTool.reduce((m, item) => Math.max(m, item.totalTokens), 1);
  const maxProjectTokens = byProject.reduce((m, item) => Math.max(m, item.totalTokens), 1);
  const foundSources = meta.scannedTools.filter((s) => s.found).length;
  const totalFiles = meta.scannedTools.reduce((s, item) => s + item.filesScanned, 0);

  return (
    <section
      aria-label="Tool Ecosystem and Top Projects"
      className="grid grid-cols-1 gap-6 lg:grid-cols-12"
    >
      {/* Left 6 Cols: AI Coding Tool Ecosystem */}
      <div className="tg-card tg-fade-up flex flex-col justify-between rounded-2xl p-5 sm:p-6 lg:col-span-6">
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="tg-eyebrow">{t.ecosystem.toolsEyebrow}</p>
              <h2 className="tg-display mt-1 text-lg font-bold text-[var(--text-primary)] sm:text-xl">
                {t.ecosystem.toolsTitle}
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {t.ecosystem.toolsSubtitle}
              </p>
            </div>
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-emerald-500"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <Terminal className="h-4 w-4" />
            </span>
          </div>

          <div className="mt-5 space-y-3.5">
            {byTool.map((tool) => {
              const color = TOOL_COLORS[tool.tool] ?? TOOL_COLORS.other;
              const widthPct = Math.max(3, (tool.totalTokens / maxToolTokens) * 100);
              const tier = getCultivationTier(tool.totalTokens);
              return (
                <div key={tool.tool} className="group">
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                        style={{ backgroundColor: color }}
                      />
                      <span className="truncate font-semibold text-[var(--text-primary)]">
                        {tool.displayName}
                      </span>
                      <span
                        className="shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: tier.glowColor,
                          borderColor: `${tier.color}44`,
                          color: tier.color,
                        }}
                      >
                        {lang === 'zh' ? tier.realmZh : tier.realmEn}
                      </span>
                      <span className="tg-num hidden rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] sm:inline">
                        {tool.topModel}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-baseline gap-2.5">
                      <span className="tg-num font-semibold text-[var(--text-primary)]">
                        {formatTokensCompact(tool.totalTokens, lang)}
                      </span>
                      <span className="tg-num w-11 text-right text-[11px] text-[var(--text-muted)]">
                        {formatPercent(tool.tokenShare, 1)}
                      </span>
                      <span className="tg-num min-w-[4.5rem] text-right font-medium text-emerald-500">
                        {formatUsdExact(tool.costUsd)}
                      </span>
                    </div>
                  </div>

                  {/* Proportional Bar */}
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                    <div
                      className="h-full rounded-full transition-all duration-500 group-hover:brightness-110"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: color,
                      }}
                    />
                  </div>

                  <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                    <span className="tg-num">
                      {formatExactInt(tool.sessions)} {t.ecosystem.sessionsShort} ·{' '}
                      {formatExactInt(tool.requests)} {t.ecosystem.eventsLabel}
                    </span>
                    <span className="tg-num sm:hidden">{tool.topModel}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Collapsible Scanned Local Sources Trust Panel */}
        {meta.scannedTools.length > 0 && (
          <div
            className="mt-5 border-t pt-3.5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <button
              type="button"
              onClick={() => setSourcesExpanded((v) => !v)}
              className="flex w-full items-center justify-between text-left text-xs text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Wrench className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>{t.ecosystem.scannedSources}</span>
                <span className="tg-num rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                  {foundSources}/{meta.scannedTools.length} · {formatExactInt(totalFiles)}{' '}
                  {t.ecosystem.filesLabel}
                </span>
              </span>
              {sourcesExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {sourcesExpanded && (
              <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {meta.scannedTools.map((src) => (
                  <div
                    key={src.tool}
                    title={src.note || undefined}
                    className="flex flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 text-[11px]"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {src.label}
                      </span>
                      <span
                        className={`tg-num shrink-0 text-[10px] font-semibold ${
                          src.found ? 'text-emerald-500' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {src.found
                          ? `${src.filesScanned} ${t.ecosystem.filesLabel}`
                          : t.ecosystem.notFoundBadge}
                      </span>
                    </div>
                    {src.note && (
                      <span className="truncate text-[9.5px] text-[var(--text-muted)]">
                        {src.note}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right 6 Cols: Top Projects Burn Leaderboard */}
      <div className="tg-card tg-fade-up flex flex-col justify-between rounded-2xl p-5 sm:p-6 lg:col-span-6">
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="tg-eyebrow">{t.ecosystem.projectsEyebrow}</p>
              <h2 className="tg-display mt-1 text-lg font-bold text-[var(--text-primary)] sm:text-xl">
                {t.ecosystem.projectsTitle}
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {t.ecosystem.projectsSubtitle}
              </p>
            </div>
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-amber-500"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {privacyMode ? <Lock className="h-4 w-4 text-emerald-500" /> : <FolderGit2 className="h-4 w-4" />}
            </span>
          </div>

          {privacyMode && (
            <div
              className="mt-3.5 flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium"
              style={{
                backgroundColor: 'var(--accent-emerald-soft)',
                borderColor: 'rgba(16, 185, 129, 0.3)',
                color: 'var(--accent-emerald)',
              }}
            >
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>{t.ecosystem.maskedNotice}</span>
            </div>
          )}

          {byProject.length === 0 ? (
            <p className="mt-8 text-center text-xs text-[var(--text-muted)]">
              {t.ecosystem.noProjects}
            </p>
          ) : (
            <div className="mt-5 space-y-3">
              {byProject.slice(0, 7).map((proj, idx) => {
                const displayProject = privacyMode ? proj.maskedName : proj.projectName;
                const widthPct = Math.max(4, (proj.totalTokens / maxProjectTokens) * 100);
                const toolColor = TOOL_COLORS[proj.topTool] ?? TOOL_COLORS.other;
                const tier = getCultivationTier(proj.totalTokens);
                const rankLabel = String(idx + 1).padStart(2, '0');

                return (
                  <div
                    key={proj.projectHash}
                    className="rounded-xl border p-3 transition-colors hover:border-[var(--border-strong)]"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="tg-num text-xs font-bold"
                          style={{ color: tier.color }}
                        >
                          {rankLabel}
                        </span>
                        <span className="tg-num truncate text-sm font-semibold text-[var(--text-primary)]">
                          {displayProject}
                        </span>
                        <span
                          className="shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: tier.glowColor,
                            borderColor: `${tier.color}55`,
                            color: tier.color,
                          }}
                        >
                          {lang === 'zh' ? tier.realmZh : tier.realmEn}
                        </span>
                        {privacyMode && (
                          <Lock className="h-3 w-3 shrink-0 text-emerald-500/80" />
                        )}
                      </div>

                      <div className="flex shrink-0 items-baseline gap-2.5">
                        <span className="tg-num text-xs font-bold text-[var(--text-primary)]">
                          {formatTokensCompact(proj.totalTokens, lang)}
                        </span>
                        <span className="tg-num min-w-[4.5rem] text-right text-xs font-semibold text-amber-500">
                          {formatUsdExact(proj.costUsd)}
                        </span>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${widthPct}%`,
                          background: `linear-gradient(90deg, ${tier.color}, ${toolColor})`,
                        }}
                      />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono"
                          style={{ backgroundColor: 'var(--bg-elevated)' }}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: toolColor }}
                          />
                          {proj.topTool}
                        </span>
                        <span className="tg-num hidden sm:inline">{proj.topModel}</span>
                      </div>
                      <span className="tg-num">
                        {proj.sessions} {t.ecosystem.sessionsShort} · {t.ecosystem.lastActive}{' '}
                        {formatShortDate(proj.lastActive, lang)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
