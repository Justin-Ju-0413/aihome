'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Home, Layers, Box, CreditCard, Sparkles, SquareCheck, Settings, Search, Sun, Moon, Menu, Monitor, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useOverview, useText, request } from '@/components/center/common';
import { catalog,taskLink } from '@/lib/center/catalog';
import useSWR from 'swr';

const sections = [
  ['home','/','总览','Overview',Home], ['tools','/tools','工具管理','Tools',Layers],
  ['models','/models','模型与账号','Models & accounts',Box], ['usage','/usage','用量与费用','Usage & costs',CreditCard],
  ['agents','/agents','助手与技能','Agents & skills',Sparkles], ['console','/console?tab=match','任务中心','Tasks',SquareCheck],
  ['settings','/settings','设置','Settings',Settings],
] as const;

// Sub-navigation is only shown inside the Agents & skills area; other merged pages
// carry their own in-page tabs. Entries are [key, href, zh, en].
const subnav = [
  ['agents','/agents','助手列表','Agents'],
  ['board','/agents?view=board','看板','Board'],
  ['skills','/skills','技能库','Skills'],
] as const;

// Destinations that no longer occupy the rail — still reachable from Ctrl+K.
const extras = [
  ['/agents?view=graph','关系图','Graph'],
  ['/skills?tab=sync','技能同步','Skill sync'],
  ['/models?tab=vault','供应商与密钥','Providers & keys'],
  ['/models?tab=workbench','平台与余额','Sites & balances'],
  ['/settings?tab=diagnostics','诊断','Diagnostics'],
  ['/onboarding','配置向导','Setup'],
  ['/marketplace','市场','Marketplace'],
] as const;

function Subnav({leaf}:{leaf:string}) {
  const params=useSearchParams();
  const l=useText();
  const view=params.get('view');
  const isActive=(key:string)=>{
    if(key==='agents')return leaf==='agents'&&view!=='board';
    if(key==='board')return leaf==='agents'&&view==='board';
    return leaf===key;
  };
  return <div className="subnav">{subnav.map(([key,href,z,e])=>{
    const current=isActive(key);
    return <Link key={key} href={href} data-testid={'nav-'+key} className={current?'text-primary current':''} aria-current={current?'page':undefined} prefetch={false}>{l(z,e)}</Link>;
  })}</div>;
}

function CommandMenu({dismiss}:{dismiss:()=>void}) {
  const l=useText(), router=useRouter();
  const dialog=useRef<HTMLDialogElement>(null);
  const [query,setQuery]=useState('');
  const [cursor,setCursor]=useState(0);
  const {data}=useOverview();
  const {data:assets} = useSWR<{items:{label:string;url:string}[]}>('/api/center/search', request);
  useEffect(()=>{const el=dialog.current;el?.showModal();return ()=>el?.close();},[]);
  const items=[
    ...sections.map(([,url,z,e])=>({label:l(z,e),url})),
    ...extras.map(([url,z,e])=>({label:l(z,e),url})),
    ...catalog.map(([id,label])=>{
      const state=data?.tools.find(item=>item.id===id);
      return {label:[label,state?.provider,state?.model].filter(Boolean).join(' · '),url:'/tools?tool='+id};
    }),
    ...(data?.tasks??[]).map(t=>({label:t.title,url:taskLink(t)})),
    ...(data?.projects??[]).map(p=>({label:p,url:'/console?tab=files&project='+encodeURIComponent(p)})),
    ...(assets?.items??[])
  ].filter((v,i,a)=>v.label.toLowerCase().includes(query.trim().toLowerCase()) && a.findIndex(x=>x.url===v.url&&x.label===v.label)===i).slice(0,40);
  const go=(url:string)=>{dismiss();router.push(url);};
  return <dialog ref={dialog} className="commands" onCancel={dismiss} onClick={e=>{if(e.target===dialog.current)dismiss()}}>
    <div><label><Search/><input autoFocus placeholder={l('搜索工具、模型或任务','Search tools, models or tasks')} value={query} onChange={e=>{setQuery(e.target.value);setCursor(0)}} onKeyDown={e=>{
      if(e.key==='Enter' && !e.nativeEvent.isComposing && items[cursor])go(items[cursor].url);
      if(['ArrowDown','ArrowUp'].includes(e.key)&&items.length) {
        e.preventDefault(); const n=(cursor+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
        setCursor(n);dialog.current?.querySelectorAll('li')[n]?.scrollIntoView({block:'nearest'});
      }
    }}/><button onClick={dismiss} aria-label={l('关闭','Close')}><X/></button></label>
    <ul>{items.map((v,i)=><li key={v.url+v.label}><button className={i===cursor?'chosen':''} onClick={()=>go(v.url)}>{v.label}</button></li>)}
    {!items.length&&<li>{l('没有匹配的结果','No results')}</li>}</ul></div></dialog>;
}

export function AppShell({children}:{children:ReactNode}) {
  const path=usePathname();
  const {lang,setLang}=useI18n();
  const l=useText();
  const [compact,setCompact]=useState(false);
  const [drawer,setDrawer]=useState(false);
  const [search,setSearch]=useState(false);
  const [theme,setTheme]=useState('system');
  const [themes,setThemes]=useState(false);
  const {data:health,error}=useSWR(path==='/widget'?null:'/api/health',request<{ok:boolean}>,{refreshInterval:60000});
  function choose(mode:string) {
    setThemes(false);setTheme(mode);
    document.documentElement.dataset.theme=mode;
    try {localStorage.setItem('aihome.theme.v1',mode)} catch {}
  }
  useEffect(()=>{
    queueMicrotask(()=>{
      try{setCompact(localStorage.getItem('aihome.compact')==='1');setTheme(document.documentElement.dataset.theme||'system')}catch{}
    });
    const key=(event:KeyboardEvent)=>{
      if ((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();setSearch(true)}
      if (event.key==='Escape'){setSearch(false);setThemes(false);setDrawer(false)}
    };
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  },[]);
  if(path==='/widget')return <main>{children}</main>;
  const leaf=path.split('/')[1]||'home';
  const active=leaf==='skills'?'agents':leaf;
  const showSubnav=leaf==='agents'||leaf==='skills';
  const changeMenu=()=>{
    if(matchMedia('(max-width: 840px)').matches)setDrawer(!drawer);
    else {setCompact(!compact);try{localStorage.setItem('aihome.compact',compact?'0':'1')}catch{}}
  };
  const navItem=([key,href,zh,en,Icon]:typeof sections[number])=><Link key={key} href={href} prefetch={false} data-testid={key==='agents'?'nav-library':key==='settings'?'nav-settings':'nav-'+key}
    className={active===key?'selected text-primary':''} aria-current={active===key?'page':undefined}
    onClick={()=>setDrawer(false)} title={l(zh,en)}><Icon/><span>{l(zh,en)}</span></Link>;
  return <div className={'center-shell'+(compact?' compact':'')+(drawer?' expanded':'')}>
    {drawer&&<button className="nav-shade" onClick={()=>setDrawer(false)} aria-label={l('关闭菜单','Close menu')}/>}
    <aside className="rail">
      <nav>
        <Link href="/" className="wordmark" onClick={()=>setDrawer(false)}><i/><span>AIHome</span></Link>
        {sections.slice(0,4).map(navItem)}<hr/>{sections.slice(4,6).map(navItem)}
        <div className="rail-foot">
          <div><i className={'lamp '+(health?.ok&&!error?'detected':'unknown')}/><span>{error?l('服务未连接','Disconnected'):health?l('本机服务正常','Local server online'):l('连接中','Connecting')}</span></div>
          {navItem(sections[6])}
        </div>
      </nav>
    </aside>
    <div className="center-work">
      <header className="toolbar">
        <button className="icon-key" onClick={changeMenu} aria-label={l('切换导航','Toggle navigation')}><Menu/></button>
        <button className="launch-search" onClick={()=>setSearch(true)}><Search/><span>{l('搜索工具、模型或任务','Search tools, models or tasks')}</span><kbd>Ctrl K</kbd></button>
        <div className="theme-picker">
          <button className="icon-key" title={l('更换主题','Theme')} data-testid="theme-switch" aria-expanded={themes} onClick={()=>setThemes(!themes)}>{theme==='dark'?<Moon/>:<Sun/>}</button>
          {themes&&<><button className="popup-back" tabIndex={-1} aria-label={l('关闭','Close')} onClick={()=>setThemes(false)}/><div className="theme-options">{([ ['system',Monitor,l('跟随系统','System')],['light',Sun,l('浅色','Light')],['dark',Moon,l('深色','Dark')] ] as const).map(([mode,I,label])=><button key={String(mode)} className={theme===mode?'chosen':''} onClick={()=>choose(String(mode))}><I/>{String(label)}</button>)}</div></>}
        </div>
        <div data-testid="lang-switch" className="lang"><button aria-pressed={lang==='zh'} onClick={()=>setLang('zh')}>中</button> / <button aria-pressed={lang==='en'} onClick={()=>setLang('en')}>EN</button></div>
      </header>
      {showSubnav&&<Suspense fallback={<div className="subnav"/>}><Subnav leaf={leaf}/></Suspense>}
      <main className="app-content">{children}</main>
    </div>
    {search&&<CommandMenu dismiss={()=>setSearch(false)}/>}
  </div>;
}
