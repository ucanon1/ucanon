import assert from'node:assert/strict';
const{chromium}=await import(process.env.PLAYWRIGHT_MODULE),browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1100}});const base=process.env.PLAYROOM_URL||'http://127.0.0.1:8765/project/recreation-games/';
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('moyeora.playroom.v1')));
try{
 await page.goto(base);await page.locator('#bankButton').click();
 assert.equal(await page.locator('[data-select-item]').count(),299);await page.locator('#bankSelectNone').click();await page.locator('[data-select-item="audio-dog"]').check();
 await page.locator('[data-bank="overlap"]').click();assert.equal(await page.locator('[data-select-item]').count(),300);await page.locator('#bankSelectNone').click();await page.locator('[data-select-item]').nth(0).check();await page.locator('[data-select-item]').nth(1).check();
 await page.locator('[data-bank="pieces"]').click();assert.equal(await page.locator('[data-select-item]').count(),300);await page.locator('#bankSelectNone').click();await page.locator('[data-select-item="photo-apple"]').check();
 await page.screenshot({path:'C:/Users/pskpa/.local/share/recreation-games/screenshots/photo-library.png',fullPage:true});
 await page.locator('#bankDialog [data-close]').click();await page.locator('#startButton').click();assert.equal((await state()).question.answers[0].id,'audio-dog');await page.locator('#nextButton').click();assert.equal((await state()).question.answers[0].id,'audio-dog');
 await page.locator('#modeTabs [data-mode="overlap"]').click();await page.locator('#confirmAccept').click();await page.locator('#overlapStart').click();await page.locator('#bankDialog[open]').waitFor();assert.match(await page.locator('#selectionNotice').textContent(),/3/);
 await page.locator('#bankDialog [data-close]').click();await page.locator('#playSettingsButton').click();await page.locator('#overlapRange').evaluate(el=>{el.value=2;el.dispatchEvent(new Event('input',{bubbles:true}));});await page.locator('#settingsForm button[type=submit]').click();await page.locator('#overlapStart').click();
 assert.equal((await state()).question.answers.length,2);const current=await state();assert.ok(current.question.answers.every(i=>current.selection.overlap.includes(i.id)));
 await page.locator('#modeTabs [data-mode="pieces"]').click();await page.locator('#confirmAccept').click();assert.equal((await state()).question.answers[0].id,'photo-apple');await page.reload();await page.locator('#pieceButton').waitFor();assert.equal((await state()).selection.sound[0],'audio-dog');
 const assets=await page.evaluate(async()=>{const{photoItems}=await import('./js/photo-catalog.js');const{illustrationItems}=await import('./js/illustrations.js');return await Promise.all([...photoItems,...illustrationItems].map(item=>new Promise(resolve=>{const im=new Image();im.onload=()=>resolve(true);im.onerror=()=>resolve(item.id);im.src=item.src;})));});assert.ok(assets.every(x=>x===true),JSON.stringify(assets.filter(x=>x!==true)));
 console.log('PASS: 299/300/300 library counts, independent selection, insufficient selection guard, selected-only questions, persistence, 600 image files load.');
}finally{await browser.close();}
