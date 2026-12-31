import fsp from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ScannerContext, ScannerResult } from './types.js';
import { estimateCost, resolveModelPricing } from '../pricing.js';
import { hashProject, redactHomePath, safeParseTimestamp } from './utils.js';

// Read only primitive metadata and selected nested protobuf fields. Never select
// step_payload, tool arguments, render_info, user messages or error details.
type Fields = Map<number,number|Uint8Array>;
function fields(raw:unknown, wanted:number[]):Fields {
  const result:Fields=new Map();
  if (!(raw instanceof Uint8Array)) return result;
  let i=0;
  function variable(){
    let n=0;
    for(let j=0;j<10 && i<(raw as Uint8Array).length;j++){
      const b=(raw as Uint8Array)[i++];
      n+=(b&127)*2**(7*j);
      if(b<128)return n;
    }
    throw Error('Incomplete metadata');
  }
  while(i<raw.length){
    const tag=variable(), key=Math.floor(tag/8), wire=tag%8;
    if (!key) throw Error('Unknown metadata');
    if(wire===0){
      const n=variable();
      if(wanted.includes(key))result.set(key,n);
    }else if(wire===2){
      const size=variable();
      if(i+size>raw.length) throw Error('Incomplete field');
      if(wanted.includes(key))result.set(key,raw.subarray(i,i+size));
      i+=size;
    }else if(wire===1)i+=8;
    else if(wire===5)i+=4;
    else throw Error('Unknown metadata');
  }
  return result;
}
type Step = [index:number,sec:number,nano:number,model:number,input:number,output:number,cache:number];
export function readStep(index:number,raw:unknown):Step|null {
  try{
    const outer=fields(raw,[1,9]);
    const stamp=fields(outer.get(1),[1,2]), usage=fields(outer.get(9),[1,2,3,5]);
    const row=[index,stamp.get(1),stamp.get(2)??0,usage.get(1),usage.get(2)??0,usage.get(3)??0,usage.get(5)??0];
    if(!row.every(n=>typeof n==='number' && Number.isSafeInteger(n) && n>=0))return null;
    const step=row as Step;
    return step[2]<1e9 && step[4]+step[5]+step[6]>0 && safeParseTimestamp(step[1]) ? step : null;
  }catch{return null;}
}

interface Batch { steps:Step[]; names:[number,string][]; failed:boolean }
export async function recoverAntigravity(ctx:ScannerContext, roots:string[], res:ScannerResult){
  const files:string[]=[];
  for(const root of roots){
    res.status.pathsChecked.push(redactHomePath(root,ctx.homeDir));
    const entries=await fsp.readdir(root,{withFileTypes:true}).catch(()=>[]);
    for(const e of entries)if(e.isFile() && /^[\w-]+\.db$/.test(e.name))files.push(path.join(root,e.name));
  }
  if(!files.length)return;
  const marker=(id:string,i:number)=>id+':step-'+i;
  const existing=new Map(res.events.map(e=>[e.requestId,e]));
  const moduleName='node:sqlite';
  const sqlite=await import(moduleName).catch(()=>null);
  if (!sqlite?.DatabaseSync){res.status.note='Antigravity database reader needs node:sqlite';return;}
  const names=new Map<number,string>();
  const matching=new Set<string>();
  const full=new Map<string,{id:string;step:Step;logKey:string}>();
  const unnamedLogs:{log:(typeof res.events)[number];code:number}[]=[];
  let errors=0, duplicates=0, matches=0, hits=0;
  for(const [index,file] of files.sort().entries()){
    const id=path.basename(file,'.db');
    const wal=await fsp.stat(file+'-wal').catch(()=>null);
    const parse=async ():Promise<Batch>=>{
      const result:Batch={steps:[],names:[],failed:false};
      try{
        const loc=wal ? file : pathToFileURL(file).href+'?mode=ro&immutable=1';
        const db=new sqlite.DatabaseSync(loc,{readOnly:true});
        try{
          const codes=new Set<number>();
          for(const row of db.prepare('SELECT idx,metadata FROM steps WHERE step_type IN (15, 23) AND metadata IS NOT NULL').iterate()){
            const s=readStep(row.idx,row.metadata);
            if(s){ result.steps.push(s);codes.add(s[3]); }
          }
          if(codes.size && !result.steps.every(s=>existing.get(marker(id,s[0]))?.rawModel)){
            try{
              for(const row of db.prepare('SELECT data FROM gen_metadata WHERE length(data)<1048576 ORDER BY idx').iterate()){
                const details=fields(fields(row.data,[1]).get(1),[4,19]);
                const model=details.get(19),code=fields(details.get(4),[1]).get(1);
                if(typeof code!=='number'||!codes.has(code)||!(model instanceof Uint8Array))continue;
                const name=Buffer.from(model).toString('utf8');
                if(/^(gemini|claude|gpt|deepseek|o[134])[\w.:-]{1,80}$/i.test(name)){
                  result.names.push([code,name]);codes.delete(code);
                }
                if(!codes.size) break;
              }
            }catch{ /* An unmapped ID stays explicit. */ }
          }
        }finally{db.close();}
      }catch{result.failed=true;}
      return result;
    };
    const record=ctx.fileCache && !wal?.size
      ? await ctx.fileCache.read(file,'ag-step-2',parse,r=>!r.failed&&Array.isArray(r.steps)&&Array.isArray(r.names))
      : {value:await parse(),hit:false};
    const batch=record.value;
    if(record.hit)hits++;
    if(batch.failed)errors++;
    for(const [code,name] of batch.names) if(!names.has(code))names.set(code,name);
    for(const step of batch.steps){
      const [i,sec,nano,code,input,output,cache]=step;
      const logKey=marker(id,i),log=existing.get(logKey);
      if(log && log.inputTokens===input && log.outputTokens===output && log.cacheReadTokens===cache &&
        Math.floor(Date.parse(log.timestamp)/1000)===sec){
        matches++;
        if(log.rawModel)names.set(code,log.rawModel);
        else unnamedLogs.push({log,code});
      }
      const signature=nano ? step.slice(1).join(':') : logKey;
      if(log) matching.add(signature);
      if(full.has(signature))duplicates++;
      else full.set(signature,{id,step,logKey});
    }
    if(index%30===0)await new Promise<void>(resolve=>setImmediate(resolve));
  }
  for(const {log,code} of unnamedLogs){
    const realName=names.get(code);
    if(!realName)continue;
    const p=resolveModelPricing(realName);
    log.rawModel=realName;
    log.model=p.model;
    log.provider=p.provider;
    log.costUsd=estimateCost(p.model,{
      inputTokens:log.inputTokens,outputTokens:log.outputTokens,
      cacheReadTokens:log.cacheReadTokens,cacheWriteTokens:log.cacheWriteTokens,
    }).costUsd;
  }
  let recovered=0;
  for(const [key,{id,step,logKey}] of full){
    if(matching.has(key)||existing.has(logKey))continue;
    const [,sec,nano,code,inputTokens,outputTokens,cacheReadTokens]=step;
    const rawModel=names.get(code) ?? 'antigravity-model-'+code;
    const p=resolveModelPricing(rawModel);
    const usage={inputTokens,outputTokens,cacheReadTokens,cacheWriteTokens:0};
    res.events.push({timestamp:new Date(sec*1000+Math.floor(nano/1e6)).toISOString(),model:p.model,
      rawModel,provider:p.provider,tool:'antigravity',sessionId:id,requestId:logKey,
      projectHash:hashProject('antigravity-workspace'),projectName:'antigravity-workspace',
      ...usage,costUsd:estimateCost(p.model,usage).costUsd});
    recovered++;
  }
  res.status.found=true;
  res.status.filesScanned+=files.length;
  res.status.eventsCount=res.events.length;
  res.status.diagnostics={...res.status.diagnostics,unreadableFiles:errors,duplicateRows:duplicates,cacheHits:hits,
    matchedSteps:matches, recoveredSteps:recovered};
}
