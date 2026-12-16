# 법령·조례 원문과 별표를 국가법령정보센터에서 받아 js/lawdata.js 생성.  python -I tools/update_law.py
import re, html, io, json, os, sys, zlib, struct, datetime, urllib.request, urllib.parse
sys.stdout.reconfigure(encoding='utf-8')
BASE = 'https://www.law.go.kr'
UA = {'User-Agent': 'Mozilla/5.0', 'Referer': BASE + '/'}
ORDINANCES = ['부산광역시도시계획조례', '부산광역시건축조례', '부산광역시주차장설치및관리조례']
LAWS = ['건축법', '건축법시행령', '건축법시행규칙', '건축물의피난ㆍ방화구조등의기준에관한규칙', '건축물의설비기준등에관한규칙',
        '국토의계획및이용에관한법률', '국토의계획및이용에관한법률시행령', '주차장법', '주차장법시행령', '주차장법시행규칙', '주택건설기준등에관한규정',
        '녹색건축물조성지원법', '장애인ㆍ노인ㆍ임산부등의편의증진보장에관한법률시행령', '자전거이용활성화에관한법률시행령']

PARTIAL = {'건축법': '20261112'}  # 법률 제21880호: 제61조① 먼저 시행

def get(url, data=None):
    r = urllib.request.Request(url, data=urllib.parse.urlencode(data).encode() if data else None, headers=UA)
    return urllib.request.urlopen(r, timeout=90).read()

def plain(body):
    # 표가 그림으로 들어간 곳은 대체글(alt)에 내용이 있으므로 살림
    body = re.sub(r'<img alt="([^"]*\n[^"]*)"[^>]*>', lambda m: '\n[그림 표] ' + m.group(1).replace('\n', '<br>') + '\n', body)
    t = re.sub(r'<script.*?</script>|<style.*?</style>', '', body, flags=re.S)
    t = re.sub(r'<br\s*/?>|</p>|</div>|</li>|</h\d>|</tr>', '\n', t)
    t = html.unescape(re.sub(r'<[^>]+>', '', t))
    t = re.sub(r'[ \t\r\xa0]+', ' ', t)
    return re.sub(r'\n\s*\n+', '\n', t).strip()

def cfb(data):
    # OLE 복합문서(.hwp) 최소 판독기: {경로: 바이트}
    u = lambda o: struct.unpack_from('<I', data, o)[0]
    ss, mss = 1 << struct.unpack_from('<H', data, 30)[0], 64
    sec = lambda n: data[(n + 1) * ss:(n + 2) * ss]
    difat = [u(76 + 4 * i) for i in range(109)]
    n = u(68)
    while n < 0xfffffffa:
        v = struct.unpack('<%dI' % (ss // 4), sec(n)); difat += v[:-1]; n = v[-1]
    fat = []
    for d in difat:
        if d < 0xfffffffa: fat += struct.unpack('<%dI' % (ss // 4), sec(d))
    def chain(n, table):
        out = []
        while n < 0xfffffffa: out.append(n); n = table[n]
        return out
    read = lambda n: b''.join(sec(i) for i in chain(n, fat))
    d = read(u(48))
    es = [d[i:i + 128] for i in range(0, len(d), 128)]
    info = []
    for e in es:
        ln = struct.unpack_from('<H', e, 64)[0]
        l, r, c = struct.unpack_from('<3I', e, 68)
        info.append((e[:max(0, ln - 2)].decode('utf-16le'), e[66], l, r, c, struct.unpack_from('<I', e, 116)[0], struct.unpack_from('<I', e, 120)[0]))
    mini = read(info[0][5])
    mf = []
    for i in chain(u(60), fat): mf += struct.unpack('<%dI' % (ss // 4), sec(i))
    out = {}
    def walk(i, path):
        if i >= 0xfffffffa: return
        name, kind, l, r, c, start, size = info[i]
        walk(l, path); walk(r, path)
        if kind == 1: walk(c, path + name + '/')
        elif kind == 2:
            raw = b''.join(mini[k * mss:(k + 1) * mss] for k in chain(start, mf)) if size < 4096 else read(start)
            out[path + name] = raw[:size]
    walk(info[0][4], '')
    return out

def hwp_text(data):
    f = cfb(data)
    packed = f['FileHeader'][36] & 1
    out = []
    for s in sorted((k for k in f if k.startswith('BodyText/')), key=lambda k: int(k[16:])):
        b = f[s]
        if packed: b = zlib.decompress(b, -15)
        p = 0
        while p + 4 <= len(b):
            h = struct.unpack_from('<I', b, p)[0]; p += 4
            tag, size = h & 0x3ff, h >> 20
            if size == 0xfff: size = struct.unpack_from('<I', b, p)[0]; p += 4
            if tag == 67:
                d = b[p:p + size]; i = 0; line = ''
                while i + 1 < len(d):
                    c = d[i] | d[i + 1] << 8
                    if c >= 32: line += chr(c); i += 2
                    elif c in (0, 10, 13): i += 2
                    elif c in (24, 25, 26, 27, 28, 29, 30, 31): line += ' '; i += 2
                    else: i += 16   # 확장 제어문자
                if line.strip(): out.append(line.strip())
            p += size
    return '\n'.join(out)

def ordinance(name):
    url = BASE + '/' + urllib.parse.quote('자치법규') + '/' + urllib.parse.quote(name)
    page = get(url).decode('utf-8', 'replace')
    v = {k: re.search(r'id="%s" value="([^"]*)"' % k, page).group(1) for k in ('ordinSeq', 'ordinId', 'gubun')}
    body = get(BASE + '/LSW/ordinInfoR.do', v).decode('utf-8', 'replace')
    doc = {'name': name, 'url': url, 'text': plain(body), 'tables': []}
    seen = set()
    for u in re.findall(r'flDownload\.do\?gubun=ELIS&amp;flSeq=\d+&amp;flNm=[^\'"]+', body):
        u = html.unescape(u); seq = re.search(r'flSeq=(\d+)', u).group(1)
        title = urllib.parse.unquote_plus(u.split('flNm=')[1])
        if not title.startswith('[별표') or seq in seen: continue
        seen.add(seq)
        link = BASE + '/LSW/flDownload.do?gubun=ELIS&flSeq=' + seq
        d = get(link)
        t = hwp_text(d) if d[:4] == b'\xd0\xcf\x11\xe0' else ''
        doc['tables'].append({'title': title, 'url': link, 'text': t})
    return doc

def law(name):
    url = BASE + '/' + urllib.parse.quote('법령') + '/' + urllib.parse.quote(name)
    page = get(url).decode('utf-8', 'replace')
    seq = re.search(r'id="lsiSeq" value="(\d+)"', page).group(1)
    efyd = re.search(r"efYd = '(\d{8})'", page).group(1)
    # 장래 시행본이 최신으로 나오면, 오늘 이전의 가장 늦은 시행일(부분 시행일)로 요청
    note = ''
    today = datetime.date.today().strftime('%Y%m%d')
    if efyd > today:
        if name not in PARTIAL: note = '장래 시행본(%s) — 현행 조문과 다를 수 있음' % efyd
        else: efyd = PARTIAL[name]
    body = get(BASE + '/LSW/lsInfoR.do', {'lsiSeq': seq, 'efYd': efyd, 'chrClsCd': '010202', 'ancYnChk': '0'}).decode('utf-8', 'replace')
    t = plain(body)
    tables, seen = [], set()
    for m in re.finditer(r'(\[별표[^\]]*\][^<]{0,90})</a>\s*<a href="flDownload\.do\?gubun=&amp;flSeq=(\d+)', body):
        title, fseq = html.unescape(m.group(1)).strip(), m.group(2)
        if fseq in seen or '삭제' in title: continue
        seen.add(fseq)
        link = BASE + '/LSW/flDownload.do?flSeq=' + fseq
        d = get(link)
        tables.append({'title': title, 'url': link, 'text': hwp_text(d) if d[:4] == bytes.fromhex('d0cf11e0') else ''})
    return {'name': name, 'url': url, 'text': t, 'tables': tables, 'efyd': efyd, 'note': note}

docs, failed = [], []
for fn, names in ((ordinance, ORDINANCES), (law, LAWS)):
    for n in names:
        try:
            d = fn(n)
            head = re.search(r'\[시행[^\]]*\][^\n]*', d['text'])
            d['version'] = head.group(0).strip() if head else '[시행 %s.%s.%s]' % (d['efyd'][:4], d['efyd'][4:6], d['efyd'][6:])
            arts = len(re.findall(r'(?m)^ ?제\d+조(?:의\d+)?\(', d['text']))
            if arts < 3: raise ValueError('조문을 읽지 못함 (%d)' % arts)
            docs.append(d)
            print('OK', n, d['version'][:40], '조문', arts, '별표', len(d['tables']), '(빈 별표 %d)' % sum(not t['text'] for t in d['tables']))
        except Exception as e:
            failed.append(n); print('실패', n, e)
out = {'fetched': datetime.date.today().isoformat(), 'docs': docs, 'failed': failed}
io.open('js/lawdata.js', 'w', encoding='utf-8', newline='\n').write('window.DLS_LAW=' + json.dumps(out, ensure_ascii=False) + ';\n')
print('저장 js/lawdata.js', os.path.getsize('js/lawdata.js'), '실패', failed)
