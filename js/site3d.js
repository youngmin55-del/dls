/* 반경 대지 모델 → 스케치업 루비 (2018 호환)
   지적(브이월드 LP_PA_CBND_BUBUN) · 건물(브이월드 LT_C_SPBD, 지상층수) · 지형(AWS Terrain Tiles, SRTM 등 공개 DEM)
   실행하면 모델에 그룹을 만들고, .rb 파일 옆에 같은 이름의 .skp 파일을 저장한다. */
(function (g) {
'use strict';
const FLOOR_H = 3.3;          // 층고 가정(m)
const DEM_Z = 15;             // 지형 타일 줌 (픽셀 약 4m, 원자료 해상도는 약 30m)

function jsonp(url, ms) {
  return new Promise((res, rej) => {
    const cb = 'dls3d' + Math.random().toString(36).slice(2), s = document.createElement('script');
    const done = () => { g[cb] = () => {}; s.remove(); clearTimeout(t); };
    const t = setTimeout(() => { done(); rej(new Error('응답 시간 초과')); }, ms || 30000);
    g[cb] = d => { done(); res(d); };
    s.onerror = () => { done(); rej(new Error('브이월드 연결 실패')); };
    s.src = url + '&callback=' + cb;
    document.head.appendChild(s);
  });
}

async function fetchLayer(q, layer, box, onPage) {
  const out = [];
  for (let page = 1; page <= 30; page++) {
    const r = await jsonp('https://api.vworld.kr/req/data?' + q({ service: 'data', request: 'GetFeature', data: layer, geomFilter: box, crs: 'EPSG:4326', size: 1000, page, geometry: 'true' }));
    const R = r.response || {};
    if (R.status === 'NOT_FOUND') break;
    if (R.status !== 'OK') throw new Error((R.error && R.error.text) || layer + ' 조회 실패');
    out.push(...R.result.featureCollection.features);
    if (onPage) onPage(page, +(R.page && R.page.total) || 1);
    if (page >= (+(R.page && R.page.total) || 1)) break;
  }
  return out;
}

// 지형 타일(terrarium PNG) → 고도(m)
async function demSampler(lon0, lat0, lon1, lat1) {
  const n = 2 ** DEM_Z;
  const tx = lon => (lon + 180) / 360 * n;
  const ty = lat => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n; };
  const x0 = Math.floor(tx(lon0)), x1 = Math.floor(tx(lon1)), y0 = Math.floor(ty(lat1)), y1 = Math.floor(ty(lat0));
  const tiles = {};
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const jobs = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push([x, y]);
  for (const [x, y] of jobs) {
    const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${DEM_Z}/${x}/${y}.png`);
    if (!r.ok) throw new Error('지형 자료를 받지 못했습니다');
    const img = await createImageBitmap(await r.blob());
    cx.clearRect(0, 0, 256, 256); cx.drawImage(img, 0, 0);
    const d = cx.getImageData(0, 0, 256, 256).data, a = new Float32Array(65536);
    for (let i = 0; i < 65536; i++) a[i] = Math.max(0, d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768); // 바다는 0m
    tiles[x + '/' + y] = a;
  }
  const px = (X, Y) => {
    const tX = Math.floor(X / 256), tY = Math.floor(Y / 256), t = tiles[tX + '/' + tY];
    if (!t) return 0;
    return t[(Y - tY * 256) * 256 + (X - tX * 256)];
  };
  return (lon, lat) => { // 쌍선형 보간
    const X = tx(lon) * 256 - 0.5, Y = ty(lat) * 256 - 0.5, ix = Math.floor(X), iy = Math.floor(Y), fx = X - ix, fy = Y - iy;
    return px(ix, iy) * (1 - fx) * (1 - fy) + px(ix + 1, iy) * fx * (1 - fy) + px(ix, iy + 1) * (1 - fx) * fy + px(ix + 1, iy + 1) * fx * fy;
  };
}

const outer = geom => {
  if (!geom) return null;
  const c = geom.coordinates;
  if (geom.type === 'Polygon') return c[0];
  if (geom.type === 'MultiPolygon') return c.reduce((a, b) => (b[0].length > a.length ? b[0] : a), c[0][0]);
  return null;
};

// 등고선 (marching squares) — 면 방식일 때 지형 위에 선으로 표시
function contours(Z, nx, ny, cell, x0, y0, levels) {
  const segs = [];
  const P = (i, j) => [x0 + i * cell, y0 + j * cell];
  for (const L of levels) {
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const v = [Z[j * nx + i], Z[j * nx + i + 1], Z[(j + 1) * nx + i + 1], Z[(j + 1) * nx + i]];
      if (v.some(z => z == null)) continue;
      const c = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], pts = [];
      for (let k = 0; k < 4; k++) {
        const a = v[k] - L, b = v[(k + 1) % 4] - L;
        if ((a < 0) !== (b < 0)) { const t = a / (a - b), p = c[k], q = c[(k + 1) % 4]; pts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, L]); }
      }
      if (pts.length >= 2) segs.push(pts[0], pts[1]);
      if (pts.length === 4) segs.push(pts[2], pts[3]);
    }
  }
  return segs;
}

/* opts: { radius, interval, mode: 'step'|'surface', buildings: bool } */
async function build(p, settings, opts, progress) {
  const K = g.DLS_KEYS || {};
  const key = settings.vworldKey || K.vworld, domain = settings.domain || K.domain || (/^https?:/.test(location.origin) ? location.origin : 'https://youngmin55-del.github.io');
  if (!key) throw new Error('설정에서 브이월드 인증키를 먼저 넣어주세요');
  if (!p.addr) throw new Error('지번 주소를 입력해 주세요');
  const R = Math.max(100, Math.min(1500, +opts.radius || 1000)), IV = Math.max(0.5, +opts.interval || 5);
  const step = opts.mode !== 'surface';
  const say = m => progress && progress(m);
  const q = o => Object.entries(Object.assign({ key, domain, format: 'json' }, o)).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');

  say('지번 위치 찾는 중…');
  const gc = await jsonp('https://api.vworld.kr/req/address?' + q({ service: 'address', request: 'getcoord', type: 'parcel', address: p.addr, crs: 'EPSG:4326' }));
  const pt = gc.response && gc.response.result && gc.response.result.point;
  if (!pt) throw new Error((gc.response && gc.response.error && gc.response.error.text) || '지번을 찾지 못했습니다');
  const cx = +pt.x, cy = +pt.y;

  // 좌표 원점: 대지 조회(lookup)와 같은 방식이라 Mass 스크립트와 겹쳐진다
  const site = ((await jsonp('https://api.vworld.kr/req/data?' + q({ service: 'data', request: 'GetFeature', data: 'LP_PA_CBND_BUBUN', geomFilter: `POINT(${cx} ${cy})`, crs: 'EPSG:4326' }))).response.result || { featureCollection: { features: [] } }).featureCollection.features[0];
  const sring = site ? outer(site.geometry) : [[cx, cy]];
  // 여러 필지면 조회 때 저장한 원점(p.origin)을 그대로 쓴다
  const O = p.origin && p.polygon ? p.origin : null;
  const lon0 = O ? O.lon0 : sring[0][0], lat0 = O ? O.lat0 : sring[0][1], mx = 111320 * Math.cos(lat0 * Math.PI / 180), my = 110950;
  const loc0 = O ? p.polygon.map(c => [c[0] + O.minX, c[1] + O.minY]) : sring.slice(0, -1).map(c => [(c[0] - lon0) * mx, (c[1] - lat0) * my]);
  const minX = O ? O.minX : Math.min(...loc0.map(c => c[0])), minY = O ? O.minY : Math.min(...loc0.map(c => c[1]));
  // 규모 좌표(경계 안 최대 사각형의 왼쪽 아래 = 0,0)와 맞춤 → Mass 스크립트와 겹침
  const fx = p.fit ? +p.fit.x || 0 : 0, fy = p.fit ? +p.fit.y || 0 : 0;
  const L = (lon, lat) => [(lon - lon0) * mx - minX - fx, (lat - lat0) * my - minY - fy];
  const toLL = (x, y) => [(x + minX + fx) / mx + lon0, (y + minY + fy) / my + lat0];
  const [sx, sy] = L(cx, cy); // 대지 중심
  const dlon = R / mx, dlat = R / my;
  const box = `BOX(${cx - dlon},${cy - dlat},${cx + dlon},${cy + dlat})`;
  const inside = (x, y, m) => Math.hypot(x - sx, y - sy) <= R - (m || 0);

  say('지형 자료 받는 중…');
  const dem = await demSampler(cx - dlon * 1.05, cy - dlat * 1.05, cx + dlon * 1.05, cy + dlat * 1.05);
  const cell = Math.max(5, Math.round(R / 100));
  const nx = Math.ceil(2 * R / cell) + 1, ny = nx, gx0 = sx - R, gy0 = sy - R;
  const H = new Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = gx0 + i * cell, y = gy0 + j * cell;
    H[j * nx + i] = inside(x, y, -cell) ? dem(...toLL(x, y)) : null;
  }
  const h0 = dem(cx, cy); // 대지 표고 → 0m 기준
  const lv = h => Math.floor(h / IV) * IV;
  const base0 = step ? lv(h0) : h0;
  // 면 방식: 격자 꼭짓점 고도 / 계단 방식: 셀 중심 고도를 간격으로 내림
  const Z = H.map(h => (h == null ? null : Math.round((h - base0) * 100) / 100));
  const Q = [];
  if (step) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = [H[j * nx + i], H[j * nx + i + 1], H[(j + 1) * nx + i], H[(j + 1) * nx + i + 1]];
    const xm = gx0 + (i + 0.5) * cell, ym = gy0 + (j + 0.5) * cell;
    Q.push(v.some(h => h == null) || !inside(xm, ym) ? null : Math.round((lv(v.reduce((a, b) => a + b) / 4) - base0) / IV));
  }
  const zAt = (x, y) => {
    const i = Math.floor((x - gx0) / cell), j = Math.floor((y - gy0) / cell);
    if (i < 0 || j < 0 || i >= nx - 1 || j >= ny - 1) return 0;
    if (step) { const k = Q[j * (nx - 1) + i]; return k == null ? 0 : k * IV; }
    const fx = (x - gx0) / cell - i, fy = (y - gy0) / cell - j, z = [Z[j * nx + i], Z[j * nx + i + 1], Z[(j + 1) * nx + i], Z[(j + 1) * nx + i + 1]];
    if (z.some(v => v == null)) return 0;
    return z[0] * (1 - fx) * (1 - fy) + z[1] * fx * (1 - fy) + z[2] * (1 - fx) * fy + z[3] * fx * fy;
  };

  say('지적도 받는 중…');
  const parcels = await fetchLayer(q, 'LP_PA_CBND_BUBUN', box, (a, b) => say(`지적도 받는 중… ${a}/${b}`));
  let blds = [];
  if (opts.buildings !== false) {
    say('주변 건물 받는 중…');
    blds = await fetchLayer(q, 'LT_C_SPBD', box, (a, b) => say(`주변 건물 받는 중… ${a}/${b}`));
  }

  say('스케치업 파일 만드는 중…');
  const f1 = v => Math.round(v * 100) / 100;
  const ringLocal = ring => {
    const pts = ring.map(c => L(c[0], c[1]));
    if (pts.length > 1 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.01) pts.pop();
    return pts;
  };
  const cen = pts => [pts.reduce((t, c) => t + c[0], 0) / pts.length, pts.reduce((t, c) => t + c[1], 0) / pts.length];
  const sitePnus = p.pnus && p.pnus.length ? p.pnus : [site && site.properties.pnu];

  const PAR = [], ROAD = [], ROADC = [];
  let sitePts = null;
  // 지적선을 지형에 딱 붙이기: 변을 잘게 나눠 점마다 지반고를 준다 (지형 격자 절반 간격)
  const dstep = Math.max(2.5, cell / 2);
  const drape = (pts, closed) => {
    const out = [], n = pts.length, m = closed ? n : n - 1;
    for (let i = 0; i < m; i++) {
      const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L / dstep));
      for (let j = 0; j < k; j++) { const x = a[0] + (b[0] - a[0]) * j / k, y = a[1] + (b[1] - a[1]) * j / k; out.push([f1(x), f1(y), f1(zAt(x, y) + 0.08)]); }
    }
    if (!closed) { const e = pts[n - 1]; out.push([f1(e[0]), f1(e[1]), f1(zAt(e[0], e[1]) + 0.08)]); }
    return out;
  };
  parcels.forEach(ft => {
    const ring = outer(ft.geometry); if (!ring) return;
    const pts = ringLocal(ring); if (pts.length < 3) return;
    const [x, y] = cen(pts); if (!inside(x, y) && !/도$/.test(ft.properties.jibun || '')) return;
    const z3 = drape(pts, true);
    if (sitePnus.includes(ft.properties.pnu)) { if (!O) sitePts = z3; }
    else if (/도$/.test(ft.properties.jibun || '')) {
      // 큰 도로 필지는 블록들이 구멍으로 들어 있다: 구멍 경계선도 그린다
      const g = ft.geometry, polys = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates];
      const z = c => [f1(c[0]), f1(c[1]), f1(zAt(c[0], c[1]) + 0.05)];
      polys.forEach(pl => pl.forEach(rg => {
        const q = ringLocal(rg); if (q.length < 3) return;
        const inn = q.map(c => inside(c[0], c[1]));
        if (inn.every(Boolean)) { ROAD.push(drape(q, true)); return; }
        // 반경 밖으로 나가는 고리는 안쪽 구간만 열린 선으로
        let ch = [];
        q.concat([q[0]]).forEach((c, k) => { if (inn[k % q.length]) ch.push(c); else { if (ch.length > 1) ROADC.push(drape(ch, false)); ch = []; } });
        if (ch.length > 1) ROADC.push(drape(ch, false));
      }));
    } else PAR.push(z3);
  });
  if (O) sitePts = drape(loc0.map(c => [c[0] - minX - fx, c[1] - minY - fy]), true);
  const BLD = [], ONSITE = [];
  let unknownFl = 0;
  blds.forEach(ft => {
    const ring = outer(ft.geometry); if (!ring) return;
    const pts = ringLocal(ring); if (pts.length < 3) return;
    const [x, y] = cen(pts); if (!inside(x, y)) return;
    let fl = parseInt(ft.properties.gro_flo_co, 10) || 0;
    if (!fl) { fl = 2; unknownFl++; }   // 층수 미상은 2층으로 가정
    const z0 = Math.min(...pts.map(c => zAt(c[0], c[1])));
    const rec = [f1(z0), f1(fl * FLOOR_H), pts.map(c => [f1(c[0]), f1(c[1])])];
    // 대상 대지 안 기존 건물은 따로 (철거 검토용)
    const sp = loc0.map(c => [c[0] - minX - fx, c[1] - minY - fy]);
    const onSite = loc0.length > 2 && pip(x, y, sp);
    if (onSite && g.DLS.sitegeo && g.DLS.sitegeo.snapInside) rec[2] = g.DLS.sitegeo.snapInside(rec[2], sp).map(c => [f1(c[0]), f1(c[1])]);   // 지적 밖으로 나간 점은 경계에 붙임
    (onSite ? ONSITE : BLD).push(rec);
  });
  const zr = Z.filter(v => v != null), zmin = Math.min(...zr), zmax = Math.max(...zr);
  const levels = []; for (let l = Math.ceil(zmin / IV) * IV; l <= zmax; l += IV) levels.push(Math.round(l * 100) / 100);
  const CL = step ? [] : contours(Z, nx, ny, cell, gx0, gy0, levels);

  const title = `${p.name || p.addr} 반경${R}m`;
  return { rb: ruby({ title, addr: p.addr, R, IV, step, cell, nx, ny, gx0, gy0, Z, Q, sx, sy, h0, PAR, ROAD, ROADC, sitePts, BLD, ONSITE, CL, zmin }), stats: { parcels: PAR.length + ROAD.length, buildings: BLD.length, unknownFl, h0: Math.round(h0 * 10) / 10, zmin: Math.round(zmin), zmax: Math.round(zmax) } };
}

function pip(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

const J = v => JSON.stringify(v).replace(/null/g, 'nil');

function ruby(d) {
  const q = t => "'" + String(t).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  const fname = String(d.title).replace(/[\\/:*?"<>|']+/g, '_');
  const L = [
    '# encoding: utf-8',
    `# 디엘에스 기획설계 — ${d.addr} 반경 ${d.R}m 대지 모델`,
    `# 지형: ${d.step ? '계단식' : '면'} · 등고선 간격 ${d.IV}m · 대지 표고 약 ${Math.round(d.h0 * 10) / 10}m 를 0m로 둠`,
    '# 자료: 브이월드 연속지적도·도로명주소 건물(지상층수 × 3.3m), 지형은 AWS Terrain Tiles(SRTM 등 공개 DEM, 약 30m 해상도)',
    '# 스케치업에 DLS 기획설계 확장이 켜져 있으면 내려받는 즉시 .skp 로 바뀌어 프로젝트 검토 폴더(또는 다운로드 폴더)에 저장됩니다',
    '',
    'model = Sketchup.active_model',
    "model.start_operation('DLS 대지 모델', true)",
    'layer = lambda { |n| model.layers[n] || model.layers.add(n) }',
    'mat = lambda { |n, rgb, a| m = model.materials[n] || model.materials.add(n); m.color = Sketchup::Color.new(*rgb); m.alpha = a; m }',
    "m_ter = mat.call('DLS_지형', [214, 210, 196], 1.0)",
    "m_bld = mat.call('DLS_주변건물', [235, 235, 232], 1.0)",
    "m_old = mat.call('DLS_대지내기존건물', [240, 170, 120], 0.6)",
    "m_site = mat.call('DLS_대상지', [133, 206, 209], 1.0)",
    'P = lambda { |a| Geom::Point3d.new(a[0].m, a[1].m, (a[2] || 0).m) }',
    `root = model.active_entities.add_group`, `root.name = ${q(d.title)}`,
    `IV = ${d.IV}; CELL = ${d.cell}; NX = ${d.nx}; NY = ${d.ny}; X0 = ${Math.round(d.gx0 * 100) / 100}; Y0 = ${Math.round(d.gy0 * 100) / 100}`,
    ''
  ];
  if (d.step) {
    L.push(
      '# ---------- 지형 (계단식) ----------',
      `Q = ${J(d.Q)}`,
      'tg = root.entities.add_group; tg.name = "지형 (계단식 #{IV}m)"; tg.layer = layer.call("DLS_지형")',
      'mesh = Geom::PolygonMesh.new',
      'qa = lambda { |i, j| (i < 0 || j < 0 || i >= NX - 1 || j >= NY - 1) ? nil : Q[j * (NX - 1) + i] }',
      'XY = lambda { |i, j, z| Geom::Point3d.new((X0 + i * CELL).m, (Y0 + j * CELL).m, z.m) }',
      'qmin = Q.compact.min - 1',
      '(0...NY - 1).each do |j| (0...NX - 1).each do |i|',
      '  k = qa.call(i, j); next unless k',
      '  z = k * IV',
      '  mesh.add_polygon(XY.call(i, j, z), XY.call(i + 1, j, z), XY.call(i + 1, j + 1, z), XY.call(i, j + 1, z))',
      '  # 옆 칸과 높이가 다르면 벽, 바깥 가장자리는 바닥까지 벽',
      '  [[1, 0, i + 1, j, i + 1, j + 1], [0, 1, i + 1, j + 1, i, j + 1], [-1, 0, i, j + 1, i, j], [0, -1, i, j, i + 1, j]].each do |di, dj, ai, aj, bi, bj|',
      '    n = qa.call(i + di, j + dj)',
      '    if n.nil? then lo = qmin * IV',
      '    elsif n < k then lo = n * IV',
      '    else next end',
      '    mesh.add_polygon(XY.call(ai, aj, z), XY.call(bi, bj, z), XY.call(bi, bj, lo), XY.call(ai, aj, lo))',
      '  end',
      'end end',
      'tg.entities.add_faces_from_mesh(mesh, 0, m_ter)',
      '# 같은 면 안의 격자선 지우기',
      'tg.entities.grep(Sketchup::Edge).each do |e|',
      '  next unless e.valid?',
      '  fs = e.faces',
      '  e.erase! if fs.size == 2 && fs[0].normal.samedirection?(fs[1].normal)',
      'end',
      'tg.entities.grep(Sketchup::Face).each { |f| f.reverse! if f.normal.z < -0.5; f.material = m_ter }',
      ''
    );
  } else {
    L.push(
      '# ---------- 지형 (면) ----------',
      `Z = ${J(d.Z)}`,
      'tg = root.entities.add_group; tg.name = "지형 (면)"; tg.layer = layer.call("DLS_지형")',
      'mesh = Geom::PolygonMesh.new',
      'zp = lambda { |i, j| z = Z[j * NX + i]; z && Geom::Point3d.new((X0 + i * CELL).m, (Y0 + j * CELL).m, z.m) }',
      '(0...NY - 1).each do |j| (0...NX - 1).each do |i|',
      '  a, b, c, e = zp.call(i, j), zp.call(i + 1, j), zp.call(i + 1, j + 1), zp.call(i, j + 1)',
      '  next unless a && b && c && e',
      '  mesh.add_polygon(a, b, c); mesh.add_polygon(a, c, e)',
      'end end',
      'tg.entities.add_faces_from_mesh(mesh, 12, m_ter)  # 부드럽게(soft+smooth)',
      'tg.entities.grep(Sketchup::Face).each { |f| f.reverse! if f.normal.z < 0 }',
      `CL = ${J(d.CL.map(p => p.map(v => Math.round(v * 100) / 100)))}`,
      'cg = root.entities.add_group; cg.name = "등고선 #{IV}m"; cg.layer = layer.call("DLS_등고선")',
      '(0...CL.size / 2).each { |k| a = CL[2 * k]; b = CL[2 * k + 1]; cg.entities.add_line(P.call(a), P.call(b)) rescue nil }',
      ''
    );
  }
  L.push(
    '# ---------- 지적 ----------',
    `PAR = ${J(d.PAR)}`, `ROAD = ${J(d.ROAD)}`,
    'drw = lambda { |name, tag, list| g = root.entities.add_group; g.name = name; g.layer = layer.call(tag); list.each { |pts| g.entities.add_edges((pts + [pts[0]]).map { |a| P.call(a) }) rescue nil }; g }',
    'drw.call("지적", "DLS_지적", PAR)',
    'rg = drw.call("지적 (도로)", "DLS_지적_도로", ROAD)',
    `ROADC = ${J(d.ROADC || [])}`,
    'ROADC.each { |pts| rg.entities.add_edges(pts.map { |a| P.call(a) }) rescue nil }',
    ''
  );
  if (d.sitePts) L.push(
    `SITE = ${J(d.sitePts)}`,
    'sg = root.entities.add_group; sg.name = "대상지"; sg.layer = layer.call("DLS_대상지")',
    'sg.entities.add_edges((SITE + [SITE[0]]).map { |a| P.call(a) })',
    'begin; f = sg.entities.add_face(SITE.map { |a| P.call([a[0], a[1], 0.1]) }); f.reverse! if f.normal.z < 0; f.material = m_site; rescue; end',
    ''
  );
  L.push(
    '# ---------- 건물 (지상층수 × 3.3m) ----------',
    `BLD = ${J(d.BLD)}`, `OLD = ${J(d.ONSITE)}`,
    'mk = lambda do |list, name, tag, m|',
    '  g = root.entities.add_group; g.name = name; g.layer = layer.call(tag)',
    '  list.each do |z0, h, pts|',
    '    begin',
    '      b = g.entities.add_group',
    '      f = b.entities.add_face(pts.map { |a| Geom::Point3d.new(a[0].m, a[1].m, z0.m) })',
    '      next unless f',
    '      f.reverse! if f.normal.z < 0',
    '      f.pushpull(h.m)',
    '      b.entities.grep(Sketchup::Face).each { |x| x.material = m }',
    '    rescue',
    '    end',
    '  end',
    'end',
    'mk.call(BLD, "주변 건물", "DLS_주변건물", m_bld)',
    'mk.call(OLD, "대지 내 기존 건물", "DLS_대지내기존건물", m_old)',
    '',
    `c = root.entities.add_circle(Geom::Point3d.new(${Math.round(d.sx * 100) / 100}.m, ${Math.round(d.sy * 100) / 100}.m, 0), Z_AXIS, ${d.R}.m, 96)`,
    'model.commit_operation',
    'model.active_view.zoom_extents',
    '# 같은 폴더에 .skp 저장 (그룹을 컴포넌트로 저장) — 앱의 .skp 자동 변환(DLS_JOB)일 때는 그쪽에서 저장',
    'unless ENV["DLS_JOB"]',
    'begin',
    `  path = File.join(File.dirname(__FILE__), ${q(fname + '.skp')})`,
    '  root.to_component.definition.save_as(path)',
    '  puts "DLS: 완료 — #{path}"',
    'rescue => e',
    '  puts "DLS: 모델은 만들었고 .skp 저장은 실패했습니다 (#{e.message}). 파일 > 다른 이름으로 저장 하세요."',
    'end',
    'end',
    ''
  );
  return L.join('\r\n');
}

// 설계도구 화면 카드
const OPT = { s3Radius: ['1000', '500', '300'], s3Int: ['5', '2', '1', '10'], s3Mode: ['계단식', '면'], s3Bld: ['포함', '제외'] };
function card(p) {
  const s = (k, label, unit) => `<label class="f">${label}<select class="fi" data-p="${k}">${OPT[k].map(o => `<option ${(p[k] || OPT[k][0]) === o ? 'selected' : ''} value="${o}">${o}${unit || ''}</option>`).join('')}</select></label>`;
  return `<div class="card" style="margin-top:14px"><div class="ttl"><h3>주변 대지 모델 (스케치업)</h3><span class="chip ok">지번 자동</span></div>
  <p style="color:var(--sub);margin:-4px 0 6px;font-size:13.5px">지번을 중심으로 지형 · 지적 · 주변 건물을 만듭니다. Mass 3안 스크립트와 같은 좌표라 같은 모델에 겹쳐집니다.</p>
  <div class="form"><div class="two">${s('s3Radius', '반경', 'm')}${s('s3Int', '등고선 간격', 'm')}</div><div class="two">${s('s3Mode', '지형 방식')}${s('s3Bld', '주변 건물')}</div></div>
  <div class="row" style="margin-top:14px"><button class="btn" data-x="site3d">스케치업 대지 모델 (.skp)</button><span id="s3msg" style="color:var(--sub);font-size:13px;align-self:center"></span></div>
  <p class="sample" style="margin:12px 0 0">작업 폴더가 연결된 PC에서는 프로젝트 검토 폴더에 .skp 로 바로 저장됩니다(스케치업이 잠깐 열림). 건물 높이는 층수 × 3.3m, 지형은 약 30m 해상도 공개 자료라 개략 검토용입니다.</p></div>`;
}

async function run(p, settings, download, toast) {
  const msg = t => { const el = document.getElementById('s3msg'); if (el) el.textContent = t; };
  const btn = document.querySelector('[data-x="site3d"]');
  if (btn) { if (btn.disabled) return; btn.disabled = true; }
  try {
    const r = await build(p, settings, { radius: p.s3Radius || 1000, interval: p.s3Int || 5, mode: p.s3Mode === '면' ? 'surface' : 'step', buildings: p.s3Bld !== '제외' }, msg);
    download(`${p.name || '대지'}_반경${p.s3Radius || 1000}m_대지모델.rb`, r.rb);
    msg(`지적 ${r.stats.parcels.toLocaleString()}필지(지형에 붙임) · 주변 건물 ${r.stats.buildings.toLocaleString()}동${r.stats.unknownFl ? ` (층수 미상 ${r.stats.unknownFl}동은 2층 가정)` : ''} · 표고 ${r.stats.zmin}~${r.stats.zmax}m (대지 0m)`);
    toast('스케치업 대지 모델을 내려받았습니다');
  } catch (e) { msg(''); toast('대지 모델 실패: ' + e.message); }
  finally { if (btn) btn.disabled = false; }
}

g.DLS = Object.assign(g.DLS || {}, { site3d: { build, ruby, card, run } });
})(typeof window !== 'undefined' ? window : globalThis);
