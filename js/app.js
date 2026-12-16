// app.js — 화면 흐름. 질문 하나씩 → 분석 연출 → 결과 카드.
import { computeMetrics } from './metrics.js?v=20';
import { interpret } from './rules.js?v=20';
import { detectLandmarks } from './detector.js?v=20';
import { PLACES, computePillars, yearPillar } from './saju/calendar.js?v=20';
import { analyzeSaju, analyzeYear } from './saju/analyze.js?v=20';
import { combine } from './combined.js?v=20';
import { drawFace, renderFace } from './view-face.js?v=20';
import { renderSaju } from './view-saju.js?v=20';
import { buildCards } from './deck.js?v=20';
import { runLoading } from './loading.js?v=20';
import { makeShareImage, shareOrSave } from './share.js?v=20';
import { TOPICS, SIJIN, hourLabel } from './copy.js?v=20';
import { TYPES, QUIZ, QUIZ_SCALE, QUIZ_SCALE_LABEL, scoreQuiz } from './mbti.js?v=20';
import { esc } from './util.js?v=20';
import { gunghap } from './gunghap.js?v=20';
import { buildGhCards } from './gh-deck.js?v=20';
import { runGhLoading } from './loading.js?v=20';
import { makeGhShareImage } from './share.js?v=20';
import { encodeInvite, inviteUrl, readInviteFromLocation } from './invite.js?v=20';
import { STEMS } from './saju/data.js?v=20';

const $ = id => document.getElementById(id);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const STORE = 'eolgul.input.v1';
const FLOW = ['intro', 'topic', 'name', 'gender', 'birth', 'time', 'place', 'mbti', 'photo'];

const input = {
  topic: null, name: '', gender: null, calendar: 'solar', leap: false, year: '', month: '', day: '',
  timeMode: 'exact', time: '', sijin: null, place: 'seoul', ziMode: 'split', mbti: null, mbtiFromQuiz: false, mbtiAxes: null,
};
let face = null;      // 분석한 얼굴
let result = null;    // 마지막 풀이
let current = 'intro';

// ---------- 화면 전환 ----------
function show(name, { back = false, push = true } = {}) {
  const prev = current;
  $$('[data-screen]').forEach(s => { s.hidden = s.dataset.screen !== name; });
  const el = document.querySelector(`[data-screen="${name}"]`);
  el.classList.remove('enter', 'enter-back');
  void el.offsetWidth;
  if (name !== 'loading') el.classList.add(back ? 'enter-back' : 'enter');
  current = name;
  const i = FLOW.indexOf(name);
  if (i > 0) el.querySelector('.progress b').style.width = `${(i / (FLOW.length - 1)) * 100}%`;
  if (push && name !== 'loading' && prev !== name) history.pushState({ screen: name }, '');
  window.scrollTo(0, 0);
  onEnter(name);
}

window.addEventListener('popstate', e => {
  $('sheet').hidden = true;
  if (current === 'loading') return;
  const target = e.state?.screen || 'intro';
  if (target === 'loading') return;
  stopCamera();
  const fallback = (target === 'result' && !result) ? 'intro' : (target === 'ghResult' && !ghResult) ? 'gh1' : (target === 'invite' && !invite) ? 'intro' : target;
  show(fallback, { back: true, push: false });
});

function next() {
  const i = FLOW.indexOf(current);
  if (i >= 0 && i < FLOW.length - 1) show(FLOW[i + 1]);
}
$$('.back').forEach(b => b.addEventListener('click', () => history.back()));
$$('[data-go]').forEach(b => b.addEventListener('click', () => show(b.dataset.go)));
$$('[data-next]').forEach(b => b.addEventListener('click', () => { if (validate(current)) { save(); next(); } }));

function onEnter(name) {
  if (name === 'name') setTimeout(() => $('nameInput').focus(), 350);
  if (name === 'gender') $$('.who').forEach(w => { w.textContent = input.name ? `${input.name}님, ` : ''; });
  if (name === 'birth' && !input.year) setTimeout(() => $('yIn').focus(), 350);
  if (name === 'intro') $('lastRow').hidden = !loadSaved();
  if (name === 'gh2') $('ghWho').textContent = gh.name ? `${gh.name}님은 ` : '';
}

// ---------- 질문 화면 ----------
$('topicOpts').innerHTML = TOPICS.map(t => `<button class="opt" type="button" data-v="${t.id}" aria-pressed="false">
  <span><b>${t.label}</b><small>${t.hint}</small></span><span class="mark"></span></button>`).join('');

function single(container, key, after) {
  const opts = $$('.opt', container);
  const sync = () => opts.forEach(o => o.setAttribute('aria-pressed', String(o.dataset.v === input[key])));
  opts.forEach(o => o.addEventListener('click', () => {
    input[key] = o.dataset.v; sync();
    const btn = container.closest('.screen').querySelector('[data-next]');
    if (btn) btn.disabled = false;
    after?.();
  }));
  return sync;
}
const syncTopic = single($('topicOpts'), 'topic', () => setTimeout(() => { save(); next(); }, 220));
const syncGender = single($('genderOpts'), 'gender', () => setTimeout(() => { save(); next(); }, 220));
const syncZi = single($('ziOpts'), 'ziMode');

$('nameInput').addEventListener('input', e => { input.name = e.target.value.trim().slice(0, 12); });
$('nameInput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); next(); } });

// 생년월일
$$('#calToggle button').forEach(b => b.addEventListener('click', () => {
  input.calendar = b.dataset.v;
  $$('#calToggle button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  $('leapWrap').hidden = input.calendar !== 'lunar';
}));
[['yIn', 'year'], ['mIn', 'month'], ['dIn', 'day']].forEach(([id, k]) => {
  $(id).addEventListener('input', e => {
    input[k] = e.target.value;
    $('birthErr').textContent = '';
    // 자리수가 차면 다음 칸으로
    if (k === 'year' && e.target.value.length === 4) $('mIn').focus();
    if (k === 'month' && (e.target.value.length === 2 || +e.target.value > 1)) $('dIn').focus();
  });
});
$('leapIn').addEventListener('change', e => { input.leap = e.target.checked; });

// 시각
$('sijinGrid').innerHTML = SIJIN.map(s => `<button type="button" data-b="${s.b}" aria-pressed="false">
  <span class="h">${s.b}</span><span class="n">${s.ko} · ${s.animal}</span><span class="r">${s.range}</span></button>`).join('');
$$('#sijinGrid button').forEach(b => b.addEventListener('click', () => {
  input.sijin = b.dataset.b;
  $$('#sijinGrid button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  $('timeErr').textContent = '';
}));
function setTimeMode(m) {
  input.timeMode = m;
  $$('[data-screen="time"] [role="tab"]').forEach(t => t.setAttribute('aria-selected', String(t.dataset.mode === m)));
  $$('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== m; });
  $('timeErr').textContent = '';
}
$$('[data-screen="time"] [role="tab"]').forEach(t => t.addEventListener('click', () => setTimeMode(t.dataset.mode)));
// 시·분 선택 칸 (휴대폰 기본 시간 선택기는 기기마다 동작이 달라서 직접 만든 선택 칸을 씀)
$('hourIn').innerHTML = '<option value="">시 선택</option>' + Array.from({ length: 24 }, (_, h) => `<option value="${h}">${hourLabel(h).full}</option>`).join('');
$('minIn').innerHTML = '<option value="">분</option>' + Array.from({ length: 60 }, (_, m) => `<option value="${m}">${String(m).padStart(2, '0')}분</option>`).join('');
function readTime() {
  const h = $('hourIn').value, m = $('minIn').value;
  input.time = h !== '' ? `${String(h).padStart(2, '0')}:${String(m === '' ? 0 : m).padStart(2, '0')}` : '';
  $('timeErr').textContent = '';
  if (h === '') { $('timeReadout').textContent = ''; return; }
  const L = hourLabel(+h);
  const mm = m === '' ? 0 : +m;
  const sj = SIJIN[Math.floor(((+h * 60 + mm + 30) % 1440) / 120)];
  $('timeReadout').innerHTML = `<b>${L.ampm} ${L.h12}시${mm ? ` ${mm}분` : ''}</b>, ${L.when.split(',')[0]}에 태어났어요 · ${sj.ko}(${sj.b}時)`;
}
['input', 'change'].forEach(ev => { $('hourIn').addEventListener(ev, readTime); $('minIn').addEventListener(ev, readTime); });

// 출생지
$('placeChips').innerHTML = PLACES.map(p => `<button type="button" data-v="${p.id}" aria-pressed="false">${esc(p.id === 'none' ? '해외·잘 모름' : p.name.replace(/·.*/, ''))}</button>`).join('');
const syncPlace = () => $$('#placeChips button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === input.place)));
$$('#placeChips button').forEach(b => b.addEventListener('click', () => { input.place = b.dataset.v; syncPlace(); }));

// MBTI
$('mbtiGrid').innerHTML = TYPES.map(t => `<button type="button" data-v="${t}" aria-pressed="false">${t}</button>`).join('');
function syncMbti() {
  $$('#mbtiGrid button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === input.mbti)));
  document.querySelector('[data-screen="mbti"] [data-next]').disabled = !input.mbti;
}
$$('#mbtiGrid button').forEach(b => b.addEventListener('click', () => { input.mbti = b.dataset.v; input.mbtiFromQuiz = false; input.mbtiAxes = null; syncMbti(); }));
$('skipMbti').addEventListener('click', () => { input.mbti = null; input.mbtiFromQuiz = false; input.mbtiAxes = null; syncMbti(); save(); next(); });
const quizAns = QUIZ.map(() => null);
$('quiz').innerHTML = `<p class="qhelp">두 문장 사이에서 내 쪽에 가까운 막대를 골라 주세요. 막대가 높을수록 그쪽이 확실하다는 뜻이에요.</p>` +
  QUIZ.map((q, i) => `<div class="qq" data-q="${i}"><p>${i + 1}. ${q.q}</p>
  <div class="ends"><span>${q.a[0]}</span><span>${q.b[0]}</span></div>
  <div class="scale" role="radiogroup" aria-label="${esc(q.q)}">${QUIZ_SCALE.map((v, k) => `<button type="button" role="radio" aria-checked="false" data-i="${i}" data-v="${v}" class="h${Math.abs(v)}" aria-label="${esc(k < 2 ? `${QUIZ_SCALE_LABEL[k]}: ${q.a[0]}` : k > 2 ? `${QUIZ_SCALE_LABEL[k]}: ${q.b[0]}` : QUIZ_SCALE_LABEL[k])}"><i></i></button>`).join('')}</div>
  </div>`).join('') + `<div class="res" id="quizRes" aria-live="polite">${QUIZ.length}문제에 다 답하면 유형이 나와요.</div>`;
$('openQuiz').addEventListener('click', () => {
  $('quiz').hidden = !$('quiz').hidden;
  if (!$('quiz').hidden) $('quiz').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
function renderQuizResult() {
  const done = quizAns.filter(v => v != null).length;
  const r = scoreQuiz(quizAns);
  if (!r) { $('quizRes').innerHTML = `${done} / ${QUIZ.length} 답했어요. 다 답하면 유형이 나와요.`; return; }
  input.mbti = r.type; input.mbtiFromQuiz = true; input.mbtiAxes = r.axes.map(x => ({ letter: x.letter, pct: x.pct })); syncMbti();
  $('quizRes').innerHTML = `<p>간이 결과는 <b>${r.type}</b>예요.</p>` + r.axes.map(x => {
    const left = x.letter === x.a ? x.pct : 100 - x.pct;
    return `<div class="qbar"><span class="${x.letter === x.a ? 'on' : ''}">${x.a} ${left}%</span><span class="track"><b style="width:${left}%"></b></span><span class="${x.letter === x.b ? 'on' : ''}">${100 - left}% ${x.b}</span></div>`;
  }).join('') + `<p class="fine">${r.axes.some(x => x.pct <= 58) ? '50% 가까운 축은 두 성향이 비슷하게 섞여 있다는 뜻이에요. ' : ''}정식 검사와 다를 수 있어요.</p>`;
}
$$('#quiz .scale button').forEach(b => b.addEventListener('click', () => {
  const i = +b.dataset.i; quizAns[i] = +b.dataset.v;
  $$(`#quiz .scale button[data-i="${i}"]`).forEach(x => x.setAttribute('aria-checked', String(x === b)));
  renderQuizResult();
  const nextQ = document.querySelector(`#quiz .qq[data-q="${i + 1}"]`);
  if (nextQ && quizAns[i + 1] == null) setTimeout(() => nextQ.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
  else if (scoreQuiz(quizAns)) setTimeout(() => $('quizRes').scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
}));

function validate(step) {
  if (step === 'birth') {
    const now = new Date().getFullYear();
    const y = +input.year, m = +input.month, d = +input.day;
    let msg = '';
    if (!(y >= 1910 && y <= now)) msg = `태어난 해를 1910~${now} 사이로 넣어 주세요.`;
    else if (!(m >= 1 && m <= 12)) msg = '월은 1~12 사이예요.';
    else if (!(d >= 1 && d <= (input.calendar === 'lunar' ? 30 : 31))) msg = '일이 맞지 않아요.';
    else if (input.calendar === 'solar') {
      const dt = new Date(Date.UTC(y, m - 1, d));
      if (dt.getUTCMonth() !== m - 1) msg = `${m}월에는 ${d}일이 없어요.`;
      else if (isFuture(y, m, d)) msg = '아직 오지 않은 날이에요. 태어난 날을 넣어 주세요.';
    } else {
      try {
        const c = computePillars(toCalcInput({ ...input, timeMode: 'unknown' }));
        if (c.solarDate && isFuture(c.solarDate.year, c.solarDate.month, c.solarDate.day)) msg = '아직 오지 않은 날이에요. 태어난 날을 넣어 주세요.';
      } catch (e) { msg = e.userMessage ? e.message : '음력 날짜를 확인해 주세요.'; }
    }
    $('birthErr').textContent = msg;
    return !msg;
  }
  if (step === 'time') {
    if (input.timeMode === 'exact') readTime();
    if (input.timeMode === 'exact' && !input.time) { $('timeErr').textContent = '몇 시인지 골라 주세요. 정확히 모르면 옆의 "대충 알아요"를 눌러 주세요.'; return false; }
    if (input.timeMode === 'sijin' && !input.sijin) { $('timeErr').textContent = '태어난 시간대를 하나 골라 주세요.'; return false; }
  }
  return true;
}

// 오늘(한국 시간) 이후 날짜인지
function isFuture(y, m, d) {
  const kst = new Date(Date.now() + 9 * 3600e3);
  return Date.UTC(y, m - 1, d) > Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate());
}

function toCalcInput(v) {
  let hour = null, minute = 0;
  if (v.timeMode === 'exact' && v.time) [hour, minute] = v.time.split(':').map(Number);
  if (v.timeMode === 'sijin' && v.sijin) [hour, minute] = SIJIN.find(s => s.b === v.sijin).mid.split(':').map(Number);
  return { calendar: v.calendar, leap: v.leap, year: +v.year, month: +v.month, day: +v.day, hour, minute, gender: v.gender || 'M', place: v.place, ziMode: v.ziMode };
}

function save() { try { localStorage.setItem(STORE, JSON.stringify(input)); } catch {} }
function loadSaved() {
  try { const v = JSON.parse(localStorage.getItem(STORE) || 'null'); return v && v.year && v.gender && v.topic ? v : null; } catch { return null; }
}

// ---------- 사진 ----------
const consent = $('consent'), pick = $('pick'), shoot = $('shoot');
const camVideo = $('camVideo'), preview = $('photoPreview');
consent.addEventListener('change', () => { pick.disabled = shoot.disabled = !consent.checked; $('noConsentNote').hidden = consent.checked; });
pick.addEventListener('click', () => $('photoFile').click());
$('photoFile').addEventListener('change', e => { if (e.target.files[0]) useFile(e.target.files[0]); e.target.value = ''; });
$('cameraFile').addEventListener('change', e => { if (e.target.files[0]) useFile(e.target.files[0]); e.target.value = ''; });
shoot.addEventListener('click', startCamera);
$('snap').addEventListener('click', snap);
$('camCancel').addEventListener('click', stopCamera);
$('skipPhoto').addEventListener('click', () => { face = null; analyze(); });
$('noPhoto').addEventListener('click', () => { face = null; analyze(); });
$('goAnalyze').addEventListener('click', () => analyze());
$('retake').addEventListener('click', () => {
  face = null; preview.hidden = true; $('goAnalyze').hidden = true; $('retake').hidden = true; $('photoBtns').hidden = false;
  $('camEmpty').hidden = false; $('camEmpty').innerHTML = '<div><b>相</b>사진을 올리거나 바로 찍어 주세요</div>'; $('photoErr').textContent = '';
});

const touch = matchMedia('(pointer: coarse)').matches;
let stream = null;
async function startCamera() {
  $('photoErr').textContent = '';
  if (touch || !navigator.mediaDevices?.getUserMedia) { $('cameraFile').click(); return; }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
  } catch (e) {
    $('photoErr').textContent = e?.name === 'NotAllowedError' ? '카메라 권한이 막혀 있어요. 주소창의 카메라 권한을 켜거나 앨범에서 골라 주세요.' : '카메라를 찾지 못했어요. 앨범에서 골라 주세요.';
    return;
  }
  camVideo.srcObject = stream;
  await camVideo.play().catch(() => {});
  camVideo.hidden = false; $('camGuide').hidden = false; $('camEmpty').hidden = true; preview.hidden = true;
  $('photoBtns').hidden = true; $('camBtns').hidden = false; $('goAnalyze').hidden = true;
}
function stopCamera() {
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null; camVideo.srcObject = null; camVideo.hidden = true; $('camGuide').hidden = true;
  $('camBtns').hidden = true;
  if (!face) { $('camEmpty').hidden = false; $('photoBtns').hidden = false; }
}
async function snap() {
  const w = camVideo.videoWidth, h = camVideo.videoHeight;
  if (!w) return;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.translate(w, 0); g.scale(-1, 1); g.drawImage(camVideo, 0, 0, w, h);
  stopCamera();
  await readFace(c);
}
async function useFile(file) {
  if (!file.type.startsWith('image/')) { $('photoErr').textContent = '사진 파일만 올릴 수 있어요.'; return; }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    await readFace(c);
  } catch { $('photoErr').textContent = '사진을 열지 못했어요. 다른 사진으로 해 주세요.'; }
  finally { URL.revokeObjectURL(url); }
}
async function readFace(bitmap) {
  $('photoErr').textContent = '';
  $('camEmpty').hidden = false;
  $('camEmpty').innerHTML = '<div><b>相</b>얼굴을 찾는 중이에요…</div>';
  $('goAnalyze').hidden = true;
  try {
    const found = await detectLandmarks(bitmap);
    if (!found) {
      face = null;
      $('camEmpty').innerHTML = '<div><b>相</b>얼굴을 못 찾았어요.<br>얼굴이 크게 나온 정면 사진으로 다시 해 주세요.</div>';
      return;
    }
    const metrics = computeMetrics(found.points);
    const r = interpret(metrics);
    if (found.faceCount > 1) r.warnings.unshift(`얼굴이 ${found.faceCount}개 보여서 가장 큰 얼굴로 봤어요.`);
    face = { bitmap, points: found.points, metrics, result: r, isSample: false };
    drawFace(preview, face);
    preview.hidden = false; $('camEmpty').hidden = true;
    $('goAnalyze').hidden = false; $('photoBtns').hidden = true; $('retake').hidden = false;
    if (r.warnings.length) $('photoErr').textContent = r.warnings[0];
  } catch (e) {
    console.error(e);
    $('camEmpty').innerHTML = '<div><b>相</b>분석하다 문제가 생겼어요.<br>새로고침 후 다시 해 주세요.</div>';
  }
}

// ---------- 풀이 ----------
function compute(v, faceObj) {
  const chart = computePillars(toCalcInput(v));
  const saju = analyzeSaju(chart);
  const y = new Date().getFullYear();
  const years = [analyzeYear(saju, yearPillar(y)), analyzeYear(saju, yearPillar(y + 1))];
  const total = combine(saju, faceObj?.result || null, years);
  let faceImage = null;
  if (faceObj) {
    const c = document.createElement('canvas');
    drawFace(c, faceObj);
    faceImage = c.toDataURL('image/jpeg', 0.85);
  }
  return { input: { ...v }, chart, saju, years: total.years, face: faceObj, total, faceImage };
}

async function analyze({ animate = true } = {}) {
  stopCamera();
  save();
  try { result = compute(input, face); }
  catch (e) { console.error(e); toast(e.userMessage ? e.message : '계산하다 문제가 생겼어요. 생년월일을 다시 확인해 주세요.'); show('birth'); return; }
  if (animate) {
    show('loading');
    try { await runLoading(document.querySelector('[data-screen="loading"]'), result); } catch (e) { console.error(e); }
  }
  renderResult();
  show('result');
  mainDeck.refresh();
}

// 카드 묶음: 점·번호·이전/다음·키보드, 카드 안에 아래로 더 읽을 글이 있으면 표시
function wireDeck(deck, dots, count, prev, next) {
  let index = 0;
  const update = () => {
    const n = deck.children.length;
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i === index));
    count.textContent = n ? `${index + 1} / ${n}` : '';
    if (prev) prev.disabled = index === 0;
    if (next) next.disabled = index >= n - 1;
  };
  const markMore = card => card.classList.toggle('more', card.scrollHeight - card.clientHeight - card.scrollTop > 8);
  const go = i => {
    const c = deck.children[i]; if (!c) return;
    deck.scrollTo({ left: c.offsetLeft - 20, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  deck.addEventListener('scroll', e => {
    if (e.target !== deck) { markMore(e.target); return; }
    const w = deck.firstElementChild?.getBoundingClientRect().width || 1;
    const i = Math.round(deck.scrollLeft / (w + 12));
    if (i !== index) { index = i; update(); }
  }, { passive: true, capture: true });
  prev?.addEventListener('click', () => go(index - 1));
  next?.addEventListener('click', () => go(index + 1));
  deck.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') go(index + 1);
    if (e.key === 'ArrowLeft') go(index - 1);
  });
  return {
    render(htmlList) {
      deck.innerHTML = htmlList.join('');
      dots.innerHTML = htmlList.map(() => '<i></i>').join('');
      deck.scrollLeft = 0; index = 0; update();
      requestAnimationFrame(() => [...deck.children].forEach(markMore));
    },
    refresh() { [...deck.children].forEach(markMore); },
  };
}
const mainDeck = wireDeck($('deck'), $('dots'), $('deckCount'), $('prevCard'), $('nextCard'));
function renderResult() {
  mainDeck.render(buildCards(result).map(c => c.html));
}
document.querySelector('[data-screen="result"] .back').addEventListener('click', e => {
  e.stopImmediatePropagation();
  show('intro', { back: true });
}, true);

// 전체 풀이
let sheetTab = 'saju';
function renderSheet() {
  const { saju, chart, years, face: f } = result;
  $$('#sheetTabs button').forEach(b => { b.setAttribute('aria-selected', String(b.dataset.tab === sheetTab)); });
  $$('#sheetTabs button')[1].disabled = !f;
  if (sheetTab === 'face' && f) {
    $('sheetBody').innerHTML = `<div class="stage2"><canvas id="sheetFace" width="800" height="840" aria-label="측정선이 표시된 얼굴"></canvas>
      <div class="legend"><span><i class="lg-guide"></i>삼정 기준선</span><span><i class="lg-seal"></i>이목구비 윤곽</span></div></div>${renderFace(f)}`;
    drawFace($('sheetFace'), f);
  } else {
    $('sheetBody').innerHTML = renderSaju(saju, chart, years);
  }
}
$('openSheet').addEventListener('click', () => { sheetTab = 'saju'; renderSheet(); $('sheet').hidden = false; $('sheet').scrollTop = 0; history.pushState({ screen: 'result', sheet: true }, ''); });
$('closeSheet').addEventListener('click', () => history.back());
$$('#sheetTabs button').forEach(b => b.addEventListener('click', () => { if (b.disabled) return; sheetTab = b.dataset.tab; renderSheet(); }));

// 공유 이미지
$('share').addEventListener('click', async () => {
  const btn = $('share'); btn.disabled = true; btn.textContent = '만드는 중…';
  try {
    const blob = await makeShareImage(result);
    const r = await shareOrSave(blob, `얼굴팔자-${result.input.name || '나'}.png`);
    if (r === 'saved') toast('이미지를 저장했어요.');
  } catch (e) { console.error(e); toast('이미지를 만들지 못했어요.'); }
  finally { btn.disabled = false; btn.textContent = '이미지로 저장'; }
});

let toastTimer;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

// 지난 결과
$('openLast').addEventListener('click', () => {
  const v = loadSaved(); if (!v) return;
  Object.assign(input, v); face = null; restoreForm();
  analyze({ animate: true });
});

function restoreForm() {
  syncTopic(); syncGender(); syncZi(); syncPlace(); syncMbti();
  $('nameInput').value = input.name || '';
  $('yIn').value = input.year; $('mIn').value = input.month; $('dIn').value = input.day;
  $$('#calToggle button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === input.calendar)));
  $('leapWrap').hidden = input.calendar !== 'lunar'; $('leapIn').checked = !!input.leap;
  if (input.time) { const [hh, mm] = input.time.split(':'); $('hourIn').value = String(+hh); $('minIn').value = String(+mm); readTime(); }
  $$('#sijinGrid button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.b === input.sijin)));
  setTimeMode(input.timeMode || 'exact');
  $$('[data-screen] [data-next]').forEach(b => { b.disabled = false; });
}

// ---------- 궁합 ----------
const gh = { rel: 'friend', name: '', gender: 'F', calendar: 'solar', leap: false, year: '', month: '', day: '', hour: '', mbti: '' };
let ghResult = null;

$('ghHour').innerHTML = '<option value="">모름</option>' + Array.from({ length: 24 }, (_, h) => `<option value="${h}">${hourLabel(h).full}</option>`).join('');
$('ghMbti').innerHTML = '<option value="">모름</option>' + TYPES.map(t => `<option value="${t}">${t}</option>`).join('');
$$('#ghRelOpts .opt').forEach(o => o.addEventListener('click', () => {
  gh.rel = o.dataset.v;
  $$('#ghRelOpts .opt').forEach(x => x.setAttribute('aria-pressed', String(x === o)));
}));
$$('#ghGender button').forEach(b => b.addEventListener('click', () => {
  gh.gender = b.dataset.v;
  $$('#ghGender button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
}));
$$('#ghCal button').forEach(b => b.addEventListener('click', () => {
  gh.calendar = b.dataset.v;
  $$('#ghCal button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  $('ghLeapWrap').hidden = gh.calendar !== 'lunar';
}));
$('ghName').addEventListener('input', e => { gh.name = e.target.value.trim().slice(0, 12); });
$('ghNext').addEventListener('click', () => show('gh2'));
[['ghY', 'year'], ['ghM', 'month'], ['ghD', 'day']].forEach(([id, k]) => $(id).addEventListener('input', e => {
  gh[k] = e.target.value; $('ghErr').textContent = '';
  if (k === 'year' && e.target.value.length === 4) $('ghM').focus();
  if (k === 'month' && (e.target.value.length === 2 || +e.target.value > 1)) $('ghD').focus();
}));

function openGh() {
  if (!result) {
    const v = loadSaved();
    if (!v) { show('topic'); return; }
    Object.assign(input, v); restoreForm();
    try { result = compute(input, null); } catch { show('topic'); return; }
    renderResult();
  }
  show('gh1');
}
$('openGhIntro').addEventListener('click', openGh);
$('deck').addEventListener('click', e => { if (e.target.closest('[data-open-gh]')) openGh(); });
$('ghAgain').addEventListener('click', () => {
  if (invite) { leaveInvite(); Object.assign(gh, { name: '', year: '', month: '', day: '', hour: '', mbti: '' }); ['ghName', 'ghY', 'ghM', 'ghD'].forEach(id => { $(id).value = ''; }); openGh(); return; }
  Object.assign(gh, { name: '', year: '', month: '', day: '', hour: '', mbti: '' });
  ['ghName', 'ghY', 'ghM', 'ghD'].forEach(id => { $(id).value = ''; });
  $('ghHour').value = ''; $('ghMbti').value = '';
  show('gh1');
});

$('ghGo').addEventListener('click', async () => {
  gh.leap = $('ghLeap').checked; gh.hour = $('ghHour').value; gh.mbti = $('ghMbti').value;
  const now = new Date().getFullYear();
  const y = +gh.year, m = +gh.month, d = +gh.day;
  let msg = '';
  if (!(y >= 1910 && y <= now)) msg = `태어난 해를 1910~${now} 사이로 넣어 주세요.`;
  else if (!(m >= 1 && m <= 12)) msg = '월은 1~12 사이예요.';
  else if (!(d >= 1 && d <= 31)) msg = '일이 맞지 않아요.';
  else if (gh.calendar === 'solar' && new Date(Date.UTC(y, m - 1, d)).getUTCMonth() !== m - 1) msg = `${m}월에는 ${d}일이 없어요.`;
  let chartB;
  if (!msg) {
    try { chartB = computePillars({ calendar: gh.calendar, leap: gh.leap, year: y, month: m, day: d, hour: gh.hour === '' ? null : +gh.hour, minute: 0, gender: gh.gender, place: 'seoul', ziMode: 'split' }); }
    catch (e) { msg = e.userMessage ? e.message : '날짜를 확인해 주세요.'; }
  }
  if (!msg && chartB.solarDate && isFuture(chartB.solarDate.year, chartB.solarDate.month, chartB.solarDate.day)) msg = '아직 오지 않은 날이에요. 태어난 날을 넣어 주세요.';
  if (msg) { $('ghErr').textContent = msg; return; }
  const sajuB = analyzeSaju(chartB);
  const yr = new Date().getFullYear();
  const yearsB = [analyzeYear(sajuB, yearPillar(yr)), analyzeYear(sajuB, yearPillar(yr + 1))];
  let A, B;
  if (invite) {
    // 링크로 들어온 경우: 화면에서 입력한 사람이 나(A), 링크를 보낸 사람이 상대(B)
    A = { name: gh.name || '나', saju: sajuB, mbti: gh.mbti || null, years: yearsB };
    B = { name: invite.name || '상대', saju: invite.saju, mbti: invite.mbti, years: invite.years };
  } else {
    A = { name: input.name || '나', saju: result.saju, mbti: input.mbti, years: result.years };
    B = { name: gh.name || '상대', saju: sajuB, mbti: gh.mbti || null, years: yearsB };
  }
  const g = gunghap(A, B, gh.rel);
  ghResult = { A, B, g };
  show('loading');
  try { await runGhLoading(document.querySelector('[data-screen="loading"]'), ghResult); } catch (e) { console.error(e); }
  ghDeck.render(buildGhCards(A, B, g, { invited: !!invite }));
  show('ghResult');
  ghDeck.refresh();
});

const ghDeck = wireDeck($('ghDeck'), $('ghDots'), $('ghCount'), $('ghPrevCard'), $('ghNextCard'));
$('ghShare').addEventListener('click', async () => {
  const btn = $('ghShare'); btn.disabled = true; btn.textContent = '만드는 중…';
  try {
    const blob = await makeGhShareImage(ghResult);
    const r = await shareOrSave(blob, `얼굴팔자-궁합-${ghResult.A.name}-${ghResult.B.name}.png`);
    if (r === 'saved') toast('이미지를 저장했어요.');
  } catch (e) { console.error(e); toast('이미지를 만들지 못했어요.'); }
  finally { btn.disabled = false; btn.textContent = '이미지로 저장'; }
});

// ---------- 궁합 링크 보내기 ----------
let inviteRel = 'friend';
const dim = document.createElement('div'); dim.className = 'sheetdim'; dim.hidden = true; document.body.appendChild(dim);
function openInviteSheet() {
  if (!result) { toast('먼저 내 팔자를 봐 주세요.'); return; }
  $('inviteLink').hidden = true;
  $('inviteSheet').hidden = false; dim.hidden = false;
}
function closeInviteSheet() { $('inviteSheet').hidden = true; dim.hidden = true; }
$('closeInvite').addEventListener('click', closeInviteSheet);
dim.addEventListener('click', closeInviteSheet);
$$('#invRelOpts .opt').forEach(o => o.addEventListener('click', () => {
  inviteRel = o.dataset.v;
  $$('#invRelOpts .opt').forEach(x => x.setAttribute('aria-pressed', String(x === o)));
}));
function makeInviteUrl() {
  const token = encodeInvite({ ...toCalcInput(result.input), name: result.input.name, mbti: result.input.mbti }, inviteRel);
  return inviteUrl(token);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const box = $('inviteLink'); box.hidden = false; box.value = text; box.select();
    try { return document.execCommand('copy'); } catch { return false; }
  }
}
$('copyInvite').addEventListener('click', async () => {
  const url = makeInviteUrl();
  toast(await copyText(url) ? '링크를 복사했어요. 카톡이나 메시지에 붙여 넣어 보내세요.' : '아래 링크를 길게 눌러 복사해 주세요.');
});
$('sendInvite').addEventListener('click', async () => {
  const url = makeInviteUrl();
  const who = result.input.name ? `${result.input.name}님이` : '친구가';
  const text = `${who} 궁합을 보자고 했어요. 내 생일만 넣으면 둘의 궁합이 나와요.`;
  if (navigator.share) {
    try { await navigator.share({ title: '얼굴팔자 궁합', text, url }); closeInviteSheet(); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  toast(await copyText(`${text}\n${url}`) ? '링크를 복사했어요. 카톡이나 메시지에 붙여 넣어 보내세요.' : '아래 링크를 길게 눌러 복사해 주세요.');
});
document.addEventListener('click', e => { if (e.target.closest('[data-send-invite]')) openInviteSheet(); });

// ---------- 링크를 받은 사람 ----------
let invite = null;
function setupInvite(data) {
  try {
    const chart = computePillars({ ...data, gender: data.gender });
    const saju = analyzeSaju(chart);
    const yr = new Date().getFullYear();
    invite = { ...data, saju, years: [analyzeYear(saju, yearPillar(yr)), analyzeYear(saju, yearPillar(yr + 1))] };
  } catch { invite = null; return false; }
  const el = STEMS[invite.saju.dayStem].el;
  $('invGlyph').textContent = invite.saju.dayStem;
  $('invGlyph').style.setProperty('--e', `var(--${el})`);
  $('invName').textContent = invite.name || '친구';
  $('invRel').textContent = { lover: '연인 궁합', friend: '친구 궁합', work: '동료 궁합' }[invite.rel];
  // 궁합 입력 화면을 "내 정보" 기준으로 바꿈
  gh.rel = invite.rel;
  $$('#ghRelOpts .opt').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === gh.rel)));
  $('ghTitle').innerHTML = `${esc(invite.name || '친구')}님과의 궁합,<br>내 정보부터 알려 주세요`;
  $('ghSub').textContent = '내 생일은 이 기기 안에서만 계산하고, 상대에게 보내지 않아요.';
  $('ghNameLabel').textContent = '내 이름';
  $('ghGenderLabel').textContent = '내 성별';
  return true;
}
function leaveInvite() {
  invite = null;
  history.replaceState(history.state, '', location.pathname + location.search);
  $('ghTitle').innerHTML = '누구와<br>궁합을 볼까요?';
  $('ghSub').textContent = '상대의 생일도 이 기기 안에서만 계산하고 저장하지 않아요.';
  $('ghNameLabel').textContent = '상대 이름';
  $('ghGenderLabel').textContent = '상대 성별';
}
$('invStart').addEventListener('click', () => show('gh1'));
$('invSkip').addEventListener('click', () => { leaveInvite(); show('topic'); });
// 궁합 본 뒤 "나도 내 팔자 보기": 방금 넣은 정보를 이어받아 시작
$('ghDeck').addEventListener('click', e => {
  if (!e.target.closest('[data-start-own]')) return;
  Object.assign(input, {
    name: gh.name, gender: gh.gender, calendar: gh.calendar, leap: gh.leap, year: gh.year, month: gh.month, day: gh.day,
    timeMode: gh.hour === '' ? 'unknown' : 'exact', time: gh.hour === '' ? '' : `${String(gh.hour).padStart(2, '0')}:00`,
    mbti: gh.mbti || null, mbtiFromQuiz: false, mbtiAxes: null, topic: null,
  });
  restoreForm();
  $$('[data-screen="topic"] [data-next]').forEach(b => { b.disabled = true; });
  leaveInvite();
  show('topic');
});

// ---------- 시작 ----------
const saved = loadSaved();
if (saved) { Object.assign(input, saved); restoreForm(); }
syncPlace();
const rawHash = location.hash;
const invited = readInviteFromLocation();
if (invited && setupInvite(invited)) {
  history.replaceState({ screen: 'invite' }, '');
  show('invite', { push: false });
} else {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  history.replaceState({ screen: 'intro' }, '');
  show('intro', { push: false });
  if (/^#g1\./.test(rawHash)) toast('궁합 링크가 잘못됐거나 일부가 잘렸어요. 링크 전체를 다시 받아 주세요.');
}
