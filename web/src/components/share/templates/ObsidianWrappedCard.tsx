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
import { pigments } from '../../overview/palette';

const ink = pigments(false);

function splitCompactValue(formatted: string): { digits: string; unit: string } {
  const match = /^([0-9.,]+)([^\d.,]*)$/.exec(formatted);
  if (!match) return { digits: formatted, unit: '' };
  return { digits: match[1], unit: match[2] };
}

function ObsidianHeatmapSvg({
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
  const fills = [
    '#28241F',
    '#564F45',
    '#83796B',
    '#B9AFA0',
    '#C94A38',
  ];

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
            rx={2}
            fill={fills[level] ?? fills[0]}
          />
        )),
      )}
    </svg>
  );
}

export function ObsidianWrappedCard({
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
  const cleanHandle = normalizeHandle(handle);
  const rangeLabel = formatRangeLabel(meta.range, lang);
  const yearLabel = meta.endDate.slice(0, 4);
  const archetypeTitle = lang === 'zh' ? insights.archetype.titleZh : insights.archetype.titleEn;
  const archetypeTagline = lang === 'zh' ? insights.archetype.taglineZh : insights.archetype.taglineEn;

  const { digits: heroDigits, unit: heroUnit } = splitCompactValue(
    formatTokensCompact(summary.totalTokens, lang),
  );
  const isLandscape = ratio === '16:9';
  const isSquare = ratio === '1:1';
  const isTall = ratio === '9:16';

  const topModels = byModel.slice(0, isTall ? 4 : 3);
  const heatmapCols = isLandscape ? 32 : isSquare ? 42 : isTall ? 32 : 40;
  const heatmapGrid = buildHeatmapGrid(dailySeries, heatmapCols);

  const canvasStyle: CSSProperties = {
    width: `${width}px`,
    height: `${height}px`,
    backgroundColor: '#131210',
    color: '#EFE9DE',
    fontFamily: CARD_FONT_SANS,
    position: 'relative',
    overflow: 'hidden',
    boxSizing: 'border-box',
    padding: isLandscape ? '28px 34px' : isSquare ? '24px 28px' : isTall ? '32px 30px' : '24px 30px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
  };

  const glassCardStyle: CSSProperties = {
    backgroundColor: '#1B1917',
    border: '1px solid #2E2A25',
    borderRadius: '8px',
    padding: isLandscape ? '15px 18px' : isTall ? '16px 18px' : '12px 16px',
  };

  const renderMasthead = () => (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'relative',
        zIndex: 2,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div
          style={{
            width: '30px',
            height: '30px',
            borderRadius: '9px',
            backgroundColor: 'rgba(201, 74, 56,0.14)',
            border: '1px solid rgba(201, 74, 56,0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <polygon
              points="12,3 21,12 12,21 3,12"
              stroke="#DB7262"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="12" r="2.5" fill="#DB7262" />
          </svg>
        </div>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                fontFamily: CARD_FONT_DISPLAY,
                fontSize: '15px',
                fontWeight: 700,
                letterSpacing: '-0.02em',
              }}
            >
              TokenGlass
            </span>
            <span
              style={{
                fontFamily: CARD_FONT_MONO,
                fontSize: '10px',
                fontWeight: 700,
                color: '#DB7262',
                backgroundColor: 'rgba(201, 74, 56,0.14)',
                border: '1px solid rgba(201, 74, 56,0.3)',
                borderRadius: '999px',
                padding: '2px 8px',
                letterSpacing: '0.08em',
              }}
            >
              WRAPPED {yearLabel}
            </span>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {cleanHandle && (
          <span
            style={{
              fontFamily: CARD_FONT_MONO,
              fontSize: '12px',
              fontWeight: 600,
              color: '#D8D0C3',
              backgroundColor: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '999px',
              padding: '4px 11px',
            }}
          >
            {truncateText(cleanHandle, 20)}
          </span>
        )}
        <span
          style={{
            fontFamily: CARD_FONT_MONO,
            fontSize: '10.5px',
            fontWeight: 600,
            color: '#AEA699',
            letterSpacing: '0.08em',
          }}
        >
          {rangeLabel}
        </span>
      </div>
    </div>
  );

  const renderModelsBlock = (compact = false) => (
    <div style={glassCardStyle}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: compact ? '10px' : '12px',
        }}
      >
        <span
          style={{
            fontFamily: CARD_FONT_MONO,
            fontSize: '10.5px',
            fontWeight: 700,
            letterSpacing: '0.12em',
            color: '#AEA699',
          }}
        >
          {lang === 'zh' ? '谁出力最多' : 'WHO DID THE WORK'}
        </span>
        <span style={{ fontFamily: CARD_FONT_MONO, fontSize: '10.5px', color: '#8E867B' }}>
          {lang === 'zh' ? `共 ${byModel.length} 款模型` : `${byModel.length} models`}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '9px' : '11px' }}>
        {topModels.length === 0 ? (
          <div style={{ fontSize: '12px', color: '#8E867B' }}>
            {lang === 'zh' ? '这个范围里还没有模型记录' : 'No models recorded in this range'}
          </div>
        ) : (
          topModels.map((m, i) => {
            const color = [ink.cinnabar, ink.indigo, ink.celadon, ink.ochre][i] ?? ink.slate;
            const pct = Math.max(4, Math.min(100, Math.round(m.tokenShare * 100)));
            return (
              <div key={m.model} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    fontSize: '12.5px',
                  }}
                >
                  <span style={{ fontWeight: 600, color: '#EFE9DE' }}>
                    {truncateText(m.displayName, 22)}
                  </span>
                  <span
                    style={{
                      fontFamily: CARD_FONT_MONO,
                      fontSize: '11.5px',
                      color: '#AEA699',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    <strong style={{ color: '#EFE9DE' }}>{formatTokensCompact(m.totalTokens, lang)}</strong>
                    {' · '}
                    {hideCost ? formatPercent(m.tokenShare, 0) : formatUsd(m.costUsd, { compact: true })}
                  </span>
                </div>
                <div
                  style={{
                    height: '6px',
                    width: '100%',
                    borderRadius: '999px',
                    backgroundColor: 'rgba(255,255,255,0.07)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      borderRadius: '999px',
                      backgroundColor: color,
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const renderCacheCallout = () => (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: 'rgba(91, 155, 138, 0.1)',
        border: '1px solid rgba(91, 155, 138, 0.34)',
        borderRadius: '14px',
        padding: isTall ? '12px 16px' : '10px 16px',
      }}
    >
      <div>
        <div
          style={{
            fontFamily: CARD_FONT_MONO,
            fontSize: '10px',
            fontWeight: 700,
            letterSpacing: '0.12em',
            color: '#8FC2B4',
          }}
        >
          {hideCost
            ? lang === 'zh'
              ? '早就记得，不必重读'
              : 'REMEMBERED, NOT RE-READ'
            : lang === 'zh'
              ? 'AI 的好记性，约省下'
              : 'A GOOD MEMORY SAVED ABOUT'}
        </div>
        <div
          style={{
            fontFamily: CARD_FONT_MONO,
            fontSize: isTall ? '26px' : '23px',
            fontWeight: 700,
            color: '#8FC2B4',
            letterSpacing: '-0.03em',
            fontVariantNumeric: 'tabular-nums',
            lineHeight: 1.12,
            marginTop: '2px',
          }}
        >
          {hideCost ? formatPercent(summary.cacheHitRate, 1) : formatUsd(summary.cacheSavedUsd)}
        </div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div
          style={{
            fontFamily: CARD_FONT_MONO,
            fontSize: '13px',
            fontWeight: 700,
            color: '#EFE9DE',
          }}
        >
          {hideCost
            ? formatTokensCompact(summary.cacheReadTokens, lang)
            : formatPercent(summary.cacheHitRate, 1)}
        </div>
        <div style={{ fontSize: '11px', color: '#AEA699' }}>
          {hideCost
            ? lang === 'zh'
              ? '缓存复用 Tokens'
              : 'tokens from cache'
            : lang === 'zh'
              ? '缓存命中率'
              : 'cache hit rate'}
        </div>
      </div>
    </div>
  );

  const renderArchetypeCard = (compact = false) => (
    <div
      style={{
        ...glassCardStyle,
        backgroundColor: '#23201C',
        border: '1px solid #413B33',
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? '6px' : '8px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <span
          style={{
            fontFamily: CARD_FONT_MONO,
            fontSize: '10px',
            fontWeight: 700,
            letterSpacing: '0.1em',
            color: '#C48F58',
          }}
        >
          {lang === 'zh' ? '若以修仙计，相当于' : 'IN CULTIVATION TERMS'}
        </span>
        <span style={{ fontFamily: CARD_FONT_MONO, fontSize: '10.5px', color: '#AEA699' }}>
          {archetypeTitle}
        </span>
      </div>
      <div
        style={{
          fontFamily: CARD_FONT_DISPLAY,
          fontSize: compact ? '20px' : '22px',
          fontWeight: 800,
          letterSpacing: '-0.02em',
          color: '#EFE9DE',
        }}
      >
        {realmLabel}
      </div>
      {!compact && (
        <div style={{ fontSize: '12px', color: '#AEA699', lineHeight: 1.45 }}>
          {truncateText(archetypeTagline, 88)}
        </div>
      )}
      <div
        style={{
          fontFamily: CARD_FONT_MONO,
          fontSize: '11px',
          color: '#D8D0C3',
          paddingTop: '6px',
          borderTop: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        ≈ <span style={{ color: '#DB7262', fontWeight: 700 }}>{insights.funEquivalents.novelsRead.toLocaleString('en-US')}</span>{' '}
        {lang === 'zh' ? insights.funEquivalents.novelReferenceZh : insights.funEquivalents.novelReferenceEn}
        {' · '}
        <span style={{ color: '#C48F58', fontWeight: 700 }}>
          {formatTokensCompact(insights.funEquivalents.codeLinesApprox, lang)}
        </span>{' '}
        {lang === 'zh' ? '行代码' : 'LOC'}
      </div>
    </div>
  );

  const renderFooter = () => (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: '10px',
        borderTop: '1px solid rgba(255,255,255,0.08)',
        position: 'relative',
        zIndex: 2,
      }}
    >
      <div style={{ fontFamily: CARD_FONT_MONO, fontSize: '11px', color: '#8E867B' }}>
        {meta.account
          ? (lang === 'zh' ? '总量取自官方账号 · 明细按本机估算' : 'official total · local detail')
          : (lang === 'zh' ? '全部取自本机记录 · 不需要 API Key' : 'from local records · no API key needed')}
        {privacyMode ? (lang === 'zh' ? ' · 项目名已隐去' : ' · names masked') : ''}
      </div>
      <div
        style={{
          fontFamily: CARD_FONT_MONO,
          fontSize: '11.5px',
          fontWeight: 700,
          color: '#DB7262',
          backgroundColor: 'rgba(201, 74, 56,0.12)',
          border: '1px solid rgba(201, 74, 56,0.3)',
          borderRadius: '8px',
          padding: '4px 10px',
        }}
      >
        npx -y github:lida408/tokenglass
      </div>
    </div>
  );

  // A single hairline frame on flat pine-soot paper; depth comes from the panels, not from light
  const ambientBg = (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 0,
      }}
      aria-hidden="true"
    >
      <rect
        x="10"
        y="10"
        width={width - 20}
        height={height - 20}
        rx="4"
        fill="none"
        stroke="#2E2A25"
        strokeWidth="1"
      />
    </svg>
  );

  // 16:9 Editorial Magazine Spread
  if (isLandscape) {
    return (
      <div style={canvasStyle}>
        {ambientBg}
        {renderMasthead()}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.08fr 1fr',
            gap: '22px',
            alignItems: 'stretch',
            position: 'relative',
            zIndex: 2,
            flex: 1,
            margin: '16px 0 12px',
          }}
        >
          {/* Left Column: Hero Counter + Cache Saved + Archetype */}
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
            <div>
              <div
                style={{
                  fontFamily: CARD_FONT_MONO,
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '0.14em',
                  color: '#AEA699',
                }}
              >
                {lang === 'zh' ? '一共用了多少 Token' : 'TOKENS IN ALL'}
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: '6px',
                  marginTop: '2px',
                  lineHeight: 0.98,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span
                  style={{
                    fontFamily: CARD_FONT_DISPLAY,
                    fontSize: heroDigits.length >= 6 ? '62px' : '82px',
                    fontWeight: 900,
                    letterSpacing: '-0.05em',
                    color: '#EFE9DE',
                  }}
                >
                  {heroDigits}
                </span>
                <span
                  style={{
                    fontFamily: CARD_FONT_DISPLAY,
                    fontSize: heroDigits.length >= 6 ? '40px' : '54px',
                    fontWeight: 800,
                    color: '#DB7262',
                    letterSpacing: '-0.03em',
                  }}
                >
                  {heroUnit}
                </span>
              </div>
              <div
                style={{
                  display: 'flex',
                  gap: '14px',
                  fontFamily: CARD_FONT_MONO,
                  fontSize: '12px',
                  color: '#AEA699',
                  marginTop: '8px',
                }}
              >
                {!hideCost && (
                  <span>
                    {lang === 'zh' ? '约合 ' : 'Est. API '}
                    <strong style={{ color: '#EFE9DE' }}>{formatUsd(summary.totalCostUsd)}</strong>
                  </span>
                )}
                <span>
                  <strong style={{ color: '#EFE9DE' }}>{summary.activeDays}</strong>{' '}
                  {lang === 'zh' ? '活跃天' : 'active days'}
                </span>
                <span>
                  <strong style={{ color: '#EFE9DE' }}>{byTool.length}</strong>{' '}
                  {lang === 'zh' ? '款工具' : 'tools'}
                </span>
              </div>
            </div>

            {renderCacheCallout()}
            {renderArchetypeCard(true)}
          </div>

          {/* Right Column: Mini Heatmap + Top 3 Models */}
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
            <div style={glassCardStyle}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '10px',
                }}
              >
                <span
                  style={{
                    fontFamily: CARD_FONT_MONO,
                    fontSize: '10.5px',
                    fontWeight: 700,
                    letterSpacing: '0.12em',
                    color: '#AEA699',
                  }}
                >
                  {lang === 'zh' ? '日积月累' : 'DAY BY DAY'}
                </span>
                {summary.peakDay && (
                  <span style={{ fontFamily: CARD_FONT_MONO, fontSize: '10.5px', color: '#C48F58' }}>
                    {lang === 'zh' ? '最忙一天 ' : 'Busiest '}
                    {formatTokensCompact(summary.peakDay.totalTokens, lang)}
                  </span>
                )}
              </div>
              <ObsidianHeatmapSvg grid={heatmapGrid} cellSize={9.5} gap={3} />
            </div>

            {renderModelsBlock(true)}
          </div>
        </div>

        {renderFooter()}
      </div>
    );
  }

  // 1:1, 4:5, 9:16 Vertical Editorial Cover Posters
  return (
    <div style={canvasStyle}>
      {ambientBg}
      {renderMasthead()}

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: isSquare ? '10px' : isTall ? '16px' : '11px',
          flex: 1,
          position: 'relative',
          zIndex: 2,
          margin: isSquare ? '10px 0 8px' : isTall ? '16px 0 12px' : '12px 0 10px',
        }}
      >
        {/* Hero Block */}
        <div
          style={{
            display: 'flex',
            flexDirection: isSquare ? 'row' : 'column',
            alignItems: isSquare ? 'flex-end' : 'flex-start',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <div>
            <div
              style={{
                fontFamily: CARD_FONT_MONO,
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.16em',
                color: '#AEA699',
              }}
            >
              {lang === 'zh' ? '一共用了多少 Token' : 'TOKENS IN ALL'}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                gap: '6px',
                lineHeight: 0.94,
                marginTop: '3px',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <span
                style={{
                  fontFamily: CARD_FONT_DISPLAY,
                  fontSize:
                    heroDigits.length >= 6
                      ? isSquare
                        ? '54px'
                        : isTall
                          ? '68px'
                          : '60px'
                      : isSquare
                        ? '70px'
                        : isTall
                          ? '92px'
                          : '76px',
                  fontWeight: 900,
                  letterSpacing: '-0.05em',
                  color: '#EFE9DE',
                }}
              >
                {heroDigits}
              </span>
              <span
                style={{
                  fontFamily: CARD_FONT_DISPLAY,
                  fontSize:
                    heroDigits.length >= 6
                      ? isSquare
                        ? '36px'
                        : isTall
                          ? '44px'
                          : '40px'
                      : isSquare
                        ? '44px'
                        : isTall
                          ? '56px'
                          : '48px',
                  fontWeight: 800,
                  color: '#DB7262',
                }}
              >
                {heroUnit}
              </span>
            </div>
          </div>

          {/* KPI Pills */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              justifyContent: isSquare ? 'flex-end' : 'flex-start',
            }}
          >
            {!hideCost && (
              <div
                style={{
                  fontFamily: CARD_FONT_MONO,
                  fontSize: '12px',
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '10px',
                  padding: '6px 12px',
                }}
              >
                <span style={{ color: '#AEA699' }}>{lang === 'zh' ? '约合 ' : 'Est. '}</span>
                <strong style={{ color: '#EFE9DE' }}>{formatUsd(summary.totalCostUsd)}</strong>
              </div>
            )}
            <div
              style={{
                fontFamily: CARD_FONT_MONO,
                fontSize: '12px',
                backgroundColor: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: '10px',
                padding: '6px 12px',
              }}
            >
              <strong style={{ color: '#EFE9DE' }}>{summary.activeDays}</strong>{' '}
              <span style={{ color: '#AEA699' }}>{lang === 'zh' ? '天活跃' : 'active days'}</span>
            </div>
            <div
              style={{
                fontFamily: CARD_FONT_MONO,
                fontSize: '12px',
                backgroundColor: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: '10px',
                padding: '6px 12px',
              }}
            >
              <strong style={{ color: '#C48F58' }}>{summary.longestStreak}</strong>{' '}
              <span style={{ color: '#AEA699' }}>{lang === 'zh' ? '天最长连续' : 'day streak'}</span>
            </div>
          </div>
        </div>

        {/* Cache Saved Highlight */}
        {renderCacheCallout()}

        {/* Square uses 2-col mid grid; 4:5 and 9:16 stack cleanly */}
        {isSquare ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            {renderModelsBlock(true)}
            {renderArchetypeCard(false)}
          </div>
        ) : (
          <>
            {renderModelsBlock(!isTall)}
            {renderArchetypeCard(false)}
          </>
        )}

        {/* 52-Week Mini Heatmap Sparkgrid */}
        <div style={{ ...glassCardStyle, padding: isTall ? '14px 18px' : '11px 16px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '6px',
            }}
          >
            <span
              style={{
                fontFamily: CARD_FONT_MONO,
                fontSize: '10.5px',
                fontWeight: 700,
                letterSpacing: '0.12em',
                color: '#AEA699',
              }}
            >
              {lang === 'zh' ? '日积月累' : 'DAY BY DAY'}
            </span>
            <span style={{ fontFamily: CARD_FONT_MONO, fontSize: '10.5px', color: '#DB7262' }}>
              {meta.startDate} → {meta.endDate}
            </span>
          </div>
          <ObsidianHeatmapSvg
            grid={heatmapGrid}
            cellSize={isTall ? 11.5 : 9.8}
            gap={isTall ? 3.2 : 2.8}
          />
        </div>
      </div>

      {renderFooter()}
    </div>
  );
}
