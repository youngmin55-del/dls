// 건축구분 + 기존 건축물대장(국토교통부 건축HUB 건축물대장정보) + 용도변경 시설군 검토
// 자료: 공공데이터포털 BldRgstHubService (표제부·총괄표제부·층별개요). 인증키는 설정 또는 local/keys.js
(function (g) {
'use strict';
const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n1 = v => Math.round((+v || 0) * 100) / 100;
const fmt = v => (+v || 0).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
const day = s => (s && /^\d{8}$/.test(String(s).trim()) ? `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6, 8)}` : '');

const KINDS = ['신축', '증축', '개축', '재축', '이전', '대수선', '용도변경', '리모델링'];
const existing = p => (p.kinds || []).some(k => k !== '신축');
// 변경 후 용도: 세부 용도 id(새 방식) 또는 분류 이름(예전 저장값) → 별표1 분류 이름
const toCat = (p, i) => { const v = (p.chg || {})[i]; if (!v) return ''; const u = g.DLS.uses && g.DLS.uses.byId(v); return u ? (u.no === '23의2' ? '교정 및 군사 시설' : u.cat) : v; };

// 건축법 시행령 별표1 용도 (대장 용도코드 앞 두 자리 순서)
const USE = ['', '단독주택', '공동주택', '제1종 근린생활시설', '제2종 근린생활시설', '문화 및 집회시설', '종교시설', '판매시설', '운수시설', '의료시설', '교육연구시설', '노유자시설', '수련시설', '운동시설', '업무시설', '숙박시설', '위락시설', '공장', '창고시설', '위험물 저장 및 처리 시설', '자동차 관련 시설', '동물 및 식물 관련 시설', '자원순환 관련 시설', '교정 및 군사 시설', '방송통신시설', '발전시설', '묘지 관련 시설', '관광 휴게시설', '장례시설', '야영장 시설'];
const MULTI = '다중생활시설(제2종 근생)';
const TARGETS = USE.slice(1).concat([MULTI]);
// 건축법 제19조 제4항 시설군 (번호가 작을수록 상위군)
const GROUPS = ['', '자동차 관련 시설군', '산업 등 시설군', '전기통신시설군', '문화집회시설군', '영업시설군', '교육 및 복지시설군', '근린생활시설군', '주거업무시설군', '그 밖의 시설군'];
const GROUP_OF = { 20: 1, 8: 2, 17: 2, 18: 2, 19: 2, 22: 2, 26: 2, 28: 2, 24: 3, 25: 3, 5: 4, 6: 4, 16: 4, 27: 4, 7: 5, 13: 5, 15: 5, 9: 6, 10: 6, 11: 6, 12: 6, 29: 6, 3: 7, 4: 7, 1: 8, 2: 8, 14: 8, 23: 8, 21: 9 };
const useNo = name => { const i = USE.indexOf(name); return i > 0 ? i : 0; };
const groupOf = name => (name === MULTI || /다중생활/.test(name || '') ? 5 : GROUP_OF[useNo(name)] || 0);
// 대장 한 줄 → 별표1 용도 이름
const useOfRow = r => {
  if (/다중생활/.test(`${r.mainPurpsCdNm} ${r.etcPurps}`)) return MULTI;
  const k = parseInt(String(r.mainPurpsCd || '').slice(0, 2), 10);
  if (USE[k]) return USE[k];
  const t = `${r.mainPurpsCdNm || ''} ${r.etcPurps || ''}`;
  return USE.find(u => u && t.replace(/\s/g, '').includes(u.replace(/\s/g, ''))) || '';
};
// 용도변경 절차 판단
function procedure(from, to) {
  if (!to || to === from) return { t: '변경 없음', c: '' };
  const a = groupOf(from), b = groupOf(to);
  if (!a || !b) return { t: '시설군 확인 필요', c: 'w' };
  if (b < a) return { t: `허가 (${GROUPS[a]} → 상위 ${GROUPS[b]})`, c: 'w' };
  if (b > a) return { t: `신고 (${GROUPS[a]} → 하위 ${GROUPS[b]})`, c: '' };
  return { t: `건축물대장 기재내용 변경 신청 (같은 ${GROUPS[a]})`, c: '' };
}

// ---------- 조회 ----------
const dataKey = settings => (settings && settings.dataGoKrKey) || (g.DLS_KEYS || {}).dataGoKr || '';
async function call(op, pnu, key) {
  const sg = pnu.slice(0, 5), bj = pnu.slice(5, 10), plat = pnu[10] === '2' ? '1' : '0', bun = pnu.slice(11, 15), ji = pnu.slice(15, 19);
  const items = [];
  for (let page = 1; page <= 5; page++) {
    const u = `https://apis.data.go.kr/1613000/BldRgstHubService/${op}?serviceKey=${encodeURIComponent(key)}&sigunguCd=${sg}&bjdongCd=${bj}&platGbCd=${plat}&bun=${bun}&ji=${ji}&numOfRows=100&pageNo=${page}&_type=json`;
    const r = await fetch(u).then(x => x.json());
    const body = r && r.response && r.response.body;
    if (!body) throw new Error((r && r.response && r.response.header && r.response.header.resultMsg) || '응답 오류');
    let it = body.items && body.items.item; it = it ? (Array.isArray(it) ? it : [it]) : [];
    items.push(...it);
    if (items.length >= +body.totalCount || !it.length) break;
  }
  return items;
}
async function fetchReg(p, settings) {
  const key = dataKey(settings);
  if (!key) throw new Error('공공데이터포털 인증키가 없습니다 (설정에서 입력)');
  const pnus = p.pnus && p.pnus.length ? p.pnus : p.pnu ? [p.pnu] : [];
  if (!pnus.length) throw new Error('먼저 브이월드 조회로 필지를 찾아 주세요');
  const recap = [], title = [], floors = [];
  for (const pnu of pnus) {
    const [a, b, c] = await Promise.all([call('getBrRecapTitleInfo', pnu, key), call('getBrTitleInfo', pnu, key), call('getBrFlrOulnInfo', pnu, key)]);
    recap.push(...a); title.push(...b); floors.push(...c);
  }
  const T = r => ({
    pk: r.mgmBldrgstPk, dong: (r.dongNm || '').trim(), main: r.mainAtchGbCdNm, kind: r.regstrKindCdNm, use: r.mainPurpsCdNm, etc: (r.etcPurps || '').trim(),
    str: r.strctCdNm, etcStr: (r.etcStrct || '').trim(), roof: (r.etcRoof || r.roofCdNm || '').trim(), arch: n1(r.archArea), tot: n1(r.totArea), far: n1(r.vlRatEstmTotArea),
    plat: n1(r.platArea), bcr: n1(r.bcRat), vl: n1(r.vlRat), up: +r.grndFlrCnt || 0, down: +r.ugrndFlrCnt || 0, ht: n1(r.heit),
    elv: (+r.rideUseElvtCnt || 0) + (+r.emgenUseElvtCnt || 0), hhld: +r.hhldCnt || 0, fmly: +r.fmlyCnt || 0, ho: +r.hoCnt || 0,
    park: (+r.indrMechUtcnt || 0) + (+r.oudrMechUtcnt || 0) + (+r.indrAutoUtcnt || 0) + (+r.oudrAutoUtcnt || 0),
    pms: day(r.pmsDay), apr: day(r.useAprDay), quake: r.rserthqkDsgnApplyYn === '1' ? '적용' : r.rserthqkDsgnApplyYn === '0' ? '미적용' : '', addr: (r.newPlatPlc || r.platPlc || '').trim()
  });
  const F = r => ({ code: r.mainPurpsCd, pk: r.mgmBldrgstPk, dong: (r.dongNm || '').trim(), gb: r.flrGbCdNm, no: +r.flrNo || 0, name: (r.flrNoNm || '').trim() || `${r.flrGbCdNm === '지하' ? '지' : ''}${r.flrNo}층`, str: r.strctCdNm, use: r.mainPurpsCdNm, etc: (r.etcPurps || '').trim(), area: n1(r.area), law: useOfRow(r), main: r.mainAtchGbCdNm });
  const fl = floors.map(F).sort((x, y) => (x.gb === y.gb ? (x.gb === '지하' ? y.no - x.no : x.no - y.no) : x.gb === '지하' ? -1 : 1));
  p.bld = { date: new Date().toISOString().slice(0, 10), recap: recap.map(T), title: title.map(T), floors: fl };
  if (!p.chg) p.chg = {};
  return p.bld;
}

// ---------- 화면 ----------
function kindFields(p) {
  const on = p.kinds || [];
  return `<div class="f" style="margin-bottom:10px">건축구분<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${KINDS.map(k => `<button type="button" class="chip${on.includes(k) ? ' on' : ''}" data-kind="${k}">${k}</button>`).join('')}</div></div>`;
}
const tbl = (head, rows) => `<div class="scroll"><table class="stack" style="margin-top:6px"><thead><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${head[i].replace(/<[^>]+>/g, '')}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

function card(p, D) {
  if (!existing(p) && !p.bld) return '';
  const b = p.bld, kinds = p.kinds || [];
  const head = `<div class="ttl"><h3>기존 건축물대장</h3><div class="row">${b ? `<span class="chip">조회 ${h(b.date)}</span>` : ''}<button class="btn g" data-act="bldreg">건축물대장 불러오기</button></div></div>`;
  if (!b) return `<div class="card" style="margin-top:14px">${head}<p style="color:var(--sub);margin:0">${h(kinds.join('·'))} 검토에는 기존 건축물대장이 필요합니다. 버튼을 누르면 표제부·층별개요를 불러옵니다.</p></div>`;
  if (!b.title.length && !b.recap.length) return `<div class="card" style="margin-top:14px">${head}<p class="note w" style="margin:0">이 필지에 등록된 건축물대장이 없습니다. 무허가·미등재 건물이면 현황 측량과 확인이 필요합니다.</p></div>`;
  const area = +p.area || 0, lim = D.zoneLimit(p.zone, p.area);
  const main = b.title.filter(t => t.main !== '부속건축물'), arch = b.title.reduce((s, t) => s + t.arch, 0), tot = b.title.reduce((s, t) => s + t.tot, 0), far = b.title.reduce((s, t) => s + (t.far || t.tot), 0);
  const bcr = area ? arch / area * 100 : 0, fr = area ? far / area * 100 : 0;
  const over = (v, m) => (m && v > m + 0.01 ? ` <span class="chip" style="background:#f2c46b22;color:#f2c46b">법정 ${m}% 초과 — 기존 부적합</span>` : '');
  let html = `<div class="card" style="margin-top:14px">${head}
  ${b.recap.length ? `<p style="margin:0 0 8px;color:var(--sub);font-size:13.5px">총괄표제부 ${b.recap.length}건 (여러 동)</p>` : ''}
  ${main.map(t => `<b style="display:block;margin:6px 0 4px;font-size:14.5px">${h(t.dong || '주건축물')} · ${h(t.use)}${t.etc ? ` <span style="color:var(--sub);font-weight:400">(${h(t.etc)})</span>` : ''}</b>
   ${tbl(['구조', '규모', '건축면적', '연면적', '용적률 산정 연면적', '높이', '사용승인', '내진설계'], [[h(t.etcStr || t.str), `지하 ${t.down} / 지상 ${t.up}층`, fmt(t.arch) + '㎡', fmt(t.tot) + '㎡', fmt(t.far) + '㎡', t.ht ? t.ht + 'm' : '-', h(t.apr || '-'), h(t.quake || '-')]])}
   <p style="margin:6px 0 0;color:var(--sub);font-size:13px">${[t.elv ? `승강기 ${t.elv}대` : '승강기 없음', t.park ? `기계·자주식 주차 ${t.park}대` : '', t.hhld ? `세대 ${t.hhld}` : '', t.fmly ? `가구 ${t.fmly}` : '', t.ho ? `호 ${t.ho}` : '', t.roof ? `지붕 ${t.roof}` : '', t.pms ? `허가 ${t.pms}` : ''].filter(Boolean).join(' · ')}</p>`).join('')}
  ${area ? `<p style="margin:10px 0 0">기존 건폐율 <b>${n1(bcr)}%</b>${over(bcr, lim[0])} · 기존 용적률 <b>${n1(fr)}%</b>${over(fr, lim[1])} <span style="color:var(--sub);font-size:13px">(대지 ${fmt(area)}㎡ 기준, ${h(p.zone)} 법정 ${lim[0]}% / ${lim[1]}%)</span></p>` : ''}`;
  // 층별 개요 + 용도변경
  const chg = kinds.includes('용도변경') || kinds.includes('리모델링');
  if (b.floors.length) {
    const opts = (i, cur) => (g.DLS.uses ? g.DLS.uses.select(`data-bz="${i}"`, (p.chg || {})[i], '변경 없음') : '');
    const rows = b.floors.map((f, i) => {
      const to = toCat(p, i), pr = procedure(f.law, to);
      const fu = g.DLS.uses ? g.DLS.uses.fromRegister(f) : null, tip = fu ? g.DLS.uses.defOf(fu) : '';
      const base = [h(f.name), `<span${tip ? ` data-tip="${h(tip)}"` : ''}>${h(f.use)}</span>` + (f.etc ? `<br><span style="color:var(--sub);font-size:12.5px">${h(f.etc)}</span>` : ''), h(f.law || '-') + (groupOf(f.law) ? `<br><span style="color:var(--sub);font-size:12.5px">${GROUPS[groupOf(f.law)]}</span>` : ''), fmt(f.area) + '㎡'];
      return chg ? base.concat([opts(i), pr.c ? `<b style="color:#f2c46b">${h(pr.t)}</b>` : h(pr.t)]) : base;
    });
    html += `<b style="font-size:14px;display:block;margin-top:16px">층별 개요${chg ? ' · 용도변경 검토' : ''}</b>${tbl(chg ? ['층', '대장 용도', '별표1 용도 · 시설군', '면적', '변경할 용도', '절차'] : ['층', '대장 용도', '별표1 용도 · 시설군', '면적'], rows)}`;
    if (chg) {
      const changed = b.floors.map((f, i) => [f, toCat(p, i)]).filter(([f, t]) => t && t !== f.law), sum = changed.reduce((s, [f]) => s + f.area, 0);
      const up = changed.filter(([f, t]) => groupOf(t) && groupOf(f.law) && groupOf(t) < groupOf(f.law));
      html += `<div class="note${up.length ? ' w' : ''}" style="margin-top:12px">${changed.length ? `변경 바닥면적 합계 <b>${fmt(sum)}㎡</b> — ${up.length ? `<b>용도변경 허가</b> 대상 층 ${up.map(([f]) => h(f.name)).join(', ')}` : '허가 대상 없음(신고·기재변경)'}.
        ${sum >= 100 ? ' 100㎡ 이상이라 <b>사용승인 준용</b>(건축법 제19조 제5항).' : ''}${sum >= 500 ? ' 500㎡ 이상이라 <b>건축사 설계</b> 대상(같은 조 제6항, 허가 대상일 때).' : ''}
        <br><span style="font-size:13px">변경 용도 기준으로 주차(부설주차장 조례), 피난·방화(피난방화규칙), 장애인 편의시설, 정화조 용량, 소방시설, 구조안전(하중 증가 시)을 다시 검토해야 합니다.</span>` : '층마다 "변경할 용도"를 고르면 시설군과 허가·신고 여부를 판단합니다.'}</div>`;
    }
  }
  // 증축 여유
  if (kinds.includes('증축') && area) {
    const maxA = area * lim[0] / 100, maxF = area * lim[1] / 100;
    html += `<p style="margin:12px 0 0">증축 가능 한도(법정, 지구단위계획·사선 별도): 건축면적 <b>${fmt(Math.max(0, maxA - arch))}㎡</b> · 용적률 산정 연면적 <b>${fmt(Math.max(0, maxF - far))}㎡</b></p>`;
  }
  if (kinds.includes('대수선') || kinds.includes('리모델링')) {
    const t = main[0];
    html += `<p style="margin:10px 0 0;color:var(--sub);font-size:13.5px">대수선 확인: 구조 ${h(t ? t.etcStr || t.str : '-')}, 사용승인 ${h(t ? t.apr : '-')}, 내진설계 ${h(t && t.quake || '-')}. 기둥·보·내력벽·주계단 등을 바꾸면 구조안전 확인(건축물의 구조기준 규칙)이 필요하고, 사용승인 후 오래된 건물은 현황 실측과 정밀안전점검 자료를 함께 확인합니다.</p>`;
  }
  html += `<p class="sample" style="margin:10px 0 0">자료: 국토교통부 건축HUB 건축물대장정보(공공데이터포털). 위반건축물 표기·변동사항은 세움터에서 대장을 발급해 함께 확인하세요.</p></div>`;
  return html;
}

function init(ctx) {
  document.addEventListener('click', async e => {
    const k = e.target.closest('[data-kind]');
    if (k) {
      const p = ctx.current(); if (!p) return;
      const v = k.dataset.kind, on = new Set(p.kinds || []);
      if (on.has(v)) on.delete(v); else { on.add(v); if (v === '신축') ['증축', '개축', '재축', '이전', '대수선', '용도변경', '리모델링'].forEach(x => on.delete(x)); else on.delete('신축'); }
      p.kinds = KINDS.filter(x => on.has(x)); ctx.save(); ctx.route();
      if (existing(p) && !p.bld && (p.pnu || (p.pnus || []).length)) load(ctx);
      return;
    }
    if (e.target.closest('[data-act="bldreg"]')) load(ctx);
  });
  document.addEventListener('change', e => {
    const s = e.target.closest('[data-bz]'); if (!s) return;
    const p = ctx.current(); if (!p) return;
    p.chg = Object.assign({}, p.chg, { [s.dataset.bz]: s.value }); if (!s.value) delete p.chg[s.dataset.bz];
    ctx.save(); ctx.route();
  });
}
async function load(ctx) {
  const p = ctx.current(); if (!p) return;
  try { ctx.toast('건축물대장 불러오는 중…'); await fetchReg(p, ctx.settings()); ctx.save(); ctx.route(); ctx.toast(p.bld.title.length ? `건축물대장 ${p.bld.title.length}동 · 층별 ${p.bld.floors.length}개 불러옴` : '등록된 건축물대장이 없습니다'); }
  catch (err) { ctx.toast('건축물대장 조회 실패: ' + err.message); }
}

// 규모검토·보고서용: 기존 건축물 층별 현황 (대장) + 변경 용도
const grows = p => (p.kinds || []).some(k => /증축|개축|재축/.test(k));
function floorsTable(p, D, print) {
  const b = p.bld; if (!b || !b.floors.length) return '';
  const chg = (p.kinds || []).some(k => /용도변경|리모델링/.test(k));
  const head = ['층', '구조', '대장 용도', '별표1 용도 · 시설군', '면적(㎡)'].concat(chg ? ['변경 후 용도', '절차'] : []);
  const rows = [...b.floors.map((f, i) => [f, i])].reverse().map(([f, i]) => {
    const to = toCat(p, i), pr = procedure(f.law, to), tu = g.DLS.uses ? g.DLS.uses.byId((p.chg || {})[i]) : null;
    const fu = g.DLS.uses ? g.DLS.uses.fromRegister(f) : null, tip = fu ? g.DLS.uses.defOf(fu) : '';
    const r = [`<b>${h(f.name)}</b>`, h(f.str || ''), `<span${tip ? ` data-tip="${h(tip)}"` : ''}>${h(f.use)}</span>` + (f.etc ? `<br><small style="color:${print ? '#6b7280' : 'var(--sub)'}">${h(f.etc)}</small>` : ''), h(f.law || '-') + (groupOf(f.law) ? `<br><small style="color:${print ? '#6b7280' : 'var(--sub)'}">${GROUPS[groupOf(f.law)]}</small>` : ''), fmt(f.area)];
    return chg ? r.concat([to ? `<b>${h(tu ? g.DLS.uses.label(tu) : to)}</b>` : '<span style="opacity:.6">변경 없음</span>', to && to !== f.law ? h(pr.t.replace(/\s*\(.*$/, '')) : '']) : r;
  });
  const up = b.floors.filter(f => f.gb !== '지하').reduce((t, f) => t + f.area, 0), dn = b.floors.filter(f => f.gb === '지하').reduce((t, f) => t + f.area, 0);
  const tr = r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`;
  return `<table class="${print ? 'pt' : 'stack'}" style="width:100%"><thead><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(tr).join('')}<tr class="sum"><td><b>합계</b></td><td></td><td colspan="2">지상 ${fmt(up)}㎡ · 지하 ${fmt(dn)}㎡</td><td><b>${fmt(up + dn)}</b></td>${chg ? '<td></td><td></td>' : ''}</tr></tbody></table>`;
}
function scaleCard(p, D) {
  if (!existing(p)) return '';
  const b = p.bld;
  if (!b) return `<div class="card" style="margin-bottom:14px"><div class="ttl"><h3>기존 건축물 층별 현황</h3><button class="btn g" data-act="bldreg">건축물대장 불러오기</button></div><p style="margin:0;color:var(--sub)">${h((p.kinds || []).join('·'))} 검토는 기존 건축물대장 기준입니다. 대장을 불러오면 층별 용도·면적이 여기에 들어갑니다.</p></div>`;
  const t = b.title.filter(x => x.main !== '부속건축물'), area = +p.area || 0, lim = D.zoneLimit(p.zone, p.area);
  const arch = t.reduce((s, x) => s + x.arch, 0), tot = t.reduce((s, x) => s + x.tot, 0), far = t.reduce((s, x) => s + (x.far || x.tot), 0), m = t[0] || {};
  const k = (l, v, u, sub) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${v} <small>${u || ''}</small></div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
  return `<div class="grid g4" style="margin-bottom:14px">${k('기존 건축면적', fmt(arch), '㎡', area ? `건폐율 ${n1(arch / area * 100)}% / 법정 ${lim[0]}%` : '')}${k('기존 연면적', fmt(tot), '㎡', area ? `용적률 ${n1(far / area * 100)}% / 법정 ${lim[1]}%` : '')}${k('규모', `B${m.down || 0} / ${m.up || 0}F`, '', h(m.etcStr || m.str || ''))}${k('사용승인', h(m.apr || '-'), '', `내진설계 ${h(m.quake || '-')}`)}</div>
  <div class="card" style="margin-bottom:14px"><div class="ttl"><h3>기존 건축물 층별 현황 · 용도</h3><span class="chip">건축물대장 ${h(b.date)}</span></div>${floorsTable(p, D)}
  <p class="sample" style="margin:10px 0 0">변경할 용도는 대지정보 탭의 건축물대장 카드에서 층마다 고릅니다.${grows(p) ? ' 아래는 증축 검토용 신축 매스입니다.' : ''}</p></div>`;
}
g.DLS = Object.assign(g.DLS || {}, { bldreg: { floorsTable, scaleCard, grows, KINDS, kindFields, fetch: fetchReg, card, init, existing, procedure, groupOf, useOfRow } });
})(typeof window !== 'undefined' ? window : globalThis);
