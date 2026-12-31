/** Bundle one or more anonymized JSON snapshots into a standalone local HTML file. */
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { build } from 'vite';
import { applyPrivacyMask, validateImportedReport } from '../dist/core/analytics.js';
const { positionals, values } = parseArgs({allowPositionals:true,
  options:{out:{type:'string',short:'o'}, reference:{type:'string'}}});
if (!values.out || !positionals.length) throw new Error('Usage: npm run snapshot -- -o report.html <report.json> [more.json ...]');
const reports = [];
for (const file of positionals) {
  const report = applyPrivacyMask(validateImportedReport(JSON.parse(await readFile(file,'utf8'))));
  report.meta.scannedTools.forEach(t => { t.pathsChecked = []; });
  report.localDetail?.meta.scannedTools.forEach(t => { t.pathsChecked = []; });
  if (report.meta.mode !== 'local') throw new Error('Only local snapshots are supported.');
  reports.push(report);
}
let reference;
if (values.reference) {
  const { asOf,totalTokens,peakTokens,taskMinutes,longestStreak,currentStreak,roundingUnit } =
    JSON.parse(await readFile(values.reference,'utf8'));
  const anchor=reports.find(r => r.meta.selectedTool==='codex' && r.meta.range==='all');
  const refTime = Date.parse(asOf);
  const generatedMatch = anchor && Date.parse(anchor.meta.generatedAt) === refTime;
  const accountMatch = anchor?.meta.account && Date.parse(anchor.meta.account.readAt) === refTime;
  if (!anchor || (!generatedMatch && !accountMatch)) {
    throw new Error('Comparison requires an all-time Codex snapshot at the reference time.');
  }
  reference = {asOf,totalTokens,peakTokens,taskMinutes,longestStreak,currentStreak,roundingUnit};
}
const result=await build({
  define:{'process.env.NODE_ENV':JSON.stringify('production')},
  build:{
  write:false, emptyOutDir:false, cssCodeSplit:false, reportCompressedSize:false,
  lib:{entry:resolve('web/src/portable.tsx'),name:'TokenGlassSnapshot',formats:['iife']},
  rollupOptions:{output:{inlineDynamicImports:true}},
}});
const out=(Array.isArray(result)?result[0]:result).output;
const js=out.find(c=>c.type==='chunk'&&c.isEntry).code;
const css=out.filter(c=>c.type==='asset'&&c.fileName.endsWith('.css')).map(c=>c.source).join('\n');
if (!js || !css) throw new Error('Incomplete viewer assets');
const data=JSON.stringify({reports,reference}).replaceAll('<','\\u003c');
const html=`<!doctype html><html lang="zh-CN" class="dark"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>TokenGlass · 离线用量档案</title><style>${css.replace(/<\/style/ig,'<\\/style')}</style></head>
<body><div id="root"></div><script id="report-data" type="application/json">${data}</script>
<script>${js.replace(/<\/script/ig,'<\\/script')}</script></body></html>`;
await writeFile(values.out,html,{mode:0o600});
console.log('Saved',values.out,Buffer.byteLength(html),'bytes');
