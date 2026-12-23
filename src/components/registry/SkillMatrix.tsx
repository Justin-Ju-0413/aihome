'use client';
import Link from 'next/link';
import {useState,useEffect} from 'react';
import useSWR from 'swr';
import {Check,Link2,AlertTriangle} from 'lucide-react';
import {request,useText} from '@/components/center/common';
import type {Matrix} from '@/lib/center/skills';

export function SkillMatrix(){
 const {data,error,mutate}=useSWR<Matrix>('/api/registry/matrix',request);
 const [q,setQ]=useState('');
 const [tool,setTool]=useState('');
 const [filter,setFilter]=useState('');
 const l=useText();
 useEffect(()=>{queueMicrotask(()=>setTool(new URLSearchParams(location.search).get('tool')||''))},[]);
 const scopes={global:l('全局','Global'),project:l('项目','Project'),registry:l('注册表','Registry'),common:l('中心库','Shared')};
 const map=new Map<string,Matrix['items']>();
 for(const item of data?.items??[]){
  const key=item.name.split('@')[0].toLowerCase();
  map.set(key,[...map.get(key)??[],item]);
 }
 const rows=[...map].filter(([name,items])=>name.includes(q.toLowerCase())&&(!tool||items.some(i=>i.origin===tool))&&(
  !filter || (filter==='different'?new Set(items.map(i=>i.digest)).size>1:filter==='duplicate'?items.length>1:items.some(i=>i.scope===filter))));
 return <section className="setup-flow" data-testid="skill-matrix">
  <div className="center-section"><h2>{l('安装矩阵','Installation matrix')} · {rows.length}</h2>
   <button className="text-link" onClick={()=>void mutate()}>{l('刷新','Refresh')}</button></div>
  <div className="model-grid"><input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder={l('筛选技能','Filter skills')}/>
  <div className="model-grid"><select value={tool} aria-label={l('工具','Tool')} onChange={e=>setTool(e.target.value)}><option value="">{l('全部工具','All tools')}</option>
    {data?.platforms.map(p=><option key={p}>{p}</option>)}</select>
    <select value={filter} onChange={e=>setFilter(e.target.value)} aria-label={l('范围','Scope')}><option value="">{l('全部范围','All scopes')}</option>
    {Object.entries(scopes).map(([k,v])=><option value={k} key={k}>{v}</option>)}<option value="duplicate">{l('多个副本','Multiple copies')}</option><option value="different">{l('版本不同','Different versions')}</option></select></div></div>
  {!data?<p>{error?l('加载失败','Unavailable'):l('正在核对本地副本…','Checking local copies…')}</p>:
   <div className="scroll-table"><table><thead><tr><th>{l('技能与来源','Skill and source')}</th>{data.platforms.map(p=><th key={p}>{p}</th>)}<th>{l('副本','Copies')}</th></tr></thead>
    <tbody>{rows.map(([name,entries])=><tr key={name}><td><details><summary>{name}　{new Set(entries.map(e=>e.digest)).size>1&&<AlertTriangle size={15} className="inline text-amber-600"/>}</summary>
    {entries.map((e,i)=><div className="text-xs my-2" key={i}>{scopes[e.scope]} · {e.origin} · {new Date(e.modified).toLocaleString()} · {e.digest.slice(0,8)}
    <p className="max-w-sm whitespace-normal break-all">{e.agentId?<Link href={'/agents/'+e.agentId}>{e.path} ↗</Link>:e.path}</p></div>)}</details></td>
    {data.platforms.map(p=>{const installed=entries.find(e=>e.scope==='global'&&e.origin===p);return <td key={p} title={installed?.path}>{installed?(installed.linked?<Link2 className="inline" size={16}/>:<Check className="inline" size={16}/>):'—'}</td>})}
    <td>{entries.length}</td></tr>)}</tbody></table>
     {!rows.length&&<p className="empty-note">{l('这个范围内没有技能。','No skills match these filters.')}</p>}</div>}
   <Link className="text-link" href="/skills?tab=sync">{l('预览收集与分发','Preview collection and distribution')} →</Link>
 </section>
}
