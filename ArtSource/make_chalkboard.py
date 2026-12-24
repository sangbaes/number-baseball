"""다크 모드 배경: 흰 분필 낙서가 조금 남은 칠판.
실행: python3 ArtSource/make_chalkboard.py   (Pillow, numpy 필요)
결과: Assets.xcassets/chalkboard.imageset/chalkboard.jpg (1290x2796, 세로 화면 3x)
낙서는 글자 읽기를 방해하지 않도록 흐리게(LEVEL) 그린다. 난수 씨앗(SEED)을 바꾸면 배치가 달라진다."""
import os, math, json, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

A = os.path.dirname(os.path.abspath(__file__)) + '/../number-baseball/number-baseball/Assets.xcassets/'
W, H = 1290, 2796
SEED = 7
LEVEL = 0.30          # 낙서 진하기 (0~1)
BOARD = (30, 50, 43)  # 칠판 바탕색
FONT = '/System/Library/Fonts/Supplemental/Chalkduster.ttf'
rnd = random.Random(SEED)
rng = np.random.default_rng(SEED)


def cloud(scale, blur):
    """부드러운 얼룩 무늬 (0~1)"""
    small = Image.fromarray((rng.random((H // scale + 2, W // scale + 2)) * 255).astype('uint8'))
    im = small.resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(blur))
    a = np.asarray(im, dtype='float32')
    return (a - a.min()) / (a.max() - a.min())


# ── 칠판 바탕: 얼룩 + 지우개 자국 + 가장자리 어둡게 ──
base = np.ones((H, W, 3), dtype='float32') * np.array(BOARD, dtype='float32')
base *= (0.86 + 0.28 * cloud(90, 40))[..., None]
# 지우개로 문지른 자국: 가로로 길게 번진 흰 가루
smear = np.asarray(Image.fromarray((rng.random((H // 6, W // 160 + 2)) * 255).astype('uint8'))
                   .resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(6)), dtype='float32') / 255
dust = np.clip(cloud(140, 60) - 0.45, 0, 1) * 2.0 * (0.5 + 0.5 * smear)
base += dust[..., None] * np.array((34, 38, 36), dtype='float32')
base += (rng.random((H, W, 1)) - 0.5) * 7  # 고운 입자
yy, xx = np.mgrid[0:H, 0:W]
vig = 1 - 0.30 * (((xx / W - .5) * 2) ** 2 + ((yy / H - .5) * 2) ** 2) / 2
base *= vig[..., None]

# ── 분필 낙서 (흰색 마스크에 그린 뒤 거친 질감을 곱한다) ──
mask = Image.new('L', (W, H), 0)
d = ImageDraw.Draw(mask)


def stroke(pts, w=7, wobble=2.5):
    """손으로 그은 것처럼 조금 흔들리는 선"""
    out = []
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(2, int(math.hypot(x1 - x0, y1 - y0) / 14))
        for i in range(n):
            t = i / n
            out.append((x0 + (x1 - x0) * t + rnd.uniform(-wobble, wobble),
                        y0 + (y1 - y0) * t + rnd.uniform(-wobble, wobble)))
    out.append(pts[-1])
    d.line(out, fill=255, width=w, joint='curve')


def text(s, x, y, size, angle=0, fill=255):
    f = ImageFont.truetype(FONT, size)
    box = f.getbbox(s)
    t = Image.new('L', (box[2] + 30, box[3] + 30), 0)
    ImageDraw.Draw(t).text((15, 15), s, font=f, fill=fill)
    t = t.rotate(angle, expand=True, resample=Image.BICUBIC)
    mask.paste(Image.composite(Image.new('L', t.size, 255), mask.crop((x, y, x + t.size[0], y + t.size[1])), t), (x, y))


def circle(cx, cy, r, w=7, a0=0, a1=2 * math.pi + .3):
    stroke([(cx + r * math.cos(a) * (1 + .03 * math.sin(3 * a)), cy + r * math.sin(a)) for a in np.linspace(a0, a1, 40)], w, 1.5)


# 위쪽: 지우다 만 숫자와 결과
text('4 2 7', 70, 150, 120, 5)
text('1S 1B', 80, 300, 64, 3)
stroke([(60, 250), (470, 205)], 8)                      # 취소선
text('?', 1040, 330, 190, -12)
# 야구 다이아몬드
cx, cy, r = 1010, 760, 150
stroke([(cx, cy + r), (cx + r, cy), (cx, cy - r), (cx - r, cy), (cx, cy + r)], 7)
circle(cx, cy, 20, 6)
# 왼쪽 가운데: 3x3 스트라이크 존과 X 표시
gx, gy, g = 60, 1180, 78
for i in range(4):
    stroke([(gx + g * i, gy), (gx + g * i, gy + g * 3)], 6)
    stroke([(gx, gy + g * i), (gx + g * 3, gy + g * i)], 6)
stroke([(gx + g + 14, gy + g + 14), (gx + 2 * g - 14, gy + 2 * g - 14)], 7)
stroke([(gx + 2 * g - 14, gy + g + 14), (gx + g + 14, gy + 2 * g - 14)], 7)
# 오른쪽 가운데: 후보 숫자 지우기
text('0 1 2 3 4', 800, 1330, 62, -4)
text('5 6 7 8 9', 808, 1420, 62, -4)
for x, y in ((835, 1325), (1050, 1312), (905, 1420)):
    stroke([(x - 26, y + 70), (x + 34, y + 6)], 7)
circle(1160, 1452, 48, 6)
# 아래쪽: 빗금 세기, 화살표, 야구공, 3S!
for i in range(4):
    stroke([(90 + 34 * i, 1950), (84 + 34 * i, 2060)], 8)
stroke([(64, 2040), (222, 1965)], 8)
text('3S !', 760, 1900, 150, 8)
stroke([(770, 2110), (1190, 2070)], 8)
stroke([(790, 2135), (1170, 2100)], 6)
bx, by, br = 250, 2440, 120
circle(bx, by, br, 7)
circle(bx - 190, by, 150, 6, -.65, .65)
circle(bx + 190, by, 150, 6, math.pi - .65, math.pi + .65)
stroke([(520, 2520), (640, 2470), (760, 2500), (900, 2440)], 7, 4)
stroke([(860, 2425), (900, 2440), (872, 2478)], 7)
text('OUT', 960, 2380, 96, -7)
text('2 B', 470, 880, 84, -6)

m = np.asarray(mask.filter(ImageFilter.GaussianBlur(1.2)), dtype='float32') / 255
grain = rng.random((H, W)).astype('float32')
grain = np.asarray(Image.fromarray((grain * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.8)), dtype='float32') / 255
chalk = m * np.clip((grain - .28) * 2.6, 0, 1) * (0.55 + 0.45 * cloud(30, 12))
# 일부는 지우개로 반쯤 지워진 것처럼
chalk *= 0.35 + 0.65 * np.clip(cloud(160, 70) * 1.6, 0, 1)
# 지운 숫자 주변에 번진 가루
haze = np.asarray(mask.filter(ImageFilter.GaussianBlur(26)), dtype='float32') / 255
alpha = np.clip(chalk * LEVEL + haze * 0.05, 0, 1)[..., None]
out = base * (1 - alpha) + np.array((236, 238, 230), dtype='float32') * alpha

name = 'chalkboard'
os.makedirs(A + name + '.imageset', exist_ok=True)
Image.fromarray(np.clip(out, 0, 255).astype('uint8')).save(f'{A}{name}.imageset/{name}.jpg', quality=88)
json.dump({"images": [{"filename": name + ".jpg", "idiom": "universal", "scale": "3x"}],
           "info": {"author": "xcode", "version": 1}}, open(f'{A}{name}.imageset/Contents.json', 'w'), indent=2)
print('saved', name)
