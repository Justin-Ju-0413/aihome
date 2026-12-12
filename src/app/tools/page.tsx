'use client';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CheckTools, Status, ToolIcon, useFavorites, useText, useTools } from '@/components/center/common';

export default function ToolsPage() {
  const {data,error,mutate}=useTools();
  const {stars,toggle}=useFavorites();
  const [id,setId]=useState('');
  useEffect(()=>{const load=()=>setId(new URLSearchParams(location.search).get('tool')||'codex');queueMicrotask(load);window.addEventListener('popstate',load);return()=>window.removeEventListener('popstate',load);},[]);
  const l=useText();
  const tool=data?.tools.find(t=>t.id===id)??data?.tools[0];
  return <div className="center-page" data-testid="tools-center">
    <div className="page-line"><h1>{l('工具管理','Tools')}</h1><CheckTools onData={v=>void mutate(v,false)}/></div>
    {error&&<button onClick={()=>void mutate()}>{l('重试','Retry')}</button>}
    {tool&&<div className="tool-columns">
      <aside className="tool-list"><h2>{l('我的工具','My tools')}</h2>
        {data?.tools.map(item=><button key={item.id} className={'tool-choice '+(tool.id===item.id?'chosen':'')} onClick={()=>{
          setId(item.id);history.pushState(null,'','/tools?tool='+item.id);
        }}><ToolIcon id={item.id}/><span><b>{item.label}</b><small>{item.provider|| (item.id==='workbuddy'?l('桌面助理','Desktop assistant'):item.configured?l('本地配置','Local config'):item.executable?'CLI':l('未配置','Not configured'))}</small></span><Status tool={item} dotOnly/></button>)}
      </aside>
      <section className="tool-pane">
        <div className="tool-heading"><ToolIcon id={tool.id}/><strong>{tool.label}</strong><Status tool={tool}/>
          <button className="icon-key" aria-label={l('收藏','Favorite')} aria-pressed={stars.includes(tool.id)} onClick={()=>toggle(tool.id)}><Star fill={stars.includes(tool.id)?'currentColor':'none'}/></button></div>
        <p className="empty-note">{tool.executable||l('未找到可执行文件','Executable not found')} {tool.version}</p>
        <p>{l('本机默认模型','Default model')} · {tool.model||l('未识别','Unknown')}</p>
        <div className="center-tabs">
          {tool.capabilities.configure&&<Link href="/vault">{l('管理配置','Configure')}</Link>}
          {tool.capabilities.usage&&<Link href="/usage">{l('查看用量','Usage')}</Link>}
          <Link href="/console?tab=match">{l('任务中心','Tasks')}</Link>
        </div>
      </section>
    </div>}
  </div>;
}
