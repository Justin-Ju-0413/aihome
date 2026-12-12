import path from 'node:path';
import { getWorkspaceConfig, workspaceConfigExists } from '@/lib/workspace-config';
import { usageCachePath } from '@/lib/usage/paths';
import { indexIfStale } from '@/lib/usage/indexer';
import { fvDbPath } from '@/lib/fv/paths';
import { discover, withLocalDb } from './tools';
import type { Overview, RecentTask, UsageSummary } from './catalog';

export function recent(limit = 50): RecentTask[] {
  return withLocalDb(fvDbPath(), db => db.prepare(`SELECT r.run_id, a.provider, a.description, a.cwd, a.status, a.created_at,
    (SELECT COUNT(*) FROM preview_changes c WHERE c.run_id=r.run_id AND c.state='pending') AS pending
    FROM console_runs r JOIN agents a ON a.id=r.agent_id ORDER BY r.rowid DESC LIMIT ?`).all(limit).map(r => ({
    id: String(r.run_id), title: String(r.description).replace(/(?:sk-|Bearer\s+)[\w-]+/gi,'[redacted]').slice(0,120),
    provider: String(r.provider), project: path.basename(String(r.cwd)), status: String(r.status), pending: Number(r.pending),
    created: Date.parse(String(r.created_at).replace(' ', 'T') + 'Z'),
  })), []);
}

export function today(now = Date.now()): UsageSummary {
  const stale = indexIfStale();
  const midnight = new Date(now);
  midnight.setHours(0,0,0,0);
  const series = Array.from({length: new Date(now).getHours()+1}, () => 0);
  return withLocalDb(usageCachePath(), db => {
    const rows = db.prepare(`SELECT strftime('%H',ts / 1000, 'unixepoch','localtime') AS hour,
      SUM(input_tokens+output_tokens+CASE WHEN source IN ('claude','dsh','cc-switch') THEN cache_read_tokens+cache_write_tokens ELSE 0 END) AS tokens,SUM(cost_usd) AS cost,
      SUM(CASE WHEN cost_usd=0 AND input_tokens+output_tokens>0 THEN 1 ELSE 0 END) AS unknown
      FROM events WHERE ts BETWEEN ? AND ? GROUP BY hour`).all(midnight.getTime(),now);
    let cost=0, unknown=0, total=0;
    for(const row of rows) {
      series[Number(row.hour)] = Number(row.tokens);
      cost += Number(row.cost); unknown += Number(row.unknown);
    }
    const updated = Number(db.prepare("SELECT value FROM meta WHERE key='last_index_ms'").get()?.value ?? 0);
    return { series: [0,...series.map(n => total+=n)], total,cost,unknown,updated,stale };
  }, {series:[],total:0,cost:0,unknown:0,updated:0,stale:true});
}

export async function overview(): Promise<Overview> {
  const [tools, configured] = await Promise.all([discover(),workspaceConfigExists()]);
  const projects = configured ? (await getWorkspaceConfig()).paths : [];
  const issues: string[] = [];
  let tasks: RecentTask[] = [];
  let usage: UsageSummary | null = null;
  try { tasks = recent(); } catch { issues.push('console'); }
  try { usage = today(); } catch { issues.push('usage'); }
  return { projects, tasks, usage, issues, checked: Date.now(), tools, configured };
}
