import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SourceTextModule,SyntheticModule,createContext} from 'node:vm';
import {initialState,judgeBuzz,undo} from '../js/core.js';

async function harness(){
 const state=initialState();state.active=true;state.round=1;
 state.question={id:'q1',mode:'sound',answers:[{id:'a',answer:'사과'}],awards:{},points:10,revealed:false};
 let room={ownerUid:'owner',status:'open',roundId:'q1',round:1,mode:'sound',accepting:true,teams:state.teams};
 let roomListener,buzzListener,rows=[],writes=[];
 const elements=new Map(),events=new Map();
 const element=id=>{if(!elements.has(id))elements.set(id,{hidden:false,value:'',textContent:'',innerHTML:'',disabled:false});return elements.get(id);};
 const api={createConnection:()=>({ready:Promise.resolve(),auth:{currentUser:{uid:'owner'}},emulator:true}),createRoom(){},roomRef:()=>({}),roomTeams:s=>s.teams,
 getDoc:async()=>({exists:()=>true,data:()=>room}),watchRoom:(_c,_r,cb)=>{roomListener=cb;return()=>{};},watchMembers:()=>()=>{},
 watchBuzzes:(_c,_r,_round,cb)=>{buzzListener=cb;return()=>{};},serverTimestamp:()=>0,
 updateDoc:async(_ref,patch)=>{writes.push(patch);room={...room,...patch};roomListener?.({exists:()=>true,data:()=>room});}};
 const context=createContext({document:{getElementById:element},window:{addEventListener:(n,fn)=>events.set(n,fn),dispatchEvent(){}},Event:class{},URL,location:{href:'http://localhost/index.html',hostname:'localhost'},localStorage:{getItem:()=> 'TEST12',setItem(){},removeItem(){}},setInterval(){},crypto:{randomUUID:()=> 'reset'},confirm:()=>true});
 const module=new SourceTextModule(await readFile(new URL('../js/host-live.js',import.meta.url),'utf8'),{context});
 await module.link(specifier=>{const values=specifier.includes('qr-code')?{renderConnectionQr(){}}:api;return new SyntheticModule(Object.keys(values),function(){for(const[k,v]of Object.entries(values))this.setExport(k,v);},{context});});
 await module.evaluate();
 const controller=await module.namespace.initHostLive({getState:()=>state,toast(){},onQueue:r=>rows=r,onJudge:(row,v,a)=>{const ok=judgeBuzz(state,row,v,a);if(ok)events.get('playroom-state')({detail:state});return ok;}});
 const settle=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r));};
 await settle();
 const emit=(ids=['u1','u2','u3'])=>buzzListener({docs:ids.map((id,i)=>({id,data:()=>({uid:id,name:`참가자${i+1}`,teamId:i%2,createdAt:{toMillis:()=>i}})}))});
 return{state,controller,emit,settle,element,rows:()=>rows,writes,room:patch=>{room={...room,...patch};roomListener({exists:()=>true,data:()=>room});},refresh:()=>events.get('playroom-state')({detail:state})};
}
test('host judges only the next responder, publishes team score, and restores queue on undo',async()=>{
 const h=await harness();h.emit();assert.equal(h.rows().length,3);
 assert.deepEqual(Array.from(h.rows(),r=>r.rank),[1,2,3]);
 assert.throws(()=>h.controller.judge('q1:u2','correct','a'));
 h.controller.judge('q1:u1','wrong','');assert.equal(h.rows()[0].verdict,'wrong');
 h.controller.judge('q1:u2','correct','a');await h.settle();
 assert.equal(h.state.teams[1].score,10);assert.equal(h.rows()[1].verdict,'correct');
 assert.equal(h.writes.at(-1).teams[1].score,10);
 assert.throws(()=>h.controller.judge('q1:u2','correct','a'));assert.equal(h.state.teams[1].score,10);
 undo(h.state);h.refresh();assert.equal(h.rows()[1].verdict,'pending');assert.equal(h.state.teams[1].score,0);
 h.room({status:'closed'});assert.equal(h.rows().length,0);assert.throws(()=>h.controller.judge('q1:u2','correct','a'));
});
test('new questions discard stale queue and all responders remain in order beyond fifty',async()=>{
 const h=await harness();h.emit(Array.from({length:65},(_,i)=>`u${i}`));assert.equal(h.rows().length,65);
 h.state.question={...h.state.question,id:'q2',awards:{}};h.state.round=2;h.refresh();await h.settle();
 assert.equal(h.rows().length,0);assert.throws(()=>h.controller.judge('q1:u0','correct','a'));
 h.emit(['new']);assert.equal(h.rows()[0].id,'q2:new');
});
