'use client';
import Link from 'next/link';
import { ArrowUpRight, ChevronRight, FileText, KeyRound, Files, Check, AlertTriangle, FolderPlus } from 'lucide-react';
import { CheckTools, ToolIcon, Status, useOverview, useText, useFavorites } from '@/components/center/common';
import { taskLink, type RecentTask } from '@/lib/center/catalog';

function Trend({values}:{values:number[]}) {
  const max=Math.max(...values,1);
  const ceiling=Math.ceil(max / 4 / 10**Math.max(0,Math.floor(Math.log10(max))-1))*4*10**Math.max(0,Math.floor(Math.log10(max))-1);
  const points=values.map((v,i)=>(48+354*i/Math.max(1,values.length-1))+','+(146-v*136/ceiling)).join(' ');
  const fmt=new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1});
  return <svg viewBox="0 0 408 177" role="img" aria-label="Tokens" className="usage-chart">
    <defs><linearGradient id="inkfill" x2="0" y2="1"><stop stopColor="var(--brand)" stopOpacity=".17"/><stop offset="1" stopColor="var(--brand)" stopOpacity=".02"/></linearGradient></defs>
    {[0,1,2,3,4].map(i=><g key={i}><line x1="48" x2="402" y1={146-i*34} y2={146-i*34} stroke="var(--hair)"/><text x="38" y={151-i*34} fill="var(--dim)" textAnchor="end">{fmt.format(i*ceiling/4)}</text></g>)}
    {values.length>1&&<><polygon points={points+' 402,146 48,146'} fill="url(#inkfill)"/><polyline fill="none" points={points} stroke="var(--brand)" strokeLinejoin="round" strokeWidth="2.5"/><circle cx="402" cy={146-values.at(-1)!*136/ceiling} r="3.6" fill="var(--brand)"/></>}
    {[0,1,2,3].map(i=><text key={i} fill="var(--dim)" x={48+i*109} y="173" textAnchor="middle">{String(Math.round(i*(values.length-1)/4)).padStart(2,'0')}:00</text>)}
  </svg>;
}

function TaskRow({task,now}:{task:RecentTask;now:number}) {
  const l=useText();
  const labels:Record<string,string>={completed:l('已完成','Completed'),error:l('失败','Failed'),running:l('运行中','Running'),stopped:l('已停止','Stopped'),unconfirmed:l('待核对','Check result')};
  const min=Math.max(0,Math.floor((now-task.created)/60000));
  return <Link href={taskLink(task)} prefetch={false} className="task-line">
    <span><FileText/><b>{task.title||task.provider}</b></span>
    <span className="center-muted">{task.project||task.provider}</span>
    <span>{task.pending?<b className="pending-label">{l('待审阅','Review')}</b>:<>{task.status==='completed'?<Check color="var(--good)"/>:<i className={'lamp '+task.status}/>}{labels[task.status]??task.status}</>}</span>
    <time>{min<1?l('刚刚','Now'):min<60?min+l(' 分钟前',' min ago'):min<1440?Math.floor(min/60)+l(' 小时前',' h ago'):new Date(task.created).toLocaleDateString()}</time>
  </Link>;
}
export default function Home() {
  const {data,error,mutate}=useOverview();
  const {stars}=useFavorites();
  const l=useText();
  const tools=[...(data?.tools??[])].sort((a,b)=>Number(stars.includes(b.id))-Number(stars.includes(a.id))||Number(b.detected)-Number(a.detected)).slice(0,5);
  const usage=data?.usage;
  const pending=data?.tasks.filter(t=>t.pending)??[];
  const problems=data?.tools.filter(t=>['needsConfig','authorization','invalid'].includes(t.status))??[];
  return <div className="center-page" data-testid="overview">
    <div className="page-line"><h1>{l('总览','Overview')}</h1>
      {data&&<small>{l('刚刚检查','Just checked')}</small>}
      <CheckTools onData={result=>{void mutate(data?{...data,...result}:undefined,{revalidate:!data});}}/>
    </div>
    {error&&<button onClick={()=>void mutate()}>{l('载入失败，点击重试','Load failed. Retry')}</button>}
    <div className="overview-columns">
      <section className="overview-tools">
        <div className="center-section"><h2>{l('常用工具','Favorite tools')}</h2><Link href="/tools" className="text-link">{l('管理工具','Manage tools')} <ArrowUpRight/></Link></div>
        <div className="center-row colhead"><span>{l('工具','Tool')}</span><span>{l('当前模型','Current model')}</span><span>{l('状态','Status')}</span></div>
        {!data&&!error&&<p className="empty-note">{l('正在读取本机状态…','Reading local status…')}</p>}
        {tools.map(tool=><Link prefetch={false} href={'/tools?tool='+tool.id} key={tool.id} className="center-row">
          <span className="tool-ident"><ToolIcon id={tool.id}/><span><b>{tool.label}</b><small>{tool.provider || (tool.id==='workbuddy'?l('桌面助理','Desktop assistant'):tool.configured?l('本地配置','Local configuration'):tool.executable?'CLI':l('本机','Local'))}</small></span></span>
          <span title={tool.model||''}>{tool.model || (tool.id==='workbuddy'?l('由客户端管理','Managed by client'):tool.configured?l('模型未指定','Unspecified'):l('未识别','Unknown'))}</span><Status tool={tool}/><ChevronRight size={18}/>
        </Link>)}
      </section>
      <aside className="overview-extra">
        <Link className="center-section" href="/usage" prefetch={false}><h2>{l('今日用量','Today')}</h2><ChevronRight/></Link>
        <div className="token-num"><b>{usage?usage.total.toLocaleString():'—'}</b>Tokens</div>
        <div className="center-muted">{l('预估费用','Estimated cost')} {usage?'$'+usage.cost.toFixed(2):'—'} {usage?.unknown?l(' · 部分未计价',' · Partial'):null}</div>
        {usage?.total?<Trend values={usage.series}/>:<p className="empty-note">{usage?.stale?l('正在同步本地用量','Updating local usage'):l('今天还没有用量记录','No usage recorded today')}</p>}
        <h2 className="todo">{l('待处理','Needs attention')}</h2>
        {data&&!data.configured&&<Link href="/onboarding" data-testid="setup-project" className="todo-line"><FolderPlus/>{l('添加项目目录','Add a project')}<ChevronRight/></Link>}
        {problems.slice(0,3).map(t=><Link href={'/tools?tool='+t.id} key={t.id} className="todo-line"><KeyRound color="var(--amber)"/>{t.label} {t.status==='authorization'?l('待授权','Authorize'):t.status==='invalid'?l('配置异常','Invalid config'):l('待配置','Set up')}<ChevronRight/></Link>)}
        {!!usage?.budget.level&&<Link href="/usage" className="todo-line"><AlertTriangle color="var(--amber)"/>{l('月预算已达','Budget reached')} {usage.budget.level}%<ChevronRight/></Link>}
        {pending.map(t=><Link key={t.id} className="todo-line" href={taskLink(t)} title={t.title}><Files color="var(--brand)"/>{t.pending}{l(' 个文件待审阅',' files to review')}<ChevronRight/></Link>)}
        {data?.issues.map(code=><Link className="todo-line" key={code} href="/settings?tab=diagnostics"><AlertTriangle/>{code} · {l('数据不可用','Unavailable')}<ChevronRight/></Link>)}
        {data?.configured&&!usage?.budget.level&&!problems.length&&!pending.length&&!data.issues.length&&<p className="empty-note">{l('暂无待办','All caught up')}</p>}
      </aside>
    </div>
    <section className="overview-tasks"><div className="center-section"><h2>{l('最近任务','Recent tasks')}</h2>
      <Link className="text-link" href="/console?tab=match" prefetch={false}>{l('全部任务','All tasks')} <ArrowUpRight/></Link></div>
      {data?.tasks.slice(0,5).map(task=><TaskRow key={task.id} task={task} now={data.checked}/>)}
      {data&&!data.tasks.length&&<Link className="text-link" href={data.configured?'/console?tab=match':'/onboarding'}>{l('创建第一项任务','Start your first task')} <ArrowUpRight/></Link>}
    </section>
  </div>;
}
