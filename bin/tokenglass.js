#!/usr/bin/env node
import('../dist/cli/index.js').catch((err) => {
  console.error('Failed to launch TokenGlass CLI:', err?.message ?? err);
  process.exit(1);
});
