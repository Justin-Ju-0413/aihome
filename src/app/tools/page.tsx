'use client';
import { useState,useEffect,Suspense } from 'react';
import { useRouter,useSearchParams } from 'next/navigation';
import Link from 'next/link';
import useSWR from 'swr';
import { Star, Check, ArrowRight, ShieldCheck, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { CheckTools, Status, ToolIcon, useFavorites, useText, useTools, request, useOverview } from '@/components/center/common';
import { runnerName, taskLink, type Tool, type ToolId } from '@/lib/center/catalog';
import type { ModelState } from '@/lib/center/models';
import { fvApi } from '@/lib/fv/api';

export default function ToolsPage(){return <Suspense><ToolList/></Suspense>}
function ToolList(){
  const router=useRouter();
  const query=useSearchParams();
  const {data,error,mutate}=useTools();
  const {stars,toggle}=useFavorites();
  const l=useText();
  const tool=data?.tools.find(t=>t.id===query.get('tool'))??data?.tools[0];
  const [more,setMore]=useState(false);
  const [pathTool,setPathTool]=useState<ToolId>('codex');
  const [path,setPath]=useState('');
  const pinned=data?.tools.filter((t,i)=>i<5||stars.includes(t.id)||t.detected||t.id===tool?.id);
  const register=async()=>{
    try {
      if (!path.trim())return;
      await fvApi.saveSetting('connection.'+(pathTool==='hermes'?'hermes_cli':runnerName(pathTool))+'_path',path.trim());
      setMore(false);setPath('');await mutate();router.push('/tools?tool='+pathTool);
    }catch(e){toast.error((e as Error).message)}
  };
  return <div className="center-page" data-testid="tools-center">
    <div className="page-line"><h1>{l('工具管理','Tools')}</h1><CheckTools onData={v=>void mutate(v,false)}/></div>
    {error&&<button onClick={()=>void mutate()}>{l('重试','Retry')}</button>}
    {tool&&<div className="tool-columns">
      <aside className="tool-list"><h2>{l('我的工具','My tools')}</h2>
        {(more?data?.tools:pinned)?.map(item=><button key={item.id} className={'tool-choice '+(tool.id===item.id?'chosen':'')} onClick={()=>{
          router.push('/tools?tool='+item.id);setMore(false);
        }}><ToolIcon id={item.id}/><span><b>{item.label}</b><small>{item.provider|| (item.id==='workbuddy'?l('桌面助理','Desktop assistant'):item.configured?l('本地配置','Local config'):item.executable?'CLI':l('未配置','Not configured'))}</small></span><Status tool={item} dotOnly/></button>)}
        <button className="text-link add-tool" onClick={()=>setMore(!more)}>{more?<X/>:<Plus/>}{l('添加工具','Add tool')}</button>
      </aside>
      <section className="tool-pane">
        {more?<div className="setup-flow"><h2>{l('指定本机可执行文件','Locate a local executable')}</h2>
          <select value={pathTool} onChange={e=>setPathTool(e.target.value as ToolId)}>
            {data?.tools.filter(t=>!['workbuddy','cc-switch','openclaw'].includes(t.id)).map(t=><option key={t.id} value={t.id}>{t.label}</option>)}
          </select><input placeholder={l('可信可执行文件的绝对路径','Absolute path to a trusted executable')} value={path} onChange={e=>setPath(e.target.value)}/>
          <button className="center-button primary" disabled={!path.trim()} onClick={()=>void register()}>{l('保存路径','Save path')}</button>
        </div>:<>
        <div className="tool-heading"><ToolIcon id={tool.id}/><strong>{tool.label}</strong><Status tool={tool}/>
          <button className="icon-key" aria-label={l('收藏','Favorite')} aria-pressed={stars.includes(tool.id)} onClick={()=>toggle(tool.id)}><Star fill={stars.includes(tool.id)?'currentColor':'none'}/></button></div>
        <ToolDetail key={tool.id+query.toString()+tool.model} tool={tool} refresh={()=>void mutate()}/></>}
      </section>
    </div>}
  </div>;
}

function ToolDetail({tool,refresh}:{tool:Tool;refresh:()=>void}) {
  const l=useText(),router=useRouter();
  const query=useSearchParams();
  const [tab,setTab]=useState(0);
  const {data,mutate}=useSWR<ModelState>('/api/profiles',request,{errorRetryCount:1});
  const {data:home}=useOverview(tab===2);
  const [permanent,setPermanent]=useState(false);
  const [account,setAccount]=useState(query.get('account')||'local');
  const [model,setModel]=useState(query.get('model')||tool.model||'');
  const [label,setLabel]=useState('');
  const [busy,setBusy]=useState(false);
  const [preview,setPreview]=useState<{file:string;before:string;after:string;revision:string}|null>(null);
  const accounts=(data?.accounts??[]).filter(a=>a.source==='local'||(!permanent && tool.id!=='claude-code' &&
    (a.source==='vault'||['openai','openrouter','deepseek'].includes(a.provider))));
  const selected=accounts.find(a=>a.id===account);
  const activeProvider=selected?.provider||tool.provider||(tool.id==='codex'?'OpenAI':l('本机默认','Local default'));
  const [catalogs,setCatalogs]=useState<Record<string,string[]>>({});
  const models=[...new Set([...(catalogs[account]??[]),tool.model, ...accounts.map(a=>a.model),...data?.profiles.filter(p=>p.tool===tool.id).map(p=>p.model)??[]].filter(Boolean))];
  const ready=!!selected && !!model.trim();
  const intent={tool:tool.id,account,model:model.trim()};
  const reset=()=>{setPreview(null);setModel(tool.model??'');setAccount('local');setLabel('')};
  const perform=async(action:string,id?:string)=>{
    setBusy(true);
    try{
      const result=await request<NonNullable<typeof preview>>('/api/profiles',{...intent,action,id,label:label||tool.label+' · '+model,revision:preview?.revision});
      if(action==='preview'){setPreview(result);return;}
      setPreview(null);await mutate();refresh();toast.success(l('操作完成','Done'));
    }catch(e){setPreview(null);toast.error((e as Error).message)}finally{setBusy(false)}
  };
  useEffect(()=>{if(!data?.locked)return;const t=setTimeout(()=>setPreview(null),0);return()=>clearTimeout(t)},[data?.locked]);
  return <>
    <div className="center-tabs">{[l('当前配置','Configuration'),l('技能','Skills'),l('历史记录','History')].map((s,i)=><button key={s} className={tab===i?'current':''} onClick={()=>setTab(i)}>{s}</button>)}</div>
    {tab===0&&<>
      <dl className="tool-facts"><dt>{l('配置来源','Source')}</dt><dd>{tool.configured?l('本机配置文件','Local configuration'):l('未发现配置文件','No local configuration')}</dd>
        <dt>{l('本机默认模型','Default model')}</dt><dd>{tool.model||l('未识别','Unknown')}</dd>
        {tool.version&&<><dt>{l('本机版本','Installed version')}</dt><dd>{tool.version}</dd></>}
      </dl>
      {!tool.capabilities.configure?<div className="setup-flow">
        <h2>{l('可用操作','Available actions')}</h2>
        <p>{tool.executable||l('由工具自身管理配置。未检测到 CLI 时请检查安装路径。','This tool manages its own settings. Check the install path if the CLI was not detected.')}</p>
        {tool.capabilities.usage&&<Link className="text-link" href={'/usage?source='+runnerName(tool.id)}>{l('查看用量','View usage')} →</Link>}
        {(tool.capabilities.run||tool.id==='workbuddy')&&<Link className="text-link" href={'/console?tab=match&tool='+runnerName(tool.id)}>{tool.id==='workbuddy'?l('连接桌面助理','Connect desktop assistant'):l('进入任务中心','Go to tasks')} →</Link>}
      </div>:<div className="setup-flow">
        <h2>{l('任务配置','Task configuration')}</h2>
        <div className="mode-choice">{[l('仅本次任务','This task only'),l('写入工具配置','Change tool settings')].map((name,i)=><button key={name} className={Number(permanent)===i?'current':''} onClick={()=>{setPermanent(!!i);setPreview(null);setAccount('local')}}>{Number(permanent)===i&&<Check/>}{name}</button>)}</div>
        <div className="model-grid">
          <label>{l('供应商','Provider')}<select value={activeProvider} onChange={e=>{const a=accounts.find(a=>(a.provider||tool.provider||(tool.id==='codex'?'OpenAI':l('本机默认','Local default')))===e.target.value);setAccount(a?.id??'local');setModel(a?.model||tool.model||'');setPreview(null)}}>
            {[...new Set([activeProvider,tool.provider||(tool.id==='codex'?'OpenAI':l('本机默认','Local default')),...(!permanent?accounts.map(a=>a.provider).filter(Boolean):[])])].map(p=><option key={p}>{p}</option>)}</select></label>
          <label>{l('模型','Model')}<input data-testid="profile-model" list="local-models" placeholder={tool.id==='opencode'?'provider/model':l('输入模型名','Model name')} value={model} onChange={e=>{setModel(e.target.value);setPreview(null)}}/><datalist id="local-models">{models.map(m=><option key={m} value={m!}/>)}</datalist></label>
        </div>
        <label>{l('账号','Account')}<select value={account} onChange={e=>{setAccount(e.target.value);setModel(accounts.find(a=>a.id===e.target.value)?.model||model);setPreview(null)}}>
          {!selected&&<option disabled value={account}>{l('账号不可用或保险库已锁定','Account unavailable or locked')}</option>}
          {accounts.filter(a=>a.source==='local'||!permanent).map(a=><option value={a.id} key={a.id}>{a.label||l('本机登录（未验证）','Local login (unverified)')}{a.source!=='local'?' · '+a.source:''}</option>)}</select></label>
        {account!=='local'&&selected&&<div className="center-section text-sm">
          <button className="text-link" disabled={busy} onClick={async()=>{
            if(!confirm(l('向此供应商请求可用模型列表？','Fetch available models from this provider?')+' '+selected.provider))return;
            setBusy(true);
            try{const response=await request<{models:string[]}>('/api/profiles/models',{account});
              setCatalogs(prev=>({...prev,[account]:response.models}));toast.success(String(response.models.length)+l(' 个模型',' models'));
            }catch(e){toast.error((e as Error).message)}finally{setBusy(false)}
          }}>{l('从供应商获取可用模型','Fetch available models')}</button>
          <span>{l('按需联网','On demand')}</span>
        </div>}
        <div className="info-line"><ShieldCheck/>{permanent?l('写入前预览，原文件备份在保险库。供应商绑定请通过保险库管理。','Preview first. Vault keeps backups and manages persistent provider bindings.'):l('只影响下一次任务，保留本机默认配置。','Only this task changes. Local defaults remain unchanged.')}</div>
        <div className="before-after">{tool.model||l('工具默认','Tool default')}　→　{model||'—'}</div>
        {permanent&&<Link className="text-link" href="/models?tab=vault">{data?.locked?l('先解锁保险库','Unlock Vault first'):l('管理持久供应商绑定','Manage provider bindings')} →</Link>}
        {preview&&<div className="confirmation" role="status"><strong>{l('确认修改本机文件','Review local file change')}</strong><p>{preview.file}</p><p>− {preview.before||'—'}<br/>+ {preview.after}</p></div>}
        {!permanent&&!tool.capabilities.run&&<p className="center-muted">{l('当前平台未检测到可用运行器，仍可保存方案或添加路径。','No compatible runner detected. Save a profile or set the executable path.')}</p>}
        <div className="form-actions"><button onClick={reset}>{l('重置','Reset')}</button>
          {permanent?<button disabled={!ready||busy||data?.locked||model===tool.model} className="center-button primary" onClick={()=>void perform(preview?'apply':'preview')}>{preview?l('确认写入','Confirm write'):l('预览修改','Preview settings')}</button>:
          <button className="center-button primary" disabled={!tool.capabilities.run||(!ready&&!(tool.id==='codex'&&account==='local'))||busy} onClick={()=>router.push('/console?'+new URLSearchParams({tab:'match',...intent,tool:runnerName(tool.id)}))}>{l('使用此配置创建任务','Create task with this profile')}<ArrowRight/></button>}
        </div>
        {!permanent&&<details><summary>{l('保存为配置方案','Save as a profile')}</summary><input value={label} onChange={e=>setLabel(e.target.value)} placeholder={l('方案别名','Profile name')}/><button className="center-button" disabled={!ready||busy} onClick={()=>void perform('save')}>{l('保存方案','Save profile')}</button></details>}
      </div>}
    </>}
    {tab===1&&<div className="setup-flow"><h2>{l('技能管理','Skill management')}</h2><Link className="text-link" href={'/skills?tool='+tool.id}>{l('查看安装矩阵','Installation matrix')} →</Link><Link className="text-link" href="/skills?tab=sync">{l('技能同步','Skill sync')} →</Link></div>}
    {tab===2&&<div className="setup-flow"><h2>{l('配置备份','Configuration backups')}</h2>
      {data?.locked&&<Link href="/models?tab=vault">{l('解锁保险库','Unlock Vault')} →</Link>}
      {data?.history.filter(item=>item.tool===tool.id).map(item=><div className="center-section" key={item.id}><div>{item.before||'—'} → {item.after}<p className="center-muted">{new Date(item.at).toLocaleString()}</p></div>
        <button className="center-button" disabled={busy} onClick={()=>{if(confirm(l('确认恢复此版本？','Restore this version?')+'\n'+item.path))void perform('restore',item.id)}}>{l('恢复','Restore')}</button></div>)}
      <h2>{l('最近任务','Recent tasks')}</h2>{home?.tasks.filter(t=>t.provider===runnerName(tool.id)).map(t=><Link key={t.id} href={taskLink(t)} className="text-link">{t.title} →</Link>)}
    </div>}
  </>;
}
