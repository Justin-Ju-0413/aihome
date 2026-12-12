import { describe,it,expect } from 'vitest';
import { reconcile,breakdown,budgetLevel } from '../report';
import type { ScannedEvent } from '../types';
const now=new Date(2026,1,14,0,3).getTime();
const e:ScannedEvent={sessionId:'a',source:'codex',rawId:'one',provider:'codex',model:'sample',inputTokens:100,outputTokens:50,cacheReadTokens:25,cacheWriteTokens:0,costUsd:1,timestamp:now-50,costKind:'estimated'};
describe('attribution',()=>{
 it('keeps one request for matching proxy, log and receipt',()=>{
   const result=reconcile([{...e},{...e,rawId:'proxy',source:'cc-switch',costKind:'recorded'}],[{...e,project:'test'}],now);
   expect(result.duplicates).toBe(2);
   expect(breakdown(result.events)).toMatchObject({recorded:1,estimated:0,projects:[{project:'test',tokens:175}]});
 });
 it('does not infer sessions or count future events',()=>{
   const other={...e,source:'cc-switch' as const,sessionId:undefined,costUsd:0,costKind:'unknown' as const};
   const result=reconcile([e,other,{...e,timestamp:now+1}],[],now);
   expect(result.events).toHaveLength(2);expect(breakdown(result.events).unknown).toBe(1);
 });
  it('counts separate cache reads only once according to source',()=>{
    const result=breakdown([{...e,source:'claude'},e]);
    expect(result.projects[0].tokens).toBe(325);
  });
 it('keeps a native estimate when the matched proxy has no price',()=>{
    const proxy={...e,source:'cc-switch' as const,costKind:'unknown' as const,costUsd:0};
    const result=reconcile([proxy,{...e}],[],now);
    expect(result.events).toHaveLength(1);
    expect(breakdown(result.events).estimated).toBe(1);
    expect(breakdown([{...e,source:'openclaw'}]).projects[0].tokens).toBe(175);
  });
  it('warns at the selected local thresholds',()=>{
   expect([budgetLevel(9,0),budgetLevel(8,10),budgetLevel(10,10)]).toEqual([0,80,100]);
 });
});
