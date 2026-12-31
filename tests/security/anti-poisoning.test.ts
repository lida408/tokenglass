import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

function walkFilesByExt(dir: string, extRegex: RegExp): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFilesByExt(full, extRegex));
    } else if (extRegex.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function walkTsFiles(dir: string): string[] {
  return walkFilesByExt(dir, /\.(ts|tsx|js|mjs|html)$/);
}

describe('Anti-Poisoning & Supply-Chain Security Gate', () => {
  it('maintains strictly ZERO third-party runtime dependencies in package.json and package-lock.json', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(Object.keys(pkg.dependencies ?? {})).toEqual([]);

    const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8')) as {
      packages?: Record<
        string,
        {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
          dev?: boolean;
          devOptional?: boolean;
        }
      >;
    };
    const rootLock = lock.packages?.[''];
    expect(rootLock).toBeDefined();
    expect(Object.keys(rootLock?.dependencies ?? {})).toEqual([]);
    expect(rootLock?.devDependencies ?? {}).toEqual(pkg.devDependencies ?? {});
    expect(lock.packages?.['node_modules/commander']).toBeUndefined();

    for (const [pkgPath, entry] of Object.entries(lock.packages ?? {})) {
      if (pkgPath === '') continue;
      expect(
        Boolean(entry.dev || entry.devOptional),
        `package-lock.json entry ${pkgPath} must be dev-only when runtime dependencies are empty`,
      ).toBe(true);
    }
  });

  it('contains zero outbound network client calls or dynamic eval across src/ and bin/tokenglass.js', () => {
    const srcFiles = [
      ...walkTsFiles(path.join(ROOT, 'src')),
      path.join(ROOT, 'bin', 'tokenglass.js'),
    ];
    expect(srcFiles.length).toBeGreaterThan(5);

    const forbiddenPatterns: [string, RegExp][] = [
      ['global fetch()', /\bfetch\s*\(/],
      ['http.request/get', /\bhttps?\.(request|get)\s*\(/],
      ['node:https import', /from\s+['"]node:https['"]/],
      ['runtime node:net/tls/dgram/dns import', /import\s+(?!type\b)[^;\n]*from\s+['"]node:(net|tls|dgram|dns)['"]/],
      ['WebSocket client', /\bnew\s+WebSocket\s*\(/],
      ['dynamic eval / Function', /\b(eval\s*\(|new\s+Function\s*\()/],
      ['external http packages', /from\s+['"](axios|node-fetch|undici|got|superagent)['"]/],
    ];

    for (const file of srcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file);
      for (const [label, regex] of forbiddenPatterns) {
        expect(regex.test(content), `${rel} triggered forbidden pattern: ${label}`).toBe(false);
      }
    }
  });

  it('keeps local scanners strictly read-only and free of credential/secret file access', () => {
    const scannerFiles = walkTsFiles(path.join(ROOT, 'src', 'core', 'scanners'));
    expect(scannerFiles.length).toBeGreaterThan(5);

    const forbiddenScannerPatterns: [string, RegExp][] = [
      ['filesystem write', /\b(writeFile|appendFile|unlink|rmdir|rename|chmod|truncate|createWriteStream)\b/],
      ['shell exec/spawn', /(?:child_process\.|(?<!\.)\b)(execSync|spawnSync|exec|spawn)\s*\(/],
      ['credential / secret paths', /(['"`])(\.env|auth\.json|\.ssh|id_rsa|keychain|Login Data|credentials\.json)\1/i],
    ];

    for (const file of scannerFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file);
      for (const [label, regex] of forbiddenScannerPatterns) {
        expect(regex.test(content), `${rel} triggered forbidden scanner pattern: ${label}`).toBe(false);
      }

      // Only SQLite archive scanners (codex.ts, cursor.ts) may use execFile, exclusively for `sqlite3 -readonly`
      if (/from\s+['"]node:child_process['"]/.test(content)) {
        const allowedSqliteScanners = new Set([
          path.join('src', 'core', 'scanners', 'codex.ts'),
          path.join('src', 'core', 'scanners', 'cursor.ts'),
        ]);
        expect(allowedSqliteScanners.has(rel), `Unexpected child_process import in ${rel}`).toBe(true);
        expect(content).toContain("'-readonly'");
        expect(content).toContain("'sqlite3'");
      }
    }
  });

  it('loads zero external CDN scripts, stylesheets, or web fonts in HTML, CSS, web/src & SVG artifacts', () => {
    const webSrcFiles = walkFilesByExt(path.join(ROOT, 'web', 'src'), /\.(ts|tsx|js|mjs|css|html)$/);
    expect(webSrcFiles.length).toBeGreaterThan(5);
    expect(webSrcFiles.some((f) => f.endsWith(path.join('web', 'src', 'index.css')))).toBe(true);

    const checkedFiles = [
      path.join(ROOT, 'web', 'index.html'),
      path.join(ROOT, 'src', 'cli', 'floating-card-html.ts'),
      path.join(ROOT, 'src', 'cli', 'svg-card.ts'),
      ...webSrcFiles,
    ];

    const forbiddenCdnPatterns: [string, RegExp][] = [
      ['Google Fonts stylesheet', /fonts\.googleapis\.com/i],
      ['Google Fonts static', /fonts\.gstatic\.com/i],
      ['jsDelivr CDN', /cdn\.jsdelivr\.net/i],
      ['unpkg CDN', /unpkg\.com/i],
      ['cdnjs CDN', /cdnjs\.cloudflare\.com/i],
      ['esm.sh CDN', /esm\.sh\//i],
      ['external <script>', /<script[^>]+src=["']https?:/i],
      ['external <link>', /<link[^>]+href=["']https?:/i],
      ['CSS external @import', /@import\s+(?:url\s*\(\s*)?['"]?https?:/i],
      ['CSS external url()', /url\(\s*['"]?https?:/i],
    ];

    const forbiddenWebNetworkPatterns: [string, RegExp][] = [
      ['external fetch(http...)', /\bfetch\s*\(\s*['"`]https?:/i],
      ['WebSocket client', /\bnew\s+WebSocket\s*\(/],
      ['EventSource client', /\bnew\s+EventSource\s*\(/],
      ['sendBeacon telemetry', /\bnavigator\.sendBeacon\s*\(/],
      ['dynamic eval / Function', /\b(eval\s*\(|new\s+Function\s*\()/],
    ];

    for (const file of checkedFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file);
      for (const [label, regex] of forbiddenCdnPatterns) {
        expect(regex.test(content), `${rel} triggered forbidden CDN pattern (${label}): ${regex}`).toBe(false);
      }
    }

    for (const file of webSrcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file);
      for (const [label, regex] of forbiddenWebNetworkPatterns) {
        expect(regex.test(content), `${rel} triggered forbidden web network pattern (${label})`).toBe(false);
      }
    }
  });

  it('binds the local HTTP server strictly to loopback 127.0.0.1 with Host/Origin verification', () => {
    const serverSrc = fs.readFileSync(path.join(ROOT, 'src', 'server.ts'), 'utf8');
    expect(serverSrc).toContain("'127.0.0.1'");
    expect(serverSrc).toContain('isAllowedLocalHost');
    expect(serverSrc).toContain('isAllowedSameOrigin');
    expect(serverSrc).not.toContain("'0.0.0.0'");
  });
});
