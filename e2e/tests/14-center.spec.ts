import { expect, test } from '@playwright/test';

test('overview uses local data, supports shortcuts and persists the theme', async ({ page, request }) => {
  const external: string[] = [];
  page.on('request', req => {if (!['localhost','127.0.0.1'].includes(new URL(req.url()).hostname)) external.push(req.url());});
  const response = await request.get('/api/overview');
  expect(response.ok()).toBeTruthy();
  const data = await response.json();
  expect(data.tools.map((t:{id:string})=>t.id)).toContain('codex');
  expect(JSON.stringify(data)).not.toContain('apiKey');
  await page.goto('/');
  await expect(page.getByTestId('overview')).toBeVisible();
  await page.getByTestId('theme-switch').click();
  await page.getByRole('button',{name:/Dark|深色/}).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('textbox').fill('OpenCode');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/tools\?tool=opencode/);
  await expect(page.locator('.tool-heading')).toContainText('OpenCode');
  await page.getByRole('button',{name:/Favorite|收藏/}).click();
  await page.getByTestId('nav-home').click();
  await expect(page.locator('a.center-row').first()).toContainText('OpenCode');
  expect(external).toEqual([]);
});
