// 토지이음과 같은 원자료 (브이월드 국가중점데이터 API)
// 토지이용계획 속성 · 토지대장 · 토지특성 · 건축물 — 지번(PNU) 하나로 자동 조회
(function (g) {
'use strict';
const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = v => (+v || 0).toLocaleString('ko-KR');

async function fetchAll(p, key, domain, jsonp) {
  const pick = (o, k1, k2) => (o && o[k1] && (o[k1][k2] || o[k1].field)) || [];
  const one = async pnu => {
    const u = op => `https://api.vworld.kr/ned/data/${op}?pnu=${pnu}&format=json&numOfRows=100&key=${encodeURIComponent(key)}&domain=${encodeURIComponent(domain)}`;
    const safe = op => jsonp(u(op)).catch(() => null);
    const [lu, lf, lc, bd] = await Promise.all([safe('getLandUseAttr'), safe('ladfrlList'), safe('getLandCharacteristics'), safe('getBuildingAge')]);
    return { pnu, lu, lf, lc, bd };
  };
  const pnus = p.pnus && p.pnus.length ? p.pnus : [p.pnu];
  const res = await Promise.all(pnus.map(one));
  // 토지이용계획: 같은 이름은 한 번만, 포함 > 저촉 > 접함 순 (필지마다 합침)
  const rank = { '포함': 0, '저촉': 1, '접함': 2 };
  const uses = {};
  res.forEach(r => pick(r.lu, 'landUses', 'field').forEach(f => {
    const n = f.prposAreaDstrcCodeNm, rel = f.cnflcAtNm || '';
    if (!n) return;
    if (!uses[n] || (rank[rel] ?? 9) < (rank[uses[n].rel] ?? 9)) uses[n] = { name: n, code: f.prposAreaDstrcCode || '', rel };
  }));
  const latest = r => pick(r.lc, 'landCharacteristicss', 'field').reduce((a, b) => (!a || +b.stdrYear > +a.stdrYear || (b.stdrYear === a.stdrYear && b.lastUpdtDt > a.lastUpdtDt) ? b : a), null);
  const lots = res.map((r, i) => {
    const led = pick(r.lf, 'ladfrlVOList', 'ladfrlVOList')[0] || null, ch = latest(r);
    return { pnu: r.pnu, name: (p.lotNames && p.lotNames[i]) || (led && led.mnnmSlno) || '', jimok: (led && led.lndcgrCodeNm) || (ch && ch.lndcgrCodeNm) || '', area: +((led && led.lndpclAr) || (ch && ch.lndpclAr) || 0), owner: (led && led.posesnSeCodeNm) || '', jiga: ch ? +ch.pblntfPclnd : 0, ch };
  });
  const main = lots[0], ch = main.ch;
  const uniq = a => [...new Set(a.filter(Boolean))].join(', ');
  const blds = res.flatMap(r => pick(r.bd, 'buildingAges', 'field')).map(b => ({ name: [b.buldNm, b.buldDongNm].filter(Boolean).join(' '), use: b.mainPrposCodeNm, gfa: +b.buldTotar || 0, up: +b.groundFloorCo || 0, down: +b.undgrndFloorCo || 0, ht: +b.buldHg || 0, str: b.strctCodeNm, ok: b.useConfmDe, kind: b.buldKndCodeNm }));
  const ok = res.some(r => r.lu || r.lf || r.lc || r.bd);
  const allArea = lots.every(l => l.area > 0) ? lots.reduce((t, l) => t + l.area, 0) : 0;
  p.eum = {
    date: new Date().toISOString().slice(0, 10), ok,
    uses: Object.values(uses),
    jimok: uniq(lots.map(l => l.jimok)), area: allArea, owner: uniq(lots.map(l => l.owner)),
    jiga: main.jiga, jigaYear: ch ? ch.stdrYear : '',
    road: ch ? ch.roadSideCodeNm : '', height: ch ? ch.tpgrphHgCodeNm : '', shape: ch ? ch.tpgrphFrmCodeNm : '', landUse: ch ? ch.ladUseSittnNm : '',
    lots: lots.length > 1 ? lots.map(({ ch: _c, ...l }) => l) : null,
    blds
  };
  // 앱 항목에 반영: 대장 면적, 용도지역, 지구단위계획
  if (p.eum.area > 0) { if (p.area && p.areaSrc !== '토지대장') p.areaGis = p.area; p.area = p.eum.area; p.areaSrc = '토지대장'; }
  if (p.eum.jiga) p.jiga = String(p.eum.jiga);
  const zone = p.eum.uses.find(u => /^UQA1/.test(u.code) && u.rel !== '접함');
  if (zone && g.DLS && g.DLS.ZONES && g.DLS.ZONES[zone.name.replace(/\s/g, '')]) { p.zone = zone.name.replace(/\s/g, ''); p.zoneSrc = 'vworld'; }
  const dist = p.eum.uses.find(u => /지구단위계획/.test(u.name));
  if (dist) p.district = dist.rel === '접함' ? '' : dist.name;
  return ok;
}

const relChip = r => `<span class="chip ${r === '포함' ? 'ok' : r === '저촉' ? 'chk' : ''}">${h(r || '-')}</span>`;
function card(p, eumUrl) {
  const e = p.eum;
  if (!e) return '';
  if (!e.ok) return `<div class="card" style="margin-top:14px"><div class="ttl"><h3>토지이용계획</h3></div><p style="color:var(--sub);margin:0">토지이용계획 자료를 받지 못했습니다. 잠시 후 다시 조회하거나 토지이음에서 확인해 주세요.</p></div>`;
  const law = e.uses.filter(u => /^UQ/.test(u.code)), other = e.uses.filter(u => !/^UQ/.test(u.code));
  const list = a => a.length ? a.map(u => `<li style="display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid var(--line)"><span>${h(u.name)}</span>${relChip(u.rel)}</li>`).join('') : '<li style="color:var(--sub);padding:7px 0">해당 없음</li>';
  const row = (k, v) => v ? `<tr><td style="color:var(--sub)">${k}</td><td>${v}</td></tr>` : '';
  return `<div class="card" style="margin-top:14px"><div class="ttl"><h3>토지이용계획 · 토지정보</h3><div class="row"><span class="chip ok">토지이음과 같은 자료 · ${h(e.date)}</span>${eumUrl ? `<a class="btn g small" target="_blank" rel="noopener" href="${eumUrl}" style="padding:7px 11px;font-size:13px;min-height:36px">확인서 열람</a>` : ''}</div></div>
   <div class="grid g2" style="gap:18px">
    <div><b style="font-size:14px">「국토계획법」 지역·지구 등</b><ul style="list-style:none;margin:6px 0 14px;padding:0">${list(law)}</ul>
         <b style="font-size:14px">다른 법령 등에 따른 지역·지구 등</b><ul style="list-style:none;margin:6px 0 0;padding:0">${list(other)}</ul></div>
    <div><table><tbody>
      ${row('지목', h(e.jimok))}${row(e.lots ? `면적 (토지대장 ${e.lots.length}필지 합)` : '면적 (토지대장)', e.area ? `<b>${won(e.area)}㎡</b>${p.areaGis ? ` <small style="color:var(--sub)">지적도 계산 ${won(p.areaGis)}㎡</small>` : ''}` : '')}
      ${row('개별공시지가', e.jiga ? `${won(e.jiga)}원/㎡ <small style="color:var(--sub)">(${h(e.jigaYear)})</small>` : '')}
      ${row('도로접면', h(e.road))}${row('지형', [e.height, e.shape].filter(Boolean).map(h).join(' · '))}${row('이용상황', h(e.landUse))}${row('소유구분', h(e.owner))}
    </tbody></table></div>
   </div>
   ${e.lots ? `<b style="font-size:14px;display:block;margin-top:16px">필지별 (${e.lots.length}필지)</b><div class="scroll"><table class="stack" style="margin-top:6px"><thead><tr><th>지번</th><th>지목</th><th class="n">면적</th><th class="n">공시지가</th><th>소유</th></tr></thead><tbody>${e.lots.map(l => `<tr><td data-l="지번">${h(l.name)}</td><td data-l="지목">${h(l.jimok)}</td><td data-l="면적" class="n">${l.area ? won(l.area) + '㎡' : '-'}</td><td data-l="공시지가" class="n">${l.jiga ? won(l.jiga) + '원' : '-'}</td><td data-l="소유">${h(l.owner)}</td></tr>`).join('')}<tr><td><b>합계</b></td><td></td><td class="n"><b>${e.area ? won(e.area) + '㎡' : '-'}</b></td><td></td><td></td></tr></tbody></table></div>` : ''}
   ${e.blds.length ? `<b style="font-size:14px;display:block;margin-top:16px">기존 건축물 (${e.blds.length}동)</b><div class="scroll"><table class="stack" style="margin-top:6px"><thead><tr><th>건물</th><th>용도</th><th>구조</th><th class="n">층수</th><th class="n">높이</th><th class="n">연면적</th><th>사용승인</th></tr></thead><tbody>${e.blds.map(b => `<tr><td data-l="건물">${h(b.name)}</td><td data-l="용도">${h(b.use)}</td><td data-l="구조">${h(b.str)}</td><td data-l="층수" class="n">지상${b.up}${b.down ? '/지하' + b.down : ''}</td><td data-l="높이" class="n">${b.ht ? b.ht + 'm' : '-'}</td><td data-l="연면적" class="n">${won(b.gfa)}㎡</td><td data-l="사용승인">${h(b.ok)}</td></tr>`).join('')}</tbody></table></div>` : ''}
   <p class="sample" style="margin:12px 0 0">포함=대지 안, 저촉=일부 걸침, 접함=경계에 닿음. 법적 효력은 토지이용계획확인서로 최종 확인하세요.</p></div>`;
}

g.DLS = Object.assign(g.DLS || {}, { landinfo: { fetch: fetchAll, card } });
})(typeof window !== 'undefined' ? window : globalThis);
