import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

vi.mock('cross-spawn', () => ({ default: vi.fn() }));

import spawn from 'cross-spawn';
import { activeProcesses, createAgent, startAgent, stopAgent } from '../agent-runner';
import { createPipeline, startPipeline } from '../agent-pipelines';
import { getDb, resetDbForTests, stmts } from '../db';
import { getInvocations, getMetrics } from '@/lib/monitoring/database';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-runner-test-'));

function fakeProc() {
  const p = new EventEmitter() as EventEmitter & {
    pid: number; kill: ReturnType<typeof vi.fn>; stdout: EventEmitter; stderr: EventEmitter;
    stdin: { on: ReturnType<typeof vi.fn>; end: ReturnType<typeof vi.fn> };
  };
  p.pid = 4242;
  p.kill = vi.fn(() => true);
  p.stdout = new EventEmitter();
  p.stderr = new EventEmitter();
  p.stdin = { on: vi.fn(), end: vi.fn() };
  return p;
}

beforeEach(() => {
  resetDbForTests();
  process.env.AIHOME_FV_DB = path.join(TMP, 'runner.db');
  process.env.AIHOME_FV_LEGACY_DB = path.join(TMP, 'no-legacy.db');
  delete (globalThis as Record<string, unknown>)['__fvInitDone__'];
  vi.mocked(spawn).mockReset();
});

afterEach(() => {
  resetDbForTests();
  delete process.env.AIHOME_FV_DB;
  delete process.env.AIHOME_FV_LEGACY_DB;
  delete (globalThis as Record<string, unknown>)['__fvInitDone__'];
});

describe('stopAgent vs close race', () => {
  it('keeps status stopped after close fires late (not overwritten to completed)', () => {
    const proc = fakeProc();
    vi.mocked(spawn).mockReturnValue(proc as never);

    const id = createAgent({ name: 't1', provider: 'codex', prompt: 'hi' });
    startAgent(id);
    expect(stmts.getAgent(id)?.status).toBe('running');

    // 用户停止：SIGTERM 已发，状态置 stopped
    expect(stopAgent(id)).toBe(true);
    expect(stmts.getAgent(id)?.status).toBe('stopped');
    proc.stdout.emit('data', Buffer.from('late output'));
    expect(stmts.getAgent(id)?.status).toBe('stopped');
    expect(() => startAgent(id)).toThrow();

    // 进程随后真正退出（close 晚到）——状态必须保持 stopped，不得被覆盖为 completed/error
    proc.emit('close', 0);
    expect(stmts.getAgent(id)?.status).toBe('stopped');
  });

  it('uses read-only Codex and retains the answer on a stalled exit', () => {
    vi.useFakeTimers();
    try {
      const proc = fakeProc();
      vi.mocked(spawn).mockReturnValue(proc as never);
      const id = createAgent({ name: 'review', provider: 'codex', prompt: 'hi' });
      stmts.saveRun({ runId: 'stalled', agentId: id, mode: 'read-only', model: '' });
      startAgent(id);
      expect(vi.mocked(spawn).mock.calls[0][1]).toContain('read-only');
      const message = Buffer.from(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: '测试' } }) + '\n');
      const n = message.indexOf('测') + 1;
      proc.stdout.emit('data', message.subarray(0, n));
      proc.stdout.emit('data', message.subarray(n));
      vi.advanceTimersByTime(20_000);
      expect(proc.kill).not.toHaveBeenCalled();
      proc.stdout.emit('data', Buffer.from('{"type":"turn.completed"}\n'));
      vi.advanceTimersByTime(15_000);
      expect(proc.kill).toHaveBeenCalledTimes(1);
      expect(activeProcesses.has(id)).toBe(true);
      expect(stmts.getAgent(id)).toMatchObject({ status: 'unconfirmed', finished_at: null });
      expect(() => startAgent(id)).toThrow(/already running/);
      proc.emit('close', 0);
      expect(activeProcesses.has(id)).toBe(false);
      expect(stmts.runs('stalled')[0]).toMatchObject({ status: 'unconfirmed', reply: '测试' });
    } finally { vi.useRealTimers(); }
  });

  it('includes resolved targets on DSH stdin', () => {
    const proc = fakeProc();
    vi.mocked(spawn).mockReturnValue(proc as never);
    const id = createAgent({ name: 'read', provider: 'dsh', target: 'sample-agents', prompt: 'review this' });
    startAgent(id);
    const target = fs.realpathSync(path.join(String(stmts.getAgent(id)?.cwd), 'sample-agents'));
    expect(proc.stdin.end).toHaveBeenCalledWith('review this\nSelected project files:\n' + target, 'utf8');
    proc.emit('close', 0);
  });

  it.each([0, 1])('finalizes the pipeline if workspace validation fails at step %i', index => {
    vi.useFakeTimers();
    try {
      const proc = fakeProc();
      vi.mocked(spawn).mockReturnValue(proc as never);
      const pipeline = createPipeline({ name: 'check', agents: [{ provider: 'codex' }, { provider: 'codex' }] });
      const steps = JSON.parse(String(stmts.getPipeline(pipeline)?.agent_ids)) as string[];
      getDb().prepare('UPDATE agents SET cwd = ? WHERE id = ?').run(TMP, steps[index]);
      if (index === 0) expect(() => startPipeline(pipeline)).toThrow();
      else {
        startPipeline(pipeline);
        proc.emit('close', 0);
        vi.advanceTimersByTime(1000);
      }
      expect(stmts.getAgent(steps[index])?.status).toBe('error');
      expect(stmts.getPipeline(pipeline)).toMatchObject({ status: 'error', current_index: index, finished_at: expect.any(String) });
      expect(spawn).toHaveBeenCalledTimes(index);
    } finally { vi.useRealTimers(); }
  });

  it('reports a delayed stop while pipes remain open and recovers on close', () => {
    vi.useFakeTimers();
    try {
      const proc = fakeProc();
      vi.mocked(spawn).mockReturnValue(proc as never);
      const id = createAgent({ name: 'slow', provider: 'codex' });
      startAgent(id);
      expect(stopAgent(id)).toBe(true);
      vi.advanceTimersByTime(5000);
      expect(stmts.getAgent(id)?.status).toBe('unconfirmed');
      proc.emit('close', 1);
      expect(stmts.getAgent(id)?.status).toBe('stopped');
    } finally { vi.useRealTimers(); }
  });

  it('normal exit still marks completed when not stopped', () => {
    const proc = fakeProc();
    vi.mocked(spawn).mockReturnValue(proc as never);

    const id = createAgent({ name: 't2', provider: 'codex', prompt: 'hi' });
    startAgent(id);
    proc.emit('close', 0);
    expect(stmts.getAgent(id)?.status).toBe('completed');
  });

  it('spawns zcode and dsh providers with configured commands', () => {
    const proc = fakeProc();
    vi.mocked(spawn).mockReturnValue(proc as never);

    const zid = createAgent({ name: 'z', provider: 'zcode', prompt: 'hello' });
    startAgent(zid);
    expect(vi.mocked(spawn)).toHaveBeenLastCalledWith(
      'zcode',
      expect.arrayContaining(['-p', 'hello']),
      expect.anything()
    );
    proc.emit('close', 0);
    expect(stmts.getAgent(zid)?.status).toBe('completed');

    const did = createAgent({ name: 'd', provider: 'dsh', prompt: 'world' });
    startAgent(did);
    expect(vi.mocked(spawn)).toHaveBeenLastCalledWith(
      'dsh',
      ['--profile', 'headless', '--json', '-'],
      expect.anything()
    );
    expect(proc.stdin.end).toHaveBeenLastCalledWith('world', 'utf8');
    proc.emit('close', 0);
    expect(stmts.getAgent(did)?.status).toBe('completed');
  });

  it('spawn error path marks error when not stopped', () => {
    const proc = fakeProc();
    vi.mocked(spawn).mockReturnValue(proc as never);

    const id = createAgent({ name: 't3', provider: 'codex', prompt: 'hi' });
    startAgent(id);
    proc.emit('error', new Error('ENOENT'));
    expect(stmts.getAgent(id)?.status).toBe('error');
  });

  it('records monitoring invocations for completed and failed runs', () => {
    const proc = fakeProc();
    vi.mocked(spawn).mockReturnValue(proc as never);
    const completed = createAgent({ name: 'mon-ok', provider: 'codex', prompt: 'hi' });
    startAgent(completed);
    proc.emit('close', 0);
    expect(getMetrics(completed)[0]).toMatchObject({
      agentId: completed, agentName: 'mon-ok', invocations: 1, successCount: 1, errorCount: 0,
    });
    expect(getInvocations().find((i) => i.agentId === completed)).toMatchObject({ status: 'success' });

    const failedProc = fakeProc();
    vi.mocked(spawn).mockReturnValue(failedProc as never);
    const failed = createAgent({ name: 'mon-fail', provider: 'codex', prompt: 'hi' });
    startAgent(failed);
    failedProc.emit('error', new Error('ENOENT'));
    expect(getMetrics(failed)[0]).toMatchObject({
      agentId: failed, invocations: 1, successCount: 0, errorCount: 1,
    });
  });

  it('rejects a second start of the same agent while running (no orphan)', () => {
    const proc = fakeProc();
    vi.mocked(spawn).mockReturnValue(proc as never);

    const id = createAgent({ name: 'dup', provider: 'codex', prompt: 'hi' });
    const pid1 = startAgent(id);
    expect(pid1).toBe(4242);
    expect(vi.mocked(spawn)).toHaveBeenCalledTimes(1);

    // 运行中再次启动必须被拒绝，且不产生第二个 spawn
    expect(() => startAgent(id)).toThrow();
    expect(vi.mocked(spawn)).toHaveBeenCalledTimes(1);

    // 进程结束后可再次启动
    proc.emit('close', 0);
    expect(stmts.getAgent(id)?.status).toBe('completed');
  });
});
