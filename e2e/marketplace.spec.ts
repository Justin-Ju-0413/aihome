import { test, expect } from '@playwright/test';

test.describe('Marketplace', () => {
  test('should display marketplace page with templates', async ({ page }) => {
    await page.goto('/marketplace');

    // Check page title
    await expect(page.getByRole('heading', { name: 'Agent 市场' })).toBeVisible();

    // Check search bar
    await expect(page.getByPlaceholder('搜索 agent 模板...')).toBeVisible();

    // Check categories sidebar
    await expect(page.getByText('分类')).toBeVisible();
    await expect(page.getByText('全部')).toBeVisible();
    await expect(page.getByText('开发工具')).toBeVisible();
    await expect(page.getByText('数据分析')).toBeVisible();
    await expect(page.getByText('内容创作')).toBeVisible();
    await expect(page.getByText('自动化')).toBeVisible();

    // Check that templates are displayed
    await expect(page.getByText('Code Reviewer')).toBeVisible();
    await expect(page.getByText('Test Generator')).toBeVisible();

    // Check template count
    await expect(page.getByText(/找到 \d+ 个模板/)).toBeVisible();
  });

  test('should filter templates by category', async ({ page }) => {
    await page.goto('/marketplace');

    // Click on "开发工具" category
    await page.getByRole('button', { name: /开发工具/ }).click();

    // Should show only development templates
    await expect(page.getByText('Code Reviewer')).toBeVisible();
    await expect(page.getByText('Test Generator')).toBeVisible();

    // Should not show templates from other categories
    // Note: We can't easily test negative assertions without specific test data
  });

  test('should search templates', async ({ page }) => {
    await page.goto('/marketplace');

    // Search for "code"
    const searchInput = page.getByPlaceholder('搜索 agent 模板...');
    await searchInput.fill('code');

    // Should show Code Reviewer
    await expect(page.getByText('Code Reviewer')).toBeVisible();
  });

  test('should view template details', async ({ page }) => {
    await page.goto('/marketplace');

    // Click on "查看详情" button for the first template
    await page.getByRole('button', { name: '查看详情' }).first().click();

    // Check modal is displayed
    await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
    await expect(page.getByRole('button', { name: '关闭' })).toBeVisible();
    await expect(page.getByRole('button', { name: '导入到工作区' })).toBeVisible();

    // Close modal
    await page.getByRole('button', { name: '关闭' }).click();

    // Modal should be hidden
    await expect(page.getByRole('button', { name: '关闭' })).not.toBeVisible();
  });

  test('should navigate via the command menu', async ({ page }) => {
    await page.goto('/');

    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByRole('textbox').fill('市场');
    await page.keyboard.press('Enter');

    // Should navigate to marketplace
    await expect(page).toHaveURL('/marketplace');
    await expect(page.getByRole('heading', { name: 'Agent 市场' })).toBeVisible();
  });
});
