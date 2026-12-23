import {test,expect} from '@playwright/test';

test('switching language and system dark mode keeps the shell usable at narrow widths',async({page})=>{
  await page.emulateMedia({colorScheme:'dark'});
  await page.addInitScript(()=>{localStorage.setItem('aihome.theme.v1','system');localStorage.setItem('aihome.lang','zh');});
  await page.goto('/');
  await expect(page.locator('.overview-tools .center-row').first()).toBeVisible();
  const background=await page.evaluate(()=>getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({colorScheme:'light'});
  await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.body).backgroundColor)).not.toBe(background);
  await page.getByTestId('lang-switch').getByText('EN').click();
  await expect(page.locator('.page-line h1')).toHaveText('Overview');
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Toggle navigation'}).click();
  await page.getByTestId('nav-tools').click();
  await expect(page.getByTestId('tools-center')).toBeVisible();
  await expect(page.getByTestId('profile-model')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('the workspace settings snapshot can be previewed without writing a project',async({page})=>{
  await page.goto('/health');
  const panel=page.getByTestId('local-diagnostics');
  await expect(panel).toContainText('personal-center.db');
  await panel.getByRole('button',{name:/Back up workspace settings|备份工作区配置/}).click();
  await expect(panel.getByRole('button',{name:/Review and restore|查看并恢复/}).first()).toBeVisible();
});

test('important routes have visible controls in both color schemes',async({page})=>{
  test.setTimeout(90000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  for(const route of ['/','/agents','/board','/graph','/tools','/skills','/sync','/console?tab=match','/usage','/models','/vault','/workbench','/health','/settings','/onboarding']){
    await page.goto(route);
    await expect(page.locator('.app-content')).toBeVisible();
    await expect(page.locator('.app-content').locator('input,button,a,h1').first()).toBeVisible();
    await expect(page.locator('nextjs-portal [data-nextjs-dialog]')).toHaveCount(0);
    for(const width of [1920,1440,1366,1024,768,390]){
      await page.setViewportSize({width,height:width===390?844:900});
      await page.emulateMedia({colorScheme:width===390||width===1366?'dark':'light'});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),route+' '+width).toBe(true);
    }
    await page.setViewportSize({width:1280,height:800});
  }
  expect(errors).toEqual([]);
});
