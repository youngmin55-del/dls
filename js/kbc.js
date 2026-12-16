// 한국건축규정 체크리스트(세움터 엑셀) 자동 작성
// 원본 xlsx 의 L(해당여부) · N(조항) 칸에 'C' 를 넣고 E·F(사전검토번호)를 비움. 나머지는 원본 그대로.
(function (g) {
'use strict';
const D = g.DLS;
const dec = new TextDecoder();

/* ---------- xlsx 읽기 ---------- */
async function unzip(buf) {
  const u = new Uint8Array(buf), v = new DataView(u.buffer, u.byteOffset, u.byteLength);
  let e = u.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('엑셀(xlsx) 파일이 아닙니다');
  const n = v.getUint16(e + 10, true);
  let p = v.getUint32(e + 16, true);
  const files = [];
  for (let i = 0; i < n; i++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = dec.decode(u.subarray(p + 46, p + 46 + nl));
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
    let data = u.subarray(start, start + size);
    if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    files.push([name, data]);
    p += 46 + nl + xl + cl;
  }
  return files;
}
const unx = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const texts = xml => unx((xml.match(/<t(?:\s[^>]*)?>[\s\S]*?<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join(''));
const CELL = /<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

async function parse(buf) {
  const files = await unzip(buf), get = n => { const f = files.find(x => x[0] === n); return f ? dec.decode(f[1]) : ''; };
  const sheetName = files.map(f => f[0]).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  if (!sheetName) throw new Error('시트를 찾지 못했습니다');
  const shared = (get('xl/sharedStrings.xml').match(/<si>[\s\S]*?<\/si>|<si\/>/g) || []).map(texts);
  const sheet = get(sheetName), rows = new Map();
  for (const m of sheet.matchAll(CELL)) {
    const [, col, r, attr, inner = ''] = m;
    const t = (attr.match(/\bt="(\w+)"/) || [])[1];
    const val = t === 'inlineStr' ? texts(inner) : (inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
    if (val == null) continue;
    if (!rows.has(+r)) rows.set(+r, {});
    rows.get(+r)[col] = t === 's' ? shared[+val] : unx(String(val));
  }
  const head = rows.get(1) || {};
  if (!/문항번호/.test(head.C || '') || !/해당여부/.test(head.L || '')) throw new Error('한국건축규정 체크리스트 양식이 아닙니다 (C열 문항번호, L열 해당여부체크)');
  const questions = new Map();
  [...rows.keys()].sort((a, b) => a - b).forEach(r => {
    if (r === 1) return;
    const x = rows.get(r), no = parseInt(x.C, 10);
    if (!no) return;
    if (!questions.has(no)) questions.set(no, { no, law: x.J || '', title: x.K || '', answers: [], rows: [] });
    const q = questions.get(no), ans = String(x.M || '').trim(), clause = String(x.O || '').trim();
    let a = q.answers.find(y => y.name === ans);
    if (!a) q.answers.push(a = { name: ans, clauses: [] });
    if (clause) a.clauses.push(clause);
    q.rows.push({ r, ans, clause });
  });
  return { files, sheetName, questions: [...questions.values()] };
}

/* ---------- 자동 판단 ---------- */
// 문항번호 -> [답, 상태]  상태: auto(계획에서 계산) | chk(확인 필요) | ''(직접 선택)
function decide(p, a, q) {
  const A = +p.area || 0, G = a.gfa, N = a.floors.length, H = a.height, need = a.parking.need;
  const roads = [p.roadS, p.roadN, p.roadE, p.roadW].map(Number).filter(v => v > 0);
  const green = /녹지/.test(p.zone), farm = /^(전|답|과|과수원)$/.test(String(p.jimok).trim()), grass = /초지|목장/.test(p.jimok || '');
  const yn = (c, st) => [c ? '대상' : '비대상', st || 'auto'];
  const ok = c => [c ? '적합' : '부적합', 'auto'];
  const NA = ['대상법규아님', 'auto'], NAc = ['대상법규아님', 'chk'], OK = ['적합', 'chk'];
  const map = {
    3: ['대상', 'chk'], 4: OK, 5: OK,
    10: green ? ['비대상', 'chk'] : yn(A >= 200),
    13: ['대상', 'auto'], 14: ok(roads.some(w => w >= 2)),
    15: roads.some(w => w < 4) ? ['특수대상', 'chk'] : ['일반대상', 'auto'], 16: OK, 17: OK, 18: OK,
    19: yn(N >= 3, 'chk'), 20: yn(G > 1000),
    28: NAc, 29: NAc, 31: NAc, 33: OK, 34: NAc, 35: NAc, 36: NAc,
    37: D.sunApplies(p.zone) ? ['대상(적합)', 'auto'] : ['비대상', 'auto'],
    38: NAc, 39: NAc, 40: NAc, 41: OK,
    42: yn(N >= 6 && G >= 2000), 43: H > 31 ? ['대상', 'auto'] : NA, 44: N >= 30 ? ['', ''] : NA,
    45: ['대상(적합)', 'chk'], 46: OK, 49: H >= 60 ? ['', ''] : NA,
    52: yn(G >= 500), 53: ['해당없음', 'chk'], 57: ['해당없음', 'chk'], 58: ['해당없음', 'chk'],
    75: ['대상', 'chk'], 76: ['대상', 'chk'], 77: OK, 78: NAc,
    79: ['비대상', 'chk'], 80: ['비대상', 'chk'],
    85: yn(need * 0.1 >= 5, 'chk'), 86: OK, 87: OK, 89: yn(need >= 10, 'chk'),
    91: need > 0 ? OK : NAc, 107: yn(need >= 50, 'chk'),
    109: OK, 110: N >= 2 || G >= 200 ? ['대상(내진성능 확인)', 'auto'] : ['비대상', 'chk'],
    135: ['승인대상', 'chk'],
    160: ok(a.bcr <= a.maxBcr + 0.05), 162: ok(a.far <= a.maxFar + 0.05),
    251: ['해당없음', 'chk'], 252: NAc
  };
  if (map[q.no]) return map[q.no];
  // 그 밖의 특별법: 지역·지목에 걸리면 직접 선택, 아니면 '대상법규아님'(지정구역 확인)
  if (green && [113, 170, 171].includes(q.no)) return ['', ''];
  if (farm && [116, 117, 118, 201, 202].includes(q.no)) return ['', ''];
  if (grass && [141, 142, 143].includes(q.no)) return ['', ''];
  return NAc;
}
const norm = s => String(s).replace(/\s/g, '');
function match(q, want) {
  if (!want) return null;
  const w = norm(want);
  return q.answers.find(x => norm(x.name) === w) || q.answers.find(x => norm(x.name).startsWith(w + '(')) || null;
}
// 화면·출력용: 문항별 선택 결과
function plan(p, a, doc) {
  const over = p.kb || {};
  return doc.questions.map(q => {
    const [want, st] = decide(p, a, q);
    const user = over[q.no] != null ? q.answers.find(x => x.name === over[q.no]) : null;
    const sel = over[q.no] === '' ? null : user || match(q, want);
    return { q, sel, state: over[q.no] != null ? (sel ? 'user' : '') : sel ? st : '', clauses: ((p.kbN || {})[q.no] || []).filter(c => sel && sel.clauses.includes(c)) };
  });
}

/* ---------- 쓰기 ---------- */
function fill(doc, rows) {
  const marks = new Map(); // 행 -> {L, N}
  rows.forEach(x => x.q.rows.forEach(row => {
    const hit = x.sel && row.ans === x.sel.name;
    marks.set(row.r, { L: !!hit, N: !!(hit && row.clause && x.clauses.includes(row.clause)) });
  }));
  const file = doc.files.find(f => f[0] === doc.sheetName);
  const xml = dec.decode(file[1]).replace(/<row r="(\d+)"([^>]*)>([\s\S]*?)<\/row>/g, (all, r, attr, inner) => {
    const m = marks.get(+r);
    if (!m) return all;
    const set = (col, on) => {
      const re = new RegExp(`<c r="${col}${r}"([^>]*?)(?:/>|>[\\s\\S]*?</c>)`);
      const found = inner.match(re);
      const style = found ? (found[1].match(/\ss="\d+"/) || [''])[0] : '';
      const cell = on ? `<c r="${col}${r}"${style} t="inlineStr"><is><t>C</t></is></c>` : `<c r="${col}${r}"${style}/>`;
      if (found) { inner = inner.replace(re, cell); return; }
      if (!on) return;
      // 열 순서 유지: 뒤 열 앞에 끼워 넣음
      const after = [...inner.matchAll(/<c r="([A-Z]+)\d+"/g)].find(c => c[1].length > col.length || (c[1].length === col.length && c[1] > col));
      inner = after ? inner.slice(0, after.index) + cell + inner.slice(after.index) : inner + cell;
    };
    set('E', false); set('F', false); set('L', m.L); set('N', m.N);
    return `<row r="${r}"${attr}>${inner}</row>`;
  });
  return D.zip(doc.files.map(f => f[0] === doc.sheetName ? [f[0], xml] : f));
}

D.kbc = { unzip, parse, decide, plan, fill };
})(typeof window !== 'undefined' ? window : globalThis);
