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
   <div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap"><button class="btn g" data-pxadd="1" style="min-height:40px;padding:8px 14px">+ 필지 추가</button><button class="btn g" data-pk="open" style="min-height:40px;padding:8px 14px">지도에서 영역으로 고르기</button><button class="btn g" data-pk="paste" style="min-height:40px;padding:8px 14px">지번 목록 붙여넣기</button>${list.filter(Boolean).length ? `<span class="chip" style="align-self:center">총 ${list.filter(Boolean).length + 1}필지 · 바꾼 뒤 브이월드 조회</span>` : ''}${Array.isArray(p.pick) && p.pick.length ? `<span class="chip ok" style="align-self:center">지도에서 고른 ${p.pick.length}필지 · ${num(p.pick.reduce((t, x) => t + x.a, 0))}㎡</span><button class="btn g" data-pk="clearpick" style="min-height:40px;padding:8px 14px">고른 필지 비우기</button>` : ''}</div>
   ${PK.paste ? `<div style="margin-top:8px"><textarea class="fi" id="pkpaste" rows="4" placeholder="예) 750-87, 750-97, 750-85, 503-8 …  (쉼표·띄어쓰기·줄바꿈 모두 됨, 지목 글자 '대·도·구'는 빼고 읽음)" style="width:100%;min-height:96px"></textarea><div class="row" style="margin-top:6px;gap:6px"><button class="btn" data-pk="pasteok">추가 필지로 넣기</button><button class="btn g" data-pk="pasteno">닫기</button></div></div>` : ''}
   ${PK.open ? picker(p) : ''}</div>`;
}
const num = v => Math.round(v).toLocaleString('ko-KR');

// ---------- 지도에서 영역으로 여러 필지 고르기 ----------
const PK = { open: false, paste: false, feats: null, sel: new Set(), lasso: [], mode: 'draw', r: 200, msg: '', busy: false, noRoad: false };
const ringOf = f => (f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates[0][0] : f.geometry.coordinates[0]);
function areaLL(r) { const lat0 = r[0][1] * Math.PI / 180, mx = 111320 * Math.cos(lat0), my = 110950; let a = 0; for (let i = 0; i < r.length - 1; i++) a += (r[i][0] * mx) * (r[i + 1][1] * my) - (r[i + 1][0] * mx) * (r[i][1] * my); return Math.abs(a) / 2; }
const cenLL = r => { const n = r.length - 1 || 1; let x = 0, y = 0; for (let i = 0; i < n; i++) { x += r[i][0]; y += r[i][1]; } return [x / n, y / n]; };
const pip = (x, y, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i][1] > y) !== (pts[j][1] > y) && x < (pts[j][0] - pts[i][0]) * (y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c; return c; };
const jimok = f => { const m = String(f.properties.jibun || '').match(/[가-힣]$/); return m ? m[0] : ''; };
const ROADISH = /^[도구천제철유]$/;
function view() {   // 경위도 → 화면 좌표
  const F = PK.feats || [];
  if (!F.length || !PK.box) return null;
  const [x0, y0, x1, y1] = PK.box;   // 받은 범위로 고정 (큰 도로 필지 하나가 화면을 넓히지 않게)
  const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180), W = 1000, sc = W / ((x1 - x0) * k), H = Math.round((y1 - y0) * sc);
  return { W, H, P: c => [((c[0] - x0) * k * sc).toFixed(1), ((y1 - c[1]) * sc).toFixed(1)], inv: (X, Y) => [x0 + X / (k * sc), y1 - Y / sc] };
}
function picker(p) {
  const V = view(), F = PK.feats || [];
  const selA = F.filter(f => PK.sel.has(f.properties.pnu)).reduce((t, f) => t + areaLL(ringOf(f)), 0);
  const chip = (act, label, on) => `<button class="chip${on ? ' on' : ''}" data-pk="${act}">${label}</button>`;
  let svg = '';
  if (V) {
    svg = `<svg id="pksvg" viewBox="0 0 ${V.W} ${V.H}" style="display:block;width:100%;max-height:78vh;background:var(--card);touch-action:none;cursor:crosshair;overflow:hidden">` +
      F.map(f => { const on = PK.sel.has(f.properties.pnu), rd = ROADISH.test(jimok(f)); return `<polygon data-pkp="${h(f.properties.pnu)}" points="${ringOf(f).map(V.P).map(c => c.join(',')).join(' ')}" fill="${on ? 'rgba(37,99,235,.35)' : rd ? 'rgba(148,163,184,.18)' : 'transparent'}" stroke="${on ? '#2563eb' : '#94a3b8'}" stroke-width="${on ? 1.2 : .6}"/>`; }).join('') +
      F.map(f => { const c = V.P(cenLL(ringOf(f))), a = areaLL(ringOf(f)); return a > 60 ? `<text x="${c[0]}" y="${c[1]}" font-size="8" text-anchor="middle" dominant-baseline="middle" fill="var(--sub)" style="pointer-events:none">${h(f.properties.jibun || '')}</text>` : ''; }).join('') +
      (PK.lasso.length ? `<polyline points="${PK.lasso.map(V.P).map(c => c.join(',')).join(' ')}" fill="rgba(124,58,237,.08)" stroke="#7c3aed" stroke-width="2" stroke-dasharray="8 5"/>` + PK.lasso.map(c => { const q = V.P(c); return `<circle cx="${q[0]}" cy="${q[1]}" r="4" fill="#7c3aed"/>`; }).join('') : '') + '</svg>';
  }
  return `<div class="card" id="pkcard" style="position:fixed;inset:3vh 3vw;z-index:60;overflow:auto;padding:14px;background:var(--bg,#fff);border:1px solid var(--line)">
    <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">
      <b style="margin-right:6px">영역으로 필지 고르기</b>
      반경 <select data-pkr>${[100, 200, 300, 500].map(v => `<option${PK.r === v ? ' selected' : ''}>${v}</option>`).join('')}</select>m
      ${chip('load', PK.feats ? '지적도 다시 받기' : '지적도 받기')}
      ${chip('mode-draw', '영역 그리기', PK.mode === 'draw')}${chip('mode-click', '필지 눌러 넣기·빼기', PK.mode === 'click')}
      ${chip('noroad', '도로·구거·하천 빼기', PK.noRoad)}${chip('none', '모두 해제')}
      <span class="chip ok">${PK.sel.size}필지 · ${num(selA)}㎡</span>
      <button class="btn" data-pk="apply"${PK.sel.size ? '' : ' disabled'}>이 필지들로 대지 설정</button><button class="btn g" data-pk="close">닫기</button>
    </div>
    <p class="sample" style="margin:8px 0">${h(PK.msg || (PK.mode === 'draw' ? '바운더리 꼭짓점을 차례로 누르고, 첫 점을 다시 누르면 닫히면서 안에 중심이 들어오는 필지가 모두 선택됩니다.' : '필지를 누를 때마다 넣고 뺍니다.'))}</p>
    <div style="border:1px solid var(--line);border-radius:10px;overflow:hidden">${svg || '<p class="sample" style="padding:14px">"지적도 받기"를 누르면 주 지번을 중심으로 주변 지적도를 불러옵니다.</p>'}</div>
    ${PK.sel.size ? `<details style="margin-top:8px"><summary class="sample">고른 지번 ${PK.sel.size}개 보기</summary><p style="font-size:13px;line-height:1.7">${F.filter(f => PK.sel.has(f.properties.pnu)).map(f => h(f.properties.jibun)).join(', ')}</p></details>` : ''}
  </div>`;
}
async function loadFeats(p, ctx) {
  const V = g.DLS.vw; if (!V || !V.key()) { ctx.toast('설정에서 브이월드 인증키를 먼저 넣어주세요'); return; }
  if (!p.addr) { ctx.toast('주 지번 주소를 먼저 넣어주세요'); return; }
  const q = o => Object.entries(Object.assign({ key: V.key(), domain: V.domain(), format: 'json' }, o)).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  PK.busy = true; PK.msg = '주 지번 위치 찾는 중…'; ctx.route();
  try {
    let cx, cy;
    if (p.origin && p.polygon) { const lat0 = p.origin.lat0 * Math.PI / 180; cx = p.origin.lon0 + (p.origin.minX + p.polygon.reduce((t, c) => t + c[0], 0) / p.polygon.length) / (111320 * Math.cos(lat0)); cy = p.origin.lat0 + (p.origin.minY + p.polygon.reduce((t, c) => t + c[1], 0) / p.polygon.length) / 110950; }
    else { const gg = await V.jsonp('https://api.vworld.kr/req/address?' + q({ service: 'address', request: 'getcoord', type: 'parcel', address: p.addr, crs: 'EPSG:4326' })); const pt = gg.response && gg.response.result && gg.response.result.point; if (!pt) throw new Error('주 지번을 찾지 못했습니다'); cx = +pt.x; cy = +pt.y; }
    const mx = 111320 * Math.cos(cy * Math.PI / 180), my = 110950, r = PK.r;
    const box = `BOX(${cx - r / mx},${cy - r / my},${cx + r / mx},${cy + r / my})`;
    PK.box = [cx - r / mx, cy - r / my, cx + r / mx, cy + r / my];
    const out = [];
    for (let page = 1; page <= 8; page++) {
      PK.msg = `지적도 받는 중… ${out.length}필지`; ctx.route();
      const res = await V.jsonp('https://api.vworld.kr/req/data?' + q({ service: 'data', request: 'GetFeature', data: 'LP_PA_CBND_BUBUN', geomFilter: box, crs: 'EPSG:4326', size: 1000, page, geometry: 'true', attribute: 'true' }));
      const fs = (res.response && res.response.result && res.response.result.featureCollection.features) || [];
      out.push(...fs);
      const tot = +(res.response && res.response.page && res.response.page.total) || 1;
      if (page >= tot || !fs.length) break;
    }
    PK.feats = out.filter(f => f.geometry && f.properties && f.properties.pnu);
    PK.msg = `${PK.feats.length}필지를 불러왔습니다. 바운더리 꼭짓점을 차례로 누르세요.`;
  } catch (e) { PK.msg = '지적도를 받지 못했습니다: ' + e.message; }
  PK.busy = false; ctx.route();
}
// 지도 칸만 다시 그림 (전체를 다시 그리면 스크롤이 튐)
function redraw(p, ctx) { const el = document.getElementById('pkcard'); if (!el) return ctx.route(); const t = document.createElement('div'); t.innerHTML = picker(p); el.replaceWith(t.firstElementChild); }
function selectLasso() {
  if (PK.lasso.length < 3) return;
  // 중심이 영역 안이고 꼭짓점 절반 이상이 영역 안인 필지만 (영역을 지나가는 큰 도로 필지는 빠짐)
  (PK.feats || []).forEach(f => {
    const r = ringOf(f), c = cenLL(r); if (!pip(c[0], c[1], PK.lasso) || (PK.noRoad && ROADISH.test(jimok(f)))) return;
    const n = r.length - 1, inn = r.slice(0, -1).filter(q => pip(q[0], q[1], PK.lasso)).length;
    if (inn / n >= 0.5) PK.sel.add(f.properties.pnu);
  });
}
function svgLL(e) {
  const sv = document.getElementById('pksvg'), V = view(); if (!sv || !V) return null;
  const pt = sv.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const c = pt.matrixTransform(sv.getScreenCTM().inverse());
  return { ll: V.inv(c.x, c.y), xy: [c.x, c.y], V };
}

function init(ctx) {
  const resetPick = p => { p.fit = null; p.roadPolys = null; p.nbrPolys = null; p.polygon = null; p.layers = null; p.eum = null; p.pnus = null; p.origin = null; };
  document.addEventListener('change', e => { const r = e.target.closest('[data-pkr]'); if (r) { PK.r = +r.value; } });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pk]'), p = ctx.current(); if (!p) return;
    if (b) {
      const a = b.dataset.pk;
      if (a === 'open') { PK.open = true; if (!PK.feats) loadFeats(p, ctx); else ctx.route(); return; }
      if (a === 'close') { PK.open = false; ctx.route(); return; }
      if (a === 'paste') { PK.paste = !PK.paste; ctx.route(); return; }
      if (a === 'pasteno') { PK.paste = false; ctx.route(); return; }
      if (a === 'pasteok') {
        const t = (document.getElementById('pkpaste') || {}).value || '';
        const toks = (t.match(/(산\s*)?\d+(-\d+)?/g) || []).map(x => x.replace(/\s+/g, ''));
        const base = String(p.addr || '').replace(/\s*(산\s*)?\d[\d-]*\s*$/, '').trim();
        const mainNo = (String(p.addr || '').match(/(산\s*)?\d[\d-]*\s*$/) || [''])[0].replace(/\s+/g, '');
        p.addrs = Array.isArray(p.addrs) ? p.addrs.filter(x => /\d/.test(x)) : [];
        const have = new Set(p.addrs.map(x => (String(x).match(/(산\s*)?\d[\d-]*\s*$/) || [''])[0].replace(/\s+/g, '')).concat([mainNo]));
        let n = 0; toks.forEach(k => { if (!have.has(k)) { have.add(k); p.addrs.push(`${base} ${k}`); n++; } });
        PK.paste = false; resetPick(p); ctx.save(); ctx.route(); ctx.toast(`추가 필지 ${n}개를 넣었습니다 (중복 ${toks.length - n}개 제외). 대지정보에서 브이월드 조회를 누르세요`); return;
      }
      if (a === 'clearpick') { p.pick = null; resetPick(p); ctx.save(); ctx.route(); return; }
      if (a === 'load') { loadFeats(p, ctx); return; }
      const inPick = ['mode-draw', 'mode-click', 'none', 'noroad'].includes(a);
      if (a === 'mode-draw') { PK.mode = 'draw'; PK.lasso = []; PK.msg = ''; }
      if (a === 'mode-click') { PK.mode = 'click'; PK.msg = ''; }
      if (a === 'none') { PK.sel = new Set(); PK.lasso = []; }
      if (a === 'noroad') { PK.noRoad = !PK.noRoad; if (PK.noRoad) (PK.feats || []).forEach(f => { if (ROADISH.test(jimok(f))) PK.sel.delete(f.properties.pnu); }); else if (PK.lasso.length > 2) selectLasso(); }
      if (a === 'apply') {
        const F = (PK.feats || []).filter(f => PK.sel.has(f.properties.pnu));
        p.pick = F.map(f => ({ pnu: f.properties.pnu, jibun: f.properties.jibun || '', addr: f.properties.addr || '', ring: ringOf(f).map(c => [+c[0].toFixed(7), +c[1].toFixed(7)]), a: Math.round(areaLL(ringOf(f)) * 10) / 10 }));
        p.addrs = []; resetPick(p); PK.open = false; ctx.save(); ctx.route();
        ctx.toast(`${F.length}필지를 대지로 정했습니다. 브이월드 조회를 누르면 합친 대지로 분석합니다`); return;
      }
      if (inPick) redraw(p, ctx); else ctx.route(); return;
    }
    if (!PK.open || !e.target.closest('#pksvg')) return;
    if (PK.mode === 'click') { const pg = e.target.closest('[data-pkp]'); if (pg) { const k = pg.dataset.pkp; PK.sel.has(k) ? PK.sel.delete(k) : PK.sel.add(k); redraw(p, ctx); } return; }
    const c = svgLL(e); if (!c) return;
    if (PK.lasso.length > 2) { const f0 = c.V.P(PK.lasso[0]); if (Math.hypot(c.xy[0] - f0[0], c.xy[1] - f0[1]) < 14) { selectLasso(); PK.msg = `영역 안 ${PK.sel.size}필지를 골랐습니다. "필지 눌러 넣기·빼기"로 다듬을 수 있습니다.`; PK.mode = 'click'; redraw(p, ctx); return; } }
    PK.lasso.push(c.ll); redraw(p, ctx);
  });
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

g.DLS = Object.assign(g.DLS || {}, { parcels: { _pk: PK, union, fields, init, signed } });
})(typeof window !== 'undefined' ? window : globalThis);
