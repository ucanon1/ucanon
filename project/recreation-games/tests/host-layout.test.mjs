import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);const browser=await chromium.launch();
const base=process.env.PLAYROOM_URL||'http://127.0.0.1:8765/project/recreation-games/';
try{
 for(const size of [[1366,768],[1280,720],[1024,768],[800,600],[390,844],[844,390]]){
  const page=await browser.newPage({viewport:{width:size[0],height:size[1]}});await page.goto(base);await page.locator('[data-count="10"]').click();
  await page.locator('#helpButton').click();await page.locator('.help-topic').filter({hasText:'스마트폰 진행 리모컨 연결과 사용'}).locator('summary').click();
  assert.ok(await page.locator('#helpDialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1));await page.locator('#helpDialog .dialog-heading [data-close]').click();
  await page.locator('#settingsButton').click();await page.locator('#overlapRange').fill('10');await page.locator('#settingsForm button[type=submit]').click();
  await page.locator('.game-card[data-mode="overlap"]').click();await page.locator('#startButton').click();await page.locator('#overlapStart').click();await page.locator('.overlap-composite').waitFor();
  await page.locator('#answerButton').click();await page.waitForFunction(()=>document.body.classList.contains('host-overlap-answer'));
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const failures=await page.evaluate(()=>[...document.querySelectorAll('#answerArea,.answer-chip,#nextButton,.overlap-board')].filter(el=>{const r=el.getBoundingClientRect();return r.top<0||r.bottom>innerHeight+1||r.left<0||r.right>innerWidth+1;}).map(el=>({class:el.className,rect:el.getBoundingClientRect().toJSON()})));
  assert.deepEqual(failures,[],`all answers and picture visible at ${size}`);
  if(size[0]===1366)await page.screenshot({path:'C:/Users/pskpa/.local/share/recreation-games/screenshots/host-overlap-revealed.png'});
  await page.close();console.log('PASS host answers/help',size.join('x'));
 }
}finally{await browser.close();}
