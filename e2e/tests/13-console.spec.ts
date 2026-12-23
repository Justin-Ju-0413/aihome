import { expect, test } from '@playwright/test';
import { chmodSync, unlinkSync, mkdirSync, readFileSync, existsSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const fixtureRoot = path.resolve('e2e/.e2e-sync');
const workspace = path.join(fixtureRoot, 'Console 项目');
const outside = path.join(fixtureRoot, 'outside.txt');
const cli = path.join(fixtureRoot, process.platform === 'win32' ? 'mock console.cmd' : 'mock-console');
const script = path.resolve('e2e/fixtures/console-runner.mjs');

test.beforeAll(async ({ request }) => {
  mkdirSync(workspace, { recursive: true });
  writeFileSync(path.join(workspace, 'record.txt'), 'Original project file\n', 'utf8');
  const configured = await (await request.get('/api/workspace')).json();
  expect((await request.put('/api/workspace', { data: { ...configured, paths: [workspace] } })).ok()).toBe(true);
  writeFileSync(outside, 'Outside the Console workspace', 'utf8');
  if (process.platform === 'win32') {
    writeFileSync(cli, `@echo off\r\nnode "%~dp0..\\fixtures\\console-runner.mjs" %*\r\n`, 'utf8');
  } else {
    writeFileSync(cli, `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`);
    chmodSync(cli, 0o755);
  }
  for (const [key, value] of Object.entries({
    'workspace.default_dir': workspace,
    'connection.codex_path': cli,
    'connection.dsh_path': cli,
  })) {
    const response = await request.put('/api/fv/settings/' + key, { data: { value } });
    expect(response.ok(), await response.text()).toBe(true);
  }
});

test('Console browses the selected workspace, guards unrelated paths, and retains the legacy history', async ({ page, request }) => {
  await page.goto('/console');
  await expect(page.getByTestId('console-tab-files')).toBeVisible();
  await page.getByRole('cell', { name: 'record.txt', exact: true }).click();
  await expect(page.getByText('Original project file', { exact: true })).toBeVisible();

  const response = await request.get('/api/fv/tree');
  expect(await response.json()).toMatchObject({ root: realpathSync(workspace) });
  expect((await request.get('/api/fv/files/content', { params: { path: outside } })).status()).toBe(403);
  expect((await request.post('/api/fv/rollback', { data: { filePath: outside } })).status()).toBe(403);
  expect((await request.post('/api/fv/run', { data: { provider: 'codex', task: 'fixture', cwd: fixtureRoot } })).status()).toBe(403);

  await page.getByTestId('console-tab-history').click();
  await expect(page.getByText('Imported FileVision run', { exact: true })).toHaveCount(1);
  await page.reload();
  await page.getByTestId('console-tab-history').click();
  await expect(page.getByText('Imported FileVision run', { exact: true })).toHaveCount(1);
});

test('Console runs Codex and DSH, preserves diffs, and stops a running DSH task', async ({ page, request }) => {
  await page.goto('/console?tab=match');
  const provider = page.getByTestId('console-provider');
  const status = page.getByTestId('console-run-status');
  if (process.platform === 'win32') {
    await expect(provider).toHaveValue('codex');
    await expect(provider.locator('option')).toHaveCount(3);
  }
  for (const tool of ['codex', 'dsh']) {
    await provider.selectOption(tool);
    await page.getByTestId('match-task').fill('console-fixture-edit');
    await page.getByPlaceholder(/目标文件|target file/i).fill('record.txt');
    await page.getByTestId('match-execute').click();
    await expect(status).toHaveText(/Completed|已完成/);
    if (tool === 'codex') {
      await expect(page.getByTestId('console-reply')).toContainText('CLI reply from codex');
      await expect(page.getByRole('button', { name: /codex.*console-fixture-edit/i })).toBeDisabled();
      await expect(page.getByTestId('match-execute')).toBeEnabled();
      expect(readFileSync(path.join(workspace, 'record.txt'), 'utf8')).toBe('Original project file\n');
      await page.reload();
      await expect(page.getByTestId('console-reply')).toContainText('CLI reply from codex');
    } else await expect(page.getByText('CLI reply from dsh', { exact: false })).toBeVisible();
  }
  const diffs = await request.get('/api/fv/diffs/file', { params: { path: path.join(workspace, 'record.txt') } });
  const versions = await diffs.json();
  expect(versions).toEqual(expect.arrayContaining([
    expect.objectContaining({ diff_content: expect.stringContaining('+Updated by dsh') }),
  ]));

  const file = path.join(workspace, 'record.txt');
  const restore = () => request.post('/api/fv/rollback', { data: { diffId: versions[0].id } });
  writeFileSync(file, 'my edits');
  expect((await restore()).status()).toBe(409);
  expect(readFileSync(file, 'utf8')).toBe('my edits');
  writeFileSync(file, 'Updated by dsh\n');
  expect((await restore()).status()).toBe(200);
  expect(readFileSync(file, 'utf8')).toBe('Original project file\n');
  expect((await restore()).status()).toBe(409);
  await page.getByTestId('match-task').fill('console-fixture-wait');
  await page.getByTestId('match-execute').click();
  await expect(page.getByText(/fixture\.ready/)).toBeVisible();
  await page.getByRole('button', { name: /Terminate|终止/ }).click();
  await expect(status).toHaveText(/Stopped|已停止/);
});

test('Console presents the WorkBuddy desktop configuration state', async ({ page }) => {
  await page.goto('/console?tab=match');
  await page.getByTestId('console-provider').selectOption('workbuddy');
  await expect(page.getByTestId('workbuddy-connection')).toContainText(/local configuration|配置 WorkBuddy/);
  await expect(page.getByTestId('match-execute')).toBeDisabled();
});

test('isolated preview survives reload and applies, discards and restores selected files', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('dialog', dialog => { void dialog.accept(); });
  await page.addInitScript(() => localStorage.setItem('aihome.lang', 'zh'));
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.goto('/console?tab=match');
  await expect(page).toHaveTitle(/AIHome/);
  await page.getByTestId('console-provider').selectOption('codex');
  await page.getByTestId('match-task').fill('更新项目记录，并新增一份说明文件。');
  await page.getByTestId('task-target').fill('record.txt');
  await page.getByTestId('generate-preview').click();
  const changes = page.getByTestId('change-item');
  await expect(changes).toHaveCount(2);
  await expect(page.getByTestId('console-run-status')).toHaveText('已完成');
  const file = path.join(workspace, 'record.txt');
  const added = path.join(workspace, 'new.txt');
  expect(readFileSync(file, 'utf8')).toBe('Original project file\n');
  expect(existsSync(added)).toBe(false);
  await page.reload();
  await expect(changes.first()).toContainText('+Reviewed change');
  await expect(page.locator('nextjs-portal [data-nextjs-dialog]')).toHaveCount(0);
  for (const [width, height] of [[1440, 1050], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.getByTestId('change-review').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(page.getByTestId('apply-file').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    if (process.env.AIHOME_QA_IMAGES) {
      await page.screenshot({ path: path.join(process.env.AIHOME_QA_IMAGES, 'review-' + width + '.png'), animations: 'disabled' });
    }
  }
  await page.getByTestId('apply-file').first().click();
  await expect(page.getByTestId('restore-file')).toBeVisible();
  expect(readFileSync(file, 'utf8')).toBe('Reviewed change\n');
  await page.getByTestId('discard-changes').click();
  await expect(changes.last()).toContainText('已放弃');
  expect(existsSync(added)).toBe(false);
  await page.getByTestId('restore-file').click();
  await expect(changes.first()).toContainText('已恢复');
  expect(readFileSync(file, 'utf8')).toBe('Original project file\n');
  expect(errors).toEqual([]);
});

test('reusing a run restores removable relative targets and keeps its batch plan',async({page,request})=>{
  const launch=await request.post('/api/fv/run',{data:{task:'structured-sample',provider:'codex',mode:'preview',cwd:workspace,target:'record.txt'}});
  const {runId}=await launch.json();
  await expect.poll(async()=> (await (await request.get('/api/fv/runs/'+runId+'/output')).json()).status).toBe('completed');
  const extra=Array.from({length:18},(_,i)=>path.join(workspace,'extra-'+i+'.md'));
  for(const file of extra)writeFileSync(file,'sample');
  try{
    await page.goto('/console?tab=match');
    await page.getByRole('button',{name:/Reuse|复用/}).first().click();
    await expect(page.getByTestId('task-target')).toHaveValue('record.txt');
    await page.getByTestId('select-context').click();
    const box=page.getByRole('checkbox',{name:'record.txt'});
    await expect(box).toBeChecked();await box.uncheck();
    await expect(page.getByTestId('task-target')).toHaveValue('');
    await page.getByTestId('task-target').fill('record.txt, '+extra.map(f=>path.basename(f)).join(', '));
    await page.getByRole('button',{name:/Check size|检查大小/}).click();
    const chooser=page.getByRole('combobox',{name:/Choose batch|选择批次/});
    await chooser.selectOption('0');
    page.once('dialog',d=>void d.dismiss());
    await page.getByTestId('generate-preview').click();
    await expect(page.getByTestId('generate-preview')).toBeEnabled();
    await chooser.selectOption('1');
    await expect(page.getByTestId('task-target')).toHaveValue(/extra-17/);
  }finally{for(const file of extra)unlinkSync(file);}
});

test('selected-text previews expose the summary separately from the discardable candidate', async ({ request }) => {
  const response = await request.post('/api/fv/run', { data: {
    provider: 'codex', mode: 'preview', cwd: workspace, task: 'structured-sample', target: 'record.txt',
  } });
  const route = '/api/fv/runs/' + (await response.json()).runId;
  await expect.poll(async () => (await (await request.get(route + '/output')).json()).status).toBe('completed');
  const output = await (await request.get(route + '/output')).json();
  expect(output.reply).toBe('A structured response');
  expect(JSON.stringify(output.lines)).not.toContain('structured candidate');
  const changes = await (await request.get(route + '/changes')).json();
  expect(changes.changes[0].patch).toContain('+structured candidate');
  expect((await request.post(route + '/discard')).ok()).toBe(true);
  expect(await (await request.get(route + '/changes')).text()).not.toContain('structured candidate');
  expect(readFileSync(path.join(workspace, 'record.txt'), 'utf8')).toBe('Original project file\n');
});

test('selects a project file lazily and restores only the session draft', async ({page,request})=>{
  const trees:string[]=[];
  page.on('request',r=>{if(r.url().includes('/api/fv/tree'))trees.push(r.url())});
  await page.goto('/console?tab=match');
  await page.getByTestId('console-provider').selectOption('codex');
  await page.getByTestId('select-context').click();
  await page.getByRole('checkbox',{name:'record.txt'}).check();
  await expect(page.getByTestId('task-target')).toHaveValue('record.txt');
  await page.getByRole('button',{name:/Check size|检查大小/}).click();
  await expect(page.locator('.task-options')).toContainText('KB');
  await page.getByTestId('match-task').fill('design-only sample');
  await page.getByRole('button',{name:/Save draft|保存草稿/}).click();
  await page.getByTestId('match-task').clear();
  await page.getByRole('button',{name:/Load draft|载入草稿/}).click();
  await expect(page.getByTestId('match-task')).toHaveValue('design-only sample');
  expect(trees).toEqual([]);
  const wrong=await request.post('/api/fv/context',{data:{cwd:workspace,folder:'..'}});
  expect(wrong.status()).toBe(403);
});
