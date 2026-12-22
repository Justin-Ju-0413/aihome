import { execFileSync, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import spawn from 'cross-spawn';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import { stmts } from './db';
import { getValues } from './settings';
import { emitEvent } from './events';
import { parseStructuredOutput, createJsonLineParser, detectStepProgress } from './agent-output';
import { createSnapshot, generateDiff } from './agent-snapshots';
import { getAgentDetail, type AgentRow } from './agent-queries';
import { failPipelineStep, updatePipelineProgress } from './agent-pipeline-progress';
import { consolePath, consoleTargets } from './workspace';
import { createPreview, previewTargets } from './preview';
import { taskCredentials } from '@/lib/center/profiles';
import { selectedContext } from './project-text';
import { trackActivity } from './launcher-activity';
import { HttpError } from '@/lib/api-response';
import { MonitoringCollector } from '@/lib/monitoring/collector';

/** 对外门面：进程生命周期 + 全量 re-export（API 面不变）。 */

// ---- re-export 子模块（保持既有 import { ... } from './agent-runner' 有效） ----
export { parseStructuredOutput, createJsonLineParser, detectStepProgress, type StructuredOutput } from './agent-output';
export { createSnapshot, generateDiff, computeSimpleDiff, rollbackFile } from './agent-snapshots';
export { getAgentDetail, listAgents, listActiveAgents, getSteps, getLogs, getDiffs, listPipelines, getPipeline, type AgentRow } from './agent-queries';
export { createPipeline, startPipeline } from './agent-pipelines';
export { updatePipelineProgress } from './agent-pipeline-progress';

/** Agent 执行器（原 agent-runner.js 移植，ws 广播改为内部事件总线） */

export const activeProcesses = new Map<string, ChildProcess>();

/** 用户主动停止的 agent：close 晚到时不得把 stopped 覆盖为 completed/error */
const stopRequested = new Set<string>();

/** agentId -> 正在进行的监控记录 id；启动时登记，完成/失败/停止时结案，保证每次执行只记一次 */
const activeInvocations = new Map<string, string>();

function beginInvocation(agent: AgentRow): void {
  try {
    const id = MonitoringCollector.startInvocation({
      agentId: String(agent.id),
      agentName: agent.name,
      metadata: { provider: agent.provider },
    });
    activeInvocations.set(String(agent.id), id);
  } catch (err) {
    console.error('Failed to record monitoring invocation start:', err);
  }
}

function finishInvocation(agentId: string, success: boolean, error?: string): void {
  const id = activeInvocations.get(agentId);
  if (!id) return;
  activeInvocations.delete(agentId);
  try {
    MonitoringCollector.endInvocation(id, success, error);
  } catch (err) {
    console.error('Failed to record monitoring invocation end:', err);
  }
}

export function createAgent(input: {
  name: string;
  provider: string;
  description?: string;
  target?: string;
  cwd?: string;
  prompt?: string;
  steps?: string[];
  pipelineId?: string | null;
  pipelineOrder?: number;
  nextAgentId?: string | null;
}): string {
  const id = randomUUID();
  const totalSteps = input.steps?.length || 0;

  stmts.insertAgent({
    id, name: input.name, provider: input.provider,
    status: 'pending',
    description: input.description || '',
    target: input.target || '',
    cwd: input.provider === 'workbuddy' ? '' : consolePath(input.cwd, { directory: true }),
    prompt: input.prompt || '',
    totalSteps,
    pipelineId: input.pipelineId || null,
    pipelineOrder: input.pipelineOrder || 0,
    nextAgentId: input.nextAgentId || null,
  });

  if (input.steps) {
    input.steps.forEach((s, i) => {
      stmts.insertStep({ agentId: id, stepNum: i + 1, name: s, status: 'pending' });
    });
  }

  stmts.insertHistory({
    type: 'agent', title: `${input.name} 已创建`,
    description: `Provider: ${input.provider}, Target: ${input.target || 'N/A'}`,
    agentId: id, filePath: '',
  });

  return id;
}

export function startAgent(agentId: string, options: { account?:string; model?: string; previewRunId?: string } = {}): number {
  const agent = stmts.getAgent(agentId) as AgentRow | undefined;
  if (!agent) throw new HttpError(404, 'Agent not found.');
  if (agent.provider === 'workbuddy') throw new HttpError(409, 'Send a new message from the WorkBuddy task panel.');
  // 并发保护：同一 agent 已在运行时不重复 spawn（否则前一个进程失去引用成孤儿）
  if (activeProcesses.has(agentId)) {
    throw new HttpError(409, 'This task is already running.');
  }

  if (!['codex', 'opencode', 'dsh', 'claude', 'zcode'].includes(agent.provider)) throw new HttpError(400, 'Unsupported agent provider.');
  if (!agent.cwd) throw new HttpError(400, 'Choose a workspace for this task.');
  const cwd = consolePath(agent.cwd, { directory: true });
  const previewId = agent.provider === 'codex' ? options.previewRunId : undefined;
  const connection = options.account && options.account !== 'local'
    ? taskCredentials({ tool:agent.provider, account:options.account, model:options.model??'' }) : null;
  if(agent.provider==='opencode' && !(connection?.model || options.model)) throw new HttpError(400,'Select an OpenCode model.');
  const targets = previewId ? previewTargets(cwd, agent.target) : consoleTargets(agent.target || '', cwd);
  const context = !previewId && agent.provider === 'codex' ? selectedContext(cwd, targets) : '';
  const filesToSnapshot = targets.filter((file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile());

  stmts.updateAgentStatus({
    id: agentId, status: 'running', progress: 0, currentStep: 0, finishedAt: null, tokenUsage: 0,
  });

  stmts.insertLog({ agentId, type: 'status', content: 'Agent started', structured: '{}' });
  stmts.insertHistory({
    type: 'agent', title: `${agent.name} 启动`, description: agent.description, agentId, filePath: '',
  });

  emitEvent({ type: 'agent:start', agentId, agent: getAgentDetail(agentId) });

  const vals = getValues();

  const trackedFiles = agent.provider !== 'codex' && vals['agent.snapshot_on_start'] !== 'false'
    ? filesToSnapshot.filter(fp => createSnapshot(agentId, fp) !== null) : [];

  const cmd = agent.provider === 'opencode' ? vals['connection.opencode_path'] || 'opencode' : agent.provider === 'claude'
    ? (vals['connection.claude_path'] || 'claude')
    : agent.provider === 'zcode'
      ? (vals['connection.zcode_path'] || 'zcode')
      : agent.provider === 'dsh'
        ? (vals['connection.dsh_path'] || 'dsh')
        : (vals['connection.codex_path'] || 'codex');
  const preview = previewId ? createPreview(cwd, targets) : null;
  const chosen = connection?.model || options.model;
  const args = agent.provider === 'opencode'
    ? ['run','--standalone','--format','json','--model',chosen!]
    : buildArgs(agent, targets, chosen, !!preview);
  if(connection?.args.length) args.splice(args.length - 1,0,...connection.args);
  const prompt = preview ? preview.instructions + '\nTask: ' + agent.prompt : agent.provider === 'codex'
    ? ['Read-only review. Inspect the project and provide recommendations. Do not write files or deploy.', ...targets, context, agent.prompt].join('\n')
    : ['dsh','opencode'].includes(agent.provider) && targets.length
      ? [agent.prompt, 'Selected project files:', ...targets].join('\n')
      : agent.prompt;
  const env: NodeJS.ProcessEnv = { ...process.env, FORCE_COLOR: '0' };
  delete env.AIHOME_WORKBUDDY_CLIENT_SECRET;
  delete env.AIHOME_WORKBENCH_ENC_KEY;
  if (preview) {
    for (const key of Object.keys(env)) {
      if (/^(AIHOME_|PWD$|OLDPWD$|INIT_CWD$|npm_)/i.test(key)) delete env[key];
    }
    env.TEMP = env.TMP = env.TMPDIR = preview.scratch;
  }
  delete env.AIHOME_TASK_TOKEN;
  if (connection) Object.assign(env, connection.env);
  const redact = (line:string) => connection ? line.split(connection.env.AIHOME_TASK_TOKEN).join('[redacted]') : line;
  beginInvocation(agent);
  let proc: ReturnType<typeof spawn>;
  try {
    proc = spawn(cmd, args, { cwd: preview?.stage ?? cwd, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  } catch (err) {
    preview?.clean();
    recordSpawnFailure(agent, err);
    return -1;
  }

  activeProcesses.set(agentId, proc);
  trackActivity('agent', agentId, true);

  let stepIndex = 0;
  let tokenCount = 0;
  let metered = false;
  let finalized = false;
  let timedOut = false;
  let turnFailed = false;
  let previewReply = '';
  let exitTimer: ReturnType<typeof setTimeout> | undefined;
  const stdout = new StringDecoder('utf8');
  const stderr = new StringDecoder('utf8');
  const steps = stmts.getSteps(agentId);
  const totalSteps = steps.length || 1;

  // 流式行解析：chunk 可能切断 JSON 行，按换行重装完整行后再解析
  const structuredParser = createJsonLineParser((input) => {
    const line=redact(input);
    if (connection && !preview) stmts.insertLog({agentId,type:'stdout',content:line,structured:'{}'});
    if (agent.provider==='opencode') {
      try {
        const event=JSON.parse(line);
        if (typeof event.sessionID==='string')stmts.meter(agentId,event.sessionID,null);
        if (event.type==='text' && typeof event.part?.text==='string') stmts.setReply(agentId,event.part.text);
        if(event.type==='error')turnFailed=true;
      } catch { /* unstructured CLI message */ }
    }
    if (!preview) emitEvent({ type: 'agent:output', agentId, data: line });
    if (line.trim().startsWith('{')) {
      if (agent.provider === 'codex') {
        let event;
        try { event = JSON.parse(line); } catch { /* keep plain text output */ }
        const reported=event?.model??event?.turn?.model;
        const actual=typeof reported==='string' && /^[\w.:/-]{1,128}$/.test(reported) ? reported : null;
        if (event?.type==='thread.started' && typeof event.thread_id==='string')stmts.meter(agentId,event.thread_id,actual);
        if(event?.type==='turn.completed' && Number.isFinite(event.usage?.input_tokens) && Number.isFinite(event.usage?.output_tokens)){
          const u=event.usage;
          stmts.meter(agentId,null,actual,{input:u.input_tokens,output:u.output_tokens,cached:u.cached_input_tokens??0});
          metered=true;tokenCount=u.input_tokens+u.output_tokens;
        }else if(actual)stmts.meter(agentId,null,actual);
        if (event?.type === 'item.completed' && event.item?.type === 'agent_message' && typeof event.item.text === 'string') {
          if (preview) previewReply = event.item.text;
          else stmts.setReply(agentId, event.item.text);
        }
        if (event?.type === 'turn.failed') turnFailed = true;
        if (preview && event?.type) {
          // Keep candidate file bodies out of the event stream and general history.
          const content = [event.type, event.item?.type].filter(Boolean).join(' · ');
          stmts.insertLog({ agentId, type: 'status', content, structured: '{}' });
          emitEvent({ type: 'agent:output', agentId, data: content });
        }
        if (event?.type === 'turn.completed' && !exitTimer && !finalized) {
          exitTimer = setTimeout(() => {
            if (finalized || stopRequested.has(agentId)) return;
            timedOut = true;
            const sent = proc.exitCode != null || terminate(proc);
            // Sending a signal does not mean the process and its pipes closed.
            // Only finish on close, so Q cannot orphan a delayed CLI or its preview.
            if (!finalized) markStopPending(agentId, sent
              ? 'Codex returned a result. Waiting for the CLI process tree to close.'
              : 'CLI did not exit and the process tree could not be stopped.');
          }, 15_000);
        }
      }
      const parsed = parseStructuredOutput(line, agent.provider);
      if (parsed.tools.length > 0 || parsed.edits.length > 0) {
        stmts.insertLog({
          agentId, type: 'structured', content: JSON.stringify(parsed),
          structured: JSON.stringify(parsed),
        });
        emitEvent({ type: 'agent:structured', agentId, data: parsed });
      }
    }
    detectStepProgress(line, steps, stepIndex, agentId, (newIdx) => { stepIndex = newIdx; });
  });

  proc.stdout?.on('data', (data: Buffer) => {
    const text = stdout.write(data);
    if (!text || finalized || timedOut || stopRequested.has(agentId)) return;
    if (!preview && !connection) stmts.insertLog({ agentId, type: 'stdout', content: text, structured: '{}' });

    structuredParser(text);
    if (!metered) tokenCount += Math.ceil(text.length / 4);

    const maxProgress = parseInt(vals['agent.max_running_progress'] || '95');
    const progress = Math.min(maxProgress, ((stepIndex + 0.5) / totalSteps) * 100);
    stmts.updateAgentStatus({
      id: agentId, status: 'running', progress, currentStep: stepIndex, finishedAt: null, tokenUsage: tokenCount,
    });

  });

  proc.stderr?.on('data', (data: Buffer) => {
    const text = connection ? 'Provider diagnostic suppressed for credential safety.' : stderr.write(data);
    if (!text || finalized || timedOut || stopRequested.has(agentId)) return;
    if (/MISSING_CREDENTIAL|not logged in|unauthorized|authentication failed/i.test(text)) {
      emitEvent({ type: 'agent:stderr', agentId, data: 'Sign in with ' + agent.provider + ' in a terminal, then retry.' });
    }
    stmts.insertLog({ agentId, type: 'stderr', content: text, structured: '{}' });
    emitEvent({ type: 'agent:stderr', agentId, data: text });
  });

  const finish = (code: number | null) => {
    if (finalized) return;
    finalized = true;
    clearTimeout(exitTimer);
    activeProcesses.delete(agentId);
    trackActivity('agent', agentId, false);
    if (!stopRequested.has(agentId)) structuredParser(stdout.end() + '\n');
    // 用户主动停止：SIGTERM 已发、状态已置 stopped，close 晚到时保持 stopped
    if (stopRequested.has(agentId)) {
      stopRequested.delete(agentId);
      finishInvocation(agentId, false, 'stopped');
      stmts.updateAgentStatus({ id: agentId, status: 'stopped', progress: 0, currentStep: 0,
        finishedAt: new Date().toISOString(), tokenUsage: 0 });
      preview?.clean();
      stmts.insertLog({ agentId, type: 'status', content: 'Agent stopped by user', structured: '{}' });
      stmts.insertHistory({
        type: 'agent', title: agent.name + ' 已停止',
        description: 'Stopped by user', agentId, filePath: '',
      });
      trackedFiles.forEach((fp) => generateDiff(agentId, fp));
      emitEvent({ type: 'agent:complete', agentId, status: 'stopped', agent: getAgentDetail(agentId) });
      if (agent.pipeline_id) updatePipelineProgress(agent.pipeline_id);
      return;
    }
    let finalStatus = timedOut ? 'unconfirmed' : code === 0 && !turnFailed ? 'completed' : 'error';
    if (preview && previewId) {
      try {
        if (finalStatus === 'completed') preview.finish(previewId, agentId, previewReply);
      } catch (err) {
        finalStatus = 'error';
        const content = err instanceof HttpError ? err.message : 'Unable to prepare the preview.';
        stmts.insertLog({ agentId, type: 'error', content, structured: '{}' });
        emitEvent({ type: 'agent:stderr', agentId, data: content });
      } finally {
        preview.clean();
      }
    }
    const allSteps = stmts.getSteps(agentId);

    allSteps.forEach((s, i) => {
      if (i <= stepIndex) stmts.updateStep({ agentId, stepNum: Number(s.step_num), status: 'done' });
    });

    stmts.updateAgentStatus({
      id: agentId, status: finalStatus, progress: 100,
      currentStep: allSteps.length, finishedAt: new Date().toISOString(), tokenUsage: tokenCount,
    });
    finishInvocation(agentId, finalStatus === 'completed', finalStatus === 'completed' ? undefined : finalStatus);

    trackedFiles.forEach((fp) => generateDiff(agentId, fp));

    stmts.insertLog({ agentId, type: 'status', content: `Agent ${finalStatus} with code ${code}`, structured: '{}' });
    stmts.insertHistory({
      type: 'agent',
      title: `${agent.name} ${timedOut ? '待核对' : finalStatus === 'completed' ? '完成' : '出错'}`,
      description: `Exit code: ${code}, Tokens: ~${tokenCount}`,
      agentId, filePath: '',
    });

    emitEvent({ type: 'agent:complete', agentId, status: finalStatus, agent: getAgentDetail(agentId) });

    if (finalStatus === 'completed' && agent.next_agent_id) {
      const stepDelay = parseInt(vals['agent.pipeline_step_delay'] || '500');
      trackActivity('advance', agentId, true);
      setTimeout(() => {
        try {
          startAgent(agent.next_agent_id!);
          emitEvent({ type: 'pipeline:advance', fromAgentId: agentId, toAgentId: agent.next_agent_id });
        } catch (err) {
          if (agent.pipeline_id) failPipelineStep(agent.pipeline_id, agent.next_agent_id!, err);
          else emitEvent({ type: 'pipeline:error', error: (err as Error).message });
        } finally {
          trackActivity('advance', agentId, false);
        }
      }, stepDelay);
    }

    if (agent.pipeline_id) {
      updatePipelineProgress(agent.pipeline_id);
    }
  };
  proc.on('close', finish);

  proc.on('error', (err) => {
    if (finalized || stopRequested.has(agentId) || timedOut) return;
    finalized = true;
    clearTimeout(exitTimer);
    activeProcesses.delete(agentId);
    trackActivity('agent', agentId, false);
    preview?.clean();
    recordSpawnFailure(agent, err);
  });

  proc.stdin?.on('error', () => {}); // An early CLI exit can close the pipe before the prompt is written.
  proc.stdin?.end(['codex','dsh','opencode'].includes(agent.provider) ? prompt : undefined, 'utf8');

  return proc.pid ?? -1;
}

function recordSpawnFailure(agent: AgentRow, err: unknown): void {
  const agentId = String(agent.id);
  const error = (err as NodeJS.ErrnoException).code === 'ENOENT'
    ? `${agent.provider} CLI was not found. Set its executable path in Console settings.`
    : `Could not start ${agent.provider}: ${err instanceof Error ? err.message : 'process error'}`;
  finishInvocation(agentId, false, error);
  stmts.updateAgentStatus({
    id: agentId, status: 'error', progress: 0, currentStep: 0, finishedAt: new Date().toISOString(), tokenUsage: 0,
  });
  stmts.insertLog({ agentId, type: 'error', content: error, structured: '{}' });
  stmts.insertHistory({ type: 'agent', title: `${agent.name} 启动失败`, description: error, agentId, filePath: '' });
  emitEvent({ type: 'agent:error', agentId, error });
  if (agent.pipeline_id) updatePipelineProgress(agent.pipeline_id);
}

function markStopPending(agentId: string, content: string) {
  stmts.updateAgentStatus({ id: agentId, status: 'unconfirmed', progress: 0, currentStep: 0, finishedAt: null, tokenUsage: 0 });
  stmts.insertLog({ agentId, type: 'status', content, structured: '{}' });
  emitEvent({ type: 'agent:stop-pending', agentId, data: content });
}

export function stopAgent(agentId: string): boolean {
  const proc = activeProcesses.get(agentId);
  if (proc && !stopRequested.has(agentId)) {
    stopRequested.add(agentId);
    if (!terminate(proc)) {
      stopRequested.delete(agentId);
      emitEvent({ type: 'agent:stderr', agentId, data: 'Cannot stop this process tree. The task is still active.' });
      return false;
    }
    // A Windows wrapper may exit while a descendant still holds its pipes.
    // Keep the exit interlock until close, and surface an unconfirmed stop.
    const deadline = setTimeout(() => {
      if (!stopRequested.has(agentId) || activeProcesses.get(agentId) !== proc) return;
      markStopPending(agentId, 'Stop requested, waiting for the CLI process tree to close.');
    }, 5000);
    deadline.unref();
    proc.once('close', () => clearTimeout(deadline));
    stmts.updateAgentStatus({
      id: agentId, status: 'stopped', progress: 0, currentStep: 0,
      finishedAt: new Date().toISOString(), tokenUsage: 0,
    });
    emitEvent({ type: 'agent:stopped', agentId });
    return true;
  }
  return false;
}

function terminate(proc: ChildProcess): boolean {
  try {
    if (process.platform === 'win32' && proc.pid && proc.exitCode === null) {
      const taskkill = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
      execFileSync(taskkill, ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true, timeout: 4000, stdio: 'ignore' });
      return true;
    }
    return proc.kill('SIGTERM');
  } catch {
    // Do not kill just the wrapper if the OS refused a tree-wide stop.
    return false;
  }
}

function buildArgs(agent: AgentRow, targets: string[], model?: string, preview = false): string[] {
  if (agent.provider === 'claude') {
    const args = ['-p', '--verbose', '--output-format', 'stream-json'];
    if(model)args.push('--model',model);
    if (agent.prompt) args.push(agent.prompt);
    for (const target of targets) args.push('--add-dir', target);
    return args;
  }
  if (agent.provider === 'zcode') {
    // ZCode CLI 兼容 Claude Code 风格参数；实际路径可在设置中覆盖。
    const args = ['-p', '--verbose', '--output-format', 'stream-json'];
    if (agent.prompt) args.push(agent.prompt);
    for (const target of targets) args.push('--add-dir', target);
    return args;
  }
  if (agent.provider === 'dsh') {
    return ['--profile', 'headless', '--json', '-'];
  }
  return ['exec', '--json', '--sandbox', preview ? 'workspace-write' : 'read-only', '--ignore-user-config', '--ephemeral', '--skip-git-repo-check', ...(model ? ['--model', model] : []), '-'];
}
