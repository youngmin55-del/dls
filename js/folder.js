// 기본 작업 폴더 (D:\01 Projects) 연결 — 해당 프로젝트 폴더 안 "검토" 폴더에 자동 저장
// 폴더 규칙: D:\01 Projects\<분류>\<연도>년\<번호> <시군구 동 지번(설명)>
// PC 크롬·엣지 전용(File System Access). 다른 기기는 일반 내려받기.
(function (g) {
'use strict';
const DB = 'dls-folder', ST = 'h', SUB = '검토', NEW_CAT = '02 계획프로젝트';
let root = null, label = '';
const supported = () => typeof g.showDirectoryPicker === 'function';
const idb = mode => new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST);
  r.onsuccess = () => ok(r.result.transaction(ST, mode).objectStore(ST));
  r.onerror = () => no(r.error);
});
const put = v => idb('readwrite').then(s => new Promise(ok => { const q = s.put(v, 'root'); q.onsuccess = q.onerror = () => ok(); }));
const get = () => idb('readonly').then(s => new Promise(ok => { const q = s.get('root'); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); })).catch(() => null);

async function restore() { if (!supported()) return; root = await get(); label = root ? root.name : ''; }
async function connect() {
  if (!supported()) throw new Error('이 브라우저는 폴더 저장을 지원하지 않습니다 (PC 크롬·엣지에서 가능)');
  const h = await g.showDirectoryPicker({ id: 'dls-projects', mode: 'readwrite' });
  root = h; label = h.name; await put(h);
}
async function forget() { root = null; label = ''; await put(null); }
const safe = s => String(s || '').replace(/[\\/:*?"<>|]+/g, '_').replace(/[\s.]+$/g, '').slice(0, 100) || '기타';

// 주소에서 동(읍·면·리·가)과 지번
function keyOf(addr) {
  const m = [...String(addr || '').matchAll(/(\S+?(?:동|읍|면|리|가))\s+(?:산\s*)?(\d+(?:-\d+)?)/g)].pop();
  return m ? { dong: m[1], jibun: m[2] } : null;
}
const shortAddr = addr => String(addr || '').replace(/^(부산광역시|부산시|부산|서울특별시|서울|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|강원도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도)\s+/, '').trim();
const hasJibun = (name, j) => new RegExp(`(^|[^\\d-])${j.replace('-', '\\-')}(?![\\d-])`).test(name);

async function dirs(h) { const out = []; for await (const [n, e] of h.entries()) if (e.kind === 'directory') out.push([n, e]); return out; }

// 분류 > 연도 > 프로젝트 순으로 찾는다. 계획프로젝트, 최근 연도를 우선.
async function findProject(p) {
  const k = keyOf(p.addr);
  if (!k) return null;
  const hits = [];
  for (const [cat, ch] of await dirs(root)) {
    for (const [yr, yh] of await dirs(ch)) {
      const ym = yr.match(/^(\d{4})/);
      const scan = ym ? await dirs(yh) : [[yr, yh]];
      for (const [n, h] of scan) {
        if (!hasJibun(n, k.jibun) || !n.includes(k.dong.replace(/\d+동$/, '').slice(0, 2))) continue;
        hits.push({ path: ym ? [cat, yr, n] : [cat, n], h, score: (cat === NEW_CAT ? 100 : 0) + (ym ? +ym[1] - 2000 : 0) + (n.includes(k.dong) ? 5 : 0) });
      }
    }
  }
  hits.sort((a, b) => b.score - a.score);
  return hits[0] || null;
}

async function createProject(p) {
  const cat = await root.getDirectoryHandle(NEW_CAT, { create: true });
  const yr = `${new Date().getFullYear()}년`;
  const yh = await cat.getDirectoryHandle(yr, { create: true });
  let max = 0;
  for (const [n] of await dirs(yh)) { const m = n.match(/^(\d+)\s/); if (m) max = Math.max(max, +m[1]); }
  const name = safe(`${String(max + 1).padStart(2, '0')} ${shortAddr(p.addr) || p.name}`);
  return { path: [NEW_CAT, yr, name], h: await yh.getDirectoryHandle(name, { create: true }) };
}

// 연결한 폴더가 D:\01 Projects 가 아니라 프로젝트 폴더 하나일 때: 그 폴더를 프로젝트 폴더로 쓴다
const isProjectsRoot = () => !!root && /projects/i.test(root.name);
function rootIsProject(p) {
  const k = keyOf(p.addr);
  return !!(root && k && !isProjectsRoot() && hasJibun(root.name, k.jibun));
}
async function projectDir(p) {
  if (rootIsProject(p)) return { path: [], h: root };
  // 저장해 둔 경로가 있으면 그대로
  if (Array.isArray(p.folderPath) && p.folderPath.length) {
    try { let h = root; for (const n of p.folderPath) h = await h.getDirectoryHandle(n); return { path: p.folderPath, h }; } catch (e) { /* 옮겨졌으면 다시 찾기 */ }
  }
  return (await findProject(p)) || (await createProject(p));
}

// 성공하면 저장 경로 문자열, 아니면 null (→ 일반 내려받기)
async function write(name, data, type, project, saveProject) {
  if (!root) return null;
  try {
    let perm = await root.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') perm = await root.requestPermission({ mode: 'readwrite' });
    if (perm !== 'granted') return null;
    let dir, path;
    if (project && project.addr) {
      const pd = await projectDir(project);
      if (JSON.stringify(project.folderPath) !== JSON.stringify(pd.path)) { project.folderPath = pd.path; if (saveProject) saveProject(); }
      dir = await pd.h.getDirectoryHandle(SUB, { create: true }); path = [...pd.path, SUB];
    } else { dir = await root.getDirectoryHandle('00 디엘에스 설계도구', { create: true }); path = ['00 디엘에스 설계도구']; }
    const fh = await dir.getFileHandle(safe(name), { create: true });
    const w = await fh.createWritable();
    await w.write(data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' }));
    await w.close();
    return [root.name, ...path, safe(name)].join('\\');
  } catch (e) { return null; }
}

async function dirPath(project, saveProject) {
  if (!root || !project || !project.addr) return null;
  try {
    let perm = await root.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') perm = await root.requestPermission({ mode: 'readwrite' });
    if (perm !== 'granted') return null;
    const pd = await projectDir(project);
    if (JSON.stringify(project.folderPath) !== JSON.stringify(pd.path)) { project.folderPath = pd.path; if (saveProject) saveProject(); }
    await pd.h.getDirectoryHandle(SUB, { create: true });
    // 스케치업에 넘길 전체 경로는 D:\01 Projects 를 연결했을 때만 알 수 있다
    if (!isProjectsRoot()) return null;
    return [...pd.path, SUB];
  } catch (e) { return null; }
}
const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function card() {
  return `<div class="card" style="margin-top:14px"><h3 style="font-size:17px">기본 작업 폴더</h3>
   <p style="color:var(--sub);margin:6px 0 10px;font-size:13.5px">연결하면 출력 파일이 해당 프로젝트 폴더 안 <b>검토</b> 폴더에 바로 저장됩니다. 지번으로 <b>${label ? h(label) : 'D:\\01 Projects'}\\분류\\연도\\번호 동 지번</b> 폴더를 찾고(계획프로젝트·최근 연도 우선), 없으면 02 계획프로젝트\\올해\\다음 번호로 새로 만듭니다.</p>
   <p style="color:var(--sub);margin:0 0 10px;font-size:13.5px">스케치업 버튼은 스크립트를 내려받고, 켜져 있는 스케치업(DLS 기획설계 확장 설치됨)이 몇 초 안에 이 검토 폴더에 <b>.skp</b> 로 저장합니다.</p>
   ${supported() ? `<div class="row"><button class="btn${label ? ' g' : ''}" data-fd="connect">${label ? '다른 폴더로 바꾸기' : 'D:\\01 Projects 연결'}</button>${label ? `<span class="chip ok" style="align-self:center">연결됨 · ${h(label)}</span><button class="btn g" data-fd="forget">연결 해제</button>` : ''}</div>`
    : '<p class="sample" style="margin:0">이 기기에서는 내려받기 폴더에 저장됩니다. 폴더 연결은 PC의 크롬·엣지에서 할 수 있습니다.</p>'}${warn()}</div>`;
}
const warn = () => (root && !/projects/i.test(root.name) ? `<p class="sample" style="margin:10px 0 0;color:#f2c46b">지금 연결된 폴더는 <b>${h(root.name)}</b> 입니다. <b>D:\\01 Projects</b> 폴더 자체를 연결해야 모든 프로젝트의 검토 폴더를 찾고, 스케치업 파일도 검토 폴더에 저장됩니다.</p>` : '');
const pathLine = p => (Array.isArray(p.folderPath) && p.folderPath.length ? `${label || 'D:\\01 Projects'}\\${p.folderPath.join('\\')}\\${SUB}` : '');

function init(ctx) {
  restore().then(() => ctx.route());
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-fd]'); if (!el) return;
    if (el.dataset.fd === 'connect') connect().then(() => { ctx.toast(`작업 폴더 연결: ${label}`); ctx.route(); }).catch(err => { if (err && err.name !== 'AbortError') ctx.toast(err.message || '폴더를 연결하지 못했습니다'); });
    else if (el.dataset.fd === 'forget') forget().then(() => { ctx.toast('작업 폴더 연결을 해제했습니다'); ctx.route(); });
    else if (el.dataset.fd === 'reset') { const p = ctx.current(); if (p) { p.folderPath = null; ctx.save(); ctx.toast('다음 저장 때 폴더를 다시 찾습니다'); ctx.route(); } }
  });
}

g.DLS = Object.assign(g.DLS || {}, { folder: { init, write, dirPath, card, pathLine, keyOf, connected: () => !!root } });
})(typeof window !== 'undefined' ? window : globalThis);
