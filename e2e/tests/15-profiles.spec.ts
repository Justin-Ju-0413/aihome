import { test, expect } from '@playwright/test';
test('profile preview, explicitly applied settings and restore use the isolated vault',async({request,page})=>{
 const unlock=await request.post('/api/vault/unlock',{data:{password:'my-password-1'}});
 expect(unlock.ok()).toBe(true);
 try{
  await page.goto('/tools?tool=codex');
  await page.getByRole('button',{name:/Change tool settings|写入工具配置/}).click();
  await page.getByTestId('profile-model').fill('sample-1');
  await page.getByRole('button',{name:/Preview settings|预览修改/}).click();
  await expect(page.locator('.confirmation')).toContainText('sample-1');
  await page.getByRole('button',{name:/Confirm write|确认写入/}).click();
  await expect(page.locator('.tool-facts')).toContainText('sample-1');
  await page.getByRole('button',{name:/History|历史记录/}).first().click();
  page.once('dialog',d=>void d.accept());
  await page.getByRole('button',{name:/Restore|恢复/}).first().click();
  await expect.poll(async()=> (await (await request.get('/api/profiles')).json()).history.length).toBe(0);
 }finally{await request.post('/api/vault/lock');}
});
