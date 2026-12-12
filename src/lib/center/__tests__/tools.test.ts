import { describe, it, expect, afterEach } from 'vitest';
import * as fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { executableFor, inspectConfig } from '../tools';

const root=fs.mkdtempSync(path.join(os.tmpdir(),'aihome-discover-'));
afterEach(()=>{for(const name of fs.readdirSync(root))fs.unlinkSync(path.join(root,name))});
describe('tool metadata',()=>{
  it('reads only a model and provider, never account material',()=>{
    const config=path.join(root,'config.toml');
    fs.writeFileSync(config,'model="example"\nmodel_provider="primary"\nprivate_data="do-not-return"');
    expect(inspectConfig('codex',config)).toEqual({model:'example',provider:'primary',invalid:false});
    fs.writeFileSync(config,'model = [');
    expect(inspectConfig('codex',config).invalid).toBe(true);
  });
  it('recognizes OpenCode JSONC and respects an invalid custom executable',()=>{
    const config=path.join(root,'opencode.jsonc');
    fs.writeFileSync(config,'{ /* managed */ "model":"sample/model", }');
    expect(inspectConfig('opencode',config).provider).toBe('sample');
    expect(executableFor('node',path.join(root,'none'))).toBe(null);
    expect(executableFor('node',process.execPath)).toBe(process.execPath);
  });
});
