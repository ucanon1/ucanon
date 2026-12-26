import assert from 'node:assert/strict';
const{chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch({headless:true});
const base=process.env.PLAYROOM_URL||'http://127.0.0.1:8765/project/recreation-games/';
const suffix=process.env.PLAYROOM_PRODUCTION?'':'&emulator=1';
const contexts=await Promise.all(Array.from({length:4},()=>browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})));
const[host,a,b,c]=await Promise.all(contexts.map(x=>x.newPage()));
const errors=[];for(const p of[host,a,b,c])p.on('pageerror',e=>errors.push(e.message));
try{
 await host.setViewportSize({width:1440,height:1100});await host.goto(base+'?live-test=1'+suffix);
 await host.locator('[data-count="10"]').click();await host.locator('[data-team-name="0"]').fill('무지개팀');await host.locator('#startButton').click();
 await host.locator('#liveButton').click();await host.locator('#createRoomButton').click();
 await host.waitForFunction(()=>document.querySelector('#roomCodeDisplay').textContent.length===6,{},{timeout:25000});
 const code=await host.locator('#roomCodeDisplay').textContent();
 const invalidConfigurations=await host.evaluate(async code=>{
  const{getApp}=await import('https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js');const f=await import('https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js');
  const ref=f.doc(f.getFirestore(getApp('moyeora-host')),'rooms',code),room=(await f.getDoc(ref)).data();
  const patches=[{teams:[...room.teams,{id:10,name:'11팀',score:0}],teamIds:[...room.teamIds,10]},{teams:room.teams.map((t,i)=>i===9?{...t,name:''}:t)},{teams:room.teams.map((t,i)=>i===9?{...t,id:8}:t)},{teamIds:[0,1,2,3,4,5,6,7,8,8]},{theme:'unknown'}];
  return Promise.all(patches.map(async patch=>{try{await f.updateDoc(ref,{...patch,updatedAt:f.serverTimestamp()});return 'allowed';}catch(e){return e.code;}}));
 },code);assert.deepEqual(invalidConfigurations,Array(5).fill('permission-denied'));
 async function join(page,name,team){await page.goto(base+'join.html?room='+code+suffix);try{await page.locator('#playerName').waitFor();}catch(error){throw new Error(`Participant ${name}: ${await page.locator('#playerNotice').textContent()}`,{cause:error});}await page.locator('#playerName').fill(name);assert.equal(await page.locator('[name=team]').count(),10);await page.locator(`[name=team][value="${team}"]`).check();await page.locator('#joinButton').click();await page.locator('#buzzButton:enabled').waitFor();}
 await Promise.all([join(a,'민준',0),join(b,'서연',1),join(c,'하늘',9)]);
 await host.waitForFunction(()=>document.querySelector('#participantCount').textContent==='3');await host.locator('#liveDialog [data-close]').click();
 await a.locator('#buzzButton').click();await host.waitForFunction(()=>document.querySelector('#firstBuzzer').textContent.includes('민준'));
 const popup=host.waitForEvent('popup');await host.locator('#displayButton').click();const viewer=await popup;await viewer.locator('#audienceBuzz').waitFor();assert.equal(await viewer.locator('#audienceBuzzName').textContent(),'민준');assert.equal(await viewer.locator('#audienceBuzzTeam').textContent(),'무지개팀');
 await viewer.reload();await viewer.locator('#audienceBuzz').waitFor();assert.equal(await viewer.locator('#audienceBuzzName').textContent(),'민준');
 const direct=await contexts[0].newPage();await direct.goto(base+'?display=1');await direct.locator('#audienceBuzz').waitFor();assert.equal(await direct.locator('#audienceBuzzName').textContent(),'민준');
 await Promise.all([b.locator('#buzzButton').click(),c.locator('#buzzButton').click()]);await host.waitForFunction(()=>document.querySelectorAll('#buzzOrder li').length===2);
 assert.match(await host.locator('#firstBuzzer').textContent(),/무지개팀/);
 assert.equal(await a.locator('#buzzButton').isDisabled(),true);await a.reload();await a.locator('.big-buzzer.pressed').waitFor();
 await host.screenshot({path:'C:/Users/pskpa/.local/share/recreation-games/screenshots/live-host.png',fullPage:true});await a.screenshot({path:'C:/Users/pskpa/.local/share/recreation-games/screenshots/participant-mobile.png',fullPage:true});
 assert.ok(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await host.locator('#answerButton').click();await host.locator('[data-award="0"]').click();await a.waitForFunction(()=>document.querySelector('#playerScore').textContent.includes('10점'));
 await host.locator('#nextButton').click();await Promise.all([a,b,c].map(p=>p.locator('#buzzButton:enabled').waitFor()));assert.equal(await host.locator('#buzzOrder li').count(),0);await viewer.locator('#audienceBuzz').waitFor({state:'hidden'});await direct.locator('#audienceBuzz').waitFor({state:'hidden'});
 await host.locator('#buzzToggle').click();await a.locator('#buzzButton:disabled').waitFor();await host.locator('#buzzToggle').click();await a.locator('#buzzButton:enabled').waitFor();
 await Promise.all([a.locator('#buzzButton').click(),b.locator('#buzzButton').click(),c.locator('#buzzButton').click()]);await host.waitForFunction(()=>document.querySelectorAll('#buzzOrder li').length===2);
 // Check authorization with the participant's existing Firebase session.
 const security=await a.evaluate(async code=>{
  const{getApp}=await import('https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js');const f=await import('https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js');const{getAuth}=await import('https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js');
  const app=getApp('moyeora-participant'),db=f.getFirestore(app),uid=getAuth(app).currentUser.uid,ref=f.doc(db,'rooms',code),room=(await f.getDoc(ref)).data();
  const attempts=[()=>f.updateDoc(ref,{accepting:false,updatedAt:f.serverTimestamp()}),()=>f.getDocs(f.collection(db,'rooms',code,'members')),()=>f.setDoc(f.doc(db,'rooms',code,'rounds',room.roundId,'buzzes',uid),{uid,name:'위조',teamId:0,createdAt:f.serverTimestamp()}),()=>f.setDoc(f.doc(db,'rooms',code,'rounds','old-round','buzzes',uid),{uid,name:'민준',teamId:0,createdAt:f.serverTimestamp()}),()=>f.updateDoc(f.doc(db,'rooms',code,'members',uid),{teamId:99,lastSeenAt:f.serverTimestamp()})];
  return await Promise.all(attempts.map(async fn=>{try{await fn();return'allowed';}catch(e){return e.code;}}));
 },code);assert.deepEqual(security,Array(5).fill('permission-denied'));
 await host.locator('#buzzReset').click();await a.locator('#buzzButton:enabled').waitFor();await viewer.locator('#audienceBuzz').waitFor({state:'hidden'});await a.locator('#buzzButton').click();await host.waitForFunction(()=>document.querySelector('#firstBuzzer').textContent.includes('민준'));
 await host.locator('#playSettingsButton').click();await host.locator('[data-settings-name="0"]').fill('햇살팀');await host.locator('[name=theme][value=peach]').check();await host.locator('#settingsForm button[type=submit]').click();await a.waitForFunction(()=>document.querySelector('#identityTeam').textContent==='햇살팀');await viewer.waitForFunction(()=>document.getElementById('audienceBuzzTeam').textContent==='햇살팀');await Promise.all([a,b,c,viewer].map(p=>p.waitForFunction(()=>document.documentElement.dataset.theme==='peach')));
 for(const [width,height]of [[1280,720],[800,600],[390,844],[844,390]]){await viewer.setViewportSize({width,height});const fit=await viewer.evaluate(()=>{const r=document.getElementById('audienceBuzz').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&document.documentElement.scrollHeight<=innerHeight+1&&document.documentElement.scrollWidth<=innerWidth+1;});assert.ok(fit,`audience buzzer fits ${width}x${height}`);}
 await host.locator('#modeTabs [data-mode="overlap"]').click();await host.locator('#confirmAccept').click();assert.equal(await host.locator('.overlap-composite').count(),0);await viewer.locator('#audienceBuzz').waitFor({state:'hidden'});await a.locator('#buzzButton:disabled').waitFor();let releaseHost;const hostGate=new Promise(resolve=>releaseHost=resolve);await host.route('**/js/host-live.js',async route=>{await hostGate;await route.continue();});await host.reload({waitUntil:'domcontentloaded'});await host.locator('#overlapStart').waitFor();assert.equal(await host.locator('.overlap-composite').count(),0);await host.locator('#overlapStart').click();releaseHost();await a.locator('#buzzButton:enabled').waitFor();await host.unroute('**/js/host-live.js');await host.locator('.overlap-composite').waitFor();assert.equal(await host.locator('.overlap-composite').count(),1);await host.locator('#nextButton').click();assert.equal(await host.locator('#overlapStart').count(),0);

 await host.locator('#playSettingsButton').click();await host.locator('#overlapRange').fill('10');await host.locator('#settingsForm button[type=submit]').click();await host.locator('#nextButton').click();
 const currentRound=await host.locator('#roundLabel').textContent();await a.waitForFunction(round=>document.getElementById('playerRoundLabel').textContent===round,currentRound);
 await a.locator('#buzzButton:enabled').waitFor();await a.locator('#buzzButton').click();await host.waitForFunction(()=>document.getElementById('firstBuzzer').textContent.includes('민준'));await viewer.locator('#audienceBuzz').waitFor();await host.locator('#answerButton').click();await viewer.locator('.overlap-gallery').waitFor();
 for(const [width,height]of [[1920,1080],[1280,720],[800,600],[390,844],[844,390]]){await viewer.setViewportSize({width,height});await viewer.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const problems=await viewer.evaluate(()=>{const bad=[];if(document.documentElement.scrollHeight>innerHeight+1||document.documentElement.scrollWidth>innerWidth+1)bad.push('page overflow');for(const e of document.querySelectorAll('#audienceBuzz,.overlap-object,.overlap-object img,.answer-chip,.team-score-card')){const r=e.getBoundingClientRect();if(r.width<1||r.height<1||r.top<0||r.left<0||r.bottom>innerHeight+1||r.right>innerWidth+1)bad.push(e.className);}return bad;});assert.deepEqual(problems,[],`buzzer and 10 answers fit ${width}x${height}`);}
 await viewer.setViewportSize({width:1366,height:768});await viewer.screenshot({path:'C:/Users/pskpa/.local/share/recreation-games/screenshots/audience-winner-and-gallery.png'});
 await host.locator('#liveButton').click();host.once('dialog',dialog=>dialog.accept());await host.locator('#closeRoomButton').click();await a.waitForFunction(()=>document.querySelector('#buzzerStatus').textContent.includes('게임이 끝났어요'));await viewer.locator('#audienceBuzz').waitFor({state:'hidden'});await direct.locator('#audienceBuzz').waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);console.log('PASS: 10 teams; 3 independent phones; first and simultaneous buzzes; live/late/reloaded/direct audience winner, reset/rename/close and gallery layout; duplicate/reload protection; scores; round reset; pause; rename; ready/reload with delayed host connection; closed room; 5 denied unauthorized writes/reads.');
}finally{await browser.close();}
