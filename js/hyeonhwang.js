// 세움터 건축물현황도(배치도) 불러오기 → 건물선·대지경계 자동 인식 → 손으로 다듬기 → 지적 경계에 맞춰 기존 건물선으로 적용
(function (g) {
'use strict';
const ST = {};   // 프로젝트별 작업 중 상태 (이미지는 저장소에 넣지 않고 메모리에만)
let CTX = null;
const h = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r2 = v => Math.round(v * 100) / 100;
const area = pts => Math.abs(pts.reduce((t, q, i) => { const n = pts[(i + 1) % pts.length]; return t + q[0] * n[1] - n[0] * q[1]; }, 0)) / 2;
const pip = (x, y, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i][1] > y) !== (pts[j][1] > y) && x < (pts[j][0] - pts[i][0]) * (y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c; return c; };
const cen = pts => { let A = 0, X = 0, Y = 0; pts.forEach((q, i) => { const n = pts[(i + 1) % pts.length], c = q[0] * n[1] - n[0] * q[1]; A += c; X += (q[0] + n[0]) * c; Y += (q[1] + n[1]) * c; }); return A ? [X / (3 * A), Y / (3 * A)] : [pts.reduce((t, q) => t + q[0], 0) / pts.length, pts.reduce((t, q) => t + q[1], 0) / pts.length]; };

// ---------- 파일 읽기 ----------
const PAPER = { A4: [297, 210], A3: [420, 297] };
async function pdfjs() {
  if (g.pdfjsLib) return g.pdfjsLib;
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/pdf.min.js'; s.onload = ok; s.onerror = () => no(new Error('PDF 읽기 도구를 못 불러왔습니다')); document.head.appendChild(s); });
  g.pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.js', location.href).href;
  return g.pdfjsLib;
}
async function readFile(file, paper) {
  const cv = document.createElement('canvas');
  let mmW;
  if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)) {
    const lib = await pdfjs(), doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise, pg = await doc.getPage(1);
    const v1 = pg.getViewport({ scale: 1 }), k = 2400 / Math.max(v1.width, v1.height), vp = pg.getViewport({ scale: k });
    cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
    await pg.render({ canvasContext: c, viewport: vp }).promise;
    mmW = v1.width / 72 * 25.4;   // PDF는 종이 크기를 정확히 안다
  } else {
    const url = URL.createObjectURL(file), im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('이미지를 열 수 없습니다')); i.src = url; });
    const k = Math.min(1, 2400 / Math.max(im.width, im.height));
    cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
    const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(im, 0, 0, cv.width, cv.height);
    URL.revokeObjectURL(url);
    const P = PAPER[paper] || PAPER.A4; mmW = cv.width >= cv.height ? P[0] : P[1];   // 캡처 이미지는 종이 한 장 전체라고 본다
  }
  return { cv, url: cv.toDataURL('image/jpeg', 0.85), W: cv.width, H: cv.height, pxPerMm: cv.width / mmW };
}

// ---------- 자동 인식 ----------
// 빗금이 촘촘한 덩어리 = 건물(층별 해치의 합), 건물에서 흰 바탕을 따라 퍼져 닿는 가는 선 = 대지경계
function detect(img, scale) {
  const G = 2, w = Math.floor(img.W / G), hh = Math.floor(img.H / G), d = img.cv.getContext('2d').getImageData(0, 0, img.W, img.H).data;
  const pxm = img.pxPerMm * 1000 / scale / G;   // 격자 한 칸 = 1/pxm m
  const ink = new Uint8Array(w * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    let k = 0;
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const o = ((y * G + j) * img.W + x * G + i) * 4; if (d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11 < 150) k = 1; }
    ink[y * w + x] = k;
  }
  // 밀도
  const I = new Float64Array((w + 1) * (hh + 1));
  for (let y = 0; y < hh; y++) { let row = 0; for (let x = 0; x < w; x++) { row += ink[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
  const R = Math.max(2, Math.round(pxm * 0.12));   // 작은 창: 빗금 안은 잉크 40~70%, 정화조·여백은 10% 미만
  const dens = (x, y) => { const x0 = Math.max(0, x - R), y0 = Math.max(0, y - R), x1 = Math.min(w, x + R + 1), y1 = Math.min(hh, y + R + 1); return (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0)); };
  const m = new Uint8Array(w * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) m[y * w + x] = dens(x, y) > 0.28 ? 1 : 0;
  close_(m, w, hh, 1);
  open_(m, w, hh, Math.max(2, Math.round(pxm * 0.3)));   // 가는 선(정화조 네모·치수선·글자)은 떼어냄 — 구멍 메우기 전에 해야 붙은 네모가 안 채워짐
  // 가장 큰 덩어리 (위 머리글·아래 인증 무늬 띠는 제외)
  const lab = new Int32Array(w * hh), sizes = [0];
  const q = new Int32Array(w * hh);
  for (let s = 0; s < w * hh; s++) {
    if (!m[s] || lab[s]) continue;
    const id = sizes.length; let qh = 0, qt = 0, n = 0, sy = 0; q[qt++] = s; lab[s] = id;
    while (qh < qt) { const c = q[qh++], cx = c % w, cy = (c - cx) / w; n++; sy += cy; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { const nx = cx + a, ny = cy + b; if (nx < 0 || ny < 0 || nx >= w || ny >= hh) return; const t = ny * w + nx; if (m[t] && !lab[t]) { lab[t] = id; q[qt++] = t; } }); }
    const my = sy / n / hh; sizes.push(my > 0.12 && my < 0.84 ? n : 0);
  }
  let best = 0; sizes.forEach((n, i) => { if (n > sizes[best]) best = i; });
  if (!best) return null;
  const B = new Uint8Array(w * hh); for (let s = 0; s < w * hh; s++) B[s] = lab[s] === best ? 1 : 0;
  fillHoles(B, w, hh);
  let bld = tidy(simplify(trace(B, w, hh), pxm * 0.15), pxm * 0.6).map(c => [c[0] * G, c[1] * G]);
  bld = onLine(bld, d, img.W, img.H, Math.max(4, Math.round(pxm * G * 0.2)));   // 각 변을 실제 그려진 굵은 외곽선 중심에 맞춤
  // 대지: 건물에서 잉크가 아닌 칸으로 퍼짐 (최대 15m, 종이 끝에 닿으면 실패)
  const lim = pxm * 15, F = new Uint8Array(w * hh); let qh = 0, qt = 0, leak = false;
  const dist = new Float32Array(w * hh);
  for (let s = 0; s < w * hh; s++) if (B[s]) { F[s] = 1; q[qt++] = s; }
  while (qh < qt) {
    const c = q[qh++], cx = c % w, cy = (c - cx) / w;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => {
      const nx = cx + a, ny = cy + b; if (nx < 0 || ny < 0 || nx >= w || ny >= hh) { leak = true; return; }
      const t = ny * w + nx; if (F[t]) return;
      if (ink[t]) { F[t] = 2; return; }   // 경계선 자체는 포함하되 넘지 않음
      if (dist[c] + 1 > lim) { leak = true; return; }
      F[t] = 1; dist[t] = dist[c] + 1; q[qt++] = t;
    });
  }
  let lot = null;
  if (!leak) {
    const L = new Uint8Array(w * hh); for (let s = 0; s < w * hh; s++) L[s] = F[s] ? 1 : 0;
    fillHoles(L, w, hh);
    lot = tidy(simplify(trace(L, w, hh), pxm * 0.2), pxm * 0.5).map(c => [c[0] * G, c[1] * G]);
    lot = onLine(lot, d, img.W, img.H, Math.max(4, Math.round(pxm * G * 0.2)));
    if (area(lot) > area(bld) * 8) lot = null;
  }
  return { bld, lot, leak };
}
// 변마다 법선 방향 ±R px 안에서 잉크가 가장 길게 이어지는 줄(=그려진 선의 중심)로 평행이동한 뒤 이웃 변과 다시 교차
function onLine(pts, d, W, H, R) {
  if (!pts || pts.length < 3) return pts;
  const ink = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return 0; const o = (y * W + x) * 4; return d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11 < 150 ? 1 : 0; };
  const n = pts.length, lines = pts.map((a, i) => {
    const b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 4) return { a, b, off: 0 };
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, nx = -uy, ny = ux;
    let best = 0, bs = -1, prof = [];
    for (let o = -R; o <= R; o += 0.5) { let c = 0, k = 0; for (let t = L * 0.1; t <= L * 0.9; t += 1) { c += ink(a[0] + ux * t + nx * o, a[1] + uy * t + ny * o); k++; } prof.push([o, c / k]); }
    const mx = Math.max(...prof.map(q => q[1]));
    if (mx < 0.6) return { a, b, off: 0 };   // 뚜렷한 선이 없으면 그대로
    // 최댓값 근처 띠의 가운데 = 선 두께 중심
    const band = prof.filter(q => q[1] >= mx - 0.04); best = (band[0][0] + band[band.length - 1][0]) / 2;
    return { a: [a[0] + nx * best, a[1] + ny * best], b: [b[0] + nx * best, b[1] + ny * best] };
  });
  return lines.map((l, i) => {
    const p0 = lines[(i - 1 + n) % n], d1 = [p0.b[0] - p0.a[0], p0.b[1] - p0.a[1]], d2 = [l.b[0] - l.a[0], l.b[1] - l.a[1]], den = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(den) < 1e-3 * Math.hypot(...d1) * Math.hypot(...d2)) return [Math.round((p0.b[0] + l.a[0]) / 2), Math.round((p0.b[1] + l.a[1]) / 2)];
    const t = ((l.a[0] - p0.a[0]) * d2[1] - (l.a[1] - p0.a[1]) * d2[0]) / den;
    return [Math.round((p0.a[0] + d1[0] * t) * 10) / 10, Math.round((p0.a[1] + d1[1] * t) * 10) / 10];
  });
}
// 네모 틀 닫힘(팽창 후 침식): 빗금 사이 작은 틈 메움
function close_(M, w, hh, r) {
  const inv = M.map(v => 1 - v); open_(inv, w, hh, r); for (let i = 0; i < M.length; i++) M[i] = 1 - inv[i];
}
// 네모 틀 열림(침식 후 팽창)
function open_(M, w, hh, r) {
  const sum = A => { const I = new Int32Array((w + 1) * (hh + 1)); for (let y = 0; y < hh; y++) { let row = 0; for (let x = 0; x < w; x++) { row += A[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } } return I; };
  const box = (I, x, y) => { const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(w, x + r + 1), y1 = Math.min(hh, y + r + 1); return [I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0], (x1 - x0) * (y1 - y0)]; };
  let I = sum(M); const E = new Uint8Array(w * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const [n, a] = box(I, x, y); E[y * w + x] = n === a ? 1 : 0; }
  I = sum(E);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const [n] = box(I, x, y); M[y * w + x] = M[y * w + x] && n > 0 ? 1 : 0; }
}
// 짧은 변(모서리 깎임·계단)은 양옆 긴 변을 연장해 만나는 점으로 바꾼다
function tidy(pts, minLen) {
  let P = pts.slice();
  for (let guard = 0; guard < 200 && P.length > 4; guard++) {
    let k = -1, kl = minLen;
    P.forEach((q, i) => { const n = P[(i + 1) % P.length], L = Math.hypot(n[0] - q[0], n[1] - q[1]); if (L < kl) { kl = L; k = i; } });
    if (k < 0) break;
    const n = P.length, a0 = P[(k - 1 + n) % n], a1 = P[k], b0 = P[(k + 1) % n], b1 = P[(k + 2) % n];
    const d1 = [a1[0] - a0[0], a1[1] - a0[1]], d2 = [b1[0] - b0[0], b1[1] - b0[1]], den = d1[0] * d2[1] - d1[1] * d2[0];
    let X;
    if (Math.abs(den) > 1e-6 * Math.hypot(...d1) * Math.hypot(...d2) * 50) { const t = ((b0[0] - a0[0]) * d2[1] - (b0[1] - a0[1]) * d2[0]) / den; X = [a0[0] + d1[0] * t, a0[1] + d1[1] * t]; if (Math.hypot(X[0] - a1[0], X[1] - a1[1]) > minLen * 3) X = [(a1[0] + b0[0]) / 2, (a1[1] + b0[1]) / 2]; }
    else X = [(a1[0] + b0[0]) / 2, (a1[1] + b0[1]) / 2];
    P.splice(k, 1, X); P.splice((k + 1) % P.length, 1);
  }
  // 거의 일직선인 점 빼기
  return P.filter((q, i) => { const a = P[(i - 1 + P.length) % P.length], b = P[(i + 1) % P.length], cr = Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1); return cr > 0.6; }).map(c => [Math.round(c[0]), Math.round(c[1])]);
}
function fillHoles(M, w, hh) {
  const o = new Uint8Array(w * hh), q = new Int32Array(w * hh); let qh = 0, qt = 0;
  for (let x = 0; x < w; x++) [x, (hh - 1) * w + x].forEach(s => { if (!M[s] && !o[s]) { o[s] = 1; q[qt++] = s; } });
  for (let y = 0; y < hh; y++) [y * w, y * w + w - 1].forEach(s => { if (!M[s] && !o[s]) { o[s] = 1; q[qt++] = s; } });
  while (qh < qt) { const c = q[qh++], cx = c % w, cy = (c - cx) / w; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { const nx = cx + a, ny = cy + b; if (nx < 0 || ny < 0 || nx >= w || ny >= hh) return; const t = ny * w + nx; if (!M[t] && !o[t]) { o[t] = 1; q[qt++] = t; } }); }
  for (let s = 0; s < w * hh; s++) if (!o[s]) M[s] = 1;
}
// 칸 경계를 따라 바깥 윤곽(꼭짓점 좌표)
function trace(M, w, hh) {
  const at = (x, y) => x >= 0 && y >= 0 && x < w && y < hh && M[y * w + x];
  let sx = -1, sy = -1;
  for (let y = 0; y < hh && sx < 0; y++) for (let x = 0; x < w; x++) if (at(x, y)) { sx = x; sy = y; break; }
  if (sx < 0) return [];
  // 칸 모서리 격자 위를 오른손으로 따라감: 방향 0=→ 1=↓ 2=← 3=↑
  const pts = []; let x = sx, y = sy, dir = 0, guard = 0;
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  // 모서리 (x,y)에서 dir 로 갈 때 오른쪽 칸이 채워져 있고 왼쪽 칸이 비어 있어야 함
  const right = (x, y, d) => d === 0 ? at(x, y) : d === 1 ? at(x - 1, y) : d === 2 ? at(x - 1, y - 1) : at(x, y - 1);
  const left = (x, y, d) => d === 0 ? at(x, y - 1) : d === 1 ? at(x, y) : d === 2 ? at(x - 1, y) : at(x - 1, y - 1);
  do {
    pts.push([x, y]);
    // 가능한 방향: 왼쪽으로 꺾기 → 직진 → 오른쪽 꺾기
    for (const t of [3, 0, 1, 2]) { const nd = (dir + t) % 4; if (right(x, y, nd) && !left(x, y, nd)) { dir = nd; break; } }
    x += DX[dir]; y += DY[dir];
  } while ((x !== sx || y !== sy) && ++guard < 400000);
  return pts;
}
function simplify(pts, eps) {
  if (pts.length < 4) return pts;
  const dp = (a, b) => {
    let i0 = -1, dm = 0; const [x1, y1] = pts[a], [x2, y2] = pts[b], L = Math.hypot(x2 - x1, y2 - y1) || 1;
    for (let i = a + 1; i < b; i++) { const dd = Math.abs((x2 - x1) * (y1 - pts[i][1]) - (x1 - pts[i][0]) * (y2 - y1)) / L; if (dd > dm) { dm = dd; i0 = i; } }
    return dm > eps ? dp(a, i0).concat(dp(i0, b).slice(1)) : [pts[a], pts[b]];
  };
  // 닫힌 선: 가장 먼 두 점으로 나눠서
  let far = 0, fd = 0; pts.forEach((q, i) => { const dd = Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]); if (dd > fd) { fd = dd; far = i; } });
  const A = pts.slice(0, far + 1), Bp = pts.slice(far).concat([pts[0]]);
  const s1 = simplifyOpen(A, eps), s2 = simplifyOpen(Bp, eps);
  return s1.concat(s2.slice(1, -1));
}
function simplifyOpen(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let i0 = -1, dm = 0; const [x1, y1] = pts[a], [x2, y2] = pts[b], L = Math.hypot(x2 - x1, y2 - y1) || 1;
    for (let i = a + 1; i < b; i++) { const dd = Math.abs((x2 - x1) * (y1 - pts[i][1]) - (x1 - pts[i][0]) * (y2 - y1)) / L; if (dd > dm) { dm = dd; i0 = i; } }
    if (dm > eps) { keep[i0] = 1; st.push([a, i0], [i0, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// ---------- 지적 경계에 맞추기 ----------
// 현황도 대지(m, 위가 +y)를 브이월드 지적 경계(p.polygon)에 겹치도록 회전·이동·축척(±5%)을 찾는다
function align(lotM, target) {
  const tb = target, tc = cen(tb), lc = cen(lotM);
  const xs = tb.map(q => q[0]), ys = tb.map(q => q[1]);
  const pad = 4, X0 = Math.min(...xs) - pad, X1 = Math.max(...xs) + pad, Y0 = Math.min(...ys) - pad, Y1 = Math.max(...ys) + pad;
  const step = Math.max(0.2, Math.max(X1 - X0, Y1 - Y0) / 90), S = [];
  for (let x = X0; x <= X1; x += step) for (let y = Y0; y <= Y1; y += step) S.push([x, y, pip(x, y, tb)]);
  const tf = (pts, t) => { const c = Math.cos(t.r), s = Math.sin(t.r); return pts.map(q => { const x = (q[0] - lc[0]) * t.k, y = (q[1] - lc[1]) * t.k; return [tc[0] + t.dx + x * c - y * s, tc[1] + t.dy + x * s + y * c]; }); };
  const iou = t => { const L = tf(lotM, t); let a = 0, u = 0; S.forEach(([x, y, inT]) => { const inL = pip(x, y, L); if (inT && inL) a++; if (inT || inL) u++; }); return u ? a / u : 0; };
  let bt = { r: 0, k: 1, dx: 0, dy: 0 }, bv = -1;
  for (let deg = -60; deg <= 60; deg += 2) { const t = { r: deg * Math.PI / 180, k: 1, dx: 0, dy: 0 }, v = iou(t); if (v > bv) { bv = v; bt = t; } }
  // 좌표별 다듬기
  const steps = { r: [0.02, 0.005, 0.0015], dx: [0.5, 0.15, 0.05], dy: [0.5, 0.15, 0.05] };   // 회전·이동만 (크기는 절대 안 바꿈 → 면적 그대로)
  for (let lv = 0; lv < 3; lv++) for (let rep = 0; rep < 4; rep++) {
    let moved = false;
    for (const key of ['r', 'dx', 'dy']) for (const sg of [1, -1]) {
      const t = Object.assign({}, bt); t[key] += sg * steps[key][lv];
      const v = iou(t); if (v > bv + 1e-4) { bv = v; bt = t; moved = true; }
    }
    if (!moved) break;
  }
  return { t: bt, iou: bv, apply: pts => tf(pts, bt) };
}

// ---------- 화면 ----------
function card(p) {
  const s = ST[p.id], tr = p.bldTrace;
  const chip = (act, label, on) => `<button class="chip${on ? ' on' : ''}" data-hh="${act}">${label}</button>`;
  let body = '';
  if (s && s.img) {
    const r = Math.max(s.img.W, s.img.H) / 220;
    const poly = (pts, col, key) => pts && pts.length ? `<polygon points="${pts.map(c => c.join(',')).join(' ')}" fill="${col}22" stroke="${col}" stroke-width="${r * 0.55}" data-hhp="${key}"/>` + pts.map((c, i) => `<circle cx="${c[0]}" cy="${c[1]}" r="${r}" fill="#fff" stroke="${col}" stroke-width="${r * 0.4}" data-hhv="${key}:${i}" style="cursor:move"/>`).join('') : '';
    body = `<div style="position:relative;border:1px solid var(--line);border-radius:10px;overflow:hidden;background:#fff">
      <svg id="hhsvg" viewBox="0 0 ${s.img.W} ${s.img.H}" style="display:block;width:100%;touch-action:none">
        <image href="${s.img.url}" x="0" y="0" width="${s.img.W}" height="${s.img.H}" opacity=".75"/>
        ${poly(s.lot, '#2563eb', 'lot')}${poly(s.bld, '#dc2626', 'bld')}${(s.calPts || []).map(c => `<circle cx="${c[0]}" cy="${c[1]}" r="${r * 0.8}" fill="#16a34a"/>`).join('')}${s.calPts && s.calPts.length === 2 ? `<line x1="${s.calPts[0][0]}" y1="${s.calPts[0][1]}" x2="${s.calPts[1][0]}" y2="${s.calPts[1][1]}" stroke="#16a34a" stroke-width="${r * 0.4}"/>` : ''}
      </svg></div>
      <div class="row" style="margin-top:10px;gap:6px;flex-wrap:wrap">
        ${chip('mode-bld', '건물선 편집', s.mode !== 'lot')}${chip('mode-lot', '대지경계 편집', s.mode === 'lot')}
        ${chip('redraw', s.draw ? '그리는 중 — 첫 점을 누르면 닫힘' : '직접 다시 그리기', s.draw)}
        ${chip('auto', '자동 인식 다시', false)}${chip('cal', s.calMode ? '치수 양 끝 두 점을 누르세요' : '치수로 축척 맞추기', s.calMode)}
        <button class="btn" data-hh="apply">대지에 맞춰 적용</button>
      </div>
      ${s.calPts && s.calPts.length === 2 ? `<div class="row" style="margin-top:8px;gap:6px;align-items:center">두 점 사이 치수 <input data-hh="calmm" placeholder="예: 17000" style="width:90px"> mm <button class="chip" data-hh="calok">맞춤</button></div>` : ''}
      <p class="sample" style="margin:8px 0 0">${s.cal ? `축척 보정됨 (1m = ${r2(s.cal)}px). ` : ''}빨간 선 = 건물(층별 빗금의 합), 파란 선 = 대지경계. 점을 끌어 옮기고, 선 위를 두 번 누르면 점이 생기고, 점을 두 번 누르면 지워집니다. ${s.msg ? '<b>' + h(s.msg) + '</b>' : ''}</p>`;
  }
  const T = p.bld && p.bld.title && p.bld.title[0], dif = (a, b) => b ? ` <span style="color:${Math.abs(a / b - 1) > 0.02 ? '#b45309' : 'var(--sub)'}">(${a >= b ? '+' : ''}${r2((a / b - 1) * 100)}%)</span>` : '';
  const done = tr ? `<table class="kbt" style="margin:0 0 10px;font-size:13.5px"><tr><th></th><th>현황도에서 잰 값</th><th>공부상 면적</th></tr>
    <tr><td>건축면적</td><td>${r2(area(tr.pts))}㎡${dif(area(tr.pts), T && +T.arch)}</td><td>${T && T.arch ? T.arch + '㎡ (건축물대장)' : '-'}</td></tr>
    <tr><td>대지면적</td><td>${tr.lotArea ? r2(tr.lotArea) + '㎡' + dif(tr.lotArea, +p.area) : '-'}</td><td>${p.area ? p.area + '㎡ (토지대장)' : '-'}</td></tr></table>
    <p class="sample" style="margin:0 0 10px">건물선은 현황도 크기·모양 그대로이고 지적 경계에 맞춰 위치와 방향(${r2(tr.rot || 0)}°)만 정했습니다 (겹침 ${Math.round((tr.iou || 0) * 100)}%). 차이가 2%를 넘으면 현황도 작도 오차이거나 점 위치를 확인할 부분입니다. ${tr.cal ? '축척은 치수로 보정했습니다.' : '축척은 종이 크기 기준입니다 — 치수로 보정하면 더 정확합니다.'} <button class="chip" data-hh="clear">지우고 지적도 건물선으로</button></p>` : '';
  return `<div class="card" data-hhdrop style="margin-top:14px"><div class="ttl"><h3>건축물현황도 불러오기</h3><a class="btn g" href="https://www.eais.go.kr/" target="_blank" rel="noopener">세움터 발급</a>
    <label class="btn g" style="cursor:pointer">파일 선택 (PDF·이미지)<input type="file" accept=".pdf,image/*" data-hh="file" style="display:none"></label></div>
    <p class="sample" style="margin:0 0 10px">세움터 민원24 → 건축물현황도(배치도) 발급 PDF를 이 칸에 끌어다 놓거나 파일 선택으로 넣으면 건물선과 대지경계를 읽어 지적 경계에 맞춰 기존 건물선으로 씁니다. 축척 1:<input data-hh="scale" value="${(s && s.scale) || 200}" style="width:52px"> · 캡처 이미지 종이 <select data-hh="paper"><option${(s && s.paper) === 'A3' ? '' : ' selected'}>A4</option><option${(s && s.paper) === 'A3' ? ' selected' : ''}>A3</option></select></p>
    ${done}${body}</div>`;
}
function svgPt(e) {
  const sv = document.getElementById('hhsvg'); if (!sv) return null;
  const pt = sv.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const c = pt.matrixTransform(sv.getScreenCTM().inverse()); return [Math.round(c.x), Math.round(c.y)];
}
function redrawOnly(p) {
  const old = document.getElementById('hhsvg'); if (!old) return CTX.route();
  const tmp = document.createElement('div'); tmp.innerHTML = card(p);
  const nu = tmp.querySelector('#hhsvg'); if (nu) old.replaceWith(nu);
}
async function runAuto(p) {
  const s = ST[p.id]; if (!s || !s.img) return;
  const r = detect(s.img, s.cal ? s.img.pxPerMm * 1000 / s.cal : (s.scale || 200));
  if (!r) { s.msg = '건물 빗금을 찾지 못했습니다. "직접 다시 그리기"로 꼭짓점을 찍어 주세요.'; s.bld = []; s.lot = []; }
  else { s.bld = r.bld; s.lot = r.lot || []; s.msg = r.lot ? '' : '대지경계가 끊겨 있어 자동으로 못 읽었습니다. 대지경계 편집에서 직접 그려 주세요.'; }
}
const pxm = s => s.cal || s.img.pxPerMm * 1000 / (s.scale || 200);
function apply(p) {
  const s = ST[p.id]; if (!s || !s.bld || s.bld.length < 3) { CTX.toast('건물선이 없습니다'); return; }
  const k = pxm(s);   // px / m (치수 보정값 우선)
  const toM = pts => pts.map(c => [c[0] / k, -c[1] / k]);
  const bM = toM(s.bld), lM = s.lot && s.lot.length > 2 ? toM(s.lot) : null;
  let pts, iou = 0, rot = 0, lotPts = null;
  if (lM && p.polygon && p.polygon.length > 2) {
    const a = align(lM, p.polygon); pts = a.apply(bM); lotPts = a.apply(lM); iou = a.iou; rot = a.t.r * 180 / Math.PI;
    if (iou < 0.8) CTX.toast(`지적 경계와 ${Math.round(iou * 100)}%만 겹칩니다. 대지경계 점을 확인해 주세요`);
  } else {
    // 대지선이 없으면 건물 중심을 기존(지적도) 건물 중심에 둔다
    const on = (p.bldPolys || []).find(b => b.on && !b.tr), c0 = cen(bM), c1 = on ? cen(on.pts) : p.polygon ? cen(p.polygon) : [0, 0];
    pts = bM.map(q => [q[0] - c0[0] + c1[0], q[1] - c0[1] + c1[1]]);
  }
  const t = p.bld && p.bld.title && p.bld.title[0];
  p.bldTrace = { pts: pts.map(q => [r2(q[0]), r2(q[1])]), lot: lotPts && lotPts.map(q => [r2(q[0]), r2(q[1])]), bldArea: area(bM), lotArea: lM ? area(lM) : 0, iou, rot, cal: !!s.cal, file: s.file, at: new Date().toISOString(), up: t ? +t.up || 0 : 0, down: t ? +t.down || 0 : 0 };
  use(p);
  CTX.save(); CTX.route();
  CTX.toast(`현황도 건물선 적용 — 현황도 그대로 ${r2(area(bM))}㎡${t && t.arch ? ` (대장 건축면적 ${t.arch}㎡, 차이 ${r2((area(bM) / t.arch - 1) * 100)}%)` : ''}. 크기·모양은 바꾸지 않고 위치·방향만 맞췄습니다`);
}
// 대지 안 건물을 현황도 건물선으로 바꿔 끼움 (지적도 재조회 뒤에도 다시 불림)
function use(p) {
  if (!p.bldTrace || !p.bldPolys) return;
  const tr = p.bldTrace, keep = p.bldPolys.filter(b => !b.on && !b.tr), old = p.bldPolys.find(b => b.on && !b.tr);
  p.bldPolys = keep.concat([{ pts: tr.pts, up: tr.up || (old && old.up) || 0, down: tr.down || (old && old.down) || 0, name: '현황도', on: true, tr: true }]);
}
function init(ctx) {
  CTX = ctx;
  let drag = null;
  document.addEventListener('change', async e => {
    const el = e.target.closest('[data-hh]'); if (!el) return;
    const p = ctx.current(); if (!p) return;
    const s = ST[p.id] = ST[p.id] || { scale: 200, paper: 'A4' };
    if (el.dataset.hh === 'scale') { s.scale = +el.value || 200; return; }
    if (el.dataset.hh === 'paper') { s.paper = el.value; return; }
    if (el.dataset.hh === 'file' && el.files[0]) loadFile(p, el.files[0]);
  });
  async function loadFile(p, f) {
    const s = ST[p.id] = ST[p.id] || { scale: 200, paper: 'A4' };
    try { ctx.toast('현황도 읽는 중…'); s.img = await readFile(f, s.paper); s.file = f.name; await runAuto(p); ctx.route(); ctx.toast(s.msg || '건물선·대지경계를 찾았습니다. 확인 후 "대지에 맞춰 적용"'); }
    catch (err) { ctx.toast('현황도를 읽지 못했습니다: ' + err.message); }
  }
  // 세움터에서 받은 PDF를 카드에 끌어다 놓기
  document.addEventListener('dragover', e => { if (e.target.closest && e.target.closest('[data-hhdrop]')) e.preventDefault(); });
  document.addEventListener('drop', e => {
    const z = e.target.closest && e.target.closest('[data-hhdrop]'); if (!z) return; e.preventDefault();
    const p = ctx.current(), f = e.dataTransfer.files[0]; if (p && f) loadFile(p, f);
  });
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-hh]'); const p = ctx.current(); if (!p) return;
    const s = ST[p.id];
    if (el) {
      const a = el.dataset.hh;
      if (a === 'file' || a === 'scale' || a === 'paper' || a === 'calmm') return;
      if (a === 'clear') { delete p.bldTrace; if (p.bldPolys) p.bldPolys = p.bldPolys.filter(b => !b.tr); ctx.toast('현황도 건물선을 지웠습니다. 지적도 건물선은 다시 조회하면 돌아옵니다'); ctx.save(); ctx.route(); return; }
      if (!s) return;
      if (a === 'mode-bld') s.mode = 'bld';
      if (a === 'mode-lot') s.mode = 'lot';
      if (a === 'redraw') { s.draw = !s.draw; if (s.draw) s[s.mode === 'lot' ? 'lot' : 'bld'] = []; }
      if (a === 'auto') { runAuto(p); }
      if (a === 'cal') { s.calMode = !s.calMode; s.calPts = []; s.draw = false; }
      if (a === 'calok') { const mm = +(document.querySelector('[data-hh=calmm]') || {}).value; if (mm > 0 && s.calPts.length === 2) { s.cal = Math.hypot(s.calPts[1][0] - s.calPts[0][0], s.calPts[1][1] - s.calPts[0][1]) / (mm / 1000); ctx.toast(`축척 보정: ${mm}mm 기준`); } s.calPts = []; }
      if (a === 'apply') { apply(p); return; }
      ctx.route(); return;
    }
    if (s && s.calMode && e.target.closest('#hhsvg')) {
      const c = svgPt(e); s.calPts.push(c);
      if (s.calPts.length === 2) { const [a0, a1] = s.calPts; if (Math.abs(a1[1] - a0[1]) < Math.abs(a1[0] - a0[0]) * 0.05) a1[1] = a0[1]; else if (Math.abs(a1[0] - a0[0]) < Math.abs(a1[1] - a0[1]) * 0.05) a1[0] = a0[0]; s.calMode = false; ctx.route(); } else redrawOnly(p);
      return;
    }
    if (s && s.draw && e.target.closest('#hhsvg')) {
      const key = s.mode === 'lot' ? 'lot' : 'bld', c = svgPt(e), arr = s[key];
      const r = Math.max(s.img.W, s.img.H) / 220;
      if (arr.length > 2 && Math.hypot(c[0] - arr[0][0], c[1] - arr[0][1]) < r * 2.5) { s.draw = false; ctx.route(); return; }
      // 수평·수직 가까우면 맞춤
      if (arr.length) { const l = arr[arr.length - 1]; if (Math.abs(c[0] - l[0]) < r) c[0] = l[0]; if (Math.abs(c[1] - l[1]) < r) c[1] = l[1]; }
      arr.push(c); redrawOnly(p);
    }
  });
  document.addEventListener('dblclick', e => {
    const p = ctx.current(); if (!p) return; const s = ST[p.id]; if (!s || s.draw) return;
    const v = e.target.closest('[data-hhv]');
    if (v) { const [k, i] = v.dataset.hhv.split(':'); if (s[k].length > 3) s[k].splice(+i, 1); redrawOnly(p); return; }
    const pg = e.target.closest('[data-hhp]');
    if (pg) {
      const k = pg.dataset.hhp, c = svgPt(e), arr = s[k]; let bi = 0, bd = Infinity;
      arr.forEach((q, i) => { const n = arr[(i + 1) % arr.length], dx = n[0] - q[0], dy = n[1] - q[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((c[0] - q[0]) * dx + (c[1] - q[1]) * dy) / L)) : 0, d = Math.hypot(c[0] - q[0] - t * dx, c[1] - q[1] - t * dy); if (d < bd) { bd = d; bi = i; } });
      arr.splice(bi + 1, 0, c); redrawOnly(p);
    }
  });
  document.addEventListener('pointerdown', e => {
    const v = e.target.closest && e.target.closest('[data-hhv]'); if (!v) return;
    const p = ctx.current(); const s = p && ST[p.id]; if (!s || s.draw) return;
    const [k, i] = v.dataset.hhv.split(':'); drag = { p, k, i: +i }; e.preventDefault();
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return; const s = ST[drag.p.id], c = svgPt(e); if (!c) return;
    s[drag.k][drag.i] = c;
    const sv = document.getElementById('hhsvg'), dot = sv && sv.querySelector(`[data-hhv="${drag.k}:${drag.i}"]`), pg = sv && sv.querySelector(`[data-hhp="${drag.k}"]`);
    if (dot) { dot.setAttribute('cx', c[0]); dot.setAttribute('cy', c[1]); }
    if (pg) pg.setAttribute('points', s[drag.k].map(q => q.join(',')).join(' '));
  });
  document.addEventListener('pointerup', () => { drag = null; });
}
g.DLS = Object.assign(g.DLS || {}, { hyeonhwang: { card, init, use, detect, align, readFile, _st: ST } });
})(typeof window !== 'undefined' ? window : globalThis);
