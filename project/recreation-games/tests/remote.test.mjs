import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch();
const contexts=await Promise.all([browser.newContext({viewport:{width:1440,height:1000}}),browser.newContext({viewport:{width:390,height:844}}),browser.newContext({viewport:{width:390,height:844}})]);
const [host,phone,other]=await Promise.all(contexts.map(c=>c.newPage()));
const base=process.env.PLAYROOM_URL||'http://127.0.0.1:8765/project/recreation-games/';
const emulator=process.env.PLAYROOM_PRODUCTION?'':'?emulator=1';
const errors=[];for(const page of [host,phone,other])page.on('pageerror',e=>errors.push(e.message));
phone.on('dialog',dialog=>dialog.accept());
const state=()=>host.evaluate(()=>JSON.parse(localStorage.getItem('moyeora.playroom.v1')));
async function command(action,extra=''){
  const button=phone.locator(`[data-command="${action}"]${extra}`).first();
  if(['mode','home','finish'].includes(action)&&!await button.isVisible())await phone.locator('.remote-options summary').click();
  await button.waitFor();await phone.waitForFunction(({action,extra})=>!document.querySelector(`[data-command="${action}"]${extra}`).disabled,{action,extra});
  await button.click();await phone.waitForFunction(()=>document.getElementById('commandStatus').textContent==='반영했어요.'||document.getElementById('commandStatus').classList.contains('error'));
  assert.equal(await phone.locator('#commandStatus').textContent(),'반영했어요.');
}
try{
  await host.goto(base+emulator);await host.locator('[data-count="10"]').click();
  await host.locator('#settingsButton').click();await host.locator('#showHostAnswers').check();await host.locator('[name=theme][value=forest]').check();await host.locator('#settingsForm button[type=submit]').click();
  await host.locator('.game-card[data-mode="overlap"]').click();await host.locator('#startButton').click();await host.locator('#overlapStart').click();
  const first=await state();await host.locator('#timerButton').click();await host.locator('.site-header .brand').click();
  assert.equal(await host.locator('#lobby').isVisible(),true);assert.equal((await state()).timer.endsAt,null);assert.deepEqual((await state()).question,first.question);
  await host.locator('.game-card[data-mode="pieces"]').click();await host.locator('#resumeButton').click();assert.equal((await state()).mode,'overlap');
  await host.locator('#remoteButton').click();await host.locator('#createRemoteButton:enabled').waitFor();await host.locator('#createRemoteButton').click();
  await host.waitForFunction(()=>document.getElementById('remoteUrl').value.includes('#'));
  const url=await host.locator('#remoteUrl').inputValue();
  await phone.goto(url);await phone.locator('#pairButton').click();await phone.locator('#controls').waitFor();await phone.waitForFunction(()=>document.documentElement.dataset.theme==='forest');
  await host.locator('#remoteDialog [data-close]').click();
  await host.locator('#liveButton').click();await host.locator('#createRoomButton').click();
  await host.waitForFunction(()=>document.getElementById('roomCodeDisplay').textContent.length===6);
  const room=await host.locator('#roomCodeDisplay').textContent();await host.locator('#liveDialog [data-close]').click();
  await other.goto(base+'join.html?room='+room+(emulator?'&emulator=1':''));
  await other.locator('#playerName').fill('민준');await other.locator('[name=team][value="0"]').check();await other.locator('#joinButton').click();
  await other.locator('#buzzButton:enabled').waitFor();await other.locator('#buzzButton').click();
  await phone.waitForFunction(()=>document.getElementById('remoteBuzz').textContent.includes('민준'));
  const popup=host.waitForEvent('popup');await host.locator('#displayButton').click();const viewer=await popup;
  await viewer.locator('.overlap-composite').first().waitFor();
  assert.equal(await phone.locator('.remote-team').count(),10);assert.equal(await phone.locator('.remote-answer').count(),3);
  assert.equal(await viewer.locator('#answerArea').isVisible(),false);
  await command('image');await viewer.locator('.overlap-cover').waitFor();assert.equal((await state()).question.imageHidden,true);assert.equal(await viewer.locator('.overlap-composite').isVisible(),false);await command('image');await viewer.locator('.overlap-composite').waitFor();assert.equal((await state()).question.imageHidden,false);
  await command('reveal');assert.equal((await state()).question.revealed,true);await viewer.locator('.answer-chip').first().waitFor();await viewer.locator('.overlap-gallery').waitFor();assert.equal(await viewer.locator('.overlap-object').count(),3);
  await command('award','[data-team="9"]');assert.equal((await state()).teams[9].score,10);
  await command('award','[data-team="1"]');assert.equal((await state()).teams[1].score,10);
  await command('undo');assert.equal((await state()).teams[1].score,0);
  await command('adjustUp','[data-team="9"]');await command('adjustDown','[data-team="9"]');assert.equal((await state()).teams[9].score,10);
  await command('next');assert.equal((await state()).round,first.round+1);
  await command('timer');assert.ok((await state()).timer.endsAt);await command('timer');assert.equal((await state()).timer.endsAt,null);
  console.log('PASS remote controls: pairing, reveal, scores, undo, next and timer.');
  await command('mode','[data-mode="pieces"]');await command('piece');assert.equal((await state()).question.visible,2);
  await viewer.waitForFunction(()=>document.querySelectorAll('.tile-cover.open').length===2);
  await command('home');assert.equal(await host.locator('#lobby').isVisible(),true);await command('resume');assert.equal((await state()).question.visible,2);
  await command('finish');assert.equal(await host.locator('#resultDialog').isVisible(),true);await command('continue');assert.equal(await host.locator('#resultDialog').isVisible(),false);
  await phone.reload();await phone.locator('#controls').waitFor();await phone.waitForFunction(()=>document.documentElement.dataset.theme==='forest');await command('piece');assert.equal((await state()).question.visible,3);
  const oldRevision=await phone.locator('#controls').getAttribute('data-revision');
  await host.reload();await host.locator('#pieceButton').waitFor();
  await host.waitForFunction(()=>document.getElementById('remoteConnectionStatus').textContent.includes('휴대폰이 연결됐'));
  await phone.waitForFunction(old=>document.getElementById('controls').dataset.revision!==old,oldRevision);
  // Wait for the new host's snapshot rather than sending a stale command.
  await phone.waitForFunction(()=>!document.querySelector('[data-command="piece"]').disabled);
  await command('piece');assert.equal((await state()).question.visible,4);
  console.log('PASS remote recovery: modes, pieces, home/resume, results and reloads.');
  // A second independent phone cannot take over or read the paired controller's answers.
  await other.goto(url);await other.locator('#pairButton').click();await other.waitForFunction(()=>document.getElementById('connectionStatus').textContent.includes('권한'));
  assert.equal(await other.locator('#controls').isVisible(),false);
  const denied=await phone.evaluate(async()=>{
    const {getApp}=await import('https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js');const f=await import('https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js');
    const db=f.getFirestore(getApp('moyeora-remote-controller')),ref=f.doc(db,'remotes',location.hash.slice(1));
    const s=(await f.getDoc(ref)).data();
    const attempts=[()=>f.updateDoc(ref,{'snapshot.teams':[]}),()=>f.updateDoc(ref,{ownerUid:'intruder'}),()=>f.getDocs(f.collection(db,'remotes')),()=>f.updateDoc(ref,{pending:{id:crypto.randomUUID(),action:'next',revision:'old',questionId:s.snapshot.questionId,teamId:-1,answerId:'',mode:'',createdAt:f.serverTimestamp()}}),()=>f.updateDoc(ref,{pending:{id:crypto.randomUUID(),action:'adjustUp',revision:s.snapshot.revision,questionId:s.snapshot.questionId,teamId:10,answerId:'',mode:'',createdAt:f.serverTimestamp()}})];
    return Promise.all(attempts.map(async fn=>{try{await fn();return 'allowed';}catch(e){return e.code;}}));
  });assert.deepEqual(denied,Array(5).fill('permission-denied'));
  const beforeOffline=await state();await contexts[1].setOffline(true);
  await phone.waitForFunction(()=>document.getElementById('connectionStatus').textContent.includes('인터넷 연결이 끊겼'));
  assert.equal(await phone.locator('[data-command="piece"]').isDisabled(),true);await contexts[1].setOffline(false);
  await phone.waitForFunction(()=>!document.querySelector('[data-command="piece"]').disabled);assert.equal((await state()).question.visible,beforeOffline.question.visible);
  // A command sent shortly before the PC disconnects must expire, not run later.
  await contexts[0].setOffline(true);await phone.locator('[data-command="piece"]').click();
  await new Promise(resolve=>setTimeout(resolve,11500));await contexts[0].setOffline(false);
  await phone.waitForFunction(()=>document.getElementById('commandStatus').textContent.includes('대기 시간이 지났'));
  assert.equal((await state()).question.visible,beforeOffline.question.visible);
  await command('piece');assert.equal((await state()).question.visible,5);
  await command('mode','[data-mode="sound"]');
  await command('audio');await host.waitForFunction(()=>!document.getElementById('quizAudio').paused);
  await command('repeat');await command('audio');assert.equal(await host.locator('#quizAudio').evaluate(audio=>audio.paused),true);
  await command('mode','[data-mode="pieces"]');
  // Reloading the PC while a command is queued must release the phone's busy state.
  await contexts[0].setOffline(true);await phone.locator('[data-command="piece"]').click();
  await phone.waitForFunction(()=>document.querySelector('[data-command="piece"]').disabled);
  await host.goto('about:blank');await contexts[0].setOffline(false);await host.goto(base+emulator);
  await phone.waitForFunction(()=>document.getElementById('commandStatus').textContent.includes('다시 연결됐'));
  await command('piece');assert.equal((await state()).question.visible,2);
  await mkdir('C:/Users/pskpa/.local/share/recreation-games/screenshots',{recursive:true});
  await phone.screenshot({path:'C:/Users/pskpa/.local/share/recreation-games/screenshots/remote-mobile.png',fullPage:true});
  for(const width of [320,390,768]){await phone.setViewportSize({width,height:844});assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'remote should fit phone width');}
  await host.locator('#remoteButton').click();await host.locator('#stopRemoteButton').click();
  await phone.waitForFunction(()=>document.getElementById('connectionStatus').textContent.includes('종료됐'));
  assert.equal(await phone.locator('[data-command="piece"]').isDisabled(),true);
  await host.locator('#remoteDialog [data-close]').click();await host.locator('#liveButton').click();
  host.once('dialog',dialog=>dialog.accept());await host.locator('#closeRoomButton').click();
  assert.deepEqual(errors,[]);
  console.log('PASS: home/resume; independent phone pairing; 10 teams; answers, scores, undo, timer, modes, pieces, results; audience sync; reload/reconnect; rejected unauthorized writes/reads; offline controls; expired commands; revocation; mobile widths.');
}finally{
  // Close only the isolated test browser's own sessions, including on failure.
  await host.evaluate(async()=>{
    const {getApp}=await import('https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js');
    const f=await import('https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js');
    for(const [key,appName,collection,patch] of [
      ['moyeora.host-remote.v1','moyeora-remote-host','remotes',{status:'closed',pending:null}],
      ['moyeora.host-room.v1','moyeora-host','rooms',{status:'closed',accepting:false,updatedAt:f.serverTimestamp()}]
    ]){
      try{const id=localStorage.getItem(key);if(id)await f.updateDoc(f.doc(f.getFirestore(getApp(appName)),collection,id),patch);}catch{}
    }
  }).catch(()=>{});
  await browser.close();
}
