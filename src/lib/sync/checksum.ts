import { createHash } from 'crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { readdir, readFile, mkdir, mkdtemp, lstat, rename, rm, copyFile } from 'fs/promises';
import type { Dirent } from 'fs';
import * as path from 'path';

export async function isSkillDir(dirPath: string): Promise<boolean> {
  const name = path.basename(dirPath);
  if (name.startsWith('.') || name.toLowerCase().endsWith('.zip')) return false;
  try {
    if (!(await lstat(dirPath)).isDirectory()) return false;
    if(!(await lstat(path.join(dirPath,'SKILL.md'))).isFile())return false;
    return true;
  } catch {
    return false;
  }
}

async function walkSorted(root: string): Promise<Array<[string, string[]]>> {
  const out: Array<[string, string[]]> = [];
  async function walk(dir: string, rel: string): Promise<void> {
    let entries: Dirent[];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      entries = [];
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    const files = entries
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name);
    out.push([rel, files]);
    for (const entry of entries) {
      if (entry.name.startsWith('.') || !entry.isDirectory()) continue;
      await walk(path.join(dir, entry.name), rel ? path.join(rel, entry.name) : entry.name);
    }
  }
  await walk(root, '');
  return out;
}

export async function dirSha256(root: string): Promise<string> {
  const hash = createHash('sha256');
  for (const [rel, files] of await walkSorted(root)) {
    for (const fname of files) {
      const relPath = rel ? path.join(rel, fname) : fname;
      hash.update(relPath, 'utf-8');
      hash.update('\x00', 'utf-8');
      hash.update(await readFile(path.join(root, rel, fname)));
    }
  }
  return hash.digest('hex');
}

export async function scanSkills(root: string): Promise<Record<string, string>> {
  let items;
  try {
    items = (await readdir(root)).sort();
  } catch {
    return {};
  }
  const result: Record<string, string> = {};
  for (const name of items) {
    const full = path.join(root, name);
    if (await isSkillDir(full)) {
      result[name] = await dirSha256(full);
    }
  }
  return result;
}

export async function copyTree(src: string, dst: string): Promise<void> {
  await mkdir(dst, { recursive: true });
  const items = await readdir(src, { withFileTypes: true });
  for (const entry of items) {
    if (entry.name === '.git' || entry.name.startsWith('.')) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      await copyTree(s, d);
    } else if (entry.isFile()) {
      await copyFile(s, d);
    } else {
      throw new Error('Unsupported skill entry: ' + entry.name);
    }
  }
}

// A short-lived open handle can block a Windows directory rename.
async function moveDirectory(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await rename(from, to);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (attempt >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(code ?? '')) throw err;
      await wait(25 * 2 ** attempt);
    }
  }
}

export async function atomicCopy(src: string, dst: string, expectedSource?:string): Promise<void> {
  const parent = path.dirname(dst);
  await mkdir(parent, { recursive: true });
  const original = await lstat(dst).catch(err => {
    if (err.code !== 'ENOENT') throw err;
    return null;
  });
  if (original && expectedSource) throw new Error('Destination already exists. Refresh preview.');
  if (original && (!original.isDirectory() || !(await isSkillDir(dst)))) {
    throw new Error('Refusing to replace a non-skill or linked directory: ' + dst);
  }

  // Only this invocation owns the hidden staging directory. It never appears as
  // an installed skill, even when another status request scans during the copy.
  const stage = await mkdtemp(path.join(parent, '.aihome-sync-'));
  const next = path.join(stage, 'next');
  const previous = path.join(stage, 'previous');
  let keepBackup = false;
  try {
    await copyTree(src, next);
    if(expectedSource && await dirSha256(next)!==expectedSource)throw new Error('Source changed during copy');
    if (!(await isSkillDir(next))) throw new Error('Missing SKILL.md in staged copy');
    if (original) {
      const current = await lstat(dst);
      if (current.ino !== original.ino || !current.isDirectory()) throw new Error('Skill directory changed during sync');
      await moveDirectory(dst, previous);
    }
    try {
      await moveDirectory(next, dst);
    } catch (error) {
      if (original) {
        try { await moveDirectory(previous, dst); }
        catch {
          keepBackup = true;
          throw new Error('Restore failed. Previous skill retained at ' + previous, { cause: error });
        }
      }
      throw error;
    }
  } finally {
    if (!keepBackup) await rm(stage, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  }
}
