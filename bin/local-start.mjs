#!/usr/bin/env node
/**
 * Convenience entry for this checkout. Extra paths and profile figures are
 * machine-local and opt-in. The installed tokenglass binary never auto-loads them.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { runCli } from '../dist/cli/index.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const config = path.join(root, 'tokenglass.local.json');
const args = process.argv.slice(2);
const hasFlag = (...names) =>
  args.some(a => names.some(n => a === n || (n.startsWith('--') && a.startsWith(n + '='))));
const extra = [];
if (existsSync(config)) {
  const local = JSON.parse(readFileSync(config, 'utf8'));
  const localOnly = hasFlag('--local-only');
  const useAccount = !localOnly && (Boolean(local.codexAccount) || hasFlag('--codex-account'));
  for (const dir of local.codexDirs ?? []) extra.push('--codex-dir', path.resolve(root, dir));
  if (local.cacheDir && !hasFlag('--cache-dir')) extra.push('--cache-dir', path.resolve(root, local.cacheDir));
  if (useAccount && !hasFlag('--codex-account')) extra.push('--codex-account');
  if (local.asOf && !useAccount && !hasFlag('--reference')) extra.push('--reference', config);
}
if (!hasFlag('--lang')) extra.push('--lang', 'zh');
if (!hasFlag('--range', '-r')) extra.push('--range', 'all');
try {
  await runCli([...process.argv.slice(0, 2), ...extra, ...args]);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
