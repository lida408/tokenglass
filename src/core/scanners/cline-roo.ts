/**
 * Local scanners for Cline (saoudrizwan.claude-dev) and Roo Code (rooveterinaryinc.roo-cline).
 * Scans VS Code / Cursor / VSCodium globalStorage taskHistory.json & tasks/*\/ui_messages.json.
 * Reads ONLY token counts, model identifiers, cost, and timestamps — NEVER prompt text.
 */

import path from 'node:path';
import type { TokenEvent, ToolId } from '../../types/report.js';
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

function getGlobalStorageCandidates(ctx: ScannerContext, extensionId: string): string[] {
  const editors = ['Code', 'Code - Insiders', 'Cursor', 'VSCodium', 'Windsurf', 'Trae', 'Trae CN'];
  const results: string[] = [];

  if (ctx.platform === 'darwin') {
    for (const editor of editors) {
      results.push(
        path.join(
          ctx.homeDir,
          'Library',
          'Application Support',
          editor,
          'User',
          'globalStorage',
          extensionId,
        ),
      );
    }
  } else if (ctx.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(ctx.homeDir, 'AppData', 'Roaming');
    for (const editor of editors) {
      results.push(path.join(appData, editor, 'User', 'globalStorage', extensionId));
    }
  } else {
    for (const editor of editors) {
      results.push(
        path.join(ctx.homeDir, '.config', editor, 'User', 'globalStorage', extensionId),
      );
    }
  }

  return results;
}

function createVscodeExtensionScanner(
  toolId: ToolId,
  label: string,
  extensionId: string,
): ToolScanner {
  return {
    id: toolId,
    label,

    async scan(ctx: ScannerContext): Promise<ScannerResult> {
      const candidates =
        ctx.customPaths?.[toolId] ?? getGlobalStorageCandidates(ctx, extensionId);
      const pathsChecked = candidates.slice(0, 3).map((p) => redactHomePath(p, ctx.homeDir));

      const existingRoots: string[] = [];
      for (const root of candidates) {
        if (await pathExists(root)) existingRoots.push(root);
      }

      if (existingRoots.length === 0) {
        return {
          status: {
            tool: toolId,
            label,
            found: false,
            eventsCount: 0,
            filesScanned: 0,
            pathsChecked,
          },
          events: [],
        };
      }

      const events: TokenEvent[] = [];
      let filesScanned = 0;

      for (const root of existingRoots) {
        const coveredTaskIds = new Set<string>();

        // 1. Try tasks/*/ui_messages.json for granular per-request api_req_started records
        const tasksDir = path.join(root, 'tasks');
        const uiMsgFiles = await walkFiles(
          tasksDir,
          (name) => name === 'ui_messages.json',
          { maxDepth: 3, maxFiles: Infinity, maxFileSizeBytes: 32 * 1024 * 1024 },
        );

        for (const msgFile of uiMsgFiles) {
          filesScanned += 1;
          const taskId = path.basename(path.dirname(msgFile));
          const parsed = await readJsonFileSafe(msgFile, 32 * 1024 * 1024);
          if (!Array.isArray(parsed)) continue;

          let taskEvents = 0;
          for (let i = 0; i < parsed.length; i++) {
            const entry = parsed[i];
            if (!entry || typeof entry !== 'object') continue;
            const rec = entry as Record<string, unknown>;
            if (rec.say !== 'api_req_started' || typeof rec.text !== 'string') continue;

            let apiMeta: Record<string, unknown>;
            try {
              const inner = JSON.parse(rec.text);
              if (!inner || typeof inner !== 'object') continue;
              apiMeta = inner as Record<string, unknown>;
            } catch {
              continue;
            }

            const inputTokens = safeNumber(apiMeta.tokensIn);
            const outputTokens = safeNumber(apiMeta.tokensOut);
            const cacheWriteTokens = safeNumber(apiMeta.cacheWrites);
            const cacheReadTokens = safeNumber(apiMeta.cacheReads);
            if (inputTokens + outputTokens + cacheWriteTokens + cacheReadTokens <= 0) continue;

            const timestamp = safeParseTimestamp(rec.ts);
            if (!timestamp) continue;

            const rawModel =
              (typeof apiMeta.model === 'string' && apiMeta.model) ||
              (typeof apiMeta.apiModelId === 'string' && apiMeta.apiModelId) ||
              'claude-sonnet-4-5';
            const pricing = resolveModelPricing(rawModel);
            const reportedCost = safeNumber(apiMeta.cost);
            const est = estimateCost(pricing.model, {
              inputTokens,
              outputTokens,
              cacheReadTokens,
              cacheWriteTokens,
            });

            events.push({
              timestamp,
              provider: pricing.provider,
              model: pricing.model,
              rawModel,
              tool: toolId,
              projectHash: hashProject(`${toolId}-workspace`),
              projectName: `${toolId}-workspace`,
              sessionId: taskId,
              requestId: `${taskId}:req-${i}`,
              inputTokens,
              outputTokens,
              cacheReadTokens,
              cacheWriteTokens,
              costUsd: reportedCost > 0 ? reportedCost : est.costUsd,
            });
            taskEvents += 1;
          }

          if (taskEvents > 0) coveredTaskIds.add(taskId);
        }

        // 2. Also read state/taskHistory.json for any tasks without granular ui_messages
        const historyPath = path.join(root, 'state', 'taskHistory.json');
        if (await pathExists(historyPath)) {
          filesScanned += 1;
          const history = await readJsonFileSafe(historyPath, 32 * 1024 * 1024);
          if (Array.isArray(history)) {
            for (const item of history) {
              if (!item || typeof item !== 'object') continue;
              const rec = item as Record<string, unknown>;
              const taskId = typeof rec.id === 'string' ? rec.id : '';
              if (taskId && coveredTaskIds.has(taskId)) continue;

              const inputTokens = safeNumber(rec.tokensIn);
              const outputTokens = safeNumber(rec.tokensOut);
              const cacheWriteTokens = safeNumber(rec.cacheWrites);
              const cacheReadTokens = safeNumber(rec.cacheReads);
              if (inputTokens + outputTokens + cacheWriteTokens + cacheReadTokens <= 0) continue;

              const timestamp = safeParseTimestamp(rec.ts);
              if (!timestamp) continue;

              const rawModel =
                (typeof rec.modelId === 'string' && rec.modelId) ||
                (typeof rec.apiModelId === 'string' && rec.apiModelId) ||
                'claude-sonnet-4-5';
              const pricing = resolveModelPricing(rawModel);
              const reportedCost = safeNumber(rec.totalCost);
              const est = estimateCost(pricing.model, {
                inputTokens,
                outputTokens,
                cacheReadTokens,
                cacheWriteTokens,
              });

              const rawProject =
                (typeof rec.workspace === 'string' && rec.workspace) ||
                `${toolId}-workspace`;

              events.push({
                timestamp,
                provider: pricing.provider,
                model: pricing.model,
                rawModel,
                tool: toolId,
                projectHash: hashProject(rawProject),
                projectName: extractProjectName(rawProject),
                sessionId: taskId || `task-${timestamp}`,
                requestId: taskId ? `history:${taskId}` : undefined,
                rollupStart: timestamp,
                inputTokens,
                outputTokens,
                cacheReadTokens,
                cacheWriteTokens,
                costUsd: reportedCost > 0 ? reportedCost : est.costUsd,
              });
            }
          }
        }
      }

      return {
        status: {
          tool: toolId,
          label,
          found: existingRoots.length > 0,
          eventsCount: events.length,
          filesScanned,
          pathsChecked,
        },
        events,
      };
    },
  };
}

export const clineScanner = createVscodeExtensionScanner(
  'cline',
  'Cline',
  'saoudrizwan.claude-dev',
);

export const rooCodeScanner = createVscodeExtensionScanner(
  'roo-code',
  'Roo Code',
  'rooveterinaryinc.roo-cline',
);
