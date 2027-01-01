import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_TEAMS, TEAM_COLORS, THEMES, initialState, makeTiles, makeOverlapLayout, revealOrder, pickItems, uniqueAnswers, award, judgeBuzz, undo, remainingSeconds, isOneWord, readState,itemsForMode,selectedItems } from '../js/core.js';
import { imageItems, audioItems } from '../js/art.js';
import {illustrationItems}from'../js/illustrations.js';
import {photoItems}from'../js/photo-catalog.js';
import{existsSync}from'node:fs';
import { SOUND_REPLACEMENTS } from '../js/sound-replacements.js';

test('saved sound selections follow approved replacements without changing scores or image choices',()=>{
 const s=initialState();
 s.teams[0].score=70;
 s.selection.sound=['audio-plasticbag','audio-velcro','audio-walkietalkie','audio-ricecooker','audio-umbrella','custom-recording','audio-dog'];
 s.selection.overlap=['image-camera'];s.selection.pieces=[];
 s.used.sound=['audio-plasticbag','audio-velcro','audio-dog'];
 const restored=readState(JSON.stringify(s));
 assert.deepEqual(restored.selection.sound,['audio-walkietalkie','audio-fax','custom-recording','audio-dog']);
 assert.deepEqual(restored.used.sound,['audio-dog']);
 assert.deepEqual(restored.selection.overlap,s.selection.overlap);
 assert.deepEqual(restored.selection.pieces,[]);
 assert.equal(restored.teams[0].score,70);
 assert.deepEqual(readState(JSON.stringify(restored)),restored);
 const available=new Set(audioItems.map(item=>item.id));
 for(const [oldId,newId] of Object.entries(SOUND_REPLACEMENTS)){
  assert.equal(available.has(oldId),false);
  const saved=initialState();saved.selection.sound=[oldId];
  const questions=selectedItems(readState(JSON.stringify(saved)),audioItems,'sound');
  assert.deepEqual(questions.map(item=>item.id),newId===null?[]:[newId]);
 }
 for(const selection of [null,[]]){
  const saved=initialState();saved.selection.sound=selection;
  assert.deepEqual(readState(JSON.stringify(saved)).selection.sound,selection);
 }
});

test('all supported piece counts cover the whole image without overlap', () => {
  for(let n=5;n<=100;n++){
    const tiles=makeTiles(n); assert.equal(tiles.length,n);
    assert.ok(Math.abs(tiles.reduce((sum,t)=>sum+t.w*t.h,0)-1)<1e-10);
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
      const a=tiles[i],b=tiles[j];
      const w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
      assert.ok(w<1e-10||h<1e-10,'tiles must not overlap');
    }
    const order=revealOrder(tiles);assert.equal(new Set(order).size,n);assert.ok(order.every(i=>i>=0&&i<n));
  }
  assert.throws(()=>makeTiles(4));assert.throws(()=>makeTiles(101));
});
test('built-in answers are single words and image pool supports ten unique objects',()=>{
  assert.equal(imageItems.length,20);assert.equal(audioItems.length,297);
  assert.ok([...imageItems,...audioItems].every(i=>isOneWord(i.answer)));
  assert.equal(uniqueAnswers(imageItems).length,20);
  for(let n=2;n<=10;n++)assert.equal(new Set(pickItems(imageItems,n,[]).picked.map(i=>i.answer)).size,n);
  assert.equal(isOneWord('전기 주전자'),false);assert.equal(isOneWord('<script>'),false);assert.equal(isOneWord(''),false);
});
test('three independent libraries contain all local assets and unique one-word answers',()=>{
 const all=[...illustrationItems,...photoItems,...audioItems];
 for(const[mode,count]of[['sound',297],['overlap',300],['pieces',300]]){
  const items=itemsForMode(all,mode);assert.equal(items.length,count);assert.equal(uniqueAnswers(items).length,count);
  assert.ok(items.every(x=>isOneWord(x.answer)));for(const item of items)if(!item.src.startsWith('data:'))assert.ok(existsSync(new URL('../'+item.src,import.meta.url)),item.src);
 }
 assert.ok(audioItems.every(x=>!['가위','지퍼'].includes(x.answer)));
 assert.ok(photoItems.every(x=>/\.(jpg|jpeg|png|webp)$/i.test(x.src)&&x.source&&x.author&&x.license));
 const s=initialState();s.selection.sound=[audioItems[0].id];s.selection.overlap=[];
 assert.deepEqual(selectedItems(s,all,'sound'),[audioItems[0]]);assert.equal(selectedItems(s,all,'overlap').length,0);assert.equal(selectedItems(s,all,'pieces').length,300);
 s.selection.pieces=[photoItems[0].id];assert.equal(selectedItems(s,all,'pieces').length,1);assert.equal(selectedItems(s,all,'overlap').length,0);
});
test('2–10 teams restore, including old saves; 11 teams are rejected',()=>{
 assert.equal(TEAM_COLORS.length,MAX_TEAMS);assert.equal(new Set(TEAM_COLORS).size,MAX_TEAMS);
 for(let count=2;count<=MAX_TEAMS;count++){
  const s=initialState();s.teams=Array.from({length:count},(_,id)=>({id,name:`${id+1}팀`,score:0}));delete s.selection;delete s.settings.theme;
  assert.equal(award(s,count-1,null,10),true);
  const restored=readState(JSON.stringify(s));assert.equal(restored.teams.length,count);assert.equal(restored.teams.at(-1).score,10);assert.equal(restored.settings.theme,'studio');assert.deepEqual(restored.selection,{sound:null,overlap:null,pieces:null});
  assert.equal(undo(restored),true);assert.equal(restored.teams.at(-1).score,0);
 }
 const s=initialState();s.teams=Array.from({length:11},(_,id)=>({id,name:`${id+1}팀`,score:0}));assert.equal(readState(JSON.stringify(s)),null);
});
test('five themes persist and unknown themes fall back without losing scores',()=>{
 assert.equal(THEMES.length,5);
 for(const {id}of THEMES){const s=initialState();s.settings.theme=id;s.teams[0].score=30;const restored=readState(JSON.stringify(s));assert.equal(restored.settings.theme,id);assert.equal(restored.teams[0].score,30);}
 const s=initialState();s.settings.theme='unknown';assert.equal(readState(JSON.stringify(s)).settings.theme,'studio');
});
test('deck avoids repeats and resets once insufficient objects remain',()=>{
  const first=pickItems(imageItems,10,[]),second=pickItems(imageItems,10,first.used);
  assert.equal(new Set([...first.picked,...second.picked].map(i=>i.id)).size,20);
  assert.equal(pickItems(imageItems,10,second.used).picked.length,10);
  assert.throws(()=>pickItems(imageItems,21,[]));
});
function questionState(){const s=initialState();s.question={id:'q1',revealed:true,points:10,awards:{},answers:[{id:'a',answer:'우산'},{id:'b',answer:'가위'}]};return s;}
test('each answer awards exactly once and undo makes it available again',()=>{
  const s=questionState();assert.equal(award(s,0,'a'),true);assert.equal(award(s,1,'a'),false);assert.equal(s.teams[0].score,10);
  assert.equal(award(s,1,'b'),true);assert.equal(s.teams[1].score,10);
  assert.equal(undo(s),true);assert.equal(s.teams[1].score,0);assert.equal(s.question.awards.b,undefined);
  assert.equal(award(s,0,'b'),true);assert.equal(s.teams[0].score,20);
});
test('hidden answers, unknown answers and missing teams cannot receive awards',()=>{
  const s=questionState();s.question.revealed=false;assert.equal(award(s,0,'a'),false);s.question.revealed=true;
  assert.equal(award(s,0,'missing'),false);assert.equal(award(s,9,'a'),false);assert.equal(award(s,0,null,NaN),false);
});
test('manual adjustments and undo of previous rounds preserve current awards',()=>{
  const s=questionState();award(s,0,'a');s.question={...s.question,id:'q2',awards:{a:1}};
  assert.equal(undo(s),true);assert.equal(s.teams[0].score,0);assert.equal(s.question.awards.a,1);
  award(s,1,null,-20);assert.equal(s.teams[1].score,-20);undo(s);assert.equal(s.teams[1].score,0);
});
test('wall-clock timer survives background tabs and never shows negative values',()=>{
  assert.equal(remainingSeconds({remaining:60,endsAt:12000},10001),2);
  assert.equal(remainingSeconds({remaining:60,endsAt:12000},14000),0);
  assert.equal(remainingSeconds({remaining:23,endsAt:null},90000),23);
});
test('persisted state is validated instead of crashing on corrupt JSON',()=>{
  const s=initialState();assert.deepEqual(readState(JSON.stringify(s)),s);
  assert.equal(readState('bad'),null);assert.equal(readState(null),null);
  s.teams=[];assert.equal(readState(JSON.stringify(s)),null);
  const s2=initialState();s2.settings.pieces=101;assert.equal(readState(JSON.stringify(s2)),null);
});

test('global host answer preference persists and older saves default to hidden',()=>{
  const s=initialState();assert.equal(s.settings.showHostAnswers,false);
  s.settings.showHostAnswers=true;assert.equal(readState(JSON.stringify(s)).settings.showHostAnswers,true);
  delete s.settings.showHostAnswers;assert.equal(readState(JSON.stringify(s)).settings.showHostAnswers,false);
  s.settings.showHostAnswers='true';assert.equal(readState(JSON.stringify(s)).settings.showHostAnswers,false);
});

test('100-piece sessions survive reload and out-of-range settings are rejected',()=>{
  const s=initialState();s.active=true;s.mode='pieces';s.settings.pieces=100;
  const tiles=makeTiles(100);s.question={id:'max-pieces',mode:'pieces',answers:[{id:'photo-apple',answer:'사과'}],revealed:false,awards:{},points:10,seconds:60,visible:100,tiles,order:revealOrder(tiles),layout:[{x:50,y:50,rotation:0,size:75}]};
  const restored=readState(JSON.stringify(s));assert.equal(restored.question.tiles.length,100);assert.equal(restored.question.visible,100);assert.equal(restored.question.imageHidden,false);
  s.settings.pieces=101;assert.equal(readState(JSON.stringify(s)),null);s.settings.pieces=100;s.question.tiles.push(tiles[0]);assert.equal(readState(JSON.stringify(s)),null);
});
test('overlap layout keeps object centers together with mixed orientations',()=>{
  const layout=makeOverlapLayout(10);assert.equal(layout.length,10);
  assert.ok(layout.every(p=>p.x>=42&&p.x<=58&&p.y>=43&&p.y<=57&&Math.abs(p.rotation)>=25&&Math.abs(p.rotation)<=140));
  assert.ok(new Set(layout.map(p=>p.rotation)).size>1);
});


test('buzzer verdicts score once before reveal, wrong scores zero, and undo restores eligibility',()=>{
 const s=questionState();s.active=true;s.question.revealed=false;
 const first={id:'q1:u1',name:'민준',teamId:0},second={id:'q1:u2',name:'서연',teamId:1};
 assert.equal(judgeBuzz(s,first,'wrong'),true);assert.equal(s.teams[0].score,0);
 assert.equal(judgeBuzz(s,first,'correct','a'),false);
 assert.equal(judgeBuzz(s,second,'correct','a'),true);assert.equal(s.teams[1].score,s.question.points);
 assert.equal(s.question.revealed,false);assert.equal(judgeBuzz(s,second,'correct','a'),false);
 assert.equal(judgeBuzz(s,{id:'q1:u3',name:'지우',teamId:0},'correct','a'),false);
 undo(s);assert.equal(s.teams[1].score,0);assert.equal(s.question.judgements[second.id],undefined);assert.equal(s.question.awards.a,undefined);
 undo(s);assert.equal(s.question.judgements[first.id],undefined);assert.equal(s.teams[0].score,0);
 assert.equal(judgeBuzz(s,first,'correct','missing'),false);
 assert.equal(judgeBuzz(s,{...first,teamId:99},'wrong'),false);
 s.active=false;assert.equal(judgeBuzz(s,first,'correct','a'),false);
});
