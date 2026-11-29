# 볼파틱 2 아이콘 만들기: python3 tools/make-icon.py  (tikpaball 폴더에서, Pillow 필요)
# 볼파이트 스타일: 흰 바탕 · 검은 경기장 테두리 · 부딪히는 파란 공/빨간 공 · 초록 '2' 배지
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = 1024
im = Image.new('RGB', (S, S), 'white')
d = ImageDraw.Draw(im)
INK, BLUE, RED, GREEN, GRAY = '#000000', '#3b82f6', '#ef4444', '#2fc455', '#b9bec3'

# 경기장
d.rectangle([118, 170, 906, 958], outline=INK, width=60)
# 속도 줄 (파란 공 뒤)
for i, (x0, y0, ln) in enumerate([(190, 330, 120), (170, 420, 150), (200, 510, 110)]):
    d.line([x0, y0, x0 + ln, y0 - 40], fill=GRAY, width=26)


def ball(cx, cy, r, col):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=INK)
    d.ellipse([cx - r + 16, cy - r + 16, cx + r - 16, cy + r - 16], fill=col)
    d.ellipse([cx - r + 62, cy - r + 62, cx + r - 62, cy + r - 62], fill='white')


ball(430, 470, 165, BLUE)
ball(650, 715, 165, RED)
# 부딪히는 순간 반짝 (두 공 사이)
for (x0, y0, x1, y1) in [(585, 520, 625, 470), (630, 560, 690, 540), (560, 470, 560, 410)]:
    d.line([x0, y0, x1, y1], fill=INK, width=22)
# 초록 '2' 배지 (오른쪽 위, 살짝 기울임)
badge = Image.new('RGBA', (330, 330), (0, 0, 0, 0))
bd = ImageDraw.Draw(badge)
bd.rounded_rectangle([20, 20, 310, 310], radius=46, fill=GREEN, outline=INK, width=26)
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 230)
bb = bd.textbbox((0, 0), '2', font=font)
bd.text(((330 - (bb[2] - bb[0])) / 2 - bb[0], (330 - (bb[3] - bb[1])) / 2 - bb[1] - 4), '2', font=font, fill='white', stroke_width=12, stroke_fill=INK)
badge = badge.rotate(-10, resample=Image.BICUBIC, expand=True)
im.paste(badge, (S - badge.width - 30, 18), badge)

outs = {'assets/icon-512.png': 512, 'assets/icon-192.png': 192, 'assets/logo.png': 512}
for dpi, n in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    outs[f'android/res/mipmap-{dpi}/ic_launcher.png'] = n
for path, n in outs.items():
    im.resize((n, n), Image.LANCZOS).save(os.path.join(ROOT, path), optimize=True)
print('ok', len(outs))
