import * as fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createTwoFilesPatch } from 'diff';
import { HttpError } from '@/lib/api-response';
import { isPathWithinWorkspace } from '@/lib/path-security';
import { excludedPath, readText, selectedContext, textLimit } from './project-text';
import { digest, serialized } from './verified-file';
import { getDb, stmts } from './db';
import { getConsoleRoots } from './workspace';

type Files = Map<string, string>;
type Inventory = { files: Files; blocked: Set<string>; total: number; entries: number };
const inventory = (): Inventory => ({ files: new Map(), blocked: new Set(), total: 0, entries: 0 });
const MAX_BYTES = 16 * 1024 * 1024;
const MAX_ENTRIES = 3000;
const portable = (name: string) => name.split(path.sep).join('/');
const fail = (reason: string): never => { throw new HttpError(400, reason, 'INVALID_PREVIEW'); };

function scan(root: string, relative: string, data: Inventory, limit: number): void {
  if (++data.entries > MAX_ENTRIES) fail('Select fewer files for preview (3,000 entries maximum).');
  if (relative && excludedPath(relative)) return;
  const absolute = path.join(root, relative);
  const info = fs.lstatSync(absolute);
  if (info.isSymbolicLink()) { data.blocked.add(relative); return; }
  if (info.isDirectory()) {
    for (const child of fs.readdirSync(absolute)) {
      scan(root, relative ? relative + '/' + child : child, data, limit);
    }
    return;
  }
  if (data.files.has(relative)) return;
  const text = readText(absolute, limit);
  if (text === null) { data.blocked.add(relative); return; }
  data.total += Buffer.byteLength(text);
  if (data.total > MAX_BYTES) fail('Select a smaller folder for preview (16 MB maximum).');
  data.files.set(relative, text);
}

export function previewTargets(cwd: string, input: string): string[] {
  const entries = input.split(',').map(s => s.trim()).filter(Boolean);
  if (!entries.length) fail('Select files or a folder. Use . to preview the whole project.');
  return entries.map(name => {
    const absolute = path.resolve(cwd, name);
    const relative = path.relative(cwd, absolute);
    if (!isPathWithinWorkspace(absolute, [cwd]) || (relative && excludedPath(relative))) {
      throw new HttpError(403, 'Choose ordinary project files or a directory.', 'OUTSIDE_WORKSPACE');
    }
    let current = cwd;
    for (const part of relative.split(path.sep)) {
      current = path.join(current, part);
      const stat = fs.lstatSync(current, { throwIfNoEntry: false });
      if (!stat || stat.isSymbolicLink()) fail('Preview targets must exist and cannot be links.');
    }
    return absolute;
  });
}

export function contextSummary(cwd:string, targets:string[]) {
  const selection=inventory();
  const limit=textLimit();
  for(const file of targets)scan(cwd, portable(path.relative(cwd,file)),selection,limit);
  if(!selection.files.size)fail('No supported UTF-8 files in this selection.');
  const direct=targets.every(f=>fs.lstatSync(f).isFile())&&selection.total<=32*1024&&selection.files.size<=16;
  const batches:string[][]=[];
  let used=0;
  for(const [file,text] of selection.files){
    if(file.includes(','))continue;
    const size=Buffer.byteLength(text);
    if(!batches.length || used+size>32*1024 || batches[batches.length-1].length>=16){
      batches.push([]);used=0;
    }
    batches[batches.length-1].push(file);used+=size;
  }
  return {files:selection.files.size,bytes:selection.total,blocked:selection.blocked.size,direct,batches};
}

export function createPreview(cwd: string, targets: string[]) {
  const before = inventory();
  const limit = textLimit();
  for (const file of targets) scan(cwd, portable(path.relative(cwd, file)), before, limit);
  if (!before.files.size) fail('No supported UTF-8 files in this selection.');
  const temp = fs.realpathSync(os.tmpdir());
  if (isPathWithinWorkspace(temp, getConsoleRoots())) fail('The temporary directory must be outside configured projects.');
  const root = fs.mkdtempSync(path.join(temp, 'aihome-preview-'));
  const stage = path.join(root, 'project');
  const scratch = path.join(root, 'temp');
  const clean = () => {
    try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 }); }
    catch { console.warn('Could not remove an isolated preview directory.'); }
  };
  try {
    fs.mkdirSync(stage);
    fs.mkdirSync(scratch);
    for (const [file, content] of before.files) {
      const copy = path.join(stage, file);
      fs.mkdirSync(path.dirname(copy), { recursive: true });
      fs.writeFileSync(copy, content, { mode: 0o600, flag: 'wx' });
    }
    const direct = targets.every(f => fs.lstatSync(f).isFile()) && before.total <= 32 * 1024 && before.files.size <= 16;
    const context = direct ? selectedContext(stage, [...before.files.keys()].map(p => path.join(stage, p))) : '';
    const instructions = [
      'Prepare a change for human review. Work only in the isolated project copy. Never deploy, contact services or touch other directories.',
      direct
        ? 'Use only the supplied file data, without shell commands. Reply with one JSON object {"summary":"brief explanation","files":[{"path":"relative/path","content":"full new UTF-8 content"}]}. Include only changed or new files. No Markdown fences. The app will render the proposed files in the temporary copy.'
        : 'Edit files in this copy directly. Only UTF-8 updates and additions can be applied. Summarize your changes.',
      context,
    ].join('\n');
    const finish = (runId: string, agentId: string, reply: string) => {
      if (fs.realpathSync(stage) !== stage || fs.lstatSync(stage).isSymbolicLink()) fail('Invalid preview folder.');
      const after = inventory();
      scan(stage, '', after, limit);
      const summary = direct ? parseProposals(reply, after, limit) : null;
      if (direct && summary === null && before.files.size === after.files.size &&
          [...before.files].every(([name, text]) => after.files.get(name) === text)) {
        fail('Codex did not return a valid change proposal. No files were applied.');
      }
      saveChanges(runId, before, after);
      stmts.setReply(agentId, summary ?? reply);
    };
    return { stage, scratch, instructions, finish, clean };
  } catch (error) {
    clean();
    throw error;
  }
}

// Small selections can be reviewed without a shell. Parse proposals into memory,
// never interpret returned paths as filesystem instructions.
function parseProposals(reply: string, after: Inventory, limit: number): string | null {
  let data;
  try { data = JSON.parse(reply.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')); }
  catch { return null; }
  if (!Array.isArray(data?.files) || typeof data.summary !== 'string') return null;
  const seen = new Set<string>();
  for (const file of data.files) {
    if (typeof file?.path !== 'string' || typeof file?.content !== 'string' || excludedPath(file.path)
      || file.path.includes('\\') || seen.has(file.path.toLowerCase())) fail('Invalid or duplicate proposed path.');
    seen.add(file.path.toLowerCase());
    const bytes = Buffer.byteLength(file.content);
    after.total += bytes;
    if (after.total > MAX_BYTES || seen.size > MAX_ENTRIES) fail('Preview size limit exceeded.');
    if (bytes > limit || file.content.includes('\0') || Buffer.from(file.content).toString('utf8') !== file.content) { after.blocked.add(file.path); continue; }
    after.files.set(file.path, file.content);
  }
  return data.summary;
}

function saveChanges(runId: string, before: Inventory, after: Inventory) {
  serialized(() => {
    const insert = getDb().prepare('INSERT INTO preview_changes ' +
      '(run_id,relative_path,kind,before_hash,after_hash,candidate,patch,state) VALUES (?,?,?,?,?,?,?,?)');
    const paths = new Set([...before.files.keys(), ...after.files.keys(), ...before.blocked, ...after.blocked]);
    const removed = new Set([...before.files].filter(([file]) => !after.files.has(file)).map(([, value]) => digest(value)));
    for (const file of paths) {
      const original = before.files.get(file);
      const candidate = after.files.get(file);
      const blocked = before.blocked.has(file) || after.blocked.has(file);
      if (!blocked && original === candidate) continue;
      const kind = blocked ? 'unsupported' : candidate === undefined ? 'deleted' :
        original !== undefined ? 'modified' : removed.has(digest(candidate)) ? 'renamed' : 'added';
      const patch = blocked ? '' : createTwoFilesPatch('a/' + file, 'b/' + file, original ?? '', candidate ?? '',
        undefined, undefined, { context: 3, maxEditLength: 5000, timeout: 250 });
      const ready = (kind === 'modified' || kind === 'added') && patch !== undefined;
      insert.run(runId, file, patch === undefined ? 'unsupported' : kind, original === undefined ? null : digest(original),
        ready ? digest(candidate!) : null, ready ? candidate! : null, patch ?? '', ready ? 'pending' : 'blocked');
    }
  });
}
