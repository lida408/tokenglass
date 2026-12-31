import type { CSSProperties } from 'react';
import type { ShareCardRenderProps } from '../types';
import {
  buildBarcodeBars,
  buildHeatmapGrid,
  CARD_FONT_MONO,
  CARD_FONT_SANS,
  formatCultivationLabel,
  formatPercent,
  formatRangeLabel,
  formatTokensCompact,
  formatUsd,
  getDisplayProjects,
  normalizeHandle,
  resolveCultivationStatus,
  truncateText,
} from '../utils';

function SerratedEdge({ position, color = '#FAF6EB' }: { position: 'top' | 'bottom'; color?: string }) {
  const teeth = 36;
  const toothW = 20;
  const totalW = teeth * toothW;
  const h = 11;
  const points: string[] = [];

  if (position === 'top') {
    points.push(`0,${h}`);
    for (let i = 0; i < teeth; i++) {
      const x1 = i * toothW + toothW / 2;
      const x2 = (i + 1) * toothW;
      points.push(`${x1},0 ${x2},${h}`);
    }
    points.push(`${totalW},${h}`);
  } else {
    points.push(`0,0`);
    for (let i = 0; i < teeth; i++) {
      const x1 = i * toothW + toothW / 2;
      const x2 = (i + 1) * toothW;
      points.push(`${x1},${h} ${x2},0`);
    }
    points.push(`${totalW},0`);
  }

  return (
    <svg
      viewBox={`0 0 ${totalW} ${h}`}
      preserveAspectRatio="none"
      style={{ display: 'block', width: '100%', height: `${h}px`, flexShrink: 0 }}
      aria-hidden="true"
    >
      <polygon points={points.join(' ')} fill={color} />
    </svg>
  );
}

function ThermalBarcode({ seed, height = 38 }: { seed: string; height?: number }) {
  const bars = buildBarcodeBars(seed, 58);
  let x = 0;
  const rects: { x: number; w: number }[] = [];
  bars.forEach((w, idx) => {
    if (idx % 2 === 0) {
      rects.push({ x, w });
    }
    x += w + 1;
  });
  return (
    <svg
      viewBox={`0 0 ${x} ${height}`}
      preserveAspectRatio="none"
      style={{ width: '100%', height: `${height}px`, display: 'block' }}
      aria-hidden="true"
    >
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={0} width={r.w} height={height} fill="#1C1917" />
      ))}
    </svg>
  );
}

function ThermalDotHeatmap({
  grid,
  cellSize,
  gap,
}: {
  grid: number[][];
  cellSize: number;
  gap: number;
}) {
  const cols = grid.length;
  const rows = 7;
  const w = cols * (cellSize + gap) - gap;
  const h = rows * (cellSize + gap) - gap;
  const fills = ['#E7DFCE', '#A7D7BE', '#4FA97A', '#137A4B', '#141311'];

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{ width: '100%', height: 'auto', display: 'block' }}
      aria-hidden="true"
    >
      {grid.map((column, colIdx) =>
        column.map((level, rowIdx) => (
          <rect
            key={`${colIdx}-${rowIdx}`}
            x={colIdx * (cellSize + gap)}
            y={rowIdx * (cellSize + gap)}
            width={cellSize}
            height={cellSize}
            rx={1.5}
            fill={fills[level] ?? fills[0]}
          />
        )),
      )}
    </svg>
  );
}

function RubberStamp({
  stamp,
  subtitle,
  compact = false,
}: {
  stamp: string;
  subtitle: string;
  compact?: boolean;
}) {
  return (
    <div
      style={{
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        border: '2.5px solid #B91C1C',
        borderRadius: '6px',
        padding: compact ? '4px 10px' : '6px 14px',
        transform: 'rotate(-5deg)',
        color: '#B91C1C',
        backgroundColor: 'rgba(185, 28, 28, 0.04)',
        boxShadow: 'inset 0 0 0 1px rgba(185, 28, 28, 0.35)',
      }}
    >
      <span
        style={{
          fontFamily: CARD_FONT_MONO,
          fontSize: compact ? '10px' : '11.5px',
          fontWeight: 800,
          letterSpacing: '0.12em',
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
        }}
      >
        ★ {stamp} ★
      </span>
      <span
        style={{
          fontFamily: CARD_FONT_SANS,
          fontSize: compact ? '9.5px' : '10.5px',
          fontWeight: 700,
          opacity: 0.9,
          marginTop: '2px',
          whiteSpace: 'nowrap',
        }}
      >
        {subtitle}
      </span>
    </div>
  );
}

export function ThermalReceiptCard({
  report,
  ratio,
  width,
  height,
  lang,
  handle,
  privacyMode,
  hideCost,
}: ShareCardRenderProps) {
  const { summary, insights, byModel, byTool, dailySeries, meta } = report;
  const cultivation = resolveCultivationStatus(summary.totalTokens);
  const realmStamp = formatCultivationLabel(cultivation, lang);
  const realmTitle = lang === 'zh' ? cultivation.current.titleZh : cultivation.current.titleEn;
  const cleanHandle = normalizeHandle(handle);
  const rangeLabel = formatRangeLabel(meta.range, lang);
  const archetypeTitle = lang === 'zh' ? insights.archetype.titleZh : insights.archetype.titleEn;
  const projects = getDisplayProjects(report, privacyMode);
  const receiptNo = `TG-${meta.endDate.replace(/-/g, '').slice(2)}-${String(summary.totalRequests % 9999).padStart(4, '0')}`;

  const isLandscape = ratio === '16:9';
  const isSquare = ratio === '1:1';
  const isTall = ratio === '9:16';

  const maxModels = isLandscape ? 4 : isSquare ? 4 : isTall ? 6 : 5;
  const topModels = byModel.slice(0, maxModels);
  const heatmapCols = isLandscape ? 24 : isTall ? 28 : 26;
  const heatmapGrid = buildHeatmapGrid(dailySeries, heatmapCols);

  const deskStyle: CSSProperties = {
    width: `${width}px`,
    height: `${height}px`,
    backgroundColor: '#121318',
    backgroundImage:
      'radial-gradient(circle at 22% 18%, rgba(251, 191, 36, 0.09), transparent 46%), radial-gradient(circle at 82% 84%, rgba(16, 185, 129, 0.11), transparent 48%), radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
    backgroundSize: '100% 100%, 100% 100%, 18px 18px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: isLandscape ? '22px 28px' : isSquare ? '24px' : isTall ? '28px 34px' : '26px 40px',
    boxSizing: 'border-box',
    fontFamily: CARD_FONT_MONO,
    color: '#1C1917',
    overflow: 'hidden',
    position: 'relative',
  };

  const paperBodyStyle: CSSProperties = {
    backgroundColor: '#FAF6EB',
    backgroundImage:
      'linear-gradient(180deg, #FCF9F0 0%, #FAF5E8 55%, #F4EDDC 100%)',
    padding: isLandscape ? '16px 22px 14px' : isSquare ? '18px 24px 16px' : '22px 26px 18px',
    display: 'flex',
    flexDirection: 'column',
    gap: isLandscape ? '8px' : isSquare ? '10px' : '12px',
    position: 'relative',
  };

  const dashedRule: CSSProperties = {
    borderTop: '1.5px dashed rgba(28, 25, 23, 0.28)',
    width: '100%',
  };

  const renderLedger = (dense: boolean) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: dense ? '5px' : '7px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '10px',
          fontWeight: 700,
          letterSpacing: '0.08em',
          color: '#78716C',
          textTransform: 'uppercase',
        }}
      >
        <span>{lang === 'zh' ? '模型 / ITEM' : 'ITEM / MODEL'}</span>
        <span>
          {hideCost
            ? lang === 'zh'
              ? 'TOKENS · 占比'
              : 'TOKENS · SHARE'
            : lang === 'zh'
              ? 'TOKENS · 估算'
              : 'TOKENS · AMT'}
        </span>
      </div>

      {topModels.length === 0 ? (
        <div style={{ fontSize: '12px', color: '#78716C', padding: '8px 0' }}>
          {lang === 'zh' ? '暂无调用记录' : 'NO USAGE ITEMS RECORDED'}
        </div>
      ) : (
        topModels.map((m) => (
          <div
            key={m.model}
            style={{
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: '8px',
              fontSize: dense ? '11.5px' : '12.5px',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
              <span style={{ fontWeight: 700, color: '#1C1917', whiteSpace: 'nowrap' }}>
                {truncateText(m.displayName, dense ? 18 : 22)}
              </span>
              <span style={{ fontSize: '10px', color: '#78716C', whiteSpace: 'nowrap' }}>
                {formatPercent(m.cacheHitRate, 0)} {lang === 'zh' ? '命中' : 'hit'}
              </span>
            </div>
            <div
              style={{
                flex: 1,
                borderBottom: '1px dotted rgba(28,25,23,0.22)',
                marginBottom: '3px',
                minWidth: '12px',
              }}
            />
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', flexShrink: 0 }}>
              <span style={{ color: '#57534E', fontSize: dense ? '11px' : '11.5px' }}>
                {formatTokensCompact(m.totalTokens, lang)}
              </span>
              <span style={{ fontWeight: 700, color: '#1C1917', minWidth: '58px', textAlign: 'right' }}>
                {hideCost ? formatPercent(m.tokenShare, 1) : formatUsd(m.costUsd)}
              </span>
            </div>
          </div>
        ))
      )}
    </div>
  );

  const renderTotals = (dense: boolean) => (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: dense ? '4px' : '6px',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: dense ? '11.5px' : '12px',
          color: '#57534E',
        }}
      >
        <span>{lang === 'zh' ? '总消耗 TOKENS' : 'TOTAL TOKENS'}</span>
        <span style={{ fontWeight: 700, color: '#1C1917' }}>
          {formatTokensCompact(summary.totalTokens, lang)}
        </span>
      </div>

      {!hideCost ? (
        <>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: dense ? '11.5px' : '12px',
              color: '#57534E',
            }}
          >
            <span>{lang === 'zh' ? '无缓存原价 SUBTOTAL' : 'SUBTOTAL (UNCACHED)'}</span>
            <span>{formatUsd(summary.uncachedCostUsd)}</span>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: dense ? '12px' : '13px',
              fontWeight: 800,
              color: '#047857',
              backgroundColor: 'rgba(16, 185, 129, 0.12)',
              padding: '4px 8px',
              borderRadius: '4px',
              margin: '2px -8px',
            }}
          >
            <span>
              {lang === 'zh'
                ? `缓存折扣 (${formatPercent(summary.cacheHitRate, 1)})`
                : `CACHE DISCOUNT (${formatPercent(summary.cacheHitRate, 1)})`}
            </span>
            <span>-{formatUsd(summary.cacheSavedUsd)}</span>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              paddingTop: '4px',
              borderTop: '2px solid #1C1917',
            }}
          >
            <span style={{ fontSize: dense ? '14px' : '16px', fontWeight: 800, letterSpacing: '0.04em' }}>
              {lang === 'zh' ? '估算实付 TOTAL' : 'ESTIMATED TOTAL'}
            </span>
            <span style={{ fontSize: dense ? '20px' : '24px', fontWeight: 900, letterSpacing: '-0.03em' }}>
              {formatUsd(summary.totalCostUsd)}
            </span>
          </div>
        </>
      ) : (
        <>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: dense ? '12px' : '13px',
              fontWeight: 800,
              color: '#047857',
              backgroundColor: 'rgba(16, 185, 129, 0.12)',
              padding: '4px 8px',
              borderRadius: '4px',
              margin: '2px -8px',
            }}
          >
            <span>{lang === 'zh' ? '提示词缓存命中率' : 'PROMPT CACHE HIT RATE'}</span>
            <span>{formatPercent(summary.cacheHitRate, 1)}</span>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              paddingTop: '4px',
              borderTop: '2px solid #1C1917',
            }}
          >
            <span style={{ fontSize: '12px', fontWeight: 800, color: '#57534E' }}>
              {lang === 'zh' ? '礼品小票 · 金额已隐藏' : 'GIFT RECEIPT · COST HIDDEN'}
            </span>
            <span style={{ fontSize: dense ? '18px' : '22px', fontWeight: 900 }}>
              {formatTokensCompact(summary.totalTokens, lang)}
            </span>
          </div>
        </>
      )}
    </div>
  );

  // 16:9 Landscape — Dual Thermal Receipt + Carbon-Copy Summary Stub on Desk Mat
  if (isLandscape) {
    return (
      <div style={deskStyle}>
        <div
          style={{
            display: 'flex',
            alignItems: 'stretch',
            gap: '24px',
            width: '100%',
            height: '100%',
          }}
        >
          {/* Left: Authentic Serrated Thermal Receipt */}
          <div
            style={{
              width: '548px',
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              filter: 'drop-shadow(0 18px 28px rgba(0, 0, 0, 0.52))',
            }}
          >
            <SerratedEdge position="top" />
            <div style={paperBodyStyle}>
              {/* Store Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontSize: '17px', fontWeight: 900, letterSpacing: '0.08em' }}>
                    TOKENGLASS MART
                  </div>
                  <div style={{ fontSize: '10px', color: '#78716C', marginTop: '2px' }}>
                    {lang === 'zh' ? '本地 AI 算力账单 · 001号终端' : 'LOCAL AI COMPUTE RECEIPT · TERM #01'}
                  </div>
                </div>
                <div style={{ textAlign: 'right', fontSize: '10px', color: '#57534E' }}>
                  <div style={{ fontWeight: 700 }}>{rangeLabel}</div>
                  <div>{meta.endDate} · {receiptNo}</div>
                </div>
              </div>

              {cleanHandle && (
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: '#292524',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>{lang === 'zh' ? `会员 / DEV: ${cleanHandle}` : `MEMBER: ${cleanHandle}`}</span>
                  {privacyMode && (
                    <span style={{ color: '#047857' }}>[PRIVACY ON]</span>
                  )}
                </div>
              )}

              <div style={dashedRule} />
              {renderLedger(true)}
              <div style={dashedRule} />
              {renderTotals(true)}
              <div style={dashedRule} />

              {/* Compact Barcode */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                <ThermalBarcode seed={`${receiptNo}-${summary.totalTokens}`} height={30} />
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '10px',
                    color: '#57534E',
                  }}
                >
                  <span>{meta.account
                    ? (lang === 'zh' ? '官方总量 · 本机明细估值' : 'OFFICIAL TOTAL · LOCAL EST.')
                    : (lang === 'zh' ? '100% 本地生成 · 零上传' : '100% LOCAL · ZERO API KEYS')}</span>
                  <span style={{ fontWeight: 800, color: '#1C1917' }}>github.com/lida408/tokenglass</span>
                </div>
              </div>
            </div>
            <SerratedEdge position="bottom" />
          </div>

          {/* Right: Matching Tear-Off Stub / Stamp Card */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              backgroundColor: '#1A1C23',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '14px',
              padding: '20px',
              color: '#F5F5F4',
              boxShadow: '0 18px 34px rgba(0, 0, 0, 0.4)',
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  letterSpacing: '0.14em',
                  color: '#A8A29E',
                  marginBottom: '12px',
                }}
              >
                {lang === 'zh' ? '算力回执存根 // STUB' : 'AUDIT STUB // ARCHETYPE'}
              </div>

              <div
                style={{
                  backgroundColor: '#FAF6EB',
                  borderRadius: '10px',
                  padding: '16px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '10px',
                  color: '#1C1917',
                }}
              >
                <RubberStamp stamp={realmStamp} subtitle={`${realmTitle} · ${archetypeTitle}`} />
                <div
                  style={{
                    fontFamily: CARD_FONT_SANS,
                    fontSize: '11.5px',
                    color: '#57534E',
                    textAlign: 'center',
                    lineHeight: 1.45,
                  }}
                >
                  {truncateText(
                    lang === 'zh' ? insights.archetype.taglineZh : insights.archetype.taglineEn,
                    120,
                  )}
                </div>
              </div>
            </div>

            {/* Mini Thermal Activity Matrix */}
            <div
              style={{
                backgroundColor: '#FAF6EB',
                borderRadius: '10px',
                padding: '12px 14px',
                color: '#1C1917',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '10px',
                  fontWeight: 700,
                  color: '#57534E',
                  marginBottom: '8px',
                }}
              >
                <span>{lang === 'zh' ? '近期活跃热力' : 'ACTIVITY MATRIX'}</span>
                <span style={{ color: '#047857' }}>
                  {summary.longestStreak}d {lang === 'zh' ? '最长连击' : 'streak'}
                </span>
              </div>
              <ThermalDotHeatmap grid={heatmapGrid} cellSize={9} gap={2.5} />
            </div>

            {/* Fun Equivalent + Tools */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div
                style={{
                  fontFamily: CARD_FONT_SANS,
                  fontSize: '12px',
                  color: '#E7E5E4',
                  lineHeight: 1.4,
                }}
              >
                ≈ <strong style={{ color: '#8FC2B4' }}>{insights.funEquivalents.novelsRead.toLocaleString('en-US')}</strong>{' '}
                {lang === 'zh' ? insights.funEquivalents.novelReferenceZh : insights.funEquivalents.novelReferenceEn}
                {' · '}
                <strong>{formatTokensCompact(insights.funEquivalents.codeLinesApprox, lang)}</strong>{' '}
                {lang === 'zh' ? '行代码' : 'LOC'}
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '10.5px',
                  color: '#A8A29E',
                  paddingTop: '8px',
                  borderTop: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <span>
                  {byTool
                    .slice(0, 3)
                    .map((t) => t.displayName)
                    .join(' · ')}
                </span>
                <span style={{ color: '#8FC2B4', fontWeight: 700 }}>
                  {summary.activeDays}d
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 1:1, 4:5, 9:16 — Iconic Centered Serrated Thermal Receipt Strip
  const receiptWidth = isSquare ? '572px' : isTall ? '506px' : '548px';

  return (
    <div style={deskStyle}>
      <div
        style={{
          width: receiptWidth,
          display: 'flex',
          flexDirection: 'column',
          filter: 'drop-shadow(0 22px 36px rgba(0, 0, 0, 0.58))',
        }}
      >
        <SerratedEdge position="top" />
        <div style={paperBodyStyle}>
          {/* Centered Classic Supermarket Receipt Header */}
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <div style={{ fontSize: isSquare ? '20px' : '22px', fontWeight: 900, letterSpacing: '0.12em' }}>
              TOKENGLASS
            </div>
            <div style={{ fontSize: '10.5px', color: '#57534E', letterSpacing: '0.06em' }}>
              {lang === 'zh'
                ? '赛博算力超市 · 本地 AI TOKEN 热敏小票'
                : 'LOCAL AI TOKEN RECEIPT · ZERO API KEYS'}
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '10px',
                color: '#78716C',
                marginTop: '6px',
              }}
            >
              <span>
                {cleanHandle ? cleanHandle : lang === 'zh' ? '匿名极客' : 'LOCAL DEV'}
                {privacyMode ? ' · [MASKED]' : ''}
              </span>
              <span>
                {rangeLabel} · {meta.endDate}
              </span>
            </div>
          </div>

          <div style={dashedRule} />

          {/* Itemized Model Ledger */}
          {renderLedger(isSquare)}

          <div style={dashedRule} />

          {/* Totals & Cache Discount */}
          {renderTotals(isSquare)}

          {/* Extra Sections for 4:5 and 9:16 */}
          {!isSquare && (
            <>
              <div style={dashedRule} />
              {/* Mini Thermal Activity Strip */}
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '10px',
                    fontWeight: 700,
                    color: '#57534E',
                    marginBottom: '6px',
                  }}
                >
                  <span>{lang === 'zh' ? '活跃热力印记' : 'ACTIVITY IMPRINT'}</span>
                  <span>
                    {summary.activeDays}d · {lang === 'zh' ? `连击 ${summary.longestStreak}天` : `${summary.longestStreak}d streak`}
                  </span>
                </div>
                <ThermalDotHeatmap grid={heatmapGrid} cellSize={isTall ? 12.5 : 14} gap={3} />
              </div>
            </>
          )}

          {/* Tools & Projects Section on Tall 9:16 Receipt */}
          {isTall && (
            <>
              <div style={dashedRule} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#57534E' }}>
                  <span style={{ fontWeight: 700 }}>{lang === 'zh' ? '工具生态' : 'TOOLS'}</span>
                  <span>
                    {byTool
                      .slice(0, 4)
                      .map((t) => t.displayName)
                      .join(' · ')}
                  </span>
                </div>
                {projects.length > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#57534E' }}>
                    <span style={{ fontWeight: 700 }}>
                      {lang === 'zh' ? 'TOP 项目' : 'TOP REPOS'}
                    </span>
                    <span>
                      {projects
                        .slice(0, 3)
                        .map((p) => p.displayName)
                        .join(' · ')}
                    </span>
                  </div>
                )}
                {summary.peakDay && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#57534E' }}>
                    <span style={{ fontWeight: 700 }}>{lang === 'zh' ? '峰值单日' : 'PEAK DAY'}</span>
                    <span>
                      {summary.peakDay.date} ({formatTokensCompact(summary.peakDay.totalTokens, lang)})
                    </span>
                  </div>
                )}
              </div>
            </>
          )}

          <div style={dashedRule} />

          {/* Rubber Archetype Stamp + Fun Equivalent */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              padding: '2px 0',
            }}
          >
            <RubberStamp stamp={realmStamp} subtitle={`${realmTitle} · ${archetypeTitle}`} compact={isSquare} />
            <div
              style={{
                flex: 1,
                textAlign: 'right',
                fontFamily: CARD_FONT_SANS,
                fontSize: isSquare ? '11px' : '11.5px',
                color: '#57534E',
                lineHeight: 1.4,
              }}
            >
              <div>
                ≈ <strong style={{ color: '#1C1917' }}>{insights.funEquivalents.novelsRead.toLocaleString('en-US')}</strong>{' '}
                {lang === 'zh' ? insights.funEquivalents.novelReferenceZh : insights.funEquivalents.novelReferenceEn}
              </div>
              <div>
                ≈ <strong style={{ color: '#1C1917' }}>{formatTokensCompact(insights.funEquivalents.codeLinesApprox, lang)}</strong>{' '}
                {lang === 'zh' ? '行生成代码' : 'lines of code'}
              </div>
            </div>
          </div>

          <div style={dashedRule} />

          {/* Barcode + Repo Footer */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
            <ThermalBarcode seed={`${receiptNo}-${summary.totalTokens}-${ratio}`} height={isSquare ? 34 : 42} />
            <div
              style={{
                fontSize: '10px',
                letterSpacing: '0.18em',
                color: '#57534E',
              }}
            >
              {receiptNo} · {meta.account ? 'ACCOUNT+LOCAL' : meta.mode.toUpperCase()}
            </div>
            <div
              style={{
                fontSize: '11.5px',
                fontWeight: 800,
                color: '#1C1917',
                letterSpacing: '0.04em',
              }}
            >
              {lang === 'zh' ? '感谢写码 · ' : 'THANK YOU FOR SHIPPING · '}
              <span style={{ color: '#047857' }}>github.com/lida408/tokenglass</span>
            </div>
          </div>
        </div>
        <SerratedEdge position="bottom" />
      </div>
    </div>
  );
}
