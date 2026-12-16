# base.hwpx(정상 문서) -> js/hwpx-base.js 틀 생성.  python -I make_hwpx_base.py base.hwpx out.js
import sys, zipfile, json, re
z = zipfile.ZipFile(sys.argv[1])
keep = ['version.xml','settings.xml','META-INF/container.rdf','Contents/content.hpf','META-INF/container.xml','META-INF/manifest.xml','Contents/header.xml']
files = {n: z.read(n).decode('utf-8') for n in keep}
h = files['Contents/header.xml']
def border(i, fill):
    s = '<hh:borderFill id="%d" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"><hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>' % i
    for side in ('leftBorder','rightBorder','topBorder','bottomBorder'):
        s += '<hh:%s type="SOLID" width="0.12 mm" color="#000000"/>' % side
    s += '<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/>'
    if fill: s += '<hc:fillBrush><hc:winBrush faceColor="%s" hatchColor="#999999" alpha="0"/></hc:fillBrush>' % fill
    return s + '</hh:borderFill>'
h = h.replace('<hh:borderFills itemCnt="2">', '<hh:borderFills itemCnt="4">').replace('</hh:borderFills>', border(3,None)+border(4,'#DDE8EE')+'</hh:borderFills>')
base = re.search(r'<hh:charPr id="0".*?</hh:charPr>', h, re.S).group(0)
def char(i, height):
    c = base.replace('<hh:charPr id="0"', '<hh:charPr id="%d"' % i).replace('height="1000"','height="%d"' % height)
    return c.replace('<hh:underline', '<hh:bold/><hh:underline')
h = h.replace('<hh:charProperties itemCnt="7">','<hh:charProperties itemCnt="9">').replace('</hh:charProperties>', char(7,1600)+char(8,1100)+'</hh:charProperties>')
files['Contents/header.xml'] = h
s = z.read('Contents/section0.xml').decode('utf-8')
a = s.index('<hp:p ')
files['secOpen'] = s[:a]
b = s.index('<hp:run charPrIDRef="0"><hp:t>', a)
files['firstRun'] = s[s.index('<hp:run', a):b]   # secPr, colPr
open(sys.argv[2],'w',encoding='utf-8').write('(function(g){g.HWPX_BASE=' + json.dumps(files, ensure_ascii=False) + ';})(typeof window!=="undefined"?window:globalThis);\n')
