import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ALL_SCANNERS, createUsageCache, generateDemoReport, generateLocalReport, type LocalReportOptions, type ScanAllResult } from '../core/index.js';
import { startServer, type StartedServer, type StartServerOptions } from '../server.js';
import type { ProfileReference, ReportFilterOptions, TimeRange, TokenReport, ToolId } from '../types/report.js';
import {
  generateMarkdownSummary,
  sanitizeReportForExport,
  type Lang,
} from './format.js';
import { generateGithubSvgCard } from './svg-card.js';
import { renderCompactSummary, renderTerminalReceipt } from './terminal.js';

const CLI_VERSION = '0.1.0';
const VALID_RANGES: ReadonlySet<TimeRange> = new Set([
  'today',
  '7d',
  '30d',
  '90d',
  'year',
  'all',
]);
const VALID_FORMATS = new Set(['svg', 'json', 'md']);
const VALID_THEMES = new Set(['dark', 'light']);
const VALID_LANGS = new Set(['en', 'zh']);

export interface CliDependencies {
  generateLocalReport: (options?: LocalReportOptions) => Promise<TokenReport>;
  generateDemoReport: typeof generateDemoReport;
  startServer: (options?: StartServerOptions) => Promise<StartedServer>;
  openBrowser: (url: string) => void;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  isTTY: boolean;
  env: NodeJS.ProcessEnv;
  homeDir?: string;
  platform?: NodeJS.Platform;
  registerShutdown?: (server: StartedServer) => void;
}

export interface NormalizedGlobalOptions {
  demo: boolean;
  terminal: boolean;
  dryRun: boolean;
  range: TimeRange;
  privacy: boolean;
  hideCost: boolean;
  port: number;
  open: boolean;
  handle?: string;
  theme: 'dark' | 'light';
  lang: Lang;
  color: boolean;
  extraDirs: string[];
  codexDirs?: string[];
  tool?: ToolId;
  calendar?: ReportFilterOptions['calendar'];
  cacheDir?: string;
  codexAccount?: boolean;
}

export interface DryRunTarget {
  tool: string;
  label: string;
  paths: { displayPath: string; exists: boolean }[];
}

export interface CliProgram {
  parseAsync(argv: string[]): Promise<void>;
}

function defaultOpenBrowser(url: string): void {
  try {
    let cmd: string;
    let args: string[];
    if (process.platform === 'darwin') {
      cmd = 'open';
      args = [url];
    } else if (process.platform === 'win32') {
      cmd = 'cmd';
      args = ['/c', 'start', '', url];
    } else {
      cmd = 'xdg-open';
      args = [url];
    }
    const child = spawn(cmd, args, {
      detached: true,
      stdio: 'ignore',
    });
    child.on('error', () => {
      // Ignore headless / missing browser launcher errors gracefully
    });
    child.unref();
  } catch {
    // Non-fatal in headless environments
  }
}

function defaultRegisterShutdown(server: StartedServer, stderr: (s: string) => void): void {
  let closing = false;
  const shutdown = () => {
    if (closing) return;
    closing = true;
    server
      .close()
      .then(() => process.exit(0))
      .catch((err) => {
        stderr(`Error shutting down server: ${err instanceof Error ? err.message : String(err)}\n`);
        process.exit(1);
      });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

function parseRange(raw?: string): TimeRange {
  if (!raw) return 'year';
  const lowered = raw.toLowerCase() as TimeRange;
  if (!VALID_RANGES.has(lowered)) {
    throw new Error(
      `Invalid --range "${raw}". Expected one of: today, 7d, 30d, 90d, year, all.`,
    );
  }
  return lowered;
}

function parseTheme(raw?: string): 'dark' | 'light' {
  if (!raw) return 'dark';
  const lowered = raw.toLowerCase();
  if (!VALID_THEMES.has(lowered)) {
    throw new Error(`Invalid --theme "${raw}". Expected "dark" or "light".`);
  }
  return lowered as 'dark' | 'light';
}

function parseLang(raw?: string): Lang {
  if (!raw) return 'en';
  const lowered = raw.toLowerCase();
  if (lowered === 'zh-cn' || lowered === 'zh_cn') return 'zh';
  if (!VALID_LANGS.has(lowered)) {
    throw new Error(`Invalid --lang "${raw}". Expected "en" or "zh".`);
  }
  return lowered as Lang;
}

function parsePort(raw?: string): number {
  if (raw === undefined || raw === '') return 4173;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 65535) {
    throw new Error(`Invalid --port "${raw}". Expected an integer between 0 and 65535.`);
  }
  return n;
}

function parseFormat(raw?: string): 'svg' | 'json' | 'md' {
  const lowered = (raw ?? 'svg').toLowerCase();
  if (lowered === 'markdown') return 'md';
  if (!VALID_FORMATS.has(lowered)) {
    throw new Error(`Invalid --format "${raw}". Expected one of: svg, json, md.`);
  }
  return lowered as 'svg' | 'json' | 'md';
}

function buildCustomPathsFromExtraDirs(
  extraDirs: string[],
  homeDir: string = os.homedir(),
  codexDirs: string[] = [],
): Partial<Record<ToolId, string[]>> | undefined {
  if (extraDirs.length === 0 && codexDirs.length === 0) return undefined;
  const resolved = extraDirs.map((d) => path.resolve(d));
  return {
    codex: [
      path.join(homeDir, '.codex', 'sessions'),
      path.join(homeDir, '.codex', 'archived_sessions'),
      ...resolved,
      ...codexDirs.map(d => path.resolve(d)),
    ],
    'claude-code': [
      path.join(homeDir, '.claude', 'projects'),
      path.join(homeDir,'.claude-magpie-desktop','projects'),
      path.join(homeDir, '.config', 'claude', 'projects'),
      ...resolved,
    ],
  };
}

export function buildBrowserLaunchUrl(
  serverUrl: string,
  opts: Pick<NormalizedGlobalOptions, 'lang' | 'theme'>,
): string {
  const params = new URLSearchParams();
  if (opts.lang !== 'en') {
    params.set('lang', opts.lang);
  }
  if (opts.theme !== 'dark') {
    params.set('theme', opts.theme);
  }
  const qs = params.toString();
  if (!qs) return serverUrl;
  const sep = serverUrl.includes('?') ? '&' : '?';
  return `${serverUrl}${sep}${qs}`;
}

function redactHome(p: string, homeDir: string): string {
  if (p === homeDir) return '~';
  if (p.startsWith(`${homeDir}${path.sep}`)) {
    return `~/${p.slice(homeDir.length + 1).replace(/\\/g, '/')}`;
  }
  return p;
}

/**
 * Inspects which read-only telemetry directories would be checked by a local scan
 * without reading any file contents, opening any database, or starting any server.
 */
export function inspectLocalScanPlan(options: {
  homeDir?: string;
  platform?: NodeJS.Platform;
  extraDirs?: string[];
  env?: NodeJS.ProcessEnv;
} = {}): DryRunTarget[] {
  const home = options.homeDir ?? os.homedir();
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming');

  const getVscodeExtensionPaths = (extensionId: string): string[] => {
    const editors = ['Code', 'Code - Insiders', 'Cursor', 'VSCodium', 'Windsurf', 'Trae', 'Trae CN'];
    if (platform === 'darwin') {
      return editors.map((editor) =>
        path.join(home, 'Library', 'Application Support', editor, 'User', 'globalStorage', extensionId),
      );
    }
    if (platform === 'win32') {
      return editors.map((editor) => path.join(appData, editor, 'User', 'globalStorage', extensionId));
    }
    return editors.map((editor) =>
      path.join(home, '.config', editor, 'User', 'globalStorage', extensionId),
    );
  };

  const opencodePaths = Array.from(
    new Set([
      ...(env.XDG_DATA_HOME ? [path.join(env.XDG_DATA_HOME, 'opencode')] : []),
      path.join(home, '.local', 'share', 'opencode'),
      path.join(home, '.opencode'),
    ]),
  );

  const cursorPaths =
    platform === 'darwin'
      ? [path.join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'state.vscdb')]
      : platform === 'win32'
        ? [path.join(appData, 'Cursor', 'User', 'globalStorage', 'state.vscdb')]
        : [path.join(home, '.config', 'Cursor', 'User', 'globalStorage', 'state.vscdb')];

  const traePaths =
    platform === 'darwin'
      ? [
          path.join(home, 'Library', 'Application Support', 'Trae', 'User', 'globalStorage'),
          path.join(home, 'Library', 'Application Support', 'Trae CN', 'User', 'globalStorage'),
        ]
      : platform === 'win32'
        ? [
            path.join(appData, 'Trae', 'User', 'globalStorage'),
            path.join(appData, 'Trae CN', 'User', 'globalStorage'),
          ]
        : [
            path.join(home, '.config', 'Trae', 'User', 'globalStorage'),
            path.join(home, '.config', 'Trae CN', 'User', 'globalStorage'),
          ];

  const rawTargets: { tool: string; label: string; rawPaths: string[] }[] = [
    {
      tool: 'claude-code',
      label: 'Claude Code',
      rawPaths: [path.join(home, '.claude', 'projects'), path.join(home,'.claude-magpie-desktop','projects'), path.join(home, '.config', 'claude', 'projects')],
    },
    {
      tool: 'codex',
      label: 'Codex CLI',
      rawPaths: [
        path.join(home, '.codex', 'sessions'),
        path.join(home, '.codex', 'archived_sessions'),
        path.join(home, '.codex'),
        path.join(home, '.codex', 'sqlite'),
      ],
    },
    {
      tool: 'gemini-cli',
      label: 'Gemini CLI',
      rawPaths: [path.join(home, '.gemini', 'tmp'), path.join(home, '.gemini', 'history')],
    },
    {
      tool: 'opencode',
      label: 'OpenCode',
      rawPaths: opencodePaths,
    },
    { tool: 'cursor', label: 'Cursor', rawPaths: cursorPaths },
    {
      tool: 'cline',
      label: 'Cline',
      rawPaths: getVscodeExtensionPaths('saoudrizwan.claude-dev'),
    },
    {
      tool: 'roo-code',
      label: 'Roo Code',
      rawPaths: getVscodeExtensionPaths('rooveterinaryinc.roo-cline'),
    },
    { tool: 'windsurf', label: 'Windsurf', rawPaths: [path.join(home, '.codeium', 'windsurf')] },
    {
      tool: 'antigravity',
      label: 'Antigravity',
      rawPaths: [
        path.join(home, '.gemini', 'antigravity', 'usage'),
        path.join(home, '.gemini', 'antigravity', 'metrics'),
        path.join(home, '.gemini', 'antigravity', 'brain'),
        path.join(home, '.gemini', 'antigravity', 'conversations'),
        path.join(home, '.gemini', 'antigravity-cli', 'brain'),
        path.join(home, '.gemini', 'antigravity-cli', 'conversations'),
      ],
    },
    {
      tool: 'aider',
      label: 'Aider',
      rawPaths: [path.join(home, '.aider'), path.join(home, '.aider.analytics.jsonl')],
    },
    {
      tool: 'qwen-code',
      label: 'Qwen Code (通义)',
      rawPaths: [path.join(home, '.qwen', 'tmp'), path.join(home, '.qwen', 'projects'), path.join(home, '.qwen', 'sessions')],
    },
    {
      tool: 'kimi-cli',
      label: 'Kimi CLI (月之暗面)',
      rawPaths: [path.join(home, '.kimi', 'sessions'), path.join(home, '.kimi', 'logs')],
    },
    { tool: 'trae', label: 'Trae / Trae CN (字节)', rawPaths: traePaths },
    {tool:'openclaw',label:'OpenClaw',rawPaths:[path.join(home,'.openclaw','agents')]},
  ];

  const extra = (options.extraDirs ?? []).map((d) => path.resolve(d));
  if (extra.length > 0) {
    rawTargets.push({
      tool: 'extra-dir',
      label: 'Extra Archive Dirs (--extra-dir)',
      rawPaths: extra,
    });
  }

  return rawTargets.map((item) => ({
    tool: item.tool,
    label: item.label,
    paths: item.rawPaths.map((p) => ({
      displayPath: redactHome(p, home),
      exists: fs.existsSync(p),
    })),
  }));
}

export function renderDryRunReport(targets: DryRunTarget[], lang: Lang, codexAccount = false): string {
  const foundCount = targets.filter((t) => t.paths.some((p) => p.exists)).length;
  const lines: string[] = [];

  if (lang === 'zh') {
    lines.push(
      codexAccount
        ? 'TokenGlass --dry-run 透明安全预检（未读取任何文件内容 · 已启用 Codex 官方账号汇总同步）'
        : 'TokenGlass --dry-run 透明安全预检（未读取任何文件内容 · 0 网络请求）',
    );
    lines.push('========================================================================');
    lines.push('运行依赖：0 个外部 npm 运行时依赖（纯 Node.js 原生 API，支持断网/飞行模式运行）');
    lines.push(`预计扫描：发现 ${foundCount} / ${targets.length} 组本地 AI 工具日志目录（100% 本地只读流式提取数值与时间元数据）`);
    if (codexAccount) {
      lines.push('账号同步：已显式传入 --codex-account，实际运行时会通过本机 Codex CLI (account/usage/read) 读取聚合计数');
    }
    lines.push('');
    for (const t of targets) {
      const hit = t.paths.some((p) => p.exists);
      lines.push(`${hit ? '[发现]' : '[未装]'} ${t.label}`);
      for (const p of t.paths) {
        lines.push(`       ${p.exists ? '✓' : '·'} ${p.displayPath}`);
      }
    }
    lines.push('');
    lines.push('隐私与只读安全边界（100% 源码可验证）：');
    lines.push('  ✓ 100% 本地只读流式提取数值与时间元数据，绝不留存、展示或上传任何对话正文，永不触碰凭据/密钥目录');
    lines.push('  ✗ 绝不触碰 .env、auth.json、.ssh、API Key、登录 Cookie 或系统钥匙串');
    lines.push(
      codexAccount
        ? '  ✓ 绝不写入/修改任何用户日志目录；--codex-account 仅调用本机 Codex CLI 读取汇总数值，绝不上传本地日志或报表'
        : '  ✗ 绝不写入/修改任何用户日志目录，绝不发起任何外部网络连接',
    );
    lines.push('');
    lines.push('确认无误后，去掉 --dry-run 即可本地启动（建议附加 --privacy 开启隐私脱敏）。');
  } else {
    lines.push(
      codexAccount
        ? 'TokenGlass --dry-run Transparent Pre-Flight Audit (0 files read · Codex account sync enabled)'
        : 'TokenGlass --dry-run Transparent Pre-Flight Audit (0 files read · 0 network calls)',
    );
    lines.push('==================================================================================');
    lines.push('Runtime deps : 0 third-party npm runtime dependencies (pure Node.js built-ins; works offline)');
    lines.push(`Scan scope   : ${foundCount} / ${targets.length} local AI telemetry roots present (100% local read-only streaming of numeric & timestamp metadata)`);
    if (codexAccount) {
      lines.push('Account sync : --codex-account enabled; will call local Codex CLI (account/usage/read) for aggregate totals only');
    }
    lines.push('');
    for (const t of targets) {
      const hit = t.paths.some((p) => p.exists);
      lines.push(`${hit ? '[FOUND] ' : '[absent]'} ${t.label}`);
      for (const p of t.paths) {
        lines.push(`         ${p.exists ? '✓' : '·'} ${p.displayPath}`);
      }
    }
    lines.push('');
    lines.push('Strict Never-Touch Boundaries (100% Source-Verifiable):');
    lines.push('  ✓ 100% local read-only streaming of numeric & timestamp metadata; never stores, displays, or uploads conversation text');
    lines.push('  ✗ Never touches credential/secret directories (.env, auth.json, .ssh, API keys, browser cookies, or OS keychains)');
    lines.push(
      codexAccount
        ? '  ✓ Never modifies local logs; --codex-account only queries local Codex CLI for aggregate counts and never uploads local logs or reports'
        : '  ✗ Never modifies local logs and never opens any outbound network connection',
    );
    lines.push('');
    lines.push('Remove --dry-run to run locally (add --privacy to mask project names & paths).');
  }

  return `${lines.join('\n')}\n`;
}

function renderHelpText(): string {
  return [
    `tokenglass v${CLI_VERSION} — 100% local, zero-runtime-dependency AI token Wrapped & floating relics`,
    '',
    'Usage:',
    '  tokenglass [options]                 Scan local logs & launch local visual showcase (127.0.0.1)',
    '  tokenglass receipt [options]         Print ANSI terminal receipt & 52-week Unicode heatmap',
    '  tokenglass export [options]          Export standalone SVG card, sanitized JSON, or Markdown',
    '',
    'Options:',
    '  --dry-run                            List read-only paths to scan without reading contents & exit',
    '  --demo                               Run with deterministic 365-day demo dataset',
    '  -t, --terminal                       Print terminal receipt to stdout and exit',
    '  -r, --range <range>                  Time range: today|7d|30d|90d|year|all (default: year)',
    '  --privacy                            Mask project names and redact local filesystem paths',
    '  --hide-cost                          Hide dollar spend while keeping token & cache metrics',
    '  -p, --port <port>                    Local dashboard server port (default: 4173)',
    '  --no-open                            Do not automatically open the browser',
    '  --handle <name>                      Optional display handle (e.g. @yourhandle)',
    '  --theme <theme>                      Visual theme: dark|light (default: dark)',
    '  --lang <lang>                        Display language: en|zh (default: en)',
    '  --extra-dir <dir>                    Additional read-only archive folder (repeatable)',
    '  --no-color                           Disable ANSI colors in terminal output',
    '  -f, --format <format>                Export format: svg|json|md (default: svg)',
    '  --tool <id>                         Filter the report by tool, e.g. codex or claude-code',
    '  --calendar <zone>                   local, UTC or Asia/Shanghai (default local)',
    '  --codex-dir <path>                  Add a Codex-only archive root (repeatable)',
    '  --cache-dir <path>                  Reuse normalized records from unchanged logs',
    '  --codex-account                     Read the signed-in account via Codex app-server',
    '  --local-only                        Disable account sync and cached account data',
    '  --reference <file>                  Compare with a local Codex profile JSON (web only)',
    '  -o, --out <path>                     Export output path (omit to print to stdout)',
    '  -v, --version                        Show CLI version',
    '  -h, --help                           Show this help message',
    '',
    'Offline by default. --codex-account explicitly contacts Codex through the installed CLI.',
    '',
  ].join('\n');
}

async function loadReport(
  opts: NormalizedGlobalOptions,
  deps: CliDependencies,
  onScan?: (scan: ScanAllResult) => void,
): Promise<TokenReport> {
  if (opts.demo) {
    return deps.generateDemoReport(opts.range, { privacySafe: opts.privacy, tool: opts.tool });
  }
  return deps.generateLocalReport({
    range: opts.range,
    privacySafe: opts.privacy,
    homeDir: deps.homeDir, platform: deps.platform, onScan,
    tools: opts.tool ? [opts.tool] : undefined,
    calendar: opts.calendar,
    fileCache: opts.cacheDir ? createUsageCache(opts.cacheDir) : undefined,
    codexAccount:opts.codexAccount, accountCacheDir:opts.cacheDir,
    customPaths: buildCustomPathsFromExtraDirs(opts.extraDirs, deps.homeDir, opts.codexDirs),
  });
}

export function createCliProgram(partialDeps: Partial<CliDependencies> = {}): CliProgram {
  const deps: CliDependencies = {
    generateLocalReport,
    generateDemoReport,
    startServer,
    openBrowser: defaultOpenBrowser,
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
    isTTY: Boolean(process.stdout.isTTY),
    env: process.env,
    ...partialDeps,
  };

  return {
    async parseAsync(argv: string[]): Promise<void> {
      const rawArgs = argv.slice(2);
      const parsed = parseArgs({
        args: rawArgs,
        allowPositionals: true,
        strict: true,
        options: {
          help: { type: 'boolean', short: 'h', default: false },
          version: { type: 'boolean', short: 'v', default: false },
          demo: { type: 'boolean', default: false },
          terminal: { type: 'boolean', short: 't', default: false },
          'dry-run': { type: 'boolean', default: false },
          range: { type: 'string', short: 'r' },
          privacy: { type: 'boolean', default: false },
          'hide-cost': { type: 'boolean', default: false },
          port: { type: 'string', short: 'p' },
          open: { type: 'boolean' },
          'no-open': { type: 'boolean', default: false },
          handle: { type: 'string' },
          theme: { type: 'string' },
          lang: { type: 'string' },
          tool: { type: 'string' },
          calendar: { type: 'string' },
          reference: { type: 'string' },
          'codex-account': { type: 'boolean', default:false },
          'local-only': { type: 'boolean', default:false },
          'cache-dir': { type: 'string' },
          'codex-dir': { type: 'string', multiple: true },
          'extra-dir': { type: 'string', multiple: true },
          color: { type: 'boolean' },
          'no-color': { type: 'boolean', default: false },
          format: { type: 'string', short: 'f' },
          out: { type: 'string', short: 'o' },
        },
      });

      const v = parsed.values;

      if (v.help) {
        deps.stdout(renderHelpText());
        return;
      }
      if (v.version) {
        deps.stdout(`${CLI_VERSION}\n`);
        return;
      }

      const subcommand = parsed.positionals[0];
      if (subcommand && subcommand !== 'receipt' && subcommand !== 'export') {
        throw new Error(
          `Unknown command "${subcommand}". Expected no subcommand, "receipt", or "export".`,
        );
      }

      const noColorFlag = Boolean(v['no-color']) || v.color === false;
      const envNoColor = Boolean(deps.env.NO_COLOR && deps.env.NO_COLOR !== '0');
      const forceColor = Boolean(deps.env.FORCE_COLOR && deps.env.FORCE_COLOR !== '0');
      const color = noColorFlag ? false : forceColor ? true : !envNoColor && deps.isTTY;

      const extraDirs = Array.from(
        new Set((v['extra-dir'] ?? []).map((d) => String(d).trim()).filter(Boolean)),
      );

      if (v.tool && !ALL_SCANNERS.some(s => s.id === v.tool)) throw new Error('Unknown --tool');
      if (v.calendar && !['local', 'UTC', 'Asia/Shanghai'].includes(v.calendar)) throw new Error('Invalid --calendar');
      const opts: NormalizedGlobalOptions = {
        codexDirs: v['codex-dir']?.filter(d => d.trim()),
        tool: v.tool as ToolId | undefined,
        calendar: v.calendar as ReportFilterOptions['calendar'],
        cacheDir: v['cache-dir'],
        codexAccount: !!v['codex-account'] && !v['local-only'] && !v.demo,
        demo: Boolean(v.demo),
        terminal: Boolean(v.terminal),
        dryRun: Boolean(v['dry-run']),
        range: parseRange(v.range),
        privacy: Boolean(v.privacy),
        hideCost: Boolean(v['hide-cost']),
        port: parsePort(v.port),
        open: !Boolean(v['no-open']) && v.open !== false,
        handle: v.handle,
        theme: parseTheme(v.theme),
        lang: parseLang(v.lang),
        color,
        extraDirs,
      };

      // Pre-flight transparent dry-run inspection
      if (opts.dryRun) {
        const targets = inspectLocalScanPlan({
          homeDir: deps.homeDir,
          platform: deps.platform,
          extraDirs: [...opts.extraDirs, ...opts.codexDirs ?? []],
          env: deps.env,
        });
        deps.stdout(renderDryRunReport(targets, opts.lang, opts.codexAccount));
        return;
      }

      // `tokenglass receipt`
      if (subcommand === 'receipt') {
        const report = await loadReport(opts, deps);
        deps.stdout(
          renderTerminalReceipt(report, {
            color: opts.color,
            lang: opts.lang,
            handle: opts.handle,
            privacy: opts.privacy,
            hideCost: opts.hideCost,
            theme: opts.theme,
          }),
        );
        return;
      }

      // `tokenglass export`
      if (subcommand === 'export') {
        const format = parseFormat(v.format);
        const outPath = v.out;
        const report = await loadReport(opts, deps);

        let output: string;
        if (format === 'svg') {
          output = generateGithubSvgCard(report, {
            theme: opts.theme,
            lang: opts.lang,
            handle: opts.handle,
            privacy: opts.privacy,
            hideCost: opts.hideCost,
          });
        } else if (format === 'json') {
          const sanitized = sanitizeReportForExport(report, { privacy: opts.privacy });
          output = `${JSON.stringify(sanitized, null, 2)}\n`;
        } else {
          output = generateMarkdownSummary(report, {
            lang: opts.lang,
            handle: opts.handle,
            privacy: opts.privacy,
            hideCost: opts.hideCost,
          });
        }

        if (outPath) {
          const resolved = path.resolve(outPath);
          await fsp.mkdir(path.dirname(resolved), { recursive: true });
          await fsp.writeFile(resolved, output, 'utf8');
          const label =
            format === 'svg'
              ? 'SVG card'
              : format === 'json'
                ? 'JSON snapshot'
                : 'Markdown summary';
          deps.stdout(`✓ Exported ${label} -> ${resolved}\n`);
        } else {
          deps.stdout(output);
        }
        return;
      }

      // Default root command: scan -> either print terminal receipt OR start local web server
      let initialScan: ScanAllResult | undefined;
      let reference: ProfileReference | undefined;
      if (v.reference && !opts.terminal && !opts.demo) {
        const r = JSON.parse(await fsp.readFile(v.reference, 'utf8'));
        const { asOf, totalTokens, peakTokens, taskMinutes, longestStreak, currentStreak, roundingUnit } = r;
        if (typeof asOf !== 'string' || !Number.isFinite(Date.parse(asOf)) ||
            ![totalTokens, peakTokens, taskMinutes, longestStreak, currentStreak, roundingUnit]
              .every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error('Invalid --reference data');
        reference = { asOf, totalTokens, peakTokens, taskMinutes, longestStreak, currentStreak, roundingUnit };
      }
      const report = await loadReport(opts, deps, scan => { if (!opts.terminal) initialScan = scan; });

      if (opts.terminal) {
        deps.stdout(
          renderTerminalReceipt(report, {
            color: opts.color,
            lang: opts.lang,
            handle: opts.handle,
            privacy: opts.privacy,
            hideCost: opts.hideCost,
            theme: opts.theme,
          }),
        );
        return;
      }

      const server = await deps.startServer({
        port: opts.port,
        mode: opts.demo ? 'demo' : 'local',
        range: opts.range,
        privacySafe: opts.privacy,
        initialReport: report, initialScan, reference,
        tool: opts.tool, calendar: opts.calendar,
        homeDir: deps.homeDir,
        fileCache: opts.cacheDir ? createUsageCache(opts.cacheDir) : undefined,
        codexAccount:opts.codexAccount, accountCacheDir:opts.cacheDir,
        customPaths: buildCustomPathsFromExtraDirs(opts.extraDirs, deps.homeDir, opts.codexDirs),
      });

      deps.stdout(
        renderCompactSummary(report, server.url, {
          color: opts.color,
          lang: opts.lang,
          handle: opts.handle,
          privacy: opts.privacy,
          hideCost: opts.hideCost,
          theme: opts.theme,
        }),
      );

      if (opts.open) {
        deps.openBrowser(buildBrowserLaunchUrl(server.url, opts));
      }

      if (deps.registerShutdown) {
        deps.registerShutdown(server);
      } else {
        defaultRegisterShutdown(server, deps.stderr);
      }
    },
  };
}

export async function runCli(
  argv: string[] = process.argv,
  deps: Partial<CliDependencies> = {},
): Promise<void> {
  const program = createCliProgram(deps);
  await program.parseAsync(argv);
}

function isInvokedAsCli(): boolean {
  if (process.env.VITEST || process.env.NODE_ENV === 'test') {
    return false;
  }
  const arg1 = process.argv[1];
  if (!arg1) return false;
  const candidates = [arg1];
  try {
    candidates.push(fs.realpathSync(arg1));
  } catch {
    // ignore unresolved path
  }
  return candidates.some(
    (p) =>
      /(?:^|[\\/])tokenglass(?:\.js)?$/.test(p) ||
      /(?:^|[\\/])cli[\\/]index\.(?:js|ts)$/.test(p),
  );
}

if (isInvokedAsCli()) {
  runCli(process.argv).catch((err) => {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
