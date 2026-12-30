// 기존 건물 대수선·용도변경 검토 — 층별 변경 전·후, 주차, 행위 가능 여부, 주요 법령, 사전 확인, 공사비·일정 요약
(function (g) {
'use strict';
const h = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (v, d = 1) => (+v || 0).toLocaleString('ko-KR', { maximumFractionDigits: d });
const L = (law, art, what) => ({ law, art, what });
const link = l => 'https://www.law.go.kr/lsSc.do?menuId=1&query=' + encodeURIComponent(l.law);

// 행위별 공통 법령
const ACT_LAWS = {
  용도변경: [L('건축법', '제19조', '용도변경 허가·신고·기재변경, 사용승인(⑤)·설계(⑥)·준용 조항(⑦)'), L('건축법 시행령', '제14조', '시설군·용도변경 신청 절차'), L('주차장법 시행령', '제6조④', '용도변경 시 부설주차장 추가 확보·면제'), L('부산광역시 주차장 설치 및 관리 조례', '별표7', '용도별 설치기준'), L('국토의 계획 및 이용에 관한 법률 시행령', '제71조 별표', '용도지역 건축제한'), L('부산광역시 도시계획 조례', '제30조 별표', '용도지역 건축제한')],
  대수선: [L('건축법', '제11조·제14조', '대수선 허가·신고'), L('건축법 시행령', '제3조의2', '대수선 범위'), L('건축법', '제48조', '구조내력·구조안전 확인'), L('건축법', '제25조', '공사감리'), L('석면안전관리법', '', '해체·제거 전 석면조사')],
  공통: [L('소방시설 설치 및 관리에 관한 법률', '', '용도변경 부분 소방시설 기준'), L('다중이용업소의 안전관리에 관한 특별법', '', '다중이용업 안전시설'), L('장애인·노인·임산부 등의 편의증진 보장에 관한 법률 시행령', '별표2', '편의시설 설치 대상'), L('건축물의 피난·방화구조 등의 기준에 관한 규칙', '', '직통계단·방화구획·내부마감'), L('하수도법', '', '오수 발생량 증가 시 정화조·원인자부담금')]
};
// 인터넷 사례·질의에서 용도변경·대수선이 막히는 지점
const CHECKS = [
  ['vio', '건축물대장 위반건축물 표기 없음', '표기가 있으면 시정(원상복구·양성화) 전까지 용도변경이 사실상 막힘'],
  ['real', '대장 면적·용도와 실제 사용 일치 (무단 증축·칸막이·용도 없음)', '불일치분은 위반으로 잡혀 이행강제금·시정명령 대상'],
  ['septic', '정화조(개인하수처리시설) 용량 / 하수처리구역 여부', '음식점·숙박은 오수량이 크게 늘어 정화조 증설·원인자부담금 발생'],
  ['fire', '변경 용도 소방시설 (스프링클러·감지기·피난기구)', '숙박·다중이용업은 강화 기준 — 공사비·일정에 큰 영향'],
  ['bf', '장애인 편의시설 (주출입구 접근로·경사로·화장실·승강기)', '용도변경 부분에 현행 기준 적용'],
  ['struct', '구조 안전·하중 (내진 미적용 노후 건물, 하중 증가 용도)', '구조안전 확인·보강 필요 시 대수선 범위 커짐'],
  ['asb', '석면 조사 (해체·철거 전)', '노후 건물은 철거 전 석면조사·해체 신고'],
  ['stair', '피난 계단·방화구획 (변경 용도 기준)', '숙박·학원 등은 직통계단 2개소 조건 확인'],
  ['biz', '영업 인허가 요건 (식품위생·공중위생·관광진흥법 등)', '건축 용도와 별도로 업종 등록 요건 충족 필요'],
  ['old', '노후도 — 옥상 방수·외벽·배관·전기 인입 용량', '경매 건물은 하자 담보책임이 없어 수리비를 미리 반영']
];

function rows(p, D) {
  const b = p.bld, U = D.uses, B = D.bldreg, LAW = g.DLS_LAW;
  return b.floors.map((f, i) => {
    const from = U && U.fromRegister(f), to = U && U.byId((p.chg || {})[i]);
    const j = to && LAW ? U.judge(LAW, p.zone, to) : null;
    const pr = to && B ? B.procedure(f.law, to.no === '23의2' ? '교정 및 군사 시설' : to.cat) : { t: '변경 없음', c: '' };
    return { f, i, from, to, j, pr };
  });
}
function verdict(p, R, alt) {
  const ch = R.filter(r => r.to), bad = ch.filter(r => r.j && r.j.st === 'n'), cond = ch.filter(r => r.j && r.j.st === 'c');
  const k = p.kinds || [], items = [];
  if (k.includes('용도변경') || k.includes('리모델링')) {
    if (!ch.length) items.push(['chk', '용도변경', '변경할 용도를 층별로 고르면 판정합니다']);
    else if (bad.length) items.push(['no', '용도변경', `불가 — ${bad.map(r => `${r.f.name} ${r.to.name}`).join(', ')}: ${p.zone}에서 건축할 수 없는 용도 (${bad[0].j.why})`]);
    else if (cond.length) items.push(['chk', '용도변경', `조건부 가능 — ${cond.map(r => `${r.f.name} ${r.to.name}: ${r.j.why}`).join(' / ')}`]);
    else items.push(['ok', '용도변경', `가능 — ${[...new Set(ch.map(r => r.pr.t.split(' (')[0]))].join(' · ')} 대상`]);
  }
  if (k.includes('대수선') || k.includes('리모델링')) {
    const tot = alt.gfa, fl = alt.floors.length;
    items.push(['ok', '대수선', `가능 — ${tot < 200 && fl < 3 ? '대수선 신고' : '대수선 허가'} 대상 (연면적 ${num(tot)}㎡, 지상 ${fl}층). 구조 변경 시 구조안전 확인`]);
  }
  const t = p.bld.title[0] || {};
  const ov = D_over(p, t); if (ov) items.push(['chk', '기존 부적합', ov]);
  return items;
}
function D_over(p, t) {
  const z = g.DLS.zoneLimit ? g.DLS.zoneLimit(p.zone, p.area) : null; if (!z) return ''; const Z = { bcr: +p.bcr || z[0], far: +p.far || z[1] };
  const o = [];
  if (Z.bcr && +t.bcr > Z.bcr + 0.01) o.push(`건폐율 ${t.bcr}% (현행 ${Z.bcr}%)`);
  if (Z.far && +t.vl > Z.far + 0.01) o.push(`용적률 ${t.vl}% (현행 ${Z.far}%)`);
  return o.length ? `${o.join(', ')} 초과 — 사용승인 당시 적법한 기존 건축물로 용도변경은 가능하나, 증축 등 규모를 늘리는 행위는 제한` : '';
}

function page(p, c, D) {
  const b = p.bld;
  if (!b || !b.title.length) return `<div class="card"><h3>변경 검토</h3><p class="sample">대지정보에서 건축물대장을 먼저 불러와 주세요.</p></div>`;
  const R = rows(p, D), alt = c.alt, t = b.title[0], pc = alt.parkChg, w = D.exWork(p);
  const tag = (k, s) => `<span class="chip ${k}">${s}</span>`;
  const V = verdict(p, R, alt);
  const lawReady = !!g.DLS_LAW;
  // 1. 판정
  let html = `<div class="card"><div class="ttl"><h3>건축행위 가능 여부</h3>${tag(V.some(v => v[0] === 'no') ? 'no' : V.some(v => v[0] === 'chk') ? 'chk' : 'ok', V.some(v => v[0] === 'no') ? '불가 항목 있음' : V.some(v => v[0] === 'chk') ? '조건·확인 필요' : '가능')}</div>
    ${lawReady ? '' : '<p class="note w">법령 원문을 불러오는 중입니다. 잠시 후 다시 그려집니다.</p>'}
    <table class="kbt"><tbody>${V.map(v => `<tr><td style="width:90px"><b>${v[1]}</b></td><td>${tag(v[0], D.JUDGE[v[0]])} ${h(v[2])}</td></tr>`).join('')}</tbody></table></div>`;
  // 2. 층별 변경 전·후
  const sum = key => { const m = {}; R.forEach(r => { const u = key === 'to' ? (r.to || r.from) : r.from, n = u ? u.cat : r.f.use; m[n] = (m[n] || 0) + r.f.area; }); return m; };
  const s0 = sum('from'), s1 = sum('to'), cats = [...new Set(Object.keys(s0).concat(Object.keys(s1)))];
  html += `<div class="card" style="margin-top:14px"><div class="ttl"><h3>층별 용도·면적 — 변경 전 → 변경 후</h3>${g.DLS.rst ? g.DLS.rst('chg', '층별 변경 용도') : ''}<span class="chip">건축물대장 ${h(b.date)}</span></div>
    <div class="scroll"><table class="stack"><thead><tr><th>층</th><th>면적(㎡)</th><th>변경 전 (대장)</th><th>변경 후</th><th>절차</th><th>용도지역 건축제한</th></tr></thead><tbody>
    ${R.map(r => `<tr><td data-l="층">${h(r.f.name)}</td><td data-l="면적">${num(r.f.area, 2)}</td><td data-l="변경 전"${r.from ? ` data-tip="${h(D.uses.defOf(r.from))}"` : ''}>${h(r.f.use)}${r.f.etc ? `<br><small style="color:var(--sub)">${h(r.f.etc)}</small>` : ''}</td>
      <td data-l="변경 후">${D.uses.select(`data-bz="${r.i}"`, (p.chg || {})[r.i] || '', '변경 없음')}</td>
      <td data-l="절차">${r.to ? h(r.pr.t) : '-'}</td><td data-l="건축제한">${r.j ? tag(r.j.st === 'y' ? 'ok' : r.j.st === 'n' ? 'no' : 'chk', r.j.st === 'y' ? '가능' : r.j.st === 'n' ? '불가' : '조건부') + ` <small>${h(r.j.why)}</small>` : '-'}</td></tr>`).join('')}
    </tbody></table></div>
    <table class="kbt" style="margin-top:10px"><thead><tr><th>용도</th><th>변경 전(㎡)</th><th>변경 후(㎡)</th><th>증감</th></tr></thead><tbody>
    ${cats.map(k => { const a = s0[k] || 0, z = s1[k] || 0; return `<tr><td>${h(k)}</td><td>${num(a, 2)}</td><td>${num(z, 2)}</td><td>${z - a ? (z > a ? '+' : '') + num(z - a, 2) : '-'}</td></tr>`; }).join('')}
    <tr><td><b>합계</b></td><td><b>${num(b.floors.reduce((x, f) => x + f.area, 0), 2)}</b></td><td><b>${num(b.floors.reduce((x, f) => x + f.area, 0), 2)}</b></td><td>바뀌는 면적 ${num(w.area, 2)}</td></tr></tbody></table>
    <p class="sample" style="margin:8px 0 0">바뀌는 바닥면적 합계 ${num(w.area, 2)}㎡ — ${w.area >= 100 ? '허가·신고 대상이면 사용승인 대상 (건축법 제19조⑤' + (w.area < 500 && !w.major ? ', 500㎡ 미만이고 대수선 공사가 없으면 제외)' : ')') : '100㎡ 미만: 사용승인 준용 없음 (제19조⑤)'}${w.area >= 500 ? ' · 허가 대상 500㎡ 이상은 건축사 설계 (제19조⑥)' : ''}.</p></div>`;
  // 3. 주차
  html += `<div class="card" style="margin-top:14px"><div class="ttl"><h3>주차</h3>${pc ? tag(pc.exempt || !pc.add ? 'ok' : 'chk', pc.exempt ? '추가 확보 면제' : pc.add ? `${pc.add}대 추가` : '추가 없음') : ''}</div>
    <table class="kbt"><tbody>
      <tr><td>현재 설치 대수 (대장)</td><td>${t.park != null ? t.park + '대' : '-'}</td></tr>
      <tr><td>변경 전 용도 법정 대수 (현행 조례)</td><td>${pc ? pc.before + '대' : alt.parking.need + '대'}</td></tr>
      <tr><td>변경 후 용도 법정 대수</td><td>${pc ? pc.after + '대' : '-'}</td></tr>
      <tr><td>추가 확보</td><td>${pc ? (pc.exempt ? `면제 — 사용승인 ${pc.yrs}년 경과 · 연면적 ${num(t.tot)}㎡ (1천㎡ 미만) · 주차장법 시행령 제6조④1호 (공연장·집회장·관람장·위락·다세대·다가구로 바꾸면 면제 안 됨)` : `${pc.add}대 (변경 후 − 변경 전, 시행령 제6조④)`) : '용도를 바꾸지 않으면 해당 없음'}</td></tr>
    </tbody></table>
    <p class="sample" style="margin:8px 0 0">법정 대수는 용도변경 시점의 부산시 주차장 조례 별표7로 계산합니다 (지을 당시 기준이 아님). 현재 설치 대수가 변경 전 법정 대수보다 적어도, 면제 요건에 맞으면 추가 확보 의무는 없습니다.</p></div>`;
  // 4. 주요 법령
  const k = p.kinds || [], laws = [];
  const push = l => { if (!laws.some(x => x.law === l.law && x.art === l.art)) laws.push(l); };
  if (k.includes('용도변경') || k.includes('리모델링')) ACT_LAWS.용도변경.forEach(push);
  if (k.includes('대수선') || k.includes('리모델링')) ACT_LAWS.대수선.forEach(push);
  R.filter(r => r.to).forEach(r => D.uses.lawsOf(r.to).forEach(push));
  ACT_LAWS.공통.forEach(push);
  html += `<div class="card" style="margin-top:14px"><div class="ttl"><h3>주요 검토 법령</h3><span class="chip">${laws.length}건</span></div>
    <table class="kbt"><tbody>${laws.map(l => `<tr><td style="white-space:nowrap"><a href="${link(l)}" target="_blank" rel="noopener" style="color:inherit">${h(l.law)}</a></td><td style="white-space:nowrap">${h(l.art)}</td><td>${h(l.what)}</td></tr>`).join('')}</tbody></table></div>`;
  // 5. 사전 확인
  const ck = p.exChk || {};
  html += `<div class="card" style="margin-top:14px"><div class="ttl"><h3>현장·서류 사전 확인</h3>${g.DLS.rst ? g.DLS.rst('exChk', '사전 확인 체크') : ''}<span class="chip">${CHECKS.filter(x => ck[x[0]]).length}/${CHECKS.length}</span></div>
    <p class="sample" style="margin:0 0 8px">용도변경이 구청에서 막히는 사례는 대부분 위반건축물, 주차, 정화조, 소방, 편의시설에서 나옵니다. 확인한 항목을 눌러 표시하세요.</p>
    ${CHECKS.map(([id, a, why]) => `<button class="chip${ck[id] ? ' on' : ''}" data-exck="${id}" style="display:flex;width:100%;text-align:left;margin:0 0 6px;padding:8px 10px;gap:8px;align-items:flex-start"><span>${ck[id] ? '✓' : '○'}</span><span><b>${h(a)}</b><br><small>${h(why)}</small></span></button>`).join('')}
    <p class="sample" style="margin:6px 0 0">건축물: 사용승인 ${h(t.apr || '-')} · 구조 ${h(t.str || '-')} · 내진설계 ${h(t.quake || '미상')} · 승강기 ${t.elv || 0}대</p></div>`;
  // 6. 공사비·일정 요약
  html += `<div class="card" style="margin-top:14px"><div class="ttl"><h3>예상 공사비·일정</h3><a class="btn g" href="#p-${p.id}-cost">자세히</a></div>
    <table class="kbt"><tbody>${c.cost.items.filter(x => x[2]).map(x => `<tr><td>${h(x[0])}</td><td style="text-align:right">${num(x[2], 0)}만원</td><td><small>${h(x[1])}</small></td></tr>`).join('')}
    <tr><td><b>합계</b></td><td style="text-align:right"><b>${num(c.cost.total, 0)}만원</b></td><td></td></tr></tbody></table>
    <p class="sample" style="margin:8px 0 0">일정 약 ${c.sch.total}개월 — ${c.sch.rows.map(r => `${r.label} ${r.len}`).join(' · ')}개월. 단가는 설정의 임시값입니다.</p></div>`;
  return html;
}
// 보고서(인쇄)용: 판정·층별 전후·주차·법령
function report(p, c, D) {
  const b = p.bld; if (!b || !b.title.length) return '';
  const R = rows(p, D), V = verdict(p, R, c.alt), pc = c.alt.parkChg, t = b.title[0];
  const k = p.kinds || [], laws = [];
  const push = l => { if (!laws.some(x => x.law === l.law && x.art === l.art)) laws.push(l); };
  if (k.includes('용도변경') || k.includes('리모델링')) ACT_LAWS.용도변경.forEach(push);
  if (k.includes('대수선') || k.includes('리모델링')) ACT_LAWS.대수선.forEach(push);
  R.filter(r => r.to).forEach(r => D.uses.lawsOf(r.to).forEach(push));
  return `<table class="pt">${V.map(v => `<tr><th>${h(v[1])}</th><td>${h(v[2])}</td><td class="j ${v[0]}">${D.JUDGE[v[0]]}</td></tr>`).join('')}</table>
    <table class="pt mt"><tr><th>층</th><th>면적(㎡)</th><th>변경 전</th><th>변경 후</th><th>절차</th><th>건축제한</th></tr>${R.map(r => `<tr><td>${h(r.f.name)}</td><td class="n">${num(r.f.area, 2)}</td><td>${h(r.f.use)}</td><td>${r.to ? h(r.to.name) : '-'}</td><td>${r.to ? h(r.pr.t.split(' (')[0]) : '-'}</td><td>${r.j ? (r.j.st === 'y' ? '가능' : r.j.st === 'n' ? '불가' : '조건부') : '-'}</td></tr>`).join('')}</table>
    <table class="pt mt"><tr><th>주차</th><td>현재 ${t.park != null ? t.park + '대' : '-'} · 변경 전 법정 ${pc ? pc.before : c.alt.parking.need}대 · 변경 후 ${pc ? pc.after + '대' : '-'} → ${pc ? (pc.exempt ? '추가 확보 면제 (주차장법 시행령 제6조④1호)' : pc.add ? pc.add + '대 추가 확보' : '추가 없음') : '해당 없음'}</td></tr>
    <tr><th>주요 법령</th><td>${laws.map(l => `${h(l.law)}${l.art ? ' ' + h(l.art) : ''}`).join(' · ')}</td></tr></table>`;
}
function init(ctx) {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-exck]'); if (!b) return;
    const p = ctx.current(); if (!p) return;
    p.exChk = Object.assign({}, p.exChk, { [b.dataset.exck]: !(p.exChk || {})[b.dataset.exck] });
    ctx.save(); ctx.route();
  });
}
g.DLS = Object.assign(g.DLS || {}, { change: { page, report, init, rows, verdict, CHECKS, ACT_LAWS } });
})(typeof window !== 'undefined' ? window : globalThis);
