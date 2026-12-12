import * as fs from 'node:fs';
import path from 'node:path';
import { HttpError } from '@/lib/api-response';
import { getDb, stmts, type Row } from './db';
import { emitEvent } from './events';
import { excludedPath, textLimit } from './project-text';
import { assertVersion, conflict, digest, replaceVerified, serialized } from './verified-file';
import { consolePath } from './workspace';

function checkedRun(runId: string) {
  const run = stmts.runs(runId)[0];
  if (!run) throw new HttpError(404, 'Task not found.', 'RUN_NOT_FOUND');
  const root = String(run.cwd);
  if (run.mode === 'preview' && consolePath(root, { directory: true }) !== root) conflict();
  return { root, agentId: String(run.agent_id), mode: run.mode, status: run.status };
}

export function getChanges(runId: string) {
  const run = checkedRun(runId);
  const changes = getDb().prepare(
    'SELECT c.id, c.relative_path AS path, c.kind, c.patch, c.diff_id AS diffId, ' +
    "CASE WHEN v.restored_at IS NOT NULL THEN 'restored' ELSE c.state END AS state " +
    'FROM preview_changes c LEFT JOIN file_versions v ON v.diff_id=c.diff_id WHERE c.run_id=? ORDER BY c.id'
  ).all(runId);
  return { ...run, changes };
}

function ensureParents(root: string, relative: string) {
  let current = root;
  for (const part of relative.split('/').slice(0, -1)) {
    current = path.join(current, part);
    let info = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!info) {
      fs.mkdirSync(current, { mode: 0o700 });
      info = fs.lstatSync(current);
    }
    if (!info.isDirectory() || info.isSymbolicLink() || path.relative(current, fs.realpathSync(current))) conflict();
  }
}

export function applyChange(runId: string, id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new HttpError(400, 'Invalid change ID.');
  const result = serialized(() => {
    const { root, mode, status, agentId } = checkedRun(runId);
    if (mode !== 'preview' || status !== 'completed') conflict();
    const db = getDb();
    const change = db.prepare('SELECT * FROM preview_changes WHERE run_id=? AND id=?').get(runId, id) as Row | undefined;
    if (!change) throw new HttpError(404, 'Change not found.', 'CHANGE_NOT_FOUND');
    const relative = String(change.relative_path);
    const after = change.candidate;
    const wasNew = change.kind === 'added';
    if (change.state !== 'pending' || (!wasNew && change.kind !== 'modified') || excludedPath(relative) ||
      relative.includes('\\') || typeof after !== 'string' || digest(after) !== change.after_hash ||
      Buffer.byteLength(after) > textLimit() || wasNew !== (change.before_hash === null)) conflict();
    const filePath = path.join(root, relative);
    const before = wasNew ? null : String(change.before_hash);
    if (wasNew) ensureParents(root, relative);
    assertVersion(root, filePath, before);
    const content = wasNew ? '' : fs.readFileSync(filePath, 'utf8');
    if (!wasNew && digest(content) !== before) conflict();
    const snapshotId = stmts.insertSnapshot({ agentId, filePath, contentHash: digest(content), content });
    const diffId = stmts.insertDiff({ agentId, filePath, diffContent: String(change.patch), project: root,
      afterHash: digest(after), snapshotId, wasNew });
    db.prepare("UPDATE preview_changes SET state='applied',diff_id=?,candidate=NULL WHERE id=?").run(diffId, id);
    stmts.insertHistory({ type: wasNew ? 'create' : 'edit', title: 'Applied ' + relative, description: 'Diff #' + diffId, agentId, filePath });
    replaceVerified(root, filePath, before, after);
    return { diffId, filePath, wasNew };
  });
  emitEvent({ type: 'file:change', event: result.wasNew ? 'add' : 'change', path: result.filePath, timestamp: Date.now() });
  return { ok: true, diffId: result.diffId };
}

export function discardChanges(runId: string) {
  return serialized(() => {
    const { mode, status } = checkedRun(runId);
    if (mode !== 'preview' || status === 'running') conflict();
    const result = getDb().prepare(
      "UPDATE preview_changes SET state='discarded',candidate=NULL,patch='',after_hash=NULL WHERE run_id=? AND state IN ('pending','blocked')"
    ).run(runId);
    return { ok: true, discarded: Number(result.changes) };
  });
}
