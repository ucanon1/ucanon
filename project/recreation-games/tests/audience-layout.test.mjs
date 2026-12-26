import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1280,height:850},reducedMotion:'reduce'});
const host=await context.newPage();
const base=process.env.PLAYROOM_URL||'http://127.0.0.1:8765/project/recreation-games/';
const out='C:/Users/pskpa/.local/share/recreation-games/screenshots';
const sizes=[[1280,850],[1920,1080],[1280,720],[1024,768],[800,600],[390,844],[844,390]];
const errors=[];
context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
host.on('pageerror',error=>errors.push(error.message));
async function fits(page,label){
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>document.fonts.ready);
    const problems=await page.evaluate(()=>{
      const failures=[];
      if(document.documentElement.scrollHeight>innerHeight+1||document.documentElement.scrollWidth>innerWidth+1)failures.push('page scrolls');
      for(const element of document.querySelectorAll('.image-board,.sound-stage,.answer-chip,.team-score-card,.team-score-name,.team-score-number')){
        const r=element.getBoundingClientRect();
        if(r.width<1||r.height<1||r.top<0||r.left<0||r.bottom>innerHeight+1||r.right>innerWidth+1)failures.push(`${element.className} outside viewport`);
        if(!element.classList.contains('image-board')&&(element.scrollHeight>element.clientHeight+2||element.scrollWidth>element.clientWidth+2))failures.push(`${element.className} content overflows (${element.clientWidth}x${element.clientHeight}/${element.scrollWidth}x${element.scrollHeight})`);
      }
      const stage=document.getElementById('questionStage').getBoundingClientRect();
      if(stage.height<60)failures.push('picture area too short');
      return failures;
    });
    assert.deepEqual(problems,[],`${label} at ${width}x${height}`);
    if(label==='overlap-10 revealed'&&[1280,390].includes(width))await page.screenshot({path:`${out}/audience-fit-${width}x${height}.png`});
  }
}
try{
  await mkdir(out,{recursive:true});await host.goto(base);
  await host.locator('#settingsButton').click();await host.locator('#piecesRange').fill('100');await host.locator('#settingsForm button[type=submit]').click();await host.locator('[data-count="10"]').click();await host.locator('#startButton').click();
  const popup=host.waitForEvent('popup');await host.locator('#displayButton').click();const viewer=await popup;
  await viewer.locator('.sound-stage').waitFor();
  for(const [mode,count] of [['sound',1],['overlap',3],['overlap',10],['pieces',1]]){
    if(mode==='overlap'){
      await host.locator('#playSettingsButton').click();
      await host.locator('#overlapRange').fill(String(count));await host.locator('#settingsForm button[type=submit]').click();
    }
    if(mode!=='sound'){
      if(mode==='overlap'&&count===10)await host.locator('#nextButton').click();
      else{
        await host.locator(`#modeTabs [data-mode="${mode}"]`).click();await host.locator('#confirmAccept').click();
        if(mode==='overlap')await host.locator('#overlapStart').click();
      }
    }
    await viewer.waitForFunction(()=>document.getElementById('answerArea').hidden);
    await fits(viewer,`${mode}-${count} hidden`);
    await host.locator('#answerButton').click();await viewer.locator('.answer-chip').first().waitFor();
    await fits(viewer,`${mode}-${count} revealed`);
    // Scored answer badges also need room without pushing the picture away.
    for(let i=0;i<count;i++)await host.locator('[data-award="0"]').click();
    await viewer.waitForFunction(n=>document.querySelectorAll('.answer-chip.scored').length===n,count);
    await fits(viewer,`${mode}-${count} scored`);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: all 3 games; 3/10 overlap answers; 10 teams; before/after reveal and scoring; 7 viewport sizes; no page scroll or clipped content.');
}finally{await browser.close();}
