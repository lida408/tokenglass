import { useMemo, type CSSProperties } from 'react';
import type { ShareCardRenderProps } from '../types';
import {
  CARD_FONT_MONO,
  CARD_FONT_SANS,
  formatCultivationLabel,
  formatPercent,
  formatTokensCompact,
  formatUsd,
  generateGithubSvgCard,
  getDisplayProjects,
  normalizeHandle,
  resolveCultivationStatus,
} from '../utils';

export function GithubProfileCard({
  report,
  ratio,
  width,
  height,
  lang,
  handle,
  privacyMode,
  hideCost,
  cardTheme,
}: ShareCardRenderProps) {
  const isDark = cardTheme === 'dark';
  const isLandscape = ratio === '16:9';
  const isSquare = ratio === '1:1';
  const isTall = ratio === '9:16';

  const cleanHandle = normalizeHandle(handle);
  const { summary, byTool, insights } = report;
  const cultivation = resolveCultivationStatus(summary.totalTokens);
  const projects = getDisplayProjects(report, privacyMode);

  const inlineSvg = useMemo(() => {
    const raw = generateGithubSvgCard(report, {
      theme: cardTheme,
      lang,
      handle,
      privacy: privacyMode,
      hideCost,
    });
    // Strip XML declaration and make SVG responsive to container width while preserving 840:440 aspect ratio
    return raw
      .replace(/^<\?xml[^>]*\?>\s*/i, '')
      .replace(
        '<svg xmlns="http://www.w3.org/2000/svg" width="840" height="440"',
        '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" style="display:block;width:100%;height:auto;"',
      );
  }, [report, cardTheme, lang, handle, privacyMode, hideCost]);

  const bgColor = isDark ? '#010409' : '#F6F8FA';
  const chromeBg = isDark ? '#0D1117' : '#FFFFFF';
  const borderCol = isDark ? '#30363D' : '#D0D7DE';
  const textCol = isDark ? '#E6EDF3' : '#1F2328';
  const mutedCol = isDark ? '#8B949E' : '#656D76';
  const codeBg = isDark ? '#161B22' : '#F6F8FA';
  const accentCol = isDark ? '#3FB950' : '#1A7F37';

  const containerStyle: CSSProperties = {
    width: `${width}px`,
    height: `${height}px`,
    backgroundColor: bgColor,
    color: textCol,
    fontFamily: CARD_FONT_SANS,
    padding: isLandscape ? '22px 30px' : isSquare ? '28px 26px' : isTall ? '34px 26px' : '30px 28px',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    gap: isLandscape ? '10px' : '16px',
    overflow: 'hidden',
  };

  // On 16:9 the standalone 840x440 SVG card is the centerpiece with clean GitHub README header chrome
  if (isLandscape) {
    return (
      <div style={containerStyle}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontFamily: CARD_FONT_MONO,
            fontSize: '12px',
            color: mutedCol,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '999px',
                backgroundColor: accentCol,
                display: 'inline-block',
              }}
            />
            <span style={{ color: textCol, fontWeight: 700 }}>
              {cleanHandle ? `${cleanHandle.slice(1)} / README.md` : 'profile / README.md'}
            </span>
            <span>— tokenglass.svg</span>
          </div>
          <span style={{ color: accentCol }}>npx -y github:lida408/tokenglass export --format svg</span>
        </div>

        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              width: '868px',
              borderRadius: '14px',
              overflow: 'hidden',
              boxShadow: isDark
                ? '0 20px 44px rgba(0, 0, 0, 0.55)'
                : '0 14px 32px rgba(31, 35, 40, 0.12)',
            }}
            dangerouslySetInnerHTML={{ __html: inlineSvg }}
          />
        </div>
      </div>
    );
  }

  // 1:1, 4:5, 9:16 — Full GitHub Profile README Frame Showcase (zero empty space!)
  const repoTitle = cleanHandle
    ? `${cleanHandle.slice(1)} / ${cleanHandle.slice(1)}`
    : 'developer / README.md';

  const badges = [
    {
      k: 'tokens',
      v: formatTokensCompact(summary.totalTokens, lang),
      c: '#10B981',
    },
    {
      k: lang === 'zh' ? '境界' : 'realm',
      v: formatCultivationLabel(cultivation, lang, false),
      c: cultivation.current.color,
    },
    {
      k: hideCost ? 'cache hit' : 'cache saved',
      v: hideCost ? formatPercent(summary.cacheHitRate, 1) : formatUsd(summary.cacheSavedUsd, { compact: true }),
      c: '#2563EB',
    },
    {
      k: 'streak',
      v: `${summary.longestStreak}d`,
      c: '#D97706',
    },
  ];

  return (
    <div style={containerStyle}>
      {/* GitHub Repository README Window Frame */}
      <div
        style={{
          flex: 1,
          backgroundColor: chromeBg,
          border: `1px solid ${borderCol}`,
          borderRadius: '14px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* README Header Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 18px',
            backgroundColor: codeBg,
            borderBottom: `1px solid ${borderCol}`,
            fontFamily: CARD_FONT_MONO,
            fontSize: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ color: accentCol, fontWeight: 800 }}>●</span>
            <span style={{ fontWeight: 700, color: textCol }}>{repoTitle}</span>
            <span style={{ color: mutedCol }}>/ README.md</span>
          </div>
          <span
            style={{
              fontSize: '10.5px',
              color: mutedCol,
              border: `1px solid ${borderCol}`,
              borderRadius: '999px',
              padding: '2px 8px',
            }}
          >
            SVG · 840×440
          </span>
        </div>

        {/* README Body */}
        <div
          style={{
            flex: 1,
            padding: isSquare ? '18px' : '22px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: isSquare ? '14px' : '18px',
          }}
        >
          {/* Profile Intro + Shields Badges */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <div style={{ fontSize: isSquare ? '18px' : '20px', fontWeight: 800, letterSpacing: '-0.02em' }}>
                {lang === 'zh' ? '⚡ AI 编程算力档案' : '⚡ AI Engineering Telemetry'}
              </div>
              <span style={{ fontFamily: CARD_FONT_MONO, fontSize: '11px', color: mutedCol }}>
                {report.meta.endDate}
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {badges.map((b) => (
                <div
                  key={b.k}
                  style={{
                    display: 'inline-flex',
                    borderRadius: '5px',
                    overflow: 'hidden',
                    fontFamily: CARD_FONT_MONO,
                    fontSize: '11px',
                    fontWeight: 700,
                  }}
                >
                  <span style={{ backgroundColor: '#2B3137', color: '#E6EDF3', padding: '3px 7px' }}>
                    {b.k}
                  </span>
                  <span style={{ backgroundColor: b.c, color: '#FFFFFF', padding: '3px 8px' }}>
                    {b.v}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Embedded Standalone GitHub SVG Card */}
          <div
            style={{
              width: '100%',
              borderRadius: '12px',
              overflow: 'hidden',
            }}
            dangerouslySetInnerHTML={{ __html: inlineSvg }}
          />

          {/* Tools & Top Projects (for 4:5 and 9:16) */}
          {!isSquare && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isTall ? '1fr' : '1fr 1fr',
                gap: '12px',
              }}
            >
              <div
                style={{
                  backgroundColor: codeBg,
                  border: `1px solid ${borderCol}`,
                  borderRadius: '10px',
                  padding: '12px 14px',
                }}
              >
                <div
                  style={{
                    fontFamily: CARD_FONT_MONO,
                    fontSize: '10.5px',
                    fontWeight: 700,
                    color: mutedCol,
                    marginBottom: '8px',
                  }}
                >
                  {lang === 'zh' ? '本地 AI 工具栈' : 'LOCAL AI STACK'}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {byTool.slice(0, 5).map((t) => (
                    <span
                      key={t.tool}
                      style={{
                        fontFamily: CARD_FONT_MONO,
                        fontSize: '11px',
                        color: textCol,
                        backgroundColor: chromeBg,
                        border: `1px solid ${borderCol}`,
                        borderRadius: '6px',
                        padding: '3px 8px',
                      }}
                    >
                      {t.displayName} · {formatPercent(t.tokenShare, 0)}
                    </span>
                  ))}
                </div>
              </div>

              <div
                style={{
                  backgroundColor: codeBg,
                  border: `1px solid ${borderCol}`,
                  borderRadius: '10px',
                  padding: '12px 14px',
                }}
              >
                <div
                  style={{
                    fontFamily: CARD_FONT_MONO,
                    fontSize: '10.5px',
                    fontWeight: 700,
                    color: mutedCol,
                    marginBottom: '8px',
                  }}
                >
                  {lang === 'zh'
                    ? `活跃项目${privacyMode ? '（已脱敏）' : ''}`
                    : `TOP PROJECTS${privacyMode ? ' (MASKED)' : ''}`}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  {projects.slice(0, 3).map((p) => (
                    <div
                      key={p.projectHash}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontFamily: CARD_FONT_MONO,
                        fontSize: '11.5px',
                      }}
                    >
                      <span style={{ color: textCol, fontWeight: 600 }}>{p.displayName}</span>
                      <span style={{ color: mutedCol }}>{formatTokensCompact(p.totalTokens, lang)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Copy-Paste CLI & Markdown Embed Box */}
          <div
            style={{
              backgroundColor: codeBg,
              border: `1px solid ${borderCol}`,
              borderRadius: '10px',
              padding: '12px 14px',
              fontFamily: CARD_FONT_MONO,
              fontSize: '11.5px',
              lineHeight: 1.55,
            }}
          >
            <div style={{ color: mutedCol }}>
              $ <span style={{ color: accentCol, fontWeight: 700 }}>npx -y github:lida408/tokenglass export --format svg -o tokenglass.svg</span>
            </div>
            <div style={{ color: textCol, marginTop: '2px' }}>
              ![TokenGlass](./tokenglass.svg)
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
