// 여러 필지: 지번 추가 입력 + 필지 경계 합치기(공유 경계 제거)
(function (g) {
'use strict';
const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const K = 1e7; // 좌표 맞춤 단위 (약 1cm)
const key = q => Math.round(q[0] * K) + ',' + Math.round(q[1] * K);
const signed = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], n = r[(i + 1) % r.length]; a += p[0] * n[1] - n[0] * p[1]; } return a / 2; };
const open = r => (r.length > 1 && key(r[0]) === key(r[r.length - 1]) ? r.slice(0, -1) : r.slice());

// 경위도 링 여러 개 → 합친 바깥 링들 (넓은 순). 닫힌 링(끝점=시작점)으로 돌려준다.
function union(rings) {
  let rs = rings.map(open).filter(r => r.length > 2).map(r => (signed(r) < 0 ? r.slice().reverse() : r));
  if (rs.length < 2) return rs.map(r => r.concat([r[0]]));
  const all = rs.flat(), tol = 2e-7; // 약 2cm
  // 다른 필지 꼭짓점이 내 변 위에 있으면 그 자리에서 변을 나눈다
  rs = rs.map(r => {
    const out = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
      out.push(a);
      if (!L2) continue;
      const mids = [];
      all.forEach(q => {
        const t = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2;
        if (t <= 1e-6 || t >= 1 - 1e-6) return;
        const px = a[0] + t * dx - q[0], py = a[1] + t * dy - q[1];
        if (px * px + py * py < tol * tol) mids.push([t, q]);
      });
      mids.sort((u, v) => u[0] - v[0]).forEach(m => { if (key(out[out.length - 1]) !== key(m[1])) out.push(m[1]); });
    }
    return out;
  });
  // 방향 있는 변: 이웃 필지와 반대 방향으로 겹치는 변(공유 경계)은 지운다
  const edges = new Map(), pt = {};
  rs.forEach(r => r.forEach((a, i) => {
    const b = r[(i + 1) % r.length], ka = key(a), kb = key(b);
    if (ka === kb) return;
    pt[ka] = a; pt[kb] = b;
    const rev = kb + '>' + ka;
    if (edges.has(rev)) edges.delete(rev); else edges.set(ka + '>' + kb, [ka, kb]);
  }));
  const next = {};
  edges.forEach(([a, b]) => { (next[a] = next[a] || []).push(b); });
  const loops = [];
  const used = new Set();
  edges.forEach(([a0, b0], k0) => {
    if (used.has(k0)) return;
    const loop = [a0]; let a = a0, b = b0, guard = 0;
    used.add(k0);
    while (b !== a0 && guard++ < 100000) {
      loop.push(b);
      const cands = (next[b] || []).filter(c => !used.has(b + '>' + c));
      if (!cands.length) break;
      const c = cands[0]; used.add(b + '>' + c); a = b; b = c;
    }
    if (b === a0 && loop.length > 2) loops.push(loop.map(k => pt[k]));
  });
  return loops.map(l => l.concat([l[0]])).sort((u, v) => Math.abs(signed(v)) - Math.abs(signed(u)));
}

// 대지 조건 칸: 추가 필지
function fields(p) {
  const list = Array.isArray(p.addrs) ? p.addrs : [];
  return `<div class="pxs">${list.map((a, i) => `<div class="row" style="margin-top:8px;flex-wrap:nowrap"><input class="fi" data-px="${i}" value="${h(a)}" placeholder="추가 필지 지번 (예: ${h(String(p.addr || '').replace(/\d[\d-]*$/, '') || '○○동 ')}123-4)" aria-label="추가 필지 ${i + 2}" style="flex:1"><button class="btn g" data-pxdel="${i}" aria-label="필지 삭제" style="padding:0 14px">×</button></div>`).join('')}
   <div class="row" style="margin-top:8px"><button class="btn g" data-pxadd="1" style="min-height:40px;padding:8px 14px">+ 필지 추가</button>${list.filter(Boolean).length ? `<span class="chip" style="align-self:center">총 ${list.filter(Boolean).length + 1}필지 · 바꾼 뒤 브이월드 조회</span>` : ''}</div></div>`;
}

function init(ctx) {
  const reset = p => { p.fit = null; p.roadPolys = null; p.nbrPolys = null; p.polygon = null; p.layers = null; p.eum = null; p.pnus = null; p.origin = null; };
  document.addEventListener('click', e => {
    const add = e.target.closest('[data-pxadd]'), del = e.target.closest('[data-pxdel]');
    if (!add && !del) return;
    const p = ctx.current(); if (!p) return;
    p.addrs = Array.isArray(p.addrs) ? p.addrs : [];
    if (add) {
      p.addrs.push(String(p.addr || '').replace(/\s*(산\s*)?\d[\d-]*\s*$/, ' '));
      ctx.save(); ctx.route();
      setTimeout(() => { const ins = document.querySelectorAll('[data-px]'); const el = ins[ins.length - 1]; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 30);
    } else { p.addrs.splice(+del.dataset.pxdel, 1); reset(p); ctx.save(); ctx.route(); }
  });
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-px]'); if (!el) return;
    const p = ctx.current(); if (!p) return;
    p.addrs = Array.isArray(p.addrs) ? p.addrs : [];
    p.addrs[+el.dataset.px] = el.value.trim();
    reset(p); ctx.save();
  });
}

g.DLS = Object.assign(g.DLS || {}, { parcels: { union, fields, init, signed } });
})(typeof window !== 'undefined' ? window : globalThis);
