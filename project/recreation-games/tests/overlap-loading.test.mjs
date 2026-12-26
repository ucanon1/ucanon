import assert from 'node:assert/strict';
import {initialState,STORAGE_KEY} from '../js/core.js';
import {illustrationItems} from '../js/illustrations.js';
import {assertSameOverlap} from './overlap-assertions.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch();
const base=process.env.PLAYROOM_URL||'http://127.0.0.1:8765/project/recreation-games/';
const items=illustrationItems.filter(item=>!['image-camera','image-umbrella'].includes(item.id)).slice(0,3);
const slowPath=new URL(items[2].src,base).pathname;
try{
 for(const scenario of ['together','cached-decode','failure','switch-away','hidden-loading']){
  const context=await browser.newContext({viewport:{width:1280,height:850}});
  const state=initialState();state.mode='overlap';state.selection.overlap=items.map(item=>item.id);
  await context.addInitScript(({key,state,slowPath,scenario})=>{
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state));
   const original=HTMLImageElement.prototype.decode;window.decodedImages=[];
   HTMLImageElement.prototype.decode=async function(){await original.call(this);window.decodedImages.push(this.src);if(scenario==='cached-decode'&&new URL(this.src).pathname===slowPath&&!window.allowDecode)await new Promise(resolve=>window.releaseDecode=()=>{window.allowDecode=true;resolve();});};
  },{key:STORAGE_KEY,state,slowPath,scenario});
  let release;const gate=new Promise(resolve=>release=resolve);
  if(scenario!=='cached-decode')await context.route(url=>url.pathname===slowPath,async route=>{await gate;if(scenario==='failure')await route.abort();else await route.continue();});
  const host=await context.newPage(),errors=[];host.on('pageerror',e=>errors.push(e.message));
  await host.goto(base);await host.locator('#startButton').click();assert.equal(await host.locator('.overlap-composite').count(),0);await host.locator('#overlapStart').click();
  const popup=host.waitForEvent('popup');await host.locator('#displayButton').click();const viewer=await popup;
  for(const page of [host,viewer]){
   await page.waitForFunction(n=>window.decodedImages.length>=n,scenario==='cached-decode'?3:2);
   assert.equal(await page.locator('.overlap-board').getAttribute('aria-busy'),'true');
   assert.equal(await page.locator('.overlap-board img,.overlap-composite').count(),0,'no source layer or partial bitmap can appear');
  }
  if(scenario==='hidden-loading'){await host.locator('#overlapVisibility').click();await viewer.locator('.overlap-cover').waitFor();}
  if(scenario==='switch-away'){await host.locator('#modeTabs [data-mode="pieces"]').click();await host.locator('#confirmAccept').click();await viewer.locator('.tile-cover').first().waitFor();}
  release();if(scenario==='cached-decode')for(const page of [host,viewer])await page.evaluate(()=>window.releaseDecode());
  for(const page of [host,viewer]){
   if(scenario==='switch-away'){await page.waitForLoadState('networkidle');assert.equal(await page.locator('.overlap-board').count(),0);continue;}
   if(scenario==='failure'){await page.locator('.overlap-board .media-error').waitFor();assert.equal(await page.locator('.overlap-composite').count(),0);continue;}
   await page.locator('.overlap-board[data-state=ready]').waitFor();assert.equal(await page.locator('.overlap-composite').count(),1);
   assert.equal(await page.locator('.overlap-composite').isVisible(),scenario!=='hidden-loading');
  }
  if(['together','cached-decode','hidden-loading'].includes(scenario)){
   if(scenario==='hidden-loading')await host.locator('#overlapVisibility').click();
   await viewer.locator('.overlap-composite').waitFor();await assertSameOverlap(host,viewer);
   const before=await host.evaluate(key=>JSON.parse(localStorage.getItem(key)),STORAGE_KEY);
   await host.locator('.overlap-composite').evaluate(c=>c.dataset.original='yes');
   await host.locator('#overlapVisibility').click();await viewer.locator('.overlap-cover').waitFor();
   assert.equal(await viewer.locator('.overlap-composite').isVisible(),false);
   const after=await host.evaluate(key=>JSON.parse(localStorage.getItem(key)),STORAGE_KEY);
   assert.equal(after.question.id,before.question.id);assert.deepEqual(after.question.layout,before.question.layout);assert.deepEqual(after.teams,before.teams);
   await viewer.reload();await viewer.locator('.overlap-cover').waitFor();assert.equal(await viewer.locator('.overlap-composite').isVisible(),false);
   if(scenario==='cached-decode'){await viewer.waitForFunction(()=>window.releaseDecode);await viewer.evaluate(()=>window.releaseDecode());}
   await host.locator('#overlapVisibility').click();await viewer.locator('.overlap-composite').waitFor();assert.equal(await host.locator('.overlap-composite').getAttribute('data-original'),'yes');
   await host.locator('#overlapVisibility').click();await host.reload();await host.locator('.overlap-cover').waitFor();
   if(scenario==='cached-decode'){await host.waitForFunction(()=>window.releaseDecode);await host.evaluate(()=>window.releaseDecode());}
   await host.locator('#nextButton').click();await viewer.locator('.overlap-composite').waitFor();assert.equal((await host.evaluate(key=>JSON.parse(localStorage.getItem(key)),STORAGE_KEY)).question.imageHidden,false);
  }
  assert.deepEqual(errors,[]);await context.close();console.log('PASS atomic overlap and visibility:',scenario);
 }
}finally{await browser.close();}
