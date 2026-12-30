// 계산 모듈: 법규 기준, 규모검토, 일조사선, 배치대안, 주차, 사업비, 일정
// 좌표: m, x=동쪽, y=북쪽, 대지 남서 모서리가 (0,0)
(function (g) {
'use strict';
const PY = 3.305785;
const r1 = v => Math.round(v * 10) / 10;

// 부산광역시 용도지역별 [건폐율, 용적률] %. 출처: busan.go.kr/depart/agora0704 (2026.9월 말 기준)
const ZONES = {
  '제1종전용주거지역': [50, 100], '제2종전용주거지역': [40, 120], '제1종일반주거지역': [60, 180],
  '제2종일반주거지역': [60, 220], '제3종일반주거지역': [50, 300], '준주거지역': [60, 400],
  '중심상업지역': [80, 1300], '일반상업지역': [60, 1000], '근린상업지역': [60, 700], '유통상업지역': [60, 800],
  '전용공업지역': [70, 300], '일반공업지역': [70, 350], '준공업지역': [70, 400],
  '보전녹지지역': [20, 60], '생산녹지지역': [20, 80], '자연녹지지역': [20, 80]
};
// 대지면적에 따른 조정: 제2종일반주거는 1,000㎡ 초과 시 용적률 200%
const zoneLimit = (zone, area) => { const z = ZONES[zone] || [0, 0]; return zone === '제2종일반주거지역' && +area > 1000 ? [z[0], 200] : z; };
const ZONE_SRC = '부산광역시 도시계획 조례 제49·50조 (2026.4.8 시행, 제7923호)';
const sunApplies = z => /전용주거|일반주거/.test(z);
const sunOn = p => sunApplies(p.zone) && !p.sunSkip;
const pnum = (p, k) => +((p.plan || {})[k]) || 0; // 지구단위계획 지침 값
// 대지 안의 공지 (건축법 시행령 제80조의2, 부산 건축조례 제39조의2 별표4) + 민법 제242조 0.5m
// 숙박(일반숙박 제외) 1,000㎡ 이상은 건축선 3m·인접대지 1.5m(상업지역 인접 제외) — 연면적 한도로 판단
function setbacks(p) {
  let front = Math.max(+p.front || 0, pnum(p, 'front')), side = Math.max(+p.side || 0, pnum(p, 'side'), g.DLS.rules.sideMin(p.zone));
  const uses = [p.use1, p.use2, p.useTop];
  if (uses.includes('숙박시설')) {
    const lim = zoneLimit(p.zone, p.area), fa = (+p.area || 0) * (pnum(p, 'far') || lim[1]) / 100;
    if (fa >= 1000) { front = Math.max(front, 3); if (!/상업/.test(p.zone)) side = Math.max(side, 1.5); }
  }
  return { front, side };
}
// 정북 일조. busan: 부산 건축조례 제43조(10m 이하 1.5m, 초과 1/2) — 건축법 제61조①(2026.11.12) 범위 안
// relaxed: 법 제61조① 하한(10m 이하 1.5m, 17m 이하 5m, 초과 1/2) — 조례가 개정된 경우
const sunSetback = (h, rule) => h <= 10 + 1e-9 ? 1.5 : rule === 'relaxed' && h <= 17 + 1e-9 ? 5 : h / 2;
// 단면 꺾은선 [[높이, 이격]]
function sunProfile(p, H) {
  const hs = p.sunRule === 'relaxed' ? [0, 10, 10.001, 17, 17.001, H] : [0, 10, 10.001, H];
  return hs.filter(v => v <= H).map(v => [v, sunSetback(v, p.sunRule)]);
}

// 주차 기준(㎡당 1대). 부산 조례 별표7 원문 미확인 -> 설정에서 수정 가능, 판정은 '확인 필요'
const USES = {
  '근린생활시설': { key: 'park_neigh', per: 134, cost: 'cost_neigh' },
  '업무시설': { key: 'park_office', per: 100, cost: 'cost_office' },
  '단독주택': { key: 'park_house', per: 120, cost: 'cost_house' },
  '다가구주택': { key: 'park_multi', per: 100, cost: 'cost_multi' },
  '숙박시설': { key: 'park_stay', per: 134, cost: 'cost_stay' },
  '기타': { key: 'park_etc', per: 200, cost: 'cost_etc' }
};
const DEFAULTS = {
  park_neigh: 134, park_office: 100, park_multi: 100, park_stay: 134, park_etc: 200,
  cost_neigh: 750, cost_office: 780, cost_house: 850, cost_multi: 720, cost_stay: 850, cost_etc: 700, // 만원/평 (임시)
  rate_design: 5, rate_super: 2.5, rate_permit: 1, rate_reserve: 5, cost_survey: 600, // %, 만원
  rm_neigh: 150, rm_stay: 230, rm_house: 180, rm_etc: 150, rm_major: 90, cost_struct: 300 // 기존건물: 용도변경 실내공사·대수선 보강 만원/평, 구조안전·석면조사 등 만원 (임시)
};

function newProject(o) {
  const now = new Date().toISOString();
  return Object.assign({
    id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36),
    name: '신축 검토', addr: '', jimok: '대', area: 330, zone: '제2종일반주거지역', district: '',
    width: 16.5, depth: 20, roadS: 8, roadE: 0, roadW: 0, roadN: 0,
    front: 1, side: 0.5, floorH: 3.3, maxFloors: 5,
    use1: '근린생활시설', use2: '근린생활시설', useTop: '단독주택',
    alt: 0, polygon: null, jiga: '', units: '', unitArea: '', sunRule: 'busan', sunSkip: '', plan: {}, start: now.slice(0, 7), months: { plan: 1, design: 2, permit: 2, cd: 2.5, commence: 0.5, build: 0 },
    visited: ['site'], created: now, updated: now
  }, o || {});
}

// 대지 사각형: 지적 형상이 있으면 외접사각형 비율 + 입력 면적에 맞춤
function siteRect(p) {
  // 지적 경계 안 최대 사각형이 있으면 그 안에서만 배치 (건폐·용적 한도는 대장 면적 기준)
  if (p.fit && p.polygon && p.fit.w > 0 && p.fit.d > 0) return { w: p.fit.w, d: p.fit.d };
  let w = +p.width || 0, d = +p.depth || 0;
  const area = +p.area || 0;
  if (p.polygon && p.polygon.length > 2) {
    const xs = p.polygon.map(q => q[0]), ys = p.polygon.map(q => q[1]);
    w = Math.max(...xs) - Math.min(...xs); d = Math.max(...ys) - Math.min(...ys);
  }
  if (!(w > 0) || !(d > 0)) w = d = Math.sqrt(area);
  const k = area > 0 ? Math.sqrt(area / (w * d)) : 1;
  return { w: w * k, d: d * k };
}

function envelope(p) {
  const s = siteRect(p);
  const { front, side } = setbacks(p);
  const set = road => road > 0 ? front : side;
  return { s, x0: set(+p.roadW), x1: s.w - set(+p.roadE), y0: set(+p.roadS), y1: s.d - set(+p.roadN) };
}

// 최상단 높이 h인 층이 북쪽으로 올라갈 수 있는 y 한계
function northLimit(p, e, h) {
  if (!sunOn(p)) return e.y1;
  return Math.min(e.y1, e.s.d + (+p.roadN || 0) - sunSetback(h, p.sunRule));
}

const rectArea = r => Math.max(0, r[2] - r[0]) * Math.max(0, r[3] - r[1]);
// 북쪽 자르기. 대지 형상 칸(r[4] = 그 칸의 정북 기준 경계 y)은 칸마다 일조사선을 따로 적용
const clipN = (rs, y, p, h) => rs.map(r => {
  let lim = y;
  if (r.length > 4 && p) lim = sunOn(p) ? r[4] - sunSetback(h, p.sunRule) : Infinity;
  const o = r.slice(); o[3] = Math.min(r[3], lim); return o;
}).filter(r => rectArea(r) > 0.5);
const sumArea = rs => rs.reduce((a, r) => a + rectArea(r), 0);
// 면적을 target 이하로: 남쪽을 깎음
function trimTo(rs, target) {
  if (sumArea(rs) <= target) return rs;
  let lo = Math.min(...rs.map(r => r[1])), hi = Math.max(...rs.map(r => r[3]));
  const cut = y => rs.map(r => { const o = r.slice(); o[1] = Math.max(r[1], y); return o; }).filter(r => rectArea(r) > 0);
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; sumArea(cut(m)) > target ? lo = m : hi = m; }
  return cut(hi);
}

const ALT_NAMES = ['A안 · 법정 최대형', 'B안 · 주차 충족 마당형', 'C안 · 필로티 주차형'];
const ALT_DESC = ['대지 형상대로 법정 건폐율을 채우고 일조사선·높이 한도까지 올려 용적률 최대 (주차는 별도 확보 필요할 수 있음)', '남측 마당에 주차를 두고, 법정 주차 대수를 맞출 수 있는 최대 층수까지', '1층 필로티 주차 + 상부 최대, 법정 주차 대수를 맞출 수 있는 최대 층수까지'];

// 실제 대지 경계(브이월드 지적)에서 이격을 뺀 건축 가능 영역을 0.5m 칸으로 나눈다
const pipC = (x, y, pl) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const [xi, yi] = pl[i], [xj, yj] = pl[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const segD = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy; let t = L ? ((x - a[0]) * dx + (y - a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const _pf = {};
function polyCells(p) {
  if (!p.fit || !p.polygon || p.polygon.length < 3 || !g.DLS.sitegeo) return null;
  const poly = g.DLS.sitegeo.shift(p, [p.polygon])[0];
  const roads = p.roadPolys && p.roadPolys.length ? g.DLS.sitegeo.shift(p, p.roadPolys) : [];
  const { front, side } = setbacks(p);
  const key = JSON.stringify([poly, roads.length, front, side, +p.roadN || 0]);
  if (_pf.k === key) return _pf.v;
  const n = poly.length;
  const edges = poly.map((a, i) => {
    const b = poly[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
    if (pipC(mx + nx * 0.3, my + ny * 0.3, poly)) { nx = -nx; ny = -ny; }
    const road = roads.reduce((c, r) => (pipC(mx + nx * 1.2, my + ny * 1.2, r) ? !c : c), false);   // 홀짝(구멍 있는 도로 필지)
    return { a, b, road, sb: road ? front : side };
  });
  const ok = (x, y) => pipC(x, y, poly) && edges.every(E => segD(x, y, E.a, E.b) >= E.sb - 1e-6);
  const xs = poly.map(q => q[0]), ys = poly.map(q => q[1]);
  const X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys), cw = 0.5, st = 0.1;
  const cols = [];
  for (let x = Math.floor(X0 / cw) * cw; x < X1; x += cw) {
    const probes = [x + 0.02, x + cw / 2, x + cw - 0.02];
    let best = null, run = null, top = -Infinity;
    for (let y = Y0; y <= Y1 + 1e-9; y += st) {
      if (pipC(x + cw / 2, y, poly)) top = y;
      if (probes.every(px => ok(px, y))) { run = run ? [run[0], y] : [y, y]; if (!best || run[1] - run[0] > best[1] - best[0]) best = run; }
      else run = null;
    }
    if (!best || best[1] - best[0] < 1) continue;
    // 이 칸의 북쪽 경계가 도로면 도로 반대편 경계가 기준
    let nE = null, dm = Infinity;
    edges.forEach(E => { const d = segD(x + cw / 2, top, E.a, E.b); if (d < dm) { dm = d; nE = E; } });
    const bnd = top + (nE && nE.road ? (+p.roadN || 0) : 0);
    cols.push([r1(x), r1(best[0]), r1(x + cw), r1(best[1]), r1(bnd), nE && nE.road ? 1 : 0, r1(top)]);
  }
  // 실제 배치처럼: 건축 가능 칸에서 가장 큰 사각형부터 최대 3개 (작은 계단·줄무늬 없이). 배치 엔진이 없으면 예전 방식
  if (g.DLS.layout && cols.length) {
    const out2 = g.DLS.layout.maxRects(cols, { n: 3, minW: 3, minD: 3, frac: 0.2, res: 0.5 });
    if (out2.length) { _pf.k = key; _pf.v = out2; return out2; }
  }
  const T = 1.2, out = [];
  let band = null, members = [];
  const flush = () => { if (band && band[2] - band[0] >= 2 && band[3] - band[1] >= 3) out.push(band.map(r1)); band = null; members = []; };
  cols.forEach(c => {
    if (band && Math.abs(band[2] - c[0]) < 1e-6 && c[5] === band[5]) {
      const lo = Math.max(band[1], c[1]), hi = Math.min(band[3], c[3]);
      if (hi - lo >= 3 && [...members, c].every(m => m[3] - hi <= T && lo - m[1] <= T)) { band = [band[0], lo, c[2], hi, Math.min(band[4], c[4]), band[5], Math.min(band[6], c[6])]; members.push(c); return; }
    }
    flush(); band = c.slice(); members = [c];
  });
  flush();
  _pf.k = key; _pf.v = out;
  return out;
}

// 정해진 모양(rs)이 건폐율에 못 미치면, 대지 형상 칸 중 비어 있는 곳(excl 제외)을 북쪽부터 더한다
function topUp(p, rs, maxBA, excl) {
  const cells = polyCells(p), need = maxBA - sumArea(rs);
  if (!cells || need < 1) return rs;
  const extra = [];
  const minus = (c, R) => {   // 사각형 c 에서 R 과 겹치는 부분을 뺀 조각들
    if (R[2] <= c[0] || R[0] >= c[2] || R[3] <= c[1] || R[1] >= c[3]) return [c];
    const o = [], piece = (x0, y0, x1, y1) => { const q = c.slice(); q[0] = x0; q[1] = y0; q[2] = x1; q[3] = y1; o.push(q); };
    const ax = Math.max(c[0], R[0]), bx = Math.min(c[2], R[2]);
    if (ax > c[0]) piece(c[0], c[1], ax, c[3]);
    if (bx < c[2]) piece(bx, c[1], c[2], c[3]);
    if (R[1] > c[1]) piece(ax, c[1], bx, R[1]);
    if (R[3] < c[3]) piece(ax, R[3], bx, c[3]);
    return o;
  };
  clipN(cells, Infinity, p, 2 * p.floorH + 0.3).forEach(c => {
    let parts = [c];
    [...rs, ...(excl || [])].forEach(R => { parts = parts.flatMap(q => minus(q, R)); });
    const mn = (+p.area || 0) > 1000 ? 6 : 3;
    parts.filter(q => q[2] - q[0] >= mn && q[3] - q[1] >= mn).forEach(q => extra.push(q));   // 좁은 자투리는 버림 (큰 대지 6m, 작은 대지 3m)
  });
  return rs.concat(trimTo(extra, need));
}

// 정해 둔 모양을 실제 대지(이격 반영) 칸 안으로 자름 — 부정형 대지에서 경계 밖으로 나가지 않게
function inCells(p, rs) {
  const cells = polyCells(p); if (!cells || !cells.length) return rs;
  const out = [];
  rs.forEach(r => cells.forEach(c => { const q = [Math.max(r[0], c[0]), Math.max(r[1], c[1]), Math.min(r[2], c[2]), Math.min(r[3], c[3]), c[4], c[5], c[6]]; if (q[2] - q[0] >= 3 && q[3] - q[1] >= 3) out.push(q); }));
  return out;
}
function footprint(p, e, maxBA, i) {
  const W = e.x1 - e.x0, D = e.y1 - e.y0;
  if (i === 0) {
    // A안: 실제 대지 형상으로 법정 건폐율까지 (2층 높이 사선까지 같은 외곽)
    const cells = polyCells(p);
    if (cells && cells.length) return trimTo(clipN(cells, Infinity, p, 2 * p.floorH + 0.3), maxBA);
  }
  if (W <= 0 || D <= 0) return [];
  const yN = northLimit(p, e, 2 * p.floorH + 0.3); // 2층까지 같은 북측선
  const Dn = Math.max(0, yN - e.y0);
  if (i === 1) {
    const wing = Math.max(3, W * 0.42), area = Math.min(maxBA, W * Dn);
    // 북측 바 깊이 b, 서측 날개 길이 L: W*b + wing*L = area
    const b = Math.min(Dn * 0.6, Math.max(Math.min(4, Dn), area * 0.72 / W));
    const L = Math.max(0, Math.min(Dn - b, (area - W * b) / wing));
    const rsB = [[e.x0, yN - b, e.x1, yN], [e.x0, yN - b - L, e.x0 + wing, yN - b]].filter(r => rectArea(r) > 0.5);
    return topUp(p, inCells(p, rsB), maxBA, [[e.x0 + wing, -1e3, e.x1, yN - b]]);   // 마당은 비워 둔다
  }
  const target = maxBA;
  const w = i === 0 ? W : Math.max(Math.min(W, 6), W * 0.88);
  const dep = Math.min(Dn, target / w);
  const x0 = e.x0 + (W - w) / 2;
  return topUp(p, inCells(p, [[x0, yN - dep, x0 + w, yN]]), maxBA);
}

// 층수: '층수 자동'이면 용적률·사선·높이·층수 한도까지 올리고, B·C안은 주차를 맞출 수 있는 층까지만
function buildAlt(p, i) {
  const auto = p.floorsAuto !== false;
  let a = buildAltN(p, i, auto ? 30 : 0);
  if (i > 0) { let n = a.floors.length; while (n > 1 && a.parking.cap < a.parking.need) { n--; a = buildAltN(p, i, n); } a.parkFit = a.parking.cap >= a.parking.need; }
  return a;
}
function buildAltN(p, i, nMax) {
  const e = envelope(p), base = zoneLimit(p.zone, p.area), z = [pnum(p, 'bcr') || base[0], pnum(p, 'far') || base[1]];
  const area = +p.area || 0, maxBA = area * z[0] / 100, maxFA = area * z[1] / 100;
  const foot = trimTo(footprint(p, e, maxBA, i), maxBA);
  const floors = [];
  let used = 0, h = 0;
  const pil = i === 2;
  const caps = [nMax || Math.round(+p.maxFloors || 1), g.DLS.rules.floorCap(p.zone), pnum(p, 'floors')].filter(v => v > 0);
  const n = Math.max(1, Math.min(30, ...caps));
  for (let f = 1; f <= n; f++) {
    const fh = +p.floorH + (f === 1 ? 0.3 : 0);
    const top = h + fh;
    if (pnum(p, 'height') && top > pnum(p, 'height') + 1e-6) break;
    let rs = clipN(foot, northLimit(p, e, top), p, top);
    if (pil && f === 1 && rs.length) rs = trimTo(rs, sumArea(rs) * 0.3); // 코어 + 일부 상가
    rs = trimTo(rs, Math.max(0, maxFA - used));
    const a = sumArea(rs);
    if (a < (pil && f === 1 ? 8 : 18)) break;
    floors.push({ f, rects: rs, area: Math.floor(a * 10 + 1e-6) / 10, z0: h, z1: top }); // 면적은 내림(한도 초과 방지)
    used += a; h = top;
  }
  floors.forEach((fl, k) => {
    fl.use = k === 0 ? p.use1 : (k === floors.length - 1 && floors.length > 1 ? p.useTop : p.use2);
    // 층별 세부 용도(건축법 시행령 별표1)를 고른 경우: 집계 용도는 그 분류로
    const u = p.floorUse && p.floorUse[fl.f] && g.DLS.uses ? g.DLS.uses.byId(p.floorUse[fl.f]) : null;
    if (u) { fl.use = u.coarse; fl.useD = u.id; }
  });
  const ba = floors.length ? Math.floor(Math.max(sumArea(foot), ...floors.map(f => f.area)) * 10 + 1e-6) / 10 : 0;
  const gfa = r1(floors.reduce((a, f) => a + f.area, 0));
  const pilotiArea = pil && floors.length ? r1(Math.max(0, sumArea(foot) - floors[0].area)) : 0;
  const alt = {
    i, name: ALT_NAMES[i], desc: ALT_DESC[i], foot, floors, env: e, height: r1(h),
    ba: r1(ba), gfa, bcr: area ? r1(ba / area * 100) : 0, far: area ? r1(gfa / area * 100) : 0,
    maxBcr: z[0], maxFar: z[1], pilotiArea
  };
  alt.parking = parking(p, alt, p._s);
  return alt;
}

// 다가구: 세대수·세대당 전용면적 (입력 없으면 40㎡/세대 가정)
function household(p, area) {
  const units = Math.max(1, Math.round(+p.units || area * 0.85 / (+p.unitArea || 40)));
  return { units, each: +p.unitArea || r1(area * 0.85 / units), assumed: !(+p.units && +p.unitArea) };
}
// 부산 주차장 조례 별표7 (2026.4.8 시행)
function parking(p, alt, settings) {
  const c = Object.assign({}, DEFAULTS, settings || {});
  const byUse = {};
  alt.floors.forEach(f => byUse[f.use] = (byUse[f.use] || 0) + f.area);
  let sum = 0, home = 0, house = null;
  Object.entries(byUse).forEach(([u, a]) => {
    if (u === '단독주택') sum += a <= 50 ? 0 : a <= 180 ? 1 : 1 + (a - 180) / 120;
    else if (u === '다가구주택') {
      // 주택건설기준 제27조(광역시: 85㎡ 이하 1/85㎡, 초과 1/70㎡) + 조례: 세대당 1대(30㎡ 이하 0.5대) 이상
      house = household(p, a);
      home = Math.ceil(Math.max(house.units * house.each / (house.each <= 85 ? 85 : 70), house.units * (house.each <= 30 ? 0.5 : 1)) - 1e-9);
    } else sum += a / (+c[(USES[u] || USES['기타']).key] || 200);
  });
  const need = (sum > 0 && sum < 1 && !byUse['단독주택'] && !home ? (sum >= 0.5 ? 1 : 0) : Math.floor(sum + 0.5)) + home;
  // 확보 가능 대수(개략): 남측 마당 직각주차 2.5×5.0 + 필로티
  const e = alt.env;
  let cap = 0, stalls = [];
  const front = alt.foot.length ? Math.min(...alt.foot.map(r => r[1])) : e.s.d;
  const addRow = (x0, x1, y0, depth) => {
    if (depth < 5 - 1e-6) return;
    for (let x = x0; x + 2.5 <= x1 + 1e-6; x += 2.5) stalls.push([x, y0, x + 2.5, y0 + 5]);
  };
  if (alt.i === 1 && alt.foot.length > 1) addRow(alt.foot[1][2], e.s.w, 0, alt.foot[0][1]);
  else addRow(0, e.s.w, 0, front);
  // 부정형 대지: 네 모서리가 모두 대지 안인 칸만
  if (p.fit && p.polygon && p.polygon.length > 2 && g.DLS.sitegeo) {
    const poly = g.DLS.sitegeo.shift(p, [p.polygon])[0], foot = alt.foot;
    stalls = stalls.filter(r => [[r[0], r[1]], [r[2], r[1]], [r[0], r[3]], [r[2], r[3]]].every(q => pipC(q[0] + (q[0] === r[0] ? 0.05 : -0.05), q[1] + (q[1] === r[1] ? 0.05 : -0.05), poly)) && !foot.some(f => r[0] < f[2] && r[2] > f[0] && r[1] < f[3] && r[3] > f[1]));
  }
  cap = stalls.length;
  if (alt.pilotiArea) cap += Math.floor(alt.pilotiArea * 0.7 / 12.5);
  return { need, cap, stalls: stalls.slice(0, Math.max(need, 0)), byUse, house, accessible: need >= 10 ? Math.max(1, Math.round(need * 0.03)) : 0 };
}

function alts(p, settings) {
  // 공동주택·주상복합: 동 배치 엔진 (판상형·타워형·남저북고/주상복합)
  if (p.ptype === 'apt' && g.DLS.layout && g.DLS.devel) { const a = g.DLS.layout.aptAlts(p, settings); if (a) return a; }
  const q = Object.assign({}, p, { _s: settings });
  return [0, 1, 2].map(i => buildAlt(q, i));
}

function landscapeRate(area, gfa, zone) {
  if (area < 200 || /녹지/.test(zone || '')) return 0; // 200㎡ 미만·녹지지역은 제외 (건축법 제42조, 시행령 제27조)
  return gfa < 1000 ? 5 : gfa < 2000 ? 10 : 15;   // 부산 건축조례 제25조①
}
// 조경 적용 여부: 건축(신축·증축·개축·재축·이전)은 적용, 대수선만은 '건축'이 아니어서 대상 아님,
// 용도변경은 허가·신고 대상일 때 법 제19조⑦로 제42조 준용 (같은 시설군 기재변경은 준용 대상 아님)
function landscapeCase(p, alt) {
  const k = p.kinds || [], build = !k.length || k.some(x => /신축|증축|개축|재축|이전/.test(x));
  const chgPermit = alt && alt.chgProc && alt.chgProc.some(t => /^허가|^신고/.test(t));
  if (build) return { rate: landscapeRate(+p.area, alt.gfa, p.zone), why: '' };
  if (chgPermit) return { rate: landscapeRate(+p.area, alt.gfa, p.zone), why: '용도변경 허가·신고 — 건축법 제19조⑦로 제42조 준용 (기존 건축물 연면적 기준)' };
  return { rate: 0, why: k.includes('용도변경') ? '같은 시설군 안 용도변경(기재내용 변경) — 조경 준용 대상 아님' : '대수선은 건축법상 "건축"이 아니어서 조경 대상 아님 (법 제42조)' };
}
// 기존 건축물(대수선·용도변경·리모델링) 검토용: 건축물대장으로 대안 대신 쓰는 '현황+변경' 안
function existingAlt(p, settings) {
  const b = p.bld, U = g.DLS.uses, B = g.DLS.bldreg;
  const t = b.title.filter(x => x.main !== '부속건축물'), area = +p.area || 0, z = zoneLimit(p.zone, p.area);
  const arch = t.reduce((a, x) => a + x.arch, 0), tot = t.reduce((a, x) => a + x.tot, 0), far = t.reduce((a, x) => a + (x.far || x.tot), 0);
  const chgProc = [];
  let h = 0;
  const floors = b.floors.map((f, i) => ({ f, i })).filter(x => x.f.gb !== '지하').sort((x, y) => x.f.no - y.f.no).map(({ f, i }, k) => {
    const to = U && U.byId((p.chg || {})[i]), cur = U && U.fromRegister(f), u = to || cur;
    if (to && B) chgProc.push(B.procedure(f.law, to.no === '23의2' ? '교정 및 군사 시설' : to.cat).t);
    const fh = 3.3; const fl = { f: f.no, rects: [], area: f.area, z0: h, z1: h + fh, use: u ? u.coarse : '근린생활시설', useD: u ? u.id : '' }; h += fh; return fl;
  });
  const top = t[0] || {};
  // 지하층 용도(층수에는 안 들어가지만 용도 검토에는 포함)
  const under = b.floors.map((f, i) => ({ f, i })).filter(x => x.f.gb === '지하').map(({ f, i }) => { const to = U && U.byId((p.chg || {})[i]), cur = U && U.fromRegister(f); if (to && B) chgProc.push(B.procedure(f.law, to.no === '23의2' ? '교정 및 군사 시설' : to.cat).t); const u = to || cur; return { name: f.name, area: f.area, useD: u ? u.id : '', use: u ? u.coarse : '근린생활시설' }; });
  const alt = { under, i: 0, name: '기존 건축물 (건축물대장)', desc: (p.kinds || []).join('·'), foot: [], floors, env: envelope(p), height: r1(top.ht || h), ba: r1(arch), gfa: r1(tot), bcr: area ? r1(arch / area * 100) : 0, far: area ? r1(far / area * 100) : 0, maxBcr: z[0], maxFar: z[1], pilotiArea: 0, existing: true, chgProc };
  alt.parking = parking(p, Object.assign({}, alt, { floors: alt.floors.concat(under) }), settings);   // 지하층 면적도 부설주차장 산정에 포함
  // 용도변경 주차: 주차장법 시행령 제6조④ — 변경 전·후 대수 차이만큼 추가, 단 사용승인 5년 경과·연면적 1천㎡ 미만 등은 면제
  if (b.floors.some((f, i) => (p.chg || {})[i])) {
    const before = b.floors.map(f => { const u = U && U.fromRegister(f); return { area: f.area, use: u ? u.coarse : '근린생활시설' }; });
    const after = b.floors.map((f, i) => { const u = (U && U.byId((p.chg || {})[i])) || (U && U.fromRegister(f)); return { area: f.area, use: u ? u.coarse : '근린생활시설', useD: u ? u.id : '' }; });
    const nb = parking(p, Object.assign({}, alt, { floors: before }), settings).need, na = parking(p, Object.assign({}, alt, { floors: after }), settings).need;
    const yrs = top.apr ? (Date.now() - new Date(top.apr.replace(/\./g, '-')).getTime()) / 3.156e10 : 0;
    const heavy = after.some(f => /^(5-1|5-2|5-3|16-|2-3|1-3)/.test(f.useD || ''));
    alt.parkChg = { before: nb, after: na, add: Math.max(0, na - nb), exempt: yrs >= 5 && tot < 1000 && !heavy, yrs: Math.floor(yrs) };
  }
  return alt;
}

// 법규검토표: [구분, 조항, 항목, 기준·계획, 판정(ok|chk|no)]
function lawRows(p, alt) {
  const R = g.DLS.rules, area = +p.area, rows = [], pl = p.plan || {};
  const add = (a, b, c, d, e) => rows.push([a, b, c, d, e]);
  const planNote = k => pnum(p, k) ? ' (지구단위계획 지침 값)' : '';
  add('국토계획법', '제36조', '용도지역', p.zone + ' (토지이용계획확인서 대조)', p.zoneSrc === 'vworld' ? 'ok' : 'chk');
  const uses = [...new Set(alt.floors.map(f => f.use))];
  const per = uses.map(u => [u, ...R.permit(p.zone, u)]);
  // 세부 용도(건축법 시행령 별표1)가 정해졌고 법령 원문이 있으면 원문 판정으로
  const UU = g.DLS.uses, LAW = g.DLS_LAW, det = UU && LAW ? [...new Map(alt.floors.concat(alt.under || []).filter(f => f.useD).map(f => [f.useD, UU.byId(f.useD)])).values()].filter(Boolean) : [];
  if (det.length) {
    const js = det.map(u => [u, UU.judge(LAW, p.zone, u)]);
    add('국토계획법·조례', '시행령 제71조 별표, 부산 도시계획 조례 제30조 별표', '건축제한(허용용도)', js.map(([u, j]) => `${u.name}: ${j.st === 'y' ? '가능' : j.st === 'n' ? '불가' : '조건부'} (${j.why})`).join(' / '), js.some(([, j]) => j.st === 'n') ? 'no' : js.every(([, j]) => j.st === 'y') ? 'ok' : 'chk');
  } else add('국토계획법·조례', '시행령 제71조, 조례 제30조', '건축제한(허용용도)', per.map(x => `${x[0]}: ${x[1] === 'ok' ? '가능' : x[1] === 'no' ? '불가' : '조건부 — ' + x[2]}`).join(' / ') || '-', per.some(x => x[1] === 'no') ? 'no' : per.every(x => x[1] === 'ok') ? 'ok' : 'chk');
  if (pl.allow || pl.ban) add('지구단위계획', '지침', '허용·불허 용도', [pl.allow && '허용: ' + pl.allow, pl.ban && '불허: ' + pl.ban].filter(Boolean).join(' / '), 'chk');
  add('국토계획법·조례', '조례 제49조', '건폐율', `${alt.maxBcr}% 이하 (계획 ${alt.bcr}%)${planNote('bcr')}`, alt.bcr <= alt.maxBcr + 0.05 ? 'ok' : 'no');
  add('국토계획법·조례', '조례 제50조', '용적률', `${alt.maxFar}% 이하 (계획 ${alt.far}%)${planNote('far')}`, alt.far <= alt.maxFar + 0.05 ? 'ok' : 'no');
  const cap = R.floorCap(p.zone);
  if (cap) add('국토계획법', '시행령 별표', '층수 제한', `${cap}층 이하 (계획 ${alt.floors.length}층, 필로티 층수 산정 제외 특례는 별도 검토)`, alt.floors.length <= cap ? 'ok' : 'no');
  add('건축법', '제44조', '대지와 도로의 관계', '2m 이상 도로에 접할 것' + (alt.gfa >= 2000 ? ' (2,000㎡ 이상: 6m 도로에 4m 이상)' : ''), Math.max(p.roadS, p.roadE, p.roadW, p.roadN) >= (alt.gfa >= 2000 ? 6 : 2) ? 'ok' : 'no');
  const narrow = [p.roadS, p.roadE, p.roadW, p.roadN].some(v => +v > 0 && +v < 4);
  add('건축법', '제46조', '건축선', narrow ? '4m 미만 도로: 중심에서 2m 후퇴, 대지면적 제외' : '도로 경계선', narrow ? 'chk' : 'ok');
  add('건축법·조례', '법 제61조①, 조례 제43조', '정북 일조', !sunApplies(p.zone) ? '전용·일반주거지역 아님 (적용 제외)' : p.sunSkip ? '정북 인접대지 예외 적용 — 근거 확인 (법 제61조① 단서, 시행령 제86조②)' : (p.sunRule === 'relaxed' ? '10m 이하 1.5m, 17m 이하 5m, 초과 1/2 — 부산시 조례 개정 여부 확인' : '10m 이하 1.5m, 초과 1/2 (부산 조례). 법 개정(2026.11.12) 완화는 조례 개정 확인') + ` · 최고 ${alt.height}m`, !sunApplies(p.zone) ? 'ok' : 'chk');
  if (alt.apt) {
    add('건축조례', '제39조의2 별표4', '대지 안의 공지 (아파트)', /상업/.test(p.zone) ? `상업지역 아파트: 인접대지경계선 기준 제외 · 건축선 ${alt.sb.front}m 반영 (조례 별표4 값 확인)` : `인접대지경계선 3m 이상 · 건축선 ${alt.sb.front}m 반영 (조례 별표4 값 확인)`, 'chk');
    const LT = !/일반상업|중심상업/.test(p.zone), tight = (alt.gaps || []).reduce((m, x) => (!m || x.d - x.need < m.d - m.need ? x : m), null);
    add('건축법시행령·조례', '영 제86조③2, 조례 제43조③', '인동거리', LT ? (tight ? `가장 가까운 줄 ${tight.a}–${tight.b} ${tight.d}m (필요 ${tight.need}m) · 측벽 간은 창 없는 벽 가정(라목 8m)` : '한 줄 배치 — 남북 인동 해당 없음, 측벽 간 8m(창 없는 벽 가정)') : '일반·중심상업지역 공동주택 — 적용 제외 (법 제61조② 괄호)', !LT || !tight || tight.d >= tight.need - 0.05 ? 'chk' : 'no');
    add('건축법시행령', '영 제86조③1', '채광 방향 높이', LT ? `각 부분 높이 ≤ 창면에서 인접대지경계선(도로는 중심선)까지 × ${/근린상업|준주거/.test(p.zone) ? 4 : 2}배 — 동마다 반영` : '일반·중심상업지역 공동주택 — 적용 제외', 'chk');
  } else
  add('건축조례', '제39조의2 별표4', '대지 안의 공지', /전용주거/.test(p.zone) ? '전용주거지역: 인접대지경계선 1m 이상' : '근린생활·업무·단독·다가구는 별표4 대상 아님 (민법 제242조 0.5m)' + (uses.includes('숙박시설') && alt.gfa >= 1000 ? ' / 숙박(일반숙박 제외) 1,000㎡ 이상은 건축선 3m·인접 1.5m' : ''), uses.includes('숙박시설') ? 'chk' : 'ok');
  if (pnum(p, 'front') || pnum(p, 'side')) add('지구단위계획', '지침', '건축한계선', `건축선 ${pnum(p, 'front')}m, 인접대지 ${pnum(p, 'side')}m 반영`, 'chk');
  const lc = landscapeCase(p, alt), lr = lc.rate;
  add('건축법·조례', '법 제42조, 조례 제25조', '대지의 조경', lr ? `대지면적의 ${lr}% 이상 (${r1(area * lr / 100)}㎡, 연면적 ${alt.gfa}㎡ 기준)${lc.why ? ' — ' + lc.why : ''}` : (lc.why || '대상 아님 (200㎡ 미만 또는 녹지지역)'), lr ? 'chk' : 'ok');
  const pk = alt.parking;
  const pc = alt.parkChg;
  if (pc) add('주차장법 시행령', '제6조④, 부산 주차장 조례 별표7', '부설주차장 (용도변경)', `변경 전 ${pc.before}대 → 변경 후 ${pc.after}대, 차이 ${pc.add}대` + (pc.exempt ? ` — 사용승인 ${pc.yrs}년 경과·연면적 1천㎡ 미만이라 추가 확보 면제 (제6조④1호, 공연장·집회장·관람장·위락·다세대·다가구로 변경 시 제외)` : pc.add ? ' 추가 확보 필요' : ''), pc.exempt || !pc.add ? 'ok' : 'chk');
  else if (pk.ug) add('주택건설기준·주차장조례', '규정 제27조, 부산 별표7 제5호', '부설주차장', `필요 ${pk.need}대 / 지하 ${pk.ug}층 약 ${pk.cap}대 (지하 건폐 가정, 개략)`, pk.cap < pk.need ? 'no' : 'chk');
  else add('주차장조례', '제14조 별표7', '부설주차장', `필요 ${pk.need}대 / 배치 가능(개략) ${pk.cap}대` + (pk.house ? ` · 다가구 ${pk.house.units}세대×${pk.house.each}㎡${pk.house.assumed ? '(가정값 — 세대수 입력 필요)' : ''}` : ''), pk.cap < pk.need ? 'no' : pk.house && pk.house.assumed ? 'chk' : 'ok');
  if (pk.accessible) add('주차장조례', '제16조', '장애인 전용주차', `${pk.accessible}대 이상 (3%)`, 'chk');
  if (pk.house) {
    const fl = alt.floors.filter(f => f.use === '다가구주택'), a = fl.reduce((t, f) => t + f.area, 0);
    add('건축법시행령', '별표1 제1호다목', '다가구주택 요건', `주택 층수 ${fl.length}층(4층 이하), 바닥면적 ${r1(a)}㎡(1,000㎡ 미만), ${pk.house.units}세대(19세대 이하)`, fl.length <= 4 && a < 1000 && pk.house.units <= 19 ? 'ok' : 'no');
  }
  if (alt.existing) {
    const k = p.kinds || [], proc = alt.chgProc || [];
    if (k.includes('대수선') || k.includes('리모델링')) add('건축법', '제11조, 제14조①4호, 시행령 제11조③', '대수선 허가·신고', `연면적 200㎡ 미만이고 3층 미만이면 신고, 그 밖은 대수선 허가 (현황 연면적 ${alt.gfa}㎡, 지상 ${alt.floors.length}층 → ${alt.gfa < 200 && alt.floors.length < 3 ? '신고 가능' : '허가'})`, 'chk');
    if (k.includes('용도변경') || k.includes('리모델링')) add('건축법', '제19조', '용도변경 허가·신고', proc.length ? [...new Set(proc)].join(' / ') : '변경할 용도를 층별로 선택하세요', proc.some(t => /^허가/.test(t)) ? 'chk' : 'ok');
  } else add('건축법', '제11·14조', '허가·신고', alt.gfa < 100 ? '신고 대상 가능' : '건축허가 (규모·지역에 따라 신고)', 'chk');
  add('건축법', '제25조', '공사감리', '감리자 지정 대상 여부 확인', 'chk');
  add('건축법', '제49조', '피난·계단', alt.floors.length >= 5 ? '5층 이상: 피난계단 검토' : '직통계단·보행거리 검토', 'chk');
  add('건축법', '제64조', '승강기', alt.floors.length >= 6 && alt.gfa >= 2000 ? '설치 대상' : '의무 대상 아님 (6층·2,000㎡ 기준)', 'ok');
  add('건축법', '제48조', '구조안전·내진', alt.floors.length >= 2 || alt.gfa >= 200 ? '구조안전확인(내진) 대상' : '대상 여부 확인', 'chk');
  add('녹색건축법', '제14조', '에너지절약계획서', alt.gfa >= 500 ? '연면적 500㎡ 이상: 제출 대상' : '500㎡ 미만 (대상 아님)', alt.gfa >= 500 ? 'chk' : 'ok');
  add('장애인등편의법', '시행령 별표2', '편의시설', '용도·면적별 대상 확인', 'chk');
  add('소방시설법', '시행령 별표4', '소방시설', '소화기·감지기 등 대상 확인', 'chk');
  add('국토계획법', '제52조', '지구단위계획', p.district ? `${p.district} — ${pl.source ? '지침 반영: ' + pl.source : '지침 미반영 (결정도서·시행지침 확인 필요)'}` : '구역 해당 여부 확인', p.district && pl.source ? 'chk' : p.district ? 'no' : 'chk');
  add('건축법', '제60조', '가로구역별 최고높이', '부산시·구 가로구역 높이 고시 확인', 'chk');
  if (/녹지/.test(p.zone)) add('국토계획법', '제56·58조', '개발행위허가', '녹지지역: 개발행위허가 기준 검토', 'chk');
  add('조례', '부산시·구', '심의·특례', '건축위원회·도시계획위원회 심의 대상 확인', 'chk');
  return rows;
}
const JUDGE = { ok: '적합', chk: '확인 필요', no: '부적합' };

// 기존 건물(대수선·용도변경): 바뀌는 층의 실내공사 + 대수선 보강 + 조사비
function exWork(p) {
  const b = p.bld, U = g.DLS.uses; if (!b) return { chg: [], area: 0, major: false };
  const chg = b.floors.map((f, i) => ({ f, i, to: U && U.byId((p.chg || {})[i]) })).filter(x => x.to);
  return { chg, area: r1(chg.reduce((t, x) => t + x.f.area, 0)), major: (p.kinds || []).some(k => /대수선|리모델링/.test(k)), tot: (b.title[0] || {}).tot || 0 };
}
function costs(p, alt, settings) {
  const c = Object.assign({}, DEFAULTS, settings || {});
  if (alt.existing) {
    const w = exWork(p), key = to => ({ 숙박시설: 'rm_stay', 단독주택: 'rm_house', 다가구주택: 'rm_house', 공동주택: 'rm_house' }[to.coarse] || (/근린/.test(to.coarse) ? 'rm_neigh' : 'rm_etc'));
    const fit = Math.round(w.chg.reduce((t, x) => t + x.f.area / PY * +c[key(x.to)], 0)), major = w.major ? Math.round(w.tot / PY * +c.rm_major) : 0, build = fit + major;
    const pct = k => Math.round(build * +c[k] / 100);
    const items = [
      ['용도변경 실내공사', w.chg.length ? `바뀌는 층 ${w.area}㎡ × 변경 용도별 평당 단가 (마감·설비·소방 포함)` : '변경 층 없음', fit],
      ['대수선 보강공사', w.major ? `연면적 ${w.tot}㎡ × 평당 ${c.rm_major}만원 (구조·외피·노후설비)` : '해당 없음', major],
      ['설계비', `공사비의 ${c.rate_design}%`, pct('rate_design')],
      ['감리비', `공사비의 ${c.rate_super}%`, pct('rate_super')],
      ['인허가·부담금', `공사비의 ${c.rate_permit}% (하수도 원인자부담금 등 별도 확인)`, pct('rate_permit')],
      ['구조안전·석면조사 등', '구조안전 확인, 석면조사, 현황 실측', Math.round(+c.cost_struct)],
      ['예비비', `공사비의 ${c.rate_reserve}%`, pct('rate_reserve')]
    ];
    return { items, total: items.reduce((a, x) => a + x[2], 0), build };
  }
  let build = 0;
  alt.floors.forEach(f => build += f.area / PY * +c[(USES[f.use] || USES['기타']).cost]);
  if (alt.pilotiArea) build += alt.pilotiArea / PY * +c[(USES[p.use1] || USES['기타']).cost] * 0.5;
  build = Math.round(build);
  const pct = k => Math.round(build * +c[k] / 100);
  const items = [
    ['개략공사비', `연면적 ${alt.gfa}㎡ × 용도별 평당 단가` + (alt.pilotiArea ? ' (필로티 50%)' : ''), build],
    ['설계비', `공사비의 ${c.rate_design}%`, pct('rate_design')],
    ['감리비', `공사비의 ${c.rate_super}%`, pct('rate_super')],
    ['인허가·부담금', `공사비의 ${c.rate_permit}%`, pct('rate_permit')],
    ['측량·지질조사', '경계·현황측량, 지반조사', Math.round(+c.cost_survey)],
    ['예비비', `공사비의 ${c.rate_reserve}%`, pct('rate_reserve')]
  ];
  return { items, total: items.reduce((a, x) => a + x[2], 0) };
}

// 설계 견적서 (회사 견적서 양식: 5개 항목, 부가세 10%, 10만원 미만 절사)
const EST_ITEMS = [['건축분야', '① 현장조사 및 기존 건축물 도면 작성'], ['건축분야', '② 건축설계'], ['구조분야', '③ 구조 안전 진단 및 구조 설계'], ['기타분야', '④ 기계, 전기, 통신, 소방 설계'], ['인허가 및 심의', '⑤ 인허가 및 준공 업무']];
const EST_NOTES = ['*. 기존 건축물 기초 조사(구조), 경계복원측량(해당 시)', '*. 설계기간 기본 3개월이며 지자체 검토 및 각종심의 등으로 변경될 수 있습니다.'];
function estimate(p, designMan) {
  const e = p.est || {}, a = e.amounts || [];
  const items = EST_ITEMS.map(([g, label], i) => [g, label, a[i] != null && a[i] !== '' ? Math.max(0, +a[i] || 0) : (i === 1 ? designMan * 10000 : 0)]);
  const supply = items.reduce((t, x) => t + x[2], 0), vat = Math.round(supply * 0.1);
  return { title: e.title || p.name + ' 건축설계 용역', client: e.client || '', items, supply, vat, total: supply + vat, quote: Math.floor((supply + vat) / 100000) * 100000 };
}

const PHASES = [['plan', '기획·계약'], ['design', '계획설계'], ['permit', '건축허가'], ['cd', '실시설계'], ['commence', '착공신고'], ['build', '공사·감리']];
const PHASES_EX = [['plan', '기획·계약'], ['survey', '현황조사·실측'], ['design', '설계'], ['permit', '인허가'], ['build', '공사·감리'], ['use', '사용승인·영업신고']];
function schedule(p, alt) {
  let t = 0;
  if (alt.existing) {
    const w = exWork(p), proc = (alt.chgProc || []).join(' '), major = w.major;
    const auto = { plan: 0.5, survey: 0.5, design: 1, permit: /허가/.test(proc) || major ? 1 : /신고/.test(proc) ? 0.5 : 0.3, build: r1(1.5 + w.chg.length * 0.4 + (major ? 1 : 0)), use: 0.5 };
    const [y, m] = String(p.start || '2027-01').split('-').map(Number);
    const ym = off => { const k = (m - 1) + Math.floor(off); return `${y + Math.floor(k / 12)}.${String(k % 12 + 1).padStart(2, '0')}`; };
    const rows = PHASES_EX.map(([k, label]) => { const len = +(p.months && p.months[k]) || auto[k]; const row = { key: k, label, start: t, len, from: ym(t), to: ym(t + len - 0.01) }; t += len; return row; });
    return { rows, total: r1(t) };
  }
  const [y, m] = String(p.start || '2027-01').split('-').map(Number);
  const ym = off => { const k = (m - 1) + Math.floor(off); return `${y + Math.floor(k / 12)}.${String(k % 12 + 1).padStart(2, '0')}`; };
  const rows = PHASES.map(([k, label]) => {
    const len = +(p.months && p.months[k]) || (k === 'build' ? Math.round(4 + alt.floors.length * 1.2) : 0.5);
    const row = { key: k, label, start: t, len, from: ym(t), to: ym(t + len - 0.01) };
    t += len; return row;
  });
  return { rows, total: r1(t) };
}

g.DLS = Object.assign(g.DLS || {}, { calc_setbacks: setbacks, exWork, PHASES_EX, existingAlt, landscapeCase, EST_ITEMS, EST_NOTES, estimate, sunProfile, sunOn, household, zoneLimit, PY, ZONES, ZONE_SRC, USES, DEFAULTS, JUDGE, PHASES, r1, sunApplies, sunSetback, newProject, siteRect, envelope, northLimit, alts, lawRows, costs, schedule, landscapeRate });
})(typeof window !== 'undefined' ? window : globalThis);
