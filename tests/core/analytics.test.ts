import { describe, expect, it } from 'vitest';
import {
  applyPrivacyMask,
  buildReport,
  classifyArchetype,
  deduplicateEvents,
  validateImportedReport,
} from '../../src/core/analytics.js';
import { generateDemoReport } from '../../src/core/demo.js';
import type { TokenEvent } from '../../src/types/report.js';

function makeEvent(overrides: Partial<TokenEvent> = {}): TokenEvent {
  return {
    timestamp: '2026-04-08T23:15:00.000Z',
    provider: 'anthropic',
    model: 'claude-sonnet-4-5',
    tool: 'claude-code',
    projectHash: 'p-11111111',
    projectName: 'secret-client-repo',
    sessionId: 'sess-1',
    inputTokens: 10_000,
    outputTokens: 2_000,
    cacheReadTokens: 80_000,
    cacheWriteTokens: 8_000,
    costUsd: 0,
    ...overrides,
  };
}

describe('analytics & insights engine', () => {
  it('deduplicates streaming events by requestId keeping highest token total', () => {
    const raw: TokenEvent[] = [
      makeEvent({ requestId: 'req-1', outputTokens: 200 }),
      makeEvent({ requestId: 'req-1', outputTokens: 2_500 }),
      makeEvent({ requestId: 'req-2', outputTokens: 1_000 }),
      // Identical composite without requestId
      makeEvent({ requestId: undefined, timestamp: '2026-04-08T10:00:00.000Z', outputTokens: 500 }),
      makeEvent({ requestId: undefined, timestamp: '2026-04-08T10:00:00.000Z', outputTokens: 500 }),
    ];

    const deduped = deduplicateEvents(raw);
    expect(deduped).toHaveLength(3);
    const req1 = deduped.find((e) => e.requestId === 'req-1');
    expect(req1?.outputTokens).toBe(2_500);
  });

  it('builds accurate dailySeries, streaks, hourlyMatrix, and cache savings', () => {
    const now = new Date('2026-04-10T12:00:00.000Z');
    const events: TokenEvent[] = [
      makeEvent({ timestamp: '2026-04-06T23:10:00.000Z', requestId: 'r1', sessionId: 's1' }),
      makeEvent({ timestamp: '2026-04-07T23:20:00.000Z', requestId: 'r2', sessionId: 's2' }),
      makeEvent({
        timestamp: '2026-04-08T23:30:00.000Z',
        requestId: 'r3',
        sessionId: 's3',
        cacheReadTokens: 500_000,
      }),
      makeEvent({
        timestamp: '2026-04-10T01:15:00.000Z',
        requestId: 'r4',
        sessionId: 's4',
        model: 'gpt-5-codex',
        provider: 'openai',
        tool: 'codex',
        projectHash: 'p-22222222',
        projectName: 'other-repo',
      }),
    ];

    const report = buildReport(events, [], {
      range: '7d',
      now,
      useUtc: true,
    });

    expect(report.dailySeries).toHaveLength(7);
    expect(report.hourlyMatrix).toHaveLength(7);
    expect(report.hourlyMatrix.every((row) => row.length === 24)).toBe(true);
    expect(report.summary.activeDays).toBe(4);
    expect(report.summary.longestStreak).toBe(3); // Apr 6, 7, 8
    expect(report.summary.currentStreak).toBe(1); // Apr 10
    expect(report.summary.peakDay?.date).toBe('2026-04-08');
    expect(report.summary.cacheSavedUsd).toBeGreaterThan(0);
    expect(report.summary.cacheHitRate).toBeGreaterThan(0.7);
    expect(report.byModel).toHaveLength(2);
    expect(report.byProvider).toHaveLength(2);
    expect(report.byTool).toHaveLength(2);
    expect(report.byProject).toHaveLength(2);
    expect(report.insights.archetype.id).toBe('midnight-alchemist');
    expect(report.insights.funEquivalents.novelsRead).toBeGreaterThan(0);
  });

  it('classifies all distinct archetypes cleanly', () => {
    const base = {
      nightOwlRatio: 0.1,
      morningRatio: 0.1,
      cacheHitRate: 0.3,
      cacheSavedUsd: 5,
      providersCount: 1,
      modelsCount: 1,
      reasoningShare: 0.1,
      longestStreak: 3,
      activeDays: 5,
      peakDayShare: 0.1,
      avgTokensPerSession: 50_000,
    };

    expect(classifyArchetype({ ...base, nightOwlRatio: 0.35 }).id).toBe('midnight-alchemist');
    expect(classifyArchetype({ ...base, morningRatio: 0.4 }).id).toBe('dawn-artisan');
    expect(classifyArchetype({ ...base, cacheHitRate: 0.8, cacheSavedUsd: 80 }).id).toBe('cache-wizard');
    expect(classifyArchetype({ ...base, providersCount: 4, modelsCount: 6 }).id).toBe('polyglot-architect');
    expect(classifyArchetype({ ...base, reasoningShare: 0.5 }).id).toBe('reasoning-monk');
    expect(classifyArchetype({ ...base, longestStreak: 21 }).id).toBe('marathon-shipper');
    expect(classifyArchetype({ ...base, peakDayShare: 0.35 }).id).toBe('sprint-berserker');
    expect(classifyArchetype(base).id).toBe('context-titan');
  });

  it('masks sensitive project names and home paths in privacy mode', () => {
    const report = buildReport(
      [makeEvent()],
      [
        {
          tool: 'claude-code',
          label: 'Claude Code',
          found: true,
          eventsCount: 1,
          filesScanned: 1,
          pathsChecked: ['/Users/alice/.claude/projects'],
        },
      ],
      { range: '7d', now: new Date('2026-04-09T00:00:00.000Z'), useUtc: true },
    );

    expect(report.byProject[0].projectName).toBe('secret-client-repo');

    const masked = applyPrivacyMask(report);
    expect(masked.meta.privacySafe).toBe(true);
    expect(masked.byProject[0].projectName).toBe('project-alpha');
    expect(masked.meta.scannedTools[0].pathsChecked[0]).toBe('~/.claude/projects');
  });

  it('validates imported reports and rejects invalid payloads', () => {
    const demo = generateDemoReport('30d', { now: new Date('2026-04-10T00:00:00.000Z') });
    expect(validateImportedReport(demo)).toBe(demo);

    expect(() => validateImportedReport(null)).toThrow(/JSON object/i);
    expect(() => validateImportedReport({ version: '2.0' })).toThrow(/version/i);
    expect(() =>
      validateImportedReport({ ...demo, hourlyMatrix: [[], []] }),
    ).toThrow(/7x24/i);
  });

  it('generates deterministic, rich 365-day demo reports across ranges', () => {
    const fixedNow = new Date('2026-04-10T00:00:00.000Z');
    const yearA = generateDemoReport('year', { now: fixedNow });
    const yearB = generateDemoReport('year', { now: fixedNow });
    expect(yearA).toEqual(yearB);

    expect(yearA.dailySeries).toHaveLength(365);
    expect(yearA.summary.cacheSavedUsd).toBeGreaterThanOrEqual(300);
    expect(yearA.summary.cacheHitRate).toBeGreaterThan(0.65);
    expect(yearA.byModel.length).toBeGreaterThanOrEqual(6);
    expect(yearA.byTool.length).toBeGreaterThanOrEqual(5);

    const week = generateDemoReport('7d', { now: fixedNow, privacySafe: true });
    expect(week.dailySeries).toHaveLength(7);
    expect(week.meta.privacySafe).toBe(true);
    expect(week.byProject[0].projectName).toBe('project-alpha');
  });

  it('produces zero cache savings when cacheReadTokens is 0 even if reported cost is discounted', () => {
    const report = buildReport(
      [
        makeEvent({
          model: 'claude-sonnet-4-5', // list price $3.00 / 1M input
          inputTokens: 1_000_000,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          costUsd: 1.0, // discounted reported cost < list price
        }),
      ],
      [],
      { range: '7d', now: new Date('2026-04-09T00:00:00.000Z'), useUtc: true },
    );

    expect(report.summary.cacheReadTokens).toBe(0);
    expect(report.summary.cacheSavedUsd).toBe(0);
    expect(report.summary.totalCostUsd).toBe(1);
    expect(report.summary.uncachedCostUsd).toBe(1);
    expect(report.byModel[0].cacheSavedUsd).toBe(0);
  });

  it('redacts non-home custom paths in applyPrivacyMask while keeping standard ~/.tool paths', () => {
    const report = buildReport(
      [makeEvent()],
      [
        {
          tool: 'codex',
          label: 'Codex CLI',
          found: true,
          eventsCount: 1,
          filesScanned: 1,
          pathsChecked: [
            '/Users/alice/.codex/sessions',
            '/ARCHIVE/CONFIDENTIAL/codex-backup',
            '/Users/alice/PrivateClientRepo/logs',
          ],
        },
      ],
      { range: '7d', now: new Date('2026-04-09T00:00:00.000Z'), useUtc: true },
    );

    const masked = applyPrivacyMask(report);
    expect(masked.meta.scannedTools[0].pathsChecked).toEqual([
      '~/.codex/sessions',
      '<redacted-dir>',
      '<redacted-dir>',
    ]);
    expect(JSON.stringify(masked)).not.toContain('CONFIDENTIAL');
    expect(JSON.stringify(masked)).not.toContain('PrivateClientRepo');
  });

  it('strictly validates numeric summary, funEquivalents, and meta.endDate on imported reports', () => {
    const base = generateDemoReport('7d', { now: new Date('2026-04-10T00:00:00.000Z') });

    expect(() =>
      validateImportedReport({ ...base, meta: { ...base.meta, endDate: '' } }),
    ).toThrow(/meta\.endDate/i);

    for (const key of [
      'inputTokens',
      'outputTokens',
      'cacheReadTokens',
      'uncachedCostUsd',
      'activeDays',
      'longestStreak',
      'totalSessions',
      'totalRequests',
    ] as const) {
      expect(() =>
        validateImportedReport({
          ...base,
          summary: { ...base.summary, [key]: Number.NaN },
        }),
      ).toThrow(new RegExp(`summary\\.${key}`));
    }

    expect(() =>
      validateImportedReport({
        ...base,
        insights: {
          ...base.insights,
          funEquivalents: { ...base.insights.funEquivalents, novelsRead: Number.POSITIVE_INFINITY },
        },
      }),
    ).toThrow(/funEquivalents\.novelsRead/);

    expect(() =>
      validateImportedReport({
        ...base,
        insights: {
          ...base.insights,
          funEquivalents: {
            ...base.insights.funEquivalents,
            codeLinesApprox: undefined as unknown as number,
          },
        },
      }),
    ).toThrow(/funEquivalents\.codeLinesApprox/);
  });
});
