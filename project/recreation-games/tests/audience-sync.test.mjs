import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch();
const base=process.env.PLAYROOM_URL||'http://127.0.0.1:8765/project/recreation-games/';
try{
 for(const scenario of ['normal','blocked-storage','stale-storage']){
  const context=await browser.newContext({viewport:{width:1440,height:1080},reducedMotion:'reduce'});
  await context.addInitScript(scenario=>{
   const get=Storage.prototype.getItem,set=Storage.prototype.setItem;
   Storage.prototype.getItem=function(key){
    if(key==='moyeora.playroom.v1'&&(scenario==='blocked-storage'||(scenario==='stale-storage'&&new URLSearchParams(location.search).has('display'))))return null;
    return get.call(this,key);
   };
   Storage.prototype.setItem=function(key,value){if(key==='moyeora.playroom.v1'&&scenario==='blocked-storage')throw new DOMException('Blocked for test','SecurityError');return set.call(this,key,value);};
   if(new URLSearchParams(location.search).has('display')){
    if(scenario!=='normal')window.addEventListener('storage',event=>event.stopImmediatePropagation(),true);
    window.addEventListener('message',event=>{if(window.dropNextAudienceState&&event.data?.protocol==='moyeora-audience-v1'&&event.data.type==='state'){window.dropNextAudienceState=false;event.stopImmediatePropagation();}},true);
   }
  },scenario);
  const host=await context.newPage(),errors=[];host.on('pageerror',e=>errors.push(e.message));
  await host.goto(base);await host.locator('.game-card[data-mode="pieces"]').click();await host.locator('#startButton').click();
  await host.locator('#answerButton').click();await host.locator('[data-award="0"]').click();await host.locator('#nextButton').click();
  await host.locator('#pieceButton').click();await host.locator('#pieceButton').click();
  await host.locator('#playSettingsButton').click();await host.locator('#showHostAnswers').check();await host.locator('#settingsForm button[type=submit]').click();await host.locator('#timerButton').click();
  async function openViewer(){const pending=host.waitForEvent('popup');await host.locator('#displayButton').click();const page=await pending;page.on('pageerror',e=>errors.push(e.message));await page.waitForLoadState('domcontentloaded');return page;}
  let viewer=await openViewer();
  await viewer.waitForFunction(()=>document.querySelectorAll('.tile-cover.open').length===3);
  assert.equal(await viewer.locator('#roundLabel').textContent(),await host.locator('#roundLabel').textContent());
  assert.equal(await viewer.locator('.team-score-number span').first().textContent(),'10');
  assert.deepEqual(await viewer.locator('#questionStage img').evaluateAll(es=>es.map(e=>e.src)),await host.locator('#questionStage img').evaluateAll(es=>es.map(e=>e.src)));
  assert.equal(await viewer.locator('#answerArea').isVisible(),false);assert.equal(await viewer.locator('#hostAnswerPreview').isVisible(),false);
  assert.equal(await viewer.locator('#timerButton').getAttribute('class'),'timer running');
  await host.locator('#pieceButton').click();await viewer.waitForFunction(()=>document.querySelectorAll('.tile-cover.open').length===4);
  await host.locator('#answerButton').click();await viewer.locator('.answer-chip').first().waitFor();assert.deepEqual(await viewer.locator('.answer-chip').allTextContents(),await host.locator('.answer-chip').allTextContents());
  await host.locator('[data-award="1"]').click();await viewer.waitForFunction(()=>document.querySelectorAll('.team-score-number span')[1].textContent==='10');
  await host.locator('#nextButton').click();await viewer.waitForFunction(()=>document.querySelectorAll('.tile-cover.open').length===1&&document.getElementById('answerArea').hidden);
  await viewer.evaluate(()=>window.dropNextAudienceState=true);await host.locator('#pieceButton').click();await viewer.waitForFunction(()=>document.querySelectorAll('.tile-cover.open').length===2,{},{timeout:6000});
  await viewer.reload();await viewer.waitForFunction(()=>document.querySelectorAll('.tile-cover.open').length===2);
  const tabs=context.pages().length;await host.locator('#displayButton').click();assert.equal(context.pages().length,tabs);await viewer.waitForFunction(()=>document.querySelectorAll('.tile-cover.open').length===2);
  if(scenario!=='blocked-storage'){await host.reload();await host.locator('#pieceButton').click();await viewer.waitForFunction(()=>document.querySelectorAll('.tile-cover.open').length===3,{},{timeout:6000});}
  await host.locator('#modeTabs [data-mode="overlap"]').click();await host.locator('#confirmAccept').click();await viewer.waitForFunction(()=>document.querySelector('.ready-stage'));
  assert.equal(await viewer.locator('.overlap-image').count(),0);await host.locator('#overlapStart').click();await viewer.waitForFunction(()=>document.querySelectorAll('.overlap-image').length===3);
  await viewer.close();viewer=await openViewer();await viewer.waitForFunction(()=>document.querySelectorAll('.overlap-image').length===3);
  assert.deepEqual(await viewer.locator('.overlap-image').evaluateAll(es=>es.map(e=>[e.src,e.getAttribute('style')])),await host.locator('.overlap-image').evaluateAll(es=>es.map(e=>[e.src,e.getAttribute('style')])));
  await host.locator('#modeTabs [data-mode="sound"]').click();await host.locator('#confirmAccept').click();await viewer.locator('#soundPlay').waitFor();
  assert.equal(await viewer.locator('#answerArea').isVisible(),false);assert.equal(await viewer.locator('#hostAnswerContent').textContent(),'');
  assert.deepEqual(errors,[]);console.log('PASS',scenario,': late popup, current image/tiles/score/timer, reveal-only answers, updates, lost-message recovery, reload/reopen, ready screen and all 3 modes.');await context.close();
 }
}finally{await browser.close();}
