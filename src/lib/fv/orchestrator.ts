import { randomUUID } from 'crypto';
import { stmts } from './db';
import * as agentRunner from './agent-runner';
import * as hermesAdapter from './hermes-adapter';
import { convert, getTaskTypes } from './prompt-converter';
import { selectProvider, selectModel, getProviderProfiles, getFallbackChain } from './scheduler';
import { getValues } from './settings';
import * as processRegistry from './process-registry';
import type { RegistryEntry } from './process-registry';
import { emitEvent, onEvent } from './events';
import { executableFor } from '@/lib/center/tools';
import { previewTargets } from './preview';
import { consolePath, consoleTargets } from './workspace';
import { requireWorkBuddyAuthorization, runWorkBuddyMessage } from './workbuddy';

/** 一键匹配编排（原 agent-orchestrator.js 移植，ws 广播改为事件总线 + 输出缓冲轮询） */

export interface LaunchOptions {
  account?: string;
  mode?: 'preview';
  task: string;
  provider?: string;
  model?: string;
  target?: string;
  cwd?: string;
  skill?: string;
  steps?: string[];
  name?: string;
  pipelineId?: string | null;
  /** 内部续跑字段：fallback 时由 handleFallback 传入（API 路由不暴露） */
  runId?: string;
  fallbackChain?: string[];
}

export interface LaunchResult {
  mode?: 'preview' | 'read-only' | 'external';
  runId: string;
  task: string;
  provider: string;
  providerName: string;
  model: string;
  taskType: string;
  taskLabel: string;
  taskIcon: string;
  prompt: string;
  target: string;
  cwd: string;
  skill: string;
  fallbackChain: string[];
  createdAt: string;
  agentId?: string;
  pid?: number;
  error?: string;
  message?: string;
}

// runId -> 输出行缓冲（替代 WS 流式推送，前端按 cursor 轮询）
interface RunOutput {
  lines: string[];
  first: number;
  status: string;
}
const runOutputs = new Map<string, RunOutput>();
const MAX_OUTPUT_LINES = 1000;
// agentId -> runId（把 agent-runner 的输出事件汇入 run 输出缓冲）
const agentToRun = new Map<string, string>();

onEvent((e) => {
  if (e.type === 'agent:stop-pending') {
    const runId = agentToRun.get(String(e.agentId));
    const output = runId && runOutputs.get(runId);
    if (output && runId) {
      output.status = 'unconfirmed';
      appendOutput(runId, String(e.data));
    }
    return;
  }
  if (e.type === 'agent:output' || e.type === 'agent:stderr') {
    const runId = agentToRun.get(String(e.agentId ?? ''));
    if (runId && typeof e.data === 'string') appendOutput(runId, e.data);
    return;
  }
  // agent 生命周期收尾：失败触发回退，成功/停止/链尽则清理并广播 unified:completed
  if (e.type === 'agent:complete' || e.type === 'agent:error') {
    const agentId = String(e.agentId ?? '');
    const runId = agentToRun.get(agentId);
    if (!runId) return;
    const entry = processRegistry.get(runId);
    // metadata.agentId 不匹配 ⇒ 该事件属于已被回退取代的旧 agent，晚到事件直接忽略
    if (!entry || entry.metadata?.agentId !== agentId) return;

    const status = e.type === 'agent:error' ? 'error' : String(e.status ?? 'error');
    if (e.type === 'agent:error' && typeof e.error === 'string') appendOutput(runId, e.error);
    const output = runOutputs.get(runId);
    if (output) output.status = status;
    if (status === 'stopped') {
      processRegistry.unregister(runId);
      agentToRun.delete(agentId);
      emitEvent({ type: 'unified:completed', runId, provider: entry.provider, status: 'stopped', exitCode: -1 });
      return;
    }

    processRegistry.updateStatus(runId, status, status === 'error' ? -1 : 0);
    if (status === 'error' && handleFallback(entry, entry.fallbackChain)) {
      agentToRun.delete(agentId);
      return;
    }
    processRegistry.unregister(runId);
    agentToRun.delete(agentId);
    emitEvent({ type: 'unified:completed', runId, provider: entry.provider, status, exitCode: status === 'error' ? -1 : 0 });
  }
});

function appendOutput(runId: string, text: string): void {
  const output = runOutputs.get(runId);
  if (!output) return;
  for (const line of text.trimEnd().split('\n')) output.lines.push(line);
  const discarded = Math.max(0, output.lines.length - MAX_OUTPUT_LINES);
  if (discarded) {
    output.lines.splice(0, discarded);
    output.first += discarded;
  }
}

export function getRunOutput(runId: string, cursor: number): { lines: string[]; cursor: number; status?: string; stopping?: boolean } {
  const entry = runOutputs.get(runId);
  if (!entry) {
    const saved = stmts.runs(runId)[0];
    if (!saved) return { lines: [], cursor };
    const lines = stmts.getLogs(String(saved.agent_id)).reverse().filter(log => log.type !== 'structured')
      .map(log => String(log.content)).join('\n').split('\n');
    return { lines: lines.slice(cursor), cursor: lines.length, status: String(saved.status) };
  }
  return { lines: entry.lines.slice(Math.max(0, cursor - entry.first)), cursor: entry.first + entry.lines.length, status: entry.status,
    ...(entry.status === 'unconfirmed' && processRegistry.get(runId) ? { stopping: true } : {}) };
}

export function getConsoleProviderProfiles() {
  const profiles = getProviderProfiles();
  return {
    ...(process.platform === 'win32' ? { codex: { ...profiles.codex, fallback: null } } : profiles),
    ...(executableFor('opencode',getValues()['connection.opencode_path'],process.env.AIHOME_CENTER_PATH??process.env.PATH)
      ? { opencode: { name:'OpenCode' } } : {}),
    dsh: { name: 'DeepSeek Harness' },
    workbuddy: { name: 'WorkBuddy' },
  };
}

export function launch(options: LaunchOptions): LaunchResult {
  const vals = getValues();
  const maxConcurrent = parseInt(vals['agent.max_concurrent'] || '3');
  const runningCount = processRegistry.listRunning().length;

  if (runningCount >= maxConcurrent) {
    return { error: 'concurrency_limit', message: `已达最大并发数 ${maxConcurrent}` } as LaunchResult;
  }

  const resolvedProvider = options.provider || selectProvider(options.task, {
    model: options.model,
    target: options.target,
    skill: options.skill,
  });
  const desktop = resolvedProvider === 'workbuddy';
  if (desktop) {
    requireWorkBuddyAuthorization();
    if (processRegistry.listRunning().some((entry) => entry.provider === 'workbuddy')) {
      return { error: 'workbuddy_busy', message: 'Wait for the current WorkBuddy reply or check it in the desktop app.' } as LaunchResult;
    }
  }
  const effectiveCwd = desktop ? '' : consolePath(options.cwd, { directory: true });
  const mode = resolvedProvider === 'codex' ? options.mode ?? 'read-only' : 'external';
  const effectiveTarget = desktop ? '' : mode === 'preview'
    ? previewTargets(effectiveCwd, options.target || '').join(',')
    : consoleTargets(options.target || '', effectiveCwd).join(',');
  const converted = convert(options.task, resolvedProvider, {
    model: desktop ? undefined : options.model,
    target: effectiveTarget,
    skill: desktop ? undefined : options.skill,
    cwd: effectiveCwd,
  });
  const effectiveModel = desktop ? '' : options.model || (['codex','opencode','dsh','claude'].includes(resolvedProvider) ? '' : selectModel(options.task, resolvedProvider));
  // fallback 续跑时继承原链单向消费；首次启动按 provider 重建链
  const fallbackChain = options.fallbackChain ?? getFallbackChain(resolvedProvider);
  // fallback 续跑复用同一 runId：输出缓冲与前端轮询连续，不被回退打断
  const runId = options.runId ?? randomUUID();

  const launchInfo: LaunchResult = {
    mode,
    runId,
    task: options.task,
    provider: resolvedProvider,
    providerName: (getConsoleProviderProfiles() as Record<string, { name?: string }>)[resolvedProvider]?.name ||
      getProviderProfiles()[resolvedProvider]?.name || resolvedProvider,
    model: effectiveModel,
    taskType: converted.taskType,
    taskLabel: converted.taskLabel,
    taskIcon: converted.taskIcon,
    prompt: desktop || ['codex','opencode'].includes(resolvedProvider) ? options.task : converted.prompt,
    target: effectiveTarget,
    cwd: effectiveCwd,
    skill: desktop ? '' : options.skill || '',
    fallbackChain,
    createdAt: new Date().toISOString(),
  };

  const oldOutput = runOutputs.get(runId);
  if (oldOutput) oldOutput.status = 'running';
  else {
    if (runOutputs.size >= 128) {
      const completed = [...runOutputs].find(([, output]) => output.status !== 'running');
      if (completed) runOutputs.delete(completed[0]);
    }
    runOutputs.set(runId, { lines: [], first: 0, status: 'running' });
  }

  emitEvent({ type: 'agent:launch', ...launchInfo });

  stmts.insertHistory({
    type: 'agent',
    title: `${converted.taskIcon} ${converted.taskLabel}: ${resolvedProvider}`,
    description: `${options.task.substring(0, 100)} → ${resolvedProvider}${effectiveModel ? '/' + effectiveModel : ''}`,
    agentId: runId,
    filePath: '',
  });

  if (resolvedProvider === 'hermes') {
    return launchHermes(launchInfo);
  }
  return launchAgent(launchInfo, { account:options.account, steps: options.steps, name: options.name, pipelineId: options.pipelineId ?? null });
}

function launchAgent(info: LaunchResult, opts: { account?: string; steps?: string[]; name?: string; pipelineId?: string | null }): LaunchResult {
  const agentId = agentRunner.createAgent({
    name: opts.name || `${info.taskIcon} ${info.taskLabel}:${info.provider}`,
    provider: info.provider,
    description: info.task,
    target: info.target,
    cwd: info.cwd,
    prompt: info.prompt,
    steps: opts.steps || [],
    pipelineId: opts.pipelineId || null,
  });

  stmts.saveRun({ runId: info.runId, agentId, mode: info.mode ?? 'external', model: info.model });
  agentToRun.set(agentId, info.runId);

  processRegistry.register(info.runId, {
    type: 'agent',
    provider: info.provider,
    process: agentRunner.activeProcesses.get(agentId),
    kill: info.provider === 'workbuddy' ? null : () => agentRunner.stopAgent(agentId),
    task: info.task,
    taskType: info.taskType,
    taskLabel: info.taskLabel,
    taskIcon: info.taskIcon,
    model: info.model,
    cwd: info.cwd,
    target: info.target,
    skill: info.skill,
    fallbackChain: info.fallbackChain,
    metadata: { agentId, name: opts.name ?? null, steps: opts.steps ?? [], pipelineId: opts.pipelineId ?? null },
  });

  if (info.provider === 'workbuddy') void launchWorkBuddy(agentId, info.task);
  else {
    try {
      agentRunner.startAgent(agentId, { account:opts.account, model: info.model, previewRunId: info.mode === 'preview' ? info.runId : undefined });
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Failed to start the task.';
      stmts.updateAgentStatus({ id: agentId, status: 'error', progress: 0, currentStep: 0, finishedAt: new Date().toISOString(), tokenUsage: 0 });
      stmts.insertLog({ agentId, type: 'error', content: error, structured: '{}' });
      emitEvent({ type: 'agent:error', agentId, error });
    }
  }

  const proc = agentRunner.activeProcesses.get(agentId);
  if (proc) {
    const entry = processRegistry.get(info.runId);
    if (entry) {
      entry.process = proc;
      entry.pid = proc.pid ?? null;
    }
  }

  const result: LaunchResult = { ...info, agentId };
  emitEvent({ type: 'agent:started', ...result });
  emitEvent({ type: 'unified:started', ...result });
  return result;
}

async function launchWorkBuddy(agentId: string, task: string): Promise<void> {
  stmts.updateAgentStatus({ id: agentId, status: 'running', progress: 0, currentStep: 0, finishedAt: null, tokenUsage: 0 });
  let status: string;
  let text: string;
  try {
    const reply = await runWorkBuddyMessage(task, (messageId) => {
      stmts.insertLog({ agentId, type: 'status', content: 'WorkBuddy accepted the message.', structured: JSON.stringify({ messageId }) });
      emitEvent({ type: 'agent:output', agentId, data: 'WorkBuddy accepted the message.' });
    });
    ({ status, text } = reply);
  } catch (err) {
    status = 'error';
    text = err instanceof Error ? err.message : 'The WorkBuddy desktop assistant is unavailable.';
  }
  stmts.insertLog({ agentId, type: status === 'completed' ? 'stdout' : 'status', content: text, structured: '{}' });
  stmts.updateAgentStatus({ id: agentId, status, progress: status === 'completed' ? 100 : 0, currentStep: 0, finishedAt: new Date().toISOString(), tokenUsage: 0 });
  stmts.insertHistory({
    type: 'agent', title: 'WorkBuddy: ' + status, description: text.slice(0, 200), agentId, filePath: '',
  });
  emitEvent({ type: 'agent:output', agentId, data: text });
  emitEvent({ type: 'agent:complete', agentId, status });
}

function launchHermes(info: LaunchResult): LaunchResult {
  const proc = hermesAdapter.launchHermes(info.prompt, {
    model: info.model,
    skill: info.skill,
    cwd: info.cwd,
  });

  processRegistry.register(info.runId, {
    type: 'hermes',
    provider: 'hermes',
    pid: proc.pid,
    kill: proc.kill,
    task: info.task,
    taskType: info.taskType,
    taskLabel: info.taskLabel,
    taskIcon: info.taskIcon,
    model: info.model,
    cwd: info.cwd,
    target: info.target,
    skill: info.skill,
    fallbackChain: info.fallbackChain,
  });

  proc.onOutput((data) => {
    appendOutput(info.runId, data);
    emitEvent({ type: 'unified:output', runId: info.runId, provider: 'hermes', data });
  });
  proc.onError((data) => {
    emitEvent({ type: 'unified:error', runId: info.runId, provider: 'hermes', data });
  });
  proc.onClose((code) => {
    // fallback 复用 runId 后闭包里的 info.provider 已过期，以 registry 当前条目为准
    const entry = processRegistry.get(info.runId);
    const provider = entry?.provider ?? info.provider;
    const status = code === 0 ? 'completed' : 'error';
    const output = runOutputs.get(info.runId);
    if (output) output.status = status;
    processRegistry.updateStatus(info.runId, status, code ?? undefined);

    if (status === 'error') {
      const chain = entry?.fallbackChain ?? info.fallbackChain;
      if (entry && handleFallback(entry, chain)) {
        // 已回退：新 provider 以同一 runId 接管，由新 run 广播后续事件
      } else {
        processRegistry.unregister(info.runId);
        emitEvent({ type: 'unified:completed', runId: info.runId, provider, status, exitCode: code });
      }
    } else {
      processRegistry.unregister(info.runId);
      emitEvent({ type: 'unified:completed', runId: info.runId, provider, status, exitCode: code });
    }

    stmts.insertHistory({
      type: 'agent',
      title: `${info.taskIcon} ${info.taskLabel} ${status === 'completed' ? '完成' : '出错'}`,
      description: `hermes exit=${code}`,
      agentId: info.runId,
      filePath: '',
    });
  });

  const result: LaunchResult = { ...info, pid: proc.pid ?? undefined };
  emitEvent({ type: 'unified:started', ...result });
  return result;
}

/**
 * 链消费：返回 provider 在链中的下一个回退目标；链尾/不在链中返回 null（终止）。
 * 链单向推进，杜绝 claude↔codex 互指造成的无限循环。
 */
export function nextFallbackProvider(chain: string[], provider: string): string | null {
  const idx = chain.indexOf(provider);
  if (idx === -1 || idx + 1 >= chain.length) return null;
  return chain[idx + 1];
}

/**
 * 失败回退：沿原链单向推进并复用同一 runId 重启任务。
 * 返回 true 表示已触发回退；false 表示链已尽，调用方负责清理并广播 unified:completed。
 */
function handleFallback(entry: RegistryEntry, chain: string[]): boolean {
  const nextProvider = nextFallbackProvider(chain, entry.provider);
  if (!nextProvider) return false;

  // 移除旧条目；新 provider 以同一 runId 重新注册，输出缓冲与前端轮询连续
  processRegistry.unregister(entry.id);
  emitEvent({ type: 'unified:fallback', runId: entry.id, fromProvider: entry.provider, toProvider: nextProvider });

  const newModel = selectModel(entry.task, nextProvider);

  const relaunched = launch({
    task: entry.task,
    provider: nextProvider,
    model: newModel,
    target: entry.target,
    cwd: entry.cwd,
    skill: entry.skill,
    name: entry.metadata?.name as string | undefined,
    steps: entry.metadata?.steps as string[] | undefined,
    pipelineId: entry.metadata?.pipelineId as string | null | undefined,
    runId: entry.id,
    fallbackChain: chain,
  });
  // 重启被拒（如并发上限）或成功：都算“尝试过回退”，链终止收尾交给调用方
  return !relaunched.error;
}

export function abort(runId: string): boolean {
  const entry = processRegistry.get(runId);
  if (!entry) return false;
  const killed = processRegistry.kill(runId);
  if (killed && entry.type === 'hermes') {
    emitEvent({ type: 'unified:completed', runId, provider: entry.provider, status: 'stopped', exitCode: -1 });
  }
  return killed;
}

export function getStatus(): Record<string, unknown> {
  return {
    registry: processRegistry.getStats(),
    providers: getProviderProfiles(),
    taskTypes: getTaskTypes(),
  };
}

export { processRegistry };
