// 다이어그램: 매스 만들기 과정(4단계), 층별 조닝·동선 분해도
(function (g) {
'use strict';
const D = g.DLS;
const C = Math.cos(Math.PI / 6);
const iso = (x, y, z) => [(x - y) * C, -(x + y) * 0.5 - z];
const COLORS = { '근린생활시설': '#85ced1', '업무시설': '#7fa8f0', '단독주택': '#f2c46b', '다가구주택': '#e0a458', '숙박시설': '#c58cf0', '기타': '#a9abc6' };

function canvas() {
  let body = ''; const pts = [];
  const add = (list, attr) => { pts.push(...list); body += `<polygon points="${list.map(q => q.join(',')).join(' ')}" ${attr} vector-effect="non-scaling-stroke"/>`; };
  return {
    add,
    box(r, z0, z1, color, op, dash) {
      const [x0, y0, x1, y1] = r, P = (x, y, z) => this.at(x, y, z);
      const st = f => `fill="${color}" fill-opacity="${f * op}" stroke="${color}" stroke-width="1.2" ${dash ? 'stroke-dasharray="4 3"' : ''}`;
      add([P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], st(0.4));
      add([P(x0, y0, z0), P(x0, y1, z0), P(x0, y1, z1), P(x0, y0, z1)], st(0.25));
      add([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], st(0.6));
    },
    prism(P4, z0, z1, color, op, dash) {
      const P = (x, y, z) => this.at(x, y, z), n = P4.length, ccw = P4.reduce((t, q, i) => t + q[0] * P4[(i + 1) % n][1] - P4[(i + 1) % n][0] * q[1], 0) > 0;
      const st = f => `fill="${color}" fill-opacity="${f * op}" stroke="${color}" stroke-width="1.2" ${dash ? 'stroke-dasharray="4 3"' : ''}`;
      P4.forEach((q, i) => { const r = P4[(i + 1) % n], nx = ccw ? r[1] - q[1] : q[1] - r[1], ny = ccw ? q[0] - r[0] : r[0] - q[0]; if (nx + ny < 0) add([P(q[0], q[1], z0), P(r[0], r[1], z0), P(r[0], r[1], z1), P(q[0], q[1], z1)], st(Math.abs(nx) > Math.abs(ny) ? 0.25 : 0.4)); });
      add(P4.map(q => P(q[0], q[1], z1)), st(0.6));
    },
    vol(f, i, z0, z1, color, op, dash) { if (f.polys) this.prism(f.polys[i], z0, z1, color, op, dash); else this.box(f.rects[i], z0, z1, color, op, dash); },
    off: [0, 0],
    at(x, y, z) { const q = iso(x, y, z); return [q[0] + this.off[0], q[1] + this.off[1]]; },
    line(a, b, color, dash) { pts.push(a, b); body += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${color}" stroke-width="2" ${dash ? 'stroke-dasharray="4 3"' : ''} vector-effect="non-scaling-stroke"/>`; },
    text(q, s, size, color, anchor) { pts.push(q, [q[0] + (anchor === 'start' ? s.length * size : 0), q[1] + size]); body += `<text x="${q[0]}" y="${q[1]}" font-size="${size}" fill="${color || '#eef1f8'}" text-anchor="${anchor || 'middle'}" font-weight="700">${s}</text>`; },
    svg(label) {
      const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs) - 2, y0 = Math.min(...ys) - 3;
      return `<svg viewBox="${x0} ${y0} ${Math.max(...xs) - x0 + 2} ${Math.max(...ys) - y0 + 3}" role="img" aria-label="${label}">${body}</svg>`;
    }
  };
}

// ① 대지 ② 건폐·이격 볼륨 ③ 일조사선 절삭 ④ 용적률 반영 최종안
function process(p, a) {
  const c = canvas(), S = a.env.s, e = a.env;
  const H = Math.max(a.height, 3.6), span = (S.w + S.d) * C, step = span * 1.15, size = Math.max(1.4, span * 0.055);
  const foot = a.foot.length ? a.foot : [[e.x0, e.y0, e.x1, e.y1]];
  const titles = ['1 대지', '2 건폐율·이격', D.sunApplies(p.zone) ? '3 정북 일조사선' : '3 높이 검토', '4 최종 매스'];
  titles.forEach((t, i) => {
    c.off = [i * step, 0];
    c.add([c.at(0, 0, 0), c.at(S.w, 0, 0), c.at(S.w, S.d, 0), c.at(0, S.d, 0)], 'fill="#4fbf8a" fill-opacity="0.22" stroke="#4fbf8a"');
    const FP = a.footPolys || null;
    if (i === 1) foot.forEach((r, k) => FP ? c.prism(FP[k], 0, H, '#85ced1', 0.8) : c.box(r, 0, H, '#85ced1', 0.8));
    if (i === 2) { a.floors.forEach(f => f.rects.forEach((r, k) => c.vol(f, k, f.z0, f.z1, '#85ced1', 0.8))); foot.forEach((r, k) => FP ? c.prism(FP[k], 0, H, '#e9568a', 0.12, true) : c.box(r, 0, H, '#e9568a', 0.12, true)); }
    if (i === 3) a.floors.forEach(f => f.rects.forEach((r, k) => c.vol(f, k, f.z0, f.z1, COLORS[f.use] || '#85ced1', 1)));
    c.text([c.off[0] + (S.w - S.d) * C / 2, size * 2.2], t, size);
  });
  return c.svg('매스 만들기 과정');
}

// 층을 띄워 쌓고 용도 색 + 수직동선(붉은 선)
function zoning(p, a) {
  const c = canvas(), S = a.env.s;
  if (!a.floors.length) return '';
  const gap = Math.max(S.w, S.d) * 0.42, size = Math.max(1, Math.max(S.w, S.d) * 0.062);
  const top = a.floors[a.floors.length - 1].rects;
  const core = top.length ? [(top[0][0] + top[0][2]) / 2, (top[0][1] + top[0][3]) / 2] : [S.w / 2, S.d / 2];
  c.add([c.at(0, 0, 0), c.at(S.w, 0, 0), c.at(S.w, S.d, 0), c.at(0, S.d, 0)], 'fill="#4fbf8a" fill-opacity="0.18" stroke="#4fbf8a"');
  a.floors.forEach((f, i) => {
    const z = (i + 1) * gap;
    f.rects.forEach((r, k) => c.vol(f, k, z, z + gap * 0.16, COLORS[f.use] || '#85ced1', 1.2));
    const q = c.at(S.w, 0, z);
    c.text([q[0] + size * 2, q[1]], `${f.f}F ${f.use} ${f.area}㎡`, size, '#eef1f8', 'start');
  });
  c.line(c.at(core[0], core[1], 0), c.at(core[0], core[1], a.floors.length * gap + gap * 0.2), '#e9568a');
  return c.svg('층별 조닝과 수직동선');
}

D.diagram = { process, zoning };
})(typeof window !== 'undefined' ? window : globalThis);
