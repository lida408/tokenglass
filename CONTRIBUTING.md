# Contributing to TokenGlass

Thank you for helping make **TokenGlass** the sharpest local-first AI token analytics tool in the open-source ecosystem!

Whether you are adding a scanner for a new AI IDE/CLI, updating model pricing rates, improving translations, or crafting a new Share Studio poster template, this guide gets you shipping in minutes.

---

## Non-Negotiable Principles

Before opening a PR, please keep TokenGlass's three core promises in mind:

1. **Privacy by Construction:** Scanners may **only** extract numeric token counts, model names, timestamps, session/request IDs, and sanitized project basenames. **Never** read, retain, log, or transmit prompt text, assistant responses, source code, or raw home-directory usernames.
2. **Zero Native C++ Addons:** `npx -y github:lida408/tokenglass` must install and run cleanly on Node.js 18+ without `node-gyp` compilation. Prefer standard Node APIs (`node:fs`, `node:readline`, `node:sqlite` with safe CLI fallback).
3. **Fail-Safe Scanning:** Missing directories, corrupted JSONL lines, locked SQLite files, or permission errors must never crash a scan. Always skip gracefully and return partial results.

---

## Local Development Setup

```bash
# 1. Clone and install dependencies (Node >= 18 required)
git clone https://github.com/lida408/tokenglass.git
cd tokenglass
npm install

# 2. Run the interactive dashboard in dev mode
npm run dev:web

# 3. Run the CLI in dev mode (demo dataset or local scan)
npm run dev:cli -- --demo receipt
npm run dev:cli -- --demo --no-open

# 4. Run typecheck, tests, and full build before opening a PR
npm run typecheck
npm test
npm run build
```

---

## Add a New AI Tool Scanner in 5 Minutes

Adding support for a new local AI coding tool is the single highest-impact contribution you can make — and it only touches **4 small places**.

### Step 1: Register the `ToolId` in `src/types/report.ts`

Add a lowercase kebab-case identifier to the `ToolId` union:

```ts
export type ToolId =
  | 'claude-code'
  | 'codex'
  // ...existing tools
  | 'my-tool'
  | 'other';
```

*(Also add a human-readable label for your tool in `src/core/analytics.ts` if needed.)*

### Step 2: Create `src/core/scanners/my-tool.ts`

Implement the `ToolScanner` interface from [`src/core/scanners/types.ts`](src/core/scanners/types.ts) using the built-in privacy-safe helpers in [`src/core/scanners/utils.ts`](src/core/scanners/utils.ts) and pricing resolver in [`src/core/pricing.ts`](src/core/pricing.ts):

```ts
import path from 'node:path';
import type { TokenEvent } from '../../types/report.js';
import { estimateCost, resolveModelPricing } from '../pricing.js';
import type { ScannerContext, ScannerResult, ToolScanner } from './types.js';
import {
  extractProjectName,
  hashProject,
  pathExists,
  redactHomePath,
  safeNumber,
  safeParseTimestamp,
  streamJsonl,
  walkFiles,
} from './utils.js';

export const myToolScanner: ToolScanner = {
  id: 'my-tool',
  label: 'My AI Tool',

  async scan(ctx: ScannerContext): Promise<ScannerResult> {
    const candidateRoots = ctx.customPaths?.['my-tool'] ?? [
      path.join(ctx.homeDir, '.my-tool', 'sessions'),
    ];

    const existingRoots: string[] = [];
    for (const root of candidateRoots) {
      if (await pathExists(root)) existingRoots.push(root);
    }

    const pathsChecked = candidateRoots.map((p) => redactHomePath(p, ctx.homeDir));

    if (existingRoots.length === 0) {
      return {
        status: {
          tool: 'my-tool',
          label: 'My AI Tool',
          found: false,
          eventsCount: 0,
          filesScanned: 0,
          pathsChecked,
        },
        events: [],
      };
    }

    const files: string[] = [];
    for (const root of existingRoots) {
      const found = await walkFiles(root, (name) => name.endsWith('.jsonl'), {
        maxDepth: 5,
        maxFiles: 2000,
      });
      files.push(...found);
    }

    const events: TokenEvent[] = [];

    for (const filePath of files) {
      const fallbackSession = path.basename(filePath, '.jsonl');

      await streamJsonl(filePath, (rec) => {
        const usage =
          rec.usage && typeof rec.usage === 'object'
            ? (rec.usage as Record<string, unknown>)
            : null;
        if (!usage) return;

        // Token accounting convention:
        // inputTokens = uncached input only; cacheReadTokens / cacheWriteTokens separate.
        const inputTokens = safeNumber(usage.input_tokens);
        const outputTokens = safeNumber(usage.output_tokens);
        const cacheReadTokens = safeNumber(usage.cache_read_input_tokens);
        const cacheWriteTokens = safeNumber(usage.cache_creation_input_tokens);

        if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) return;

        const timestamp = safeParseTimestamp(rec.timestamp);
        if (!timestamp) return;

        const rawModel = typeof rec.model === 'string' ? rec.model : 'unknown';
        const pricing = resolveModelPricing(rawModel);
        const est = estimateCost(pricing.model, {
          inputTokens,
          outputTokens,
          cacheReadTokens,
          cacheWriteTokens,
        });

        const rawProject = typeof rec.cwd === 'string' ? rec.cwd : 'workspace';

        events.push({
          timestamp,
          provider: pricing.provider,
          model: pricing.model,
          rawModel,
          tool: 'my-tool',
          projectHash: hashProject(rawProject),
          projectName: extractProjectName(rawProject),
          sessionId: typeof rec.sessionId === 'string' ? rec.sessionId : fallbackSession,
          requestId: typeof rec.requestId === 'string' ? rec.requestId : undefined,
          inputTokens,
          outputTokens,
          cacheReadTokens,
          cacheWriteTokens,
          costUsd: est.costUsd,
        });
      });
    }

    return {
      status: {
        tool: 'my-tool',
        label: 'My AI Tool',
        found: true,
        eventsCount: events.length,
        filesScanned: files.length,
        pathsChecked,
      },
      events,
    };
  },
};
```

> **Important ESM note:** `src/**` compiles with TypeScript `NodeNext`, so always use `.js` extensions on relative imports (e.g. `'./utils.js'`).

### Step 3: Register Your Scanner in `src/core/scanners/index.ts`

Import and append your scanner to `ALL_SCANNERS` (and re-export it for unit tests):

```ts
import { myToolScanner } from './my-tool.js';

export const ALL_SCANNERS: ToolScanner[] = [
  // ...existing scanners
  myToolScanner,
];
```

`scanAllLocalTools()` runs every entry concurrently via `Promise.allSettled()`, so your scanner is automatically picked up by the CLI, local HTTP server, Web Dashboard, and SVG exporter.

### Step 4: Add a Unit Test in `tests/core/scanners.test.ts`

Write a fixture test verifying:
1. Valid usage lines produce accurate `TokenEvent` counts and normalized models.
2. Malformed lines / missing directories do not throw.
3. Prompt or chat content is **never** present in the emitted events (`expect(JSON.stringify(res.events)).not.toContain('SECRET')`).

```ts
it('scans My AI Tool logs safely without retaining prompt text', async () => {
  const dir = path.join(tmpRoot, 'my-tool-fixture');
  await fsp.mkdir(dir, { recursive: true });
  await fsp.writeFile(
    path.join(dir, 'session.jsonl'),
    [
      'BROKEN LINE {{{',
      JSON.stringify({
        timestamp: '2026-04-05T14:00:00.000Z',
        model: 'claude-sonnet-4-5',
        prompt: 'TOP SECRET PROMPT MUST NOT LEAK',
        cwd: '/Users/alice/dev/demo-repo',
        usage: { input_tokens: 1200, output_tokens: 450, cache_read_input_tokens: 9000 },
      }),
    ].join('\n'),
    'utf8',
  );

  const res = await myToolScanner.scan(
    baseCtx({ customPaths: { 'my-tool': [dir] } }),
  );
  expect(res.status.found).toBe(true);
  expect(res.events).toHaveLength(1);
  expect(res.events[0].projectName).toBe('demo-repo');
  expect(JSON.stringify(res.events)).not.toContain('TOP SECRET');
});
```

Run tests to verify:

```bash
npx vitest run tests/core/scanners.test.ts
```

---

## Other Ways to Contribute

- **Model Pricing Updates (`src/core/pricing.ts`):** When Anthropic, OpenAI, Google, DeepSeek, or other providers publish new models or rate drops, update the pricing table and add a test in `tests/core/pricing.test.ts`.
- **Web UI & Share Studio (`web/src/`):** All user-facing strings must exist in both English and Simplified Chinese (`web/src/i18n/`), respect both Dark and Light themes, and honor Privacy Mode.
- **Translations & Docs:** Keep `README.md` and `README.zh-CN.md` aligned when adding new flags, tools, or templates.

---

## Pull Request Checklist

- [ ] `npm run typecheck` passes with 0 errors
- [ ] `npm test` passes with 0 failures
- [ ] `npm run build` compiles both Node (`dist/`) and Web (`dist/web/`) cleanly
- [ ] Zero prompt/code leakage in any new scanner or exporter
- [ ] Cross-platform paths considered (macOS / Linux / Windows)
- [ ] `README.md` & `README.zh-CN.md` compatibility matrix updated if adding a new tool
