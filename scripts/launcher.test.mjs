import { claimSession } from './launcher-session.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { chmodSync, existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const win = process.platform === 'win32';
const host = '127.0.0.1';
const script = resolve('scripts/launch-local.mjs');

function launch(env, batch = false) {
  const child = batch && win
    ? spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'AIHome.cmd'], { env, windowsHide: true })
    : spawn(process.execPath, [script, '--no-open'], { cwd: env.AIHOME_CONFIG_DIR, env, windowsHide: true });
  let log = '';
  child.stdout.setEncoding('utf8').on('data', text => { log += text; });
  child.stderr.setEncoding('utf8').on('data', text => { log += text; });
  const closed = once(child, 'close');
  async function until(pattern, ms = 30_000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const match = pattern.exec(log);
      if (match) return match;
      if (child.exitCode !== null || child.signalCode) break;
      await wait(50);
    }
    throw new Error('Expected ' + pattern + '\n' + log);
  }
  return {
    until,
    send: line => child.stdin.write(line + '\n'),
    async exited(code) {
      const [exit] = await closed;
      assert.equal(exit, code, log);
    },
    async cleanup() {
      if (child.exitCode !== null || child.signalCode) return;
      if (child.stdin.writable) child.stdin.write('q\n');
      await Promise.race([closed, wait(1000)]);
      if (child.exitCode !== null || child.signalCode) return;
      if (win) {
        try { execFileSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); }
        catch { child.kill(); }
      } else child.kill('SIGKILL');
      await Promise.race([closed, wait(3000)]);
      if (child.exitCode === null && !child.signalCode) throw new Error('Launcher test process did not exit');
    },
  };
}

test('local launcher binds only loopback, reuses its own server and releases the port', { timeout: 90_000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'aihome-launch-'));
  const config = join(dir, 'configuration');
  const workspace = join(dir, '测试 project');
  mkdirSync(config);
  mkdirSync(workspace);
  const other = createServer((_req, res) => res.end('unrelated'));
  other.listen(0, host);
  await once(other, 'listening');
  const first = other.address().port;
  const env = {
    ...process.env, AIHOME_PORT: String(first), AIHOME_NO_OPEN: '1', AIHOME_NODE: process.execPath,
    AIHOME_CONFIG_DIR: config, AIHOME_FV_DB: join(dir, 'console.db'), AIHOME_FV_LEGACY_DB: join(dir, 'absent.db'),
    AIHOME_WORKBUDDY_CLIENT_ID: '', AIHOME_WORKBUDDY_CLIENT_SECRET: '', NEXT_TELEMETRY_DISABLED: '1',
  };
  const processes = [];
  const run = (custom = env, batch = false) => {
    const child = launch(custom, batch);
    processes.push(child);
    return child;
  };
  t.after(async () => {
    for (const child of processes) await child.cleanup();
    if (other.listening) other.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  });

  await t.test('rejects invalid ports without opening a browser', async () => {
    const invalid = run({ ...env, AIHOME_PORT: '65536' });
    await invalid.until(/AIHOME_PORT/);
    await invalid.exited(1);
  });

  const owner = run(env, true);
  const [, url] = await owner.until(/AIHome READY (http:\/\/127\.0\.0\.1:\d+\/\S*)/);
  const start = new URL(url);
  const api = (path, body, method = body ? 'POST' : 'GET') => fetch(start.origin + path, {
    method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  await t.test('chooses another port and opens onboarding for a new user', async () => {
    assert.notEqual(start.port, String(first));
    assert.equal(start.pathname, '/');
    const health = await api('/api/health');
    assert.equal((await health.json()).ok, true);
    assert.match(health.headers.get('x-aihome-instance'), /^[a-f0-9-]{36}$/);
    assert.equal(new URL((await api('/')).url).pathname, '/onboarding');
    assert.equal(await (await fetch('http://' + host + ':' + first)).text(), 'unrelated');
  });

  await t.test('reuses the existing instance even after the preferred port becomes free', async () => {
    await new Promise(done => other.close(done));
    const second = run();
    const [, existing] = await second.until(/AIHome REUSED (\S+)/);
    assert.equal(existing, url);
    await second.exited(0);
    owner.send('o');
    await owner.until(/AIHome REUSED /);
  });

  writeFileSync(join(config, 'config.json'), JSON.stringify({
    name: 'Test', paths: [workspace], groups: [{ id: 'default', name: 'Default', color: '#888888' }],
  }));
  await t.test('declines exit during a local CLI task and can be stopped after abort', async () => {
    const cli = join(dir, win ? 'demo.cmd' : 'demo');
    // If a runner is interrupted the fixture must not stay alive indefinitely.
    writeFileSync(join(dir, 'stub.mjs'), "console.log('launcher-active'); setTimeout(() => process.exit(1), 12000);\n");
    writeFileSync(cli, win ? '@echo off\r\nnode "%~dp0stub.mjs" %*\r\n' : '#!/bin/sh\nexec node "$(dirname "$0")/stub.mjs" "$@"\n');
    chmodSync(cli, 0o755);
    assert.equal((await api('/api/fv/settings/connection.codex_path', { value: cli }, 'PUT')).status, 200);
    assert.equal((await (await api('/api/fv/settings/connection.codex_path')).json()).value, cli);
    const run = await (await api('/api/fv/run', { task: 'launcher fixture', provider: 'codex', cwd: workspace })).json();
    assert.ok(run.runId);
    const output = () => api('/api/fv/runs/' + run.runId + '/output').then(res => res.json());
    for (let i = 0; i < 60 && !(await output()).lines.includes('launcher-active'); i++) await wait(100);
    assert.ok((await output()).lines.includes('launcher-active'));
    owner.send('q');
    await owner.until(/AIHome BUSY/, 5000);
    assert.equal((await output()).status, 'running');
    const stop = await (await api('/api/fv/run/abort/' + run.runId, {})).json();
    if (!stop.ok) await wait(12500);
    assert.equal(stop.ok, true);
    for (let i = 0; i < 60 && (await output()).status === 'running'; i++) await wait(100);
    assert.equal((await output()).status, 'stopped');
  });

  owner.send('q');
  await owner.until(/AIHome STOPPED/, 12_000);
  await owner.exited(0);
  await t.test('restarts on the released port with the same configured project', async () => {
    const restarted = run({ ...env, AIHOME_PORT: start.port });
    const [, address] = await restarted.until(/AIHome READY (\S+)/);
    assert.equal(address, start.origin + '/console?tab=match');
    assert.equal((await api('/console?tab=match')).status, 200);
    restarted.send('q');
    await restarted.until(/AIHome STOPPED/);
    await restarted.exited(0);
  });
});

test('discovery preserves ordinary files and live sessions', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'aihome-discovery-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'session');
  writeFileSync(path, 'keep');
  const busy = async () => { throw Object.assign(new Error('busy'), { code: 'EADDRINUSE' }); };
  const refused = async () => { throw Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }); };
  assert.deepEqual(await claimSession(path, busy, async () => ({ port: 3011 })), { port: 3011 });
  await assert.rejects(claimSession(path, busy, refused), /refused/);
  assert.ok(existsSync(path));
});

if (!win) test('recovers a stale filesystem socket after the owner exits', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'aihome-stale-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'socket');
  execFileSync(process.execPath, ['-e', "require('node:net').createServer().listen(process.argv[1], () => process.exit(0))", path]);
  assert.ok(existsSync(path));
  let attempts = 0;
  const bind = async () => {
    attempts++;
    if (existsSync(path)) throw Object.assign(new Error('busy'), { code: 'EADDRINUSE' });
  };
  const refused = async () => { throw Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }); };
  assert.equal(await claimSession(path, bind, refused), null);
  assert.equal(attempts, 2);
  assert.ok(!existsSync(path));
});
