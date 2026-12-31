import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildReport } from '../../src/core/analytics.js';
import { generateDemoReport } from '../../src/core/demo.js';
import { startServer } from '../../src/server.js';
import type { StartedServer } from '../../src/server.js';
import type { TokenReport } from '../../src/types/report.js';

let tmpWebDir = '';
let server: StartedServer | null = null;

beforeAll(async () => {
  tmpWebDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tokenglass-web-'));
  await fsp.writeFile(
    path.join(tmpWebDir, 'index.html'),
    '<!doctype html><html><body><div id="root">TokenGlass</div></body></html>',
    'utf8',
  );
  await fsp.writeFile(
    path.join(tmpWebDir, 'app.js'),
    'console.log("tokenglass");',
    'utf8',
  );

  server = await startServer({
    port: 0,
    mode: 'demo',
    range: 'year',
    webDistDir: tmpWebDir,
  });
});

afterAll(async () => {
  if (server) await server.close();
  if (tmpWebDir) await fsp.rm(tmpWebDir, { recursive: true, force: true });
});

describe('local HTTP API & static server', () => {
  it('serves GET /api/health', async () => {
    const res = await fetch(`${server!.url}/api/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; defaultMode: string };
    expect(body.ok).toBe(true);
    expect(body.defaultMode).toBe('demo');
  });

  it('serves GET /api/report in demo mode with range & privacy params', async () => {
    const res = await fetch(`${server!.url}/api/report?mode=demo&range=30d&privacy=1`);
    expect(res.status).toBe(200);
    const report = (await res.json()) as TokenReport;
    expect(report.version).toBe('1.0');
    expect(report.meta.mode).toBe('demo');
    expect(report.meta.range).toBe('30d');
    expect(report.meta.privacySafe).toBe(true);
    expect(report.dailySeries).toHaveLength(30);
    expect(report.byProject[0].projectName).toBe('project-alpha');
  });

  it('accepts valid POST /api/import and serves it via mode=imported', async () => {
    const sample = generateDemoReport('7d');
    const postRes = await fetch(`${server!.url}/api/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sample),
    });
    expect(postRes.status).toBe(200);
    const postBody = (await postRes.json()) as { ok: boolean; report: TokenReport };
    expect(postBody.ok).toBe(true);
    expect(postBody.report.dailySeries).toHaveLength(7);

    const getRes = await fetch(`${server!.url}/api/report?mode=imported&privacy=1`);
    expect(getRes.status).toBe(200);
    const fetched = (await getRes.json()) as TokenReport;
    expect(fetched.meta.privacySafe).toBe(true);
    expect(fetched.dailySeries).toHaveLength(7);
  });

  it('rejects malformed or invalid POST /api/import payloads with 400', async () => {
    const badJson = await fetch(`${server!.url}/api/import`, {
      method: 'POST',
      body: '{invalid',
    });
    expect(badJson.status).toBe(400);

    const badSchema = await fetch(`${server!.url}/api/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: '9.9', bogus: true }),
    });
    expect(badSchema.status).toBe(400);
  });

  it('serves static web assets, SPA fallback, and blocks path traversal', async () => {
    const htmlRes = await fetch(`${server!.url}/`);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get('content-type')).toContain('text/html');
    expect(await htmlRes.text()).toContain('TokenGlass');

    const jsRes = await fetch(`${server!.url}/app.js`);
    expect(jsRes.status).toBe(200);
    expect(jsRes.headers.get('content-type')).toContain('application/javascript');

    // SPA route fallback
    const spaRes = await fetch(`${server!.url}/share-studio`);
    expect(spaRes.status).toBe(200);
    expect(await spaRes.text()).toContain('TokenGlass');

    // Unknown API route returns 404 JSON
    const api404 = await fetch(`${server!.url}/api/unknown`);
    expect(api404.status).toBe(404);

    // Raw path traversal blocked with 403 (using node:http so client doesn't pre-normalize)
    const travStatus = await new Promise<number>((resolve, reject) => {
      const req = http.get(
        {
          host: server!.host,
          port: server!.port,
          path: '/%2e%2e/%2e%2e/etc/passwd',
        },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        },
      );
      req.on('error', reject);
    });
    expect(travStatus).toBe(403);
  });

  it('invalidates initialReport permanently after refresh=1 so switching ranges never reverts to stale startup data', async () => {
    const tmpHome = await fsp.mkdtemp(path.join(os.tmpdir(), 'tokenglass-refresh-home-'));
    const claudeProj = path.join(tmpHome, '.claude', 'projects', '-Users-dev-liveproj');
    await fsp.mkdir(claudeProj, { recursive: true });
    const nowIso = new Date().toISOString();

    await fsp.writeFile(
      path.join(claudeProj, 'live-sess.jsonl'),
      JSON.stringify({
        type: 'assistant',
        timestamp: nowIso,
        sessionId: 'live-sess',
        requestId: 'live-req-1',
        cwd: '/Users/dev/liveproj',
        message: {
          model: 'claude-sonnet-4-5',
          usage: { input_tokens: 400, output_tokens: 100 },
        },
      }),
      'utf8',
    );

    const staleInitial = buildReport(
      [
        {
          timestamp: nowIso,
          provider: 'anthropic',
          model: 'claude-sonnet-4-5',
          tool: 'claude-code',
          projectHash: 'p-stale',
          projectName: 'stale-proj',
          sessionId: 'stale-sess',
          requestId: 'stale-req',
          inputTokens: 80,
          outputTokens: 20,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          costUsd: 0,
        },
      ],
      [],
      { mode: 'local', range: 'year' },
    );

    const localServer = await startServer({
      port: 0,
      mode: 'local',
      range: 'year',
      homeDir: tmpHome,
      initialReport: staleInitial,
      webDistDir: tmpWebDir,
    });

    try {
      // 1. Before refresh: serves fast-path initialReport (100 tokens)
      const beforeRes = await fetch(`${localServer.url}/api/report?mode=local&range=year`);
      expect(beforeRes.status).toBe(200);
      const beforeReport = (await beforeRes.json()) as TokenReport;
      expect(beforeReport.summary.totalTokens).toBe(100);

      // 2. Manual refresh rescans disk (500 tokens)
      const refreshRes = await fetch(
        `${localServer.url}/api/report?mode=local&range=year&refresh=1`,
      );
      expect(refreshRes.status).toBe(200);
      const refreshed = (await refreshRes.json()) as TokenReport;
      expect(refreshed.summary.totalTokens).toBe(500);

      // 3. Switch range to 30d
      const range30Res = await fetch(`${localServer.url}/api/report?mode=local&range=30d`);
      expect(range30Res.status).toBe(200);
      const range30 = (await range30Res.json()) as TokenReport;
      expect(range30.summary.totalTokens).toBe(500);

      // 4. Switch back to year without refresh=1 -> MUST stay at 500, never revert to 100
      const afterSwitchRes = await fetch(`${localServer.url}/api/report?mode=local&range=year`);
      expect(afterSwitchRes.status).toBe(200);
      const afterSwitch = (await afterSwitchRes.json()) as TokenReport;
      expect(afterSwitch.summary.totalTokens).toBe(500);
    } finally {
      await localServer.close();
      await fsp.rm(tmpHome, { recursive: true, force: true });
    }
  });

  it('enforces loopback hostname and port matching in Origin header for POST /api/import', async () => {
    const sample = JSON.stringify(generateDemoReport('7d'));

    const postWithOrigin = (origin: string) =>
      new Promise<number>((resolve, reject) => {
        const req = http.request(
          {
            hostname: server!.host,
            port: server!.port,
            path: '/api/import',
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(sample),
              Origin: origin,
            },
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on('error', reject);
        req.write(sample);
        req.end();
      });

    // Bound port and Vite dev port 5173 are allowed
    expect(await postWithOrigin(`http://127.0.0.1:${server!.port}`)).toBe(200);
    expect(await postWithOrigin('http://localhost:5173')).toBe(200);

    // Different local port and spoofed localhost suffix must be rejected with 403
    expect(await postWithOrigin('http://localhost:9999')).toBe(403);
    expect(await postWithOrigin('http://127.0.0.1:8080')).toBe(403);
    expect(await postWithOrigin(`http://localhost.evil.com:${server!.port}`)).toBe(403);
  });
});
describe('filtered and reference reports', () => {
  it('keeps the profile reference out of totals, cuts through an hour and respects filter and calendar boundaries', async () => {
    const rows = [
      { tool:'codex' as const, provider:'openai' as const, model:'gpt-5', timestamp:'2026-12-30T16:01:00Z', requestId:'a' },
      { tool:'codex' as const, provider:'openai' as const, model:'gpt-5', timestamp:'2026-12-30T16:06:00Z', requestId:'b' },
      { tool:'claude-code' as const, provider:'anthropic' as const, model:'claude-opus-4-6', timestamp:'2026-12-30T17:00:00Z', requestId:'c' },
    ].map(row => ({...row, sessionId:'session',projectHash:'p',projectName:'private-project',
      inputTokens:400,cacheReadTokens:500,cacheWriteTokens:0,outputTokens:100,costUsd:.01}));
    const now=new Date('2026-12-31T01:00:00Z');
    const srv=await startServer({port:0,privacySafe:true,
      initialScan:{events:rows,scannedTools:[],tasks:[]},
      initialReport:buildReport(rows,[],{now,range:'all',privacySafe:true}),
      reference:{asOf:'2026-12-30T16:03:00Z',totalTokens:99999999,
        taskMinutes:45,peakTokens:5000,longestStreak:132,currentStreak:13,roundingUnit:10},
    });
    try {
      const report=async (suffix:string)=>await (await fetch(srv.url + '/api/report?' + suffix)).json() as TokenReport;
      const filtered=await report('range=all&tool=codex&calendar=UTC');
      expect(filtered.summary.totalTokens).toBe(2000);
      expect(filtered.meta.availableTools).toEqual(['claude-code','codex']);
      expect(filtered.byProject[0].projectName).toBe('project-alpha');
      expect(filtered.summary.peakDay?.date).toBe('2026-12-30');
      expect((await report('range=all&tool=codex&calendar=Asia%2FShanghai')).summary.peakDay?.date).toBe('2026-12-31');
      const other=await report('range=all&tool=claude-code&privacy=0');
      expect(other.summary.totalTokens).toBe(1000);
      expect(other.byProject[0].projectName).toBe('private-project');
      const compared=await (await fetch(srv.url+'/api/comparison')).json() as {local:{totalTokens:number},reference:{totalTokens:number}};
      expect(compared.local.totalTokens).toBe(1000);
      expect(compared.reference.totalTokens).toBe(99999999);
      expect((await fetch(srv.url+'/api/report?tool=invalid')).status).toBe(400);
      expect((await fetch(srv.url+'/api/report?calendar=invalid')).status).toBe(400);
    } finally {await srv.close();}
  });
});
