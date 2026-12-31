import type { ScannedToolStatus, TaskTiming, TokenEvent, ToolId } from '../../types/report.js';

export interface ScannerContext {
  homeDir: string;
  platform: NodeJS.Platform;
  /** Optional caller-owned cache of normalized numeric records. Never modifies source logs. */
  fileCache?: ScanFileCache;
  /** Optional directory/file overrides per tool (primarily for testing or custom log dirs) */
  customPaths?: Partial<Record<ToolId, string[]>>;
}

export interface ScanFileCache {
  read<T>(file: string, format: string, parse: () => Promise<T>, cacheable: (value: T) => boolean): Promise<{ value: T; hit: boolean }>;
}

export interface ScannerResult {
  tasks?: TaskTiming[];
  status: ScannedToolStatus;
  events: TokenEvent[];
}

export interface ToolScanner {
  id: ToolId;
  label: string;
  scan(ctx: ScannerContext): Promise<ScannerResult>;
}
