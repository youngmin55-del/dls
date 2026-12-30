// 배치대안 엔진: 대지 형상(지적) 안의 건축 가능 영역을 칸으로 나누고
//  · 일반 건축물: 0.5m 칸에서 가장 큰 사각형 덩어리 1~3개 (줄무늬 없는 깨끗한 매스)
//  · 공동주택·주상복합·개발사업: 동 배치 — 판상형 남향 / 타워형 / 남저북고·주상복합
//    정북 일조(법 제61조①, 부산 조례 제43조), 채광 높이(영 제86조③1), 인동거리(영 제86조③2, 조례 제43조③),
//    대지 안의 공지(조례 제39조의2 별표4: 아파트 인접대지 3m, 상업지역 제외)를 동마다 따로 판정
// 좌표: m, x=동, y=북, 대지 남서 모서리 (0,0) — calc.js 와 같음
(function (g) {
'use strict';
const r1 = v => Math.round(v * 10) / 10;
const pip = (x, y, pl) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const [xi, yi] = pl[i], [xj, yj] = pl[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const segD = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy; let t = L ? ((x - a[0]) * dx + (y - a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const sunApplies = z => /전용주거|일반주거/.test(z || '');
const lightApplies = z => !/일반상업|중심상업/.test(z || '');
const lightK = z => /근린상업|준주거/.test(z || '') ? 4 : 2;
const isCom = z => /상업/.test(z || '');
const sunSet = (h, rule) => h <= 10 + 1e-9 ? 1.5 : rule === 'relaxed' && h <= 17 + 1e-9 ? 5 : h / 2;

// ---------- 0. 가장 큰 사각형 (칸 지도) ----------
// m: Uint8Array w×h (1=비어 있음). 히스토그램 방식 O(w·h)
function bestRect(m, w, h, minW, minH) {
  const ht = new Int32Array(w); let best = null;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) ht[x] = m[y * w + x] ? ht[x] + 1 : 0;
    const st = [];
    for (let x = 0; x <= w; x++) {
      const v = x < w ? ht[x] : 0; let s = x;
      while (st.length && st[st.length - 1][1] >= v) {
        const [sx, sh] = st.pop(), ww = x - sx;
        if (ww >= minW && sh >= minH && (!best || ww * sh > best.a)) best = { a: ww * sh, x0: sx, x1: x, y0: y - sh + 1, y1: y + 1 };
        s = sx;
      }
      st.push([s, v]);
    }
  }
  return best;
}
// cols: [x0,y0,x1,y1,bnd,road,top] 세로 칸들(같은 폭). 가장 큰 사각형부터 최대 n개, 첫 덩어리의 frac 이상만
function maxRects(cols, o) {
  o = Object.assign({ n: 3, minW: 6, minD: 6, frac: 0.2, res: 0.5 }, o || {});
  if (!cols || !cols.length) return [];
  const res = o.res, X0 = Math.min(...cols.map(c => c[0])), Y0 = Math.min(...cols.map(c => c[1])), Y1 = Math.max(...cols.map(c => c[3]));
  const cw = cols[0][2] - cols[0][0], W = Math.round((Math.max(...cols.map(c => c[2])) - X0) / cw), H = Math.ceil((Y1 - Y0) / res);
  const m = new Uint8Array(W * H), byX = new Array(W);
  cols.forEach(c => {
    const i = Math.round((c[0] - X0) / cw); if (i < 0 || i >= W) return; byX[i] = c;
    const a = Math.ceil((c[1] - Y0) / res - 1e-6), b = Math.floor((c[3] - Y0) / res + 1e-6);
    for (let j = a; j < b; j++) m[j * W + i] = 1;
  });
  const out = []; let first = 0;
  for (let k = 0; k < o.n; k++) {
    const r = bestRect(m, W, H, Math.max(1, Math.round(o.minW / cw)), Math.max(1, Math.round(o.minD / res)));
    if (!r) break;
    const a = (r.x1 - r.x0) * cw * (r.y1 - r.y0) * res;
    if (k && a < first * o.frac) break;
    if (!k) first = a;
    for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) m[y * W + x] = 0;
    // 사선 기준: 덮는 칸 중 가장 남쪽의 정북 경계
    let bnd = Infinity, road = 0, top = Infinity;
    for (let x = r.x0; x < r.x1; x++) { const c = byX[x]; if (!c) continue; if (c[4] < bnd) { bnd = c[4]; road = c[5]; } top = Math.min(top, c[6]); }
    out.push([r1(X0 + r.x0 * cw), r1(Y0 + r.y0 * res), r1(X0 + r.x1 * cw), r1(Y0 + r.y1 * res), r1(bnd), road, r1(top)]);
  }
  return out;
}

// ---------- 1. 대지 칸 (공동주택용, 1m 세로 줄) ----------
// 세로 줄마다 건축 가능 구간(이격 반영)과 그 구간 위·아래 대지 경계, 경계가 도로인지
const _gc = {};
function grid(p, front, side) {
  const SG = g.DLS.sitegeo;
  if (!p.fit || !p.polygon || p.polygon.length < 3 || !SG) {
    // 지적 없음: 사각형 대지
    const e = g.DLS.envelope(p), s = e.s, cw = s.w > 60 ? 1 : 0.5, cols = [];
    const rN = +p.roadN || 0, rS = +p.roadS || 0;
    const fx0 = +p.roadW > 0 ? front : side, fx1 = +p.roadE > 0 ? front : side, fy0 = rS > 0 ? front : side, fy1 = rN > 0 ? front : side;
    for (let x = fx0; x + cw <= s.w - fx1 + 1e-9; x += cw) cols.push({ x, w: cw, runs: [{ y0: fy0, y1: s.d - fy1, top: s.d, bot: 0, rN: rN > 0 ? rN : 0, rS: rS > 0 ? rS : 0 }] });
    return { cols, cw };
  }
  const poly = SG.shift(p, [p.polygon])[0], roads = p.roadPolys && p.roadPolys.length ? SG.shift(p, p.roadPolys) : [];
  const key = JSON.stringify([poly.length, poly[0], roads.length, front, side, p.roadN, p.roadS, p.roadE, p.roadW]);
  if (_gc.k === key) return _gc.v;
  const n = poly.length;
  // 도로 폭: 조회된 접도 폭 중 그 변 방향 값 (없으면 가장 넓은 값)
  const rw = { N: +p.roadN || 0, S: +p.roadS || 0, E: +p.roadE || 0, W: +p.roadW || 0 }, rmax = Math.max(rw.N, rw.S, rw.E, rw.W);
  const edges = poly.map((a, i) => {
    const b = poly[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
    if (pip(mx + nx * 0.3, my + ny * 0.3, poly)) { nx = -nx; ny = -ny; }
    const road = roads.reduce((c, r) => (pip(mx + nx * 1.2, my + ny * 1.2, r) ? !c : c), false);
    const dir = Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? 'E' : 'W') : (ny > 0 ? 'N' : 'S');
    return { a, b, road, sb: road ? front : side, w: road ? (rw[dir] || rmax) : 0, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]) };
  });
  const xs = poly.map(q => q[0]), ys = poly.map(q => q[1]);
  const X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
  const cw = (X1 - X0) * (Y1 - Y0) > 4000 ? 1 : 0.5, st = cw / 2, cols = [];
  const sbMax = Math.max(front, side) + 0.01;
  for (let x = Math.floor(X0 / cw) * cw; x < X1; x += cw) {
    const near = edges.filter(E => E.x1 >= x - sbMax && E.x0 <= x + cw + sbMax);
    const probes = [x + 0.02, x + cw / 2, x + cw - 0.02];
    // 이 줄의 대지 안 구간
    const xm = x + cw / 2, cuts = [];
    edges.forEach(E => { const [a, b] = [E.a, E.b]; if ((a[0] > xm) !== (b[0] > xm)) cuts.push({ y: a[1] + (xm - a[0]) * (b[1] - a[1]) / (b[0] - a[0]), E }); });
    cuts.sort((u, v) => u.y - v.y);
    const runs = [];
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const lo = cuts[k], hi = cuts[k + 1];
      let run = null;
      const push = () => { if (run && run.y1 - run.y0 >= 1) runs.push(Object.assign(run, { top: hi.y, bot: lo.y, rN: hi.E.road ? hi.E.w : 0, rS: lo.E.road ? lo.E.w : 0 })); run = null; };
      for (let y = lo.y; y <= hi.y + 1e-9; y += st) {
        const ok = probes.every(px => pip(px, y, poly) && near.every(E => segD(px, y, E.a, E.b) >= E.sb - 1e-6));
        if (ok) run = run ? Object.assign(run, { y1: y }) : { y0: y, y1: y }; else push();
      }
      push();
    }
    if (runs.length) cols.push({ x, w: cw, runs });
  }
  _gc.k = key; _gc.v = { cols, cw };
  return _gc.v;
}

// ---------- 2. 동 배치 ----------
// 한 줄(북쪽 면 yt, 깊이 dep, 높이 H)에서 동을 놓을 수 있는 세로 줄 구간들
function rowSpans(G, yt, dep, H, env) {
  const ok = G.cols.map(c => c.runs.some(r => {
    if (r.y0 > yt - dep + 1e-6 || r.y1 < yt - 1e-6) return false;
    if (env.sun && yt > r.top + r.rN - sunSet(H, env.rule) + 1e-6) return false;          // 정북 일조 (도로 건너편 경계 기준)
    if (env.light) {
      const k = env.k;
      if ((r.top + r.rN / 2) - yt < H / k - 1e-6) return false;                            // 채광: 북쪽 창면 → 경계(도로는 중심선)
      if ((yt - dep) - (r.bot - r.rS / 2) < H / k - 1e-6) return false;                    // 채광: 남쪽 창면
    }
    return true;
  }));
  const spans = []; let s = null;
  G.cols.forEach((c, i) => {
    const contig = s && Math.abs(G.cols[i - 1].x + G.cols[i - 1].w - c.x) < 1e-6;
    if (ok[i] && contig) s[1] = c.x + c.w;
    else { if (s) spans.push(s); s = ok[i] ? [c.x, c.x + c.w] : null; }
  });
  if (s) spans.push(s);
  return spans;
}
// 구간을 동으로 나누기
function chop(span, T) {
  const len = span[1] - span[0], out = [];
  if (T.tower) {
    const n = Math.floor((len + T.gx) / (T.len + T.gx)); if (!n) return out;
    const used = n * T.len + (n - 1) * T.gx, x = span[0] + (len - used) / 2;
    for (let i = 0; i < n; i++) out.push([x + i * (T.len + T.gx), x + i * (T.len + T.gx) + T.len]);
    return out;
  }
  if (len < T.min) return out;
  let n = Math.ceil((len + T.gx) / (T.max + T.gx));
  while (n > 1 && (len - (n - 1) * T.gx) / n < T.min) n--;
  const each = Math.floor(((len - (n - 1) * T.gx) / n) / T.mod) * T.mod;   // 세대 폭 단위로
  if (each < T.min) return out;
  const used = n * each + (n - 1) * T.gx, x = span[0] + (len - used) / 2;
  for (let i = 0; i < n; i++) out.push([x + i * (each + T.gx), x + i * (each + T.gx) + each]);
  return out;
}
// 줄 간격 (북쪽 동 높이 Hn, 남쪽 동 높이 Hs)
function rowGap(env, Hn, Hs) {
  if (!env.light) return Math.max(10, 0.25 * Math.max(Hn, Hs));   // 일반·중심상업 공동주택: 법정 인동 없음 → 계획 최소 간격(0.25H, 10m 이상)
  const S = g.DLS.devel.spacing;
  return Hs < Hn - 1e-6 ? S('ns', Hn, Hs, env.renew).need : S('face', Math.max(Hn, Hs), Math.min(Hn, Hs), env.renew).need;
}
// 북→남으로 줄을 놓는 최적 조합 (높이 종류 cls: [{n, H}])
function place(G, T, cls, env, yMax, yMin) {
  const rows = [];
  for (let yt = Math.floor(yMax); yt - T.dep >= yMin - 1e-6; yt -= 1) cls.forEach((c, ci) => {
    const bl = rowSpans(G, yt, T.dep, c.H, env).flatMap(sp => chop(sp, T));
    if (bl.length) rows.push({ yt, ci, bl, v: bl.reduce((t, b) => t + (b[1] - b[0]), 0) * T.dep * c.n });
  });
  // rows 는 yt 내림차순. best[i] = v + max(best[j]) (j 는 북쪽, 간격 충족)
  const best = rows.map(r => r.v), prev = rows.map(() => -1);
  for (let i = 0; i < rows.length; i++) for (let j = 0; j < i; j++) {
    const a = rows[j], b = rows[i];
    if (a.yt - T.dep - b.yt < rowGap(env, cls[a.ci].H, cls[b.ci].H) - 1e-6) continue;
    if (best[j] + b.v > best[i]) { best[i] = best[j] + b.v; prev[i] = j; }
  }
  let k = -1; best.forEach((v, i) => { if (k < 0 || v > best[k]) k = i; });
  const pick = []; while (k >= 0) { pick.unshift(rows[k]); k = prev[k]; }
  return pick;
}

// ---------- 3. 공동주택 대안 ----------
function aptEnv(p) {
  const z = p.zone || '', d = g.DLS.devel.dv(p);
  return { sun: sunApplies(z) && !p.sunSkip, rule: p.sunRule, light: lightApplies(z), k: lightK(z), renew: !!d.renew, zone: z, d };
}
function setb(p) {
  const base = g.DLS.calc_setbacks ? g.DLS.calc_setbacks(p) : { front: +p.front || 0, side: +p.side || 0 };
  const com = isCom(p.zone);
  // 조례 별표4: 아파트 인접대지경계선 3m(상업지역 제외) · 건축선 3m 적용(조례값 2~6m 범위, 확인 필요)
  return { front: Math.max(base.front, 3), side: com ? Math.max(base.side, 0.5) : Math.max(base.side, 3) };
}
const TYPES = {
  slab: { dep: 12, min: 20, max: 60, mod: 2.5, gx: 8, label: '판상형' },
  tower: { dep: 24, len: 30, gx: 0, tower: true, label: '타워형' }
};
function heights(p, env) {
  const d = env.d, fh = +d.floorH || 3, f1 = d.kind === 'apt' ? fh : (+d.f1H || fh);
  const R = g.DLS.devel.bonus(p), hMax = Math.max(0, ...R.blocks.map(b => +b.b.hMax || 0));
  const cap = [g.DLS.rules.floorCap(p.zone), +((p.plan || {}).floors) || 0].filter(v => v > 0);
  const hLim = [hMax, +((p.plan || {}).height) || 0].filter(v => v > 0);
  const nCap = Math.min(49, ...cap);
  const H = n => f1 + (n - 1) * fh;
  let nMax = nCap; while (nMax > 1 && hLim.length && H(nMax) > Math.min(...hLim) + 1e-6) nMax--;
  return { H, nMax, fh, f1, hLim };
}
function aptAlt(p, settings, i) {
  const env = aptEnv(p), sb = setb(p), G = grid(p, sb.front, sb.side);
  const area = +p.area || 0, zl = g.DLS.zoneLimit(p.zone, area), maxBA = area * ((+((p.plan || {}).bcr) || zl[0])) / 100, maxFA = area * ((+((p.plan || {}).far) || zl[1])) / 100;
  const hs = heights(p, env), mixed = i === 2 && (isCom(p.zone) || /준주거/.test(p.zone) || env.d.kind !== 'apt');
  if (!G.cols.length) return null;
  let yMax = Math.max(...G.cols.flatMap(c => c.runs.map(r => r.y1))), yMin = Math.min(...G.cols.flatMap(c => c.runs.map(r => r.y0)));
  let podium = [], pH = 0, pN = 0;
  if (mixed) {
    // 주상복합: 1·2층 상가 포디움(건폐율 한도, 일반 이격) + 상부 타워
    const base = g.DLS.calc_setbacks ? g.DLS.calc_setbacks(p) : { front: 1, side: 0.5 };
    const G2 = grid(Object.assign({}, p), base.front, base.side);
    const cols = G2.cols.flatMap(c => c.runs.map(r => [c.x, r.y0, c.x + c.w, r.y1, r.top + r.rN, r.rN ? 1 : 0, r.top]));
    podium = trim(maxRects(cols, { n: 2, minW: 12, minD: 12, frac: 0.25, res: G2.cw }), maxBA - 2).map(q => [Math.ceil(q[0] * 10) / 10, Math.ceil(q[1] * 10) / 10, Math.floor(q[2] * 10) / 10, Math.floor(q[3] * 10) / 10]);
    pN = 2; pH = (+env.d.f1H || 5.5) + 4.5;
  }
  // 주상복합: 타워는 포디움 위에서만 — 1m 줄을 포디움 범위로 자름
  const G1 = mixed ? { cw: G.cw, cols: grid(p, sb.front, sb.side).cols.map(c => ({ x: c.x, w: c.w, runs: c.runs.flatMap(r => podium.filter(q => c.x >= q[0] - 1e-6 && c.x + c.w <= q[2] + 1e-6).map(q => Object.assign({}, r, { y0: Math.max(r.y0, q[1]), y1: Math.min(r.y1, q[3]) })).filter(r => r.y1 - r.y0 >= 1)) })).filter(c => c.runs.length) } : G;
  const T = Object.assign({}, i === 1 || mixed ? TYPES.tower : TYPES.slab);
  let bestR = null;
  for (let n = Math.max(5, pN + 3); n <= hs.nMax; n++) {
    const H = mixed ? pH + (n - pN) * hs.fh : hs.H(n);
    if (hs.hLim.length && H > Math.min(...hs.hLim) + 1e-6) break;
    const Tn = Object.assign({}, T);
    if (Tn.tower) Tn.gx = env.light ? g.DLS.devel.spacing('face', H, H, env.renew).need : Math.max(10, H * 0.25);
    const cls = [{ n, H }];
    if (i === 2 && !mixed) { const nl = Math.max(5, Math.ceil(n / 2)); if (nl < n) cls.push({ n: nl, H: hs.H(nl) }); }
    let rows = place(G1, Tn, cls, env, yMax, yMin);
    if (i === 2 && !mixed && (cls.length < 2 || new Set(rows.map(r => r.yt)).size < 2 || rows.every(r => r.ci === 0))) continue;   // 남저북고는 높낮이 다른 줄이 2줄 이상일 때만
    let blds = rows.flatMap(r => r.bl.map(b => ({ x0: b[0], x1: b[1], y1: r.yt, y0: r.yt - Tn.dep, n: cls[r.ci].n, H: cls[r.ci].H })));
    const resA = blds.reduce((t, b) => t + (b.x1 - b.x0) * (b.y1 - b.y0) * (b.n - pN), 0), podA = podium.reduce((t, q) => t + (q[2] - q[0]) * (q[3] - q[1]), 0) * pN;
    const gfa = resA + podA, use = Math.min(gfa, maxFA);
    if (!bestR || use > bestR.use + 1 || (Math.abs(use - bestR.use) <= 1 && n < bestR.n)) bestR = { n, H, blds, gfa, use, T: Tn };
    if (gfa >= maxFA * 1.02 && bestR.use >= maxFA - 1) break;   // 한도에 닿으면 더 높일 필요 없음
  }
  if (!bestR || !bestR.blds.length) return null;
  // 용적률 맞추기: 남쪽 동부터 층수를 낮춤 (남저북고, 간격은 더 넉넉해짐)
  let blds = bestR.blds.sort((a, b) => a.y1 - b.y1 || a.x0 - b.x0);
  const podA = podium.reduce((t, q) => t + (q[2] - q[0]) * (q[3] - q[1]), 0) * pN;
  const fa = () => podA + blds.reduce((t, b) => t + (b.x1 - b.x0) * (b.y1 - b.y0) * (b.n - pN), 0);
  const minN = Math.max(5, pN + 1);
  for (const b of blds) {
    while (fa() > maxFA + 1e-6 && b.n > minN) { b.n--; b.H = mixed ? pH + (b.n - pN) * hs.fh : hs.H(b.n); }
    if (fa() <= maxFA + 1e-6) break;
  }
  while (fa() > maxFA + 1e-6 && blds.length > 1) blds = blds.slice(1);   // 그래도 넘으면 남쪽 동을 뺌
  // 건폐율
  const foot0 = podium.length ? podium : blds.map(b => [b.x0, b.y0, b.x1, b.y1]);
  // 층별 사각형
  const maxN = Math.max(pN, ...blds.map(b => b.n)), floors = [];
  let z = 0;
  for (let f = 1; f <= maxN; f++) {
    const fh = f === 1 ? (mixed ? +env.d.f1H || 5.5 : hs.f1) : f <= pN ? 4.5 : hs.fh;
    const rects = (f <= pN ? podium : blds.filter(b => b.n >= f).map(b => [b.x0, b.y0, b.x1, b.y1])).map(q => [r1(q[0]), r1(q[1]), r1(q[2]), r1(q[3]), 0, 0, 0]);
    const a = rects.reduce((t, q) => t + (q[2] - q[0]) * (q[3] - q[1]), 0);
    floors.push({ f, rects, area: Math.floor(a * 10 + 1e-6) / 10, z0: z, z1: z + fh, use: f <= pN ? '근린생활시설' : (env.d.kind === 'ot' ? '업무시설' : env.d.kind === 'hotel' ? '숙박시설' : env.d.kind === 'office' ? '업무시설' : '공동주택') });
    z += fh;
  }
  // 사선 단면용 정북 경계
  floors.forEach(fl => fl.rects.forEach(q => { const cx = (q[0] + q[2]) / 2, c = G1.cols.find(cc => cx >= cc.x && cx < cc.x + cc.w); const r = c && c.runs.find(rr => rr.y0 <= q[1] + 1e-6 && rr.y1 >= q[3] - 1e-6); if (r) { q[4] = r1(r.top + r.rN); q[5] = r.rN ? 1 : 0; q[6] = r1(r.top); } }));
  const foot = foot0.map(q => [r1(q[0]), r1(q[1]), r1(q[2]), r1(q[3])]);
  const ba = r1(foot.reduce((t, q) => t + (q[2] - q[0]) * (q[3] - q[1]), 0));
  const gfa = r1(floors.reduce((t, f) => t + f.area, 0)), height = r1(Math.max(...blds.map(b => b.H), pH));
  // 동 이름: 북서쪽부터 101동
  const named = blds.slice().sort((a, b) => b.y1 - a.y1 || a.x0 - b.x0).map((b, k) => ({ r: [r1(b.x0), r1(b.y0), r1(b.x1), r1(b.y1)], n: b.n, H: r1(b.H), name: (101 + k) + '동' }));
  // 줄 사이 실제 간격 · 필요 간격
  const gaps = [];
  named.forEach(a => named.forEach(b => { if (b.r[3] < a.r[1] - 1e-6 && Math.min(a.r[2], b.r[2]) - Math.max(a.r[0], b.r[0]) > 1) { const d = a.r[1] - b.r[3], need = rowGap(env, a.H, b.H); gaps.push({ a: a.name, b: b.name, d: r1(d), need: r1(need) }); } }));
  const tight = gaps.reduce((m, x) => (!m || x.d - x.need < m.d - m.need ? x : m), null);
  // 주차·세대: 사업수지 모듈과 같은 산식
  const resGfa = gfa - podA;
  let need = 0, hh = 0, ug = 0, cap = 0;
  try {
    const dv = env.d, R = g.DLS.devel.bonus(p), F = g.DLS.devel.feas(p, settings, R, gfa);
    need = F.park; hh = F.hh; const f = dv.f, ugA = area * (+f.ugBcr || 80) / 100, per = +f.perStall || 35;
    ug = Math.max(1, Math.ceil(need * per / ugA - 1e-9)); cap = ug * Math.floor(ugA / per);
  } catch (e) { /* 사업수지 모듈 없음 */ }
  const T0 = bestR.T, nm = ['A안 · 판상형 남향', 'B안 · 타워형', mixed ? 'C안 · 주상복합 (포디움+타워)' : 'C안 · 남저북고 판상형'][i];
  const rule = env.light ? `인동 ${env.renew ? '0.8' : '1'}배(조례 제43조③)` : '일반·중심상업(인동·채광 법정 제외, 계획 간격 0.25H·10m 이상)';
  const desc = [
    i === 0 ? `깊이 ${T0.dep}m 판상동을 남향으로, 측벽 간 ${T0.gx}m` : i === 1 || mixed ? `타워 ${T0.len}×${T0.dep}m${named.length > 1 ? `, 동 간격 ${r1(T0.gx)}m` : ''}${env.light ? ' (창 있는 면끼리 인동 1배)' : ''}` : '북측 고층·남측 저층으로 인동거리를 줄여 동수를 늘림',
    mixed ? `1·2층 상가 포디움 ${r1(podium.reduce((t, q) => t + (q[2] - q[0]) * (q[3] - q[1]), 0))}㎡` : '',
    `${named.length}개 동 · 최고 ${Math.max(...named.map(b => b.n))}층 ${height}m`,
    hh ? `약 ${hh}세대 · 주차 ${need}대(지하 ${ug}층)` : '',
    `이격 건축선 ${sb.front}m·인접 ${sb.side}m · ${rule}${env.sun ? ' · 정북일조' : ''}${env.light ? ` · 채광 ${env.k}배` : ''}`,
    tight ? `가장 가까운 줄 ${tight.a}–${tight.b} ${tight.d}m (필요 ${tight.need}m)` : ''
  ].filter(Boolean).join(' · ');
  const alt = {
    i, name: nm, desc, foot, floors, env: g.DLS.envelope(p), height, ba, gfa,
    bcr: area ? r1(ba / area * 100) : 0, far: area ? r1(gfa / area * 100) : 0, maxBcr: r1(maxBA / area * 100), maxFar: r1(maxFA / area * 100), pilotiArea: 0,
    blds: named, podium: podium.length ? podium.map(q => [r1(q[0]), r1(q[1]), r1(q[2]), r1(q[3])]) : null, gaps, sb, apt: true, hh,
    parking: { need, cap, stalls: [], byUse: {}, house: null, ug, accessible: need >= 10 ? Math.max(1, Math.round(need * 0.03)) : 0 }
  };
  if (ba > maxBA + 0.5) alt.desc += ' · 건폐율 초과 — 동 수 줄여야 함';
  return alt;
}
function trim(rs, target) {
  // 넓은 것부터 채우고 마지막 사각형은 남쪽을 깎아 target 이하로
  const out = []; let t = 0;
  rs.forEach(q => {
    const a = (q[2] - q[0]) * (q[3] - q[1]); if (t >= target - 1e-6) return;
    if (t + a <= target) { out.push(q); t += a; return; }
    const need = target - t, dep = need / (q[2] - q[0]); if (dep >= 6) { const o = q.slice(); o[1] = q[3] - dep; out.push(o); t = target; }
  });
  return out;
}
function aptAlts(p, settings) {
  const out = [0, 1, 2].map(i => { try { return aptAlt(p, settings, i); } catch (e) { console.warn('배치대안', i, e); return null; } });
  return out.every(Boolean) ? out : null;
}
g.DLS = Object.assign(g.DLS || {}, { layout: { maxRects, bestRect, grid, aptAlts, aptAlt, rowGap, TYPES } });
})(typeof window !== 'undefined' ? window : globalThis);
