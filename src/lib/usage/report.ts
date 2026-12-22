import path from 'node:path';
import type { ScannedEvent } from './types';
import { calculateCost,getPricing } from './pricing';
import { fvDbPath } from '@/lib/fv/paths';
import { withLocalDb } from '@/lib/center/tools';
import { preference } from '@/lib/center/state';
import { inputTotal,totalTokens,totalsFor } from './aggregate';

export function receipts(since:number):ScannedEvent[] {
  try {
    return withLocalDb(fvDbPath(),db=>db.prepare(
      "SELECT m.*, a.cwd FROM run_meter m JOIN agents a ON m.agent_id=a.id WHERE a.provider='codex' AND m.input_tokens IS NOT NULL AND m.ts>=?"
    ).all(since).map(r=>{
      const model=String(r.confirmed_model??'unknown');
      const input=Number(r.input_tokens),output=Number(r.output_tokens),cacheRead=Number(r.cached_tokens);
      const pricing=getPricing(model);
      return {source:'codex' as const,rawId:'run:'+r.agent_id,sessionId:r.session_id?String(r.session_id):undefined,
        model,project:String(r.cwd),provider:'codex',inputTokens:input,outputTokens:output,cacheReadTokens:cacheRead,
        cacheWriteTokens:0,timestamp:Number(r.ts),costKind:pricing?'estimated' as const:'unknown' as const,
        costUsd:pricing?calculateCost({input,output,cacheRead,cacheWrite:0},pricing):0};
    }),[]);
  }catch {return [];}
}

function matchKey(e:ScannedEvent) {
  return JSON.stringify([e.sessionId,e.model,e.inputTokens,e.outputTokens]);
}

// Keep source logs authoritative when a Console receipt covers the same session.
// Pair proxy and native requests one-to-one, without merging unrelated turns.
export function reconcile(raw:ScannedEvent[], runs:ScannedEvent[], now=Date.now()) {
  const events=raw.filter(e=>e.timestamp<=now);
  const ids=new Set(events.filter(e=>e.source!=='cc-switch' && e.sessionId).map(e=>e.source+'|'+e.sessionId));
  const projects=new Map<string,string>();
  let duplicates=0;
  for(const r of runs){
    if(r.timestamp>now)continue;
    if(r.sessionId && r.project)projects.set(r.source+'|'+r.sessionId,r.project);
    if(r.sessionId && ids.has(r.source+'|'+r.sessionId))duplicates++;
    else events.push(r);
  }
  const proxy=new Map<string,ScannedEvent[]>();
  for(const e of events)if(e.source==='cc-switch' && e.sessionId){
    const k=matchKey(e);
    const list=proxy.get(k)??[];
    list.push(e);proxy.set(k,list);
  }
  const result=events.filter(e=>{
    if(e.source==='cc-switch'||!e.sessionId)return true;
    e.project??=projects.get(e.source+'|'+e.sessionId);
    const list=proxy.get(matchKey(e))??[];
    const i=list.findIndex(p=>p.provider===e.source&&Math.abs(e.timestamp-p.timestamp)<5000);
    if(i<0)return true;
    const [record]=list.splice(i,1);
    record.project??=e.project;
    if(record.costKind!=='recorded' && record.costUsd===0 && e.costUsd>0){
      record.costUsd=e.costUsd;
      record.costKind=e.costKind??'estimated';
    }
    duplicates++;
    return false;
  });
  return {events:result.sort((a,b)=>a.timestamp-b.timestamp),duplicates};
}

export const budgetLevel=(spent:number,limit:number)=>limit>0&&spent>=limit?100:limit>0&&spent>=limit*.8?80:0;
export function monthlyBudget(events:ScannedEvent[],now:number) {
  const limit=preference<number>('budget',0);
  const spent=totalsFor(events,now).month;
  return {limit,spent,level:budgetLevel(spent,limit)};
}
export function breakdown(events:ScannedEvent[]) {
  const projects=new Map<string,{project:string;tokens:number;cost:number;count:number}>();
  const models=new Map<string,{model:string;input:number;output:number;cached:number;cost:number;count:number}>();
  let recorded=0,estimated=0,unknown=0;
  for(const e of events){
    const id=e.project??'';
    const p=projects.get(id)??{project:id?path.basename(id):'',tokens:0,cost:0,count:0};
    p.tokens+=totalTokens(e);p.cost+=e.costUsd;p.count++;
    projects.set(id,p);
    const m=models.get(e.model)??{model:e.model,input:0,output:0,cached:0,cost:0,count:0};
    m.input+=inputTotal(e);m.output+=e.outputTokens;m.cached+=e.cacheReadTokens;m.count++;m.cost+=e.costUsd;
    models.set(e.model,m);
    if(e.costKind==='recorded')recorded+=e.costUsd;
    else if(e.costKind==='estimated'||e.costUsd>0)estimated+=e.costUsd;
    else unknown++;
  }
  return {projects:[...projects.values()].sort((a,b)=>b.cost-a.cost),models:[...models.values()].sort((a,b)=>b.cost-a.cost),recorded,estimated,unknown};
}
