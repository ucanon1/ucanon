import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'reduce'});
const host=await context.newPage();
const base=process.env.PLAYROOM_URL||'http://127.0.0.1:8765/project/recreation-games/';
const state=()=>host.evaluate(()=>JSON.parse(localStorage.getItem('moyeora.playroom.v1')));
const themes=['studio','ocean','lavender','peach','forest'];
const errors=[];host.on('pageerror',e=>errors.push(e.message));
try{
 await host.goto(base);await host.locator('.game-card').first().waitFor();
 assert.equal(await host.locator('html').getAttribute('data-theme'),'studio');
 assert.equal(await host.locator('#teamCount button').count(),9);
 await host.locator('[data-count="9"]').click();await host.locator('[data-add-team]').click();
 assert.equal(await host.locator('[data-team-name]').count(),10);assert.equal(await host.locator('[data-add-team]').count(),0);
 await host.locator('[data-team-name="9"]').fill('열번째팀');await host.locator('#startButton').click();
 await host.locator('#answerButton').click();await host.locator('[data-award="9"]').click();
 assert.equal((await state()).teams[9].score,10);
 const pending=host.waitForEvent('popup');await host.locator('#displayButton').click();const audience=await pending;
 await audience.locator('.team-score-card').nth(9).waitFor();
 const backgrounds=new Set();
 for(const theme of themes){
  await host.locator('#playSettingsButton').click();assert.equal(await host.locator('[name=theme]').count(),5);
  await host.locator(`[name=theme][value="${theme}"]`).check();await host.locator('#settingsForm button[type=submit]').click();
  await audience.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
  assert.equal((await state()).settings.theme,theme);assert.equal((await state()).teams[9].score,10);
  backgrounds.add(await host.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--theme-page')));
  await host.reload();await host.locator('#playroom').waitFor();assert.equal(await host.locator('html').getAttribute('data-theme'),theme);
 }
 assert.equal(backgrounds.size,5);
 await host.locator('#playSettingsButton').click();await host.locator('[name=theme][value=studio]').check();await host.locator('#settingsDialog [data-close]').click();
 assert.equal((await state()).settings.theme,'forest');assert.equal(await host.locator('html').getAttribute('data-theme'),'forest');
 await host.locator('#playSettingsButton').click();await host.locator('[data-settings-count="6"]').click();await host.locator('#settingsForm button[type=submit]').click();await host.locator('#confirmAccept').click();
 assert.equal((await state()).teams.length,6);assert.deepEqual((await state()).question.awards,{});assert.equal((await state()).history.length,0);
 await host.locator('#playSettingsButton').click();await host.locator('[data-settings-count="10"]').click();await host.locator('[name=theme][value=studio]').check();await host.locator('#settingsForm button[type=submit]').click();
 assert.equal((await state()).teams[9].score,0);
 await host.locator('.site-header .brand').click();
 for(const [width,height]of [[1366,900],[390,844],[320,740]]){
  await host.setViewportSize({width,height});await host.locator('#settingsButton').click();
  assert.ok(await host.locator('#settingsDialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await host.locator('#settingsDialog [data-close]').click();
  assert.ok(await host.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await host.screenshot({path:`C:/Users/pskpa/.local/share/recreation-games/screenshots/studio-${width}.png`,fullPage:true});
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: 2–10 team controls, tenth-team scoring, reduction cleanup, five themes, cancel/save/reload, live audience theme sync, 320px layout.');
}finally{await browser.close();}
