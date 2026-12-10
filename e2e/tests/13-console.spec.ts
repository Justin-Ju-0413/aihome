import { expect, test } from '@playwright/test';
import { chmodSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const fixtureRoot = path.resolve('e2e/.e2e-sync');
const workspace = path.join(fixtureRoot, 'Console 项目');
const outside = path.join(fixtureRoot, 'outside.txt');
const cli = path.join(fixtureRoot, process.platform === 'win32' ? 'mock console.cmd' : 'mock-console');
const script = path.resolve('e2e/fixtures/console-runner.mjs');

test.beforeAll(async ({ request }) => {
  mkdirSync(workspace, { recursive: true });
  writeFileSync(path.join(workspace, 'record.txt'), 'Original project file\n', 'utf8');
  writeFileSync(outside, 'Outside the Console workspace', 'utf8');
  if (process.platform === 'win32') {
    writeFileSync(cli, `@echo off\r\n"${process.execPath}" "${script}" %*\r\n`, 'utf8');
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
    await expect(page.getByText(new RegExp('CLI reply from ' + tool))).toBeVisible();
  }
  const diffs = await request.get('/api/fv/diffs/file', { params: { path: path.join(workspace, 'record.txt') } });
  expect(await diffs.json()).toEqual(expect.arrayContaining([
    expect.objectContaining({ diff_content: expect.stringContaining('+Updated by dsh') }),
  ]));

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
