/**
 * Modular local scanner registry & concurrent runner.
 * Runs all tool scanners via Promise.allSettled so one broken directory or file
 * can never crash the overall local scan.
 */

import os from 'node:os';
import type { AccountReading, ScannedToolStatus, TaskTiming, TokenEvent, ToolId } from '../../types/report.js';
import { claudeCodeScanner } from './claude-code.js';
import { clineScanner, rooCodeScanner } from './cline-roo.js';
import { codexScanner } from './codex.js';
import { cursorScanner } from './cursor.js';
import {
  aiderScanner,
  antigravityScanner,
  kimiCliScanner,
  qwenCodeScanner,
  traeScanner,
  windsurfScanner,
} from './extra-tools.js';
import { geminiCliScanner } from './gemini-cli.js';
import { openclawScanner } from './openclaw.js';
import { opencodeScanner } from './opencode.js';
import type { ScanFileCache, ScannerContext, ToolScanner } from './types.js';

export const ALL_SCANNERS: ToolScanner[] = [
  claudeCodeScanner,
  codexScanner,
  geminiCliScanner,
  opencodeScanner,
  cursorScanner,
  clineScanner,
  rooCodeScanner,
  windsurfScanner,
  antigravityScanner,
  aiderScanner,
  qwenCodeScanner,
  kimiCliScanner,
  traeScanner,
  openclawScanner,
];

export interface ScanAllOptions {
  homeDir?: string;
  platform?: NodeJS.Platform;
  customPaths?: Partial<Record<ToolId, string[]>>;
  scanners?: ToolScanner[];
  fileCache?: ScanFileCache;
}

export interface ScanAllResult {
  account?: AccountReading | null;
  events: TokenEvent[];
  tasks: TaskTiming[];
  scannedTools: ScannedToolStatus[];
}

export async function scanAllLocalTools(options: ScanAllOptions = {}): Promise<ScanAllResult> {
  const ctx: ScannerContext = {
    homeDir: options.homeDir ?? os.homedir(),
    platform: options.platform ?? process.platform,
    customPaths: options.customPaths,
    fileCache: options.fileCache,
  };
  const activeScanners = options.scanners ?? ALL_SCANNERS;

  const settled = await Promise.allSettled(activeScanners.map((scanner) => scanner.scan(ctx)));

  const events: TokenEvent[] = [];
  const tasks: TaskTiming[] = [];
  const scannedTools: ScannedToolStatus[] = [];

  for (let i = 0; i < settled.length; i++) {
    const res = settled[i];
    const scanner = activeScanners[i];
    if (res.status === 'fulfilled') {
      scannedTools.push(res.value.status);
      for (const task of res.value.tasks ?? []) tasks.push(task);
      for (const ev of res.value.events) {
        events.push(ev);
      }
    } else {
      scannedTools.push({
        tool: scanner.id,
        label: scanner.label,
        found: false,
        eventsCount: 0,
        filesScanned: 0,
        pathsChecked: [],
        note: 'Skipped due to local read error',
      });
    }
  }

  return { events, scannedTools, tasks };
}

export {
  claudeCodeScanner,
  codexScanner,
  geminiCliScanner,
  opencodeScanner,
  cursorScanner,
  clineScanner,
  rooCodeScanner,
  windsurfScanner,
  antigravityScanner,
  aiderScanner,
  qwenCodeScanner,
  kimiCliScanner,
  traeScanner,
  openclawScanner,
};
export type { ScannerContext, ScannerResult, ToolScanner } from './types.js';
