'use client';

import {useState} from 'react';
import {toast} from 'sonner';
import {request,useText} from '@/components/center/common';
import type {breakdown,monthlyBudget} from '@/lib/usage/report';

export type Insights = ReturnType<typeof breakdown> & {budget: ReturnType<typeof monthlyBudget>;duplicates:number;updated:number};
const money=(v:number)=>'$'+v.toFixed(v>0&&v<.01?5:2);
export function UsageInsights({info,reload}:{info:Insights;reload:()=>void}){
 const l=useText();
 const [limit,set]=useState<string|null>(null);
 const [view,switchView]=useState<'models'|'projects'>('models');
 const budget=info.budget;
 return <section className="usage-insight" data-testid="usage-insights">
   <div className="budget-row">
    <div><b>{l('月度预算','Monthly budget')}</b>　{money(budget.spent)} / {budget.limit?money(budget.limit):l('未设置','Off')}
      {!!budget.level&&<strong role="alert"> · {budget.level}% {l('提醒','alert')}</strong>}
    </div>
    <form onSubmit={async e=>{
      e.preventDefault();
      try {await request('/api/usage/budget',{limit:Number(limit??budget.limit)},'PUT');set(null);reload();toast.success(l('预算已更新','Budget saved'))}
      catch(err){toast.error((err as Error).message)}
    }}><input className="input-center" type="number" min="0" max="100000000" step="0.01" aria-label={l('每月美元预算，0 关闭','Monthly USD limit, zero disables alerts')} value={limit??budget.limit} onChange={e=>set(e.target.value)} required/>
    <button className="center-button">{l('保存预算','Save budget')}</button></form>
   </div>
   {budget.limit>0&&<progress max={budget.limit} value={budget.spent}/>}
   <div className="usage-meta"><span>{l('来源记录','Recorded')} {money(info.recorded)}</span>
    <span>{l('估算','Estimated')} {money(info.estimated)}</span><span>{l('未计价','Unpriced')} {info.unknown}</span>
    <span>{l('本次索引去重','Duplicates removed')} {info.duplicates}</span><span>{l('上次更新','Last updated')} {info.updated?new Date(info.updated).toLocaleString():'—'}</span></div>
   <div className="center-tabs"><button className={view==='models'?'current':''} onClick={()=>switchView('models')}>{l('模型对比','Models')}</button>
   <button className={view==='projects'?'current':''} onClick={()=>switchView('projects')}>{l('项目归属','Projects')}</button></div>
   <div className="scroll-table"><table>
    <thead><tr><th>{view==='models'?l('模型','Model'):l('项目','Project')}</th>{view==='models'?<><th>{l('输入','Input')}</th><th>{l('输出','Output')}</th><th>{l('缓存读取','Cached')}</th></>:<th>Tokens</th>}<th>{l('记录','Records')}</th><th>{l('已知费用','Known cost')}</th></tr></thead>
    <tbody>{view==='models'?info.models.map(row=><tr key={row.model}><td>{row.model}</td><td>{row.input.toLocaleString()}</td><td>{row.output.toLocaleString()}</td><td>{row.cached.toLocaleString()}</td><td>{row.count}</td><td>{money(row.cost)}</td></tr>):
     info.projects.map((row,index)=><tr key={index}><td>{row.project||l('未归属','Unassigned')}</td><td>{row.tokens.toLocaleString()}</td><td>{row.count}</td><td>{money(row.cost)}</td></tr>)}</tbody></table></div>
 </section>
}
