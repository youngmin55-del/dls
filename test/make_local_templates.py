# 내 PC 전용: 정보자료의 체크리스트 원본을 local/templates.js 로 만들어 앱이 바로 쓰게 함 (git 제외)
import base64, glob, json, os, io
out = [{'name': os.path.basename(f), 'b64': base64.b64encode(open(f, 'rb').read()).decode()} for f in glob.glob('정보자료/한국건축규정/*.xlsx')]
io.open('local/templates.js', 'w', encoding='utf-8').write('window.DLS_LOCAL=' + json.dumps(out, ensure_ascii=False) + ';\n')
print(len(out))
