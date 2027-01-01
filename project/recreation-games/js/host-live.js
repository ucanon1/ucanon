import{createConnection,createRoom,roomRef,roomTeams,watchRoom,watchMembers,watchBuzzes,getDoc,updateDoc,serverTimestamp}from'./live-api.js';
import{renderConnectionQr}from'./qr-code.js';
const $=id=>document.getElementById(id),escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ROOM_KEY='moyeora.host-room.v1';
export async function initHostLive({getState,toast,onFirstBuzzer=()=>{},onQueue=()=>{},onJudge=()=>false}){
  let connection,code=null,room=null,stopRoom,stopMembers,stopBuzzes,currentRound=null,lastQuestion=null,queue=Promise.resolve(),memberRows=[];
  let firstBuzzer=null,buzzerQuestion=null,buzzRows=[];
  function renderBuzzes(){
    const state=getState(),q=state.question;
    const valid=room?.status==='open'&&state.active&&q?.id===buzzerQuestion&&room.roundId===currentRound;
    const rows=valid?buzzRows.map((row,index)=>({id:row.id,name:row.name,teamId:row.teamId,rank:index+1,teamName:state.teams.find(t=>t.id===row.teamId)?.name||'팀 미등록',verdict:q.judgements?.[row.id]?.verdict||'pending',points:q.judgements?.[row.id]?.points||0})):[];
    const pending=rows.find(row=>row.verdict==='pending'),available=q?.answers.filter(a=>q.awards[a.id]===undefined)||[];
    $('buzzJudging').hidden=!rows.length;
    $('buzzCurrent').textContent=pending?`${pending.rank}번째 · ${pending.name} · ${pending.teamName}`:'접수된 참가자 채점을 마쳤어요.';
    const previous=$('buzzAnswer').value;
    $('buzzAnswer').innerHTML=available.map(a=>`<option value="${escape(a.id)}">${escape(a.answer)}</option>`).join('');
    $('buzzAnswer').value=available.some(a=>a.id===previous)?previous:available[0]?.id||'';
    $('buzzAnswer').hidden=available.length<2;
    $('buzzCorrect').disabled=!pending||!available.length;
    $('buzzWrong').disabled=!pending;
    $('buzzCorrect').textContent=`정답 +${q?.points||state.settings.points}점`;
    $('buzzOrder').innerHTML=rows.map(row=>`<li class="buzz-${row.verdict}"><span>${row.rank}번째</span><strong>${escape(row.name)}</strong><span>${escape(row.teamName)}</span><b>${row.verdict==='correct'?`정답 +${row.points}`:row.verdict==='wrong'?'오답':'대기'}</b></li>`).join('');
    onQueue(rows);
  }
  function judge(id,verdict,answerId){
    const state=getState(),row=buzzRows.find(r=>r.id===id),next=buzzRows.find(r=>!Object.hasOwn(state.question?.judgements||{},r.id));
    if(!row||next?.id!==id||!state.active||room?.status!=='open'||state.question?.id!==buzzerQuestion||room?.roundId!==currentRound)throw new Error('현재 응답 순서를 다시 확인해 주세요.');
    if(!onJudge(row,verdict,answerId))throw new Error('이미 처리됐거나 채점할 정답이 없어요.');
    renderBuzzes();
  }
  function judgeCurrent(verdict){try{const next=buzzRows.find(r=>!Object.hasOwn(getState().question?.judgements||{},r.id));if(next)judge(next.id,verdict,$('buzzAnswer').value);}catch(error){toast(error.message);}}
  $('buzzCorrect').onclick=()=>judgeCurrent('correct');
  $('buzzWrong').onclick=()=>judgeCurrent('wrong');
  function publishBuzzer(){
    const state=getState();
    onFirstBuzzer(room?.status==='open'&&state.active&&state.question?.id===buzzerQuestion&&room.round===state.round&&room.mode===state.question?.mode&&room.roundId===currentRound&&firstBuzzer
      ?{questionId:buzzerQuestion,name:firstBuzzer.name,teamId:firstBuzzer.teamId}:null);
  }
  const status=message=>$('liveConnectionStatus').textContent=message;
  async function connect(){if(!connection)connection=createConnection('host');await connection.ready;return connection;}
  function errorMessage(error){return error.code==='permission-denied'?'이 브라우저에는 이 방의 진행 권한이 없어요. 새 방을 만들어 주세요.':error.message?.startsWith('Firebase')?'연결하지 못했어요. 인터넷과 Firebase 설정을 확인해 주세요.':error.message||'연결에 실패했어요.';}
  function renderMembers(){
    $('participantCount').textContent=memberRows.length;
    $('participantList').innerHTML=memberRows.map(member=>{const team=room?.teams.find(t=>t.id===member.teamId);const present=member.lastSeenAt&&Date.now()-member.lastSeenAt.toMillis()<100000;return`<li><span class="presence ${present?'online':''}" aria-label="${present?'최근 접속':'접속 확인 중'}"></span><strong>${escape(member.name)}</strong><span>${escape(team?.name||'팀 재선택 필요')}</span></li>`;}).join('')||'<li>아직 등록한 친구가 없어요. 참가 주소를 알려 주세요!</li>';
  }
  function renderRoom(){
    const open=room?.status==='open';$('roomShare').hidden=!room;$('closeRoomButton').hidden=!open;$('liveBuzzPanel').hidden=!open;
    publishBuzzer();renderBuzzes();
    if(!room)return;
    $('roomCodeDisplay').textContent=code;
    const url=new URL('./join.html',location.href);url.search='';url.searchParams.set('room',code);if(connection.emulator)url.searchParams.set('emulator','1');
    // Loopback addresses cannot be opened by participants on another device.
    if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&!connection.emulator){url.protocol='https:';url.host='ucanon-playroom.web.app';url.port='';url.pathname='/project/recreation-games/join.html';}
    $('joinUrl').value=url.href;$('joinLinkHint').textContent=connection.emulator?'로컬 테스트 방입니다.':'QR코드를 스캔하거나, 참가 페이지에 위 코드를 입력하세요.';
    renderConnectionQr($('joinQr'),open?url.href:'','참가자 스마트폰 카메라로 스캔하세요');
    $('buzzToggle').textContent=room.accepting?'접수 닫기':'접수 열기';$('buzzToggle').disabled=room.roundId==='waiting';$('buzzReset').disabled=room.roundId==='waiting';
    status(open?`🟢 참가방 ${code} 연결됨 · 이 브라우저가 진행자입니다`:'이 참가방은 종료됐어요. 새 방을 만들 수 있어요.');renderMembers();
  }
  function subscribeBuzzes(roundId){
    const state=getState();
    firstBuzzer=null;buzzRows=[];buzzerQuestion=room?.round===state.round&&room?.mode===state.question?.mode?state.question.id:null;
    stopBuzzes?.();currentRound=roundId;$('firstBuzzer').textContent='정답 버튼을 기다리고 있어요!';$('buzzOrder').innerHTML='';window.dispatchEvent(new Event('playroom-remote-state'));
    publishBuzzer();renderBuzzes();
    if(roundId==='waiting')return;
    const subscribedCode=code;
    stopBuzzes=watchBuzzes(connection,code,roundId,snapshot=>{
      if(code!==subscribedCode||currentRound!==roundId)return;
      const rows=snapshot.docs.map(d=>({...d.data(),id:`${roundId}:${d.id}`})).filter(d=>d.createdAt);
      buzzRows=rows;
      const first=rows[0];
      firstBuzzer=first||null;publishBuzzer();
      if(first){const team=room?.teams.find(t=>t.id===first.teamId);$('firstBuzzer').innerHTML=`<span class="first-place">1등!</span><strong>${escape(first.name)}</strong><span>${escape(team?.name||'팀 미등록')}</span>`;}
      else $('firstBuzzer').textContent='정답 버튼을 기다리고 있어요!';
      renderBuzzes();
      window.dispatchEvent(new Event('playroom-remote-state'));
    },error=>{if(code!==subscribedCode||currentRound!==roundId)return;firstBuzzer=null;buzzRows=[];publishBuzzer();renderBuzzes();toast(errorMessage(error));});
  }
  async function attach(roomCode){
    await connect();const snapshot=await getDoc(roomRef(connection,roomCode));
    if(!snapshot.exists()||snapshot.data().ownerUid!==connection.auth.currentUser.uid)throw new Error('이 브라우저에는 해당 방의 진행 권한이 없어요.');
    stopRoom?.();stopMembers?.();stopBuzzes?.();code=roomCode;room=snapshot.data();const state=getState();lastQuestion=room.roundId!=='waiting'&&room.round===state.round&&room.mode===state.question?.mode?state.question.id:null;
    localStorage.setItem(ROOM_KEY,code);
    stopRoom=watchRoom(connection,code,snap=>{if(!snap.exists())return;room=snap.data();renderRoom();if(room.roundId!==currentRound)subscribeBuzzes(room.roundId);},error=>status(errorMessage(error)));
    stopMembers=watchMembers(connection,code,snap=>{memberRows=snap.docs.map(d=>d.data());renderMembers();},error=>toast(errorMessage(error)));
    renderRoom();subscribeBuzzes(room.roundId);publishState(getState());
  }
  $('liveButton').onclick=()=>{$('liveDialog').showModal();if(!connection)status('새 참가방을 만들면 휴대폰을 연결할 수 있어요.');};
  $('createRoomButton').onclick=async()=>{
    if(room?.status==='open'){toast('이미 열린 참가방이 있어요. 현재 방을 닫고 새로 만들어 주세요.');return;}
    $('createRoomButton').disabled=true;status('참가방을 만드는 중이에요…');
    try{await connect();await attach(await createRoom(connection,getState()));toast('참가방이 열렸어요! 주소와 코드를 알려 주세요.');}catch(error){status(errorMessage(error));}finally{$('createRoomButton').disabled=false;}
  };
  $('closeRoomButton').onclick=async()=>{
    if(!room||!confirm('참가방을 닫을까요? 참가자들의 정답 버튼 접수가 종료됩니다.'))return;
    try{await updateDoc(roomRef(connection,code),{status:'closed',accepting:false,updatedAt:serverTimestamp()});toast('참가방을 닫았어요.');}catch(error){toast(errorMessage(error));}
  };
  $('copyJoinLink').onclick=async()=>{try{await navigator.clipboard.writeText($('joinUrl').value);toast('참가 주소를 복사했어요!');}catch{$('joinUrl').select();toast('주소를 선택했어요. 직접 복사해 주세요.');}};
  $('buzzToggle').onclick=async()=>{if(room?.roundId==='waiting')return;try{await updateDoc(roomRef(connection,code),{accepting:!room.accepting,updatedAt:serverTimestamp()});}catch(error){toast(errorMessage(error));}};
  $('buzzReset').onclick=async()=>{if(room?.roundId==='waiting')return;try{await updateDoc(roomRef(connection,code),{roundId:crypto.randomUUID(),accepting:true,updatedAt:serverTimestamp()});toast('정답 버튼을 다시 받을 준비가 됐어요.');}catch(error){toast(errorMessage(error));}};
  function publishState(state){
    renderBuzzes();
    if(!room||room.status!=='open')return;
    const question=state.question;
    const patch={teams:roomTeams(state),teamIds:state.teams.map(t=>t.id),mode:state.mode,theme:state.settings.theme,round:state.round,updatedAt:serverTimestamp()};
    if(!state.active||!question){patch.accepting=false;patch.roundId='waiting';lastQuestion=null;}
    else if(question.id!==lastQuestion){patch.roundId=question.id;patch.accepting=!question.revealed;lastQuestion=question.id;}
    else if(question.revealed)patch.accepting=false;
    if(!state.active||!question||buzzerQuestion!==question.id){firstBuzzer=null;buzzerQuestion=null;publishBuzzer();}
    const target=code;queue=queue.then(()=>updateDoc(roomRef(connection,target),patch)).catch(error=>toast(errorMessage(error)));
  }
  window.addEventListener('playroom-state',event=>publishState(event.detail));
  window.addEventListener('offline',()=>status('인터넷 연결이 끊겼어요. 참가자 접수 현황이 늦게 보일 수 있어요.'));
  window.addEventListener('online',()=>{if(room)renderRoom();});
  setInterval(renderMembers,30000);
  const saved=localStorage.getItem(ROOM_KEY);
  if(saved){try{await attach(saved);}catch(error){status(errorMessage(error));localStorage.removeItem(ROOM_KEY);}}
  else status('새 참가방을 만들면 휴대폰을 연결할 수 있어요.');
  return {judge};
}
