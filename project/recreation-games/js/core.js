import { migrateSoundSelection, isRetiredSound } from './sound-replacements.js';

export const STORAGE_KEY = 'moyeora.playroom.v1';
export const MODES = {
  sound: { title: '이 소리, 뭐지?', subtitle: '귀를 쫑긋! 소리의 주인공을 찾아요.', tag: '소리 맞히기', number: '01', color: 'green' },
  overlap: { title: '겹쳐도 보인다!', subtitle: '겹쳐진 그림 속 사물을 모두 찾아요.', tag: '겹친 그림 맞히기', number: '02', color: 'orange' },
  pieces: { title: '조각 속 정체는?', subtitle: '조금씩 드러나는 사물의 정체를 맞혀요.', tag: '조각 사진 맞히기', number: '03', color: 'purple' },
};
export const MAX_TEAMS = 10;
export const MAX_PIECES = 100;
export const TEAM_COUNTS = Array.from({length:MAX_TEAMS-1},(_,i)=>i+2);
export const TEAM_COLORS = ['#ed6948', '#438c79', '#8173b2', '#d29b29', '#4e83bb', '#cc4f88', '#008c9e', '#aa672d', '#697d25', '#5d58bb'];
export const THEMES = [{id:'studio',name:'클린 스튜디오'},{id:'ocean',name:'파란 바다'},{id:'lavender',name:'보라 별빛'},{id:'peach',name:'복숭아 파티'},{id:'forest',name:'초록 숲속'}];
export const normalizeTheme = value => THEMES.some(t=>t.id===value)?value:'studio';
export function initialState() {
  return { version: 1, active: false, mode: 'sound', settings: { overlap: 3, pieces: 12, points: 10, seconds: 60, showHostAnswers: false, theme:'studio' }, teams: [0, 1].map(i => ({ id: i, name: `${i + 1}팀`, score: 0 })), question: null, round: 0, history: [], selection:{sound:null,overlap:null,pieces:null}, used: { sound: [], overlap: [], pieces: [] }, timer: { remaining: 60, endsAt: null } };
}
export function itemsForMode(items,mode) {
  return items.filter(item => (item.modes || (item.kind==='audio'?['sound']:['overlap','pieces'])).includes(mode));
}
export function selectedItems(state,items,mode) {
  const pool=itemsForMode(items,mode), ids=state.selection?.[mode];
  return ids===null||ids===undefined?pool:pool.filter(item=>ids.includes(item.id));
}
export function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; }
  return result;
}
export function pickItems(pool, count, used, random = Math.random) {
  if (pool.length < count) throw new Error(`이 게임에는 서로 다른 사물이 ${count}개 이상 필요해요.`);
  let available = pool.filter(item => !used.includes(item.id));
  let nextUsed = [...used];
  if (available.length < count) { available = pool; nextUsed = []; }
  const picked = shuffle(available, random).slice(0, count);
  return { picked, used: [...nextUsed, ...picked.map(item => item.id)] };
}
export function uniqueAnswers(items) {
  return items.filter((item, i) => items.findIndex(other => other.answer === item.answer) === i);
}
export function makeOverlapLayout(count,random=Math.random){
  const offset=random()*Math.PI*2;
  return Array.from({length:count},(_,i)=>({
    x:50+Math.cos(offset+i*2.399)*(4+random()*4),
    y:50+Math.sin(offset+i*2.399)*(3+random()*4),
    rotation:(random()<.5?-1:1)*(25+Math.round(random()*115)),
    size:(count<=3?88:82)+Math.round(random()*6),
  }));
}
export function makeTiles(count) {
  if (!Number.isInteger(count) || count < 5 || count > MAX_PIECES) throw new Error(`조각 수는 5~${MAX_PIECES}이어야 합니다.`);
  const rows = Math.floor(Math.sqrt(count));
  const baseColumns = Math.floor(count / rows);
  const extra = count % rows;
  const tiles = [];
  for (let row = 0; row < rows; row++) {
    const columns = baseColumns + (row < extra ? 1 : 0);
    for (let col = 0; col < columns; col++) tiles.push({ x: col / columns, y: row / rows, w: 1 / columns, h: 1 / rows });
  }
  return tiles;
}
export function revealOrder(tiles) {
  // Start near the object, not an empty corner of its illustration.
  const center = tiles.map((t, i) => ({ i, d: (t.x + t.w / 2 - .5) ** 2 + (t.y + t.h / 2 - .5) ** 2 })).sort((a, b) => a.d - b.d)[0].i;
  return [center, ...shuffle(tiles.map((_, i) => i).filter(i => i !== center))];
}
export function remainingSeconds(timer, now = Date.now()) {
  return timer.endsAt ? Math.max(0, Math.ceil((timer.endsAt - now) / 1000)) : timer.remaining;
}
export function award(state, teamId, answerId = null, adjustment = 0) {
  const team = state.teams.find(t => t.id === teamId);
  if (!team) return false;
  const q = state.question;
  if (answerId !== null && (!q || !q.revealed || !q.answers.some(a => a.id === answerId) || q.awards[answerId] !== undefined)) return false;
  const delta = answerId !== null ? q.points : adjustment;
  if (!Number.isFinite(delta) || delta === 0) return false;
  team.score += delta;
  if (answerId !== null) q.awards[answerId] = teamId;
  state.history.push({ teamId, delta, answerId, questionId: q?.id ?? null, answer: q?.answers.find(a => a.id === answerId)?.answer || '점수 조정', round: state.round, at: Date.now() });
  state.history = state.history.slice(-200);
  return true;
}
export function undo(state) {
  const entry = state.history.pop();
  if (!entry) return false;
  const team = state.teams.find(t => t.id === entry.teamId);
  if (team) team.score -= entry.delta;
  if (entry.answerId !== null && state.question?.id === entry.questionId) delete state.question.awards[entry.answerId];
  if (entry.buzzId && state.question?.id === entry.questionId) delete state.question.judgements?.[entry.buzzId];
  return true;
}
export function judgeBuzz(state, row, verdict, answerId = '') {
  const q=state.question,team=state.teams.find(t=>t.id===row.teamId);
  if(!state.active||!q||!team||!['correct','wrong'].includes(verdict)||typeof row.id!=='string'||!row.id||row.id.length>160||typeof row.name!=='string'||Object.hasOwn(q.judgements||{},row.id))return false;
  const answer=verdict==='correct'?q.answers.find(a=>a.id===answerId):null;
  if(verdict==='correct'&&(!answer||q.awards[answerId]!==undefined))return false;
  const delta=answer?q.points:0;
  if(answer){team.score+=delta;q.awards[answerId]=team.id;}
  q.judgements??={};
  q.judgements[row.id]={verdict,teamId:team.id,name:row.name,answerId:answer?.id||'',points:delta};
  state.history.push({teamId:team.id,delta,answerId:answer?.id??null,questionId:q.id,answer:answer?.answer||`${row.name} 오답`,participantName:row.name,buzzId:row.id,verdict,round:state.round,at:Date.now()});
  state.history=state.history.slice(-200);
  return true;
}
export function isOneWord(answer) { return typeof answer === 'string' && /^[\p{L}\p{N}]{1,20}$/u.test(answer); }
export function readState(value) {
  try {
    const s = JSON.parse(value);
    if (s.version !== 1 || !MODES[s.mode] || !Array.isArray(s.teams) || s.teams.length < 2 || s.teams.length > MAX_TEAMS || !s.teams.every((t, i) => t.id === i && typeof t.name === 'string' && t.name.trim().length > 0 && t.name.length <= 16 && Number.isFinite(t.score))) return null;
    if (!s.selection) s.selection={sound:null,overlap:null,pieces:null};
    if (!['sound','overlap','pieces'].every(mode=>s.selection[mode]===null||(Array.isArray(s.selection[mode])&&s.selection[mode].every(id=>typeof id==='string')))) return null;
    const c = s.settings;
    if (!c || !Number.isInteger(c.overlap) || c.overlap < 2 || c.overlap > 10 || !Number.isInteger(c.pieces) || c.pieces < 5 || c.pieces > MAX_PIECES || ![5,10,20,50,100].includes(c.points) || ![0,30,60,90,120].includes(c.seconds)) return null;
    c.showHostAnswers=c.showHostAnswers===true;
    c.theme=normalizeTheme(c.theme);
    if (!Array.isArray(s.history) || !s.used || !['sound','overlap','pieces'].every(k => Array.isArray(s.used[k])) || !s.timer || !Number.isFinite(s.timer.remaining) || s.timer.remaining < 0 || !(s.timer.endsAt === null || Number.isFinite(s.timer.endsAt)) || !Number.isInteger(s.round) || s.round < 0 || typeof s.active !== 'boolean') return null;
    if (s.question) {
      const q = s.question;
      if(q.judgements!==undefined&&(!q.judgements||typeof q.judgements!=='object'||Array.isArray(q.judgements)||Object.entries(q.judgements).some(([id,j])=>id.length>160||!j||!['correct','wrong'].includes(j.verdict)||typeof j.name!=='string'||typeof j.answerId!=='string'||!Number.isInteger(j.teamId)||!Number.isFinite(j.points))))return null;
      q.imageHidden=q.imageHidden===true;
      if (!MODES[q.mode] || typeof q.id !== 'string' || typeof q.revealed !== 'boolean' || !Array.isArray(q.answers) || !q.answers.length || !q.answers.every(a => typeof a.id === 'string' && isOneWord(a.answer)) || typeof q.awards !== 'object' || !q.awards || Array.isArray(q.awards) || ![5,10,20,50,100].includes(q.points) || ![0,30,60,90,120].includes(q.seconds) || !Array.isArray(q.layout) || !Array.isArray(q.tiles) || !Array.isArray(q.order) || !Number.isInteger(q.visible)) return null;
      if (q.answers.length !== (q.mode === 'overlap' ? Math.min(10, Math.max(2, q.answers.length)) : 1) || new Set(q.answers.map(a => a.id)).size !== q.answers.length || new Set(q.answers.map(a => a.answer)).size !== q.answers.length) return null;
      if (q.layout.length !== q.answers.length || !q.layout.every(l => ['x','y','rotation','size'].every(k => Number.isFinite(l[k])))) return null;
      if (!Object.entries(q.awards).every(([id,teamId]) => q.answers.some(a => a.id === id) && s.teams.some(t => t.id === teamId))) return null;
      if (q.mode === 'pieces' && (q.tiles.length < 5 || q.tiles.length > MAX_PIECES || q.visible < 1 || q.visible > q.tiles.length || q.order.length !== q.tiles.length || new Set(q.order).size !== q.tiles.length || !q.order.every(i => Number.isInteger(i) && i >= 0 && i < q.tiles.length) || !q.tiles.every(t => ['x','y','w','h'].every(k => Number.isFinite(t[k]) && t[k] >= 0 && t[k] <= 1)))) return null;
    }
    s.selection.sound = migrateSoundSelection(s.selection.sound);
    s.used.sound = s.used.sound.filter(id => !isRetiredSound(id));
    return s;
  } catch { return null; }
}
