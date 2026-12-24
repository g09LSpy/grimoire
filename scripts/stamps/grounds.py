"""Paints the seamless ground textures into public/art/grounds.

    python scripts/stamps/grounds.py [name ...] [--out folder]

Every step wraps round at the edges, so the pictures repeat without a seam. The same code always gives the same pictures."""
import os
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, uniform_filter
from scipy.spatial import cKDTree

N = 512
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'art', 'grounds')
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def ramp(t, *stops):
    """Colours along 0..1."""
    t = np.clip(t, 0, 1) * (len(stops) - 1)
    c = np.array([rgb(s) for s in stops])
    i = np.minimum(t.astype(int), len(stops) - 2)
    f = (t - i)[..., None]
    return c[i] * (1 - f) + c[i + 1] * f


def lay(under, over, amount):
    return under + (over - under) * np.clip(amount, 0, 1)[..., None]


class Ground:
    def __init__(self, seed):
        self.r = np.random.default_rng(seed)

    def noise(self, cells, octaves=5, fall=.5, stretch=(1, 1)):
        """Smooth noise between 0 and 1. cells is how many bumps fit across the picture."""
        total, amp, out = 0, 1., np.zeros((N, N), np.float32)
        for o in range(octaves):
            h, w = max(1, int(cells * stretch[0] * 2 ** o)), max(1, int(cells * stretch[1] * 2 ** o))
            if max(h, w) > N:
                break
            grid = self.r.random((h, w)).astype(np.float32)
            out += amp * map_coordinates(grid, [Y * h / N, X * w / N], order=3, mode='grid-wrap')
            total += amp
            amp *= fall
        out /= total
        lo, hi = np.percentile(out, (1, 99))
        return np.clip((out - lo) / (hi - lo), 0, 1)

    def warp(self, a, cells, amount):
        dx, dy = self.noise(cells, 3) - .5, self.noise(cells, 3) - .5
        return map_coordinates(a, [Y + dy * amount, X + dx * amount], order=1, mode='grid-wrap')

    def spread(self, count, relax=6):
        """Points with roughly even room between them."""
        p = self.r.random((count, 2)) * N
        for _ in range(relax):
            s = self.r.random((count * 24, 2)) * N
            _, near = cKDTree(p, boxsize=N).query(s)
            d = (s - p[near] + N / 2) % N - N / 2
            n = np.maximum(np.bincount(near, minlength=count), 1)[:, None]
            p = (p + np.stack([np.bincount(near, d[:, k], count) for k in (0, 1)], 1) / n) % N
        return p

    def cells(self, points, wobble=0., cellsize=6):
        """For each pixel: distance to the nearest edge between cells, and which cell it is in."""
        q = np.stack([Y, X], -1)
        if wobble:
            q = q + np.stack([self.noise(cellsize * 2, 3) - .5, self.noise(cellsize * 2, 3) - .5], -1) * wobble
        d, i = cKDTree(points, boxsize=N).query(q.reshape(-1, 2) % N, k=2)
        a, b = points[i[:, 0]], points[i[:, 1]]
        gap = np.linalg.norm((a - b + N / 2) % N - N / 2, axis=1)
        edge = (d[:, 1] ** 2 - d[:, 0] ** 2) / (2 * np.maximum(gap, 1e-3))
        return edge.reshape(N, N).astype(np.float32), i[:, 0].reshape(N, N)

    def blades(self, img, count, length, width, colours, lean=.5, curve=.3):
        """Grass and leaves, one stroke each, drawn back to front."""
        for y in np.sort(self.r.random(count)) * N:
            x, a = self.r.random() * N, self.r.normal(0, lean) - np.pi / 2
            n = length * self.r.uniform(.6, 1.25)
            c = rgb(colours[self.r.integers(len(colours))]) * self.r.uniform(.82, 1.14)
            steps = max(6, int(n * 1.4))
            for t in np.linspace(0, 1, steps):
                bend = a + curve * t * np.sign(np.cos(a) + 1e-6)
                px, py = x + np.cos(bend) * n * t, y + np.sin(bend) * n * t
                w = width * (1 - t) ** .7 + .35
                k = int(np.ceil(w))
                shade = c * (.62 + .55 * t)
                for oy in range(-k, k + 1):
                    for ox in range(-k, k + 1):
                        cover = np.clip(w - np.hypot(ox + int(px) - px, oy + int(py) - py) + .5, 0, 1)
                        if cover > 0:
                            j = (int(py) + oy) % N, (int(px) + ox) % N
                            img[j] += (shade - img[j]) * cover
        return img

    def stamp(self, img, height, count, size, colours, kind='leaf', lift=.6):
        """Small flat things lying about: leaves, petals, pebbles. They also raise the ground they lie on."""
        for _ in range(count):
            y, x, a = self.r.random() * N, self.r.random() * N, self.r.random() * np.pi * 2
            s = size * self.r.uniform(.6, 1.3)
            k = int(np.ceil(s * 1.2))
            oy, ox = np.mgrid[-k:k + 1, -k:k + 1]
            u, v = ox * np.cos(a) + oy * np.sin(a), -ox * np.sin(a) + oy * np.cos(a)
            if kind == 'leaf':
                inside = 1 - (np.abs(u) / s) ** 2 - np.abs(v) / (s * .46)
            else:
                inside = 1 - (u / s) ** 2 - (v / (s * self.r.uniform(.6, .95))) ** 2
            cover = np.clip(inside * s * .55, 0, 1)
            c = rgb(colours[self.r.integers(len(colours))]) * self.r.uniform(.84, 1.12)
            tone = 1 + (.1 if kind == 'leaf' else .0) * np.sign(v)
            if kind == 'leaf':
                tone = tone * (1 - .25 * (np.abs(v) < .7))
            j = np.ix_((int(y) + np.arange(-k, k + 1)) % N, (int(x) + np.arange(-k, k + 1)) % N)
            shadow = np.ix_((int(y) + 2 + np.arange(-k, k + 1)) % N, (int(x) + 2 + np.arange(-k, k + 1)) % N)
            img[shadow] *= (1 - .3 * cover)[..., None]
            img[j] += (c * tone[..., None] - img[j]) * cover[..., None]
            dome = np.sqrt(np.clip(inside, 0, 1)) * s * lift
            height[j] = np.maximum(height[j], height[j] * (1 - cover) + dome * cover)
        return img, height


def light(colour, height, strength=1., ambient=.55, wide=9):
    """Sunlight from the upper left over a height map, with darker hollows."""
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / 2
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / 2
    n = np.stack([-dx * strength, -dy * strength, np.ones_like(dx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    sun = np.array((-.5, -.55, .67))
    lit = np.clip(n @ (sun / np.linalg.norm(sun)), 0, 1)
    hollow = np.clip((gaussian_filter(height, wide, mode='wrap') - height) * .05 * strength, -.12, .4)
    k = ambient + (1 - ambient) * lit / .67 - hollow
    warm = np.stack([k ** .94, k, k ** 1.1], -1)
    return colour * warm


def painterly(img, radius=2):
    """Each pixel takes the calmest of the four squares around it, which leaves edges and flat dabs of colour."""
    size = radius + 1
    grey = img.mean(-1)
    mean = np.stack([uniform_filter(img[..., c], size, mode='wrap') for c in range(3)], -1)
    var = uniform_filter(grey ** 2, size, mode='wrap') - uniform_filter(grey, size, mode='wrap') ** 2
    s = (radius + 1) // 2
    moves = [(a, b) for a in (-s, s) for b in (-s, s)]
    vs = np.stack([np.roll(var, m, (0, 1)) for m in moves])
    ms = np.stack([np.roll(mean, m, (0, 1)) for m in moves])
    w = 1 / (vs + 4e-5) ** 2
    return (ms * w[..., None]).sum(0) / w.sum(0)[..., None]


# ---- the grounds -----------------------------------------------------------
def grass(g, flowers=False):
    base = ramp(g.noise(4), '#55702f', '#6d8a3b', '#839c47')
    img = light(base, g.noise(24) * 6, .8)
    img = g.blades(img, 5200, 19, 1.5, ('#6f8f3b', '#87a548', '#5b7a31', '#9ab257', '#4c6a2c'))
    if flowers:
        h = np.zeros((N, N), np.float32)
        for y, x in g.r.random((90, 2)) * N:
            c = ('#f4ead0', '#e9c34a', '#c86a86', '#8f8fd0')[g.r.integers(4)]
            for a in range(5):
                q = a * 2 * np.pi / 5 + x
                dy, dx = (Y - y - np.sin(q) * 3.2 + N / 2) % N - N / 2, (X - x - np.cos(q) * 3.2 + N / 2) % N - N / 2
                img = lay(img, rgb(c), 2.8 - np.hypot(dy, dx))
            dy, dx = (Y - y + N / 2) % N - N / 2, (X - x + N / 2) % N - N / 2
            img = lay(img, rgb('#d99a2b'), 2.2 - np.hypot(dy, dx))
    return img


def forest(g):
    h = g.noise(10) * 10
    img = ramp(g.noise(6), '#4a3a26', '#5d4a2f', '#6b5a38')
    img = lay(img, rgb('#5b6a34'), (g.noise(5) - .55) * 3)
    img, h = g.stamp(img, h, 900, 10, ('#7a5a30', '#8c6a35', '#6a4a2a', '#94753c', '#5f5b2c', '#7d3f22'), lift=.18)
    img, h = g.stamp(img, h, 220, 8, ('#a2683a', '#b0813f', '#6f7a38'), lift=.2)
    return light(img, h, .7)


def dirt(g, wet=False):
    h = g.noise(5, 6) * 26 + g.noise(40, 3) * 4
    img = ramp(g.noise(5, 6), *(('#4c3826', '#5f4831', '#735a3f') if wet else ('#7c5c3b', '#927049', '#a98658')))
    if not wet:
        img, h = g.stamp(img, h, 260, 4, ('#a89272', '#8a7355', '#b9a684'), 'stone', 1.)
    img = light(img, h, .75 if wet else .55)
    if wet:
        pool = np.clip((.36 - gaussian_filter(h, 3, mode='wrap') / 30) * 9, 0, 1)
        img = lay(img, ramp(g.noise(6), '#3f3529', '#5c5243', '#746a58'), pool * .7)
    return img


def sand(g):
    d = g.noise(3, 3)
    waves = np.sin((Y * 14 / N + (d - .5) * 2.6) * 2 * np.pi) * .5 + .5
    h = waves ** .7 * 6 + g.noise(60, 2) * 1.6 + d * 10
    return light(ramp(waves * .4 + g.noise(4) * .6, '#cfae72', '#dcc087', '#ead39f'), h, .75, .6)


def gravel(g):
    p = g.spread(900, 4)
    e, i = g.cells(p, 7, 20)
    tone = g.r.random(len(p))[i]
    h = np.clip(e, 0, 7) ** .6 * 5
    img = ramp(tone, '#7c7468', '#978d7d', '#aaa18f', '#8b8378')
    return light(lay(rgb('#4f473c') * np.ones((N, N, 3)), img, (e - .8) * .8), h, .55)


def snow(g):
    h = g.warp(g.noise(3, 4, .42), 4, 40) * 46 + g.noise(70, 2) * 1.2
    img = light(np.ones((N, N, 3)) * rgb('#e8eef3'), h, .5, .74)
    img = lay(img, rgb('#aebfd4'), (.42 - gaussian_filter(h, 4, mode='wrap') / 46) * .9)
    return lay(img, rgb('#ffffff'), (g.r.random((N, N)) > .9975) * .9)


def ice(g):
    img = ramp(g.noise(3, 5), '#7fb2c8', '#a5cddc', '#c8e3ea')
    e, _ = g.cells(g.spread(16), 40, 4)
    f, _ = g.cells(g.spread(60), 26, 8)
    img = lay(img, rgb('#eef9fb'), (1.6 - e) * .75)
    img = lay(img, rgb('#5f97b2'), (2.6 - np.abs(e - 3)) * .16)
    img = lay(img, rgb('#e2f3f7'), (1.0 - f) * .4)
    return light(img, g.noise(4) * 14, .3, .75)


def water(g, deep=False):
    a, _ = g.cells(g.spread(70), 34, 5)
    b, _ = g.cells(g.spread(120), 26, 8)
    low, mid, high = ('#1b4258', '#285a72', '#37738a') if deep else ('#2c6c82', '#3d8797', '#5ba6ad')
    img = ramp(g.noise(3, 4), low, mid, high)
    net = np.exp(-a / 2.6) * .8 + np.exp(-b / 2.) * .35
    net = gaussian_filter(net, 1.1, mode='wrap') * (.35 + .8 * g.noise(5, 2))
    return lay(img, rgb('#8fc0c8' if deep else '#c8ebe4'), net * (.4 if deep else .72))


def heath(g):
    """Old, dry grass seen from high up: soft olive patches and a little rust."""
    img = ramp(g.warp(g.noise(4, 5, .62), 5, 40), '#5f5f26', '#77742f', '#8b8639', '#9d9546')
    img = lay(img, rgb('#5a662c'), np.clip(g.noise(6, 4) * 2 - 1.2, 0, 1) * .55)
    img = lay(img, rgb('#8a5c30'), np.clip(g.noise(9, 4) * 4 - 3.1, 0, 1) * .3)
    return img * (.9 + .2 * g.noise(70, 3, .8))[..., None]


def sea(g):
    """Calm, cloudy water without bright lines."""
    img = ramp(g.warp(g.noise(3, 5, .6), 4, 60), '#3f5f69', '#4d6e78', '#587a83', '#64868d')
    return img * (.95 + .1 * g.noise(40, 3, .7, (1, .4)))[..., None]


def swamp(g):
    img = water(g, True) * rgb('#a8a05a') * 1.45
    lily = g.warp(g.noise(7, 4), 8, 30)
    img = lay(img, light(ramp(g.noise(30, 3), '#4c5c26', '#66752f', '#7f8c40'), g.noise(34, 3) * 9, .8), (lily - .5) * 9)
    return g.blades(img, 420, 24, 1.2, ('#7d8a3c', '#5c6b2c', '#98984d'), .3)


def rock(g, dark=False):
    e, i = g.cells(g.spread(34), 60, 5)
    face = g.r.uniform(0, 5, 34)[i] + g.noise(6, 6) * 22
    h = face + np.clip(e, 0, 10) * .9 + g.noise(50, 2) * 2.4
    cols = ('#4a433c', '#5c544b', '#6f665b') if dark else ('#6d665b', '#857d70', '#9d9484')
    img = light(ramp(g.noise(5, 6), *cols), h, .6)
    return lay(img, rgb('#231d19' if dark else '#3c362e'), (1.7 - e) * .5)


def cave(g):
    return rock(g, True)


def cobble(g):
    p = g.spread(230, 14)
    e, i = g.cells(p, 5, 16)
    k = g.r.random(len(p))
    h = np.clip(e / 15, 0, 1) ** .45 * 16 + g.noise(60, 3) * 2
    img = lay(rgb('#4a4336') * np.ones((N, N, 3)), ramp(k[i], '#7e7a72', '#969188', '#a8a194', '#878a8c') * (.93 + .14 * g.noise(30, 3))[..., None], (e - 1.6) * .9)
    img = lay(img, rgb('#5f6e36'), np.clip(3 - e, 0, 1.2) * (g.noise(9) - .4) * 1.1)
    return light(img, h, .5)


def slabs(g, rows, cols_, tones, mortar, gap=2.4, round_=5, offset=.5, jitter=.16, strength=.42, grain=None):
    """Courses of stone, brick or board, laid so that they wrap round."""
    rh = N / rows
    r = (Y // rh).astype(int) % rows
    shift = ((np.arange(rows) * offset) % 1 + g.r.uniform(-jitter, jitter, rows))[r]
    cw = N / cols_
    along = (X / cw + shift) % cols_
    c = along.astype(int) % cols_
    # The joints wander a little, each by its own amount.
    joint = g.r.uniform(-jitter, jitter, (rows, cols_ + 1))
    joint[:, -1] = joint[:, 0]
    left, right = joint[r, c], 1 + joint[r, c + 1]
    f = along - c
    before, after = f < left, f >= right
    c = np.where(before, (c - 1) % cols_, np.where(after, (c + 1) % cols_, c))
    edge_x = np.minimum(np.abs(f - left), np.abs(right - f)) * cw
    edge_y = np.minimum(Y % rh, rh - Y % rh)
    e = np.minimum(edge_x, edge_y) + (g.noise(40, 2) - .5) * 1.8
    e -= np.clip(round_ - edge_x, 0, None) * np.clip(round_ - edge_y, 0, None) / round_ * .5
    k = g.r.random((rows, cols_))[r, c]
    img = ramp(k, *tones) * (.92 + .16 * g.noise(9, 5))[..., None]
    h = np.clip(e / 7, 0, 1) ** .5 * 9 + g.noise(22, 4) * 3 + k * 3
    if grain is not None:
        img, h = grain(img, h, r, c)
    img = lay(rgb(mortar) * np.ones((N, N, 3)), img, (e - gap) * .8)
    return light(img, h, strength)


def flagstone(g):
    return slabs(g, 6, 5, ('#8d8473', '#a2988a', '#b1a793', '#958f86'), '#463f34', 2.6, 9)


def brick(g):
    return slabs(g, 16, 8, ('#8a4631', '#a0573c', '#b06a4a', '#7d3c2c'), '#6a5a4c', 1.7, 3, jitter=.06)


def planks(g):
    fibre = g.noise(3, 6, .62, (34, 1))
    ring = np.sin((g.noise(3, 2, .5, (4, 1)) * 26 + Y * 16 * 2 * np.pi / N)) * .5 + .5

    def grain(img, h, r, c):
        img = img * (.74 + .26 * fibre + .14 * ring)[..., None]
        return img, h + fibre * 5
    return slabs(g, 10, 2, ('#7d5230', '#95663c', '#a87646', '#8a5c36'), '#2c1c12', 1.3, 2, .37, .2, .4, grain)


def marble(g):
    vein = np.abs(g.warp(g.noise(3, 5), 4, 90) - .5) * 2

    def grain(img, h, r, c):
        dark = (r + c) % 2 == 1
        img = np.where(dark[..., None], img * rgb('#8d959b') * 1.05, img)
        img = lay(img, rgb('#8c8175'), (.12 - vein) * 5)
        return img, h * .25
    return slabs(g, 4, 4, ('#dcd5c8', '#e6dfd2', '#d2cabb'), '#6d6558', 1.2, 1, 0, 0, .4, grain)


def lava(g):
    e, i = g.cells(g.spread(46), 46, 6)
    crust = light(ramp(g.noise(8, 5), '#2a1c1a', '#40302b', '#574540'), np.clip(e, 0, 14) * 1.2 + g.noise(24, 4) * 9, .7)
    heat = np.clip(1.15 - e / (6 + 7 * g.noise(4, 2)), 0, 1)
    img = lay(crust, ramp(heat, '#8f1d08', '#e2480f', '#ff9a24', '#ffe07a'), heat * 2.2)
    return lay(img, rgb('#c23a10'), np.exp(-e / 9) * .35)


GROUNDS = dict(
    grass=grass, meadow=lambda g: grass(g, True), forest=forest, dirt=dirt, mud=lambda g: dirt(g, True), sand=sand,
    gravel=gravel, snow=snow, ice=ice, water=water, deep=lambda g: water(g, True), sea=sea, heath=heath, swamp=swamp, rock=rock, cave=cave,
    cobble=cobble, flagstone=flagstone, brick=brick, planks=planks, marble=marble, lava=lava)


def main():
    args = sys.argv[1:]
    out = OUT
    if '--out' in args:
        i = args.index('--out')
        out = args[i + 1]
        del args[i:i + 2]
    os.makedirs(out, exist_ok=True)
    for name in args or GROUNDS:
        img = GROUNDS[name](Ground(sum(map(ord, name)) * 7919))
        img = np.clip(painterly(img.astype(np.float32)), 0, 1)
        Image.fromarray((img * 255 + .5).astype(np.uint8)).save(os.path.join(out, name + '.webp'), quality=80, method=6)
        print('made', name, flush=True)


if __name__ == '__main__':
    main()
