import {test,expect} from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

test('matrix detects different local versions and refuses a stale preview',async({request,page})=>{
  const sample=path.resolve('e2e/.e2e-sync/alpha/foo/SKILL.md');
  const initial=fs.readFileSync(sample,'utf8');
  const preview=await (await request.post('/api/sync/collect?dryRun=true',{data:{}})).json();
  expect(preview.revision).toBeTruthy();
  try{
    fs.writeFileSync(sample,initial+'\nmanual change');
    const stale=await request.post('/api/sync/collect',{data:{revision:preview.revision}});
    expect(stale.status()).toBe(409);
    await page.goto('/skills');
    const matrix=page.getByTestId('skill-matrix');
    await expect(matrix.locator('summary').filter({hasText:'foo'})).toBeVisible();
    await matrix.locator('summary').filter({hasText:'foo'}).click();
    await expect(matrix).toContainText('alpha');
    expect(fs.readFileSync(sample,'utf8')).toBe(initial+'\nmanual change');
  }finally{fs.writeFileSync(sample,initial);}
});
