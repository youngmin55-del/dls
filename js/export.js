// 출력 모듈: ZIP, XLSX, HWPX, DXF, 스케치업 루비(.rb). 외부 라이브러리 없음.
(function (g) {
'use strict';
const enc = new TextEncoder();
const x = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

// 무압축 ZIP. files: [[이름, 문자열|Uint8Array]]
function zip(files) {
  const parts = [], central = [];
  let off = 0;
  const head = (len, fill) => { const b = new Uint8Array(len), v = new DataView(b.buffer); let p = 0; fill({ u2: n => { v.setUint16(p, n, true); p += 2; }, u4: n => { v.setUint32(p, n >>> 0, true); p += 4; } }); return b; };
  const now = new Date();
  const dt = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dd = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const [name, data] of files) {
    const n = enc.encode(name), d = typeof data === 'string' ? enc.encode(data) : data, c = crc32(d);
    const local = head(30, w => { w.u4(0x04034b50); w.u2(20); w.u2(0x800); w.u2(0); w.u2(dt); w.u2(dd); w.u4(c); w.u4(d.length); w.u4(d.length); w.u2(n.length); w.u2(0); });
    central.push(head(46, w => { w.u4(0x02014b50); w.u2(20); w.u2(20); w.u2(0x800); w.u2(0); w.u2(dt); w.u2(dd); w.u4(c); w.u4(d.length); w.u4(d.length); w.u2(n.length); w.u2(0); w.u2(0); w.u2(0); w.u2(0); w.u4(0); w.u4(off); }), n);
    parts.push(local, n, d);
    off += 30 + n.length + d.length;
  }
  const size = central.reduce((a, b) => a + b.length, 0);
  parts.push(...central, head(22, w => { w.u4(0x06054b50); w.u2(0); w.u2(0); w.u2(files.length); w.u2(files.length); w.u4(size); w.u4(off); w.u2(0); }));
  const out = new Uint8Array(parts.reduce((a, b) => a + b.length, 0));
  let p = 0; for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}

/* ---------- XLSX ---------- */
const colName = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
// sheets: [{name, title, widths:[], head:[], rows:[[]]}]
function xlsx(sheets) {
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const cell = (r, c, v, s) => {
    const ref = colName(c) + r;
    if (v && typeof v === 'object') {
      const st = Number.isInteger(v.v) || v.v == null ? 4 : 5;
      return v.f ? `<c r="${ref}" s="${st}"><f>${x(v.f)}</f>${v.v == null ? '' : `<v>${v.v}</v>`}</c>` : `<c r="${ref}" s="${st}"><v>${v.v}</v></c>`;
    }
    if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}" s="${s === 3 ? (Number.isInteger(v) ? 4 : 5) : s}"><v>${v}</v></c>`;
    return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  };
  const sheet = sh => {
    const rows = [`<row r="1" ht="24" customHeight="1">${cell(1, 0, sh.title, 1)}</row>`];
    let r = 3;
    (sh.pre || []).forEach(row => { rows.push(`<row r="${r}">${row.map((v, c) => cell(r, c, v, 0)).join('')}</row>`); r++; });
    if (sh.pre) r++;
    rows.push(`<row r="${r}">${sh.head.map((v, c) => cell(r, c, v, 2)).join('')}</row>`);
    sh.rows.forEach(row => {
      r++;
      const lines = Math.max(1, ...row.map((v, c) => typeof v === 'string' ? v.split('\n').reduce((t, l) => t + Math.max(1, Math.ceil(l.length * 1.7 / (sh.widths[c] || 10))), 0) : 1));
      rows.push(`<row r="${r}"${lines > 1 ? ` ht="${Math.min(300, lines * 15 + 3)}" customHeight="1"` : ''}>${row.map((v, c) => cell(r, c, v, 3)).join('')}</row>`);
    });
    return `${decl}<worksheet xmlns="${NS}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetFormatPr defaultRowHeight="18"/><cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
  };
  const border = '<border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/><diagonal/></border>';
  const al = '<alignment vertical="center" wrapText="1"/>';
  const styles = `${decl}<styleSheet xmlns="${NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.0"/></numFmts><fonts count="3"><font><sz val="10"/><name val="맑은 고딕"/></font><font><b/><sz val="15"/><name val="맑은 고딕"/></font><font><b/><sz val="10"/><name val="맑은 고딕"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDDE8EE"/></patternFill></fill></fills><borders count="2"><border/>${border}</borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6"><xf/><xf fontId="1" applyFont="1"/><xf fontId="2" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al}</xf><xf borderId="1" applyBorder="1" applyAlignment="1">${al}</xf><xf numFmtId="3" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1">${al}</xf><xf numFmtId="164" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1">${al}</xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const rel = (id, type, target) => `<Relationship Id="rId${id}" Type="${R}/${type}" Target="${target}"/>`;
  const rels = body => `${decl}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${body}</Relationships>`;
  const ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  return zip([
    ['[Content_Types].xml', `${decl}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${ct}worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', rels(rel(1, 'officeDocument', 'xl/workbook.xml'))],
    ['xl/workbook.xml', `${decl}<workbook xmlns="${NS}" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', rels(sheets.map((_, i) => rel(i + 1, 'worksheet', `worksheets/sheet${i + 1}.xml`)).join('') + rel(sheets.length + 1, 'styles', 'styles.xml'))],
    ['xl/styles.xml', styles],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet(s)])
  ]);
}

/* ---------- HWPX ---------- */
// blocks: {t:'title'|'h'|'p', text} | {t:'table', widths:[비율], head:[], rows:[[]]}
function hwpx(blocks) {
  const B = g.HWPX_BASE, W = 42520;
  let pid = 1, tid = 1000;
  const run = (text, ch) => `<hp:run charPrIDRef="${ch}"><hp:t>${x(text)}</hp:t></hp:run>`;
  const para = (inner, brk) => `<hp:p id="${pid++}" paraPrIDRef="0" styleIDRef="0" pageBreak="${brk ? 1 : 0}" columnBreak="0" merged="0">${inner}</hp:p>`;
  const table = b => {
    const sum = b.widths.reduce((a, v) => a + v, 0), ws = b.widths.map(v => Math.floor(W * v / sum));
    const all = [b.head, ...b.rows], H = 1800;
    const cell = (v, r, c) => `<hp:tc name="" header="${r === 0 ? 1 : 0}" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="${r === 0 ? 4 : 3}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${String(v).split('\n').map(l => para(run(l, 0))).join('')}</hp:subList><hp:cellAddr colAddr="${c}" rowAddr="${r}"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="${ws[c]}" height="${H}"/><hp:cellMargin left="510" right="510" top="141" bottom="141"/></hp:tc>`;
    const tbl = `<hp:tbl id="${tid++}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${all.length}" colCnt="${ws.length}" cellSpacing="0" borderFillIDRef="3" noAdjust="0"><hp:sz width="${W}" widthRelTo="ABSOLUTE" height="${H * all.length}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="141" bottom="141"/><hp:inMargin left="510" right="510" top="141" bottom="141"/>${all.map((row, r) => `<hp:tr>${row.map((v, c) => cell(v, r, c)).join('')}</hp:tr>`).join('')}</hp:tbl>`;
    return para(`<hp:run charPrIDRef="0">${tbl}<hp:t/></hp:run>`);
  };
  const body = blocks.map(b => b.t === 'table' ? table(b) : para(run(b.text, b.t === 'title' ? 7 : b.t === 'h' ? 8 : 0), b.brk));
  const first = `<hp:p id="0" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">${B.firstRun}</hp:p>`;
  const plain = blocks.map(b => b.t === 'table' ? [b.head, ...b.rows].map(r => r.join('\t')).join('\r\n') : b.text).join('\r\n');
  const order = ['version.xml', 'Contents/header.xml'];
  return zip([['mimetype', 'application/hwp+zip'], ...order.map(n => [n, B[n]]),
    ['Contents/section0.xml', B.secOpen + first + body.join('') + '</hs:sec>'],
    ['Preview/PrvText.txt', plain.slice(0, 1000)],
    ...['settings.xml', 'META-INF/container.rdf', 'Contents/content.hpf', 'META-INF/container.xml', 'META-INF/manifest.xml'].map(n => [n, B[n].replace(/<opf:item[^>]*PrvImage[^>]*\/>/g, '').replace(/<[\w:]*rootfile [^>]*PrvImage[^>]*\/>/g, '')])
  ]);
}

/* ---------- DXF (R12, 단위 m) ---------- */
const uni = s => String(s).replace(/[^\x20-\x7e]/g, c => '\\U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'));
function dxf(p, alts) {
  const out = [];
  const w = (...a) => { for (let i = 0; i < a.length; i += 2) out.push(a[i], a[i + 1]); };
  const layers = [['SITE', 3], ['ROAD', 8], ['SETBACK', 1], ['BUILDING', 4], ['UPPER', 6], ['PARKING', 2], ['TEXT', 7]];
  w(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 6, 0, 'ENDSEC');
  w(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, layers.length);
  layers.forEach(([n, c]) => w(0, 'LAYER', 2, n, 70, 0, 62, c, 6, 'CONTINUOUS'));
  w(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  const n3 = v => (Math.round(v * 1000) / 1000).toString();
  const poly = (layer, pts) => { w(0, 'POLYLINE', 8, layer, 66, 1, 70, 1, 10, 0, 20, 0, 30, 0); pts.forEach(q => w(0, 'VERTEX', 8, layer, 10, n3(q[0]), 20, n3(q[1]), 30, 0)); w(0, 'SEQEND', 8, layer); };
  const rect = (layer, r, dx) => poly(layer, [[r[0] + dx, r[1]], [r[2] + dx, r[1]], [r[2] + dx, r[3]], [r[0] + dx, r[3]]]);
  const text = (s, px, py, h) => w(0, 'TEXT', 8, 'TEXT', 10, n3(px), 20, n3(py), 30, 0, 40, h, 1, uni(s));
  const s = alts[0].env.s;
  const gap = spanX(p, s);
  const site = sitePolygon(p, s), rp = roadPolys(p);
  alts.forEach((a, i) => {
    const dx = i * gap;
    poly('SITE', site.map(q => [q[0] + dx, q[1]]));
    if (rp) rp.forEach(pts => poly('ROAD', pts.map(q => [q[0] + dx, q[1]]))); else roads(p, s).forEach(r => rect('ROAD', r.rect, dx));
    const e = a.env;
    rect('SETBACK', [e.x0, e.y0, e.x1, e.y1], dx);
    if (a.footPolys) {
      a.footPolys.forEach(P4 => poly('BUILDING', P4.concat([P4[0]]).map(q => [q[0] + dx, q[1]])));
      (a.blds || []).forEach(B => { poly('UPPER', B.poly.concat([B.poly[0]]).map(q => [q[0] + dx, q[1]])); const cx = B.poly.reduce((t, q) => t + q[0], 0) / 4 + dx, cy = B.poly.reduce((t, q) => t + q[1], 0) / 4; text(`${B.name} ${B.n}F`, cx - 3, cy, 1.2); });
    } else {
      a.foot.forEach(r => rect('BUILDING', r, dx));
      if (a.floors.length > 1) a.floors[a.floors.length - 1].rects.forEach(r => rect('UPPER', r, dx));
    }
    a.parking.stalls.forEach(r => rect('PARKING', r, dx));
    text(a.name, dx, s.d + (+p.roadN || 0) + 3, 1);
    text(`건폐율 ${a.bcr}% / 용적률 ${a.far}% / ${a.floors.length}층 / 주차 ${a.parking.cap}대(필요 ${a.parking.need})`, dx, s.d + (+p.roadN || 0) + 1.4, 0.6);
    text('N', dx + s.w + 1, s.d, 1.2);
  });
  text(`${p.addr}  대지면적 ${p.area}㎡  ${p.zone}`, 0, -(+p.roadS || 0) - 3, 0.8);
  w(0, 'ENDSEC', 0, 'EOF');
  return out.join('\r\n') + '\r\n';
}

// 대지 외곽선 (지적 형상이 있으면 면적에 맞춰 축척)
function sitePolygon(p, s) {
  if (p.fit && p.polygon && p.polygon.length > 2 && g.DLS.sitegeo) return g.DLS.sitegeo.shift(p, [p.polygon])[0];
  if (p.polygon && p.polygon.length > 2) {
    const xs = p.polygon.map(q => q[0]), ys = p.polygon.map(q => q[1]);
    const mx = Math.min(...xs), my = Math.min(...ys), kx = s.w / (Math.max(...xs) - mx), ky = s.d / (Math.max(...ys) - my);
    return p.polygon.map(q => [(q[0] - mx) * kx, (q[1] - my) * ky]);
  }
  return [[0, 0], [s.w, 0], [s.w, s.d], [0, s.d]];
}
function roadPolys(p) { return p.fit && p.roadPolys && p.roadPolys.length && g.DLS.sitegeo ? g.DLS.sitegeo.shift(p, p.roadPolys) : null; }
// 배치도 여러 안을 옆으로 늘어놓을 간격: 대지 다각형까지 포함
function spanX(p, s) { const xs = sitePolygon(p, s).map(q => q[0]).concat([0, s.w]); return Math.max(...xs) - Math.min(...xs) + (+p.roadE || 0) + (+p.roadW || 0) + 8; }
function roads(p, s) {
  const S = +p.roadS || 0, N = +p.roadN || 0, E = +p.roadE || 0, W = +p.roadW || 0, o = [];
  if (S) o.push({ label: `남측 도로 ${S}m`, rect: [-W, -S, s.w + E, 0] });
  if (N) o.push({ label: `북측 도로 ${N}m`, rect: [-W, s.d, s.w + E, s.d + N] });
  if (E) o.push({ label: `동측 도로 ${E}m`, rect: [s.w, 0, s.w + E, s.d] });
  if (W) o.push({ label: `서측 도로 ${W}m`, rect: [-W, 0, 0, s.d] });
  return o;
}

/* ---------- 스케치업 루비 (2018 호환) ---------- */
// mode: 'all' (SITE + Mass 3안) | 'sun' (대지 + 일조사선 범위 + 선택안)
function ruby(p, alts, mode) {
  const s = alts[0].env.s, D = g.DLS;
  const f = v => (Math.round(v * 1000) / 1000).toFixed(3);
  const pt = (px, py, pz) => `[${f(px)}.m, ${f(py)}.m, ${f(pz || 0)}.m]`;
  const q = t => "'" + String(t).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  const sel = mode === 'sun' ? [alts[p.alt || 0]] : alts;
  const gap = spanX(p, s), rp = roadPolys(p);
  const L = [];
  L.push('# encoding: utf-8', `# 디엘에스 기획설계 — ${p.addr}`, '# 스케치업: 윈도우 > Ruby 콘솔 > load "파일 전체 경로"', '',
    'model = Sketchup.active_model', "model.start_operation('DLS Mass', true)", '',
    'layer = lambda { |n| model.layers[n] || model.layers.add(n) }',
    'mat = lambda { |n, rgb, a| m = model.materials[n] || model.materials.add(n); m.color = Sketchup::Color.new(*rgb); m.alpha = a; m }',
    "m_site = mat.call('DLS_대지', [190, 200, 170], 1.0)", "m_road = mat.call('DLS_도로', [110, 110, 115], 1.0)",
    "m_mass = mat.call('DLS_매스', [133, 206, 209], 0.9)", "m_sun = mat.call('DLS_일조사선', [242, 150, 60], 0.35)", "m_park = mat.call('DLS_주차', [240, 107, 152], 1.0)", '',
    '# 닫힌 면 만들고 위를 향하게',
    'face = lambda do |ents, pts, m|', '  fc = ents.add_face(pts)', '  fc.reverse! if fc.normal.z < 0', '  fc.material = m', '  fc', 'end', '');
  const group = (name, tag) => L.push('g = model.active_entities.add_group', `g.name = ${q(name)}`, `g.layer = layer.call(${q(tag)})`);
  const plate = (r, z, m, h) => {
    L.push('sg = g.entities.add_group', `fc = face.call(sg.entities, [${pt(r[0], r[1], z)}, ${pt(r[2], r[1], z)}, ${pt(r[2], r[3], z)}, ${pt(r[0], r[3], z)}], ${m})`);
    if (h) L.push(`fc.pushpull(${f(h)}.m)`, `sg.entities.grep(Sketchup::Face).each { |e| e.material = ${m} }`);
  };
  sel.forEach((a, k) => {
    const dx = k * gap, sh = r => [r[0] + dx, r[1], r[2] + dx, r[3]];
    L.push(`# ---------- ${a.name} ----------`);
    group(`SITE ${a.name}`, 'DLS_SITE');
    L.push(`face.call(g.entities, [${sitePolygon(p, s).map(c => pt(c[0] + dx, c[1])).join(', ')}], m_site)`);
    if (rp) {
      // 도로 필지마다 한 그룹: 바깥 고리 면을 만들고 구멍(블록) 면은 지운다
      const hole = p.roadHole || [], grp = p.roadGrp || rp.map((_, i) => i);
      let last = null;
      rp.forEach((pts, i) => {
        if (grp[i] !== last) { L.push('sg = g.entities.add_group'); last = grp[i]; }
        const P3 = pts.map(c => pt(c[0] + dx, c[1], -0.02)).join(', ');
        L.push(hole[i] ? `begin; hf = sg.entities.add_face([${P3}]); hf.erase! if hf; rescue; end` : `begin; face.call(sg.entities, [${P3}], m_road); rescue; end`);
      });
    } else roads(p, s).forEach(r => plate(sh(r.rect), 0, 'm_road'));
    a.parking.stalls.forEach(r => plate(sh(r), 0.02, 'm_park'));
    group(`Mass ${a.name} (${a.floors.length}F)`, `DLS_Mass_${'ABC'[a.i]}`);
    if (a.apt) {
      // 동마다 한 덩어리(층마다 나누지 않음): 포디움 + 동
      const solid = (P4, z0, h2) => { L.push('sg = g.entities.add_group', `fc = face.call(sg.entities, [${P4.map(q => pt(q[0] + dx, q[1], z0)).join(', ')}], m_mass)`, `fc.reverse! if fc && fc.normal.z < 0`, `fc.pushpull(${f(h2)}.m) if fc`, `sg.entities.grep(Sketchup::Face).each { |e| e.material = m_mass }`); };
      const zp = a.podium && a.floors[1] ? a.floors[1].z1 : 0;
      (a.podium || []).forEach(P4 => solid(P4, 0.05, zp - 0.05));
      (a.blds || []).forEach(B => solid(B.poly, zp + 0.05, B.H - zp - 0.05));
    } else
    a.floors.forEach(fl => fl.rects.forEach(r => plate(sh(r), fl.z0 + 0.05, 'm_mass', fl.z1 - fl.z0 - 0.05)));
    if (a.i === 2 && a.pilotiArea && a.floors.length > 1) {
      // 필로티 기둥
      const r = a.foot[0], c = 0.4;
      [[r[0], r[1]], [r[2] - c, r[1]], [r[0], r[3] - c], [r[2] - c, r[3] - c]].forEach(o => plate(sh([o[0], o[1], o[0] + c, o[1] + c]), 0.05, 'm_mass', a.floors[0].z1 - 0.05));
    }
  });
  if (D.sunOn(p)) {
    const e = alts[0].env, H = Math.max(15, Math.ceil(Math.max(...alts.map(a => a.height)) + 3));
    const profile = D.sunProfile(p, H).map(v => [Math.min(s.d + (+p.roadN || 0) - v[1], e.y1), v[0]]);
    group('일조사선 범위', 'DLS_일조사선');
    for (let i = 0; i < profile.length - 1; i++) {
      const [y0, z0] = profile[i], [y1, z1] = profile[i + 1];
      if (Math.abs(y0 - y1) < 1e-3 && Math.abs(z0 - z1) < 0.02) continue;
      L.push(`fc = g.entities.add_face([${pt(0, y0, z0)}, ${pt(s.w, y0, z0)}, ${pt(s.w, y1, z1)}, ${pt(0, y1, z1)}])`, 'fc.material = m_sun; fc.back_material = m_sun');
    }
  }
  L.push('', 'model.commit_operation', 'model.active_view.zoom_extents', "puts 'DLS: 완료'", '');
  return L.join('\r\n');
}

g.DLS = Object.assign(g.DLS || {}, { zip, xlsx, hwpx, dxf, ruby, sitePolygon, roads, roadPolys, crc32 });
})(typeof window !== 'undefined' ? window : globalThis);
