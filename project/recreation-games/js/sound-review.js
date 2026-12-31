import { audioItems } from './audio-catalog.js';

const keys = 'bee mosquito dolphin waterfall stream train airplane truck firetruck scooter washer toaster window calculator radio fan sandpaper tape paper plasticbag balloon hyena buffalo raccoon parrot grasshopper ricecooker pressurecooker fryingpan pot coffeemachine gasstove grandfatherclock camera vibration lock key blinds bed chair heels broom spraybottle pencil pencilsharpener box bubblewrap umbrella coins windchime pen baseball golf blocks trampoline rattle hiccup marbles'.split(' ');
const items = keys.map(key => audioItems.find(item => item.id === `audio-${key}`)).filter(Boolean);
const storageKey = 'moyeora-sound-review-v1';
const reviewRound = 'user-feedback-round2';
const revisedKeys = new Set('scooter radio fan sandpaper plasticbag parrot grasshopper ricecooker pressurecooker fryingpan pot gasstove camera vibration lock heels pencil box bubblewrap umbrella windchime pen blocks rattle hiccup marbles'.split(' '));
const isRevised = item => revisedKeys.has(item.id.replace('audio-', ''));
let passed = {};
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) passed = saved;
} catch { /* The checklist remains usable when browser storage is unavailable. */ }
// Include the asset version so a replaced sound needs a fresh review.
const reviewKey = item => `${item.id}:${item.src}`;
const isPassed = item => passed[reviewKey(item)] === true;
// Apply the user's submitted results once; later reviews retain their changes.
if (passed.__reviewRound !== reviewRound) {
  items.forEach(item => { passed[reviewKey(item)] = !isRevised(item); });
  passed.__reviewRound = reviewRound;
  try { localStorage.setItem(storageKey, JSON.stringify(passed)); } catch { /* Saved by the next user change. */ }
}
const audio = new Audio();
audio.preload = 'none';
let active = null;
let request = 0;
const list = document.querySelector('#list');
const status = document.querySelector('#status');
const filter = document.querySelector('#filter');
const isVisible = item => filter.value === 'all' || (filter.value === 'revised' ? isRevised(item) : filter.value === 'passed' ? isPassed(item) : !isPassed(item));

function saveChecks() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(passed));
    return true;
  } catch {
    status.textContent = '자동 저장이 되지 않습니다. 결과 내려받기로 보관해 주세요.';
    return false;
  }
}

function setVisibleChecks(checked) {
  const visible = items.filter(isVisible);
  visible.forEach(item => { passed[reviewKey(item)] = checked; });
  if (saveChecks()) status.textContent = `${visible.length}개 소리를 ${checked ? '통과로 체크' : '체크 해제'}했습니다.`;
  render();
}

function updatePlayback() {
  for (const button of list.querySelectorAll('.play')) {
    const playing = button.dataset.id === active;
    button.setAttribute('aria-pressed', String(playing));
    button.querySelector('.symbol').textContent = playing ? '■' : '▶';
  }
}

function stop(message = '재생을 중지했습니다.') {
  request++;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  active = null;
  updatePlayback();
  status.textContent = message;
}

async function play(item) {
  if (active === item.id) return stop();
  stop();
  const token = request;
  active = item.id;
  audio.src = item.src;
  updatePlayback();
  status.textContent = `${item.answer} 소리를 불러오는 중…`;
  try {
    await audio.play();
    if (token === request) status.textContent = `${item.answer} 재생 중`;
  } catch {
    if (token === request) stop(`${item.answer} 소리를 재생하지 못했습니다. 연결을 확인하고 다시 눌러 주세요.`);
  }
}

function render() {
  const count = items.filter(isPassed).length;
  document.querySelector('#progress').textContent = `통과 ${count} / ${items.length}개 · 미통과 ${items.length - count}개`;
  list.replaceChildren();
  items.forEach((item, index) => {
    const checked = isPassed(item);
    if (!isVisible(item)) return;
    const card = document.createElement('article');
    card.className = `sound${checked ? ' passed' : ''}`;
    const number = document.createElement('span');
    number.className = 'number';
    number.textContent = `${String(index + 1).padStart(2, '0')}${isRevised(item) ? (checked ? ' · 보완본 점검 통과' : ' · 소리 보완 · 재점검 필요') : ' · 이전 점검 통과'}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'play';
    button.dataset.id = item.id;
    const symbol = document.createElement('span');
    symbol.className = 'symbol';
    symbol.setAttribute('aria-hidden', 'true');
    button.append(symbol, document.createTextNode(item.answer));
    button.addEventListener('click', () => play(item));
    const label = document.createElement('label');
    label.className = 'check';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = checked;
    checkbox.setAttribute('aria-label', `${item.answer} 통과`);
    checkbox.addEventListener('change', () => {
      passed[reviewKey(item)] = checkbox.checked;
      saveChecks();
      const oldIndex = [...list.querySelectorAll('input')].indexOf(checkbox);
      render();
      const inputs = [...list.querySelectorAll('input')];
      const same = inputs.find(input => input.getAttribute('aria-label') === `${item.answer} 통과`);
      (same || inputs[Math.min(oldIndex, inputs.length - 1)] || filter).focus();
    });
    label.append(checkbox, document.createTextNode('통과'));
    card.append(number, button, label);
    list.append(card);
  });
  document.querySelector('#empty').hidden = list.children.length > 0;
  const visible = items.filter(isVisible);
  const scope = filter.value === 'all' ? '전체' : '표시된 소리';
  document.querySelector('#checkAll').textContent = `${scope} 통과 체크`;
  document.querySelector('#uncheckAll').textContent = `${scope} 체크 해제`;
  document.querySelector('#checkAll').disabled = !visible.some(item => !isPassed(item));
  document.querySelector('#uncheckAll').disabled = !visible.some(isPassed);
  updatePlayback();
}

audio.addEventListener('ended', () => stop('재생이 끝났습니다. 괜찮으면 통과에 체크해 주세요.'));
filter.addEventListener('change', render);
document.querySelector('#checkAll').addEventListener('click', () => setVisibleChecks(true));
document.querySelector('#uncheckAll').addEventListener('click', () => setVisibleChecks(false));
document.querySelector('#stop').addEventListener('click', () => stop());
document.querySelector('#export').addEventListener('click', () => {
  const rows = ['번호,소리,점검 결과,보완 여부', ...items.map((item, i) => `${i + 1},${item.answer},${isPassed(item) ? '통과' : '미통과'},${isRevised(item) ? '2차 보완' : '기존 유지'}`)];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = '모여라-소리점검.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    passed = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    render();
  } catch { /* Keep the current checklist if another tab writes invalid data. */ }
});
render();
