import assert from 'node:assert/strict';
import {initialState,STORAGE_KEY} from '../js/core.js';
import {illustrationItems} from '../js/illustrations.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE),browser=await chromium.launch();
const base=process.env.PLAYROOM_URL||'http://127.0.0.1:8765/project/recreation-games/';
async function gallery(page,answers){
 await page.locator('.overlap-gallery').waitFor();
 const data=await page.locator('.overlap-object').evaluateAll(cards=>cards.map(card=>{const img=card.querySelector('img'),r=card.getBoundingClientRect(),board=card.closest('.overlap-board').getBoundingClientRect();return{id:card.dataset.answerId,label:card.querySelector('figcaption').textContent,src:img.getAttribute('src'),loaded:img.complete&&img.naturalWidth>0,opacity:getComputedStyle(img).opacity,rotation:getComputedStyle(img).transform,w:img.getBoundingClientRect().width,h:img.getBoundingClientRect().height,x:r.left,y:r.top,right:r.right,bottom:r.bottom,inside:r.left>=board.left&&r.right<=board.right+1&&r.top>=board.top&&r.bottom<=board.bottom+1};}));
 assert.deepEqual(data.map(c=>[c.id,c.label]),answers.map(a=>[a.id,a.answer]));
 for(const c of data){assert.equal(c.src,illustrationItems.find(i=>i.id===c.id).src);assert.ok(c.loaded&&c.inside&&c.w>0&&c.h>0,JSON.stringify(c));assert.equal(c.opacity,'1');assert.equal(c.rotation,'none');}
 for(let i=0;i<data.length;i++)for(let j=i+1;j<data.length;j++){const a=data[i],b=data[j];assert.ok(a.right<=b.x+1||b.right<=a.x+1||a.bottom<=b.y+1||b.bottom<=a.y+1,'individual cards must not overlap');}
 assert.equal(await page.locator('.overlap-composite').isVisible(),false);
}
try{
 const context=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce'}),host=await context.newPage(),errors=[];
 context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));host.on('pageerror',e=>errors.push(e.message));
 const saved=()=>host.evaluate(key=>JSON.parse(localStorage.getItem(key)),STORAGE_KEY);
 await host.goto(base);await host.locator('.game-card[data-mode="overlap"]').click();await host.locator('#startButton').click();await host.locator('#overlapStart').click();
 const popup=host.waitForEvent('popup');await host.locator('#displayButton').click();const viewer=await popup;
 for(let n=2;n<=10;n++){
  await host.locator('#playSettingsButton').click();await host.locator('#overlapRange').fill(String(n));await host.locator('#settingsForm button[type=submit]').click();await host.locator('#nextButton').click();
  await host.locator('.overlap-composite').waitFor();await viewer.locator('.overlap-composite').waitFor();assert.equal(await host.locator('.overlap-gallery').count(),0);
  const before=await saved();await host.locator('#overlapVisibility').click();await viewer.locator('.overlap-cover').waitFor();await host.locator('#answerButton').click();
  const after=await saved();assert.equal(after.question.imageHidden,false);assert.deepEqual(after.question.answers,before.question.answers);assert.deepEqual(after.teams,before.teams);
  for(const page of [host,viewer])await gallery(page,after.question.answers);
  if(n===10){
   for(const size of [[1366,768],[800,600],[390,844],[844,390]]){
    for(const page of [host,viewer]){await page.setViewportSize({width:size[0],height:size[1]});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await gallery(page,after.question.answers);}
   }
   for(const page of [host,viewer]){await page.setViewportSize({width:1366,height:768});await page.reload();await gallery(page,after.question.answers);}
   await host.screenshot({path:'C:/Users/pskpa/.local/share/recreation-games/screenshots/overlap-unfolded-host.png'});
   await viewer.screenshot({path:'C:/Users/pskpa/.local/share/recreation-games/screenshots/overlap-unfolded-audience.png'});
   await host.locator('#overlapVisibility').click();await viewer.locator('.overlap-cover').waitFor();assert.equal(await viewer.locator('.overlap-gallery').isVisible(),false);await host.locator('#overlapVisibility').click();await gallery(viewer,after.question.answers);
   await host.locator('[data-award="0"]').click();await viewer.waitForFunction(()=>document.querySelectorAll('.answer-chip.scored').length===1);await gallery(viewer,after.question.answers);
  }
 }
 assert.deepEqual(errors,[]);await context.close();console.log('PASS: 2–10 distinct revealed pictures, correct names, no rotation/transparency, hidden-to-reveal, host/audience, resizing, reload, scoring and next round.');
 // A reveal requested before decoding finishes must also publish all cards together.
 const ctx=await browser.newContext({reducedMotion:'reduce'}),state=initialState();state.mode='overlap';state.selection.overlap=illustrationItems.slice(0,3).map(i=>i.id);
 await ctx.addInitScript(({key,state})=>localStorage.setItem(key,JSON.stringify(state)),{key:STORAGE_KEY,state});
 const slow=new URL(illustrationItems[2].src,base).pathname;let release;const gate=new Promise(r=>release=r);
 await ctx.route(url=>url.pathname===slow,async route=>{await gate;await route.continue();});
 const page=await ctx.newPage();await page.goto(base);await page.locator('#startButton').click();await page.locator('#overlapStart').click();await page.locator('#answerButton').click();
 assert.equal(await page.locator('.overlap-gallery,.overlap-composite').count(),0);release();const answers=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).question.answers,STORAGE_KEY);await gallery(page,answers);await ctx.close();console.log('PASS: reveal during delayed loading never exposes a partial gallery.');
}finally{await browser.close();}
