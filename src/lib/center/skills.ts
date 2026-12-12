import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { getWorkspaceConfig,workspaceConfigExists } from '../workspace-config';
import { scanDirectories } from '../scanner';
import { dirSha256,scanSkills } from '../sync/checksum';
import { commonDir,metadataFile } from '../sync/paths';
import { getEndpoints } from '../sync/config';
import { getSkillsDir } from '../registry/sync-engine';
import { BUILTIN_ADAPTERS, isManagedLink } from '../registry/adapters';

export type SkillLocation={ name:string;scope:'global'|'project'|'registry'|'common';origin:string;path:string;modified:number;digest:string;linked:boolean;agentId?:string };
export type Matrix={platforms:string[];items:SkillLocation[]};

export async function inventory():Promise<Matrix>{
  const locations:SkillLocation[]=[];
  const roots=new Map<string,{name:string;scope:SkillLocation['scope']}>();
  for(const [name,dir] of Object.entries(await getEndpoints()))roots.set(dir,{name:name==='claude'?'claude-code':name,scope:'global'});
  for(const a of BUILTIN_ADAPTERS){
    if(!roots.has(a.skillDir))roots.set(a.skillDir,{name:a.name,scope:'global'});
  }
  roots.set(getSkillsDir(),{name:'registry',scope:'registry'});
  roots.set(commonDir(),{name:'common',scope:'common'});
  async function add(dir:string, origin:string,scope:SkillLocation['scope'], agentId?:string) {
    try {
      const name=path.basename(dir);
      const link=(await fs.lstat(dir)).isSymbolicLink();
      if(link&&!isManagedLink(dir,path.join(getSkillsDir(),name)))return;
      const meta=await fs.lstat(path.join(dir,'SKILL.md'));
      if(!meta.isFile())return;
      locations.push({name,scope,origin,path:dir,modified:meta.mtimeMs,digest:await dirSha256(dir),linked:link,agentId});
    }catch{ /* inaccessible entries are not installable */ }
  }
  for(const [root,{name,scope}] of roots) {
    const entries=await fs.readdir(root,{withFileTypes:true}).catch(()=>[]);
    for(const item of entries){
      if(item.name.startsWith('.')||(!item.isDirectory()&&!item.isSymbolicLink()))continue;
      await add(path.join(root,item.name),name,scope);
    }
  }
  if(await workspaceConfigExists()){
    const config=await getWorkspaceConfig();
    const scan=await scanDirectories(config.paths);
    for(const root of config.paths){
      const base=await fs.realpath(root).catch(()=>null);
      if(!base)continue;
      // The general scanner intentionally omits dot folders. Only include
      // known project skill locations here and reject linked parents.
      for(const folder of ['.agents','.claude','.codex','.opencode','.workbuddy','.hermes','.cursor']){
        const parent=path.join(base,folder);
        const skillRoot=path.join(parent,'skills');
        if(!(await fs.lstat(parent).catch(()=>null))?.isDirectory()||
           !(await fs.lstat(skillRoot).catch(()=>null))?.isDirectory())continue;
        for(const item of await fs.readdir(skillRoot,{withFileTypes:true}).catch(()=>[])){
          if(item.isDirectory()&&!item.name.startsWith('.'))await add(path.join(skillRoot,item.name),path.basename(root)+' / '+folder,'project');
        }
      }
    }
    for(const a of scan.agents.filter(a=>a.type==='skill')) await add(a.dirPath,path.basename(config.paths.find(p=>a.dirPath.startsWith(p))||a.dirPath),'project',a.id);
  }
  const platforms=[...new Set([...roots.values()].filter(r=>r.scope==='global').map(p=>p.name))];
  return {platforms,items:locations.sort((a,b)=>a.name.localeCompare(b.name))};
}

export async function syncRevision(){
  const endpoints=await getEndpoints();
  const snapshot=await Promise.all(Object.entries({...endpoints,'@common':commonDir()}).sort().map(async ([k,dir])=>[k,dir,await scanSkills(dir)]));
  const metadata=await fs.readFile(metadataFile(),'utf8').catch(()=>'');
  return createHash('sha256').update(JSON.stringify([snapshot,metadata])).digest('hex');
}
