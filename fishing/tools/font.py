# 게임에 쓰인 글자만 남긴 Jua 글꼴(OFL)을 font.css 에 넣는다.
# 사용: python3 tools/font.py <@fontsource/jua 폴더>
import sys, re, os, base64, io
from fontTools import subset
from fontTools.ttLib import TTFont
src = sys.argv[1]; root = os.path.join(os.path.dirname(__file__), '..')
chars = set(chr(c) for c in range(32, 127)) | set('★·…▶♪→×%')
for f in ['index.html', 'js/game.js', 'js/fish.js']:
    t = open(os.path.join(root, f), encoding='utf8').read()
    if f.endswith('.js'):
        t = re.sub(r'/\*.*?\*/', '', t, flags=re.S)
        t = re.sub(r'(^|\s)//[^\n]*', '', t)
    chars |= set(t)
chars = {c for c in chars if c >= ' '}
css = open(os.path.join(src, 'index.css'), encoding='utf8').read()
out = ['/* Jua (SIL Open Font License 1.1, The BM JUA Project Authors) - 게임에 쓰인 글자만 */']
total = 0
for blk in re.findall(r'@font-face\s*{(.*?)}', css, re.S):
    m = re.search(r"url\(\./files/([^)]+\.woff2)\)", blk); r = re.search(r'unicode-range:\s*([^;]+);', blk)
    if not m or not r: continue
    cps = set()
    for part in r.group(1).split(','):
        part = part.strip()[2:]
        if '-' in part: a, b = part.split('-'); cps |= set(range(int(a, 16), int(b, 16) + 1))
        elif '?' not in part: cps.add(int(part, 16))
    need = sorted(ord(c) for c in chars if ord(c) in cps)
    if not need: continue
    font = TTFont(os.path.join(src, 'files', m.group(1)))
    have = set(font.getBestCmap())
    need = [c for c in need if c in have]
    if not need: continue
    opt = subset.Options(); opt.flavor = 'woff2'; opt.layout_features = ['*']
    ss = subset.Subsetter(opt); ss.populate(unicodes=need); ss.subset(font)
    b = io.BytesIO(); font.flavor = 'woff2'; font.save(b); d = b.getvalue(); total += len(d)
    rng = ','.join('U+%X' % c for c in need)
    out.append("@font-face{font-family:'Jua';font-style:normal;font-weight:400;font-display:block;src:url(data:font/woff2;base64,%s) format('woff2');unicode-range:%s}" % (base64.b64encode(d).decode(), rng))
open(os.path.join(root, 'font.css'), 'w').write('\n'.join(out) + '\n')
print(len(chars), 'chars,', len(out) - 1, 'faces,', total // 1024, 'KB')
