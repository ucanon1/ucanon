import { STORAGE_KEY, MODES, MAX_TEAMS, MAX_PIECES, TEAM_COUNTS, TEAM_COLORS, THEMES, initialState, pickItems, uniqueAnswers, makeOverlapLayout, makeTiles, revealOrder, remainingSeconds, award, undo, isOneWord, readState, itemsForMode, selectedItems } from './core.js';
import { audioItems, modeIcons } from './art.js';
import { illustrationItems } from './illustrations.js';
import { photoItems } from './photo-catalog.js';
import { SOUND_CATEGORIES } from './audio-catalog.js';
import { getMedia, saveMedia, deleteMedia } from './library.js';
import { createAudienceSync } from './audience-sync.js';
import { renderOverlap, clearOverlap } from './overlap-stage.js';
import { applyTheme } from './theme.js';
import { judgeBuzz } from './core.js';

const $ = id => document.getElementById(id);
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const audience = new URLSearchParams(location.search).get('display') === '1';
let state = initialState();
let displaySync=null;
let liveBuzzer=null;
let liveQueue=[],liveController=null;
function updateBuzzQueue(rows){
  if(JSON.stringify(liveQueue)===JSON.stringify(rows))return;
  liveQueue=rows;remoteRevision=crypto.randomUUID();
  window.dispatchEvent(new Event('playroom-remote-state'));
}
function judgeParticipant(row,verdict,answerId){
  if(!judgeBuzz(state,row,verdict,answerId))return false;
  persist();renderAnswers();renderScores();
  toast(verdict==='correct'?`${row.name} 정답! ${state.teams.find(t=>t.id===row.teamId)?.name} +${state.question.points}점`:`${row.name} 오답 · 다음 참가자의 차례예요.`);
  return true;
}
let remoteRevision=crypto.randomUUID();
let presentedOverlapAnswer = null;
let customItems = [], selectedAnswer = null, bankMode = 'sound', bankCategory = '', bankSearch = '', toastTimeout, currentAudioId = null, settingsTeams = [];
const PICTURE_CATEGORIES={home:'생활 사물',food:'과일·음식',animal:'동물',vehicle:'탈것',nature:'자연',custom:'직접 추가'};
let storageAvailable = true;
try { state = readState(localStorage.getItem(STORAGE_KEY)) || state; } catch { storageAvailable = false; }
const audio = $('quizAudio');
const allItems = () => [...illustrationItems, ...photoItems, ...audioItems, ...customItems];
const itemFor = id => allItems().find(item => item.id === id);
const openDialog = id => { if (!audience && !$(id).open) $(id).showModal(); };
const toast = message => { $('toast').textContent = message; $('toast').hidden = false; clearTimeout(toastTimeout); toastTimeout = setTimeout(() => $('toast').hidden = true, 3500); };
const displayState=()=>({...state,audienceBuzzer:state.active&&liveBuzzer?.questionId===state.question?.id?liveBuzzer:null});
function updateAudienceBuzzer(value){
  if(JSON.stringify(liveBuzzer)===JSON.stringify(value))return;
  liveBuzzer=value;
  // Send only the first participant's display name/team, without room or user IDs.
  // This update must not publish another Firestore room write.
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(displayState()));}catch{}
  displaySync?.publish();
}
function renderAudienceBuzzer(){
  const panel=$('audienceBuzz');if(!panel)return;
  const first=state.audienceBuzzer,team=state.teams.find(t=>t.id===first?.teamId);
  const visible=audience&&state.active&&first?.questionId===state.question?.id&&typeof first?.name==='string'&&first.name.length>0&&first.name.length<=20&&team;
  panel.hidden=!visible;
  $('audienceBuzzName').textContent=visible?first.name:'';
  $('audienceBuzzTeam').textContent=visible?team.name:'';
}
function persist() {
  applyTheme(state.settings.theme);
  if (audience) return;
  remoteRevision=crypto.randomUUID();
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(displayState())); storageAvailable = true; }
  catch { storageAvailable = false; toast('자동 저장 공간이 부족하거나 차단되어 있어요. 창을 닫으면 진행 내용이 사라질 수 있습니다.'); }
  displaySync?.publish();
  $('saveStatus').textContent = storageAvailable ? '이 브라우저에 자동 저장됩니다' : '자동 저장 불가 · 창을 닫지 마세요';
  document.querySelector('.local-status').innerHTML = `<i></i> ${storageAvailable ? '이 브라우저에 자동 저장' : '자동 저장 불가'}`;
  window.dispatchEvent(new CustomEvent('playroom-state',{detail:structuredClone(state)}));
}
function goHome(){
  stopAudio();pauseTimer();state.active=false;
  document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
  persist();render();window.scrollTo({top:0,behavior:'instant'});
}
function remoteSnapshot(){
  const q=state.question;
  const firstBuzzer=$('firstBuzzer');
  const buzzer=$('liveBuzzPanel')?.hidden?'':firstBuzzer?.children.length?[...firstBuzzer.children].map(element=>element.textContent).join(' · '):firstBuzzer?.textContent||'';
  return structuredClone({revision:remoteRevision,questionId:q?.id||'',phase:$('resultDialog').open?'results':!state.active?'lobby':q?'question':'ready',mode:state.mode,round:state.round,
    teams:state.teams,theme:state.settings.theme,points:state.settings.points,showHostAnswers:state.settings.showHostAnswers,timer:state.timer,
    question:q?{id:q.id,mode:q.mode,answers:q.answers,revealed:q.revealed,awards:q.awards,points:q.points,seconds:q.seconds,visible:q.visible,total:q.tiles.length,imageHidden:q.imageHidden===true}:null,
    canUndo:!!state.history.length,audioPlaying:!audio.paused,buzzer,buzzQueue:liveQueue});
}
async function executeRemote(command){
  if(state.lastRemoteCommandId===command.id)return;
  if(command.revision!==remoteRevision||command.questionId!==(state.question?.id||''))throw new Error('PC에서 문제가 바뀌었어요. 현재 화면에서 다시 눌러 주세요.');
  if(document.querySelector('dialog[open]:not(#remoteDialog):not(#resultDialog)'))throw new Error('PC에서 열려 있는 설정 창을 먼저 닫아 주세요.');
  const q=state.question,action=command.action;
  if(['next','reveal','piece','image','timer','audio','repeat','award','buzzCorrect','buzzWrong'].includes(action)&&(!state.active||!q))throw new Error('먼저 게임을 시작해 주세요.');
  if(['start','next','mode'].includes(action)){
    const mode=action==='mode'?command.mode:state.mode;
    if(!MODES[mode])throw new Error('게임을 다시 선택해 주세요.');
    if(uniqueAnswers(selectedItems(state,allItems(),mode)).length<(mode==='overlap'?state.settings.overlap:1))throw new Error('PC 문제 보관함에서 출제할 문제를 더 선택해 주세요.');
  }
  if(action==='start'){if(!state.active)enterGame();else if(!q&&state.mode==='overlap')startQuestion('overlap');else throw new Error('이미 게임이 진행 중이에요.');}
  else if(action==='resume'){if(!q)throw new Error('이어 할 문제가 없어요.');state.mode=q.mode;state.active=true;persist();render();}
  else if(action==='next')startQuestion();
  else if(action==='reveal')revealAnswer();
  else if(action==='image'){if(q.mode!=='overlap')throw new Error('겹침 게임에서 사용할 수 있어요.');toggleOverlapImage();}
  else if(action==='piece'){if(q.mode!=='pieces'||q.revealed||q.visible>=q.tiles.length)throw new Error('더 공개할 조각이 없어요.');revealPiece();}
  else if(action==='timer'){if(!q.seconds)throw new Error('제한 시간이 없는 문제예요.');toggleTimer();}
  else if(action==='audio'||action==='repeat'){if(q.mode!=='sound')throw new Error('소리 게임에서 사용할 수 있어요.');if(await toggleAudio(action==='repeat')===false)throw new Error('PC에서 소리 재생을 한 번 눌러 재생 권한을 열어 주세요.');}
  else if(action==='award'){if(!award(state,command.teamId,command.answerId))throw new Error('정답을 공개하고 아직 채점하지 않은 단어를 선택해 주세요.');persist();renderAnswers();renderScores();}
  else if(action==='buzzCorrect'||action==='buzzWrong'){if(!liveController)throw new Error('참가방 연결을 확인해 주세요.');liveController.judge(command.buzzId,action==='buzzCorrect'?'correct':'wrong',command.answerId);}
  else if(action==='adjustUp'||action==='adjustDown'){if(!award(state,command.teamId,null,state.settings.points*(action==='adjustUp'?1:-1)))throw new Error('팀을 다시 선택해 주세요.');persist();renderScores();}
  else if(action==='undo'){if(!undo(state))throw new Error('취소할 점수 기록이 없어요.');persist();renderAnswers();renderScores();}
  else if(action==='mode')enterGame(command.mode);
  else if(action==='home')goHome();
  else if(action==='finish')showResults();
  else if(action==='continue')$('resultDialog').close();
  else throw new Error('지원하지 않는 조작이에요.');
  state.lastRemoteCommandId=command.id;persist();
}
async function refreshLibrary() {
  try {
    const items = await getMedia();
    customItems.forEach(item => URL.revokeObjectURL(item.src));
    customItems = items.filter(item => ['image','audio'].includes(item.kind) && isOneWord(item.answer) && item.file instanceof Blob).map(item => ({...item, src:URL.createObjectURL(item.file)}));
    return true;
  } catch { return false; }
}
function confirmAction(title, message) {
  $('confirmTitle').textContent = title; $('confirmMessage').textContent = message;
  return new Promise(resolve => {
    const dialog = $('confirmDialog');
    const done = value => { dialog.close(); $('confirmAccept').onclick = null; $('confirmCancel').onclick = null; dialog.oncancel = null; resolve(value); };
    $('confirmAccept').onclick = () => done(true); $('confirmCancel').onclick = () => done(false);
    dialog.oncancel = event => { event.preventDefault(); done(false); };
    dialog.showModal();
  });
}
function renderLobby() {
  $('heroObjectOne').innerHTML = '<img src="./assets/illustrations/camera.webp" alt="" width="140" height="140">'; $('heroObjectTwo').innerHTML = '<img src="./assets/illustrations/umbrella.webp" alt="" width="140" height="140">';
  $('gameCards').innerHTML = Object.entries(MODES).map(([key,mode]) => `<button class="game-card ${mode.color} ${state.mode===key?'selected':''}" data-mode="${key}" aria-pressed="${state.mode===key}"><div class="card-top"><span class="mode-icon">${modeIcons[key]}</span><span class="card-index">GAME ${mode.number}</span></div>${state.mode===key?'<span class="selected-check">✓</span>':''}<strong class="card-title">${mode.title}</strong><p>${mode.subtitle}</p><div class="card-foot"><span class="tag">${key==='sound'?'다시 듣기 가능':key==='overlap'?`${state.settings.overlap}개 사물 · 2–10개 선택`:`${state.settings.pieces}조각 · 5–${MAX_PIECES}조각 선택`}</span><span class="card-arrow">↗</span></div></button>`).join('');
  $('teamCount').innerHTML = TEAM_COUNTS.map(n => `<button type="button" data-count="${n}" class="${state.teams.length===n?'active':''}" aria-pressed="${state.teams.length===n}">${n}팀</button>`).join('');
  $('teamFields').innerHTML = state.teams.map((team,i) => `<label class="team-field" style="--team:${TEAM_COLORS[i]}"><span class="team-number">${i+1}</span><input aria-label="${i+1}팀 이름" data-team-name="${team.id}" maxlength="16" value="${escapeHTML(team.name)}" placeholder="${i+1}팀"></label>`).join('') + (state.teams.length<MAX_TEAMS?'<button class="team-placeholder" data-add-team>+ 팀 추가</button>':'');
  $('lobbyPoints').textContent = `${state.settings.points}점`;
  $('resumeButton').hidden = !state.question;
}
function setTeamCount(count) {
  if(!TEAM_COUNTS.includes(count))return;
  state.teams = Array.from({length:count},(_,i) => state.teams[i] || {id:i,name:`${i+1}팀`,score:0});
  persist(); renderLobby();
}
function startQuestion(mode = state.mode) {
  const pool = uniqueAnswers(selectedItems(state,allItems(),mode));
  const count = mode==='overlap' ? state.settings.overlap : 1;
  if(pool.length<count){toast(`${MODES[mode].title} 보관함에서 출제할 문제를 ${count}개 이상 선택해 주세요.`);bankMode=mode;renderBank();openDialog('bankDialog');return;}
  let choice;
  try { choice = pickItems(pool,count,state.used[mode]); } catch(error) { toast(error.message); return; }
  stopAudio();
  state.mode = mode; state.active = true; state.round++;
  state.used[mode] = choice.used;
  const tiles = mode==='pieces' ? makeTiles(state.settings.pieces) : [];
  state.question = {
    id:crypto.randomUUID(), mode, answers:choice.picked.map(({id,answer})=>({id,answer})), revealed:false, imageHidden:false, awards:{}, points:state.settings.points, seconds:state.settings.seconds,
    tiles, order:tiles.length?revealOrder(tiles):[], visible:tiles.length?1:0,
    layout:mode==='overlap'?makeOverlapLayout(count):choice.picked.map(()=>({x:50,y:50,rotation:0,size:75})),
  };
  selectedAnswer = state.question.answers[0].id;
  state.timer = {remaining:state.settings.seconds,endsAt:null};
  persist(); render();
}
function enterGame(mode=state.mode) {
  if(mode!=='overlap'){startQuestion(mode);return;}
  stopAudio();state.mode=mode;state.active=true;state.question=null;selectedAnswer=null;
  state.timer={remaining:state.settings.seconds,endsAt:null};persist();render();
}
function renderReady() {
  $('modeTabs').innerHTML=Object.entries(MODES).map(([key,m])=>`<button role="tab" aria-selected="${key===state.mode}" data-mode="${key}" class="${key===state.mode?'active':''}"><span class="tab-icon">${modeIcons[key]}</span>${m.title}</button>`).join('');
  $('roundLabel').textContent='READY';$('stageCategory').textContent=MODES.overlap.tag;
  $('questionTitle').textContent='겹친 사물을 찾을 준비, 됐나요?';
  $('questionHint').textContent=`${state.settings.overlap}개의 사물이 한 화면에 겹쳐 나타나요.`;
  $('questionStage').innerHTML=`<div class="ready-stage"><div class="ready-art" aria-hidden="true"><i></i><i></i></div><p>${audience?'진행자가 시작하면 첫 문제가 나타나요.':'팀원들과 준비한 뒤 첫 문제를 열어 주세요.'}</p>${audience?'':'<button id="overlapStart" class="primary">시작 <span>→</span></button>'}<small>정답은 사물 이름 한 단어씩!</small></div>`;
  if(!audience)$('overlapStart').onclick=()=>startQuestion('overlap');
  $('answerArea').hidden=true;$('stageActions').hidden=true;$('stageProgress').textContent='';
  renderScores();renderTimer();
}
function render() {
  applyTheme(state.settings.theme);
  if(!state.active||!state.question){document.body.classList.remove('host-overlap-answer');presentedOverlapAnswer=null;}
  if(!state.active||!state.question||state.question.mode!=='overlap')clearOverlap();
  document.body.classList.toggle('audience',audience);
  renderAudienceBuzzer();
  renderHostAnswers();
  $('lobby').hidden = state.active || audience;
  $('playroom').hidden = !state.active && !audience;
  renderLobby();
  if (state.question && state.active) renderQuestion();
  else if(state.active&&state.mode==='overlap')renderReady();
  else if (audience) {
    $('questionStage').innerHTML = '<div class="audience-waiting">진행자가 게임을 준비하고 있어요.<br><small>곧 시작합니다!</small></div>';
    $('questionTitle').textContent = '모두 모였나요?'; $('questionHint').textContent = '';
    $('answerArea').hidden = true; $('stageProgress').textContent = ''; renderScores();
  }
  $('saveStatus').textContent = storageAvailable ? '이 브라우저에 자동 저장됩니다' : '자동 저장 불가 · 창을 닫지 마세요';
}
function toggleOverlapImage(){
  if(audience||!state.active||state.question?.mode!=='overlap')return;
  state.question.imageHidden=!state.question.imageHidden;persist();renderQuestion();
}
function renderQuestion() {
  $('stageActions').hidden=false;
  const q = state.question, mode = MODES[q.mode];
  $('modeTabs').innerHTML = Object.entries(MODES).map(([key,m]) => `<button role="tab" aria-selected="${key===q.mode}" data-mode="${key}" class="${key===q.mode?'active':''}"><span class="tab-icon">${modeIcons[key]}</span>${m.title}</button>`).join('');
  $('roundLabel').textContent = `ROUND ${String(state.round).padStart(2,'0')}`;
  $('stageCategory').textContent = mode.tag;
  $('questionTitle').textContent = q.mode==='sound'?'무엇의 소리일까요?':q.mode==='overlap'?`${q.answers.length}개의 사물을 찾아보세요!`:'이 조각은 어떤 사물일까요?';
  $('questionHint').textContent = q.mode==='sound'?'동물일까? 물건일까? 잘 듣고 한 단어로 맞혀 봐요!':q.mode==='overlap'?'겹쳐진 사물의 이름을 하나씩 외쳐 주세요.':'사진 속 주인공은 누구? 다음 조각을 열어 봐요!';
  const stage = $('questionStage');
  if (q.mode==='sound') {
    stage.innerHTML = `<div class="sound-stage"><button class="sound-play" id="soundPlay" aria-label="문제 소리 재생">▶</button><div class="waveform" aria-hidden="true">${Array.from({length:27},(_,i)=>`<i style="--h:${10+Math.abs(Math.sin(i*1.7))*25}px;--delay:${(i%7)*.09}s"></i>`).join('')}</div><div class="audio-status" id="audioStatus">${audience?'소리에 귀를 기울여 주세요':'재생 버튼을 눌러 소리를 들어 보세요'}</div></div>`;
    if (!audience) $('soundPlay').onclick = toggleAudio;
    $('modeAction').innerHTML = '<button class="secondary" id="repeatSound">↻ 처음부터 듣기</button>';
    $('repeatSound').onclick = () => toggleAudio(true);
    $('stageProgress').textContent = '필요한 만큼 다시 들어도 좋아요';
    renderAudioState();
  } else {
    if(q.mode==='overlap')renderOverlap(stage,q,q.answers.map(answer=>itemFor(answer.id)));
    else {
      const board=document.createElement('div');board.className='image-board pieces-board';board.style.setProperty('--piece-columns',Math.ceil(Math.sqrt(q.tiles.length)));
      const answer=q.answers[0],item=itemFor(answer.id);
      if(item){
        const img=new Image();img.src=item.src;img.alt=q.revealed?answer.answer:'이름을 맞힐 사물';img.draggable=false;
        img.onerror=()=>toast('문제 이미지를 읽을 수 없어요. 다음 문제로 넘어가 주세요.');board.append(img);
        q.tiles.forEach((tile,i)=>{
          const cover=document.createElement('div');cover.className=`tile-cover ${q.revealed||q.order.slice(0,q.visible).includes(i)?'open':''}`;
          cover.style.cssText=`left:${tile.x*100}%;top:${tile.y*100}%;width:${tile.w*100}%;height:${tile.h*100}%`;
          cover.textContent=i+1;cover.setAttribute('aria-hidden','true');board.append(cover);
        });
        stage.replaceChildren(board);
      }else stage.innerHTML='<p class="media-error">추가한 이미지가 이 브라우저에 없어요.<br>문제 보관함을 확인하거나 다음 문제로 넘어가 주세요.</p>';
    }
    if (q.mode==='pieces') {
      const visible = q.revealed?q.tiles.length:q.visible;
      $('stageProgress').innerHTML = `<span class="progress-dots" aria-hidden="true">${q.tiles.map((_,i)=>`<i class="${i<visible?'on':''}"></i>`).join('')}</span>${visible} / ${q.tiles.length}조각 공개`;
      $('modeAction').innerHTML = `<button class="primary" id="pieceButton" ${q.revealed||q.visible>=q.tiles.length?'disabled':''}>조각 더 보기 <span>＋</span></button>`;
      $('pieceButton').onclick = revealPiece;
    } else {
      $('stageProgress').textContent = `정답 한 단어당 ${q.points}점 · 총 ${q.answers.length*q.points}점`;
      $('modeAction').innerHTML=`<button class="secondary" id="overlapVisibility" aria-pressed="${q.imageHidden===true}">${q.imageHidden?'이미지 다시 보기':'이미지 잠시 숨기기'}</button>`;
      if(!audience)$('overlapVisibility').onclick=toggleOverlapImage;
    }
  }
  $('answerButton').disabled = q.revealed;
  $('answerButton').innerHTML = q.revealed?'정답 공개됨 ✓':'정답 공개 <kbd>A</kbd>';
  renderAnswers(); renderScores(); renderTimer();
}
function renderHostAnswers() {
  const panel=$('hostAnswerPreview'),content=$('hostAnswerContent');
  // A cached entry document may predate the optional host-preview controls.
  // Audience startup and synchronization must not depend on these controls.
  if(!panel||!content)return;
  const q=state.question;
  const visible=!audience&&state.active&&state.settings.showHostAnswers&&q&&!q.revealed;
  panel.hidden=!visible;
  content.hidden=!visible;
  content.innerHTML=visible?q.answers.map(answer=>`<span>${escapeHTML(answer.answer)}</span>`).join(''):'';
}
function renderAnswers() {
  const q = state.question;
  const showOverlapAnswer=!audience&&state.active&&q?.mode==='overlap'&&q.revealed;
  document.body.classList.toggle('host-overlap-answer',showOverlapAnswer);
  if(showOverlapAnswer&&presentedOverlapAnswer!==q.id){
    presentedOverlapAnswer=q.id;
    requestAnimationFrame(()=>{if(document.body.classList.contains('host-overlap-answer'))document.querySelector('.game-panel').scrollIntoView({block:'start',behavior:'instant'});});
  }else if(!showOverlapAnswer)presentedOverlapAnswer=null;
  renderHostAnswers();
  $('answerArea').hidden = !q?.revealed;
  if (!q?.revealed) { $('answerArea').replaceChildren(); return; }
  if (!q.answers.some(a=>a.id===selectedAnswer && q.awards[a.id]===undefined)) selectedAnswer = q.answers.find(a=>q.awards[a.id]===undefined)?.id || null;
  $('answerArea').innerHTML = `<span class="answer-label">정답은 바로!</span><div class="answer-chips">${q.answers.map(answer=>{
    const scored = q.awards[answer.id]!==undefined;
    const name = state.teams.find(t=>t.id===q.awards[answer.id])?.name;
    return `<button class="answer-chip ${selectedAnswer===answer.id?'active':''} ${scored?'scored':''}" data-answer="${escapeHTML(answer.id)}" ${scored||audience?'disabled':''}>${escapeHTML(answer.answer)}${scored?`<small>✓ ${escapeHTML(name||'채점 완료')}</small>`:''}</button>`;
  }).join('')}</div><p class="answer-help">${q.answers.length>1?'맞힌 단어를 선택하고, 해당 팀에 점수를 주세요.':'맞힌 팀의 정답 점수 버튼을 눌러 주세요.'}</p>`;
}
function renderScores() {
  const q = state.question;
  const available = q?.revealed && selectedAnswer && q.awards[selectedAnswer]===undefined;
  const chosen = q?.answers.find(a=>a.id===selectedAnswer);
  $('scoringStatus').textContent = !q?.revealed?'정답을 공개하면 점수를 줄 수 있어요.':available?`‘${chosen.answer}’ 정답을 맞힌 팀은?`:'이 문제의 모든 정답을 채점했어요.';
  $('scoreboard').innerHTML = state.teams.map((team,i)=>{
    const rank = 1 + state.teams.filter(t=>t.score>team.score).length;
    return `<div class="team-score-card" style="--team:${TEAM_COLORS[i]}"><div class="team-score-top"><span class="team-number">${i+1}</span><span class="team-score-name">${escapeHTML(team.name)}</span><span class="team-score-rank">${rank}위</span></div><div class="team-score-number"><span>${team.score}</span><small>POINTS</small></div><div class="team-score-actions"><button class="award-button" data-award="${team.id}" ${available?'':'disabled'} aria-label="${escapeHTML(team.name)} 정답 ${q?.points||state.settings.points}점 부여">정답 +${q?.points||state.settings.points}점</button><button class="adjust-button" data-adjust="${team.id}" data-delta="-${state.settings.points}" aria-label="${escapeHTML(team.name)} ${state.settings.points}점 빼기">−</button><button class="adjust-button" data-adjust="${team.id}" data-delta="${state.settings.points}" aria-label="${escapeHTML(team.name)} ${state.settings.points}점 더하기">+</button></div></div>`;
  }).join('');
  $('undoButton').disabled = !state.history.length;
  $('scoreHistory').innerHTML = state.history.slice(-3).reverse().map(entry=>`<li><strong>${escapeHTML(state.teams.find(t=>t.id===entry.teamId)?.name||'팀')}</strong><span>${escapeHTML(entry.answer)}</span><span>${entry.delta>0?'+':''}${entry.delta}점</span></li>`).join('') || '<li>첫 정답을 기다리는 중이에요.</li>';
}
function stopAudio() { audio.pause(); audio.currentTime = 0; currentAudioId = null; }
async function toggleAudio(restart = false) {
  if (audience || state.question?.mode!=='sound') return;
  const item = itemFor(state.question.answers[0].id);
  if (!item) { toast('소리 파일을 찾을 수 없어요. 문제 보관함을 확인해 주세요.'); return; }
  if (currentAudioId!==item.id) { audio.src = item.src; currentAudioId = item.id; }
  if (!audio.paused && !restart) { audio.pause(); return; }
  if (restart) audio.currentTime = 0;
  try { await audio.play(); } catch { toast('소리를 재생할 수 없어요. 파일과 브라우저의 재생 권한을 확인해 주세요.');return false; }
}
function renderAudioState() {
  if (!$('soundPlay')) return;
  const playing = !audio.paused && currentAudioId===state.question?.answers[0]?.id;
  $('soundPlay').textContent = playing?'Ⅱ':'▶'; $('soundPlay').setAttribute('aria-label',playing?'소리 일시정지':'문제 소리 재생');
  document.querySelector('.sound-stage')?.classList.toggle('playing',playing);
  if (!audience && $('audioStatus')) $('audioStatus').textContent = playing?'집중해서 들어 보세요…':audio.ended?'다시 들어볼까요?':'재생 버튼을 눌러 소리를 들어 보세요';
}
function revealPiece() {
  const q = state.question;
  if (audience || q?.mode!=='pieces' || q.revealed || q.visible>=q.tiles.length) return;
  q.visible++; persist(); renderQuestion();
}
function revealAnswer() {
  if (audience || !state.question || state.question.revealed) return;
  if(state.question.mode==='overlap')state.question.imageHidden=false;
  state.question.revealed = true; pauseTimer(); persist(); renderQuestion();
}
function pauseTimer() { state.timer = {remaining:remainingSeconds(state.timer),endsAt:null}; }
function toggleTimer() {
  if (audience || !state.active || !state.question || state.question.seconds===0) return;
  if (state.timer.endsAt) pauseTimer();
  else { if (state.timer.remaining<=0) state.timer.remaining = state.question.seconds; state.timer.endsAt = Date.now()+state.timer.remaining*1000; }
  persist(); renderTimer();
}
function renderTimer() {
  const value = remainingSeconds(state.timer);
  const disabled = !state.question || state.question.seconds===0;
  $('timerValue').textContent = disabled?'∞':`${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`;
  $('timerSymbol').textContent = state.timer.endsAt?'Ⅱ':value===0&&!disabled?'↻':'▷';
  $('timerButton').classList.toggle('running',!!state.timer.endsAt);
  $('timerButton').classList.toggle('expired',value===0&&!disabled);
  $('timerButton').disabled = disabled;
}
function showSettings() {
  settingsTeams=state.teams.map(t=>({...t}));renderSettingsTeams();
  $('themeChoices').innerHTML=THEMES.map(theme=>`<label class="theme-choice" data-theme-choice="${theme.id}"><input type="radio" name="theme" value="${theme.id}" ${state.settings.theme===theme.id?'checked':''}><span class="theme-swatch" aria-hidden="true"><i></i><i></i><i></i></span><strong>${theme.name}</strong></label>`).join('');
  $('overlapRange').value = state.settings.overlap; $('piecesRange').value = state.settings.pieces;
  $('pointsSelect').value = state.settings.points; $('timeSelect').value = state.settings.seconds;
  if($('showHostAnswers'))$('showHostAnswers').checked=state.settings.showHostAnswers;
  updateRangeOutputs(); openDialog('settingsDialog');
}
function renderSettingsTeams(){
  $('settingsTeamCount').innerHTML=TEAM_COUNTS.map(n=>`<button type="button" data-settings-count="${n}" class="${settingsTeams.length===n?'active':''}">${n}팀</button>`).join('');
  $('settingsTeamNames').innerHTML=settingsTeams.map((t,i)=>`<label class="team-field" style="--team:${TEAM_COLORS[i]}"><span class="team-number">${i+1}</span><input maxlength="16" aria-label="설정 ${i+1}팀 이름" data-settings-name="${i}" value="${escapeHTML(t.name)}"></label>`).join('');
}
function updateRangeOutputs() { $('overlapOutput').textContent = `${$('overlapRange').value}개`; $('piecesOutput').textContent = `${$('piecesRange').value}조각`; }
function showResults() {
  if (!state.active) return;
  stopAudio(); pauseTimer(); persist(); renderTimer();
  const sorted = [...state.teams].sort((a,b)=>b.score-a.score);
  const winners = sorted.filter(team=>team.score===sorted[0].score).map(team=>team.name);
  $('winnerText').textContent = `${winners.join(', ')}${winners.length>1?' 공동':''} 우승! ${state.round}문제를 함께 풀었어요.`;
  $('finalScores').innerHTML = sorted.map(team=>`<div class="result-row" style="--team:${TEAM_COLORS[team.id]}"><span class="rank">${1+sorted.filter(t=>t.score>team.score).length}위</span><strong>${escapeHTML(team.name)}</strong><span class="points">${team.score}<small>점</small></span></div>`).join('');
  openDialog('resultDialog');
  window.dispatchEvent(new Event('playroom-remote-state'));
}
function renderBank() {
  const bankKind=bankMode==='sound'?'audio':'image';
  document.querySelectorAll('[data-bank]').forEach(button=>{button.classList.toggle('active',button.dataset.bank===bankMode);button.setAttribute('aria-selected',String(button.dataset.bank===bankMode));});
  $('uploadFile').accept = bankKind==='image'?'image/png,image/jpeg,image/webp,image/gif':'audio/mpeg,audio/wav,audio/x-wav,audio/ogg,audio/mp4,audio/webm,audio/flac';
  $('uploadHint').textContent = bankMode==='sound'?'MP3, WAV, OGG, M4A, WEBM, FLAC · 최대 20MB. 소리 맞히기에만 추가됩니다.':bankMode==='overlap'?'PNG, JPG, WEBP, GIF · 최대 10MB. 투명 배경 그림을 추천해요. 겹친 그림 게임에만 추가됩니다.':'PNG, JPG, WEBP, GIF · 최대 10MB. 실제 사진을 올려 주세요. 조각 게임에만 추가됩니다.';
  const items=itemsForMode(allItems(),bankMode),selected=new Set(selectedItems(state,allItems(),bankMode).map(i=>i.id));
  const labels=bankMode==='sound'?SOUND_CATEGORIES:PICTURE_CATEGORIES;
  $('bankCategory').innerHTML='<option value="">모든 분류</option>'+Object.entries(labels).filter(([key])=>items.some(i=>(i.category||'custom')===key)).map(([key,label])=>`<option value="${key}">${label}</option>`).join('');$('bankCategory').value=bankCategory;
  const visible=items.filter(item=>(!bankCategory||(item.category||'custom')===bankCategory)&&(!bankSearch||item.answer.includes(bankSearch))&&(!$('bankOnlySelected').checked||selected.has(item.id)));
  $('bankSummary').textContent=`전체 ${items.length}개 · 기본 ${items.filter(i=>i.builtin).length}개 / 직접 추가 ${items.filter(i=>!i.builtin).length}개 · 출제 선택 ${selected.size}개`;
  $('selectionNotice').textContent=selected.size?(bankMode==='overlap'&&selected.size<state.settings.overlap?`현재 설정은 사물 ${state.settings.overlap}개입니다. ${state.settings.overlap}개 이상 선택해야 출제할 수 있어요.`:'체크한 문제만 출제됩니다. 변경 사항은 다음 문제부터 적용돼요.'):'선택한 문제가 없어요. 1개 이상 체크해 주세요.';
  $('bankGrid').innerHTML=visible.map(item=>`<div class="bank-item ${selected.has(item.id)?'is-selected':''}" data-item-id="${escapeHTML(item.id)}"><label class="bank-select"><input type="checkbox" data-select-item="${escapeHTML(item.id)}" ${selected.has(item.id)?'checked':''}><span class="sr-only">${escapeHTML(item.answer)} 출제 선택</span>${bankKind==='image'?`<img src="${escapeHTML(item.src)}" alt="${escapeHTML(item.answer)}" loading="lazy">`:`<span class="bank-sound" aria-hidden="true">${({animal:'🐾',nature:'🌿',vehicle:'🚗',home:'🏠',play:'🎈',music:'🎵',custom:'🔊'})[item.category||'custom']}</span>`}<strong>${escapeHTML(item.answer)}</strong></label><span>${labels[item.category||'custom']||'생활 사물'}</span>${bankKind==='audio'?`<button class="bank-play" data-preview="${escapeHTML(item.id)}">▶ 미리 듣기</button>`:''}${!item.builtin?`<button class="bank-remove" data-remove="${escapeHTML(item.id)}" aria-label="${escapeHTML(item.answer)} 문제 삭제">×</button>`:''}</div>`).join('')||'<p class="bank-empty">검색 결과가 없어요.</p>';
}
function validateFile(file, kind) {
  return new Promise((resolve,reject)=>{
    const element = kind==='image'?new Image():document.createElement('audio');
    const url = URL.createObjectURL(file);
    const finish = ok => { clearTimeout(timeout); URL.revokeObjectURL(url); if(kind==='audio'){element.removeAttribute('src');element.load();} ok?resolve():reject(new Error('읽을 수 없는 파일 형식이에요. 다른 파일을 선택해 주세요.')); };
    const timeout = setTimeout(()=>finish(false),10000);
    if(kind==='image') element.onload = ()=>finish(element.naturalWidth>0);
    else element.onloadedmetadata = ()=>finish(Number.isFinite(element.duration)&&element.duration>0);
    element.onerror = ()=>finish(false); element.src = url;
  });
}

$('gameCards').onclick = event => { const button = event.target.closest('[data-mode]'); if(button){state.mode=button.dataset.mode;persist();renderLobby();} };
$('teamCount').onclick = event => { const button = event.target.closest('[data-count]'); if(button) setTeamCount(Number(button.dataset.count)); };
$('teamFields').onclick = event => { if(event.target.closest('[data-add-team]')) setTeamCount(Math.min(MAX_TEAMS,state.teams.length+1)); };
$('teamFields').addEventListener('change',event=>{const id=event.target.dataset.teamName;if(id!==undefined){state.teams[Number(id)].name=event.target.value.trim().slice(0,16)||`${Number(id)+1}팀`;event.target.value=state.teams[Number(id)].name;persist();}});
$('startButton').onclick = () => enterGame();
$('resumeButton').onclick = () => { if(state.question){state.mode=state.question.mode;state.active=true;persist();render();} };
$('modeTabs').onclick = async event => {
  const button = event.target.closest('[data-mode]'); if(!button || button.dataset.mode===state.mode) return;
  if(await confirmAction('게임을 바꿀까요?','현재 문제를 마치고 선택한 게임으로 이동합니다. 팀 점수는 그대로 이어집니다.')) enterGame(button.dataset.mode);
};
$('nextButton').onclick = () => startQuestion();
$('answerButton').onclick = revealAnswer;
$('answerArea').onclick = event => { const button=event.target.closest('[data-answer]');if(button&&!audience){selectedAnswer=button.dataset.answer;renderAnswers();renderScores();} };
$('scoreboard').onclick = event => {
  if(audience) return;
  const awardButton=event.target.closest('[data-award]'),adjust=event.target.closest('[data-adjust]');
  if(awardButton && selectedAnswer && award(state,Number(awardButton.dataset.award),selectedAnswer)){toast(`${state.teams[Number(awardButton.dataset.award)].name} +${state.question.points}점!`);persist();renderAnswers();renderScores();}
  else if(adjust && award(state,Number(adjust.dataset.adjust),null,Number(adjust.dataset.delta))){persist();renderScores();}
};
$('undoButton').onclick = () => { if(undo(state)){persist();renderAnswers();renderScores();toast('마지막 점수 변경을 취소했어요.');} };
$('timerButton').onclick = toggleTimer;
$('settingsButton').onclick = showSettings; $('playSettingsButton').onclick = showSettings;
$('overlapRange').oninput = updateRangeOutputs; $('piecesRange').oninput = updateRangeOutputs;
$('settingsTeamCount').onclick=event=>{const button=event.target.closest('[data-settings-count]');if(button){settingsTeams=Array.from({length:Number(button.dataset.settingsCount)},(_,i)=>settingsTeams[i]||{id:i,name:`${i+1}팀`,score:0});renderSettingsTeams();}};
$('settingsTeamNames').oninput=event=>{if(event.target.dataset.settingsName!==undefined)settingsTeams[Number(event.target.dataset.settingsName)].name=event.target.value;};
$('settingsForm').onsubmit = async event => {
  event.preventDefault();
  if(settingsTeams.length<state.teams.length&&!await confirmAction('팀을 삭제할까요?','삭제하는 팀의 점수와 채점 기록도 삭제됩니다. 참가자는 남은 팀을 다시 선택해야 합니다.'))return;
  state.teams=settingsTeams.map((t,i)=>({...t,name:t.name.trim()||`${i+1}팀`}));state.history=state.history.filter(e=>state.teams.some(t=>t.id===e.teamId));
  if(state.question)for(const [id,teamId]of Object.entries(state.question.awards))if(!state.teams.some(t=>t.id===teamId))delete state.question.awards[id];
  state.settings = {theme:document.querySelector('[name=theme]:checked').value,overlap:Number($('overlapRange').value),pieces:Number($('piecesRange').value),points:Number($('pointsSelect').value),seconds:Number($('timeSelect').value),showHostAnswers:$('showHostAnswers')?.checked??state.settings.showHostAnswers};
  persist(); renderLobby();renderHostAnswers();if(state.active){if(!state.question&&state.mode==='overlap')renderReady();else renderScores();} $('settingsDialog').close(); toast('설정을 저장했어요. 정답 미리 보기는 바로 적용되며, 문제 설정은 다음 문제부터 적용됩니다.');
};
$('helpButton').onclick = () => openDialog('helpDialog');
$('bankButton').onclick = () => { stopAudio();bankMode=state.mode;bankCategory='';bankSearch='';$('bankSearch').value='';renderBank();openDialog('bankDialog'); };
document.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>button.closest('dialog').close());
$('bankDialog').addEventListener('close',()=>stopAudio());
document.querySelectorAll('[data-bank]').forEach(button=>button.onclick=()=>{stopAudio();bankMode=button.dataset.bank;bankCategory='';bankSearch='';$('bankSearch').value='';$('uploadFile').value='';renderBank();});
$('bankSearch').oninput=event=>{bankSearch=event.target.value.trim();renderBank();};
$('bankCategory').onchange=event=>{bankCategory=event.target.value;renderBank();};
$('bankOnlySelected').onchange=renderBank;
$('bankSelectAll').onclick=()=>{state.selection[bankMode]=null;persist();renderBank();};
$('bankSelectNone').onclick=()=>{state.selection[bankMode]=[];persist();renderBank();};
$('bankSelectVisible').onclick=()=>{const ids=new Set(selectedItems(state,allItems(),bankMode).map(i=>i.id));document.querySelectorAll('[data-select-item]').forEach(input=>ids.add(input.dataset.selectItem));state.selection[bankMode]=[...ids];persist();renderBank();};
$('bankGrid').onchange=event=>{const id=event.target.dataset.selectItem;if(!id)return;const ids=new Set(selectedItems(state,allItems(),bankMode).map(i=>i.id));event.target.checked?ids.add(id):ids.delete(id);state.selection[bankMode]=[...ids];persist();renderBank();};
$('bankGrid').onclick = async event => {
  const preview=event.target.closest('[data-preview]'),remove=event.target.closest('[data-remove]');
  if(preview){const item=itemFor(preview.dataset.preview);if(item){stopAudio();audio.src=item.src;audio.play().catch(()=>toast('소리를 재생할 수 없어요.'));}}
  if(remove){
    if(state.question?.mode===bankMode&&state.question?.answers.some(a=>a.id===remove.dataset.remove)){toast('현재 문제에 사용 중이에요. 다음 문제로 넘어간 뒤 삭제해 주세요.');return;}
    if(await confirmAction('이 보관함에서 문제를 삭제할까요?','현재 게임의 보관함에서만 제거됩니다. 다른 게임의 문제에는 영향을 주지 않아요.')){
      try{stopAudio();const item=itemFor(remove.dataset.remove);const modes=(item.modes||(item.kind==='audio'?['sound']:['overlap','pieces'])).filter(m=>m!==bankMode);if(modes.length){const{src,...stored}=item;await saveMedia({...stored,modes});}else await deleteMedia(item.id);await refreshLibrary();renderBank();localStorage.setItem('moyeora.media.changed',String(Date.now()));}catch{toast('문제를 삭제하지 못했어요.');}
    }
  }
};
$('uploadForm').onsubmit = async event => {
  event.preventDefault();const answer=$('uploadAnswer').value.trim(),file=$('uploadFile').files[0],mode=bankMode,kind=mode==='sound'?'audio':'image';
  if(!isOneWord(answer)){toast('정답은 공백이나 기호 없이 1~20자의 한 단어로 입력해 주세요.');return;}
  if(itemsForMode(allItems(),mode).some(item=>item.answer===answer)){toast('이 게임의 보관함에 같은 정답이 이미 있어요. 다른 사물을 추가해 주세요.');return;}
  const allowed=kind==='image'?['image/png','image/jpeg','image/webp','image/gif']:['audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/wave','audio/ogg','audio/mp4','audio/x-m4a','audio/webm','audio/flac','audio/x-flac'];
  if(!file || !allowed.includes(file.type)){toast('지원하는 이미지 또는 오디오 파일을 선택해 주세요.');return;}
  if(file.size>(kind==='image'?10:20)*1024*1024){toast(`파일은 ${kind==='image'?10:20}MB 이하로 추가해 주세요.`);return;}
  $('uploadButton').disabled=true;
  try {
    const id=`custom-${crypto.randomUUID()}`;
    await validateFile(file,kind); await saveMedia({id,kind,answer,file,modes:[mode],category:'custom',addedAt:Date.now()});
    if(state.selection[mode]!==null)state.selection[mode].push(id);persist();
    await refreshLibrary();$('uploadForm').reset();renderBank();
    try{localStorage.setItem('moyeora.media.changed',String(Date.now()));}catch{}
    toast(`${answer} 문제를 추가했어요.`);
  }catch(error){toast(error.message||'파일을 저장할 수 없어요. 브라우저 저장 공간을 확인해 주세요.');}
  finally{$('uploadButton').disabled=false;}
};
$('displayButton').onclick = () => {
  const url=new URL('./index.html',location.href);url.search=location.search;url.searchParams.set('display','1');
  const windowRef=window.open(url.href,'moyeora-audience','popup,width=1280,height=850');
  if(!windowRef)toast('팝업이 차단되었어요. 이 사이트의 팝업을 허용해 주세요.');
  else displaySync?.attach(windowRef);
};
async function fullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('이 브라우저에서는 전체 화면을 사용할 수 없어요.');}}
$('fullscreenButton').onclick=fullscreen;
$('finishButton').onclick=showResults;
$('continueButton').onclick=()=>$('resultDialog').close();
$('newSessionButton').onclick=async()=>{
  if(!await confirmAction('새 게임을 준비할까요?','현재 팀 점수와 문제 진행 기록을 초기화합니다. 팀 이름과 문제 보관함은 유지됩니다.'))return;
  const previous=state;state=initialState();state.settings=previous.settings;state.mode=previous.mode;state.selection=previous.selection;state.teams=previous.teams.map(t=>({...t,score:0}));
  selectedAnswer=null;stopAudio();persist();$('resultDialog').close();render();
};
document.addEventListener('keydown',event=>{
  if(event.key==='Escape')return;
  if(event.ctrlKey||event.metaKey||event.altKey||event.repeat||document.querySelector('dialog[open]')||['INPUT','TEXTAREA','SELECT','BUTTON'].includes(document.activeElement?.tagName))return;
  if(event.key.toLowerCase()==='f'){event.preventDefault();fullscreen();return;}
  if(audience||!state.active)return;
  const key=event.key.toLowerCase();
  if([' ','a','n','t'].includes(key))event.preventDefault();
  if(!state.question){if(state.active&&state.mode==='overlap'&&key===' '){event.preventDefault();startQuestion('overlap');}return;}
  if(key===' '){if(state.question.mode==='sound')toggleAudio();else if(state.question.mode==='pieces')revealPiece();}
  if(key==='a')revealAnswer();if(key==='n')startQuestion();if(key==='t')toggleTimer();
});
for(const name of ['play','pause','ended'])audio.addEventListener(name,()=>{renderAudioState();window.dispatchEvent(new Event('playroom-remote-state'));});
$('resultDialog').addEventListener('close',()=>window.dispatchEvent(new Event('playroom-remote-state')));
if(!audience)document.querySelector('.site-header .brand').onclick=event=>{event.preventDefault();goHome();};
if($('remoteButton'))$('remoteButton').onclick=event=>{event.preventDefault();openDialog('remoteDialog');};
if($('createRemoteButton'))$('createRemoteButton').disabled=true;
if($('remoteConnectionStatus'))$('remoteConnectionStatus').textContent='리모컨 연결 기능을 준비하고 있어요…';
audio.addEventListener('error',()=>{if(audio.getAttribute('src'))toast('소리 파일을 읽을 수 없어요. 다음 문제로 넘어가거나 다른 파일을 추가해 주세요.');});
window.addEventListener('storage',async event=>{
  if(event.key==='moyeora.media.changed'){await refreshLibrary();if(state.active)render();return;}
  if(event.key===STORAGE_KEY&&!(audience&&displaySync?.hasDirectHost())){const next=readState(event.newValue);if(next){
    if(next.question?.id!==state.question?.id)stopAudio();state=next;render();
    if(!audience){remoteRevision=crypto.randomUUID();displaySync?.publish();window.dispatchEvent(new CustomEvent('playroom-state',{detail:structuredClone(state)}));}
  }}
});
setInterval(()=>{
  if(!state.active)return;
  if(state.timer.endsAt && remainingSeconds(state.timer)===0 && !audience){state.timer={remaining:0,endsAt:null};persist();toast('시간이 끝났어요! 정답을 확인해 주세요.');}
  renderTimer();
},250);
$('liveButton').onclick=()=>openDialog('liveDialog');
$('createRoomButton').disabled=true;
$('liveConnectionStatus').textContent='참가 기능을 불러오고 있어요…';
await refreshLibrary();
if(state.question&&!state.question.answers.every(a=>itemsForMode(allItems(),state.question.mode).some(i=>i.id===a.id))){state.question=null;state.active=false;state.timer.endsAt=null;persist();}
render();
if(!audience&&new URLSearchParams(location.search).get('home')==='1'){
  goHome();const url=new URL(location.href);url.searchParams.delete('home');history.replaceState(null,'',url);
}
displaySync=createAudienceSync({audience,getState:displayState,onState:next=>{
  if(next.question?.id!==state.question?.id)stopAudio();
  state=next;render();
}});
if(!audience)import('./host-live.js').then(async module=>{liveController=await module.initHostLive({getState:()=>structuredClone(state),toast,onFirstBuzzer:updateAudienceBuzzer,onQueue:updateBuzzQueue,onJudge:judgeParticipant});$('createRoomButton').disabled=false;}).catch(()=>{$('liveConnectionStatus').textContent='참가 기능을 불러오지 못했어요. 인터넷 연결을 확인한 뒤 새로고침해 주세요.';toast('실시간 참가 기능을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.');});
if(!audience && !storageAvailable)toast('브라우저 저장소를 사용할 수 없어 이번 진행 내용은 저장되지 않아요.');
if(!audience)import('./host-remote.js').then(module=>module.initHostRemote({getSnapshot:remoteSnapshot,execute:executeRemote,toast})).catch(()=>{
  if($('remoteConnectionStatus'))$('remoteConnectionStatus').textContent='리모컨 기능을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.';
});
