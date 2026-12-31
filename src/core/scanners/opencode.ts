/**
 * Local scanner for OpenCode (~/.local/share/opencode/**).
 * Parses JSON message/session usage records (and optional opencode.db if present).
 */

import path from 'node:path';
import type { TokenEvent } from '../../types/report.js';
import { estimateCost, resolveModelPricing } from '../pricing.js';
import type { ScannerContext, ScannerResult, ToolScanner } from './types.js';
import {
  extractProjectName,
  hashProject,
  pathExists,
  readJsonFileSafe,
  redactHomePath,
  safeNumber,
  safeParseTimestamp,
  walkFiles,
} from './utils.js';

const MAX_OPENCODE_JSON_BYTES = 32 * 1024 * 1024;
const EXCLUDED_OPENCODE_JSON_RE =
  /^(?:auth|config|settings|mcp|package|state|credentials|secrets?)\.json$/i;

export const opencodeScanner: ToolScanner = {
  id: 'opencode',
  label: 'OpenCode',

  async scan(ctx: ScannerContext): Promise<ScannerResult> {
    const xdgData = process.env.XDG_DATA_HOME;
    const candidateRoots = ctx.customPaths?.['opencode'] ?? [
      ...(xdgData ? [path.join(xdgData, 'opencode')] : []),
      path.join(ctx.homeDir, '.local', 'share', 'opencode'),
      path.join(ctx.homeDir, '.opencode'),
    ];

    const existingRoots: string[] = [];
    for (const root of candidateRoots) {
      if (await pathExists(root)) existingRoots.push(root);
    }

    const pathsChecked = candidateRoots.map((p) => redactHomePath(p, ctx.homeDir));

    if (existingRoots.length === 0) {
      return {
        status: {
          tool: 'opencode',
          label: 'OpenCode',
          found: false,
          eventsCount: 0,
          filesScanned: 0,
          pathsChecked,
        },
        events: [],
      };
    }

    const fileSet = new Set<string>();
    for (const root of existingRoots) {
      // Prefer dedicated storage/message/session subpaths when present to avoid config/state files
      const preferredTargets: string[] = [];
      for (const sub of [
        path.join(root, 'storage', 'message'),
        path.join(root, 'storage', 'session'),
      ]) {
        if (await pathExists(sub)) preferredTargets.push(sub);
      }
      if (preferredTargets.length === 0) {
        const storageDir = path.join(root, 'storage');
        if (await pathExists(storageDir)) preferredTargets.push(storageDir);
      }
      for (const sub of [
        path.join(root, 'message'),
        path.join(root, 'messages'),
        path.join(root, 'session'),
        path.join(root, 'sessions'),
      ]) {
        if (await pathExists(sub)) preferredTargets.push(sub);
      }
      const scanDirs = preferredTargets.length > 0 ? preferredTargets : [root];

      for (const scanDir of scanDirs) {
        const found = await walkFiles(
          scanDir,
          (name, fullPath) => {
            if (!name.endsWith('.json')) return false;
            if (name.startsWith('.')) return false;
            if (EXCLUDED_OPENCODE_JSON_RE.test(name)) return false;
            const relSegments = path.relative(scanDir, fullPath).split(path.sep);
            if (relSegments.some((seg) => seg.startsWith('.'))) return false;
            return true;
          },
          {
            maxDepth: 6,
            maxFiles: Infinity,
            maxFileSizeBytes: MAX_OPENCODE_JSON_BYTES,
          },
        );
        for (const f of found) fileSet.add(path.resolve(f));
      }
    }
    const files = Array.from(fileSet);

    const events: TokenEvent[] = [];

    let sqliteFiles = 0;
    let unreadableFiles = 0;
    function accept(rec: Record<string, unknown>, filePath: string) {

      const tokens =
        rec.tokens && typeof rec.tokens === 'object'
          ? (rec.tokens as Record<string, unknown>)
          : null;
      if (!tokens) return;

      const cacheObj =
        tokens.cache && typeof tokens.cache === 'object'
          ? (tokens.cache as Record<string, unknown>)
          : null;

      const inputTokens = safeNumber(tokens.input);
      const outputTokens = safeNumber(tokens.output);
      const reasoningTokens = safeNumber(tokens.reasoning);
      const cacheReadTokens = safeNumber(cacheObj?.read ?? tokens.cacheRead);
      const cacheWriteTokens = safeNumber(cacheObj?.write ?? tokens.cacheWrite);

      const total = safeNumber(tokens.total);
      const other = inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens;
      const totalOutput = total && total === other ? outputTokens : outputTokens + reasoningTokens;
      const unclassifiedTokens = Math.max(0, total - inputTokens - totalOutput - cacheReadTokens - cacheWriteTokens);
      if (inputTokens + totalOutput + cacheReadTokens + cacheWriteTokens + unclassifiedTokens <= 0) return;

      const timeObj =
        rec.time && typeof rec.time === 'object'
          ? (rec.time as Record<string, unknown>)
          : null;
      const timestamp =
        safeParseTimestamp(timeObj?.completed ?? timeObj?.created ?? rec.timestamp ?? rec.createdAt);
      if (!timestamp) return;

      const rawModel =
        (typeof rec.modelID === 'string' && rec.modelID) ||
        (typeof rec.model === 'string' && rec.model) ||
        'unknown';
      const pricing = resolveModelPricing(rawModel);
      const reportedCost = safeNumber(rec.cost);
      const est = estimateCost(pricing.model, {
        inputTokens,
        outputTokens: totalOutput,
        cacheReadTokens,
        cacheWriteTokens,
      });

      const pathObj =
        rec.path && typeof rec.path === 'object'
          ? (rec.path as Record<string, unknown>)
          : null;
      const rawProject =
        (typeof pathObj?.cwd === 'string' && pathObj.cwd) ||
        (typeof pathObj?.root === 'string' && pathObj.root) ||
        (typeof rec.projectID === 'string' && rec.projectID) ||
        'opencode-workspace';

      const sessionId =
        (typeof rec.sessionID === 'string' && rec.sessionID) ||
        path.basename(path.dirname(filePath));
      const requestId =
        (typeof rec.id === 'string' && rec.id) || path.basename(filePath, '.json');

      events.push({
        timestamp,
        provider: pricing.provider,
        model: pricing.model,
        rawModel,
        tool: 'opencode',
        projectHash: hashProject(rawProject),
        projectName: extractProjectName(rawProject),
        sessionId,
        requestId,
        unclassifiedTokens: unclassifiedTokens || undefined,
        inputTokens,
        outputTokens: totalOutput,
        cacheReadTokens,
        cacheWriteTokens,
        reasoningTokens: reasoningTokens > 0 ? reasoningTokens : undefined,
        costUsd: reportedCost > 0 ? reportedCost : est.costUsd,
      });
    }

    for (const file of files) {
      const parsed = await readJsonFileSafe(file, MAX_OPENCODE_JSON_BYTES);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) accept(parsed as Record<string,unknown>,file);
      else if (parsed === null) unreadableFiles++;
    }
    // Newer OpenCode installations store the same message IDs in SQLite.
    // Read only the columns required for accounting, in a read-only connection.
    for (const root of new Set(existingRoots)) {
      const file = path.join(root, 'opencode.db');
      if (!await pathExists(file)) continue;
      sqliteFiles++;
      try {
        const moduleName = 'node:sqlite';
        const {DatabaseSync} = await import(moduleName);
        const db = new DatabaseSync(file,{readOnly:true});
        try {
          const rows = db.prepare(`SELECT id, session_id, time_created,
              json_extract(data,'$.time.completed') AS completed,
              json_extract(data,'$.modelID') AS model,
              json_extract(data,'$.path.cwd') AS cwd,
              json_extract(data,'$.cost') AS cost,
              json_extract(data,'$.tokens') AS tokens
            FROM message WHERE json_valid(data) AND json_type(data,'$.tokens')='object'`).iterate();
          for (const row of rows) {
            accept({id:row.id, sessionID:row.session_id, timestamp:row.completed ?? row.time_created,
              modelID:row.model, path:{cwd:row.cwd}, cost:row.cost, tokens:JSON.parse(row.tokens)}, file);
          }
        } finally { db.close(); }
      } catch { unreadableFiles++; }
    }
    return {
      status: {
        tool: 'opencode',
        label: 'OpenCode',
        found: files.length + sqliteFiles > 0 || events.length > 0,
        eventsCount: events.length,
        filesScanned: files.length + sqliteFiles,
        diagnostics: { unreadableFiles },
        pathsChecked,
      },
      events,
    };
  },
};
