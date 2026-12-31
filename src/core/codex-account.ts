/**
 * Explicitly enabled, read-only bridge to the signed-in Codex CLI. The only
 * app-server method after the handshake is account/usage/read. No sessions,
 * file names, user input or local reports are sent to the CLI.
 */
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdir, readFile, rename, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { AccountReading } from '../types/report.js';

function number(value: unknown) {
  if (value == null) return null;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('Invalid account counter');
  return value;
}

/** Whitelist only aggregate counts and YYYY-MM-DD. No identities or auth material. */
export function parseAccountReading(raw: unknown, readAt = new Date().toISOString(), cached = false): AccountReading {
  if (!raw || typeof raw !== 'object' || !Number.isFinite(Date.parse(readAt))) throw new Error('Invalid account response');
  const obj = raw as Record<string,unknown>;
  const s = obj.summary as Record<string,unknown> | undefined;
  const lifetimeTokens = number(s?.lifetimeTokens);
  if (!s || lifetimeTokens === null) throw new Error('No account lifetime count');
  const days = new Map<string,number>();
  if (obj.dailyUsageBuckets != null && !Array.isArray(obj.dailyUsageBuckets)) throw new Error('Invalid account days');
  for (const bucket of obj.dailyUsageBuckets ?? []) {
    const key = bucket?.startDate;
    const n = number(bucket?.tokens);
    if (typeof key !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(key) || !Number.isFinite(Date.parse(key)) ||
        new Date(key).toISOString().slice(0,10) !== key || n === null || (days.has(key) && days.get(key)!==n)) {
      throw new Error('Invalid or conflicting account day');
    }
    days.set(key,n);
  }
  const dailyUsageBuckets = [...days].sort(([a],[b]) => a.localeCompare(b)).map(([startDate,tokens])=>({startDate,tokens}));
  return {
    summary: {
      lifetimeTokens, peakDailyTokens: number(s.peakDailyTokens),
      longestRunningTurnSec: number(s.longestRunningTurnSec),
      longestStreakDays: number(s.longestStreakDays), currentStreakDays: number(s.currentStreakDays),
    },
    dailyUsageBuckets, readAt: new Date(readAt).toISOString(), cached,
  };
}

export function readCodexAccount(timeoutMs = 20_000): Promise<AccountReading> {
  return new Promise((resolve,reject) => {
    const app = spawn('codex', ['app-server','--stdio'], { stdio: ['pipe','pipe','ignore'], windowsHide: true });
    let done = false;
    const timer = setTimeout(() => end(), timeoutMs);
    function end(result?:AccountReading) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      app.stdin.end();
      app.kill();
      if (result) resolve(result);
      else reject(new Error('Codex account usage unavailable'));
    }
    const send = (msg: object) => app.stdin.write(JSON.stringify(msg) + '\n');
    app.once('error', () => end());
    app.once('exit', () => end());
    app.stdin.on('error', () => end());
    app.stdout.on('error', () => end());
    const output = createInterface({input:app.stdout,crlfDelay:Infinity});
    let initialized = false;
    output.on('line',line => {
      if (done) return;
      try {
        const msg = JSON.parse(line);
        if (msg.method || ![1,2].includes(msg.id)) return;
        if (msg.error) { end(); return; }
        if (!initialized && msg.id === 1) {
          initialized = true;
          send({method:'initialized'});
          send({id:2,method:'account/usage/read',params:{}});
        } else if (initialized && msg.id === 2) end(parseAccountReading(msg.result));
      } catch { end(); }
    });
    send({id:1,method:'initialize',params:{clientInfo:{name:'tokenglass',title:'TokenGlass',version:'0.1.0'}}});
  });
}

export async function accountWithFallback(cacheDir?:string): Promise<AccountReading | null> {
  const file = cacheDir && path.join(cacheDir, 'codex-account.json');
  try {
    const result = await readCodexAccount();
    if (file) {
      const temp = file + '.' + randomUUID();
      try {
        await mkdir(path.dirname(file),{recursive:true,mode:0o700});
        await writeFile(temp,JSON.stringify(result),{mode:0o600,flag:'wx'});
        await rename(temp,file);
      } catch { await unlink(temp).catch(()=>{}); }
    }
    return result;
  } catch {
    if (!file) return null;
    try {
      const previous=JSON.parse(await readFile(file,'utf8'));
      return parseAccountReading(previous,previous.readAt,true);
    } catch {return null;}
  }
}
