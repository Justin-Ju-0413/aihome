import fs from 'node:fs';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { fvDbPath } from '@/lib/fv/paths';
import { workbenchDbPath } from '@/lib/workbench/db';
import { usageCachePath } from '@/lib/usage/paths';
import { configDir } from '@/lib/sync/paths';
import { getRegistryDir } from '@/lib/registry/registry';
import { vaultFilePath, isUnlocked } from '@/lib/vault/store';
import { validateWorkspaceConfig } from '@/lib/workspace-config';
import { HttpError } from '@/lib/api-response';
import { preference,savePreference } from './state';
import type { WorkspaceConfig } from '@/lib/types';
import pkg from '../../../package.json';

const file = ()=>path.join(process.env.AIHOME_CONFIG_DIR??path.join(process.cwd(),'.aihome'),'config.json');
type Backup={id:string;at:number;data:WorkspaceConfig};
const backups=()=>preference<Backup[]>('workspaces',[]);
const fail=():never=>{throw new HttpError(409,'Workspace changed or cannot be verified. Reload settings.');};
function saved(){
 const source=file();
 const stat=fs.lstatSync(source,{throwIfNoEntry:false});
 if(!stat)return null;
 if(!stat.isFile()||stat.nlink!==1||stat.size>1024*1024)return fail();
 const raw=fs.readFileSync(source,'utf8');
 const data=JSON.parse(raw) as WorkspaceConfig;
 if(!validateWorkspaceConfig(data))return fail();
 const hash=createHash('sha256').update(raw).digest('hex');
 return {hash,data};
}
export function diagnostics(){
 const storage=Object.entries({workspace:file(),console:fvDbPath(),usage:usageCachePath(),workbench:workbenchDbPath(),
   vault:vaultFilePath(),registry:path.join(getRegistryDir(),'registry.db'),center:path.join(configDir(),'personal-center.db')})
 .map(([name,value])=>{
   try{const info=fs.lstatSync(value,{throwIfNoEntry:false});return {name,file:path.basename(value),bytes:info?.size??0,
    status:!info?'missing':info.isFile()?'ready':'unavailable',modified:info?.mtimeMs??0}}
   catch{return {name,file:path.basename(value),bytes:0,status:'unavailable',modified:0}}
 });
 let current;
 try{current=saved()}catch{current=null}
 return {version:pkg.version,node:process.versions.node,platform:process.platform,locked:!isUnlocked(),
   readonly:process.env.AIHOME_READONLY==='1'||!!current?.data.readonly,storage,
   revision:current?.hash??null,backups:backups().map(b=>({id:b.id,at:b.at,name:b.data.name,paths:b.data.paths}))};
}
export function snapshot(revision:string,id?:string) {
 const current=saved();
 if(!current||!revision||revision!==current.hash||current.data.readonly) return fail();
 const history=backups();
 const existing=id?history.find(s=>s.id===id):null;
 if(id&&(!existing||!validateWorkspaceConfig(existing.data)))return fail();
 const entry={id:randomUUID(),at:Date.now(),data:current.data};
 savePreference('workspaces',[entry,...history].slice(0,10));
 if(existing){
   const temp=file()+'.'+randomUUID()+'.tmp';
   try{
     fs.writeFileSync(temp,JSON.stringify(existing.data,null,2),{flag:'wx',mode:0o600,flush:true});
     if(saved()?.hash!==revision)return fail();
     fs.renameSync(temp,file());
   }finally{fs.rmSync(temp,{force:true});}
 }
 return {id:entry.id};
}
