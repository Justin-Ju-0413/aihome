'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { CodeXml, Layers3, RefreshCw, Terminal, Atom, Waves, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useI18n } from '@/lib/i18n';
import type { Tool, Overview, ToolId } from '@/lib/center/catalog';

export function useText() {
  const { lang } = useI18n();
  return (zh:string, en:string) => lang === 'zh' ? zh : en;
}
export async function request<T>(url: string, body?: unknown, method=body === undefined?'GET':'POST'): Promise<T> {
  const response = await fetch(url, {method, headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
  const data = await response.json();
  if(!response.ok) throw new Error(data.error || 'HTTP ' + response.status);
  return data;
}
export function useOverview(active=true) {
  return useSWR<Overview>(active ? '/api/overview' : null,request,{
    refreshInterval: data => data?.usage?.stale ? 4000 : 60000,
    revalidateOnFocus: true, errorRetryCount: 2, keepPreviousData: true,
  });
}
export function useTools() {
  return useSWR<Pick<Overview,'tools'|'checked'>>('/api/tools',request,{dedupingInterval:30000});
}
export function ToolIcon({id}:{id:ToolId}) {
  const Icon = id==='codex'?Atom:id==='opencode'?CodeXml:id==='workbuddy'?Layers3:id==='dsh'?Waves:Terminal;
  return <span aria-hidden className={'tool-icon tool-'+id}>{id==='zcode'?'Z':<Icon size="62%" />}</span>;
}
export function Status({tool, dotOnly=false}:{tool:Tool;dotOnly?:boolean}) {
  const l=useText();
  const labels = {detected:l('已检测','Detected'), missing:l('未发现','Not found'), unknown:l('待检查','Check needed'),
    authorization:l('待授权','Authorize'), needsConfig:l('待配置','Set up'),invalid:l('配置异常','Invalid config')};
  return <span className="center-state" title={labels[tool.status]}><i className={'lamp '+tool.status}/>{!dotOnly && labels[tool.status]}</span>;
}
export function useFavorites() {
  const {data=[],mutate} = useSWR<string[]>('center:stars', () => {
    try { const list = JSON.parse(localStorage.getItem('aihome.stars.v1') || '[]'); return Array.isArray(list)?list:[]; } catch {return [];}
  },{revalidateOnFocus:false});
  function toggle(id: string) {
    const next = data.includes(id)?data.filter(k=>k!==id):[...data,id];
    try{localStorage.setItem('aihome.stars.v1',JSON.stringify(next));} catch { /* session only */ }
    void mutate(next,false);
  }
  return {stars:data,toggle};
}
export function CheckTools({onData}:{onData:(response:Pick<Overview,'tools'|'checked'>)=>void}) {
  const [checking,set]=useState(false);
  const l=useText();
  return <button className="center-button primary" disabled={checking} onClick={async()=>{
    set(true);
    try { onData(await request('/api/tools',{})); }
    catch { toast.error(l('未能完成本机检查','Local check failed')); }
    finally{set(false);}
  }}>{checking?<LoaderCircle className="animate-spin"/>:<RefreshCw/>}{l('检查工具','Check tools')}</button>;
}
