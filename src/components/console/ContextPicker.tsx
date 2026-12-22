'use client';

import {useState} from 'react';
import useSWR from 'swr';
import { Folder, FileText, ChevronRight, ChevronLeft } from 'lucide-react';
import {request,useText} from '@/components/center/common';

type Listing={total:number;items:{name:string;directory:boolean;relative:string}[]};
export type Summary={files:number;bytes:number;blocked:number;direct:boolean;batches:string[][]};
export function inspectTargets(cwd:string,target:string){
 return request<Summary>('/api/fv/context',{cwd,target});
}
export function ContextPicker({cwd,value,onChange}:{cwd:string;value:string;onChange:(s:string)=>void}){
 const [folder,open]=useState('');
 const [offset,move]=useState(0);
 const [query,filter]=useState('');
 const l=useText();
 const {data,error}=useSWR<Listing>(['context',cwd,folder,offset,query],()=>request('/api/fv/context',{cwd,folder,offset,query}),{shouldRetryOnError:false});
 const selected=new Set(value.split(',').map(s=>s.trim()).filter(Boolean));
 function enter(dir:string){open(dir);move(0);filter('')}
 function toggle(path:string){
   if(selected.has(path))selected.delete(path);else selected.add(path);
   onChange([...selected].join(', '));
 }
 return <div className="context-panel" data-testid="context-picker">
   <div className="center-section">
     <button className="text-link" disabled={!folder} onClick={()=>enter(folder.split('/').slice(0,-1).join('/'))}><ChevronLeft size={16}/>{folder||l('项目根目录','Project root')}</button>
     <input type="search" className="input-center" placeholder={l('查找当前目录','Filter folder')} value={query} onChange={e=>{filter(e.target.value);move(0)}}/>
   </div>
   {error&&<p role="alert">{error.message}</p>}
   <div className="context-files">{data?.items.map(f=><div className="flex gap-2 items-center min-w-0" key={f.relative}>
     <input aria-label={f.relative} disabled={f.relative.includes(',')} type="checkbox" checked={selected.has(f.relative)} onChange={()=>toggle(f.relative)}/>
     {f.directory?<Folder size={16}/>:<FileText size={16}/>}
     <button disabled={!f.directory&&f.relative.includes(',')} className="truncate text-left" onClick={()=>f.directory?enter(f.relative):toggle(f.relative)}>{f.name}</button>
     {f.directory&&<ChevronRight size={14}/>}
   </div>)}</div>
   <div className="center-section"><span>{selected.size} {l('项已选','selected')} · {data?.total??'—'} {l('项','entries')}</span>
   <button disabled={offset===0} onClick={()=>move(offset-80)}>{l('上一页','Back')}</button>
   <button disabled={!data||offset+80>=data.total} onClick={()=>move(offset+80)}>{l('下一页','Next')}</button>
   <button onClick={()=>onChange('')}>{l('清空选择','Clear')}</button></div>
 </div>
}
