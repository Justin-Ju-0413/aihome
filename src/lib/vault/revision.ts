import {lstatSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {TOOL_ADAPTERS} from './adapters';
import {codexAuthPath} from './adapters/codex';
import {vaultFilePath,isUnlocked,type ToolId} from './store';
import {HttpError} from '@/lib/api-response';

export function bindingRevision(tool:ToolId){
  const files=[TOOL_ADAPTERS[tool].configPath()];
  if(tool==='codex')files.push(codexAuthPath());
  const hash=createHash('sha256');
  for(const file of [...files,vaultFilePath()]){
    const info=lstatSync(file,{throwIfNoEntry:false});
    if(info&&(!info.isFile()||info.nlink!==1))throw new HttpError(409,'Unsupported config path');
    hash.update(JSON.stringify([file,info?.size??-1]));
    if(info)hash.update(readFileSync(file));
  }
  return {files,revision:hash.digest('hex')};
}

export function checkBinding(tool:ToolId,revision?:string){
 if(!isUnlocked())throw new HttpError(423,'Unlock Vault first');
 if(!revision||revision!==bindingRevision(tool).revision)throw new HttpError(409,'Review the latest configuration before confirming.');
}
