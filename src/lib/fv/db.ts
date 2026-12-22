import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fvDbPath, legacyFvDbPath } from './paths';

/** FileVision 运行时库的全部表结构（与 Express 版 data.db 一致） */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  description TEXT DEFAULT '',
  target TEXT DEFAULT '',
  cwd TEXT DEFAULT '',
  prompt TEXT NOT NULL DEFAULT '',
  progress REAL DEFAULT 0,
  total_steps INTEGER DEFAULT 0,
  current_step INTEGER DEFAULT 0,
  pipeline_id TEXT,
  pipeline_order INTEGER DEFAULT 0,
  next_agent_id TEXT,
  token_usage INTEGER DEFAULT 0,
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS run_meter (
  agent_id TEXT PRIMARY KEY,
  session_id TEXT,
  confirmed_model TEXT,
  input_tokens INTEGER, output_tokens INTEGER, cached_tokens INTEGER,
  ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS console_runs (
  run_id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  model TEXT NOT NULL,
  reply TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS console_runs_agent ON console_runs(agent_id);
CREATE TABLE IF NOT EXISTS agent_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  step_num INTEGER NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  FOREIGN KEY (agent_id) REFERENCES agents(id)
);
CREATE TABLE IF NOT EXISTS agent_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  type TEXT NOT NULL,
  content TEXT NOT NULL,
  structured TEXT DEFAULT '{}',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  agent_id TEXT,
  file_path TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS file_watch (
  path TEXT PRIMARY KEY,
  agent_ids TEXT DEFAULT '[]',
  last_modified TEXT,
  ops_count INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS pipelines (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  agent_ids TEXT DEFAULT '[]',
  current_index INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  finished_at TEXT
);
CREATE TABLE IF NOT EXISTS agent_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  description TEXT DEFAULT '',
  prompt TEXT NOT NULL DEFAULT '',
  steps TEXT DEFAULT '[]',
  variables TEXT DEFAULT '[]',
  category TEXT DEFAULT 'general',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS workbuddy_auth (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  client_id TEXT NOT NULL,
  refresh_encrypted TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id TEXT NOT NULL,
  file_path TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS diffs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id TEXT NOT NULL,
  file_path TEXT NOT NULL,
  diff_content TEXT NOT NULL,
  snapshot_id INTEGER REFERENCES snapshots(id),
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS preview_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL REFERENCES console_runs(run_id),
  relative_path TEXT NOT NULL,
  kind TEXT NOT NULL,
  before_hash TEXT,
  after_hash TEXT,
  candidate TEXT,
  patch TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL,
  diff_id INTEGER REFERENCES diffs(id),
  UNIQUE(run_id, relative_path)
);
CREATE TABLE IF NOT EXISTS file_versions (
  diff_id INTEGER PRIMARY KEY REFERENCES diffs(id),
  project TEXT NOT NULL,
  after_hash TEXT NOT NULL,
  was_new INTEGER NOT NULL,
  restored_at TEXT
);
`;

/** 首次运行时若新库不存在且旧 data.db 存在，用 VACUUM INTO 整体迁移（含 WAL 数据） */
function maybeMigrate(dbPath: string): void {
  if (fs.existsSync(dbPath)) return;
  const legacy = legacyFvDbPath();
  if (!fs.existsSync(legacy)) return;
  const temporary = `${dbPath}.${randomUUID()}.importing`;
  const src = new DatabaseSync(legacy, { readOnly: true });
  try {
    src.exec("PRAGMA busy_timeout = 5000");
    src.exec(`VACUUM INTO '${temporary.replace(/'/g, "''")}'`);
    try {
      // Publish the complete copy without replacing a database created by another process.
      fs.linkSync(temporary, dbPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    }
  } finally {
    src.close();
    fs.rmSync(temporary, { force: true });
  }
}

let db: DatabaseSync | null = null;

export function getDb(dbPath = fvDbPath()): DatabaseSync {
  if (db) return db;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  maybeMigrate(dbPath);
  const opened = new DatabaseSync(dbPath);
  try {
    opened.exec('PRAGMA busy_timeout = 5000');
    opened.exec('PRAGMA journal_mode = WAL');
    opened.exec('PRAGMA foreign_keys = ON');
    opened.exec(SCHEMA);
  } catch (err) {
    opened.close();
    throw err;
  }
  db = opened;
  return db;
}

export type Row = Record<string, unknown>;

/** 仅测试使用：关闭并清空模块级单例，使下次 getDb 按新的 env 路径重开 */
export function resetDbForTests(): void {
  if (db) {
    try {
      db.close();
    } catch {
      // 忽略关闭异常
    }
    db = null;
  }
}

export const stmts = {
  getWorkBuddyAuth: () => getDb().prepare('SELECT client_id, refresh_encrypted FROM workbuddy_auth WHERE id = 1').get() as
    { client_id: string; refresh_encrypted: string } | undefined,
  saveWorkBuddyAuth: (clientId: string, value: string) => getDb().prepare(
    'INSERT INTO workbuddy_auth (id, client_id, refresh_encrypted) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET client_id = excluded.client_id, refresh_encrypted = excluded.refresh_encrypted',
  ).run(clientId, value),
  deleteWorkBuddyAuth: () => getDb().prepare('DELETE FROM workbuddy_auth WHERE id = 1').run(),
  meter(agentId:string, session:string|null, model:string|null, usage?:{input:number;output:number;cached:number}) {
    getDb().prepare('INSERT INTO run_meter VALUES (?,?,?,?,?,?,?) ON CONFLICT(agent_id) DO UPDATE SET '+
      'session_id=COALESCE(excluded.session_id,session_id),confirmed_model=COALESCE(excluded.confirmed_model,confirmed_model),'+
      'input_tokens=COALESCE(excluded.input_tokens,input_tokens),output_tokens=COALESCE(excluded.output_tokens,output_tokens),'+
      'cached_tokens=COALESCE(excluded.cached_tokens,cached_tokens),ts=excluded.ts')
      .run(agentId,session,model,usage?.input??null,usage?.output??null,usage?.cached??null,Date.now());
  },
  saveRun(run: { runId: string; agentId: string; mode: string; model: string }) {
    getDb().prepare('INSERT OR REPLACE INTO console_runs (run_id,agent_id,mode,model) VALUES (?,?,?,?)')
      .run(run.runId, run.agentId, run.mode, run.model);
  },
  setReply(agentId: string, text: string) {
    getDb().prepare('UPDATE console_runs SET reply=? WHERE agent_id=?').run(text, agentId);
  },
  runs(id?: string): Row[] {
    const sql = 'SELECT r.*, a.provider, a.cwd, a.status, a.description, a.created_at, m.confirmed_model, m.input_tokens, m.output_tokens FROM console_runs r JOIN agents a ON r.agent_id=a.id LEFT JOIN run_meter m ON m.agent_id=a.id';
    return (id === undefined
      ? getDb().prepare(sql + ' ORDER BY r.rowid DESC LIMIT 50').all()
      : getDb().prepare(sql + ' WHERE r.run_id=?').all(id)) as Row[];
  },
  // --- AGENTS ---
  insertAgent: (p: {
    id: string; name: string; provider: string; status: string; description: string;
    target: string; cwd: string; prompt: string; totalSteps: number;
    pipelineId: string | null; pipelineOrder: number; nextAgentId: string | null;
  }): void => {
    getDb().prepare(
      `INSERT INTO agents (id, name, provider, status, description, target, cwd, prompt, total_steps, pipeline_id, pipeline_order, next_agent_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(p.id, p.name, p.provider, p.status, p.description, p.target, p.cwd, p.prompt,
      p.totalSteps, p.pipelineId, p.pipelineOrder, p.nextAgentId);
  },
  updateAgentStatus: (p: {
    id: string; status: string; progress: number; currentStep: number;
    finishedAt: string | null; tokenUsage: number;
  }): void => {
    getDb().prepare(
      `UPDATE agents SET status = ?, progress = ?, current_step = ?, finished_at = ?, token_usage = ? WHERE id = ?`
    ).run(p.status, p.progress, p.currentStep, p.finishedAt, p.tokenUsage, p.id);
  },
  updateAgentNext: (p: { id: string; nextAgentId: string | null }): void => {
    getDb().prepare(`UPDATE agents SET next_agent_id = ? WHERE id = ?`).run(p.nextAgentId, p.id);
  },
  getAgent: (id: string): Row | undefined =>
    getDb().prepare(`SELECT * FROM agents WHERE id = ?`).get(id) as Row | undefined,
  listAgents: (): Row[] =>
    getDb().prepare(`SELECT * FROM agents ORDER BY created_at DESC`).all() as Row[],
  listActiveAgents: (): Row[] =>
    getDb().prepare(`SELECT * FROM agents WHERE status IN ('running', 'pending') ORDER BY created_at DESC`).all() as Row[],
  listAgentsByPipeline: (pipelineId: string): Row[] =>
    getDb().prepare(`SELECT * FROM agents WHERE pipeline_id = ? ORDER BY pipeline_order`).all(pipelineId) as Row[],

  // --- STEPS ---
  insertStep: (p: { agentId: string; stepNum: number; name: string; status: string }): void => {
    getDb().prepare(`INSERT INTO agent_steps (agent_id, step_num, name, status) VALUES (?, ?, ?, ?)`)
      .run(p.agentId, p.stepNum, p.name, p.status);
  },
  updateStep: (p: { agentId: string; stepNum: number; status: string }): void => {
    getDb().prepare(`UPDATE agent_steps SET status = ? WHERE agent_id = ? AND step_num = ?`)
      .run(p.status, p.agentId, p.stepNum);
  },
  getSteps: (agentId: string): Row[] =>
    getDb().prepare(`SELECT * FROM agent_steps WHERE agent_id = ? ORDER BY step_num`).all(agentId) as Row[],

  // --- LOGS ---
  insertLog: (p: { agentId: string; type: string; content: string; structured: string }): void => {
    getDb().prepare(`INSERT INTO agent_logs (agent_id, type, content, structured) VALUES (?, ?, ?, ?)`)
      .run(p.agentId, p.type, p.content, p.structured);
  },
  getLogs: (agentId: string): Row[] =>
    getDb().prepare(`SELECT * FROM agent_logs WHERE agent_id = ? ORDER BY id DESC LIMIT 200`).all(agentId) as Row[],

  // --- HISTORY ---
  insertHistory: (p: { type: string; title: string; description: string; agentId: string | null; filePath: string }): void => {
    getDb().prepare(`INSERT INTO history (type, title, description, agent_id, file_path) VALUES (?, ?, ?, ?, ?)`)
      .run(p.type, p.title, p.description, p.agentId, p.filePath);
  },
  // Hermes runs have no agent row. Keep their launch records in mixed task lists.
  hermesLaunches: (limit: number): Row[] => getDb().prepare(
    "SELECT h.*, 'hermes' AS provider FROM history h WHERE h.type = 'agent' " +
    "AND (h.title LIKE '%: hermes' OR h.title LIKE '%: hermes/%') " +
    "AND NOT EXISTS (SELECT 1 FROM console_runs r WHERE r.run_id = h.agent_id) " +
    "ORDER BY h.created_at DESC, h.id DESC LIMIT ?"
  ).all(limit) as Row[],
  listHistory: (limit: number): Row[] =>
    getDb().prepare(`SELECT * FROM history ORDER BY created_at DESC LIMIT ?`).all(limit) as Row[],
  listHistoryByType: (type: string, limit: number): Row[] =>
    getDb().prepare(`SELECT * FROM history WHERE type = ? ORDER BY created_at DESC LIMIT ?`).all(type, limit) as Row[],

  // --- FILE WATCH ---
  upsertFileWatch: (p: { path: string; agentIds: string }): void => {
    getDb().prepare(
      `INSERT INTO file_watch (path, agent_ids, ops_count) VALUES (?, ?, 1)
       ON CONFLICT(path) DO UPDATE SET agent_ids = excluded.agent_ids, ops_count = ops_count + 1, last_modified = datetime('now')`
    ).run(p.path, p.agentIds);
  },
  getFileWatch: (filePath: string): Row | undefined =>
    getDb().prepare(`SELECT * FROM file_watch WHERE path = ?`).get(filePath) as Row | undefined,
  listFileWatch: (): Row[] =>
    getDb().prepare(`SELECT * FROM file_watch`).all() as Row[],

  // --- PIPELINES ---
  insertPipeline: (p: { id: string; name: string; description: string; status: string; agentIds: string }): void => {
    getDb().prepare(`INSERT INTO pipelines (id, name, description, status, agent_ids) VALUES (?, ?, ?, ?, ?)`)
      .run(p.id, p.name, p.description, p.status, p.agentIds);
  },
  updatePipelineStatus: (p: { id: string; status: string; currentIndex: number; finishedAt: string | null }): void => {
    getDb().prepare(`UPDATE pipelines SET status = ?, current_index = ?, finished_at = ? WHERE id = ?`)
      .run(p.status, p.currentIndex, p.finishedAt, p.id);
  },
  getPipeline: (id: string): Row | undefined =>
    getDb().prepare(`SELECT * FROM pipelines WHERE id = ?`).get(id) as Row | undefined,
  listPipelines: (): Row[] =>
    getDb().prepare(`SELECT * FROM pipelines ORDER BY created_at DESC`).all() as Row[],

  // --- TEMPLATES ---
  insertTemplate: (p: { id: string; name: string; provider: string; description: string; prompt: string; steps: string; variables: string; category: string }): void => {
    getDb().prepare(`INSERT INTO agent_templates (id, name, provider, description, prompt, steps, variables, category) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(p.id, p.name, p.provider, p.description, p.prompt, p.steps, p.variables, p.category);
  },
  getTemplate: (id: string): Row | undefined =>
    getDb().prepare(`SELECT * FROM agent_templates WHERE id = ?`).get(id) as Row | undefined,
  listTemplates: (): Row[] =>
    getDb().prepare(`SELECT * FROM agent_templates ORDER BY category, name`).all() as Row[],
  listTemplatesByCategory: (category: string): Row[] =>
    getDb().prepare(`SELECT * FROM agent_templates WHERE category = ? ORDER BY name`).all(category) as Row[],
  deleteTemplate: (id: string): void => {
    getDb().prepare(`DELETE FROM agent_templates WHERE id = ?`).run(id);
  },

  // --- SNAPSHOTS ---
  insertSnapshot: (p: { agentId: string; filePath: string; contentHash: string; content: string }): number => {
    const result = getDb().prepare(`INSERT INTO snapshots (agent_id, file_path, content_hash, content) VALUES (?, ?, ?, ?)`)
      .run(p.agentId, p.filePath, p.contentHash, p.content);
    return Number(result.lastInsertRowid);
  },
  getSnapshotsByAgent: (agentId: string): Row[] =>
    getDb().prepare(`SELECT * FROM snapshots WHERE agent_id = ? ORDER BY id DESC`).all(agentId) as Row[],

  // --- DIFFS ---
  insertDiff: (p: { agentId: string; filePath: string; diffContent: string; snapshotId: number; project: string; afterHash: string; wasNew?: boolean }): number => {
    const result = getDb().prepare(`INSERT INTO diffs (agent_id, file_path, diff_content, snapshot_id) VALUES (?, ?, ?, ?)`)
      .run(p.agentId, p.filePath, p.diffContent, p.snapshotId);
    const id = Number(result.lastInsertRowid);
    getDb().prepare('INSERT INTO file_versions(diff_id,project,after_hash,was_new) VALUES (?,?,?,?)')
      .run(id, p.project, p.afterHash, Number(!!p.wasNew));
    return id;
  },
  getDiffsByAgent: (agentId: string): Row[] =>
    getDb().prepare(`SELECT d.*, v.was_new, (v.diff_id IS NOT NULL AND v.restored_at IS NULL) AS can_restore
      FROM diffs d LEFT JOIN file_versions v ON v.diff_id=d.id WHERE d.agent_id = ? ORDER BY d.id DESC`).all(agentId) as Row[],
  getDiffsByFile: (filePath: string): Row[] =>
    getDb().prepare(`SELECT d.*, v.was_new, (v.diff_id IS NOT NULL AND v.restored_at IS NULL) AS can_restore
      FROM diffs d LEFT JOIN file_versions v ON v.diff_id=d.id WHERE d.file_path = ? ORDER BY d.id DESC LIMIT 20`).all(filePath) as Row[],

  // --- SETTINGS ---
  upsertSetting: (p: { key: string; value: string; category: string }): void => {
    getDb().prepare(
      `INSERT INTO settings (key, value, category, updated_at) VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, category = excluded.category, updated_at = datetime('now')`
    ).run(p.key, p.value, p.category);
  },
  getSetting: (key: string): Row | undefined =>
    getDb().prepare(`SELECT * FROM settings WHERE key = ?`).get(key) as Row | undefined,
  listSettings: (): Row[] =>
    getDb().prepare(`SELECT * FROM settings ORDER BY category, key`).all() as Row[],
  listSettingsByCategory: (category: string): Row[] =>
    getDb().prepare(`SELECT * FROM settings WHERE category = ? ORDER BY key`).all(category) as Row[],
  deleteSetting: (key: string): void => {
    getDb().prepare(`DELETE FROM settings WHERE key = ?`).run(key);
  },
};
