import {createConnection,remoteRef,validRemoteId,getDoc,onSnapshot,claimController,sendCommand,freshHost,remoteError} from './remote-api.js';
import {MODES,TEAM_COLORS,remainingSeconds} from './core.js';
import {applyTheme} from './theme.js';
import {renderConnectionQr} from './qr-code.js';
const $=id=>document.getElementById(id),escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let connection=null;
async function connect(){connection??=createConnection('remote-controller');await connection.ready;}
function renderPairQr(){
  try{
    const value=$('connectionLink').value.trim();
    const url=validRemoteId(value)?new URL(`${location.pathname}${location.search}#${value}`,location.href):new URL(value);
    if(url.origin!==location.origin||!validRemoteId(url.hash.slice(1)))throw new Error('Invalid link');
    renderConnectionQr($('pairQr'),url.href,'이 연결 주소를 스마트폰 카메라로 스캔하세요');
  }catch{renderConnectionQr($('pairQr'),'');}
}
$('connectionLink').addEventListener('input',renderPairQr);
let id=location.hash.slice(1),data=null,stop=null,selectedAnswer='',busy=false,pendingId=null,serverReady=false,connecting=false,connectionError='',commandStartedAt=0;
const message=(text,error=false)=>{$('commandStatus').textContent=text;$('commandStatus').classList.toggle('error',error);};
function usable(){return !!data&&navigator.onLine&&serverReady&&freshHost(data)&&data.controllerUid===connection.auth.currentUser?.uid&&!busy&&!data.pending;}
function connectionStatus(){
  $('reconnectButton').hidden=!validRemoteId(id);
  $('reconnectButton').disabled=connecting||!navigator.onLine;
  $('reconnectButton').textContent=connecting?'연결 확인 중…':'연결 상태 다시 확인';
  if(!data){if(connectionError)$('connectionStatus').textContent=connectionError;return;}
  const online=navigator.onLine&&serverReady&&freshHost(data);
  $('connectionStatus').className=`remote-status ${online?'online':'offline'}`;
  $('connectionStatus').textContent=data.status!=='open'||data.expiresAt.toMillis()<=Date.now()?'연결이 종료됐어요. PC에서 새 연결 주소를 만들어 주세요.':!navigator.onLine?'인터넷 연결이 끊겼어요. 다시 연결된 후 조작해 주세요.':connectionError||(!online?'PC 연결을 기다리고 있어요. PC 진행자 탭을 한 번 열어 주세요.':busy||data.pending?'PC에서 명령을 처리하고 있어요…':'● PC와 연결됨 · 이 휴대폰으로 진행할 수 있어요');
  const waitingSince=data.pending?.createdAt?.toMillis()||(busy?commandStartedAt:0);
  if(waitingSince&&Date.now()-waitingSince>10000)message('PC 응답이 늦어요. PC 진행자 탭을 열고 연결 상태를 다시 확인해 주세요. 처리 결과를 확인할 때까지 버튼을 잠시 잠가요.',true);
  document.querySelectorAll('[data-command]').forEach(button=>button.disabled=!usable()||button.dataset.unavailable==='true');
  document.querySelectorAll('[data-select-answer]').forEach(button=>button.disabled=!usable()||button.dataset.scored==='true');
}
function tick(){
  if(data){const s=data.snapshot;const seconds=remainingSeconds(s.timer);$('remoteTimer').textContent=s.question?.seconds===0?'∞':`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;}
  connectionStatus();
}
const control=(action,label,{disabled=false,primary=false,wide=false}={})=>`<button class="${primary?'primary':'secondary'} ${wide?'wide':''}" data-command="${action}" data-unavailable="${disabled}">${label}</button>`;
function render(){
  if(!data)return;
  const s=data.snapshot,q=s.question,active=s.phase==='question',available=q?.revealed?q.answers.filter(a=>q.awards[a.id]===undefined):[];
  applyTheme(s.theme);
  $('controls').dataset.revision=s.revision;
  if(!available.some(a=>a.id===selectedAnswer))selectedAnswer=available[0]?.id||'';
  $('controls').hidden=false;$('pairPanel').hidden=true;
  $('remoteRound').textContent=s.phase==='lobby'?'메인 화면':s.phase==='ready'?'READY':`ROUND ${String(s.round).padStart(2,'0')}`;
  $('remoteTitle').textContent=s.phase==='results'?'최종 순위':MODES[s.mode]?.title||'게임 준비';
  $('remoteHint').textContent=s.phase==='lobby'?'팀과 출제 설정은 PC에서 바꿀 수 있어요.':s.phase==='ready'?'시작을 누르면 첫 문제가 함께 나타나요.':s.phase==='results'?'함께한 팀들의 점수를 확인하세요.':q?.revealed?'정답 공개 완료 · 맞힌 팀에 점수를 주세요.':q?.mode==='pieces'?`${q.visible} / ${q.total}조각 공개`:'팀들의 정답을 기다리고 있어요.';
  $('remoteBuzz').hidden=!s.buzzer||s.buzzer.includes('기다리고');$('remoteBuzz').textContent=s.buzzer;
  const showAnswers=active&&q&&(q.revealed||s.showHostAnswers);
  $('remoteAnswers').hidden=!showAnswers;
  $('remoteAnswers').innerHTML=showAnswers?`<p>${q.revealed?'맞힌 단어를 선택한 뒤 팀에 점수를 주세요.':'진행자용 정답 · 관객에게는 아직 보이지 않아요.'}</p>`+q.answers.map(a=>{
    const team=s.teams.find(t=>t.id===q.awards[a.id]);
    return q.revealed?`<button class="remote-answer ${team?'scored':''} ${selectedAnswer===a.id?'selected':''}" data-select-answer="${escape(a.id)}" data-scored="${!!team}">${escape(a.answer)}${team?`<small>✓ ${escape(team.name)}</small>`:''}</button>`:`<span class="remote-answer">${escape(a.answer)}</span>`;
  }).join(''):'';
  $('mainControls').innerHTML=s.phase==='results'?control('continue','계속 진행',{primary:true,wide:true}):s.phase==='lobby'?control('start','새 문제로 시작',{primary:true,wide:true})+(q?control('resume','진행 중인 문제 이어하기',{wide:true}):''):s.phase==='ready'?control('start','첫 문제 시작',{primary:true,wide:true}):
    control('next','다음 문제 →',{primary:true,wide:true})+control('reveal',q?.revealed?'정답 공개됨 ✓':'정답 공개',{disabled:q?.revealed})+control('timer',s.timer.endsAt?'타이머 일시정지':'타이머 시작',{disabled:!q?.seconds})+
    (q?.mode==='pieces'?control('piece','조각 더 보기 ＋',{wide:true,disabled:q.revealed||q.visible>=q.total}):q?.mode==='sound'?control('audio',s.audioPlaying?'소리 일시정지':'소리 재생 ▶')+control('repeat','처음부터 다시 듣기'):control('image',q?.imageHidden?'이미지 다시 보기':'이미지 잠시 숨기기',{wide:true}));
  $('scoreHint').textContent=available.length?`‘${q.answers.find(a=>a.id===selectedAnswer)?.answer}’ 정답을 맞힌 팀은?`:'정답 공개 후 채점할 수 있어요. + / −는 점수 보정입니다.';
  $('remoteTeams').innerHTML=s.teams.map(t=>`<button class="remote-team" style="--team:${TEAM_COLORS[t.id]}" data-command="award" data-team="${t.id}" data-unavailable="${!active||!available.length}" aria-label="${escape(t.name)} 정답 ${q?.points||s.points}점 부여" title="${escape(t.name)}"><strong>${escape(t.name)}</strong><span>${t.score}<small>점</small></span><small class="remote-award-label">정답 +${q?.points||s.points}</small></button>`).join('');
  const adjustTeam=$('adjustTeam').value;
  $('adjustTeam').innerHTML=s.teams.map(t=>`<option value="${t.id}">${escape(t.name)}</option>`).join('');
  $('adjustTeam').value=String(s.teams.some(t=>String(t.id)===adjustTeam)?adjustTeam:s.teams[0]?.id??'');
  updateAdjustment();
  const rows=active?s.buzzQueue||[]:[],next=rows.find(r=>r.verdict==='pending');
  $('remoteJudging').hidden=!rows.length;
  $('scoreTitle').textContent=rows.length?'참가자 채점':'팀을 눌러 채점';
  $('remoteTeams').hidden=!!rows.length;$('scoreHint').hidden=!!rows.length;
  $('remoteBuzz').hidden=!!rows.length||$('remoteBuzz').hidden;
  $('remoteCurrent').textContent=next?`${next.rank}번째 · ${next.name} · ${next.teamName}`:'접수된 참가자 채점을 마쳤어요.';
  const judgeAnswers=q?.answers.filter(a=>q.awards[a.id]===undefined)||[],previous=$('judgeAnswer').value;
  $('judgeAnswer').innerHTML=judgeAnswers.map(a=>`<option value="${escape(a.id)}">${escape(a.answer)}</option>`).join('');
  $('judgeAnswer').value=judgeAnswers.some(a=>a.id===previous)?previous:judgeAnswers[0]?.id||'';
  $('judgeAnswer').hidden=judgeAnswers.length<2;
  $('judgeCorrect').dataset.unavailable=String(!next||!judgeAnswers.length);
  $('judgeWrong').dataset.unavailable=String(!next);
  $('judgeCorrect').textContent=`정답 +${q?.points||s.points}점`;
  $('judgeCorrect').dataset.buzzId=$('judgeWrong').dataset.buzzId=next?.id||'';
  $('remoteQueue').innerHTML=rows.map(r=>`<li class="buzz-${r.verdict}"><span>${r.rank}번째</span><strong>${escape(r.name)}</strong><span>${escape(r.teamName)}</span><b>${r.verdict==='correct'?`정답 +${r.points}점`:r.verdict==='wrong'?'오답':'대기'}</b></li>`).join('');
  $('remoteUndo').dataset.unavailable=String(!s.canUndo);
  document.querySelector('[data-command="finish"]').dataset.unavailable=String(s.phase==='lobby'||s.phase==='results');
  tick();
}
function acceptAck(){
  if(!serverReady||!pendingId)return;
  if(data?.ack?.id===pendingId){message(data.ack.message,!data.ack.ok);busy=false;pendingId=null;}
}
function updateAdjustment(){
  const s=data?.snapshot,team=s?.teams.find(t=>String(t.id)===$('adjustTeam').value);
  if(!team)return;
  $('adjustTeamScore').textContent=`${team.name} · 현재 ${team.score}점`;
  for(const [id,sign]of[['adjustDown','−'],['adjustUp','+']]){
    $(id).dataset.team=String(team.id);$(id).textContent=`${sign} ${s.points}점`;
  }
}
$('adjustTeam').onchange=updateAdjustment;
$('scoreAdjustButton').onclick=()=>{$('scoreAdjustDialog').showModal();};
$('remoteMenuButton').onclick=()=>{$('remoteMenuDialog').showModal();};
$('queueButton').onclick=()=>{$('queueDialog').showModal();};
async function attach(){
  if(connecting)return;
  connecting=true;serverReady=false;connectionError='';connectionStatus();
  try{
    await connect();await claimController(connection,id);stop?.();
    stop=onSnapshot(remoteRef(connection,id),{includeMetadataChanges:true},snap=>{
      if(!snap.exists()){serverReady=false;connectionError='연결을 찾을 수 없어요. PC에서 새 연결 주소를 만들어 주세요.';connectionStatus();return;}
      data=snap.data();serverReady=!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites;
      connectionError='';acceptAck();render();
    },error=>{serverReady=false;connectionError=remoteError(error);connectionStatus();});
  }catch(error){connectionError=remoteError(error);throw error;}
  finally{connecting=false;connectionStatus();}
}
async function recover(){
  if(!validRemoteId(id)||!navigator.onLine||connecting)return;
  // Pairing a new phone remains an explicit action. Recovery only reuses its connection.
  if(!data||data.controllerUid!==connection?.auth.currentUser?.uid)return;
  try{await attach();}catch{connectionStatus();}
}
$('reconnectButton').onclick=()=>{if(data)recover();else $('pairButton').click();};
$('pairForm').onsubmit=async event=>{
  event.preventDefault();$('pairButton').disabled=true;
  try{
    const value=$('connectionLink').value.trim();
    let candidate=value;
    if(!validRemoteId(value)){const url=new URL(value,location.href);if(url.origin!==location.origin)throw new Error('이 사이트에서 만든 리모컨 연결 주소를 넣어 주세요.');candidate=url.hash.slice(1);}
    if(!validRemoteId(candidate))throw new Error('PC에서 리모컨 연결 주소를 복사해 붙여넣어 주세요.');
    if(candidate!==id){stop?.();data=null;busy=false;pendingId=null;}
    id=candidate;history.replaceState(null,'',`${location.pathname}${location.search}#${id}`);await attach();
  }catch(error){$('connectionStatus').textContent=remoteError(error);}finally{$('pairButton').disabled=false;}
};
$('controls').onclick=async event=>{
  const close=event.target.closest('[data-remote-close]');
  if(close){close.closest('dialog').close();return;}
  const answer=event.target.closest('[data-select-answer]');
  if(answer&&!answer.disabled){selectedAnswer=answer.dataset.selectAnswer;render();return;}
  const button=event.target.closest('[data-command]');if(!button||button.disabled||!usable())return;
  const action=button.dataset.command;
  if(action==='mode'&&!confirm('현재 문제를 마치고 게임을 바꿀까요? 팀 점수는 유지됩니다.'))return;
  if(action==='home'&&!confirm('메인 화면으로 돌아가 잠시 멈출까요? 점수와 현재 문제는 보관됩니다.'))return;
  if(action==='next'&&!data.snapshot.question?.revealed&&!confirm('정답을 공개하지 않고 다음 문제로 넘어갈까요?'))return;
  busy=true;commandStartedAt=Date.now();message('PC에 전달하고 있어요…');connectionStatus();
  try{
    pendingId=await sendCommand(connection,id,data.snapshot,action,{teamId:button.dataset.team===undefined?-1:Number(button.dataset.team),answerId:action==='award'?selectedAnswer:action==='buzzCorrect'?$('judgeAnswer').value:'',buzzId:button.dataset.buzzId||'',mode:button.dataset.mode||''});
    acceptAck();
    if(['mode','home','finish','continue'].includes(action))$('remoteMenuDialog').close();
  }catch(error){busy=false;message(remoteError(error),true);}
  connectionStatus();
};
window.addEventListener('online',()=>{tick();recover();});window.addEventListener('offline',()=>{serverReady=false;tick();});
window.addEventListener('pageshow',recover);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)recover();});
setInterval(tick,1000);
if(validRemoteId(id)){
  $('connectionLink').value=location.href;
  renderPairQr();
  try{await connect();const snap=await getDoc(remoteRef(connection,id));if(snap.exists()&&snap.data().controllerUid===connection.auth.currentUser.uid)await attach();}
  catch(error){$('connectionStatus').textContent=remoteError(error);}
}
