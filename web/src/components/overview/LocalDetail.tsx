import { SaveSquare } from '../moments/Studio';
import type { ArtOptions } from '../moments/catalog';
import type { TokenReport } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import { formatExactInt, formatTokensCompact } from '../../utils/format';

/** Marks where the official-merged ledger ends and the independent local monograph begins. */
export function SourceLine({ report, lang, art }: { report: TokenReport; lang: Lang; art: ArtOptions }) {
  const zh = lang === 'zh';
  const total = <strong>{formatTokensCompact(report.summary.totalTokens, lang)}</strong>;
  const local = <strong>{formatTokensCompact((report.localDetail ?? report).summary.totalTokens, lang)}</strong>;
  return (
    <div className="tg-source-line">
      <div className="tg-double-rule" aria-hidden="true" />
      <div className="tg-source-line-inner">
        <div className="tg-inline">
          <h2>{zh ? '本机明细' : 'Local detail'}</h2>
          <span className="tg-source-tag">{zh ? '另一本账 · 勿与上方相加' : 'Separate ledger · Do not add'}</span>
          <SaveSquare id="source" options={art} />
        </div>
        <p>
          {zh ? (
            <>
              以上为总账 {total}（Codex 以官方口径为准）；以下为细账 {local}
              ，逐条数自本机日志，故可呈现模型、缓存省金与昼夜节律。两本账记录大体同一批活动，口径不同，数额略有出入属正常。
            </>
          ) : (
            <>
              Above is the headline ledger ({total}, with official Codex totals). Below is the itemised local ledger ({local}),
              counted directly from machine logs for models, cache savings and daily rhythm.
            </>
          )}
        </p>
      </div>
    </div>
  );
}

export function SmallStats({ detail, lang, art }: { detail: TokenReport; lang: Lang; art: ArtOptions }) {
  const zh = lang === 'zh';
  const { summary: s, insights } = detail;
  const items = [
    [zh ? '对话场次' : 'Conversations', formatExactInt(s.totalSessions), zh ? '本机记录到的会话数' : 'Sessions found in local logs'],
    [zh ? '往返交互' : 'Exchanges', formatExactInt(s.totalRequests), zh ? '已识别的模型请求数' : 'Recognised model requests'],
    [zh ? '活跃日均' : 'Per active day', formatTokensCompact(insights.avgTokensPerActiveDay, lang), zh ? '按有用量的日子平均' : 'Averaged over active days'],
    [zh ? '单场均耗' : 'Per conversation', formatTokensCompact(insights.avgTokensPerSession, lang), zh ? '平均每场会话的 Token' : 'Average tokens per session'],
    [zh ? '调用模型' : 'Models used', formatExactInt(detail.byModel.length), zh ? '出现过的模型数' : 'Distinct models seen'],
  ];
  return (
    <section className="tg-small-stats tg-stat-group" aria-label={zh ? '对话概况' : 'Conversation stats'}>
      <SaveSquare id="sessions" options={art} />
      {items.map(([name, n, hint]) => (
        <div key={name} title={hint}>
          <span>{name}</span>
          <strong>{n}</strong>
        </div>
      ))}
    </section>
  );
}
