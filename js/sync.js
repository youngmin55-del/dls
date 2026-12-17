// 기기 간 동기화 — 비공개 GitHub 저장소(dls-data)에 프로젝트를 한 파일씩 저장
// 인증키(브이월드·공공데이터)는 올리지 않는다. 토큰은 이 기기 브라우저에만 보관.
(function (g) {
'use strict';
const SK = 'dls.sync', API = 'https://api.github.com';
let C = null, st = load(), busy = false, again = false, timer = null, quiet = false;
function load() { try { return JSON.parse(localStorage.getItem(SK)) || {}; } catch (e) { return {}; } }
function keep() { try { localStorage.setItem(SK, JSON.stringify(st)); } catch (e) { /* 공간 부족 */ } }
const on = () => !!(st.repo && st.token);
const h = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 수정시각(_m)은 내용 비교에서 뺀다
const fnv = s => { let x = 0x811c9dc5; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193); } return (x >>> 0).toString(16); };
const hashP = p => fnv(JSON.stringify(Object.assign({}, p, { _m: undefined })));
const b64 = s => { const u = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < u.length; i += 0x8000) o += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(o); };
const SECRET = ['vworldKey', 'dataGoKrKey'];
function metaOf(db) {
  const s = Object.assign({}, db.settings); SECRET.forEach(k => delete s[k]);
  let kb = null; try { kb = JSON.parse(localStorage.getItem('dls.kbc')); } catch (e) { kb = null; }
  return { comps: db.comps, outs: db.outs, settings: s, kb, _m: st.metaM || '' };
}
function applyMeta(db, m) {
  db.comps = m.comps || []; db.outs = m.outs || [];
  db.settings = Object.assign({}, db.settings, m.settings || {}); SECRET.forEach(k => { db.settings[k] = db.settings[k] || ''; });
  if (m.kb) try { localStorage.setItem('dls.kbc', JSON.stringify(m.kb)); } catch (e) { /* */ }
}
async function gh(path, opt = {}) {
  const r = await fetch(API + '/repos/' + st.repo + path, Object.assign({ cache: 'no-store' }, opt, { headers: Object.assign({ Authorization: 'Bearer ' + st.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, opt.headers || {}) }));
  if (r.status === 401) throw Object.assign(new Error('토큰이 만료됐거나 잘못됐습니다'), { auth: true });
  if (r.status === 404 && (!opt.method || opt.method === 'GET')) return null;
  if (r.status === 409 || r.status === 422) throw Object.assign(new Error('다른 기기와 동시에 저장됨'), { race: true });
  if (!r.ok) throw new Error('GitHub ' + r.status);
  return opt.raw ? r.text() : r.json();
}
const list = async dir => { const a = await gh('/contents/' + dir); return Array.isArray(a) ? a : []; };
const getRaw = path => gh('/contents/' + path, { raw: true, headers: { Accept: 'application/vnd.github.raw+json' } });
const put = async (path, obj, sha, msg) => { const r = await gh('/contents/' + path, { method: 'PUT', body: JSON.stringify(Object.assign({ message: msg, content: b64(JSON.stringify(obj)) }, sha ? { sha } : {})) }); return r.content.sha; };
const del = (path, sha, msg) => gh('/contents/' + path, { method: 'DELETE', body: JSON.stringify({ message: msg, sha }) });

// 저장할 때마다 바뀐 프로젝트에 수정시각 표시 → 몇 초 뒤 동기화
function touched() {
  if (!on() || quiet) return;
  const db = C.db(), F = st.files || {};
  let mark = false;
  db.projects.forEach(p => { const k = 'projects/' + p.id + '.json', hs = hashP(p); if (!F[k] || F[k].hash !== hs) { if (p._mh !== hs) { p._m = new Date().toISOString(); p._mh = hs; mark = true; } } });
  const mh = fnv(JSON.stringify(Object.assign(metaOf(db), { _m: undefined })));
  if (!F['meta.json'] || F['meta.json'].hash !== mh) { if (st.metaH !== mh) { st.metaM = new Date().toISOString(); st.metaH = mh; keep(); } }
  if (mark) { quiet = true; C.saveRaw(); quiet = false; }
  clearTimeout(timer); timer = setTimeout(() => sync(), 2500);
}
async function sync(manual) {
  if (!on()) return;
  if (busy) { again = true; return; }
  busy = true; status('동기화 중…');
  let changedLocal = false, conflicts = 0;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const db = C.db(), F = st.files = st.files || {};
        const remote = {}; (await list('projects')).forEach(f => { if (/\.json$/.test(f.name)) remote['projects/' + f.name] = f.sha; });
        (await list('')).forEach(f => { if (f.name === 'meta.json') remote['meta.json'] = f.sha; });
        const local = {}; db.projects.forEach(p => { local['projects/' + p.id + '.json'] = p; });
        // 프로젝트
        for (const path of new Set(Object.keys(remote).concat(Object.keys(local)).filter(k => k !== 'meta.json'))) {
          const rs = remote[path], p = local[path], kn = F[path];
          const localChanged = p && (!kn || hashP(p) !== kn.hash);
          if (rs && kn && rs === kn.sha) {   // 원격은 그대로
            if (!p) { await del(path, rs, '삭제 ' + path); delete F[path]; }
            else if (localChanged) { F[path] = { sha: await put(path, p, rs, p.name || path), hash: hashP(p) }; }
          } else if (rs) {   // 원격이 바뀌었거나 처음 봄
            const r = JSON.parse(await getRaw(path));
            if (!p) { db.projects.push(r); changedLocal = true; F[path] = { sha: rs, hash: hashP(r) }; }
            else if (!localChanged) { Object.keys(p).forEach(k => delete p[k]); Object.assign(p, r); changedLocal = true; F[path] = { sha: rs, hash: hashP(r) }; }
            else if (hashP(p) === hashP(r)) { F[path] = { sha: rs, hash: hashP(r) }; }
            else {   // 양쪽 다 고침 → 나중에 고친 쪽, 진 쪽은 이 기기에 보관
              conflicts++;
              const mine = (p._m || p.updated || '') >= (r._m || r.updated || '');
              stash(mine ? r : JSON.parse(JSON.stringify(p)));
              if (mine) F[path] = { sha: await put(path, p, rs, (p.name || path) + ' (충돌, 이 기기 판)'), hash: hashP(p) };
              else { Object.keys(p).forEach(k => delete p[k]); Object.assign(p, r); changedLocal = true; F[path] = { sha: rs, hash: hashP(r) }; }
            }
          } else if (p) {   // 원격에 없음
            if (kn && !localChanged) { db.projects.splice(db.projects.indexOf(p), 1); changedLocal = true; delete F[path]; }   // 다른 기기에서 지움
            else F[path] = { sha: await put(path, p, null, (p.name || path) + ' 추가'), hash: hashP(p) };
          } else delete F[path];
        }
        // 설정·공모·외주
        const m = metaOf(db), mh = fnv(JSON.stringify(Object.assign({}, m, { _m: undefined }))), kn = F['meta.json'], rs = remote['meta.json'];
        if (rs && kn && rs === kn.sha) { if (mh !== kn.hash) F['meta.json'] = { sha: await put('meta.json', m, rs, '설정'), hash: mh }; }
        else if (rs) {
          const r = JSON.parse(await getRaw('meta.json'));
          if (!kn || mh === kn.hash || (r._m || '') > (st.metaM || '')) { applyMeta(db, r); changedLocal = true; F['meta.json'] = { sha: rs, hash: fnv(JSON.stringify(Object.assign(metaOf(db), { _m: undefined }))) }; st.metaM = r._m || st.metaM; }
          else F['meta.json'] = { sha: await put('meta.json', m, rs, '설정'), hash: mh };
        } else F['meta.json'] = { sha: await put('meta.json', m, null, '설정'), hash: mh };
        break;
      } catch (e) { if (!e.race || attempt === 2) throw e; }
    }
    st.last = new Date().toISOString(); st.err = ''; keep();
    if (changedLocal) { quiet = true; C.saveRaw(); quiet = false; C.route(); }
    status();
    if (manual) C.toast(conflicts ? `동기화 완료 — 두 기기에서 같은 프로젝트를 고쳐 나중 것을 남겼습니다 (${conflicts}건, 이전 판은 이 기기에 보관)` : '동기화 완료');
  } catch (e) {
    st.err = e.message; keep(); status();
    if (manual || e.auth) C.toast('동기화 실패: ' + e.message);
  } finally {
    busy = false;
    if (again) { again = false; setTimeout(() => sync(), 500); }
  }
}
function stash(p) { try { const a = JSON.parse(localStorage.getItem('dls.sync.old') || '[]'); a.unshift({ at: new Date().toISOString(), p }); localStorage.setItem('dls.sync.old', JSON.stringify(a.slice(0, 10))); } catch (e) { /* */ } }
function status(msg) {
  const el = document.getElementById('syncfoot'); if (!el) return;
  el.textContent = !on() ? '자료는 이 기기에 저장' : msg || (st.err ? '동기화 오류 — 설정 확인' : st.last ? '동기화됨 ' + new Date(st.last).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '동기화 대기');
}
// 연결 코드: 저장소·토큰·만료일
const code = () => btoa(unescape(encodeURIComponent(JSON.stringify({ r: st.repo, t: st.token, e: st.exp || '' })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// 카톡 등으로 옮기면 줄바꿈·공백·링크 전체·앞뒤 글자가 섞이므로 코드 부분만 골라 푼다
function fromCode(c) {
  const raw = String(c || '').replace(/\s+/g, '');
  const cand = [];
  const m = raw.match(/pair=([A-Za-z0-9_-]+)/); if (m) cand.push(m[1]);
  (raw.match(/[A-Za-z0-9_-]{60,}/g) || []).forEach(x => cand.push(x));
  for (const x of cand) {
    try { let b = x.replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '='; const o = JSON.parse(decodeURIComponent(escape(atob(b)))); if (o.r && o.t) return o; } catch (e) { /* 다음 후보 */ }
  }
  return null;
}
function connect(o, mineFirst) {
  st = { repo: o.r, token: o.t, exp: o.e || '', files: {} };
  if (mineFirst) {   // 이 기기 내용을 최종으로: 같은 프로젝트는 이 기기 판이 이김
    const now = new Date().toISOString(), db = C.db();
    db.projects.forEach(p => { p._m = now; p._mh = hashP(p); });
    st.metaM = now; quiet = true; C.saveRaw(); quiet = false;
  }
  keep(); status();
  sync(true);
}
function daysLeft() { if (!st.exp) return null; return Math.ceil((new Date(st.exp) - new Date()) / 864e5); }
function nLocal() { try { return (C ? C.db().projects : (JSON.parse(localStorage.getItem('dls.v1') || '{}').projects || [])).length; } catch (e) { return 0; } }
function card() {
  if (!on()) return `<h3 style="font-size:17px;margin-top:20px">기기 동기화</h3>
    <p class="sample" style="margin:4px 0 8px">PC·노트북·아이패드·아이폰이 같은 프로젝트를 보게 합니다. 이미 연결된 기기에서 "다른 기기 연결" QR을 찍거나, 연결 코드를 붙여 넣으세요.</p>
    <div class="row" style="gap:6px;flex-wrap:wrap"><input class="fi" id="paircode" placeholder="연결 코드" style="flex:1;min-width:220px">${nLocal() ? '<button class="btn" data-sync="pair-mine">이 기기 내용을 최종으로 연결</button><button class="btn g" data-sync="pair">저장소 내용 받아 연결</button>' : '<button class="btn" data-sync="pair">연결</button>'}</div>
    ${nLocal() ? `<p class="sample" style="margin:6px 0 0">이 기기에 프로젝트 ${nLocal()}개가 있습니다. "이 기기 내용을 최종으로"를 고르면 다른 기기에서 고친 같은 프로젝트를 이 기기 판으로 덮어씁니다 (덮인 판은 그 기기에 보관). 이 기기에 없는 프로젝트는 받아옵니다.</p>` : ''}
    <details style="margin-top:8px"><summary class="sample">저장소·토큰 직접 입력</summary><div class="row" style="gap:6px;margin-top:6px"><input class="fi" id="syncrepo" placeholder="youngmin55-del/dls-data" value="youngmin55-del/dls-data"><input class="fi" id="synctok" type="password" placeholder="GitHub 토큰"><input class="fi" id="syncexp" type="date" title="토큰 만료일"><button class="btn g" data-sync="manual">연결</button></div></details>`;
  const d = daysLeft();
  return `<h3 style="font-size:17px;margin-top:20px">기기 동기화</h3>
    <p style="margin:4px 0 8px;font-size:14px">연결됨 · ${h(st.repo)} (비공개) · <span id="syncstat">${st.err ? '오류: ' + h(st.err) : st.last ? '마지막 ' + new Date(st.last).toLocaleString('ko-KR') : '아직 안 함'}</span>${d != null ? ` · 토큰 만료 ${h(st.exp)}${d <= 30 ? ` <b style="color:#b45309">(${d}일 남음 — 갱신 필요)</b>` : ''}` : ''}</p>
    <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn" data-sync="now">지금 동기화</button><button class="btn g" data-sync="qr">다른 기기 연결</button><button class="btn g" data-sync="off">이 기기 연결 끊기</button></div>
    <div id="syncqr"></div>
    <p class="sample" style="margin:8px 0 0">고치면 몇 초 뒤 자동으로 올리고, 앱을 열거나 다시 볼 때 받아옵니다. 두 기기에서 같은 프로젝트를 동시에 고치면 나중 것이 남고 앞의 것은 그 기기에 보관됩니다. 브이월드·공공데이터 인증키는 올리지 않으니 기기마다 한 번 넣어 주세요.</p>`;
}
function showQr() {
  const el = document.getElementById('syncqr'); if (!el) return;
  const url = location.origin + location.pathname + '#pair=' + code();
  let svg = '';
  if (g.qrcode) { const q = g.qrcode(0, 'L'); q.addData(url); q.make(); svg = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
  el.innerHTML = `<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-top:10px;padding:12px;border:1px solid var(--line);border-radius:10px"><div style="width:180px;background:#fff;padding:6px;border-radius:8px">${svg}</div><div style="flex:1;min-width:220px"><b>새 기기에서 이 QR을 카메라로 찍으면 연결됩니다.</b><p class="sample">QR을 못 찍으면 아래 코드를 복사해 새 기기의 설정 → 기기 동기화에 붙여 넣으세요. 이 코드는 비밀번호와 같으니 다른 사람에게 보내지 마세요.</p><div class="row" style="gap:6px"><input class="fi" readonly value="${h(code())}" style="flex:1"><button class="btn g" data-sync="copy">복사</button></div></div></div>`;
}
function init(ctx) {
  C = ctx;
  // QR 링크로 열림
  const m = location.hash.match(/^#pair=([\w-]+)/);
  if (m) { const o = fromCode(m[1]); history.replaceState(null, '', location.pathname + '#home'); if (o) { connect(o); C.toast('이 기기를 동기화에 연결했습니다'); } }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-sync]'); if (!b) return;
    const a = b.dataset.sync;
    if (a === 'pair' || a === 'pair-mine') { const o = fromCode((document.getElementById('paircode') || {}).value || ''); if (!o) return C.toast('연결 코드가 올바르지 않습니다'); connect(o, a === 'pair-mine'); C.route(); }
    if (a === 'manual') { const r = document.getElementById('syncrepo').value.trim(), t = document.getElementById('synctok').value.trim(), x = document.getElementById('syncexp').value; if (!/^[\w.-]+\/[\w.-]+$/.test(r) || !t) return C.toast('저장소와 토큰을 넣어 주세요'); connect({ r, t, e: x }); C.route(); }
    if (a === 'now') sync(true);
    if (a === 'qr') showQr();
    if (a === 'copy') {   // 클립보드 API가 막힌 브라우저는 선택 후 execCommand로
      const inp = document.querySelector('#syncqr input'), fallback = () => { if (inp) { inp.focus(); inp.select(); inp.setSelectionRange(0, 99999); } let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } C.toast(ok ? '연결 코드를 복사했습니다' : '자동 복사가 막혀 코드를 선택해 두었습니다 — Ctrl+C로 복사하세요'); };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(code()).then(() => C.toast('연결 코드를 복사했습니다'), fallback); else fallback();
    }
    if (a === 'off') { st = {}; keep(); status(); C.toast('이 기기의 동기화 연결을 끊었습니다 (자료는 이 기기에 그대로 남음)'); C.route(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && on() && (!st.last || Date.now() - new Date(st.last) > 15000)) sync(); });
  setInterval(() => { if (document.visibilityState === 'visible' && on()) sync(); }, 90000);
  status();
  if (on()) { sync(); const d = daysLeft(); if (d != null && d <= 30) setTimeout(() => C.toast(`동기화 토큰이 ${d}일 뒤 만료됩니다 — 설정에서 갱신하세요`), 3000); }
}
g.DLS = Object.assign(g.DLS || {}, { sync: { init, touched, sync, card, on, _st: () => st } });
})(typeof window !== 'undefined' ? window : globalThis);
