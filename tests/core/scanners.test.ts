import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  aiderScanner,
  antigravityScanner,
  claudeCodeScanner,
  clineScanner,
  codexScanner,
  cursorScanner,
  geminiCliScanner,
  kimiCliScanner,
  opencodeScanner,
  qwenCodeScanner,
  rooCodeScanner,
  scanAllLocalTools,
} from '../../src/core/scanners/index.js';
import { deduplicateEvents } from '../../src/core/analytics.js';
import { extractProjectName } from '../../src/core/scanners/utils.js';
import type { ScannerContext } from '../../src/core/scanners/types.js';

let tmpRoot = '';

beforeAll(async () => {
  tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'tokenglass-scanners-'));
});

afterAll(async () => {
  if (tmpRoot) {
    await fsp.rm(tmpRoot, { recursive: true, force: true });
  }
});

function baseCtx(overrides: Partial<ScannerContext> = {}): ScannerContext {
  return {
    homeDir: tmpRoot,
    platform: process.platform,
    ...overrides,
  };
}

describe('local tool scanners', () => {
  it('scans Claude Code JSONL safely and ignores malformed lines & prompt text', async () => {
    const dir = path.join(tmpRoot, 'claude-fixture', '-Users-alice-dev-tokenglass');
    await fsp.mkdir(dir, { recursive: true });
    const file = path.join(dir, 'sess-001.jsonl');
    const lines = [
      'NOT VALID JSON {{{',
      JSON.stringify({
        type: 'assistant',
        timestamp: '2026-04-05T14:00:00.000Z',
        sessionId: 'sess-001',
        requestId: 'req-abc',
        cwd: '/Users/alice/dev/tokenglass',
        message: {
          id: 'msg-1',
          model: 'claude-sonnet-4-5-20250929',
          content: [{ type: 'text', text: 'TOP SECRET PROMPT SHOULD NEVER BE STORED' }],
          usage: {
            input_tokens: 1500,
            cache_creation_input_tokens: 2000,
            cache_read_input_tokens: 40000,
            output_tokens: 600,
          },
        },
      }),
      // Zero-token synthetic record should be ignored
      JSON.stringify({
        type: 'assistant',
        timestamp: '2026-04-05T14:01:00.000Z',
        message: { model: '<synthetic>', usage: { input_tokens: 0, output_tokens: 0 } },
      }),
    ];
    await fsp.writeFile(file, lines.join('\n'), 'utf8');

    const res = await claudeCodeScanner.scan(
      baseCtx({ customPaths: { 'claude-code': [path.join(tmpRoot, 'claude-fixture')] } }),
    );
    expect(res.status.found).toBe(true);
    expect(res.events).toHaveLength(1);
    expect(res.events[0].model).toBe('claude-sonnet-4-5');
    expect(res.events[0].projectName).toBe('tokenglass');
    expect(res.events[0].cacheReadTokens).toBe(40000);
    expect(JSON.stringify(res.events)).not.toContain('TOP SECRET');
  });

  it('scans Codex CLI JSONL, subtracts cached input, and skips duplicate total_token_usage heartbeats', async () => {
    const dir = path.join(tmpRoot, 'codex-fixture', '2026', '04', '05');
    await fsp.mkdir(dir, { recursive: true });
    const file = path.join(dir, 'rollout-1.jsonl');
    const lines = [
      JSON.stringify({
        timestamp: '2026-04-05T15:00:00.000Z',
        type: 'session_meta',
        payload: { session_id: 'codex-s1', cwd: '/Users/alice/code/vector-forge' },
      }),
      JSON.stringify({
        timestamp: '2026-04-05T15:00:01.000Z',
        type: 'turn_context',
        payload: { model: 'gpt-5-codex', cwd: '/Users/alice/code/vector-forge' },
      }),
      JSON.stringify({
        timestamp: '2026-04-05T15:00:10.000Z',
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: {
            total_token_usage: {
              input_tokens: 10000,
              cached_input_tokens: 7000,
              output_tokens: 800,
              reasoning_output_tokens: 300,
              total_tokens: 10800,
            },
            last_token_usage: {
              input_tokens: 10000,
              cached_input_tokens: 7000,
              output_tokens: 800,
              reasoning_output_tokens: 300,
              total_tokens: 10800,
            },
          },
        },
      }),
      // Duplicate heartbeat with identical total_token_usage — must be skipped!
      JSON.stringify({
        timestamp: '2026-04-05T15:00:11.000Z',
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: {
            total_token_usage: {
              input_tokens: 10000,
              cached_input_tokens: 7000,
              output_tokens: 800,
              reasoning_output_tokens: 300,
              total_tokens: 10800,
            },
            last_token_usage: {
              input_tokens: 10000,
              cached_input_tokens: 7000,
              output_tokens: 800,
              reasoning_output_tokens: 300,
              total_tokens: 10800,
            },
          },
        },
      }),
    ];
    await fsp.writeFile(file, lines.join('\n'), 'utf8');

    const res = await codexScanner.scan(
      baseCtx({ customPaths: { codex: [path.join(tmpRoot, 'codex-fixture')] } }),
    );
    expect(res.status.found).toBe(true);
    expect(res.events).toHaveLength(1);
    expect(res.events[0].inputTokens).toBe(3000); // 10000 - 7000 cached
    expect(res.events[0].cacheReadTokens).toBe(7000);
    expect(res.events[0].outputTokens).toBe(800);
    expect(res.events[0].projectName).toBe('vector-forge');
  });

  it('scans Gemini CLI chat sessions with tokens and thoughts', async () => {
    const dir = path.join(tmpRoot, 'gemini-fixture', 'projhash123', 'chats');
    await fsp.mkdir(dir, { recursive: true });
    await fsp.writeFile(
      path.join(dir, 'session-2026-04-05.json'),
      JSON.stringify({
        sessionId: 'gem-1',
        projectHash: 'projhash123',
        startTime: '2026-04-05T16:00:00.000Z',
        lastUpdated: '2026-04-05T16:10:00.000Z',
        messages: [
          {
            id: 'm1',
            timestamp: '2026-04-05T16:05:00.000Z',
            type: 'gemini',
            model: 'gemini-2.5-pro',
            tokens: {
              input: 12000,
              output: 900,
              cached: 8000,
              thoughts: 400,
              tool: 0,
              total: 13300, // input(12000) includes cached(8000) -> 12000+900+400 = 13300
            },
          },
        ],
      }),
      'utf8',
    );

    const res = await geminiCliScanner.scan(
      baseCtx({ customPaths: { 'gemini-cli': [path.join(tmpRoot, 'gemini-fixture')] } }),
    );
    expect(res.status.found).toBe(true);
    expect(res.events).toHaveLength(1);
    expect(res.events[0].provider).toBe('google');
    expect(res.events[0].inputTokens).toBe(4000);
    expect(res.events[0].cacheReadTokens).toBe(8000);
    expect(res.events[0].outputTokens).toBe(1300);
  });

  it('scans OpenCode message JSONs with nested cache counts', async () => {
    const dir = path.join(tmpRoot, 'opencode-fixture', 'storage', 'message', 'ses_01');
    await fsp.mkdir(dir, { recursive: true });
    await fsp.writeFile(
      path.join(dir, 'msg_01.json'),
      JSON.stringify({
        id: 'msg_01',
        sessionID: 'ses_01',
        modelID: 'deepseek-r1',
        time: { created: 1775400000000, completed: 1775400010000 },
        path: { cwd: '/Users/alice/repos/agent-mesh' },
        tokens: {
          input: 4500,
          output: 1200,
          reasoning: 800,
          cache: { read: 15000, write: 500 },
        },
      }),
      'utf8',
    );

    const res = await opencodeScanner.scan(
      baseCtx({ customPaths: { opencode: [path.join(tmpRoot, 'opencode-fixture')] } }),
    );
    expect(res.status.found).toBe(true);
    expect(res.events).toHaveLength(1);
    expect(res.events[0].model).toBe('deepseek-r1');
    expect(res.events[0].outputTokens).toBe(2000);
    expect(res.events[0].cacheReadTokens).toBe(15000);
    expect(res.events[0].projectName).toBe('agent-mesh');
  });

  it('scans Cursor SQLite state.vscdb safely in read-only mode', async () => {
    const dbPath = path.join(tmpRoot, 'cursor-state.vscdb');
    let created = false;
    try {
      const modName = 'node:sqlite';
      const sqliteMod = (await import(modName)) as {
        DatabaseSync?: new (p: string) => { exec(sql: string): void; close(): void };
      };
      if (sqliteMod?.DatabaseSync) {
        const db = new sqliteMod.DatabaseSync(dbPath);
        db.exec(`CREATE TABLE cursorDiskKV (key TEXT PRIMARY KEY, value TEXT);`);
        const bubbleVal = JSON.stringify({
          createdAt: '2026-04-06T20:00:00.000Z',
          modelInfo: { modelName: 'claude-opus-4-6' },
          tokenCount: { inputTokens: 6000, outputTokens: 1500, cacheReadTokens: 20000 },
          workspacePath: '/Users/alice/dev/pulse-studio',
        });
        db.exec(
          `INSERT INTO cursorDiskKV (key, value) VALUES ('bubbleId:comp1:b1', '${bubbleVal.replace(/'/g, "''")}');`,
        );
        db.close();
        created = true;
      }
    } catch {
      try {
        const bubbleVal = JSON.stringify({
          createdAt: '2026-04-06T20:00:00.000Z',
          modelInfo: { modelName: 'claude-opus-4-6' },
          tokenCount: { inputTokens: 6000, outputTokens: 1500, cacheReadTokens: 20000 },
          workspacePath: '/Users/alice/dev/pulse-studio',
        }).replace(/'/g, "''");
        execFileSync('sqlite3', [
          dbPath,
          `CREATE TABLE cursorDiskKV (key TEXT PRIMARY KEY, value TEXT); INSERT INTO cursorDiskKV VALUES ('bubbleId:comp1:b1', '${bubbleVal}');`,
        ]);
        created = fs.existsSync(dbPath);
      } catch {
        created = false;
      }
    }

    if (!created) return;

    const res = await cursorScanner.scan(
      baseCtx({ customPaths: { cursor: [dbPath] } }),
    );
    expect(res.status.found).toBe(true);
    expect(res.events).toHaveLength(1);
    expect(res.events[0].tool).toBe('cursor');
    expect(res.events[0].model).toBe('claude-opus-4-6');
    expect(res.events[0].projectName).toBe('pulse-studio');
  });

  it('scans Cline & Roo Code ui_messages.json and taskHistory.json without double counting', async () => {
    const clineRoot = path.join(tmpRoot, 'cline-fixture');
    await fsp.mkdir(path.join(clineRoot, 'tasks', 'task-1'), { recursive: true });
    await fsp.mkdir(path.join(clineRoot, 'state'), { recursive: true });

    await fsp.writeFile(
      path.join(clineRoot, 'tasks', 'task-1', 'ui_messages.json'),
      JSON.stringify([
        {
          ts: 1775400500000,
          say: 'api_req_started',
          text: JSON.stringify({
            tokensIn: 3000,
            tokensOut: 700,
            cacheWrites: 1000,
            cacheReads: 12000,
            cost: 0.04,
            model: 'claude-sonnet-4-5',
          }),
        },
      ]),
      'utf8',
    );
    await fsp.writeFile(
      path.join(clineRoot, 'state', 'taskHistory.json'),
      JSON.stringify([
        // Already covered by task-1 ui_messages -> must NOT double-count
        { id: 'task-1', ts: 1775400500000, tokensIn: 3000, tokensOut: 700, totalCost: 0.04 },
        // Task without ui_messages -> picked up from taskHistory
        { id: 'task-2', ts: 1775400900000, tokensIn: 5000, tokensOut: 900, cacheReads: 9000, modelId: 'gpt-4.1' },
      ]),
      'utf8',
    );

    const res = await clineScanner.scan(
      baseCtx({ customPaths: { cline: [clineRoot] } }),
    );
    expect(res.status.found).toBe(true);
    expect(res.events).toHaveLength(2);
    expect(res.events.some((e) => e.model === 'gpt-4.1')).toBe(true);

    const rooMissing = await rooCodeScanner.scan(
      baseCtx({ customPaths: { 'roo-code': [path.join(tmpRoot, 'does-not-exist')] } }),
    );
    expect(rooMissing.status.found).toBe(false);
    expect(rooMissing.events).toHaveLength(0);
  });

  it('scans Aider analytics JSONL and handles completely empty home dirs gracefully', async () => {
    const aiderDir = path.join(tmpRoot, 'aider-fixture');
    await fsp.mkdir(aiderDir, { recursive: true });
    await fsp.writeFile(
      path.join(aiderDir, 'analytics.jsonl'),
      JSON.stringify({
        timestamp: '2026-04-07T11:00:00.000Z',
        model: 'claude-3-7-sonnet',
        prompt_tokens: 9000,
        completion_tokens: 1100,
        cached_tokens: 4000,
      }),
      'utf8',
    );

    const aiderRes = await aiderScanner.scan(
      baseCtx({ customPaths: { aider: [aiderDir] } }),
    );
    expect(aiderRes.events).toHaveLength(1);
    expect(aiderRes.events[0].inputTokens).toBe(5000);

    // Empty home dir must never crash
    const emptyHome = path.join(tmpRoot, 'empty-home');
    await fsp.mkdir(emptyHome, { recursive: true });
    const allRes = await scanAllLocalTools({ homeDir: emptyHome });
    expect(allRes.events).toEqual([]);
    expect(allRes.scannedTools.length).toBeGreaterThanOrEqual(8);
  });

  it('scans Antigravity transcript.jsonl strictly for numeric token fields and ignores content/thinking', async () => {
    const agyHome = path.join(tmpRoot, 'agy-home');
    const logDir = path.join(agyHome, '.gemini', 'antigravity', 'brain', 'conv-123', '.system_generated', 'logs');
    await fsp.mkdir(logDir, { recursive: true });
    await fsp.writeFile(
      path.join(logDir, 'transcript.jsonl'),
      [
        JSON.stringify({
          step_index: 5,
          type: 'PLANNER_RESPONSE',
          created_at: '2026-12-20T10:00:00Z',
          model: 'gemini-4-neon-xhigh',
          input_tokens: 4200,
          cache_read_tokens: 85000,
          output_tokens: 900,
          content: 'PRIVATE CHAT TEXT MUST NEVER BE RETAINED',
          thinking: 'PRIVATE CHAIN OF THOUGHT MUST NEVER BE RETAINED',
        }),
      ].join('\n'),
      'utf8',
    );

    const res = await antigravityScanner.scan({ homeDir: agyHome, platform: process.platform });
    expect(res.status.found).toBe(true);
    expect(res.events).toHaveLength(1);
    expect(res.events[0].model).toBe('gemini-4-neon');
    expect(res.events[0].provider).toBe('google');
    expect(res.events[0].cacheReadTokens).toBe(85000);
    expect(JSON.stringify(res.events)).not.toContain('PRIVATE');
  });

  it('updates Codex prevCumulative even when last_token_usage runs, preventing cumulative spike (150 vs 250)', async () => {
    const dir = path.join(tmpRoot, 'codex-cumulative-switch');
    await fsp.mkdir(dir, { recursive: true });
    await fsp.writeFile(
      path.join(dir, 'rollout-switch.jsonl'),
      [
        JSON.stringify({
          timestamp: '2026-04-08T10:00:00.000Z',
          type: 'session_meta',
          payload: { session_id: 'switch-sess', cwd: '/Users/alice/dev/demo' },
        }),
        JSON.stringify({
          timestamp: '2026-04-08T10:00:05.000Z',
          type: 'event_msg',
          payload: {
            type: 'token_count',
            info: {
              last_token_usage: { input_tokens: 80, output_tokens: 20, total_tokens: 100 },
              total_token_usage: { input_tokens: 80, output_tokens: 20, total_tokens: 100 },
            },
          },
        }),
        // Turn 2 switches to total_token_usage only (+50 delta -> cumulative 150)
        JSON.stringify({
          timestamp: '2026-04-08T10:00:10.000Z',
          type: 'event_msg',
          payload: {
            type: 'token_count',
            info: {
              total_token_usage: { input_tokens: 120, output_tokens: 30, total_tokens: 150 },
            },
          },
        }),
      ].join('\n'),
      'utf8',
    );

    const res = await codexScanner.scan(
      baseCtx({ customPaths: { codex: [dir] } }),
    );
    expect(res.events).toHaveLength(2);
    const totalTokens = res.events.reduce(
      (sum, e) => sum + e.inputTokens + e.outputTokens + e.cacheReadTokens + e.cacheWriteTokens,
      0,
    );
    expect(totalTokens).toBe(150);
  });

  it('prefixes Codex requestId with file stem so split files sharing a sessionId do not collide (250 vs 150)', async () => {
    const dir = path.join(tmpRoot, 'codex-split-session');
    await fsp.mkdir(dir, { recursive: true });

    await fsp.writeFile(
      path.join(dir, 'rollout-part-a.jsonl'),
      [
        JSON.stringify({
          timestamp: '2026-04-08T11:00:00.000Z',
          type: 'session_meta',
          payload: { session_id: 'shared-sess', cwd: '/Users/alice/dev/demo' },
        }),
        JSON.stringify({
          timestamp: '2026-04-08T11:00:05.000Z',
          type: 'event_msg',
          payload: {
            type: 'token_count',
            info: {
              last_token_usage: { input_tokens: 80, output_tokens: 20, total_tokens: 100 },
            },
          },
        }),
      ].join('\n'),
      'utf8',
    );
    await fsp.writeFile(
      path.join(dir, 'rollout-part-b.jsonl'),
      [
        JSON.stringify({
          timestamp: '2026-04-08T11:05:00.000Z',
          type: 'session_meta',
          payload: { session_id: 'shared-sess', cwd: '/Users/alice/dev/demo' },
        }),
        JSON.stringify({
          timestamp: '2026-04-08T11:05:05.000Z',
          type: 'event_msg',
          payload: {
            type: 'token_count',
            info: {
              last_token_usage: { input_tokens: 120, output_tokens: 30, total_tokens: 150 },
            },
          },
        }),
      ].join('\n'),
      'utf8',
    );

    const res = await codexScanner.scan(
      baseCtx({ customPaths: { codex: [dir] } }),
    );
    const deduped = deduplicateEvents(res.events);
    expect(deduped).toHaveLength(2);
    expect(deduped.some((e) => e.requestId === 'shared-sess:rollout-part-a:turn-1')).toBe(true);
    expect(deduped.some((e) => e.requestId === 'shared-sess:rollout-part-b:turn-1')).toBe(true);
    const totalTokens = deduped.reduce(
      (sum, e) => sum + e.inputTokens + e.outputTokens + e.cacheReadTokens + e.cacheWriteTokens,
      0,
    );
    expect(totalTokens).toBe(250);
  });

  it('does not walk ~/.codex root for .jsonl files while still finding state_*.sqlite and deduplicating roots', async () => {
    const fakeHome = path.join(tmpRoot, 'codex-home-isolation');
    const codexRoot = path.join(fakeHome, '.codex');
    const sessionsDir = path.join(codexRoot, 'sessions');
    const archivedDir = path.join(codexRoot, 'archived_sessions');
    await fsp.mkdir(sessionsDir, { recursive: true });
    await fsp.mkdir(archivedDir, { recursive: true });

    // Stray .jsonl at ~/.codex root MUST be ignored
    await fsp.writeFile(
      path.join(codexRoot, 'history.jsonl'),
      JSON.stringify({
        timestamp: '2026-04-08T09:00:00.000Z',
        model: 'gpt-5-codex',
        usage: { input_tokens: 9999, output_tokens: 1 },
      }),
      'utf8',
    );

    await fsp.writeFile(
      path.join(sessionsDir, 'rollout-live.jsonl'),
      [
        JSON.stringify({
          timestamp: '2026-04-08T10:00:00.000Z',
          type: 'session_meta',
          payload: { session_id: 'live-1', cwd: '/Users/alice/dev/app' },
        }),
        JSON.stringify({
          timestamp: '2026-04-08T10:00:05.000Z',
          type: 'event_msg',
          payload: {
            type: 'token_count',
            info: {
              last_token_usage: { input_tokens: 100, output_tokens: 20 },
            },
          },
        }),
      ].join('\n'),
      'utf8',
    );

    // Create read-only state_5.sqlite inside ~/.codex to verify SQLite archive discovery still works
    const stateDbPath = path.join(codexRoot, 'state_5.sqlite');
    let sqliteCreated = false;
    try {
      const modName = 'node:sqlite';
      const sqliteMod = (await import(modName)) as {
        DatabaseSync?: new (p: string) => { exec(sql: string): void; close(): void };
      };
      if (sqliteMod?.DatabaseSync) {
        const db = new sqliteMod.DatabaseSync(stateDbPath);
        db.exec(
          `CREATE TABLE threads (id TEXT PRIMARY KEY, model TEXT, cwd TEXT, tokens_used INTEGER, created_at INTEGER, updated_at INTEGER, source TEXT);
           INSERT INTO threads VALUES ('archived-db-1', 'gpt-5-codex', '/Users/alice/dev/app', 2500, 1775640000, 1775640600, 'cli');`,
        );
        db.close();
        sqliteCreated = true;
      }
    } catch {
      sqliteCreated = false;
    }

    const res = await codexScanner.scan({
      homeDir: fakeHome,
      platform: process.platform,
      // Mimic CLI --extra-dir passing ~/.codex alongside sessions & duplicate sessions path
      customPaths: {
        codex: [sessionsDir, archivedDir, codexRoot, sessionsDir],
      },
    });
    expect(res.events.some((e) => e.sessionId === 'live-1')).toBe(true);
    expect(res.events.some((e) => e.inputTokens === 9999)).toBe(false);
    if (sqliteCreated) {
      expect(res.events).toHaveLength(2);
      expect(res.events.some((e) => e.sessionId === 'archived-db-1')).toBe(true);
      expect(res.status.filesScanned).toBe(2); // 1 deduped JSONL + 1 state_5.sqlite
    } else {
      expect(res.events).toHaveLength(1);
      expect(res.status.filesScanned).toBe(1);
    }
  });

  it('prevents cross-tool double counting in shared --extra-dir (145 vs 260) and supports output-only Claude records', async () => {
    const sharedDir = path.join(tmpRoot, 'shared-extra-dir');
    await fsp.mkdir(sharedDir, { recursive: true });

    // Legacy flat Codex record (115 tokens) — must ONLY be counted by codex, NOT claude-code
    await fsp.writeFile(
      path.join(sharedDir, 'codex-legacy.jsonl'),
      JSON.stringify({
        timestamp: '2026-04-08T12:00:00.000Z',
        model: 'gpt-5-codex',
        usage: { input_tokens: 100, output_tokens: 15 },
      }),
      'utf8',
    );

    // Output-only Claude Code record (30 tokens) — must ONLY be counted by claude-code, NOT codex
    await fsp.writeFile(
      path.join(sharedDir, 'claude-output-only.jsonl'),
      JSON.stringify({
        type: 'assistant',
        timestamp: '2026-04-08T12:05:00.000Z',
        sessionId: 'cl-s1',
        requestId: 'cl-req-1',
        message: {
          model: 'claude-sonnet-4-5',
          usage: { output_tokens: 30 },
        },
      }),
      'utf8',
    );

    const combined = await scanAllLocalTools({
      homeDir: tmpRoot,
      customPaths: {
        codex: [sharedDir],
        'claude-code': [sharedDir],
      },
      scanners: [codexScanner, claudeCodeScanner],
    });

    const codexEvents = combined.events.filter((e) => e.tool === 'codex');
    const claudeEvents = combined.events.filter((e) => e.tool === 'claude-code');
    expect(codexEvents).toHaveLength(1);
    expect(claudeEvents).toHaveLength(1);
    expect(claudeEvents[0].outputTokens).toBe(30);

    const totalTokens = combined.events.reduce(
      (sum, e) => sum + e.inputTokens + e.outputTokens + e.cacheReadTokens + e.cacheWriteTokens,
      0,
    );
    expect(totalTokens).toBe(145);

    // Also verify flat Claude assistant record + Codex event_msg in another shared folder never cross-contaminate
    const sharedDir2 = path.join(tmpRoot, 'shared-extra-dir-both');
    await fsp.mkdir(sharedDir2, { recursive: true });
    await fsp.writeFile(
      path.join(sharedDir2, 'flat-claude.jsonl'),
      JSON.stringify({
        type: 'assistant',
        timestamp: '2026-04-08T12:10:00.000Z',
        model: 'claude-sonnet-4-5',
        usage: { input_tokens: 60, output_tokens: 15 },
      }),
      'utf8',
    );
    await fsp.writeFile(
      path.join(sharedDir2, 'codex-event.jsonl'),
      JSON.stringify({
        timestamp: '2026-04-08T12:11:00.000Z',
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: { last_token_usage: { input_tokens: 50, output_tokens: 20 } },
        },
      }),
      'utf8',
    );
    const combined2 = await scanAllLocalTools({
      homeDir: tmpRoot,
      customPaths: { codex: [sharedDir2], 'claude-code': [sharedDir2] },
      scanners: [codexScanner, claudeCodeScanner],
    });
    expect(combined2.events.filter((e) => e.tool === 'codex')).toHaveLength(1);
    expect(combined2.events.filter((e) => e.tool === 'claude-code')).toHaveLength(1);
    const total2 = combined2.events.reduce(
      (sum, e) => sum + e.inputTokens + e.outputTokens + e.cacheReadTokens + e.cacheWriteTokens,
      0,
    );
    expect(total2).toBe(145);
  });

  it('excludes OpenCode config/credential/hidden JSON files and prefers storage/message subpaths', async () => {
    const flatRoot = path.join(tmpRoot, 'opencode-flat-exclusions');
    await fsp.mkdir(flatRoot, { recursive: true });
    const decoyPayload = JSON.stringify({
      id: 'decoy',
      modelID: 'deepseek-r1',
      time: { completed: 1775400010000 },
      tokens: { input: 5000, output: 1000 },
    });
    for (const ignored of [
      'auth.json',
      'config.json',
      'settings.json',
      'mcp.json',
      'package.json',
      '.hidden.json',
    ]) {
      await fsp.writeFile(path.join(flatRoot, ignored), decoyPayload, 'utf8');
    }
    await fsp.writeFile(path.join(flatRoot, 'msg_real.json'), decoyPayload, 'utf8');

    const flatRes = await opencodeScanner.scan(
      baseCtx({ customPaths: { opencode: [flatRoot] } }),
    );
    expect(flatRes.status.filesScanned).toBe(1);
    expect(flatRes.events).toHaveLength(1);

    // When storage/message exists, root-level unrelated JSONs are not scanned
    const structuredRoot = path.join(tmpRoot, 'opencode-structured');
    await fsp.mkdir(path.join(structuredRoot, 'storage', 'message', 'ses_2'), { recursive: true });
    await fsp.writeFile(path.join(structuredRoot, 'random-root.json'), decoyPayload, 'utf8');
    await fsp.writeFile(
      path.join(structuredRoot, 'storage', 'message', 'ses_2', 'msg_valid.json'),
      decoyPayload,
      'utf8',
    );
    const structuredRes = await opencodeScanner.scan(
      baseCtx({ customPaths: { opencode: [structuredRoot] } }),
    );
    expect(structuredRes.status.filesScanned).toBe(1);
    expect(structuredRes.events).toHaveLength(1);
  });

  it('subtracts cached tokens for promptTokenCount, supports Kimi message.usage, camelCase Antigravity, and Chinese project names', async () => {
    // Qwen Code with Gemini-style promptTokenCount
    const qwenDir = path.join(tmpRoot, 'qwen-fixture');
    await fsp.mkdir(qwenDir, { recursive: true });
    await fsp.writeFile(
      path.join(qwenDir, 'session.jsonl'),
      JSON.stringify({
        timestamp: '2026-04-08T13:00:00.000Z',
        model: 'qwen3-coder',
        cwd: '/Users/alice/Projects/年度报告',
        usageMetadata: {
          promptTokenCount: 10000,
          cachedContentTokenCount: 7000,
          candidatesTokenCount: 500,
        },
      }),
      'utf8',
    );
    const qwenRes = await qwenCodeScanner.scan(
      baseCtx({ customPaths: { 'qwen-code': [qwenDir] } }),
    );
    expect(qwenRes.events).toHaveLength(1);
    expect(qwenRes.events[0].inputTokens).toBe(3000);
    expect(qwenRes.events[0].cacheReadTokens).toBe(7000);
    expect(qwenRes.events[0].outputTokens).toBe(500);
    expect(qwenRes.events[0].projectName).toBe('年度报告');

    // Kimi CLI with nested message.usage
    const kimiDir = path.join(tmpRoot, 'kimi-fixture');
    await fsp.mkdir(kimiDir, { recursive: true });
    await fsp.writeFile(
      path.join(kimiDir, 'kimi-session.jsonl'),
      JSON.stringify({
        timestamp: '2026-04-08T13:10:00.000Z',
        message: {
          model: 'kimi-k2',
          usage: {
            prompt_tokens: 5000,
            cached_tokens: 2000,
            completion_tokens: 400,
          },
        },
      }),
      'utf8',
    );
    const kimiRes = await kimiCliScanner.scan(
      baseCtx({ customPaths: { 'kimi-cli': [kimiDir] } }),
    );
    expect(kimiRes.events).toHaveLength(1);
    expect(kimiRes.events[0].model).toBe('kimi-k2');
    expect(kimiRes.events[0].inputTokens).toBe(3000);
    expect(kimiRes.events[0].cacheReadTokens).toBe(2000);
    expect(kimiRes.events[0].outputTokens).toBe(400);

    // Antigravity transcript.jsonl with camelCase token keys
    const agyCamelHome = path.join(tmpRoot, 'agy-camel-home');
    const agyCamelLogs = path.join(
      agyCamelHome,
      '.gemini',
      'antigravity',
      'brain',
      'conv-camel',
      '.system_generated',
      'logs',
    );
    await fsp.mkdir(agyCamelLogs, { recursive: true });
    await fsp.writeFile(
      path.join(agyCamelLogs, 'transcript.jsonl'),
      JSON.stringify({
        step_index: 1,
        createdAt: '2026-12-21T08:00:00Z',
        model: 'gemini-4-neon',
        inputTokens: 1200,
        cacheReadTokens: 4000,
        outputTokens: 300,
      }),
      'utf8',
    );
    const agyCamelRes = await antigravityScanner.scan({
      homeDir: agyCamelHome,
      platform: process.platform,
    });
    expect(agyCamelRes.events).toHaveLength(1);
    expect(agyCamelRes.events[0].inputTokens).toBe(1200);
    expect(agyCamelRes.events[0].cacheReadTokens).toBe(4000);
    expect(agyCamelRes.events[0].outputTokens).toBe(300);

    // Direct Unicode preservation check on extractProjectName
    expect(extractProjectName('/Users/alice/Projects/年度报告')).toBe('年度报告');
    expect(extractProjectName('-Users-alice-projects-年度报告')).toBe('年度报告');
  });
});
