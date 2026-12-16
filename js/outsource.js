// 외주 관리: 분야 · 업체 · 금액 · 세금계산서 · 결제
(function (g) {
'use strict';
const FIELDS = ['구조', '기계설비', '전기·통신', '소방', '토목', '측량', '지질조사', '조경', '인테리어', '에너지·친환경 인증', 'BF 인증', '투시도·CG', '모형', '인허가 대행', '기타'];
const TAX = ['미발행', '발행'];
const PAY = ['미지급', '일부지급', '지급완료'];
let ctx = null, editing = '', filterP = '', filterS = '';

const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = v => Math.round(+v || 0).toLocaleString('ko-KR');
const total = o => Math.round((+o.amount || 0) * (o.vat === '별도' ? 1.1 : 1));
const paidOf = o => o.pay === '지급완료' ? total(o) : o.pay === '일부지급' ? Math.min(total(o), +o.paidAmt || 0) : 0;
const list = () => { const d = ctx.db(); d.outs = Array.isArray(d.outs) ? d.outs : []; return d.outs; };
const projName = id => { const p = ctx.db().projects.find(x => x.id === id); return p ? p.name : '공통'; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const chip = (k, t) => `<span class="chip ${k}">${h(t)}</span>`;
const taxChip = o => chip(o.tax === '발행' ? 'ok' : 'no', o.tax === '발행' ? `계산서 발행${o.taxDate ? ' ' + o.taxDate.slice(5) : ''}` : '계산서 미발행');
const payChip = o => chip(o.pay === '지급완료' ? 'ok' : o.pay === '일부지급' ? 'chk' : 'no', o.pay === '일부지급' ? `일부지급 ${won(paidOf(o))}원` : o.pay || '미지급');

function sums(rows) {
  const t = rows.reduce((a, o) => a + total(o), 0), p = rows.reduce((a, o) => a + paidOf(o), 0);
  return { t, p, due: t - p, noTax: rows.filter(o => o.tax !== '발행').length };
}

function form(o) {
  o = o || { pid: filterP || ctx.current() || '', field: '구조', vat: '별도', tax: '미발행', pay: '미지급', date: today() };
  const ps = ctx.db().projects;
  const sel = (n, label, opts, v) => `<label class="f">${label}<select class="fi" name="${n}">${opts.map(x => `<option value="${h(x[0])}" ${String(v) === String(x[0]) ? 'selected' : ''}>${h(x[1])}</option>`).join('')}</select></label>`;
  const inp = (n, label, v, type, ph) => `<label class="f">${label}<input class="fi" name="${n}" type="${type || 'text'}" value="${h(v)}" ${type === 'number' ? 'min="0" step="1" inputmode="numeric"' : ''} placeholder="${h(ph || '')}"></label>`;
  return `<form id="outf" class="form" autocomplete="off">
   <div class="two">${sel('pid', '프로젝트', [['', '공통 (사무소 전체)'], ...ps.map(p => [p.id, p.name])], o.pid)}${sel('field', '분야', FIELDS.map(f => [f, f]), o.field)}</div>
   <div class="two">${inp('vendor', '업체명', o.vendor, 'text', '예: ○○구조기술사사무소')}${inp('contact', '담당 · 연락처', o.contact, 'text', '예: 김○○ 010-0000-0000')}</div>
   <div class="two">${inp('amount', '계약금액 (원)', o.amount, 'number', '공급가액')}${sel('vat', '부가세', [['별도', '별도 (+10%)'], ['포함', '포함']], o.vat)}</div>
   <div class="two">${inp('date', '계약일', o.date, 'date')}${inp('scope', '업무 범위', o.scope, 'text', '예: 구조계산서·구조도면')}</div>
   <div class="two">${sel('tax', '세금계산서', TAX.map(x => [x, x]), o.tax)}${inp('taxDate', '발행일', o.taxDate, 'date')}</div>
   <div class="two">${sel('pay', '결제', PAY.map(x => [x, x]), o.pay)}${inp('paidAmt', '지급액 (일부지급일 때, 원)', o.paidAmt, 'number')}</div>
   <div class="two">${inp('payDate', '지급일', o.payDate, 'date')}${inp('memo', '메모', o.memo)}</div>
   <div class="row" style="margin-top:14px"><button class="btn" type="submit">${editing ? '수정 저장' : '외주 추가'}</button>${editing ? '<button class="btn g" type="button" data-o="cancel">취소</button>' : ''}<span style="color:var(--sub);font-size:13px;align-self:center" id="outsum"></span></div>
  </form>`;
}

function rowsHtml(rows, showProj) {
  if (!rows.length) return '<p style="color:var(--sub);margin:6px 0">등록된 외주가 없습니다.</p>';
  return `<table class="stack"><thead><tr>${showProj ? '<th>프로젝트</th>' : ''}<th>분야</th><th>업체</th><th class="n">금액(원)</th><th>세금계산서</th><th>결제</th><th></th></tr></thead><tbody>${rows.map(o => `<tr>
   ${showProj ? `<td data-l="프로젝트">${h(projName(o.pid))}</td>` : ''}
   <td data-l="분야"><b>${h(o.field)}</b>${o.scope ? `<br><small style="color:var(--sub)">${h(o.scope)}</small>` : ''}</td>
   <td data-l="업체">${h(o.vendor)}${o.contact ? `<br><small style="color:var(--sub)">${h(o.contact)}</small>` : ''}</td>
   <td data-l="금액(원)" class="n">${won(total(o))}<br><small style="color:var(--sub)">${o.vat === '별도' ? '공급 ' + won(o.amount) + ' + 부가세' : '부가세 포함'}</small></td>
   <td data-l="세금계산서"><button class="chipbtn" data-o="tax" data-id="${o.id}" title="눌러서 발행/미발행 전환">${taxChip(o)}</button></td>
   <td data-l="결제"><button class="chipbtn" data-o="pay" data-id="${o.id}" title="눌러서 결제 상태 전환">${payChip(o)}</button>${o.payDate ? `<br><small style="color:var(--sub)">${h(o.payDate)}</small>` : ''}</td>
   <td data-l=""><div class="row"><button class="btn g small" data-o="edit" data-id="${o.id}">수정</button><button class="btn g small" data-o="del" data-id="${o.id}">삭제</button></div></td></tr>`).join('')}</tbody></table>`;
}

const STYLE = `<style>.outform .form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 18px}.outform .form>.row{grid-column:1/-1}@media(max-width:900px){.outform .form{display:block}}.chipbtn{border:0;background:none;padding:0;cursor:pointer;min-height:32px}.chipbtn:focus-visible{outline:2px solid var(--acc);outline-offset:2px;border-radius:99px}.btn.small{padding:7px 11px;font-size:13px;min-height:36px;border-radius:9px}</style>`;

function page() {
  const all = list(), ps = ctx.db().projects;
  const rows = all.filter(o => (!filterP || o.pid === filterP) && (!filterS || (filterS === 'due' ? o.pay !== '지급완료' : filterS === 'notax' ? o.tax !== '발행' : true)))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const s = sums(rows);
  const k = (l, v, u, sub) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${v} <small>${u}</small></div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
  const ed = editing && all.find(o => o.id === editing);
  return `${STYLE}<div class="h"><div><h1>외주 관리</h1><p>분야 · 업체 · 금액 · 세금계산서 · 결제 현황</p></div><div class="row"><button class="btn g" data-o="xlsx">엑셀 받기</button></div></div>
  <div class="grid g4" style="margin-bottom:14px">${k('계약 합계', won(s.t), '원', `${rows.length}건 · 부가세 포함`)}${k('지급 완료', won(s.p), '원')}${k('미지급 잔액', won(s.due), '원')}${k('계산서 미발행', s.noTax, '건')}</div>
  <div class="card" style="margin-bottom:14px"><div class="ttl"><h3>목록</h3><div class="row">
     <select class="fi" data-of="p" aria-label="프로젝트 선택" style="width:auto">${[['', '전체 프로젝트'], ['__', '공통'], ...ps.map(p => [p.id, p.name])].map(([v, l]) => `<option value="${h(v)}" ${filterP === v ? 'selected' : ''}>${h(l)}</option>`).join('')}</select>
     <select class="fi" data-of="s" aria-label="상태 선택" style="width:auto">${[['', '전체'], ['due', '미지급만'], ['notax', '계산서 미발행만']].map(([v, l]) => `<option value="${v}" ${filterS === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
     ${rowsHtml(filterP === '__' ? rows.filter(o => !o.pid) : rows, !filterP)}</div>
  <div class="card outform"><div class="ttl"><h3>${ed ? '외주 수정' : '외주 추가'}</h3></div>${form(ed)}</div>
  </div>`;
}

// 프로젝트 사업비 화면용 요약
function card(p) {
  const rows = list().filter(o => o.pid === p.id), s = sums(rows);
  return `${STYLE}<div class="card" style="margin-top:14px"><div class="ttl"><h3>외주 현황</h3><div class="row"><span class="chip">${rows.length}건 · ${won(s.t)}원</span>${s.due ? chip('no', '미지급 ' + won(s.due) + '원') : ''}${s.noTax ? chip('chk', '계산서 미발행 ' + s.noTax + '건') : ''}<button class="btn g small" data-o="open" data-id="${p.id}">외주 관리</button></div></div>${rowsHtml(rows, false)}</div>`;
}

function sheet() {
  const rows = list().slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  return { name: '외주 현황', title: `외주 현황 (${today()})`, widths: [22, 14, 24, 22, 12, 14, 14, 10, 12, 10, 14, 12, 24],
    head: ['프로젝트', '분야', '업체명', '담당·연락처', '계약일', '공급가액', '합계(부가세)', '세금계산서', '발행일', '결제', '지급액', '지급일', '메모'],
    rows: rows.map(o => [projName(o.pid), o.field, o.vendor || '', o.contact || '', o.date || '', +o.amount || 0, total(o), o.tax || '미발행', o.taxDate || '', o.pay || '미지급', paidOf(o), o.payDate || '', [o.scope, o.memo].filter(Boolean).join(' / ')])
      .concat([['합계', '', '', '', '', rows.reduce((a, o) => a + (+o.amount || 0), 0), rows.reduce((a, o) => a + total(o), 0), '', '', '', rows.reduce((a, o) => a + paidOf(o), 0), '', '']]) };
}

function init(c) {
  ctx = c;
  document.addEventListener('submit', e => {
    if (e.target.id !== 'outf') return;
    e.preventDefault();
    const f = new FormData(e.target), o = {};
    for (const [k, v] of f.entries()) o[k] = String(v).trim();
    if (!o.vendor) { ctx.toast('업체명을 넣어 주세요'); return; }
    o.amount = Math.max(0, Math.round(+o.amount || 0)); o.paidAmt = o.paidAmt ? Math.max(0, Math.round(+o.paidAmt)) : '';
    if (o.tax === '발행' && !o.taxDate) o.taxDate = today();
    if (o.pay !== '미지급' && !o.payDate) o.payDate = today();
    const L = list();
    if (editing) { const i = L.findIndex(x => x.id === editing); if (i >= 0) L[i] = Object.assign(L[i], o); editing = ''; ctx.toast('수정했습니다'); }
    else { L.push(Object.assign({ id: 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) }, o)); ctx.toast('외주를 추가했습니다'); }
    ctx.save(); ctx.route();
  });
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-o]'); if (!el) return;
    const a = el.dataset.o, L = list(), o = L.find(x => x.id === el.dataset.id);
    if (a === 'xlsx') { ctx.download(`외주현황_${today()}.xlsx`, g.DLS.xlsx([sheet()])); ctx.toast('엑셀을 내려받았습니다'); return; }
    if (a === 'cancel') { editing = ''; ctx.route(); return; }
    if (a === 'open') { filterP = el.dataset.id; location.hash = 'outs'; return; }
    if (!o) return;
    if (a === 'edit') { editing = o.id; if (location.hash !== '#outs') location.hash = 'outs'; else ctx.route(); setTimeout(() => { const f = document.getElementById('outf'); if (f) f.scrollIntoView({ block: 'start' }); }, 50); }
    else if (a === 'del') {
      if (el.dataset.sure) { L.splice(L.indexOf(o), 1); ctx.save(); ctx.route(); }
      else { el.dataset.sure = 1; el.textContent = '정말 삭제'; setTimeout(() => { if (el.isConnected) { delete el.dataset.sure; el.textContent = '삭제'; } }, 3000); }
    } else if (a === 'tax') { o.tax = o.tax === '발행' ? '미발행' : '발행'; o.taxDate = o.tax === '발행' ? (o.taxDate || today()) : ''; ctx.save(); ctx.route(); }
    else if (a === 'pay') {
      o.pay = PAY[(PAY.indexOf(o.pay || '미지급') + 1) % PAY.length];
      if (o.pay === '일부지급' && !o.paidAmt) { editing = o.id; ctx.toast('지급액을 넣고 저장해 주세요'); } else if (editing === o.id) editing = '';
      o.payDate = o.pay === '미지급' ? '' : (o.payDate || today());
      ctx.save(); ctx.route();
    }
  });
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-of]'); if (!el) return;
    if (el.dataset.of === 'p') filterP = el.value; else filterS = el.value;
    ctx.route();
  });
}

g.DLS = Object.assign(g.DLS || {}, { outs: { init, page, card, sheet, FIELDS } });
})(typeof window !== 'undefined' ? window : globalThis);
