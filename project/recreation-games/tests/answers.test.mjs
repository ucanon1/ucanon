import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1440,height:1080},reducedMotion:'reduce'});
const host=await context.newPage(),audience=await context.newPage();
const base=process.env.PLAYROOM_URL||'http://127.0.0.1:8765/project/recreation-games/';
const out='C:/Users/pskpa/.local/share/recreation-games/screenshots';
const errors=[];for(const page of [host,audience])page.on('pageerror',error=>errors.push(error.message));
const saved=()=>host.evaluate(()=>JSON.parse(localStorage.getItem('moyeora.playroom.v1')));
async function preference(enabled){
  const before=await saved();
  await host.locator('#playSettingsButton').click();await host.locator('#showHostAnswers').setChecked(enabled);await host.locator('#settingsForm button[type=submit]').click();
  const after=await saved();assert.equal(after.settings.showHostAnswers,enabled);assert.deepEqual(after.question,before.question);assert.deepEqual(after.timer,before.timer);assert.deepEqual(after.teams,before.teams);
}
async function audienceHidden(){
  await audience.waitForFunction(()=>document.getElementById('answerArea').hidden);
  assert.equal(await audience.locator('#hostAnswerPreview').isVisible(),false);
  assert.equal(await audience.locator('#hostAnswerContent').textContent(),'');
  assert.equal(await audience.locator('#answerArea .answer-chip').count(),0);
}
async function hostPreview(){
  const q=(await saved()).question;
  assert.equal(await host.locator('#hostAnswerPreview').isVisible(),true);
  assert.deepEqual(await host.locator('#hostAnswerContent span').allTextContents(),q.answers.map(x=>x.answer));
  assert.equal(q.revealed,false);assert.ok(await host.locator('[data-award]').evaluateAll(es=>es.every(e=>e.disabled)));
}
try{
  await mkdir(out,{recursive:true});await host.goto(base);await host.locator('#startButton').click();await audience.goto(base+'?display=1');
  assert.equal(await host.locator('#hostAnswerPreview').isVisible(),false);await preference(true);
  for(const mode of ['sound','overlap','pieces']){
    if(mode!=='sound'){
      await host.locator(`#modeTabs [data-mode="${mode}"]`).click();await host.locator('#confirmAccept').click();
      if(mode==='overlap'){
        assert.equal(await host.locator('#hostAnswerPreview').isVisible(),false);
        await host.locator('#playSettingsButton').click();assert.equal(await host.locator('#showHostAnswers').isChecked(),true);await host.locator('#overlapRange').evaluate(e=>{e.value=10;e.dispatchEvent(new Event('input',{bubbles:true}));});await host.locator('#settingsForm button[type=submit]').click();await host.locator('#overlapStart').click();
      }
    }
    await hostPreview();await audienceHidden();const q=(await saved()).question;
    await audience.reload();await audience.locator('#questionTitle').waitFor();await audienceHidden();
    if(mode==='pieces'){await host.locator('#pieceButton').click();await hostPreview();}
    if(mode==='overlap')await host.screenshot({path:out+'/host-answer-preview.png',fullPage:true});
    await host.locator('#answerButton').click();
    await audience.waitForFunction(count=>document.querySelectorAll('#answerArea .answer-chip').length===count,q.answers.length);
    assert.deepEqual(await audience.locator('#answerArea .answer-chip').allTextContents(),q.answers.map(x=>x.answer));
    assert.equal(await host.locator('#hostAnswerPreview').isVisible(),false);
    assert.ok(await host.locator('.answer-chip').evaluateAll(es=>es.every(e=>parseFloat(getComputedStyle(e).fontSize)>=28)));
    assert.ok(await audience.locator('.answer-chip').evaluateAll(es=>es.every(e=>parseFloat(getComputedStyle(e).fontSize)>=36&&getComputedStyle(e).opacity==='1')));
    assert.ok(await audience.locator('.answer-chip').first().evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight),'public answer must appear in view without scrolling');
    if(mode==='overlap'){
      await audience.screenshot({path:out+'/audience-large-answers.png',fullPage:true});
      for(const page of [host,audience]){await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'ten large answers must wrap on mobile');await page.setViewportSize({width:1440,height:1080});}
    }
    await host.locator('#nextButton').click();await audienceHidden();await hostPreview();
    await host.reload();await host.locator('#hostAnswerPreview').waitFor();await hostPreview();
  }
  await preference(false);assert.equal(await host.locator('#hostAnswerPreview').isVisible(),false);assert.equal(await host.locator('#hostAnswerContent').textContent(),'');await host.locator('#nextButton').click();await host.reload();await host.locator('#pieceButton').waitFor();assert.equal(await host.locator('#hostAnswerPreview').isVisible(),false);await audienceHidden();
  await preference(true);await host.locator('#finishButton').click();await host.locator('#newSessionButton').click();await host.locator('#confirmAccept').click();assert.equal((await saved()).settings.showHostAnswers,true);await host.locator('#startButton').click();await hostPreview();await audienceHidden();
  assert.deepEqual(errors,[]);console.log('PASS: global preview on/off; no question/timer/score changes; all 3 modes; persistence across next/reload/new game; audience reveal-only; large answers and 10-answer mobile wrapping.');
}finally{await browser.close();}
