// 대지 형상: 지적 경계 안에 들어가는 가장 큰 사각형(건축 가능한 직사각형)과 실제 접도 도로
// 좌표는 lookup() 과 같은 지역 좌표(m, 동=x, 북=y)
(function (g) {
'use strict';
const r1 = v => Math.round(v * 10) / 10;

function pip(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// 다각형 안 최대 직사각형 (격자 + 히스토그램 방식)
function fit(poly) {
  const xs = poly.map(q => q[0]), ys = poly.map(q => q[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), W = Math.max(...xs) - x0, H = Math.max(...ys) - y0;
  const res = Math.max(0.2, Math.max(W, H) / 400);
  const nx = Math.max(1, Math.floor(W / res)), ny = Math.max(1, Math.floor(H / res));
  const hgt = new Array(nx).fill(0);
  let best = { a: 0 };
  for (let j = 0; j < ny; j++) {
    const yc = y0 + (j + 0.5) * res;
    for (let i = 0; i < nx; i++) hgt[i] = pip(x0 + (i + 0.5) * res, yc, poly) ? hgt[i] + 1 : 0;
    const st = [];
    for (let i = 0; i <= nx; i++) {
      const hh = i < nx ? hgt[i] : 0;
      let start = i;
      while (st.length && st[st.length - 1][1] >= hh) {
        const [si, sh] = st.pop();
        const a = sh * (i - si);
        if (a > best.a) best = { a, i0: si, i1: i, j1: j + 1, j0: j + 1 - sh };
        start = si;
      }
      st.push([start, hh]);
    }
  }
  if (!best.a) return { x: 0, y: 0, w: W, d: H };
  return { x: r1(x0 + best.i0 * res), y: r1(y0 + best.j0 * res), w: r1((best.i1 - best.i0) * res), d: r1((best.j1 - best.j0) * res) };
}

// 사각형 각 변에서 바깥으로 광선을 쏴서 대지를 벗어나 처음 닿는 도로 필지를 찾고,
// 그 도로 폭 = 2 × 면적 ÷ 둘레 (길쭉한 도로 필지의 평균 폭)
const areaOf = pts => { let a = 0; pts.forEach((c, i) => { const n = pts[(i + 1) % pts.length]; a += c[0] * n[1] - n[0] * c[1]; }); return Math.abs(a) / 2; };
const perim = pts => pts.reduce((t, c, i) => { const n = pts[(i + 1) % pts.length]; return t + Math.hypot(n[0] - c[0], n[1] - c[1]); }, 0);
// 도로 하나 = 고리 여러 개(바깥 + 구멍). 안쪽 판정은 홀짝 규칙
const inG = (x, y, G) => G.reduce((c, r) => (pip(x, y, r) ? !c : c), false);
function roadWidths(site, fitR, roads) {
  const step = 0.25, which = (x, y) => roads.findIndex(G => inG(x, y, G));
  const wid = roads.map(G => { const P = G.reduce((t, r) => t + perim(r), 0), A = Math.max(0, areaOf(G[0]) - G.slice(1).reduce((t, r) => t + areaOf(r), 0)); return P > 0 ? 2 * A / P : 0; });
  const side = (pts, dx, dy) => {
    const hit = {}, at = {}, cross = {};
    pts.forEach(([x, y]) => {
      let t = 0;
      while (t < 60 && pip(x + dx * t, y + dy * t, site)) t += step;   // 대지 밖으로
      // 대지 경계 바로 바깥(0.8m 안)에 붙은 도로만 접도 도로로 본다
      for (let u = t; u < t + 0.8; u += step) {
        const k = which(x + dx * u, y + dy * u);
        if (k >= 0) {
          // 이 방향으로 도로를 가로지른 길이(건너편까지)
          let e = u; while (e < u + 60 && inG(x + dx * e, y + dy * e, roads[k])) e += step;
          hit[k] = (hit[k] || 0) + 1; (at[k] = at[k] || []).push([x + dx * (u + 1.5), y + dy * (u + 1.5)]); (cross[k] = cross[k] || []).push(e - u); return;
        }
      }
    });
    const ks = Object.keys(hit).filter(k => hit[k] >= 2);
    if (!ks.length) return 0;
    const k = ks.sort((a, b) => hit[b] - hit[a])[0];
    const ps = at[k], c = [ps.reduce((t, q) => t + q[0], 0) / ps.length, ps.reduce((t, q) => t + q[1], 0) / ps.length];
    // 폭 = min(평균 폭 2A/P, 가로지른 길이의 중앙값): 큰 교차로·넓은 도로망 필지의 과대 측정 방지
    const cs = cross[k].slice().sort((p1, p2) => p1 - p2), med = cs[Math.floor(cs.length / 2)];
    const w0 = Math.min(wid[k] || med, med || wid[k]);
    return { w: Math.max(1, Math.round(w0 * 2) / 2), at: c };
  };
  const { x, y, w, d } = fitR, n = 9, along = (a, b) => Array.from({ length: n }, (_, k) => a + (b - a) * (k + 0.5) / n);
  const S = side(along(x, x + w).map(v => [v, y + 0.1]), 0, -1), N = side(along(x, x + w).map(v => [v, y + d - 0.1]), 0, 1),
    Wd = side(along(y, y + d).map(v => [x + 0.1, v]), -1, 0), E = side(along(y, y + d).map(v => [x + w - 0.1, v]), 1, 0);
  const v = o => (o ? o.w : 0), a = o => (o ? o.at.map(q => r1(q)) : null);
  return { S: v(S), N: v(N), W: v(Wd), E: v(E), at: { S: a(S), N: a(N), W: a(Wd), E: a(E) } };
}

const outer = geom => { const c = geom.coordinates; return geom.type === 'MultiPolygon' ? c[0][0] : c[0]; };
// 모든 다각형의 고리들 [[바깥, 구멍…], …] (큰 도로 필지는 블록들이 구멍으로 들어 있음)
const polysOf = geom => (geom.type === 'MultiPolygon' ? geom.coordinates : [geom.coordinates]);
// 사각형 창으로 자르기 (Sutherland–Hodgman)
function clipRect(pts, x0, y0, x1, y1) {
  let out = pts;
  const edges = [[q => q[0] >= x0, (a, b) => { const t = (x0 - a[0]) / (b[0] - a[0]); return [x0, a[1] + t * (b[1] - a[1])]; }],
    [q => q[0] <= x1, (a, b) => { const t = (x1 - a[0]) / (b[0] - a[0]); return [x1, a[1] + t * (b[1] - a[1])]; }],
    [q => q[1] >= y0, (a, b) => { const t = (y0 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), y0]; }],
    [q => q[1] <= y1, (a, b) => { const t = (y1 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), y1]; }]];
  edges.forEach(([inside, cut]) => {
    const inp = out; out = [];
    inp.forEach((b, i) => { const a = inp[(i + inp.length - 1) % inp.length]; if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); } else if (inside(a)) out.push(cut(a, b)); });
  });
  return out.map(q => [r1(q[0]), r1(q[1])]);
}

// lookup 에서 대지 필지(ring)를 얻은 뒤 호출: 주변 필지를 받아 도로 · 이웃 · 최대 사각형을 계산
async function analyze(p, ring, q, jsonp) {
  const lat0r = ring[0][1] * Math.PI / 180, mx = 111320 * Math.cos(lat0r), my = 110950;
  const loc = c => [(c[0] - ring[0][0]) * mx, (c[1] - ring[0][1]) * my];
  const l0 = ring.slice(0, -1).map(loc), minX = Math.min(...l0.map(c => c[0])), minY = Math.min(...l0.map(c => c[1]));
  const P = c => { const v = loc(c); return [r1(v[0] - minX), r1(v[1] - minY)]; };
  const site = ring.slice(0, -1).map(P);
  const lons = ring.map(c => c[0]), lats = ring.map(c => c[1]), pad = 45;
  const box = `BOX(${Math.min(...lons) - pad / mx},${Math.min(...lats) - pad / my},${Math.max(...lons) + pad / mx},${Math.max(...lats) + pad / my})`;
  let feats = [];
  try {
    const r = await jsonp('https://api.vworld.kr/req/data?' + q({ service: 'data', request: 'GetFeature', data: 'LP_PA_CBND_BUBUN', geomFilter: box, crs: 'EPSG:4326', size: 1000, geometry: 'true' }));
    feats = (r.response && r.response.result && r.response.result.featureCollection.features) || [];
  } catch (e) { feats = []; }
  // 건물 외곽(도로명주소 건물 LT_C_SPBD): 대지 안 = 기존 건축물, 밖 = 주변 맥락
  let bf = [];
  try {
    const r = await jsonp('https://api.vworld.kr/req/data?' + q({ service: 'data', request: 'GetFeature', data: 'LT_C_SPBD', geomFilter: box, crs: 'EPSG:4326', size: 1000, geometry: 'true' }));
    bf = (r.response && r.response.result && r.response.result.featureCollection.features) || [];
  } catch (e) { bf = []; }
  p.bldPolys = bf.map(f => {
    const pts = outer(f.geometry).slice(0, -1).map(P), pr = f.properties || {};
    const inn = pts.filter(c => pip(c[0], c[1], site)).length / Math.max(1, pts.length);
    const cx = pts.reduce((t, c) => t + c[0], 0) / pts.length, cy = pts.reduce((t, c) => t + c[1], 0) / pts.length;
    return { pts, up: +pr.gro_flo_co || 0, down: +pr.und_flo_co || 0, name: (pr.bld_nm || pr.buld_nm || '').trim(), on: inn >= 0.5 || pip(cx, cy, site) };
  }).filter(b => b.pts.length > 2);
  if (g.DLS.hyeonhwang && p.bldTrace) g.DLS.hyeonhwang.use(p);   // 세움터 현황도로 바꿔 둔 건물선 유지
  const roads = [], nbr = [];
  const sx = site.map(c => c[0]), sy = site.map(c => c[1]);
  const W0 = Math.min(...sx) - pad, W1 = Math.max(...sx) + pad, H0 = Math.min(...sy) - pad, H1 = Math.max(...sy) + pad;
  feats.forEach(f => {
    if ((p.pnus && p.pnus.length ? p.pnus : [p.pnu]).includes(f.properties.pnu)) return;
    if (/도$/.test(f.properties.jibun || '')) {
      // 구멍까지 포함해 창 안으로 잘라 둔다 (바깥 고리만 쓰면 블록 전체가 도로로 잡힘)
      polysOf(f.geometry).forEach(poly => {
        const G = poly.map(rg => clipRect(rg.slice(0, -1).map(P), W0, H0, W1, H1)).filter(rg => rg.length > 2);
        if (G.length) roads.push(G);
      });
    } else nbr.push(outer(f.geometry).slice(0, -1).map(P));
  });
  const fr = fit(site);
  const rw = roads.length ? roadWidths(site, fr, roads) : null;
  p.fit = fr;
  // 그림·출력용: 고리를 펼쳐 두고 구멍 표시를 따로 둔다 (홀짝 채우기)
  p.roadPolys = roads.flat(); p.roadHole = roads.flatMap(G => G.map((r, i) => i > 0)); p.roadGrp = roads.flatMap((G, k) => G.map(() => k)); p.nbrPolys = nbr;
  p.width = fr.w; p.depth = fr.d;
  if (rw) { p.roadS = rw.S; p.roadN = rw.N; p.roadE = rw.E; p.roadW = rw.W; p.roadAt = rw.at; } else { p.roadS = p.roadN = p.roadE = p.roadW = 0; p.roadAt = null; }
  p.roadSrc = 'vworld';
  return { fit: fr, roads: rw };
}

// 규모 계산 좌표(사각형 왼쪽 아래 = 0,0)로 옮긴 다각형들
const shift = (p, list) => (list || []).map(pts => pts.map(q => [r1(q[0] - p.fit.x), r1(q[1] - p.fit.y)]));

// GIS 건물 외곽은 지적과 수십 cm 어긋나는 일이 많다: 대지 밖으로 나간 점은 가장 가까운 대지경계 위로 붙인다
function snapInside(pts, poly) {
  const near = (x, y) => {
    let best = null, bd = Infinity;
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
      let t = L ? ((x - a[0]) * dx + (y - a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
      const px = a[0] + t * dx, py = a[1] + t * dy, d = Math.hypot(x - px, y - py);
      if (d < bd) { bd = d; best = [r1(px), r1(py)]; }
    });
    return best;
  };
  return pts.map(c => (pip(c[0], c[1], poly) ? c : near(c[0], c[1])));
}
g.DLS = Object.assign(g.DLS || {}, { sitegeo: { fit, analyze, roadWidths, shift, pip, inG, snapInside } });
})(typeof window !== 'undefined' ? window : globalThis);
