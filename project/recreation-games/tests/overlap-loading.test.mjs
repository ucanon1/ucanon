import assert from 'node:assert/strict';
import {initialState,STORAGE_KEY} from '../js/core.js';
import {illustrationItems} from '../js/illustrations.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch();
const base=process.env.PLAYROOM_URL||'http://127.0.0.1:8765/project/recreation-games/';
const items=illustrationItems.filter(item=>!['image-camera','image-umbrella'].includes(item.id)).slice(0,3);
const slowPath=new URL(items[2].src,base).pathname;
try{
  for(const scenario of ['together','failure','switch-away']){
    const context=await browser.newContext({viewport:{width:1280,height:850}});
    const state=initialState();state.mode='overlap';state.selection.overlap=items.map(item=>item.id);
    await context.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state));},{key:STORAGE_KEY,state});
    let release;const gate=new Promise(resolve=>{release=resolve;});
    await context.route(url=>url.pathname===slowPath,async route=>{
      await gate;
      if(scenario==='failure')await route.abort();else await route.continue();
    });
    const host=await context.newPage(),errors=[];host.on('pageerror',error=>errors.push(error.message));
    await host.goto(base);await host.locator('#startButton').click();
    assert.equal(await host.locator('.overlap-image').count(),0,'ready screen must not expose the question');
    await host.locator('#overlapStart').click();
    await host.waitForFunction(()=>[...document.querySelectorAll('.overlap-image')].filter(img=>img.complete&&img.naturalWidth>0).length===2);
    const popup=host.waitForEvent('popup');await host.locator('#displayButton').click();const viewer=await popup;
    viewer.on('pageerror',error=>errors.push(error.message));
    await viewer.waitForFunction(()=>[...document.querySelectorAll('.overlap-image')].filter(img=>img.complete&&img.naturalWidth>0).length===2);
    for(const page of [host,viewer]){
      assert.equal(await page.locator('.overlap-board').getAttribute('aria-busy'),'true');
      assert.ok(await page.locator('.overlap-image').evaluateAll(es=>es.every(e=>getComputedStyle(e).visibility==='hidden')),'even loaded layers must stay concealed');
    }
    if(scenario==='switch-away'){
      await host.locator('#modeTabs [data-mode="pieces"]').click();await host.locator('#confirmAccept').click();
      await viewer.locator('.tile-cover').first().waitFor();release();
      for(const page of [host,viewer]){
        await page.waitForLoadState('networkidle');
        assert.equal(await page.locator('.overlap-image').count(),0);
        assert.equal(await page.locator('.tile-cover').count(),12);
        assert.equal(await page.locator('.overlap-loading').count(),0);
      }
    }else{
      release();
      for(const page of [host,viewer]){
        if(scenario==='failure'){
          await page.locator('.overlap-board .media-error').waitFor();
          assert.equal(await page.locator('.overlap-image').count(),0,'a failed layer must not expose a partial puzzle');
        }else{
          await page.locator('.overlap-image').first().waitFor({state:'visible'});
          assert.ok(await page.locator('.overlap-image').evaluateAll(es=>es.length===3&&es.every(e=>e.complete&&e.naturalWidth>0&&getComputedStyle(e).visibility==='visible'&&getComputedStyle(e).opacity==='0.35')));
          assert.equal(await page.locator('.overlap-loading').count(),0);
        }
        assert.equal(await page.locator('.overlap-board').getAttribute('aria-busy'),null);
      }
      if(scenario==='together'){
        await host.locator('#nextButton').click();
        await viewer.waitForFunction(()=>document.getElementById('roundLabel').textContent==='ROUND 02');
        for(const page of [host,viewer])await page.locator('.overlap-image').first().waitFor({state:'visible'});
      }
    }
    assert.deepEqual(errors,[]);await context.close();
    console.log(`PASS ${scenario}: delayed overlap layer, host and audience, no partial image reveal.`);
  }
}finally{await browser.close();}
