"""Every painted stamp: what it is called, how big it stands on a map, and how it is built."""
import math

import numpy as np

from forge import TAU, Build, grid_noise, mat, wave

STAMPS = []


def stamp(name, title, group, view, size, count, tags='', **look):
    def add(fn):
        STAMPS.append(dict(name=name, title=title, group=group, view=view, size=size, count=count, tags=tags, look=look, fn=fn))
        return fn
    return add


# ---- materials ---------------------------------------------------------------
wood = lambda: mat('wood', '#a8743f', '#704625', 14)
dark = lambda: mat('wood', '#6d482c', '#452b1a', 14)
pale = lambda: mat('wood', '#cba066', '#9a7040', 14)
planks = lambda: mat('plank', '#b07b46', '#8a5a31', 3.2)
bark = lambda: mat('wood', '#7d5d40', '#4a3423', 9, .6)
stone = lambda: mat('noise', '#b3aa9a', '#857c6e', 7)
slab = lambda: mat('brick', '#b1a797', '#8f8576', 4, .5)
ashlar = lambda: mat('brick', '#b8ac96', '#948872', 9, .5)
iron = lambda: mat('noise', '#6b6d74', '#3b3c42', 9, .2, .45, .7)
steel = lambda: mat('noise', '#c3c8cf', '#8d939c', 9, .1, .3, .8)
gold = lambda: mat('noise', '#ffcf55', '#c98a1e', 9, .1, .3, .6)
plaster = lambda: mat('noise', '#ecdcb8', '#cdb68a', 5)
red = lambda: mat('tile', '#b9553a', '#8c3a2a', 9)
slate = lambda: mat('tile', '#6d7d8c', '#4b5968', 9)
thatch = lambda: mat('wood', '#d9b25e', '#9a7433', 26, .8)
bone = lambda: mat('noise', '#efe5c8', '#c4b48c', 8, .2)
def blaze(b, x, y, z, size):
    """A fire seen from above: tongues of flame, paler towards the middle."""
    for k, (colour, reach) in enumerate((('#d8330f', 1.), ('#ff7a12', .8), ('#ffb92b', .57), ('#fff0a0', .3))):
        n = 9 if k < 3 else 6
        v = [(x, y, z + .05 * k + .03)]
        for i in range(n * 2):
            a = TAU * (i + b.r.uniform(-.25, .25)) / (n * 2) + k * .5
            d = size * reach * (b.r.uniform(.85, 1.1) if i % 2 else b.r.uniform(.5, .62))
            v.append((x + d * math.cos(a), y + d * math.sin(a), z + .05 * k))
        f = [(0, i + 1, (i + 1) % (n * 2) + 1) for i in range(n * 2)]
        b.mesh(v, f, mat('flat', colour, glow=.75), smooth=False)


fire = lambda: mat('flat', '#ff7a1a', glow=1.5)
hot = lambda: mat('flat', '#ffc63d', glow=1.25)
leaf = lambda a='#8fae4b', b='#4f7a34': mat('leaf', a, b, 4)
earth = lambda: mat('noise', '#a5814f', '#755634', 6)
grass = lambda: mat('noise', '#a3b05a', '#748840', 5)
water = lambda: mat('noise', '#5fa6b5', '#2f7088', 4, .3, .12)
cloth = lambda a, b: mat('noise', a, b, 6, .25)


# ---- mountains ---------------------------------------------------------------
def ridges(b, n, peaks, spurs, steep, rough, squash=1.2):
    """Height from a tree of ridge lines that run down from the peaks."""
    g = np.linspace(-1.25, 1.25, n)
    x, y = np.meshgrid(g, g)
    h = np.zeros((n, n))
    bend = grid_noise(b.n, n, 4, 4) * .13
    bend2 = grid_noise(b.n, n, 4, 4) * .13
    px, py = x + bend, y * squash + bend2

    def run(ax, ay, az, bx, by, bz, slope):
        nonlocal h
        dx, dy = bx - ax, by - ay
        t = np.clip(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
        d = np.hypot(px - ax - t * dx, py - ay - t * dy)
        h = np.maximum(h, az + (bz - az) * t ** .8 - slope * d ** .92)
    for (ax, ay, az) in peaks:
        turn = b.r.uniform(0, TAU)
        for k in range(spurs):
            a = turn + TAU * (k + b.r.uniform(-.28, .28)) / spurs
            reach = az * b.r.uniform(.62, .95)
            mx, my, mz = ax + math.cos(a) * reach * .5, ay + math.sin(a) * reach * .5, az * b.r.uniform(.38, .56)
            run(ax, ay, az, mx, my, mz, steep)
            for side in (-1, 1):
                q = a + side * b.r.uniform(.25, .6)
                run(mx, my, mz, mx + math.cos(q) * reach * .55, my + math.sin(q) * reach * .55, 0, steep * 1.15)
    h += rough * grid_noise(b.n, n, 9, 5, True) * np.clip(h * 3, 0, 1) + rough * .35 * grid_noise(b.n, n, 26, 3, True) * np.clip(h * 4, 0, 1)
    return x, y, h


def terrain(b, x, y, h, z, colour, low=.02):
    n = len(x)
    idx = np.arange(n * n).reshape(n, n)
    keep = h[:-1, :-1] > low
    f = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1)[keep]
    v = np.column_stack([x.ravel(), y.ravel(), h.ravel() * z])
    used = np.unique(f)
    new = np.full(n * n, -1)
    new[used] = np.arange(len(used))
    b.mesh(v[used], new[f], painted(), smooth=True, shade=None)
    me = b.objects[-1].data
    at = me.color_attributes.new('paint', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.column_stack([colour.reshape(-1, 3)[used], np.ones(len(used))]).ravel())


_paint = {}


def painted():
    import bpy
    m = bpy.data.materials.get('painted')
    if m:
        return m
    m = bpy.data.materials.new('painted')
    m.use_nodes = True
    n = m.node_tree.nodes
    c = n.new('ShaderNodeVertexColor')
    c.layer_name = 'paint'
    m.node_tree.links.new(c.outputs[0], n['Principled BSDF'].inputs['Base Color'])
    n['Principled BSDF'].inputs['Roughness'].default_value = .9
    return m


def linear(*hexes):
    from forge import rgb
    return [np.array(rgb(h)[:3]) for h in hexes]


def slope(x, h, z):
    gy, gx = np.gradient(h * z, x[0, 1] - x[0, 0])
    return np.hypot(gx, gy)


def blend(a, b, t):
    t = np.clip(t, 0, 1)[..., None]
    return a * (1 - t) + b * t


def mountain(b, snow, peaks, tones=('#c2a580', '#8b7059', '#9fa35a'), spurs=6, z=1.25, steep=2.1):
    n = 260
    x, y, h = ridges(b, n, peaks, spurs, steep, .09)
    lit, shade, green = linear(*tones)
    noise = grid_noise(b.n, n, 7, 5)
    c = blend(lit, shade, .5 + noise * .9)
    s = slope(x, h, z)
    c = blend(c, np.broadcast_to(green, c.shape), (.26 - h + noise * .12) * 7 * (s < 1.9))
    if snow:
        white = linear('#f6f7fb')[0]
        c = blend(c, np.broadcast_to(white, c.shape), (h - snow + noise * .22) * 9 - np.maximum(s - 2.1, 0) * 1.4)
    terrain(b, x, y, h, z, c)


LAND = dict(crease=.75, foot=.1, contour=.9)


@stamp('peak', 'Mountain', 'Mountains', 'land', 3, 4, 'rock stone alpine summit', **LAND)
def peak(b):
    a = b.r.uniform(-.15, .15)
    mountain(b, 0, [(a, 0, .92), (a + b.r.choice((-1, 1)) * b.r.uniform(.3, .45), b.r.uniform(-.2, .1), b.r.uniform(.45, .65))])


@stamp('snowpeak', 'Snowy mountain', 'Mountains', 'land', 3, 4, 'alpine ice winter glacier summit', **LAND)
def snowpeak(b):
    a = b.r.uniform(-.15, .15)
    mountain(b, .4, [(a, .05, 1.), (a + b.r.choice((-1, 1)) * b.r.uniform(.32, .48), b.r.uniform(-.2, .1), b.r.uniform(.5, .7))], ('#a59a94', '#6c6668', '#8d9672'))


@stamp('range', 'Mountain range', 'Mountains', 'land', 5, 3, 'ridge chain alpine rock', **LAND)
def mrange(b):
    mountain(b, .5, [(-.72, .05, .55), (-.3, -.05, .74), (.12, .1, .86), (.55, -.02, .66), (.85, .1, .45)], ('#b7a088', '#7d6a5c', '#93a060'), 5)


@stamp('ashpeak', 'Black mountain', 'Mountains', 'land', 3, 2, 'evil dark mordor ash shadow', **LAND)
def ashpeak(b):
    mountain(b, 0, [(0, 0, 1.05), (.4, -.1, .55), (-.36, .1, .7)], ('#6d6265', '#383238', '#5c5046'), 7, 1.35, 2.5)


@stamp('volcano', 'Volcano', 'Mountains', 'land', 3, 2, 'fire lava crater', **LAND)
def volcano(b):
    n = 260
    x, y, h = ridges(b, n, [(0, 0, 1.)], 9, 1.35, .07, 1.05)
    r = np.hypot(x, y * 1.05)
    rim = .62 + .05 * grid_noise(b.n, n, 6, 4)
    pit = h > rim
    h = np.where(pit, rim - (h - rim) * 1.1, h)
    lit, shade, lava, glow = linear('#8d7268', '#493a3a', '#ff5a14', '#ffc04a')
    noise = grid_noise(b.n, n, 7, 5)
    c = blend(lit, shade, .5 + noise * .9)
    c = blend(c, np.broadcast_to(lava, c.shape), pit * 1.)
    ang = np.arctan2(y, x)
    for a in (-1.5 + b.r.uniform(-.3, .3), -2.4, -.7):
        stream = np.abs(np.angle(np.exp(1j * (ang - a - .35 * np.sin(r * 9 + a))))) * r
        c = blend(c, np.broadcast_to(lava * 1.6, c.shape), (.045 - stream * (1 + r)) * 60 * (r < .8) * (r > .2))
        c = blend(c, np.broadcast_to(glow * 1.8, c.shape), (.016 - stream) * 120 * (r < .62) * (r > .2))
    terrain(b, x, y, h, 1.15, c)


@stamp('mesa', 'Mesa', 'Mountains', 'land', 2.5, 3, 'desert canyon badlands plateau', **LAND)
def mesa(b):
    n = 260
    g = np.linspace(-1.1, 1.1, n)
    x, y = np.meshgrid(g, g)
    noise = grid_noise(b.n, n, 4, 5)
    fine = grid_noise(b.n, n, 14, 3, True)
    h = np.zeros((n, n))
    for cx, cy, r, top in ((b.r.uniform(-.25, .05), .05, .5, .62), (b.r.choice((-1, 1)) * .58, -.2, .26, b.r.uniform(.35, .5))):
        d = r - np.hypot(x - cx, (y - cy) * 1.25) + noise * .14
        h = np.maximum(h, np.clip(d * 9 + fine * .3, 0, 1) ** .7 * top + np.clip(d + .24, 0, .24) * .75)
    layer = np.sin(h * 46 + noise * 1.5) * .5 + .5
    a, c2, top, sand = linear('#d98a55', '#a5512f', '#e3b277', '#d9a869')
    c = blend(a, c2, layer)
    s = slope(x, h, 1.)
    c = blend(c, np.broadcast_to(top, c.shape), (h > .28) * (1.2 - s) * 2)
    c = blend(c, np.broadcast_to(sand, c.shape), (.18 - h) * 9)
    terrain(b, x, y, h, 1., c)


@stamp('hills', 'Green hills', 'Mountains', 'land', 2.5, 3, 'meadow moor foothills grass', **LAND)
def hills(b):
    n = 220
    g = np.linspace(-1.1, 1.1, n)
    x, y = np.meshgrid(g, g)
    h = np.zeros((n, n))
    for _ in range(5):
        cx, cy, r = b.r.uniform(-.6, .6), b.r.uniform(-.35, .35), b.r.uniform(.3, .5)
        h = np.maximum(h, np.clip(1 - ((x - cx) ** 2 + ((y - cy) * 1.3) ** 2) / r ** 2, 0, 1) ** 1.3 * r * .85)
    noise = grid_noise(b.n, n, 6, 5)
    h += noise * .02 * (h > .01)
    a, c2 = linear('#b9c266', '#7d9147')
    terrain(b, x, y, h, 1., blend(a, c2, .5 + noise * 1.1), .012)
    for _ in range(7):
        i, j = b.r.randrange(40, 180), b.r.randrange(60, 160)
        if h[i, j] > .08:
            r = b.r.uniform(.03, .055)
            b.foliage([(x[i, j], y[i, j], h[i, j] + r * .7, r)], leaf(), .014, 900)


@stamp('dunes', 'Dunes', 'Mountains', 'land', 2.5, 2, 'desert sand arid', **LAND)
def dunes(b):
    n = 240
    g = np.linspace(-1.1, 1.1, n)
    x, y = np.meshgrid(g, g)
    noise = grid_noise(b.n, n, 3, 4)
    mask = np.clip((1 - np.hypot(x, y * 1.4)) * 2.2 + noise * .3, 0, 1)
    p = (x * .9 + y * 1.5 + noise * .55) * 1.35 + b.r.uniform(0, 1)
    f = p % 1
    h = np.where(f < .72, (f / .72) ** 1.4, (1 - f) / .28) * .27 * mask + mask * .02
    a, c2 = linear('#f2cd86', '#d8a25a')
    terrain(b, x, y, h, 1.1, blend(a, c2, .4 + noise * .6 + .18 * np.sin(y * 90 + noise * 12)), .012)


@stamp('crags', 'Crags', 'Mountains', 'land', 1.5, 3, 'rock stone boulders cliff scree', crease=.55)
def crags(b):
    for i in range(7):
        s = b.r.uniform(.22, .5) * (1.5 if i == 0 else 1)
        b.rock((b.r.uniform(-.5, .5) * (i > 0), b.r.uniform(-.3, .3) * (i > 0), 0), (s, s * .85, s * b.r.uniform(1., 1.7)), mat('noise', '#b5a58c', '#7d6f5e', 6), 3)


# ---- trees -------------------------------------------------------------------
def crown(b, x, y, z, r, count, small=.5):
    """Balls of leaves around a middle."""
    out = [(x, y, z, r * .62)]
    for i in range(count):
        a, u = b.r.uniform(0, TAU), b.r.uniform(-.55, .85)
        k = math.sqrt(1 - u * u) * r * .62
        out.append((x + k * math.cos(a), y + k * math.sin(a), z + u * r * .6, r * b.r.uniform(.8, 1.15) * small))
    return out


def broad(b, colours, x=0, y=0, s=1., blossom=None):
    h = .42 * s
    b.lathe((x, y, 0), [(.075 * s, 0), (.045 * s, .1 * s), (.04 * s, h + .1 * s)], bark(), sides=9, wobble=.12)
    b.foliage(crown(b, x, y, h + .26 * s, .4 * s, 12), leaf(*colours), .024 * max(s, .5), 780, core=mat('noise', colours[1], colours[1], 4))
    if blossom:
        b.foliage(crown(b, x, y, h + .27 * s, .41 * s, 12), leaf(*blossom), .018, 420, core=mat('noise', colours[1], colours[1], 4))


def conifer(b, colours, x=0, y=0, s=1., snow=False):
    b.cyl((x, y, 0), .045 * s, .3 * s, bark(), sides=8)
    tiers, top = 6, 1.15 * s * b.r.uniform(.92, 1.1)
    v, f, sh, nor = [], [], [], []
    for t in range(tiers * 2):
        u = t / (tiers * 2 - 1)
        z, r = .2 * s + (top - .2 * s) * u, (.36 * (1 - u) ** .9 + .025) * s
        count = int(10 + 30 * (1 - u))
        for i in range(count):
            a = TAU * (i + b.r.random()) / count
            k = r * b.r.uniform(.75, 1.15)
            w = .055 * s * (1.15 - .5 * u)
            d, e = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
            root = np.array((x, y, z + .1 * s * (1 - u * .5)))
            tip = np.array((x, y, z)) + d * k - np.array((0, 0, .05 * s))
            mid = (root + tip) / 2 + np.array((0, 0, .02 * s))
            j = len(v)
            v += [root, mid - e * w, tip, mid + e * w]
            f.append((j, j + 1, j + 2, j + 3))
            tint = (.6 + .5 * u) * b.r.uniform(.75, 1.2)
            sh += [tint * .55, tint, tint * 1.15, tint]
            nor += [tuple((d + (0, 0, .55)) / np.linalg.norm(d + (0, 0, .55)))] * 4
    b.mesh(v, f, leaf(*colours), smooth=True, shade=np.array(sh), normals=nor)
    b.lathe((x, y, .2 * s), [(.24 * s, 0), (.02 * s, top - .3 * s)], mat('flat', '#1d2b20'), sides=10)
    if snow:
        top_v = [tuple(np.array(p) + (0, 0, .012 * s)) for p in v]
        keep = [q for q in f if b.r.random() < .55]
        b.mesh(top_v, keep, mat('noise', '#ffffff', '#dfe9f2', 6), smooth=True, normals=nor)


GREEN = ('#9ab552', '#557f38')
DEEP = ('#4f8052', '#2c5540')
FROST = ('#64877c', '#3d6060')
AUTUMN = [('#e88a35', '#b8481f'), ('#f0b540', '#c9701f'), ('#c94f2c', '#8c2b20')]
TREE = dict(crease=9, contour=.8)


@stamp('oak', 'Oak', 'Trees', 'land', 1, 4, 'broadleaf deciduous wood forest', **TREE)
def oak(b):
    broad(b, GREEN)


@stamp('pine', 'Pine', 'Trees', 'land', 1, 4, 'conifer evergreen fir spruce forest', **TREE)
def pine(b):
    conifer(b, DEEP)


@stamp('snowpine', 'Snowy pine', 'Trees', 'land', 1, 3, 'conifer winter fir spruce ice', **TREE)
def snowpine(b):
    conifer(b, FROST, snow=True)


@stamp('autumn', 'Autumn tree', 'Trees', 'land', 1, 3, 'maple orange fall red', **TREE)
def autumn(b):
    broad(b, b.r.choice(AUTUMN))


@stamp('blossom', 'Blossom tree', 'Trees', 'land', 1, 2, 'cherry orchard spring pink fey', **TREE)
def blossom(b):
    broad(b, ('#f3b7c4', '#d87f98'), blossom=('#fff0f0', '#f7ccd6'))


def dead_tree(b, x=0, y=0, s=1., flat=False, tone=None):
    skin = tone or mat('wood', '#8d7c6b', '#54463b', 9, .6)

    def limb(p, d, length, r, depth):
        q = p + d * length
        b.beam(p, q, r, skin, 7, r * .62)
        if depth:
            for _ in range(b.r.choice((2, 3)) if flat else 3):
                e = d + b.n.normal(size=3) * .62 + np.array((0, 0, .0 if flat else .18))
                e[2] = e[2] if flat else max(e[2], .35)
                limb(q, e / np.linalg.norm(e), length * b.r.uniform(.58, .8), r * .6, depth - 1)
    if flat:
        for i in range(6):
            a = TAU * (i + b.r.uniform(-.3, .3)) / 6
            limb(np.array((x, y, .5)), np.array((math.cos(a), math.sin(a), .12)), .24 * s, .05 * s, 3)
        b.lathe((x, y, 0), [(.12 * s, 0), (.07 * s, .55)], skin, sides=10)
    else:
        limb(np.array((x, y, 0.)), np.array((b.r.uniform(-.12, .12), 0, 1.)), .34 * s, .06 * s, 4)


@stamp('deadtree', 'Dead tree', 'Trees', 'land', 1, 3, 'bare haunted swamp winter', crease=.9)
def deadtree(b):
    dead_tree(b)


def fronds(b, at, s, count, droop=.55):
    v, f, sh = [], [], []
    for i in range(count):
        a = TAU * (i + b.r.uniform(-.3, .3)) / count
        d, e = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
        reach, lift = s * b.r.uniform(.85, 1.1), b.r.uniform(.15, .4)
        spine = [np.array(at) + d * reach * t + np.array((0, 0, s * (lift * t * 2 - droop * 2 * t * t))) for t in np.linspace(0, 1, 11)]
        for k in range(1, 11):
            w = .23 * s * math.sin(math.pi * min(1, k / 11 + .12))
            for side in (-1, 1):
                j = len(v)
                p, q = spine[k - 1], spine[k]
                tip = q + e * side * w + d * .05 * s - np.array((0, 0, .06 * s))
                v += [p, q, tip]
                f.append((j, j + 1, j + 2))
                t = b.r.uniform(.75, 1.15) * (1.08 if side > 0 else .85)
                sh += [t, t, t]
    b.mesh(v, f, leaf('#9dbb4e', '#5a8a3c'), shade=np.array(sh))


@stamp('palm', 'Palm', 'Trees', 'land', 1, 3, 'tropical beach island coconut desert', crease=9)
def palm(b):
    p = np.array((0., 0, 0))
    lean = b.r.uniform(-.09, .09)
    for i in range(8):
        q = p + np.array((lean * (1 + i * .12), 0, .1))
        b.lathe(p, [(.042, 0), (.034, .1), (.044, .11)], bark(), sides=8, lean=((0, 1, 0), math.atan2(lean, .1)))
        p = q
    fronds(b, p, .42, 11)
    for i in range(4):
        b.rock(p + (.05 * math.cos(i * 1.6), .05 * math.sin(i * 1.6), -.07), (.07, .07, .07), dark(), 2)


@stamp('jungle', 'Jungle tree', 'Trees', 'land', 1.2, 2, 'tropical rainforest canopy vines', **TREE)
def jungle(b):
    b.lathe((0, 0, 0), [(.12, 0), (.05, .16), (.045, .75)], bark(), sides=9, wobble=.2)
    for x, z, r in ((0, .95, .34), (-.22, .72, .24), (.24, .66, .24)):
        b.foliage(crown(b, x, b.r.uniform(-.1, .1), z, r, 9), leaf('#6fae4a', '#2c6a3c'), .026, 420, droop=.5)


@stamp('cypress', 'Cypress', 'Trees', 'land', 1, 2, 'mediterranean evergreen tall', **TREE)
def cypress(b):
    b.cyl((0, 0, 0), .035, .2, bark(), sides=8)
    b.foliage([(0, 0, .2 + i * .1, .15 * math.sin(math.pi * (i + 1.6) / 12.5)) for i in range(11)], leaf('#6f9450', '#3a5e38'), .016, 700)


def wood_of(b, tree, count, wide, deep):
    spots = []
    for _ in range(4000):
        x, y = b.r.uniform(-wide, wide), b.r.uniform(-deep, deep)
        if (x / wide) ** 2 + (y / deep) ** 2 < 1 and all(math.hypot(x - u, (y - v) * 1.2) > .3 for u, v in spots):
            spots.append((x, y))
        if len(spots) == count:
            break
    for x, y in spots:
        tree(x, y, b.r.uniform(.6, .8))


@stamp('oakwood', 'Oak wood', 'Trees', 'land', 2.2, 3, 'forest grove deciduous clump', **TREE)
def oakwood(b):
    wood_of(b, lambda x, y, s: broad(b, b.r.choice((GREEN, ('#86a84c', '#4a7434'), ('#aebd58', '#66883a'))), x, y, s), 11, .85, .5)


@stamp('pinewood', 'Pine wood', 'Trees', 'land', 2.2, 3, 'forest grove conifer taiga clump', **TREE)
def pinewood(b):
    wood_of(b, lambda x, y, s: conifer(b, b.r.choice((DEEP, ('#5d8c52', '#33603f'))), x, y, s), 15, .85, .5)


@stamp('snowwood', 'Snowy wood', 'Trees', 'land', 2.2, 2, 'forest winter conifer clump', **TREE)
def snowwood(b):
    wood_of(b, lambda x, y, s: conifer(b, FROST, x, y, s, True), 14, .85, .5)


@stamp('autumnwood', 'Autumn wood', 'Trees', 'land', 2.2, 2, 'forest grove orange fall clump', **TREE)
def autumnwood(b):
    wood_of(b, lambda x, y, s: broad(b, b.r.choice(AUTUMN), x, y, s), 11, .85, .5)


@stamp('darkwood', 'Dark wood', 'Trees', 'land', 2.2, 2, 'forest haunted dead evil swamp clump', crease=1.2, contour=.8)
def darkwood(b):
    skin = mat('wood', '#6b5c58', '#3a2f30', 9, .6)
    wood_of(b, lambda x, y, s: dead_tree(b, x, y, s * .95, tone=skin) if b.r.random() < .5 else conifer(b, ('#48604e', '#26372f'), x, y, s), 12, .85, .5)


# ---- settlements ---------------------------------------------------------------
WALLS = [lambda: plaster(), lambda: mat('brick', '#c3b69c', '#9d8f76', 9, .5), lambda: mat('noise', '#d9bd92', '#b8966a', 5)]
ROOFS = [red, slate, thatch, lambda: mat('tile', '#9a6b42', '#6f4728', 9)]


def house(b, x=0, y=0, s=1., turn=None, roof=None):
    turn = b.r.choice((.45, -.5, .2, 1.2)) + b.r.uniform(-.15, .15) if turn is None else turn
    wall = b.r.randrange(3)
    l, w, h = s * b.r.uniform(.8, 1.05), s * b.r.uniform(.5, .62), s * b.r.uniform(.28, .38)
    b.gable((x, y, 0), (l, w, h), WALLS[wall](), (roof or b.r.choice(ROOFS))(), turn, over=.06 * s, chimney=b.r.random() < .8, half=dark() if wall != 1 else None)
    q = Build.place([(l * .1, -w / 2 - .005 * s, 0)], (x, y, 0), turn)[0]
    b.box(q, (.13 * s, .02 * s, .22 * s), dark(), turn, bevel=0)
    for k in (-.28, .36):
        q = Build.place([(l * k, -w / 2 - .003 * s, h * .42)], (x, y, 0), turn)[0]
        b.box(q, (.1 * s, .02 * s, .1 * s), mat('flat', '#f3c45c', glow=.5), turn, bevel=0)


@stamp('cottage', 'Cottage', 'Buildings', 'land', 1, 4, 'house home village hut')
def cottage(b):
    house(b, roof=ROOFS[[2, 0, 3, 1][b.seed % 4]])


@stamp('manor', 'Manor', 'Buildings', 'land', 1.4, 2, 'house noble inn hall estate')
def manor(b):
    roof, t = b.r.choice((red, slate))(), .35
    b.gable((0, 0, 0), (1.2, .55, .55), plaster(), roof, t, half=dark(), chimney=True)
    p = Build.place([(.35, -.35, 0)], (0, 0, 0), t)[0]
    b.gable(p, (.6, .42, .5), ashlar(), roof, t + math.pi / 2, half=None)
    p = Build.place([(-.62, -.24, 0)], (0, 0, 0), t)[0]
    b.cyl(p, .16, .72, ashlar(), smooth=True)
    b.lathe(p + (0, 0, .72), [(.21, 0), (.0, .36)], roof)


@stamp('inn', 'Inn', 'Buildings', 'land', 1.3, 2, 'tavern pub house')
def inn(b):
    house(b, 0, 0, 1.25, .35, red)
    b.gable(Build.place([(-.3, .3, 0)], (0, 0, 0), .35)[0], (.5, .45, .55), plaster(), red(), .35 + math.pi / 2, half=dark())
    p = Build.place([(.45, -.55, 0)], (0, 0, 0), .35)[0]
    b.cyl(p, .02, .5, dark())
    b.box(p + (.09, 0, .3), (.18, .02, .15), mat('noise', '#c9963c', '#93642a'), 0)


def cluster(b, count, wide, deep, s, roofs):
    spots = []
    for _ in range(3000):
        x, y = b.r.uniform(-wide, wide), b.r.uniform(-deep, deep)
        if (x / wide) ** 2 + (y / deep) ** 2 < 1 and all(math.hypot(x - u, y - v) > s * 1.02 for u, v in spots):
            spots.append((x, y))
        if len(spots) == count:
            break
    for x, y in spots:
        house(b, x, y, s * b.r.uniform(.85, 1.05), roof=b.r.choice(roofs))
    return spots


@stamp('village', 'Village', 'Buildings', 'land', 2, 3, 'hamlet settlement houses town')
def village(b):
    cluster(b, 7, .85, .6, .38, ROOFS[[0, 2, 1][b.seed % 3]:][:2] + [red])
    for _ in range(5):
        a = b.r.uniform(0, TAU)
        broad(b, GREEN, 1. * math.cos(a), .72 * math.sin(a), .3)


def chapel(b, x=0, y=0, s=1., t=.4, roof=slate, wall=None):
    wall = wall or ashlar()
    b.gable((x, y, 0), (1. * s, .46 * s, .42 * s), wall, roof(), t, over=.04 * s, rise=.36 * s)
    p = Build.place([(-.6 * s, 0, 0)], (x, y, 0), t)[0]
    b.box(p, (.3 * s, .3 * s, .85 * s), wall, t)
    b.lathe(p + (0, 0, .85 * s), [(.24 * s, 0), (0, .55 * s)], roof(), sides=4, smooth=False, turn=t + math.pi / 4)
    b.beam(p + (0, 0, 1.38 * s), p + (0, 0, 1.52 * s), .012 * s, gold())
    for k in (-.25, .05, .35):
        q = Build.place([(k * s, -.235 * s, .14 * s)], (x, y, 0), t)[0]
        b.box(q, (.07 * s, .02 * s, .2 * s), mat('flat', '#79b6c9', glow=.35), t, bevel=0)


@stamp('chapel', 'Chapel', 'Buildings', 'land', 1.3, 2, 'church temple holy shrine')
def chapel_(b):
    chapel(b, roof=b.r.choice((slate, red)))


@stamp('temple', 'Temple', 'Buildings', 'land', 1.6, 2, 'columns holy greek shrine ancient')
def temple(b):
    m, t = mat('noise', '#ece4d2', '#c5b99e', 6), .3 if b.seed % 2 else -.3
    for i in range(3):
        b.box((0, 0, i * .05), (1.4 - i * .09, .9 - i * .09, .05), m, t)
    for x in np.linspace(-.52, .52, 6):
        for y in (-.3, .3):
            p = Build.place([(x, y, .15)], (0, 0, 0), t)[0]
            b.lathe(p, [(.055, 0), (.055, .03), (.042, .04), (.036, .44), (.058, .47), (.058, .5)], m, sides=14)
    b.box((0, 0, .15), (.9, .42, .48), mat('noise', '#c9b890', '#97845e'), t)
    b.gable((0, 0, .65), (1.18, .72, .06), m, mat('tile', '#cf9a5a', '#a06a38', 9), t, over=.03, rise=.2)


def merlons(b, at, l, w, m, turn=0., step=.09, h=.06, t=.03):
    n = max(2, int(l / step))
    for side in (-1, 1):
        for i in range(n):
            b.box(Build.place([(-l / 2 + (i + .5) * l / n, side * (w / 2 - t / 2), 0)], at, turn)[0], (l / n * .55, t, h), m, turn, bevel=.003)


def turret(b, x, y, r, h, m, roof=None, flag=None):
    b.lathe((x, y, 0), [(r * 1.12, 0), (r, h * .15), (r, h * .86), (r * 1.18, h * .92), (r * 1.18, h)], m, sides=28)
    if roof:
        b.lathe((x, y, h), [(r * 1.38, -.01), (r * .7, r * 1.15), (0, r * 2.9)], roof)
        if flag:
            top = h + r * 2.9
            b.beam((x, y, top - .02), (x, y, top + .16), .007, dark())
            b.mesh([(x, y, top + .16), (x + .15, y - .02, top + .125), (x, y, top + .07)], [(0, 1, 2)], cloth(flag, flag))
    else:
        for i in range(9):
            a = TAU * i / 9
            b.box((x + r * 1.05 * math.cos(a), y + r * 1.05 * math.sin(a), h), (r * .28, r * .42, r * .38), m, a, bevel=.003)
    for a in (-1.2, -2.1):
        b.box((x + r * math.cos(a), y + r * math.sin(a), h * .55), (.02, r * .22, .09), mat('flat', '#2a1d18'), a, bevel=0)


def wall_run(b, a, c, h, m, t=.07):
    a, c = np.array(a), np.array(c)
    d = c - a
    l, turn = np.hypot(*d), math.atan2(d[1], d[0])
    mid = (a + c) / 2
    b.box((*mid, 0), (l, t, h), m, turn)
    merlons(b, (*mid, h), l, t, m, turn, .075, .045, .022)


def castle_of(b, roof, flag, m):
    q = [(-.62, -.4), (.62, -.4), (.62, .42), (-.62, .42)]
    for i in range(4):
        wall_run(b, q[i], q[(i + 1) % 4], .32, m)
    for i, (x, y) in enumerate(q):
        turret(b, x, y, .125, b.r.uniform(.5, .62), m, roof, flag if i % 2 else None)
    for x in (-.15, .15):
        turret(b, x, -.42, .085, .5, m, roof)
    b.box((0, -.445, 0), (.17, .1, .25), dark())
    b.box((.08, .12, 0), (.55, .42, .62), m)
    merlons(b, (.08, .12, .62), .55, .42, m, 0, .08, .05)
    merlons(b, (.08, .12, .62), .42, .55, m, math.pi / 2, .08, .05)
    turret(b, -.24, .16, .14, 1.02, m, roof, flag)
    turret(b, .33, .3, .1, .86, m, roof)


@stamp('castle', 'Castle', 'Buildings', 'land', 2.2, 3, 'keep fortress stronghold city king')
def castle(b):
    k = b.seed % 3
    castle_of(b, (slate, red, lambda: mat('tile', '#4b4552', '#302b38', 9))[k](), ('#b3262a', '#e0b23c', '#7a2230')[k], (ashlar, lambda: mat('brick', '#cdbb98', '#a58f6a', 9, .5), lambda: mat('brick', '#7f7880', '#5a5460', 9, .5))[k]())


@stamp('keep', 'Watchtower', 'Buildings', 'land', 1, 3, 'tower keep fort guard stone')
def keep(b):
    k = b.seed % 3
    if k == 0:
        turret(b, 0, 0, .24, 1.15, ashlar())
    elif k == 1:
        turret(b, 0, 0, .2, 1.05, ashlar(), red(), '#e0b23c')
    else:
        for x in (-.2, .2):
            for y in (-.2, .2):
                b.beam((x * 1.25, y * 1.25, 0), (x, y, .85), .03, wood())
        for z in (.25, .55):
            for s in (-1, 1):
                b.beam((-.25, s * .24, z), (.25, s * .24, z + .16), .016, wood())
                b.beam((s * .24, -.25, z), (s * .24, .25, z + .16), .016, wood())
        b.box((0, 0, .85), (.6, .6, .04), planks())
        for s in (-1, 1):
            b.box((0, s * .28, .89), (.6, .03, .14), wood())
            b.box((s * .28, 0, .89), (.03, .6, .14), wood())
            for u in (-1, 1):
                b.beam((s * .27, u * .27, .89), (s * .27, u * .27, 1.28), .02, wood())
        b.lathe((0, 0, 1.26), [(.5, 0), (0, .3)], thatch(), sides=4, smooth=False, turn=math.pi / 4)


@stamp('spire', 'Wizard tower', 'Buildings', 'land', 1.1, 2, 'mage arcane magic spire')
def spire(b):
    m = mat('brick', '#8f8b9c', '#676276', 9, .5)
    roof = mat('tile', '#5d4a93', '#3c2f68', 9)
    b.lathe((0, 0, 0), [(.24, 0), (.17, .2), (.14, .95), (.25, 1.1), (.25, 1.34)], m, sides=28)
    b.lathe((0, 0, 1.33), [(.33, 0), (.15, .3), (.05, .62), (0, .95)], roof)
    s = 1 if b.seed % 2 else -1
    b.lathe((s * .2, -.05, .62), [(.0, 0), (.08, .1), (.08, .27)], m, sides=18)
    b.lathe((s * .2, -.05, .88), [(.12, 0), (0, .3)], roof, sides=18)
    for a in (-1.9, -1.2, -.6):
        b.box((.245 * math.cos(a), .245 * math.sin(a), 1.16), (.02, .06, .12), mat('flat', '#8fe9ff', glow=3.), a, bevel=0)
    b.rock((0, 0, 2.27), (.1, .1, .12), mat('flat', '#8fe9ff', glow=3.), 1)


@stamp('town', 'Walled town', 'Buildings', 'land', 3, 2, 'city capital settlement walls')
def town(b):
    m = ashlar()
    q = [(.98 * math.cos(TAU * i / 9 + .17), .74 * math.sin(TAU * i / 9 + .17)) for i in range(9)]
    for i in range(9):
        wall_run(b, q[i], q[(i + 1) % 9], .17, m, .05)
    for i, (x, y) in enumerate(q):
        turret(b, x, y, .062, .29, m, slate() if i % 3 == 0 else None)
    spots = [(0., .08)]
    chapel(b, 0, .08, .42, .3, slate)
    for _ in range(5000):
        x, y = b.r.uniform(-.85, .85), b.r.uniform(-.6, .6)
        if (x / .82) ** 2 + (y / .58) ** 2 < 1 and all(math.hypot(x - u, y - v) > (.34 if i == 0 else .215) for i, (u, v) in enumerate(spots)):
            spots.append((x, y))
            house(b, x, y, .2 * b.r.uniform(.9, 1.1), roof=b.r.choice((red, red, slate)))
        if len(spots) > 22:
            break


@stamp('windmill', 'Windmill', 'Buildings', 'land', 1.1, 2, 'mill farm grain')
def windmill(b):
    b.lathe((0, 0, 0), [(.26, 0), (.17, .75)], (plaster, ashlar)[b.seed % 2](), sides=12, smooth=False)
    b.lathe((0, 0, .75), [(.22, 0), (.17, .13), (0, .26)], (thatch, red)[b.seed % 2](), sides=16)
    hub = np.array((0, -.24, .82))
    b.beam((0, 0, .82), hub, .025, dark())
    for i in range(4):
        a = i * math.pi / 2 + .5
        d, e = np.array((math.cos(a), 0, math.sin(a))), np.array((-math.sin(a), 0, math.cos(a)))
        b.beam(hub, hub + d * .56, .013, dark())
        p = [hub + d * .12, hub + d * .55, hub + d * .55 + e * .13, hub + d * .12 + e * .13]
        b.mesh(p, [(0, 1, 2, 3)], cloth('#f4ead0', '#d9c79e'))
        for k in np.linspace(.12, .55, 6):
            b.beam(hub + d * k, hub + d * k + e * .13, .006, dark(), 5)
    b.box((0, -.25, 0), (.12, .06, .22), dark())


@stamp('lighthouse', 'Lighthouse', 'Buildings', 'land', 1.1, 1, 'beacon harbour coast sea')
def lighthouse(b):
    for i in range(5):
        b.lathe((0, 0, i * .2), [(.2 - i * .018, 0), (.182 - i * .018, .2)], mat('noise', '#efe8d8', '#d0c4a8') if i % 2 == 0 else mat('noise', '#b8412f', '#8e2f24'))
    b.cyl((0, 0, 1.), .16, .035, stone())
    b.cyl((0, 0, 1.03), .085, .14, hot())
    for i in range(6):
        b.beam((.09 * math.cos(i * TAU / 6), .09 * math.sin(i * TAU / 6), 1.03), (.09 * math.cos(i * TAU / 6), .09 * math.sin(i * TAU / 6), 1.18), .01, iron(), 5)
    b.lathe((0, 0, 1.17), [(.14, 0), (0, .15)], mat('noise', '#b8412f', '#8e2f24'))
    for i in range(6):
        b.rock((.3 * math.cos(i), .26 * math.sin(i), 0), (.22, .2, .14), stone(), 2)


@stamp('ruin', 'Ruins', 'Buildings', 'land', 1.5, 3, 'ruined broken ancient abandoned tower')
def ruin(b):
    m = mat('brick', '#aaa58d', '#7c7862', 8, .6)
    for i in range(18):
        a = TAU * i / 18
        if b.r.random() < .86:
            h = max(.08, .55 + .42 * math.sin(a + b.seed) + b.r.uniform(-.12, .12))
            b.box((.38 * math.cos(a), .32 * math.sin(a), 0), (.09, .125, h), m, a)
    for x in (-.72, .66):
        h = b.r.uniform(.25, .6)
        b.cyl((x, b.r.uniform(-.2, .1), 0), .06, h, stone())
    b.lathe((.55, -.33, .06), [(.055, 0), (.055, .42)], stone(), lean=((0, 1, 0), 1.57), turn=b.r.uniform(0, 1))
    for _ in range(14):
        a, r = b.r.uniform(0, TAU), b.r.uniform(.4, .8)
        s = b.r.uniform(.05, .12)
        b.rock((r * math.cos(a), r * .7 * math.sin(a), 0), (s, s, s), m, 1)
    for _ in range(6):
        a = b.r.uniform(0, TAU)
        b.foliage([(.4 * math.cos(a), .34 * math.sin(a), .05, .06)], leaf(), .018, 700)


@stamp('camp', 'Camp', 'Buildings', 'land', 1.5, 2, 'tents wilderness army travel rest')
def camp(b):
    for i, (x, y) in enumerate(((-.42, .1), (.38, .2), (.05, -.32), (-.1, .45))[:3 + b.seed % 2]):
        c = [('#d9c08c', '#ae9058'), ('#b9553c', '#8a3a2a'), ('#8fa06a', '#667846')][i % 3]
        s, t = .3, b.r.uniform(-.7, .7)
        p = Build.place([(-s, -s * .7, 0), (s, -s * .7, 0), (s, s * .7, 0), (-s, s * .7, 0), (-s, 0, .4), (s, 0, .4)], (x, y, 0), t)
        b.mesh(p, [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5)], cloth(*c))
        b.mesh(p, [(0, 4, 3)], mat('flat', '#4a3426'))
        b.beam(p[4] - (0, 0, .4), p[4] + (0, 0, .06), .012, dark())
    b.lathe((.02, .02, 0), [(.06, 0), (.03, .09), (0, .17)], fire(), sides=9)
    for i in range(6):
        b.rock((.02 + .1 * math.cos(i), .02 + .1 * math.sin(i), 0), (.05, .05, .05), stone(), 1)


@stamp('cave', 'Cave', 'Buildings', 'land', 1.4, 2, 'den lair entrance mine dungeon', crease=.55)
def cave(b):
    m = mat('noise', '#a5957e', '#6f6152', 6)
    for i in range(11):
        a = math.pi * i / 10
        s = b.r.uniform(.3, .42)
        b.rock((.42 * math.cos(a), .1, max(0, .4 * math.sin(a) - .08)), (s, s, s), m, 3)
    for i in range(6):
        s = b.r.uniform(.4, .6)
        b.rock((b.r.uniform(-.45, .45), .4, b.r.uniform(0, .3)), (s, s, s * 1.2), m, 3)
    b.box((0, .13, 0), (.5, .02, .4), mat('flat', '#120d10'), bevel=0)
    if b.seed % 2:
        for x in (-.26, .26):
            b.beam((x, -.1, 0), (x * .9, -.1, .42), .035, wood())
        b.beam((-.33, -.1, .42), (.33, -.1, .43), .04, wood())


@stamp('stones', 'Standing stones', 'Buildings', 'land', 1.5, 2, 'henge circle druid ancient shrine', crease=.6)
def stones(b):
    m = mat('noise', '#a9a898', '#74766a', 7)
    n = 9
    for i in range(n):
        a = TAU * i / n
        h = b.r.uniform(.34, .5)
        b.box((.62 * math.cos(a), .46 * math.sin(a), 0), (.09, .17, h), m, a + b.r.uniform(-.1, .1), bevel=.02, taper=.82)
        if i % 3 == 0:
            c = a + math.pi / n
            b.box((.62 * math.cos(c), .46 * math.sin(c), .4), (.1, .42, .08), m, c, bevel=.02)
    b.box((0, 0, 0), (.34, .2, .12), m, .3, bevel=.02)


@stamp('pyramid', 'Pyramid', 'Buildings', 'land', 2, 2, 'desert tomb ancient ziggurat')
def pyramid(b):
    if b.seed % 2:
        m = mat('brick', '#e2bf7f', '#c1975a', 11, .5)
        b.lathe((0, 0, 0), [(1., 0), (0, .98)], m, sides=4, smooth=False, turn=.35 + math.pi / 4)
        q = Build.place([(0, -.66, 0)], (0, 0, 0), .35)[0]
        b.box(q, (.22, .1, .2), m, .35)
        b.box(q + (.02, -.06, 0), (.1, .02, .14), mat('flat', '#1f1510'), .35)
    else:
        m = mat('brick', '#b7ae8c', '#868061', 9, .6)
        for i in range(6):
            b.box((0, 0, i * .13), (1.3 - i * .19, 1.3 - i * .19, .13), m, .35)
        q = Build.place([(0, -.5, 0)], (0, 0, 0), .35)[0]
        b.box((0, 0, .78), (.24, .24, .18), m, .35)


@stamp('farm', 'Farm', 'Buildings', 'land', 2, 2, 'fields wheat barn crops village')
def farm(b):
    house(b, -.42, .28, .42, .3, thatch)
    b.gable((.08, .42, 0), (.42, .3, .2), mat('plank', '#a5452f', '#7c3022', 5), thatch(), -.3)
    for x, y, c in ((-.5, -.3, ('#e6c25a', '#b98a35')), (.12, -.32, ('#8fa84a', '#5f7c33')), (.68, .02, ('#c9a05c', '#96713a'))):
        b.box((x, y, 0), (.54, .46, .02), earth(), .1)
        for i in range(8):
            for j in range(12):
                q = Build.place([(-.23 + i * .066, -.2 + j * .036, .02)], (x, y, 0), .1)[0]
                b.lathe(q, [(.02, 0), (.026, .035), (.0, .06)], mat('noise', *c), sides=5)


@stamp('bridge', 'Stone bridge', 'Buildings', 'land', 1.6, 2, 'river crossing road arch')
def bridge(b):
    m, n = ashlar(), 24
    for side in (-1, 1):
        v, f = [], []
        for i in range(n + 1):
            x = -1 + 2 * i / n
            top = .16 + .26 * (1 - x * x) + .08
            arch = math.sqrt(max(0, .52 ** 2 - x * x)) * .55
            v += [(x, side * .2, arch), (x, side * .2, top), (x, side * .26, arch), (x, side * .26, top)]
        for i in range(n):
            a, c = i * 4, i * 4 + 4
            f += [(a, c, c + 1, a + 1), (a + 2, a + 3, c + 3, c + 2), (a + 1, c + 1, c + 3, a + 3), (a, a + 2, c + 2, c)]
        b.mesh(Build.place(v, (0, 0, 0), .25 * (1 if b.seed % 2 else -1)), f, m)
    v = []
    for i in range(n + 1):
        x = -1 + 2 * i / n
        v += [(x, -.2, .16 + .26 * (1 - x * x)), (x, .2, .16 + .26 * (1 - x * x))]
    b.mesh(Build.place(v, (0, 0, 0), .25 * (1 if b.seed % 2 else -1)), [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(n)], slab())


@stamp('obelisk', 'Obelisk', 'Buildings', 'land', 1, 2, 'monument shrine magic rune ancient')
def obelisk(b):
    k = b.seed % 2
    m = mat('noise', *(('#57535f', '#34313c') if k else ('#d5bd8c', '#a88c5a')), 6)
    b.box((0, 0, 0), (.5, .5, .1), m)
    b.box((0, 0, .1), (.36, .36, .1), m)
    b.box((0, 0, .2), (.24, .24, .85), m, taper=.68)
    b.lathe((0, 0, 1.05), [(.116, 0), (0, .14)], m, sides=4, smooth=False, turn=math.pi / 4)
    for i in range(5):
        b.box((0, -.118 + i * .0056 - .004, .34 + i * .13), (.07 if i % 2 else .1, .012, .05), mat('flat', '#7cf0d0' if k else '#5e4526', glow=3. if k else 0.), bevel=0)


def hull(b, l, w, h, m, at=(0, 0, 0), lift=.5, deck=None):
    n, rows, v, f = 24, 7, [], []
    for i in range(n + 1):
        u = i / n * 2 - 1
        wide = w / 2 * max(.02, (1 - abs(u) ** 2.6)) ** .75
        sheer = h * (1 + lift * abs(u) ** 2.4)
        for j in range(rows):
            t = -1 + 2 * j / (rows - 1)
            v.append((u * l / 2 * (1 + .06 * abs(t)), wide * math.sin(t * math.pi / 2), sheer - (sheer * (1 - .25 * abs(u) ** 3)) * math.cos(t * math.pi / 2) ** .7))
    for i in range(n):
        for j in range(rows - 1):
            a = i * rows + j
            f.append((a, a + 1, a + rows + 1, a + rows))
    v = np.array(v) + np.array(at)
    b.mesh(v, f, m, smooth=True)
    for j in (0, rows - 1):
        for i in range(n):
            b.beam(v[i * rows + j], v[(i + 1) * rows + j], .018 * w / .3, dark(), 6)
    if deck:
        d, g = [], []
        for i in range(n + 1):
            u = i / n * 2 - 1
            wide = w / 2 * max(.02, (1 - abs(u) ** 2.6)) ** .75 * .96
            z = h * (1 + lift * abs(u) ** 2.4) * deck
            d += [(u * l / 2, -wide, z), (u * l / 2, wide, z)]
        g = [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(n)]
        b.mesh(np.array(d) + np.array(at), g, planks())
    return v


def sail(b, x, z, w, h, m, belly=.12):
    v, f, n = [], [], 8
    for i in range(n + 1):
        for j in range(n + 1):
            s, t = i / n * 2 - 1, j / n
            v.append((x + belly * math.sin(math.pi * t) * (1 - s * s * .5), s * w / 2 * (1.0 - .12 * t), z + t * h))
    for i in range(n):
        for j in range(n):
            a = i * (n + 1) + j
            f.append((a, a + n + 1, a + n + 2, a + 1))
    b.mesh(v, f, m, smooth=True)
    b.beam((x, -w * .5, z + h), (x, w * .5, z + h), .012, dark(), 6)


def turn_all(b, a):
    for ob in b.objects:
        ob.rotation_euler[2] = a


@stamp('ship', 'Sailing ship', 'Ships and sea', 'land', 1.8, 2, 'galleon sea pirate boat vessel')
def ship(b):
    c = [('#f3e9d2', '#d9c7a0'), ('#5a4a4c', '#36292c')][b.seed % 2]
    hull(b, 1.4, .4, .26, wood(), deck=.8, lift=.6)
    b.box((-.52, 0, .28), (.3, .3, .13), planks())
    for x, h in ((.36, .85), (-.05, 1.), (-.46, .8)):
        b.beam((x, 0, .1), (x, 0, .2 + h), .017, dark(), 7)
        sail(b, x + .02, .33, .48, h * .42, cloth(*c))
        sail(b, x + .02, .35 + h * .46, .36, h * .3, cloth(*c), .08)
    b.beam((.62, 0, .32), (1., 0, .5), .014, dark(), 6)
    b.mesh([(.98, 0, .5), (.42, 0, .85), (.5, 0, .36)], [(0, 1, 2)], cloth(*c))
    b.mesh([(-.05, 0, 1.2), (-.05, .02, 1.12), (-.24, .02, 1.17)], [(0, 1, 2)], cloth('#b3262a', '#7a1c22'))
    turn_all(b, -.6 if b.seed % 2 else .45)


@stamp('longship', 'Longship', 'Ships and sea', 'land', 1.6, 1, 'viking boat raider sea')
def longship(b):
    hull(b, 1.5, .34, .15, wood(), deck=.45, lift=1.7)
    b.beam((0, 0, .05), (0, 0, .85), .016, dark(), 7)
    for i in range(6):
        c = ('#c23b30', '#96281f') if i % 2 else ('#f0e4c8', '#d2c096')
        v = []
        for k in (0, 1):
            for t in np.linspace(0, 1, 7):
                v.append((.02 + .1 * math.sin(math.pi * t), -.3 + (i + k) * .1, .3 + t * .48))
        b.mesh(v, [(t, t + 7, t + 8, t + 1) for t in range(6)], cloth(*c), smooth=True)
    for i in range(7):
        for s in (-1, 1):
            x = -.42 + i * .14
            y = s * .17 * (1 - abs(x / .75) ** 2.6) ** .75
            b.lathe((x, y + s * .01, .16), [(.055, 0), (.03, .018), (0, .025)], (gold, iron, lambda: mat('noise', '#a5342b', '#7a2520'))[i % 3](), sides=14, lean=((1, 0, 0), -s * 1.5))
    turn_all(b, .45)


@stamp('rowboat', 'Rowing boat', 'Ships and sea', 'top', 2, 1, 'boat river lake')
def rowboat(b):
    hull(b, 2., .8, .3, wood(), lift=.15, deck=.35)
    for x in (-.45, .05, .5):
        b.box((x, 0, .22), (.16, .72 if abs(x) < .3 else .6, .04), pale())
    for s in (-1, 1):
        b.beam((-.1, s * .3, .34), (.5, s * .95, .3), .02, pale(), 6)
        b.box((.55, s * 1.02, .29), (.26, .1, .02), pale(), s * .82)
    turn_all(b, .5)


@stamp('serpent', 'Sea serpent', 'Ships and sea', 'land', 1.8, 1, 'monster sea kraken dragon here be', crease=.8)
def serpent(b):
    m, fin = mat('noise', '#5a9a7c', '#2f6458', 9), mat('noise', '#d9a24a', '#a8662e')
    for x, r, t in ((-.55, .24, .055), (.0, .3, .075), (.52, .2, .055)):
        p = [np.array((x + r * math.cos(a), 0, r * 1.15 * math.sin(a))) for a in np.linspace(0, math.pi, 15)]
        for i in range(14):
            b.beam(p[i], p[i + 1], t, m, 12)
        for i in range(2, 13, 2):
            o = p[i] - (x, 0, 0)
            o /= np.linalg.norm(o)
            b.mesh([p[i] + o * t * .8 + (.05, 0, 0), p[i] + o * t * .8 - (.05, 0, 0), p[i] + o * (t + .1)], [(0, 1, 2)], fin)
    q = [np.array((-.86, 0, 0)), np.array((-.92, -.02, .2)), np.array((-.88, -.04, .42)), np.array((-.96, -.08, .58)), np.array((-1.12, -.13, .62))]
    for i in range(4):
        b.beam(q[i], q[i + 1], .06 - i * .004, m, 12)
    b.rock(q[4] + (-.02, 0, -.06), (.28, .15, .14), m, 3, .1)
    b.rock(q[4] + (-.02, -.07, .02), (.03, .03, .03), hot(), 1)
    b.mesh([q[3] + (.02, 0, .05), q[3] + (.18, 0, .2), q[3] + (.06, 0, -.04)], [(0, 1, 2)], fin)
    b.beam((.82, 0, 0), (.95, 0, .3), .035, m, 10, .015)
    b.mesh([(.95, 0, .26), (.84, 0, .44), (.97, 0, .36), (1.12, 0, .42)], [(0, 1, 2), (0, 2, 3)], fin)


# ---- battle maps: seen from above ----------------------------------------------------
CANOPY = dict(crease=9, contour=.75)


def canopy(b, colours, r=.9, count=26):
    b.cyl((0, 0, 0), .1, .5, bark())
    blobs = [(0, 0, .9, r * .42)]
    for i in range(count):
        a, k = b.r.uniform(0, TAU), math.sqrt(b.r.random()) * r * .78
        blobs.append((k * math.cos(a), k * math.sin(a), .95 - .5 * (k / r) ** 2 + b.r.uniform(-.06, .06), r * b.r.uniform(.2, .32)))
    b.foliage(blobs, leaf(*colours), .04, 380, tone=(.4, 1.2), core=mat('noise', colours[1], colours[1], 4))


@stamp('canopy', 'Tree from above', 'Outdoors', 'top', 3, 4, 'oak forest canopy top battle', **CANOPY)
def canopy_(b):
    canopy(b, (GREEN, ('#86a84c', '#46703a'), ('#a9b04e', '#6a7f36'), DEEP)[b.seed % 4])


@stamp('canopyfall', 'Autumn tree from above', 'Outdoors', 'top', 3, 2, 'forest canopy top battle orange', **CANOPY)
def canopyfall(b):
    canopy(b, AUTUMN[b.seed % 2])


@stamp('pinetop', 'Pine from above', 'Outdoors', 'top', 2, 3, 'conifer forest top battle fir', **CANOPY)
def pinetop(b):
    v, f, sh = [], [], []
    for t in range(13):
        u = t / 12
        count, r = int(9 + 9 * (1 - u)), .95 * (1 - u) + .1
        for i in range(count):
            a = TAU * (i + b.r.uniform(-.3, .3)) / count + t
            k, w = r * b.r.uniform(.8, 1.1), .12 * (1.1 - .5 * u)
            d, e = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
            root, tip = np.array((0, 0, .3 + u * 1.28)), d * k + np.array((0, 0, .1 + u * 1.45))
            for g in np.linspace(.03, 1, 8):
                c, j = root + (tip - root) * g, len(v)
                s = w * (1.3 - g * .7)
                v += [c - d * .07, c + e * s + d * .05, c + d * .1, c - e * s + d * .05]
                f.append((j, j + 1, j + 2, j + 3))
                sh += [(.38 + .75 * u) * b.r.uniform(.75, 1.2)] * 4
    # The tip: without it the needles leave a dark hole in the middle.
    j = len(v)
    v += [np.array((.1 * math.cos(TAU * i / 7), .1 * math.sin(TAU * i / 7), 1.72)) for i in range(7)]
    f.append(tuple(range(j, j + 7)))
    sh += [1.15] * 7
    snow = b.seed % 3 == 2
    b.mesh(v, f, leaf(*(('#eef4f8', '#a9c0c4') if snow else DEEP)), shade=np.array(sh))
    b.lathe((0, 0, .1), [(.6, 0), (.05, 1.42)], mat('noise', *DEEP), sides=12)


@stamp('deadtop', 'Dead tree from above', 'Outdoors', 'top', 2.5, 2, 'bare haunted top battle', crease=.9)
def deadtop(b):
    dead_tree(b, 0, 0, 1.2, True)


@stamp('bush', 'Bush', 'Outdoors', 'top', 1, 3, 'shrub hedge plant top battle', **CANOPY)
def bush(b):
    c = (GREEN, DEEP, ('#a0a84e', '#667238'))[b.seed % 3]
    blobs = [(b.r.uniform(-.25, .25), b.r.uniform(-.25, .25), .16, b.r.uniform(.14, .22)) for _ in range(9)]
    b.foliage(blobs, leaf(*c), .026, 420)
    if b.seed % 3 == 0:
        for x, y, z, r in blobs[:7]:
            b.rock((x + b.r.uniform(-.1, .1), y + b.r.uniform(-.1, .1), z + r * .9), (.05, .05, .05), mat('flat', '#c8342c'), 1)


@stamp('boulder', 'Boulders', 'Outdoors', 'top', 1.3, 4, 'rock stone top battle', crease=.5)
def boulder(b):
    m = (mat('noise', '#aaa193', '#756d62', 6), mat('noise', '#8f949a', '#5f646b', 6), mat('noise', '#c0a37c', '#8d7350', 6), mat('noise', '#9da088', '#6b7058', 6))[b.seed % 4]
    b.rock((0, 0, 0), (.8, .65, .6), m, 4)
    for i in range(b.r.randrange(2, 6)):
        a, s = b.r.uniform(0, TAU), b.r.uniform(.15, .35)
        b.rock((.52 * math.cos(a), .45 * math.sin(a), 0), (s, s, s * .8), m, 3)


@stamp('rubble', 'Rubble', 'Outdoors', 'top', 1.3, 2, 'stones debris broken wall top battle', crease=.5)
def rubble(b):
    for i in range(26):
        a, r = b.r.uniform(0, TAU), math.sqrt(b.r.random()) * .6
        s = b.r.uniform(.07, .22) * (1.2 - r)
        if i % 3:
            b.rock((r * math.cos(a), r * math.sin(a), 0), (s, s, s), stone(), 2)
        else:
            b.box((r * math.cos(a), r * math.sin(a), 0), (s * 1.3, s * .8, s * .6), stone(), a * 3, lean=((1, 0, 0), b.r.uniform(-.3, .3)))


@stamp('mushrooms', 'Mushrooms', 'Outdoors', 'top', 1, 2, 'fungus underdark fey toadstool top')
def mushrooms(b):
    k = b.seed % 2
    m = mat('noise', *(('#5fd3c6', '#2f7f9a') if k else ('#cf4531', '#8f2a22')), 6, glow=0)
    for i in range(7):
        a, r = b.r.uniform(0, TAU), 0 if i == 0 else b.r.uniform(.25, .42)
        s, x, y = b.r.uniform(.09, .15) * (1.7 if i == 0 else 1), r * math.cos(a), r * math.sin(a)
        b.cyl((x, y, 0), s * .3, s * 1.4, bone())
        b.lathe((x, y, s * 1.3), [(s, 0), (s * .92, s * .3), (s * .6, s * .62), (0, s * .75)], m)
        for j in range(6):
            q = TAU * j / 6 + i
            b.rock((x + s * .58 * math.cos(q), y + s * .58 * math.sin(q), s * 1.83), (s * .4, s * .4, s * .34), mat('flat', '#d8fff4' if k else '#fbeed2', glow=1.5 if k else 0.), 1)


@stamp('crystals', 'Crystals', 'Outdoors', 'top', 1.2, 3, 'gem magic underdark cave glow top', crease=.35)
def crystals(b):
    c = (('#7fd8ff', '#3b7fd0'), ('#d79bff', '#8443c9'), ('#8dffb0', '#2fa866'))[b.seed % 3]
    m = mat('noise', *c, 3, .1, .15)
    import bpy  # A little light of its own keeps the facets readable in the dark.
    n = m.node_tree.nodes['Principled BSDF']
    n.inputs['Emission Strength'].default_value = .35
    from forge import rgb
    n.inputs['Emission Color'].default_value = rgb(c[0])
    for i in range(12):
        a, t = b.r.uniform(0, TAU), b.r.uniform(.25, .85) * (i > 0)
        r, h = b.r.uniform(.07, .13), b.r.uniform(.35, .7)
        b.lathe((.1 * math.cos(a), .1 * math.sin(a), 0), [(r * .8, 0), (r, h * .75), (0, h)], m, sides=6, smooth=False, lean=((-math.sin(a), math.cos(a), 0), t))
    for i in range(6):
        a = TAU * i / 6
        b.rock((.3 * math.cos(a), .3 * math.sin(a), 0), (.2, .16, .12), stone(), 2)


@stamp('log', 'Fallen log', 'Outdoors', 'top', 2, 2, 'tree trunk forest top battle')
def log(b):
    t = b.r.uniform(-.4, .4)
    d = np.array((math.cos(t), math.sin(t), 0))
    b.beam(-d * .9 + (0, 0, .16), d * .85 + (0, 0, .15), .17, bark(), 14, .13)
    b.beam(-d * .91 + (0, 0, .16), -d * .905 + (0, 0, .16), .14, pale(), 14)
    for k, s in ((-.2, 1), (.35, -1)):
        e = np.array((-d[1], d[0], 0)) * s
        b.beam(d * k + (0, 0, .16), d * k + e * .42 + d * .2 + (0, 0, .2), .06, bark(), 8, .03)
    b.foliage([(*(d * k + (b.r.uniform(-.08, .08), b.r.uniform(-.08, .08), .27))[:2], .24, .08) for k in (-.6, -.35, .1, .5)], leaf('#8aa148', '#5a7434'), .02, 500)


@stamp('campfire', 'Campfire', 'Outdoors', 'top', 1, 1, 'fire rest light top battle')
def campfire(b):
    for i in range(11):
        a = TAU * i / 11
        b.rock((.36 * math.cos(a), .36 * math.sin(a), 0), (.17, .15, .13), stone(), 2)
    b.cyl((0, 0, 0), .29, .02, mat('noise', '#3a2c28', '#1c1414'))
    for i in range(5):
        a = TAU * i / 5 + .3
        b.beam((.27 * math.cos(a), .27 * math.sin(a), .04), (-.03 * math.cos(a), -.03 * math.sin(a), .16), .035, dark(), 8)
    blaze(b, 0, 0, .2, .2)


@stamp('tent', 'Tent', 'Outdoors', 'top', 2.5, 2, 'camp army shelter top battle')
def tent(b):
    if b.seed % 2:
        for i in range(12):
            a, c = TAU * i / 12, TAU * (i + 1) / 12
            m = cloth('#c9bfa2', '#a39878') if i % 2 else cloth('#b1402f', '#852c22')
            b.mesh([(math.cos(a), math.sin(a), .3), (math.cos(c), math.sin(c), .3), (0, 0, 1.)], [(0, 1, 2)], m)
            b.mesh([(math.cos(a), math.sin(a), 0), (math.cos(c), math.sin(c), 0), (math.cos(c), math.sin(c), .3), (math.cos(a), math.sin(a), .3)], [(0, 1, 2, 3)], m)
        b.cyl((0, 0, .95), .05, .1, gold())
    else:
        m = cloth('#cdb585', '#a08655')
        b.mesh([(-.95, -.62, 0), (.95, -.62, 0), (.95, .62, 0), (-.95, .62, 0), (-.85, 0, .8), (.85, 0, .8)], [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)], m)
        b.beam((-.98, 0, .8), (.98, 0, .8), .03, dark())
        for x in (-.8, 0, .8):
            for s in (-1, 1):
                b.beam((x, s * .6, .03), (x, s * .8, 0), .012, pale(), 5)
                b.cyl((x, s * .8, 0), .025, .06, dark(), sides=6)


@stamp('cart', 'Wagon', 'Outdoors', 'top', 2.5, 1, 'cart caravan merchant trade top battle')
def cart(b):
    b.box((0, 0, .3), (1.3, .7, .06), planks())
    for s in (-1, 1):
        b.box((0, s * .35, .3), (1.36, .05, .24), wood())
        b.box((s * .66, 0, .3), (.05, .7, .24), wood())
        for x in (-.42, .42):
            b.lathe((x, s * .47, .27), [(.27, -.03), (.27, .03)], dark(), lean=((1, 0, 0), 1.57))
        b.beam((.66, s * .2, .32), (1.4, s * .17, .2), .03, wood())
    barrel_(b, -.4, .1, .36, .75)
    sack(b, .05, -.12, .36, 1.1)
    sack(b, .1, .16, .36, 1.)
    b.box((.42, 0, .36), (.32, .32, .28), planks(), .2)
    turn_all(b, .35)


def barrel_(b, x, y, z=0., s=1.):
    b.lathe((x, y, z), [(.2 * s, 0), (.25 * s, .2 * s), (.26 * s, .32 * s), (.25 * s, .45 * s), (.2 * s, .64 * s), (.175 * s, .64 * s), (.17 * s, .61 * s), (0, .61 * s)], planks(), sides=28)
    for r, h in ((.225, .1), (.256, .22), (.256, .42), (.215, .57)):
        b.lathe((x, y, z + h * s), [(r * s + .008, 0), (r * s + .008, .035 * s)], iron(), sides=28)


@stamp('barrel', 'Barrel', 'Storage', 'top', .8, 1, 'cask ale tavern cellar top')
def barrel(b):
    barrel_(b, 0, 0)


@stamp('barrels', 'Barrels', 'Storage', 'top', 1.5, 2, 'casks ale tavern cellar top')
def barrels(b):
    for x, y in ((-.27, -.2), (.28, -.22), (.02, .27), (.55, .24))[:3 + b.seed % 2]:
        barrel_(b, x + b.r.uniform(-.02, .02), y)


def crate_(b, x, y, z, s, t):
    b.box((x, y, z), (s, s, s), planks(), t)
    e = s * .13
    for k in (-1, 1):
        p = Build.place([(0, k * (s - e) / 2, 0), (k * (s - e) / 2, 0, 0)], (x, y, z + s), t)
        b.box(p[0], (s, e, .03), wood(), t)
        b.box(p[1], (e, s, .03), wood(), t)
    q = Build.place([(-s * .38, -s * .38, 0), (s * .38, s * .38, 0)], (x, y, z + s + .012), t)
    b.box((q[0] + q[1]) / 2, (s * 1.07, e, .015), wood(), t + math.pi / 4)


@stamp('crate', 'Crate', 'Storage', 'top', .8, 1, 'box cargo warehouse top')
def crate(b):
    crate_(b, 0, 0, 0, .5, 0)


@stamp('crates', 'Crates', 'Storage', 'top', 1.6, 2, 'boxes cargo warehouse top')
def crates(b):
    crate_(b, -.3, -.22, 0, .5, b.r.uniform(-.2, .2))
    crate_(b, .3, -.15, 0, .52, b.r.uniform(-.3, .3))
    crate_(b, 0, .38, 0, .46, b.r.uniform(-.5, .5))
    if b.seed % 2:
        crate_(b, .02, -.12, .52, .4, .5)
    else:
        barrel_(b, .55, .4, 0, .85)


@stamp('chest', 'Chest', 'Storage', 'top', .9, 2, 'treasure loot gold top')
def chest(b):
    b.box((0, 0, 0), (.66, .42, .26), planks())
    if b.seed % 2:
        b.lathe((-.33, 0, .26), [(.21, 0), (.21, .66)], planks(), lean=((0, 1, 0), math.pi / 2), smooth=True)
        for x in (-.28, 0, .28):
            b.lathe((x - .03, 0, .26), [(.22, 0), (.22, .06)], gold(), lean=((0, 1, 0), math.pi / 2))
        b.box((0, -.24, .2), (.1, .04, .12), gold())
    else:
        b.box((0, 0, .2), (.58, .34, .07), mat('flat', '#3a2418'))
        for i in range(120):
            b.lathe((b.r.uniform(-.26, .26), b.r.uniform(-.14, .14), .26 + b.r.uniform(0, .05)), [(.032, 0), (.032, .009)], gold(), sides=10, lean=((b.r.random(), 1, 0), b.r.uniform(-.7, .7)))
        for c in ('#d8344a', '#46c08a', '#4b83e0'):
            b.rock((b.r.uniform(-.2, .2), b.r.uniform(-.1, .1), .3), (.075, .075, .06), mat('flat', c, rough=.1), 1)
        b.box((0, .31, .16), (.66, .2, .08), planks(), lean=((1, 0, 0), .35))
        for x in (-.28, .28):
            b.box((x, 0, 0), (.06, .44, .275), gold())
        for s in (-1, 1):
            b.box((0, s * .19, .02), (.68, .045, .26), wood())


def sack(b, x, y, z=0., s=1.):
    m = cloth('#c9a873', '#99794a')
    t = b.r.uniform(0, TAU)
    b.lathe((x, y, z), [(.13 * s, 0), (.18 * s, .08 * s), (.17 * s, .19 * s), (.08 * s, .27 * s), (.045 * s, .3 * s), (.055 * s, .38 * s), (.01 * s, .35 * s)], m, sides=18, wobble=.16, turn=t)
    b.lathe((x, y, z + .285 * s), [(.085 * s, 0), (.085 * s, .035 * s)], cloth('#8a3a26', '#5a2619'), sides=12)


@stamp('sacks', 'Sacks', 'Storage', 'top', 1.1, 2, 'grain flour bags market top')
def sacks(b):
    for x, y in ((-.2, -.12), (.18, -.14), (0, .2), (.36, .16), (-.36, .2))[:3 + 2 * (b.seed % 2)]:
        sack(b, x, y, 0, 1.15)


@stamp('hay', 'Hay', 'Storage', 'top', 1.4, 1, 'stable farm straw bale top')
def hay(b):
    m = mat('wood', '#e6c163', '#a67c34', 30, 1.)
    b.box((-.1, .22, 0), (.9, .42, .34), m, .1, bevel=.03)
    b.box((.12, -.28, 0), (.9, .42, .34), m, -.2, bevel=.03)
    v, f = [], []
    for i in range(260):
        x, y, a = b.r.uniform(-.75, .75), b.r.uniform(-.6, .6), b.r.uniform(0, TAU)
        z, d, e = .37 if abs(x) < .4 and abs(y) < .4 else .01, np.array((math.cos(a), math.sin(a), 0)) * .07, np.array((-math.sin(a), math.cos(a), 0)) * .008
        j, c = len(v), np.array((x, y, z))
        v += [c - d - e, c + d - e, c + d + e, c - d + e]
        f.append((j, j + 1, j + 2, j + 3))
    b.mesh(v, f, mat('flat', '#e9c96f'))


# ---- furniture -----------------------------------------------------------------------
def chair_(b, x, y, t, s=1.):
    p = lambda u, v, z: Build.place([(u * s, v * s, z * s)], (x, y, 0), t)[0]
    b.box(p(0, 0, .24), (.32 * s, .32 * s, .04 * s), planks(), t)
    for u in (-1, 1):
        for v in (-1, 1):
            b.beam(p(u * .13, v * .13, 0), p(u * .13, v * .13, .26), .02 * s, dark(), 6)
        b.beam(p(u * .14, .15, .26), p(u * .14, .19, .62), .022 * s, dark(), 6)
    b.beam(p(-.16, .19, .6), p(.16, .19, .6), .032 * s, wood(), 6)
    b.beam(p(-.14, .17, .45), p(.14, .17, .45), .02 * s, wood(), 6)


@stamp('chair', 'Chair', 'Furniture', 'top', .7, 1, 'seat stool tavern top')
def chair(b):
    b.box((0, 0, .22), (.4, .38, .05), wood(), bevel=.02)
    b.box((0, -.01, .27), (.31, .3, .035), cloth('#a8393a', '#6d2026'), bevel=.03)
    for u in (-1, 1):
        for v in (-1, 1):
            b.beam((u * .18, v * .17, 0), (u * .2, v * .19, .24), .028, dark(), 8)
        b.beam((u * .23, -.17, .42), (u * .23, .2, .42), .028, wood(), 8)
        b.beam((u * .23, -.16, .24), (u * .23, -.16, .42), .022, dark(), 8)
        b.lathe((u * .22, .24, .24), [(.03, 0), (.03, .4), (.045, .43), (0, .48)], dark(), sides=10)
    b.box((0, .235, .3), (.42, .045, .34), wood(), bevel=.015)


def plate(b, x, y, z):
    b.lathe((x, y, z), [(.05, 0), (.085, .015), (.075, .017), (.0, .012)], steel(), sides=18)
    b.rock((x, y, z + .01), (.07, .055, .05), mat('noise', '#c08a4c', '#8a5a2c'), 2)


def mug(b, x, y, z):
    b.lathe((x, y, z), [(.035, 0), (.038, .09), (.03, .09), (.028, .07), (0, .07)], pale(), sides=12)
    b.cyl((x, y, z + .07), .029, .012, mat('flat', '#f3e2b4'), sides=12)


def candle(b, x, y, z):
    b.cyl((x, y, z), .035, .01, gold(), sides=12)
    b.cyl((x, y, z), .015, .1, bone(), sides=8)
    b.lathe((x, y, z + .1), [(.012, 0), (0, .04)], hot(), sides=6)


@stamp('table', 'Long table', 'Furniture', 'top', 3, 2, 'feast tavern hall bench top')
def table(b):
    b.box((0, 0, .42), (1.7, .6, .05), planks())
    for x in (-.7, .7):
        b.box((x, 0, 0), (.08, .45, .42), dark())
    for s in (-1, 1):
        if b.seed % 2:
            b.box((0, s * .5, .24), (1.6, .2, .04), planks())
            for x in (-.6, .6):
                b.box((x, s * .5, 0), (.06, .16, .24), dark())
        else:
            for x in (-.55, 0, .55):
                chair_(b, x + b.r.uniform(-.04, .04), s * .47, 0 if s > 0 else math.pi, .95)
        for x in (-.55, -.02, .5):
            plate(b, x, s * .17, .47)
            mug(b, x + .15, s * .2, .47)
    candle(b, -.25, 0, .47)
    candle(b, .3, .02, .47)


@stamp('roundtable', 'Round table', 'Furniture', 'top', 2, 2, 'tavern chairs inn top')
def roundtable(b):
    b.cyl((0, 0, 0), .08, .4, dark())
    b.cyl((0, 0, .4), .45, .05, planks(), sides=40)
    n = 3 + b.seed % 2
    for i in range(n):
        a = TAU * i / n + .4
        chair_(b, .58 * math.cos(a), .58 * math.sin(a), a - math.pi / 2, 1)
        mug(b, .3 * math.cos(a + .3), .3 * math.sin(a + .3), .45)
    candle(b, 0, 0, .45)
    if n == 3:
        for i in range(5):
            b.box((.1 + i * .035, -.16 + i * .02, .45 + i * .002), (.05, .075, .003), bone(), i * .3, bevel=0)


@stamp('tabletop', 'Table without chairs', 'Furniture', 'top', 1.3, 1, 'tavern round inn top')
def tabletop(b):
    b.cyl((0, 0, 0), .08, .4, dark())
    b.cyl((0, 0, .4), .45, .05, planks(), sides=40)
    for i in range(3):
        a = TAU * i / 3 + .7
        mug(b, .3 * math.cos(a), .3 * math.sin(a), .45)
    candle(b, 0, 0, .45)


@stamp('bed', 'Bed', 'Furniture', 'top', 2, 2, 'bedroom inn sleep top')
def bed(b):
    c = (('#a63a34', '#7a2826'), ('#4c6f94', '#33506f'))[b.seed % 2]
    w = .6 if b.seed % 2 else .95
    b.box((0, 0, .1), (w, 1.3, .12), wood())
    b.box((0, -.02, .2), (w * .93, 1.2, .1), cloth('#efe6d2', '#d6c8a8'), bevel=.04)
    b.box((0, -.2, .23), (w * .99, .84, .1), cloth(*c), bevel=.04)
    b.box((0, .2, .27), (w * .99, .12, .075), cloth('#efe6d2', '#d6c8a8'), bevel=.03)
    for x in ((0,) if w < .7 else (-.22, .22)):
        b.box((x, .44, .27), (.38, .25, .09), cloth('#fbf5e6', '#e2d6ba'), b.r.uniform(-.08, .08), bevel=.04)
    b.box((0, .66, 0), (w + .06, .06, .62), dark())
    b.box((0, -.66, 0), (w + .06, .06, .4), dark())
    for x in (-1, 1):
        for y, h in ((.66, .68), (-.66, .46)):
            b.cyl((x * (w / 2 + .01), y, 0), .045, h, dark(), sides=10)


@stamp('bookshelf', 'Bookcase', 'Furniture', 'top', 1.6, 2, 'library books study wizard top')
def bookshelf(b):
    # From straight above a bookcase is only a plank, so the front leans into view.
    b.box((0, .13, 0), (1.4, .1, .05), dark())
    for z in range(3):
        y = .09 - z * .17
        b.box((0, y - .1, 0), (1.4, .02, .09), wood())
        x = -.66
        while x < .62:
            w = b.r.uniform(.028, .055)
            if b.r.random() < .93:
                c = b.r.choice([('#8c2f2a', '#641f1d'), ('#2f5672', '#203c52'), ('#4d6b3a', '#364d28'), ('#b18637', '#815e24'), ('#5b3f6b', '#40294d'), ('#7a5434', '#573a22')])
                b.box((x + w / 2, y - .1 + b.r.uniform(.07, .085), 0), (w * .92, b.r.uniform(.1, .135), .075), mat('noise', *c), b.r.choice((0, 0, 0, .12)), bevel=.005)
            x += w
    b.box((0, -.13, -.0), (1.44, .56, .015), dark())
    for x in (-1, 1):
        b.box((x * .71, -.13, 0), (.05, .58, .12), wood())
    if b.seed % 2:
        candle(b, .5, .13, .05)
    turn_all(b, 0)


@stamp('desk', 'Desk', 'Furniture', 'top', 1.6, 1, 'study wizard scholar map top')
def desk(b):
    b.box((0, 0, .4), (1.2, .6, .05), planks())
    for x in (-1, 1):
        b.box((x * .45, 0, 0), (.25, .5, .4), wood())
    b.box((-.1, 0, .45), (.5, .36, .006), mat('noise', '#ecd9ac', '#cfb27a', 5), .1, bevel=0)
    for p, q in (((-.25, .05), (-.05, -.05)), ((-.05, -.05), (.05, .08)), ((-.2, -.1), (-.12, -.06))):
        b.beam((*p, .458), (*q, .458), .005, mat('flat', '#8a3b2a'), 5)
    for i, c in enumerate((('#8c2f2a', '#641f1d'), ('#2f5672', '#203c52'), ('#4d6b3a', '#364d28'))):
        b.box((.42, .12, .45 + i * .045), (.2, .27, .045), mat('noise', *c), .2 - i * .25)
    candle(b, -.48, .18, .45)
    b.cyl((.24, .2, .45), .03, .05, mat('flat', '#1c2430'), sides=10)
    b.beam((.24, .2, .48), (.33, .27, .62), .006, bone(), 5)
    chair_(b, 0, -.5, math.pi, 1.05)


@stamp('rug', 'Rug', 'Furniture', 'top', 3, 3, 'carpet hall noble top', contour=.7, crease=9)
def rug(b):
    c = (('#9c2f2c', '#7c2322', '#d9a94a', '#2f3f5c'), ('#2f4f6e', '#223c57', '#d9c08a', '#8c3a32'), ('#47633f', '#33492e', '#dcb35a', '#6d2f2a'))[b.seed % 3]
    a, g, d = cloth(c[0], c[1]), cloth(c[2], c[2]), cloth(c[3], c[3])
    flat = lambda x, y, z, w, h, m, t=0.: b.box((x, y, z), (w, h, .006), m, t, bevel=0)
    if b.seed % 3 == 1:
        for i, m in enumerate((a, g, a, d, g, a)):
            b.cyl((0, 0, i * .006), 1 - i * .15 - (.0 if i % 2 else .02), .006, m, sides=64)
        for i in range(12):
            t = TAU * i / 12
            flat(.76 * math.cos(t), .76 * math.sin(t), .013, .1, .1, g, t + math.pi / 4)
        return
    flat(0, 0, 0, 2, 1.2, a)
    flat(0, 0, .006, 1.84, 1.04, g)
    flat(0, 0, .012, 1.78, .98, d)
    flat(0, 0, .018, 1.5, .7, g)
    flat(0, 0, .024, 1.46, .66, a)
    for i in range(3):
        for k, m in enumerate((g, d, g, a)):
            flat((i - 1) * .47, 0, .03 + k * .006, .34 - k * .08, .34 - k * .08, m, math.pi / 4)
    for i in range(16):
        for s in (-1, 1):
            flat(-.8 + i * 1.6 / 15, s * .42, .018, .05, .05, g, math.pi / 4)
    for i in range(30):
        for s in (-1, 1):
            flat(s * 1.04, -.58 + i * .04, 0, .09, .012, g, b.r.uniform(-.2, .2))


@stamp('throne', 'Throne', 'Furniture', 'top', 1.6, 1, 'king noble hall seat top')
def throne(b):
    b.box((0, 0, 0), (1.1, 1.1, .08), slab())
    b.box((0, 0, .08), (.9, .9, .08), slab())
    b.box((0, 0, .16), (.55, .5, .26), stone())
    b.box((0, -.02, .42), (.42, .4, .06), cloth('#a52e30', '#7a2022'), bevel=.03)
    b.box((0, .27, .16), (.62, .1, .85), stone(), taper=.8)
    for s in (-1, 1):
        b.box((s * .29, -.02, .16), (.1, .5, .44), stone())
        b.rock((s * .29, -.25, .55), (.13, .13, .13), gold(), 2, .05)
        b.lathe((s * .27, .27, .95), [(.05, 0), (0, .2)], gold(), sides=8)
    b.box((0, -.55, .165), (.34, .5, .006), cloth('#a52e30', '#7a2022'))


@stamp('hearth', 'Hearth', 'Furniture', 'top', 1.8, 1, 'fireplace fire kitchen top')
def hearth(b):
    b.box((0, .22, 0), (1.4, .22, .7), slab())
    for s in (-1, 1):
        b.box((s * .58, -.05, 0), (.24, .42, .7), slab())
    b.box((0, -.3, 0), (1.5, .24, .04), slab())
    b.box((0, -.03, 0), (.92, .32, .02), mat('noise', '#3a2c28', '#161010'))
    for i in range(3):
        b.beam((-.28, -.1 + i * .07, .07), (.28, -.07 + i * .05, .08), .045, dark(), 8)
    for i in range(4):
        blaze(b, -.27 + i * .18, -.05 + .04 * (i % 2), .14 + .01 * i, .12)


@stamp('stall', 'Market stall', 'Furniture', 'top', 2.2, 2, 'shop merchant trade top')
def stall(b):
    c = (('#b8402f', '#8c2d22'), ('#3f7a86', '#2b5861'))[b.seed % 2]
    for i in range(9):
        x = -.8 + i * .2
        m = cloth(*c) if i % 2 else cloth('#f0e6cc', '#d8c9a0')
        b.mesh([(x - .1, .5, .95), (x + .1, .5, .95), (x + .1, -.12, .7), (x - .1, -.12, .7), (x, -.2, .62)], [(1, 0, 3, 2), (2, 3, 4)], m)
    b.box((0, -.42, .35), (1.7, .42, .04), planks())
    for i in range(6):
        x = -.68 + i * .27
        b.box((x, -.42, .39), (.24, .34, .05), pale())
        k = (('#c8392f', '#97261f'), ('#e2a93a', '#b57a22'), ('#7fa544', '#567a2d'), ('#d9772c', '#a8521c'))[i % 4]
        for j in range(12):
            b.rock((x + b.r.uniform(-.08, .08), -.42 + b.r.uniform(-.13, .13), .43), (.075, .075, .07), mat('noise', *k), 2, .05)


# ---- dungeon -------------------------------------------------------------------------
@stamp('pillar', 'Pillar', 'Dungeon', 'top', 1.1, 3, 'column stone hall top')
def pillar(b):
    k = b.seed % 3
    b.box((0, 0, 0), (.76, .76, .1), slab())
    if k == 0:
        b.box((0, 0, .1), (.6, .6, .7), stone(), bevel=.05)
        b.box((0, 0, .8), (.42, .42, .06), stone())
    elif k == 1:
        b.lathe((0, 0, .1), [(.34, 0), (.34, .06), (.27, .12), (.25, .8), (.3, .84), (.3, .9)], stone(), sides=36)
        b.cyl((0, 0, 1.), .2, .03, stone())
    else:
        b.lathe((0, 0, .1), [(.34, 0), (.34, .06), (.27, .12), (.26, .3)], stone(), sides=20, wobble=.05)
        for i in range(9):
            a = b.r.uniform(0, TAU)
            s = b.r.uniform(.08, .18)
            b.rock((.36 * math.cos(a), .36 * math.sin(a), .05), (s, s, s), stone(), 2)
        b.rock((0, 0, .36), (.4, .36, .2), stone(), 3)


@stamp('statue', 'Statue', 'Dungeon', 'top', 1.2, 2, 'knight guardian stone top')
def statue(b):
    m = mat('noise', *(('#b9b7ad', '#878579') if b.seed % 2 else ('#8f9a86', '#626e5e')), 7)
    b.box((0, 0, 0), (.8, .8, .12), slab(), bevel=.03)
    b.cyl((0, 0, .12), .33, .1, m)
    b.rock((0, .02, .2), (.62, .3, .5), m, 3, .1)
    b.lathe((0, 0, .55), [(.1, 0), (.12, .08), (.1, .18), (0, .23)], m, sides=20)
    for s in (-1, 1):
        b.rock((s * .24, .02, .42), (.2, .2, .18), m, 2, .1)
        b.beam((s * .26, .0, .45), (s * .08, -.24, .4), .055, m, 10)
    b.beam((0, -.26, .1), (0, -.26, .62), .02, m, 8)
    b.box((0, -.26, .5), (.24, .045, .035), m)
    b.mesh([(-.24, .1, .5), (.24, .1, .5), (.32, .33, .2), (-.32, .33, .2)], [(0, 1, 2, 3)], m)


@stamp('altar', 'Altar', 'Dungeon', 'top', 1.8, 2, 'temple holy sacrifice evil top')
def altar(b):
    evil = b.seed % 2
    m = mat('noise', '#5d5560', '#38323c', 6) if evil else mat('noise', '#d8cfbb', '#aca28b', 6)
    b.box((0, 0, 0), (1.5, 1., .08), m)
    b.box((0, 0, .08), (1.15, .6, .4), m)
    b.box((0, 0, .48), (1.25, .7, .07), m, bevel=.02)
    c = cloth('#7a1f28', '#54141c') if evil else cloth('#efe3c0', '#d2bd86')
    b.box((0, 0, .55), (.4, .72, .008), c)
    for s in (-1, 1):
        b.box((s * .17, 0, .558), (.02, .72, .003), gold(), bevel=0)
        candle(b, s * .48, .18, .55)
        candle(b, s * .5, -.14, .55)
    if evil:
        skull(b, 0, 0, .56, 1.1)
    else:
        b.lathe((0, 0, .56), [(.06, 0), (.02, .04), (.02, .1), (.08, .16), (.08, .22), (.065, .22), (.05, .17), (0, .16)], gold(), sides=20)
        b.box((.0, -.22, .56), (.2, .14, .03), mat('noise', '#7a2f2a', '#541d1a'), .1)


def skull(b, x, y, z, s=1., t=0.):
    p = lambda u, v, w: Build.place([(u * s, v * s, w * s)], (x, y, z), t)[0]
    b.lathe(p(0, .02, 0), [(.07 * s, 0), (.105 * s, .05 * s), (.1 * s, .1 * s), (.055 * s, .15 * s), (0, .165 * s)], bone(), sides=18)
    b.box(p(0, -.075, .0), (.1 * s, .09 * s, .07 * s), bone(), t, bevel=.02 * s)
    for k in (-1, 1):
        b.rock(p(k * .042, -.062, .085), (.052 * s, .05 * s, .045 * s), mat('flat', '#1c1210'), 2, 0)


@stamp('bones', 'Bones', 'Dungeon', 'top', 1.2, 2, 'skeleton skull remains death top')
def bones(b):
    for i in range(9 if b.seed % 2 else 6):
        a, x, y, l = b.r.uniform(0, TAU), b.r.uniform(-.4, .4), b.r.uniform(-.35, .35), b.r.uniform(.14, .24)
        d = np.array((math.cos(a), math.sin(a), 0)) * l
        c = np.array((x, y, .03 + .02 * (i % 3)))
        b.beam(c - d, c + d, .018, bone(), 8)
        for e in (c - d, c + d):
            for k in (-1, 1):
                b.rock(e + np.array((-d[1], d[0], 0)) / l * .02 * k - (0, 0, .02), (.05, .05, .045), bone(), 1, .05)
    if b.seed % 2 == 0:
        b.beam((-.02, -.1, .05), (.05, .32, .05), .02, bone(), 8)
        for i in range(6):
            for s in (-1, 1):
                q = np.array((0 + i * .012, -.02 + i * .052, .06))
                r = .15 * math.sin(math.pi * (i + 1.5) / 8)
                p = [q + (s * r * math.sin(t), 0, r * .5 * math.sin(t * 1.3)) for t in np.linspace(0, 1.7, 5)]
                for j in range(4):
                    b.beam(p[j], p[j + 1], .011, bone(), 6)
    skull(b, -.04, -.26, 0, 1.25, b.r.uniform(-.6, .6))
    if b.seed % 2:
        skull(b, .28, .2, 0, 1.15, 2.)
        skull(b, -.3, .16, 0, 1.2, -1.2)


@stamp('sarcophagus', 'Sarcophagus', 'Dungeon', 'top', 2, 2, 'tomb coffin crypt undead top')
def sarcophagus(b):
    m = mat('noise', '#b3aa96', '#847b69', 7)
    b.box((0, 0, 0), (.86, 1.7, .1), slab())
    b.box((0, 0, .1), (.7, 1.5, .36), m)
    if b.seed % 2:
        b.box((0, 0, .46), (.78, 1.58, .08), m, bevel=.03)
        b.lathe((0, .5, .54), [(.12, 0), (.1, .07), (0, .11)], m, sides=20)
        b.rock((0, .12, .5), (.42, .6, .2), m, 3, .05)
        b.rock((0, -.4, .5), (.3, .62, .16), m, 3, .05)
        b.box((0, 0, .62), (.045, .75, .03), m)
        b.box((0, .22, .62), (.22, .045, .03), m)
    else:
        b.box((0, 0, .4), (.56, 1.36, .07), mat('flat', '#171114'))
        skull(b, 0, .46, .45, 1.2)
        for i in range(5):
            b.beam((-.13, .24 - i * .07, .5), (.13, .24 - i * .07, .5), .014, bone(), 6)
        b.beam((0, .32, .5), (0, -.15, .5), .02, bone(), 6)
        for s in (-1, 1):
            b.beam((s * .07, -.18, .5), (s * .09, -.6, .5), .02, bone(), 6)
        b.box((.42, -.12, .42), (.74, 1.55, .08), m, .28, bevel=.03)


@stamp('well', 'Well', 'Dungeon', 'top', 1.4, 1, 'water village courtyard top')
def well(b):
    b.lathe((0, 0, 0), [(.52, 0), (.52, .4), (.36, .4), (.36, .08)], slab(), sides=30, caps=False)
    b.cyl((0, 0, .1), .36, .02, water())
    for i in range(16):
        a = TAU * i / 16
        b.box((.44 * math.cos(a), .44 * math.sin(a), .38), (.17, .165, .07), stone(), a)
    for s in (-1, 1):
        b.beam((s * .5, 0, 0), (s * .5, 0, 1.), .04, wood())
    b.beam((-.55, 0, .85), (.55, 0, .85), .05, wood())
    b.lathe((.12, -.02, .42), [(.09, 0), (.115, .15), (.1, .15), (.09, .1), (0, .1)], wood(), sides=16)
    b.beam((.12, 0, .55), (.12, 0, .85), .012, pale(), 6)


@stamp('fountain', 'Fountain', 'Dungeon', 'top', 2.6, 1, 'water plaza city garden top')
def fountain(b):
    b.lathe((0, 0, 0), [(1., 0), (1., .22), (.95, .26), (.85, .26), (.85, .1)], slab(), sides=8, smooth=False)
    b.cyl((0, 0, .14), .86, .02, water(), sides=8)
    b.lathe((0, 0, .1), [(.16, 0), (.1, .3), (.42, .42), (.44, .48), (.38, .48), (.1, .42)], stone(), sides=36)
    b.cyl((0, 0, .45), .38, .02, water(), sides=36)
    b.lathe((0, 0, .45), [(.07, 0), (.05, .2), (.17, .28), (.17, .32), (0, .3)], stone(), sides=24)
    for i in range(8):
        a = TAU * i / 8
        for t in range(7):
            r = .17 + t * .035
            b.rock((r * math.cos(a), r * math.sin(a), .8 - .009 * t * t), (.035, .035, .03), mat('flat', '#d9f4fb', rough=.1), 1)
            q = .44 + t * .04
            b.rock((q * math.cos(a + .39), q * math.sin(a + .39), .5 - .009 * t * t), (.035, .035, .03), mat('flat', '#d9f4fb', rough=.1), 1)


@stamp('brazier', 'Brazier', 'Dungeon', 'top', .9, 1, 'fire torch light top')
def brazier(b):
    for i in range(3):
        a = TAU * i / 3 + .5
        b.beam((.36 * math.cos(a), .36 * math.sin(a), 0), (.16 * math.cos(a), .16 * math.sin(a), .5), .03, iron(), 7)
    b.lathe((0, 0, .4), [(.1, 0), (.3, .14), (.33, .2), (.29, .2), (.1, .1)], iron(), sides=26)
    b.cyl((0, 0, .5), .26, .05, mat('noise', '#ff6a1f', '#5a1a10', 9, glow=2.))
    blaze(b, 0, 0, .57, .27)


@stamp('cauldron', 'Cauldron', 'Dungeon', 'top', 1.1, 1, 'witch potion kitchen top')
def cauldron(b):
    b.cyl((0, 0, 0), .42, .02, mat('noise', '#3a2c28', '#1c1414'))
    for i in range(6):
        a = TAU * i / 6
        b.beam((.48 * math.cos(a), .48 * math.sin(a), .05), (.1 * math.cos(a), .1 * math.sin(a), .07), .045, dark(), 8)
        b.lathe((.36 * math.cos(a + .5), .36 * math.sin(a + .5), .05), [(.04, 0), (0, .16)], fire(), sides=7)
    b.lathe((0, 0, .14), [(.2, 0), (.35, .12), (.36, .28), (.3, .38), (.34, .42), (.29, .42), (.27, .3)], iron(), sides=30, caps=False)
    b.cyl((0, 0, .48), .29, .02, mat('noise', '#9be35a', '#4f9a34', 5, .3, .2))
    for _ in range(9):
        a, r = b.r.uniform(0, TAU), b.r.uniform(0, .22)
        b.rock((r * math.cos(a), r * math.sin(a), .49), (.07, .07, .05), mat('flat', '#cdf78f', rough=.15), 2, 0)
    b.beam((.1, .05, .5), (.4, .32, .75), .02, pale(), 7)


@stamp('anvil', 'Anvil', 'Dungeon', 'top', 1, 1, 'smith forge blacksmith top')
def anvil(b):
    b.lathe((0, 0, 0), [(.3, 0), (.28, .3)], bark(), sides=18)
    b.cyl((0, 0, .3), .27, .01, pale())
    b.box((0, 0, .31), (.3, .18, .1), iron(), .3)
    b.box((0, 0, .41), (.5, .19, .13), iron(), .3)
    p = Build.place([(.25, 0, .48)], (0, 0, 0), .3)[0]
    b.lathe(p, [(.085, 0), (0, .26)], iron(), lean=((0, 1, 0), 1.57), turn=.3)
    b.beam((-.22, -.18, .57), (.1, .1, .57), .02, pale(), 7)
    b.box((.1, .1, .54), (.09, .2, .08), steel(), .85)


@stamp('stairs', 'Stairs', 'Dungeon', 'top', 2, 2, 'steps descend up down top')
def stairs(b):
    if b.seed % 2:
        for i in range(8):
            b.box((0, -.7 + i * .2, 0), (1., .2, .09 * (i + 1)), slab(), bevel=.015)
        for s in (-1, 1):
            b.box((s * .56, 0, 0), (.12, 1.62, .8), stone(), bevel=.02)
    else:
        for i in range(15):
            a = TAU * i / 16
            c = [(.12 * math.cos(a), .12 * math.sin(a)), (.8 * math.cos(a), .8 * math.sin(a)), (.8 * math.cos(a + .42), .8 * math.sin(a + .42)), (.12 * math.cos(a + .42), .12 * math.sin(a + .42))]
            h = .08 + i * .07
            b.mesh([(*q, 0) for q in c] + [(*q, h) for q in c], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], slab(), bevel=.012)
        b.cyl((0, 0, 0), .14, 1.2, stone())


@stamp('circle', 'Magic circle', 'Dungeon', 'top', 3, 3, 'ritual arcane summoning rune portal top', contour=.0, crease=9, ink=0)
def circle(b):
    m = mat('flat', ('#4fc3ee', '#e8483a', '#a865ee')[b.seed % 3], glow=.9)
    ring = lambda r, w: b.lathe((0, 0, 0), [(r, 0), (r, .012), (r - w, .012), (r - w, 0)], m, sides=90, smooth=False, caps=False)
    for r, w in ((1., .045), (.92, .02), (.72, .035), (.3, .03)):
        ob = ring(r, w)
    n = (5, 6, 7)[b.seed % 3]
    p = [np.array((.71 * math.cos(TAU * i / n + math.pi / 2), .71 * math.sin(TAU * i / n + math.pi / 2), .006)) for i in range(n)]
    for i in range(n):
        b.beam(p[i], p[(i + 2) % n], .017, m, 5)
        b.lathe(p[i], [(.09, 0), (.09, .01), (.065, .01), (.065, 0)], m, sides=30, smooth=False, caps=False)
    for i in range(24):
        a = TAU * i / 24
        d, e = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
        c = d * .83 + (0, 0, .006)
        pts = [c + d * b.r.choice((-.055, 0, .055)) + e * b.r.choice((-.035, 0, .035)) for _ in range(4)]
        for j in range(3):
            if np.linalg.norm(pts[j] - pts[j + 1]) > .01:
                b.beam(pts[j], pts[j + 1], .012, m, 5)


@stamp('trap', 'Spike pit', 'Dungeon', 'top', 1.4, 1, 'trap hole spikes top')
def trap(b):
    b.box((0, 0, 0), (1.05, 1.05, .01), mat('flat', '#120d0e'), bevel=0)
    for s in (-1, 1):
        b.box((0, s * .56, 0), (1.24, .12, .5), slab())
        b.box((s * .56, 0, 0), (.12, 1., .5), slab())
    for i in range(4):
        for j in range(4):
            b.lathe((-.36 + i * .24, -.36 + j * .24, 0), [(.05, 0), (0, .42)], steel(), sides=9, lean=((1, .4, 0), b.r.uniform(-.12, .12)))


@stamp('cage', 'Cage', 'Dungeon', 'top', 1.4, 1, 'prison jail cell top')
def cage(b):
    b.box((0, 0, 0), (1., 1., .06), planks())
    for z in (.06, .8):
        for s in (-1, 1):
            b.box((0, s * .48, z), (1.02, .06, .05), iron())
            b.box((s * .48, 0, z), (.06, 1.02, .05), iron())
    for i in range(6):
        x = -.4 + i * .16
        b.beam((x, -.48, .82), (x, .48, .82), .02, iron(), 7)
        for s in (-1, 1):
            b.beam((x, s * .48, .06), (x, s * .48, .8), .02, iron(), 7)
            b.beam((s * .48, x, .06), (s * .48, x, .8), .02, iron(), 7)
    skull(b, .1, .12, .06, 1.3, .6)
    b.beam((-.3, -.2, .1), (.05, -.12, .1), .02, bone(), 7)


@stamp('rack', 'Weapon rack', 'Dungeon', 'top', 1.6, 1, 'armory swords guard barracks top')
def rack(b):
    b.box((0, .12, 0), (1.3, .1, .1), dark())
    b.box((0, -.2, 0), (1.3, .08, .06), dark())
    for s in (-1, 1):
        b.box((s * .63, -.02, 0), (.07, .5, .12), wood())
    for i in range(3):
        x = -.45 + i * .26
        b.box((x, -.06, .13), (.05, .62, .015), steel(), 0, bevel=.006)
        b.box((x, .24, .125), (.17, .035, .03), gold())
        b.beam((x, .25, .14), (x, .38, .14), .02, dark(), 8)
    b.beam((.32, -.42, .14), (.32, .45, .14), .02, pale(), 8)
    v = [(.32, -.3, .15), (.5, -.42, .15), (.53, -.2, .15), (.32, -.18, .15)]
    b.mesh(v + [(x, y, .17) for x, y, _ in v], [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)], steel())
    b.lathe((.52, .16, .1), [(.17, 0), (.15, .03), (0, .06)], mat('noise', '#7a2f2a', '#541d1a'), sides=26)
    b.lathe((.52, .16, .14), [(.05, 0), (.03, .04), (0, .05)], gold(), sides=16)


@stamp('web', 'Cobweb', 'Dungeon', 'top', 1.6, 1, 'spider webbing cave top', contour=.0, crease=9, ink=0, soft=0)
def web(b):
    m = mat('flat', '#f2f2ee', glow=.25)
    n = 11
    a = [TAU * (i + b.r.uniform(-.2, .2)) / n for i in range(n)]
    r = [b.r.uniform(.75, 1.) for _ in range(n)]
    for i in range(n):
        b.beam((0, 0, .01), (r[i] * math.cos(a[i]), r[i] * math.sin(a[i]), .01), .0065, m, 5)
        k = (i + 1) % n
        for t in np.linspace(.14, .95, 8):
            p, q = np.array((r[i] * t * math.cos(a[i]), r[i] * t * math.sin(a[i]), .01)), np.array((r[k] * t * math.cos(a[k]), r[k] * t * math.sin(a[k]), .01))
            mid = (p + q) / 2 * .92
            b.beam(p, mid, .0045, m, 5)
            b.beam(mid, q, .0045, m, 5)
