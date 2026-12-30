// 화면: 저장, 라우팅, 단계별 화면, 내보내기
(function () {
'use strict';
const D = window.DLS;
const KEY = 'dls.v1';
const IC = {
  lib: '<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 1h13v-3"/>',
  comp: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  outs: '<path d="M4 7h16v13H4z"/><path d="M9 7V4h6v3M4 12h16M10 12v2h4v-2"/>',
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
  proj: '<path d="M4 4h7l2 3h7v13H4z"/>',
  flow: '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="5" cy="18" r="2"/><path d="M7 6h5a5 5 0 0 1 5 5M7 18h5a5 5 0 0 0 5-5"/>',
  out: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  set: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'
};
const icon = k => `<svg class="ic" viewBox="0 0 24 24">${IC[k]}</svg>`;
const MENU = [['home', '홈'], ['proj', '프로젝트'], ['comp', '설계공모'], ['outs', '외주'], ['lib', '법령'], ['flow', '업무 흐름'], ['out', '출력'], ['set', '설정']];
const STEPS = [['site', '대지정보'], ['law', '법규검토'], ['scale', '규모검토'], ['sun', '일조사선'], ['plan', '배치대안'], ['sketch', '스케치업'], ['check', '체크리스트'], ['cost', '사업비·일정'], ['report', '건축주 보고서']];
// 대수선·용도변경처럼 규모를 늘리지 않는 기존 건물 작업은 최대 규모·일조·배치 대신 변경 검토
const STEPS_EX = [['site', '대지정보'], ['change', '변경검토'], ['law', '법규검토'], ['sketch', '스케치업'], ['check', '체크리스트'], ['cost', '공사비·일정'], ['report', '건축주 보고서']];
const exOnlyP = p => !!(D.bldreg && D.bldreg.existing(p) && !D.bldreg.grows(p));
// 검토 유형: 일반 건축물 / 공동주택·주상복합 / 호텔·업무 등 개발사업
const PTYPES = [['gen', '일반 건축물'], ['apt', '공동주택·주상복합'], ['dev', '호텔·업무·상업 개발']];
const ptypeOf = p => (exOnlyP(p) ? 'ex' : p.ptype || 'gen');
const LABEL = { site: '대지정보', law: '법규검토', check: '체크리스트', scale: '규모검토', sun: '일조사선', plan: '배치대안', sketch: '스케치업', cost: '공사비·일정', report: '건축주 보고서', change: '변경검토', apt: '공동주택 기준', bonus: '최대규모·인센티브', feas: '사업수지' };
const GROUPS = {
  gen: [['대지', ['site']], ['법규', ['law', 'check']], ['계획', ['scale', 'sun', 'plan', 'sketch']], ['사업비', ['cost']], ['보고서', ['report']]],
  apt: [['대지', ['site']], ['법규', ['law', 'apt', 'check']], ['계획', ['bonus', 'sun', 'plan', 'sketch']], ['사업성', ['feas', 'cost']], ['보고서', ['report']]],
  dev: [['대지', ['site']], ['법규', ['law', 'check']], ['계획', ['bonus', 'scale', 'sun', 'plan', 'sketch']], ['사업성', ['feas', 'cost']], ['보고서', ['report']]],
  ex: [['대지', ['site']], ['검토', ['change', 'law', 'check']], ['공사비', ['cost']], ['모델', ['sketch']], ['보고서', ['report']]]
};
const groupsOf = p => GROUPS[ptypeOf(p)] || GROUPS.gen;
const stepsOf = p => groupsOf(p).flatMap(([, ks]) => ks.map(k => [k, LABEL[k]]));
const $ = s => document.querySelector(s), V = $('#view');
const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d) => Number(v).toLocaleString('ko-KR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._); t._ = setTimeout(() => t.classList.remove('show'), 2600); };

let db = load();
function load() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* 손상 시 새로 시작 */ }
  d = d && typeof d === 'object' ? d : {};
  d.projects = Array.isArray(d.projects) ? d.projects : [];
  d.comps = Array.isArray(d.comps) ? d.comps : [];
  d.outs = Array.isArray(d.outs) ? d.outs : [];
  d.settings = Object.assign({ office: '디엘에스건축사사무소', architect: '이영민', vworldKey: '', domain: '' }, d.settings);
  d.current = d.current || (d.projects[0] && d.projects[0].id) || '';
  return d;
}
function saveRaw() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('저장 실패: 브라우저 저장공간을 확인해 주세요'); } }
function save() {
  snap(); saveRaw(); if (window.DLS && window.DLS.sync) window.DLS.sync.touched();
}
// 되돌리기·다시: 프로젝트마다 최근 50번의 바뀐 상태를 기억 (방문 기록·시각은 제외)
const UNDO = { id: '', last: '', back: [], fwd: [] };
const pj = p => JSON.stringify(p, (k, v) => (k === 'visited' || k === 'updated' || k === '_m' ? undefined : v));
function snap() {
  const p = current(); if (!p) return;
  const j = pj(p);
  if (UNDO.id !== p.id) { Object.assign(UNDO, { id: p.id, last: j, back: [], fwd: [] }); return; }
  if (j === UNDO.last) return;
  UNDO.back.push(UNDO.last); if (UNDO.back.length > 50) UNDO.back.shift();
  UNDO.fwd = []; UNDO.last = j;
}
function undo(dir) {
  const p = current(); if (!p || UNDO.id !== p.id) return false;
  const from = dir > 0 ? UNDO.fwd : UNDO.back, to = dir > 0 ? UNDO.back : UNDO.fwd;
  if (!from.length) return false;
  to.push(UNDO.last); UNDO.last = from.pop();
  const o = Object.assign(JSON.parse(UNDO.last), { visited: p.visited, updated: new Date().toISOString() });
  db.projects[db.projects.indexOf(p)] = o;
  saveRaw(); if (window.DLS && window.DLS.sync) window.DLS.sync.touched();
  route(); toast(dir > 0 ? '다시 적용했습니다' : '되돌렸습니다');
  return true;
}
// 항목 초기화: data-reset="경로,경로" — 새 프로젝트 기본값이 있으면 그 값으로, 없으면 지워서 자동값으로
function resetPaths(p, paths) {
  const base = D.newProject({});
  paths.split(',').map(x => x.trim()).filter(Boolean).forEach(path => {
    const ks = path.split('.'); let o = p;
    for (let i = 0; i < ks.length - 1; i++) { o = o && o[ks[i]]; }
    if (!o || typeof o !== 'object') return;
    const k = ks[ks.length - 1];
    if (ks.length === 1 && k in base && !['id', 'name', 'addr', 'created'].includes(k)) o[k] = JSON.parse(JSON.stringify(base[k]));
    else if (Array.isArray(o)) o.splice(+k, 1);
    else delete o[k];
  });
}
const byId = id => db.projects.find(p => p.id === id);
const current = () => byId(db.current) || db.projects[0];
const calc = p => {
  const alts = D.alts(p, db.settings);
  // 대수선·용도변경·리모델링(증축 없음)은 건축물대장 현황을 기준으로 법규·사업비 검토
  const exOnly = D.bldreg && D.bldreg.existing(p) && !D.bldreg.grows(p) && p.bld && p.bld.title.length && D.existingAlt;
  const alt = exOnly ? D.existingAlt(p, db.settings) : alts[p.alt || 0];
  return { alts, alt, law: D.lawRows(p, alt), cost: D.costs(p, alt, db.settings), sch: D.schedule(p, alt) };
};

function create(addr) {
  const p = D.newProject({ addr: addr || '', name: addr ? addr.split(' ').slice(-2).join(' ') + ' 신축' : '신축 검토' });
  db.projects.unshift(p); db.current = p.id; save();
  location.hash = `p-${p.id}-site`;
  if (addr && vwKey()) lookup(p);
}

/* ---------- 브이월드 (JSONP) ---------- */
// 인증키: 설정값 → 이 PC의 local/keys.js → 없음. 파일로 열면(file://) 등록 도메인을 기본으로
// 토지이음 토지이용계획 열람: 필지고유번호(PNU)가 있으면 그 필지로 바로
const eumUrl = p => p && /^\d{19}$/.test(p.pnu || '') ? `https://www.eum.go.kr/web/ar/lu/luLandDet.jsp?pnu=${p.pnu}&mode=search&isNoScr=script&selGbn=umd` : 'https://www.eum.go.kr/';
const vwKey = () => db.settings.vworldKey || (window.DLS_KEYS || {}).vworld || '';
const vwDomain = () => db.settings.domain || (window.DLS_KEYS || {}).domain || (/^https?:/.test(location.origin) ? location.origin : 'https://youngmin55-del.github.io');
function jsonp(url) {
  return new Promise((ok, no) => {
    const cb = 'vw' + Date.now() + Math.floor(Math.random() * 1000), s = document.createElement('script');
    // 늦게 온 응답이 오류를 내지 않도록 콜백은 빈 함수로 남겨 둔다
    const done = () => { clearTimeout(t); window[cb] = () => {}; s.remove(); };
    const t = setTimeout(() => { done(); no(new Error('응답 없음')); }, 20000);
    window[cb] = d => { done(); ok(d); };
    s.onerror = () => { done(); no(new Error('연결 실패')); };
    s.src = url + '&callback=' + cb;
    document.head.appendChild(s);
  });
}
D.vw = { jsonp, key: vwKey, domain: vwDomain };
D.rst = (paths, what) => `<button class="chip rst" data-reset="${h(paths)}" data-what="${h(what || '항목')}" title="${h(what || '항목')} 기본값으로">초기화</button>`;
async function lookup(p) {
  const key = vwKey(), domain = vwDomain();
  if (!key) { toast('설정에서 브이월드 인증키를 먼저 넣어주세요'); return; }
  if (!p.addr) { toast('지번 주소를 입력해 주세요'); return; }
  const q = o => Object.entries(Object.assign({ key, domain, format: 'json' }, o)).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  const data = (layer, pt) => jsonp('https://api.vworld.kr/req/data?' + q({ service: 'data', request: 'GetFeature', data: layer, geomFilter: `POINT(${pt.x} ${pt.y})`, crs: 'EPSG:4326' }));
  try {
    toast('브이월드에서 조회 중…');
    const g = await jsonp('https://api.vworld.kr/req/address?' + q({ service: 'address', request: 'getcoord', type: 'parcel', address: p.addr, crs: 'EPSG:4326' }));
    const pt = g.response && g.response.result && g.response.result.point;
    if (!pt) throw new Error((g.response && g.response.error && g.response.error.text) || '지번을 찾지 못했습니다');
    const features = r => (r.response && r.response.result && r.response.result.featureCollection.features) || [];
    const parcel = features(await data('LP_PA_CBND_BUBUN', pt))[0];
    const ringOf = f => (f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates[0][0] : f.geometry.coordinates[0]);
    // 추가 필지: 지번만 적어도 주 필지 주소의 시·군·동을 붙여서 찾는다
    const extra = [], missed = [];
    if (parcel && Array.isArray(p.pick) && p.pick.length) {   // 지도에서 영역으로 고른 필지: 다시 찾지 않고 그대로
      p.pick.forEach(x => { if (x.pnu !== parcel.properties.pnu) extra.push({ properties: { pnu: x.pnu, jibun: x.jibun, addr: x.addr }, geometry: { type: 'Polygon', coordinates: [x.ring] } }); });
    } else if (parcel) {
      const base = String(p.addr).replace(/\s*(산\s*)?\d[\d-]*\s*$/, '').trim();
      const upto = String(p.addr).replace(/\S+(동|리|가)\s+(산\s*)?\d[\d-]*\s*$/, '').trim();
      for (const raw of (Array.isArray(p.addrs) ? p.addrs : []).map(x => String(x || '').trim()).filter(x => /\d/.test(x))) {
        const ad = /^(산\s*)?\d[\d-]*$/.test(raw) ? `${base} ${raw}` : /(시|군|구)\s/.test(raw) ? raw : `${upto} ${raw}`;
        try {
          const gg = await jsonp('https://api.vworld.kr/req/address?' + q({ service: 'address', request: 'getcoord', type: 'parcel', address: ad, crs: 'EPSG:4326' }));
          const pp = gg.response && gg.response.result && gg.response.result.point;
          const f = pp && features(await data('LP_PA_CBND_BUBUN', pp))[0];
          if (f && f.properties.pnu !== parcel.properties.pnu && !extra.some(x => x.properties.pnu === f.properties.pnu)) extra.push(f); else if (!f) missed.push(raw);
        } catch (e) { missed.push(raw); }
      }
    }
    const lots = parcel ? [parcel, ...extra] : [];
    let ring = null;
    if (parcel) {
      const loops = lots.length > 1 && D.parcels ? D.parcels.union(lots.map(ringOf)) : [ringOf(parcel)];
      ring = loops[0];
      const lat0 = ring[0][1] * Math.PI / 180, mx = 111320 * Math.cos(lat0), my = 110950;
      const toL = c => [(c[0] - ring[0][0]) * mx, (c[1] - ring[0][1]) * my];
      const local = ring.slice(0, -1).map(toL);
      const minX = Math.min(...local.map(c => c[0])), minY = Math.min(...local.map(c => c[1]));
      p.origin = { lon0: ring[0][0], lat0: ring[0][1], minX, minY };
      p.polygon = local.map(c => [D.r1(c[0] - minX), D.r1(c[1] - minY)]);
      // 필지별 경계(대지 안 필지선)와 면적 합
      p.lotPolys = lots.map(f => ringOf(f).slice(0, -1).map(c => { const v = toL(c); return [D.r1(v[0] - minX), D.r1(v[1] - minY)]; }));
      p.area = D.r1(p.lotPolys.reduce((t, pl) => { let a = 0; pl.forEach((c, i) => { const n = pl[(i + 1) % pl.length]; a += c[0] * n[1] - n[0] * c[1]; }); return t + Math.abs(a) / 2; }, 0));
      p.width = D.r1(Math.max(...p.polygon.map(c => c[0]))); p.depth = D.r1(Math.max(...p.polygon.map(c => c[1])));
      p.jiga = parcel.properties.jiga || '';
      p.pnu = parcel.properties.pnu || '';
      p.pnus = lots.map(f => f.properties.pnu);
      p.lotNames = lots.map(f => f.properties.addr || f.properties.jibun || '');
      if (loops.length > 1) toast('서로 붙어 있지 않은 필지가 있어 가장 큰 덩어리를 대지 형상으로 씁니다');
      if (missed.length) toast('찾지 못한 지번: ' + missed.join(', '));
      // 경계 안 최대 사각형 · 실제 접도 도로 · 이웃 필지
      if (D.sitegeo) { toast('대지 형상 · 접도 도로 분석 중…'); await D.sitegeo.analyze(p, ring, q, jsonp); }
    }
    // 대지 형상(경계 접촉을 피하려 3% 줄임)으로 모든 레이어를 조회하고, 성공·해당없음·실패를 모두 기록
    let geom = `POINT(${pt.x} ${pt.y})`;
    if (ring) {
      const cx = ring.reduce((t, c) => t + c[0], 0) / ring.length, cy = ring.reduce((t, c) => t + c[1], 0) / ring.length;
      const small = ring.map(c => `${(cx + (c[0] - cx) * 0.97).toFixed(7)} ${(cy + (c[1] - cy) * 0.97).toFixed(7)}`);
      let use = small.slice(0, -1);
      if (use.length >= 60) { const st = Math.ceil(use.length / 55); use = use.filter((_, i) => i % st === 0); }   // 넓은 영역은 꼭짓점을 줄여 조회
      if (use.length >= 3) geom = `POLYGON((${use.concat([use[0]]).join(',')}))`;
    }
    const result = {};
    const one = async ([id]) => {
      try {
        const r = await jsonp('https://api.vworld.kr/req/data?' + q({ service: 'data', request: 'GetFeature', data: id, geomFilter: geom, crs: 'EPSG:4326', size: 100, geometry: 'false' }));
        const st = r.response && r.response.status;
        if (st === 'NOT_FOUND') result[id] = { status: 'none', names: [] };
        else if (st === 'OK') result[id] = { status: 'hit', names: [...new Set(features(r).map(f => f.properties.uname || f.properties.dgm_nm || f.properties.name || '').filter(Boolean))] };
        else result[id] = { status: 'fail', names: [] };
      } catch (e) { result[id] = { status: 'fail', names: [] }; }
    };
    for (let i = 0; i < D.rules.LAYERS.length; i += 6) await Promise.all(D.rules.LAYERS.slice(i, i + 6).map(one));
    p.layers = { date: new Date().toISOString().slice(0, 10), result };
    const zn = ((result.LT_C_UQ111 || {}).names || []).map(n => n.replace(/\s/g, '')).filter(n => D.ZONES[n]);
    if (zn.length) { p.zone = zn[0]; p.zoneSrc = zn.length === 1 ? 'vworld' : ''; }
    const dist = (result.LT_C_UPISUQ161 || {});
    if (dist.status === 'hit') p.district = dist.names.join(', ') || '지구단위계획구역';
    // 토지이음과 같은 원자료(토지이용계획·토지대장·토지특성·건축물)
    if (D.landinfo && p.pnu) { toast('토지이용계획 · 토지대장 받는 중…'); await D.landinfo.fetch(p, key, domain, jsonp); }
    // 증축·대수선·용도변경 등이면 기존 건축물대장도 함께
    if (D.bldreg && D.bldreg.existing(p) && p.pnu) { try { toast('건축물대장 받는 중…'); await D.bldreg.fetch(p, db.settings); } catch (e) { toast('건축물대장 조회 실패: ' + e.message); } }
    p.updated = new Date().toISOString(); save(); route();
    toast(!parcel ? '지적 경계를 찾지 못했습니다' : p.areaSrc === '토지대장' ? '조회 완료 — 토지이용계획·토지대장 반영' : '조회 완료 — 면적은 지적도 기준 근사값이니 토지대장과 대조해 주세요');
  } catch (e) { toast('브이월드 조회 실패: ' + e.message); }
}

/* ---------- 입력 ---------- */
const inp = (p, k, label, type, extra) => `<label class="f">${label}<input class="fi" data-p="${k}" type="${type || 'text'}" ${type === 'number' ? 'step="any" min="0" inputmode="decimal"' : ''} value="${h(p[k])}" ${extra || ''}></label>`;
const sel = (p, k, label, opts) => `<label class="f">${label}<select class="fi" data-p="${k}">${opts.map(o => `<option ${p[k] === o ? 'selected' : ''}>${h(o)}</option>`).join('')}</select></label>`;
const kpi = (l, v, u, s, m) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${v} <small>${u || ''}</small></div>${s ? `<div class="s">${s}</div>` : ''}${m != null ? `<div class="meter"><i style="width:${Math.min(100, m)}%"></i></div>` : ''}</div>`;
const chip = (k, t) => `<span class="chip ${k}">${t || D.JUDGE[k]}</span>`;
const tbl = (head, rows, numCols) => `<table class="stack"><thead><tr>${head.map((t, i) => `<th class="${(numCols || []).includes(i) ? 'n' : ''}">${t}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((v, i) => `<td data-l="${head[i]}" class="${(numCols || []).includes(i) ? 'n' : ''}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

/* ---------- 그림 ---------- */
// 사각형들의 합집합 외곽선 (격자 경계) → 선분 목록
function outlineSegs(rects) {
  if (!rects.length) return [];
  const xs = [...new Set(rects.flatMap(r => [r[0], r[2]]).map(v => Math.round(v * 100) / 100))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap(r => [r[1], r[3]]).map(v => Math.round(v * 100) / 100))].sort((a, b) => a - b);
  const nx = xs.length - 1, ny = ys.length - 1, on = new Uint8Array(Math.max(0, nx * ny));
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2; if (rects.some(r => cx > r[0] && cx < r[2] && cy > r[1] && cy < r[3])) on[i * ny + j] = 1; }
  const C = (i, j) => (i >= 0 && j >= 0 && i < nx && j < ny ? on[i * ny + j] : 0), segs = [];
  for (let i = 0; i <= nx; i++) { let st = null; for (let j = 0; j <= ny; j++) { const e = j < ny && C(i - 1, j) !== C(i, j); if (e && st == null) st = j; if (!e && st != null) { segs.push([xs[i], ys[st], xs[i], ys[j]]); st = null; } } }
  for (let j = 0; j <= ny; j++) { let st = null; for (let i = 0; i <= nx; i++) { const e = i < nx && C(i, j - 1) !== C(i, j); if (e && st == null) st = i; if (!e && st != null) { segs.push([xs[st], ys[j], xs[i], ys[j]]); st = null; } } }
  return segs;
}
// 공동주택 매스 투시(등각): 대지·도로 위에 동을 층수대로 세움
function aptAxo(p, a, theme) {
  const pr = theme === 'print' || (theme !== 'dark' && !(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches));
  const C0 = Math.cos(Math.PI / 6), iso = (x, y, z) => [(x - y) * C0, -(x + y) * 0.5 - z];
  const site = D.sitePolygon(p, a.env.s), rp = D.roadPolys ? D.roadPolys(p) || [] : [];
  const pts = [], PL = (list, st) => { const q = list.map(v => iso(v[0], v[1], v[2] || 0)); pts.push(...q); return `<polygon points="${q.map(v => v[0].toFixed(2) + ',' + v[1].toFixed(2)).join(' ')}" ${st} vector-effect="non-scaling-stroke"/>`; };
  const col = pr ? { g: '#e6efe1', gs: '#9fb59a', r: '#e9ebee', w1: '#d7dce3', w2: '#bfc6d0', top: '#f4f6f8', st: '#374151', pod: '#efe9dc', fl: 'rgba(55,65,81,.16)' } : { g: 'rgba(79,191,138,.14)', gs: 'rgba(79,191,138,.5)', r: '#1b2a47', w1: 'rgba(233,246,246,.22)', w2: 'rgba(233,246,246,.12)', top: 'rgba(233,246,246,.36)', st: '#e9f6f6', pod: 'rgba(242,196,107,.2)', fl: 'rgba(233,246,246,.14)' };
  let o = rp.map(r => PL(r, `fill="${col.r}" stroke="none"`)).join('') + PL(site, `fill="${col.g}" stroke="${col.gs}" stroke-width=".8"`);
  // 덩어리: [다각형, z0, z1, 지붕색, 층선 간격]
  const fh = (a.us && a.floors.length > 2) ? a.floors[a.floors.length - 1].z1 - a.floors[a.floors.length - 1].z0 : 3;
  const pod = a.podium ? a.podium.map(q => [q, 0, a.floors[1] ? a.floors[1].z1 : 10, col.pod, 0]) : [];
  const z0 = a.podium && a.floors[1] ? a.floors[1].z1 : 0;
  const bl = a.blds.map(b => [b.poly, z0, b.H, col.top, fh]);
  const masses = pod.concat(bl).sort((m, n) => { const c = q => q[0].reduce((t, v) => t + v[0] + v[1], 0) / q[0].length; return c(n) - c(m); });
  masses.forEach(([P4, za, zb, top, step]) => {
    const n = P4.length, ccw = P4.reduce((t, q, i) => t + q[0] * P4[(i + 1) % n][1] - P4[(i + 1) % n][0] * q[1], 0) > 0;
    P4.forEach((q, i) => {
      const r = P4[(i + 1) % n], nx = ccw ? r[1] - q[1] : q[1] - r[1], ny = ccw ? q[0] - r[0] : r[0] - q[0];
      if (nx + ny >= 0) return;   // 보는 쪽(남서)으로 향한 면만
      const shade = Math.abs(nx) > Math.abs(ny) ? col.w2 : col.w1;
      o += PL([[q[0], q[1], za], [r[0], r[1], za], [r[0], r[1], zb], [q[0], q[1], zb]], `fill="${shade}" stroke="${col.st}" stroke-width=".7"`);
      if (step) for (let z = za + step; z < zb - 0.1; z += step) { const A = iso(q[0], q[1], z), B = iso(r[0], r[1], z); o += `<line x1="${A[0].toFixed(2)}" y1="${A[1].toFixed(2)}" x2="${B[0].toFixed(2)}" y2="${B[1].toFixed(2)}" stroke="${col.fl}" stroke-width=".5" vector-effect="non-scaling-stroke"/>`; }
    });
    o += PL(P4.map(q => [q[0], q[1], zb]), `fill="${top}" stroke="${col.st}" stroke-width=".8"`);
  });
  a.blds.forEach(b => { const c = b.poly.reduce((t, v) => [t[0] + v[0] / 4, t[1] + v[1] / 4], [0, 0]), q = iso(c[0], c[1], b.H + 4); pts.push(q); o += `<text x="${q[0].toFixed(1)}" y="${q[1].toFixed(1)}" font-size="4.2" text-anchor="middle" fill="${col.st}" font-weight="700">${b.n}F</text>`; });
  const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs) - 4, y0 = Math.min(...ys) - 6;
  return `<svg class="plan" viewBox="${x0} ${y0} ${Math.max(...xs) - x0 + 4} ${Math.max(...ys) - y0 + 4}" role="img" aria-label="${h(a.name)} 매스">${o}</svg>`;
}
// 동별 세대수: 사업성 검토 세대수(평형·전용률 기준)를 동 연면적(주거층) 비례로 나눔 — 보고서 숫자를 하나로
function aptUnits(a) {
  const pN = a.podium ? 2 : 0, g = a.blds.map(b => b.area * (b.n - pN)), T = g.reduce((t, v) => t + v, 0) || 1, H = a.hh || a.unitsGeo || 0;
  const out = g.map(v => Math.floor(H * v / T)); let r = H - out.reduce((t, v) => t + v, 0);
  g.map((v, i) => [H * v / T - out[i], i]).sort((x, y) => y[0] - x[0]).forEach(([, i]) => { if (r > 0) { out[i]++; r--; } });
  return out;
}
// 보고서용 (한 쪽에 들어가게 두 쪽으로 나눔)
function aptReport(p, a) {
  const f = n => num(n, 1), L = a.law || {};
  const k = (l, v) => `<div style="border-top:1px solid #d1d5db;padding:4px 0"><div style="font-size:10px;color:#6b7280">${l}</div><div style="font-size:15px;font-weight:700">${v}</div></div>`;
  const p1 = `<div style="display:grid;grid-template-columns:1.15fr 1fr;gap:10px"><div class="pfig">${planSvg(p, a, a.name, 'print')}</div><div class="pfig">${aptAxo(p, a, 'print')}</div></div>
    <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-top:8px">${k('건폐율', `${a.bcr}% <small style="font-weight:400;color:#6b7280">/ ${a.maxBcr}%</small>`)}${k('용적률', `${a.far}% <small style="font-weight:400;color:#6b7280">/ ${a.maxFar}%</small>`)}${k('연면적(지상)', f(a.gfa) + '㎡')}${k('동 · 층수', `${a.blds.length}개 동 · ${Math.min(...a.blds.map(b => b.n))}~${Math.max(...a.blds.map(b => b.n))}층`)}${k('세대 · 주차', `${num(a.hh || a.unitsGeo)}세대 · ${num(a.parking.need)}대`)}</div>
    <p class="pcap">${h(a.desc)} · 배치 방향 ${h(a.orient || '')}. 동 명암은 층수(진할수록 높음), 점선 치수는 북측 마주보는 동까지 거리입니다.</p>`;
  const U = aptUnits(a);
  const rows = a.blds.map((b, i) => [b.name, b.n + '층', f(b.H) + 'm', '약 ' + num(U[i]), f(b.area), f(b.area * b.n), b.gapN == null ? '—' : `${f(b.gapN)}m (남쪽 동 높이 ${f(b.H)}m 이하 ✓)`]);
  rows.push(['계', '', '', num(U.reduce((t, v) => t + v, 0)), f(a.blds.reduce((t, b) => t + b.area, 0)), f(a.blds.reduce((t, b) => t + b.area * b.n, 0)), '']);
  const law = [
    ['대지 안의 공지', `건축선 ${a.sb.front}m · 인접대지경계선 ${a.sb.side}m 이격 (부산 건축조례 별표4, 아파트)`],
    ['인동거리', L.LT ? `마주보는 두 동 사이 거리 ≥ 남쪽 동 높이 × ${L.renew ? '0.8' : '1'}, 10m 이상 (영 제86조③2 가·나목, 부산 조례 제43조③). 투영이 겹치지 않는 동은 마주보지 않음. 측벽은 창 없는 벽(라목 8m)` : '일반·중심상업지역 공동주택 — 적용 제외 (법 제61조②)'],
    ['채광 방향 높이', L.LT ? `각 부분 높이 ≤ 창면에서 인접대지경계선(도로는 중심선)까지 수평거리 × ${L.k}배 (영 제86조③1)` : '적용 제외'],
    ['정북 일조', L.sun ? '정북 방향 인접대지경계선에서 높이 10m 이하 1.5m, 10m 초과 높이의 1/2 이상 (법 제61조①, 부산 조례 제43조①)' : '전용·일반주거지역이 아님 — 해당 없음'],
    ['주차', `필요 ${num(a.parking.need)}대 (주택건설기준 제27조·부산 주차장조례 별표7) · 지하 ${a.parking.ug}층 개략`]
  ];
  const p2 = `<div style="font-size:11px">${tbl(['동', '층수', '높이', '세대수', '건축면적(㎡)', '연면적(㎡)', '북측 인동거리'], rows, [3, 4, 5])}
    <p class="pcap">세대수는 평형 구성·전용률로 산정한 사업성 검토 세대수(${num(a.hh)}세대)를 동별 주거 연면적 비율로 나눈 개략값입니다.</p>
    <h4 style="margin:8px 0 2px">법규 적용</h4>${tbl(['항목', '적용 기준'], law.map(r => [`<b>${r[0]}</b>`, r[1]]))}
    <p class="pcap">세대별 동지 일조(9~15시 연속 2시간), 지하주차장 램프·동선, 소방차 진입은 계획설계에서 확인합니다.</p></div>`;
  return [['배치 계획 — ' + a.name, p1], ['배치 계획 — 동별 개요 · 법규', p2]];
}
// 공동주택 선택안 상세: 큰 배치도 · 매스 · 동별 표 · 법규 판정
function aptDetail(p, a, theme) {
  const L = a.law || {}, f = n => num(n, 1);
  const U = aptUnits(a);
  const rows = a.blds.map((b, i) => [b.name, b.n + '층', f(b.H) + 'm', '약 ' + num(U[i]), f(b.area) + '㎡', f(b.area * b.n) + '㎡', b.gapN == null ? '북측 마주보는 동 없음' : `${f(b.gapN)}m ${L.LT ? (b.H * (L.renew ? 0.8 : 1) <= b.gapN + 0.05 ? '≥ 남쪽 동 높이 ' + f(b.H) + 'm ✓' : '부족') : ''}`]);
  const tot = ['계', '', '', num(U.reduce((t, v) => t + v, 0)), f(a.blds.reduce((t, b) => t + b.area, 0)) + '㎡', f(a.blds.reduce((t, b) => t + b.area * b.n, 0)) + '㎡', ''];
  const law = [
    ['대지 안의 공지', `건축선 ${a.sb.front}m · 인접대지 ${a.sb.side}m 이격 (조례 별표4 · 아파트)`],
    ['인동거리', L.LT ? `남쪽 동 높이 ≤ 북쪽 마주보는 동까지 거리 (영 제86조③2 가·나목, 부산 조례 제43조③ ${L.renew ? '0.8' : '1'}배) · 투영이 겹치지 않는 동은 마주보지 않음 · 측벽은 창 없는 벽 가정(8m)` : '일반·중심상업지역 공동주택 — 적용 제외'],
    ['채광 방향 높이', L.LT ? `높이 ≤ 창면에서 인접대지경계선(도로는 중심선)까지 × ${L.k}배 (영 제86조③1) — 동마다 적용` : '적용 제외'],
    ['정북 일조', L.sun ? '진북 방향 대지경계선에서 높이 10m 이하 1.5m, 초과 높이의 1/2 (부산 조례 제43조①) — 동마다 적용' : '전용·일반주거지역 아님 — 해당 없음'],
    ['층수', a.type === 'slab' ? '판상형 35층 이하로 계획(계획 기준)' : '용도지역·지구단위계획 층수 한도 내']
  ];
  return `<div class="card" style="margin-top:14px"><div class="ttl"><h3>${h(a.name)} — 배치 계획</h3><span class="chip">${h(a.orient || '')}</span></div>
    <div class="grid g2"><div class="fig">${planSvg(p, a, a.name, theme)}</div><div class="fig">${aptAxo(p, a, theme)}</div></div>
    <div class="grid g4" style="margin:14px 0">${kpi('건폐율', a.bcr, '%', `한도 ${a.maxBcr}%`)}${kpi('용적률', a.far, '%', `한도 ${a.maxFar}%`)}${kpi('동 · 최고층', a.blds.length + '개 동', `${Math.max(...a.blds.map(b => b.n))}층`, `${Math.min(...a.blds.map(b => b.n))}~${Math.max(...a.blds.map(b => b.n))}층 · 최고 ${a.height}m`)}${kpi('세대 · 주차', num(a.hh || a.unitsGeo), '세대', `주차 ${num(a.parking.need)}대 · 지하 ${a.parking.ug}층`)}</div>
    ${tbl(['동', '층수', '높이', '세대수', '건축면적', '연면적', '북측 인동거리'], rows.concat([tot]), [3, 4, 5])}
    <p class="sample" style="margin:8px 0 14px">세대수는 사업성 검토 세대수(${num(a.hh)}세대, 평형 구성·전용률 기준)를 동별 주거 연면적 비율로 나눈 개략값입니다.</p>
    ${tbl(['검토 항목', '적용 기준'], law.map(r => [`<b>${r[0]}</b>`, r[1]]))}</div>`;
}
// 공동주택 배치도: 조경 바탕 · 동(층수 명암) · 세대 칸·코어 · 동 이름/층수 · 인동거리 치수 · 주출입
function aptPlan(a, k) {
  const { P, Y, tx, C, fs, pr, line, site } = k;
  const c = Math.cos(a.th || 0), s = Math.sin(a.th || 0), W = q => [q[0] * c - q[1] * s, q[0] * s + q[1] * c];
  const maxN = Math.max(...a.blds.map(b => b.n)), minN = Math.min(...a.blds.map(b => b.n));
  const tone = n => { const t = maxN === minN ? 1 : (n - minN) / (maxN - minN); return pr ? `hsl(214 14% ${Math.round(88 - t * 26)}%)` : `rgba(233,246,246,${(0.18 + t * 0.32).toFixed(2)})`; };
  const green = pr ? '#e6efe1' : 'rgba(79,191,138,.12)';
  let o = `<polygon points="${P(site)}" fill="${green}" stroke="none"/>`;
  if (a.podium) o += a.podium.map(q => `<polygon points="${P(q)}" fill="${pr ? '#f4f1ea' : 'rgba(242,196,107,.14)'}" stroke="${C.bld}" stroke-width="1.2" ${line}/>`).join('') + (() => { const q = a.podium[0], cx = q.reduce((t, v) => t + v[0], 0) / 4, cy = Math.min(...q.map(v => v[1])); return tx(cx, cy + fs * 0.9, '1·2층 근린생활시설(상가)', `fill="${C.txt2}" font-size="${fs * 0.75}"`); })();
  a.blds.forEach(b => {
    o += `<polygon points="${P(b.poly)}" fill="${tone(b.n)}" stroke="${C.bld}" stroke-width="2.2" stroke-linejoin="miter" ${line}/>`;
    o += b.cores.map(q => `<polygon points="${P(q)}" fill="${pr ? '#9aa3af' : 'rgba(255,255,255,.35)'}" stroke="${C.bld}" stroke-width=".6" ${line}/>`).join('');
    o += b.lines.map(l => `<line x1="${l[0][0]}" y1="${Y(l[0][1])}" x2="${l[1][0]}" y2="${Y(l[1][1])}" stroke="${C.bld}" stroke-width=".5" ${line}/>`).join('');
  });
  // 인동거리: 동 북쪽 면에서 마주보는 동까지
  a.blds.forEach(b => {
    if (b.gapN == null) return;
    const [u0, v0, u1, v1] = b.loc, u = u0 + (u1 - u0) * 0.22, A = W([u, v1]), B = W([u, v1 + b.gapN]), M = W([u, v1 + b.gapN / 2]);
    o += `<line x1="${A[0]}" y1="${Y(A[1])}" x2="${B[0]}" y2="${Y(B[1])}" stroke="${C.txt2}" stroke-width=".7" stroke-dasharray="3 2" ${line}/>`;
    o += tx(M[0] + fs * 1.3, M[1], `${b.gapN}m`, `fill="${C.txt2}" font-size="${fs * 0.7}" paint-order="stroke" stroke="${pr ? '#fff' : '#0f172a'}" stroke-width="${fs * 0.25}"`);
  });
  // 동 이름·층수 (동 크기에 맞춰)
  a.blds.forEach(b => {
    const [u0, v0, u1, v1] = b.loc, ctr = W([(u0 + u1) / 2, (v0 + v1) / 2]), kk = Math.min(1.1, (u1 - u0) / (fs * 3.4), (v1 - v0) / (fs * 2.2));
    o += tx(ctr[0], ctr[1] + fs * 0.45 * kk, b.name, `fill="${C.txt}" font-size="${fs * 0.72 * kk}" paint-order="stroke" stroke="${pr ? '#fff' : '#0f172a'}" stroke-width="${fs * 0.22 * kk}"`);
    o += tx(ctr[0], ctr[1] - fs * 0.55 * kk, `<tspan font-weight="700">${b.n}F</tspan>`, `fill="${C.bld}" font-size="${fs * kk}" paint-order="stroke" stroke="${pr ? '#fff' : '#0f172a'}" stroke-width="${fs * 0.22 * kk}"`);
  });
  // 주출입·지하주차장 램프
  if (a.entry) {
    const e = a.entry, tip = [e.p[0] + e.n[0] * fs * 0.4, e.p[1] + e.n[1] * fs * 0.4], tail = [e.p[0] - e.n[0] * fs * 2.6, e.p[1] - e.n[1] * fs * 2.6];
    const L = fs * 0.7, px = -e.n[1], py = e.n[0];
    o += `<line x1="${tail[0]}" y1="${Y(tail[1])}" x2="${tip[0]}" y2="${Y(tip[1])}" stroke="${C.txt}" stroke-width="1.6" ${line}/><polygon points="${P([[tip[0] + e.n[0] * L, tip[1] + e.n[1] * L], [tip[0] + px * L * 0.5, tip[1] + py * L * 0.5], [tip[0] - px * L * 0.5, tip[1] - py * L * 0.5]])}" fill="${C.txt}"/>`;
    o += tx(tail[0] - e.n[0] * fs * 0.9, tail[1] - e.n[1] * fs * 0.9, `주출입 · 지하주차장${e.w ? ` (도로 약 ${e.w}m)` : ''}`, `fill="${C.txt}" font-size="${fs * 0.7}" paint-order="stroke" stroke="${pr ? '#fff' : '#0f172a'}" stroke-width="${fs * 0.25}"`);
  }
  return o;
}
// 배치도: 대지경계 안 건물 외곽선 중심. theme 'print' 는 흰 바탕 인쇄용
function planSvg(p, a, label, theme) {
  const pr = theme === 'print' || (theme !== 'dark' && !(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches));
  const paper = theme === 'print';
  const C = pr ? { road: '#e9ebee', roadLine: '#b8bec7', nb: '#c9ced6', site: '#1d2433', setb: '#8a93a3', fill: '#f2f4f7', bld: '#111827', top: '#4b5563', park: '#8a93a3', txt: '#374151', txt2: '#6b7280', bg: '#ffffff' }
                : { road: '#1b2a47', roadLine: '#2c3d61', nb: '#2a3b5e', site: '#cfd6e6', setb: '#6f7d99', fill: 'rgba(133,206,209,.16)', bld: '#e9f6f6', top: '#9fb3c8', park: '#6f7d99', txt: '#cfd5ea', txt2: '#8f9ab3', bg: 'none' };
  const s = a.env.s, rp = D.roadPolys ? D.roadPolys(p) : null, rd = rp ? [] : D.roads(p, s);
  const site = D.sitePolygon(p, s), pipS = (x, y) => { let c = false; for (let i = 0, j = site.length - 1; i < site.length; j = i++) if ((site[i][1] > y) !== (site[j][1] > y) && x < (site[j][0] - site[i][0]) * (y - site[i][1]) / (site[j][1] - site[i][1]) + site[i][0]) c = !c; return c; };
  // 공동주택 배치안: 대지 안의 옛 필지선·기존 건물은 지우고(철거 전제) 주변만 옅게
  const nb = (p.fit && D.sitegeo ? D.sitegeo.shift(p, p.nbrPolys) : []).filter(n => !a.apt || !pipS(n.reduce((t, q) => t + q[0], 0) / n.length, n.reduce((t, q) => t + q[1], 0) / n.length));
  const sx = site.map(q => q[0]).concat([0, s.w]), sy = site.map(q => q[1]).concat([0, s.d]);
  const pad = rp ? 6 : 0;
  const x0 = Math.min(...sx) - (rp ? pad : (+p.roadW || 0)) - 2, x1 = Math.max(...sx) + (rp ? pad : (+p.roadE || 0)) + 2, y0 = Math.min(...sy) - (rp ? pad : (+p.roadS || 0)) - 2, y1 = Math.max(...sy) + (rp ? pad : (+p.roadN || 0)) + 2;
  const W = x1 - x0, fs = Math.max(W, y1 - y0) / 34;
  const Y = y => y0 + y1 - y, R = (r, st) => `<rect x="${r[0]}" y="${Y(r[3])}" width="${r[2] - r[0]}" height="${r[3] - r[1]}" ${st}/>`;
  const P = pts => pts.map(q => q[0] + ',' + Y(q[1])).join(' ');
  const line = 'vector-effect="non-scaling-stroke"';
  const segs = (rs, st) => outlineSegs(rs).map(g => `<line x1="${g[0]}" y1="${Y(g[1])}" x2="${g[2]}" y2="${Y(g[3])}" ${st} ${line}/>`).join('');
  const top = a.floors.length > 1 ? a.floors[a.floors.length - 1].rects : [];
  const fp = a.foot, cx = fp.length ? (Math.min(...fp.map(r => r[0])) + Math.max(...fp.map(r => r[2]))) / 2 : s.w / 2, cy = fp.length ? (Math.min(...fp.map(r => r[1])) + Math.max(...fp.map(r => r[3]))) / 2 : s.d / 2;
  const tx = (x, y, t, o = '') => `<text x="${x}" y="${Y(y)}"${/font-size=/.test(o) ? '' : ` font-size="${fs}"`}${/fill=/.test(o) ? '' : ` fill="${C.txt}"`} text-anchor="middle" dominant-baseline="middle" ${o}>${t}</text>`;   // 같은 속성이 두 번 들어가면 HTML은 앞의 것을 써서 크기 지정이 무시됨
  const bar = Math.max(1, Math.round(W / 5 / 5) * 5) || 5;
  return `<svg class="plan" viewBox="${x0} ${y0} ${W} ${y1 - y0}" role="img" aria-label="${h(label || a.name)} 배치" style="background:${paper ? C.bg : 'none'}">
  <clipPath id="vb${a.i || 0}${pr ? 'p' : ''}"><rect x="${x0}" y="${y0}" width="${W}" height="${y1 - y0}"/></clipPath><g clip-path="url(#vb${a.i || 0}${pr ? 'p' : ''})">
  ${rd.map(r => R(r.rect, `fill="${C.road}"`)).join('')}
  ${rp && rp.length ? `<path d="${rp.map(n => 'M' + P(n).split(' ').join(' L') + ' Z').join(' ')}" fill="${C.road}" fill-rule="evenodd" stroke="${C.roadLine}" stroke-width=".8" ${line}/>` : ''}
  ${nb.map(n => `<polygon points="${P(n)}" fill="none" stroke="${C.nb}" stroke-width=".8" ${line}/>`).join('')}</g>
  ${rp && p.roadAt ? Object.entries(p.roadAt).filter(([k, v]) => v && +p['road' + k] > 0).map(([k, v]) => { const X0 = v[0] - p.fit.x, Y0 = v[1] - p.fit.y; return tx(X0, Y0, `${+p['road' + k]}m 도로`, `fill="${C.txt2}"${/E|W/.test(k) ? ` transform="rotate(-90 ${X0} ${Y(Y0)})"` : ''}`); }).join('') : rd.map(r => tx((r.rect[0] + r.rect[2]) / 2, (r.rect[1] + r.rect[3]) / 2, h(r.label), `fill="${C.txt2}"`)).join('')}
  <polygon points="${P(site)}" fill="none" stroke="${C.site}" stroke-width="1.6" stroke-dasharray="10 3 2 3" ${line}/>
  ${!a.apt && p.fit && D.sitegeo && (p.lotPolys || []).length > 1 ? D.sitegeo.shift(p, p.lotPolys).map(n => `<polygon points="${P(n)}" fill="none" stroke="${C.setb}" stroke-width=".8" stroke-dasharray="2 3" ${line}/>`).join('') : ''}
  ${(() => {
    // 기존 건축물(브이월드 건물 외곽): 주변은 옅게, 대지 안은 기존 건물선
    const bl = (p.fit && D.sitegeo && p.bldPolys ? p.bldPolys.map(b => Object.assign({}, b, { pts: D.sitegeo.shift(p, [b.pts])[0] })) : []).filter(b => !a.apt || !b.on);
    const ex = bl.filter(b => b.on), ctx = bl.filter(b => !b.on);   // 기존 건물선은 손대지 않음 (경계에 붙이면 면적이 바뀜)
    const keep = D.bldreg && D.bldreg.existing(p), grow = (p.kinds || []).some(k => /증축|개축|재축/.test(k));
    const cen = pts => [pts.reduce((t, q) => t + q[0], 0) / pts.length, pts.reduce((t, q) => t + q[1], 0) / pts.length];
    const t = (p.bld && p.bld.title && p.bld.title[0]) || null;
    let out = ctx.map(b => `<polygon points="${P(b.pts)}" fill="${pr ? '#eceef1' : 'rgba(255,255,255,.05)'}" stroke="${C.nb}" stroke-width=".8" ${line}/>`).join('');
    if (keep && ex.length) {
      // 대지 안 현황 공지(대지 − 기존 건물)를 옅은 빗금으로, 건물과 경계 사이 거리를 표기
      const hid = 'hz' + (a.i || 0) + (pr ? 'p' : '');
      out += `<defs><pattern id="${hid}" width="${fs * 0.7}" height="${fs * 0.7}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="${fs * 0.7}" stroke="${C.setb}" stroke-width="${fs * 0.06}"/></pattern></defs>`;
      out += `<path d="M${P(site).split(' ').join(' L')} Z ${ex.map(b => 'M' + P(b.pts).split(' ').join(' L') + ' Z').join(' ')}" fill="url(#${hid})" fill-rule="evenodd" stroke="none"/>`;
      // 건물 각 변 바깥쪽으로 대지경계까지 거리(0.3m 이상만)
      const ray = (x, y, dx, dy) => { let best = Infinity; site.forEach((q, i) => { const r2 = site[(i + 1) % site.length], ex1 = r2[0] - q[0], ey1 = r2[1] - q[1], den = dx * ey1 - dy * ex1; if (Math.abs(den) < 1e-9) return; const tt = ((q[0] - x) * ey1 - (q[1] - y) * ex1) / den, u = ((q[0] - x) * dy - (q[1] - y) * dx) / den; if (tt > 0.01 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.min(best, tt); }); return best; };
      ex.forEach(b => {
        const n = b.pts.length, ar = b.pts.reduce((t, q, i) => t + q[0] * b.pts[(i + 1) % n][1] - b.pts[(i + 1) % n][0] * q[1], 0) > 0 ? 1 : -1;
        b.pts.forEach((q, i) => {
          const r2 = b.pts[(i + 1) % n], L = Math.hypot(r2[0] - q[0], r2[1] - q[1]); if (L < 2.5) return;
          const nx = ar * (r2[1] - q[1]) / L, ny = -ar * (r2[0] - q[0]) / L, mx = (q[0] + r2[0]) / 2, my = (q[1] + r2[1]) / 2, d = ray(mx, my, nx, ny);
          if (!(d >= 0.5 && d < 15)) return;
          const ex2 = mx + nx * d, ey2 = my + ny * d, lx = mx + nx * d / 2, ly = my + ny * d / 2, ang = Math.atan2(ny, nx) * 180 / Math.PI;
          const rot = Math.abs(ang) > 90 ? ang + 180 : ang;
          out += `<line x1="${mx}" y1="${Y(my)}" x2="${ex2}" y2="${Y(ey2)}" stroke="${C.txt2}" stroke-width=".8" ${line}/><circle cx="${mx}" cy="${Y(my)}" r="${fs * 0.12}" fill="${C.txt2}"/><circle cx="${ex2}" cy="${Y(ey2)}" r="${fs * 0.12}" fill="${C.txt2}"/>`;
          const ox = lx - ny * fs * 1.1 * Math.sign(nx || 1) * 0 + (Math.abs(nx) > Math.abs(ny) ? 0 : fs * 1.4), oy = ly + (Math.abs(nx) > Math.abs(ny) ? fs * 0.75 : 0);
          out += `<text x="${ox}" y="${Y(oy)}" font-size="${fs * 0.8}" fill="${C.txt}" text-anchor="middle" dominant-baseline="middle" paint-order="stroke" stroke="${pr ? '#fff' : '#0f172a'}" stroke-width="${fs * 0.3}">${d.toFixed(1)}m</text>`;
        });
      });
      // 글자는 건물 안 가장 넓은 자리에, 건물 폭에 맞춰 줄이고 줄을 나눠 겹치지 않게
      const inside = (x, y, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i][1] > y) !== (pts[j][1] > y) && x < (pts[j][0] - pts[i][0]) * (y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c; return c; };
      const edist = (x, y, pts) => Math.min(...pts.map((q, i) => { const r2 = pts[(i + 1) % pts.length], dx = r2[0] - q[0], dy = r2[1] - q[1], L = dx * dx + dy * dy, tt = L ? Math.max(0, Math.min(1, ((x - q[0]) * dx + (y - q[1]) * dy) / L)) : 0; return Math.hypot(x - q[0] - tt * dx, y - q[1] - tt * dy); }));
      out += ex.map(b => {
        const xs = b.pts.map(q => q[0]), ys = b.pts.map(q => q[1]), bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
        let bp = cen(b.pts), bd = -1;
        for (let i = 1; i < 30; i++) for (let j = 1; j < 30; j++) { const x = bx0 + (bx1 - bx0) * i / 30, y = by0 + (by1 - by0) * j / 30; if (!inside(x, y, b.pts)) continue; const d = edist(x, y, b.pts); if (d > bd) { bd = d; bp = [x, y]; } }
        // 그 점에서 좌우로 건물 안에 남는 폭
        let wl = 0, wr = 0; while (wl < 60 && inside(bp[0] - wl - 0.2, bp[1], b.pts)) wl += 0.2; while (wr < 60 && inside(bp[0] + wr + 0.2, bp[1], b.pts)) wr += 0.2;
        const room = 2 * Math.min(wl, wr) * 0.88;
        const up = t ? t.up : b.up, dn = t ? t.down : b.down;
        const lines = [[up ? `기존 ${dn ? 'B' + dn + '/' : ''}${up}F` : '기존 건축물', 1, 700, C.bld]];
        if (t) { lines.push([h(t.use), 0.8, 400, C.txt]); lines.push([`건축면적 ${num(t.arch, 1)}㎡`, 0.8, 400, C.txt]); } else if (b.name) lines.push([h(b.name), 0.8, 400, C.txt]);
        const wch = str => [...str.replace(/<[^>]+>/g, '')].reduce((t2, ch) => t2 + (/[ -~]/.test(ch) ? 0.55 : 0.92), 0);
        const k = Math.min(1, ...lines.map(l => room / (wch(l[0]) * fs * l[1]))), gap = fs * 1.15 * k, y00 = bp[1] + gap * (lines.length - 1) / 2;
        return `<polygon points="${P(b.pts)}" fill="${C.fill}" stroke="${C.bld}" stroke-width="2.6" stroke-linejoin="miter" ${line}/>` + lines.map((l, i) => tx(bp[0], y00 - gap * i, l[0], `fill="${l[3]}" font-weight="${l[2]}" font-size="${fs * l[1] * k}"`)).join('');
      }).join('');
      if (grow) out += fp.map(r => R(r, `fill="none" stroke="${C.top}" stroke-width="1.2" stroke-dasharray="6 3" ${line}`)).join('');
      return out + '<!--ex-->';
    }
    return out + ex.map(b => `<polygon points="${P(b.pts)}" fill="none" stroke="${C.top}" stroke-width="1" stroke-dasharray="3 3" ${line}/>`).join('');
  })()}
  ${a.apt ? aptPlan(a, { P, Y, tx, C, fs, pr, line, site }) : `${exOnlyP(p) || (D.bldreg && D.bldreg.existing(p) && p.bldPolys && p.bldPolys.some(b => b.on)) ? '' : `${a.parking.stalls.map(r => R(r, `fill="none" stroke="${C.park}" stroke-width=".8" ${line}`)).join('')}
  ${fp.map(r => R(r, `fill="${C.fill}" stroke="${C.fill}" stroke-width=".5" ${line}`)).join('')}
  ${segs(top, `stroke="${C.top}" stroke-width="1" stroke-dasharray="4 3"`)}
  ${segs(fp, `stroke="${C.bld}" stroke-width="2.6" stroke-linecap="square"`)}
  ${fp.length ? tx(cx, cy + fs * 0.7, `<tspan font-weight="700">${a.floors.length}F</tspan>`, `fill="${C.bld}"`) + tx(cx, cy - fs * 0.7, `${a.ba}㎡`, `fill="${C.txt}" font-size="${fs * 0.85}"`) : ''}`}`}
  ${exOnlyP(p) || (D.bldreg && D.bldreg.existing(p) && p.bldPolys && p.bldPolys.some(b => b.on)) ? '' : a.parking.stalls.length ? tx(a.parking.stalls[0][0] + (a.parking.stalls[0][2] - a.parking.stalls[0][0]) / 2, a.parking.stalls[0][1] - fs * 0.8, `P ${a.parking.stalls.length}대`, `fill="${C.txt2}" font-size="${fs * 0.8}"`) : ''}
  <g transform="translate(${x1 - fs * 1.6} ${y0 + fs * 1.4})"><path d="M0 ${-fs} L${fs * 0.45} ${fs * 0.5} L0 ${fs * 0.2} L${-fs * 0.45} ${fs * 0.5} Z" fill="${C.txt}"/><text y="${fs * 1.6}" font-size="${fs * 0.8}" fill="${C.txt}" text-anchor="middle">N</text></g>
  <g transform="translate(${x0 + fs} ${y1 - fs * 1.2})"><line x1="0" y1="0" x2="${bar}" y2="0" stroke="${C.txt}" stroke-width="1.5" ${line}/><line x1="0" y1="${-fs * .3}" x2="0" y2="${fs * .3}" stroke="${C.txt}" ${line}/><line x1="${bar}" y1="${-fs * .3}" x2="${bar}" y2="${fs * .3}" stroke="${C.txt}" ${line}/><text x="${bar + fs * .4}" y="0" font-size="${fs * .75}" fill="${C.txt}" dominant-baseline="middle">${bar}m</text></g></svg>`;
}
function sunSvg(p, a) {
  // 정북 단면: 왼쪽 남 → 오른쪽 북. 대지는 실제 축척, 넓은 도로는 줄여 그리고 실제 폭을 적는다
  const s = a.env.s, apply = D.sunOn(p);
  // 대지 형상 칸이면 사선 여유가 가장 작은 세로 줄을 단면 위치로 잡는다 (칸마다 정북 경계가 다름)
  const top = a.floors.length ? a.floors[a.floors.length - 1] : null;
  let gov = null;
  if (top) top.rects.filter(r => r.length > 6).forEach(r => { const m = r[4] - r[3]; if (!gov || m < gov.m) gov = { m, r }; });
  const xc = gov ? (gov.r[0] + gov.r[2]) / 2 : null;
  const D0 = gov ? gov.r[6] : (+s.d || 0), N = gov ? (gov.r[5] ? Math.max(0, +p.roadN || 0) : 0) : Math.max(0, +p.roadN || 0);
  a = Object.assign({}, a, { floors: a.floors.map(f => Object.assign({}, f, { rects: xc == null ? f.rects : f.rects.filter(r => r[0] <= xc && r[2] >= xc) })).filter(f => f.rects.length) });
  const bh = +a.height || 0, H = Math.max(12, Math.ceil(bh + 4));
  const cut = N > 10, Nv = cut ? 7 : N, bound = D0 + N;
  const X = x => (x <= D0 ? x : D0 + (Math.min(x, bound) - D0) * (N ? Nv / N : 0));
  const W = D0 + Nv, x0 = -Math.max(3.5, W * 0.1), x1 = W + Math.max(2.5, W * 0.08), Hv = H + 1.5;
  const fs = Math.max((x1 - x0) / 46, Hv / 20), Y = z => H + 0.5 - z, line = 'vector-effect="non-scaling-stroke"';
  const T = (x, y, t, o = '') => `<text x="${x}" y="${y}"${/font-size=/.test(o) ? '' : ` font-size="${fs}"`} ${o}>${t}</text>`;
  // 사선: 높이 z 에서 경계(도로 반대편)까지 필요한 거리 → 허용선
  const prof = [];
  for (let z = 0; z <= H + 0.001; z += 0.25) {
    const x = bound - D.sunSetback(Math.min(z, H), p.sunRule);
    if (x >= -1) prof.push([X(Math.max(x, x0 + 0.2)), Y(z)]);
  }
  // 건물 북쪽 면에서의 허용 높이
  const lo = a.floors.length ? Math.min(...a.floors.flatMap(f => f.rects.map(r => r[1]))) : 0;
  const hi = a.floors.length ? Math.max(...a.floors.flatMap(f => f.rects.map(r => r[3]))) : 0;
  // 층마다 북쪽 끝(윗면 높이 기준)이 사선 안에 있는지
  const bad = apply ? a.floors.filter(f => D.sunSetback(f.z1, p.sunRule) > bound - Math.max(...f.rects.map(r => r[3])) + 0.05).map(f => f.f + 'F') : [];
  const ok = !bad.length;
  const floors = a.floors.map(f => {
    const l = Math.min(...f.rects.map(r => r[1])), h2 = Math.max(...f.rects.map(r => r[3])), fh = f.z1 - f.z0;
    return `<rect x="${l}" y="${Y(f.z1)}" width="${h2 - l}" height="${fh}" fill="rgba(133,206,209,.22)" stroke="#85ced1" ${line}/>` +
      `<text x="${(l + h2) / 2}" y="${Y((f.z0 + f.z1) / 2)}" font-size="${Math.min(fs, fh * 0.5)}" fill="#eef1f8" text-anchor="middle" dominant-baseline="central">${f.f}F</text>`;
  }).join('');
  const gy = Y(0);
  const road = N ? `<rect x="${D0}" y="${gy}" width="${Nv}" height="${fs * 0.6}" fill="#2f4370"/>${T(D0 + fs * .3, gy + fs * 1.9, `도로 ${N}m`, 'fill="#a9abc6"')}` +
    (cut ? `<path d="M${D0 + Nv / 2 - fs * .5} ${gy - fs * .9} l${fs * .4} ${fs * 1.8} M${D0 + Nv / 2} ${gy - fs * .9} l${fs * .4} ${fs * 1.8}" stroke="#a9abc6" stroke-width="1.5" fill="none" ${line}/>` : '') : '';
  const note = !apply ? '일조사선 적용 제외 지역' : ok ? `모든 층이 일조사선 안에 있음 (계획 높이 ${D.r1(bh)}m)` : `${bad.join('·')} 일조사선 초과 — 북쪽 후퇴 필요`;
  return `<svg viewBox="${x0} 0 ${x1 - x0} ${Hv + fs * 4}" role="img" aria-label="정북 일조 단면 (왼쪽 남, 오른쪽 북)">
  <line x1="${x0}" y1="${gy}" x2="${x1}" y2="${gy}" stroke="#3a4f7e" stroke-width="2" ${line}/>
  ${road}
  <line x1="0" y1="${Y(H)}" x2="0" y2="${gy}" stroke="#a9abc6" stroke-dasharray="3 4" ${line}/>
  <line x1="${D0}" y1="${Y(H)}" x2="${D0}" y2="${gy}" stroke="#a9abc6" stroke-dasharray="3 4" ${line}/>
  ${N ? T(D0 - fs * .3, gy + fs * 1.9, '대지경계', 'fill="#a9abc6" text-anchor="end"') : ''}
  ${N ? `<line x1="${X(bound)}" y1="${Y(H)}" x2="${X(bound)}" y2="${gy}" stroke="#e9568a" stroke-dasharray="5 4" ${line}/>${T(0, 0, '도로 반대편 경계', `fill="#e9568a" text-anchor="end" transform="translate(${X(bound) + fs * 1.1} ${Y(H) + fs * .3}) rotate(-90)"`)}` : `${T(0, 0, '정북 인접대지', `fill="#e9568a" text-anchor="end" transform="translate(${D0 + fs * 1.1} ${Y(H) + fs * .3}) rotate(-90)"`)}`}
  ${apply ? `<polyline points="${prof.map(v => v.map(n => D.r1(n * 10) / 10).join(',')).join(' ')}" fill="none" stroke="#f2c46b" stroke-width="2" ${line}/><line x1="${x1 - fs * 8.4}" y1="${gy + fs * 1.55}" x2="${x1 - fs * 6.9}" y2="${gy + fs * 1.55}" stroke="#f2c46b" stroke-width="2" ${line}/>${T(x1 - fs * 2.4, gy + fs * 1.9, '일조사선', 'fill="#f2c46b" text-anchor="end"')}` : ''}
  ${floors}
  ${bh ? `<line x1="${lo - fs * .5}" y1="${Y(bh)}" x2="${lo - fs * .5}" y2="${gy}" stroke="#85ced1" ${line}/>${T(lo - fs * .8, Y(bh / 2), `${D.r1(bh)}m`, 'fill="#85ced1" text-anchor="end" dominant-baseline="central"')}` : ''}
  ${T(x0 + fs * .4, gy + fs * 1.9, '남', 'fill="#a9abc6"')}${T(x1 - fs * .3, gy + fs * 1.9, '북', 'fill="#a9abc6" text-anchor="end"')}
  ${T(x0 + fs * .4, gy + fs * 3.4, note, `fill="${ok ? '#85ced1' : '#f2c46b'}"`)}</svg>`;
}
function massSvg(alts, p) {
  // 등각투상
  const c = Math.cos(Math.PI / 6), s2 = .5;
  const iso = (x, y, z) => [(x - y) * c, -(x + y) * s2 - z];
  const S = alts[0].env.s, gap = Math.max(S.w, S.d) * 1.35;
  let body = '', all = [];
  const poly = (pts, op) => { all.push(...pts); body += `<polygon points="${pts.map(q => q.join(',')).join(' ')}" fill="#85ced1" fill-opacity="${op}" stroke="#85ced1" vector-effect="non-scaling-stroke"/>`; };
  alts.forEach((a, i) => {
    const ox = i * gap * .75, oy = -i * gap * .75;
    const P = (x, y, z) => iso(x + ox, y + oy, z);
    if (!a.apt) poly([P(0, 0, 0), P(S.w, 0, 0), P(S.w, S.d, 0), P(0, S.d, 0)], .07);
    if (a.apt) {
      // 대지 형상 + 동마다 한 덩어리 (먼 것부터)
      poly(D.sitePolygon(p, S).map(q => P(q[0], q[1], 0)), .1);
      const zp = a.podium && a.floors[1] ? a.floors[1].z1 : 0;
      const ms = (a.podium || []).map(q => [q, 0, zp]).concat(a.blds.map(b => [b.poly, zp, b.H]));
      ms.sort((m, n) => n[0].reduce((t, q) => t + q[0] + q[1], 0) - m[0].reduce((t, q) => t + q[0] + q[1], 0)).forEach(([Q, z0, z1]) => {
        const n = Q.length, ccw = Q.reduce((t, q, k) => t + q[0] * Q[(k + 1) % n][1] - Q[(k + 1) % n][0] * q[1], 0) > 0;
        Q.forEach((q, k) => { const r = Q[(k + 1) % n], nx = ccw ? r[1] - q[1] : q[1] - r[1], ny = ccw ? q[0] - r[0] : r[0] - q[0]; if (nx + ny < 0) poly([P(q[0], q[1], z0), P(r[0], r[1], z0), P(r[0], r[1], z1), P(q[0], q[1], z1)], Math.abs(nx) > Math.abs(ny) ? .22 : .35); });
        poly(Q.map(q => P(q[0], q[1], z1)), .55);
      });
    } else
    a.floors.forEach(f => [...f.rects].sort((m, n) => (n[0] + n[1]) - (m[0] + m[1])).forEach(r => {
      const [x0, y0, x1, y1] = r;
      poly([P(x0, y0, f.z0), P(x1, y0, f.z0), P(x1, y0, f.z1), P(x0, y0, f.z1)], .35);
      poly([P(x0, y0, f.z0), P(x0, y1, f.z0), P(x0, y1, f.z1), P(x0, y0, f.z1)], .22);
      poly([P(x0, y0, f.z1), P(x1, y0, f.z1), P(x1, y1, f.z1), P(x0, y1, f.z1)], .55);
    }));
    const t = P(0, 0, 0); all.push([t[0], t[1] + 4]);
    body += `<text x="${t[0]}" y="${t[1] + 3}" font-size="2.4" fill="#eef1f8" text-anchor="middle" font-weight="700">${'ABC'[i]}안</text>`;
  });
  const xs = all.map(q => q[0]), ys = all.map(q => q[1]);
  const x0 = Math.min(...xs) - 2, y0 = Math.min(...ys) - 2;
  return `<svg viewBox="${x0} ${y0} ${Math.max(...xs) - x0 + 2} ${Math.max(...ys) - y0 + 2}" role="img" aria-label="대안 3안 매스">${body}</svg>`;
}

/* ---------- 단계별 화면 ---------- */
const lawTable = c => tbl(['구분', '조항', '항목', '기준 · 계획', '판정'], c.law.map(r => [h(r[0]), h(r[1]), `<b>${h(r[2])}</b>`, h(r[3]), chip(r[4])]));
const counts = c => ['ok', 'chk', 'no'].map(k => { const n = c.law.filter(r => r[4] === k).length; return n ? chip(k, D.JUDGE[k] + ' ' + n) : ''; }).join('');
const floorTable = c => tbl(['층', '용도', '바닥면적(㎡)', '높이(m)'], [...c.alt.floors].reverse().map(f => [`<b>${f.f}F</b>`, h(f.use), num(f.area, 1), num(f.z1, 1)]).concat([['<b>합계</b>', '', `<b>${num(c.alt.gfa, 1)}</b>`, '']]), [2, 3]);
const scaleKpis = (p, c) => { const a = c.alt; return `<div class="grid g4" style="margin-bottom:14px">${kpi('대지면적', num(p.area, 1), '㎡', num(p.area / D.PY, 1) + '평')}${kpi('건축면적', num(a.ba, 1), '㎡')}${kpi('건폐율', a.bcr, '% / ' + a.maxBcr, '', a.bcr / a.maxBcr * 100)}${kpi('용적률', a.far, '% / ' + a.maxFar, '', a.far / a.maxFar * 100)}</div>`; };
const altCompare = c => tbl(['대안', '건폐율', '용적률', '연면적(㎡)', '층수', '주차(가능/필요)', '공사비(만원)'], c.alts.map(a => [`<b>${a.name}</b>`, a.bcr + '%', a.far + '%', num(a.gfa, 1), a.floors.length + '층', `${a.parking.cap} / ${a.parking.need}`, num(D.costs(current(), a, db.settings).items[0][2])]), [1, 2, 3, 4, 5, 6]);
const costTable = c => tbl(['항목', '산정 기준', '금액(만원)'], c.cost.items.map(r => [`<b>${r[0]}</b>`, h(r[1]), num(r[2])]).concat([['<b>합계</b>', '', `<b>${num(c.cost.total)}</b>`]]), [2]);
const gantt = c => `<div class="gantt">${c.sch.rows.map(r => `<div class="r"><span>${r.label}<br><small>${r.from}~${r.to}</small></span><div class="t"><i class="${r.key === 'build' ? 'p' : ''}" style="left:${r.start / c.sch.total * 100}%;width:${r.len / c.sch.total * 100}%"></i></div></div>`).join('')}</div>`;
const siteInfo = p => tbl(['항목', '내용'], [['소재지', h(p.addr) || '—'], ['지목', h(p.jimok)], ['대지면적', `${num(p.area, 1)}㎡ (${num(p.area / D.PY, 1)}평)`], ['용도지역', h(p.zone)], ['지구·구역', h(p.district) || '확인 필요'], ['접도', [['남', p.roadS], ['북', p.roadN], ['동', p.roadE], ['서', p.roadW]].filter(r => +r[1]).map(r => `${r[0]}측 ${r[1]}m`).join(', ') || '없음'], ['개별공시지가', p.jiga ? num(p.jiga) + '원/㎡' : '—']]);

const estCard = (p, c) => {
  const e = D.estimate(p, c.cost.items[1][2]), v = p.est || {};
  return `<div class="card noprint" style="margin-top:14px"><div class="ttl"><h3>설계 견적서</h3><div class="row"><button class="btn" data-x="estx">엑셀</button><button class="btn g" data-x="esth">한글(.hwpx)</button></div></div>
  <div class="two"><label class="f">용역명<input class="fi" data-e="title" value="${h(v.title || '')}" placeholder="${h(e.title)}"></label><label class="f">건축주(귀하)<input class="fi" data-e="client" value="${h(v.client || '')}"></label></div>
  <div class="two">${e.items.map((it, i) => `<label class="f">${it[1]} (원)<input class="fi" type="number" inputmode="numeric" min="0" data-a="${i}" value="${h((v.amounts || [])[i])}" placeholder="${num(it[2])}"></label>`).join('')}</div>
  <p style="margin:14px 0 0">공급가액 ${num(e.supply)}원 + 부가세 ${num(e.vat)}원 → 견적금액 <b>₩${num(e.quote)}</b> <small style="color:var(--sub)">(10만원 미만 절사)</small></p></div>`;
};

const bdOf = (p, c) => D.company.breakdown(p.bdTotal > 0 ? +p.bdTotal : c.cost.items[0][2] * 10, p.bdRatios);
const bdCard = (p, c) => {
  const b = bdOf(p, c);
  return `<div class="card noprint" style="margin-top:14px"><div class="ttl"><h3>공종별 공사비</h3><button class="btn" data-x="bdx">엑셀(수식 포함)</button></div>
  <label class="f" style="max-width:320px">총 공사 금액 (천원, 부가세 포함)<input class="fi" type="number" min="0" inputmode="numeric" data-p="bdTotal" value="${p.bdTotal || ''}" placeholder="${b.total}"></label>
  <p class="sample" style="margin:8px 0">비워 두면 개략공사비를 씁니다. 구성비를 고치면 총액에 맞춰 다시 나눕니다.</p>
  ${tbl(['공종', '구성비(%)', '직접공사비(천원)', '㎡당(천원)'], b.items.map((x, i) => [`<b>${x.name}</b>`, `<input class="fi ratio" type="number" step="0.01" min="0" data-r="${i}" aria-label="${x.name} 구성비" value="${x.ratio}">`, num(x.amount), c.alt.gfa ? num(x.amount / c.alt.gfa, 1) : '-']).concat([['직접공사비 소계', num(b.ratioSum, 2), num(b.direct), ''], ['제경비 (30%)', '', num(b.over), ''], ['부가가치세', '', num(b.vat), ''], ['<b>총 공사 금액</b>', '', `<b>${num(b.total)}</b>`, c.alt.gfa ? num(b.total / c.alt.gfa, 1) : '-']]), [2, 3])}</div>`;
};

const PLAN_FIELDS = [['bcr', '건폐율 상한(%)'], ['far', '용적률 상한(%)'], ['height', '최고높이(m)'], ['floors', '최고층수'], ['front', '건축한계선·후퇴(m)'], ['side', '인접대지 이격(m)'], ['allow', '허용·권장 용도'], ['ban', '불허 용도'], ['memo', '주차·색채·형태 등 기타 지침'], ['source', '근거 (고시번호·결정도서명·열람일)']];
const planCard = p => {
  const pl = p.plan || {};
  return `<div class="card" style="margin-top:14px"><div class="ttl"><h3>지구단위계획 · 도시계획 지침</h3><div class="row"><a class="btn g" target="_blank" rel="noopener" href="${eumUrl(p)}">토지이음에서 결정도서 열람</a>${D.rst('plan,district', '지구단위계획 값')}</div></div>
  <p class="sample" style="margin:0 0 6px">지침은 구역마다 다른 PDF 고시 문서라 자동 판독하지 않습니다. 확인한 값을 넣으면 규모검토·법규표·보고서에 반영됩니다.</p>
  ${inp(p, 'district', '구역명 (지구단위계획구역 등)')}<div class="two">${PLAN_FIELDS.map(([k, l]) => `<label class="f">${l}<input class="fi" data-pl="${k}" value="${h(pl[k])}"></label>`).join('')}</div></div>`;
};
function coverage(p, c) {
  const pl = p.plan || {}, L = p.layers;
  const lay = L ? Object.entries(L.result) : [];
  const hit = lay.filter(([, v]) => v.status === 'hit'), fail = lay.filter(([, v]) => v.status === 'fail');
  const nameOf = id => (D.rules.LAYERS.find(x => x[0] === id) || [id, id])[1];
  const items = [
    ['법령·조례 원문', '조례 3 · 법령 14, 별표 포함 (법령 메뉴에서 열람)', 'ok'],
    ['부산 조례 수치', '건폐율·용적률·일조·조경·공지·주차 원문 대조', 'ok'],
    ['지적 경계', p.polygon ? '브이월드 조회값' : '미조회 — 입력한 가로·세로로 계산', p.polygon ? 'ok' : 'chk'],
    ['용도지역·지구·구역', L ? `${lay.length}개 레이어 조회 (${L.date}) · 해당 ${hit.length} · 실패 ${fail.length}` : '미조회 — 설정에 브이월드 키를 넣고 대지정보에서 조회', L && !fail.length ? 'ok' : 'no'],
    ['지구단위계획 지침', pl.source ? pl.source : p.district ? '구역은 있으나 지침 미입력' : '해당 여부 미확인', pl.source ? 'ok' : 'no'],
    ['토지이용계획확인서', p.eumChecked ? '열람 확인함' : '토지이음 열람 후 체크', p.eumChecked ? 'ok' : 'no'],
    ['가로구역 높이·심의 고시', '자동 조회 대상 아님 — 구청 확인', 'chk'],
    ['건축물대장·현장 고저차', '자동 조회 대상 아님', 'chk']
  ];
  const open = items.filter(x => x[2] !== 'ok').length;
  return `<div class="note ${open ? 'w' : ''}" style="margin-bottom:14px">${open ? `<b>미확인 ${open}건</b> — 아래가 모두 확인되기 전에는 검토가 끝난 것이 아닙니다.` : '자료 조회 항목을 모두 확인했습니다.'}</div>
  <div class="card"><div class="ttl"><h3>자료 조회 현황</h3><button class="btn g" data-act="lookup">브이월드 조회</button></div>
  ${tbl(['자료', '상태', '확인'], items.map(x => [`<b>${x[0]}</b>`, h(x[1]), chip(x[2], x[2] === 'ok' ? '확인' : x[2] === 'no' ? '미확인' : '직접 확인')]))}
  <label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" data-chk="eumChecked" ${p.eumChecked ? 'checked' : ''}> 토지이용계획확인서를 열람해 위 내용과 대조했습니다</label>
  ${L ? `<h4 style="margin:14px 0 6px">조회된 지역·지구 (${hit.length})</h4>${hit.length ? tbl(['구분', '내용'], hit.map(([id, v]) => [h(nameOf(id)), h(v.names.join(', ') || '해당')])) : '<p>조회된 항목이 없습니다.</p>'}
  ${fail.length ? `<p style="color:var(--warn)">조회 실패: ${fail.map(([id]) => h(nameOf(id))).join(', ')}</p>` : ''}
  <details><summary>해당 없음 ${lay.length - hit.length - fail.length}개 레이어</summary><p style="color:var(--sub);font-size:13px">${lay.filter(([, v]) => v.status === 'none').map(([id]) => h(nameOf(id))).join(' · ')}</p></details>` : ''}</div>`;
}
let lawLoading = null;
function loadLaw() {
  if (window.DLS_LAW) return Promise.resolve(window.DLS_LAW);
  return lawLoading || (lawLoading = new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'js/lawdata.js';
    s.onload = () => ok(window.DLS_LAW); s.onerror = () => { lawLoading = null; no(new Error('법령 원문 파일을 읽지 못했습니다')); };
    document.head.appendChild(s);
  }));
}
const zoneByl = zone => zone.replace(/지역$/, '');
async function zoneRender() {
  const box = $('#zonebox'), p = current();
  if (!box || !p) return;
  try {
    const L = await loadLaw();
    const find = n => L.docs.find(d => d.name === n);
    const pick = d => (d.tables || []).filter(t => t.title.replace(/\s/g, '').includes(zoneByl(p.zone) + '지역') && /건축할수/.test(t.title.replace(/\s/g, '')));
    const list = [...pick(find('부산광역시도시계획조례')), ...pick(find('국토의계획및이용에관한법률시행령'))];
    if (box.isConnected) box.innerHTML = `<h3 style="font-size:17px;margin-bottom:8px">${h(p.zone)} 허용·불허 건축물 원문</h3>${list.map(t => `<details><summary>${h(t.title)}</summary><pre class="law">${h(t.text)}</pre></details>`).join('') || '<p>별표를 찾지 못했습니다. 법령 메뉴에서 확인해 주세요.</p>'}`;
  } catch (e) { if (box.isConnected) box.innerHTML = `<p>${h(e.message)}</p>`; }
}
let libDoc = '', libQ = '';
async function libRender() {
  const box = $('#libbox');
  if (!box) return;
  try {
    const L = await loadLaw();
    const d = L.docs.find(x => x.name === libDoc) || L.docs[0];
    libDoc = d.name;
    const arts = d.text.split(/\n(?= ?제\d+조(?:의\d+)?\()/);
    const q = libQ.trim();
    let body;
    if (q) {
      const found = [];
      L.docs.forEach(doc => {
        doc.text.split(/\n(?= ?제\d+조(?:의\d+)?\()/).forEach(t => { if (t.includes(q)) found.push([doc.name, t.trim().split('\n')[0].slice(0, 60), t]); });
        (doc.tables || []).forEach(t => { if (t.text.includes(q)) found.push([doc.name, t.title, t.text]); });
      });
      body = `<p class="sample" style="margin:0 0 8px">전체 문서에서 ${found.length}건${found.length > 60 ? ' (앞 60건 표시, 검색어를 좁혀 주세요)' : ''}</p>${found.slice(0, 60).map(x => `<details><summary><b>${h(x[0])}</b> ${h(x[1])}</summary><pre class="law">${h(x[2])}</pre></details>`).join('')}`;
    } else body = `<p class="sample" style="margin:0 0 8px">${h(d.version)} ${d.note ? ' · ' + h(d.note) : ''} · <a style="color:var(--acc)" target="_blank" rel="noopener" href="${h(d.url)}">국가법령정보센터 원문</a></p>
      ${(d.tables || []).map(t => `<details><summary>${h(t.title)}</summary><pre class="law">${h(t.text || '표를 글자로 읽지 못했습니다. 원문 파일을 확인해 주세요.')}</pre><a style="color:var(--acc)" target="_blank" rel="noopener" href="${h(t.url)}">별표 파일</a></details>`).join('')}
      <details><summary>조문 전체 (${arts.length})</summary><pre class="law">${h(d.text)}</pre></details>`;
    box.innerHTML = `<p style="margin:0 0 8px">수집일 ${h(L.fetched)} · 문서 ${L.docs.length}건${L.failed.length ? ` · <span style="color:var(--warn)">수집 실패 ${h(L.failed.join(', '))}</span>` : ''}</p>
      <div class="two"><label class="f">문서<select class="fi" id="libdoc">${L.docs.map(x => `<option ${x.name === d.name ? 'selected' : ''}>${h(x.name)}</option>`).join('')}</select></label>
      <label class="f">전체 검색 (입력 후 Enter)<input class="fi" id="libq" value="${h(libQ)}" placeholder="예: 일조, 다가구, 주차"></label></div><div style="margin-top:12px">${body}</div>`;
  } catch (e) { box.innerHTML = `<p>${h(e.message)}</p>`; }
}

const S = {
  site: (p, c) => `<div class="grid g2"><div class="card"><div class="ttl"><h3>대지 · 도로</h3><div class="row"><button class="btn g" data-act="lookup">브이월드 조회</button><a class="btn g" target="_blank" rel="noopener" href="${eumUrl(p)}">토지이음 열기</a></div></div><div class="fig">${planSvg(p, c.alt, '대지')}</div>
   <p class="sample" style="margin:10px 0 0">${p.polygon && p.fit && D.bldreg && D.bldreg.existing(p) && (p.bldPolys || []).some(b => b.on) ? `일점쇄선은 지적 경계, 굵은 선은 기존 건물(국토부 건물도형)입니다. 빗금은 대지 안의 현황 공지이고 숫자는 건물 벽에서 경계까지 거리입니다. 건물 위치는 항공사진과 맞춰 확인했으며 건폐율·용적률은 건축물대장 면적 기준입니다.${p.roadSrc === 'vworld' ? ' 도로 폭은 주변 지적도(지목 도로)에서 쟀습니다.' : ''}` : p.polygon ? (p.fit ? `지적 경계를 실측 그대로 표시합니다. 점선은 경계 안에 들어가는 가장 큰 사각형(${p.fit.w}×${p.fit.d}m)이고 건물은 그 안에 배치합니다. 건폐율·용적률은 대장 면적 기준입니다.${p.roadSrc === 'vworld' ? ' 도로는 주변 지적도(지목 도로)에서 폭을 재서 넣었습니다.' : ''}` : '브이월드 지적 경계를 면적에 맞춰 표시합니다. 규모 계산은 외접 사각형 기준입니다.') : '가로·세로로 만든 사각형 대지입니다.'}</p></div>
   <div class="card"><div class="ttl"><h3>대지 조건</h3><span class="chip">입력하면 바로 반영</span></div>
   ${inp(p, 'name', '프로젝트명')}<div class="f"><span>검토 유형</span><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${PTYPES.map(([k, l]) => `<button class="chip${(p.ptype || 'gen') === k ? ' on' : ''}" data-ptype="${k}">${l}</button>`).join('')}</div></div>${D.bldreg ? D.bldreg.kindFields(p) : ''}${inp(p, 'addr', '지번 주소')}${D.parcels ? D.parcels.fields(p) : ''}
   <div class="two">${inp(p, 'area', '대지면적(㎡)', 'number')}${inp(p, 'jimok', '지목')}</div>
   ${sel(p, 'zone', '용도지역', Object.keys(D.ZONES))}${inp(p, 'district', '지구·구역 (지구단위계획 등)')}
   <div class="two">${inp(p, 'width', '대지 가로(동서, m)', 'number')}${inp(p, 'depth', '대지 세로(남북, m)', 'number')}</div>
   <div class="two">${inp(p, 'roadS', '남측 도로폭(m)', 'number')}${inp(p, 'roadN', '북측 도로폭(m)', 'number')}</div>
   <div class="two">${inp(p, 'roadE', '동측 도로폭(m)', 'number')}${inp(p, 'roadW', '서측 도로폭(m)', 'number')}</div></div></div>`,
  law: (p, c) => `${coverage(p, c)}${planCard(p)}
   <div class="card" style="margin-top:14px"><div class="ttl"><h3>법규검토표 (${c.alt.name})</h3><div class="row">${counts(c)}</div></div><p class="sample" style="margin:0 0 8px">건폐율·용적률: ${D.ZONE_SRC}. 해석이 필요한 항목은 확인 필요로 남깁니다. 최종 판단은 건축사 검토.</p>${lawTable(c)}</div>
   <div class="card" style="margin-top:14px" id="zonebox"><h3 style="font-size:17px">${h(p.zone)} 허용 건축물 원문 불러오는 중…</h3></div>`,
  scale: (p, c) => `<div class="card" style="margin-bottom:14px"><div class="ttl"><h3>규모 조건</h3>${D.rst('use1,use2,useTop,floorsAuto,maxFloors,floorH,front,side,units,unitArea,floorUse', '규모 조건')}</div><div class="grid g4">${sel(p, 'use1', '1층 용도', Object.keys(D.USES))}${sel(p, 'use2', '기준층 용도', Object.keys(D.USES))}${sel(p, 'useTop', '최상층 용도', Object.keys(D.USES))}<label class="f">층수<select class="fi" data-p="floorsAuto"><option value="true" ${p.floorsAuto !== false ? 'selected' : ''}>자동 (용적률 최대)</option><option value="false" ${p.floorsAuto === false ? 'selected' : ''}>직접 지정</option></select></label>${p.floorsAuto === false ? inp(p, 'maxFloors', '최대 층수', 'number') : ''}${inp(p, 'floorH', '층고(m)', 'number')}${inp(p, 'front', '건축선 후퇴(m)', 'number')}${inp(p, 'side', '인접대지 이격(m)', 'number')}${inp(p, 'units', '다가구 세대수', 'number')}${inp(p, 'unitArea', '세대당 전용(㎡)', 'number')}</div></div>
   ${scaleKpis(p, c)}<div class="card"><div class="ttl"><h3>층별 면적 · ${c.alt.name}</h3><span class="chip">연면적 ${num(c.alt.gfa, 1)}㎡ · 지상 ${c.alt.floors.length}층</span></div>${c.alt.floors.length ? floorTable(c) : '<p>이 조건으로는 층이 나오지 않습니다. 대지 크기와 이격거리를 확인해 주세요.</p>'}</div>`,
  sun: (p, c) => `<div class="grid g2"><div class="card"><div class="ttl"><h3>정북방향 일조사선 단면</h3><div class="row">${D.sunApplies(p.zone) ? chip('ok', '사선 반영') : chip('', '적용 제외')}${D.rst('sunRule,sunSkip', '일조 기준')}</div></div><div class="fig" style="min-height:320px">${sunSvg(p, c.alt)}</div></div>
   <div class="card"><h3 style="font-size:17px;margin-bottom:10px">스케치업으로 보내기</h3><p style="color:var(--sub);margin:0 0 14px">대지·사선 범위·선택안 볼륨을 스케치업 파일로 받습니다. 스케치업에 DLS 확장이 설치돼 있으면 내려받는 즉시 .skp로 바뀝니다.</p>
   <div class="row"><button class="btn" data-x="rbsun">스케치업 파일 (.skp)</button><button class="btn g" data-act="print">단면 포함 PDF</button></div>
   <div style="margin-top:16px"><label class="f">일조 기준<select class="fi" data-p="sunRule"><option value="busan" ${p.sunRule !== 'relaxed' ? 'selected' : ''}>부산 건축조례 현행 (10m 초과 1/2)</option><option value="relaxed" ${p.sunRule === 'relaxed' ? 'selected' : ''}>법 개정 완화 (10~17m 5m) — 조례 개정 확인 후</option></select></label>
   <label class="f">정북 인접대지<select class="fi" data-p="sunSkip"><option value="">일조 적용</option><option value="1" ${p.sunSkip ? 'selected' : ''}>예외 (비주거 용도지역 인접 등) — 근거 확인</option></select></label>
   <div style="margin-top:12px">${tbl(['높이', '정북 이격'], [['10m 이하', '1.5m 이상'], ...(p.sunRule === 'relaxed' ? [['10m 초과 17m 이하', '5m 이상'], ['17m 초과', '해당 높이의 1/2 이상']] : [['10m 초과', '해당 높이의 1/2 이상']]), ['계획 최고 높이', `${c.alt.height}m (${c.alt.floors.length}층)`]])}</div></div></div>`,
  plan: (p, c) => `<div class="grid g3">${c.alts.map((a, i) => `<button class="card alt ${i === (p.alt || 0) ? 'on' : ''}" data-alt="${i}" aria-pressed="${i === (p.alt || 0)}"><div class="ttl"><h3>${a.name}</h3><span class="chip">건폐 ${a.bcr}%</span></div><div class="fig">${planSvg(p, a)}</div><p style="color:var(--sub);font-size:13.5px;margin:10px 0 0">${a.desc}</p></button>`).join('')}</div>
   <p class="sample" style="margin:12px 0">카드를 누르면 그 안이 법규·규모·사업비·보고서에 반영됩니다. 주차 대수는 개략 배치라 동선 검토가 필요합니다.</p>
   <div class="card">${altCompare(c)}</div>
   ${c.alt && c.alt.apt ? aptDetail(p, c.alt) : ''}
   <div class="row" style="margin-top:14px"><button class="btn" data-x="dxf">지스타캐드 배치도 (DXF)</button><button class="btn g" data-x="xlsx">비교표 엑셀</button></div>`,
  sketch: (p, c) => `<div class="grid g2"><div class="card"><div class="ttl"><h3>SITE 모델링</h3></div>${[['대지·도로', '대지 경계와 접도 도로를 면으로 생성', 'ok', '포함'], ['지적 경계', p.polygon ? '브이월드 지적 형상 반영' : '브이월드 조회 전에는 사각형 대지', p.polygon ? 'ok' : 'chk', p.polygon ? '포함' : '조회 필요'], ['지형(고저차)', '아래 주변 대지 모델에서 등고선 간격·계단식/면 선택', 'ok', '자동'], ['주변 건물', '아래 주변 대지 모델 (지상층수 × 3.3m)', 'ok', '자동']].map(r => `<div class="pj" style="cursor:default"><b>${r[0]}</b><span class="chip ${r[2]}">${r[3]}</span><small>${r[1]}</small></div>`).join('')}</div>
   <div class="card"><div class="ttl"><h3>Mass 대안</h3><span class="chip">일조사선 · 배치 · 규모 반영</span></div><div class="fig" style="min-height:260px">${massSvg(c.alts, p)}</div><div class="row" style="margin-top:14px"><button class="btn" data-x="rb">SITE + Mass 3안 (.skp)</button></div></div></div>${D.site3d ? D.site3d.card(p) : ''}`,
  check: (p, c) => `<div class="card" id="kbbox" style="margin-bottom:14px"><h3 style="font-size:17px">한국건축규정 체크리스트 불러오는 중…</h3></div><div class="card"><div class="ttl"><h3>법규검토서 (회사 양식)</h3><div class="row"><button class="btn" data-x="rvx">엑셀</button><button class="btn g" data-x="rvh">한글(.hwpx)</button></div></div><p style="color:var(--sub);margin:-4px 0 12px;font-size:13.5px">적용사항은 계획에 맞춰 자동으로 채워집니다. 칸을 고치면 고친 내용이 출력됩니다. 조항·기준은 접수 전에 현행 법령과 대조해 주세요.</p>
   ${D.company.review(p, c.alt).map(([title, items]) => `<h4 style="margin:18px 0 6px">${title}</h4><table class="stack rv"><thead><tr>${D.company.HEAD.map(t => `<th>${t}</th>`).join('')}</tr></thead><tbody>${items.map(it => `<tr><td data-l="항목"><b>${h(it.item)}</b></td><td data-l="법규">${h(it.law)}</td><td data-l="내용">${h(it.text)}</td><td data-l="적용"><textarea class="fi" rows="2" data-rv="${it.key}" aria-label="${h(it.item)} 적용사항" placeholder="${h(it.auto)}">${h(it.value)}</textarea></td></tr>`).join('')}</tbody></table>`).join('')}</div>`,
  cost: (p, c) => `<div class="grid g2"><div class="card"><div class="ttl"><h3>전체 사업비</h3><span class="chip chk">토지비 제외 · 단가는 설정에서</span></div>${costTable(c)}</div>
   <div class="card"><div class="ttl"><h3>전체 일정</h3><span class="chip">약 ${c.sch.total}개월</span></div>${gantt(c)}
   <label class="f">착수 월<input class="fi" type="month" data-p="start" value="${h(p.start)}"></label>
   <div class="grid g3">${c.sch.rows.map(({ key: k, label: l, len }) => `<label class="f">${l}(개월)<input class="fi" type="number" step="0.5" min="0" data-m="${k}" value="${(p.months || {})[k] || ''}" placeholder="자동 ${len}"></label>`).join('')}</div></div></div>${bdCard(p, c)}${estCard(p, c)}`,
  report: (p, c) => `<div class="card noprint" style="margin-bottom:14px"><div class="ttl" style="margin:0"><h3>건축주 미팅용 보고서</h3><div class="row"><button class="btn ${repEditing ? '' : 'g'}" data-act="repedit">${repEditing ? '편집 마침' : '글 고치기'}</button>${p.repEdit ? '<button class="btn g" data-act="represet">자동 내용으로 되돌리기</button>' : ''}<button class="btn" data-act="print">PDF (인쇄)</button><button class="btn g" data-x="hwpx">한글(.hwpx)</button><button class="btn g" data-x="xlsx">엑셀</button></div></div>
   ${repEditing ? '<p class="note" style="margin:10px 0 0">보고서의 글자를 눌러 바로 고치세요. 고친 내용은 이 프로젝트에 저장되고, 인쇄(PDF)에 그대로 나옵니다.</p>' : p.repEdit ? `<p class="note w" style="margin:10px 0 0">고친 보고서(${h(p.repEdit.at.slice(0, 16).replace('T', ' '))})를 보여주고 있습니다. 검토 내용을 바꿨다면 "자동 내용으로 되돌리기" 후 다시 고치세요.</p>` : ''}</div>
   <div class="report${repEditing ? ' editing' : ''}" ${repEditing ? 'contenteditable="true" spellcheck="false"' : ''}>${p.repEdit ? p.repEdit.html : reportPages(p, c)}</div>`
};
// 건축주 보고서: 흰 종이(A4 가로), 결론 먼저, 표·도면 위주
let repEditing = false;
// 주간·야간(시스템 설정)이 바뀌면 그림 색도 다시
if (window.matchMedia) { const mq = matchMedia('(prefers-color-scheme: dark)'); (mq.addEventListener ? mq.addEventListener('change', () => route()) : mq.addListener(() => route())); }
// 편집 중 입력은 바로 저장
document.addEventListener('input', e => {
  const box = e.target.closest && e.target.closest('.report.editing'); if (!box) return;
  const p = current(); if (!p) return;
  clearTimeout(box._t); box._t = setTimeout(() => { p.repEdit = { html: box.innerHTML, at: new Date().toISOString() }; save(); }, 400);
});
function reportFindings(p, c) {
  if (exOnlyP(p) && D.change && p.bld && p.bld.title.length) {   // 대수선·용도변경: 최대 규모·대안 대신 변경 검토 결론
    const F = [], a = c.alt, t = p.bld.title[0], R = D.change.rows(p, D), V = D.change.verdict(p, R, a), pc = a.parkChg;
    V.forEach(v => F.push(`<b>${h(v[1])}</b> — ${h(v[2])}`));
    const ch = R.filter(r => r.to);
    F.push(`<b>층별 변경</b> — ${ch.length ? ch.map(r => `${h(r.f.name)} ${h(r.f.use)} → ${h(r.to.name)} (${num(r.f.area, 1)}㎡, ${h(r.pr.t.split(' (')[0])})`).join(' · ') : '변경할 층의 용도를 아직 고르지 않았습니다'}`);
    F.push(`<b>주차</b> — 현재 ${t.park != null ? t.park + '대' : '-'} · 법정 변경 전 ${pc ? pc.before : a.parking.need}대${pc ? ` → 변경 후 ${pc.after}대: ${pc.exempt ? `추가 확보 면제 (사용승인 ${pc.yrs}년 경과·연면적 1천㎡ 미만, 주차장법 시행령 제6조④1호)` : pc.add ? pc.add + '대 추가 확보 필요' : '추가 없음'}` : ''}`);
    F.push(`<b>기존 건축물</b> — ${h(t.use)} 지하${t.down}/지상${t.up}층 · 연면적 ${num(t.tot, 1)}㎡ · 건축면적 ${num(t.arch, 1)}㎡ · 사용승인 ${h(t.apr || '-')} · ${h(t.str || '')}`);
    const ck = p.exChk || {}, left = D.change.CHECKS.filter(x => !ck[x[0]]);
    if (left.length) F.push(`<b>사전 확인 남음</b> — ${left.slice(0, 5).map(x => h(x[1].split(' (')[0])).join(', ')}${left.length > 5 ? ` 외 ${left.length - 5}건` : ''}`);
    F.push(`<b>공사비·기간</b> — 개략 ${num(c.cost.total)}만원 (실내공사 ${num((c.cost.items[0] || [])[2] || 0)} · 대수선 보강 ${num((c.cost.items[1] || [])[2] || 0)}), 조사~사용승인 약 ${c.sch.total}개월`);
    return F;
  }
  const a = c.alt, A = c.alts, F = [];
  const best = A.reduce((m, x) => (x.gfa > m.gfa ? x : m), A[0]);
  const fit = A.filter(x => x.parking.cap >= x.parking.need).reduce((m, x) => (!m || x.gfa > m.gfa ? x : m), null);
  F.push(`<b>최대 규모</b> — ${h(best.name)}: 지상 ${best.floors.length}층 · 연면적 ${num(best.gfa, 1)}㎡(${num(best.gfa / D.PY, 1)}평) · 건폐율 ${best.bcr}%/${best.maxBcr}% · 용적률 ${best.far}%/${best.maxFar}%`);
  if (best.far < best.maxFar - 5) F.push(`<b>용적률이 남는 이유</b> — ${D.sunOn(p) ? '정북 일조사선과 ' : ''}대지 형상·이격거리로 상층 면적이 줄어 법정 용적률(${best.maxFar}%)을 다 쓰지 못합니다`);
  F.push(`<b>주차</b> — 최대안은 법정 ${best.parking.need}대 / 배치 가능 ${best.parking.cap}대${best.parking.cap < best.parking.need ? ' → 기계식·지하주차 또는 규모 축소 필요' : ''}${fit && fit !== best ? `. 주차를 대지 안에서 맞추면 ${h(fit.name)} 연면적 ${num(fit.gfa, 1)}㎡` : ''}`);
  if (D.kbclaw) {
    const hit = D.kbclaw.review(p, a).slice(0, 1)[0].rows.filter(r => r.st === 'y' && !['2-1', '2-2', '7-5', '7-6', '7-7'].includes(r.no));
    if (hit.length) F.push(`<b>입지 규제</b> — ${hit.map(r => `${h(r.name)}(${h(r.why.replace(/^토지이용계획·레이어: /, ''))})`).join(', ')}`);
  }
  if (p.district) F.push(`<b>지구단위계획</b> — ${h(p.district)}: 허용 용도·건폐율·용적률·높이·건축한계선은 결정도서·시행지침이 우선합니다`);
  if (D.bldreg && D.bldreg.existing(p)) F.push(`<b>기존 건축물</b> — ${h((p.kinds || []).join('·'))} 검토: ${p.bld && p.bld.title.length ? `${h(p.bld.title[0].use)} 지하${p.bld.title[0].down}/지상${p.bld.title[0].up}층 연면적 ${num(p.bld.title[0].tot, 1)}㎡ (사용승인 ${h(p.bld.title[0].apr)})` : '건축물대장 조회 필요'}`);
  F.push(`<b>사업비·기간</b> — 개략 총사업비 ${num(c.cost.total)}만원(토지비 제외), 설계~준공 약 ${c.sch.total}개월`);
  return F;
}
function reportPages(p, c) {
  const a = c.alt, today = new Date().toLocaleDateString('ko-KR');
  const sheet = (n, t, body) => `<section class="paper"><header class="pp"><b>${String(n).padStart(2, '0')}</b><h3>${t}</h3><span>${h(p.name)}</span></header>${body}<footer class="pq"><span>${h(p.addr)}</span><span>${h(db.settings.office)} · 건축사 ${h(db.settings.architect)} · ${today}</span></footer></section>`;
  const law = c.law.filter(r => r[4] !== 'ok');
  const kb = D.kbclaw ? D.kbclaw.review(p, a).flatMap(s => s.rows.filter(r => r.st === 'y').map(r => [s.sec, r])) : [];
  const pages = [
    ['검토 요약', `<div class="pgrid"><div><table class="pt"><tr><th>소재지</th><td>${h(p.addr)}</td></tr><tr><th>대지면적</th><td>${num(p.area, 1)}㎡ (${num(p.area / D.PY, 1)}평) · ${h(p.jimok)}</td></tr><tr><th>용도지역</th><td>${h(p.zone)}${p.district ? ' · ' + h(p.district) : ''}</td></tr><tr><th>접도</th><td>${[['남', p.roadS], ['북', p.roadN], ['동', p.roadE], ['서', p.roadW]].filter(r => +r[1]).map(r => `${r[0]}측 ${r[1]}m`).join(', ') || '없음'}</td></tr><tr><th>건축구분</th><td>${h((p.kinds || ['신축']).join('·'))}</td></tr></table>
      <h4 class="ph4">검토 결론</h4><ol class="pfind">${reportFindings(p, c).map(x => `<li>${x}</li>`).join('')}</ol></div>
      <div class="pfig">${planSvg(p, a, '대지', 'print')}<p class="pcap">${exOnlyP(p) ? `기존 건축물 배치 — 굵은 선: 기존 건물${(p.bldPolys || []).some(b => b.tr) ? '(세움터 건축물현황도)' : '(국토부 건물도형)'}, 빗금: 대지 안 공지, 숫자: 벽~경계 거리, 일점쇄선: 대지경계(지적)` : `${h(a.name)} 배치 — 굵은 선: 건물 외곽, 점선: 최상층, 일점쇄선: 대지경계`}</p></div></div>`],
    ...(c.alt && c.alt.apt ? aptReport(p, c.alt) : []),
    ['배치 대안 비교', `<div class="p3">${c.alts.map(x => `<div><b class="pal">${h(x.name)}</b><div class="pfig sm">${planSvg(p, x, x.name, 'print')}</div><p class="pcap">${h(x.desc)}</p></div>`).join('')}</div>
      <table class="pt mt">${['대안', '층수', '건축면적', '연면적', '건폐율', '용적률', '주차(가능/법정)', '개략공사비'].map(x => `<th>${x}</th>`).join('')}${c.alts.map(x => `<tr${x.i === a.i ? ' class="sel"' : ''}><td><b>${h(x.name)}</b></td><td>${x.floors.length}층</td><td>${num(x.ba, 1)}㎡</td><td>${num(x.gfa, 1)}㎡</td><td>${x.bcr}%</td><td>${x.far}%</td><td>${x.parking.cap} / ${x.parking.need}대</td><td>${num(D.costs(p, x, db.settings).items[0][2])}만원</td></tr>`).join('')}</table>`],
    D.bldreg && D.bldreg.existing(p) && !D.bldreg.grows(p) ? ['기존 건축물 층별 현황 · 용도', p.bld ? `<div class="pgrid"><div>${D.bldreg.floorsTable(p, D, true)}</div><div class="pfig">${planSvg(p, a, '기존', 'print')}<p class="pcap">기존 건물선(세움터 현황도 또는 국토부 건물도형)을 지적 경계에 겹친 현황</p></div></div>` : '<p>건축물대장을 불러오지 않았습니다.</p>'] :
    [`규모 · 일조 (${h(a.name)})`, `<div class="pgrid"><div><table class="pt">${['층', '용도', '바닥면적', '높이'].map(x => `<th>${x}</th>`).join('')}${[...a.floors].reverse().map(f => `<tr><td>${f.f}F</td><td>${h(f.use)}</td><td>${num(f.area, 1)}㎡</td><td>${num(f.z1, 1)}m</td></tr>`).join('')}<tr class="sum"><td>합계</td><td></td><td>${num(a.gfa, 1)}㎡</td><td></td></tr></table>
      <table class="pt mt"><tr><th>건축면적</th><td>${num(a.ba, 1)}㎡</td><th>건폐율</th><td>${a.bcr}% (법정 ${a.maxBcr}%)</td></tr><tr><th>연면적</th><td>${num(a.gfa, 1)}㎡</td><th>용적률</th><td>${a.far}% (법정 ${a.maxFar}%)</td></tr><tr><th>최고높이</th><td>${a.height}m</td><th>주차</th><td>법정 ${a.parking.need}대</td></tr></table></div>
      <div class="pfig inv">${sunSvg(p, a)}<p class="pcap">정북방향 일조사선 단면 (왼쪽 남 · 오른쪽 북)</p></div></div>`],
    ['법규 검토', `<table class="pt">${['구분', '항목', '검토 내용', '판정'].map(x => `<th>${x}</th>`).join('')}${law.map(r => `<tr><td>${h(r[0])}</td><td><b>${h(r[2])}</b></td><td>${h(r[3])}</td><td class="j ${r[4]}">${D.JUDGE[r[4]]}</td></tr>`).join('')}</table>
      ${kb.length ? `<h4 class="ph4">한국건축규정 — 이 대지에 해당하는 법령 (${kb.length})</h4><p class="pkb">${kb.map(([sec, r]) => `<span><b>${h(r.law)}${r.art !== '-' ? ' 제' + h(r.art.replace(/^(\d+)$/, '$1조')) : ''}</b> ${h(r.name)}</span>`).join('')}</p>` : ''}`],
    [`사업비 · 일정 (약 ${c.sch.total}개월)`, `<div class="pgrid"><div><table class="pt">${['항목', '산정 기준', '금액(만원)'].map(x => `<th>${x}</th>`).join('')}${c.cost.items.map(r => `<tr><td><b>${h(r[0])}</b></td><td>${h(r[1])}</td><td class="n">${num(r[2])}</td></tr>`).join('')}<tr class="sum"><td>합계</td><td></td><td class="n">${num(c.cost.total)}</td></tr></table><p class="pcap">개략 추정치 · 토지비·금융비용·부가세 제외</p></div>
      <div><table class="pt">${['단계', '기간', '개월'].map(x => `<th>${x}</th>`).join('')}${c.sch.rows.map(r => `<tr><td><b>${h(r.label)}</b></td><td>${h(r.from)} ~ ${h(r.to)}</td><td class="n">${r.len}</td></tr>`).join('')}</table>${gantt(c)}</div></div>`]
  ];
  if (!exOnlyP(p) && /apt|dev/.test(p.ptype || '') && D.devel) {   // 개발사업: 최대규모·인센티브와 사업수지 장
    const at = Math.max(1, pages.findIndex(pg => pg && /^사업비/.test(pg[0])));
    pages.splice(at, 0, ['사업성 검토 — 최대 규모 · 시나리오별 수지', D.devel.report(p, Object.assign({ settings: db.settings }, c))]);
  }
  if (exOnlyP(p)) {   // 대수선·용도변경: 배치대안·규모일조 대신 변경 검토
    for (let i = pages.length - 1; i >= 0; i--) if (pages[i] && /^배치 대안|^규모 · 일조/.test(pages[i][0])) pages.splice(i, 1);
    if (D.change && p.bld) pages.splice(1, 0, ['변경 검토 — 가능 여부 · 층별 용도 · 주차', D.change.report(p, c, D)]);
    pages.forEach(pg => { if (pg && /^사업비/.test(pg[0])) pg[0] = pg[0].replace('사업비', '공사비'); });
  }
  return `<section class="paper cover2"><small>${h(db.settings.office)}</small><h2>${h(p.name)}</h2><p>${h(p.addr)}</p><p class="cv">${exOnlyP(p) ? '대수선·용도변경 검토 보고서' : '기획설계 검토 보고서'} · ${today} · 건축사 ${h(db.settings.architect)}</p></section>
  ${pages.map(([t, body], i) => sheet(i + 1, t, body)).join('')}`;
}

/* ---------- 메뉴 화면 ---------- */
const pjList = list => list.map(p => {
  const done = stepsOf(p).filter(([k]) => p.visited.includes(k)).length;
  return `<div class="pjw"><a class="pj" href="#p-${p.id}-site"><b>${h(p.name)}</b><span class="chip ${done === stepsOf(p).length ? 'ok' : ''}">${done === stepsOf(p).length ? '검토 완료' : done + '/' + stepsOf(p).length + ' 단계'}</span><small>${h(p.addr) || '주소 미입력'} · ${h(p.zone)} · ${p.updated.slice(5, 10).replace('-', '.')}</small><div class="prog">${stepsOf(p).map(([k]) => `<i class="${p.visited.includes(k) ? 'd' : ''}"></i>`).join('')}</div></a><button class="del" data-del="${p.id}" aria-label="${h(p.name)} 삭제">삭제</button></div>`;
}).join('') || '<p style="color:var(--sub);margin:6px 0">아직 검토한 대지가 없습니다. 지번을 넣고 새 검토를 시작해 주세요.</p>';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let calMonth = today().slice(0, 7);
const EVENTS = [['reg', '등록'], ['submit', '제출'], ['judge', '심사']];
function calendar() {
  const [y, m] = calMonth.split('-').map(Number), first = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate();
  const cells = Array.from({ length: Math.ceil((first + days) / 7) * 7 }, (_, i) => {
    const d = i - first + 1;
    if (d < 1 || d > days) return '<div class="d off"></div>';
    const key = `${calMonth}-${String(d).padStart(2, '0')}`;
    const ev = db.comps.flatMap(c => EVENTS.filter(([k]) => c[k] === key).map(([k, l]) => `<span class="ev ${k}" title="${h(c.name)}">${l} ${h(c.name)}</span>`)).join('');
    return `<div class="d ${key === today() ? 'now' : ''}"><i>${d}</i>${ev}</div>`;
  }).join('');
  return `<div class="cal">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(w => `<div class="w">${w}</div>`).join('')}${cells}</div>`;
}
function compList() {
  const t = today(), key = c => { const n = D.company.dday(c.submit, t); return n == null ? 1e6 : n < 0 ? 1e5 - n : n; };
  return [...db.comps].sort((a, b) => key(a) - key(b));
}

const PAGES = {
  lib: () => `<div class="h"><div><h1>법령 · 조례 원문</h1><p>별표 포함. 새로 받으려면 PC에서 python -I tools/update_law.py</p></div></div><div class="card" id="libbox">불러오는 중…</div>`,
  comp: () => `<div class="h noprint"><div><h1>설계공모</h1><p>일정과 통합 체크리스트</p></div><div class="row"><button class="btn g" data-x="compx">현황 엑셀</button><button class="btn g" data-act="print">일정표 PDF</button></div></div>
   <div class="card"><div class="ttl"><h3>설계 공모 스케쥴 · ${calMonth.replace('-', '년 ')}월</h3><div class="row noprint"><button class="btn g" data-month="-1" aria-label="이전 달">‹</button><button class="btn g" data-month="0">오늘</button><button class="btn g" data-month="1" aria-label="다음 달">›</button></div></div>${calendar()}</div>
   <div class="card noprint" style="margin-top:14px"><div class="ttl"><h3>공모 목록</h3><span class="chip">${db.comps.length}건</span></div>
   ${compList().map(c => { const n = D.company.dday(c.submit, today()); return `<div class="pjw"><div class="pj" style="cursor:default"><b>${h(c.name)}</b><span class="chip ${n == null || n < 0 ? '' : n <= 14 ? 'no' : 'ok'}">${n == null ? '일정 미정' : n < 0 ? '마감' : 'D-' + n}</span><small>${[c.region, c.use, c.fee && '설계비 ' + c.fee, c.submit && '제출 ' + c.submit, c.report && '보고서 ' + c.report].filter(Boolean).map(h).join(' · ')}</small></div><button class="del" data-ck="${c.id}">체크리스트</button><button class="del" data-delc="${c.id}" aria-label="${h(c.name)} 삭제">삭제</button></div>`; }).join('') || '<p style="color:var(--sub)">아직 등록한 공모가 없습니다. 아래에 엑셀 현황표를 붙여넣어 주세요.</p>'}
   <label class="f">엑셀에서 복사해 붙여넣기 (지역 · 공모명 · 주용도 · 등록일 · 제출일 · 심사일 · 설계비 · 도판 · 보고서 · 비고)<textarea class="fi" id="paste" rows="4"></textarea></label>
   <div class="row" style="margin-top:10px"><button class="btn" data-act="paste">목록에 추가</button></div></div>`,
  home: () => {
    const open = db.projects.filter(p => p.visited.length < 9).length, p = current();
    return `<div class="h"><div><h1>건축사님, 오늘 검토할 대지를 넣어주세요</h1><p>지번 하나로 법규·규모·대안·보고서까지 이어집니다.</p></div></div>
    <div class="card" style="margin-bottom:14px"><form class="in" id="newf"><input id="jibun" placeholder="예: 부산 수영구 민락동 113-21" aria-label="지번"><button class="btn">${icon('proj')}새 검토 시작</button></form></div>
    <div class="grid g3" style="margin-bottom:14px">${kpi('진행 중 검토', open, '건')}${kpi('전체 프로젝트', db.projects.length, '건')}${kpi('확인 필요 법규', p ? calc(p).law.filter(r => r[4] !== 'ok').length : 0, '항목', p ? h(p.name) : '')}</div>
    <div class="card"><div class="ttl"><h3>최근 프로젝트</h3><a class="btn g" href="#proj">전체 보기</a></div>${pjList(db.projects.slice(0, 5))}</div>`;
  },
  proj: () => `<div class="h"><div><h1>프로젝트</h1><p>검토 중인 대지 목록 (이 기기에 저장)</p></div><a class="btn" href="#home">+ 새 검토</a></div><div class="card">${pjList(db.projects)}</div>`,
  flow: () => `<div class="h"><div><h1>건축사 업무 흐름</h1><p>건축주께 보여드리는 설계부터 준공까지의 과정</p></div><button class="btn g noprint" data-act="print">PDF로 받기</button></div>
  <div class="flow">${[['상담·사전검토', '법규·규모를 먼저 확인해 사전검토 보고서를 드립니다.', '2~3주'], ['계약', '설계·감리 범위와 대가를 정합니다.', '1주'], ['계획설계', '배치 대안과 매스를 함께 정합니다.', '4~6주'], ['건축허가', '도서를 갖춰 인허가를 접수합니다.', '4~8주'], ['실시설계', '시공 가능한 도면과 내역을 만듭니다.', '6~10주'], ['착공·감리', '현장에서 설계대로 지어지는지 확인합니다.', '공사기간'], ['사용승인', '준공 검사 후 입주합니다.', '2~4주']].map(r => `<div class="card"><h3 style="font-size:16px">${r[0]}</h3><p>${r[1]}</p><span class="chip" style="margin-top:10px">${r[2]}</span></div>`).join('')}</div>`,
  out: () => {
    const p = current();
    if (!p) return '<div class="h"><div><h1>출력</h1><p>먼저 홈에서 검토를 하나 시작해 주세요.</p></div></div>';
    return `<div class="h"><div><h1>출력</h1><p>내보낼 프로젝트를 고르세요</p></div></div>
    <label class="f" style="max-width:420px;margin-bottom:14px">프로젝트<select class="fi" id="curpj">${db.projects.map(q => `<option value="${q.id}" ${q.id === p.id ? 'selected' : ''}>${h(q.name)} — ${h(q.addr)}</option>`).join('')}</select></label>
    <div class="out">${[['PDF', '#e9568a', '건축주 보고서 (인쇄 → PDF로 저장)', 'pdf'], ['HWPX', '#5aa0f0', '보고서. 한글에서 열고 .hwp로 저장', 'hwpx'], ['XLSX', '#4fbf8a', '체크리스트 · 법규 · 규모 · 사업비 · 일정', 'xlsx'], ['DXF', '#f2c46b', '지스타캐드 배치도 3안', 'dxf'], ['SKP', '#c58cf0', '스케치업 SITE · Mass · 일조사선', 'rb']].map(r => `<div class="card fmt"><div class="x" style="background:${r[1]}22;color:${r[1]}">${r[0]}</div><div><b>${r[0]}</b><p>${r[2]}</p><button class="btn g" data-x="${r[3]}">내보내기</button></div></div>`).join('')}</div>`;
  },
  set: () => {
    const s = db.settings, c = Object.assign({}, D.DEFAULTS, s);
    const f = (k, l, type, ph) => `<label class="f">${l}<input class="fi" data-s="${k}" type="${type || 'text'}" step="any" value="${h(type === 'number' ? c[k] : s[k])}" placeholder="${ph || ''}"></label>`;
    const n = (k, l) => f(k, l, 'number');
    return `<div class="h"><div><h1>설정</h1><p>이 기기의 브라우저에만 저장됩니다</p></div></div>
    <div class="grid g2"><div class="card"><h3 style="font-size:17px">사무소 정보</h3>${f('office', '사무소명')}${f('architect', '대표 건축사')}${f('bizno', '사업자등록번호 (견적서용)')}${f('officeAddr', '사무소 주소')}${f('tel', '전화')}
    <h3 style="font-size:17px;margin-top:20px">브이월드 연동</h3>${f('vworldKey', '인증키', 'password', '발급 후 입력')}${f('dataGoKrKey', '공공데이터포털 인증키 (건축물대장)', 'password', (window.DLS_KEYS || {}).dataGoKr ? 'local/keys.js 의 키 사용 중' : '일반 인증키(Decoding)')}${f('domain', '키 발급 때 등록한 도메인', 'text', location.origin)}<p class="sample" style="margin:8px 0 0"><a href="https://www.vworld.kr/dev/v4api.do" target="_blank" rel="noopener" style="color:var(--acc)">브이월드에서 인증키 발급받기</a></p>
    ${D.sync ? D.sync.card() : ''}<h3 style="font-size:17px;margin-top:20px">자료 백업 · 기기 옮기기</h3><div class="row" style="margin-top:8px"><button class="btn g" data-act="backup">백업 파일 받기</button><label class="btn g">백업 불러오기<input type="file" accept=".json,application/json" id="restore" hidden></label></div></div>
    <div class="card"><h3 style="font-size:17px">평당 공사비 (만원, 임시값)</h3><div class="two">${n('cost_neigh', '근린생활시설')}${n('cost_office', '업무시설')}${n('cost_house', '단독주택')}${n('cost_multi', '다가구주택')}${n('cost_stay', '숙박시설')}${n('cost_etc', '기타')}</div>
    <h3 style="font-size:17px;margin-top:14px">기존 건물 공사 단가 (만원/평, 임시값)</h3><div class="two">${n('rm_neigh', '용도변경 실내 · 근린생활')}${n('rm_stay', '용도변경 실내 · 숙박')}${n('rm_house', '용도변경 실내 · 주택')}${n('rm_etc', '용도변경 실내 · 기타')}${n('rm_major', '대수선 보강 (연면적)')}${n('cost_struct', '구조안전·석면조사 등 (만원)')}</div>
    <h3 style="font-size:17px;margin-top:20px">사업비 요율</h3><div class="two">${n('rate_design', '설계비(%)')}${n('rate_super', '감리비(%)')}${n('rate_permit', '인허가·부담금(%)')}${n('rate_reserve', '예비비(%)')}${n('cost_survey', '측량·지질조사(만원)')}</div>
    <h3 style="font-size:17px;margin-top:20px">주차 기준 (㎡당 1대, 부산 조례 별표7)</h3><div class="two">${n('park_neigh', '근린생활시설')}${n('park_office', '업무시설')}${n('park_stay', '숙박시설')}${n('park_etc', '기타')}</div></div></div>`;
  }
};

/* ---------- 내보내기 ---------- */
function download(name, data, type) {
  // 스케치업 스크립트: 다운로드 폴더로 받고, 켜져 있는 스케치업(DLS 확장)이 .skp 로 저장
  if (/\.rb$/i.test(name)) { skpDownload(name, data); return; }
  // 작업 폴더가 연결돼 있으면 D:\01 Projects\…\검토 에 바로 저장
  if (D.folder && D.folder.connected()) {
    const proj = /^#p-/.test(location.hash) ? current() : null;
    D.folder.write(name, data, type, proj, save).then(path => { if (path) toast('저장: ' + path); else dl(name, data, type); });
    return;
  }
  dl(name, data, type);
}
async function skpDownload(name, data) {
  const proj = /^#p-/.test(location.hash) ? current() : null;
  let dest = '';
  if (D.folder && D.folder.connected() && proj) {
    const dp = await D.folder.dirPath(proj, save);
    if (dp) dest = (db.settings.projRoot || 'D:\\01 Projects').replace(/\\+$/, '') + '\\' + dp.join('\\') + '\\' + name.replace(/\.rb$/i, '.skp').replace(/[\\/:*?"<>|]+/g, '_');
  }
  // 저장 위치를 스크립트 둘째 줄에 적어 둔다 (스케치업 확장이 읽음)
  if (dest) data = data.replace(/^([^\n]*\n)/, `$1# DLS-SAVE: ${dest}\r\n`);
  // 엣지·크롬은 .rb 를 '확인되지 않음'으로 막아 두므로 전용 확장자로 받는다 (스케치업 DLS 확장이 처리)
  dl(name.replace(/\.rb$/i, '.dlsskp'), data, 'application/octet-stream');
  setTimeout(() => toast(dest ? '스케치업이 켜져 있으면 몇 초 안에 검토 폴더에 .skp 로 저장됩니다' : '스케치업이 켜져 있으면 몇 초 안에 다운로드 폴더에 .skp 로 저장됩니다'), 400);
}
function dl(name, data, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: type || 'application/octet-stream' }));
  a.download = name.replace(/[\\/:*?"<>|]+/g, '_');
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function exportAs(kind, p) {
  const c = calc(p), base = `${p.name}_${new Date().toISOString().slice(0, 10)}`;
  if (kind === 'xlsx') download(base + '.xlsx', D.xlsx(D.report.sheets(p, c, db.settings)));
  else if (kind === 'hwpx') download(base + '.hwpx', D.hwpx(D.report.blocks(p, c, db.settings)));
  else if (kind === 'rvx') download(base + '_법규검토서.xlsx', D.xlsx([D.company.reviewSheet(p, c.alt)]));
  else if (kind === 'rvh') download(base + '_법규검토서.hwpx', D.hwpx(D.company.reviewBlocks(p, c.alt, db.settings)));
  else if (kind === 'bdx') download(base + '_공사비.xlsx', D.xlsx([D.company.breakdownSheet(p, bdOf(p, c), c.alt.gfa)]));
  else if (kind === 'estx') download(base + '_설계견적서.xlsx', D.xlsx(D.report.estimateSheets(p, D.estimate(p, c.cost.items[1][2]), db.settings)));
  else if (kind === 'esth') download(base + '_설계견적서.hwpx', D.hwpx(D.report.estimateBlocks(p, D.estimate(p, c.cost.items[1][2]), db.settings)));
  else if (kind === 'dxf') download(base + '_배치도.dxf', D.dxf(p, c.alts));
  else if (kind === 'rb') download(base + '_mass.rb', D.ruby(p, c.alts, 'all'));
  else if (kind === 'site3d') { D.site3d.run(p, db.settings, download, toast); return; }
  else if (kind === 'rbsun') download(base + '_sun.rb', D.ruby(p, c.alts, 'sun'));
  else if (kind === 'pdf') { location.hash = `p-${p.id}-report`; setTimeout(() => window.print(), 400); return; }
  toast('파일을 내려받았습니다');
}

/* ---------- 한국건축규정 체크리스트 (원본은 사용자 파일: 이 기기에만 보관) ---------- */
const KBKEY = 'dls.kbc';
let kbList = [];
try { kbList = JSON.parse(localStorage.getItem(KBKEY)) || []; } catch (e) { kbList = []; }
(window.DLS_LOCAL || []).forEach(t => { if (!kbList.some(x => x.name === t.name)) kbList.push(t); });
const kbDocs = {};
const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
function kbPick(p, c) {
  const want = c.alt.floors.some(f => f.use === '다가구주택') ? '다가구' : '근린';
  return kbList.find(t => t.name === p.kbFile) || kbList.find(t => t.name.includes(want)) || kbList[0];
}
async function kbDoc(t) { return kbDocs[t.name] || (kbDocs[t.name] = await D.kbc.parse(bytes(t.b64).buffer)); }
const KBSTATE = { auto: ['ok', '자동'], chk: ['chk', '확인 필요'], user: ['ok', '직접 선택'], '': ['no', '선택 필요'] };
async function kbRender() {
  const box = $('#kbbox'), p = current();
  if (!box || !p) return;
  const c = calc(p), t = kbPick(p, c);
  const loader = `<label class="btn g">원본 불러오기<input type="file" id="kbfile" accept=".xlsx" hidden multiple></label>`;
  if (!t) {
    box.innerHTML = `<div class="ttl"><h3>한국건축규정 체크리스트 (세움터)</h3>${loader}</div><p style="color:var(--sub);margin:0">대한건축사협회 샘플 또는 세움터에서 "엑셀내리기" 한 파일(.xlsx)을 한 번만 불러오면 이 기기에 저장됩니다. <a style="color:var(--acc)" target="_blank" rel="noopener" href="https://www.kira.or.kr/jsp/main/02/01.jsp?mode=read&ba_id=249562">샘플 받는 곳</a></p>`;
    return;
  }
  let doc, rows;
  try { doc = await kbDoc(t); rows = D.kbc.plan(p, c.alt, doc); } catch (e) { box.innerHTML = `<div class="ttl"><h3>한국건축규정 체크리스트</h3>${loader}</div><p>${h(e.message)}</p>`; return; }
  if (!box.isConnected) return;
  const count = s => rows.filter(x => x.state === s).length;
  const item = x => `<tr><td data-l="문항"><b>${h(x.q.title.split('(')[0])}</b><br><small>${h(x.q.title.slice(x.q.title.indexOf('(') + 1, -1))}</small></td><td data-l="선택"><select class="fi" data-kb="${x.q.no}" aria-label="${h(x.q.title)}"><option value="">— 선택 —</option>${x.q.answers.map(a => `<option value="${h(a.name)}" ${x.sel === a ? 'selected' : ''}>${h(a.name)}</option>`).join('')}</select>${x.sel && x.sel.clauses.length ? `<div class="clauses">${x.sel.clauses.map(cl => `<label><input type="checkbox" data-kbn="${x.q.no}" value="${h(cl)}" ${x.clauses.includes(cl) ? 'checked' : ''}>${h(cl)}</label>`).join('')}</div>` : ''}</td><td data-l="상태">${chip(...KBSTATE[x.state])}</td></tr>`;
  const table = list => `<table class="stack kb"><thead><tr><th>문항</th><th>선택</th><th>상태</th></tr></thead><tbody>${list.map(item).join('')}</tbody></table>`;
  const groups = list => { const m = new Map(); list.forEach(x => { if (!m.has(x.q.law)) m.set(x.q.law, []); m.get(x.q.law).push(x); }); return [...m].map(([law, l]) => `<h4 style="margin:16px 0 4px">${h(law.replace('&middot;', '·'))}</h4>${table(l)}`).join(''); };
  const main = rows.filter(x => !(x.state === 'chk' && x.sel && x.sel.name === '대상법규아님'));
  const rest = rows.filter(x => !main.includes(x));
  box.innerHTML = `<div class="ttl"><h3>한국건축규정 체크리스트 (세움터)</h3><div class="row"><button class="btn" data-act="kbdown">엑셀 받기</button>${loader}</div></div>
  <label class="f" style="max-width:480px">원본 양식<select class="fi" id="kbtpl">${kbList.map(x => `<option ${x === t ? 'selected' : ''}>${h(x.name)}</option>`).join('')}</select></label>
  <p style="margin:10px 0">전체 ${rows.length}문항 · ${chip('ok', '자동 ' + (count('auto') + count('user')))} ${chip('chk', '확인 필요 ' + count('chk'))} ${count('') ? chip('no', '선택 필요 ' + count('')) : ''}</p>
  <p class="sample" style="margin:0 0 8px">초안입니다. "적합" 항목은 도면 확정 후 확인하고, 조항 체크는 해당하는 것을 직접 눌러 주세요. 세움터에 올리기 전에 전체를 검토해야 합니다.</p>
  ${groups(main)}<details style="margin-top:14px"><summary>'대상법규아님'으로 둔 특별법 ${rest.length}문항 (지정구역 여부 확인)</summary>${groups(rest)}</details>`;
}

/* ---------- 라우팅 · 이벤트 ---------- */
function nav(cur) {
  const a = ([k, l]) => `<a href="#${k}" class="${cur === k ? 'on' : ''}">${icon(k)}<span>${l}</span></a>`;
  const GR = [['업무', ['home', 'proj', 'comp', 'outs']], ['자료', ['lib', 'flow']], ['', ['out', 'set']]];
  $('#nav').innerHTML = GR.map(([t, ks]) => `${t ? `<div class="navh">${t}</div>` : '<div class="navh"></div>'}${MENU.filter(m => ks.includes(m[0])).map(a).join('')}`).join('');
  $('#btab').innerHTML = MENU.map(a).join('');
}
let last = '';
function route() {
  const hash = (location.hash || '#home').slice(1), m = hash.match(/^p-(\w+)-(\w+)$/), y = window.scrollY;
  const p = m && byId(m[1]);
  if (p && S[m[2]]) {
    const SS = stepsOf(p);
    if (!SS.some(s => s[0] === m[2])) { location.replace(`#p-${p.id}-${exOnlyP(p) ? 'change' : 'site'}`); return; }
    const st = m[2], k = SS.findIndex(s => s[0] === st);
    db.current = p.id;
    if (!p.visited.includes(st)) p.visited.push(st);
    save(); nav('proj');
    V.innerHTML = `<div class="h ${st === 'report' ? 'noprint' : ''}"><div><h1>${h(p.name)}</h1></div><div class="row noprint"><a class="btn g" href="#out">출력</a></div></div>
    ${(() => { const G = groupsOf(p), gi = G.findIndex(([, ks]) => ks.includes(st)); return `<nav class="steps">${G.map(([gl, ks], i) => `<a href="#p-${p.id}-${ks[0]}" class="${i === gi ? 'on' : ks.every(k => p.visited.includes(k)) ? 'done' : ''}"><span class="n">${i + 1}</span>${gl}</a>`).join('')}</nav>${G[gi] && G[gi][1].length > 1 ? `<nav class="subtabs noprint">${G[gi][1].map(k => `<a href="#p-${p.id}-${k}" class="${k === st ? 'on' : ''}">${LABEL[k]}</a>`).join('')}</nav>` : ''}`; })()}
    <div class="pagehead noprint"><h2>${LABEL[st]}</h2><span class="sample">${h(p.name)} · ${h(p.addr || '')} · ${h(p.zone || '')}${ptypeOf(p) !== 'gen' ? ' · ' + ({ apt: '공동주택·주상복합', dev: '개발사업', ex: '기존 건축물' }[ptypeOf(p)]) : ''}</span><span class="undo"><button class="chip" data-undo="-1" ${UNDO.id === p.id && UNDO.back.length ? '' : 'disabled'} title="Ctrl+Z">↶ 되돌리기</button><button class="chip" data-undo="1" ${UNDO.id === p.id && UNDO.fwd.length ? '' : 'disabled'} title="Ctrl+Y">↷ 다시</button></span></div>
    ${S[st](p, calc(p))}
    <div class="row noprint" style="justify-content:space-between;margin-top:16px">${k > 0 ? `<a class="btn g" href="#p-${p.id}-${SS[k - 1][0]}">← ${SS[k - 1][1]}</a>` : '<span></span>'}${k < SS.length - 1 ? `<a class="btn" href="#p-${p.id}-${SS[k + 1][0]}">${SS[k + 1][1]} →</a>` : ''}</div>`;
  } else {
    const k = PAGES[hash] ? hash : 'home'; nav(k); V.innerHTML = PAGES[k]();
  }
  if (hash !== last) { window.scrollTo(0, 0); const on = V.querySelector('.steps a.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  else window.scrollTo(0, y);
  last = hash;
  zoneRender(); libRender();
  kbRender().then(() => { if (kbScroll != null) { window.scrollTo(0, kbScroll); kbScroll = null; } });
}
let kbScroll = null;
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const tg = e.target, typing = tg && (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || tg.isContentEditable);
  if (typing) return;   // 입력칸 안에서는 브라우저 기본 되돌리기
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { if (undo(-1)) e.preventDefault(); }
  else if (k === 'y' || (k === 'z' && e.shiftKey)) { if (undo(1)) e.preventDefault(); }
});

document.addEventListener('click', e => {
  const t = s => e.target.closest(s);
  let el;
  if ((el = t('[data-x]'))) {
    if (el.dataset.x === 'compx') { download(`설계공모_현황_${today()}.xlsx`, D.xlsx([D.company.compSheet(compList())])); return; }
    const p = current(); if (p) exportAs(el.dataset.x, p);
  }
  else if ((el = t('[data-month]'))) {
    const n = +el.dataset.month, [y, m] = calMonth.split('-').map(Number), d = new Date(y, m - 1 + n, 1);
    calMonth = n ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : today().slice(0, 7); route();
  }
  else if ((el = t('[data-ck]'))) { const q = db.comps.find(x => x.id === el.dataset.ck); if (q) download(`설계공모_통합체크리스트_${q.name}.xlsx`, D.xlsx(D.company.compChecklist(q))); }
  else if ((el = t('[data-delc]'))) {
    if (el.dataset.sure) { db.comps = db.comps.filter(x => x.id !== el.dataset.delc); save(); route(); }
    else { el.dataset.sure = 1; el.textContent = '정말 삭제'; setTimeout(() => { delete el.dataset.sure; el.textContent = '삭제'; }, 3000); }
  }
  else if ((el = t('[data-undo]'))) { undo(+el.dataset.undo); }
  else if ((el = t('[data-reset]'))) {
    const p = current(); if (!p) return;
    resetPaths(p, el.dataset.reset); if (p.dv && D.devel) D.devel.dv(p); p.updated = new Date().toISOString(); save(); route();
    toast((el.dataset.what || '항목') + '을(를) 기본값으로 되돌렸습니다 · 되돌리기(Ctrl+Z)로 취소');
  }
  else if ((el = t('[data-alt]'))) { const p = current(); p.alt = +el.dataset.alt; p.updated = new Date().toISOString(); save(); route(); }
  else if ((el = t('[data-del]'))) {
    // 두 번 눌러 삭제
    if (el.dataset.sure) { db.projects = db.projects.filter(p => p.id !== el.dataset.del); if (db.current === el.dataset.del) db.current = ''; save(); route(); }
    else { el.dataset.sure = 1; el.textContent = '정말 삭제'; setTimeout(() => { delete el.dataset.sure; el.textContent = '삭제'; }, 3000); }
  } else if ((el = t('[data-act]'))) {
    const a = el.dataset.act;
    if (a === 'print') { repEditing = false; window.print(); }
    else if (a === 'repedit') { const p = current(); if (repEditing) { const box = document.querySelector('.report'); if (box) { p.repEdit = { html: box.innerHTML, at: new Date().toISOString() }; save(); } } repEditing = !repEditing; route(); }
    else if (a === 'represet') { const p = current(); delete p.repEdit; repEditing = false; save(); route(); }
    else if (a === 'kbdown') {
      const p = current(), c = calc(p), t = kbPick(p, c);
      kbDoc(t).then(doc => {
        const rows = D.kbc.plan(p, c.alt, doc);
        download(`${p.name}_한국건축규정체크리스트.xlsx`, D.kbc.fill(doc, rows));
        const left = rows.filter(x => !x.sel).length;
        toast(left ? `내려받았습니다. 선택 안 한 문항 ${left}개가 비어 있습니다` : '내려받았습니다. 세움터 "엑셀올리기"로 올려주세요');
      }).catch(e => toast('작성 실패: ' + e.message));
    }
    else if (a === 'paste') {
      const list = D.company.parsePaste($('#paste').value, new Date().getFullYear()).filter(n => !db.comps.some(o => o.name === n.name));
      if (!list.length) { toast('추가할 행이 없습니다. 엑셀에서 지역~비고 열을 함께 복사해 주세요'); return; }
      db.comps.push(...list); save(); route(); toast(`${list.length}건을 추가했습니다`);
    }
    else if (a === 'lookup') lookup(current());
    else if (a === 'backup') download(`dls_backup_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ projects: db.projects, comps: db.comps, outs: db.outs, settings: Object.assign({}, db.settings, { vworldKey: '', dataGoKrKey: '' }) }, null, 1), 'application/json');
  }
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'newf') return;
  e.preventDefault();
  const v = $('#jibun').value.trim();
  v ? create(v) : toast('지번을 입력해 주세요');
});
const NUMERIC = ['bdTotal', 'units', 'unitArea', 'area', 'width', 'depth', 'roadS', 'roadN', 'roadE', 'roadW', 'front', 'side', 'floorH', 'maxFloors'];
let timer = 0;
// 입력 직후 다시 그리면 클릭·탭 이동이 끊기므로 잠깐 미뤄서 그리고 포커스를 되돌림
function refresh() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const a = document.activeElement, sel2 = a && ['p', 's', 'm', 'e', 'a', 'r', 'rv', 'pl', 'chk'].map(k => a.dataset && a.dataset[k] ? `[data-${k}="${a.dataset[k]}"]` : '').join('');
    route();
    if (sel2) { const n = V.querySelector(sel2); if (n) n.focus({ preventScroll: true }); }
  }, 60);
}
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'curpj') { db.current = el.value; save(); return; }
  if (el.id === 'libdoc') { libDoc = el.value; libQ = ''; libRender(); return; }
  if (el.id === 'libq') { libQ = el.value; libRender(); return; }
  if (el.dataset.pl || el.dataset.chk) {
    const q = current();
    if (el.dataset.pl) (q.plan = q.plan || {})[el.dataset.pl] = el.value.trim(); else q[el.dataset.chk] = el.checked;
    q.updated = new Date().toISOString(); save(); refresh(); return;
  }
  if (el.id === 'kbfile') {
    (async () => {
      for (const f of el.files) {
        const buf = await f.arrayBuffer();
        const doc = await D.kbc.parse(buf);
        let bin = ''; new Uint8Array(buf).forEach(b => bin += String.fromCharCode(b));
        kbList = kbList.filter(t => t.name !== f.name); kbList.push({ name: f.name, b64: btoa(bin) }); kbDocs[f.name] = doc;
        if (current()) { current().kbFile = f.name; save(); }
      }
      try { localStorage.setItem(KBKEY, JSON.stringify(kbList)); } catch (e) { toast('저장공간이 부족해 이번에만 사용합니다'); }
      route(); toast('원본을 불러왔습니다');
    })().catch(e => toast(e.message));
    return;
  }
  if (el.id === 'kbtpl' || el.dataset.kb || el.dataset.kbn) {
    const p = current();
    if (el.id === 'kbtpl') p.kbFile = el.value;
    else if (el.dataset.kb) (p.kb = p.kb || {})[el.dataset.kb] = el.value;
    else { const k = el.dataset.kbn, set = new Set((p.kbN = p.kbN || {})[k] || []); el.checked ? set.add(el.value) : set.delete(el.value); p.kbN[k] = [...set]; }
    p.updated = new Date().toISOString(); save();
    if (!el.dataset.kbn) { const open = !!V.querySelector('#kbbox details[open]'); kbRender().then(() => { const d = V.querySelector('#kbbox details'); if (d) d.open = open; }); }
    return;
  }
  if (el.id === 'restore') {
    const file = el.files[0]; if (!file) return;
    file.text().then(txt => {
      const d = JSON.parse(txt);
      if (!Array.isArray(d.projects)) throw new Error();
      const ids = new Set(db.projects.map(p => p.id));
      const add = d.projects.filter(p => p && /^\w+$/.test(p.id) && !ids.has(p.id)).map(p => Object.assign(D.newProject(), p));
      db.projects.push(...add);
      const addC = (Array.isArray(d.comps) ? d.comps : []).filter(q => q && /^\w+$/.test(q.id) && !db.comps.some(o => o.id === q.id || o.name === q.name));
      const addO = (Array.isArray(d.outs) ? d.outs : []).filter(o => o && /^\w+$/.test(o.id) && !db.outs.some(x => x.id === o.id));
      db.outs.push(...addO);
      db.comps.push(...addC); db.settings = Object.assign({}, db.settings, d.settings, { vworldKey: db.settings.vworldKey, dataGoKrKey: db.settings.dataGoKrKey });
      save(); route(); toast(`프로젝트 ${add.length}건, 설계공모 ${addC.length}건을 불러왔습니다`);
    }).catch(() => toast('백업 파일을 읽지 못했습니다'));
    return;
  }
  if (el.dataset.s) { db.settings[el.dataset.s] = el.type === 'number' ? +el.value : el.value.trim(); save(); return; }
  const p = current();
  if (!p || !(el.dataset.p || el.dataset.m || el.dataset.e || el.dataset.a || el.dataset.r || el.dataset.rv)) return;
  if (el.dataset.rv) { (p.review = p.review || {})[el.dataset.rv] = el.value.trim(); p.updated = new Date().toISOString(); save(); return; }
  if (el.dataset.r) { (p.bdRatios = p.bdRatios || [])[+el.dataset.r] = el.value; save(); refresh(); return; }
  if (el.dataset.e) (p.est = p.est || {})[el.dataset.e] = el.value;
  else if (el.dataset.a) { p.est = p.est || {}; (p.est.amounts = p.est.amounts || [])[+el.dataset.a] = el.value; }
  else if (el.dataset.m) p.months[el.dataset.m] = +el.value;
  else {
    const k = el.dataset.p;
    p[k] = NUMERIC.includes(k) ? Math.max(0, +el.value || 0) : el.value;
    if (k === 'addr') { p.bldPolys = null; p.bld = null; p.pnus = null; p.origin = null; p.lotPolys = null; p.eum = null; p.fit = null; p.roadPolys = null; p.nbrPolys = null; p.polygon = null; p.jiga = ''; p.layers = null; p.zoneSrc = ''; p.eumChecked = false; }
    if (k === 'floorsAuto') { p.floorsAuto = el.value !== 'false'; save(); route(); return; }
    if (k === 'zone') p.zoneSrc = '';
    if (k === 'width' || k === 'depth') { p.polygon = null; p.fit = null; p.roadPolys = null; p.nbrPolys = null; }
  }
  p.updated = new Date().toISOString(); save(); refresh();
});
// 외주 관리 · 작업 폴더 · 화면 덧붙임
PAGES.outs = () => (D.outs ? D.outs.page() : '');
S.apt = (p, c) => (D.devel ? D.devel.aptPage(p, c) : '');
S.bonus = (p, c) => (D.devel ? D.devel.bonusPage(p, c) : '');
S.feas = (p, c) => (D.devel ? D.devel.feasPage(p, Object.assign({ settings: db.settings }, c)) : '');
S.change = (p, c) => { if (!window.DLS_LAW) loadLaw().then(() => route()); return D.change ? D.change.page(p, c, D) : ''; };
{ const _set = PAGES.set; PAGES.set = () => _set() + (D.folder ? D.folder.card() : ''); }
{ const _cost = S.cost; S.cost = (p, c) => _cost(p, c) + (D.outs ? D.outs.card(p) : ''); }
{ const _scale = S.scale; S.scale = (p, c) => (D.bldreg && D.bldreg.existing(p) ? D.bldreg.scaleCard(p, D) + (D.bldreg.grows(p) ? _scale(p, c) : '') : _scale(p, c)) + (D.uses ? D.uses.card(p, c.alt, () => loadLaw().then(() => route())) : ''); }
{ const _law = S.law; S.law = (p, c) => _law(p, c) + (D.uses ? D.uses.card(p, c.alt, () => loadLaw().then(() => route())) : '') + (D.kbclaw ? D.kbclaw.card(p, c.alt) : ''); }
{ const _site = S.site; S.site = (p, c) => _site(p, c) + (D.bldreg ? D.bldreg.card(p, D) : '') + (D.hyeonhwang && D.bldreg && D.bldreg.existing(p) ? D.hyeonhwang.card(p) : '') + (D.landinfo ? D.landinfo.card(p, eumUrl(p)) : '') + (D.folder && D.folder.connected() ? `<div class="card" style="margin-top:14px"><div class="ttl"><h3>저장 폴더</h3><button class="btn g" data-fd="reset">폴더 다시 찾기</button></div><p style="color:var(--sub);margin:0;font-size:13.5px">${D.folder.pathLine(p) ? h(D.folder.pathLine(p)) : '첫 출력 때 지번으로 D:\\01 Projects 의 프로젝트 폴더를 찾아 그 안 검토 폴더에 저장합니다'}</p></div>` : ''); }
if (D.outs) D.outs.init({ db: () => db, save, route, download, toast, current: () => (current() || {}).id || '' });
if (D.folder) D.folder.init({ route, toast, save, current });
if (D.parcels) D.parcels.init({ route, save, current, toast });
if (D.kbclaw) D.kbclaw.init({ route, save, current });
if (D.uses) D.uses.init({ route, save, current });
if (D.bldreg) D.bldreg.init({ route, save, current, toast, settings: () => db.settings });
if (D.hyeonhwang) D.hyeonhwang.init({ route, save, current, toast });
if (D.change) D.change.init({ route, save, current });
if (D.devel) D.devel.init({ route, save, current });
document.addEventListener('click', e => { const b = e.target.closest('[data-ptype]'); if (!b) return; const p = current(); if (!p) return; p.ptype = b.dataset.ptype; if (D.devel && p.ptype !== 'gen') { const d = D.devel.dv(p); if (p.ptype === 'dev' && !/hotel|office/.test(d.kind)) { d.kind = 'hotel'; d.mix = null; D.devel.dv(p); } if (p.ptype === 'apt' && /hotel|office/.test(d.kind)) { d.kind = 'mixed'; d.mix = null; D.devel.dv(p); } } p.updated = new Date().toISOString(); save(); route(); });
if (D.sync) D.sync.init({ db: () => db, saveRaw, route, toast });
window.addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
