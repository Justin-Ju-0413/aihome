import path from 'node:path';
import { getWorkspaceConfig, workspaceConfigExists } from '@/lib/workspace-config';
import { usageCachePath } from '@/lib/usage/paths';
import { totalTokens } from '@/lib/usage/aggregate';
import { UsageCache } from '@/lib/usage/cache';
import { ACTIVE_SOURCES } from '@/lib/usage/types';
import { preference } from './state';
import { receipts,reconcile,monthlyBudget } from '@/lib/usage/report';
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
  const cache=UsageCache.open(usageCachePath());
  try {
    const since=new Date(midnight);
    if(preference('budget',0)>0)since.setDate(1);
    const {events}=reconcile(cache.queryEvents(ACTIVE_SOURCES,since.getTime()),receipts(since.getTime()),now);
    let cost=0,unknown=0,total=0;
    for(const row of events) {
      if(row.timestamp<midnight.getTime())continue;
      series[new Date(row.timestamp).getHours()]+=totalTokens(row);
      cost+=row.costUsd;
      if(row.costKind==='unknown'||(!row.costKind&&!row.costUsd))unknown++;
    }
    return {series:[0,...series.map(n=>total+=n)],total,cost,unknown,updated:Number(cache.getMeta('last_index_ms'))||0,stale,budget:monthlyBudget(events,now)};
  }finally{cache.close();}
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
