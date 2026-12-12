import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createPreview, previewTargets, contextSummary } from '../preview';
import { applyChange, discardChanges, getChanges } from '../changes';
import { rollbackFile } from '../agent-snapshots';
import { resetDbForTests, stmts } from '../db';
import { createAgent } from '../agent-runner';
import { POST as apply } from '@/app/api/fv/runs/[id]/changes/[changeId]/apply/route';

let base: string;
let project: string;
let file: string;
let agentId: string;
let allowed: string[];
const id = 'review';
const source = '\ufeff# 草稿\r\n本地未提交\r\n';
const originalEnv = { ...process.env };

vi.mock('@/lib/workspace-config', () => ({
  getWorkspaceConfigSync: () => ({ paths: allowed }),
  getWorkspaceConfig: async () => ({ paths: allowed }),
}));

beforeEach(() => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(), 'review-test-')));
  project = path.join(base, '中文 project');
  allowed = [project];
  fs.mkdirSync(project);
  file = path.join(project, 'file.md');
  fs.writeFileSync(file, source);
  process.env.AIHOME_FV_DB = path.join(base, 'console.db');
  process.env.AIHOME_FV_LEGACY_DB = path.join(base, 'missing');
  process.env.AIHOME_READONLY = '0';
  resetDbForTests();
  agentId = createAgent({ name: 'preview', cwd: project, provider: 'codex' });
  stmts.saveRun({ agentId, runId: id, mode: 'preview', model: '' });
});

afterEach(() => {
  resetDbForTests();
  process.env = { ...originalEnv };
  fs.rmSync(base, { recursive: true, force: true });
});

function run(edit: (stage: string) => void, target = 'file.md') {
  const copy = createPreview(project, previewTargets(project, target));
  try {
    expect(copy.stage.startsWith(project)).toBe(false);
    edit(copy.stage);
    copy.finish(id, agentId, String(stmts.runs(id)[0]?.reply || ''));
    stmts.updateAgentStatus({ id: agentId, status: 'completed', finishedAt: new Date().toISOString(),
      currentStep: 1, progress: 100, tokenUsage: 0 });
  } finally { copy.clean(); }
  expect(fs.existsSync(copy.stage)).toBe(false);
  return getChanges(id).changes;
}

describe('isolated previews', () => {
  it('preflights a large selection in reviewable batches without copying ignored files',()=>{
    for(let i=0;i<20;i++)fs.writeFileSync(path.join(project,i+'.md'),'hello');
    fs.writeFileSync(path.join(project,'.env'),'ignored');
    const info=contextSummary(project,[project]);
    expect(info.files).toBe(21);
    expect(info.batches.map(batch=>batch.length)).toEqual([16,5]);
    expect(info.batches.flat()).not.toContain('.env');
  });

  it('keeps the original intact, applies exactly one change, discards the rest and restores exact bytes across restart', () => {
    const changes = run(dir => {
      expect(fs.readFileSync(path.join(dir, 'file.md'), 'utf8')).toBe(source);
      fs.writeFileSync(path.join(dir, 'file.md'), 'new\n');
      fs.writeFileSync(path.join(dir, 'added.txt'), 'new\n');
    });
    expect(changes).toMatchObject([{ kind: 'modified', state: 'pending' }, { kind: 'added', state: 'pending' }]);
    expect(fs.readFileSync(file, 'utf8')).toBe(source);
    resetDbForTests();
    const change = Number(changes[0].id);
    const { diffId } = applyChange(id, change);
    expect(fs.readFileSync(file, 'utf8')).toBe('new\n');
    expect(() => applyChange(id, change)).toThrow();
    expect(discardChanges(id).discarded).toBe(1);
    expect(() => applyChange(id, Number(changes[1].id))).toThrow();
    expect(fs.readdirSync(project)).toEqual(['file.md']);
    fs.writeFileSync(file, 'manual');
    expect(() => rollbackFile(diffId)).toThrow();
    expect(fs.readFileSync(file, 'utf8')).toBe('manual');
    fs.writeFileSync(file, 'new\n');
    rollbackFile(diffId);
    expect(fs.readFileSync(file, 'utf8')).toBe(source);
    expect(getChanges(id).changes).toMatchObject([{ state: 'restored' }, { state: 'discarded', patch: '' }]);
  });

  it('does not treat an invalid proposal as a successful empty preview', () => {
    expect(() => run(() => stmts.setReply(agentId, 'Failed to read the sample'))).toThrow('valid change proposal');
    expect(getChanges(id).changes).toEqual([]);
    expect(fs.readFileSync(file, 'utf8')).toBe(source);
  });

  it('protects new files, rejects repeat applies and refuses a workspace removed in settings', () => {
    const [original, added] = run(dir => {
      fs.writeFileSync(path.join(dir, 'file.md'), 'new');
      fs.writeFileSync(path.join(dir, 'extra.md'), 'extra');
    });
    fs.writeFileSync(file, 'manual');
    const other = path.join(project, 'extra.md');
    fs.writeFileSync(other, 'mine');
    for (const c of [original, added]) expect(() => applyChange(id, Number(c.id))).toThrow();
    expect(fs.readFileSync(file, 'utf8')).toBe('manual');
    expect(fs.readFileSync(other, 'utf8')).toBe('mine');
    allowed = [];
    expect(() => getChanges(id)).toThrow();
    expect(() => applyChange(id, Number(original.id))).toThrow();
  });

  it('never follows links or exposes ignored files and does not apply a deletion or rename', () => {
    const link = path.join(project, 'link');
    const external = path.join(base, 'external');
    fs.mkdirSync(external);
    fs.symlinkSync(external, link, process.platform === 'win32' ? 'junction' : 'dir');
    fs.writeFileSync(path.join(project, '.env.local'), 'private');
    fs.writeFileSync(path.join(project, 'binary'), Buffer.from([0, 34]));
    for (const input of ['link', '.env.local', '../external', '']) expect(() => previewTargets(project, input)).toThrow();
    const changes = run(dir => {
      expect(fs.readdirSync(dir)).toEqual(['file.md']);
      fs.renameSync(path.join(dir, 'file.md'), path.join(dir, 'renamed.md'));
    }, '.');
    expect(changes.map(c => c.kind)).toEqual(expect.arrayContaining(['deleted', 'renamed', 'unsupported']));
    for (const c of changes) expect(() => applyChange(id, Number(c.id))).toThrow();
    expect(fs.readFileSync(file, 'utf8')).toBe(source);
  });

  it('rejects a link introduced after generation and leaves its destination untouched', () => {
    const [change] = run(() => stmts.setReply(agentId, JSON.stringify({
      summary: 'add', files: [{ path: 'src/new.md', content: 'hi' }],
    })));
    const external = path.join(base, 'external');
    fs.mkdirSync(external);
    fs.symlinkSync(external, path.join(project, 'src'), process.platform === 'win32' ? 'junction' : 'dir');
    expect(() => applyChange(id, Number(change.id))).toThrow();
    expect(fs.readdirSync(external)).toEqual([]);
  });

  it('validates returned paths and applies a new file only after same-origin confirmation', async () => {
    expect(() => run(() => stmts.setReply(agentId, JSON.stringify({
      summary: 'bad', files: [{ path: '../outside.md', content: 'no' }],
    })))).toThrow();
    const [change] = run(() => stmts.setReply(agentId, JSON.stringify({
      summary: 'add', files: [{ path: 'src/new.md', content: 'hi' }],
    })));
    const params = Promise.resolve({ id, changeId: String(change.id) });
    const url = 'http://localhost/api/fv/runs/review/changes/' + change.id + '/apply';
    expect((await apply(new Request(url, { method: 'POST', headers: { origin: 'https://example.org' } }), { params })).status).toBe(403);
    process.env.AIHOME_READONLY = '1';
    expect((await apply(new Request(url, { method: 'POST' }), { params })).status).toBe(403);
    process.env.AIHOME_READONLY = '0';
    const result = await apply(new Request(url, { method: 'POST' }), { params });
    expect(result.status).toBe(200);
    const newFile = path.join(project, 'src/new.md');
    expect(fs.readFileSync(newFile, 'utf8')).toBe('hi');
    rollbackFile((await result.json()).diffId);
    expect(fs.existsSync(newFile)).toBe(false);
  });
});
