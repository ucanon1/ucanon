// Test-only data. No Firebase access and no writes outside this page.
const query=new URLSearchParams(location.search),scene=query.get('scene')||'overlap';
const teams=Array.from({length:Number(query.get('teams')||10)},(_,id)=>({id,name:`${id+1}팀 무지개 친구들`,score:id*10}));
const timestamp=()=>({toMillis:()=>Date.now()+3600000});
const room={status:'open',accepting:true,roundId:'fixture-question',round:12,mode:'overlap',theme:'studio',teams,teamIds:teams.map(t=>t.id)};
const state={status:'open',expiresAt:timestamp(),hostSeenAt:timestamp(),controllerUid:'fixture',pending:null,ack:null,snapshot:{revision:'fixture-1',phase:scene==='lobby'?'lobby':'question',mode:scene==='sound'?'sound':scene==='pieces'?'pieces':'overlap',theme:'studio',round:12,teams,points:10,canUndo:true,showHostAnswers:true,audioPlaying:false,buzzer:'가장 먼저 누른 친구 · 10팀 무지개 친구들 · 김민준',timer:{remaining:60,endsAt:null},question:{id:'fixture-question',mode:scene==='sound'?'sound':scene==='pieces'?'pieces':'overlap',seconds:60,answers:Array.from({length:scene==='sound'||scene==='pieces'?1:10},(_,i)=>({id:`answer-${i}`,answer:['자동차','소방차','전동킥보드','바나나','우산','냉장고','해바라기','카메라','다람쥐','비행기'][i]})),awards:{},revealed:true,visible:8,total:100,tiles:[],imageHidden:false}}};
if(query.has('queue'))state.snapshot.buzzQueue=['김민준','이서연','박지우'].map((name,i)=>({id:`fixture:${i}`,name,teamId:i,teamName:teams[i].name,rank:i+1,verdict:'pending',points:0}));
let callback,buzzCallback,count=0;
const snap=()=>({exists:()=>true,data:()=>state,metadata:{fromCache:false,hasPendingWrites:false}});
const connection={ready:Promise.resolve(),auth:{currentUser:{uid:'fixture'}}};
export const createConnection=()=>connection;
export const remoteRef=()=>({kind:'remote'});
export const roomRef=()=>({kind:'room'});
export const memberRef=()=>({kind:'member'});
export const buzzRef=()=>({kind:'buzz'});
export const validRemoteId=id=>id.startsWith('fixture');
export const freshHost=()=>true;
export const remoteError=e=>e.message;
export const cleanCode=value=>String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
export const claimController=async()=>{};
export const serverTimestamp=timestamp;
export const updateDoc=async()=>{};
export const getDoc=async ref=>ref.kind==='remote'?snap():ref.kind==='room'?{exists:()=>true,data:()=>room}:{exists:()=>scene==='buzzer',data:()=>({name:'김민준',teamId:9,uid:'fixture'})};
export function onSnapshot(ref,...args){
 const cb=args.find(x=>typeof x==='function');
 if(ref.kind==='remote'){callback=cb;cb(snap());}else{buzzCallback=cb;cb({exists:()=>false,metadata:{hasPendingWrites:false}});}
 return()=>{};
}
export const watchRoom=(_connection,_code,cb)=>{cb({exists:()=>true,data:()=>room});return()=>{};};
export const registerMember=async()=>{};
export const sendBuzz=async()=>{buzzCallback?.({exists:()=>true,metadata:{hasPendingWrites:false}});};
export async function sendCommand(_connection,_id,_snapshot,action,args){
 const s=state.snapshot,team=teams.find(t=>t.id===args.teamId),id=`command-${++count}`;
 if(action==='adjustUp')team.score+=s.points;
 if(action==='adjustDown')team.score-=s.points;
 if(action==='award'){team.score+=s.points;s.question.awards[args.answerId]=team.id;}
 if(action==='buzzCorrect'||action==='buzzWrong'){
 const row=s.buzzQueue.find(r=>r.id===args.buzzId);row.verdict=action==='buzzCorrect'?'correct':'wrong';
 if(row.verdict==='correct'){row.points=s.points;teams[row.teamId].score+=s.points;s.question.awards[args.answerId]=row.teamId;}
 }
 if(action==='piece')s.question.visible++;
 if(action==='image')s.question.imageHidden=!s.question.imageHidden;
 if(action==='reveal')s.question.revealed=true;
 if(action==='next'){s.round++;s.question.revealed=false;s.question.awards={};}
 s.revision=`fixture-${count+1}`;state.ack={id,ok:true,message:'반영했어요.'};callback(snap());return id;
}
