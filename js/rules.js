// 조례·법령 원문에서 옮긴 판정 규칙 (원문: js/lawdata.js, 갱신: tools/update_law.py)
(function (g) {
'use strict';
// 용도지역별 허용: ok 가능 / cond 조건부 / no 불가
// 국토계획법 시행령 별표2~17(기본) + 부산광역시 도시계획 조례 별표1~16
const U = ['근린생활시설', '업무시설', '단독주택', '다가구주택', '숙박시설'];
const row = (...v) => v;
const hotel = ['cond', '일반·생활숙박시설은 주거지역과의 이격거리·차단 요건 충족 시에만'];
const none = ['no', ''];
const yes = ['ok', ''];
const PERMIT = {
  '제1종전용주거지역': row(['cond', '제1종 근린생활시설 1,000㎡ 미만 위주'], none, yes, ['cond', '시행령은 다가구 제외, 부산 조례 별표1 단독주택 허용 — 구청 확인'], none),
  '제2종전용주거지역': row(['cond', '제1종 근린생활시설 1,000㎡ 미만'], none, yes, yes, none),
  '제1종일반주거지역': row(['cond', '제2종은 단란주점·안마시술소 등 제외 (조례 별표3)'], none, yes, yes, none),
  '제2종일반주거지역': row(['cond', '단란주점·안마시술소·옥외골프연습장 제외'], ['cond', '사무소·금융업소·오피스텔·공공업무, 3,000㎡ 미만'], yes, yes, none),
  '제3종일반주거지역': row(['cond', '단란주점·안마시술소 제외'], ['cond', '3,000㎡ 미만'], yes, yes, none),
  '준주거지역': row(['cond', '단란주점·안마시술소 제외'], yes, yes, yes, ['cond', '일반숙박 불가, 생활숙박은 요건 충족 시']),
  '중심상업지역': row(yes, yes, ['cond', '다른 용도와 복합된 경우만'], ['cond', '다른 용도와 복합된 경우만'], hotel),
  '일반상업지역': row(yes, yes, yes, yes, hotel),
  '근린상업지역': row(yes, yes, yes, yes, hotel),
  '유통상업지역': row(yes, yes, none, none, hotel),
  '전용공업지역': row(['cond', '제2종은 일부 제외'], none, none, none, none),
  '일반공업지역': row(['cond', '단란주점·안마시술소 제외'], none, yes, yes, none),
  '준공업지역': row(['cond', '단란주점·안마시술소 제외'], yes, yes, yes, none),
  '보전녹지지역': row(['cond', '제1종 500㎡ 미만 (조례 별표14)'], none, yes, none, none),
  '생산녹지지역': row(['cond', '제2종은 1,000㎡ 미만, 단란주점·안마 제외'], none, yes, yes, none),
  '자연녹지지역': row(['cond', '제2종 일부 용도 제외 (시행령 별표17·조례 별표16)'], none, yes, yes, ['cond', '관광지·관광단지에서만'])
};
const permit = (zone, use) => { const i = U.indexOf(use), r = PERMIT[zone]; return r && i >= 0 ? r[i] : ['chk', '원문 별표 확인']; };
// 4층 이하 용도지역 (시행령 별표4·15·16·17)
const floorCap = zone => /제1종일반주거|녹지/.test(zone) ? 4 : 0;
// 대지 안의 공지: 부산 건축조례 별표4 — 근생·업무·단독·다가구는 대상 아님. 전용주거지역(공동주택 제외)은 인접대지 1m.
const sideMin = zone => /전용주거/.test(zone) ? 1 : 0.5; // 0.5m: 민법 제242조

// VWorld 2D 데이터 레이어 (용도지역·지구·구역, 도시계획시설, 개별법 규제)
const LAYERS = [
  ['LT_C_UQ111', '용도지역(도시지역)'], ['LT_C_UQ112', '관리지역'], ['LT_C_UQ113', '농림지역'], ['LT_C_UQ114', '자연환경보전지역'],
  ['LT_C_UPISUQ161', '지구단위계획구역'], ['LT_C_UQ121', '경관지구'], ['LT_C_UQ123', '고도지구'], ['LT_C_UQ124', '방화지구'], ['LT_C_UQ125', '방재지구'], ['LT_C_UQ126', '보호지구'], ['LT_C_UQ128', '취락지구'], ['LT_C_UQ129', '개발진흥지구'], ['LT_C_UQ130', '특정용도제한지구'], ['LT_C_UQ162', '도시자연공원구역'], ['LT_C_UD801', '개발제한구역'],
  ['LT_C_UPISUQ151', '도시계획시설(도로)'], ['LT_C_UPISUQ152', '도시계획시설(교통)'], ['LT_C_UPISUQ153', '도시계획시설(공간)'], ['LT_C_UPISUQ154', '도시계획시설(유통·공급)'], ['LT_C_UPISUQ155', '도시계획시설(공공·문화·체육)'], ['LT_C_UPISUQ156', '도시계획시설(방재)'], ['LT_C_UPISUQ157', '도시계획시설(보건위생)'], ['LT_C_UPISUQ158', '도시계획시설(환경기초)'], ['LT_C_UPISUQ159', '도시계획시설(기타)'], ['LT_C_UPISUQ171', '개발행위허가제한지역'],
  ['LT_C_UB901', '시장정비구역'], ['LT_C_UD601', '주거환경개선지구'], ['LT_C_UF151', '산림보호구역'], ['LT_C_UF901', '백두대간보호지역'], ['LT_C_UM000', '가축사육제한구역'], ['LT_C_UM221', '야생동식물보호'], ['LT_C_UM710', '상수원보호'], ['LT_C_UM901', '습지보호지역'],
  ['LT_C_UO101', '교육환경보호구역'], ['LT_C_UO301', '국가유산보호'], ['LT_C_UO501', '전통사찰보존'], ['LT_C_UO601', '관광지'], ['LT_C_UJ401', '온천지구'], ['LT_C_UP201', '재해위험지구'], ['LT_C_UP401', '급경사지 재해예방'],
  ['LT_C_AISPRHC', '비행금지구역'], ['LT_C_AISRESC', '비행제한구역'], ['LT_C_AISCTRC', '관제권'], ['LT_C_DAMDAN', '산업단지 경계'], ['LT_C_LHZONE', '사업지구 경계']
];

g.DLS = Object.assign(g.DLS || {}, { rules: { USES: U, PERMIT, permit, floorCap, sideMin, LAYERS } });
})(typeof window !== 'undefined' ? window : globalThis);
