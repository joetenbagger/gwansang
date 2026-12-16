// view-saju.js — 사주 풀이 화면
import { EL, ELEMENTS, STEMS, BRANCHES, PILLAR_MEANING, GROUPS } from './saju/data.js?v=20';
import { STRENGTH_CUTS } from './saju/analyze.js?v=20';
import { esc, pct } from './util.js?v=20';
import { caution } from './view-face.js?v=20';
import { ILJU } from './content/ilju.js?v=20';
import { gyeokOf, unseongOf } from './content/gyeok.js?v=20';
import { buildReading } from './saju/reading.js?v=20';
import { readingBody } from './view-reading.js?v=20';
import { buildLifeFlow } from './saju/life-flow.js?v=20';
import { lifeFlowBody } from './view-flow.js?v=20';

const COLS = [['hour', '시주', '時'], ['day', '일주', '日'], ['month', '월주', '月'], ['year', '년주', '年']];
const TONE = { good: ['순풍', 'good'], neutral: ['보통', 'neutral'], caution: ['주의', 'bad'] };
const elTag = el => `<span class="elchip" data-el="${el}">${EL[el].ko} ${EL[el].hanja}</span>`;

function chartTable(saju, chart) {
  const cell = (kind, part) => {
    const c = saju.cells[kind];
    if (!c) return `<td class="empty">${part === 'stem' || part === 'branch' ? '<span class="unknown">?</span>' : ''}</td>`;
    if (part === 'stemGod') return `<td class="god">${esc(c.stem.god)}</td>`;
    if (part === 'branchGod') return `<td class="god">${esc(c.branch.god)}</td>`;
    if (part === 'hidden') return `<td class="hidden">${c.branch.hidden.map(h => `<span data-el="${h.el}">${h.char}</span>`).join('')}</td>`;
    const x = c[part];
    return `<td class="glyph${kind === 'day' && part === 'stem' ? ' me' : ''}" data-el="${x.el}">
        <span class="hz">${x.char}</span><span class="kr">${x.ko}${part === 'branch' ? ' · ' + x.animal : ''}</span></td>`;
  };
  const row = (part, label) => `<tr><th scope="row">${label}</th>${COLS.map(([k]) => cell(k, part)).join('')}</tr>`;
  return `<div class="tablewrap"><table class="pillars">
    <thead><tr><th></th>${COLS.map(([k, n, h]) => `<th scope="col">${n}<small>${h}柱</small></th>`).join('')}</tr></thead>
    <tbody>
      ${row('stemGod', '십신')}${row('stem', '천간')}${row('branch', '지지')}${row('branchGod', '십신')}${row('hidden', '지장간')}
    </tbody></table></div>
    <p class="fine">${chart.timeKnown ? '' : '태어난 시각을 몰라 시주는 비워 두었어요. 시주가 없으면 말년·자녀운과 일부 판단의 정확도가 떨어져요. '}
      일간(나)은 일주의 천간 <b>${saju.dayStem}(${STEMS[saju.dayStem].ko})</b>${'을병정경신'.includes(STEMS[saju.dayStem].ko) ? '이에요' : '예요'}.
      ${COLS.filter(([k]) => saju.cells[k]).map(([k, n]) => `${n}: ${PILLAR_MEANING[k]}`).join(' · ')}</p>`;
}

function elementBars(saju) {
  const max = Math.max(...ELEMENTS.map(e => saju.powerPct[e]));
  return `<div class="ohaeng">${ELEMENTS.map(e => {
    const ex = saju.excess.some(x => x.el === e), lk = saju.lack.some(x => x.el === e);
    return `<div class="oh" data-el="${e}">
      <span class="nm">${EL[e].ko} ${EL[e].hanja}</span>
      <span class="bar"><b style="width:${(saju.powerPct[e] / max) * 100}%"></b></span>
      <span class="num">${saju.count[e]}자 · ${pct(saju.powerPct[e])}</span>
      <span class="flag">${ex ? '많음' : lk ? (saju.count[e] === 0 ? '없음' : '부족') : ''}</span>
    </div>`;
  }).join('')}</div>
  <p class="fine">글자 수는 여덟 글자에 드러난 개수, %는 지장간(지지 속 숨은 기운)과 태어난 달의 힘(월령)을 반영한 세력이에요.</p>`;
}

function strengthMeter(saju) {
  const lo = 0.1, hi = 0.8;
  const p = v => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
  return `<div class="meter">
    <div class="track">
      <span class="zone" style="left:0;width:${p(STRENGTH_CUTS.weak)}%"></span>
      <span class="zone mid" style="left:${p(STRENGTH_CUTS.weak)}%;width:${p(STRENGTH_CUTS.strong) - p(STRENGTH_CUTS.weak)}%"></span>
      <span class="zone" style="left:${p(STRENGTH_CUTS.strong)}%;right:0"></span>
      <span class="dot" style="left:${p(saju.strength.ratio)}%"></span>
    </div>
    <div class="labels"><span>신약</span><span>중화</span><span>신강</span></div>
  </div>`;
}

function daYunStrip(saju, chart) {
  const flow = buildLifeFlow(saju, chart);
  const items = flow.periods.map(d => {
    const current = d === flow.current;
    return '<li class="dy' + (current ? ' now' : '') + '" data-tone="' + d.tone + '">' +
      '<span class="age">' + d.startYear + '년</span>' +
      '<span class="gz"><b data-el="' + STEMS[d.stem].el + '">' + d.stem + '</b><b data-el="' + BRANCHES[d.branch].el + '">' + d.branch + '</b></span>' +
      '<span class="kr">' + STEMS[d.stem].ko + BRANCHES[d.branch].ko + '</span>' +
      '<span class="god">' + d.god + '</span><span class="pill ' + TONE[d.tone][1] + '">' + TONE[d.tone][0] + '</span>' +
      (current ? '<span class="nowtag">지금</span>' : '') + '</li>';
  }).join('');
  return '<div class="life-focus">' + lifeFlowBody(flow, { history: false }) + '</div>' +
    '<details class="life-history"><summary>전체 대운표 보기</summary>' +
    '<div class="strip"><ol>' + items + '</ol></div>' +
    '<p class="fine">표의 숫자는 나이가 아니라 각 대운이 시작되는 연도예요. 대운은 ' +
    chart.daYunStart.years + '년 ' + chart.daYunStart.months + '개월 무렵 시작해 10년마다 바뀌며, ' +
    (chart.daYunStart.forward ? '순행' : '역행') + '해요.</p></details>';
}

export function renderSaju(saju, chart, years) {
  const dm = saju.dayMaster;
  const y = saju.yongsin;
  const corr = chart.correction;
  const reading = buildReading(saju);
  return `
  <section class="block">
    <h3>사주 원국 <small>四柱 原局</small></h3>
    ${chartTable(saju, chart)}
    <p class="fine">양력 ${chart.solarDate.year}.${chart.solarDate.month}.${chart.solarDate.day} · 음력 ${chart.lunar.year}.${chart.lunar.month}.${chart.lunar.day}${chart.lunar.leap ? '(윤달)' : ''}
      ${chart.timeKnown ? ` · ${esc(corr.place)} 기준 태양시 ${corr.solarTime.slice(11)} (시계보다 ${Math.abs(corr.diffMin)}분 ${corr.diffMin < 0 ? '늦게' : '빠르게'} 계산)${corr.dst ? ' · 서머타임 1시간 반영' : ''}` : ''}</p>
  </section>

  ${[reading.pattern, reading.outside, reading.inside, reading.future, ...reading.links.slice(0, 2)].map(r => `<section class="block"><h3>${esc(r.title)}</h3>${readingBody(r)}</section>`).join('')}

  <section class="block">
    <h3>나를 나타내는 글자 <small>日干</small></h3>
    <div class="dm" data-el="${dm.el}">
      <span class="hz">${dm.char}</span>
      <div><b>${esc(dm.image)} · ${STEMS[dm.char].ko}${EL[dm.el].ko}(${dm.char}${EL[dm.el].hanja})</b>
        <p>${esc(dm.text)}</p>${caution(dm.caution)}</div>
    </div>
  </section>

  ${(() => { const dc = saju.cells.day; const k = dc.stem.char + dc.branch.char; const il = ILJU[k]; const gy = gyeokOf(saju); const un = unseongOf(dc.stem.char, dc.branch.char);
    return `<section class="block">
    <h3>${STEMS[k[0]].ko}${BRANCHES[k[1]].ko}일주 <small>${k}日柱</small></h3>
    <p><b>${esc(il.img)}</b>. ${esc(il.core)}</p>
    <p><b>연애</b> · ${esc(il.love)}</p><p><b>재물</b> · ${esc(il.money)}</p><p><b>일</b> · ${esc(il.work)}</p>
    ${caution(il.caution)}
  </section>
  <section class="block">
    <h3>격국 <small>${gy.hanja}</small></h3>
    <p><b>${esc(gy.name)} · ${esc(gy.img)}</b>. ${esc(gy.core)}</p>
    <p><b>강점</b> · ${esc(gy.strong)}</p><p><b>잘 맞는 자리</b> · ${esc(gy.career)}</p>
    ${caution(gy.caution)}
    <p class="fine">태어난 달(월지)의 본기 십신으로 정한 간이 격국이에요.</p>
  </section>
  <section class="block">
    <h3>12운성 <small>十二運星</small></h3>
    <p><b>${un.name}(${un.hanja}) · ${esc(un.img)}</b>. ${esc(un.text)}</p>
    ${caution(un.caution)}
    <p class="fine">일간이 일지(태어난 날의 지지)에서 어떤 상태인지 보는 기준이에요.</p>
  </section>`; })()}

  <section class="block">
    <h3>오행 분포 <small>五行</small></h3>
    ${elementBars(saju)}
    ${saju.excess.map(x => caution(x.text)).join('')}
    ${saju.lack.map(x => caution(x.text)).join('')}
  </section>

  <section class="block">
    <h3>일간의 힘 <small>身強·身弱</small></h3>
    ${strengthMeter(saju)}
    <p><b>${esc(saju.strength.tag)}</b>. ${esc(saju.strength.text)} ${saju.strength.monthSupports ? '태어난 달이 일간을 도와요(득령).' : '태어난 달이 일간을 돕지 않아요(실령).'}</p>
    ${caution(saju.strength.caution)}
  </section>

  <section class="block">
    <h3>필요한 기운 <small>用神</small></h3>
    <div class="yong">
      <div><span class="lbl">용신</span>${elTag(y.el)}<span class="sub">${GROUPS[y.group].name}</span></div>
      <div><span class="lbl">희신</span>${elTag(y.heeEl)}<span class="sub">용신을 돕는 기운</span></div>
      <div><span class="lbl">기신</span>${elTag(y.giEl)}<span class="sub">피하면 좋은 기운</span></div>
    </div>
    <p>${esc(y.reason)}</p>
    <p class="fine">억부법(강하면 덜고 약하면 돕는 방식)으로 고른 간이 용신이에요. 계절의 온도(조후)까지 따지면 달라질 수 있어요.</p>
  </section>

  <section class="block">
    <h3>십신 구성 <small>十神</small></h3>
    <div class="gods">${saju.groups.map(g => `
      <div class="godrow" data-level="${g.level}">
        <div class="godhead"><b>${g.name}</b><small>${g.hanja}</small>${elTag(g.el)}
          <span class="lvl">${{ high: '강함', mid: '보통', low: '약함', none: '없음' }[g.level]}</span></div>
        <span class="bar"><b style="width:${Math.min(100, g.share * 250)}%"></b></span>
        <p class="role">${esc(g.role)}: ${esc(g.about)}</p>
        ${g.text ? `<p>${esc(g.text)}</p>${caution(g.caution)}` : ''}
      </div>`).join('')}
    </div>
  </section>

  ${saju.shinsal.length ? `<section class="block">
    <h3>신살 <small>神殺</small></h3>
    <div class="sals">${saju.shinsal.map(s => `<div class="sal"><b>${s.name}</b><small>${s.hanja}</small><p>${esc(s.text)}</p>${caution(s.caution)}</div>`).join('')}</div>
  </section>` : ''}

  ${saju.relations.length ? `<section class="block">
    <h3>합과 충 <small>合·沖</small></h3>
    ${saju.relations.map(r => `<div class="rel"><span class="pill ${r.type === 'clash' ? 'bad' : 'good'}">${esc(r.label)}</span><p>${esc(r.text)}</p></div>`).join('')}
  </section>` : ''}

  <section class="block">
    <h3>대운 <small>大運</small></h3>
    ${daYunStrip(saju, chart)}
  </section>

  <section class="block">
    <h3>세운 <small>歲運</small></h3>
    <div class="years">${years.map(yr => `<div class="yearcard" data-tone="${yr.tone}">
      <div class="yhead"><b>${yr.year}년 ${yr.stemKo}${yr.branchKo}년</b><span class="pill ${TONE[yr.tone][1]}">${TONE[yr.tone][0]}</span></div>
      <p>${esc(yr.text)}</p>${caution(yr.caution)}${yr.decade ? `<p>${esc(yr.decade)}</p>` : ''}${yr.action ? `<p>${esc(yr.action)}</p>` : ''}${yr.evidence ? `<p class="reading-basis">읽은 자리 · ${esc(yr.evidence)}</p>` : ''}</div>`).join('')}</div>
  </section>`;
}
