import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1440,height:1080}});
const base=process.env.PLAYROOM_URL||'http://127.0.0.1:8765/project/recreation-games/';
let oldHostDocument=false;
await context.route(url=>url.pathname.endsWith('/recreation-games/')||url.pathname.endsWith('/recreation-games/index.html'),async route=>{
  const url=new URL(route.request().url());
  if(!url.searchParams.has('display')&&!oldHostDocument){await route.continue();return;}
  const response=await route.fetch();
  const body=(await response.text()).replace(/<section class="host-answer-preview"[\s\S]*?<\/section>/,'').replace(/<label class="host-answer-setting"[\s\S]*?<\/label>/,'');
  assert.ok(!body.includes('id="hostAnswerPreview"')&&!body.includes('id="showHostAnswers"'));
  await route.fulfill({response,body});
});
const host=await context.newPage(),errors=[];host.on('pageerror',error=>errors.push(error.message));
try{
  await host.goto(base);await host.locator('[data-count="4"]').click();
  await host.locator('#settingsButton').click();await host.locator('#showHostAnswers').check();await host.locator('#settingsForm button[type=submit]').click();
  await host.locator('.game-card[data-mode="overlap"]').click();await host.locator('#startButton').click();await host.locator('#overlapStart').click();
  for(let n=1;n<40;n++)await host.locator('#nextButton').click();
  const popup=host.waitForEvent('popup');await host.locator('#displayButton').click();const viewer=await popup;viewer.on('pageerror',error=>errors.push(error.message));
  await viewer.waitForLoadState('domcontentloaded');await viewer.waitForFunction(()=>document.getElementById('roundLabel').textContent==='ROUND 40');
  assert.ok(new URL(viewer.url()).pathname.endsWith('/index.html'));
  assert.equal(await viewer.locator('#hostAnswerPreview').count(),0,'test must use the old cached HTML');
  assert.equal(await viewer.locator('#lobby').isVisible(),false);
  assert.equal(await viewer.locator('.overlap-image').count(),3);assert.equal(await viewer.locator('.team-score-card').count(),4);
  assert.deepEqual(await viewer.locator('.overlap-image').evaluateAll(es=>es.map(e=>[e.src,e.getAttribute('style')])),await host.locator('.overlap-image').evaluateAll(es=>es.map(e=>[e.src,e.getAttribute('style')])));
  assert.equal(await viewer.locator('#answerArea').isVisible(),false);
  await host.locator('#answerButton').click();await viewer.locator('.answer-chip').first().waitFor();
  assert.deepEqual(await viewer.locator('.answer-chip').allTextContents(),await host.locator('.answer-chip').allTextContents());
  await host.locator('[data-award="0"]').click();await viewer.waitForFunction(()=>document.querySelector('.team-score-number span').textContent==='10');
  await host.locator('#nextButton').click();await viewer.waitForFunction(()=>document.getElementById('roundLabel').textContent==='ROUND 41'&&document.getElementById('answerArea').hidden);
  oldHostDocument=true;await host.reload();await host.locator('#nextButton').waitFor();
  await host.locator('#playSettingsButton').click();assert.equal(await host.locator('#showHostAnswers').count(),0);await host.locator('#settingsForm button[type=submit]').click();
  assert.equal(await host.evaluate(()=>JSON.parse(localStorage.getItem('moyeora.playroom.v1')).settings.showHostAnswers),true);
  await host.locator('#nextButton').click();await viewer.waitForFunction(()=>document.getElementById('roundLabel').textContent==='ROUND 42');
  assert.deepEqual(errors,[]);console.log('PASS: cached HTML missing preview controls; late popup at round 40 with 4 teams; matching images/layout; hidden/revealed answers; scores; legacy host settings; ongoing sync.');
}finally{await browser.close();}
