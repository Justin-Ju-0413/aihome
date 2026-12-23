import { test, expect } from '../fixtures/test-data.fixture';
import { selectors } from '../helpers/selectors';

test.describe('Navigation & Routing', () => {
  test('root shows personal overview', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('overview')).toBeVisible();
  });

  test('rail exposes the primary destinations and agents subnav', async ({ page }) => {
    await page.goto('/agents');
    for (const id of ['nav-home', 'nav-tools', 'nav-models', 'nav-usage', 'nav-library', 'nav-console', 'nav-settings']) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
    await expect(page.locator('[data-testid="nav-agents"]')).toBeVisible();
    await expect(page.locator(selectors.nav.board)).toBeVisible();
    await expect(page.locator(selectors.nav.skills)).toBeVisible();
  });

  test('Board subnav navigates to the board view of /agents', async ({ page }) => {
    await page.goto('/settings');
    await page.getByTestId('nav-library').click();
    await expect(page).toHaveURL(/\/agents(\?|$)/);
    await expect(page.locator('main h1')).toContainText('Agents');
    await page.locator(selectors.nav.board).click();
    await expect(page).toHaveURL(/\/agents\?view=board/);
    await expect(page.locator('main h1')).toContainText('Agent Board');
  });

  test('Graph view switcher shows the relationship graph', async ({ page }) => {
    await page.goto('/agents');
    await page.locator(selectors.nav.graph).click();
    await expect(page).toHaveURL(/\/agents\?view=graph/);
    await expect(page.locator('main h1')).toContainText('Agent Graph');
  });

  test('Agents subnav navigates to /agents', async ({ page }) => {
    await page.goto('/settings');
    await page.getByTestId('nav-library').click();
    await expect(page).toHaveURL(/\/agents(\?|$)/);
    await expect(page.locator('main h1')).toContainText('Agents');
  });

  test('Settings nav link navigates to /settings', async ({ page }) => {
    await page.goto('/agents');
    await page.locator(selectors.nav.settings).click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(page.locator('main h1')).toContainText('Settings');
  });

  test('Usage nav link navigates to /usage', async ({ page }) => {
    await page.goto('/agents');
    await page.locator(selectors.nav.usage).click();
    await expect(page).toHaveURL(/\/usage/);
    await expect(page.locator('main h1')).toContainText('Usage');
  });

  test('current page is highlighted in nav', async ({ page }) => {
    await page.goto('/agents');
    await expect(page.getByTestId('nav-library')).toHaveClass(/text-primary/);
    await expect(page.locator(selectors.nav.agents)).toHaveClass(/text-primary/);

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
    await page.goto('/agents');
    await expect(page.locator('nav')).toContainText('AIHome');
  });
});
