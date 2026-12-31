/**
 * Privacy-safe filesystem & parsing utilities for local AI tool scanners.
 * Strictly reads metadata, timestamps, model names, and token usage numbers.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import * as zlib from 'node:zlib';
import { Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export function safeNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return 0;
}

export function safeParseTimestamp(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    // Distinguish Unix seconds (< 1e12) vs milliseconds
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 2020 && d.getUTCFullYear() <= 2100) {
      return d.toISOString();
    }
    return null;
  }
  if (typeof value === 'string' && value.trim()) {
    const trimmed = value.trim();
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      return safeParseTimestamp(Number(trimmed));
    }
    const d = new Date(trimmed);
    if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 2020 && d.getUTCFullYear() <= 2100) {
      return d.toISOString();
    }
  }
  return null;
}

/** Deterministic anonymous hash for a project path or identifier. */
export function hashProject(raw: string): string {
  const normalized = (raw || 'workspace').trim().toLowerCase();
  const digest = crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 8);
  return `p-${digest}`;
}

/**
 * Extracts a clean display folder/project name without exposing parent directory paths
 * or local usernames. Handles Claude Code's dash-encoded directory names too.
 */
export function extractProjectName(raw: string | undefined | null): string {
  if (!raw || !raw.trim()) return 'workspace';
  const trimmed = raw.trim().replace(/[\\/]+$/, '');
  if (!trimmed) return 'workspace';

  // Standard filesystem path
  if (trimmed.includes('/') || trimmed.includes('\\')) {
    const parts = trimmed.split(/[\\/]+/).filter(Boolean);
    const last = parts[parts.length - 1];
    if (last && !/^(Users|home|Documents|Desktop|workspace|projects)$/i.test(last)) {
      return sanitizeProjectLabel(last);
    }
    return sanitizeProjectLabel(parts[parts.length - 1] ?? 'workspace');
  }

  // Claude Code encoded path style: "-Users-alice-dev-tokenglass"
  if (trimmed.startsWith('-Users-') || trimmed.startsWith('-home-') || trimmed.startsWith('-C-Users-')) {
    const segs = trimmed.split('-').filter(Boolean);
    if (segs.length >= 3) {
      // Heuristic: take the tail segment(s) after common root folders
      const markers = new Set(['projects', 'project', 'workspace', 'workspaces', 'code', 'dev', 'src', 'repos', 'scratch', 'github', 'desktop', 'documents']);
      let idx = -1;
      for (let i = 0; i < segs.length - 1; i++) {
        if (markers.has(segs[i].toLowerCase())) idx = i;
      }
      if (idx >= 0 && idx + 1 < segs.length) {
        return sanitizeProjectLabel(segs.slice(idx + 1).join('-'));
      }
      // Otherwise skip root + username (first 2 or 3 segments)
      const skip = segs[0].toLowerCase() === 'c' ? 3 : 2;
      const tail = segs.slice(skip).join('-');
      if (tail) return sanitizeProjectLabel(tail);
    }
  }

  return sanitizeProjectLabel(trimmed);
}

function sanitizeProjectLabel(name: string): string {
  const cleaned = name
    .replace(/[^\p{L}\p{N}_.\-@ ]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'workspace';
}

/** Replaces the home directory prefix with `~` so system usernames never leak. */
export function redactHomePath(fullPath: string, homeDir: string): string {
  if (!fullPath) return '';
  if (homeDir && fullPath.startsWith(homeDir)) {
    const rest = fullPath.slice(homeDir.length);
    return `~${rest || ''}`;
  }
  return fullPath;
}

export async function pathExists(p: string): Promise<boolean> {
  try {
    await fsp.access(p, fs.constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

export interface WalkOptions {
  maxDepth?: number;
  maxFiles?: number;
  maxFileSizeBytes?: number;
  /** Only matching regular log files, never directory links or special devices. */
  followLogLinks?: boolean;
  onSkipped?: (file: string) => void;
  onLinked?: () => void;
}

/**
 * Safely recursively lists matching files under `rootDir`.
 * Swallows EACCES/ENOENT/ENOTDIR and avoids symlink cycles.
 */
export async function walkFiles(
  rootDir: string,
  predicate: (fileName: string, fullPath: string) => boolean,
  options: WalkOptions = {},
): Promise<string[]> {
  const maxDepth = options.maxDepth ?? 6;
  const maxFiles = options.maxFiles ?? 2500;
  // Streaming JSONL scanners use O(1) memory, so default cap is 2 GB; callers parsing
  // whole JSON documents into RAM can pass a tighter cap (e.g. 32 MB).
  const maxFileSizeBytes = options.maxFileSizeBytes ?? 2 * 1024 * 1024 * 1024;
  const results: string[] = [];
  const visitedDirs = new Set<string>();

  async function visit(dir: string, depth: number): Promise<void> {
    if (depth > maxDepth || results.length >= maxFiles) return;
    let realDir: string;
    try {
      realDir = await fsp.realpath(dir);
    } catch {
      return;
    }
    if (visitedDirs.has(realDir)) return;
    visitedDirs.add(realDir);

    let entries: fs.Dirent[];
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        await visit(fullPath, depth + 1);
      } else if (entry.isFile() || (options.followLogLinks && entry.isSymbolicLink())) {
        if (!predicate(entry.name, fullPath)) continue;
        try {
          const file = entry.isSymbolicLink() ? await fsp.realpath(fullPath) : fullPath;
          if (entry.isSymbolicLink() && !predicate(path.basename(file), file)) {
            options.onSkipped?.(fullPath);
            continue;
          }
          const stat = await fsp.stat(file);
          if (stat.isFile() && stat.size > 0 && stat.size <= maxFileSizeBytes) {
            if (entry.isSymbolicLink()) options.onLinked?.();
            results.push(file);
          } else if (!stat.isFile() || stat.size > maxFileSizeBytes) {
            options.onSkipped?.(fullPath);
          }
        } catch {
          options.onSkipped?.(fullPath);
        }
      }
    }
  }

  if (await pathExists(rootDir)) {
    await visit(rootDir, 0);
  }
  return results;
}

export interface JsonlStats {
  failed: boolean;
  unsupported: boolean;
  malformed: number;
}

/**
 * Stream large logs, optionally decompressing them in memory. A prefix filter
 * lets the Codex parser skip even multi-megabyte tool responses before creating
 * strings. Never buffer a whole log. Count physical lines, including skipped
 * lines, so older ordinal-less fork boundaries still work.
 */
export async function streamJsonl(
  filePath: string,
  onRecord: (record: Record<string, unknown>, lineNumber: number) => void,
  lineFilter?: (line: string) => boolean,
  prefixFilter?: (prefix: string) => boolean,
): Promise<JsonlStats> {
  const stats: JsonlStats = { failed: false, unsupported: false, malformed: 0 };
  const zstd = filePath.endsWith('.zst');
  if (zstd && typeof zlib.createZstdDecompress !== 'function') {
    return { ...stats, failed: true, unsupported: true };
  }
  let lineNo = 0;
  let pieces: Buffer[] = [];
  let bytes = 0;
  let skip = false;
  const maxLine = 64 * 1024 * 1024;
  function append(chunk: Buffer) {
    if (skip || !chunk.length) return;
    if (prefixFilter && !bytes && chunk.length >= 256 &&
        !prefixFilter(chunk.toString('latin1', 0, 256))) {
      skip = true;
      return;
    }
    if (bytes + chunk.length > maxLine) {
      skip = true;
      stats.malformed++;
      pieces = [];
      return;
    }
    pieces.push(chunk);
    bytes += chunk.length;
  }
  function finishLine() {
    lineNo++;
    if (!skip && bytes) {
      const buf = pieces.length === 1 ? pieces[0] : Buffer.concat(pieces, bytes);
      if (!prefixFilter || prefixFilter(buf.toString('latin1', 0, 256))) {
        const line = buf.toString('utf8');
        if ((!lineFilter || lineFilter(line)) && line.trimStart().startsWith('{')) {
          let parsed;
          try {
            parsed = JSON.parse(line);
          } catch {
            stats.malformed++;
          }
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            onRecord(parsed, lineNo);
          }
        }
      }
    }
    skip = false;
    bytes = 0;
    pieces = [];
  }
  const sink = new Writable({
    write(chunk: Buffer, _encoding, done) {
      try {
        let at = 0;
        for (;;) {
          const end = chunk.indexOf(10, at);
          if (end === -1) break;
          append(chunk.subarray(at, end));
          finishLine();
          at = end + 1;
        }
        append(chunk.subarray(at));
        done();
      } catch (err) {
        done(err as Error);
      }
    },
  });
  try {
    const input = fs.createReadStream(filePath, { highWaterMark: 512 * 1024 });
    if (zstd) await pipeline(input, zlib.createZstdDecompress({ chunkSize: 256 * 1024 }), sink);
    else if (filePath.endsWith('.gz')) await pipeline(input, zlib.createGunzip(), sink);
    else await pipeline(input, sink);
    if (bytes || skip) finishLine();
  } catch {
    stats.failed = true;
  }
  return stats;
}

/** Runs async worker over items with bounded concurrency to speed up disk I/O safely. */
export async function mapWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  let index = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (index < items.length) {
        const current = items[index++];
        await worker(current);
      }
    }),
  );
}

export async function readJsonFileSafe(
  filePath: string,
  maxBytes: number = 32 * 1024 * 1024,
): Promise<unknown | null> {
  try {
    const stat = await fsp.stat(filePath);
    if (stat.size <= 0 || stat.size > maxBytes) return null;
    const raw = await fsp.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
