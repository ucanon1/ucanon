import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SourceTextModule,SyntheticModule,createContext} from 'node:vm';
import {randomUUID} from 'node:crypto';

const settle=async()=>{for(let i=0;i<30;i++)await new Promise(resolve=>setImmediate(resolve));};
const timestamp=ms=>({toMillis:()=>ms});
async function harness({failInitialRead=false,emulator=true,href="http://localhost/remote.html"}={}){
  const elements=new Map(),events=new Map(),documentEvents=new Map();
  const element=id=>{if(!elements.has(id))elements.set(id,{hidden:false,disabled:false,textContent:'',value:'',dataset:{},classList:{toggle(){}},addEventListener(){}});return elements.get(id);};
  let listener,listenerError,subscriptions=0,transactionHook=null,executed=[],revision=0,reads=0;
  const document={hidden:false,getElementById:element,addEventListener:(name,fn)=>documentEvents.set(name,fn)};
  const navigator={onLine:true};
  let record={ownerUid:'owner',controllerUid:'phone',hostId:'old',status:'open',expiresAt:timestamp(Date.now()+3600000),hostSeenAt:timestamp(Date.now()),snapshot:{revision:'0'},pending:null,ack:null};
  const snapshot=()=>({exists:()=>true,data:()=>({...record}),metadata:{fromCache:false,hasPendingWrites:false}});
  const emit=()=>listener?.(snapshot());
  const api={createConnection:()=>({ready:Promise.resolve(),auth:{currentUser:{uid:'owner'}},db:{},emulator}),remoteRef:()=>({}),validRemoteId:()=>true,getDoc:async()=>{if(failInitialRead&&reads++===0)throw new Error('offline');return snapshot();},setDoc:async()=>{},onSnapshot:(_ref,_options,next,error)=>{subscriptions++;listener=next;listenerError=error;emit();return()=>{};},runTransaction:async(_db,fn)=>{
    const patches=[];await fn({get:async()=>snapshot(),update:(_ref,patch)=>patches.push(patch)});
    for(const patch of patches){record={...record,...patch};emit();if(transactionHook)await transactionHook(patch);}
  },serverTimestamp:()=>timestamp(Date.now()),Timestamp:{fromMillis:timestamp},REMOTE_TTL:28800000,COMMAND_LIMIT:10000,remoteError:error=>error.message};
  const context=createContext({document,navigator,location:{href},URL,crypto:{randomUUID},localStorage:{getItem:()=>randomUUID(),setItem(){},removeItem(){}},window:{addEventListener:(name,fn)=>events.set(name,fn)},setInterval(){},setTimeout,clearTimeout,console});
  const source=await readFile(new URL('../js/host-remote.js',import.meta.url),'utf8');
  const module=new SourceTextModule(source,{context});
  await module.link(async specifier=>{
    const exports=specifier.includes('qr-code')?{renderConnectionQr(){}}:api;
    return new SyntheticModule(Object.keys(exports),function(){for(const [key,value]of Object.entries(exports))this.setExport(key,value);},{context});
  });
  await module.evaluate();
  await module.namespace.initHostRemote({getSnapshot:()=>({revision:String(revision)}),execute:async command=>{executed.push(command.id);revision++;},toast(){}});
  await settle();
  const command=(id,age=0)=>({id,createdAt:timestamp(Date.now()-age),action:'piece'});
  return {element,events,documentEvents,document,navigator,executed,command,emit,read:()=>record,set:patch=>{record={...record,...patch};emit();},hook:fn=>{transactionHook=fn;},failListener:()=>listenerError(new Error('unavailable')),subscriptions:()=>subscriptions};
}

test('a new command arriving before the previous acknowledgement finishes is drained immediately',async()=>{
  const h=await harness();
  h.hook(async patch=>{if(patch.ack?.id==='first')h.set({pending:h.command('second')});});
  h.set({pending:h.command('first')});await settle();
  assert.deepEqual(h.executed,['first','second']);
  assert.equal(h.read().pending,null);assert.equal(h.read().ack.id,'second');
});

test('online recovery rejects expired commands without executing them and accepts the next command',async()=>{
  const h=await harness();h.navigator.onLine=false;h.set({pending:h.command('expired',11000)});
  h.navigator.onLine=true;h.events.get('online')();await settle();
  assert.deepEqual(h.executed,[]);assert.equal(h.read().pending,null);assert.equal(h.read().ack.ok,false);
  h.set({pending:h.command('fresh')});await settle();assert.deepEqual(h.executed,['fresh']);
});

test('focus and visibility restoration immediately refresh the host heartbeat',async()=>{
  const h=await harness();h.set({hostSeenAt:timestamp(Date.now()-70000)});
  h.events.get('focus')?.();await settle();assert.ok(Date.now()-h.read().hostSeenAt.toMillis()<1000);
  h.set({hostSeenAt:timestamp(Date.now()-70000)});h.documentEvents.get('visibilitychange')?.();await settle();
  assert.ok(Date.now()-h.read().hostSeenAt.toMillis()<1000);
});

test('ownership transfer prevents an old host from executing or acknowledging new commands',async()=>{
  const h=await harness();h.set({hostId:'another-host',pending:h.command('other')});await settle();
  assert.deepEqual(h.executed,[]);assert.equal(h.read().pending.id,'other');
});

test('a failed host listener is reattached when the host returns',async()=>{
  const h=await harness();h.failListener();h.events.get('focus')();await settle();
  assert.equal(h.subscriptions(),2);h.set({pending:h.command('recovered')});await settle();
  assert.deepEqual(h.executed,['recovered']);
});

test('a failed startup read retains the saved connection and retries online',async()=>{
  const h=await harness({failInitialRead:true});assert.equal(h.subscriptions(),0);
  h.events.get('online')();await settle();assert.equal(h.subscriptions(),1);
  h.set({pending:h.command('restored')});await settle();assert.deepEqual(h.executed,['restored']);
});

test('rapid state updates coalesce while a network write is delayed',async()=>{
  const h=await harness();let release,writes=0;
  h.hook(async patch=>{if(patch.snapshot&&!patch.ack&&++writes===1)await new Promise(resolve=>{release=resolve;});});
  h.events.get('focus')();await settle();
  for(let i=0;i<100;i++)h.events.get('focus')();
  assert.equal(writes,1);release();await settle();assert.equal(writes,2);
});

async function remoteApiHarness(){
  let record={status:'open',expiresAt:timestamp(Date.now()+600000),hostSeenAt:timestamp(Date.now()),controllerUid:'phone',snapshot:{revision:'current'},pending:null},writes=0;
  const connection={ready:Promise.resolve({uid:'phone'}),db:{}};
  const api={createConnection(){},doc(){},getDoc(){},setDoc(){},updateDoc(){},onSnapshot(){},serverTimestamp:()=>timestamp(Date.now()),runTransaction:async(_db,fn)=>fn({get:async()=>({exists:()=>true,data:()=>record}),update:(_ref,patch)=>{writes++;record={...record,...patch};}})};
  const context=createContext({Date,navigator:{onLine:true},crypto:{randomUUID}});
  const module=new SourceTextModule(await readFile(new URL('../js/remote-api.js',import.meta.url),'utf8'),{context});
  await module.link(async specifier=>{const exports=specifier.includes('live-api')?api:{Timestamp:{fromMillis:timestamp}};return new SyntheticModule(Object.keys(exports),function(){for(const [key,value]of Object.entries(exports))this.setExport(key,value);},{context});});
  await module.evaluate();return{api:module.namespace,connection,read:()=>record,set:patch=>{record={...record,...patch};},writes:()=>writes};
}

test('minute-throttled heartbeats remain usable; stale or expired hosts cannot receive commands',async()=>{
  const h=await remoteApiHarness();h.set({hostSeenAt:timestamp(Date.now()-70000)});
  assert.equal(h.api.freshHost(h.read()),true);
  h.set({hostSeenAt:timestamp(Date.now()-121000)});assert.equal(h.api.freshHost(h.read()),false);
  await assert.rejects(h.api.sendCommand(h.connection,'test',{revision:'current'},'piece'),/PC/);
  h.set({hostSeenAt:timestamp(Date.now()),expiresAt:timestamp(Date.now()-1)});assert.equal(h.api.freshHost(h.read()),false);
});

test('an already paired phone can watch a stale host recover, while another phone cannot claim it',async()=>{
  const h=await remoteApiHarness();h.set({hostSeenAt:timestamp(Date.now()-121000)});
  await h.api.claimController(h.connection,'test');assert.equal(h.writes(),0);
  h.set({controllerUid:'another-phone'});await assert.rejects(h.api.claimController(h.connection,'test'),/다른 휴대폰/);
  h.set({controllerUid:''});await assert.rejects(h.api.claimController(h.connection,'test'),/PC/);
});

test('stale revisions and overlapping commands are rejected before any write',async()=>{
  const h=await remoteApiHarness();await assert.rejects(h.api.sendCommand(h.connection,'test',{revision:'old'},'next'),/화면/);
  h.set({pending:{id:'previous'}});await assert.rejects(h.api.sendCommand(h.connection,'test',{revision:'current'},'next'),/앞선 명령/);
  assert.equal(h.writes(),0);
});

async function phoneHarness(){
  const elements=new Map(),events=new Map(),documentEvents=new Map();
  const element=id=>{if(!elements.has(id))elements.set(id,{hidden:false,disabled:false,textContent:'',innerHTML:'',value:'',dataset:{},classList:{toggle(){}},addEventListener(){}});return elements.get(id);};
  const button=element('testCommand');button.dataset={command:'piece',unavailable:'false'};
  let next,onError,sends=0,send=async()=> 'command-1',claims=0;
  const data={status:'open',expiresAt:timestamp(Date.now()+600000),hostSeenAt:timestamp(Date.now()),controllerUid:'phone',pending:null,ack:null,snapshot:{revision:'r1',phase:'question',mode:'pieces',round:1,teams:[{id:0,name:'1팀',score:0},{id:1,name:'2팀',score:0}],points:10,timer:{remaining:60,endsAt:null},question:{id:'q1',mode:'pieces',seconds:60,answers:[],awards:{},revealed:false,visible:1,total:100}}};
  const emit=(patch={},metadata={fromCache:false,hasPendingWrites:false})=>{Object.assign(data,patch);next({exists:()=>true,data:()=>({...data}),metadata});};
  const connection={ready:Promise.resolve(),auth:{currentUser:{uid:'phone'}}};
  const api={createConnection:()=>connection,remoteRef(){},validRemoteId:id=>!!id,getDoc(){},onSnapshot:(_ref,_options,callback,error)=>{next=callback;onError=error;emit();return()=>{};},claimController:async()=>{claims++;},sendCommand:async()=>{sends++;return send();},freshHost:()=>true,remoteError:error=>error.message};
  const context=createContext({Date,URL,document:{hidden:false,getElementById:element,querySelector:()=>element('finish'),querySelectorAll:selector=>selector==='[data-command]'?[button]:[],addEventListener:(name,fn)=>documentEvents.set(name,fn)},navigator:{onLine:true},location:{hash:'',href:'http://localhost/remote.html',origin:'http://localhost',pathname:'/remote.html',search:''},history:{replaceState(){}},window:{addEventListener:(name,fn)=>events.set(name,fn)},setInterval(){},confirm:()=>true});
  const module=new SourceTextModule(await readFile(new URL('../js/remote.js',import.meta.url),'utf8'),{context});
  await module.link(async specifier=>{const exports=specifier.includes('remote-api')?api:specifier.includes('core')?{MODES:{pieces:{title:'조각'}},TEAM_COLORS:['red','blue'],remainingSeconds:()=>60}:specifier.includes('theme')?{applyTheme(){}}:{renderConnectionQr(){}};return new SyntheticModule(Object.keys(exports),function(){for(const [key,value]of Object.entries(exports))this.setExport(key,value);},{context});});
  await module.evaluate();element('connectionLink').value=randomUUID();await element('pairForm').onsubmit({preventDefault(){}});
  return{element,button,emit,documentEvents,events,claims:()=>claims,sends:()=>sends,setSend:fn=>{send=fn;},fail:()=>onError(new Error('listener failed')),click:()=>element('controls').onclick({target:{closest:selector=>selector==='[data-command]'?button:null}})};
}

test('phone stays locked until its own server acknowledgement, even if the send resolves first',async()=>{
  const h=await phoneHarness();await h.click();assert.equal(h.button.disabled,true);
  h.emit({ack:{id:'previous',ok:true,message:'old'},pending:null});await h.click();assert.equal(h.sends(),1);
  h.emit({ack:{id:'command-1',ok:true,message:'done'},pending:null});assert.equal(h.button.disabled,false);assert.equal(h.element('commandStatus').textContent,'done');
});

test('an acknowledgement arriving before the send promise resolves still releases the phone',async()=>{
  const h=await phoneHarness();let resolve;
  h.setSend(()=>new Promise(done=>{resolve=done;}));const click=h.click();
  h.emit({ack:{id:'command-1',ok:true,message:'done'},pending:null});resolve('command-1');await click;
  assert.equal(h.button.disabled,false);
});

test('phone listener failures show their reason and recover on visibility restoration',async()=>{
  const h=await phoneHarness();h.fail();assert.equal(h.button.disabled,true);assert.equal(h.element('connectionStatus').textContent,'listener failed');
  h.documentEvents.get('visibilitychange')();await settle();assert.equal(h.claims(),2);assert.equal(h.button.disabled,false);
});


test('public remote links drop local ports while emulator links retain them',async()=>{
  for(const host of ['localhost','127.0.0.1','[::1]']){
    const h=await harness({emulator:false,href:`http://${host}:8765/project/recreation-games/`});
    const url=new URL(h.element('remoteUrl').value);
    assert.equal(url.origin,'https://ucanon-playroom.web.app');
    assert.equal(url.pathname,'/project/recreation-games/remote.html');
    assert.ok(url.hash);
  }
  const h=await harness({emulator:true,href:'http://localhost:8765/project/recreation-games/'});
  const url=new URL(h.element('remoteUrl').value);
  assert.equal(url.origin,'http://localhost:8765');
  assert.equal(url.search,'?emulator=1');
});
