import { afterEach,beforeEach,describe,it,expect,vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {unlock,lock,readVault,writeVault} from '@/lib/vault/store';
import {loadModelCatalog,applyProfile,previewProfile,restoreProfile,saveProfile,modelState,taskCredentials} from '../profiles';

const original={...process.env};
let root:string;
let file:string;
const intent={tool:'codex',account:'local',model:'selected'};
beforeEach(()=>{
  root=fs.mkdtempSync(path.join(os.tmpdir(),'center-profile-'));
  file=path.join(root,'test.toml');
  process.env.AIHOME_CONFIG_DIR=root;
  process.env.AIHOME_WORKBENCH_DB=path.join(root,'unused.db');
  process.env.AIHOME_VAULT_FILE=path.join(root,'vault.enc');
  process.env.AIHOME_VAULT_CODEX_CONFIG=file;
  process.env.AIHOME_VAULT_OPENCODE_CONFIG=path.join(root,'opencode.jsonc');
  lock();
});
afterEach(()=>{lock();process.env={...original};fs.rmSync(root,{recursive:true,force:true,maxRetries:3});});
describe('profiles',()=>{
  it('keeps comments, rejects stale previews, encrypts backups and restores exact bytes',()=>{
    const old='# config\nmodel = "old" # keep\n[project]\nmodel = "inner"\n';
    fs.writeFileSync(file,old);
    const preview=previewProfile(intent);
    expect(fs.readFileSync(file,'utf8')).toBe(old);
    expect(()=>applyProfile(intent,preview.revision)).toThrow();
    unlock('sample-password');
    fs.appendFileSync(file,'# changed');
    expect(()=>applyProfile(intent,preview.revision)).toThrow();
    fs.writeFileSync(file,old);
    const {id}=applyProfile(intent,preview.revision);
    const written=fs.readFileSync(file,'utf8');
    expect(written).toBe(old.replace('"old"','"selected"'));
    expect(JSON.stringify(modelState())).not.toContain('# keep');
    expect(fs.readFileSync(process.env.AIHOME_VAULT_FILE!,'utf8')).not.toContain('# config');
    fs.appendFileSync(file,'# edited'); expect(()=>restoreProfile(id)).toThrow();
    fs.writeFileSync(file,written);restoreProfile(id);expect(fs.readFileSync(file,'utf8')).toBe(old);
  });
  it('keeps native Claude model preferences separate from Vault environment bindings',()=>{
    unlock('sample-password');
    const f=path.join(root,'claude.json');
    process.env.AIHOME_VAULT_CLAUDE_CODE_CONFIG=f;
    const choice={...intent,tool:'claude-code'};
    applyProfile(choice,previewProfile(choice).revision);
    expect(JSON.parse(fs.readFileSync(f,'utf8'))).toEqual({model:'selected'});
    fs.writeFileSync(f,JSON.stringify({env:{ANTHROPIC_MODEL:'bound'}}));
    expect(()=>previewProfile(choice)).toThrow(/Vault/);
    expect(()=>saveProfile({...choice,label:'bad',account:'vault:fake'})).toThrow(/local login/);
  });
  it('preserves unknown fields and JSONC comments',()=>{
    unlock('sample-password');
    const f=process.env.AIHOME_VAULT_OPENCODE_CONFIG!;
    fs.writeFileSync(f,'{ // a note\n "other": true, "model":"old" }');
    const profile={...intent,tool:'opencode',model:'example/test'};
    applyProfile(profile,previewProfile(profile).revision);
    expect(fs.readFileSync(f,'utf8')).toContain('// a note');
    expect(fs.readFileSync(f,'utf8')).toContain('"other": true');
  });
  it('only queries the selected known provider on demand and drops response metadata',async()=>{
    unlock('sample-password');
    const data=readVault()!;
    data.providers.push({id:'modeltest',name:'Demo',baseUrl:'https://api.openai.com/v1',apiKey:'fixture-only-key',model:'test',createdAt:''});
    writeVault(data);
    const mock=vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json({data:[{id:'sample',owner:'private'},{id:'sample'}]}));
    try {
      modelState();expect(mock).not.toHaveBeenCalled();
      expect(await loadModelCatalog('vault:modeltest')).toEqual(['sample']);
      expect(mock).toHaveBeenCalledOnce();
    }finally{mock.mockRestore()}
  });
  it('references a credential without copying it into profiles, UI or argv',()=>{
    unlock('sample-password');
    const secret='sample-only-credential';
    const data=readVault()!;
    data.providers.push({id:'fixture',name:'Test',baseUrl:'https://example.com',model:'testing',apiKey:secret,createdAt:''});
    writeVault(data);
    const input={...intent,label:'test',account:'vault:fixture'};
    saveProfile(input);
    const conf=taskCredentials(input);
    expect(conf.env.AIHOME_TASK_TOKEN).toBe(secret);
    expect(JSON.stringify([conf.args,modelState()])).not.toContain(secret);
    expect(fs.existsSync(file)).toBe(false);
    lock();
    expect(()=>taskCredentials(input)).toThrow();
  });
});
