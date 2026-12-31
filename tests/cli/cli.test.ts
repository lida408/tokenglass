import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateDemoReport } from '../../src/core/demo.js';
import type { TokenReport } from '../../src/types/report.js';
import {
  formatPercent,
  formatTokensCompact,
  formatUsd,
  generateMarkdownSummary,
  generateSocialCaption,
  sanitizeReportForExport,
} from '../../src/cli/format.js';
import {
  buildBrowserLaunchUrl,
  createCliProgram,
  inspectLocalScanPlan,
  type CliDependencies,
} from '../../src/cli/index.js';
import { generateGithubSvgCard } from '../../src/cli/svg-card.js';
import {
  renderCompactSummary,
  renderTerminalReceipt,
  stripAnsi,
  visibleWidth,
} from '../../src/cli/terminal.js';

function makeEmptyReport(): TokenReport {
  const base = generateDemoReport('7d', { now: new Date('2026-06-15T12:00:00Z') });
  return {
    ...base,
    meta: {
      ...base.meta,
      mode: 'local',
      totalEventsRaw: 0,
      totalEventsDeduped: 0,
    },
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
    dailySeries: [],
    byModel: [],
    byProvider: [],
    byTool: [],
    byProject: [],
  };
}

describe('CLI formatters & privacy sanitization', () => {
  it('formats tokens, percentages, and USD values cleanly', () => {
    expect(formatTokensCompact(0)).toBe('0');
    expect(formatTokensCompact(950)).toBe('950');
    expect(formatTokensCompact(15_400)).toBe('15.4K');
    expect(formatTokensCompact(271_200_000)).toBe('271.2M');
    expect(formatTokensCompact(1_420_000_000)).toBe('1.42B');
    expect(formatUsd(348.2)).toBe('$348.20');
    expect(formatUsd(348.2, { hideCost: true })).toBe('•••');
    expect(formatPercent(0.765)).toBe('76.5%');
  });

  it('masks project names and redacts local filesystem paths when privacy is enabled', () => {
    const report = generateDemoReport('year', { privacySafe: false });
    report.meta.scannedTools[0].pathsChecked = [
      '/Users/secretuser/.claude/projects',
      '/ARCHIVE/external-ssd/codex-logs',
    ];

    const sanitized = sanitizeReportForExport(report, { privacy: true });

    expect(sanitized.meta.privacySafe).toBe(true);
    // Original report must remain unmutated
    expect(report.meta.privacySafe).toBe(false);
    expect(report.byProject[0].projectName).toBe('tokenglass');

    for (const p of sanitized.byProject) {
      expect(p.projectName).toBe(p.maskedName);
      expect(p.projectName).not.toBe('tokenglass');
      expect(p.projectName).not.toBe('nebula-runtime');
    }
    expect(sanitized.meta.scannedTools[0].pathsChecked[0]).toBe('~/.claude/projects');
    expect(sanitized.meta.scannedTools[0].pathsChecked[0]).not.toContain('secretuser');
    expect(sanitized.meta.scannedTools[0].pathsChecked[1]).toBe('<redacted-dir>');
    expect(sanitized.meta.scannedTools[0].pathsChecked[1]).not.toContain('ARCHIVE');
  });

  it('generates bilingual social captions respecting hideCost', () => {
    const report = generateDemoReport('year');
    const enFull = generateSocialCaption(report, { lang: 'en', hideCost: false });
    const enNoCost = generateSocialCaption(report, { lang: 'en', hideCost: true });
    const zhFull = generateSocialCaption(report, { lang: 'zh', hideCost: false });

    expect(enFull).toContain('npx -y github:lida408/tokenglass');
    expect(enFull).toContain('$');
    expect(enNoCost).not.toContain('$');
    expect(zhFull).toContain('npx -y github:lida408/tokenglass');
    expect(zhFull).toContain('TokenGlass');
  });
});

describe('GitHub README SVG Card Generator', () => {
  it('produces valid, self-contained XML SVG with zero external font imports and no NaN/undefined', () => {
    const report = generateDemoReport('year', { now: new Date('2026-06-15T12:00:00Z') });
    const svg = generateGithubSvgCard(report, {
      theme: 'dark',
      lang: 'en',
      handle: 'octocat',
    });

    expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg" width="840" height="440"');
    expect(svg.trim().endsWith('</svg>')).toBe(true);
    expect(svg).toContain('@octocat');
    expect(svg).toContain('npx -y github:lida408/tokenglass');
    expect(svg).toContain('CACHE SAVED');
    expect(svg).toContain('CULTIVATION RANK');
    expect(svg).toContain('Midnight Alchemist');
    expect(svg).toContain('d active · ');
    expect(svg).not.toContain('ses…');

    // Zero broken numeric interpolations or external web font fetches
    expect(svg).not.toContain('NaN');
    expect(svg).not.toContain('undefined');
    expect(svg).not.toContain('Infinity');
    expect(svg).not.toMatch(/@import|fonts\.googleapis\.com|<link/i);
  });

  it('escapes XML special characters in user handle safely', () => {
    const report = generateDemoReport('30d');
    const svg = generateGithubSvgCard(report, {
      handle: '<script>&"evil"',
      theme: 'light',
      lang: 'zh',
      hideCost: true,
    });

    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;&amp;&quot;evil&quot;');
    expect(svg).toContain('#FFFFFF'); // light theme canvas
    expect(svg).toContain('缓存命中率'); // zh + hideCost label
    expect(svg).not.toMatch(/\$\d/); // dollar spend hidden
  });

  it('handles an empty zero-token report without NaN or crashing', () => {
    const empty = makeEmptyReport();
    const svg = generateGithubSvgCard(empty, { theme: 'dark', lang: 'en' });

    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('No model usage recorded');
    expect(svg).not.toContain('NaN');
    expect(svg).not.toContain('undefined');
  });
});

describe('Terminal ANSI Receipt & Unicode Heatmap Renderer', () => {
  it('renders perfectly aligned 76-column rows in both EN and ZH (color and no-color)', () => {
    const report = generateDemoReport('year', { now: new Date('2026-06-15T12:00:00Z') });

    for (const lang of ['en', 'zh'] as const) {
      for (const color of [true, false]) {
        const output = renderTerminalReceipt(report, {
          color,
          lang,
          handle: '@dev',
          privacy: true,
        });

        if (color) {
          expect(output).toContain('\x1b[');
        } else {
          expect(output).not.toContain('\x1b[');
        }

        const lines = output.trimEnd().split('\n');
        expect(lines.length).toBeGreaterThan(20);

        for (const line of lines) {
          expect(visibleWidth(line)).toBe(76);
        }

        const plain = stripAnsi(output);
        expect(plain).toContain('TOKENGLASS');
        expect(plain).toContain('@dev');
        expect(plain).toContain('npx -y github:lida408/tokenglass');
        // Privacy mode masks demo project names
        expect(plain).toContain('project-alpha');
        expect(plain).not.toContain('nebula-runtime');
      }
    }
  });

  it('hides dollar prices when hideCost is enabled and handles empty reports cleanly', () => {
    const report = generateDemoReport('30d');
    const hiddenOut = stripAnsi(
      renderTerminalReceipt(report, { color: false, hideCost: true }),
    );
    expect(hiddenOut).toContain('PRICES HIDDEN');
    expect(hiddenOut).not.toMatch(/\$\d+\.\d{2}/);

    const emptyOut = stripAnsi(
      renderTerminalReceipt(makeEmptyReport(), { color: false }),
    );
    expect(emptyOut).toContain('No local AI usage events found');
    for (const line of emptyOut.trimEnd().split('\n')) {
      expect(visibleWidth(line)).toBe(76);
    }
  });

  it('renders compact server startup summary with aligned borders', () => {
    const report = generateDemoReport('year');
    const summary = renderCompactSummary(report, 'http://127.0.0.1:4173', { color: false });
    expect(summary).toContain('http://127.0.0.1:4173');
    for (const line of summary.trimEnd().split('\n')) {
      expect(visibleWidth(line)).toBe(76);
    }
  });
});

describe('CLI command & argument routing', () => {
  const tmpDirs: string[] = [];

  afterEach(async () => {
    while (tmpDirs.length > 0) {
      const dir = tmpDirs.pop();
      if (dir) {
        await fsp.rm(dir, { recursive: true, force: true });
      }
    }
  });

  function createMockHarness(overrides: Partial<CliDependencies> = {}) {
    let stdoutBuf = '';
    let stderrBuf = '';
    const openBrowser = vi.fn();
    const closeServer = vi.fn(async () => {});
    const startServer = vi.fn(async (opts) => ({
      url: `http://127.0.0.1:${opts?.port ?? 4173}`,
      port: opts?.port ?? 4173,
      host: '127.0.0.1',
      close: closeServer,
    }));
    const generateLocalReport = vi.fn(async (opts) => {
      const demo = generateDemoReport(opts?.range ?? 'year', {
        privacySafe: Boolean(opts?.privacySafe),
      });
      return {
        ...demo,
        meta: { ...demo.meta, mode: 'local' as const },
      };
    });

    const deps: Partial<CliDependencies> = {
      generateLocalReport,
      startServer,
      openBrowser,
      stdout: (chunk) => {
        stdoutBuf += chunk;
      },
      stderr: (chunk) => {
        stderrBuf += chunk;
      },
      isTTY: false,
      env: {},
      registerShutdown: vi.fn(),
      ...overrides,
    };

    return {
      deps,
      getStdout: () => stdoutBuf,
      getStderr: () => stderrBuf,
      mocks: { openBrowser, startServer, generateLocalReport, closeServer },
    };
  }

  it('supports `tokenglass --demo --terminal` without starting server', async () => {
    const h = createMockHarness();
    const program = createCliProgram(h.deps);

    await program.parseAsync(['node', 'tokenglass', '--demo', '--terminal', '--range', '90d']);

    expect(h.mocks.startServer).not.toHaveBeenCalled();
    expect(h.mocks.generateLocalReport).not.toHaveBeenCalled();
    expect(h.getStdout()).toContain('TOKENGLASS');
    expect(h.getStdout()).toContain('LAST 90 DAYS');
  });

  it('supports `tokenglass receipt --demo --lang zh --privacy`', async () => {
    const h = createMockHarness();
    const program = createCliProgram(h.deps);

    await program.parseAsync([
      'node',
      'tokenglass',
      'receipt',
      '--demo',
      '--lang',
      'zh',
      '--privacy',
      '--no-color',
    ]);

    expect(h.getStdout()).toContain('本地 AI Token 消费热敏小票');
    expect(h.getStdout()).toContain('project-alpha');
    expect(h.getStdout()).not.toContain('nebula-runtime');
    expect(h.getStdout()).not.toContain('\x1b[');
  });

  it('starts local server on default command and respects --no-open & --port', async () => {
    const h = createMockHarness();
    const program = createCliProgram(h.deps);

    await program.parseAsync(['node', 'tokenglass', '--demo', '--port', '4888', '--no-open']);

    expect(h.mocks.startServer).toHaveBeenCalledWith(
      expect.objectContaining({
        port: 4888,
        mode: 'demo',
        range: 'year',
        privacySafe: false,
      }),
    );
    expect(h.mocks.openBrowser).not.toHaveBeenCalled();
    expect(h.getStdout()).toContain('http://127.0.0.1:4888');
  });

  it('exports standalone SVG, privacy-masked JSON, and Markdown files (both flag positions)', async () => {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tokenglass-cli-test-'));
    tmpDirs.push(tmpDir);

    // 1. `--demo` BEFORE `export` (exact pattern used in verifier checklist!)
    const svgPath = path.join(tmpDir, 'nested', 'card.svg');
    const h1 = createMockHarness();
    await createCliProgram(h1.deps).parseAsync([
      'node',
      'tokenglass',
      '--demo',
      'export',
      '--format',
      'svg',
      '--out',
      svgPath,
      '--theme',
      'light',
      '--handle',
      'dage',
    ]);
    const svgContent = await fsp.readFile(svgPath, 'utf8');
    expect(svgContent).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svgContent).toContain('@dage');
    expect(svgContent).toContain('#FFFFFF');
    expect(svgContent).not.toContain('NaN');

    // 2. `--demo` and `--privacy` AFTER `export` -> JSON snapshot
    const jsonPath = path.join(tmpDir, 'snapshot.json');
    const h2 = createMockHarness();
    await createCliProgram(h2.deps).parseAsync([
      'node',
      'tokenglass',
      'export',
      '--demo',
      '--privacy',
      '-f',
      'json',
      '-o',
      jsonPath,
    ]);
    const jsonData = JSON.parse(await fsp.readFile(jsonPath, 'utf8')) as TokenReport;
    expect(jsonData.meta.privacySafe).toBe(true);
    expect(jsonData.byProject[0].projectName).toBe('project-alpha');

    // 3. Markdown export to stdout (when --out omitted)
    const h3 = createMockHarness();
    await createCliProgram(h3.deps).parseAsync([
      'node',
      'tokenglass',
      'export',
      '--demo',
      '--format',
      'md',
      '--lang',
      'en',
    ]);
    const mdOut = h3.getStdout();
    expect(mdOut).toContain('# TokenGlass AI Token Report');
    expect(mdOut).toContain('## Model Breakdown');
    expect(mdOut).toContain('npx -y github:lida408/tokenglass');
  });

  it('supports `tokenglass --dry-run` pre-flight transparent inspection covering all 14 scanners without scanning or starting server', async () => {
    const hZh = createMockHarness({
      env: { XDG_DATA_HOME: '/tmp/custom-xdg-data' },
    });
    await createCliProgram(hZh.deps).parseAsync(['node', 'tokenglass', '--dry-run', '--lang', 'zh']);
    expect(hZh.mocks.generateLocalReport).not.toHaveBeenCalled();
    expect(hZh.mocks.startServer).not.toHaveBeenCalled();
    expect(hZh.getStdout()).toContain('--dry-run');
    expect(hZh.getStdout()).toContain('0 个外部 npm 运行时依赖');
    expect(hZh.getStdout()).toContain('Claude Code');
    expect(hZh.getStdout()).toContain('Cline');
    expect(hZh.getStdout()).toContain('Roo Code');
    expect(hZh.getStdout()).toContain('antigravity/metrics');
    expect(hZh.getStdout()).toContain('/tmp/custom-xdg-data/opencode');
    expect(hZh.getStdout()).toContain('100% 本地只读流式提取数值与时间元数据');

    const hEn = createMockHarness();
    await createCliProgram(hEn.deps).parseAsync(['node', 'tokenglass', '--dry-run', '--lang', 'en']);
    expect(hEn.mocks.generateLocalReport).not.toHaveBeenCalled();
    expect(hEn.mocks.startServer).not.toHaveBeenCalled();
    expect(hEn.getStdout()).toContain('0 third-party npm runtime dependencies');
    expect(hEn.getStdout()).toContain('Strict Never-Touch Boundaries');
    expect(hEn.getStdout()).toContain('Cline');
    expect(hEn.getStdout()).toContain('Roo Code');

    const plan = inspectLocalScanPlan({
      homeDir: '/Users/tester',
      platform: 'darwin',
      env: { XDG_DATA_HOME: '/Users/tester/.xdg-data' },
    });
    expect(plan).toHaveLength(14);
    expect(plan.map((t) => t.tool)).toEqual([
      'claude-code',
      'codex',
      'gemini-cli',
      'opencode',
      'cursor',
      'cline',
      'roo-code',
      'windsurf',
      'antigravity',
      'aider',
      'qwen-code',
      'kimi-cli',
      'trae',
      'openclaw',
    ]);
    const opencodeTarget = plan.find((t) => t.tool === 'opencode');
    expect(opencodeTarget?.paths.map((p) => p.displayPath)).toContain('~/.xdg-data/opencode');
    const agTarget = plan.find((t) => t.tool === 'antigravity');
    expect(agTarget?.paths.map((p) => p.displayPath)).toContain('~/.gemini/antigravity/metrics');
  });

  it('passes non-default --lang and --theme query params to openBrowser while printing clean server.url', async () => {
    expect(buildBrowserLaunchUrl('http://127.0.0.1:4173', { lang: 'en', theme: 'dark' })).toBe(
      'http://127.0.0.1:4173',
    );
    expect(buildBrowserLaunchUrl('http://127.0.0.1:4173', { lang: 'zh', theme: 'dark' })).toBe(
      'http://127.0.0.1:4173?lang=zh',
    );
    expect(buildBrowserLaunchUrl('http://127.0.0.1:4173', { lang: 'en', theme: 'light' })).toBe(
      'http://127.0.0.1:4173?theme=light',
    );
    expect(buildBrowserLaunchUrl('http://127.0.0.1:4173', { lang: 'zh', theme: 'light' })).toBe(
      'http://127.0.0.1:4173?lang=zh&theme=light',
    );

    const h = createMockHarness();
    await createCliProgram(h.deps).parseAsync([
      'node',
      'tokenglass',
      '--demo',
      '--port',
      '4999',
      '--lang',
      'zh',
      '--theme',
      'light',
    ]);
    expect(h.mocks.openBrowser).toHaveBeenCalledWith(
      'http://127.0.0.1:4999?lang=zh&theme=light',
    );
    expect(h.getStdout()).toContain('http://127.0.0.1:4999');
    expect(h.getStdout()).not.toContain('http://127.0.0.1:4999?lang=zh');
  });

  it('excludes ~/.codex root from codex customPaths when --extra-dir is supplied', async () => {
    const h = createMockHarness({ homeDir: '/Users/tester' });
    await createCliProgram(h.deps).parseAsync([
      'node',
      'tokenglass',
      '--terminal',
      '--extra-dir',
      '/tmp/archive-codex',
    ]);
    const callArg = h.mocks.generateLocalReport.mock.calls[0]?.[0];
    expect(callArg?.customPaths?.codex).toEqual([
      path.join('/Users/tester', '.codex', 'sessions'),
      path.join('/Users/tester', '.codex', 'archived_sessions'),
      path.resolve('/tmp/archive-codex'),
    ]);
    expect(callArg?.customPaths?.codex).not.toContain(path.join('/Users/tester', '.codex'));
  });

  it('rejects invalid --range or --format with clear error messages', async () => {
    const h = createMockHarness();
    await expect(
      createCliProgram(h.deps).parseAsync(['node', 'tokenglass', '--demo', '--range', '5y', '--terminal']),
    ).rejects.toThrow(/Invalid --range/);

    await expect(
      createCliProgram(h.deps).parseAsync(['node', 'tokenglass', '--demo', 'export', '--format', 'pdf']),
    ).rejects.toThrow(/Invalid --format/);
  });

  it('generates clean Markdown summary in Chinese with privacy masking', () => {
    const report = generateDemoReport('30d');
    const md = generateMarkdownSummary(report, { lang: 'zh', privacy: true, handle: 'tester' });
    expect(md).toContain('# TokenGlass AI Token 账单 — @tester');
    expect(md).toContain('project-alpha');
    expect(md).not.toContain('nebula-runtime');
  });
});
