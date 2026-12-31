import { CalendarCheck, ChartNoAxesCombined, Clock3, Flame } from 'lucide-react';
import { CardTrend } from '../../overview/TrendChart';
import { getToolLabel } from '@shared/core/pricing';
import { durationLabel, weekIndex, splitVolume } from '../../overview/activity';
import { formatExactInt, formatPercent, formatTokensCompact, formatUsd } from '../../../utils/format';
import { CARD_FONT_DISPLAY, CARD_FONT_SANS, normalizeHandle, truncateText } from '../utils';
import type { ShareCardRenderProps } from '../types';

function peakInkScale(days: { date: string; totalTokens: number }[], peakDate?: string) {
  const maxVal = days.reduce((m, d) => Math.max(m, d.totalTokens), 0);
  const active = days
    .filter((d) => d.totalTokens > 0 && d.date !== peakDate && d.totalTokens < maxVal)
    .map((d) => d.totalTokens)
    .sort((a, b) => a - b);
  const cuts = [0.25, 0.5, 0.78].map((p) => active[Math.floor(active.length * p)] ?? maxVal);
  return (date: string, val: number) => {
    if (val <= 0) return 0;
    if ((peakDate && date === peakDate) || (maxVal > 0 && val >= maxVal)) return 5;
    return 1 + cuts.filter((c) => val >= c).length;
  };
}

/** Song Dynasty monograph profile card with circular ink-drop calendar & classical serif typography. */
export function ActivityCard({ report, lang, width, height, ratio, cardTheme, hideCost, handle }: ShareCardRenderProps) {
  const s = report.summary;
  const zh = lang === 'zh';
  const dark = cardTheme === 'dark';
  const wide = ratio === '16:9';
  const tall = ratio === '9:16';
  const primary = dark ? '#EFEAE0' : '#1E1D1B';
  const secondary = dark ? '#B1ACA2' : '#585249';
  const bg = dark ? '#161817' : '#F4EFE5';
  const line = dark ? '#2E3330' : '#D8CEBD';
  const rule = dark ? '#434945' : '#C2B6A3';
  const accent = dark ? '#D25648' : '#B63B2E';
  const celadon = dark ? '#6DA696' : '#356154';
  const palette = dark
    ? ['rgba(136,174,162,0.12)', '#2F3D39', '#4A605A', '#7D948D', '#CFCBC1', '#D25648']
    : ['rgba(196,208,202,0.34)', '#CED9D4', '#A2B3AC', '#6C7570', '#2E312F', '#B63B2E'];
  const tool = report.meta.selectedTool ? getToolLabel(report.meta.selectedTool) : zh ? '全部工具' : 'All tools';
  const volume = splitVolume(s.totalTokens, lang);
  const data = report.dailySeries.slice(-365);
  const start = data[0]?.date ?? report.meta.startDate;
  const offset = weekIndex(start);
  const columns = Math.ceil((data.length + offset) / 7);
  const heat = peakInkScale(data, s.peakDay?.date);
  const pad = wide ? 40 : tall ? 36 : 38;
  const gap = tall ? 2 : 3;
  const active = data.filter((d) => d.totalTokens > 0).length;
  const year = report.meta.endDate.slice(0, 4) || '2026';

  const metrics = [
    [zh ? '单日峰值' : 'Peak day', s.peakDay ? formatTokensCompact(s.peakDay.totalTokens, lang) : '—', ChartNoAxesCombined],
    [zh ? '最长任务' : 'Longest run', durationLabel(s.longestTask?.durationMs, lang), Clock3],
    [zh ? '最长连续' : 'Longest streak', s.longestStreak + (zh ? ' 天' : ' days'), CalendarCheck],
    [zh ? '当前连续' : 'Current streak', s.currentStreak + (zh ? ' 天' : ' days'), Flame],
  ] as const;

  const lineStyle = '1px solid ' + line;
  const detail = report.localDetail?.summary ?? s;
  const maximum = data.reduce((m, d) => Math.max(m, d.totalTokens), 1);
  const size = Math.min((width - pad * 2 + gap) / Math.max(1, columns) - gap, wide ? 12 : tall ? 10 : 12);
  const dateRange = `${report.meta.startDate.replaceAll('-', '.')} — ${report.meta.endDate.replaceAll('-', '.')}`;

  return (
    <div
      data-testid="activity-share-card"
      style={{
        width,
        height,
        padding: (wide ? 28 : pad) + 'px ' + pad + 'px',
        fontFamily: CARD_FONT_SANS,
        background: bg,
        color: primary,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        fontVariantNumeric: 'tabular-nums',
        boxSizing: 'border-box',
        border: `1px solid ${rule}`,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          paddingBottom: 12,
          borderBottom: `1px solid ${rule}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <span style={{ fontSize: 22, fontWeight: 500, letterSpacing: '0.06em' }}>
            {zh ? '赛博修仙' : 'TokenGlass'}
          </span>
          <span style={{ fontFamily: CARD_FONT_DISPLAY, fontSize: 15, color: secondary }}>{year}</span>
        </div>
        <span style={{ fontSize: 14, color: secondary }}>
          {truncateText(normalizeHandle(handle), 24) || tool}
        </span>
      </div>

      <div style={{ position: 'relative' }}>
        {wide && data.length > 1 && (
          <div style={{ position: 'absolute', right: 0, top: 0 }}>
            <CardTrend days={data} light={!dark} width={410} height={88} />
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <strong
            style={{
              font: '400 ' + (wide ? 64 : tall ? 80 : 76) + 'px/1.08 ' + CARD_FONT_DISPLAY,
              letterSpacing: '-0.02em',
            }}
          >
            {volume.value}
          </strong>
          {volume.unit && <span style={{ fontSize: wide ? 34 : 40 }}>{volume.unit}</span>}
          <span
            style={{
              fontFamily: CARD_FONT_DISPLAY,
              fontSize: wide ? 19 : 22,
              color: secondary,
              letterSpacing: '0.04em',
              marginLeft: 4,
            }}
          >
            Tokens
          </span>
        </div>
        <div style={{ fontSize: 13.5, color: secondary, marginTop: 8 }}>
          {formatExactInt(s.totalTokens)} Tokens
        </div>
      </div>

      {!wide && ratio !== '1:1' && data.length > 1 && (
        <CardTrend days={data} light={!dark} width={width - pad * 2} height={tall ? 138 : 115} />
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(' + (wide ? 4 : 2) + ',1fr)',
          rowGap: tall ? 28 : 18,
          borderTop: lineStyle,
          borderBottom: lineStyle,
          paddingBlock: wide ? 16 : tall ? 30 : 20,
        }}
      >
        {metrics.map(([l, v, Icon], i) => (
          <div key={l} style={i % (wide ? 4 : 2) ? { borderLeft: lineStyle, paddingLeft: wide ? 22 : 30 } : {}}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: wide ? 13.5 : 15, color: secondary }}>
              <Icon size={15} color={celadon} />
              {l}
            </div>
            <div
              style={{
                fontFamily: CARD_FONT_DISPLAY,
                fontSize: wide ? 24 : 30,
                fontWeight: 400,
                marginTop: 5,
              }}
            >
              {v}
            </div>
          </div>
        ))}
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 16, marginBottom: 12 }}>
          <span>{zh ? `岁时纪年 · ${active} 天活跃` : `Chronicle · ${active} active days`}</span>
          <span style={{ color: secondary, fontSize: 13 }}>
            {zh ? `最长连续 ${s.longestStreak} 天 · 年末 ${s.currentStreak} 天` : `${s.longestStreak}d longest · ${s.currentStreak}d current`}
          </span>
        </div>
        {data.length > 70 ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(' + columns + ',1fr)',
              gridTemplateRows: 'repeat(7,' + size + 'px)',
              gap,
              alignItems: 'center',
              justifyItems: 'center',
            }}
          >
            {data.map((d, i) => (
              <div
                key={d.date}
                style={{
                  gridRow: ((i + offset) % 7) + 1,
                  gridColumn: Math.floor((i + offset) / 7) + 1,
                  width: size,
                  height: size,
                  background: palette[heat(d.date, d.totalTokens)],
                  borderRadius: '50%',
                }}
              />
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 6, height: 90, alignItems: 'end', justifyContent: 'space-evenly' }}>
            {data.map((d) => (
              <div
                key={d.date}
                style={{
                  background: d.totalTokens === maximum ? accent : celadon,
                  flex: 1,
                  height: (100 * d.totalTokens) / maximum + '%',
                  borderRadius: 2,
                }}
              />
            ))}
          </div>
        )}
      </div>

      <div
        style={{
          fontFamily: CARD_FONT_DISPLAY,
          fontSize: wide ? 13 : 14,
          color: secondary,
          display: 'flex',
          gap: 14,
          justifyContent: 'space-between',
          alignItems: 'center',
          borderTop: lineStyle,
          paddingTop: wide ? 12 : 16,
        }}
      >
        <span>{dateRange}</span>
        <span>
          {zh ? '缓存命中 ' : 'Cache '}
          {formatPercent(detail.cacheHitRate)}
          {!hideCost && ` · ${formatUsd(detail.cacheSavedUsd)}`}
        </span>
        <span>github.com/lida408/tokenglass</span>
      </div>
    </div>
  );
}
