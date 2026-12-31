import { Fragment } from 'react';
import { CalendarCheck, ChartNoAxesCombined, Clock3, Flame, Info } from 'lucide-react';
import { SaveSquare } from '../moments/Studio';
import type { ArtOptions } from '../moments/catalog';
import type { TokenReport } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import { formatExactInt, formatPercent, formatTokensCompact } from '../../utils/format';
import { durationParts, periodText, splitVolume, streakDates } from './activity';
import { bookLine, cultivationLine } from './phrases';
import { OverviewTrend } from './TrendChart';

export type OverviewProps = {
  report: TokenReport;
  lang: Lang;
  light: boolean;
  hideCost: boolean;
};

export function Summary({
  report,
  lang,
  light,
  onDetails,
  art,
}: OverviewProps & {
  compare: boolean;
  onDetails: () => void;
  art: ArtOptions;
}) {
  const { summary: s, dailySeries: days } = report;
  const account = report.meta.account;
  const zh = lang === 'zh';
  const tok = (n: number) => formatTokensCompact(n, lang);
  const { value, unit } = splitVolume(s.totalTokens, lang);
  const task = s.longestTask;
  const parts = durationParts(task?.durationMs);
  const dates = streakDates(days, s);
  const peak = s.peakDay && splitVolume(s.peakDay.totalTokens, lang);
  const showPeriod = (span: { start: string; end: string } | null) =>
    span ? periodText(span.start, span.end, lang) : zh ? '暂无记录' : 'No records';

  // Top 3 non-OpenClaw tools for the serene hero horizontal share strip
  const heroTools = report.byTool
    .filter((t) => t.tool !== 'openclaw' && t.totalTokens > 0)
    .slice(0, 3)
    .map((t) => ({
      id: t.tool,
      label: t.tool === 'codex' ? 'Codex' : t.displayName,
      share: formatPercent(s.totalTokens > 0 ? t.totalTokens / s.totalTokens : t.tokenShare, 1),
    }));

  const metrics = [
    {
      icon: ChartNoAxesCombined,
      label: zh ? '单日峰值' : 'Peak day',
      content: peak ? (
        <>
          {peak.value}
          <small>{peak.unit}</small>
        </>
      ) : (
        '—'
      ),
      detail: s.peakDay?.date || '—',
      title: s.peakDay ? formatExactInt(s.peakDay.totalTokens) + ' Tokens' : '',
    },
    {
      icon: Clock3,
      label: zh ? '最长任务' : 'Longest task',
      content: parts ? (
        <>
          {parts.h > 0 && (
            <>
              {parts.h}
              <small>{zh ? '小时' : 'h'}</small>
            </>
          )}
          {parts.m > 0 && (
            <>
              {parts.m}
              <small>{zh ? '分' : 'm'}</small>
            </>
          )}
          {!parts.m && !parts.h && (
            <>
              {parts.s || '<1'}
              <small>{zh ? '秒' : 's'}</small>
            </>
          )}
        </>
      ) : (
        '—'
      ),
      detail:
        task?.date ||
        (task?.source === 'account'
          ? zh
            ? 'Codex 官方记录'
            : 'Codex account'
          : zh
            ? '暂无计时记录'
            : 'No timed task'),
      title: task ? formatExactInt(task.durationMs) + ' ms' : '',
    },
    {
      icon: CalendarCheck,
      label: zh ? '最长连续' : 'Longest streak',
      content: (
        <>
          {s.longestStreak}
          <small>{zh ? '天' : s.longestStreak === 1 ? 'day' : 'days'}</small>
        </>
      ),
      detail: showPeriod(dates.longest),
      title: '',
    },
    {
      icon: Flame,
      label: zh ? '当前连续' : 'Current streak',
      content: (
        <>
          {s.currentStreak}
          <small>{zh ? '天' : s.currentStreak === 1 ? 'day' : 'days'}</small>
        </>
      ),
      detail: showPeriod(dates.current),
      title: '',
    },
  ];

  return (
    <section className="tg-summary" aria-label={zh ? '核心指标' : 'Key metrics'}>
      <div className="tg-summary-top">
        <div className="tg-volume">
          <div className="tg-total" title={`${formatExactInt(s.totalTokens)} Tokens`}>
            <span className="tg-total-num">{value}</span>
            {unit && <span className="tg-total-zh-unit">{unit}</span>}
            <span className="tg-total-token-unit">Tokens</span>
          </div>

          <div className="tg-lede">
            <p className="tg-lede-books">{bookLine(s.totalTokens, lang)}</p>
            <p className="tg-lede-realm">{cultivationLine(s.totalTokens, lang)}</p>
          </div>

          <div className="tg-hero-foot">
            <div className="tg-hero-tools">
              {heroTools.length > 0 && !report.meta.selectedTool ? (
                heroTools.map((t, idx) => (
                  <Fragment key={t.id}>
                    {idx > 0 && <span className="tg-dot-sep" aria-hidden="true">·</span>}
                    <span>
                      {t.label} <b>{t.share}</b>
                    </span>
                  </Fragment>
                ))
              ) : (
                <span>{formatExactInt(s.totalTokens)} Tokens</span>
              )}
            </div>

            <div className="tg-hero-tools-actions">
              <button
                className="tg-info"
                onClick={onDetails}
                title={zh ? '数字从哪来，怎么算' : 'How these numbers are counted'}
                aria-label={zh ? '数字从哪来，怎么算' : 'How these numbers are counted'}
              >
                <Info size={14} />
              </button>
              <SaveSquare id="overview" options={art} />
              <SaveSquare id="total" options={art} />
              <SaveSquare id="literature" options={art} label={zh ? '万卷' : 'Scale'} />
              <SaveSquare id="finale" options={art} label={zh ? '岁末' : 'Finale'} />
            </div>
          </div>
        </div>

        <div className="tg-trend-slot">
          {days.length === 1 && account ? (
            <div className="tg-single-source">
              {zh
                ? '官方账号仅按日提供总量。模型拆分、缓存省金与昼夜节律请见下方本机明细。'
                : 'The official account reports daily totals only. See local detail below for models, cache and hours.'}
            </div>
          ) : days.length !== 1 ? (
            <OverviewTrend days={days} peakDay={s.peakDay} lang={lang} light={light} />
          ) : (
            <div className="tg-single-day">
              {[
                [zh ? '首次读入' : 'Fresh input', s.inputTokens],
                [zh ? '缓存复用' : 'From cache', s.cacheReadTokens],
                [zh ? '存入缓存' : 'Saved to cache', s.cacheWriteTokens],
                [zh ? 'AI 写出' : 'AI output', s.outputTokens],
              ].map(([l, n]) => (
                <div key={String(l)}>
                  <span>{l}</span>
                  <b>{tok(Number(n))}</b>
                </div>
              ))}
            </div>
          )}
          {days.length > 1 && <SaveSquare id="trend" options={art} />}
        </div>
      </div>

      <div className="tg-stats">
        {metrics.map(({ icon: Icon, label, content, detail, title }, i) => (
          <div key={label} className="tg-stat" title={title}>
            <div className="tg-stat-head">
              <Icon size={14} strokeWidth={1.45} />
              <span>{label}</span>
              <SaveSquare id={(['peak', 'task', 'longest', 'current'] as const)[i]} options={art} />
            </div>
            <strong>{content}</strong>
            <span className="tg-stat-detail">{detail}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
