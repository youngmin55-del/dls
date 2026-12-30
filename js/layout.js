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

// ---------- 3. 공동주택 배치 (v2) ----------
// 동을 대지 축(또는 정남향)에 맞춰 줄로 놓고, 동마다 높이를 법으로 따로 정한다.
//  · 인동(영 제86조③2): 남쪽 동 높이 ≤ 북쪽에 마주보는 동까지 거리 (가목 1배 / 나목 10m 이상·낮은 동 1배, 부산 조례 제43조③)
//    → 북쪽 동은 남쪽 동 때문에 낮아지지 않음(남저북고가 자연히 나옴). 투영이 겹치지 않으면 마주보지 않음(엇갈림 배치)
//  · 채광(영 제86조③1): 높이 ≤ 창면에서 인접대지경계선(도로는 중심선)까지 × 2배(준주거·근린상업 4배)
//  · 정북 일조(법 제61조①, 전용·일반주거): 진북 방향으로 검사
const rot = (q, c, s) => [q[0] * c + q[1] * s, -q[0] * s + q[1] * c];     // 대지좌표 → 동 좌표
const unrot = (q, c, s) => [q[0] * c - q[1] * s, q[0] * s + q[1] * c];   // 동 좌표 → 대지좌표
const norm45 = t => { const q = Math.PI / 2; t = ((t % q) + q) % q; return t > Math.PI / 4 ? t - q : t; };
function axes(poly) {
  // 최소 외접 사각형 방향과 가장 긴 변 방향 (남향 ±45° 이내로)
  let best = null, longest = null;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = norm45(Math.atan2(b[1] - a[1], b[0] - a[0]));
    if (!longest || L > longest.L) longest = { L, t };
    const c = Math.cos(t), s = Math.sin(t), P = poly.map(q => rot(q, c, s));
    const ar = (Math.max(...P.map(q => q[0])) - Math.min(...P.map(q => q[0]))) * (Math.max(...P.map(q => q[1])) - Math.min(...P.map(q => q[1])));
    if (!best || ar < best.a) best = { a: ar, t };
  });
  const out = [0];
  [best && best.t, longest && longest.t].forEach(t => { if (t != null && out.every(o => Math.abs(o - t) > 0.05)) out.push(t); });
  return out;
}
// 도로 폭: 경계 바깥으로 도로 필지 안을 따라가며 잼
function roadWidth(mx, my, nx, ny, roads) {
  let w = 0; for (let d = 0.5; d <= 40; d += 0.5) { if (roads.some(r => pip(mx + nx * d, my + ny * d, r))) w = d; else if (d - w > 1) break; }
  return w;
}
function gridPoly(poly, roads, front, side) {
  const n = poly.length;
  const edges = poly.map((a, i) => {
    const b = poly[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
    if (pip(mx + nx * 0.3, my + ny * 0.3, poly)) { nx = -nx; ny = -ny; }
    const road = roads.some(r => pip(mx + nx * 1.2, my + ny * 1.2, r));
    return { a, b, road, sb: road ? front : side, w: road ? roadWidth(mx, my, nx, ny, roads) : 0, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]) };
  });
  const xs = poly.map(q => q[0]), ys = poly.map(q => q[1]);
  const X0 = Math.min(...xs), X1 = Math.max(...xs);
  const cw = 1, st = 0.5, cols = [], sbMax = Math.max(front, side) + 0.01;
  for (let x = Math.floor(X0); x < X1; x += cw) {
    const near = edges.filter(E => E.x1 >= x - sbMax && E.x0 <= x + cw + sbMax), probes = [x + 0.02, x + cw / 2, x + cw - 0.02], xm = x + cw / 2, cuts = [];
    edges.forEach(E => { const [a, b] = [E.a, E.b]; if ((a[0] > xm) !== (b[0] > xm)) cuts.push({ y: a[1] + (xm - a[0]) * (b[1] - a[1]) / (b[0] - a[0]), E }); });
    cuts.sort((u, v) => u.y - v.y);
    const runs = [];
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const lo = cuts[k], hi = cuts[k + 1]; let run = null;
      const push = () => { if (run && run.y1 - run.y0 >= 1) runs.push(Object.assign(run, { top: hi.y, bot: lo.y, rN: hi.E.w, rS: lo.E.w })); run = null; };
      for (let y = lo.y; y <= hi.y + 1e-9; y += st) {
        const ok = probes.every(px => pip(px, y, poly) && near.every(E => segD(px, y, E.a, E.b) >= E.sb - 1e-6));
        if (ok) run = run ? Object.assign(run, { y1: y }) : { y0: y, y1: y }; else push();
      }
      push();
    }
    if (runs.length) cols.push({ x, w: cw, runs });
  }
  return { cols, cw, edges };
}
function aptEnv(p) {
  const z = p.zone || '', d = g.DLS.devel.dv(p);
  return { sun: sunApplies(z) && !p.sunSkip, rule: p.sunRule, light: lightApplies(z), k: lightK(z), renew: !!d.renew, zone: z, d };
}
function setb(p) {
  const base = g.DLS.calc_setbacks ? g.DLS.calc_setbacks(p) : { front: +p.front || 0, side: +p.side || 0 };
  // 조례 별표4: 아파트 인접대지경계선 3m(상업지역 제외) · 건축선 3m 적용(조례값 확인 필요)
  return { front: Math.max(base.front, 3), side: isCom(p.zone) ? Math.max(base.side, 0.5) : Math.max(base.side, 3) };
}
function unitSpec(d) {
  const us = (d.units || []).filter(u => +u.ex > 0 && +u.r > 0), R = us.reduce((t, u) => t + +u.r, 0) || 1;
  const ex = us.length ? us.reduce((t, u) => t + +u.ex * +u.r, 0) / R : 84;
  const uw = Math.round(Math.min(14, Math.max(8.4, 5 + 0.07 * ex)) * 10) / 10;   // 세대 전면 폭(4베이 84㎡ ≈ 10.9m)
  return { ex: Math.round(ex), uw };
}
function heights(p, env) {
  const d = env.d, fh = +d.floorH || 3, f1 = d.kind === 'apt' ? fh : (+d.f1H || fh);
  const R = g.DLS.devel.bonus(p), hMax = Math.max(0, ...R.blocks.map(b => +b.b.hMax || 0));
  const cap = [g.DLS.rules.floorCap(p.zone), +((p.plan || {}).floors) || 0].filter(v => v > 0);
  const hLim = [hMax, +((p.plan || {}).height) || 0].filter(v => v > 0);
  return { fh, f1, nCap: Math.min(49, ...cap), hLim: hLim.length ? Math.min(...hLim) : Infinity };
}
// 한 대지좌표계(각도 th)에서의 준비물
const _fr = {};
function frameOf(p, th, sb) {
  const SG = g.DLS.sitegeo, key = [p.id, p.area, (p.polygon || []).length, th.toFixed(4), sb.front, sb.side].join('|');
  if (_fr[key]) return _fr[key];
  const c = Math.cos(th), s = Math.sin(th);
  let poly, roads;
  if (p.fit && p.polygon && p.polygon.length > 2 && SG) { poly = SG.shift(p, [p.polygon])[0]; roads = p.roadPolys && p.roadPolys.length ? SG.shift(p, p.roadPolys) : []; }
  else { const e = g.DLS.envelope(p), S = e.s; poly = [[0, 0], [S.w, 0], [S.w, S.d], [0, S.d]]; roads = []; ['N', 'S', 'E', 'W'].forEach(k => { const w = +p['road' + k] || 0; if (!w) return; roads.push(k === 'S' ? [[-w, -w], [S.w + w, -w], [S.w + w, 0], [-w, 0]] : k === 'N' ? [[-w, S.d], [S.w + w, S.d], [S.w + w, S.d + w], [-w, S.d + w]] : k === 'W' ? [[-w, -w], [0, -w], [0, S.d + w], [-w, S.d + w]] : [[S.w, -w], [S.w + w, -w], [S.w + w, S.d + w], [S.w, S.d + w]]); }); }
  const L = poly.map(q => rot(q, c, s)), LR = roads.map(r => r.map(q => rot(q, c, s)));
  const G = gridPoly(L, LR, sb.front, sb.side);
  const fr = { th, c, s, poly, roads, L, G, vMax: Math.max(...G.cols.flatMap(k => k.runs.map(r => r.y1)), -Infinity), vMin: Math.min(...G.cols.flatMap(k => k.runs.map(r => r.y0)), Infinity) };
  Object.keys(_fr).length > 12 && Object.keys(_fr).forEach(k => delete _fr[k]);
  return (_fr[key] = fr);
}
// 동 종류
function typesOf(us) {
  const core = 5.5, pair = 2 * us.uw + core;
  return {
    slab: { key: 'slab', label: '판상형', nMax: 35, dep: 12, lens: [pair, 2 * pair, 3 * pair].map(v => Math.round(v * 10) / 10), gx: 8, upf: L => Math.round(L / pair) * 2, stagger: false },
    tower: { key: 'tower', label: '타워형', dep: 22, lens: [Math.round((2 * us.uw + 6) * 10) / 10], gx: 0, upf: () => 4, stagger: true }
  };
}
// 줄 하나에 동 놓기
function rowBlds(fr, T, vt, odd, inside) {
  const out = [], dep = T.dep, cols = fr.G.cols;
  const ok = cols.map(c => c.runs.some(r => r.y0 <= vt - dep + 1e-6 && r.y1 >= vt - 1e-6) && (!inside || inside(c.x + c.w / 2, vt - dep, vt)));
  const spans = []; let sp = null;
  cols.forEach((c, i) => { const contig = sp && Math.abs(cols[i - 1].x + cols[i - 1].w - c.x) < 1e-6; if (ok[i] && contig) sp[1] = c.x + c.w; else { if (sp) spans.push(sp); sp = ok[i] ? [c.x, c.x + c.w] : null; } });
  if (sp) spans.push(sp);
  spans.forEach(([a, b]) => {
    if (T.stagger) {
      // 엇갈림: 같은 줄 동 간격 = 동 폭 → 다음 줄은 그 사이에 (서로 마주보지 않음)
      const L = T.lens[0], P = 2 * L, X0 = Math.floor(fr.G.cols[0].x / P) * P + (odd ? L : 0);
      for (let x = X0 + Math.ceil((a - X0) / P) * P; x + L <= b + 1e-6; x += P) out.push({ u0: x, u1: x + L, v0: vt - dep, v1: vt, L });
      return;
    }
    let rem = b - a; const pick = [];
    while (rem >= T.lens[0] - 1e-6) { let L = T.lens[0]; T.lens.forEach(l => { if (l <= rem + 1e-6) L = l; }); pick.push(L); rem -= L + T.gx; }
    if (!pick.length) return;
    const used = pick.reduce((t, l) => t + l, 0) + (pick.length - 1) * T.gx; let x = a + (b - a - used) / 2;
    pick.forEach(L => { out.push({ u0: x, u1: x + L, v0: vt - dep, v1: vt, L }); x += L + T.gx; });
  });
  return out;
}
// 동마다 법정 최고 높이
function maxH(fr, b, all, env, hs, p) {
  let H = hs.hLim;
  // 인동: 북쪽에 투영이 겹치는 동까지 거리
  let gap = Infinity; all.forEach(o => { if (o === b || o.v0 < b.v1 - 1e-6) return; if (Math.min(o.u1, b.u1) - Math.max(o.u0, b.u0) > 0.5) gap = Math.min(gap, o.v0 - b.v1); });
  b.gapN = gap;
  if (gap < Infinity) { if (gap < 10 - 1e-6) return 0; H = Math.min(H, env.light ? gap / (env.renew ? 0.8 : 1) : Infinity); }
  // 채광: 앞뒤 창면 → 대지경계(도로 중심선)
  if (env.light) {
    let dn = Infinity, ds = Infinity;
    fr.G.cols.forEach(c => { if (c.x + c.w <= b.u0 + 1e-6 || c.x >= b.u1 - 1e-6) return; const r = c.runs.find(rr => rr.y0 <= b.v0 + 1e-6 && rr.y1 >= b.v1 - 1e-6); if (!r) return; dn = Math.min(dn, r.top + r.rN / 2 - b.v1); ds = Math.min(ds, b.v0 - (r.bot - r.rS / 2)); });
    H = Math.min(H, env.k * dn, env.k * ds);
  }
  // 정북 일조: 진북으로 띄운 점이 대지(또는 도로) 안이어야
  if (env.sun && H > 0) {
    const pts = [[b.u0, b.v1], [b.u1, b.v1], [b.u0, b.v0], [b.u1, b.v0], [(b.u0 + b.u1) / 2, b.v1]].map(q => unrot(q, fr.c, fr.s));
    const okAt = h => pts.every(q => { const y = q[1] + sunSet(h, env.rule); return pip(q[0], y - 0.01, fr.poly) || fr.roads.some(r => pip(q[0], y, r)); });
    while (H > 3 && !okAt(H)) H -= 3;
    if (!okAt(H)) H = 0;
  }
  return H;
}
function layoutOnce(fr, T, d, off, env, hs, opt) {
  const pitch = T.dep + d, bl = [];
  for (let k = 0, vt = fr.vMax - off; vt - T.dep >= fr.vMin - 1e-6; k++, vt -= pitch) rowBlds(fr, T, vt, k % 2 === 1, opt.inside).forEach(b => { b.row = k; bl.push(b); });
  if (!bl.length) return null;
  const minN = opt.pN ? opt.pN + 3 : 5;
  // 높이 → 층수 (주상복합은 포디움 2개 층 위로 주거층)
  const nOf = H => opt.pN ? (H >= opt.pH + hs.fh ? Math.min(hs.nCap, opt.pN + Math.floor((H - opt.pH + 1e-6) / hs.fh)) : 0) : (H >= hs.f1 ? Math.min(hs.nCap, Math.floor((H - hs.f1 + 1e-6) / hs.fh) + 1) : 0);
  const capT = T.nMax || 99, nOf2 = H => Math.min(capT, nOf(H));
  bl.forEach(b => { b.n = nOf2(maxH(fr, b, bl, env, hs)); });
  let keep = bl.filter(b => b.n >= minN);
  if (!keep.length) return null;
  // 지운 동 때문에 생긴 여유는 다시 계산 (북쪽 동이 빠지면 남쪽 동이 더 높아질 수 있음)
  keep.forEach(b => { b.n = nOf2(maxH(fr, b, keep, env, hs)); });
  keep = keep.filter(b => b.n >= minN);
  return keep.length ? keep : null;
}
function trimFar(bl, maxFA, podA, pN, dep) {
  const fa = C => podA + bl.reduce((t, b) => t + (b.u1 - b.u0) * (b.v1 - b.v0) * (Math.min(b.n, C) - pN), 0);
  const top = Math.max(...bl.map(b => b.n));
  let C = top; while (C > pN + 1 && fa(C) > maxFA + 1e-6) C--;
  bl.forEach(b => { b.n = Math.min(b.n, C); });
  // 그래도 넘으면 남쪽 동부터 뺌
  while (bl.length > 1 && fa(C) > maxFA + 1e-6) { bl.sort((a, b) => a.v1 - b.v1); bl.shift(); }
  return bl;
}
function bestLayout(p, env, hs, sb, T, ths, maxFA, maxBA, opt) {
  let best = null;
  ths.forEach(th => {
    const fr = opt.frame ? opt.frame(th) : frameOf(p, th, sb);
    if (!fr.G.cols.length) return;
    const span = fr.vMax - fr.vMin;
    for (let d = 10; d <= Math.min(110, span); d += 3) {
      const pitch = T.dep + d;
      for (let off = 0; off < Math.min(pitch, span); off += 4) {
        let bl = layoutOnce(fr, T, d, off, env, hs, opt); if (!bl) continue;
        const foot = bl.reduce((t, b) => t + (b.u1 - b.u0) * (b.v1 - b.v0), 0);
        if (!opt.pN && foot > maxBA + 1e-6) continue;
        bl = trimFar(bl.map(b => Object.assign({}, b)), maxFA, opt.podA || 0, opt.pN || 0);
        const gfa = (opt.podA || 0) + bl.reduce((t, b) => t + (b.u1 - b.u0) * (b.v1 - b.v0) * (b.n - (opt.pN || 0)), 0);
        const use = Math.min(gfa, maxFA), top = Math.max(...bl.map(b => b.n));
        // 점수: 용적률 → (거의 같으면) 낮은 최고층 → 적은 동 수 → 대지축 정렬
        const sc = use / maxFA * 1000 - top * 2 - bl.length * 0.5 - (opt.prefer != null ? Math.abs(th - opt.prefer) * 3 : 0);
        if (!best || sc > best.sc) best = { sc, fr, bl, d, off, gfa, use, top };
      }
    }
  });
  return best;
}
function aptAlt(p, settings, i) {
  const env = aptEnv(p), sb = setb(p), hs = heights(p, env), us = unitSpec(env.d), TY = typesOf(us);
  const area = +p.area || 0, zl = g.DLS.zoneLimit(p.zone, area), maxBA = area * ((+((p.plan || {}).bcr) || zl[0])) / 100, maxFA = area * ((+((p.plan || {}).far) || zl[1])) / 100;
  const SG = g.DLS.sitegeo, poly0 = p.fit && p.polygon && p.polygon.length > 2 && SG ? SG.shift(p, [p.polygon])[0] : null;
  const ths = poly0 ? axes(poly0) : [0], siteAxis = ths.length > 1 ? ths[1] : 0;
  const mixed = i === 2 && (isCom(p.zone) || /준주거/.test(p.zone) || env.d.kind !== 'apt');
  let res, T, podium = [], pN = 0, pH = 0;
  if (i === 0) {
    // 판상형: 줄 맞춤 + 엇갈림(동 길이별) 중 가장 나은 것
    [TY.slab].concat(TY.slab.lens.slice(0, 2).map(L => Object.assign({}, TY.slab, { lens: [L], stagger: true }))).forEach(t => {
      const r = bestLayout(p, env, hs, sb, t, ths, maxFA, maxBA, { prefer: siteAxis });
      if (r && (!res || r.sc > res.sc)) { res = r; T = t; }
    });
  }
  else if (i === 1) { T = TY.tower; res = bestLayout(p, env, hs, sb, T, ths, maxFA, maxBA, { prefer: siteAxis }); }
  else if (!mixed) { T = TY.slab; const alt = Math.abs(siteAxis) > 0.05 ? 0 : (ths[2] != null ? ths[2] : siteAxis); res = bestLayout(p, env, hs, sb, T, [alt], maxFA, maxBA, {}); res && (res.note = alt === 0 ? '정남향' : '대지축'); }
  else {
    // 주상복합: 대지축 좌표에서 1·2층 상가 포디움(건폐율 한도) + 그 위 타워
    T = TY.tower; pN = 2; pH = (+env.d.f1H || 5.5) + 4.5;
    const base = g.DLS.calc_setbacks ? g.DLS.calc_setbacks(p) : { front: 1, side: 0.5 };
    let pick = null;
    ths.forEach(th => {
      const F = frameOf(p, th, { front: base.front, side: base.side });
      const cols = F.G.cols.flatMap(c => c.runs.map(r => [c.x, r.y0, c.x + c.w, r.y1, r.top, 0, r.top]));
      const rs = trim(maxRects(cols, { n: 3, minW: 15, minD: 15, frac: 0.15, res: 1 }), maxBA - 2);
      const a = rs.reduce((t, q) => t + (q[2] - q[0]) * (q[3] - q[1]), 0);
      if (!pick || a > pick.a + 1) pick = { a, rs, th };
    });
    podium = pick ? pick.rs : [];
    const podA = podium.reduce((t, q) => t + (q[2] - q[0]) * (q[3] - q[1]), 0) * pN;
    const inside = (x, v0, v1) => podium.some(q => x >= q[0] && x <= q[2] && v0 >= q[1] - 1e-6 && v1 <= q[3] + 1e-6);
    res = pick ? bestLayout(p, env, hs, sb, T, [pick.th], maxFA, Infinity, { pN, pH, podA, inside }) : null;
  }
  if (!res || !res.bl.length) return null;
  const fr = res.fr, c = fr.c, s = fr.s, W = q => unrot(q, c, s), R4 = (u0, v0, u1, v1) => [W([u0, v0]), W([u1, v0]), W([u1, v1]), W([u0, v1])];
  const bl = res.bl.slice().sort((a, b) => b.v1 - a.v1 || a.u0 - b.u0);
  const Hof = n => pN ? pH + (n - pN) * hs.fh : hs.f1 + (n - 1) * hs.fh;
  // 동 그리기 재료: 외곽, 세대 칸 선, 코어
  const blds = bl.map((b, k) => {
    const L = b.u1 - b.u0, lines = [], cores = [];
    if (T.key === 'slab') {
      const pairs = Math.max(1, Math.round(L / (2 * us.uw + 5.5)));
      const pw = L / pairs;
      for (let j = 0; j < pairs; j++) {
        const x0 = b.u0 + j * pw, xc = x0 + pw / 2;
        if (j) lines.push([W([x0, b.v0]), W([x0, b.v1])]);
        cores.push(R4(xc - 2.75, b.v1 - 6.5, xc + 2.75, b.v1));                 // 북측 계단실 코어
        lines.push([W([xc - 2.75, b.v0]), W([xc - 2.75, b.v1 - 6.5])], [W([xc + 2.75, b.v0]), W([xc + 2.75, b.v1 - 6.5])]);
      }
    } else {
      const xc = (b.u0 + b.u1) / 2, vc = (b.v0 + b.v1) / 2;
      cores.push(R4(xc - 3.5, vc - 3.5, xc + 3.5, vc + 3.5));
      lines.push([W([xc, b.v0]), W([xc, vc - 3.5])], [W([xc, vc + 3.5]), W([xc, b.v1])], [W([b.u0, vc]), W([xc - 3.5, vc])], [W([xc + 3.5, vc]), W([b.u1, vc])]);
    }
    const upf = T.upf(L);
    return { name: (101 + k) + '동', n: b.n, H: r1(Hof(b.n)), poly: R4(b.u0, b.v0, b.u1, b.v1), lines, cores, loc: [b.u0, b.v0, b.u1, b.v1], upf, units: upf * (b.n - pN), gapN: b.gapN < Infinity ? r1(b.gapN) : null, area: r1(L * (b.v1 - b.v0)) };
  });
  const podPolys = podium.map(q => R4(q[0], q[1], q[2], q[3]));
  const podA1 = podium.reduce((t, q) => t + (q[2] - q[0]) * (q[3] - q[1]), 0);
  // 층별 (다각형 + 진북 기준 바운딩 사각형)
  const aabb = P => [Math.min(...P.map(q => q[0])), Math.min(...P.map(q => q[1])), Math.max(...P.map(q => q[0])), Math.max(...P.map(q => q[1]))];
  const topAt = x => { let t = -Infinity; const pl = fr.poly; for (let k = 0, j = pl.length - 1; k < pl.length; j = k++) { const [xi, yi] = pl[k], [xj, yj] = pl[j]; if ((xi > x) !== (xj > x)) t = Math.max(t, yi + (x - xi) * (yj - yi) / (xj - xi)); } return t; };
  const maxN = Math.max(pN, ...blds.map(b => b.n)), floors = []; let z = 0;
  for (let f = 1; f <= maxN; f++) {
    const fh = pN ? (f === 1 ? (+env.d.f1H || 5.5) : f <= pN ? 4.5 : hs.fh) : (f === 1 ? hs.f1 : hs.fh);
    const polys = f <= pN ? podPolys : blds.filter(b => b.n >= f).map(b => b.poly);
    const rects = polys.map(P => { const r = aabb(P), t = topAt((r[0] + r[2]) / 2); return [r1(r[0]), r1(r[1]), r1(r[2]), r1(r[3]), r1(t), 0, r1(t)]; });
    const a = f <= pN ? podA1 : blds.filter(b => b.n >= f).reduce((t, b) => t + b.area, 0);
    floors.push({ f, polys, rects, area: Math.floor(a * 10 + 1e-6) / 10, z0: z, z1: z + fh, use: f <= pN ? '근린생활시설' : (env.d.kind === 'ot' || env.d.kind === 'office' ? '업무시설' : env.d.kind === 'hotel' ? '숙박시설' : '공동주택') });
    z += fh;
  }
  const footPolys = pN ? podPolys : blds.map(b => b.poly);
  const foot = footPolys.map(P => aabb(P).map(r1));
  const ba = r1(pN ? podA1 : blds.reduce((t, b) => t + b.area, 0));
  const gfa = r1(floors.reduce((t, f) => t + f.area, 0)), height = r1(Math.max(...blds.map(b => b.H), pH));
  // 주차·세대: 사업수지 모듈과 같은 산식 (세대수는 배치상 세대 칸으로도 셈)
  let need = 0, hh = 0, ug = 0, cap = 0;
  try {
    const R = g.DLS.devel.bonus(p), F = g.DLS.devel.feas(p, settings, R, gfa), f = env.d.f;
    need = F.park; hh = F.hh; const ugA = area * (+f.ugBcr || 80) / 100, per = +f.perStall || 35;
    ug = Math.max(1, Math.ceil(need * per / ugA - 1e-9)); cap = ug * Math.floor(ugA / per);
  } catch (e) { /* 사업수지 모듈 없음 */ }
  const unitsGeo = blds.reduce((t, b) => t + b.units, 0);
  // 주출입: 가장 넓고 긴 접도 변 (지하주차장 램프도 이쪽)
  let entry = null;
  fr.G.edges.filter(E => E.road).forEach(E => { const L = Math.hypot(E.b[0] - E.a[0], E.b[1] - E.a[1]), sc = (E.w || 1) * Math.min(L, 40); if (L > 8 && (!entry || sc > entry.sc)) entry = { sc, E }; });
  if (entry) {
    const E = entry.E, m = [(E.a[0] + E.b[0]) / 2, (E.a[1] + E.b[1]) / 2], L = Math.hypot(E.b[0] - E.a[0], E.b[1] - E.a[1]);
    let nx = (E.b[1] - E.a[1]) / L, ny = -(E.b[0] - E.a[0]) / L; if (!pip(m[0] + nx * 0.5, m[1] + ny * 0.5, fr.L)) { nx = -nx; ny = -ny; }
    const wp = unrot(m, c, s), wn = unrot([nx, ny], c, s);
    entry = { p: [r1(wp[0]), r1(wp[1])], n: [wn[0], wn[1]], w: E.w ? Math.round(E.w) : 0 };
  }
  const deg = Math.round(fr.th * 180 / Math.PI);
  const orient = deg === 0 ? '정남향' : `남향에서 ${Math.abs(deg)}° ${deg > 0 ? '동' : '서'}쪽으로 (대지축)`;
  const nm = ['A안 · 판상형', 'B안 · 타워형(엇갈림)', mixed ? 'C안 · 주상복합(포디움+타워)' : `C안 · 판상형 ${res.note || ''}`][i];
  const LT = env.light, tight = blds.filter(b => b.gapN != null).reduce((m, b) => (!m || b.gapN < m.gapN ? b : m), null);
  const desc = [
    T.key === 'slab' ? `계단실형 2호 조합 판상동(깊이 ${T.dep}m), ${orient}` : `4호 조합 타워(${T.lens[0]}×${T.dep}m) 엇갈림 배치, ${orient}`,
    pN ? `1·2층 상가 포디움 ${r1(podA1)}㎡` : '',
    `${blds.length}개 동 · ${Math.min(...blds.map(b => b.n))}~${Math.max(...blds.map(b => b.n))}층`,
    hh ? `약 ${hh}세대 · 주차 ${need}대(지하 ${ug}층)` : ''
  ].filter(Boolean).join(' · ');
  const alt = {
    i, name: nm, desc, foot, footPolys, floors, env: g.DLS.envelope(p), height, ba, gfa,
    bcr: area ? r1(ba / area * 100) : 0, far: area ? r1(gfa / area * 100) : 0, maxBcr: r1(maxBA / area * 100), maxFar: r1(maxFA / area * 100), pilotiArea: 0,
    blds, podium: podPolys.length ? podPolys : null, entry, sb, apt: true, hh, unitsGeo, type: T.key, th: fr.th, orient, us,
    gaps: blds.filter(b => b.gapN != null).map(b => ({ a: b.name, d: b.gapN, H: b.H })),
    law: { LT, k: env.k, sun: env.sun, renew: env.renew, tight: tight ? { name: tight.name, d: tight.gapN, H: tight.H } : null },
    parking: { need, cap, stalls: [], byUse: {}, house: null, ug, accessible: need >= 10 ? Math.max(1, Math.round(need * 0.03)) : 0 }
  };
  return alt;
}
function trim(rs, target) {
  const out = []; let t = 0;
  rs.forEach(q => {
    const a = (q[2] - q[0]) * (q[3] - q[1]); if (t >= target - 1e-6) return;
    if (t + a <= target) { out.push(q); t += a; return; }
    const need = target - t, dep = need / (q[2] - q[0]); if (dep >= 8) { const o = q.slice(); o[1] = q[3] - dep; out.push(o); t = target; }
  });
  return out;
}
const _memo = { k: '', v: null };
function aptAlts(p, settings) {
  const k = JSON.stringify([p.id, p.zone, p.area, (p.polygon || []).length, p.polygon && p.polygon[0], p.fit, p.front, p.side, p.sunRule, p.sunSkip, p.plan, p.dv, (p.roadPolys || []).length, p.roadN, p.roadS, p.roadE, p.roadW]);
  if (_memo.k === k) return _memo.v;
  const v = aptAlts0(p, settings); _memo.k = k; _memo.v = v; return v;
}
function aptAlts0(p, settings) {
  const out = [0, 1, 2].map(i => { try { return aptAlt(p, settings, i); } catch (e) { console.warn('배치대안', i, e); return null; } });
  return out.every(Boolean) ? out : null;
}
g.DLS = Object.assign(g.DLS || {}, { layout: { maxRects, bestRect, grid, aptAlts, aptAlt, axes, frameOf } });
})(typeof window !== 'undefined' ? window : globalThis);
