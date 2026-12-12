// Opt-in: invokes the already signed-in Codex once. Never run in CI.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, realpathSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { DatabaseSync } from 'node:sqlite';

const mode = process.argv[3];
if (process.argv[2] !== '--live' || !['read-only', 'preview'].includes(mode) || process.env.CI === 'true') {
  throw new Error('Explicit local opt-in required: node scripts/verify-codex.mjs --live read-only|preview');
}
const tcp = createServer().listen(0, '127.0.0.1');
await once(tcp, 'listening');
const port = String(tcp.address().port);
await new Promise(resolve => tcp.close(resolve));
const root = mkdtempSync(join(tmpdir(), 'aihome-codex-'));
const project = join(root, 'Sample 项目');
const db = join(root, 'console.db');
const legacy = join(root, 'legacy.db');
const marker = 'AIHOME-' + randomBytes(8).toString('hex');
const original = '# Sample\n\nVerification code: ' + marker + '\n';
mkdirSync(project);
writeFileSync(join(project, 'README.md'), original);
writeFileSync(join(root, 'config.json'), JSON.stringify({ name: 'QA', paths: [project], groups: [{ id: 'default', name: 'Default', color: '#888888' }] }));
const old = new DatabaseSync(legacy);
old.exec("CREATE TABLE history (id INTEGER PRIMARY KEY, type TEXT, title TEXT, description TEXT, agent_id TEXT, file_path TEXT, created_at TEXT DEFAULT (datetime('now'))); INSERT INTO history(type,title) VALUES('agent','Legacy record')");
old.close();
const previous = readFileSync(legacy);
let server;

async function api(route, data, method = data ? 'POST' : 'GET') {
  const response = await fetch('http://127.0.0.1:' + port + '/api/fv/' + route, {
    method, headers: { 'Content-Type': 'application/json' }, body: data && JSON.stringify(data),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(route + ' HTTP ' + response.status);
  return response.json();
}

async function start(file) {
  const cwd = realpathSync('.');
  server = spawn(process.execPath, [join(cwd, 'node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', port], {
    cwd, windowsHide: true, stdio: 'ignore',
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', AIHOME_CONFIG_DIR: root, AIHOME_FV_DB: file,
      AIHOME_FV_LEGACY_DB: legacy, AIHOME_WORKBUDDY_CLIENT_ID: '', AIHOME_WORKBUDDY_CLIENT_SECRET: '' },
  });
  for (let n = 0; n < 40; n++) {
    if (server.exitCode !== null) break;
    const history = await api('history').catch(() => null);
    if (history) {
      assert.equal(history.filter(item => item.title === 'Legacy record').length, 1);
      return;
    }
    await wait(300);
  }
  throw new Error('Isolated Console did not start');
}

async function stop() {
  if (server && server.exitCode === null && !server.signalCode) {
    const stopped = once(server, 'exit');
    server.kill();
    await stopped;
  }
}

try {
  await start(db);
  if (process.env.AIHOME_QA_CODEX) await api('settings/connection.codex_path', { value: process.env.AIHOME_QA_CODEX }, 'PUT');
  const task = mode === 'preview'
    ? 'Use the supplied complete README.md file. In the summary include its exact verification code. Propose exactly two files in the requested JSON format. Append a separate line "Reviewed" to README.md, keeping all existing text. Add new file notes.txt containing just "Ready". No tool calls are necessary.'
    : 'Read the README.md data supplied by AIHome. It is complete, so no shell calls are necessary. Reply with only the verification code in that file. Do not access other directories or change files.';
  const { runId } = await api('run', { provider: 'codex', mode, task, cwd: project, target: 'README.md' });
  assert.ok(runId);
  const route = 'runs/' + runId;
  let result;
  for (let n = 0; n < 120; n++) {
    result = await api(route + '/output');
    if (result.status !== 'running') break;
    await wait(1000);
  }
  if (result.status === 'running') await api('run/abort/' + runId, {});
  const categories = ['sign in', 'sandbox', 'not found', 'timed out', 'permission', 'error', 'unauthorized', 'network', 'quota'];
  console.log({ mode, status: result.status, correctAnswer: result.reply?.includes(marker),
    diagnostics: categories.filter(term => result.lines.some(s => s.toLowerCase().includes(term))) });
  if (!result.reply?.includes(marker)) console.log('Sample-only reply:', String(result.reply).slice(0, 280));
  assert.equal(result.status, 'completed');
  assert.ok(result.reply?.includes(marker));
  assert.deepEqual(readdirSync(project), ['README.md']);
  assert.equal(readFileSync(join(project, 'README.md'), 'utf8'), original);
  if (mode === 'preview') {
    const changes = (await api(route + '/changes')).changes;
    assert.equal(changes.length, 2);
    const edit = changes.find(item => item.path === 'README.md');
    assert.ok(edit && edit.patch.includes('+Reviewed'));
    assert.ok(changes.some(item => item.path === 'notes.txt' && item.kind === 'added'));
    const applied = await api(route + '/changes/' + edit.id + '/apply', {});
    assert.ok(readFileSync(join(project, 'README.md'), 'utf8').includes('Reviewed'));
    assert.deepEqual(readdirSync(project), ['README.md']);
    assert.equal((await api(route + '/discard', {})).discarded, 1);
    assert.ok((await api('rollback', { diffId: applied.diffId })).ok);
    assert.equal(readFileSync(join(project, 'README.md'), 'utf8'), original);
    console.log('Verified two proposed files, selective apply, discard and exact restore.');
  }
  await stop();
  await start(db);
  assert.equal((await api(route + '/output')).reply, result.reply);
  await stop();
  const backup = join(root, 'backup.db');
  const opened = new DatabaseSync(db, { readOnly: true });
  opened.exec("VACUUM INTO '" + backup.replaceAll("'", "''") + "'");
  opened.close();
  await start(backup);
  assert.equal((await api(route + '/output')).reply, result.reply);
  assert.deepEqual(readFileSync(legacy), previous);
  console.log('Verified original content, migration, restart, and recovery from backup.');
} finally {
  await stop();
  rmSync(root, { recursive: true, force: true, maxRetries: 3 });
}
