import type { CSSProperties } from 'react';
import type { ShareCardRenderProps } from '../types';
import {
  buildHeatmapGrid,
  CARD_FONT_DISPLAY,
  CARD_FONT_MONO,
  CARD_FONT_SANS,
  formatCultivationLabel,
  formatPercent,
  formatRangeLabel,
  formatTokensCompact,
  formatUsd,
  normalizeHandle,
  resolveCultivationStatus,
  truncateText,
} from '../utils';

function SwissMatrixSvg({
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
  // Classic Swiss monochrome black with Signal Vermilion peak cells!
  const fills = ['#E4DEC9', '#BDB7A6', '#66635B', '#141414', '#E11D48'];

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
            fill={fills[level] ?? fills[0]}
          />
        )),
      )}
    </svg>
  );
}

export function SwissEditorialCard({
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
  const realmLabel = formatCultivationLabel(cultivation, lang);
  const realmTitle = lang === 'zh' ? cultivation.current.titleZh : cultivation.current.titleEn;
  const cleanHandle = normalizeHandle(handle);
  const rangeLabel = formatRangeLabel(meta.range, lang);
  const archetypeTitle = lang === 'zh' ? insights.archetype.titleZh : insights.archetype.titleEn;
  const yearLabel = meta.endDate.slice(0, 4);

  const isLandscape = ratio === '16:9';
  const isSquare = ratio === '1:1';
  const isTall = ratio === '9:16';

  const topModels = byModel.slice(0, isTall ? 5 : 4);
  const heatmapCols = isLandscape ? 28 : isSquare ? 26 : isTall ? 30 : 38;
  const heatmapGrid = buildHeatmapGrid(dailySeries, heatmapCols);

  const posterStyle: CSSProperties = {
    width: `${width}px`,
    height: `${height}px`,
    backgroundColor: '#F4F0E6',
    color: '#0E0E0E',
    fontFamily: CARD_FONT_SANS,
    padding: isLandscape ? '24px 32px' : isSquare ? '22px 28px' : isTall ? '30px 30px' : '22px 30px',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    overflow: 'hidden',
    position: 'relative',
  };

  const ruleBlack = '1.5px solid #111111';
  const vermilion = '#E11D48';

  const renderTopMasthead = () => (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderTop: '4px solid #111111',
        borderBottom: ruleBlack,
        padding: '10px 0',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <span
          style={{
            display: 'inline-block',
            width: '14px',
            height: '14px',
            backgroundColor: vermilion,
          }}
        />
        <span
          style={{
            fontFamily: CARD_FONT_DISPLAY,
            fontSize: '18px',
            fontWeight: 900,
            letterSpacing: '-0.03em',
            textTransform: 'uppercase',
          }}
        >
          TOKENGLASS
        </span>
        {cleanHandle && (
          <span
            style={{
              fontFamily: CARD_FONT_MONO,
              fontSize: '11.5px',
              fontWeight: 700,
              color: '#44403C',
              borderLeft: '1.5px solid #111111',
              paddingLeft: '10px',
            }}
          >
            {truncateText(cleanHandle, 20)}
          </span>
        )}
      </div>

      <div
        style={{
          fontFamily: CARD_FONT_MONO,
          fontSize: '11px',
          fontWeight: 700,
          letterSpacing: '0.08em',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
        }}
      >
        <span>{rangeLabel}</span>
        <span
          style={{
            backgroundColor: '#111111',
            color: '#F4F0E6',
            padding: '2px 7px',
          }}
        >
          NO.{yearLabel}
        </span>
      </div>
    </div>
  );

  const renderModelBars = (dense = false) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: dense ? '8px' : '10px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontFamily: CARD_FONT_MONO,
          fontSize: '10px',
          fontWeight: 800,
          letterSpacing: '0.12em',
        }}
      >
        <span>{lang === 'zh' ? '02 / 模型架构配比' : '02 / MODEL ARCHITECTURE'}</span>
        <span style={{ color: '#57534E' }}>{byModel.length} MODELS</span>
      </div>

      {topModels.length === 0 ? (
        <div style={{ fontSize: '12px', color: '#57534E' }}>
          {lang === 'zh' ? '暂无模型调用记录' : 'NO USAGE DATA'}
        </div>
      ) : (
        topModels.map((m, idx) => {
          const pct = Math.max(5, Math.min(100, Math.round(m.tokenShare * 100)));
          const barColor = idx === 0 ? vermilion : '#111111';
          return (
            <div key={m.model} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  fontSize: dense ? '11.5px' : '12.5px',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span style={{ fontWeight: 700 }}>
                  {truncateText(m.displayName, dense ? 18 : 22)}
                </span>
                <span style={{ fontFamily: CARD_FONT_MONO, fontSize: '11px', fontWeight: 700 }}>
                  {formatTokensCompact(m.totalTokens, lang)}
                  <span style={{ color: '#57534E', fontWeight: 500 }}>
                    {' '}
                    / {hideCost ? formatPercent(m.tokenShare, 0) : formatUsd(m.costUsd, { compact: true })}
                  </span>
                </span>
              </div>
              <div
                style={{
                  height: dense ? '7px' : '8px',
                  width: '100%',
                  backgroundColor: '#E4DEC9',
                }}
              >
                <div style={{ width: `${pct}%`, height: '100%', backgroundColor: barColor }} />
              </div>
            </div>
          );
        })
      )}
    </div>
  );

  const renderVermilionEfficiencyBlock = (compact = false) => (
    <div
      style={{
        backgroundColor: vermilion,
        color: '#FAF7F0',
        padding: compact ? '10px 14px' : '12px 16px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <div>
        <div
          style={{
            fontFamily: CARD_FONT_MONO,
            fontSize: '10px',
            fontWeight: 700,
            letterSpacing: '0.14em',
            opacity: 0.9,
          }}
        >
          {hideCost
            ? lang === 'zh'
              ? '提示词缓存命中'
              : 'CACHE HIT RATIO'
            : lang === 'zh'
              ? '提示词缓存节省'
              : 'CACHE EFFICIENCY SAVED'}
        </div>
        <div
          style={{
            fontFamily: CARD_FONT_DISPLAY,
            fontSize: compact ? '26px' : '30px',
            fontWeight: 900,
            letterSpacing: '-0.04em',
            lineHeight: 1.05,
            marginTop: '2px',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {hideCost ? formatPercent(summary.cacheHitRate, 1) : `+${formatUsd(summary.cacheSavedUsd)}`}
        </div>
      </div>
      <div style={{ textAlign: 'right', fontFamily: CARD_FONT_MONO }}>
        <div style={{ fontSize: '14px', fontWeight: 800 }}>
          {hideCost ? formatTokensCompact(summary.cacheReadTokens, lang) : formatPercent(summary.cacheHitRate, 1)}
        </div>
        <div style={{ fontSize: '10px', opacity: 0.88 }}>
          {hideCost ? (lang === 'zh' ? '缓存读取' : 'CACHED') : lang === 'zh' ? '命中率' : 'HIT RATE'}
        </div>
      </div>
    </div>
  );

  const renderColophonFooter = () => (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderTop: '2px solid #111111',
        paddingTop: '10px',
        fontFamily: CARD_FONT_MONO,
        fontSize: '10.5px',
      }}
    >
      <span style={{ fontWeight: 700 }}>
        {meta.account
          ? (lang === 'zh' ? '官方总量 · 本机明细估值' : 'OFFICIAL TOTAL · LOCAL DETAIL')
          : (lang === 'zh' ? '本地直出 · 零 API KEY · 开源免费' : 'LOCAL-FIRST · ZERO API KEYS · MIT')}
        {privacyMode ? ' · PRIVACY' : ''}
      </span>
      <span
        style={{
          fontWeight: 800,
          backgroundColor: '#111111',
          color: '#F4F0E6',
          padding: '3px 9px',
          letterSpacing: '0.04em',
        }}
      >
        npx -y github:lida408/tokenglass
      </span>
    </div>
  );

  // 16:9 Horizontal Swiss Exhibition Poster
  if (isLandscape) {
    return (
      <div style={posterStyle}>
        {renderTopMasthead()}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.05fr 1.2fr',
            flex: 1,
            margin: '14px 0 12px',
          }}
        >
          {/* Left 5-col Architectural Hero */}
          <div
            style={{
              borderRight: ruleBlack,
              paddingRight: '24px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div
                style={{
                  fontFamily: CARD_FONT_MONO,
                  fontSize: '10.5px',
                  fontWeight: 800,
                  letterSpacing: '0.12em',
                }}
              >
                {lang === 'zh' ? '01 / 年度算力总量' : '01 / COMPUTE VOLUME'}
              </div>
              <div
                style={{
                  fontFamily: CARD_FONT_DISPLAY,
                  fontSize:
                    formatTokensCompact(summary.totalTokens, lang).length >= 7
                      ? '58px'
                      : lang === 'zh'
                        ? '74px'
                        : '86px',
                  fontWeight: 900,
                  letterSpacing: '-0.05em',
                  lineHeight: 0.94,
                  marginTop: '8px',
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                }}
              >
                {formatTokensCompact(summary.totalTokens, lang)}
              </div>
              <div
                style={{
                  fontFamily: CARD_FONT_MONO,
                  fontSize: '12px',
                  color: '#44403C',
                  marginTop: '8px',
                  display: 'flex',
                  gap: '14px',
                }}
              >
                <span>
                  {hideCost
                    ? `${formatTokensCompact(insights.avgTokensPerActiveDay, lang)}/d`
                    : formatUsd(summary.totalCostUsd)}
                </span>
                <span>·</span>
                <span>{summary.activeDays} {lang === 'zh' ? '活跃天' : 'ACTIVE DAYS'}</span>
                <span>·</span>
                <span>{summary.longestStreak}d {lang === 'zh' ? '连击' : 'STREAK'}</span>
              </div>
            </div>

            {renderVermilionEfficiencyBlock(true)}

            <div style={{ borderTop: ruleBlack, paddingTop: '10px' }}>
              <div
                style={{
                  fontFamily: CARD_FONT_MONO,
                  fontSize: '10px',
                  fontWeight: 800,
                  color: vermilion,
                  letterSpacing: '0.1em',
                }}
              >
                04 / LV.{String(cultivation.current.level).padStart(2, '0')} · {realmTitle}
              </div>
              <div style={{ fontSize: '20px', fontWeight: 900, letterSpacing: '-0.02em', marginTop: '2px' }}>
                {realmLabel} · {archetypeTitle}
              </div>
              <div style={{ fontFamily: CARD_FONT_MONO, fontSize: '11px', color: '#44403C', marginTop: '4px' }}>
                ≈ {insights.funEquivalents.novelsRead.toLocaleString('en-US')}{' '}
                {lang === 'zh' ? insights.funEquivalents.novelReferenceZh : insights.funEquivalents.novelReferenceEn}
                {' · '}
                {formatTokensCompact(insights.funEquivalents.codeLinesApprox, lang)} {lang === 'zh' ? '行代码' : 'LOC'}
              </div>
            </div>
          </div>

          {/* Right 7-col Structured Data Grid */}
          <div
            style={{
              paddingLeft: '24px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            {renderModelBars(true)}

            <div style={{ borderTop: ruleBlack, paddingTop: '12px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontFamily: CARD_FONT_MONO,
                  fontSize: '10px',
                  fontWeight: 800,
                  letterSpacing: '0.12em',
                  marginBottom: '8px',
                }}
              >
                <span>{lang === 'zh' ? '03 / 活跃节律矩阵' : '03 / CADENCE MATRIX'}</span>
                <span style={{ color: vermilion }}>
                  {summary.peakDay
                    ? `${lang === 'zh' ? '峰值' : 'PEAK'} ${formatTokensCompact(summary.peakDay.totalTokens, lang)}`
                    : meta.endDate}
                </span>
              </div>
              <SwissMatrixSvg grid={heatmapGrid} cellSize={12} gap={3.2} />
            </div>
          </div>
        </div>

        {renderColophonFooter()}
      </div>
    );
  }

  // 1:1, 4:5, 9:16 Vertical Swiss Exhibition Print Posters
  return (
    <div style={posterStyle}>
      {renderTopMasthead()}

      {/* Section 01: Monumental Hero Numeral + Vermilion Efficiency Bar */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: isSquare ? '10px' : isTall ? '15px' : '11px',
          flex: 1,
          justifyContent: 'space-between',
          margin: isSquare ? '10px 0 8px' : isTall ? '16px 0 12px' : '12px 0 10px',
        }}
      >
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontFamily: CARD_FONT_MONO,
              fontSize: '10.5px',
              fontWeight: 800,
              letterSpacing: '0.12em',
            }}
          >
            <span>{lang === 'zh' ? '01 / AI TOKEN 消耗总计' : '01 / TOTAL TOKEN VOLUME'}</span>
            <span style={{ color: '#57534E' }}>
              {meta.startDate} — {meta.endDate}
            </span>
          </div>

          <div
            style={{
              fontFamily: CARD_FONT_DISPLAY,
              fontSize:
                formatTokensCompact(summary.totalTokens, lang).length >= 7
                  ? isSquare
                    ? '56px'
                    : isTall
                      ? '66px'
                      : '60px'
                  : isSquare
                    ? lang === 'zh'
                      ? '68px'
                      : '78px'
                    : isTall
                      ? lang === 'zh'
                        ? '82px'
                        : '98px'
                      : lang === 'zh'
                        ? '74px'
                        : '86px',
              fontWeight: 900,
              letterSpacing: '-0.05em',
              lineHeight: 0.92,
              marginTop: '5px',
              fontVariantNumeric: 'tabular-nums',
              whiteSpace: 'nowrap',
            }}
          >
            {formatTokensCompact(summary.totalTokens, lang)}
          </div>
        </div>

        {/* Architectural 3-Column KPI Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            borderTop: ruleBlack,
            borderBottom: ruleBlack,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <div style={{ padding: '8px 10px 8px 0', borderRight: ruleBlack }}>
            <div style={{ fontFamily: CARD_FONT_MONO, fontSize: '9.5px', fontWeight: 700, color: '#57534E' }}>
              {hideCost ? (lang === 'zh' ? '日均' : 'AVG / DAY') : lang === 'zh' ? '估算 API 价值' : 'EST. API VALUE'}
            </div>
            <div style={{ fontFamily: CARD_FONT_MONO, fontSize: '19px', fontWeight: 800, marginTop: '2px' }}>
              {hideCost
                ? formatTokensCompact(insights.avgTokensPerActiveDay, lang)
                : formatUsd(summary.totalCostUsd)}
            </div>
          </div>
          <div style={{ padding: '8px 12px', borderRight: ruleBlack }}>
            <div style={{ fontFamily: CARD_FONT_MONO, fontSize: '9.5px', fontWeight: 700, color: '#57534E' }}>
              {lang === 'zh' ? '活跃天数' : 'ACTIVE DAYS'}
            </div>
            <div style={{ fontFamily: CARD_FONT_MONO, fontSize: '19px', fontWeight: 800, marginTop: '2px' }}>
              {summary.activeDays}d
            </div>
          </div>
          <div style={{ padding: '8px 0 8px 12px' }}>
            <div style={{ fontFamily: CARD_FONT_MONO, fontSize: '9.5px', fontWeight: 700, color: '#57534E' }}>
              {lang === 'zh' ? '最长连击' : 'BEST STREAK'}
            </div>
            <div style={{ fontFamily: CARD_FONT_MONO, fontSize: '19px', fontWeight: 800, marginTop: '2px', color: vermilion }}>
              {summary.longestStreak}d
            </div>
          </div>
        </div>

        {/* Signal Vermilion Cache Savings Block */}
        {renderVermilionEfficiencyBlock(isSquare || !isTall)}

        {/* Section 02 & 03: Side-by-side on 1:1, Stacked on 4:5 and 9:16 */}
        {isSquare ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: '18px' }}>
            <div style={{ borderRight: ruleBlack, paddingRight: '18px' }}>{renderModelBars(true)}</div>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div
                  style={{
                    fontFamily: CARD_FONT_MONO,
                    fontSize: '10px',
                    fontWeight: 800,
                    letterSpacing: '0.12em',
                    marginBottom: '8px',
                  }}
                >
                  {lang === 'zh' ? '03 / 节律矩阵' : '03 / CADENCE'}
                </div>
                <SwissMatrixSvg grid={heatmapGrid} cellSize={9.5} gap={2.5} />
              </div>
              <div style={{ borderTop: ruleBlack, paddingTop: '8px' }}>
                <div style={{ fontFamily: CARD_FONT_MONO, fontSize: '9.5px', fontWeight: 800, color: vermilion }}>
                  04 / LV.{String(cultivation.current.level).padStart(2, '0')} · {realmTitle}
                </div>
                <div style={{ fontSize: '18px', fontWeight: 900 }}>{realmLabel}</div>
              </div>
            </div>
          </div>
        ) : (
          <>
            {renderModelBars(!isTall)}

            <div style={{ borderTop: ruleBlack, paddingTop: '10px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontFamily: CARD_FONT_MONO,
                  fontSize: '10px',
                  fontWeight: 800,
                  letterSpacing: '0.12em',
                  marginBottom: '6px',
                }}
              >
                <span>{lang === 'zh' ? '03 / 活跃热力矩阵' : '03 / ACTIVITY CADENCE'}</span>
                <span style={{ color: vermilion }}>
                  ■ {lang === 'zh' ? '峰值日' : 'PEAK'} {summary.peakDay ? formatTokensCompact(summary.peakDay.totalTokens, lang) : ''}
                </span>
              </div>
              <SwissMatrixSvg grid={heatmapGrid} cellSize={isTall ? 13 : 11.5} gap={isTall ? 3.5 : 2.8} />
            </div>

            <div
              style={{
                borderTop: ruleBlack,
                paddingTop: '10px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: '16px',
              }}
            >
              <div>
                <div style={{ fontFamily: CARD_FONT_MONO, fontSize: '10px', fontWeight: 800, color: vermilion, letterSpacing: '0.1em' }}>
                  04 / LV.{String(cultivation.current.level).padStart(2, '0')} · {realmTitle}
                </div>
                <div style={{ fontSize: isTall ? '23px' : '21px', fontWeight: 900, letterSpacing: '-0.03em', marginTop: '2px' }}>
                  {realmLabel} · {archetypeTitle}
                </div>
                <div style={{ fontFamily: CARD_FONT_MONO, fontSize: '11px', color: '#44403C', marginTop: '3px' }}>
                  ≈ {insights.funEquivalents.novelsRead.toLocaleString('en-US')}{' '}
                  {lang === 'zh' ? insights.funEquivalents.novelReferenceZh : insights.funEquivalents.novelReferenceEn}
                  {' · '}
                  {formatTokensCompact(insights.funEquivalents.codeLinesApprox, lang)} {lang === 'zh' ? '行代码' : 'LOC'}
                </div>
              </div>
              <div style={{ textAlign: 'right', fontFamily: CARD_FONT_MONO, fontSize: '10.5px', color: '#57534E' }}>
                {byTool
                  .slice(0, 3)
                  .map((t) => t.displayName)
                  .join(' / ')}
              </div>
            </div>
          </>
        )}
      </div>

      {renderColophonFooter()}
    </div>
  );
}
