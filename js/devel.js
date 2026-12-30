// 개발사업 검토 — 공동주택·주상복합·오피스텔·호텔 등
//  · 최대 규모 · 인센티브 (부산 도시계획조례 제49·50조, 별표21, 건축조례 제48조, 국토계획법 시행령 제46조, 녹색건축물조성지원법 제15조)
//  · 공동주택 기준 (건축법 제61조, 시행령 제86조, 부산 건축조례 제43조, 주택건설기준 등에 관한 규정 제27·55조의2, 부산 주차장조례 별표7)
//  · 사업수지 (매출 · 사업비 · 이익률 · 민감도 · 시나리오 비교)
// 법정 수치는 위 원문(js/lawdata.js)에서 옮긴 것만 쓰고, 시장 가정값은 모두 "가정"으로 표시해 고칠 수 있게 한다.
(function (g) {
'use strict';
const PY = 3.3058;
const h = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n0 = v => Math.round(+v || 0).toLocaleString('ko-KR');
const n1 = v => (Math.round((+v || 0) * 10) / 10).toLocaleString('ko-KR');
const eok = v => (Math.round((+v || 0) / 1000) / 10).toLocaleString('ko-KR') + '억';   // 만원 → 억
const pct = v => (Math.round((+v || 0) * 10) / 10) + '%';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- 법정 기준 (원문 그대로) ----------
// 부산광역시 도시계획 조례 제49조①(건폐율), 제50조①(용적률)
const BCR = { 제1종전용주거지역: 50, 제2종전용주거지역: 40, 제1종일반주거지역: 60, 제2종일반주거지역: 60, 제3종일반주거지역: 50, 준주거지역: 60, 중심상업지역: 80, 일반상업지역: 60, 근린상업지역: 60, 유통상업지역: 60, 준공업지역: 70, 자연녹지지역: 20 };
const FAR = { 제1종전용주거지역: 100, 제2종전용주거지역: 120, 제1종일반주거지역: 180, 제2종일반주거지역: 220, 제3종일반주거지역: 300, 준주거지역: 400, 중심상업지역: 1300, 일반상업지역: 1000, 근린상업지역: 700, 유통상업지역: 800, 전용공업지역: 300, 일반공업지역: 350, 준공업지역: 400, 보전녹지지역: 60, 생산녹지지역: 80, 자연녹지지역: 80 };
const zoneKey = z => Object.keys(FAR).find(k => String(z || '').includes(k)) || '';
const baseFar = (zone, area) => { const k = zoneKey(zone); if (!k) return 0; if (k === '제2종일반주거지역' && area > 1000) return 200; return FAR[k]; };
// 별표21: 중심·일반·근린상업지역 주거복합건축물 — 주택연면적 비율별 용적률 (80~90%, 70~80, …, 10 미만)
const T21 = { 중심상업지역: [660, 740, 820, 900, 980, 1060, 1140, 1220, 1300], 일반상업지역: [600, 650, 700, 750, 800, 850, 900, 950, 1000], 근린상업지역: [540, 560, 580, 600, 620, 640, 660, 680, 700] };
function far21(zone, resPct) {
  const k = zoneKey(zone), t = T21[k]; if (!t) return null;
  if (resPct >= 90) return { far: null, why: '주택연면적 비율 90% 이상은 별표21 표에 없음 (주거복합 아님) — 비율을 낮추세요' };
  const i = resPct >= 80 ? 0 : resPct >= 70 ? 1 : resPct >= 60 ? 2 : resPct >= 50 ? 3 : resPct >= 40 ? 4 : resPct >= 30 ? 5 : resPct >= 20 ? 6 : resPct >= 10 ? 7 : 8;
  return { far: t[i], std: t[0], cap: FAR[k] };
}
const isCom = z => /중심상업|일반상업|근린상업/.test(z || '');
const sunApplies = z => /전용주거|일반주거/.test(z || '') && !/준주거/.test(z || '');
const lightApplies = z => !/일반상업|중심상업/.test(z || '');   // 법 제61조② 괄호: 일반·중심상업지역 공동주택 제외
const lightK = z => /근린상업|준주거/.test(z || '') ? 4 : 2;      // 시행령 제86조③1: 2배(근린상업·준주거 4배)

// ---------- 용도 ----------
const USES = {
  아파트: { res: true, eff: 76, price: 2200, cost: 820, basis: '공급평' },
  오피스텔: { res: 'ot', eff: 52, price: 1500, cost: 760, basis: '계약평', unit: 30 },
  도시형생활주택: { res: 'dh', eff: 70, price: 1500, cost: 700, basis: '공급평', unit: 26 },
  근린생활시설: { eff: 55, price: 2500, cost: 760, basis: '계약평', park: 'park_neigh' },
  판매시설: { eff: 55, price: 2300, cost: 760, basis: '계약평', park: 'park_neigh' },
  업무시설: { eff: 55, price: 1300, cost: 780, basis: '계약평', park: 'park_office' },
  지식산업센터: { eff: 50, price: 900, cost: 650, basis: '계약평', park: 'park_etc' },
  생활숙박시설: { eff: 50, price: 1600, cost: 820, basis: '계약평', park: 'park_stay', unit: 32 },
  호텔: { hotel: true, eff: 0, price: 0, cost: 950, basis: '객실', park: 'park_stay' }
};
const PRESET = {
  apt: [{ use: '아파트', pct: 100 }],
  mixed: [{ use: '아파트', pct: 85 }, { use: '근린생활시설', pct: 15 }],
  ot: [{ use: '오피스텔', pct: 85 }, { use: '근린생활시설', pct: 15 }],
  hotel: [{ use: '호텔', pct: 90 }, { use: '근린생활시설', pct: 10 }],
  office: [{ use: '업무시설', pct: 85 }, { use: '근린생활시설', pct: 15 }]
};
const KIND_NAMES = { apt: '아파트', mixed: '주상복합', ot: '오피스텔', hotel: '호텔', office: '업무·지산' };

// ---------- 저장값 ----------
function dv(p) {
  const d = p.dv = p.dv || {};
  d.kind = d.kind || (isCom(p.zone) || /준주거/.test(p.zone) ? 'mixed' : 'apt');
  if (!Array.isArray(d.blocks) || !d.blocks.length) d.blocks = [{ name: '대지', area: +p.area || 0, hStd: '', hMax: '', opsp: 0, pub: 0 }];
  d.inc = Object.assign({ green: 0, dupa: false, park25: false, welfare: 0, iBcr: 0, iLand: 0, iBlock: false, iFlex: false, iStreet: false, alpha: 1.5, use21: true }, d.inc || {});
  d.floorH = d.floorH || 3.0; d.f1H = d.f1H || 5.5; d.planBcr = d.planBcr || '';
  if (!Array.isArray(d.mix) || !d.mix.length) d.mix = PRESET[d.kind].map(m => Object.assign({}, USES[m.use], m));
  if (!Array.isArray(d.units) || !d.units.length) d.units = [{ ex: 59, r: 30 }, { ex: 84, r: 60 }, { ex: 114, r: 10 }];
  d.f = Object.assign({
    landPy: '', landTotal: '', landTax: 4.6, landEtc: 1.0, comm: 5, perStall: 35, mech: 3, ugBcr: 80, costUG: 650,
    design: 3, super: 1.5, mh: 2.5, agent: 1.5, trust: 1.0, gen: 1.0, reserve: 2, regTax: 3.16,
    bridgeLtv: 70, bridgeRate: 7.5, bridgeMon: 12, pfRate: 6.5, pfLtv: 70, pfFee: 2, permitMon: 12,
    stdCost: '', sewer: 0, hotelMode: 'sell', gfaKey: 55, keyPrice: 30000, adr: 15, occ: 75, roomShare: 70, gop: 35, cap: 5.5
  }, d.f || {});
  if (!Array.isArray(d.scen) || !d.scen.length) d.scen = [{ name: '안1 현상(기준 용적률)', mode: 'base' }, { name: '안2 완화(인센티브 적용)', mode: 'max' }];
  return d;
}

// ---------- 최대 규모 · 인센티브 ----------
function bonus(p, S) {
  const d = dv(p), z = p.zone || '', zk = zoneKey(z), inc = d.inc;
  const resPct = d.mix.filter(m => USES[m.use] && (USES[m.use].res === true || USES[m.use].res === 'dh')).reduce((t, m) => t + (+m.pct || 0), 0);
  const blocks = d.blocks.map(b => {
    const A = +b.area || 0, items = [];
    let far0 = baseFar(z, A), basis = `부산 도시계획조례 제50조① (${zk || '용도지역 미확인'})`;
    const bcr0 = BCR[zk] || 60;
    let far = far0, bcr = bcr0, hStd = +b.hStd || 0, H = hStd;
    // 상업지역 주거복합: 별표21
    let t21 = null;
    if (isCom(z) && resPct > 0 && inc.use21) {
      t21 = far21(z, resPct);
      if (t21 && t21.far) { far0 = t21.far; far = far0; basis = `조례 제50조②1, 별표21 (주택연면적 ${resPct}% → ${t21.far}%)`; }
      else if (t21) items.push({ k: 'no', name: '별표21', note: t21.why, d: 0 });
    }
    const base = far;
    if (t21 && t21.far) {
      // 별표21 나. 계획요소별 인센티브 (기준용적률 = 80~90% 구간 값)
      const std = t21.std; let s = 0;
      const op = +b.opsp || 0;
      if (op > 0 && A) { const v = Math.min(120, op / A * (+inc.alpha || 1) * std); s += v; items.push({ k: 'ok', name: '공개공지 (별표21-1)', note: `상향공개공지 ${n1(op)}㎡ ÷ 대지 × α${inc.alpha} × 기준 ${std}% (120% 이하)`, d: v }); }
      if (+inc.iBcr > 0) { const v = Math.min(60, +inc.iBcr * 0.2 * std / 100); s += v; items.push({ k: 'ok', name: '건폐율 축소 (별표21-2)', note: `하향건폐율 ${inc.iBcr}%p × 0.2 × 기준 (60% 이하)`, d: v }); }
      if (+inc.iLand > 0) { const v = Math.min(30, +inc.iLand * 0.5 * std / 100); s += v; items.push({ k: 'ok', name: '조경 (별표21-4)', note: `상향설치율 ${inc.iLand}%p × 0.5 × 기준 (30% 이하)`, d: v }); }
      if (inc.iBlock) { s += 30; items.push({ k: 'ok', name: '블록 개발 (별표21-5)', note: '도로로 둘러싸인 블록 전체 개발', d: 30 }); }
      if (inc.iFlex) { s += 30; items.push({ k: 'ok', name: '가변형 구조 (별표21-6)', note: '라멘구조 등 평면 변경 용이', d: 30 }); }
      if (inc.iStreet) { s += 10; items.push({ k: 'ok', name: '가로와 건축물 연계 (별표21-7)', note: '도시축·도로축과 주축 연계', d: 10 }); }
      s = Math.min(250, s);
      far = Math.min(t21.cap, base + s);
      if (base + s > t21.cap) items.push({ k: 'chk', name: '상한', note: `조례 제50조① ${zk} ${t21.cap}% 초과 불가 (별표21 일반기준)`, d: 0 });
      items.push({ k: 'chk', name: '필수 계획서', note: '가로정비계획 · 옥외간판계획 · 공사용 가시설 계획서 제출 (별표21 비고)', d: 0 });
    } else {
      // 공개공지 — 건축조례 제48조④: (1+공개공지면적(조경 제외)/대지) × 용적률, 1.2배 이하
      const op = +b.opsp || 0;
      if (op > 0 && A) { const k = Math.min(1.2, 1 + op / A); items.push({ k: 'ok', name: '공개공지 (건축조례 제48조④)', note: `(1 + ${n1(op)}㎡/${n1(A)}㎡) = ×${k.toFixed(3)} · 조경면적 제외, 120% 이하 · 높이도 같은 비율` + (d.kind === 'apt' ? ' · 사업계획승인 대상 순수 공동주택은 자발적 설치 완화 제외(영 제27조의2⑤)' : ''), d: base * (k - 1), hk: k }); }
      // 지구단위계획구역·상업지역 공공시설 부지 제공 — 영 제46조①1 / 조례 제50조⑥
      const pub = +b.pub || 0;
      if (pub > 0 && A > pub) {
        const after = A - pub, v = 1.5 * (pub * base) / after;
        items.push({ k: isCom(z) || inc.dupa ? 'ok' : 'chk', name: '공공시설 부지 제공 (영 제46조①1)', note: `${base}% + 1.5×(${n1(pub)}×${base}%)÷${n1(after)}㎡ · 건폐율 ×(1+제공/원대지) · 높이 ×(1+제공/원대지)` + (isCom(z) ? ' · 상업지역: 조례 제50조⑥ (200% 이하)' : inc.dupa ? ' · 지구단위계획구역' : ' · 지구단위계획구역 또는 상업지역에서만 적용'), d: v, hk: 1 + pub / A, bk: 1 + pub / A });
      }
      if (inc.park25 && /준주거|상업|공업/.test(z)) items.push({ k: 'chk', name: '공원·광장 접도 등 (조례 제50조⑤)', note: '공원·광장·하천에 접하거나 25m 이상 도로에 20m 이상 접하고 건축면적 1천㎡ 이상 — 120% 이하, 경관·교통 심의', d: base * 0.2 });
      if (+inc.welfare > 0) items.push({ k: 'ok', name: '사회복지시설 기부 (조례 제50조⑦)', note: `기부 연면적 ${n1(inc.welfare)}㎡의 2배 이하 추가 건축`, d: A ? inc.welfare * 2 / A * 100 : 0 });
    }
    // 녹색건축 — 녹색건축물 조성 지원법 제15조②: 용적률·높이 115% 이하 (부산 건축조례 제3조⑤: 에너지절약설계기준 별표9)
    const gp = clamp(+inc.green || 0, 0, 15);
    if (gp > 0) items.push({ k: 'ok', name: '녹색건축·에너지 (녹색건축법 제15조)', note: `완화 ${gp}% (115% 이하 · 별표9 인증등급별 비율 확인)`, d: base * gp / 100, hk: 1 + gp / 100 });
    let sum = items.reduce((t, x) => t + (x.d || 0), 0);
    if (!(t21 && t21.far)) {
      far = base + sum;
      const cap = inc.dupa ? base * 2 : isCom(z) && items.some(x => /공공시설/.test(x.name)) ? base * 2 : null;
      if (cap && far > cap) { far = cap; items.push({ k: 'chk', name: '상한', note: '완화 용적률은 해당 용적률의 200% 이하 (영 제46조⑩ / 조례 제50조⑥)', d: 0 }); }
    }
    const bk = items.reduce((t, x) => t * (x.bk || 1), 1);
    bcr = Math.min(bcr0 * Math.min(1.5, bk), 100);
    let hk = items.reduce((t, x) => t * (x.hk || 1), 1);
    if (hStd) { H = hStd * hk; if (+b.hMax) H = Math.min(H, +b.hMax); }
    const gfa = A * far / 100, gfaBase = A * base / 100;
    const use = S === 'base' ? base : far;
    const planBcr = +d.planBcr || bcr;
    const floorsH = H ? Math.max(1, 1 + Math.floor((H - d.f1H) / d.floorH)) : 0;
    const need = floorsH ? A * use / 100 / floorsH : 0;   // 층수를 다 쓸 때 필요한 평균 바닥면적
    return { b, A, base, far, bcr, bcr0, H, hStd, gfa, gfaBase, items, floorsH, need, planBcr, basis, t21 };
  });
  return { blocks, resPct, area: blocks.reduce((t, x) => t + x.A, 0), gfaBase: blocks.reduce((t, x) => t + x.gfaBase, 0), gfaMax: blocks.reduce((t, x) => t + x.gfa, 0) };
}

// ---------- 공동주택 기준 ----------
function aptChecks(p, R) {
  const z = p.zone || '', d = dv(p), out = [];
  const add = (k, law, item, val) => out.push({ k, law, item, val });
  add(sunApplies(z) ? 'chk' : 'ok', '건축법 제61조① · 부산 건축조례 제43조①', '정북방향 일조', sunApplies(z) ? '높이 10m 이하 1.5m, 10m 초과 높이의 1/2 이상 (부산 조례) · 법 개정(10~17m 5m)은 조례 개정 확인' : `${z || '용도지역'} — 전용·일반주거지역이 아니어서 적용 제외`);
  if (lightApplies(z)) {
    const k = lightK(z);
    add('chk', '법 제61조② · 영 제86조③1', '채광 방향 높이', `건축물 각 부분 높이 ≤ 창 있는 벽면에서 인접대지경계선까지 수평거리 × ${k}배` + ` → 높이 ${R && R.blocks[0] && R.blocks[0].H ? n1(R.blocks[0].H) : 'H'}m면 ${R && R.blocks[0] && R.blocks[0].H ? n1(R.blocks[0].H / k) : `H/${k}`}m 이상 이격 · 도로·공원 등이 있으면 그 중심선을 경계로 봄(영 제86조⑥)`);
    add('chk', '영 제86조③2 · 부산 건축조례 제43조③', '인동거리 (같은 대지 2동 이상)', '창면 마주봄: 각 부분 높이의 1배 (정비사업 0.8배) · 높은 동 주개구부가 낮은 동 향함(남북 배치): 10m 이상 + 낮은 동 높이의 1배 · 부대·복리시설: 그 높이의 1배 · 창 없는 벽–측벽 8m · 측벽–측벽 4m · 단, 모든 세대 동지 9~15시 연속 2시간 일조 확보 시 그 거리로 가능');
  } else add('ok', '법 제61조② 괄호', '채광·인동 높이제한', `${z} — 일반·중심상업지역 공동주택은 제외`);
  return out;
}
// 인동거리 계산기 (부산 조례 비율)
function spacing(type, hHigh, hLow, renew) {
  const f = renew ? 0.8 : 1;
  if (type === 'face') return { need: Math.max(hHigh, hLow) * f, why: `높은 쪽 높이 × ${f} (영 제86조③2가, 조례 제43조③)` };
  if (type === 'ns') return { need: Math.max(10, hLow * f), why: `10m 이상 + 낮은 동 높이 × ${f} (나목)` };
  if (type === 'fac') return { need: hLow, why: '부대·복리시설 높이 × 1 (다목)' };
  if (type === 'wall') return { need: 8, why: '창 없는 벽면–측벽 8m (라목)' };
  return { need: 4, why: '측벽–측벽 4m (마목)' };
}

// ---------- 사업수지 ----------
function feas(p, settings, R, mode) {
  const d = dv(p), f = d.f, st = Object.assign({}, g.DLS.DEFAULTS || {}, settings || {});
  const A = R.area, gfa = mode === 'base' ? R.gfaBase : mode === 'max' ? R.gfaMax : (+mode || R.gfaMax);
  const mixT = d.mix.reduce((t, m) => t + (+m.pct || 0), 0) || 100;
  const units = d.units.filter(u => +u.ex > 0 && +u.r > 0), uR = units.reduce((t, u) => t + +u.r, 0) || 1;
  let hh = 0, otRooms = 0, keys = 0, park = 0, rev = 0, resRev = 0, cost = 0, resGfa = 0, lines = [], exSum85 = 0, exSumOver = 0;
  const parts = d.mix.map(m => {
    const U = USES[m.use] || USES.근린생활시설, a = gfa * (+m.pct || 0) / mixT, eff = (+m.eff || U.eff) / 100, price = +m.price || 0, c = +m.cost || U.cost;
    const r = { use: m.use, a, eff, price, c };
    if (U.res === true) {
      // 세대당 공급면적 = 전용 ÷ 주거전용률, 기타공용(커뮤니티·관리 등)은 연면적의 comm%
      const sup = units.reduce((t, u) => t + (+u.ex / eff) * (+u.r / uR), 0);
      const n = sup ? Math.floor(a * (1 - f.comm / 100) / sup) : 0;
      r.n = n; r.sup = sup; r.saleA = n * sup;
      r.mixN = units.map(u => ({ ex: +u.ex, n: Math.round(n * +u.r / uR), sup: +u.ex / eff }));
      r.mixN.forEach(u => { if (u.ex <= 85) exSum85 += u.ex * u.n; else exSumOver += u.ex * u.n; });
      // 주택건설기준 제27조①1 (광역시: 85㎡ 이하 1/85, 초과 1/70) + 부산 주차장조례 별표7 제5호(세대당 1대, 30㎡ 이하 0.5대)
      const byArea = Math.ceil(r.mixN.filter(u => u.ex <= 85).reduce((t, u) => t + u.ex * u.n, 0) / 85 + r.mixN.filter(u => u.ex > 85).reduce((t, u) => t + u.ex * u.n, 0) / 70);
      const perHH = Math.ceil(r.mixN.reduce((t, u) => t + u.n * (u.ex <= 30 ? 0.5 : 1), 0));
      r.park = Math.max(byArea, perHH); r.parkWhy = `전용합 기준 ${byArea}대 / 세대당 기준 ${perHH}대 중 큰 값`;
      r.rev = r.saleA / PY * price; hh += n; resRev += r.rev; resGfa += a;
    } else if (U.res === 'ot' || U.res === 'dh' || m.use === '생활숙박시설') {
      const unit = +m.unit || U.unit || 30, n = Math.floor(a * eff / unit);
      r.n = n; r.unit = unit;
      if (U.res === 'dh') { r.park = Math.ceil(n * (unit < 30 ? 0.5 : unit <= 60 ? 0.6 : 1)); r.parkWhy = '주택건설기준 제27조①2 (도시형: 30㎡ 미만 0.5, 30~60 0.6) — 부산 조례 강화·완화 확인'; hh += n; resGfa += a; }
      else if (U.res === 'ot') { const byA = Math.ceil(n * unit / (unit <= 85 ? 85 : 70)); r.park = Math.max(byA, Math.ceil(n * (unit <= 30 ? 0.5 : 1))); r.parkWhy = '오피스텔: 1호실=1세대, 주택건설기준 제27조① + 부산 별표7 제5호'; otRooms += n; }
      else { r.park = Math.ceil(a / (+st.park_stay || 134)); r.parkWhy = `숙박 ${st.park_stay || 134}㎡당 1대 (부산 별표7)`; }
      r.saleA = null; r.rev = 0;   // 계약면적은 지하 배분 뒤 계산
    } else if (U.hotel) {
      const k = Math.floor(a / (+f.gfaKey || 55)); r.n = k; keys += k;
      r.park = Math.ceil(a / (+st.park_stay || 134)); r.parkWhy = `숙박 ${st.park_stay || 134}㎡당 1대 (부산 별표7)`;
      if (f.hotelMode === 'run') { const room = k * f.adr * (f.occ / 100) * 365, tot = room / (f.roomShare / 100), noi = tot * (f.gop / 100) * 0.9; r.noi = noi; r.rev = noi / (f.cap / 100); r.how = `객실 ${k}실 × ADR ${f.adr}만원 × 점유 ${f.occ}% → 연매출 ${eok(tot)} · NOI ${eok(noi)} ÷ Cap ${f.cap}%`; }
      else { r.rev = k * f.keyPrice; r.how = `객실 ${k}실 × 객실당 ${n0(f.keyPrice)}만원`; }
    } else {
      r.park = Math.ceil(a / (+st[U.park] || 134)); r.parkWhy = `${st[U.park] || 134}㎡당 1대 (부산 별표7 · 설정값)`;
      r.saleA = null; r.rev = 0;
    }
    park += r.park || 0;
    return r;
  });
  // 지하: 주차 + 기계·전기실
  const ugGfa = park * f.perStall + gfa * f.mech / 100;
  const ugFloors = A ? Math.ceil(ugGfa / (A * f.ugBcr / 100)) : 0;
  // 계약면적 = 지상 면적 + 지하 배분 (오피스텔·상가 등)
  parts.forEach(r => {
    if (r.saleA === null) { r.saleA = r.a + (gfa ? ugGfa * r.a / gfa : 0); r.rev = r.saleA / PY * r.price; if (r.n && USES[r.use] && USES[r.use].res === 'ot') { /* 실당 */ } }
    rev += r.rev; cost += r.a / PY * r.c;
  });
  const costUG = ugGfa / PY * f.costUG;
  const build = cost + costUG;
  // 토지
  const land = +f.landTotal > 0 ? +f.landTotal : (+f.landPy || 0) * A / PY;
  const landTax = land * f.landTax / 100, landEtc = land * f.landEtc / 100;
  // 부담금
  const school = hh >= 300 ? resRev * 0.008 : 0;   // 학교용지 확보 등에 관한 특례법: 300세대 이상, 공동주택 분양가격 × 8/1000
  const metroOn = hh >= 20 && +f.stdCost > 0;
  const metro = metroOn ? (+f.stdCost / 10000) * 0.02 * resGfa * 0.5 : 0;   // 표준건축비(원/㎡) × 부과율 2%(지방) × 주택 연면적 × 도시지역 50% 경감 — 공제 전
  const sewer = (+f.sewer || 0) * (hh + otRooms);
  // 사업비
  const C = [];
  const push = (grp, name, how, v) => C.push({ grp, name, how, v: Math.round(v) });
  push('토지', '토지비', +f.landTotal > 0 ? '총액 입력' : `${n0(f.landPy)}만원/평 × ${n1(A / PY)}평`, land);
  push('토지', '취득세 등', `토지비 × ${f.landTax}%`, landTax);
  push('토지', '중개·법무 등', `토지비 × ${f.landEtc}%`, landEtc);
  push('공사', '지상 공사비', parts.map(r => `${r.use} ${n0(r.a / PY)}평×${n0(r.c)}`).join(' · '), cost);
  push('공사', '지하 공사비', `${n0(ugGfa)}㎡(지하 ${ugFloors}층) × ${n0(f.costUG)}만원/평`, costUG);
  push('공사', '예비비', `공사비 × ${f.reserve}%`, build * f.reserve / 100);
  push('용역', '설계비', `공사비 × ${f.design}%`, build * f.design / 100);
  push('용역', '감리비', `공사비 × ${f.super}%`, build * f.super / 100);
  push('부담금', '학교용지부담금', hh >= 300 ? `공동주택 분양가 × 0.8% (${hh}세대 ≥ 300)` : `${hh}세대 — 300세대 미만 대상 아님`, school);
  push('부담금', '광역교통시설부담금', hh >= 20 ? (metroOn ? `표준건축비 × 2% × 주택연면적 × 50%(도시지역 경감), 공제 전` : '표준건축비(국토부 고시) 입력 시 계산') : '20세대 미만 대상 아님', metro);
  push('부담금', '상하수도 원인자부담금 등', `세대·실당 ${n0(f.sewer)}만원 (관할 확인)`, sewer);
  push('분양', 'MH·광고', `매출 × ${f.mh}%`, rev * f.mh / 100);
  push('분양', '분양대행', `매출 × ${f.agent}%`, rev * f.agent / 100);
  push('분양', '보증·신탁 수수료', `매출 × ${f.trust}%`, rev * f.trust / 100);
  push('제세', '보존등기·취득세(신축)', `공사비 × ${f.regTax}%`, build * f.regTax / 100);
  push('관리', '일반관리비', `매출 × ${f.gen}%`, rev * f.gen / 100);
  const floorsMax = Math.max(0, ...R.blocks.map(x => x.floorsH || 0));
  const buildMon = Math.round(6 + Math.max(floorsMax, 10) * 0.8 + ugFloors * 1.5);
  const bridge = land * f.bridgeLtv / 100 * f.bridgeRate / 100 * f.bridgeMon / 12;
  const pfLimit = build * f.pfLtv / 100, pf = pfLimit * f.pfRate / 100 * buildMon / 12 * 0.5 + pfLimit * f.pfFee / 100;
  push('금융', '브릿지 이자', `토지비 × ${f.bridgeLtv}% × ${f.bridgeRate}% × ${f.bridgeMon}개월`, bridge);
  push('금융', '본PF 이자·수수료', `공사비 × ${f.pfLtv}% × ${f.pfRate}% × 공사 ${buildMon}개월 × 평균잔액 50% + 취급 ${f.pfFee}%`, pf);
  const total = C.reduce((t, x) => t + x.v, 0), profit = rev - total;
  // 손익분기 주거 분양가 (다른 조건 고정)
  const resPart = parts.find(r => USES[r.use] && USES[r.use].res === true);
  let bep = null;
  if (resPart && resPart.saleA && resPart.price) {   // 이익은 주거 분양가에 대해 선형: 변동비(분양경비·관리·학교용지) 비율만큼 덜 늘어남
    const k = resPart.saleA / PY, vr = (f.mh + f.agent + f.trust + f.gen) / 100 + (hh >= 300 ? 0.008 : 0);
    bep = resPart.price - (rev - C.reduce((t, x) => t + x.v, 0)) / (k * (1 - vr));
  }
  return { gfa, ugGfa, ugFloors, park, hh, otRooms, keys, parts, rev, C, total, profit, margin: rev ? profit / rev * 100 : 0, onCost: total ? profit / total * 100 : 0, land, build, buildMon, bep, perPy: total / ((gfa + ugGfa) / PY), mode };
}
function sens(p, settings, R, mode) {
  const d = dv(p), keep = JSON.stringify(d.mix), out = [];
  const steps = [-10, -5, 0, 5, 10];
  steps.forEach(dp => { const row = []; steps.forEach(dc => {
    d.mix.forEach(m => { const U = USES[m.use] || {}; m._p = m.price; m._c = m.cost; m.price = (+m.price || U.price) * (1 + dp / 100); m.cost = (+m.cost || U.cost) * (1 + dc / 100); });
    const f0 = d.f.costUG; d.f.costUG = f0 * (1 + dc / 100);
    row.push(feas(p, settings, R, mode).margin);
    d.f.costUG = f0; d.mix = JSON.parse(keep);
  }); out.push(row); });
  return { steps, out };
}

// ---------- 화면 ----------
const inp = (path, v, w, step, ph) => `<input class="fi" data-dv="${path}" value="${h(v == null ? '' : v)}" ${step !== false ? `type="number" step="${step || 'any'}" inputmode="decimal"` : ''} placeholder="${h(ph || '')}" style="${w ? 'width:' + w + 'px;' : ''}display:inline-block;margin:0;min-height:36px;padding:6px 8px;font-size:14px;border-radius:9px">`;
const tag = (k, t) => `<span class="chip ${k}">${t}</span>`;
const JUDGE = { ok: '적합', chk: '확인', no: '불가' };
function head(title, sub) { return `<div class="ttl"><h3>${title}</h3>${sub || ''}</div>`; }
function kpis(list) { return `<div class="kpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0 0 14px">${list.map(([l, v, s]) => `<div class="card" style="padding:12px 14px;margin:0"><div class="sample" style="margin:0">${l}</div><div style="font-size:22px;font-weight:700;margin-top:4px">${v}</div>${s ? `<div class="sample" style="margin:2px 0 0">${s}</div>` : ''}</div>`).join('')}</div>`; }

function kindChips(p) {
  const d = dv(p);
  return `<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:12px">${Object.entries(KIND_NAMES).map(([k, l]) => `<button class="chip${d.kind === k ? ' on' : ''}" data-dvkind="${k}">${l}</button>`).join('')}</div>`;
}

function bonusPage(p, c) {
  const d = dv(p), R = bonus(p, 'max'), z = p.zone || '';
  let html = kindChips(p);
  html += kpis([
    ['기준 용적률', pct(R.blocks[0] ? R.blocks[0].base : 0), R.blocks[0] ? R.blocks[0].basis : ''],
    ['최대 용적률(완화)', pct(R.blocks[0] ? R.blocks[0].far : 0), '인센티브 합산'],
    ['기준 지상 연면적', n0(R.gfaBase) + '㎡', n0(R.gfaBase / PY) + '평'],
    ['최대 지상 연면적', n0(R.gfaMax) + '㎡', n0(R.gfaMax / PY) + '평'],
    ['허용 높이', R.blocks[0] && R.blocks[0].H ? n1(R.blocks[0].H) + 'm' : '가로구역 높이 입력', R.blocks[0] && R.blocks[0].floorsH ? `약 ${R.blocks[0].floorsH}층 (1층 ${d.f1H}m + 기준층 ${d.floorH}m)` : '']
  ]);
  html += `<div class="card">${head('블록 · 높이', `<button class="btn g" data-dvadd="blocks">+ 블록</button>${g.DLS.rst ? g.DLS.rst('dv.blocks,dv.inc,dv.floorH,dv.f1H,dv.planBcr', '블록·완화 입력') : ''}`)}
    <p class="sample" style="margin:0 0 8px">블록마다 대지면적과 가로구역별(지구단위) 기준·최고높이를 넣으세요. 공개공지는 조경면적을 뺀 면적, 공공시설 제공은 기부채납 부지 면적입니다.</p>
    <div class="scroll"><table class="kbt"><thead><tr><th>블록</th><th>대지면적(㎡)</th><th>기준높이(m)</th><th>최고높이(m)</th><th>공개공지(㎡)</th><th>공공시설 제공(㎡)</th><th></th></tr></thead><tbody>
    ${d.blocks.map((b, i) => `<tr><td>${inp(`blocks.${i}.name`, b.name, 90, false)}</td><td>${inp(`blocks.${i}.area`, b.area, 100)}</td><td>${inp(`blocks.${i}.hStd`, b.hStd, 70)}</td><td>${inp(`blocks.${i}.hMax`, b.hMax, 70)}</td><td>${inp(`blocks.${i}.opsp`, b.opsp, 80)}</td><td>${inp(`blocks.${i}.pub`, b.pub, 80)}</td><td><button class="chip" data-dvdel="blocks.${i}">삭제</button></td></tr>`).join('')}
    </tbody></table></div>
    <div class="row" style="gap:12px;flex-wrap:wrap;margin-top:10px;align-items:center">
      <label class="sample">1층 층고 ${inp('f1H', d.f1H, 60)} m</label><label class="sample">기준층 층고 ${inp('floorH', d.floorH, 60)} m</label>
      <label class="sample">녹색·에너지 완화 ${inp('inc.green', d.inc.green, 60)} % (≤15)</label>
      <label class="sample">사회복지시설 기부 ${inp('inc.welfare', d.inc.welfare, 80)} ㎡</label>
      <button class="chip${d.inc.dupa ? ' on' : ''}" data-dvtog="inc.dupa">지구단위계획구역</button>
      ${/준주거|상업|공업/.test(z) ? `<button class="chip${d.inc.park25 ? ' on' : ''}" data-dvtog="inc.park25">공원·광장 접 / 25m 도로 20m 접</button>` : ''}
    </div>
    ${isCom(z) ? `<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line)"><b>상업지역 주거복합 (조례 별표21)</b> <button class="chip${d.inc.use21 ? ' on' : ''}" data-dvtog="inc.use21">적용</button>
      <div class="row" style="gap:12px;flex-wrap:wrap;margin-top:8px;align-items:center"><label class="sample">공개공지 α ${inp('inc.alpha', d.inc.alpha, 60)} (상부개방 1.5·폐쇄 1.0)</label><label class="sample">하향건폐율 ${inp('inc.iBcr', d.inc.iBcr, 60)} %p</label><label class="sample">조경 상향 ${inp('inc.iLand', d.inc.iLand, 60)} %p</label>
      <button class="chip${d.inc.iBlock ? ' on' : ''}" data-dvtog="inc.iBlock">블록개발 +30%</button><button class="chip${d.inc.iFlex ? ' on' : ''}" data-dvtog="inc.iFlex">가변형 구조 +30%</button><button class="chip${d.inc.iStreet ? ' on' : ''}" data-dvtog="inc.iStreet">가로 연계 +10%</button></div></div>` : ''}
  </div>`;
  R.blocks.forEach(x => {
    html += `<div class="card" style="margin-top:14px">${head(`${h(x.b.name)} — 용적률 ${pct(x.base)} → ${pct(x.far)}`, tag('ok', `지상 ${n0(x.gfa)}㎡`))}
      <table class="kbt"><thead><tr><th>항목</th><th>근거·산식</th><th style="text-align:right">용적률 가산</th><th>판단</th></tr></thead><tbody>
      <tr><td>기준 용적률</td><td>${h(x.basis)}</td><td style="text-align:right">${pct(x.base)}</td><td>${tag('ok', '적용')}</td></tr>
      ${x.items.map(it => `<tr><td>${h(it.name)}</td><td>${h(it.note)}</td><td style="text-align:right">${it.d ? '+' + pct(it.d) : '-'}</td><td>${tag(it.k, JUDGE[it.k])}</td></tr>`).join('') || '<tr><td colspan="4" class="sample">적용한 인센티브가 없습니다. 위에서 공개공지·공공시설 제공·녹색건축 등을 넣으세요.</td></tr>'}
      <tr><td><b>최대 용적률</b></td><td>건폐율 ${pct(x.bcr)} (기준 ${pct(x.bcr0)}, 조례 제49조①) · 높이 ${x.H ? n1(x.H) + 'm' : '-'}${x.b.hMax ? ` (최고 ${x.b.hMax}m 이내)` : ''}</td><td style="text-align:right"><b>${pct(x.far)}</b></td><td></td></tr>
      </tbody></table>
      ${x.floorsH ? `<p class="sample" style="margin:8px 0 0">높이 ${n1(x.H)}m로 약 ${x.floorsH}층 — 최대 연면적을 다 쓰려면 층당 평균 ${n0(x.need)}㎡ (대지의 ${pct(x.need / (x.A || 1) * 100)}) 필요. 허용 건폐율 ${pct(x.bcr)} = ${n0(x.A * x.bcr / 100)}㎡ ${x.need > x.A * x.bcr / 100 ? '→ <b style="color:var(--warn)">높이 안에서 용적률을 다 못 씀</b>' : '→ 높이 안에서 소화 가능'} (공동주택은 채광·인동 이격으로 실제 바닥면적이 더 줄 수 있음)</p>` : ''}
      <p class="sample" style="margin:6px 0 0">인센티브 중첩 적용과 높이 완화 중첩(건축법 제60조④)은 건축위원회·도시계획위원회 심의로 정해집니다. 지구단위계획이 있으면 그 계획의 인센티브 기준이 우선합니다.</p></div>`;
  });
  return html;
}

function aptPage(p, c) {
  const d = dv(p), R = bonus(p, 'max'), F = feas(p, null, R, 'max'), z = p.zone || '', rows = aptChecks(p, R);
  d.pairs = Array.isArray(d.pairs) && d.pairs.length ? d.pairs : [{ name: '101–102동', type: 'face', hi: 60, lo: 60, dist: '' }];
  let html = kindChips(p);
  html += kpis([['예상 세대수', n0(F.hh) + '세대', '최대 연면적 기준'], ['오피스텔', n0(F.otRooms) + '실', ''], ['법정 주차', n0(F.park) + '대', `지하 ${F.ugFloors}층 (${n0(F.ugGfa)}㎡)`], ['주민공동시설', F.hh >= 100 ? n0(F.hh >= 1000 ? 500 + 2 * F.hh : 2.5 * F.hh) + '㎡ 이상' : '100세대 미만 해당 없음', '주택건설기준 제55조의2']]);
  html += `<div class="card">${head('공동주택 높이·이격 기준', tag('chk', z || '용도지역'))}<table class="kbt"><tbody>${rows.map(r => `<tr><td style="width:150px"><b>${h(r.item)}</b><br><small>${h(r.law)}</small></td><td>${h(r.val)}</td><td>${tag(r.k, JUDGE[r.k])}</td></tr>`).join('')}</tbody></table></div>`;
  if (lightApplies(z)) {
    const renew = !!d.renew;
    html += `<div class="card" style="margin-top:14px">${head('인동거리 계산기', `<button class="chip${renew ? ' on' : ''}" data-dvtog="renew">정비사업(0.8배)</button><button class="btn g" data-dvadd="pairs">+ 마주보는 동</button>${g.DLS.rst ? g.DLS.rst('dv.pairs,dv.renew', '인동거리 계산기') : ''}`)}
      <div class="scroll"><table class="kbt"><thead><tr><th>구간</th><th>배치</th><th>높은 동(m)</th><th>낮은 동(m)</th><th>계획 거리(m)</th><th>필요 거리</th><th>판단</th><th></th></tr></thead><tbody>
      ${d.pairs.map((q, i) => { const s = spacing(q.type, +q.hi || 0, +q.lo || 0, renew), ok = +q.dist ? +q.dist >= s.need - 1e-9 : null; return `<tr><td>${inp(`pairs.${i}.name`, q.name, 100, false)}</td><td><select class="fi" style="display:inline-block;margin:0;min-height:36px;padding:6px 8px;width:auto;font-size:14px;border-radius:9px" data-dv="pairs.${i}.type">${[['face', '창면–창면'], ['ns', '남북(높은 동 개구부→낮은 동)'], ['fac', '동–부대·복리시설'], ['wall', '창 없는 벽–측벽'], ['side', '측벽–측벽']].map(([k, l]) => `<option value="${k}"${q.type === k ? ' selected' : ''}>${l}</option>`).join('')}</select></td><td>${inp(`pairs.${i}.hi`, q.hi, 70)}</td><td>${inp(`pairs.${i}.lo`, q.lo, 70)}</td><td>${inp(`pairs.${i}.dist`, q.dist, 70)}</td><td>${n1(s.need)}m<br><small>${h(s.why)}</small></td><td>${ok === null ? '-' : tag(ok ? 'ok' : 'no', ok ? '적합' : '부족')}</td><td><button class="chip" data-dvdel="pairs.${i}">삭제</button></td></tr>`; }).join('')}
      </tbody></table></div>
      <p class="sample" style="margin:8px 0 0">채광 방향 이격: 창 있는 벽면에서 인접대지경계선까지 높이의 1/${lightK(z)} 이상 (${z}). 모든 세대가 동지 9~15시 연속 2시간 일조를 확보하면 인동거리는 그 거리로 할 수 있습니다 (일조 시뮬레이션 필요).</p></div>`;
  }
  // 인허가 경로
  const resGfa = F.parts.filter(r => USES[r.use] && (USES[r.use].res === true || USES[r.use].res === 'dh')).reduce((t, r) => t + r.a, 0), resRatio = F.gfa ? resGfa / F.gfa * 100 : 0;
  const nonRes = F.parts.filter(r => !(USES[r.use] && (USES[r.use].res === true || USES[r.use].res === 'dh'))).reduce((t, r) => t + r.a, 0);
  const exempt = /준주거|상업/.test(z) && !/유통상업/.test(z) && F.hh < 300 && resRatio < 90;
  const L = [];
  L.push(['인허가 경로', '주택법 제15조 · 시행령 제27조④1', F.hh < 30 ? '30세대 미만 — 건축허가' : exempt ? `준주거·상업지역 300세대 미만(${F.hh}) + 주택 연면적 ${pct(resRatio)} (90% 미만) → 사업계획승인 제외, 건축허가` : `주택건설사업계획승인 대상 (${F.hh}세대${/준주거|상업/.test(z) ? `, 주택비율 ${pct(resRatio)}` : ''})`, 'chk']);
  L.push(['학교용지부담금', '학교용지 확보 등에 관한 특례법', F.hh >= 300 ? `${F.hh}세대 — 공동주택 분양가격 × 8/1000` : `${F.hh}세대 — 300세대 미만 부과 대상 아님 (30세대 이상은 교육감 통보)`, F.hh >= 300 ? 'chk' : 'ok']);
  L.push(['광역교통시설부담금', '대도시권 광역교통 관리에 관한 특별법 제11조', F.hh >= 20 ? '부산권 대상 — 표준건축비 × 부과율(지방 2%, 조례로 ±50%) × 건축연면적 − 공제, 도시지역 50% 경감' : '20세대 미만 대상 아님', F.hh >= 20 ? 'chk' : 'ok']);
  L.push(['건축물 분양', '건축물의 분양에 관한 법률 제3조 · 시행령 제2조', `비주택 분양 바닥면적 ${n0(nonRes)}㎡${nonRes >= 3000 ? ' (3천㎡ 이상 → 분양신고)' : ''} · 오피스텔 ${F.otRooms}실${F.otRooms >= 30 ? ' (30실 이상 → 분양신고)' : ''} — 주택은 주택법·공급규칙`, nonRes >= 3000 || F.otRooms >= 30 ? 'chk' : 'ok']);
  L.push(['주차', '주택건설기준 제27조① · 부산 주차장조례 별표7 제5호', F.parts.map(r => `${r.use} ${n0(r.park)}대 (${h(r.parkWhy)})`).join(' / '), 'chk']);
  L.push(['주민공동시설', '주택건설기준 제55조의2', F.hh >= 100 ? `${n0(F.hh >= 1000 ? 500 + 2 * F.hh : 2.5 * F.hh)}㎡ 이상 (부산 조례로 ±1/4 범위 조정 확인) · ${F.hh >= 500 ? '경로당·놀이터·어린이집·운동시설·작은도서관·돌봄센터' : F.hh >= 300 ? '경로당·놀이터·어린이집' : F.hh >= 150 ? '경로당·놀이터' : '필수 시설 없음'}` : '100세대 미만 해당 없음', F.hh >= 100 ? 'chk' : 'ok']);
  const pubUse = F.parts.filter(r => /판매|업무|호텔|숙박/.test(r.use)).reduce((t, r) => t + r.a, 0);
  L.push(['공개공지 의무', '건축법 제43조 · 영 제27조의2 · 부산 건축조례 제48조', pubUse >= 5000 ? `판매·업무·숙박 ${n0(pubUse)}㎡ → 대지의 ${pubUse >= 20000 ? 10 : pubUse >= 10000 ? 8 : 5}% 이상` : `해당 용도 ${n0(pubUse)}㎡ — 5천㎡ 미만 의무 아님 (자발적 설치 시 완화 가능)`, pubUse >= 5000 ? 'chk' : 'ok']);
  L.push(['그 밖에 확인', '-', '교통영향평가·경관심의·건축위원회 심의·소방 성능위주설계·에너지 절약계획·녹색건축 인증·지구단위계획 지침 — 규모별 대상 여부 확인', 'chk']);
  html += `<div class="card" style="margin-top:14px">${head('인허가 · 부담금 · 분양', '')}<table class="kbt"><tbody>${L.map(r => `<tr><td style="width:150px"><b>${h(r[0])}</b><br><small>${h(r[1])}</small></td><td>${r[2]}</td><td>${tag(r[3], JUDGE[r[3]])}</td></tr>`).join('')}</tbody></table></div>`;
  return html;
}

function feasPage(p, c) {
  const d = dv(p), f = d.f, S = c.settings, R = bonus(p, 'max');
  const runs = d.scen.map(s => ({ s, F: feas(p, S, R, s.mode === 'base' ? 'base' : s.mode === 'max' ? 'max' : (+s.far ? R.area * +s.far / 100 : 'max')) }));
  const F = runs[d.sel || 0] ? runs[d.sel || 0].F : runs[0].F;
  let html = kindChips(p);
  html += `<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:12px">${runs.map((r, i) => `<button class="chip${(d.sel || 0) === i ? ' on' : ''}" data-dvsel="${i}">${h(r.s.name)}</button>`).join('')}</div>`;
  html += kpis([['총매출', eok(F.rev), `지상 ${n0(F.gfa)}㎡`], ['총사업비', eok(F.total), `연면적 평당 ${n0(F.perPy)}만원`], ['세전이익', eok(F.profit), ''], ['매출 대비 이익률', pct(F.margin), `사업비 대비 ${pct(F.onCost)}`], ['세대·실', `${n0(F.hh)}세대${F.otRooms ? ` · ${n0(F.otRooms)}실` : ''}${F.keys ? ` · ${n0(F.keys)}객실` : ''}`, `주차 ${n0(F.park)}대 · 지하 ${F.ugFloors}층`], F.bep ? ['손익분기 주거 분양가', n0(F.bep) + '만원/평', '다른 조건 고정'] : ['공사기간', F.buildMon + '개월', '']]);
  // 시나리오 비교
  html += `<div class="card">${head('시나리오 비교', `<button class="btn g" data-dvadd="scen">+ 시나리오</button>${g.DLS.rst ? g.DLS.rst('dv.scen', '시나리오') : ''}`)}<div class="scroll"><table class="kbt"><thead><tr><th></th>${runs.map((r, i) => `<th>${inp(`scen.${i}.name`, r.s.name, 190, false)} <button class="chip" data-dvdel="scen.${i}" title="이 시나리오 삭제">×</button><br><select class="fi" style="display:inline-block;margin:0;min-height:36px;padding:6px 8px;width:auto;font-size:14px;border-radius:9px" data-dv="scen.${i}.mode">${[['base', '기준 용적률'], ['max', '완화 최대'], ['far', '직접 입력']].map(([k, l]) => `<option value="${k}"${r.s.mode === k ? ' selected' : ''}>${l}</option>`).join('')}</select>${r.s.mode === 'far' ? ` ${inp(`scen.${i}.far`, r.s.far, 70)}%` : ''}</th>`).join('')}</tr></thead><tbody>
    ${[['지상 연면적', r => n0(r.gfa) + '㎡'], ['세대 / 실 / 객실', r => `${n0(r.hh)} / ${n0(r.otRooms)} / ${n0(r.keys)}`], ['주차 · 지하', r => `${n0(r.park)}대 · B${r.ugFloors}`], ['총매출', r => eok(r.rev)], ['토지비', r => eok(r.land)], ['공사비(지상+지하)', r => eok(r.build)], ['총사업비', r => eok(r.total)], ['세전이익', r => `<b>${eok(r.profit)}</b>`], ['이익률(매출)', r => `<b>${pct(r.margin)}</b>`]].map(([l, fn]) => `<tr><td>${l}</td>${runs.map(r => `<td>${fn(r.F)}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div></div>`;
  // 용도 구성
  html += `<div class="card" style="margin-top:14px">${head('용도 구성 · 분양가 · 공사비', `<button class="btn g" data-dvadd="mix">+ 용도</button>${g.DLS.rst ? g.DLS.rst('dv.mix,dv.units', '용도 구성·평형') : ''}`)}
    <div class="scroll"><table class="kbt"><thead><tr><th>용도</th><th>지상 비율(%)</th><th>전용률(%)</th><th>분양가(만원/평)</th><th>공사비(만원/평)</th><th>면적·수량</th><th style="text-align:right">매출</th><th></th></tr></thead><tbody>
    ${d.mix.map((m, i) => { const r = F.parts[i] || {}; const U = USES[m.use] || {}; return `<tr><td><select class="fi" style="display:inline-block;margin:0;min-height:36px;padding:6px 8px;width:auto;font-size:14px;border-radius:9px" data-dv="mix.${i}.use">${Object.keys(USES).map(k => `<option${m.use === k ? ' selected' : ''}>${k}</option>`).join('')}</select></td><td>${inp(`mix.${i}.pct`, m.pct, 60)}</td><td>${U.hotel ? '-' : inp(`mix.${i}.eff`, m.eff, 60)}</td><td>${U.hotel ? '<small>아래 호텔 수익</small>' : inp(`mix.${i}.price`, m.price, 80)}<br><small>${U.basis || ''}</small></td><td>${inp(`mix.${i}.cost`, m.cost, 70)}</td><td><small>${n0(r.a)}㎡${r.n ? ` · ${n0(r.n)}${U.res === true ? '세대' : U.hotel ? '객실' : '실'}` : ''}${r.saleA ? ` · 분양 ${n0(r.saleA / PY)}평` : ''}${r.how ? '<br>' + h(r.how) : ''}</small></td><td style="text-align:right">${eok(r.rev)}</td><td><button class="chip" data-dvdel="mix.${i}">삭제</button></td></tr>`; }).join('')}
    </tbody></table></div>
    ${d.mix.some(m => USES[m.use] && USES[m.use].res === true) ? `<div style="margin-top:12px"><b>아파트 평형 구성</b> <button class="btn g" data-dvadd="units" style="min-height:32px;padding:4px 10px">+ 평형</button>
      <div class="row" style="gap:10px;flex-wrap:wrap;margin-top:6px">${d.units.map((u, i) => `<span class="card" style="padding:6px 10px;margin:0">전용 ${inp(`units.${i}.ex`, u.ex, 60)}㎡ · 비율 ${inp(`units.${i}.r`, u.r, 50)}% <button class="chip" data-dvdel="units.${i}">×</button></span>`).join('')}</div>
      <p class="sample" style="margin:6px 0 0">${(F.parts.find(r => USES[r.use] && USES[r.use].res === true) || { mixN: [] }).mixN.map(u => `${u.ex}㎡ ${u.n}세대(공급 ${n1(u.sup)}㎡)`).join(' · ')} — 기타공용(커뮤니티·관리) ${f.comm}% 제외 후 산정</p></div>` : ''}
    ${d.mix.some(m => m.use === '호텔') ? `<div style="margin-top:12px"><b>호텔 수익</b> <button class="chip${f.hotelMode === 'sell' ? ' on' : ''}" data-dvset="f.hotelMode=sell">분양형</button><button class="chip${f.hotelMode === 'run' ? ' on' : ''}" data-dvset="f.hotelMode=run">운영 후 매각</button>
      <div class="row" style="gap:12px;flex-wrap:wrap;margin-top:6px"><label class="sample">객실당 연면적 ${inp('f.gfaKey', f.gfaKey, 60)}㎡</label>${f.hotelMode === 'sell' ? `<label class="sample">객실당 분양가 ${inp('f.keyPrice', f.keyPrice, 80)}만원</label>` : `<label class="sample">ADR ${inp('f.adr', f.adr, 60)}만원</label><label class="sample">점유율 ${inp('f.occ', f.occ, 50)}%</label><label class="sample">객실매출 비중 ${inp('f.roomShare', f.roomShare, 50)}%</label><label class="sample">GOP ${inp('f.gop', f.gop, 50)}%</label><label class="sample">Cap rate ${inp('f.cap', f.cap, 50)}%</label>`}</div></div>` : ''}
  </div>`;
  // 사업비
  const grp = [...new Set(F.C.map(x => x.grp))];
  html += `<div class="card" style="margin-top:14px">${head('사업수지표', tag(F.margin >= 10 ? 'ok' : F.margin >= 5 ? 'chk' : 'no', `이익률 ${pct(F.margin)}`))}
    <div class="scroll"><table class="kbt"><thead><tr><th>구분</th><th>항목</th><th>산식</th><th style="text-align:right">금액(만원)</th><th style="text-align:right">비중</th></tr></thead><tbody>
    <tr><td><b>매출</b></td><td>분양·매각 수입</td><td>${F.parts.map(r => `${r.use} ${eok(r.rev)}`).join(' · ')}</td><td style="text-align:right"><b>${n0(F.rev)}</b></td><td></td></tr>
    ${grp.map(gn => F.C.filter(x => x.grp === gn).map((x, j) => `<tr><td>${j ? '' : gn}</td><td>${h(x.name)}</td><td><small>${h(x.how)}</small></td><td style="text-align:right">${n0(x.v)}</td><td style="text-align:right">${F.total ? pct(x.v / F.total * 100) : '-'}</td></tr>`).join('')).join('')}
    <tr><td><b>합계</b></td><td>총사업비</td><td></td><td style="text-align:right"><b>${n0(F.total)}</b></td><td></td></tr>
    <tr><td><b>이익</b></td><td>세전이익</td><td>매출 − 사업비 (법인세·시행이윤 배분 전)</td><td style="text-align:right"><b>${n0(F.profit)}</b></td><td style="text-align:right">${pct(F.margin)}</td></tr>
    </tbody></table></div></div>`;
  // 가정값
  const fld = (k, l, w) => `<label class="sample" style="display:flex;gap:6px;align-items:center">${l} ${inp('f.' + k, f[k], w || 70)}</label>`;
  html += `<div class="card" style="margin-top:14px">${head('가정값', '<span class="sample">모두 고칠 수 있습니다 · 법정 비율은 근거 표시</span>' + (g.DLS.rst ? g.DLS.rst(Object.keys(f).filter(k => !/^land(Py|Total)$/.test(k)).map(k => 'dv.f.' + k).join(','), '가정값(토지가 제외)') : ''))}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px">
    ${fld('landPy', '토지 평당가(만원)', 90)}${fld('landTotal', '또는 토지 총액(만원)', 110)}${fld('landTax', '토지 취득세 등(%)')}${fld('landEtc', '중개·법무(%)')}
    ${fld('comm', '기타공용 비율(%)')}${fld('perStall', '주차 1대당 지하면적(㎡)')}${fld('mech', '기계·전기실(지상의 %)')}${fld('ugBcr', '지하 굴착 비율(대지의 %)')}${fld('costUG', '지하 공사비(만원/평)')}
    ${fld('design', '설계비(%)')}${fld('super', '감리비(%)')}${fld('reserve', '예비비(%)')}${fld('regTax', '보존등기·취득세(%)')}
    ${fld('mh', 'MH·광고(%)')}${fld('agent', '분양대행(%)')}${fld('trust', '보증·신탁(%)')}${fld('gen', '일반관리비(%)')}
    ${fld('bridgeLtv', '브릿지 LTV(%)')}${fld('bridgeRate', '브릿지 금리(%)')}${fld('bridgeMon', '브릿지 기간(개월)')}${fld('pfLtv', '본PF 비율(공사비 %)')}${fld('pfRate', '본PF 금리(%)')}${fld('pfFee', 'PF 취급수수료(%)')}
    ${fld('stdCost', '표준건축비(원/㎡, 광역교통)', 110)}${fld('sewer', '원인자부담금(세대당 만원)')}
    </div></div>`;
  // 민감도
  const M = sens(p, S, R, runs[d.sel || 0] ? runs[d.sel || 0].F.mode : 'max');
  html += `<div class="card" style="margin-top:14px">${head('민감도 — 매출 대비 이익률', '')}<div class="scroll"><table class="kbt" style="text-align:center"><thead><tr><th>분양가 ＼ 공사비</th>${M.steps.map(s => `<th>${s > 0 ? '+' : ''}${s}%</th>`).join('')}</tr></thead><tbody>
    ${M.out.map((row, i) => `<tr><th>${M.steps[i] > 0 ? '+' : ''}${M.steps[i]}%</th>${row.map(v => `<td style="background:${v >= 10 ? 'var(--okbg)' : v >= 5 ? 'var(--chkbg)' : 'var(--nobg)'}">${pct(v)}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div><p class="sample" style="margin:8px 0 0">초록 10% 이상 · 노랑 5~10% · 빨강 5% 미만. 분양가·공사비 단가와 금융 조건은 지역 시세·시공사 견적으로 바꿔 넣으세요.</p></div>`;
  return html;
}

// 보고서 한 장
function report(p, c) {
  const d = dv(p), R = bonus(p, 'max'), runs = d.scen.map(s => ({ s, F: feas(p, c.settings, R, s.mode === 'base' ? 'base' : s.mode === 'max' ? 'max' : (+s.far ? R.area * +s.far / 100 : 'max')) }));
  return `<table class="pt"><tr><th>구분</th>${runs.map(r => `<th>${h(r.s.name)}</th>`).join('')}</tr>
    ${[['지상 연면적', r => n0(r.gfa) + '㎡'], ['세대·실', r => `${n0(r.hh)}세대${r.otRooms ? ` · ${n0(r.otRooms)}실` : ''}${r.keys ? ` · ${n0(r.keys)}객실` : ''}`], ['주차·지하', r => `${n0(r.park)}대 · 지하 ${r.ugFloors}층`], ['총매출', r => eok(r.rev)], ['총사업비', r => eok(r.total)], ['세전이익', r => eok(r.profit)], ['이익률(매출)', r => pct(r.margin)]].map(([l, fn]) => `<tr><th>${l}</th>${runs.map(r => `<td class="n">${fn(r.F)}</td>`).join('')}</tr>`).join('')}</table>
    <table class="pt mt"><tr><th>블록</th><th>기준 → 최대 용적률</th><th>높이</th><th>적용 인센티브</th></tr>${R.blocks.map(x => `<tr><td>${h(x.b.name)}</td><td>${pct(x.base)} → ${pct(x.far)}</td><td>${x.H ? n1(x.H) + 'm' : '-'}</td><td>${x.items.filter(i => i.d).map(i => h(i.name)).join(', ') || '-'}</td></tr>`).join('')}</table>
    <p class="pcap">분양가·공사비·금융 조건은 가정값입니다. 법정 부담금은 원문 기준이며 공제·감면은 관할 확인.</p>`;
}

// ---------- 입력 처리 ----------
function setPath(o, path, v) { const k = path.split('.'); let t = o; for (let i = 0; i < k.length - 1; i++) { t = t[isNaN(k[i]) ? k[i] : +k[i]]; if (t == null) return; } t[k[k.length - 1]] = v; }
function getPath(o, path) { return path.split('.').reduce((t, k) => t == null ? t : t[isNaN(k) ? k : +k], o); }
function init(ctx) {
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-dv]'); if (!el) return;
    const p = ctx.current(); if (!p) return; const d = dv(p), path = el.dataset.dv;
    let v = el.value; if (el.type === 'number') v = v === '' ? '' : +v;
    setPath(d, path, v);
    const m = path.match(/^mix\.(\d+)\.use$/); if (m) { const U = USES[v] || {}; Object.assign(d.mix[+m[1]], { eff: U.eff, price: U.price, cost: U.cost }); }
    p.updated = new Date().toISOString(); ctx.save(); ctx.route();
  });
  document.addEventListener('click', e => {
    const t = s => e.target.closest(s); const p = ctx.current(); if (!p) return; let el;
    const d = () => dv(p);
    if ((el = t('[data-dvkind]'))) { const D = d(); D.kind = el.dataset.dvkind; D.mix = PRESET[D.kind].map(m => Object.assign({}, USES[m.use], m)); }
    else if ((el = t('[data-dvtog]'))) { const D = d(), k = el.dataset.dvtog; setPath(D, k, !getPath(D, k)); }
    else if ((el = t('[data-dvset]'))) { const [k, v] = el.dataset.dvset.split('='); setPath(d(), k, v); }
    else if ((el = t('[data-dvsel]'))) { d().sel = +el.dataset.dvsel; }
    else if ((el = t('[data-dvadd]'))) {
      const D = d(), k = el.dataset.dvadd;
      if (k === 'blocks') D.blocks.push({ name: String.fromCharCode(65 + D.blocks.length) + '블록', area: 0, hStd: '', hMax: '', opsp: 0, pub: 0 });
      if (k === 'mix') D.mix.push(Object.assign({}, USES.근린생활시설, { use: '근린생활시설', pct: 10 }));
      if (k === 'units') D.units.push({ ex: 74, r: 10 });
      if (k === 'pairs') D.pairs.push({ name: '', type: 'face', hi: 60, lo: 60, dist: '' });
      if (k === 'scen') D.scen.push({ name: '안' + (D.scen.length + 1), mode: 'far', far: '' });
    } else if ((el = t('[data-dvdel]'))) { const [k, i] = el.dataset.dvdel.split('.'); d()[k].splice(+i, 1); if (!d()[k].length) delete p.dv[k]; d(); }
    else return;
    p.updated = new Date().toISOString(); ctx.save(); ctx.route();
  });
}
g.DLS = Object.assign(g.DLS || {}, { devel: { dv, bonus, feas, aptChecks, spacing, bonusPage, aptPage, feasPage, report, init, far21, baseFar, KIND_NAMES } });
})(typeof window !== 'undefined' ? window : globalThis);
