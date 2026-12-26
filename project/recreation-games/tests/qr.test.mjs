import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import {mkdir} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1280,height:850},reducedMotion:'reduce'});
const host=await context.newPage(),guide=await context.newPage();
const base=process.env.PLAYROOM_URL||'http://127.0.0.1:8765/project/recreation-games/';
const query=process.env.PLAYROOM_PRODUCTION?'':'?emulator=1';
const errors=[];for(const page of [host,guide])page.on('pageerror',error=>errors.push(error.message));
async function decode(page,selector){
  await page.locator(`${selector} svg`).waitFor();
  const pixels=await page.locator(`${selector} svg`).evaluate(async svg=>{
    const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));await image.decode();
    const size=Math.round(svg.getBoundingClientRect().width),canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,size,size);
    return {size,pixels:Array.from(ctx.getImageData(0,0,size,size).data)};
  });
  const decoded=jsQR(new Uint8ClampedArray(pixels.pixels),pixels.size,pixels.size);
  assert.ok(decoded,'QR code must be readable at its actual displayed size');
  return decoded.data;
}
try{
  await host.goto(base+query);await host.locator('#remoteButton').click();await host.locator('#createRemoteButton:enabled').waitFor();await host.locator('#createRemoteButton').click();
  await host.locator('#remoteQr svg').waitFor();
  const previous=await host.locator('#remoteUrl').inputValue();assert.equal(await decode(host,'#remoteQr'),previous);
  await host.locator('#createRemoteButton').click();
  await host.waitForFunction(previous=>document.getElementById('remoteUrl').value!==previous,previous);
  const current=await host.locator('#remoteUrl').inputValue();assert.equal(await decode(host,'#remoteQr'),current);
  assert.ok(new URL(current).hash.length>30,'the full private connection fragment must be retained');
  await mkdir('C:/Users/pskpa/.local/share/recreation-games/screenshots',{recursive:true});
  await host.locator('#remoteDialog').screenshot({path:'C:/Users/pskpa/.local/share/recreation-games/screenshots/remote-qr-dialog.png'});
  await guide.goto(current);assert.equal(await decode(guide,'#pairQr'),current);
  await guide.locator('#connectionLink').fill('');assert.equal(await guide.locator('#pairQr').isVisible(),false);
  await guide.locator('#connectionLink').fill('https://example.com/#'+new URL(current).hash.slice(1));assert.equal(await guide.locator('#pairQr').isVisible(),false);
  await guide.locator('#connectionLink').fill(current);assert.equal(await decode(guide,'#pairQr'),current);
  await guide.setViewportSize({width:320,height:844});assert.equal(await decode(guide,'#pairQr'),current);
  assert.ok(await guide.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await host.locator('#remoteDialog [data-close]').click();await host.locator('#liveButton').click();await host.locator('#createRoomButton').click();
  await host.locator('#joinQr svg').waitFor();const join=await host.locator('#joinUrl').inputValue();assert.equal(await decode(host,'#joinQr'),join);
  assert.equal(new URL(join).searchParams.get('room'),await host.locator('#roomCodeDisplay').textContent());
  await host.setViewportSize({width:390,height:844});assert.equal(await decode(host,'#joinQr'),join);
  assert.ok(await host.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await host.locator('#liveDialog').screenshot({path:'C:/Users/pskpa/.local/share/recreation-games/screenshots/join-qr-mobile.png'});
  host.once('dialog',dialog=>dialog.accept());await host.locator('#closeRoomButton').click();await host.locator('#joinQr').waitFor({state:'hidden'});
  await host.locator('#liveDialog [data-close]').click();await host.locator('#remoteButton').click();await host.locator('#stopRemoteButton').click();await host.locator('#remoteQr').waitFor({state:'hidden'});
  // QR generation must work without an external QR service or network request.
  await context.setOffline(true);
  await guide.locator('#connectionLink').fill(current.replace(new URL(current).hash,'#11111111-1111-4111-8111-111111111111'));
  const offline=await guide.locator('#connectionLink').inputValue();assert.equal(await decode(guide,'#pairQr'),offline);
  await context.setOffline(false);
  assert.deepEqual(errors,[]);
  console.log('PASS: remote/participant/pairing QR decoding, complete URL and fragment, link rotation, ended-session hiding, invalid/empty input, small screens and offline local generation.');
}finally{
  await context.setOffline(false);
  await host.evaluate(async()=>{
    const {getApp}=await import('https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js');const f=await import('https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js');
    for(const [key,app,collection,patch] of [['moyeora.host-remote.v1','moyeora-remote-host','remotes',{status:'closed',pending:null}],['moyeora.host-room.v1','moyeora-host','rooms',{status:'closed',accepting:false,updatedAt:f.serverTimestamp()}]]){
      try{const id=localStorage.getItem(key);if(id)await f.updateDoc(f.doc(f.getFirestore(getApp(app)),collection,id),patch);}catch{}
    }
  }).catch(()=>{});
  await browser.close();
}
