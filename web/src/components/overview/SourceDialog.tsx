import { useEffect, useRef, useState } from 'react';
import { Check, Database, X } from 'lucide-react';
import { getToolLabel } from '@shared/core/pricing';
import type { ProfileReference, ReportSummary, TokenReport } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import { formatExactInt, formatTokensCompact } from '../../utils/format';
import type { Calendar } from '../../hooks/useTokenReport';
import { SaveSquare } from '../moments/Studio';
import type { ArtOptions } from '../moments/catalog';
import { durationLabel, formatSigned } from './activity';

interface ComparedReport { local: ReportSummary; timeZone: string }
function Compare({ reference: ref, lang, calendar, frozen }: {
  frozen?: ComparedReport;
  reference: ProfileReference;
  lang: Lang;
  calendar: Calendar;
}) {
  const [data,setData] = useState<ComparedReport | undefined>(frozen);
  const [error,setError] = useState(false);
  const zh = lang === 'zh';
  useEffect(() => {
    if (frozen) return;
    const controller = new AbortController();
    void fetch('/api/comparison?calendar=' + encodeURIComponent(calendar), {signal:controller.signal})
      .then(async r => { if (!r.ok) throw Error(); return r.json(); })
      .then(setData)
      .catch(() => {if (!controller.signal.aborted) setError(true);});
    return () => controller.abort();
  },[calendar, frozen]);
  if (!data) return <p className="tg-muted">{error ? zh ? '暂时无法对照，稍后可再试。' : 'The comparison is unavailable right now.' :
    zh ? '正在把时钟拨回截图那一刻，重新清点…' : 'Winding back to the moment of the screenshot and recounting…'}</p>;
  const local = data.local;
  const token = (n:number) => zh && ref.roundingUnit === 10_000_000 && n >= 100_000_000
    ? (n/100_000_000).toLocaleString('en-US',{minimumFractionDigits:1, maximumFractionDigits:1}) + '亿'
    : formatTokensCompact(n,lang);
  const day = (n:number) => String(n) + (zh ? ' 天' : 'd');
  const tolerance = Math.max(1,ref.roundingUnit);
  const rows = [
    { label: zh ? '累计 Token' : 'Total', a:ref.totalTokens, b:local.totalTokens, fmt:token, n:tolerance },
    { label: zh ? '单日峰值' : 'Peak day', a:ref.peakTokens, b:local.peakDay?.totalTokens, fmt:token, n:tolerance },
    { label: zh ? '最长任务' : 'Longest task', a:ref.taskMinutes,
      b:local.longestTask ? Math.floor(local.longestTask.durationMs/60000) : undefined,
      fmt:(v:number) => durationLabel(v*60000,lang), n:1 },
    { label: zh ? '最长连续' : 'Longest streak', a:ref.longestStreak,b:local.longestStreak,fmt:day,n:1 },
    { label: zh ? '当前连续' : 'Current streak', a:ref.currentStreak,b:local.currentStreak,fmt:day,n:1 },
  ];
  const stamp = new Date(ref.asOf).toLocaleString(zh ? 'zh-CN' : 'en-US', { timeZone:data.timeZone, hour12:false });
  return <section className="tg-source-section">
    <h3>{zh ? 'Codex 个人页对照' : 'Codex profile comparison'}</h3>
    <p>{stamp} · {data.timeZone}</p>
    <table><thead><tr>
      <th>{zh ? '指标' : 'Metric'}</th><th>{zh ? '截图' : 'Profile'}</th>
      <th>{zh ? '本机' : 'Local'}</th><th>{zh ? '差额' : 'Delta'}</th>
    </tr></thead><tbody>
      {rows.map((r,i) => {
        const value = r.b;
        const match = value !== undefined && Math.round(value/r.n) === Math.round(r.a/r.n);
        return <tr key={i}><td>{r.label}</td><td>{r.fmt(r.a)}</td><td title={value?.toLocaleString('en-US')}>
          {value === undefined ? '—' : r.fmt(value)}</td><td>{value === undefined ? '—' :
            match ? <span className="tg-match"><Check size={14}/>{zh ? '一致' : 'Match'}</span> :
            i < 2 ? (value < r.a ? '−' : '+') + token(Math.abs(value-r.a)) :
              formatSigned(value-r.a) + (i === 2 ? zh ? ' 分' : 'm' : zh ? ' 天' : 'd')}</td></tr>;
      })}
    </tbody></table>
    <p>{zh ? '「本机」一列清点的是截图那一刻之前的全部 Codex 记录，含命令行和子任务，不含手动补录。截图上的数字已经取整，所以差额只是近似。账号范围、时区和存档是否齐全，也会让两边略有出入。' :
      'The Local column counts every Codex record up to the moment of the screenshot, including command-line runs and subtasks but not manual additions. The screenshot shows rounded figures, so differences are approximate. Account scope, time zones and missing archives can also open small gaps.'}</p>
  </section>;
}

export function SourceDialog({ report, lang, reference, calendar, close, frozen, art }: {
  frozen?: ComparedReport;
  art?: ArtOptions;
  report: TokenReport; lang: Lang; reference?: ProfileReference; calendar: Calendar; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const zh = lang === 'zh';
  const detail = report.localDetail ?? report;
  const { summary: s, meta: m } = detail;
  const account = report.meta.account;
  const exact = account?.summary;
  const codex = m.scannedTools.find(t => t.tool === 'codex')?.diagnostics;
  useEffect(() => {
    const element = dialog.current;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element?.showModal();
    return () => { element?.close(); document.body.style.overflow = previous; };
  }, []);
  const categories = [
    [zh ? '首次读入（非缓存输入）' : 'Fresh input (uncached)',s.inputTokens],
    [zh ? '缓存复用（缓存读取）' : 'From cache (cache reads)',s.cacheReadTokens],
    [zh ? '存入缓存（缓存写入）' : 'Saved to cache (cache writes)',s.cacheWriteTokens],
    [zh ? 'AI 写出（输出，含推理）' : 'AI output (incl. reasoning)',s.outputTokens],
    [zh ? '未分类用量' : 'Unclassified',s.unclassifiedTokens ?? 0],
    [zh ? '累计 Token' : 'Total tokens',s.totalTokens],
  ] as const;
  const dated = detail.dailySeries.reduce((n,d) => n+d.totalTokens,0);
  const rows = [
    [zh ? '有日期的用量' : 'Dated usage',dated],
    [zh ? '无法归到单日' : 'Unplaced usage',s.undatedTokens ?? 0],
    [zh ? '其中手动补录' : 'Manual (included above)',s.manualTokens],
    [zh ? '仅有汇总记录' : 'From rollups',s.rollupTokens],
    [zh ? '时间戳异常，按任务开始时间归类' : 'Dated by turn start',s.turnDatedTokens],
    [zh ? '跨统计边界，未计入' : 'Overlaps range, excluded',s.boundaryTokens],
    [zh ? '有标注的推理 Token（已计入输出）' : 'Reasoning (part of output)',s.reasoningTokens],
    [zh ? '使用相近模型单价估算的 Token' : 'Priced using a fallback rate',s.fallbackPricedTokens],
    [zh ? '有时长记录的已完成任务' : 'Timed completed tasks',s.timedTasks],
  ] as const;
  const diagnostics = codex ? [
    [zh ? '索引中有用量的线程' : 'Indexed threads with usage',codex.indexedThreads],
    [zh ? '匹配到日志的线程' : 'Matched to logs',codex.matchedThreads],
    [zh ? '压缩文件' : 'Compressed logs',codex.compressedFiles],
    [zh ? '归档文件链接' : 'Log links',codex.linkedFiles],
    [zh ? '复用已解析文件' : 'Unchanged logs reused',codex.cacheHits],
    [zh ? '重复用量记录' : 'Repeated usage rows',codex.duplicateRows],
    [zh ? '继承的历史记录' : 'Inherited history rows',codex.inheritedRows],
    [zh ? '按任务时间恢复的子线程' : 'Child threads restored by turn timing',codex.restoredForks],
    [zh ? '仅有汇总的线程' : 'Threads recovered from totals',codex.recoveredThreads],
    [zh ? '缺少部分明细的线程' : 'Partially recovered threads',codex.partialThreads],
    [zh ? '无法确认新增量的子线程，未计入' : 'Unverifiable child totals skipped',codex.skippedForks],
    [zh ? '失效链接，已从其他副本恢复' : 'Broken links recovered from copies',codex.recoveredLinks],
    [zh ? '文件或链接不可读' : 'Unreadable files or links',codex.unreadableFiles],
    [zh ? '缺失的额外目录' : 'Missing extra directories',codex.missingRoots],
    [zh ? '不支持的压缩格式' : 'Unsupported compression',codex.unsupportedCompression],
    [zh ? '无效记录' : 'Malformed rows',codex.malformedRows],
  ] as const : [];
  const formatOfficialTask = (sec: number | null) => {
    if (sec == null) return '—';
    const rem = sec % 60;
    const base = durationLabel(sec * 1000, lang);
    return sec >= 60 && rem > 0 ? base + ' ' + rem + (zh ? ' 秒' : 's') : base;
  };
  const officialStart = report.meta.selectedTool === 'codex'
    ? report.dailySeries.find(d => d.totalTokens > 0)?.date
    : undefined;
  return <dialog ref={dialog} className="tg-dialog" aria-label={zh ? '数字从哪来，怎么算' : 'How these numbers are made'}
      onCancel={close} onClick={e => {if (e.target === e.currentTarget) close();}}>
    <div className="tg-dialog-body">
      <header className="tg-block-head">
        <div className="tg-inline"><h2><Database size={19}/>{zh ? '数字从哪来，怎么算' : 'How these numbers are made'}</h2>{art && <SaveSquare id="source" options={art}/>}</div>
        <button className="tg-icon" aria-label={zh ? '关闭' : 'Close'} onClick={close}><X size={19}/></button>
      </header>
      {!account && report.meta.accountUnavailable && <section className="tg-source-section">
        <h3>{zh ? 'Codex 官方账号 · 这次没连上' : 'Codex account · Not reached this time'}</h3>
        <p>{zh ? '没能读到 Codex 官方账号，手边也没有上次同步的存底，所以这一页改用本机日志。请确认 Codex CLI 已登录，再点刷新重试。' :
          'The official Codex account could not be read, and there was no saved copy to fall back on, so this page uses local logs instead. Check that Codex CLI is signed in, then refresh.'}</p>
      </section>}
      {account && exact && <section className="tg-source-section">
        <h3>{zh ? 'Codex 官方账号 · 全部时间' : 'Codex account · All time'}</h3>
        <p>{account.cached ? zh ? '上次成功同步的存底' : 'Copy from the last successful sync' : zh ? '刚从官方接口读取' : 'Read from the official account'} ·{new Date(account.readAt).toLocaleString(zh ? 'zh-CN' : 'en-US')}</p>
        <dl>{[
          [zh ? '累计 Token' : 'Lifetime tokens',formatExactInt(exact.lifetimeTokens)],
          [zh ? '单日峰值' : 'Peak day',exact.peakDailyTokens == null ? '—' : formatExactInt(exact.peakDailyTokens)],
          [zh ? '最长任务' : 'Longest task',formatOfficialTask(exact.longestRunningTurnSec)],
          [zh ? '最长连续' : 'Longest streak',exact.longestStreakDays == null ? '—' : exact.longestStreakDays + (zh ? ' 天' : ' days')],
          [zh ? '当前连续' : 'Current streak',exact.currentStreakDays == null ? '—' : exact.currentStreakDays + (zh ? ' 天' : ' days')],
          [zh ? '每日用量合计' : 'Total across dated records',formatExactInt(account.datedTokens)],
          ...(account.routedTokens && account.routedTokens > 0
            ? [[zh ? '已排除跨工具重复（经 Codex 路由）' : 'Excluded cross-tool overlap (via Codex)', formatExactInt(account.routedTokens)] as const]
            : []),
        ].map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
        <p>{zh ? '同一笔 Codex 用量，官方和本机各记了一次。总账只取官方的 ' + formatExactInt(account.codexTotal) + ' 个 Token，用它替换本机的 ' +
          formatExactInt(account.localCodexTotal) + ' 个，两者没有相加。官方按天记录（' +
          (officialStart ? '自 ' + officialStart + ' 起，' : '') + '共 ' + formatExactInt(account.bucketCount) +
          ' 天有用量），更早的本机历史仍完整保留在下方「本机明细」里，单独成账。' :
          'The same Codex usage is recorded twice, once officially and once on this computer. The headline takes the official ' + formatExactInt(account.codexTotal) +
          ' tokens in place of the local ' + formatExactInt(account.localCodexTotal) + '; the two are never added. The official record is daily (' +
          (officialStart ? 'from ' + officialStart + ', ' : '') + formatExactInt(account.bucketCount) +
          ' active days). Any earlier local history stays intact under Local detail below, as its own ledger.'}</p>
        {report.meta.selectedTool !== 'codex' && <p>{zh ? '看「全部工具」时，总量、峰值与连续天数由 Codex 官方记录加上其他工具的本机记录合并得出。' +
          (account.routedTokens && account.routedTokens > 0
            ? '其中 ' + formatExactInt(account.routedTokens) + ' 个 Token 是其他工具借道 Codex 发出的，Codex 那边已经记过，这里便不再重复计入。' : '') :
          'Under All tools, totals, peaks and streaks combine the official Codex record with other tools’ local logs.' +
          (account.routedTokens && account.routedTokens > 0
            ? ' Another ' + formatExactInt(account.routedTokens) + ' tokens were sent by other tools through Codex. Codex already counted them, so they are left out here.' : '')}</p>}
      </section>}
      {!account && reference && <Compare lang={lang} calendar={calendar} reference={reference} frozen={frozen}/>}
      <section className="tg-source-section">
        <h3>{account ? zh ? '本机明细 · 另一本账' : 'Local detail · A separate ledger' : zh ? '当前范围' : 'Selected range'}</h3>
        <p>{m.startDate} – {m.endDate} · {m.timeZone || '—'} · {m.selectedTool ? getToolLabel(m.selectedTool) : (zh ? '全部工具' : 'All tools')}</p>
        <dl>{categories.map(([text,value]) => <div key={text}><dt>{text}</dt><dd>{formatExactInt(value)}</dd></div>)}</dl>
        <dl>{rows.filter(([,value],i) => i < 2 || !!value).map(([text,value]) =>
          <div key={text}><dt>{text}</dt><dd>{formatExactInt(value ?? 0)}</dd></div>)}</dl>
        <p>{zh ? '缓存命中率，是 AI 读入的内容里有多大比例来自缓存：缓存读取量除以全部已分类的输入量。AI 思考时用掉的 Token 已算在输出里。有些会话只留下一个总数，我们照实计入总量，不去猜它的输入、输出、命中率或请求数。'
          : 'Cache hit rate is the share of what AI read that came from cache: cache reads divided by all classified input. Tokens spent on reasoning are already inside output. Some sessions left only a total; it counts toward the total, and we do not guess at its input, output, hit rate or requests.'}</p>
        <p>{zh ? '峰值和连续天数只看有确切日期的用量。今天若还没开工，当前连续天数就从昨天往回数，不会因此中断。最长任务取 Codex 单次任务的时长，记在完成的那一天。'
          : 'Peaks and streaks use only usage with a known date. If today is still quiet, the current streak counts back from yesterday rather than breaking. Longest task is the duration of a single Codex task, filed under the day it finished.'}</p>
      </section>
      <section className="tg-source-section">
        <h3>{m.mode === 'demo' ? zh ? '演示数据' : 'Demo samples' : zh ? '本次扫描 · 全部范围' : 'Scan across all dates'}</h3>
        <p>{zh ? '翻到的记录 / 去掉重复后 / 落在当前范围内' : 'Records found / after removing duplicates / in this range'}{formatExactInt(m.totalEventsRaw)} / {m.uniqueEvents === undefined ? '—' : formatExactInt(m.uniqueEvents)} / {formatExactInt(m.totalEventsDeduped)}</p>
        <table><thead><tr><th>{zh ? '来源' : 'Tool'}</th><th>{zh ? '文件' : 'Files'}</th><th>{zh ? '记录' : 'Records'}</th></tr></thead><tbody>
          {m.scannedTools.map(t => <tr key={t.tool}>
            <td>{t.label}{!!t.diagnostics?.unreadableFiles && <small> · {zh ? '部分缺失' : 'Partial'}</small>}
              {t.tool === 'antigravity' && !!t.diagnostics?.recoveredSteps && <small> · {zh ? '恢复 ' + formatExactInt(t.diagnostics.recoveredSteps) + ' 步' : formatExactInt(t.diagnostics.recoveredSteps) + ' recovered'}</small>}
              {t.note && <small> · {t.note}</small>}</td>
            <td>{t.found ? formatExactInt(t.filesScanned) : '—'}</td><td>{t.found ? formatExactInt(t.eventsCount) : '—'}</td>
          </tr>)}
        </tbody></table>
      </section>
      {codex && <section className="tg-source-section">
        <h3>{zh ? 'Codex 扫描明细' : 'Codex diagnostics'}</h3>
        <dl>{diagnostics.map(([text,value]) => <div key={text}><dt>{text}</dt><dd>{formatExactInt(value ?? 0)}</dd></div>)}</dl>
        <p>{zh ? '能逐次清点的，就以逐次记录为准。子线程若只留下总数，又分不清哪些是从上级继承来的，便宁可不计。跨越多天的会话总数，只有当所选范围完整盖住它时才会计入。'
          : 'Where every request was logged, we count request by request. If a child thread left only a total and its inherited share cannot be separated, we leave it out rather than guess. A total spanning several days counts only when the selected range covers all of it.'}</p>
      </section>}
    </div>
  </dialog>;
}
