import http from 'node:http';
import { describe, expect, it } from 'vitest';
import {
  CULTIVATION_TIERS,
  formatCultivationLabel,
  getCultivationTier,
  resolveCultivationStatus,
} from '../../src/core/cultivation.js';
import { computeForkDedupedThreadTokens } from '../../src/core/scanners/codex.js';
import { formatTokensCompact } from '../../src/cli/format.js';
import { startServer } from '../../src/server.js';
import { generateDemoReport } from '../../src/core/demo.js';
import {
  applyManualSupplements,
  generateStoryInsights,
} from '../../src/core/storytelling.js';
import { generateFloatingHtmlCard } from '../../src/cli/floating-card-html.js';
import { normalizeModelName } from '../../src/core/pricing.js';

describe('Cyber Cultivation tier system (赛博修仙境界)', () => {
  it('defines 12 strictly ascending realms from Mortal to Primordial Dao', () => {
    expect(CULTIVATION_TIERS).toHaveLength(12);
    for (let i = 1; i < CULTIVATION_TIERS.length; i++) {
      expect(CULTIVATION_TIERS[i].minTokens).toBeGreaterThan(CULTIVATION_TIERS[i - 1].minTokens);
      expect(CULTIVATION_TIERS[i].level).toBe(i + 1);
    }
  });

  it('classifies token volumes accurately across 亿-scale realms up to 1T Ascension and 5T Primordial Dao', () => {
    expect(getCultivationTier(0).realmZh).toBe('凡人境');
    expect(getCultivationTier(10_000_000).realmZh).toBe('炼气期'); // 1,000万
    expect(getCultivationTier(271_000_000).realmZh).toBe('筑基期'); // 2.71亿
    expect(getCultivationTier(500_000_000).realmZh).toBe('金丹期'); // 5亿
    expect(getCultivationTier(2_000_000_000).realmZh).toBe('元婴期'); // 20亿
    expect(getCultivationTier(18_600_000_000).realmZh).toBe('化神期'); // 186亿
    expect(getCultivationTier(50_000_000_000).realmZh).toBe('炼虚期'); // 500亿
    expect(getCultivationTier(200_000_000_000).realmZh).toBe('合体期'); // 2,000亿
    expect(getCultivationTier(350_000_000_000).realmZh).toBe('大乘期'); // 3,500亿
    expect(getCultivationTier(700_000_000_000).realmZh).toBe('渡劫期'); // 7,000亿
    expect(getCultivationTier(1_000_000_000_000).realmZh).toBe('飞升期'); // 10,000亿 (1T)
    expect(getCultivationTier(5_000_000_000_000).realmZh).toBe('鸿蒙道祖'); // 50,000亿 (5T)
  });

  it('computes sub-stages, breakthrough progress, and remaining tokens', () => {
    const status = resolveCultivationStatus(200_000_000_000); // 2,000亿 (midway 1,000亿 -> 3,000亿)
    expect(status.current.realmZh).toBe('合体期');
    expect(status.next?.realmZh).toBe('大乘期');
    expect(status.stageZh).toBe('中期');
    expect(status.progress).toBeCloseTo(0.5, 3);
    expect(status.tokensToNext).toBe(100_000_000_000);
    expect(formatCultivationLabel(status, 'zh')).toBe('合体期·中期');
    expect(formatCultivationLabel(status, 'en')).toBe('Body Integration · Mid');

    const trib = resolveCultivationStatus(800_000_000_000); // 8,000亿 (midway 6,000亿 -> 10,000亿)
    expect(trib.current.realmZh).toBe('渡劫期');
    expect(trib.next?.realmZh).toBe('飞升期');
    expect(trib.stageZh).toBe('中期');
    expect(trib.progress).toBeCloseTo(0.5, 2);
    expect(trib.tokensToNext).toBe(200_000_000_000);

    const apex = resolveCultivationStatus(6_000_000_000_000); // 6T
    expect(apex.next).toBeNull();
    expect(apex.progress).toBe(1);
    expect(apex.tokensToNext).toBe(0);
    expect(apex.stageZh).toBe('大圆满');
  });
});

describe('Chinese 亿 / 万 vs English K / M / B token formatting', () => {
  it('formats Chinese units natively using 亿 and 万', () => {
    expect(formatTokensCompact(139_650_000_000, 'zh')).toBe('1,396.5亿');
    expect(formatTokensCompact(26_900_000_000, 'zh')).toBe('269.0亿');
    expect(formatTokensCompact(466_800_000, 'zh')).toBe('4.67亿');
    expect(formatTokensCompact(38_500_000, 'zh')).toBe('3,850万');
    expect(formatTokensCompact(250_000, 'zh')).toBe('25.0万');
    expect(formatTokensCompact(8_420, 'zh')).toBe('8,420');
  });

  it('preserves international K / M / B / T formatting for English', () => {
    expect(formatTokensCompact(139_650_000_000, 'en')).toBe('139.7B');
    expect(formatTokensCompact(271_000_000, 'en')).toBe('271.0M');
    expect(formatTokensCompact(1_250_000_000_000, 'en')).toBe('1.25T');
  });
});

describe('Codex SQLite fork-context baseline deduplication', () => {
  it('strips inherited parent baseline from forked sibling clusters while keeping fresh subagents intact', () => {
    const t0 = 1_785_000_000;
    const rows = [
      // Parent root thread: 24亿
      {
        id: 'parent-1',
        model: 'gpt-5.6-sol',
        cwd: '/Users/dev/proj',
        tokens_used: 2_400_000_000,
        created_at: t0,
        updated_at: t0 + 86400,
        source: 'vscode',
        parent_thread_id: null,
      },
      // Three forked subagents spawned seconds apart, each carrying ~16.2亿 inherited parent baseline
      {
        id: 'fork-a',
        model: 'gpt-5.6-sol',
        cwd: '/Users/dev/proj',
        tokens_used: 1_623_000_000,
        created_at: t0 + 40000,
        updated_at: t0 + 40600,
        source: '{"subagent":{"thread_spawn":{"parent_thread_id":"parent-1"}}}',
        parent_thread_id: 'parent-1',
      },
      {
        id: 'fork-b',
        model: 'gpt-5.6-sol',
        cwd: '/Users/dev/proj',
        tokens_used: 1_624_000_000,
        created_at: t0 + 40010,
        updated_at: t0 + 40620,
        source: '{"subagent":{"thread_spawn":{"parent_thread_id":"parent-1"}}}',
        parent_thread_id: 'parent-1',
      },
      {
        id: 'fork-c',
        model: 'gpt-5.6-sol',
        cwd: '/Users/dev/proj',
        tokens_used: 1_623_500_000,
        created_at: t0 + 40015,
        updated_at: t0 + 40590,
        source: '{"subagent":{"thread_spawn":{"parent_thread_id":"parent-1"}}}',
        parent_thread_id: 'parent-1',
      },
      // A fresh non-forked subagent starting from 0: 15M over 40 minutes
      {
        id: 'fresh-sub',
        model: 'gpt-6.3-astra',
        cwd: '/Users/dev/proj',
        tokens_used: 15_000_000,
        created_at: t0 + 50000,
        updated_at: t0 + 52400,
        source: '{"subagent":{"thread_spawn":{"parent_thread_id":"parent-1"}}}',
        parent_thread_id: 'parent-1',
      },
    ];

    const { netById, forkedAdjustedCount } = computeForkDedupedThreadTokens(rows);
    expect(netById.get('parent-1')).toBe(2_400_000_000);
    expect(netById.get('fresh-sub')).toBe(15_000_000);
    expect(forkedAdjustedCount).toBe(3);

    // Each forked sibling should have >90% of its inherited 16.2亿 baseline stripped
    expect(netById.get('fork-a')!).toBeLessThan(100_000_000);
    expect(netById.get('fork-b')!).toBeLessThan(100_000_000);
    expect(netById.get('fork-c')!).toBeLessThan(100_000_000);
  });
});

describe('Local HTTP server security hardening', () => {
  it('blocks non-loopback Host headers (DNS Rebinding protection) and cross-origin imports', async () => {
    const server = await startServer({ port: 0, mode: 'demo' });
    try {
      // 1. Forged Host header should be rejected with 403
      const rebindStatus = await new Promise<number>((resolve, reject) => {
        const req = http.request(
          {
            hostname: '127.0.0.1',
            port: server.port,
            path: '/api/health',
            method: 'GET',
            headers: { Host: 'evil.attacker.com:4173' },
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on('error', reject);
        req.end();
      });
      expect(rebindStatus).toBe(403);

      // 2. Cross-origin POST /api/import should be rejected with 403
      const demo = generateDemoReport('7d');
      const csrfStatus = await new Promise<number>((resolve, reject) => {
        const body = JSON.stringify(demo);
        const req = http.request(
          {
            hostname: '127.0.0.1',
            port: server.port,
            path: '/api/import',
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(body),
              Origin: 'https://evil.example.com',
            },
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on('error', reject);
        req.write(body);
        req.end();
      });
      expect(csrfStatus).toBe(403);
    } finally {
      await server.close();
    }
  });
});

describe('Domestic Chinese models, Storytelling insights, Supplements & Floating 3D HTML card', () => {
  it('recognizes domestic Chinese frontier models cleanly', () => {
    expect(normalizeModelName('moonshot/kimi-k2-0711').provider).toBe('moonshot');
    expect(normalizeModelName('zhipu/glm-4.6-plus').provider).toBe('zhipu');
    expect(normalizeModelName('doubao-seed-code').provider).toBe('bytedance');
    expect(normalizeModelName('minimax-m2.5').provider).toBe('minimax');
    expect(normalizeModelName('deepseek-v3.2').model).toBe('deepseek-v3.2');
  });

  it('merges manual year-end supplements live and upgrades cultivation tier accurately', () => {
    const base = generateDemoReport('year'); // ~271M (元婴期)
    const { report, addedTokens, activeCount } = applyManualSupplements(base, [
      {
        id: 's1',
        label: 'Codex Cloud Delta',
        tool: 'codex',
        model: 'gpt-5.6-sol',
        tokens: 150_000_000_000, // +1,500亿
        enabled: true,
      },
      {
        id: 's2',
        label: 'Disabled Item',
        tool: 'other',
        model: 'kimi-k2',
        tokens: 50_000_000_000,
        enabled: false,
      },
    ]);

    expect(activeCount).toBe(1);
    expect(addedTokens).toBe(150_000_000_000);
    expect(report.summary.totalTokens).toBe(base.summary.totalTokens + 150_000_000_000);
    expect(report.insights.cultivation?.current.realmZh).toBe('合体期');
    // Supplements must NOT fabricate cache reads, output tokens, cache savings, or bump requests/sessions
    expect(report.summary.cacheReadTokens).toBe(base.summary.cacheReadTokens);
    expect(report.summary.outputTokens).toBe(base.summary.outputTokens);
    expect(report.summary.cacheSavedUsd).toBe(base.summary.cacheSavedUsd);
    expect(report.summary.cacheHitRate).toBe(base.summary.cacheHitRate);
    expect(report.summary.totalRequests).toBe(base.summary.totalRequests);
    expect(report.summary.totalSessions).toBe(base.summary.totalSessions);
    const codexToolBase = base.byTool.find((t) => t.tool === 'codex');
    const codexToolMerged = report.byTool.find((t) => t.tool === 'codex');
    expect(codexToolMerged?.requests).toBe(codexToolBase?.requests ?? 0);
    expect(codexToolMerged?.sessions).toBe(codexToolBase?.sessions ?? 0);
    expect(report.insights.mostUsedModel).toBe(report.byModel[0].displayName);
    expect(report.insights.highlightsZh.some((h) => h.includes('合体期'))).toBe(true);
    expect(report.insights.highlightsEn.some((h) => h.includes('Body Integration'))).toBe(true);

    const story = generateStoryInsights(report);
    expect(story.achievements).toHaveLength(8);
    expect(story.unlockedCount).toBeGreaterThanOrEqual(5);
    expect(story.topWeapons.length).toBeGreaterThanOrEqual(3);
  });

  it('never fabricates cache savings or unlocks fake Cache Alchemist medal from manual supplements on a zero-local report', () => {
    const base = generateDemoReport('7d');
    const emptyBase = {
      ...base,
      meta: { ...base.meta, mode: 'local' as const },
      summary: {
        ...base.summary,
        totalTokens: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        totalCostUsd: 0,
        uncachedCostUsd: 0,
        cacheSavedUsd: 0,
        cacheHitRate: 0,
        activeDays: 0,
        longestStreak: 0,
        currentStreak: 0,
        peakDay: null,
        totalSessions: 0,
        totalRequests: 0,
      },
      byModel: [],
      byProvider: [],
      byTool: [],
      byProject: [],
    };

    const { report } = applyManualSupplements(emptyBase, [
      {
        id: 'cloud-only',
        label: 'Cloud Supplement',
        tool: 'codex',
        model: 'gpt-5-codex',
        tokens: 200_000_000,
        enabled: true,
      },
    ]);

    expect(report.summary.cacheReadTokens).toBe(0);
    expect(report.summary.outputTokens).toBe(0);
    expect(report.summary.cacheSavedUsd).toBe(0);
    expect(report.summary.cacheHitRate).toBe(0);
    expect(report.summary.totalRequests).toBe(0);
    expect(report.summary.totalSessions).toBe(0);
    expect(report.byTool[0].requests).toBe(0);
    expect(report.byTool[0].sessions).toBe(0);

    const story = generateStoryInsights(report);
    const cacheMedal = story.achievements.find((a) => a.id === 'cache-alchemist');
    expect(cacheMedal?.unlocked).toBe(false);
    expect(story.walletShield.metaphorZh).toBe('');
    expect(story.walletShield.metaphorEn).toBe('');
    expect(story.walletShield.headlineZh).not.toContain('宵夜');
  });

  it('keeps typingYearsApprox accurate for small token volumes and avoids fake 1-year claims', () => {
    const base = generateDemoReport('7d');
    const smallReport = {
      ...base,
      summary: {
        ...base.summary,
        totalTokens: 120_000,
        cacheSavedUsd: 0,
        cacheHitRate: 0,
      },
      insights: {
        ...base.insights,
        funEquivalents: {
          ...base.insights.funEquivalents,
          novelsRead: 1,
          bookPages: 343,
          codeLinesApprox: 800,
        },
      },
    };
    const story = generateStoryInsights(smallReport);
    expect(story.typingYearsApprox).toBeLessThan(1);
    expect(story.heroPoeticZh).not.toContain('1 年');
    expect(story.heroPoeticEn).not.toContain('1 human years');
    expect(story.walletShield.metaphorZh).toBe('');
  });

  it('generates self-contained zero-CDN floating 3D HTML card with XSS escaping, hideCost scrubbing & dual-form options', () => {
    const demo = generateDemoReport('year');
    const html = generateFloatingHtmlCard(demo, {
      lang: 'zh',
      handle: '<script>alert(1)</script>',
      privacy: true,
    });

    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('spirit-canvas');
    expect(html).toContain('relicCard');
    expect(html).toContain('billCard');
    expect(html).toContain('feTurbulence');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toMatch(/fonts\.googleapis\.com|cdn\.jsdelivr|unpkg\.com/i);
    // Honest default sourceLabel for demo mode
    expect(html).toContain('DEMO SAMPLE · NOT SCANNED');

    // hideCost: true must scrub ALL dollar amounts including back-face Cache Alchemist medal and Silver Bill
    const noCostHtml = generateFloatingHtmlCard(demo, {
      lang: 'zh',
      hideCost: true,
      initialForm: 'bill',
      initialBillTone: 'bone',
      sourceLabel: 'LOCAL VERIFIED',
    });
    expect(noCostHtml).not.toMatch(/\$\d/);
    expect(noCostHtml).toContain('命中 ');
    expect(noCostHtml).not.toContain('省 $');
    expect(noCostHtml).toContain('class="talisman-wrap hidden"');
    expect(noCostHtml).toContain('class="bill-wrap"');
    expect(noCostHtml).toContain('class="bill-card bone"');
    expect(noCostHtml).toContain('LOCAL VERIFIED');

    // English hideCost & local mode default sourceLabel
    const localReport = { ...demo, meta: { ...demo.meta, mode: 'local' as const } };
    const noCostEnHtml = generateFloatingHtmlCard(localReport, {
      lang: 'en',
      hideCost: true,
    });
    expect(noCostEnHtml).not.toMatch(/\$\d/);
    expect(noCostEnHtml).toContain(' Hit</div>');
    expect(noCostEnHtml).not.toContain('Saved $');
    expect(noCostEnHtml).toContain('100% OFFLINE');

    // XSS escaping on numeric/imported fields like summary.activeDays & longestStreak
    const malicious = JSON.parse(JSON.stringify(demo)) as typeof demo;
    (malicious.summary as unknown as Record<string, unknown>).activeDays = '<img src=x onerror=alert(1)>';
    (malicious.summary as unknown as Record<string, unknown>).longestStreak = '<b>99</b>';
    const safeHtml = generateFloatingHtmlCard(malicious, { lang: 'en' });
    expect(safeHtml).not.toContain('<img src=x onerror=alert(1)>');
    expect(safeHtml).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(safeHtml).not.toContain('<b>99</b>');
    expect(safeHtml).toContain('&lt;b&gt;99&lt;/b&gt;');
  });
});
