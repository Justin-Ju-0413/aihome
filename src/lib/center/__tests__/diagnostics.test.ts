import {it,expect} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {diagnostics,snapshot} from '../diagnostics';
it('restores workspace settings by revision and refuses stale restores',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'center-diag-'));
 const env={...process.env};
 try{
  process.env.AIHOME_CONFIG_DIR=root;
  const file=path.join(root,'config.json');
  const write=(name:string)=>fs.writeFileSync(file,JSON.stringify({name,paths:[root],groups:[{id:'default',color:'#556677',name:'local'}]}));
  write('One');
  const before=diagnostics();
  const {id}=snapshot(before.revision!);
  write('Two');
  expect(()=>snapshot(before.revision!,id)).toThrow();
  expect(JSON.parse(fs.readFileSync(file,'utf8')).name).toBe('Two');
  snapshot(diagnostics().revision!,id);
  const after=diagnostics();
  expect(after.backups[0].name).toBe('Two');
  expect(JSON.parse(fs.readFileSync(file,'utf8')).name).toBe('One');
 }finally{process.env=env;fs.rmSync(root,{recursive:true,force:true,maxRetries:3})}
});
