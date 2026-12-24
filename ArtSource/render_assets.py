"""숫자야구 iOS 앱용 3D 그림 렌더 (메인 화면 아이콘, 키패드 키).
실행: /Applications/Blender.app/Contents/MacOS/Blender -b --python ArtSource/render_assets.py
특정 그림만: ... render_assets.py -- icon_baseball key_normal
결과는 number-baseball/number-baseball/Assets.xcassets/<이름>.imageset 에 3x PNG 로 저장된다.
키 그림은 SwiftUI 에서 9-slice(capInsets)로 늘려 쓰므로 모서리 반지름(KEY_R)을 바꾸면 GuessKeypad.swift 도 같이 고친다."""
import bpy, math, os, json, sys
from mathutils import Vector

A = os.path.dirname(os.path.abspath(__file__)) + '/../number-baseball/number-baseball/Assets.xcassets/'
ONLY = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PPU = 3  # 3x


def want(n):
    return not ONLY or n in ONLY


def reset(w, h, view=(0, -1, .55), span=None, samples=96):
    """w,h: 논리 크기(pt). view: 카메라가 놓이는 방향. span: 화면 긴 변에 담기는 길이(blender unit)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.render.film_transparent = True
    s.view_settings.view_transform = 'Standard'
    s.render.image_settings.color_mode = 'RGBA'
    s.render.resolution_x, s.render.resolution_y = round(w * PPU), round(h * PPU)
    c = bpy.data.cameras.new('c')
    c.type = 'ORTHO'
    c.ortho_scale = span or max(w, h) / 100
    o = bpy.data.objects.new('c', c)
    s.collection.objects.link(o)
    d = Vector(view).normalized()
    o.location = d * 20
    o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    s.camera = o
    # 부드러운 그라데이션 하늘: 금속·광택 면에 명암이 생긴다
    wd = bpy.data.worlds.new('w')
    s.world = wd
    wd.use_nodes = True
    n = wd.node_tree
    tc = n.nodes.new('ShaderNodeTexCoord')
    sep = n.nodes.new('ShaderNodeSeparateXYZ')
    mp = n.nodes.new('ShaderNodeMapRange')
    mp.inputs[1].default_value = -1
    mp.inputs[2].default_value = 1
    r = n.nodes.new('ShaderNodeValToRGB')
    n.links.new(tc.outputs['Generated'], sep.inputs[0])
    n.links.new(sep.outputs['Z'], mp.inputs[0])
    n.links.new(mp.outputs[0], r.inputs[0])
    n.links.new(r.outputs[0], n.nodes['Background'].inputs[0])
    n.nodes['Background'].inputs[1].default_value = .45
    e = r.color_ramp.elements
    e[0].color = (.16, .18, .26, 1)
    e[1].color = (1, 1, 1, 1)
    m = e.new(.5)
    m.color = (.55, .6, .7, 1)
    return s


def mat(c, metal=0, rough=.35, coat=0):
    m = bpy.data.materials.new('m')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    return m


def area(loc, size, e, col=(1, 1, 1)):
    l = bpy.data.lights.new('a', 'AREA')
    l.size = size
    l.energy = e
    l.color = col
    o = bpy.data.objects.new('a', l)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


def icon_lights():
    area((-4, -5, 6), 4, 330, (1, .97, .93))   # 주광: 왼쪽 위 앞
    area((5, -3, 2), 4, 90, (.7, .82, 1))     # 보조광: 오른쪽
    area((0, 5, 4), 3, 160, (1, 1, 1))         # 윤곽광: 뒤


def save(name):
    d = A + name + '.imageset'
    os.makedirs(d, exist_ok=True)
    bpy.context.scene.render.filepath = f'{d}/{name}.png'
    bpy.ops.render.render(write_still=True)
    json.dump({"images": [{"filename": name + ".png", "idiom": "universal", "scale": "3x"}],
               "info": {"author": "xcode", "version": 1}}, open(d + '/Contents.json', 'w'), indent=2)


def link(o, m=None):
    bpy.context.scene.collection.objects.link(o)
    if m:
        o.data.materials.append(m)
    return o


def lathe(prof, m, N=96, loc=(0, 0, 0)):
    """prof: (반지름, 높이) 아래 바깥 → 위 안쪽. 마지막 점은 뚜껑으로 막는다."""
    v = [(r * math.cos(2 * math.pi * i / N), r * math.sin(2 * math.pi * i / N), z) for r, z in prof for i in range(N)]
    f = [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i)
         for j in range(len(prof) - 1) for i in range(N)]
    f.append(tuple((len(prof) - 1) * N + i for i in range(N)))
    f.append(tuple(reversed(range(N))))
    me = bpy.data.meshes.new('o')
    me.from_pydata(v, [], f)
    me.update()
    o = link(bpy.data.objects.new('o', me), m)
    for p in me.polygons:
        p.use_smooth = True
    o.location = loc
    return o


def sphere(r, loc, m):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=64, ring_count=32)
    o = bpy.context.object
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o


def box(size, loc, m, bevel=.05):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(m)
    q = o.modifiers.new('b', 'BEVEL')
    q.width = bevel
    q.segments = 8
    bpy.ops.object.shade_smooth()
    return o


def torus(R, r, loc, m, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot,
                                     major_segments=96, minor_segments=24)
    o = bpy.context.object
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o


def tubes(paths, r, m):
    """paths: 점 목록들의 목록. 각각을 둥근 관으로 만든다."""
    c = bpy.data.curves.new('t', 'CURVE')
    c.dimensions = '3D'
    c.bevel_depth = r
    c.bevel_resolution = 4
    c.use_fill_caps = True
    for P in paths:
        s = c.splines.new('POLY')
        s.points.add(len(P) - 1)
        for p, q in zip(s.points, P):
            p.co = (*q, 1)
    c.materials.append(m)
    return link(bpy.data.objects.new('t', c))


# ── 야구공 ──
def seam(t, A=.44):
    """야구공 실밥 곡선 (단위 구 위), t: 0..4π"""
    th = math.pi / 2 - (math.pi / 2 - A) * math.cos(t)
    ph = t / 2 + A * math.sin(2 * t)
    return Vector((math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th)))


def baseball(R=1.0, loc=(0, 0, 0), rot=(.5, .35, .6)):
    leather = mat((.93, .91, .86), 0, .55)
    red = mat((.78, .05, .06), 0, .5)
    ball = sphere(R, (0, 0, 0), leather)
    # 실밥 곡선을 같은 간격으로 나눈다
    dense = [seam(4 * math.pi * i / 4000) for i in range(4001)]
    acc = [0]
    for a, b in zip(dense, dense[1:]):
        acc.append(acc[-1] + (b - a).length)
    n, k, pts = 108, 0, []
    for j in range(n):
        target = acc[-1] * j / n
        while acc[k + 1] < target:
            k += 1
        pts.append(dense[k])
    stitches = []
    for j, p in enumerate(pts):
        tan = (pts[(j + 1) % n] - pts[j - 1]).normalized()
        side = p.cross(tan).normalized()
        for sgn in (1, -1):
            a = (p + side * sgn * .012) * 1.006
            b = (p + side * sgn * .1 + tan * .045).normalized() * 1.004
            stitches.append([tuple(a * R), tuple(((a + b) / 2).normalized() * 1.012 * R), tuple(b * R)])
    st = tubes(stitches, .011 * R, red)
    line = tubes([[tuple(q * 1.001 * R) for q in dense[::8]]], .006 * R, mat((.6, .56, .5), 0, .6))
    for o in (st, line):
        o.parent = ball
    ball.rotation_euler = rot
    ball.location = loc
    return ball


if want('icon_baseball'):
    reset(120, 120, span=2.25)
    icon_lights()
    baseball()
    save('icon_baseball')

# ── 트로피 ──
if want('icon_trophy'):
    reset(72, 72, view=(0, -1, .3), span=2.55)
    icon_lights()
    gold = mat((1, .62, .12), 1, .22)
    z0 = -1.05
    lathe([(.5, 0), (.56, .04), (.56, .2), (.46, .26), (.2, .32), (.13, .42), (.13, .72), (.2, .82),
           (.46, .98), (.68, 1.28), (.78, 1.62), (.8, 1.98), (.76, 2.0), (.72, 1.94),
           (.62, 1.55), (.42, 1.2), (.02, 1.08)], gold, loc=(0, 0, z0))
    for sx in (-1, 1):
        torus(.27, .06, (sx * .84, 0, z0 + 1.55), gold, rot=(math.pi / 2, 0, 0))
    box((.7, .7, .16), (0, 0, z0 - .06), mat((.16, .12, .1), 0, .4), bevel=.03)
    save('icon_trophy')

# ── 달력 (오늘의 문제) ──
if want('icon_calendar'):
    reset(72, 72, view=(.35, -1, .35), span=2.5)
    icon_lights()
    box((1.7, .3, 1.75), (0, 0, -.05), mat((.96, .96, .97), 0, .35))
    box((1.72, .32, .5), (0, 0, .6), mat((.85, .08, .1), 0, .35))
    chrome = mat((.85, .87, .9), 1, .2)
    for x in (-.45, .45):
        torus(.13, .04, (x, -.02, .86), chrome, rot=(0, math.pi / 2, 0))
    for i in range(3):
        for j in range(3):
            today = (i, j) == (1, 1)
            box((.36, .06, .3), (-.48 + .48 * j, -.16, .08 - .37 * i),
                mat((.85, .08, .1) if today else (.8, .82, .86), 0, .4), bevel=.02)
    save('icon_calendar')

# ── 두 사람 (친구와 대결) ──
if want('icon_friends'):
    reset(72, 72, view=(0, -1, .35), span=2.6)
    icon_lights()
    body = [(.5, 0), (.54, .05), (.54, .55), (.47, .85), (.3, 1.05), (.02, 1.1)]
    for x, y, s, c in ((.42, .35, .92, (.9, .12, .12)), (-.38, -.2, 1.0, (.08, .38, 1))):
        m = mat(c, 0, .3, coat=.5)
        o = lathe([(r * s, z * s) for r, z in body], m, loc=(x, y, -1.05))
        sphere(.34 * s, (x, y, -1.05 + 1.42 * s), m)
    save('icon_friends')

# ── 과녁 (혼자 연습) ──
if want('icon_target'):
    reset(72, 72, view=(.25, -.75, 1), span=2.45)
    icon_lights()
    for i, r in enumerate((1.0, .78, .56, .34, .14)):
        c = (.85, .08, .1) if i % 2 == 0 else (.96, .96, .97)
        lathe([(r, 0), (r, .1 + .05 * i), (r - .03, .13 + .05 * i), (.01, .13 + .05 * i)], mat(c, 0, .35, coat=.3), loc=(0, 0, -.1))
    baseball(R=.2, loc=(0, 0, .32), rot=(.3, .2, .1))
    save('icon_target')

# ── 키패드 키 (위에서 본 모습, 9-slice 로 늘려 씀) ──
KEY_W, KEY_H, KEY_R = 60, 46, 12
KEYS = {
    'key_normal': ((.97, .97, .98), .16),
    'key_used': ((.55, .76, 1.0), .12),
    'key_out': ((.6, .62, .66), .08),
    'key_submit': ((.0, .42, 1.0), .16),
    'key_submit_off': ((.68, .7, .74), .1),
}
for name, (c, hgt) in KEYS.items():
    if want(name):
        reset(KEY_W, KEY_H, view=(0, 0, 1), samples=64)
        area((-2, 3, 4), 3, 140, (1, .98, .95))
        area((2, -3, 3), 3, 50, (.75, .85, 1))
        w, h, r = KEY_W / 100, KEY_H / 100, KEY_R / 100
        box((w - .012, h - .012, hgt), (0, 0, -hgt / 2), mat(c, 0, .32, coat=.4), bevel=r)
        save(name)
