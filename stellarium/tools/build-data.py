#!/usr/bin/env python3
"""d3-celestial(BSD-3) 데이터를 압축 ES 모듈(data/sky.js)로 변환.
사용: python3 build-data.py <d3-celestial/data 경로> <출력 sky.js>"""
import json, sys, os
src, out = sys.argv[1], sys.argv[2]
L = lambda f: json.load(open(os.path.join(src, f), encoding='utf-8'))
ra = lambda x: (x + 360) % 360
MAXMAG = 7.5

names = L('starnames.json')
stars, sn = [], {}
for f in L('stars.8.json')['features']:
    p = f['properties']
    if p['mag'] > MAXMAG: continue
    lon, lat = f['geometry']['coordinates']
    try: bv = float(p['bv'])
    except: bv = 0.6
    stars += [round(ra(lon) * 100), round(lat * 100), round(p['mag'] * 100), round(bv * 100), f['id']]
    n = names.get(str(f['id']))
    if n and (n.get('ko') or n.get('name') or n.get('bayer')):
        sn[f['id']] = [n.get('ko') or n.get('name') or '', n.get('name') or '', n.get('desig') or '', n.get('c') or '']

cons = []
cmeta = {c['id']: c for c in L('constellations.json')['features']}
for f in L('constellations.lines.json')['features']:
    c = cmeta[f['id']]; p = c['properties']
    lines = [[v for pt in ln for v in (round(ra(pt[0]), 3), round(pt[1], 3))] for ln in f['geometry']['coordinates']]
    lon, lat = c['geometry']['coordinates']
    cons.append({'id': f['id'], 'ko': p.get('ko', p['name']), 'en': p['name'], 'gen': p.get('gen', ''),
                 'ra': round(ra(lon), 2), 'dec': round(lat, 2), 'rank': int(p.get('rank', 3)), 'l': lines})

mw = []
for f in L('mw.json')['features']:
    polys = []
    for poly in f['geometry']['coordinates']:
        for ring in poly:
            polys.append([v for pt in ring for v in (round(pt[0] * 10), round(pt[1] * 10))])
    mw.append(polys)

dso = []
for f in L('messier.json')['features']:
    p = f['properties']; lon, lat = f['geometry']['coordinates']
    try: dim = float(str(p.get('dim', '5')).split('x')[0])
    except: dim = 5.0
    dso.append([f['id'], round(ra(lon), 3), round(lat, 3), p.get('type', ''), p.get('mag', 9), dim, p.get('alt', '')])

data = {'stars': stars, 'names': sn, 'cons': cons, 'mw': mw, 'dso': dso}
with open(out, 'w', encoding='utf-8') as o:
    o.write('// 생성 파일: tools/build-data.py — 원본 데이터 d3-celestial (BSD-3-Clause, Olaf Frohn)\n')
    o.write('export const SKY = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(stars) // 5, 'stars', len(sn), 'names', len(cons), 'cons', os.path.getsize(out), 'bytes')
