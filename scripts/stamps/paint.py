"""Turns a render into a painted stamp: broken brush colour, ink lines, a dark contour."""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, uniform_filter, grey_dilation


def kuwahara(rgb, r):
    """Flattens small detail and keeps edges, as a loaded brush does."""
    lum = rgb.mean(2)
    k = 2 * r + 1
    best, out = np.full(lum.shape, np.inf), np.zeros_like(rgb)
    half = r + 1
    mean = [uniform_filter(rgb[..., c], half) for c in range(3)]
    m, m2 = uniform_filter(lum, half), uniform_filter(lum * lum, half)
    var = m2 - m * m
    s = half // 2
    for dy in (-s, s):
        for dx in (-s, s):
            v = np.roll(var, (dy, dx), (0, 1))
            pick = v < best
            best = np.where(pick, v, best)
            for c in range(3):
                out[..., c] = np.where(pick, np.roll(mean[c], (dy, dx), (0, 1)), out[..., c])
    return out


def paint(path, out, px, depth, span, soft=2, ink=.75, contour=1., crease=.3, sat=1.22, foot=0.):
    raw = np.asarray(Image.open(path + '.color.png').convert('RGBA'), np.float32) / 255
    lines = np.asarray(Image.open(path + '.lines.png').convert('RGBA'), np.float32) / 255
    a, body = raw[..., 3], lines[..., 3]
    rgb = raw[..., :3].copy()
    # Spread the colour past the edge, so that filters do not pull in black.
    w = gaussian_filter(body, 3) + 1e-4
    fill = np.stack([gaussian_filter(rgb[..., c] * body, 3) / w for c in range(3)], 2)
    rgb = np.where(body[..., None] > .6, rgb, fill)
    if soft:
        rgb = kuwahara(rgb, soft) * .8 + rgb * .2
    grey = rgb @ (.3, .59, .11)
    rgb = grey[..., None] + (rgb - grey[..., None]) * sat
    # Warm the lights and cool the darks.
    t = np.clip(grey, 0, 1)[..., None]
    rgb = rgb * (np.array((1.05, 1.0, .92)) * t + np.array((.93, .97, 1.1)) * (1 - t))
    rgb = np.clip(rgb, 0, 1) ** .92
    # Ink where the surface turns or steps back.
    z = lines[..., 2] * depth / span * px
    step = np.zeros_like(z)
    turn = np.zeros_like(z)
    for ax in (0, 1):
        dz = np.abs(np.roll(z, 1, ax) - 2 * z + np.roll(z, -1, ax))
        step = np.maximum(step, dz)
        for c in (0, 1):
            turn = np.maximum(turn, np.abs(np.roll(lines[..., c], 1, ax) - np.roll(lines[..., c], -1, ax)))
    inner = body > .95
    line = np.clip((step - 4) / 8, 0, 1) + np.clip((turn - crease) / .35, 0, 1) * .55
    line = gaussian_filter(np.clip(line, 0, 1) * inner, .8 * px / 512)
    edge = np.clip(gaussian_filter(1 - body, 1.5 * px / 512) * 2.2, 0, 1) * (body > .03)
    line = np.clip(line * ink + edge * contour * .85, 0, .92)[..., None]
    rgb = rgb * (1 - line) + np.array((.13, .085, .07)) * line
    # Outside the body only the cast shadow is left: one warm dark, lighter than the render.
    # It fades with the distance, so that no shadow is cut off by the frame.
    near = np.clip(gaussian_filter(body, px * .035) * 2.4, 0, 1)
    shade = np.clip(a - body, 0, 1) * .85 * near
    shade *= np.clip(np.minimum.reduce([np.arange(px), np.arange(px)[::-1]]) / (px * .04), 0, 1)[None, :]
    alpha = body + shade * (1 - body)
    rgb = np.where(body[..., None] > .02, rgb, np.array((.12, .08, .09)))
    mixw = np.clip(body, 0, 1)[..., None]
    rgb = rgb * mixw + np.array((.12, .08, .09)) * (1 - mixw)
    if foot:
        # Mountains and hills run out into the land beneath them.
        rows = np.where(body.max(1) > .5)[0]
        y = np.arange(px)[:, None]
        low = grey_dilation(np.where(body > .5, y, 0).max(0), 41)[None, :]
        low = gaussian_filter(np.repeat(low, px, 0).astype(np.float32), (0, 9))
        gen = np.random.default_rng(3)
        rough = gaussian_filter(gen.normal(size=(px, px)), 2) * 16 + gaussian_filter(gen.normal(size=(px, px)), 9) * 130
        fade = np.clip((low - y + rough) / (foot * px), 0, 1)
        alpha = alpha * fade
    img = Image.fromarray((np.clip(np.dstack([rgb, alpha]), 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')
    return img
