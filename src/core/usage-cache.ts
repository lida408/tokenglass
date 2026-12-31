/**
 * Optional, explicitly configured local scan cache. Files contain only the
 * scanner's normalized results, never the source rows or full filesystem paths.
 * One file per log keeps rescans incremental, even after a process restart.
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { gzip, gunzip } from 'node:zlib';
import type { ScanFileCache } from './scanners/types.js';

const compress = promisify(gzip);
const expand = promisify(gunzip);

async function fingerprint(file: string) {
  const s = await stat(file, { bigint: true });
  return [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].join('-');
}

export function createUsageCache(dir: string): ScanFileCache {
  const root = path.resolve(dir);
  return {
    async read<T>(file: string, format: string, parse: () => Promise<T>, cacheable: (value: T) => boolean) {
      const key = createHash('sha256').update(file).digest('hex');
      const target = path.join(root, key + '.gz');
      const version = await fingerprint(file).catch(() => null);
      if (!version) return { value: await parse(), hit: false };
      try {
        const raw = await expand(await readFile(target), { maxOutputLength: 128 * 1024 * 1024 });
        const cached = JSON.parse(raw.toString('utf8'));
        if (cached.format === format && cached.version === version && cacheable(cached.value)) {
          return { value: cached.value as T, hit: true };
        }
      } catch {
        // Cache is disposable. A missing, corrupted or out-of-date entry is a miss.
      }
      const value = await parse();
      const temp = target + '.' + randomUUID();
      try {
        // Never cache a partially-written or concurrently appended log.
        if (cacheable(value) && await fingerprint(file) === version) {
          await mkdir(root, { recursive: true, mode: 0o700 });
          const bytes = await compress(JSON.stringify({ version, format, value }), { level: 2 });
          await writeFile(temp, bytes, { flag: 'wx', mode: 0o600 });
          await rename(temp, target);
        }
      } catch {
        await unlink(temp).catch(() => {});
      }
      return { value, hit: false };
    },
  };
}
