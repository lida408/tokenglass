import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as zlib from 'node:zlib';
import {
  applyManualSupplements, buildReport, buildUsageReport, createUsageCache, generateDemoReport,
  generateLocalReport, MODEL_PRICING_MAP, validateImportedReport,
} from '../../src/core/index.js';
import { codexScanner } from '../../src/core/scanners/codex.js';
import { antigravityScanner } from '../../src/core/scanners/extra-tools.js';
import { formatTaskTime, generateMarkdownSummary, generateSocialCaption } from '../../src/cli/format.js';
import { renderDryRunReport } from '../../src/cli/index.js';
import { generateGithubSvgCard } from '../../src/cli/svg-card.js';
import { renderCompactSummary, renderTerminalReceipt, stripAnsi, visibleWidth } from '../../src/cli/terminal.js';
import { groupActivity, streakDates, weekIndex } from '../../web/src/components/overview/activity.js';
import type { AccountReading, TaskTiming, TokenEvent } from '../../src/types/report.js';

const now = new Date('2026-12-30T23:00:00Z');
function ev(timestamp: string, n: number, extra: Partial<TokenEvent> = {}): TokenEvent {
  return {
    timestamp, model: 'gpt-5-codex', tool: 'codex', provider: 'openai', projectHash: 'p0',
    projectName: 'secret-repo', sessionId: 'session', inputTokens: n, outputTokens: 0,
    cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0, ...extra,
  };
}
function task(id: string, completedAt: string, durationMs: number): TaskTiming {
  return {id, completedAt, durationMs, tool:'codex', source:'log'};
}
const base = '2026-12-29T01:00:00Z';
const header = (id = 'thread', extra: Record<string,unknown> = {}) => ({
  timestamp: base, type: 'session_meta', payload: {id, cwd: '/Users/hidden/secret-repo', ...extra},
});
const usage = (n: number) => ({
  input_tokens: n*80, cached_input_tokens:n*60, output_tokens:n*20,
  reasoning_output_tokens:n*10, total_tokens:n*100,
});
function snapshot(total: number, last?: number, timestamp = base) {
  return { timestamp, type:'event_msg', payload:{ type:'token_count', info:{
    total_token_usage: usage(total), last_token_usage:last !== undefined ? usage(last) : undefined,
  } } };
}
const record = (id: string, total: number, last: number) => ({
  timestamp: base, type:'token_usage_record', payload: {
    response_id:id, model:'gpt-6-special', thread_token_usage:usage(total), usage:usage(last),
  },
});
const lines = (...objects: unknown[]) => objects.map(x => JSON.stringify(x)).join('\n');
let home = '';
let dir = '';
beforeEach(async () => {
  home = await mkdtemp(path.join(os.tmpdir(),'tokenglass-accounting-'));
  dir = path.join(home,'.codex','sessions');
  await mkdir(dir,{recursive:true});
});
afterEach(async () => {await rm(home,{recursive:true,force:true});});
const local = () => generateLocalReport({ homeDir:home, now, range:'all', useUtc:true, privacySafe:true });
const scan = () => codexScanner.scan({homeDir:home,platform:process.platform});
const log = (contents: string,name = 'rollout-test.jsonl') => writeFile(path.join(dir,name), contents);

describe('Codex request accounting', () => {
  it('joins per-response and delayed snapshots even when their counters have different baselines', async () => {
    await log(lines(header(),snapshot(100,1),record('a',1,1),snapshot(101,1,'2026-12-29T01:00:06Z'),
      snapshot(101,1),record('b',2,1),snapshot(102,1),record('b',2,1),snapshot(102,1)));
    const r = await local();
    expect(r.summary).toMatchObject({totalTokens:300, inputTokens:60, cacheReadTokens:180, outputTokens:60,
      reasoningTokens:30,totalRequests:3,totalSessions:1});
    expect(r.byModel.find(m=>m.model === 'gpt-6-special')?.totalTokens).toBe(200);
    expect(r.summary.cacheHitRate).toBe(.75);
  });

  it('counts an otherwise unsupported record-only rollout and respects response identity across copies', async () => {
    const content = lines(header(),record('a',1,1),record('b',2,1));
    await log(content);
    await log(content,'a-copy.jsonl');
    expect((await local()).summary).toMatchObject({totalTokens:200,totalRequests:2});
  });

  it('does not count inherited history even when reset timestamps disguise it', async () => {
    await log(lines(header('child',{parent_thread_id:'p',subagent_history_start_ordinal:4}),
      {timestamp:base,type:'event_msg',payload:{type:'task_started',turn_id:'copied'}},
      snapshot(200,100),
      {timestamp:base,type:'event_msg',payload:{type:'task_complete',turn_id:'copied',duration_ms:999999}},
      {timestamp:base,type:'event_msg',payload:{type:'task_started',turn_id:'real'}},
      snapshot(201,1,'2026-12-29T01:00:05Z'),
      {timestamp:'2026-12-29T01:04:00Z',type:'event_msg',payload:{type:'task_complete',turn_id:'real'}}));
    const r=await local();
    expect(r.summary.totalTokens).toBe(100);
    expect(r.summary.longestTask).toMatchObject({durationMs:240000,source:'log'});
    expect(r.summary.timedTasks).toBe(1);
  });

  it('distinguishes an unparented rollout with an ordinal from an actual legacy fork', async () => {
    await log(lines(header('root',{subagent_history_start_ordinal:500}),snapshot(8,8)));
    await log(lines(header('child',{forked_from_id:'root'}),
      snapshot(8,8,'2026-12-29T01:00:00.015Z'),
      {type:'event_msg',timestamp:'2026-12-29T01:00:00.500Z',payload:{type:'task_started',turn_id:'child-task'}},
      snapshot(11,3,'2026-12-29T01:02:00Z')),'fork.jsonl');
    expect((await local()).summary.totalTokens).toBe(1100);
  });

  it('handles a cumulative reset and an explicit gap without inflating the request count',async () => {
    await log(lines(header(),snapshot(50,1),snapshot(2,2),snapshot(3),snapshot(6,1),snapshot(6,1)));
    const r=await local();
    expect(r.summary.totalTokens).toBe(700);
    expect(r.summary.totalRequests).toBe(2);
  });

  it('keeps total-only usage out of categories, cache rate and spend',async () => {
    const obj={timestamp:base,type:'event_msg',payload:{type:'token_count',info:{last_token_usage:{total_tokens:1200}}}};
    await log(lines(header(),obj));
    const r=await local();
    expect(r.summary).toMatchObject({totalTokens:1200,unclassifiedTokens:1200,cacheReadTokens:0,inputTokens:0,
      cacheHitRate:0,totalCostUsd:0});
  });

  it('follows valid archived log links only once, skips broken links and handles gzip',async () => {
    const archive=path.join(home,'archive');
    await mkdir(archive);
    const file=path.join(archive,'rolled.jsonl.gz');
    await writeFile(file,zlib.gzipSync(lines(header(),snapshot(10,10))));
    await symlink(file,path.join(dir,'rolled.jsonl.gz'));
    await symlink(path.join(archive,'gone.jsonl'),path.join(dir,'gone.jsonl'));
    await symlink(dir,path.join(dir,'cycle'),'dir');
    const result=await codexScanner.scan({homeDir:home,platform:process.platform,customPaths:{codex:[dir,archive]}});
    expect(result.events).toHaveLength(1);
    expect(result.status.filesScanned).toBe(1);
    expect(result.status.diagnostics).toMatchObject({linkedFiles:1,unreadableFiles:1,compressedFiles:1});
  });

  it.skipIf(typeof zlib.zstdCompressSync !== 'function')('streams Zstandard, including concatenated frames and a long irrelevant response',async () => {
    const first=lines(header(),{type:'response_item',payload:{text:'x'.repeat(850000)}})+'\n';
    const second=lines(snapshot(15,15));
    await writeFile(path.join(dir,'rollout.jsonl.zst'),Buffer.concat([
      zlib.zstdCompressSync(first),zlib.zstdCompressSync(second),
    ]));
    const result=await scan();
    expect(result.events).toHaveLength(1);
    expect(result.events[0].cacheReadTokens).toBe(900);
    expect(result.status.diagnostics?.unreadableFiles).toBe(0);
  });

  it('reuses unchanged metadata, invalidates edits and excludes unrelated text from disk cache',async () => {
    const cachePath=path.join(home,'cache');
    const ctx={homeDir:home,platform:process.platform,fileCache:createUsageCache(cachePath)};
    await log(lines(header(),{type:'response_item',payload:{text:'TOP-SECRET-MARKER'}},snapshot(1,1)));
    await codexScanner.scan(ctx);
    expect((await codexScanner.scan(ctx)).status.diagnostics?.cacheHits).toBe(1);
    const [f]=await readdir(cachePath);
    const contents=zlib.gunzipSync(await readFile(path.join(cachePath,f))).toString();
    expect(contents).not.toContain('TOP-SECRET-MARKER');
    expect(contents).not.toContain('/Users/hidden');
    await log(lines(header(),snapshot(2,2),snapshot(3,1)));
    const next=await codexScanner.scan(ctx);
    expect(next.status.diagnostics?.cacheHits).toBe(0);
    expect(next.events).toHaveLength(2);
  });

  it('merges overlapping databases once, takes completed task metadata and refuses speculative child totals',async () => {
    const mod='node:sqlite';
    const sqlite=await import(mod).catch(()=>null);
    if (!sqlite) return;
    const cd=path.dirname(dir);
    await mkdir(path.join(cd,'sqlite'));
    for (const [i,root] of [cd,path.join(cd,'sqlite')].entries()) {
      const db=new sqlite.DatabaseSync(path.join(root,'state_5.sqlite'));
      db.exec(`CREATE TABLE threads(id TEXT,model TEXT,cwd TEXT,tokens_used INTEGER,created_at INTEGER,updated_at INTEGER,source TEXT);
        INSERT INTO threads VALUES ('thread','gpt-5','/Users/alice/work',${i?550:700},1785500000,${i?1785512000:1785650000},'vscode');
        INSERT INTO threads VALUES ('child','gpt-5','/Users/alice/work',80000,1785500000,1785500500,'{"subagent":{"thread_spawn":{"parent_thread_id":"thread"}}}');
      `);
      db.close();
    }
    const db=new sqlite.DatabaseSync(path.join(cd,'thread_history_1.sqlite'));
    db.exec(`CREATE TABLE thread_turns(thread_id TEXT,turn_id TEXT,status TEXT,started_at INTEGER,completed_at INTEGER,duration_ms INTEGER);
      INSERT INTO thread_turns VALUES('thread','real','completed',1785500000,1785576500,76500000);
      INSERT INTO thread_turns VALUES('thread','interrupted','interrupted',1785500000,1785600000,100000000);
      INSERT INTO thread_turns VALUES('thread','live','inProgress',1785500000,NULL,NULL);`);
    db.close();
    const r=await local();
    expect(r.summary).toMatchObject({totalTokens:700,unclassifiedTokens:700,undatedTokens:700,
      totalRequests:0,totalSessions:1,peakDay:null,activeDays:0,timedTasks:1});
    expect(r.summary.longestTask?.durationMs).toBe(76500000);
    expect(formatTaskTime(76500000,'zh')).toBe('21 小时 15 分');
    expect(generateMarkdownSummary(r,{lang:'zh'})).toContain('21 小时 15 分');
    expect(JSON.stringify(r)).not.toContain('alice');
    expect(r.meta.scannedTools.find(t => t.tool === 'codex')?.diagnostics?.skippedForks).toBe(1);
  });
});

describe('Calendar integrity', () => {
  it('keeps data older than 730 days in all time, handles leap days and clips to the as-of instant', () => {
    const r=buildReport([ev('2022-01-01T00:00:00Z',11),ev('2024-02-29T00:00:00Z',22),
      ev('2026-12-30T23:00:01Z',55)],[],{range:'all',now,useUtc:true});
    expect(r.meta.startDate).toBe('2022-01-01');
    expect(r.summary.totalTokens).toBe(33);
    expect(r.dailySeries.filter(d=>d.totalTokens).map(d=>d.date)).toEqual(['2022-01-01','2024-02-29']);
    expect(r.dailySeries.length).toBeGreaterThan(1700);
  });
  it('uses the selected day boundary for volume, tasks, active streaks and the hour matrix', () => {
    const raw=[ev('2026-12-29T15:50:00Z',10),ev('2026-12-29T16:02:00Z',20)];
    const tasks=[task('a','2026-12-29T16:02:00Z',120),task('a','2026-12-29T16:02:00Z',120)];
    const r=buildReport(raw,[],{now:new Date('2026-12-30T03:00:00Z'),range:'7d',calendar:'Asia/Shanghai',tasks});
    expect(r.summary).toMatchObject({activeDays:2,longestStreak:2,currentStreak:2,timedTasks:1});
    expect(r.summary.longestTask?.date).toBe('2026-12-30');
    expect(r.hourlyMatrix[3][0].totalTokens).toBe(20);
    expect(streakDates(r.dailySeries,r.summary).current).toEqual({start:'2026-12-29',end:'2026-12-30'});
    expect(buildReport(raw,[],{range:'7d',calendar:'UTC',now}).summary.currentStreak).toBe(1);
  });
  it('does not dump a cross-day summary on the last day or count a partial overlap', () => {
    const e=ev('2026-12-30T01:20:00Z',0,{rollupStart:'2026-12-15T04:00:00Z',unclassifiedTokens:10000});
    const all=buildReport([e],[],{now,useUtc:true,range:'all'});
    expect(all.summary).toMatchObject({totalTokens:10000,undatedTokens:10000,totalRequests:0,activeDays:0});
    const week=buildReport([e],[],{now,useUtc:true,range:'7d'});
    expect(week.summary).toMatchObject({totalTokens:0,boundaryTokens:10000,peakDay:null,currentStreak:0});
  });
  it('keeps supplements separate from factual input, dates and inferred cost', () => {
    const r=buildReport([ev(base,100)],[],{range:'all',now});
    const merged=applyManualSupplements(r,[{id:'s',label:'x',tool:'codex',model:'gpt-5',tokens:700,enabled:true}]).report;
    expect(merged.summary).toMatchObject({totalTokens:800,inputTokens:100,manualTokens:700,unclassifiedTokens:700,
      undatedTokens:700,totalCostUsd:r.summary.totalCostUsd,totalRequests:1});
    expect(merged.dailySeries).toEqual(r.dailySeries);
  });
  it('reconciles all tool filters and dimensions to the last individual demo token', () => {
    const all=generateDemoReport('year',{now});
    expect(validateImportedReport(all)).toBe(all);
    for (const rows of [all.byModel,all.byProvider,all.byTool,all.byProject,all.dailySeries,all.hourlyMatrix.flat()]) {
      expect(rows.reduce((s,d)=>s+d.totalTokens,0)).toBe(all.summary.totalTokens);
    }
    for (const t of all.byTool) {
      const scoped=generateDemoReport('year',{now,tool:t.tool});
      expect(scoped.summary.totalTokens).toBe(t.totalTokens);
      expect(scoped.byTool).toHaveLength(1);
      if (t.tool!=='codex') expect(scoped.summary.longestTask).toBeNull();
    }
    expect(weekIndex('2026-12-28')).toBe(0);
    const weeks=groupActivity(all.dailySeries,'week');
    expect(weeks.every((w,i)=>!i || weekIndex(w.start)===0)).toBe(true);
    expect(weeks.reduce((s,w)=>s+w.tokens,0)).toBe(all.summary.totalTokens);
    expect(groupActivity(all.dailySeries,'total').at(-1)?.tokens).toBe(all.summary.totalTokens);
  });
});
describe('Integrity across sources and server snapshots', () => {
  it('recovers owned turns in migrated subagents, but never the inherited prefix', async () => {
    const {normalizeRollout} = await import('../../src/core/scanners/codex-usage.js');
    const {readRollout} = await import('../../src/core/scanners/codex-rollout.js');
    const old = '2026-12-28T23:45:00Z';
    const own = '2026-12-29T02:03:04Z';
    await log(lines(header('owned',{parent_thread_id:'main',subagent_history_start_ordinal:52}),
      {type:'event_msg',timestamp:base,payload:{type:'task_started',turn_id:'copied',started_at:old}},
      snapshot(1000,50),
      {type:'event_msg',timestamp:base,payload:{type:'task_started',turn_id:'own',started_at:own}},
      snapshot(1002,2)));
    const data=await readRollout(path.join(dir,'rollout-test.jsonl'));
    const rows=normalizeRollout(data,'test.jsonl',{duplicates:0,inherited:0},null,
      {created:new Date(base).toISOString(),updated:'2026-12-29T02:05:00.000Z'});
    expect(rows).toHaveLength(1);
    expect(rows[0].timestamp).toBe(new Date(own).toISOString());
    expect(buildReport(rows,[],{range:'all',now}).summary).toMatchObject({totalTokens:200,turnDatedTokens:200});
  });

  it('keeps independent requests that began before the first filesystem flush',async () => {
    const { normalizeRollout }=await import('../../src/core/scanners/codex-usage.js');
    const {readRollout}=await import('../../src/core/scanners/codex-rollout.js');
    const created='2026-12-29T00:59:56.000Z';
    await log(lines(header('child',{parent_thread_id:'parent'}),
      {type:'event_msg',timestamp:base,payload:{type:'task_started',turn_id:'a',started_at:created}},
      snapshot(2,2,'2026-12-29T01:02:05Z')));
    const data=await readRollout(path.join(dir,'rollout-test.jsonl'));
    expect(normalizeRollout(data,'test.jsonl',{duplicates:0,inherited:0},null,
      {created,updated:'2026-12-29T01:05:00.000Z'})).toHaveLength(1);
  });

  it('matches an uncompressed copy after a broken archive symlink',async () => {
    const stem='rollout-00000000-1111-2222-3333-444444444444.jsonl';
    const id=stem.slice(8,-6);
    await log(lines(header(id),snapshot(2,2)),stem);
    await symlink(path.join(home,'not-mounted',stem+'.zst'),path.join(dir,stem+'.zst'));
    expect((await scan()).status.diagnostics).toMatchObject({recoveredLinks:1,unreadableFiles:0});
  });

  it('does not double count streamed Gemini tokens, cache, tool prompts or thoughts', async () => {
    const gem=path.join(home,'.gemini','tmp','proj','chats');
    await mkdir(gem,{recursive:true});
    const msg={id:'r',type:'gemini',timestamp:base,model:'gemini-2.5-pro',
      tokens:{input:100,output:30,thoughts:10,cached:80,tool:5,total:145}};
    await writeFile(path.join(gem,'session-x.jsonl'),lines({sessionId:'gem'},msg,
      {type:'user',id:'a',timestamp:base,tokens:{input:300}},msg,
      {type:'gemini',id:'b',timestamp:base,usageMetadata:{promptTokenCount:60,cachedContentTokenCount:40,
        candidatesTokenCount:8,thoughtsTokenCount:3,totalTokenCount:68}}));
    const report=await local();
    expect(report.summary).toMatchObject({totalTokens:213,inputTokens:45,cacheReadTokens:120,
      outputTokens:48,reasoningTokens:13,totalRequests:2});
  });

  it('deduplicates OpenCode database + JSON messages and Cursor bubble + conversation totals',async () => {
    const mod='node:sqlite';
    const sqlite=await import(mod).catch(()=>null);
    if (!sqlite?.DatabaseSync || !sqlite.StatementSync?.prototype.iterate) return;
    const root=path.join(home,'.local','share','opencode');
    const messages=path.join(root,'storage','message','s');
    await mkdir(messages,{recursive:true});
    const message={id:'b',sessionID:'s',modelID:'gpt-5',time:{created:base},
      tokens:{input:50,output:10,reasoning:5,total:60},content:'not for export'};
    await writeFile(path.join(messages,'b.json'),JSON.stringify(message));
    const odb=new sqlite.DatabaseSync(path.join(root,'opencode.db'));
    odb.exec('CREATE TABLE message(id TEXT,session_id TEXT,time_created INTEGER,data TEXT)');
    const insert=odb.prepare('INSERT INTO message VALUES (?,?,?,?)');
    for (const id of ['a','b']) insert.run(id,'s',Date.parse(base),JSON.stringify(message));
    odb.close();
    const cur=path.join(home,'cursor.vscdb');
    const db=new sqlite.DatabaseSync(cur);
    db.exec('CREATE TABLE cursorDiskKV(key TEXT PRIMARY KEY,value TEXT)');
    const bubble={createdAt:base,bubbleId:'b',tokenCount:{inputTokens:70,outputTokens:10},content:'not for export'};
    const stmt=db.prepare('INSERT INTO cursorDiskKV VALUES(?,?)');
    stmt.run('bubbleId:c:b',JSON.stringify(bubble));
    stmt.run('composerData:c',JSON.stringify({createdAt:base,usageData:{totalTokens:4000},conversation:[bubble]}));
    stmt.run('composerData:d',JSON.stringify({createdAt:base,usageData:{totalTokens:600}}));
    db.close();
    const report=await generateLocalReport({homeDir:home,range:'all',now,customPaths:{cursor:[cur]}});
    expect(report.byTool.find(r=>r.tool==='opencode')).toMatchObject({totalTokens:120,requests:2});
    expect(report.byTool.find(r=>r.tool==='cursor')).toMatchObject({totalTokens:680,requests:1});
    expect(JSON.stringify(report)).not.toContain('not for export');
  });

  it('matches raw reports when the reference cuts through a single hour', async () => {
    const {indexScan}=await import('../../src/core/report-index.js');
    const stamped = ['2026-12-29T00:00:00Z','2026-12-29T00:01:01Z','2026-12-29T00:10:00Z',
      '2026-12-29T00:20:00Z','2026-12-29T01:02:03Z'];
    const raw=stamped.map((ts,i)=>ev(ts,100,{requestId:'r-'+i,cacheReadTokens:200,outputTokens:50,costUsd:.05}));
    raw.push(raw[0]);
    const cutoff='2026-12-29T00:03:00Z';
    const idx=indexScan({events:raw,tasks:[],scannedTools:[]},now,cutoff);
    expect(idx.events.length).toBe(3);
    for (const calendar of ['UTC','local','Asia/Shanghai'] as const) for (const at of [now,new Date(cutoff)]) {
      const common={range:'all' as const,now:at,calendar};
      const direct=buildReport(raw,[],common);
      const compact=buildReport(idx.events,[],{...common,uniqueEventCount:idx.uniqueCount,originalEventCount:idx.rawCount});
      expect(compact).toEqual(direct);
    }
  });

  it('rejects malformed daily results, negative input and summaries that disagree with the breakdown',() => {
    const r=generateDemoReport('7d',{now});
    expect(()=>validateImportedReport({...r,summary:{...r.summary,inputTokens:-1}})).toThrow(/inputTokens/);
    expect(()=>validateImportedReport({...r,dailySeries:[{date:'garbage'}]})).toThrow(/dailySeries/);
    expect(()=>validateImportedReport({...r,summary:{...r.summary,totalTokens:r.summary.totalTokens+1}})).toThrow(/reconcile/);
  });
});

function pbVarint(n: number): number[] {
  const out: number[] = [];
  let v = n;
  while (v >= 128) {
    out.push((v % 128) | 128);
    v = Math.floor(v / 128);
  }
  out.push(v);
  return out;
}
function pbFieldVarint(field: number, n: number): Buffer {
  return Buffer.from([...pbVarint(field * 8), ...pbVarint(n)]);
}
function pbFieldBytes(field: number, data: Buffer): Buffer {
  return Buffer.concat([Buffer.from([...pbVarint(field * 8 + 2), ...pbVarint(data.length)]), data]);
}

describe('Official account integration, Antigravity DB & CLI regressions', () => {
  const baseAccount = (buckets: { startDate: string; tokens: number }[]): AccountReading => ({
    summary: {
      lifetimeTokens: buckets.reduce((s, b) => s + b.tokens, 0),
      peakDailyTokens: Math.max(...buckets.map(b => b.tokens), 0),
      longestRunningTurnSec: 3600,
      longestStreakDays: buckets.length,
      currentStreakDays: 1,
    },
    dailyUsageBuckets: buckets,
    readAt: '2026-12-31T01:00:00.000Z',
    cached: false,
  });

  it('preserves pre-official OpenClaw viaCodex tokens while stripping overlapping dates', () => {
    const account = baseAccount([
      { startDate: '2026-05-02', tokens: 1_000_000 },
      { startDate: '2026-06-01', tokens: 2_000_000 },
    ]);
    const events: TokenEvent[] = [
      ev('2026-05-02T10:00:00Z', 500_000, { requestId: 'codex-1', sessionId: 'c1' }),
      ev('2026-02-20T10:00:00Z', 200, { tool: 'openclaw', model: 'claude-opus-4-6', provider: 'anthropic', requestId: 'oc-non', sessionId: 'o1' }),
      ev('2026-03-01T10:00:00Z', 500, { tool: 'openclaw', model: 'gpt-5.3-codex', viaCodex: true, requestId: 'oc-pre', sessionId: 'o2' }),
      ev('2026-06-01T10:00:00Z', 300, { tool: 'openclaw', model: 'gpt-5.3-codex', viaCodex: true, requestId: 'oc-post', sessionId: 'o3' }),
    ];
    const report = buildUsageReport(events, [], { range: 'all', now, calendar: 'UTC' }, account);
    expect(validateImportedReport(report)).toBe(report);
    expect(report.summary.totalTokens).toBe(3_000_700);
    expect(report.byTool.find(t => t.tool === 'openclaw')?.totalTokens).toBe(700);
    expect(report.meta.account?.routedTokens).toBe(300);
    // primary.meta.totalEventsDeduped reflects primary events (2 openclaw + 2 official buckets = 4), not local's 4
    expect(report.meta.totalEventsDeduped).toBe(4);
    // avgTokensPerSession divides only non-account session tokens (700 / 2 = 350), never official 3M
    expect(report.insights.avgTokensPerSession).toBe(350);
  });

  it('accepts a next-UTC-day official bucket in evening negative-UTC offsets without rejecting account', () => {
    const eveningEstNow = new Date('2026-12-31T01:00:00.000Z');
    const account = baseAccount([
      { startDate: '2026-12-30', tokens: 100_000 },
      { startDate: '2026-12-31', tokens: 50_000 },
    ]);
    const events = [
      ev('2026-12-30T12:00:00Z', 80_000, { requestId: 'cx-1', sessionId: 's1' }),
      ev('2026-12-30T13:00:00Z', 1_000, { tool: 'claude-code', model: 'claude-opus-5-5', provider: 'anthropic', requestId: 'cc-1', sessionId: 's2' }),
      ev('2026-12-31T02:00:00Z', 9_999, { tool: 'claude-code', model: 'claude-opus-5-5', provider: 'anthropic', requestId: 'cc-future', sessionId: 's3' }),
    ];
    for (const range of ['all', 'year'] as const) {
      const report = buildUsageReport(events, [], { range, now: eveningEstNow, calendar: 'local' }, account);
      expect(report.meta.accountUnavailable).toBeUndefined();
      expect(report.meta.account?.codexTotal).toBe(150_000);
      expect(report.summary.totalTokens).toBe(151_000);
      expect(report.summary.undatedTokens).toBe(0);
      expect(report.meta.generatedAt).toBe(eveningEstNow.toISOString());
      expect(validateImportedReport(report)).toBe(report);
    }
    // Genuinely future buckets (> UTC today) are still rejected safely
    const futureAccount = baseAccount([{ startDate: '2027-01-05', tokens: 50_000 }]);
    const rejected = buildUsageReport(events, [], { range: 'all', now: eveningEstNow, calendar: 'local' }, futureAccount);
    expect(rejected.meta.accountUnavailable).toBe(true);
    expect(rejected.meta.account).toBeUndefined();
  });

  it('compares official Codex longestTask against non-Codex tasks and omits fake 14:00 highlights', () => {
    const account = baseAccount([{ startDate: '2026-12-29', tokens: 2_000_000 }]);
    const events = [
      ev('2026-12-29T10:00:00Z', 500_000, { requestId: 'cx-1', sessionId: 's1', cacheReadTokens: 400_000, outputTokens: 10_000 }),
      ev('2026-12-29T11:00:00Z', 1_000, { tool: 'claude-code', model: 'claude-opus-5-5', provider: 'anthropic', requestId: 'cc-1', sessionId: 's2' }),
    ];
    const tasks: TaskTiming[] = [
      { id: 'cc-long', tool: 'claude-code', completedAt: '2026-12-29T12:00:00Z', durationMs: 5_000_000, source: 'log' },
      { id: 'cx-short', tool: 'codex', completedAt: '2026-12-29T12:00:00Z', durationMs: 3_600_200, source: 'history' },
    ];
    const allReport = buildUsageReport(events, [], { range: 'all', now, useUtc: true, tasks }, account);
    expect(allReport.summary.longestTask).toEqual({ tool: 'claude-code', date: '2026-12-29', durationMs: 5_000_000, source: 'log' });

    const codexOnly = buildUsageReport(events, [], { range: 'all', now, useUtc: true, tools: ['codex'], tasks }, account);
    expect(codexOnly.summary.longestTask).toEqual({ tool: 'codex', date: '2026-12-29', durationMs: 3_600_000, source: 'account' });
    expect(codexOnly.meta.totalEventsDeduped).toBe(1);
    expect(codexOnly.insights.highlightsEn.join(' ')).not.toContain('14:00');
    expect(codexOnly.insights.highlightsEn.join(' ')).not.toContain('1 model(s)');
    expect(codexOnly.insights.highlightsZh.join(' ')).not.toContain('14:00');
    expect(codexOnly.insights.highlightsZh.join(' ')).not.toContain('1 个模型');

    // CLI renderers use localDetail fallback instead of $0 / Codex · Account while keeping official totals
    const receipt = stripAnsi(renderTerminalReceipt(codexOnly, { color: false, lang: 'zh' }));
    for (const row of receipt.trimEnd().split('\n')) expect(visibleWidth(row)).toBe(76);
    expect(receipt).toContain('GPT-5 Codex');
    expect(receipt).toContain('local + codex account');
    expect(receipt).not.toContain('100% local · zero API keys');

    const compact = stripAnsi(renderCompactSummary(codexOnly, 'http://127.0.0.1:4173', { color: false, lang: 'zh' }));
    for (const row of compact.trimEnd().split('\n')) expect(visibleWidth(row)).toBe(76);
    expect(compact).toContain('ACCOUNT + LOCAL');
    expect(compact).not.toContain('100% 本地运行');

    const md = generateMarkdownSummary(codexOnly, { lang: 'en' });
    expect(md).toContain('GPT-5 Codex');
    expect(md).not.toContain('100% locally');

    const caption = generateSocialCaption(codexOnly, { lang: 'en' });
    expect(caption).toContain('GPT-5 Codex');
    expect(caption).not.toContain('Codex · Account');

    const svg = generateGithubSvgCard(codexOnly, { lang: 'en' });
    expect(svg).toContain('GPT-5 Codex');
    expect(svg).toContain('account + local detail');

    const dryRunAccount = renderDryRunReport([], 'zh', true);
    expect(dryRunAccount).not.toContain('0 网络请求');
    expect(dryRunAccount).not.toContain('绝不发起任何外部网络连接');
    expect(dryRunAccount).toContain('--codex-account');
  });

  it('resolves Antigravity gen_metadata models past LIMIT 8 and recovers step_type 23 usage', async () => {
    const mod = 'node:sqlite';
    const sqlite = await import(mod).catch(() => null);
    if (!sqlite?.DatabaseSync) return;
    const convDir = path.join(home, 'ag-root', 'conversations');
    await mkdir(convDir, { recursive: true });
    const db = new sqlite.DatabaseSync(path.join(convDir, 'conv-test-1.db'));
    db.exec('CREATE TABLE steps(idx INTEGER, step_type INTEGER, status INTEGER, metadata BLOB);');
    db.exec('CREATE TABLE gen_metadata(idx INTEGER, data BLOB);');
    const makeMeta = (sec: number, nano: number, code: number, inp: number, out: number, cache: number) =>
      Buffer.concat([
        pbFieldBytes(1, Buffer.concat([pbFieldVarint(1, sec), pbFieldVarint(2, nano)])),
        pbFieldBytes(9, Buffer.concat([
          pbFieldVarint(1, code), pbFieldVarint(2, inp), pbFieldVarint(3, out), pbFieldVarint(5, cache),
        ])),
      ]);
    const makeGen = (code: number, name: string) =>
      pbFieldBytes(1, Buffer.concat([
        pbFieldBytes(4, pbFieldVarint(1, code)),
        pbFieldBytes(19, Buffer.from(name, 'utf8')),
      ]));
    const insStep = db.prepare('INSERT INTO steps VALUES (?,?,?,?)');
    insStep.run(10, 15, 3, makeMeta(1797000000, 123456, 1528, 1000, 200, 5000));
    insStep.run(20, 23, 3, makeMeta(1797000060, 654321, 1669, 2000, 300, 8000));
    insStep.run(30, 23, 3, makeMeta(1797000120, 777777, 1531, 4000, 500, 10000));
    const insGen = db.prepare('INSERT INTO gen_metadata VALUES (?,?)');
    for (let i = 0; i < 12; i++) insGen.run(i, makeGen(1535, 'gemini-4-neon-xhigh'));
    insGen.run(15, makeGen(1528, 'gemini-4-hydrogen'));
    insGen.run(25, makeGen(1669, 'gemini-flash-worker-agy'));
    insGen.run(26, makeGen(1531, 'gemini-4-hydrogen-tiered-xhigh'));
    db.close();
    // Simulate a model-less CHECKPOINT row in transcript.jsonl matching step 30 (code 1531):
    // must NOT poison code 1531 with fallback 'gemini-4-neon', and should be enriched to gemini-4-hydrogen
    const logDir = path.join(home, 'ag-root', 'brain', 'conv-test-1', '.system_generated', 'logs');
    await mkdir(logDir, { recursive: true });
    await writeFile(path.join(logDir, 'transcript.jsonl'), JSON.stringify({
      step_index: 30, type: 'CHECKPOINT', created_at: new Date(1797000120 * 1000).toISOString(),
      input_tokens: 4000, output_tokens: 500, cache_read_tokens: 10000,
    }));

    const res = await antigravityScanner.scan({
      homeDir: home,
      platform: process.platform,
      customPaths: { antigravity: [path.join(home, 'ag-root')] },
    });
    expect(res.events).toHaveLength(3);
    expect(res.events.map(e => [e.model, e.provider]).sort()).toEqual([
      ['gemini-4-hydrogen', 'google'],
      ['gemini-4-hydrogen', 'google'],
      ['gemini-flash-worker-agy', 'google'],
    ]);
    const r = buildReport(res.events, [res.status], { range: 'all', now, useUtc: true });
    expect(r.summary.totalTokens).toBe(31000);
    expect(r.summary.fallbackPricedTokens).toBe(0);
    expect(MODEL_PRICING_MAP.has('gemini-4-neon')).toBe(true);
    expect(MODEL_PRICING_MAP.has('claude-opus-5-5')).toBe(true);
    expect(MODEL_PRICING_MAP.has('gpt-5.3-codex')).toBe(true);
    expect(MODEL_PRICING_MAP.has('gpt-reserve')).toBe(true);
    // Codex diagnostics no longer include Antigravity-only fields
    const cxScan = await scan();
    expect(cxScan.status.diagnostics).not.toHaveProperty('matchedSteps');
    expect(cxScan.status.diagnostics).not.toHaveProperty('recoveredSteps');
  });
});
