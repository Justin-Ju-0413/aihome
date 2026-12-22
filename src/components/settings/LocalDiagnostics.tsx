'use client';
import { useState } from 'react';
import useSWR, { mutate } from 'swr';
import { toast } from 'sonner';
import { ShieldCheck } from 'lucide-react';
import { request, useText } from '@/components/center/common';
import type { diagnostics } from '@/lib/center/diagnostics';
export function LocalDiagnostics(){
 const {data,error,mutate:refresh}=useSWR<ReturnType<typeof diagnostics>>('/api/center/diagnostics',request);
 const [busy,set]=useState(false);
 const l=useText();
 if(error)return <button onClick={()=>void refresh()}>{l('重试本机检查','Retry local check')}</button>;
 if(!data)return <p>{l('正在读取存储状态…','Checking storage…')}</p>;
 const names:Record<string,string>={workspace:l('工作区','Workspace'),console:l('任务','Tasks'),usage:l('用量','Usage'),workbench:l('工作台','Workbench'),vault:l('保险库','Vault'),registry:l('注册表','Registry'),center:l('偏好','Preferences')};
 async function change(id?:string){
  if(!data)return;
  const entry=data.backups.find(b=>b.id===id);
  if(entry&&!confirm(l('恢复工作区配置？将先备份当前版本。','Restore workspace settings after saving a new backup?')+'\n'+entry.name+'\n'+entry.paths.join('\n')))return;
  set(true);
  try {
    await request('/api/center/diagnostics',{action:id?'restore':'backup',id,revision:data.revision});
    await refresh();await mutate('/api/overview');
    toast.success(l('配置已保存','Settings saved'));
    if(id)location.reload();
  }catch(e){toast.error((e as Error).message)}finally{set(false)}
 }
 return <section className="setup-flow text-sm" data-testid="local-diagnostics">
    <div className="center-section"><h2>{l('本地数据与备份','Storage & backups')}</h2><button className="text-link" onClick={()=>void refresh()}>{l('刷新','Refresh')}</button></div>
    <div className="info-line"><ShieldCheck/> AIHome {data.version} · {data.platform} · Node {data.node} · {data.locked?l('保险库已锁定','Vault locked'):l('保险库已解锁','Vault unlocked')}</div>
    <div className="scroll-table"><table><thead><tr><th>{l('模块','Service')}</th><th>{l('文件','File')}</th><th>{l('大小','Size')}</th><th>{l('最近变更','Modified')}</th></tr></thead>
    <tbody>{data.storage.map(s=><tr key={s.name}><td>{names[s.name]}</td><td>{s.file}</td>
      <td>{s.status==='ready'?(s.bytes/1024).toFixed(1)+' KB':s.status==='missing'?l('尚未创建','Not created'):l('无法访问','Unavailable')}</td>
      <td>{s.modified?new Date(s.modified).toLocaleString():'—'}</td></tr>)}</tbody></table></div>
    <p className="center-muted">{l('保留最近 10 份工作区配置。备份不包含项目内容、工具密钥或任务记录。','Keeps 10 workspace settings snapshots. Project files, keys and task logs are excluded.')}</p>
    <div><button className="center-button" disabled={busy||data.readonly||!data.revision} onClick={()=>void change()}>{l('备份工作区配置','Back up workspace settings')}</button></div>
    {data.backups.map(b=><div className="center-section" key={b.id}><span>{b.name} · {new Date(b.at).toLocaleString()}</span>
      <button className="text-link" disabled={busy||data.readonly||!data.revision} onClick={()=>void change(b.id)}>{l('查看并恢复','Review and restore')}</button></div>)}
 </section>
}
