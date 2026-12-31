import path from 'node:path';
import { estimateCost, resolveModelPricing } from '../pricing.js';
import type { TokenEvent } from '../../types/report.js';
import type { ToolScanner } from './types.js';
import { extractProjectName,hashProject,redactHomePath,safeNumber,safeParseTimestamp,streamJsonl,walkFiles } from './utils.js';

export const openclawScanner:ToolScanner={
  id:'openclaw',label:'OpenClaw',
  async scan(ctx){
    const roots=ctx.customPaths?.openclaw??[path.join(ctx.homeDir,'.openclaw','agents')];
    const events:TokenEvent[]=[];const files=new Set<string>();
    for(const root of roots){
      const found=await walkFiles(root,(n,f)=>/\.jsonl(?:\.reset\..+)?$/.test(n) && (ctx.customPaths?.openclaw!==undefined||path.basename(path.dirname(f))==='sessions'),
      {maxDepth:4,maxFiles:Infinity,maxFileSizeBytes:Infinity});
      for(const f of found)files.add(f);
    }
    for(const f of files){
      let sessionId=path.basename(f).split('.jsonl')[0];
      let project='openclaw-workspace';
      await streamJsonl(f,r=>{
        if(r.type==='session'){
          if(typeof r.id==='string')sessionId=r.id;
          if(typeof r.cwd==='string')project=r.cwd;
          return;
        }
        const m=r.message as Record<string,unknown>|undefined;
        if(r.type!=='message'||m?.role!=='assistant'||!m.usage || typeof m.model!=='string' ||
          /^(delivery-mirror|gateway-injected)$/.test(m.model))return;
        const u=m.usage as Record<string,unknown>;
        const inputTokens=safeNumber(u.input),outputTokens=safeNumber(u.output),
          cacheReadTokens=safeNumber(u.cacheRead),cacheWriteTokens=safeNumber(u.cacheWrite);
        const total=safeNumber(u.totalTokens);
        const unclassifiedTokens=Math.max(0,total-inputTokens-outputTokens-cacheReadTokens-cacheWriteTokens);
        const timestamp=safeParseTimestamp(r.timestamp??m.timestamp);
        if(!timestamp||!(inputTokens+outputTokens+cacheReadTokens+cacheWriteTokens+unclassifiedTokens))return;
        const p=resolveModelPricing(m.model);
        const usage={inputTokens,outputTokens,cacheReadTokens,cacheWriteTokens,unclassifiedTokens};
        events.push({tool:'openclaw',provider:p.provider,model:p.model,rawModel:m.model,
          viaCodex:m.provider==='openai-codex'||m.api==='openai-codex-responses',
          sessionId,requestId:typeof r.id==='string'?sessionId+':'+r.id:undefined,timestamp,
          projectName:extractProjectName(project),projectHash:hashProject(project),...usage,
          costUsd:safeNumber((u.cost as {total?:number})?.total)||estimateCost(p.model,usage).costUsd});
      },line=>line.includes('"usage"')||line.includes('"session"'));
    }
    return {events,status:{tool:'openclaw',label:'OpenClaw',found:!!files.size,
      filesScanned:files.size,eventsCount:events.length,pathsChecked:roots.map(r=>redactHomePath(r,ctx.homeDir))}};
  },
};
