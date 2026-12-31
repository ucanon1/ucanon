import{createConnection,cleanCode,roomRef,memberRef,buzzRef,registerMember,sendBuzz,watchRoom,getDoc,updateDoc,serverTimestamp,onSnapshot}from'./live-api.js';
import{MODES,TEAM_COLORS}from'./core.js';
import {applyTheme} from './theme.js';
const $=id=>document.getElementById(id),mascots=['🦁','🐬','🐰','🐸','🦄','🦊','🐧','🐻','🐢','🐼'];
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const connection=createConnection('participant');let code=null,room=null,member=null,selectedTeam=null,stopRoom,stopBuzz,roundId=null,buzzed=false,sending=false;
const notice=message=>$('playerNotice').textContent=message;
function showJoin(){ $('joinPanel').hidden=false;$('buzzerPanel').hidden=true;$('memberForm').hidden=false;$('roomForm').hidden=true;if(member){$('playerName').value=member.name;selectedTeam=member.teamId;}renderTeams(); }
function renderTeams(){
  if(!room)return;
  applyTheme(room.theme);
  $('playerTeamChoices').innerHTML=room.teams.map(team=>`<label class="team-choice" style="--team:${TEAM_COLORS[team.id]}"><input type="radio" name="team" value="${team.id}" ${selectedTeam===team.id?'checked':''} required><span>${mascots[team.id]}</span><strong>${escape(team.name)}</strong></label>`).join('');
}
function renderBuzzer(){
  if(!room||!member)return;
  const team=room.teams.find(t=>t.id===member.teamId),available=room.status==='open'&&room.accepting&&room.roundId!=='waiting'&&navigator.onLine&&!!team;
  $('identityName').textContent=member.name;$('identityTeam').textContent=team?.name||'팀을 다시 선택해 주세요';$('playerTeamIcon').textContent=mascots[member.teamId]||'🙋';
  $('playerRoundLabel').textContent=room.roundId==='waiting'?'곧 시작해요!':`ROUND ${String(room.round).padStart(2,'0')}`;$('playerGameName').textContent=MODES[room.mode]?.title||'모여라!';
  $('buzzButton').disabled=!available||buzzed||sending;$('buzzButton').classList.toggle('pressed',buzzed);$('buzzButton').classList.toggle('waiting',!available&&!buzzed);
  $('buzzButton').querySelector('strong').textContent=sending?'접수 중…':buzzed?'접수됐어요!':available?'저요! 정답!':'잠깐 기다려요';
  $('buzzButton').querySelector('small').textContent=buzzed?'진행자에게 이름이 도착했어요':available?'정답을 알면 눌러요':'진행자가 준비하고 있어요';
  $('buzzerStatus').textContent=!navigator.onLine?'인터넷 연결이 끊겼어요. 다시 연결해 주세요.':room.status!=='open'?'게임이 끝났어요. 모두 수고했어요!':!team?'팀이 변경됐어요. 이름·팀 변경에서 다시 골라 주세요.':sending?'서버에 정답 버튼을 보내고 있어요…':buzzed?'잘했어요! 진행자가 불러주면 정답을 말해요.':room.accepting?'정답을 알겠다면, 큰 버튼을 꾹!':'진행자가 문제를 준비하고 있어요.';
  $('playerScore').textContent=team?`${team.name} 현재 ${team.score}점 ⭐`:'';
}
function subscribeRound(){
  if(!member||roundId===room?.roundId)return;stopBuzz?.();roundId=room.roundId;buzzed=false;sending=false;
  notice(roundId==='waiting'?'진행자가 다음 게임을 준비하고 있어요.':'새 문제가 시작됐어요. 정답 버튼을 다시 누를 수 있어요.');
  if(roundId!=='waiting')stopBuzz=onSnapshot(buzzRef(connection,code,roundId,connection.auth.currentUser.uid),snapshot=>{buzzed=snapshot.exists()&&!snapshot.metadata.hasPendingWrites;renderBuzzer();},()=>notice('버튼 접수 상태를 확인하지 못했어요. 연결을 확인해 주세요.'));
  renderBuzzer();
}
async function findRoom(value){
  const target=cleanCode(value);if(target.length!==6)throw new Error('방 코드는 영문·숫자 6자리예요.');
  await connection.ready;const snapshot=await getDoc(roomRef(connection,target));
  if(!snapshot.exists()||snapshot.data().status!=='open')throw new Error('열려 있는 방이 없어요. 코드를 다시 확인해 주세요.');
  stopRoom?.();stopBuzz?.();code=target;room=snapshot.data();member=null;selectedTeam=null;roundId=null;buzzed=false;
  const own=await getDoc(memberRef(connection,code,connection.auth.currentUser.uid));if(own.exists())member=own.data();
  $('foundRoomCode').textContent=code;
  const url=new URL(location.href);url.searchParams.set('room',code);history.replaceState(null,'',url);
  localStorage.setItem('moyeora.participant-room.v1',code);
  stopRoom=watchRoom(connection,code,snap=>{if(!snap.exists()){notice('참가방을 찾을 수 없어요.');return;}room=snap.data();renderTeams();subscribeRound();renderBuzzer();},()=>notice('방 연결이 끊겼어요. 인터넷 상태를 확인해 주세요.'));
  if(member&&room.teamIds.includes(member.teamId)){$('joinPanel').hidden=true;$('buzzerPanel').hidden=false;subscribeRound();renderBuzzer();}
  else showJoin();notice('우리 방에 연결됐어요!');
}
$('roomForm').onsubmit=async event=>{event.preventDefault();$('findRoomButton').disabled=true;try{await findRoom($('roomCode').value);}catch(error){notice(error.code==='permission-denied'?'참가할 수 없는 방이에요. 코드를 확인해 주세요.':error.message);}finally{$('findRoomButton').disabled=false;}};
$('playerTeamChoices').onchange=event=>{selectedTeam=Number(event.target.value);};
$('memberForm').onsubmit=async event=>{
  event.preventDefault();const name=$('playerName').value.trim();if(!name||name.length>16||/[<>\x00-\x1f]/.test(name)){notice('이름은 1~16자로 입력해 주세요.');return;}if(selectedTeam===null){notice('우리 팀을 골라 주세요.');return;}
  $('joinButton').disabled=true;
  try{await registerMember(connection,code,name,selectedTeam);member={uid:connection.auth.currentUser.uid,name,teamId:selectedTeam};roundId=null;$('joinPanel').hidden=true;$('buzzerPanel').hidden=false;subscribeRound();renderBuzzer();notice('참가 준비 완료!');}
  catch(error){notice(error.message?.startsWith('Firebase')?'등록하지 못했어요. 인터넷 연결과 팀을 확인해 주세요.':error.message);}finally{$('joinButton').disabled=false;}
};
$('buzzButton').onclick=async()=>{
  if(sending||buzzed||$('buzzButton').disabled)return;const expected=room.roundId;sending=true;renderBuzzer();
  try{await sendBuzz(connection,code,expected);if(room.roundId===expected){buzzed=true;navigator.vibrate?.(70);notice('정답 버튼이 접수됐어요!');}}
  catch(error){notice(error.message?.startsWith('Firebase')?'접수되지 않았어요. 인터넷 연결을 확인하고 다시 눌러 주세요.':error.message);}
  finally{sending=false;renderBuzzer();}
};
$('editPlayerButton').onclick=showJoin;
$('changeRoomButton').onclick=()=>{stopRoom?.();stopBuzz?.();room=null;member=null;code=null;roundId=null;$('roomForm').hidden=false;$('memberForm').hidden=true;$('buzzerPanel').hidden=true;$('joinPanel').hidden=false;};
window.addEventListener('online',renderBuzzer);window.addEventListener('offline',renderBuzzer);
setInterval(()=>{if(member&&room?.status==='open'&&navigator.onLine)updateDoc(memberRef(connection,code,connection.auth.currentUser.uid),{lastSeenAt:serverTimestamp()}).catch(()=>{});},45000);
try{await connection.ready;notice('방 코드를 입력하면 시작할 수 있어요.');const saved=new URLSearchParams(location.search).get('room')||localStorage.getItem('moyeora.participant-room.v1');if(saved){$('roomCode').value=cleanCode(saved);await findRoom(saved);}}catch(error){notice(error.message?.startsWith('Firebase')?'참가 기능을 연결하지 못했어요. 인터넷 연결을 확인해 주세요.':error.message);}
