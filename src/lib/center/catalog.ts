export const catalog = [
  ['codex','Codex','codex','.codex'],
  ['opencode','OpenCode','opencode','.opencode'],
  ['workbuddy','WorkBuddy','workbuddy','.workbuddy'],
  ['dsh','DSH','dsh','.dsh'],
  ['zcode','ZCode','zcode','.zcode'],
  ['claude-code','Claude Code','claude','.claude'],
  ['hermes','Hermes','hermes','.hermes'],
  ['openclaw','OpenClaw','openclaw','.openclaw'],
  ['cc-switch','CC Switch','cc-switch','.cc-switch'],
] as const;

export type ToolId = typeof catalog[number][0];
export type Tool = {
  id: ToolId;
  label: string;
  executable: string | null;
  version: string | null;
  configured: boolean;
  detected: boolean;
  account: 'unknown' | 'authorization' | 'linked' | 'locked';
  provider: string | null;
  model: string | null;
  status: 'detected' | 'unknown' | 'needsConfig' | 'authorization' | 'invalid' | 'missing';
  capabilities: { run: boolean; preview: boolean; configure: boolean; skills: boolean; usage: boolean };
};
export interface RecentTask {
  id: string; title: string; project: string; status: string; provider: string; created: number; pending: number;
}
export type UsageSummary = { total: number; cost: number; unknown: number; series: number[]; stale: boolean; updated: number; budget: {limit:number;spent:number;level:number} };
export type Overview = {
  tools: Tool[]; checked: number; tasks: RecentTask[]; usage: UsageSummary | null;
  configured: boolean; projects: string[]; issues: string[];
};
export function taskLink(task: Pick<RecentTask,'id'|'provider'>) {
  return '/console?tab=match&run=' + encodeURIComponent(task.id) + (task.provider === 'workbuddy' ? '&channel=desktop' : '');
}
export const runnerName = (id: string) => id === 'claude-code' ? 'claude' : id;
export const toolName = (id: string) => id === 'claude' ? 'claude-code' : id;
