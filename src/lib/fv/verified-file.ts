import * as fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { HttpError } from '@/lib/api-response';
import { isPathWithinWorkspace } from '@/lib/path-security';
import { consolePath } from './workspace';
import { getDb } from './db';

export const digest = (text: string | Buffer) => createHash('sha256').update(text).digest('hex');

export function conflict(): never {
  throw new HttpError(409, 'File or workspace changed. Review the current file and generate a new preview.', 'FILE_CONFLICT');
}

// Check the original spelling as well as the resolved path. Never follow a new
// junction, even if it now points into another authorized project.
export function verifiedPath(root: string, file: string): string {
  if (!path.isAbsolute(root) || !path.isAbsolute(file) || !isPathWithinWorkspace(file, [root])) conflict();
  const project = consolePath(root, { directory: true });
  if (path.relative(project, root)) conflict();
  const rel = path.relative(root, file);
  if (!rel || rel.split(path.sep).some(name => !name || name.includes(':'))) conflict();
  let current = root;
  for (const part of rel.split(path.sep)) {
    current = path.join(current, part);
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink()) conflict();
    if (current !== file && !stat?.isDirectory()) conflict();
    if (current === file && stat && (!stat.isFile() || stat.nlink !== 1)) conflict();
  }
  if (path.relative(consolePath(file, { allowMissing: true }), file)) conflict();
  return file;
}

export function assertVersion(root: string, file: string, expected: string | null): void {
  verifiedPath(root, file);
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (expected === null ? !!stat : !stat || digest(fs.readFileSync(file)) !== expected) conflict();
}

// Scope writes to one file. A same-directory temporary file avoids truncating
// an existing file on write errors. New entries are published exclusively.
export function replaceVerified(root: string, file: string, expected: string | null, content: string | null) {
  assertVersion(root, file, expected);
  if (content === null) {
    if (expected === null) conflict();
    fs.unlinkSync(file);
    return;
  }
  const tmp = path.join(path.dirname(file), '.aihome-' + randomUUID() + '.tmp');
  const mode = expected === null ? 0o600 : fs.statSync(file).mode & 0o777;
  try {
    fs.writeFileSync(tmp, content, { flag: 'wx', mode, flush: true });
    assertVersion(root, file, expected);
    if (expected === null) {
      try { fs.linkSync(tmp, file); }
      catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'EEXIST') conflict();
        throw e;
      }
    } else fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

export function serialized<T>(work: () => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
