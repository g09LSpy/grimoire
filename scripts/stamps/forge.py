"""Meshes, materials and rendering for the painted map stamps. Everything is modelled here in code: no outside models or pictures."""
import math
import os
import random

import bpy
import numpy as np

TAU = math.tau


def rgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)


# ---- materials -------------------------------------------------------------
_made = {}


def mat(kind, a, b=None, scale=6., bump=.35, rough=.8, metal=0., glow=0.):
    """kind: noise, wood, brick, tile, plank, leaf, stone or flat. Two colours are mixed by the pattern."""
    b = b or a
    key = (kind, a, b, scale, bump, rough, metal, glow)
    if key in _made:
        return _made[key]
    m = bpy.data.materials.new('-'.join(map(str, key))[:60])
    m.use_nodes = True
    t = m.node_tree
    n = t.nodes
    out = n['Principled BSDF']
    out.inputs['Roughness'].default_value = rough
    out.inputs['Metallic'].default_value = metal
    if glow:
        out.inputs['Emission Color'].default_value = rgb(a)
        out.inputs['Emission Strength'].default_value = glow
    ramp = n.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = rgb(b)
    ramp.color_ramp.elements[1].color = rgb(a)
    ramp.color_ramp.elements[0].position = .3
    ramp.color_ramp.elements[1].position = .7
    co = n.new('ShaderNodeTexCoord')
    fac = None
    if kind in ('brick', 'tile', 'plank'):
        tex = n.new('ShaderNodeTexBrick')
        t.links.new(co.outputs['UV'], tex.inputs['Vector'])
        tex.inputs['Scale'].default_value = scale
        tex.inputs['Color1'].default_value = rgb(a)
        tex.inputs['Color2'].default_value = rgb(b)
        dark = [c * .22 for c in rgb(b)[:3]] + [1]
        tex.inputs['Mortar'].default_value = dark
        tex.inputs['Mortar Size'].default_value = {'brick': .035, 'tile': .045, 'plank': .02}[kind]
        tex.inputs['Brick Width'].default_value = {'brick': .62, 'tile': .34, 'plank': 2.4}[kind]
        tex.inputs['Row Height'].default_value = {'brick': .3, 'tile': .3, 'plank': .3}[kind]
        noise = n.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = scale * 1.6
        t.links.new(co.outputs['Object'], noise.inputs['Vector'])
        mix = n.new('ShaderNodeMixRGB')
        mix.blend_type = 'OVERLAY'
        mix.inputs[0].default_value = .55
        t.links.new(tex.outputs['Color'], mix.inputs[1])
        t.links.new(noise.outputs[0], mix.inputs[2])
        t.links.new(mix.outputs[0], out.inputs['Base Color'])
        inv = n.new('ShaderNodeMath')
        inv.operation = 'SUBTRACT'
        inv.inputs[0].default_value = 1
        t.links.new(tex.outputs['Fac'], inv.inputs[1])
        fac = inv.outputs[0]
    elif kind != 'flat':
        noise = n.new('ShaderNodeTexNoise')
        noise.inputs['Detail'].default_value = 6
        noise.inputs['Scale'].default_value = scale
        source = co.outputs['UV' if kind == 'wood' else 'Object']
        if kind == 'wood':
            stretch = n.new('ShaderNodeMapping')
            stretch.inputs['Scale'].default_value = (.12, 1.6, 1)
            t.links.new(source, stretch.inputs['Vector'])
            source = stretch.outputs[0]
        t.links.new(source, noise.inputs['Vector'])
        t.links.new(noise.outputs[0], ramp.inputs[0])
        color = ramp.outputs[0]
        if kind == 'leaf':
            # Each leaf has its own shade, stored in the mesh.
            shade = n.new('ShaderNodeVertexColor')
            shade.layer_name = 'shade'
            mix = n.new('ShaderNodeMixRGB')
            mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 1
            t.links.new(color, mix.inputs[1])
            t.links.new(shade.outputs[0], mix.inputs[2])
            color = mix.outputs[0]
        t.links.new(color, out.inputs['Base Color'])
        fac = noise.outputs[0]
    else:
        out.inputs['Base Color'].default_value = rgb(a)
    if fac is not None and bump and kind != 'leaf':
        rise = n.new('ShaderNodeBump')
        rise.inputs['Strength'].default_value = bump
        rise.inputs['Distance'].default_value = .04
        t.links.new(fac, rise.inputs['Height'])
        t.links.new(rise.outputs[0], out.inputs['Normal'])
    _made[key] = m
    return m


# ---- meshes ----------------------------------------------------------------
class Build:
    """One model in parts. Coordinates are map cells, z is up."""

    def __init__(self, seed):
        self.r = random.Random(seed)
        self.n = np.random.default_rng(seed)
        self.objects = []

    def mesh(self, verts, faces, material, smooth=False, bevel=0., shade=None, normals=None):
        me = bpy.data.meshes.new('part')
        me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces])
        me.update()
        uv = me.uv_layers.new(name='UVMap')
        for p in me.polygons:
            z = np.array(p.normal)
            t = np.cross((0, 0, 1), z)
            t = np.array((1., 0, 0)) if np.linalg.norm(t) < .05 else t / np.linalg.norm(t)
            b = np.cross(z, t)
            for li in p.loop_indices:
                v = np.array(me.vertices[me.loops[li].vertex_index].co)
                uv.data[li].uv = (v @ t, v @ b)
            p.use_smooth = smooth
        if shade is not None:
            at = me.color_attributes.new('shade', 'FLOAT_COLOR', 'POINT')
            at.data.foreach_set('color', np.column_stack([shade] * 3 + [np.ones(len(shade))]).ravel())
        if normals is not None:
            me.normals_split_custom_set_from_vertices(normals)
        me.materials.append(material)
        ob = bpy.data.objects.new('part', me)
        bpy.context.scene.collection.objects.link(ob)
        if bevel:
            mod = ob.modifiers.new('edge', 'BEVEL')
            mod.width = bevel
            mod.segments = 2
            mod.limit_method = 'ANGLE'
        self.objects.append(ob)
        return ob

    @staticmethod
    def place(v, at, turn=0., lean=None):
        v = np.array(v, float)
        if lean:
            ax, ang = lean
            v = v @ rotation(ax, ang).T
        if turn:
            v = v @ rotation((0, 0, 1), turn).T
        return v + np.array(at)

    def box(self, at, size, material, turn=0., bevel=.012, lean=None, taper=1.):
        """at is the centre of the foot."""
        x, y, z = np.array(size) / (2, 2, 1)
        v = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0)] + \
            [(-x * taper, -y * taper, z), (x * taper, -y * taper, z), (x * taper, y * taper, z), (-x * taper, y * taper, z)]
        f = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        return self.mesh(self.place(v, at, turn, lean), f, material, bevel=bevel)

    def lathe(self, at, profile, material, sides=24, smooth=True, turn=0., lean=None, bevel=0., wobble=0., caps=True):
        """profile: (radius, height) from the foot up."""
        v, f = [], []
        for radius, z in profile:
            for i in range(sides):
                a = TAU * i / sides
                k = 1 + wobble * self.r.uniform(-1, 1)
                v.append((radius * k * math.cos(a), radius * k * math.sin(a), z))
        for j in range(len(profile) - 1):
            for i in range(sides):
                k = (i + 1) % sides
                f.append((j * sides + i, j * sides + k, (j + 1) * sides + k, (j + 1) * sides + i))
        if caps:
            f.append(tuple(range(sides))[::-1])
            f.append(tuple(range((len(profile) - 1) * sides, len(profile) * sides)))
        ob = self.mesh(self.place(v, at, turn, lean), f, material, smooth=smooth, bevel=bevel)
        if smooth:
            ob.data.set_sharp_from_angle(angle=.7)
        return ob

    def cyl(self, at, r, h, material, r2=None, **kw):
        return self.lathe(at, [(r, 0), (r if r2 is None else r2, h)], material, **kw)

    def beam(self, a, b, r, material, sides=8, r2=None):
        """A round bar between two points."""
        a, b = np.array(a, float), np.array(b, float)
        d = b - a
        h = np.linalg.norm(d)
        d /= h
        ax = np.cross((0, 0, 1), d)
        ang = math.acos(np.clip(d[2], -1, 1))
        lean = (ax / np.linalg.norm(ax), ang) if np.linalg.norm(ax) > 1e-6 else None
        return self.lathe(a, [(r, 0), (r if r2 is None else r2, h)], material, sides=sides, lean=lean)

    def gable(self, at, size, wall, roof, turn=0., over=.06, rise=None, chimney=False, half=None):
        """A house: walls, gable ends and two thick roof planes. size is (long, wide, wall height)."""
        l, w, h = size
        x, y = l / 2, w / 2
        rise = w * .62 if rise is None else rise
        v = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h), (-x, 0, h + rise), (x, 0, h + rise)]
        f = [(0, 1, 5, 4), (1, 2, 6, 9, 5), (2, 3, 7, 6), (3, 0, 4, 8, 7)]
        self.mesh(self.place(v, at, turn), f, wall)
        thick = .05 * (w / .6) ** .5
        s = rise / y
        for side in (-1, 1):
            e = y + over
            lo, hi = h - over * s, h + rise
            q = [(-x - over, side * e, lo), (x + over, side * e, lo), (x + over, 0, hi), (-x - over, 0, hi)]
            q += [(a, b, c + thick) for a, b, c in q]
            faces = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
            if side < 0:
                faces = [g[::-1] for g in faces]
            self.mesh(self.place(q, at, turn), faces, roof, bevel=.006)
        self.beam(self.place([(-x - over, 0, h + rise + thick * .8)], at, turn)[0], self.place([(x + over, 0, h + rise + thick * .8)], at, turn)[0], thick * .55, roof)
        if half:
            t = .03 * (w / .6) ** .5
            for px in np.linspace(-x, x, max(3, int(l / .16))):
                for side in (-1, 1):
                    self.box(self.place([(px, side * y, 0)], at, turn)[0], (t, t, h), half, turn, bevel=0)
            for side in (-1, 1):
                for z in (.0, h * .5, h - t):
                    self.box(self.place([(0, side * y, z)], at, turn)[0], (l + t, t, t), half, turn, bevel=0)
                for py in (-y, 0, y):
                    self.box(self.place([(side * x, py, 0)], at, turn)[0], (t, t, h + (rise * .95 if py == 0 else 0)), half, turn, bevel=0)
                self.box(self.place([(side * x, 0, h - t)], at, turn)[0], (t, w, t), half, turn, bevel=0)
        if chimney:
            self.box(self.place([(x * .45, y * .4, h * .9)], at, turn)[0], (.1 * w / .6, .1 * w / .6, rise * 1.15), STONE(), turn)

    def rock(self, at, size, material, detail=3, rough=.28, flat=.0, cuts=5):
        """A boulder: a ball cut by planes, then roughened."""
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=1)
        ob = bpy.context.object
        co = np.array([v.co[:] for v in ob.data.vertices])
        faces = [tuple(p.vertices) for p in ob.data.polygons]
        bpy.data.objects.remove(ob)
        for _ in range(cuts + 4):
            d = self.n.normal(size=3)
            d /= np.linalg.norm(d)
            reach = self.r.uniform(.55, .85)
            over = np.maximum(co @ d - reach, 0)
            co -= np.outer(over, d) * .9
        co *= 1 + rough * .35 * wave(self.n, co * 1.7)[:, None]
        co *= np.array(size) / 2
        co[:, 2] = np.maximum(co[:, 2], -size[2] * .22 + flat) + size[2] * .2
        return self.mesh(self.place(co, at, self.r.uniform(0, TAU)), faces, material, smooth=False)

    def foliage(self, blobs, material, leaf=.05, density=260, droop=.0, flat=.5, core=None, tone=(.55, 1.15)):
        """Leaves over the surface of balls: (x, y, z, radius). Each leaf takes the light of its ball, so clumps read as one."""
        v, f, sh, nor = [], [], [], []
        top = max(z + r for _, _, z, r in blobs)
        low = min(z - r for _, _, z, r in blobs)
        for x, y, z, r in blobs:
            count = int(density * (r / .2) ** 2)
            d = self.n.normal(size=(count, 3))
            d /= np.linalg.norm(d, axis=1)[:, None]
            d[:, 2] = np.where(d[:, 2] < -.35, -d[:, 2], d[:, 2])
            reach = r * self.n.uniform(.82, 1.1, count)
            for k in range(count):
                c = np.array((x, y, z)) + d[k] * reach[k] * (1, 1, 1 - .15 * flat)
                a = np.cross(d[k], self.n.normal(size=3))
                a /= np.linalg.norm(a)
                b = np.cross(d[k], a) + np.array((0, 0, -droop))
                s = leaf * self.r.uniform(.7, 1.35)
                tip = d[k] * s * .5
                i = len(v)
                v += [c - a * s, c - b * s * .55 + tip, c + a * s, c + b * s * .55 + tip]
                f.append((i, i + 1, i + 2, i + 3))
                level = (c[2] - low) / (top - low + 1e-6)
                tint = (tone[0] + (tone[1] - tone[0]) * level) * self.r.uniform(.8, 1.18)
                sh += [tint] * 4
                nor += [tuple(d[k])] * 4
        self.mesh(v, f, material, smooth=True, shade=np.array(sh), normals=nor)
        inner = core or mat('flat', '#22301a')
        # Where a gap shows the inside of a crown, it is the shaded colour of its own leaves.
        for x, y, z, r in blobs:
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r * .84, location=(x, y, z))
            ob = bpy.context.object
            ob.data.materials.append(inner)
            self.objects.append(ob)


STONE = lambda: mat('brick', '#a39a8a', '#7d7569', 9, .5)


def rotation(axis, a):
    x, y, z = np.array(axis, float) / np.linalg.norm(axis)
    c, s = math.cos(a), math.sin(a)
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s],
                     [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s],
                     [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])


def wave(gen, p, octaves=4):
    """Cheap smooth noise in space: sums of turned sine waves."""
    out = np.zeros(len(p))
    amp, freq = 1., 1.
    for _ in range(octaves):
        for _ in range(4):
            k = gen.normal(size=3)
            out += amp * np.sin(p @ (k * freq * 2) + gen.uniform(0, TAU)) / 4
        amp *= .5
        freq *= 2.1
    return out


def grid_noise(gen, size, cells, octaves=6, ridged=False):
    """Smooth value noise on a square grid."""
    from scipy.ndimage import zoom
    total = np.zeros((size, size))
    amp, norm = 1., 0.
    for o in range(octaves):
        c = cells * 2 ** o
        if c > size / 2:
            break
        g = zoom(gen.uniform(-1, 1, (c + 3, c + 3)), size / c, order=3)
        g = g[int(size / c):, int(size / c):][:size, :size]
        if ridged:
            g = 1 - 2 * np.abs(g)
        total += g * amp
        norm += amp
        amp *= .5
    return total / norm


# ---- rendering ---------------------------------------------------------------
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _made.clear()
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = int(os.environ.get("SAMPLES", 40))
    s.render.threads_mode = 'FIXED'
    s.render.threads = int(os.environ.get('THREADS', os.cpu_count()))
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 4
    s.render.film_transparent = True
    s.view_settings.view_transform = 'Standard'
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('sky')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .7, 1, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .62
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 4.2
    sun.data.angle = .12
    sun.data.color = (1, .9, .74)
    s.collection.objects.link(sun)
    return s


def shoot(build, path, view, px, ground=True, margin=1.06):
    """Render the colour, then a second picture with the facing and depth for the ink lines."""
    from mathutils import Euler, Vector
    s = bpy.context.scene
    tilt = {'top': 0., 'land': math.radians(48)}[view]
    sun = bpy.data.objects['sun']
    sun.rotation_euler = Euler((math.radians(-38), math.radians(-34), 0)) if view == 'top' else Euler((math.radians(46), math.radians(-30), math.radians(-14)))
    bpy.context.view_layer.update()
    pts = np.concatenate([np.array([ob.matrix_world @ v.co for v in ob.data.vertices]) for ob in build.objects])
    rot = np.array(Euler((tilt, 0, 0)).to_matrix())
    cam = pts @ rot
    lo, hi = cam.min(0), cam.max(0)
    mid, span = (lo + hi) / 2, (hi - lo)[:2].max() * margin
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    c.data.type = 'ORTHO'
    c.data.ortho_scale = span
    c.rotation_euler = (tilt, 0, 0)
    c.location = Vector(rot @ np.array((mid[0], mid[1], hi[2] + 20)))
    c.data.clip_end = 200
    s.collection.objects.link(c)
    s.camera = c
    s.render.resolution_x = s.render.resolution_y = px
    floor = None
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, min(0, pts[:, 2].min()) if view == 'top' else 0))
        floor = bpy.context.object
        floor.is_shadow_catcher = True
    s.render.filepath = path + '.color.png'
    bpy.ops.render.render(write_still=True)
    if floor:
        bpy.data.objects.remove(floor)
    m = bpy.data.materials.new('facing')
    m.use_nodes = True
    t = m.node_tree
    n = t.nodes
    geo, cd, sep, com = (n.new('ShaderNode' + k) for k in ('NewGeometry', 'CameraData', 'SeparateXYZ', 'CombineXYZ'))
    t.links.new(geo.outputs['True Normal'], sep.inputs[0])
    for i in (0, 1):
        h = n.new('ShaderNodeMath')
        h.operation = 'MULTIPLY_ADD'
        h.inputs[1].default_value = h.inputs[2].default_value = .5
        t.links.new(sep.outputs[i], h.inputs[0])
        t.links.new(h.outputs[0], com.inputs[i])
    d = n.new('ShaderNodeMapRange')
    d.inputs[1].default_value, d.inputs[2].default_value = 20, 20 + float(hi[2] - lo[2]) + .01
    t.links.new(cd.outputs['View Z Depth'], d.inputs[0])
    t.links.new(d.outputs[0], com.inputs[2])
    em = n.new('ShaderNodeEmission')
    t.links.new(com.outputs[0], em.inputs[0])
    t.links.new(em.outputs[0], n['Material Output'].inputs[0])
    s.view_layers[0].material_override = m
    keep = s.cycles.samples
    s.cycles.samples = 6
    s.cycles.use_denoising = False
    s.view_settings.view_transform = 'Raw'
    s.render.filepath = path + '.lines.png'
    bpy.ops.render.render(write_still=True)
    s.view_layers[0].material_override = None
    s.cycles.samples = keep
    s.cycles.use_denoising = True
    s.view_settings.view_transform = 'Standard'
    return span, float(hi[2] - lo[2])
