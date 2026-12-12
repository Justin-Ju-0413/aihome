import {randomUUID,createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {parse as parseToml} from 'smol-toml';
import {modify,applyEdits,parse} from 'jsonc-parser';
import { HttpError } from '@/lib/api-response';
import { isUnlocked,readVault,writeVault } from '@/lib/vault/store';
import { workbenchDbPath } from '@/lib/workbench/db';
import { getKeyRecord } from '@/lib/workbench/crud';
import { inspectConfig,nativeConfig,withLocalDb } from './tools';
import { preference,savePreference } from './state';
import type { ToolId } from './catalog';
import type { Account, Intent, ModelState, Profile } from './models';

const sources:Record<string,string> = {openai:'https://api.openai.com/v1',deepseek:'https://api.deepseek.com',openrouter:'https://openrouter.ai/api/v1'};
const modelTest=/^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,127}$/;
const fingerprint=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const conflict=():never=>{throw new HttpError(409,'Configuration changed. Check it again.','CONFIG_CHANGED')};
function unlocked(){
  if (!isUnlocked()) throw new HttpError(423,'Unlock Vault first.');
  const data=readVault();
  if(!data) throw new HttpError(423,'Unlock Vault first.');
  return data;
}
export function modelState():ModelState {
  const accounts:Account[]=[{id:'local',label:'',source:'local',provider:'',model:''}];
  const data=isUnlocked()?readVault():null;
  for(const p of data?.providers??[]) {
    let provider='custom';
    try{provider=new URL(p.baseUrl).hostname}catch{ /* Keep older invalid entries editable. */ }
    accounts.push({id:'vault:'+p.id,label:p.name,source:'vault',provider,model:p.model,checked:p.lastUsedAt});
  }
  try {
    withLocalDb(workbenchDbPath(), db=>{
      const rows=db.prepare('SELECT keys.id, label, provider, last_check_at, last_check_status, sites.name FROM keys JOIN sites ON sites.id=keys.site_id ORDER BY sites.name,keys.id').all();
      for(const row of rows)accounts.push({id:'workbench:'+row.id,label:row.name+' · '+row.label,source:'workbench',provider:String(row.provider),model:'',status:String(row.last_check_status),checked:String(row.last_check_at||'')});
    },undefined);
  } catch { /* Old Workbench installations can still be opened from their original tab. */ }
  return {accounts,locked:!data,profiles:preference<Profile[]>('profiles',[]),
    history:(data?.centerBackups??[]).map(b=>({id:b.id,tool:b.tool,path:b.path,before:b.before,after:b.after,at:b.at}))};
}
export function validateIntent({tool,model,account}:Intent) {
  if(!['codex','opencode','claude-code'].includes(tool) || typeof model!=='string'||!modelTest.test(model)||/^sk-/i.test(model))
    throw new HttpError(400,'Specify a valid model and tool.');
  if(tool==='claude-code' && account!=='local')throw new HttpError(400,'Claude Code accepts only local login for a task.');
  if(typeof account!=='string'||!modelState().accounts.some(a=>a.id===account)) throw new HttpError(409,'Account unavailable or locked.');
}
export function saveProfile(input:Intent & {label:string}) {
  validateIntent(input);
  const all=preference<Profile[]>('profiles',[]);
  if(typeof input.label!=='string'||!input.label.trim()||input.label.length>80||/sk-[a-z0-9]|bearer /i.test(input.label)) throw new HttpError(400,'Invalid profile name');
  const profile={id:randomUUID(),label:input.label.trim(),tool:input.tool,model:input.model,account:input.account,favorite:false};
  savePreference('profiles',[profile,...all]);
  return profile;
}
export function editProfile(id:string,action:'remove'|'star'){
  const current=preference<Profile[]>('profiles',[]);
  if(!current.some(p=>p.id===id))throw new HttpError(404,'Unknown profile');
  const next = action==='remove'?current.filter(p=>p.id!==id):current.map(p=>p.id===id?{...p,favorite:!p.favorite}:p);
  savePreference('profiles',next);
}

function credentials(ref:string){
  if(ref.startsWith('vault:')){
    const p=unlocked().providers.find(p=>'vault:'+p.id===ref);
    if(p)return {url:p.baseUrl,key:p.apiKey};
  }
  if(/^workbench:\d+$/.test(ref)){
    const row=getKeyRecord(Number(ref.split(':')[1]));
    if(row&&sources[row.provider])return {url:sources[row.provider],key:row.key};
  }
  throw new HttpError(409,'Unsupported or unavailable account');
}

// Construct the secret-bearing environment only in the runner, never in a
// returned launch object, URL, database row or command line.
export function taskCredentials(intent:Intent) {
  validateIntent(intent);
  const {url,key}=credentials(intent.account);
  const u=new URL(url);
  if (u.protocol!=='https:' || u.username||u.password||u.search||u.hash) throw new HttpError(400,'Use an HTTPS provider endpoint without credentials.');
  const endpoint=u.href.replace(/\/$/,'');
  const env: Record<string,string>={AIHOME_TASK_TOKEN:key};
  if(intent.tool==='codex'){
    return {env,model:intent.model,args:['-c','model_provider="aihome"','-c','model_providers.aihome.name="AIHome"','-c','model_providers.aihome.base_url='+JSON.stringify(endpoint),'-c','model_providers.aihome.env_key="AIHOME_TASK_TOKEN"','-c','model_providers.aihome.wire_api="responses"']};
  }
  if(intent.tool==='opencode'){
    const id=intent.model.replace(/^[^/]+\//,'');
    env.OPENCODE_CONFIG_CONTENT=JSON.stringify({provider:{aihome:{npm:'@ai-sdk/openai-compatible',options:{apiKey:'{env:AIHOME_TASK_TOKEN}',baseURL:endpoint},models:{[id]:{name:id}}}}});
    return {env,model:'aihome/'+id,args:[]};
  }
  throw new HttpError(400,'This tool does not support temporary accounts.');
}

function readConfig(file:string) {
  const info=fs.lstatSync(file,{throwIfNoEntry:false});
  if(!info)return null;
  if(!info.isFile()||info.nlink!==1||info.size>1024*1024)conflict();
  return fs.readFileSync(file,'utf8');
}
function replace(file:string,before:string|null,after:string|null) {
  if(readConfig(file)!==before)conflict();
  if(after===null){fs.unlinkSync(file);return;}
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const tmp=file+'.'+randomUUID()+'.tmp';
  try{
    fs.writeFileSync(tmp,after,{flag:'wx',mode:0o600,flush:true});
    if(readConfig(file)!==before)conflict();
    if(before===null)fs.linkSync(tmp,file);else fs.renameSync(tmp,file);
  }finally{fs.rmSync(tmp,{force:true});}
}
function prepare(intent:Intent){
  validateIntent(intent);
  const tool=intent.tool as ToolId;
  if(intent.account!=='local')throw new HttpError(400,'For persistent credentials use the Vault binding panel.');
  const file=nativeConfig(tool)!;
  const original=readConfig(file);
  const meta=inspectConfig(tool,file);
  if(meta.invalid)conflict();
  let next:string;
  if(tool==='codex'){
    const raw=original??'';
    const split=raw.search(/^\s*\[/m);
    const header=split<0?raw:raw.slice(0,split);
    const line='model = '+JSON.stringify(intent.model);
    const re=/^[ \t]*model\s*=\s*("[^"\r\n]*"|'[^'\r\n]*')/m;
    next=re.test(header)?header.replace(re,line)+raw.slice(header.length):line+'\n'+raw;
    try{if(parseToml(next).model!==intent.model)conflict()}catch{conflict()}
  } else {
    const raw=original??'{}';
    if(tool==='claude-code' && parse(raw)?.env?.ANTHROPIC_MODEL!==undefined)
      throw new HttpError(409,'The active environment overrides this model. Manage the binding in Vault.');
    const key=['model'];
    next=applyEdits(raw,modify(raw,key,intent.model,{formattingOptions:{insertSpaces:true,tabSize:2}}));
  }
  return {file,original,next,before:meta.model??'',after:intent.model,revision:fingerprint([tool,file,original,next])};
}
export function previewProfile(intent:Intent){
  const {file,before,after,revision}=prepare(intent);
  return {file,before,after,revision};
}
export function applyProfile(intent:Intent,revision:string) {
  const data=unlocked();
  const {file,original,next,before,after,revision:expected}=prepare(intent);
  if(!revision||expected!==revision||original===next)conflict();
  const item={id:randomUUID(),tool:intent.tool,path:file,before,after,at:Date.now(),original,afterHash:fingerprint(next)};
  data.centerBackups=[item,...(data.centerBackups??[])].slice(0,30);
  writeVault(data);
  try{replace(file,original,next)}catch(err){data.centerBackups.shift();writeVault(data);throw err;}
  return {id:item.id};
}
export function restoreProfile(id:string) {
  const data=unlocked();
  const entry=data.centerBackups?.find(b=>b.id===id);
  if(!entry)throw new HttpError(404,'Unknown backup');
  if(nativeConfig(entry.tool as ToolId)!==entry.path)conflict();
  const current=readConfig(entry.path);
  if(fingerprint(current)!==entry.afterHash)conflict();
  replace(entry.path,current,entry.original);
  data.centerBackups=data.centerBackups?.filter(b=>b.id!==id);
  writeVault(data);
}

// Only a deliberate account action can fetch a catalog. Never forward a key
// to redirects or to a user-supplied arbitrary endpoint.
export async function loadModelCatalog(account:string){
  const {url,key}=credentials(account);
  const base=url.replace(/\/$/,'');
  if(!Object.values(sources).includes(base))throw new HttpError(400,'Use manual entry for this provider.');
  const response=await fetch(base+'/models',{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(8000),cache:'no-store'});
  if(!response.ok)throw new HttpError(400,'Model catalog not available ('+response.status+').');
  const json=await response.json();
  if(!Array.isArray(json?.data))throw new HttpError(400,'Unsupported provider response.');
  return [...new Set<string>(json.data.map((item:{id?:string})=>item?.id).filter((value:unknown)=>typeof value==='string'&&modelTest.test(value)&&!/^sk-/i.test(value)))].sort().slice(0,500);
}
