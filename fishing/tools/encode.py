# 구운 원본 픽셀을 JPEG/PNG로 줄여 js/bake.js (data URL) 로 만든다
import sys, json, base64, io
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
m = json.load(open(src + '/meta.json'))
def raw(name, w, h): return Image.frombytes('RGBA', (w, h), open(f'{src}/{name}.raw', 'rb').read())
def url(img, fmt, **kw):
    b = io.BytesIO(); img.save(b, fmt, **kw); d = b.getvalue()
    print(f'  {fmt} {img.size} {len(d)//1024} KB')
    return f'data:image/{fmt.lower()};base64,' + base64.b64encode(d).decode()
sc = raw('scene', m['w'], m['h'])
r, g, b, a = sc.split()
out = {
  'scene': url(Image.merge('RGB', (r, g, b)), 'JPEG', quality=90, subsampling=0, optimize=True),
  # 물 아래 깊이 (1 = 물 위)
  'alpha': url(a, 'PNG', optimize=True),
  'refl': url(raw('refl', m['rw'], m['rh']).convert('RGB'), 'JPEG', quality=85, optimize=True),
  'sun': url(raw('sun', m['sw'], m['sh']).split()[0], 'JPEG', quality=90, optimize=True),
  # 가림 판정 깊이: R,G = 16비트 깊이/4, B = 물 위로 나온 것
  'z': url(raw('z', m['rw'], m['rh']).convert('RGB'), 'PNG', optimize=True),
}
meta = {k: m[k] for k in ('w', 'h', 'aspect', 'fn')}
with open(dst, 'w') as f:
    f.write('// 미리 구운 3D 계곡 장면 (tools/bake.js 로 만듦, 직접 고치지 말 것)\n')
    f.write('window.FG = window.FG || {};\nFG.BAKE = ' + json.dumps(dict(meta, **out), separators=(',', ':')) + ';\n')
print('wrote', dst)
