import { test, expect } from '../fixtures/test-data.fixture';
import { selectors } from '../helpers/selectors';

test.describe('Navigation & Routing', () => {
  test('root shows personal overview', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('overview')).toBeVisible();
  });

  test('sidebar and library tabs expose the original destinations', async ({ page }) => {
    await page.goto('/board');
    await expect(page.locator(selectors.nav.board)).toBeVisible();
    await expect(page.locator(selectors.nav.graph)).toBeVisible();
    await expect(page.locator(selectors.nav.agents)).toBeVisible();
    await expect(page.locator(selectors.nav.settings)).toBeVisible();
    await expect(page.locator(selectors.nav.usage)).toBeVisible();
  });

  test('Board nav link navigates to /board', async ({ page }) => {
    await page.goto('/settings');
    await page.getByTestId('nav-library').click();
    await page.locator(selectors.nav.board).click();
    await expect(page).toHaveURL(/\/board/);
    await expect(page.locator('main h1')).toContainText('Agent Board');
  });

  test('Graph nav link navigates to /graph', async ({ page }) => {
    await page.goto('/board');
    await page.locator(selectors.nav.graph).click();
    await expect(page).toHaveURL(/\/graph/);
    await expect(page.locator('main h1')).toContainText('Agent Graph');
  });

  test('Agents nav link navigates to /agents', async ({ page }) => {
    await page.goto('/board');
    await page.locator(selectors.nav.agents).click();
    await expect(page).toHaveURL(/\/agents/);
    await expect(page.locator('main h1')).toContainText('Agents');
  });

  test('Settings nav link navigates to /settings', async ({ page }) => {
    await page.goto('/board');
    await page.locator(selectors.nav.settings).click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(page.locator('main h1')).toContainText('Settings');
  });

  test('Usage nav link navigates to /usage', async ({ page }) => {
    await page.goto('/board');
    await page.locator(selectors.nav.usage).click();
    await expect(page).toHaveURL(/\/usage/);
    await expect(page.locator('main h1')).toContainText('Usage');
  });

  test('current page is highlighted in nav', async ({ page }) => {
    await page.goto('/board');
    const boardLink = page.locator(selectors.nav.board);
    await expect(boardLink).toHaveClass(/text-primary/);

    await page.locator(selectors.nav.settings).click();
    await expect(page).toHaveURL(/\/settings/);
    const settingsLink = page.locator(selectors.nav.settings);
    await expect(settingsLink).toHaveClass(/text-primary/);
  });

  test('brand returns to overview', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('link', { name: 'AIHome', exact: true }).click();
    await expect(page.getByTestId('overview')).toBeVisible();
  });

  test('nav displays AIHome branding', async ({ page }) => {
    await page.goto('/board');
    await expect(page.locator('nav')).toContainText('AIHome');
  });
});
