// 보고서 내용: 엑셀 시트와 한글 문단/표. 회사 양식을 받으면 이 파일만 바꾸면 됨.
(function (g) {
'use strict';
const D = g.DLS;

function sitePairs(p) {
  return [['소재지', p.addr], ['지목', p.jimok], ['대지면적', `${p.area}㎡ (${D.r1(p.area / D.PY)}평)`], ['용도지역', p.zone], ['지구·구역', p.district || '확인 필요'],
    ['접도', [['남', p.roadS], ['북', p.roadN], ['동', p.roadE], ['서', p.roadW]].filter(r => +r[1]).map(r => `${r[0]}측 ${r[1]}m`).join(', ') || '없음']];
}
const altRows = (p, c, s) => c.alts.map(a => [a.name, a.bcr, a.far, a.gfa, a.floors.length, a.parking.cap, a.parking.need, D.costs(p, a, s).items[0][2]]);
const ALT_HEAD = ['대안', '건폐율(%)', '용적률(%)', '연면적(㎡)', '층수', '주차 가능', '주차 필요', '공사비(만원)'];

function sheets(p, c, s) {
  const t = name => `${name} — ${p.name} (${p.addr})`;
  return [
    D.company.reviewSheet(p, c.alt),
    { name: '판정요약', title: t('법규 판정 요약'), widths: [16, 14, 22, 70, 12], head: ['구분', '조항', '항목', '검토 내용', '결과'], rows: c.law.map(r => [r[0], r[1], r[2], r[3], D.JUDGE[r[4]]]) },
    { name: '대지·규모', title: t('대지 현황 · 규모검토 ' + c.alt.name), widths: [18, 34, 18, 18], head: ['항목', '내용', '', ''], rows: [...sitePairs(p).map(r => [r[0], r[1]]), ['건축면적(㎡)', c.alt.ba], ['건폐율(%)', c.alt.bcr, '법정', c.alt.maxBcr], ['용적률(%)', c.alt.far, '법정', c.alt.maxFar], ['', ''], ['층', '용도', '바닥면적(㎡)', '높이(m)'], ...c.alt.floors.map(f => [f.f + 'F', f.use, f.area, D.r1(f.z1)]), ['합계', '', c.alt.gfa, '']] },
    { name: '배치대안', title: t('배치대안 비교'), widths: [26, 12, 12, 14, 8, 11, 11, 16], head: ALT_HEAD, rows: altRows(p, c, s) },
    { name: '사업비', title: t('전체 사업비 (토지비 제외)'), widths: [20, 50, 18], head: ['항목', '산정 기준', '금액(만원)'], rows: [...c.cost.items, ['합계', '', c.cost.total]] },
    { name: '일정', title: t('전체 일정'), widths: [20, 12, 12, 12], head: ['단계', '시작', '종료', '개월'], rows: [...c.sch.rows.map(r => [r.label, r.from, r.to, r.len]), ['합계', '', '', c.sch.total]] }
  ];
}

function blocks(p, c, s) {
  const str = rows => rows.map(r => r.map(v => typeof v === 'number' ? v.toLocaleString('ko-KR') : String(v)));
  const table = (head, rows, widths) => ({ t: 'table', head, rows: str(rows), widths });
  const H = text => ({ t: 'h', text }), P = text => ({ t: 'p', text });
  return [
    { t: 'title', text: p.name + ' 기획설계 검토 보고서' },
    P(`${s.office || ''}  건축사 ${s.architect || ''}  ·  ${new Date().toLocaleDateString('ko-KR')}`), P(''),
    H('1. 대지 현황'), table(['항목', '내용'], sitePairs(p), [1, 3]), P(''),
    H(`2. 규모 검토 (${c.alt.name})`), P(`건축면적 ${c.alt.ba}㎡, 건폐율 ${c.alt.bcr}% (법정 ${c.alt.maxBcr}%), 용적률 ${c.alt.far}% (법정 ${c.alt.maxFar}%), 최고높이 ${c.alt.height}m`),
    table(['층', '용도', '바닥면적(㎡)'], [...c.alt.floors.map(f => [f.f + 'F', f.use, f.area]), ['합계', '', c.alt.gfa]], [1, 3, 2]), P(''),
    H('3. 배치 대안'), table(['대안', '건폐율', '용적률', '연면적(㎡)', '층수', '주차'], c.alts.map(a => [a.name, a.bcr + '%', a.far + '%', a.gfa, a.floors.length + '층', `${a.parking.cap}/${a.parking.need}`]), [3, 1, 1, 1.4, 0.8, 0.8]), P(''),
    H('4. 법규 검토'), table(['항목', '검토 내용', '판정'], c.law.map(r => [r[2], r[3], D.JUDGE[r[4]]]), [2, 5, 1.2]), P(''),
    H('5. 개략 공사비 · 전체 사업비 (만원)'), table(['항목', '산정 기준', '금액'], [...c.cost.items, ['합계', '', c.cost.total]], [2, 4, 1.5]), P('토지비·금융비용·부가세는 포함하지 않은 개략 추정치입니다.'), P(''),
    H(`6. 전체 일정 (약 ${c.sch.total}개월)`), table(['단계', '기간', '개월'], c.sch.rows.map(r => [r.label, `${r.from} ~ ${r.to}`, r.len]), [2, 3, 1])
  ];
}

const officeLines = s => [`${s.office || ''}  대표 건축사 ${s.architect || ''}`, s.bizno ? `사업자등록번호 ${s.bizno}` : '', s.officeAddr || '', s.tel ? `t ${s.tel}` : ''].filter(Boolean);
const won = v => v.toLocaleString('ko-KR');

function estimateSheets(p, e, s) {
  return [{
    name: '설계견적서', title: '건축설계 견적서', widths: [18, 46, 12, 18, 18],
    pre: [['견적일', new Date().toLocaleDateString('ko-KR')], ['용역명', e.title], ['대지위치', p.addr], ['귀하', e.client], ['견적금액', `₩${won(e.quote)} (부가세 포함)`], ...officeLines(s).map(v => ['', v])],
    head: ['구분', '항목', '적용단위', '단가(원)', '공급가액(원)'],
    rows: [...e.items.map(i => [i[0], i[1], '1식', i[2], i[2]]), ['', '소계', '', '', e.supply], ['', '부가세', '', '', e.vat], ['', '합계', '', '', e.total], ...D.EST_NOTES.map(n => ['Note', n, '', '', ''])]
  }];
}
function estimateBlocks(p, e, s) {
  return [
    { t: 'title', text: '건축설계 견적서' }, { t: 'p', text: new Date().toLocaleDateString('ko-KR') },
    { t: 'table', head: ['용역명', e.title], rows: [['대지위치', p.addr], ['귀하', e.client], ['견적금액(부가세 포함)', `₩${won(e.quote)}`]], widths: [1, 3] },
    ...officeLines(s).map(text => ({ t: 'p', text })), { t: 'p', text: '' },
    { t: 'table', head: ['구분', '항목', '적용단위', '공급가액(원)'], rows: [...e.items.map(i => [i[0], i[1], '1식', won(i[2])]), ['', '소계', '', won(e.supply)], ['', '부가세', '', won(e.vat)], ['', '합계', '', won(e.total)]], widths: [2, 5, 1.3, 2] },
    ...D.EST_NOTES.map(text => ({ t: 'p', text }))
  ];
}

D.report = { sheets, blocks, estimateSheets, estimateBlocks };
})(typeof window !== 'undefined' ? window : globalThis);
