/**
 * Deterministic, ultra-realistic 365-day developer demo report generator.
 * Pure TypeScript with ZERO Node.js imports so it runs identically in:
 * - CLI (`tokenglass --demo`)
 * - Local API (`GET /api/report?mode=demo`)
 * - Static GitHub Pages Web UI fallback (no backend required!)
 */

import type { ProviderId, TaskTiming, TimeRange, TokenEvent, TokenReport, ToolId } from '../types/report.js';
import { buildReport } from './analytics.js';

export interface DemoOptions {
  privacySafe?: boolean;
  tool?: ToolId;
  now?: Date;
}

interface DemoModelSpec {
  model: string;
  displayName: string;
  provider: ProviderId;
  weight: number;
  inputShare: number;
  outputShare: number;
  cacheReadShare: number;
  cacheWriteShare: number;
  /** USD per 1M tokens */
  inputRate: number;
  outputRate: number;
  cacheReadRate: number;
  cacheWriteRate: number;
}

interface DemoToolSpec {
  tool: ToolId;
  displayName: string;
  weight: number;
  topModel: string;
  pathHint: string;
  filesScanned: number;
}

interface DemoProjectSpec {
  projectHash: string;
  projectName: string;
  maskedName: string;
  weight: number;
  topModel: string;
  topTool: ToolId;
  lastActiveOffsetDays: number;
}

const DEMO_MODELS: DemoModelSpec[] = [
  {
    model: 'claude-sonnet-4-5',
    displayName: 'Claude Sonnet 4.5',
    provider: 'anthropic',
    weight: 0.34,
    inputShare: 0.11,
    outputShare: 0.036,
    cacheReadShare: 0.764,
    cacheWriteShare: 0.09,
    inputRate: 3.0,
    outputRate: 15.0,
    cacheReadRate: 0.3,
    cacheWriteRate: 3.75,
  },
  {
    model: 'claude-opus-4-6',
    displayName: 'Claude Opus 4.6',
    provider: 'anthropic',
    weight: 0.17,
    inputShare: 0.10,
    outputShare: 0.032,
    cacheReadShare: 0.788,
    cacheWriteShare: 0.08,
    inputRate: 5.0,
    outputRate: 25.0,
    cacheReadRate: 0.5,
    cacheWriteRate: 6.25,
  },
  {
    model: 'gpt-5-codex',
    displayName: 'GPT-5 Codex',
    provider: 'openai',
    weight: 0.17,
    inputShare: 0.16,
    outputShare: 0.045,
    cacheReadShare: 0.735,
    cacheWriteShare: 0.06,
    inputRate: 1.5,
    outputRate: 10.0,
    cacheReadRate: 0.15,
    cacheWriteRate: 1.5,
  },
  {
    model: 'gemini-2.5-pro',
    displayName: 'Gemini 2.5 Pro',
    provider: 'google',
    weight: 0.11,
    inputShare: 0.22,
    outputShare: 0.04,
    cacheReadShare: 0.69,
    cacheWriteShare: 0.05,
    inputRate: 1.25,
    outputRate: 10.0,
    cacheReadRate: 0.31,
    cacheWriteRate: 1.25,
  },
  {
    model: 'o3',
    displayName: 'OpenAI o3',
    provider: 'openai',
    weight: 0.06,
    inputShare: 0.25,
    outputShare: 0.09,
    cacheReadShare: 0.62,
    cacheWriteShare: 0.04,
    inputRate: 2.0,
    outputRate: 8.0,
    cacheReadRate: 0.5,
    cacheWriteRate: 2.0,
  },
  {
    model: 'deepseek-r1',
    displayName: 'DeepSeek R1',
    provider: 'deepseek',
    weight: 0.06,
    inputShare: 0.24,
    outputShare: 0.11,
    cacheReadShare: 0.62,
    cacheWriteShare: 0.03,
    inputRate: 0.55,
    outputRate: 2.19,
    cacheReadRate: 0.14,
    cacheWriteRate: 0.55,
  },
  {
    model: 'claude-haiku-4-5',
    displayName: 'Claude Haiku 4.5',
    provider: 'anthropic',
    weight: 0.05,
    inputShare: 0.18,
    outputShare: 0.055,
    cacheReadShare: 0.695,
    cacheWriteShare: 0.07,
    inputRate: 1.0,
    outputRate: 5.0,
    cacheReadRate: 0.1,
    cacheWriteRate: 1.25,
  },
  {
    model: 'gemini-2.5-flash',
    displayName: 'Gemini 2.5 Flash',
    provider: 'google',
    weight: 0.04,
    inputShare: 0.26,
    outputShare: 0.07,
    cacheReadShare: 0.63,
    cacheWriteShare: 0.04,
    inputRate: 0.3,
    outputRate: 2.5,
    cacheReadRate: 0.075,
    cacheWriteRate: 0.3,
  },
];

const DEMO_TOOLS: DemoToolSpec[] = [
  {
    tool: 'claude-code',
    displayName: 'Claude Code',
    weight: 0.44,
    topModel: 'claude-sonnet-4-5',
    pathHint: '~/.claude/projects',
    filesScanned: 248,
  },
  {
    tool: 'codex',
    displayName: 'Codex CLI',
    weight: 0.21,
    topModel: 'gpt-5-codex',
    pathHint: '~/.codex/sessions',
    filesScanned: 112,
  },
  {
    tool: 'cursor',
    displayName: 'Cursor',
    weight: 0.14,
    topModel: 'claude-sonnet-4-5',
    pathHint: '~/Library/Application Support/Cursor',
    filesScanned: 1,
  },
  {
    tool: 'gemini-cli',
    displayName: 'Gemini CLI',
    weight: 0.10,
    topModel: 'gemini-2.5-pro',
    pathHint: '~/.gemini/tmp',
    filesScanned: 64,
  },
  {
    tool: 'opencode',
    displayName: 'OpenCode',
    weight: 0.06,
    topModel: 'deepseek-r1',
    pathHint: '~/.local/share/opencode',
    filesScanned: 41,
  },
  {
    tool: 'cline',
    displayName: 'Cline',
    weight: 0.05,
    topModel: 'claude-opus-4-6',
    pathHint: '~/Library/Application Support/Code/User/globalStorage/saoudrizwan.claude-dev',
    filesScanned: 29,
  },
];

const DEMO_PROJECTS: DemoProjectSpec[] = [
  {
    projectHash: 'p-a19f02',
    projectName: 'tokenglass',
    maskedName: 'project-alpha',
    weight: 0.27,
    topModel: 'claude-sonnet-4-5',
    topTool: 'claude-code',
    lastActiveOffsetDays: 0,
  },
  {
    projectHash: 'p-b44c18',
    projectName: 'nebula-runtime',
    maskedName: 'project-beta',
    weight: 0.23,
    topModel: 'claude-opus-4-6',
    topTool: 'claude-code',
    lastActiveOffsetDays: 1,
  },
  {
    projectHash: 'p-c91e77',
    projectName: 'vector-forge',
    maskedName: 'project-gamma',
    weight: 0.18,
    topModel: 'gpt-5-codex',
    topTool: 'codex',
    lastActiveOffsetDays: 2,
  },
  {
    projectHash: 'p-d28a50',
    projectName: 'pulse-studio',
    maskedName: 'project-delta',
    weight: 0.14,
    topModel: 'claude-sonnet-4-5',
    topTool: 'cursor',
    lastActiveOffsetDays: 3,
  },
  {
    projectHash: 'p-e70b33',
    projectName: 'agent-mesh',
    maskedName: 'project-epsilon',
    weight: 0.11,
    topModel: 'gemini-2.5-pro',
    topTool: 'gemini-cli',
    lastActiveOffsetDays: 5,
  },
  {
    projectHash: 'p-f12d84',
    projectName: 'dotfiles-lab',
    maskedName: 'project-zeta',
    weight: 0.07,
    topModel: 'deepseek-r1',
    topTool: 'opencode',
    lastActiveOffsetDays: 7,
  },
];

/** Mulberry32 deterministic PRNG so demo data is 100% reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatDateUTC(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysUTC(base: Date, delta: number): Date {
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + delta));
}

/** Demo follows the same accounting and filtering path as local logs. */
export function generateDemoReport(range: TimeRange = 'year', options: DemoOptions = {}): TokenReport {
  const now = options.now ?? new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const events: TokenEvent[] = [];
  const tasks: TaskTiming[] = [];
  const rng = mulberry32(20260409);
  const pick = <T extends {weight: number}>(items: T[]) => {
    let target = rng();
    for (const item of items) {
      target -= item.weight;
      if (target <= 0) return item;
    }
    return items[0];
  };
  const hours = [0, 1, 2, 9, 10, 11, 13, 14, 15, 15, 16, 17, 19, 20, 21, 22, 22, 22, 23, 23];
  for (let i = 0; i < 365; i++) {
    const day = addDaysUTC(today, i - 364);
    const weekend = day.getUTCDay() % 6 === 0;
    if (i === 345 || (i >= 115 && i <= 120) || (i >= 228 && i <= 233) ||
        (i < 345 && i > 0 && (i < 270 || i > 303) && rng() < (weekend ? .38 : .11))) continue;
    const wave = 1 + .35 * Math.sin(i / 13) + .2 * Math.cos(i / 7);
    const sprint = (i >= 58 && i <= 68) || (i >= 162 && i <= 174) || (i >= 280 && i <= 293);
    const volume = i === 288 ? 5_480_000 : Math.round(
      920_000 * (.66 + i / 460) * wave * (sprint ? 2.2 : 1) * (weekend ? .65 : 1) * (.46 + rng()),
    );
    const count = Math.max(6, Math.round(volume / 22000));
    const date = formatDateUTC(day);
    for (let j = 0; j < count; j++) {
      const { tool } = pick(DEMO_TOOLS);
      const project = pick(DEMO_PROJECTS);
      const model = tool === 'codex' ? (rng() < .77 ? DEMO_MODELS[2] : DEMO_MODELS[4])
        : tool === 'claude-code' ? (rng() < .6 ? DEMO_MODELS[0] : rng() < .8 ? DEMO_MODELS[1] : DEMO_MODELS[6])
        : tool === 'gemini-cli' ? (rng() < .75 ? DEMO_MODELS[3] : DEMO_MODELS[7])
        : tool === 'opencode' ? DEMO_MODELS[5] : pick(DEMO_MODELS);
      const units = Math.floor(volume / count) + (j < volume % count ? 1 : 0);
      const inputTokens = Math.round(units * model.inputShare);
      const outputTokens = Math.round(units * model.outputShare);
      const cacheWriteTokens = Math.round(units * model.cacheWriteShare);
      const cacheReadTokens = units - inputTokens - outputTokens - cacheWriteTokens;
      const hour = hours[Math.floor(rng() * hours.length)];
      const timestamp = new Date(Math.min(now.getTime(),
        day.getTime() + hour * 3600000 + Math.floor(rng() * 3600000))).toISOString();
      const id = date + '-' + j;
      events.push({
        timestamp, tool, model: model.model, provider: model.provider,
        projectHash: project.projectHash, projectName: project.projectName,
        sessionId: date + '-' + Math.floor(j / 18), requestId: id, inputTokens, outputTokens,
        cacheWriteTokens, cacheReadTokens, costUsd: 0,
      });
      if (tool === 'codex' && j % 3 === 0) {
        tasks.push({ tool, id, completedAt: timestamp, durationMs: Math.round((1 + rng() ** 6 * 490) * 60_000), source: 'log' });
      }
    }
  }
  const scanned = DEMO_TOOLS.map(t => ({
    tool: t.tool, label: t.displayName, found: true, filesScanned: t.filesScanned,
    pathsChecked: [t.pathHint], eventsCount: events.filter(e => e.tool === t.tool).length,
  }));
  const report = buildReport(events, scanned, {
    now, useUtc: true, tasks, mode: 'demo', privacySafe: options.privacySafe, range,
    tools: options.tool ? [options.tool] : undefined,
  });
  if (report.summary.longestTask) report.summary.longestTask.source = 'demo';
  return report;
}
