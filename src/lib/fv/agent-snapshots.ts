import { HttpError } from '@/lib/api-response';
import { digest, replaceVerified, serialized } from './verified-file';
import * as fs from 'fs';
import { getDb, stmts } from './db';
import { consolePath } from './workspace';

/**
 * Agent 文件快照 / diff / 回滚。
 * 从 agent-runner 拆出，保持行为不变。
 */

export function createSnapshot(agentId: string, filePath: string): string | null {
  try {
    const bytes = fs.readFileSync(consolePath(filePath));
    const content = bytes.toString('utf8');
    if (content.includes('\0') || !Buffer.from(content).equals(bytes)) return null;
    const hash = digest(bytes);
    stmts.insertSnapshot({ agentId, filePath, contentHash: hash, content });
    return hash;
  } catch {
    return null;
  }
}

export function generateDiff(agentId: string, filePath: string): string | null {
  try {
    const snapshots = stmts.getSnapshotsByAgent(agentId);
    const fileSnapshots = snapshots.filter((s) => s.file_path === filePath);
    if (fileSnapshots.length < 1) return null;

    const original = String(fileSnapshots[0].content);
    const bytes = fs.readFileSync(consolePath(filePath));
    const current = bytes.toString('utf8');
    if (current.includes('\0') || !Buffer.from(current).equals(bytes)) return null;
    if (original === current) return null;

    const diff = computeSimpleDiff(original, current, filePath);
    const snapshotId = Number(fileSnapshots[0].id);
    stmts.insertDiff({ agentId, filePath, diffContent: diff, snapshotId, project: String(stmts.getAgent(agentId)?.cwd), afterHash: digest(bytes) });
    return diff;
  } catch {
    return null;
  }
}

export function computeSimpleDiff(oldText: string, newText: string, filePath: string): string {
  const oldLines = oldText.split('\n');
  const newLines = newText.split('\n');
  const lines = [`--- a/${filePath}`, `+++ b/${filePath}`];
  const maxLen = Math.max(oldLines.length, newLines.length);
  for (let i = 0; i < maxLen; i++) {
    const o = i < oldLines.length ? oldLines[i] : null;
    const n = i < newLines.length ? newLines[i] : null;
    if (o === n) {
      lines.push(` ${o}`);
    } else {
      if (o !== null) lines.push(`-${o}`);
      if (n !== null) lines.push(`+${n}`);
    }
  }
  return lines.join('\n');
}

export function rollbackFile(diffId: number): string {
  return serialized(() => {
    const db = getDb();
    const version = db.prepare(
      'SELECT v.*, d.file_path, d.agent_id, s.content, s.content_hash FROM file_versions v ' +
      'JOIN diffs d ON d.id=v.diff_id JOIN snapshots s ON s.id=d.snapshot_id ' +
      'AND s.agent_id=d.agent_id AND s.file_path=d.file_path WHERE v.diff_id=? AND v.restored_at IS NULL'
    ).get(diffId);
    if (!version || digest(String(version.content)) !== version.content_hash) {
      throw new HttpError(409, 'This version cannot be safely restored.', 'VERSION_UNAVAILABLE');
    }
    const filePath = String(version.file_path);
    db.prepare("UPDATE file_versions SET restored_at=datetime('now') WHERE diff_id=?").run(diffId);
    stmts.insertHistory({ type: 'edit', title: 'Restored ' + filePath, description: 'Diff #' + diffId,
      agentId: String(version.agent_id), filePath });
    replaceVerified(String(version.project), filePath, String(version.after_hash), version.was_new ? null : String(version.content));
    return filePath;
  });
}
