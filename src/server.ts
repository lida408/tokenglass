/**
 * TokenGlass Local HTTP API & Static Dashboard Server.
 * Zero external server frameworks — pure Node.js `node:http`.
 * Binds to 127.0.0.1 by default so analytics never leave the user's machine.
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyPrivacyMask,
  buildReport,
  validateImportedReport,
} from './core/analytics.js';
import { accountWithFallback } from './core/codex-account.js';
import { buildUsageReport } from './core/account-report.js';
import { indexScan, type ReportIndex } from './core/report-index.js';
import { generateDemoReport } from './core/demo.js';
import type { ScanFileCache } from './core/scanners/types.js';
import { ALL_SCANNERS, scanAllLocalTools } from './core/scanners/index.js';
import type { ScanAllResult } from './core/scanners/index.js';
import type { ProfileReference, ReportFilterOptions, ReportMode, TimeRange, TokenReport, ToolId } from './types/report.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VALID_RANGES = new Set<TimeRange>(['today', '7d', '30d', '90d', 'year', 'all']);
const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB
const TOOL_IDS = new Set<string>(ALL_SCANNERS.map(s => s.id));

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

export interface StartServerOptions {
  port?: number;
  host?: string;
  strictPort?: boolean;
  mode?: ReportMode;
  range?: TimeRange;
  privacySafe?: boolean;
  initialReport?: TokenReport;
  initialScan?: ScanAllResult;
  fileCache?: ScanFileCache;
  codexAccount?: boolean;
  accountCacheDir?: string;
  reference?: ProfileReference;
  tool?: ToolId;
  calendar?: ReportFilterOptions['calendar'];
  webDistDir?: string;
  homeDir?: string;
  customPaths?: Partial<Record<ToolId, string[]>>;
}

export interface StartedServer {
  url: string;
  port: number;
  host: string;
  close: () => Promise<void>;
}

function resolveWebDistDir(explicit?: string): string {
  if (explicit) return path.resolve(explicit);
  const candidates = [
    path.resolve(__dirname, 'web'), // dist/server.js -> dist/web
    path.resolve(__dirname, '../dist/web'), // src/server.ts -> dist/web
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

function isAllowedLoopbackHostname(hostname: string, boundHost: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  const normalizedBound = boundHost.trim().toLowerCase();
  const bracketedBound =
    normalizedBound.includes(':') && !normalizedBound.startsWith('[')
      ? `[${normalizedBound}]`
      : normalizedBound;
  return (
    normalized === '127.0.0.1' ||
    normalized === 'localhost' ||
    normalized === '[::1]' ||
    normalized === '::1' ||
    normalized === normalizedBound ||
    normalized === bracketedBound
  );
}

function isAllowedLocalHost(hostHeader: string | undefined, boundHost: string): boolean {
  if (!hostHeader) return true;
  const normalized = hostHeader.trim().toLowerCase();
  // Strip optional :port (handling IPv6 [::1]:4173)
  const hostname = normalized.startsWith('[')
    ? normalized.slice(0, normalized.indexOf(']') + 1)
    : normalized.split(':')[0];
  return isAllowedLoopbackHostname(hostname, boundHost);
}

function isAllowedSameOrigin(
  req: http.IncomingMessage,
  boundHost: string,
  boundPort: number,
): boolean {
  const secFetchSite = req.headers['sec-fetch-site'];
  if (
    typeof secFetchSite === 'string' &&
    secFetchSite !== 'same-origin' &&
    secFetchSite !== 'none'
  ) {
    return false;
  }
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    if (!isAllowedLoopbackHostname(parsed.hostname, boundHost)) {
      return false;
    }
    const explicitPortMatch = /^https?:\/\/(?:\[[^\]]+\]|[^/:]+):(\d+)(?:\/|$)/i.exec(
      origin.trim(),
    );
    const originPort = parsed.port || explicitPortMatch?.[1] || '';
    if (originPort) {
      const portNum = Number(originPort);
      if (portNum !== boundPort && portNum !== 5173) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(payload);
}

function parseRangeParam(raw: string | null, fallback: TimeRange): TimeRange {
  if (raw && VALID_RANGES.has(raw as TimeRange)) {
    return raw as TimeRange;
  }
  return fallback;
}

function parseBoolParam(raw: string | null, fallback: boolean): boolean {
  if (raw === '1' || raw === 'true') return true;
  if (raw === '0' || raw === 'false') return false;
  return fallback;
}

async function readBodyWithLimit(req: http.IncomingMessage, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let received = 0;

    req.on('data', (chunk: Buffer) => {
      received += chunk.length;
      if (received > maxBytes) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function listenWithFallback(
  server: http.Server,
  host: string,
  preferredPort: number,
  strictPort: boolean,
): Promise<number> {
  return new Promise((resolve, reject) => {
    let attemptPort = preferredPort;
    let attempts = 0;

    const tryListen = () => {
      const onError = (err: NodeJS.ErrnoException) => {
        server.off('listening', onListening);
        if (err.code === 'EADDRINUSE' && !strictPort && preferredPort !== 0 && attempts < 20) {
          attempts += 1;
          attemptPort = preferredPort + attempts;
          tryListen();
          return;
        }
        reject(err);
      };

      const onListening = () => {
        server.off('error', onError);
        const addr = server.address() as AddressInfo | null;
        resolve(addr?.port ?? attemptPort);
      };

      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(attemptPort, host);
    };

    tryListen();
  });
}

export async function startServer(input: StartServerOptions = {}): Promise<StartedServer> {
  const { initialScan, ...options } = input;
  const host = options.host ?? '127.0.0.1';
  const preferredPort = options.port ?? 4173;
  const strictPort = options.strictPort ?? false;
  const defaultMode: ReportMode = options.mode ?? 'local';
  const defaultRange: TimeRange = options.range ?? 'year';
  const defaultPrivacy = options.privacySafe ?? false;
  const webRoot = resolveWebDistDir(options.webDistDir);
  const startedAt = Date.now();

  let activeInitialReport: TokenReport | undefined = options.initialReport;
  let boundPort = preferredPort;
  let cachedScan = initialScan ? indexScan(initialScan,
    activeInitialReport ? new Date(activeInitialReport.meta.generatedAt) : new Date(), options.reference?.asOf) : null;
  let scanning: Promise<ReportIndex> | undefined;
  let importedReport: TokenReport | null = null;
  const summaries = new Map<string, TokenReport>();

  // Filters must use the same snapshot until the user explicitly requests a
  // rescan. Coalesce simultaneous requests, including React StrictMode mounts.
  async function getLocalScan(refresh: boolean): Promise<ReportIndex> {
    if (scanning) return scanning;
    if (!refresh && cachedScan) return cachedScan;
    activeInitialReport = undefined;
    scanning = Promise.all([scanAllLocalTools({
      homeDir: options.homeDir, customPaths: options.customPaths, fileCache: options.fileCache,
    }), options.codexAccount ? accountWithFallback(options.accountCacheDir) : undefined]).then(([result,account]) => {
      cachedScan = indexScan({...result,account}, new Date(), options.reference?.asOf);
      summaries.clear();
      return cachedScan;
    }).finally(() => { scanning = undefined; });
    return scanning;
  }

  async function serveStatic(rawUrl: string, pathname: string, res: http.ServerResponse): Promise<void> {
    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(pathname);
    } catch {
      sendJson(res, 400, { error: 'Malformed URL path' });
      return;
    }

    const rawPathPart = rawUrl.split('?')[0] ?? '';
    if (
      /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(decodedPath) ||
      /%2e%2e/i.test(rawPathPart) ||
      decodedPath.includes('\0')
    ) {
      sendJson(res, 403, { error: 'Forbidden' });
      return;
    }

    const relPath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
    const candidate = path.resolve(webRoot, relPath);

    // Prevent directory traversal outside webRoot
    if (candidate !== webRoot && !candidate.startsWith(webRoot + path.sep)) {
      sendJson(res, 403, { error: 'Forbidden' });
      return;
    }

    let fileToServe = candidate;
    let exists = false;
    try {
      const stat = await fsp.stat(fileToServe);
      if (stat.isFile()) {
        exists = true;
      } else if (stat.isDirectory()) {
        const indexPath = path.join(fileToServe, 'index.html');
        const idxStat = await fsp.stat(indexPath);
        if (idxStat.isFile()) {
          fileToServe = indexPath;
          exists = true;
        }
      }
    } catch {
      exists = false;
    }

    // SPA client-side route fallback to index.html
    if (!exists && !path.extname(relPath)) {
      const spaIndex = path.join(webRoot, 'index.html');
      try {
        const idxStat = await fsp.stat(spaIndex);
        if (idxStat.isFile()) {
          fileToServe = spaIndex;
          exists = true;
        }
      } catch {
        exists = false;
      }
    }

    if (!exists) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found — run `npm run build` to compile the TokenGlass Web UI.');
      return;
    }

    const ext = path.extname(fileToServe).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
    const data = await fsp.readFile(fileToServe);
    res.writeHead(200, {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(data);
  }

  const server = http.createServer(async (req, res) => {
    try {
      // Defend against DNS Rebinding attacks targeting local loopback servers
      if (!isAllowedLocalHost(req.headers.host, host)) {
        sendJson(res, 403, { error: 'Forbidden Host header' });
        return;
      }

      const method = req.method ?? 'GET';
      const urlObj = new URL(req.url ?? '/', `http://${host}`);
      const pathname = urlObj.pathname;

      if (pathname === '/api/health' && method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          version: '0.1.0',
          defaultMode,
          defaultRange,
          defaultPrivacy,
          defaultTool: options.tool,
          calendar: options.calendar ?? 'local',
          reference: options.reference,
          hasImportedReport: importedReport !== null,
          uptimeMs: Date.now() - startedAt,
        });
        return;
      }

      if (pathname === '/api/comparison' && method === 'GET') {
        if (!options.reference) { sendJson(res, 404, { error: 'No comparison provided' }); return; }
        const raw = urlObj.searchParams.get('calendar');
        const calendar = raw === 'UTC' || raw === 'Asia/Shanghai' ? raw : 'local';
        const scan = await getLocalScan(false);
        const key = 'reference|' + calendar;
        let report = summaries.get(key);
        if (!report) {
          report = buildReport(scan.events, scan.scannedTools, {
            range: 'all', tools: ['codex'], tasks: scan.tasks, calendar,
            now: new Date(options.reference.asOf), originalEventCount: scan.rawCount, uniqueEventCount: scan.uniqueCount,
          });
          summaries.set(key, report);
        }
        sendJson(res, 200, { reference: options.reference, local: report.summary, timeZone: report.meta.timeZone });
        return;
      }

      if (pathname === '/api/report' && method === 'GET') {
        const modeParam = urlObj.searchParams.get('mode');
        const rawTool = urlObj.searchParams.get('tool');
        const rawCalendar = urlObj.searchParams.get('calendar');
        if (rawTool && rawTool !== 'all' && !TOOL_IDS.has(rawTool)) {
          sendJson(res, 400, { error: 'Unknown tool' });
          return;
        }
        if (rawCalendar && !['local', 'UTC', 'Asia/Shanghai'].includes(rawCalendar)) {
          sendJson(res, 400, { error: 'Unknown calendar' });
          return;
        }
        const calendar = (rawCalendar || options.calendar || 'local') as ReportFilterOptions['calendar'];
        const tool = rawTool === 'all' ? undefined : (rawTool || options.tool) as ToolId | undefined;
        const range = parseRangeParam(urlObj.searchParams.get('range'), defaultRange);
        const privacySafe = parseBoolParam(urlObj.searchParams.get('privacy'), defaultPrivacy);
        const refresh = parseBoolParam(urlObj.searchParams.get('refresh'), false);
        if (refresh) {
          activeInitialReport = undefined;
        }

        if (modeParam === 'imported') {
          if (!importedReport) {
            sendJson(res, 404, { error: 'No imported report snapshot available' });
            return;
          }
          sendJson(res, 200, privacySafe ? applyPrivacyMask(importedReport) : importedReport);
          return;
        }

        const effectiveMode: ReportMode =
          modeParam === 'demo' || modeParam === 'local' ? modeParam : defaultMode;

        // Fast path when matching pre-supplied initialReport (invalidated permanently after refresh)
        if (
          !refresh &&
          activeInitialReport &&
          activeInitialReport.meta.mode === effectiveMode &&
          activeInitialReport.meta.range === range &&
          activeInitialReport.meta.selectedTool === tool &&
          (activeInitialReport.meta.calendar ?? 'local') === calendar &&
          (!activeInitialReport.meta.privacySafe || privacySafe)
        ) {
          const out = privacySafe
            ? applyPrivacyMask(activeInitialReport)
            : activeInitialReport;
          sendJson(res, 200, out);
          return;
        }

        if (effectiveMode === 'demo') {
          const report = generateDemoReport(range, { privacySafe, tool });
          sendJson(res, 200, report);
          return;
        }

        const scan = await getLocalScan(refresh);
        const key = [range, tool, calendar].join('|');
        let report = summaries.get(key);
        if (!report) {
          report = buildUsageReport(scan.events, scan.scannedTools, {
            range, calendar, mode: 'local', now: scan.asOf,
            tasks: scan.tasks, tools: tool ? [tool] : undefined, originalEventCount: scan.rawCount, uniqueEventCount: scan.uniqueCount,
          }, scan.account);
          if (summaries.size >= 18) summaries.delete(summaries.keys().next().value!);
          summaries.set(key, report);
        }
        sendJson(res, 200, privacySafe ? applyPrivacyMask(report) : report);
        return;
      }

      if (pathname === '/api/import' && method === 'POST') {
        const addr = server.address();
        const activePort = addr && typeof addr === 'object' ? addr.port : boundPort;
        if (!isAllowedSameOrigin(req, host, activePort)) {
          sendJson(res, 403, { error: 'Forbidden cross-origin import request' });
          return;
        }
        let rawBody: string;
        try {
          rawBody = await readBodyWithLimit(req, MAX_IMPORT_BYTES);
        } catch (err) {
          const status = (err as { statusCode?: number })?.statusCode ?? 400;
          sendJson(res, status, { error: (err as Error).message });
          return;
        }

        let parsed: unknown;
        try {
          parsed = JSON.parse(rawBody);
        } catch {
          sendJson(res, 400, { error: 'Request body must be valid JSON.' });
          return;
        }

        try {
          const validated = validateImportedReport(parsed);
          importedReport = validated;
          sendJson(res, 200, { ok: true, report: validated });
        } catch (err) {
          sendJson(res, 400, { error: (err as Error).message });
        }
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: `Unknown API route: ${method} ${pathname}` });
        return;
      }

      if (method !== 'GET' && method !== 'HEAD') {
        sendJson(res, 405, { error: 'Method Not Allowed' });
        return;
      }

      await serveStatic(req.url ?? '/', pathname, res);
    } catch (err) {
      sendJson(res, 500, {
        error: 'Internal Server Error',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  });

  boundPort = await listenWithFallback(server, host, preferredPort, strictPort);
  const url = `http://${host}:${boundPort}`;

  return {
    url,
    port: boundPort,
    host,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
