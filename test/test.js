// node test/test.js [출력폴더]
require('../js/rules.js'); require('../js/calc.js'); require('../js/export.js'); require('../js/hwpx-base.js'); require('../js/report.js'); require('../js/company.js'); require('../js/diagram.js'); require('../js/kbc.js');
const fs = require('fs'), path = require('path'), assert = require('assert'), D = globalThis.DLS;
const out = process.argv[2] || require('os').tmpdir();
let n = 0;
for (const zone of Object.keys(D.ZONES)) for (const [width, depth, area] of [[16.5, 20, 330], [8, 10, 80], [40, 30, 1200], [30, 11, 330]]) for (const roadN of [0, 6]) {
  const p = D.newProject({ zone, width, depth, area, roadN, maxFloors: 15 });
  for (const a of D.alts(p, {})) {
    n++;
    assert(a.bcr <= a.maxBcr + 0.1, `건폐율 초과 ${zone} ${area} ${a.name} ${a.bcr}`);
    assert(a.far <= a.maxFar + 0.1, `용적률 초과 ${zone} ${area} ${a.name} ${a.far}`);
    for (const f of a.floors) for (const r of f.rects) {
      assert(r[0] >= a.env.x0 - 1e-6 && r[2] <= a.env.x1 + 1e-6 && r[3] <= a.env.y1 + 1e-6 && r[1] >= a.env.y0 - 1e-6, `이격 위반 ${zone} ${area} ${a.name} ${r}`);
      if (D.sunApplies(zone)) assert(a.env.s.d + roadN - r[3] >= D.sunSetback(f.z1) - 1e-6, `일조 위반 ${zone} ${a.name} ${f.f}F`);
    }
    const c = D.costs(p, a, {}); assert(Number.isFinite(c.total));
    D.lawRows(p, a);
  }
}
const p = D.newProject({ name: '시험 <근생> & "주택"', addr: '부산 수영구 민락동 113-21' });
const alts = D.alts(p, {}), alt = alts[0], c = { alts, alt, law: D.lawRows(p, alt), cost: D.costs(p, alt, {}), sch: D.schedule(p, alt) };
const s = { office: '디엘에스건축사사무소', architect: '이영민' };
fs.writeFileSync(path.join(out, 't.xlsx'), D.xlsx(D.report.sheets(p, c, s)));
fs.writeFileSync(path.join(out, 't.hwpx'), D.hwpx(D.report.blocks(p, c, s)));
fs.writeFileSync(path.join(out, 't.dxf'), D.dxf(p, alts));
fs.writeFileSync(path.join(out, 't.rb'), D.ruby(p, alts, 'all'));
const e = D.estimate(Object.assign({}, p, { est: { amounts: [1500000, 25000000, 7000000, 1500000, 2000000] } }), 0);
assert.strictEqual(e.quote, 40700000); // 회사 견적서 계산과 일치
fs.writeFileSync(path.join(out, 'e.xlsx'), D.xlsx(D.report.estimateSheets(p, e, s)));
fs.writeFileSync(path.join(out, 'e.hwpx'), D.hwpx(D.report.estimateBlocks(p, e, s)));
assert.strictEqual(D.zoneLimit('제2종일반주거지역', 1000)[1], 220); assert.strictEqual(D.zoneLimit('제2종일반주거지역', 1941)[1], 200);
const bd = D.company.breakdown(7453792, []);
assert.strictEqual(bd.items.reduce((t, x) => t + x.amount, 0) + bd.over + bd.vat, 7453792);
assert(Math.abs(bd.items[1].amount - 1282054) <= 1, '회사 시트 골조공사와 일치 ' + bd.items[1].amount);
// 원문 대조 값
const q = (use, area, extra) => D.alts(D.newProject(Object.assign({ use1: use, use2: use, useTop: use, area, width: 20, depth: area / 20, maxFloors: 1, zone: '일반상업지역' }, extra)), {})[0];
const h1 = q('단독주택', 500); assert.strictEqual(h1.parking.need, h1.gfa <= 180 ? 1 : Math.floor(1 + (h1.gfa - 180) / 120 + 0.5), '단독주택 주차');
assert.strictEqual(q('다가구주택', 400, { units: 5, unitArea: 28 }).parking.need, 3, '다가구 30㎡ 이하 세대당 0.5대');
assert(D.alts(D.newProject({ zone: '제1종일반주거지역', maxFloors: 10 }), {}).every(x => x.floors.length <= 4), '1종일반 4층 이하');
assert.strictEqual(D.sunSetback(12, 'busan'), 6); assert.strictEqual(D.sunSetback(12, 'relaxed'), 5);
assert(D.alts(D.newProject({ plan: { far: '100', floors: '2' } }), {}).every(x => x.far <= 100.1 && x.floors.length <= 2), '지구단위 지침 우선');
assert.strictEqual(D.rules.permit('제2종일반주거지역', '숙박시설')[0], 'no');
const comps = D.company.parsePaste('지역\t공모명\t주용도\t등록일\t제출일\n경주\t남경주\t운동\t12월8일~12월12일\t2월2일\t2월11일', 2026);
assert.strictEqual(comps.length, 1); assert.strictEqual(comps[0].reg, '2025-12-08'); assert.strictEqual(comps[0].submit, '2026-02-02');
assert(!/NaN|undefined/.test(D.diagram.process(p, alt) + D.diagram.zoning(p, alt) + JSON.stringify(D.company.review(p, alt))));
fs.writeFileSync(path.join(out, 'rv.xlsx'), D.xlsx([D.company.reviewSheet(p, alt)]));
fs.writeFileSync(path.join(out, 'rv.hwpx'), D.hwpx(D.company.reviewBlocks(p, alt, s)));
fs.writeFileSync(path.join(out, 'bd.xlsx'), D.xlsx([D.company.breakdownSheet(p, bd, alt.gfa)]));
fs.writeFileSync(path.join(out, 'ck.xlsx'), D.xlsx(D.company.compChecklist(comps[0])));
// 체크리스트: 원본이 있으면(내 PC) 작성 후 다시 읽어 선택값 확인
(async () => {
  const dir = path.join(__dirname, '..', '정보자료', '한국건축규정');
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.xlsx'))) {
    const b = fs.readFileSync(path.join(dir, f)), doc = await D.kbc.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    const rows = D.kbc.plan(p, alt, doc), x = D.kbc.fill(doc, rows);
    fs.writeFileSync(path.join(out, f.includes('다가구') ? 'kb_d.xlsx' : 'kb_g.xlsx'), x);
    const again = await D.kbc.parse(x.buffer);
    assert.strictEqual(again.questions.length, doc.questions.length);
    console.log(f, '문항', rows.length, '자동', rows.filter(r => r.state === 'auto').length, '확인', rows.filter(r => r.state === 'chk').length, '미선택', rows.filter(r => !r.sel).map(r => r.q.no + ':' + r.q.title.slice(0, 12)).join(',') || 0);
  }
})().catch(e => { console.error(e); process.exit(1); });
console.log('OK', n, '개 조합');
for (const a of alts) console.log(a.name, 'BCR', a.bcr, 'FAR', a.far, 'GFA', a.gfa, a.floors.length + 'F', 'H', a.height, 'P', a.parking.cap + '/' + a.parking.need);
