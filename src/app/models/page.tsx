'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { Star, Trash2, Plus } from 'lucide-react';
import {toast} from 'sonner';
import { request,useText,ToolIcon } from '@/components/center/common';
import { cn } from '@/lib/utils';
import type {ModelState} from '@/lib/center/models';
import { catalog,type ToolId } from '@/lib/center/catalog';
import { VaultPanel } from '@/components/vault/VaultPanel';
import { WorkbenchPanel } from '@/components/workbench/WorkbenchPanel';

type ModelsTab = 'profiles' | 'vault' | 'workbench';
const TABS: Array<{ id: ModelsTab; zh: string; en: string }> = [
  { id: 'profiles', zh: '配置档案', en: 'Profiles' },
  { id: 'vault', zh: '供应商与密钥', en: 'Providers & keys' },
  { id: 'workbench', zh: '平台与余额', en: 'Sites & balances' },
];
const resolveTab = (value: string | null): ModelsTab => TABS.some(t => t.id === value) ? value as ModelsTab : 'profiles';

export default function ModelsPage(){ return <Suspense><ModelsContent/></Suspense> }
function ModelsContent(){
 const l=useText();
 const params=useSearchParams();
 const requested=resolveTab(params.get('tab'));
 const query=params.get('q') ?? undefined;
 const [state,setState]=useState({param:requested,tab:requested});
 if(state.param!==requested)setState({param:requested,tab:requested});
 const tab=state.tab;
 const setTab=(next:ModelsTab)=>setState({param:state.param,tab:next});
 const select=(id:ModelsTab)=>{
   setTab(id);
   const url=new URL(location.href);
   if(id==='profiles')url.searchParams.delete('tab');else url.searchParams.set('tab',id);
   if(id!=='workbench')url.searchParams.delete('q');
   history.replaceState(null,'',url);
 };
 const vaultHref='/models?tab=vault', workbenchHref='/models?tab=workbench';
 return <div className="center-page">
   <div className="page-line"><h1>{l('模型与账号','Models & accounts')}</h1>
     {tab==='profiles'&&<Link className="center-button primary" href={vaultHref}><Plus/>{l('添加供应商','Add provider')}</Link>}
   </div>
   <nav className="center-tabs" data-testid="models-tabs">
     {TABS.map(t=><button key={t.id} type="button" data-testid={'models-tab-'+t.id} className={cn(tab===t.id&&'current')} aria-current={tab===t.id?'page':undefined} onClick={()=>select(t.id)}>{l(t.zh,t.en)}</button>)}
   </nav>
   {tab==='profiles'&&<ProfilesPanel vaultHref={vaultHref} workbenchHref={workbenchHref}/>}
   {tab==='vault'&&<VaultPanel/>}
   {tab==='workbench'&&<WorkbenchPanel initialQuery={query}/>}
 </div>;
}

function ProfilesPanel({vaultHref,workbenchHref}:{vaultHref:string;workbenchHref:string}){
 const l=useText();
 const {data,error,mutate}=useSWR<ModelState>('/api/profiles',request);
 const [q,setQ]=useState('');
 async function edit(action:string,id:string) {
   try{ await request('/api/profiles',{action,id});await mutate() }catch(e){ toast.error((e as Error).message) }
 }
 const groups: Map<string, ModelState["accounts"]> = new Map();for(const a of (data?.accounts??[]).filter(a=>a.id!=='local'&&(a.provider+' '+a.label+' '+a.model).toLowerCase().includes(q.toLowerCase())))groups.set(a.provider,[...groups.get(a.provider)??[],a]);
 return <div className="setup-flow">
   <div className="center-section"><h2>{l('我的配置方案','My profiles')}</h2><Link href="/tools" className="text-link">{l('创建方案','New profile')} ↗</Link></div>
   {error&&<button onClick={()=>void mutate()}>{l('重试','Retry')}</button>}
   {data&&!data.profiles.length&&<p className="center-muted">{l('在工具管理中选择账号和模型，保存后即可在这里复用。','Choose a tool, account and model, then save the profile to reuse it here.')}</p>}
   {data?.profiles.slice().sort((a,b)=>Number(b.favorite)-Number(a.favorite)).map(p=><div className="profile-row" key={p.id}>
     <ToolIcon id={p.tool as ToolId}/><div><strong>{p.label}</strong><div className="center-muted">{p.model} · {data.accounts.find(a=>a.id===p.account)?.label || (p.account==='local'?l('本机','Local'):l('已锁定或移除','Locked or removed'))}</div></div>
     <Link className="text-link" href={'/tools?'+new URLSearchParams({tool:p.tool,account:p.account,model:p.model})}>{l('使用','Use')} →</Link>
     <button aria-label={l('收藏','Favorite')} onClick={()=>void edit('star',p.id)}><Star fill={p.favorite?'currentColor':'none'}/></button><button aria-label={l('删除方案','Delete profile')} onClick={()=>{if(confirm(l('只删除此方案，不删除账号。','Remove only this profile?')))void edit('remove',p.id)}}><Trash2/></button></div>)}
   <h2>{l('供应商与账号','Providers & accounts')}</h2>
   <input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder={l('查找供应商、账号或模型','Find a provider, account or model')}/>
   {data?.locked&&<Link href={vaultHref} className="text-link">{l('解锁保险库以载入受保护的账号','Unlock Vault to see protected accounts')} →</Link>}
   {[...groups].map(([provider,accounts])=><section key={provider}><strong>{provider}</strong>
    {accounts.map(a=><div key={a.id} className="profile-row"><div><b>{a.label}</b><p className="center-muted">{a.model||'—'} · {a.source} · {a.status||l('未验证','Unverified')} {a.checked&&new Date(a.checked).toLocaleString()}</p>
      <small>{[...new Set(data?.profiles.filter(p=>p.account===a.id).map(p=>catalog.find(t=>t[0]===p.tool)?.[1]))].join(' · ')}</small></div>
      <Link className="text-link" href={a.source==='vault'?vaultHref:workbenchHref}>{l('管理','Manage')} →</Link></div>)}</section>)}
   <Link className="text-link" href={workbenchHref}>{l('管理平台、API 密钥与余额','Manage sites, API keys and balances')} →</Link>
 </div>;
}
