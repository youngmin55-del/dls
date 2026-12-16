// 회사 양식: 법규검토서(4단), 공사비 역계산, 설계공모 일정·체크리스트
(function (g) {
'use strict';
const D = g.DLS;
const HEAD = ['항 목', '관련법규', '법 규 내 용', '적용사항'];

/* ---------- 법규검토서 ---------- */
const sum = (p, a) => ({
  A: +p.area || 0, G: a.gfa, N: a.floors.length, H: a.height,
  road: Math.max(+p.roadS || 0, +p.roadN || 0, +p.roadE || 0, +p.roadW || 0),
  has: u => a.floors.some(f => f.use === u)
});
const NA = '해당 없음.';
// [키, 항목, 관련법규, 법규내용, 적용사항(p, alt, s)]
function sections(p, a) {
  const s = sum(p, a), z = p.zone, lc = D.landscapeCase ? D.landscapeCase(p, a) : { rate: D.landscapeRate(s.A, s.G, z), why: '' }, lr = lc.rate;
  const useList = [...new Set(a.floors.concat(a.under || []).map(f => (f.useD && D.uses && D.uses.byId(f.useD) ? D.uses.label(D.uses.byId(f.useD)) : f.use)))].join(', ') || '-';
  return [
    ['1) 개요', [
      ['outline', '설계개요', '-', `ㆍ대지위치 : ${p.addr || '-'}\nㆍ대지면적 : ${s.A}㎡\nㆍ연 면 적 : ${s.G}㎡${a.existing ? ' (기존, 건축물대장)' : ''}\nㆍ규    모 : ${a.existing && p.bld && p.bld.title[0] ? `지하 ${p.bld.title[0].down}층 / ` : ''}지상 ${s.N}층${a.existing ? '\nㆍ건축구분 : ' + (p.kinds || []).join('·') : ''}`, ''],
      ['zone', '지역지구', '국토계획법', `ㆍ${z}${p.district ? '\nㆍ' + p.district : ''}`, ''],
      ['use', '건축물의 용도', '건축법 시행령 [별표1]', `ㆍ${useList}`, ''],
      ['semi', '정의', '건축법 시행령 제2조 17의2', 'ㆍ준다중이용 건축물 : 해당용도 바닥면적 합계 1,000㎡ 이상 (문화·종교·판매·의료·교육연구·노유자·운동·숙박 등)', s.G >= 1000 && s.has('숙박시설') ? '준다중이용 건축물에 해당' : s.G >= 1000 ? '용도 확인' : NA]
    ]],
    ['2) 규모검토', [
      ['limit', '건축제한', '국토계획법 제76조\n국토계획법 시행령 제71조\n부산시 도시계획 조례', `ㆍ${z} 안에서 건축할 수 있는 건축물 확인`, useList],
      ['bcr', '건폐율', '국토계획법 제77조\n부산시 도시계획 조례 제49조', `ㆍ${z} : ${a.maxBcr}% 이하`, `${a.maxBcr}% 이하 (계획 ${a.bcr}%)`],
      ['far', '용적률', '국토계획법 제78조\n부산시 도시계획 조례 제50조', `ㆍ${z} : ${a.maxFar}% 이하`, `${a.maxFar}% 이하 (계획 ${a.far}%)`],
      ['line', '건축선에 따른 건축제한', '건축법 제47조', 'ㆍ건축물과 담장은 건축선의 수직면을 넘지 않을 것 (지표 아래 부분 제외)\nㆍ도로면에서 4.5m 이하의 출입구·창문은 여닫을 때 건축선을 넘지 않는 구조', ''],
      ['height', '건축물의 높이', '건축법 시행령 제119조', 'ㆍ지표면으로부터 건축물 상단까지의 높이\nㆍ대지 고저차가 3m 넘으면 3m 이내마다 지표면 산정', `계획 최고높이 ${s.H}m`],
      ['sun', '일조권 높이제한', '건축법 제61조\n부산시 건축조례 제43조', 'ㆍ전용주거지역, 일반주거지역 (정북방향)\n  - 법 제61조①(2026.11.12 시행) : 10m 이하 1.5m, 10m 초과 17m 이하 5m, 17m 초과 높이의 1/2 범위에서 조례로 정함\n  - 부산시 건축조례 제43조 : 10m 이하 1.5m, 10m 초과 높이의 1/2', D.sunOn(p) ? (p.sunRule === 'relaxed' ? '완화 기준 적용 (조례 개정 확인)' : '조례 현행 기준 적용') : NA],
      ['open', '공개공지의 확보', '건축법 제43조\n시행령 제27조의2\n부산시 건축조례 제48조', 'ㆍ일반주거·준주거·상업·준공업지역의 문화·집회, 종교, 판매, 운수, 업무, 숙박 등 바닥면적 합계 5,000㎡ 이상', s.G >= 5000 ? '대상 여부 확인' : NA],
      ['green', '대지안의 조경', '건축법 제42조\n부산시 건축조례 제25조', 'ㆍ연면적 1,000㎡ 미만 : 대지면적의 5% 이상\nㆍ1,000㎡~2,000㎡ : 10% 이상\nㆍ2,000㎡ 이상 : 15% 이상', lr ? `대지면적의 ${lr}% (${D.r1(s.A * lr / 100)}㎡)${lc.why ? '\n' + lc.why : ''}` : (lc.why || '대지 200㎡ 미만 : ' + NA)],
      ['gap', '대지안의 공지', '건축법 제58조\n시행령 제80조의2\n부산시 건축조례 [별표4]', 'ㆍ별표4 대상 : 500㎡ 이상 공장·창고, 1,000㎡ 이상 판매·숙박(일반숙박 제외)·문화집회·종교, 종합병원·운수·장례, 공동주택, 위험물, 시장정비 상가\nㆍ전용주거지역(공동주택 제외) 인접대지 1m 이상', /전용주거/.test(z) ? '인접대지 1m 이상' : s.has('숙박시설') && s.G >= 1000 ? '대상 여부 확인' : NA],
      ['escape', '대지안의 피난통로', '건축법 시행령 제41조', 'ㆍ단독주택 0.9m 이상\nㆍ바닥면적 합계 500㎡ 이상인 문화·집회, 종교, 의료, 위락, 장례시설 3m 이상\nㆍ그 밖의 용도 1.5m 이상', '1.5m 이상'],
      ['road', '대지와 도로', '건축법 제44조\n시행령 제28조', 'ㆍ대지는 2m 이상 도로에 접할 것\nㆍ연면적 2,000㎡ 이상 : 너비 6m 이상 도로에 4m 이상 접할 것', s.road ? `${s.road}m 도로에 접함` : '도로 확인 필요'],
      ['divide', '대지의 분할제한', '건축법 제57조\n시행령 제80조\n부산시 건축조례 제39조', 'ㆍ주거지역 60㎡, 상업·공업지역 150㎡, 녹지지역 200㎡ 이상', '']
    ]],
    ['3) 건축물의 구조 검토', [
      ['stair', '직통계단의 설치', '건축법 시행령 제34조\n방화구조 규칙 제8조', 'ㆍ보행거리 30m 이하 (내화구조·불연재료 50m 이하)\nㆍ2개소 이상 : 용도·면적별 기준 (시행령 제34조②)\nㆍ2개소의 출입구 간 직선거리는 평면 최대 대각선의 1/2 이상', '시행령 제34조 확인'],
      ['fire_stair', '피난계단의 설치', '건축법 시행령 제35조\n방화구조 규칙 제9조', 'ㆍ5층 이상 또는 지하 2층 이하 : 피난계단\n  - 5층 이상 바닥면적 합계 200㎡ 이하 등은 제외\nㆍ11층 이상 또는 지하 3층 이하 : 특별피난계단', s.N >= 5 ? '5층 이상 - 검토 필요' : NA],
      ['out_stair', '옥외 피난계단의 설치', '건축법 시행령 제36조', 'ㆍ3층 이상의 공연장·주점(300㎡ 이상), 집회장(1,000㎡ 이상)', NA],
      ['sunken', '지하층과 피난층 사이의 개방공간', '건축법 시행령 제37조', 'ㆍ지하층 바닥면적 합계 3,000㎡ 이상의 공연장·집회장·관람장·전시장', NA],
      ['exit', '바깥쪽으로의 출구 설치', '건축법 시행령 제39조\n방화구조 규칙 제11조', 'ㆍ판매·문화·집회시설, 학교, 업무시설 일부, 승강기 설치 대상 등\nㆍ보행거리는 직통계단 보행거리의 2배 이하', ''],
      ['corridor', '복도의 너비', '건축법 시행령 제48조\n방화구조 규칙 제15조의2', 'ㆍ당해 층 거실 바닥면적 200㎡ 초과 : 중복도 1.5m, 기타 1.2m 이상', ''],
      ['fireproof', '건축물의 내화구조', '건축법 제50조\n시행령 제56조', 'ㆍ3층 이상 건축물 및 지하층이 있는 건축물은 주요구조부·지붕 내화구조', s.N >= 3 ? '내화구조' : '용도·면적 확인'],
      ['finish', '건축물의 마감재료', '건축법 제52조\n시행령 제61조\n방화구조 규칙 제24조', 'ㆍ3층 이상 또는 높이 9m 이상\n  - 실내 벽·반자 : 난연재료 이상\n  - 외벽(단열재·도장 포함) : 불연 또는 준불연재료', s.N >= 3 || s.H >= 9 ? '외벽 준불연 이상' : '용도 확인'],
      ['zone_fire', '방화구획 설치', '건축법 시행령 제46조\n방화구조 규칙 제14조', 'ㆍ연면적 1,000㎡ 초과 : 매 층 구획, 10층 이하 바닥면적 1,000㎡ 이내(자동식 소화설비 3,000㎡)', s.G > 1000 ? '방화구획 적용' : NA],
      ['smoke', '배연설비·진입창', '건축법 시행령 제51조\n설비기준 규칙 제14조', 'ㆍ6층 이상 해당용도 배연설비\nㆍ11층 이하의 층 : 소방관 진입창', '소방관 진입창 설치'],
      ['wall', '경계벽 등의 설치', '건축법 시행령 제53조\n방화구조 규칙 제19조', 'ㆍ다가구·공동주택 세대 간, 기숙사 침실, 병실, 교실, 숙박 객실, 다중생활시설 호실 간', s.has('다가구주택') || s.has('숙박시설') ? '경계벽 설치' : NA],
      ['rail', '옥상광장 등의 설치', '건축법 시행령 제40조', 'ㆍ옥상광장 또는 2층 이상 노대 난간 높이 1.2m 이상', '난간 1.2m 이상'],
      ['heli', '헬리포트·인명구조공간', '건축법 시행령 제40조\n방화구조 규칙 제13조', 'ㆍ11층 이상으로 11층 이상 바닥면적 합계 10,000㎡ 이상', s.N >= 11 ? '대상 확인' : NA],
      ['lift', '승용 승강기', '건축법 제64조\n시행령 제89조\n설비기준 규칙 제5조', 'ㆍ6층 이상으로 연면적 2,000㎡ 이상\nㆍ예외 : 각 층 거실 300㎡ 이내마다 직통계단 설치', s.N >= 6 && s.G >= 2000 ? '설치 대상' : NA],
      ['elift', '비상용 승강기', '건축법 제64조\n시행령 제90조', 'ㆍ높이 31m를 넘는 건축물', s.H > 31 ? '설치 대상' : NA],
      ['lightning', '피뢰 설비', '설비기준 규칙 제20조', 'ㆍ낙뢰 우려 건축물, 높이 20m 이상', s.H >= 20 ? '설치' : NA]
    ]],
    ['4) 건축관련법규 검토', [
      ['access', '편의시설', '장애인등편의법\n시행령 [별표1][별표2]', 'ㆍ편의시설 설치 대상시설 및 종류·설치기준 (용도·면적별 의무/권장)', '대상 확인'],
      ['toilet', '공중화장실', '공중화장실법 시행령 제3조', 'ㆍ공중화장실 설치 대상 시설', ''],
      ['parking', '부설주차장', '주차장법 시행령 제6조\n부산시 주차장 조례 [별표7]', 'ㆍ문화·집회, 판매, 업무 등 : 100㎡당 1대\nㆍ근린생활, 숙박 : 134㎡당 1대\nㆍ단독주택 : 50㎡ 초과 180㎡ 이하 1대, 초과 120㎡당 1대 추가\nㆍ다가구 : 주택건설기준 제27조, 세대당 1대(30㎡ 이하 0.5대) 이상\nㆍ그 밖 : 200㎡당 1대 / 장애인 3% (10대 이상)', (a.parkChg ? `용도변경: 변경 전 ${a.parkChg.before}대 → 변경 후 ${a.parkChg.after}대 (차이 ${a.parkChg.add}대)${a.parkChg.exempt ? '\n사용승인 5년 경과·연면적 1천㎡ 미만 — 추가 확보 면제 (시행령 제6조④1호)' : ''}` : `필요 ${a.parking.need}대 / 계획 ${a.parking.cap}대(개략)`)],
      ['bike', '자전거 주차장', '자전거이용 활성화법\n시행령 제7조 [별표1]', 'ㆍ부설주차대수의 10% (산정 5대 미만 제외)', a.parking.need * 0.1 >= 5 ? `${Math.ceil(a.parking.need * 0.1)}대` : NA],
      ['ev', '전기자동차 충전시설', '친환경자동차법\n시행령 제18조의5·7', 'ㆍ주차구획 50개 이상 시설 : 총 주차대수의 5% 이상', a.parking.need >= 50 ? '설치 대상' : NA]
    ]],
    ['5) 각종 인증사항 검토', [
      ['zeb', '제로에너지 건축물', '녹색건축물 조성 지원법 제17조\n시행령 제12조', 'ㆍ연면적 1,000㎡ 이상 공공건축물 등 대상', s.G >= 1000 ? '대상 확인' : NA],
      ['gbc', '녹색건축 인증', '녹색건축물 조성 지원법\n시행령 제11조의3', 'ㆍ연면적 3,000㎡ 이상 공공건축물', s.G >= 3000 ? '공공 시 해당' : NA],
      ['energy', '에너지절약계획서', '녹색건축물 조성 지원법 제14조', 'ㆍ연면적 합계 500㎡ 이상', s.G >= 500 ? '제출 대상' : NA],
      ['renew', '신·재생에너지 공급의무', '신재생에너지법\n시행령 제15조', 'ㆍ연면적 1,000㎡ 이상 공공건축물 (26~27년 36%)', s.G >= 1000 ? '공공 시 해당' : NA],
      ['bems', 'BEMS', '공공기관 에너지이용 합리화 규정', 'ㆍ연면적 10,000㎡ 이상 공공 신축·별동증축', s.G >= 10000 ? '공공 시 해당' : NA],
      ['bf', '장애물 없는 생활환경(BF) 인증', '장애인등편의법 제10조의2', 'ㆍ공공건축물 등 의무대상', '발주처 구분 확인'],
      ['cpted', '범죄예방 건축기준(CPTED)', '범죄예방 건축기준 고시 제3조', 'ㆍ다가구·다세대·연립·아파트, 근린(일용품 소매점), 교육연구, 노유자, 수련, 오피스텔, 다중생활시설 등', s.has('다가구주택') ? '해당' : '용도 확인']
    ]]
  ];
}
// 적용사항은 프로젝트에서 직접 고친 값(p.review)이 우선
function review(p, a) {
  const over = p.review || {};
  return sections(p, a).map(([title, items]) => [title, items.map(([k, ...r]) => { const auto = r[3]; return { key: k, item: r[0], law: r[1], text: r[2], auto, value: over[k] != null && over[k] !== '' ? over[k] : auto }; })]);
}
function reviewSheet(p, a) {
  const rows = [];
  review(p, a).forEach(([title, items]) => { rows.push([title, '', '', '']); rows.push(...items.map(i => [i.item, i.law, i.text, i.value])); });
  return { name: '법규검토서', title: `법규검토서 — ${p.name}`, widths: [18, 28, 78, 28], head: HEAD, rows };
}
function reviewBlocks(p, a, s) {
  const out = [{ t: 'title', text: p.name }, { t: 'title', text: '- 법규검토서 -' }, { t: 'p', text: `(대지위치 : ${p.addr})` }, { t: 'p', text: `${new Date().toLocaleDateString('ko-KR')}  ${s.office || ''}` }, { t: 'p', text: '' }];
  review(p, a).forEach(([title, items]) => out.push({ t: 'h', text: title }, { t: 'table', head: HEAD, rows: items.map(i => [i.item, i.law, i.text, i.value]), widths: [2, 3, 6, 2.4] }, { t: 'p', text: '' }));
  return out;
}

/* ---------- 공사비 역계산 (총 공사비 -> 공종별) ---------- */
// [대분류, 공종, 구성비(%)] : 회사 공사비계산 '최종' 시트의 비율
const COST_ITEMS = [
  ['건축공사', '가설/철거공사', 4.48], ['건축공사', '골조공사', 17.2], ['건축공사', '조적, 방수공사', 3.2], ['건축공사', '창호공사', 6.2], ['건축공사', '수장공사', 3], ['건축공사', '마감공사', 8.3], ['건축공사', '기타잡공사', 1.55],
  ['', '토목공사', 3.8], ['', '부대공사', 3.2], ['', '기계설비공사', 4.5], ['', '전기설비공사', 6.5], ['', '소방공사', 3.8], ['', '정보통신공사', 2.7], ['', '철거공사', 0.92], ['', '폐기물처리비', 0.58]
];
const SPLIT = [0.66, 0.31, 0.03]; // 재료비·노무비·경비
function breakdown(total, ratios) {
  const r = COST_ITEMS.map((x, i) => ratios && ratios[i] != null && ratios[i] !== '' ? Math.max(0, +ratios[i] || 0) : x[2]);
  const rs = r.reduce((t, v) => t + v, 0) || 1;
  const direct = total / (1.3 * 1.1);
  const items = COST_ITEMS.map(([grp, name], i) => ({ grp, name, ratio: r[i], amount: Math.round(direct * r[i] / rs), onlyExp: name === '폐기물처리비' }));
  const d = items.reduce((t, x) => t + x.amount, 0), over = Math.round(d * 0.3), vat = total - d - over;
  return { total, items, direct: d, over, vat, ratioSum: rs };
}
const c0 = i => 'ABCDEFGHIJ'[i];
// 수식이 살아 있는 엑셀: 총액 칸(C4)만 고치면 전체가 다시 계산됨
function breakdownSheet(p, bd, area) {
  const rows = [], first = 8, n = bd.items.length, last = first + n - 1;
  const pre = [['총 공사 금액(천원)', { v: bd.total, edit: true }], ['연면적(㎡)', { v: area, edit: true }], ['구성비 합계', { f: `SUM(H${first}:H${last})`, v: bd.ratioSum }]];
  bd.items.forEach((x, i) => {
    const r = first + i, G = { f: `ROUND($B$3/1.43*H${r}/$B$5,0)`, v: x.amount };
    rows.push([x.grp, x.name,
      x.onlyExp ? 0 : { f: `ROUND(F${r}*${SPLIT[0]},0)`, v: Math.round(x.amount * SPLIT[0]) },
      x.onlyExp ? 0 : { f: `ROUND(F${r}*${SPLIT[1]},0)`, v: Math.round(x.amount * SPLIT[1]) },
      x.onlyExp ? { f: `F${r}`, v: x.amount } : { f: `F${r}-C${r}-D${r}`, v: x.amount - Math.round(x.amount * SPLIT[0]) - Math.round(x.amount * SPLIT[1]) },
      G, { f: `IFERROR(ROUND(F${r}/$B$4,1),0)`, v: area ? D.r1(x.amount / area) : 0 }, x.ratio]);
  });
  const sumRow = last + 1;
  rows.push(['', '직접공사비 소계', { f: `SUM(C${first}:C${last})`, v: null }, { f: `SUM(D${first}:D${last})`, v: null }, { f: `SUM(E${first}:E${last})`, v: null }, { f: `SUM(F${first}:F${last})`, v: bd.direct }, '', '']);
  rows.push(['', '제 경 비 (30%)', '', '', '', { f: `ROUND(F${sumRow}*0.3,0)`, v: bd.over }, '', '']);
  rows.push(['', '부가가치세(10%)', '', '', '', { f: `B3-F${sumRow}-F${sumRow + 1}`, v: bd.vat }, '', '']);
  rows.push(['', '총 공사 금액', '', '', '', { f: `SUM(F${sumRow}:F${sumRow + 2})`, v: bd.total }, { f: `IFERROR(ROUND(F${sumRow + 3}/$B$4,1),0)`, v: area ? D.r1(bd.total / area) : 0 }, '']);
  return { name: '공사비', title: `공사비 계산 — ${p.name} (단위: 천원)`, widths: [20, 22, 14, 14, 14, 16, 12, 10], pre, head: ['구분', '공 종 명', '재료비', '노무비', '경비', '계(직접공사비)', '㎡당 금액', '구성비(%)'], rows };
}

/* ---------- 설계공모 ---------- */
const FIELDS = [['region', '지역'], ['name', '공모명'], ['use', '주용도'], ['reg', '등록일'], ['submit', '제출일'], ['judge', '심사일'], ['fee', '설계비'], ['panel', '도판'], ['report', '보고서'], ['memo', '비고']];
const pad = n => String(n).padStart(2, '0');
// '2026-01-26', '2026.1.26', '2월2일', '1월14일~21일' -> 'YYYY-MM-DD' (시작일)
function parseDate(v, year) {
  const s = String(v || '').trim();
  let m = s.match(/(\d{4})[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})/);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = s.match(/(\d{1,2})\s*(?:월|\/)\s*(\d{1,2})/);
  return m && +m[1] <= 12 && +m[2] <= 31 ? `${year}-${pad(m[1])}-${pad(m[2])}` : '';
}
// 엑셀에서 복사한 탭 구분 행. 머리글 행은 건너뜀.
function parsePaste(text, year) {
  return String(text).split(/\r?\n/).map(l => l.split('\t').map(c => c.trim())).filter(c => c.length >= 4 && c[1] && c[1] !== '공모명').map((c, i) => {
    const o = { id: 'c' + Date.now().toString(36) + i };
    FIELDS.forEach(([k], j) => o[k] = c[j] || '');
    ['reg', 'submit', 'judge'].forEach(k => o[k] = parseDate(o[k], year) || o[k]);
    if (/^\d{4}-/.test(o.reg) && /^\d{4}-/.test(o.submit) && o.reg > o.submit) o.reg = (+o.reg.slice(0, 4) - 1) + o.reg.slice(4);
    return o;
  });
}
const dday = (date, today) => /^\d{4}-\d{2}-\d{2}$/.test(date) ? Math.round((Date.parse(date) - Date.parse(today)) / 86400000) : null;
const compSheet = list => ({ name: '설계공모 현황', title: '설계공모 정보 현황', widths: [8, 42, 24, 13, 13, 13, 10, 7, 9, 18], head: FIELDS.map(f => f[1]), rows: list.map(c => FIELDS.map(([k]) => c[k] || '')) });

const GENERAL = ['공모의 목적', '공모개요', '분야별 포함 범위', '각종 인증사항', '설계공모 방식', '설계공모 일정', '언어 및 계량 단위', '응모자격(지역업체 등)', '참가등록 기간', '참가등록 방법', '참가등록 서류', '참가등록 유의사항', '현장설명회 여부', '질의답변 일정', '작품제출 및 방법', '제출도서 목록', '제출도서 작성요령', '도판 작성요령', '공통사항', '제출도서 패킹 여부', '기술검토', '심사방법', '평가분야', '실격 및 감점기준', '입상작 및 보상비'];
const GUIDE = ['사업의 목적', '대상지 현황', '토지이용계획도', '배치계획의 주안점', '요구 주차대수', '건축계획의 주안점', '스페이스 프로그램', '오차범위', '실별 세부 요구사항', '조닝 및 동선 고려사항', '기타사항(분야별 등)', '에너지 효율 등'];
function compChecklist(c) {
  const title = (n, t) => `${n}. ${t} — ${c.name}`;
  const list = (n, t, items) => ({ name: `${n}. ${t}`, title: title(n, t), widths: [5, 22, 70, 24], head: ['no.', '항목', '내용', '비고'], rows: items.map((x, i) => [i + 1, x, x === '설계공모 일정' ? `등록 ${c.reg}\n제출 ${c.submit}\n심사 ${c.judge}` : x === '공모개요' ? `${c.region} / ${c.use} / 설계비 ${c.fee}` : '', '']) });
  const blank = D.newProject({ name: c.name, addr: '' });
  const rv = reviewSheet(blank, D.alts(blank, {})[0]);
  // 공모 지침을 받기 전이므로 적용사항·개요는 비움
  rv.rows = rv.rows.map(r => r[1] ? [r[0], r[1], r[0] === '설계개요' || r[0] === '지역지구' || r[0] === '건축물의 용도' || r[0] === '건폐율' || r[0] === '용적률' || r[0] === '건축제한' ? '' : r[2], ''] : r);
  rv.name = '3. 법규검토서'; rv.title = title(3, '법규검토서');
  return [list(1, '공모 일반사항', GENERAL), list(2, '설계공모 지침', GUIDE), rv, { name: '4. 질의답변', title: title(4, '질의답변'), widths: [6, 12, 60, 60], head: ['연번', '지침서 쪽수', '질의 내용', '답변 내용'], rows: Array.from({ length: 20 }, (_, i) => [i + 1, '', '', '']) }];
}

D.company = { HEAD, review, reviewSheet, reviewBlocks, COST_ITEMS, breakdown, breakdownSheet, FIELDS, parseDate, parsePaste, dday, compSheet, compChecklist };
})(typeof window !== 'undefined' ? window : globalThis);
