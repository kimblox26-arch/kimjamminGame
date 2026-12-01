#!/usr/bin/env python3
"""파도 시뮬레이터 APK 패키저 (Android SDK 없이)
 - AndroidManifest.xml 을 안드로이드 바이너리 XML(AXML)로 직접 인코딩
 - resources.arsc (앱 아이콘 1개) 를 직접 작성
 - 아이콘 PNG 를 그림으로 생성 (Pillow)
 - 압축하지 않는 항목은 4바이트 정렬하여 서명 전 APK(zip) 작성
"""
import argparse, io, os, struct, zipfile

PKG = 'com.kimjammin.wavesim'
LABEL = '파도 시뮬레이터'
VERSION_CODE, VERSION_NAME = 1, '1.0'
MIN_SDK, TARGET_SDK = 24, 34
ICON_PATH = 'res/mipmap-xxxhdpi-v4/ic_launcher.png'
ICON_ID = 0x7f010000
NS = 'http://schemas.android.com/apk/res/android'
ATTR = {  # android.R.attr
    'theme': 0x01010000, 'label': 0x01010001, 'icon': 0x01010002, 'name': 0x01010003, 'exported': 0x01010010,
    'launchMode': 0x0101001d, 'screenOrientation': 0x0101001e, 'configChanges': 0x0101001f,
    'minSdkVersion': 0x0101020c, 'versionCode': 0x0101021b, 'versionName': 0x0101021c,
    'targetSdkVersion': 0x01010270, 'allowBackup': 0x01010280, 'hardwareAccelerated': 0x010102d3,
}
T_REF, T_STR, T_DEC, T_HEX, T_BOOL = 0x01, 0x03, 0x10, 0x11, 0x12
THEME_BLACK_NOTITLE_FULLSCREEN = 0x0103000a


def string_pool(strings):
    """UTF-16 문자열 풀 청크"""
    offs, data = [], b''
    for s in strings:
        offs.append(len(data))
        u = s.encode('utf-16-le')
        n = len(u) // 2
        assert n < 0x8000
        data += struct.pack('<H', n) + u + b'\0\0'
    while len(data) % 4:
        data += b'\0'
    hdr = 28
    start = hdr + 4 * len(strings)
    body = b''.join(struct.pack('<I', o) for o in offs) + data
    return struct.pack('<HHIIIIII', 0x0001, hdr, hdr + len(body), len(strings), 0, 0, start, 0) + body


def axml(tree):
    """tree: (name, [(attrname, type, value, ns?)], children)"""
    mapped = []                      # 리소스 ID가 있는 속성 이름 (풀 앞쪽, 리소스 맵과 같은 순서)
    other = ['android', NS]

    def collect(node):
        name, attrs, kids = node
        if name not in other:
            other.append(name)
        for a, t, v, ns in attrs:
            if ns and a in ATTR:
                if a not in mapped:
                    mapped.append(a)
            elif a not in other:
                other.append(a)
            if t == T_STR and v not in other:
                other.append(v)
        for k in kids:
            collect(k)
    collect(tree)
    strings = mapped + [s for s in other if s not in mapped]
    idx = {s: i for i, s in enumerate(strings)}
    NONE = 0xFFFFFFFF
    out = []

    def node_hdr(typ, size, line=1):
        return struct.pack('<HHIII', typ, 16, size, line, NONE)

    def start(node):
        name, attrs, kids = node
        rows = []
        for a, t, v, ns in attrs:
            rid = ATTR[a] if ns else 0xFFFFFFFF
            if t == T_STR:
                raw, data = idx[v], idx[v]
            elif t == T_BOOL:
                raw, data = NONE, 0xFFFFFFFF if v else 0
            else:
                raw, data = NONE, v
            rows.append((rid, struct.pack('<IIIHBBI', idx[NS] if ns else NONE, idx[a], raw, 8, 0, t, data)))
        rows.sort(key=lambda r: r[0])           # 리소스 ID 오름차순 (안드로이드 파서 요구)
        body = struct.pack('<IIHHHHHH', NONE, idx[name], 20, 20, len(rows), 0, 0, 0) + b''.join(r[1] for r in rows)
        out.append(node_hdr(0x0102, 16 + len(body)) + body)
        for k in kids:
            start(k)
        out.append(node_hdr(0x0103, 24) + struct.pack('<II', NONE, idx[name]))

    out.append(node_hdr(0x0100, 24) + struct.pack('<II', idx['android'], idx[NS]))
    start(tree)
    out.append(node_hdr(0x0101, 24) + struct.pack('<II', idx['android'], idx[NS]))
    pool = string_pool(strings)
    rmap = struct.pack('<HHI', 0x0180, 8, 8 + 4 * len(mapped)) + b''.join(struct.pack('<I', ATTR[a]) for a in mapped)
    body = pool + rmap + b''.join(out)
    return struct.pack('<HHI', 0x0003, 8, 8 + len(body)) + body


def manifest():
    A = lambda n, t, v: (n, t, v, True)
    tree = ('manifest', [A('versionCode', T_DEC, VERSION_CODE), A('versionName', T_STR, VERSION_NAME), ('package', T_STR, PKG, False)], [
        ('uses-sdk', [A('minSdkVersion', T_DEC, MIN_SDK), A('targetSdkVersion', T_DEC, TARGET_SDK)], []),
        ('application', [A('theme', T_REF, THEME_BLACK_NOTITLE_FULLSCREEN), A('label', T_STR, LABEL), A('icon', T_REF, ICON_ID),
                         A('allowBackup', T_BOOL, False), A('hardwareAccelerated', T_BOOL, True)], [
            ('activity', [A('name', T_STR, PKG + '.MainActivity'), A('exported', T_BOOL, True), A('launchMode', T_DEC, 2),
                          A('screenOrientation', T_DEC, 6), A('configChanges', T_HEX, 0x0FF0)], [
                ('intent-filter', [], [
                    ('action', [A('name', T_STR, 'android.intent.action.MAIN')], []),
                    ('category', [A('name', T_STR, 'android.intent.category.LAUNCHER')], []),
                ]),
            ]),
        ]),
    ])
    return axml(tree)


def arsc():
    gpool = string_pool([ICON_PATH])
    tpool = string_pool(['mipmap'])
    kpool = string_pool(['ic_launcher'])
    spec = struct.pack('<HHIBBHI', 0x0202, 16, 16 + 4, 1, 0, 0, 1) + struct.pack('<I', 0x0100)
    cfg = bytearray(64)
    struct.pack_into('<I', cfg, 0, 64)
    struct.pack_into('<H', cfg, 14, 640)        # density = xxxhdpi
    struct.pack_into('<H', cfg, 24, 4)          # sdkVersion = 4 (-v4)
    entries = struct.pack('<HHI', 8, 0, 0) + struct.pack('<HBBI', 8, 0, T_STR, 0)
    thdr = 20 + 64
    typ = struct.pack('<HHIBBHII', 0x0201, thdr, thdr + 4 + len(entries), 1, 0, 0, 1, thdr + 4) + bytes(cfg) + struct.pack('<I', 0) + entries
    name = PKG.encode('utf-16-le').ljust(256, b'\0')
    phdr = 288
    pbody = tpool + kpool + spec + typ
    pkg = struct.pack('<HHII', 0x0200, phdr, phdr + len(pbody), 0x7f) + name + struct.pack('<IIIII', phdr, 1, phdr + len(tpool), 1, 0) + pbody
    body = gpool + pkg
    return struct.pack('<HHII', 0x0002, 12, 12 + len(body), 1) + body


def icon_png(size=192):
    from PIL import Image, ImageDraw
    S = size * 4
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    bg = Image.new('RGBA', (S, S))
    px = bg.load()
    for y in range(S):
        t = y / S
        c = (int(70 + 120 * t), int(150 + 80 * t), int(225 + 20 * t), 255)
        for x in range(S):
            px[x, y] = c
    mask = Image.new('L', (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=255)
    im.paste(bg, (0, 0), mask)
    d = ImageDraw.Draw(im)
    u = S / 100
    # 해, 도시, 벽
    d.ellipse([70 * u, 12 * u, 86 * u, 28 * u], fill=(255, 246, 210, 255))
    for x0, w, h, col in [(60, 10, 38, (226, 233, 240)), (71, 12, 50, (205, 216, 226)), (84, 10, 30, (232, 238, 243))]:
        d.rectangle([x0 * u, (82 - h) * u, (x0 + w) * u, 84 * u], fill=col + (255,))
        for yy in range(int(82 - h + 4), 80, 6):
            for xx in range(x0 + 2, x0 + w - 2, 4):
                d.rectangle([xx * u, yy * u, (xx + 2) * u, (yy + 3) * u], fill=(120, 165, 200, 255))
    d.rectangle([52 * u, 52 * u, 58 * u, 84 * u], fill=(150, 156, 160, 255))
    # 파도
    wave = [(0, 84), (6, 80), (12, 66), (18, 50), (25, 37), (33, 29), (42, 27), (50, 30), (55, 37), (54, 45), (49, 49), (44, 46),
            (41, 41), (36, 43), (33, 50), (35, 60), (42, 70), (52, 76), (64, 80), (100, 82), (100, 100), (0, 100)]
    d.polygon([(x * u, y * u) for x, y in wave], fill=(25, 105, 175, 255))
    d.line([(x * u, y * u) for x, y in [(14, 58), (20, 44), (28, 34), (37, 29), (46, 29), (52, 34)]], fill=(255, 255, 255, 255), width=int(4 * u), joint='curve')
    for x, y, r in [(56, 28, 2.4), (60, 23, 1.8), (53, 21, 1.6), (63, 30, 1.4)]:
        d.ellipse([(x - r) * u, (y - r) * u, (x + r) * u, (y + r) * u], fill=(235, 248, 255, 255))
    d.rectangle([0, 92 * u, 100 * u, 100 * u], fill=(226, 196, 130, 255))
    im2 = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    im2.paste(im, (0, 0), mask)
    out = io.BytesIO()
    im2.resize((size, size), Image.LANCZOS).save(out, 'PNG', optimize=True)
    return out.getvalue()


def write_zip(path, items):
    """items: (name, data, stored). 압축 안 한 항목은 4바이트 정렬 (zipalign과 같은 0xD935 extra 필드)"""
    with zipfile.ZipFile(path, 'w') as z:
        for name, data, stored in items:
            zi = zipfile.ZipInfo(name, date_time=(2026, 12, 1, 0, 0, 0))
            zi.create_system = 0
            zi.external_attr = 0
            if stored:
                zi.compress_type = zipfile.ZIP_STORED
                off = z.fp.tell() + 30 + len(name.encode())
                pad = (-(off + 6)) % 4
                zi.extra = struct.pack('<HHH', 0xD935, 2 + pad, 4) + b'\0' * pad
            else:
                zi.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(zi, data, compress_type=zi.compress_type, compresslevel=9 if not stored else None)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dex', required=True)
    ap.add_argument('--www', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--icon-out')
    a = ap.parse_args()
    icon = icon_png(192)
    if a.icon_out:
        open(a.icon_out, 'wb').write(icon_png(512))
    items = [('AndroidManifest.xml', manifest(), False), ('classes.dex', open(a.dex, 'rb').read(), False),
             ('resources.arsc', arsc(), True), (ICON_PATH, icon, True)]
    web = []
    for f in ['index.html', 'style.css']:
        web.append(f)
    for f in sorted(os.listdir(os.path.join(a.www, 'js'))):
        if f.endswith('.js'):
            web.append('js/' + f)
    for f in web:
        items.append(('assets/www/' + f, open(os.path.join(a.www, f), 'rb').read(), False))
    write_zip(a.out, items)
    print('unsigned apk:', a.out, os.path.getsize(a.out), 'bytes,', len(items), 'entries')


if __name__ == '__main__':
    main()
