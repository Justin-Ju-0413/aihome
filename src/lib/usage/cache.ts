import * as fs from 'fs';
import * as path from 'path';
import { DatabaseSync } from 'node:sqlite';
import type { ActiveUsageSource, Checkpoint, ScannedEvent } from './types';

/** 事件保留天数（默认 90，可用 AIHOME_USAGE_RETENTION_DAYS 覆盖为 7/30/90） */
export const USAGE_RETENTION_DAYS = Number(process.env.AIHOME_USAGE_RETENTION_DAYS) || 90;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS events (
  raw_id TEXT NOT NULL,
  source TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  cache_read_tokens INTEGER NOT NULL,
  cache_write_tokens INTEGER NOT NULL,
  cost_usd REAL NOT NULL,
  latency_ms INTEGER,
  session_id TEXT,
  ts INTEGER NOT NULL,
  PRIMARY KEY (source, raw_id)
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(source, ts);
CREATE INDEX IF NOT EXISTS idx_events_ts_plain ON events(ts);
CREATE TABLE IF NOT EXISTS checkpoints (
  source TEXT PRIMARY KEY,
  ts INTEGER NOT NULL DEFAULT 0,
  mtime INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export class UsageCache {
  private constructor(private db: DatabaseSync) {}

  static open(cachePath: string): UsageCache {
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    const db = new DatabaseSync(cachePath);
    // WAL + busy_timeout：多进程/多连接同时访问时写冲突变为等待而非立即
    // 'database is locked'（后台重索引与手动 rescan 分属不同连接）
    db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA busy_timeout = 5000');
    db.exec(SCHEMA);
    const columns = new Set(db.prepare('PRAGMA table_info(events)').all().map(row=>row.name));
    const migrated=db.prepare("SELECT 1 FROM meta WHERE key='center_usage_v1'").get();
    if(!migrated||!columns.has('cost_kind')||!columns.has('project')){
      db.exec('BEGIN IMMEDIATE');
      try{
        const existing=new Set(db.prepare('PRAGMA table_info(events)').all().map(row=>row.name));
        if(!existing.has('cost_kind'))db.exec('ALTER TABLE events ADD COLUMN cost_kind TEXT');
        if(!existing.has('project'))db.exec('ALTER TABLE events ADD COLUMN project TEXT');
        if(!db.prepare("SELECT 1 FROM meta WHERE key='center_usage_v1'").get()){
          // Old logs might no longer exist. Retain history while rescanning any
          // remaining sources once to fill provenance and session identifiers.
          db.exec("DELETE FROM checkpoints; DELETE FROM meta WHERE key='last_index_ms'; INSERT INTO meta(key,value) VALUES('center_usage_v1','1')");
        }
        db.exec('COMMIT');
      }catch(error){db.exec('ROLLBACK');db.close();throw error;}
    }
    return new UsageCache(db);
  }

  insertEvents(events: ScannedEvent[], opts?: { replaceSource?: string }): number {
    if (events.length === 0) return 0;
    const stmt = this.db.prepare(
      `INSERT INTO events (raw_id, source, provider, model, input_tokens, output_tokens,
         cache_read_tokens, cache_write_tokens, cost_usd, latency_ms, session_id, ts, cost_kind, project)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (source, raw_id) DO NOTHING`
    );
    const fill=this.db.prepare('UPDATE events SET project=COALESCE(project,?),session_id=COALESCE(session_id,?),'+
      'cost_usd=CASE WHEN cost_kind IS NULL AND ? IS NOT NULL THEN ? ELSE cost_usd END,cost_kind=COALESCE(cost_kind,?) '+
      'WHERE source=? AND raw_id=? AND (cost_kind IS NULL OR project IS NULL OR session_id IS NULL)');
    let inserted = 0;
    this.db.exec('BEGIN');
    try {
      if (opts?.replaceSource) {
        // 全量替换语义（openclaw rollup 行会被源反复改写，dedupe 会丢弃更新）：
        // 先删该源旧事件，再插入本次扫描的全部事件
        this.db.prepare('DELETE FROM events WHERE source = ?').run(opts.replaceSource);
      }
      for (const e of events) {
        const r = stmt.run(e.rawId, e.source, e.provider, e.model, e.inputTokens, e.outputTokens,
          e.cacheReadTokens, e.cacheWriteTokens, e.costUsd,
          e.latencyMs ?? null, e.sessionId ?? null, e.timestamp, e.costKind??null,e.project??null);
        if(!r.changes&&(e.costKind||e.sessionId||e.project))fill.run(e.project??null,e.sessionId??null,e.costKind??null,e.costUsd,e.costKind??null,e.source,e.rawId);
        inserted += Number(r.changes);
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return inserted;
  }

  getCheckpoint(source: ActiveUsageSource): Checkpoint {
    const row = this.db
      .prepare('SELECT ts, mtime FROM checkpoints WHERE source = ?')
      .get(source) as { ts: number; mtime: number } | undefined;
    if (!row) return {ts:0,mtime:0};
    if(source==='codex'){
      try {
        const meta=JSON.parse(this.getMeta('codex_file_boundary')??'null');
        if(meta?.mtime===row.mtime && meta.boundary)return {...row,boundary:meta.boundary};
      } catch { /* replay the boundary if the optional metadata is unreadable */ }
    }
    return {ts:row.ts,mtime:row.mtime};
  }

  setCheckpoint(source: ActiveUsageSource, cp: Checkpoint): void {
    this.db
      .prepare('INSERT OR REPLACE INTO checkpoints (source, ts, mtime) VALUES (?, ?, ?)')
      .run(source, cp.ts, cp.mtime);
    if(source==='codex')this.setMeta('codex_file_boundary',JSON.stringify({mtime:cp.mtime,boundary:cp.boundary}));
  }

  queryEvents(sources: ActiveUsageSource[], sinceMs: number): ScannedEvent[] {
    if (sources.length === 0) return [];
    const placeholders = sources.map(() => '?').join(',');
    const rows = this.db
      .prepare(
        `SELECT raw_id, source, provider, model, input_tokens, output_tokens,
                cache_read_tokens, cache_write_tokens, cost_usd, latency_ms, session_id, ts, cost_kind, project
         FROM events WHERE source IN (${placeholders}) AND ts >= ?
         ORDER BY ts`
      )
      .all(...sources, sinceMs) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      rawId: String(r.raw_id),
      source: r.source as ActiveUsageSource,
      provider: String(r.provider),
      model: String(r.model),
      inputTokens: Number(r.input_tokens),
      outputTokens: Number(r.output_tokens),
      cacheReadTokens: Number(r.cache_read_tokens),
      cacheWriteTokens: Number(r.cache_write_tokens),
      costUsd: Number(r.cost_usd),
      latencyMs: r.latency_ms == null ? undefined : Number(r.latency_ms),
      sessionId: r.session_id == null ? undefined : String(r.session_id),
      timestamp: Number(r.ts),
      ...(r.project ? { project:String(r.project) } : {}),
      ...(r.cost_kind ? { costKind:r.cost_kind as ScannedEvent['costKind'] } : {}),
    }));
  }

  countEvents(source: ActiveUsageSource): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM events WHERE source = ?')
      .get(source) as { n: number };
    return Number(row.n);
  }

  /** 清理超过保留窗口（USAGE_RETENTION_DAYS）的旧事件，返回删除条数 */
  purgeExpired(nowMs: number = Date.now()): number {
    const cutoff = nowMs - USAGE_RETENTION_DAYS * 24 * 3600_000;
    const r = this.db.prepare('DELETE FROM events WHERE ts < ?').run(cutoff);
    return Number(r.changes);
  }

  getMeta(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row?.value ?? null;
  }

  setMeta(key: string, value: string): void {
    this.db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(key, value);
  }

  close(): void {
    this.db.close();
  }
}
