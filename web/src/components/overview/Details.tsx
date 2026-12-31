import { useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Search } from 'lucide-react';
import { SaveSquare } from '../moments/Studio';
import type { ArtOptions } from '../moments/catalog';
import type { TokenReport } from '@shared/types/report';
import { formatExactInt, formatPercent, formatTokensCompact, formatUsd, formatUsdExact } from '../../utils/format';
import { pigments } from './palette';
import { rhythmLine, usdAnalogy } from './phrases';
import type { OverviewProps } from './Summary';

/** Organic tapered Song watercolor mineral ink-brush SVG stroke. */
function TaperedBrush({ ratio, color, variant = 0 }: { ratio: number; color: string; variant?: number }) {
  const clamped = Math.max(0.08, Math.min(1, ratio));
  const len = Math.max(26, clamped * 240);
  // Subtle organic taper variation per row so strokes look hand-brushed, never mechanical
  const mid = len * (0.42 + (variant % 3) * 0.04);
  const tail = len * 0.84;
  const thick = 3.1 + (variant % 2) * 0.3;
  const dMain = `M 2,6 C 2,${6 - thick} ${mid * 0.35},${6 - thick * 0.96} ${mid},${6 - thick * 0.62} C ${tail},${6 - thick * 0.25} ${len - 6},5.4 ${len},6 C ${len - 6},6.6 ${tail},${6 + thick * 0.24} ${mid},${6 + thick * 0.58} C ${mid * 0.35},${6 + thick * 0.92} 2,${6 + thick} 2,6 Z`;
  const dWash = `M 4,6.4 C ${mid * 0.4},${6 - thick * 1.12} ${tail},${5.2} ${Math.min(240, len + 7)},6 C ${tail},${7.1} ${mid * 0.4},${6 + thick * 1.15} 4,6.4 Z`;

  return (
    <svg className="tg-brush-svg" viewBox="0 0 244 12" preserveAspectRatio="none" aria-hidden="true">
      <path d={dWash} fill={color} fillOpacity={0.2} />
      <path d={dMain} fill={color} fillOpacity={0.88} />
    </svg>
  );
}

export function Composition({
  report,
  lang,
  light,
  hideCost,
  onToggle,
  art,
}: OverviewProps & { onToggle: () => void; art: ArtOptions }) {
  const zh = lang === 'zh';
  const s = report.summary;
  const P = pigments(light);
  const [focus, setFocus] = useState(-1);

  const grossUsd = s.uncachedCostUsd > 0 ? s.uncachedCostUsd : s.totalCostUsd + s.cacheSavedUsd;
  const savedUsd = s.cacheSavedUsd;
  const hasPrompt = s.cacheReadTokens + s.inputTokens + s.cacheWriteTokens > 0;
  const total = s.totalTokens;

  const segments = [
    {
      name: zh ? '缓存复用' : 'From cache',
      n: s.cacheReadTokens,
      color: P.celadon,
      hint: zh ? '缓存读取：早先读过的内容直接复用' : 'Cache reads: reused context',
    },
    {
      name: zh ? '首次读入' : 'Fresh input',
      n: s.inputTokens,
      color: P.indigo,
      hint: zh ? '非缓存输入：第一次读入的内容' : 'Uncached input: read fresh',
    },
    {
      name: zh ? 'AI 写出' : 'AI output',
      n: s.outputTokens,
      color: P.cinnabar,
      hint: zh ? '输出：AI 写下的回答、代码与思考' : 'Output: replies, code and reasoning',
    },
    {
      name: zh ? '存入缓存' : 'Saved to cache',
      n: s.cacheWriteTokens,
      color: P.ochre,
      hint: zh ? '缓存写入：留存上下文供下次复用' : 'Cache writes: stored for reuse',
    },
    {
      name: zh ? '未分类' : 'Unclassified',
      n: s.unclassifiedTokens ?? 0,
      color: P.slate,
      hint: zh ? '日志仅记录总数，无细项拆分' : 'Logged as total only',
    },
  ].filter((row, i) => i < 4 || row.n > 0);

  const costLabel = zh ? '隐藏金额' : 'Hide amounts';
  const displayLabel = zh ? '显示金额' : 'Show amounts';
  const totalAnalogy = usdAnalogy(grossUsd, 'total', lang);
  const savedAnalogy = usdAnalogy(savedUsd, 'saved', lang);
  const hitText = hasPrompt ? formatPercent(s.cacheHitRate, 1) : '—';

  return (
    <section className="tg-monograph-col tg-composition">
      <header className="tg-block-head">
        <div className="tg-inline">
          <h2>{zh ? '美元折算与缓存省金' : 'API value & cache savings'}</h2>
          <SaveSquare id="mix" options={art} />
        </div>
        <div className="tg-inline tg-comp-actions">
          <SaveSquare id="value" options={art} label={zh ? '省金' : 'Value'} />
          <SaveSquare id="cache" options={art} label={zh ? '缓存' : 'Cache'} />
          <SaveSquare id="cost" options={art} label={zh ? '费用' : 'Cost'} />
          <button
            className="tg-icon"
            onClick={onToggle}
            title={hideCost ? displayLabel : costLabel}
            aria-label={hideCost ? displayLabel : costLabel}
          >
            {hideCost ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
      </header>

      {/* Redesigned Dual-Analogy Song Monograph Valuation */}
      <div className="tg-valuation-stack">
        <div className="tg-val-item" title={hideCost ? undefined : formatUsdExact(grossUsd)}>
          <div className="tg-val-row">
            <span className="tg-val-kicker">{zh ? '按 API 折算共计' : 'Estimated API value'}</span>
            <strong className="tg-val-figure">{hideCost ? '•••' : formatUsd(grossUsd)}</strong>
          </div>
          <p className="tg-val-analogy">
            {hideCost
              ? zh
                ? '金额已隐去 · 点右上角眼睛可随时展开'
                : 'Amounts hidden · click the eye icon to reveal'
              : zh
                ? `相当于${totalAnalogy}`
                : `Equivalent to ${totalAnalogy}`}
          </p>
        </div>

        <div className="tg-val-item tg-val-saved" title={hideCost ? undefined : formatUsdExact(savedUsd)}>
          <div className="tg-val-row">
            <span className="tg-val-kicker">{zh ? '提示词缓存省下' : 'Saved by prompt cache'}</span>
            <strong className="tg-val-figure tg-val-jade">{hideCost ? '•••' : formatUsd(savedUsd)}</strong>
          </div>
          <p className="tg-val-analogy">
            {hideCost
              ? zh
                ? `${hitText} 缓存命中`
                : `${hitText} cache hit rate`
              : zh
                ? `相当于${savedAnalogy} · ${hitText} 缓存命中`
                : `Equivalent to ${savedAnalogy} · ${hitText} cache hit`}
          </p>
        </div>

        {/* Twin Song mineral brush accents echoing proof-07-webui.jpg */}
        <div className="tg-val-strokes" aria-hidden="true">
          <TaperedBrush ratio={0.92} color={P.ochre} variant={0} />
          <TaperedBrush ratio={Math.max(0.32, (s.cacheHitRate || 0.85) * 0.84)} color={P.celadon} variant={1} />
        </div>
      </div>

      {/* Compact clean Token breakdown */}
      <div className="tg-mix-compact">
        {segments.map(({ name, n, color, hint }, i) => (
          <button
            key={name}
            type="button"
            className={'tg-mix-row' + (focus === i ? ' is-active' : '')}
            aria-pressed={i === focus}
            onMouseEnter={() => setFocus(i)}
            onMouseLeave={() => setFocus(-1)}
            onFocus={() => setFocus(i)}
            onBlur={() => setFocus(-1)}
            title={`${hint} · ${formatExactInt(n)} Tokens`}
          >
            <i className="tg-mix-dot" style={{ background: color }} />
            <span className="tg-mix-name">{name}</span>
            <strong className="tg-mix-val">{formatTokensCompact(n, lang)}</strong>
            <span className="tg-mix-pct">{total > 0 ? formatPercent(n / total) : '0%'}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

type Dimension = 'model' | 'tool' | 'provider' | 'project';

function getRows(r: TokenReport, dim: Dimension) {
  const fields = (t: { totalTokens: number; costUsd: number }) => ({
    n: t.totalTokens,
    cost: t.costUsd,
    share: r.summary.totalTokens > 0 ? t.totalTokens / r.summary.totalTokens : 0,
  });
  switch (dim) {
    case 'tool':
      return r.byTool.map((t) => ({
        ...fields(t),
        id: t.tool,
        name: t.tool === 'codex' ? 'Codex' : t.displayName,
        count: t.requests,
      }));
    case 'model':
      return r.byModel.map((m) => ({ ...fields(m), id: m.model, name: m.displayName, count: m.requests }));
    case 'provider':
      return r.byProvider.map((p) => ({ ...fields(p), id: p.provider, name: p.displayName, count: p.requests }));
    case 'project':
      return r.byProject.map((p) => ({ ...fields(p), id: p.projectHash, name: p.projectName, count: p.sessions }));
  }
}

export function Rankings({ report, lang, light, hideCost, art }: OverviewProps & { art: ArtOptions }) {
  const zh = lang === 'zh';
  const P = pigments(light);
  const brushPalette = [P.celadon, P.indigo, P.ochre, P.celadonSoft, P.cinnabar, P.slate];
  const [dim, setDim] = useState<Dimension>('model');
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState(false);

  const official = dim === 'tool' && !!art.report.meta.account;
  const all = getRows(official ? art.report : report, dim);
  const colors = new Map(all.map((r, i) => [r.id, brushPalette[i % brushPalette.length]]));
  const rows = all.filter((t) => t.name.toLowerCase().includes(query.trim().toLowerCase()));
  const maxShare = Math.max(0.0001, all[0]?.share ?? 1);
  const pageSize = 5;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages - 1);
  const translate = zh ? ['模型', '工具', '服务商', '项目'] : ['Model', 'Tool', 'Provider', 'Project'];
  const dims: Dimension[] = ['model', 'tool', 'provider', 'project'];

  const headingByDim: Record<Dimension, string> = zh
    ? {
        model: `模型卷目 · 共 ${all.length} 款`,
        tool: `工具卷目 · 共 ${all.length} 款`,
        provider: `服务商卷目 · 共 ${all.length} 家`,
        project: `项目卷目 · 共 ${all.length} 项`,
      }
    : {
        model: `Models · ${all.length}`,
        tool: `Tools · ${all.length}`,
        provider: `Providers · ${all.length}`,
        project: `Projects · ${all.length}`,
      };

  return (
    <section className="tg-monograph-col tg-rank">
      <header className="tg-block-head">
        <div className="tg-inline">
          <h2>{headingByDim[dim]}</h2>
          <SaveSquare
            id={({ model: 'models', tool: 'tools', provider: 'providers', project: 'projects' } as const)[dim]}
            options={art}
          />
        </div>
        <div className="tg-rank-controls">
          <div className="tg-segments">
            {dims.map((d, i) => (
              <button
                key={d}
                onClick={() => {
                  setDim(d);
                  setPage(0);
                  setSearch(false);
                  setQuery('');
                }}
                aria-pressed={dim === d}
              >
                {translate[i]}
              </button>
            ))}
          </div>
          <button
            className="tg-icon tg-search-btn"
            aria-label={zh ? '搜索卷目' : 'Search list'}
            aria-pressed={search}
            onClick={() => {
              setSearch(!search);
              setQuery('');
              setPage(0);
            }}
          >
            <Search size={13} />
          </button>
        </div>
      </header>

      {search && (
        <div className="tg-search-bar">
          <input
            type="search"
            value={query}
            autoFocus
            placeholder={zh ? `筛选${translate[dims.indexOf(dim)]}名称…` : `Filter ${translate[dims.indexOf(dim)]}…`}
            aria-label={zh ? '搜索' : 'Search'}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSearch(false);
                setQuery('');
              }
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </div>
      )}

      <div className="tg-brush-list">
        {rows.slice(current * pageSize, (current + 1) * pageSize).map((r, idx) => {
          const compactVal = formatTokensCompact(r.n, lang);
          const spacedVal = lang === 'zh' ? compactVal.replace(/([亿万])$/, ' $1') : compactVal;
          const color = colors.get(r.id) ?? P.celadon;
          return (
            <div
              className="tg-brush-row"
              key={r.id}
              title={`${r.name} · ${formatExactInt(r.n)} Tokens · ${formatPercent(r.share)}${!hideCost && r.cost ? ' · ' + formatUsdExact(r.cost) : ''}`}
            >
              <div className="tg-brush-label">
                <span className="tg-brush-name">{r.name}</span>
                <span className="tg-brush-vol">({spacedVal})</span>
              </div>
              <div className="tg-brush-track">
                <TaperedBrush ratio={r.share / maxShare} color={color} variant={current * pageSize + idx} />
              </div>
              <div className="tg-brush-meta">
                <span>{formatPercent(r.share)}</span>
                {!hideCost && r.cost > 0 && <small>{formatUsd(r.cost)}</small>}
              </div>
            </div>
          );
        })}

        {!rows.length && (
          <div className="tg-no-match">
            {query.trim()
              ? zh
                ? `未找到「${query.trim()}」，换个词试试。`
                : `Nothing matching “${query.trim()}”.`
              : zh
                ? '这一栏还没有记录。'
                : 'Nothing recorded here yet.'}
          </div>
        )}
      </div>

      <div className="tg-pages">
        <span>{zh ? `共 ${rows.length} 项` : `${rows.length} items`}</span>
        {pages > 1 && (
          <>
            <button
              aria-label={zh ? '上一页' : 'Previous page'}
              disabled={!current}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft size={14} />
            </button>
            <span className="tg-page-num">
              {current + 1} / {pages}
            </span>
            <button
              aria-label={zh ? '下一页' : 'Next page'}
              disabled={current + 1 === pages}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight size={14} />
            </button>
          </>
        )}
      </div>
    </section>
  );
}

/** Maps hourly matrix values into 4 ink-wash densities (1..4) with 5 reserved for peak hour(s). */
function hourDotScale(values: number[]) {
  const maxVal = values.reduce((m, v) => Math.max(m, v), 0);
  const active = values.filter((v) => v > 0 && v < maxVal).sort((a, b) => a - b);
  const cuts = [0.25, 0.5, 0.78].map((p) => active[Math.floor(active.length * p)] ?? maxVal);
  return (value: number) => {
    if (value <= 0) return 0;
    if (maxVal > 0 && value >= maxVal) return 5;
    return 1 + cuts.filter((c) => value >= c).length;
  };
}

export function Hours({ report, lang, art }: OverviewProps & { art: ArtOptions }) {
  const zh = lang === 'zh';
  const names = zh ? ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const scale = hourDotScale(report.hourlyMatrix.flat().map((c) => c.totalTokens));
  const [selected, setSelected] = useState<number>();
  const { peakDayOfWeek: d, peakHour: h } = report.insights;
  const cell =
    selected === undefined
      ? report.hourlyMatrix[d]?.[h]
      : report.hourlyMatrix[Math.floor(selected / 24)]?.[selected % 24];
  const hh = (hour: number) => String(hour).padStart(2, '0') + ':00';
  if (!cell || (!selected && selected !== 0 && !cell.totalTokens)) return null;

  return (
    <section className="tg-section tg-hours">
      <div className="tg-double-rule" aria-hidden="true" />
      <header className="tg-block-head tg-hours-head">
        <div className="tg-head-title">
          <h2>{zh ? '昼夜节律' : 'Daily rhythm'}</h2>
          <SaveSquare id="hours" options={art} />
          <span>{report.meta.timeZone || '—'}</span>
        </div>
        <span className="tg-hour-detail">
          {selected === undefined ? (zh ? '最忙 ' : 'Busiest ') : ''}
          {names[cell.dayOfWeek]} {hh(cell.hour)} · {formatExactInt(cell.totalTokens)} Tokens
        </span>
      </header>
      <p className="tg-takeaway">{rhythmLine(report.insights, lang)}</p>
      <div className="tg-hour-wrap">
        <div className="tg-hour-grid" onMouseLeave={() => setSelected(undefined)}>
          <span />
          {report.hourlyMatrix[0].map((_, i) => (
            <span key={i} className="tg-hour-tick">
              {i % 2 === 0 ? hh(i).slice(0, 2) : ''}
            </span>
          ))}
          {[1, 2, 3, 4, 5, 6, 0].map((i) => (
            <div key={i} className="tg-hour-row">
              <span className="tg-hour-day">{names[i]}</span>
              {report.hourlyMatrix[i].map((c) => (
                <button
                  data-level={scale(c.totalTokens)}
                  key={c.hour}
                  className={'tg-hour-dot' + (c === cell ? ' is-focused' : '')}
                  aria-label={`${names[i]} ${hh(c.hour)} · ${formatExactInt(c.totalTokens)} Tokens`}
                  onMouseEnter={() => setSelected(i * 24 + c.hour)}
                  onFocus={() => setSelected(i * 24 + c.hour)}
                  onBlur={() => setSelected(undefined)}
                  onClick={() => setSelected(i * 24 + c.hour)}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
