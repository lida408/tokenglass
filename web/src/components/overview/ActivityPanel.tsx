import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { SaveSquare } from '../moments/Studio';
import type { ArtOptions } from '../moments/catalog';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import type { TokenReport } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import { formatExactInt, formatTokensCompact, formatUsd } from '../../utils/format';
import { groupActivity, monthName, shortDay, weekIndex, type Grouping } from './activity';
import { TrendChart } from './TrendChart';

/** Maps daily volumes to 4 Song ink-wash densities (1..4); 0 is empty, 5 is reserved ONLY for peak day(s). */
function inkDropScale(days: { date: string; totalTokens: number }[], peakDate?: string) {
  const maxVal = days.reduce((m, d) => Math.max(m, d.totalTokens), 0);
  const active = days
    .filter((d) => d.totalTokens > 0 && d.date !== peakDate && d.totalTokens < maxVal)
    .map((d) => d.totalTokens)
    .sort((a, b) => a - b);
  const cuts = [0.25, 0.5, 0.78].map((p) => active[Math.floor(active.length * p)] ?? maxVal);
  return (date: string, value: number) => {
    if (value <= 0) return 0;
    if ((peakDate && date === peakDate) || (maxVal > 0 && value >= maxVal)) return 5;
    return 1 + cuts.filter((c) => value >= c).length;
  };
}

export function Activity({
  report,
  lang,
  light,
  hideCost,
  art,
}: {
  art: ArtOptions;
  report: TokenReport;
  lang: Lang;
  light: boolean;
  hideCost: boolean;
}) {
  const zh = lang === 'zh';
  const { summary: s, dailySeries: days } = report;
  const hours = (report.localDetail ?? report).hourlyMatrix;
  const [mode, setMode] = useState<Grouping>('day');
  const [hover, setHover] = useState<number>();
  const [picked, setPicked] = useState<number>();
  const [more, setMore] = useState({ left: false, right: false });
  const container = useRef<HTMLDivElement>(null);
  const hourly = days.length === 1;

  const points = useMemo(
    () =>
      hourly
        ? Array.from({ length: 24 }, (_, i) => {
            const cells = hours.map((row) => row[i]);
            return {
              start: days[0].date,
              end: days[0].date,
              hour: String(i).padStart(2, '0') + ':00',
              tokens: cells.reduce((n, c) => n + c.totalTokens, 0),
              requests: cells.reduce((n, c) => n + c.requests, 0),
              cost: cells.reduce((n, c) => n + c.costUsd, 0),
              unclassified: 0,
              cache: 0,
              active: 0,
            };
          })
        : groupActivity(days, mode),
    [days, mode, hourly, hours],
  );

  const scale = useMemo(() => inkDropScale(days, s.peakDay?.date), [days, s.peakDay?.date]);
  const calendar = mode === 'day' && days.length > 70;
  const offset = days.length ? weekIndex(days[0].date) : 0;
  const columns = Math.ceil((offset + days.length) / 7);
  const peak = days.findIndex((d) => d.date === s.peakDay?.date);
  const peakCol = peak >= 0 ? Math.floor((peak + offset) / 7) : -1;
  const selected = hover ?? picked;
  const active = selected !== undefined ? days[selected] : undefined;
  const date = (key: string) => shortDay(key, lang);
  const amount = (n: number) => formatTokensCompact(n, lang);

  const updateScroll = () => {
    const el = container.current;
    if (!el) return;
    setMore({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };

  useEffect(() => {
    setHover(undefined);
    setPicked(undefined);
    const el = container.current;
    if (!el) return;
    el.scrollLeft = el.scrollWidth;
    const observer = new ResizeObserver(updateScroll);
    observer.observe(el);
    return () => observer.disconnect();
  }, [calendar, days]);

  const months = useMemo(() => {
    const list: { i: number; title: string }[] = [];
    days.forEach((d, i) => {
      if (i > 0 && !d.date.endsWith('-01')) return;
      const col = Math.floor((i + offset) / 7);
      if (columns - col < 2) return;
      const prev = list.at(-1);
      if (prev && col - prev.i < 3) list.pop();
      list.push({
        i: col,
        title:
          (days.length > 370 && (i === 0 || d.date.endsWith('01-01')) ? d.date.slice(0, 4) + ' ' : '') +
          monthName(d.date, lang),
      });
    });
    return list;
  }, [days, offset, columns, lang]);

  function move(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const step: Record<string, number> = {
      ArrowLeft: -7,
      ArrowRight: 7,
      ArrowUp: -1,
      ArrowDown: 1,
      Home: -i,
      End: days.length - 1 - i,
    };
    if (e.key === 'Escape') {
      setPicked(undefined);
      setHover(undefined);
      return;
    }
    if (!(e.key in step)) return;
    e.preventDefault();
    const next = Math.min(days.length - 1, Math.max(0, i + step[e.key]));
    container.current?.querySelector<HTMLButtonElement>('[data-day="' + next + '"]')?.focus();
  }

  const heading = hourly
    ? zh
      ? '今日岁时'
      : 'Today, hour by hour'
    : zh
      ? `岁时纪年 · ${formatExactInt(s.activeDays)} 天活跃 · 最长连续 ${formatExactInt(s.longestStreak)} 天 · 年末 ${formatExactInt(s.currentStreak)} 天`
      : `Chronicle · ${formatExactInt(s.activeDays)} active days · ${formatExactInt(s.longestStreak)}d longest · ${formatExactInt(s.currentStreak)}d current`;

  const label = hourly
    ? zh
      ? '每小时用量'
      : 'Hour by hour'
    : mode === 'week'
      ? zh
        ? '每周合计'
        : 'Weekly total'
      : mode === 'total'
        ? zh
          ? '一路累加'
          : 'Running total'
        : zh
          ? '每日用量'
          : 'Daily volume';

  const noDate = s.undatedTokens ?? 0;

  return (
    <section className="tg-section tg-activity" aria-label={zh ? '岁时纪年' : 'Token activity'}>
      <div className="tg-double-rule" aria-hidden="true" />
      <header className="tg-block-head tg-activity-head">
        <div className="tg-head-title">
          <h2>{heading}</h2>
          <SaveSquare id={hourly ? 'hours' : mode === 'total' ? 'cumulative' : mode} options={art} />
          <SaveSquare id="days" options={art} label={zh ? '纪年' : 'Calendar'} />
        </div>
        {hourly ? (
          <span className="tg-muted">
            {zh ? '时刻取自本机日志' : 'Hours from local logs'} · {report.meta.timeZone}
          </span>
        ) : (
          <div className="tg-segments" aria-label={zh ? '统计粒度' : 'Interval'}>
            {(['day', 'week', 'total'] as const).map((m, i) => (
              <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
                {(zh ? ['每天', '每周', '累计'] : ['Daily', 'Weekly', 'Running'])[i]}
              </button>
            ))}
          </div>
        )}
      </header>

      {calendar ? (
        <>
          <div className="tg-heat-shell">
            <div className="tg-heat-scroll" ref={container} onScroll={updateScroll}>
              <div
                className="tg-heat"
                style={{
                  gridTemplateColumns: 'repeat(' + columns + ', minmax(0, 1fr))',
                  minWidth: columns * 16,
                }}
                onMouseLeave={() => setHover(undefined)}
              >
                {peakCol >= 0 && s.peakDay && (
                  <span
                    className="tg-peak-day-tag"
                    style={{ gridColumn: peakCol + 1, gridRow: 1 }}
                  >
                    {s.peakDay.date.slice(5)}
                  </span>
                )}

                {months.map((m) => (
                  <span
                    key={'g-' + m.i}
                    className="tg-month-guide"
                    aria-hidden="true"
                    style={{ gridColumn: m.i + 1, gridRow: '2 / 9' }}
                  />
                ))}

                {days.map((d, i) => {
                  const text = d.date + ' · ' + formatExactInt(d.totalTokens) + ' Tokens';
                  const level = scale(d.date, d.totalTokens);
                  return (
                    <button
                      key={d.date}
                      data-day={i}
                      data-level={level}
                      tabIndex={i === (picked ?? (peak < 0 ? days.length - 1 : peak)) ? 0 : -1}
                      aria-label={text}
                      aria-pressed={i === picked}
                      className={'tg-ink-dot' + (selected === i ? ' is-focused' : '')}
                      onFocus={() => setHover(i)}
                      onBlur={() => setHover(undefined)}
                      onMouseEnter={() => setHover(i)}
                      onClick={() => {
                        setHover(undefined);
                        setPicked(picked === i ? undefined : i);
                      }}
                      onKeyDown={(e) => move(e, i)}
                      style={{ gridColumn: Math.floor((i + offset) / 7) + 1, gridRow: ((i + offset) % 7) + 2 }}
                    />
                  );
                })}

                <span
                  className="tg-heat-baseline"
                  aria-hidden="true"
                  style={{ gridColumn: `1 / ${columns + 1}`, gridRow: 9 }}
                />

                {months.map((m) => (
                  <span key={m.i} className="tg-month" style={{ gridColumn: m.i + 1, gridRow: 9 }}>
                    {m.title}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="tg-heat-footer">
            {(more.left || more.right) && (
              <div className="tg-scroll-control">
                {[-1, 1].map((dir) => (
                  <button
                    key={dir}
                    aria-label={dir < 0 ? (zh ? '更早' : 'Earlier') : zh ? '更晚' : 'Later'}
                    disabled={dir < 0 ? !more.left : !more.right}
                    onClick={() => container.current?.scrollBy({ left: dir * 330, behavior: 'smooth' })}
                  >
                    {dir < 0 ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
                  </button>
                ))}
              </div>
            )}

            <div className="tg-day-data" aria-live="polite">
              {active ? (
                <>
                  <strong>{active.date}</strong>
                  <span>{formatExactInt(active.totalTokens)} Tokens</span>
                  {!!active.requests && (
                    <span>
                      {formatExactInt(active.requests)} {zh ? '次交互' : 'exchanges'}
                    </span>
                  )}
                  {!!active.cacheReadTokens && (
                    <span>
                      {zh ? '缓存复用 ' : 'From cache '}
                      {amount(active.cacheReadTokens)}
                    </span>
                  )}
                  {!hideCost && !!active.costUsd && <span>≈ {formatUsd(active.costUsd)}</span>}
                </>
              ) : (
                <>
                  <CalendarDays size={13} />
                  <span>
                    {days[0]?.date} — {days.at(-1)?.date}
                  </span>
                  <span className="tg-prompt">{zh ? '点任一墨点，细看当日记录' : 'Select any ink dot to inspect that day'}</span>
                </>
              )}
            </div>

            <div className="tg-scale" aria-label={zh ? '墨色由浅入深，朱砂为峰值日' : 'Ink density low to peak'}>
              <span>{zh ? '浅' : 'Light'}</span>
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <i key={n} data-level={n} className="tg-ink-dot-legend" />
              ))}
              <span>{zh ? '峰值' : 'Peak'}</span>
            </div>
          </div>
        </>
      ) : (
        <>
          <TrendChart
            lang={lang}
            points={points}
            variant={!hourly && mode === 'total' ? 'total' : 'bars'}
            light={light}
            label={label}
          />
          <div className="tg-chart-note">
            <span>
              {!hourly && mode === 'week'
                ? zh
                  ? '每周从周一算到周日，首尾两周可能不满 7 天'
                  : 'Weeks run Mon–Sun; first and last may be partial'
                : points.length
                  ? date(points[0].start) + ' — ' + date(points.at(-1)!.end)
                  : ''}
            </span>
            <span>
              {hourly ? (zh ? '有时刻的合计 ' : 'Timestamped total ') : zh ? '有日期的合计 ' : 'Dated total '}
              {formatExactInt(
                hourly
                  ? points.reduce((n, d) => n + d.tokens, 0)
                  : days.reduce((n, d) => n + d.totalTokens, 0),
              )}
            </span>
          </div>
        </>
      )}

      {noDate > 0 && (
        <p className="tg-undated">
          {zh
            ? `另有 ${amount(noDate)} Tokens 查不到具体日期，只计入总量，未绘于图上。`
            : `Another ${amount(noDate)} tokens carry no date and are excluded from the calendar.`}
        </p>
      )}
    </section>
  );
}
