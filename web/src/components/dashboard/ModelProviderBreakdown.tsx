import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { getCultivationTier } from '@shared/core/cultivation';
import type { ModelBreakdown, ProviderId, TokenReport } from '@shared/types/report';
import type { Lang, Translations } from '../../i18n/translations';
import {
  PROVIDER_VISUALS,
  formatExactInt,
  formatPercent,
  formatTokensCompact,
  formatUsdExact,
} from '../../utils/format';

interface ModelProviderBreakdownProps {
  report: TokenReport;
  lang: Lang;
  t: Translations;
}

type SortKey = 'totalTokens' | 'inputTokens' | 'outputTokens' | 'cacheReadTokens' | 'cacheHitRate' | 'costUsd';

export function ModelProviderBreakdown({ report, lang, t }: ModelProviderBreakdownProps) {
  const { byModel, byProvider, summary } = report;
  const [selectedProvider, setSelectedProvider] = useState<ProviderId | 'all'>('all');
  const [hoveredProvider, setHoveredProvider] = useState<ProviderId | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('totalTokens');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const filteredModels = useMemo(() => {
    const base =
      selectedProvider === 'all'
        ? byModel
        : byModel.filter((m) => m.provider === selectedProvider);
    return [...base].sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      return sortDir === 'desc' ? -diff : diff;
    });
  }, [byModel, selectedProvider, sortKey, sortDir]);

  // Custom SVG Donut Geometry
  const size = 216;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2 - 4;
  const circumference = 2 * Math.PI * radius;
  const gapPx = byProvider.length > 1 ? 3.5 : 0;

  const arcs = useMemo(() => {
    let offset = 0;
    return byProvider.map((p) => {
      const rawLen = Math.max(0, p.tokenShare * circumference);
      const visibleLen = Math.max(2, rawLen - gapPx);
      const startOffset = offset;
      offset += rawLen;
      return {
        provider: p,
        dashArray: `${visibleLen} ${Math.max(0, circumference - visibleLen)}`,
        dashOffset: -startOffset,
        visual: PROVIDER_VISUALS[p.provider] ?? PROVIDER_VISUALS.other,
      };
    });
  }, [byProvider, circumference, gapPx]);

  const focusedProvider = useMemo(() => {
    const targetId = hoveredProvider ?? (selectedProvider !== 'all' ? selectedProvider : null);
    if (!targetId) return null;
    return byProvider.find((p) => p.provider === targetId) ?? null;
  }, [byProvider, hoveredProvider, selectedProvider]);

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    return sortDir === 'desc' ? (
      <ArrowDown className="h-3 w-3 text-emerald-500" />
    ) : (
      <ArrowUp className="h-3 w-3 text-emerald-500" />
    );
  };

  return (
    <section
      aria-label="Model and Provider Breakdown"
      className="tg-card tg-fade-up rounded-2xl p-5 sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="tg-eyebrow">{t.models.eyebrow}</p>
          <h2 className="tg-display mt-1 text-lg font-bold text-[var(--text-primary)] sm:text-xl">
            {t.models.title}
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{t.models.subtitle}</p>
        </div>

        {/* Provider Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedProvider('all')}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all ${
              selectedProvider === 'all'
                ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-500'
                : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.models.allProviders} ({byModel.length})
          </button>
          {byProvider.map((p) => {
            const vis = PROVIDER_VISUALS[p.provider] ?? PROVIDER_VISUALS.other;
            const active = selectedProvider === p.provider;
            return (
              <button
                key={p.provider}
                type="button"
                onClick={() => setSelectedProvider(active ? 'all' : p.provider)}
                onMouseEnter={() => setHoveredProvider(p.provider)}
                onMouseLeave={() => setHoveredProvider(null)}
                className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all"
                style={{
                  backgroundColor: active ? vis.softBg : 'var(--bg-subtle)',
                  borderColor: active ? vis.color : 'var(--border-hairline)',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: vis.color }}
                />
                <span>{p.displayName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 12-Col Layout: Donut Left (4 cols) + Sortable Table Right (8 cols) */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Custom SVG Multi-Arc Donut + Provider Proportional Bars */}
        <div
          className="flex flex-col justify-between rounded-xl border p-4 sm:p-5 lg:col-span-4"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="tg-eyebrow">{t.models.providerMix}</span>
            <span className="tg-num text-[11px] text-[var(--text-muted)]">
              {byProvider.length} × {byModel.length} {t.models.modelsUnit}
            </span>
          </div>

          {/* Interactive SVG Donut */}
          <div className="relative mx-auto my-4 flex items-center justify-center">
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              className="-rotate-90 overflow-visible"
              role="img"
              aria-label={t.models.providerMix}
            >
              {/* Base Track Ring */}
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="var(--border-hairline)"
                strokeWidth={strokeWidth}
              />
              {arcs.map(({ provider, dashArray, dashOffset, visual }) => {
                const isEmphasized =
                  hoveredProvider === provider.provider ||
                  selectedProvider === provider.provider;
                const isDimmed =
                  (hoveredProvider !== null && hoveredProvider !== provider.provider) ||
                  (hoveredProvider === null &&
                    selectedProvider !== 'all' &&
                    selectedProvider !== provider.provider);

                return (
                  <circle
                    key={provider.provider}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={visual.color}
                    strokeWidth={isEmphasized ? strokeWidth + 3 : strokeWidth}
                    strokeDasharray={dashArray}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="butt"
                    opacity={isDimmed ? 0.28 : 1}
                    className="cursor-pointer transition-all duration-200"
                    onMouseEnter={() => setHoveredProvider(provider.provider)}
                    onMouseLeave={() => setHoveredProvider(null)}
                    onClick={() =>
                      setSelectedProvider((prev) =>
                        prev === provider.provider ? 'all' : provider.provider,
                      )
                    }
                  />
                );
              })}
            </svg>

            {/* Center Crisp Metric Readout */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
              {focusedProvider ? (
                <>
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{
                      color:
                        (PROVIDER_VISUALS[focusedProvider.provider] ?? PROVIDER_VISUALS.other)
                          .color,
                    }}
                  >
                    {focusedProvider.displayName}
                  </span>
                  <span className="tg-num mt-0.5 text-2xl font-bold text-[var(--text-primary)]">
                    {formatPercent(focusedProvider.tokenShare, 1)}
                  </span>
                  <span className="tg-num text-xs text-[var(--text-secondary)]">
                    {formatTokensCompact(focusedProvider.totalTokens, lang)} ·{' '}
                    {formatUsdExact(focusedProvider.costUsd)}
                  </span>
                </>
              ) : (
                <>
                  <span className="tg-eyebrow text-[10px]">{t.models.totalShare}</span>
                  <span className="tg-num mt-0.5 text-2xl font-bold text-[var(--text-primary)]">
                    {formatTokensCompact(summary.totalTokens, lang)}
                  </span>
                  <span className="tg-num text-xs font-medium text-emerald-500">
                    {formatUsdExact(summary.totalCostUsd)}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Sleek Proportional Provider Stack + Rows */}
          <div className="space-y-2.5">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              {byProvider.map((p) => {
                const vis = PROVIDER_VISUALS[p.provider] ?? PROVIDER_VISUALS.other;
                return (
                  <div
                    key={p.provider}
                    style={{
                      width: `${Math.max(1.5, p.tokenShare * 100)}%`,
                      backgroundColor: vis.color,
                    }}
                    className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-300"
                    title={`${p.displayName}: ${formatPercent(p.tokenShare)}`}
                  />
                );
              })}
            </div>

            <div className="space-y-1.5 pt-1">
              {byProvider.map((p) => {
                const vis = PROVIDER_VISUALS[p.provider] ?? PROVIDER_VISUALS.other;
                const active = selectedProvider === p.provider;
                return (
                  <button
                    key={p.provider}
                    type="button"
                    onClick={() => setSelectedProvider(active ? 'all' : p.provider)}
                    onMouseEnter={() => setHoveredProvider(p.provider)}
                    onMouseLeave={() => setHoveredProvider(null)}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-elevated)]"
                    style={{
                      backgroundColor: active ? 'var(--bg-elevated)' : undefined,
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                        style={{ backgroundColor: vis.color }}
                      />
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {p.displayName}
                      </span>
                      <span className="tg-num text-[10px] text-[var(--text-muted)]">
                        {formatPercent(p.tokenShare, 1)}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="tg-num text-[11px] text-[var(--text-secondary)]">
                        {formatTokensCompact(p.totalTokens, lang)}
                      </span>
                      <span className="tg-num min-w-[4.75rem] text-right font-semibold text-[var(--text-primary)]">
                        {formatUsdExact(p.costUsd)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Interactive Sortable Model Table */}
        <div className="flex flex-col justify-between lg:col-span-8">
          <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-hairline)' }}>
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr
                  className="border-b text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <th className="px-4 py-3 font-medium">{t.models.colModel}</th>
                  <th className="px-3 py-3 font-medium">{t.models.colMix}</th>
                  <th className="px-3 py-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('totalTokens')}
                      className="ml-auto inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                    >
                      <span>{t.models.colTotal}</span>
                      {renderSortIcon('totalTokens')}
                    </button>
                  </th>
                  <th className="hidden px-3 py-3 text-right font-medium sm:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('inputTokens')}
                      className="ml-auto inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                    >
                      <span>{t.models.colInput}</span>
                      {renderSortIcon('inputTokens')}
                    </button>
                  </th>
                  <th className="hidden px-3 py-3 text-right font-medium sm:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('outputTokens')}
                      className="ml-auto inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                    >
                      <span>{t.models.colOutput}</span>
                      {renderSortIcon('outputTokens')}
                    </button>
                  </th>
                  <th className="hidden px-3 py-3 text-right font-medium md:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('cacheReadTokens')}
                      className="ml-auto inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                    >
                      <span>{t.models.colCacheRead}</span>
                      {renderSortIcon('cacheReadTokens')}
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('cacheHitRate')}
                      className="ml-auto inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                    >
                      <span>{t.models.colCacheHit}</span>
                      {renderSortIcon('cacheHitRate')}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('costUsd')}
                      className="ml-auto inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                    >
                      <span>{t.models.colCost}</span>
                      {renderSortIcon('costUsd')}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredModels.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-xs text-[var(--text-muted)]"
                    >
                      {t.models.noModels}
                    </td>
                  </tr>
                ) : (
                  filteredModels.map((m) => (
                    <ModelRow key={m.model} model={m} lang={lang} t={t} />
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-2.5 flex items-center justify-between px-1 text-[11px] text-[var(--text-muted)]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs bg-emerald-500" />
                {t.anatomy.cacheRead}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs bg-sky-500" />
                {t.anatomy.promptInput}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs bg-amber-500" />
                {t.anatomy.cacheWrite}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs bg-rose-400" />
                {t.anatomy.completionOutput}
              </span>
            </div>
            <span className="hidden sm:inline">{t.models.sortHint}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function ModelRow({ model, lang, t }: { model: ModelBreakdown; lang: Lang; t: Translations }) {
  const vis = PROVIDER_VISUALS[model.provider] ?? PROVIDER_VISUALS.other;
  const tier = getCultivationTier(model.totalTokens);
  const total = Math.max(1, model.totalTokens);
  const cacheReadPct = (model.cacheReadTokens / total) * 100;
  const inputPct = (model.inputTokens / total) * 100;
  const cacheWritePct = (model.cacheWriteTokens / total) * 100;
  const outputPct = (model.outputTokens / total) * 100;

  const hitBadgeStyle =
    model.cacheHitRate >= 0.65
      ? {
          bg: 'rgba(16, 185, 129, 0.14)',
          color: 'var(--accent-emerald)',
        }
      : model.cacheHitRate >= 0.35
        ? {
            bg: 'rgba(245, 158, 11, 0.14)',
            color: 'var(--accent-amber)',
          }
        : {
            bg: 'var(--bg-elevated)',
            color: 'var(--text-muted)',
          };

  return (
    <tr className="transition-colors hover:bg-[var(--bg-subtle)]">
      <td className="px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span
            className="h-6 w-1 shrink-0 rounded-full"
            style={{ backgroundColor: vis.color }}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate font-semibold text-[var(--text-primary)]">
                {model.displayName}
              </p>
              <span
                className="shrink-0 rounded border px-1.5 py-0.25 text-[9.5px] font-semibold"
                style={{
                  backgroundColor: tier.glowColor,
                  borderColor: `${tier.color}44`,
                  color: tier.color,
                }}
              >
                {lang === 'zh' ? tier.realmZh : tier.realmEn}
              </span>
            </div>
            <p className="tg-num text-[10px] text-[var(--text-muted)]">
              {vis.label} · {formatExactInt(model.requests)} {t.models.colRequests}
            </p>
          </div>
        </div>
      </td>

      {/* Inline Micro Stacked Proportion Bar */}
      <td className="px-3 py-3">
        <div className="w-24">
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div style={{ width: `${cacheReadPct}%` }} className="bg-emerald-500" />
            <div style={{ width: `${inputPct}%` }} className="bg-sky-500" />
            <div style={{ width: `${cacheWritePct}%` }} className="bg-amber-500" />
            <div style={{ width: `${outputPct}%` }} className="bg-rose-400" />
          </div>
          <p className="tg-num mt-1 text-[10px] text-[var(--text-muted)]">
            {formatPercent(model.tokenShare, 1)}
          </p>
        </div>
      </td>

      <td className="tg-num whitespace-nowrap px-3 py-3 text-right font-semibold text-[var(--text-primary)]">
        {formatTokensCompact(model.totalTokens, lang)}
      </td>

      <td className="tg-num hidden whitespace-nowrap px-3 py-3 text-right text-[var(--text-secondary)] sm:table-cell">
        {formatTokensCompact(model.inputTokens, lang)}
      </td>

      <td className="tg-num hidden whitespace-nowrap px-3 py-3 text-right text-[var(--text-secondary)] sm:table-cell">
        {formatTokensCompact(model.outputTokens, lang)}
      </td>

      <td className="tg-num hidden whitespace-nowrap px-3 py-3 text-right text-emerald-500/90 md:table-cell">
        {formatTokensCompact(model.cacheReadTokens, lang)}
      </td>

      <td className="whitespace-nowrap px-3 py-3 text-right">
        <span
          className="tg-num inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold"
          style={{
            backgroundColor: hitBadgeStyle.bg,
            color: hitBadgeStyle.color,
          }}
        >
          {formatPercent(model.cacheHitRate, 0)}
        </span>
      </td>

      <td className="tg-num whitespace-nowrap px-4 py-3 text-right font-bold text-[var(--text-primary)]">
        {formatUsdExact(model.costUsd)}
      </td>
    </tr>
  );
}
