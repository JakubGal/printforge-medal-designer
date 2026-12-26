# Tools to build furnished rooms by code: a short way to write materials, shapes from numbers, cloth, and pictures.
# Lengths are metres. The wall that pictures hang on is the plane y = 0, the room lies in front of it (y < 0), z goes up.
import bpy, bmesh, math, random, os, sys, tempfile, time
import numpy as np
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('ROOMS_OUT') or os.path.join(tempfile.gettempdir(), 'trailtile-rooms')      # the raw pictures, some hundred MB for every room
os.makedirs(OUT, exist_ok=True)
rad = math.radians

def srgb(h):
    """'#c9a77c' -> linear r, g, b, 1"""
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1.0,)

# ---------------------------------------------------------------- materials, written like sums
class Val:
    """A number, a vector or a colour inside a material."""
    def __init__(s, g, sock): s.g = g; s.s = sock
    def _m(s, op, *a): return s.g.math(op, *a)
    def __add__(a, b): return a._m('ADD', a, b)
    __radd__ = __add__
    def __sub__(a, b): return a._m('SUBTRACT', a, b)
    def __rsub__(a, b): return a._m('SUBTRACT', b, a)
    def __mul__(a, b): return a._m('MULTIPLY', a, b)
    __rmul__ = __mul__
    def __truediv__(a, b): return a._m('DIVIDE', a, b)
    def __rtruediv__(a, b): return a._m('DIVIDE', b, a)
    def __pow__(a, b): return a._m('POWER', a, b)
    def __neg__(a): return a._m('MULTIPLY', a, -1.0)
    @property
    def x(s): return s.g.part(s, 0)
    @property
    def y(s): return s.g.part(s, 1)
    @property
    def z(s): return s.g.part(s, 2)

class Graph:
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear(); s.out = s.t.nodes.new('ShaderNodeOutputMaterial'); s.parts = {}
    def put(s, sock, v):
        if isinstance(v, Val): s.t.links.new(v.s, sock); return
        if hasattr(sock, 'default_value'):
            d = sock.default_value
            if hasattr(d, '__len__'):
                if isinstance(v, (int, float)): v = [v] * len(d)
                v = list(v); v = v[:len(d)] + [1.0] * (len(d) - len(v)) if len(d) == 4 else v[:len(d)]
            sock.default_value = v
    def node(s, kind, out=0, props=None, **inp):
        n = s.t.nodes.new('ShaderNode' + kind)
        for k, v in (props or {}).items(): setattr(n, k, v)
        for k, v in inp.items():
            if v is None: continue
            name = k.replace('_', ' ')
            hit = [i for i in n.inputs if i.name.lower() == name.lower() and i.enabled] or [i for i in n.inputs if i.name.lower() == name.lower()]
            if not hit: raise KeyError(f'{kind} has no input {name}: {[i.name for i in n.inputs]}')
            s.put(hit[0], v)
        n_out = n.outputs[out] if isinstance(out, (int, str)) else n.outputs[0]
        r = Val(s, n_out); r.n = n; return r
    def math(s, op, *a, clamp=False):
        n = s.t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for i, v in enumerate(a): s.put(n.inputs[i], v)
        return Val(s, n.outputs[0])
    def vmath(s, op, *a):
        n = s.t.nodes.new('ShaderNodeVectorMath'); n.operation = op; j = 0
        for v in a:
            s.put(n.inputs['Scale'] if op == 'SCALE' and j == 1 else n.inputs[j], v); j += 1
        return Val(s, n.outputs['Value'] if op in ('LENGTH', 'DOT_PRODUCT', 'DISTANCE') else n.outputs[0])
    def part(s, v, i):
        k = (v.s.as_pointer(), 'p')
        if k not in s.parts: n = s.t.nodes.new('ShaderNodeSeparateXYZ'); s.t.links.new(v.s, n.inputs[0]); s.parts[k] = n
        return Val(s, s.parts[k].outputs[i])
    def xyz(s, x=0.0, y=0.0, z=0.0):
        n = s.t.nodes.new('ShaderNodeCombineXYZ')
        for i, v in enumerate((x, y, z)): s.put(n.inputs[i], v)
        return Val(s, n.outputs[0])
    def mul(s, v, x, y, z): return s.vmath('MULTIPLY', v, (x, y, z))
    def noise(s, v, scale=1.0, detail=2.0, rough=0.5, lac=2.0, dist=0.0, out='Fac', kind='FBM', w=None):
        return s.node('TexNoise', out if out != 'Fac' else 0, {'noise_dimensions': '3D' if w is None else '4D', 'noise_type': kind}, Vector=v, Scale=scale, Detail=detail, Roughness=rough, Lacunarity=lac, Distortion=dist, W=w)
    def voronoi(s, v, scale=1.0, feature='F1', out=0, rand=1.0, metric='EUCLIDEAN'): return s.node('TexVoronoi', out, {'feature': feature, 'distance': metric}, Vector=v, Scale=scale, Randomness=rand)
    def white(s, v): return s.node('TexWhiteNoise', 0, {'noise_dimensions': '3D'}, Vector=v)
    def ramp(s, f, stops, mode='LINEAR'):
        n = s.t.nodes.new('ShaderNodeValToRGB'); s.put(n.inputs[0], f); e = n.color_ramp.elements; n.color_ramp.interpolation = mode
        while len(e) < len(stops): e.new(0.5)
        for el, (p, c) in zip(e, sorted(stops, key=lambda q: q[0])): el.position = p; el.color = c if isinstance(c, tuple) else srgb(c) if isinstance(c, str) else (c, c, c, 1)
        return Val(s, n.outputs[0])
    def mix(s, f, a, b, mode='MIX'):
        n = s.t.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode; n.clamp_factor = True
        s.put(n.inputs[0], f); s.put(n.inputs[6], srgb(a) if isinstance(a, str) else a); s.put(n.inputs[7], srgb(b) if isinstance(b, str) else b); return Val(s, n.outputs[2])
    def lerp(s, f, a, b): return s.math('ADD', a, s.math('MULTIPLY', f, s.math('SUBTRACT', b, a)))
    def smooth(s, v, a, b): return s.node('MapRange', 0, {'interpolation_type': 'SMOOTHSTEP'}, Value=v, From_Min=a, From_Max=b)
    def range(s, v, a, b, c=0.0, d=1.0): return s.node('MapRange', 0, {}, Value=v, From_Min=a, From_Max=b, To_Min=c, To_Max=d)
    def fract(s, v): return s.math('FRACT', v)
    def sin(s, v): return s.math('SINE', v)
    def abs(s, v): return s.math('ABSOLUTE', v)
    def min(s, a, b): return s.math('MINIMUM', a, b)
    def max(s, a, b): return s.math('MAXIMUM', a, b)
    def attr(s, name, out='Fac'): return s.node('Attribute', out, {'attribute_name': name})
    def vec(s, name): return s.node('Attribute', 'Vector', {'attribute_name': name})
    def col(s, name): return s.node('Attribute', 'Color', {'attribute_name': name})
    def obj(s): return s.node('TexCoord', 'Object')
    def uv(s): return s.node('TexCoord', 'UV')
    def world(s): return s.node('NewGeometry', 'Position')
    def back(s): return s.node('NewGeometry', 'Backfacing')
    def rand(s): return s.node('ObjectInfo', 'Random')
    def facing(s, blend=0.5): return s.node('LayerWeight', 'Facing', Blend=blend)
    def bump(s, h, strength=1.0, dist=0.001, normal=None): return s.node('Bump', 0, None, Height=h, Strength=strength, Distance=dist, Normal=normal)
    def pbr(s, color, rough=0.5, spec=0.5, **more): return s.node('BsdfPrincipled', 0, None, Base_Color=srgb(color) if isinstance(color, str) else color, Roughness=rough, Specular_IOR_Level=spec, **more)
    def blend(s, f, a, b):
        n = s.t.nodes.new('ShaderNodeMixShader'); s.put(n.inputs[0], f); s.t.links.new(a.s, n.inputs[1]); s.t.links.new(b.s, n.inputs[2]); return Val(s, n.outputs[0])
    def add(s, a, b): n = s.t.nodes.new('ShaderNodeAddShader'); s.t.links.new(a.s, n.inputs[0]); s.t.links.new(b.s, n.inputs[1]); return Val(s, n.outputs[0])
    def end(s, surface, displacement=None):
        s.t.links.new(surface.s, s.out.inputs['Surface'])
        if displacement is not None: s.t.links.new(displacement.s, s.out.inputs['Displacement'])
        return s.m

MATS = {}
def mat(f):
    """Makes a material once and gives it out again."""
    def g(*a, **k):
        key = f.__name__ + repr(a) + repr(sorted(k.items()))
        if key not in MATS or MATS[key].name not in bpy.data.materials: MATS[key] = f(*a, **k)
        return MATS[key]
    g.__name__ = f.__name__; return g

# ---------------------------------------------------------------- shapes
def link(o, parent=None):
    bpy.context.scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o
def mesh(name, V, F, m=None, smooth=True, attrs=None, uv=None):
    """An object from corners and faces. attrs: {'name': one number or three for every corner}; uv: two numbers for every corner"""
    me = bpy.data.meshes.new(name); V = np.asarray(V, dtype=np.float32); me.from_pydata(V.tolist() if len(V) < 5 else V, [], F.tolist() if isinstance(F, np.ndarray) else F); me.validate(clean_customdata=False)
    for k, v in (attrs or {}).items():
        v = np.asarray(v, dtype=np.float32); three = v.ndim == 2; a = me.attributes.new(k, 'FLOAT_VECTOR' if three else 'FLOAT', 'POINT'); a.data.foreach_set('vector' if three else 'value', v.ravel())
    if uv is not None:
        l = me.uv_layers.new(name='UVMap'); idx = np.empty(len(me.loops), dtype=np.int32); me.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', np.asarray(uv, dtype=np.float32)[idx].ravel())
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), dtype=bool))
    me.update(); o = bpy.data.objects.new(name, me)
    if m: me.materials.append(m)
    return link(o)
def grid_faces(nu, nv, close_u=False, close_v=False, start=0):
    """Squares between nu x nv corners that are stored row by row (v runs fastest)."""
    iu = np.arange(nu if close_u else nu - 1); iv = np.arange(nv if close_v else nv - 1); a, b = np.meshgrid(iu, iv, indexing='ij'); c = (a + 1) % nu; d = (b + 1) % nv
    return (np.stack([a * nv + b, c * nv + b, c * nv + d, a * nv + d], -1).reshape(-1, 4) + start)
def place(o, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    o.matrix_world = Matrix.Translation(Vector(at)) @ Euler([rad(a) for a in rot]).to_matrix().to_4x4() @ Matrix.Diagonal((*([scale] * 3 if isinstance(scale, (int, float)) else scale), 1)); return o
def modify(o, kind, **k):
    m = o.modifiers.new(kind.lower(), kind)
    for a, v in k.items(): setattr(m, a, v)
    return m
def apply_all(o):
    """Turns an object with modifiers into plain corners and faces."""
    dg = bpy.context.evaluated_depsgraph_get(); ev = o.evaluated_get(dg); me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg); old = o.data; o.modifiers.clear(); o.data = me
    if old.users == 0: bpy.data.meshes.remove(old)
    return o
def box(name, size, m=None, at=(0, 0, 0), r=0.003, seg=3, rot=(0, 0, 0), attrs=None):
    """A box with rounded edges; `at` is the middle of its foot."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bmesh.ops.scale(bm, vec=size, verts=bm.verts); bmesh.ops.translate(bm, vec=(0, 0, size[2] / 2), verts=bm.verts)
    if r > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(r, min(size) * 0.49), segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), dtype=bool)); o = bpy.data.objects.new(name, me); link(o)
    if m: me.materials.append(m)
    if r > 0: modify(o, 'WEIGHTED_NORMAL', keep_sharp=False)
    return place(o, at, rot)
def lathe(name, profile, m=None, seg=96, at=(0, 0, 0), wobble=0.0, seed=0, close=True, smooth_n=0):
    """Turns a line of (radius, height) around the z axis. wobble: how uneven a hand made it, in parts of the radius."""
    P = np.array(profile, dtype=float)
    if smooth_n: P = curve(P, smooth_n)
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); R, Z = P[:, 0][:, None], P[:, 1][:, None]
    if wobble: rng = np.random.default_rng(seed); w = sum(rng.uniform(0.2, 1) / k * np.cos(k * a[None] + rng.uniform(0, 7) + Z * rng.uniform(-9, 9)) for k in (1, 2, 3, 5)); R = R * (1 + wobble * w); Z = Z + wobble * R * 0.25 * np.cos(a[None] * 2 + rng.uniform(0, 7))
    V = np.stack([R * np.cos(a)[None], R * np.sin(a)[None], np.broadcast_to(Z, (len(P), seg))], -1).reshape(-1, 3); F = grid_faces(len(P), seg, close_v=True)[:, ::-1].tolist()
    if close: F += [list(range(seg))] if P[0, 0] > 1e-6 else []; F += [list(range((len(P) - 1) * seg, len(P) * seg))[::-1]] if P[-1, 0] > 1e-6 else []
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))]); uv = np.stack([np.tile(a / 2 / np.pi, len(P)), np.repeat(run, seg)], -1)
    o = mesh(name, V, F, m, uv=uv); o.data.update(); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return place(o, at)
def curve(P, n):
    """A smooth line of n points through given ones (Catmull-Rom)."""
    P = np.asarray(P, dtype=float); Q = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]]); t = np.linspace(0, len(P) - 1 - 1e-9, n); i = t.astype(int); f = (t - i)[:, None]; a, b, c, d = Q[i], Q[i + 1], Q[i + 2], Q[i + 3]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
def frames(P):
    """For every point of a line in space two directions across it that do not twist."""
    P = np.asarray(P, dtype=float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-12; a = np.array([0, 0, 1.0]) if abs(T[0][2]) < 0.9 else np.array([1.0, 0, 0]); n = np.cross(T[0], a); n /= np.linalg.norm(n); N = [n]
    for i in range(1, len(P)): v = N[-1] - T[i] * np.dot(N[-1], T[i]); N.append(v / (np.linalg.norm(v) + 1e-12))
    N = np.array(N); return T, N, np.cross(T, N)
def tube_data(P, r, seg=8, caps=True, flat=1.0):
    P = np.asarray(P, dtype=float); r = np.broadcast_to(np.asarray(r, dtype=float), (len(P),)); _, N, B = frames(P); a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    V = (P[:, None] + (N[:, None] * np.cos(a)[None, :, None] + B[:, None] * np.sin(a)[None, :, None] * flat) * r[:, None, None]).reshape(-1, 3); F = grid_faces(len(P), seg, close_v=True).tolist()
    if caps: F += [list(range(seg))[::-1], list(range((len(P) - 1) * seg, len(P) * seg))]
    return V, F
def tube(name, P, r, m=None, seg=12, caps=True, flat=1.0): return mesh(name, *tube_data(P, r, seg, caps, flat), m)
class Heap:
    """Collects many small shapes into one object."""
    def __init__(s): s.V = []; s.F = []; s.A = {}; s.n = 0; s.uv = []
    def add(s, V, F, uv=None, **attrs):
        V = np.asarray(V, dtype=float); s.V.append(V); s.F += [[i + s.n for i in f] for f in (F.tolist() if isinstance(F, np.ndarray) else F)]; s.n += len(V)
        for k, v in attrs.items(): s.A.setdefault(k, []).append(np.broadcast_to(np.asarray(v, dtype=float), (len(V),) if np.ndim(v) < 2 and np.size(v) in (1, len(V)) else (len(V), 3)))
        s.uv.append(np.zeros((len(V), 2)) if uv is None else uv)
    def build(s, name, m=None, smooth=True): return mesh(name, np.concatenate(s.V), s.F, m, smooth, {k: np.concatenate(v) for k, v in s.A.items()}, np.concatenate(s.uv))
def join(name, objs):
    """One object out of several, with all their materials."""
    for o in objs:
        if o.modifiers: apply_all(o)
    bpy.context.view_layer.update(); bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name; bpy.ops.object.select_all(action='DESELECT'); return o
def group(name, objs, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    e = bpy.data.objects.new(name, None); link(e); bpy.context.view_layer.update()
    for o in objs:
        if o.parent is None: w = o.matrix_world.copy(); o.parent = e; o.matrix_world = w
    return place(e, at, rot, scale)
def family(o): return [o] + [c for q in o.children for c in family(q)]

# ---------------------------------------------------------------- cloth
def settle(frames=40, keep=None):
    """Lets the cloth in the scene move for some frames and keeps the last shape."""
    s = bpy.context.scene; s.frame_start = 1; s.frame_end = max(frames, 2); t0 = time.time()
    for o in bpy.data.objects:
        for m in o.modifiers:
            if m.type == 'CLOTH': m.point_cache.frame_start = 1; m.point_cache.frame_end = frames
    for f in range(1, frames + 1): s.frame_set(f)
    soft = [o for o in bpy.data.objects if any(m.type == 'CLOTH' for m in o.modifiers)]; dg = bpy.context.evaluated_depsgraph_get(); done = []
    for o in soft: done.append((o, bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)))
    for o, me in done: o.modifiers.clear(); o.data = me
    for o in bpy.data.objects:
        for m in list(o.modifiers):
            if m.type == 'COLLISION': o.modifiers.remove(m)
    s.frame_set(1); print(f'cloth: {len(soft)} pieces, {frames} frames, {time.time() - t0:.1f} s'); return soft
def cloth(o, mass=0.3, stiff=15.0, bend=0.5, damp=5.0, pressure=0.0, shrink=0.0, quality=7, gravity=1.0, pin='', self_hit=False, gap=0.004, air=1.0, hit=True):
    m = modify(o, 'CLOTH'); c = m.settings; c.quality = quality; c.mass = mass; c.air_damping = air; c.tension_stiffness = c.compression_stiffness = stiff; c.shear_stiffness = stiff * 0.4; c.bending_stiffness = bend; c.tension_damping = c.compression_damping = c.shear_damping = damp; c.bending_damping = 0.5
    if pressure: c.use_pressure = True; c.uniform_pressure_force = pressure
    c.shrink_min = shrink; c.effector_weights.gravity = gravity
    if pin: c.vertex_group_mass = pin; c.pin_stiffness = 1.0
    k = m.collision_settings; k.use_collision = hit; k.distance_min = gap; k.collision_quality = 3; k.use_self_collision = self_hit; k.self_distance_min = gap; return m
def solid(o, gap=0.004, friction=12.0):
    """Cloth falls on this object."""
    modify(o, 'COLLISION'); c = o.collision; c.thickness_outer = gap; c.thickness_inner = 0.05; c.cloth_friction = friction; c.damping = 0.5; return o
def pillow_mesh(name, w, h, n, m=None, belly=0.02, round_=0.03):
    """Two sheets of cloth sewn together at the rim, in the xz plane, lying on each other. Gives the object and the corners of the seam in order."""
    nu = n; nv = max(4, int(round(n * h / w))); u = np.linspace(-1, 1, nu + 1); v = np.linspace(-1, 1, nv + 1); U, W = np.meshgrid(u, v, indexing='ij'); k = round_ * 2 / w
    # rounded corners, and sides that run in a little, as they do on real cushions
    X = U * w / 2 * (1 - 0.035 * (1 - W ** 2) * np.abs(U) ** 3 - k * np.abs(U * W) ** 6); Z = W * h / 2 * (1 - 0.035 * (1 - U ** 2) * np.abs(W) ** 3 - k * np.abs(U * W) ** 6); D = belly * (1 - U ** 4) * (1 - W ** 4); idx = lambda i, j: i * (nv + 1) + j
    front = np.stack([X, -D, Z], -1).reshape(-1, 3); rim = np.zeros((nu + 1, nv + 1), dtype=bool); rim[0] = rim[-1] = True; rim[:, 0] = rim[:, -1] = True; N = len(front); back_i = np.full((nu + 1, nv + 1), -1); inner = ~rim; back_i[inner] = N + np.arange(inner.sum()); back_i[rim] = np.arange(N).reshape(nu + 1, nv + 1)[rim]
    V = np.concatenate([front, np.stack([X, D, Z], -1)[inner]]); F = grid_faces(nu + 1, nv + 1); f = np.arange(N).reshape(nu + 1, nv + 1); B = np.stack([back_i[:-1, :-1], back_i[:-1, 1:], back_i[1:, 1:], back_i[1:, :-1]], -1).reshape(-1, 4)
    uv = np.concatenate([np.stack([X, Z], -1).reshape(-1, 2), np.stack([X + w * 1.3, Z], -1)[inner]]); o = mesh(name, V, np.concatenate([F, B]), m, uv=uv)
    seam = [f[i, 0] for i in range(nu)] + [f[nu, j] for j in range(nv)] + [f[i, nv] for i in range(nu, 0, -1)] + [f[0, j] for j in range(nv, 0, -1)]; return o, [int(i) for i in seam]
def block_mesh(name, size, cell=0.02, m=None, r=0.02):
    """A box of cloth for seats: every side a net of small squares. Gives the object and the two seams around it (top and bottom)."""
    n = [max(3, int(round(s / cell))) for s in size]; idx = {}; V = []; UV = []
    def at(i, j, k):
        q = (i, j, k)
        if q not in idx:
            p = np.array([(i / n[0] - 0.5) * size[0], (j / n[1] - 0.5) * size[1], (k / n[2] - 0.5) * size[2]]); c = np.clip(p, -np.array(size) / 2 + r, np.array(size) / 2 - r); d = p - c; l = np.linalg.norm(d); p = c + d / l * r if l > r and l > 1e-9 else p; idx[q] = len(V); V.append(p); UV.append((p[0] + p[1] * 0.13, p[1] + p[2]))
        return idx[q]
    F = []
    for k, flip in ((0, True), (n[2], False)): F += [([at(i, j, k), at(i + 1, j, k), at(i + 1, j + 1, k), at(i, j + 1, k)][::-1 if flip else 1]) for i in range(n[0]) for j in range(n[1])]
    for j, flip in ((0, False), (n[1], True)): F += [([at(i, j, k), at(i + 1, j, k), at(i + 1, j, k + 1), at(i, j, k + 1)][::-1 if flip else 1]) for i in range(n[0]) for k in range(n[2])]
    for i, flip in ((0, True), (n[0], False)): F += [([at(i, j, k), at(i, j + 1, k), at(i, j + 1, k + 1), at(i, j, k + 1)][::-1 if flip else 1]) for j in range(n[1]) for k in range(n[2])]
    rim = lambda k: [at(i, 0, k) for i in range(n[0])] + [at(n[0], j, k) for j in range(n[1])] + [at(i, n[1], k) for i in range(n[0], 0, -1)] + [at(0, j, k) for j in range(n[1], 0, -1)]
    seams = [rim(n[2]), rim(0)]; return mesh(name, np.array(V), F, m, uv=np.array(UV)), seams
def piping(o, seams, r=0.0035, m=None, out=0.0, smooth=2):
    """A cord along seams (lists of corners of the object as it is now)."""
    co = np.empty(len(o.data.vertices) * 3, dtype=np.float32); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3); H = Heap(); mid = co.mean(0)
    for s in seams:
        P = co[s].astype(float)
        for _ in range(smooth): P = (np.roll(P, 1, 0) + 2 * P + np.roll(P, -1, 0)) / 4
        if out: d = P - mid; P = P + d / (np.linalg.norm(d, axis=1)[:, None] + 1e-9) * out
        P = np.concatenate([P, P[:1]]); V, F = tube_data(P, r, 8, caps=False); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); H.add(V, F, uv=np.stack([np.repeat(L, 8), np.tile(np.arange(8) / 8 * 0.02, len(P))], -1))
    q = H.build(o.name + ' cord', m or (o.data.materials[0] if o.data.materials else None)); q.matrix_world = o.matrix_world.copy(); return q

# ---------------------------------------------------------------- keeping finished things
def store(name, objs):
    """Writes finished objects into a file of their own, so that a room only has to load them."""
    p = os.path.join(OUT, 'things', name + '.blend'); os.makedirs(os.path.dirname(p), exist_ok=True); bpy.data.libraries.write(p, set(objs) | {o.data for o in objs if o.data}, path_remap='NONE', fake_user=True, compress=False); print('stored', name, len(objs), f'{os.path.getsize(p) / 1e6:.1f} MB')
def fetch(name, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    """Brings them into this scene, held together by an empty. The names of the materials come with them."""
    p = os.path.join(OUT, 'things', name + '.blend')
    with bpy.data.libraries.load(p, link=False) as (a, b): b.objects = list(a.objects)
    got = [o for o in b.objects if o]
    for o in got:
        if o.name not in bpy.context.scene.collection.objects: bpy.context.scene.collection.objects.link(o)
    e = bpy.data.objects.new(name, None); link(e)
    for o in got:
        if o.parent is None: o.parent = e
    return place(e, at, rot, scale)

# ---------------------------------------------------------------- the camera and the pictures
def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear(); s = bpy.context.scene; s.render.engine = 'CYCLES'; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1); return s
def gpu():
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    bpy.context.scene.cycles.device = 'GPU'
def quality(samples=128, noise=0.02, bounces=8, denoise=True, clamp=8.0):
    s = bpy.context.scene; c = s.cycles; c.samples = samples; c.use_adaptive_sampling = noise > 0; c.adaptive_threshold = max(noise, 0.001); c.adaptive_min_samples = min(32, samples); c.max_bounces = bounces; c.diffuse_bounces = bounces; c.glossy_bounces = 5; c.transmission_bounces = 8; c.transparent_max_bounces = 24; c.sample_clamp_indirect = clamp; c.sample_clamp_direct = 0; c.blur_glossy = 0.6; c.caustics_reflective = False; c.caustics_refractive = False; c.use_light_tree = True
    c.use_denoising = denoise; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.denoising_prefilter = 'ACCURATE'; c.denoising_quality = 'HIGH'; s.render.use_persistent_data = False; s.cycles.tile_size = 2048; s.cycles.use_auto_tile = True
def exr(path):
    f = bpy.context.scene.render.image_settings; f.file_format = 'OPEN_EXR'; f.color_mode = 'RGBA'; f.color_depth = '16'; f.exr_codec = 'ZIP'; bpy.context.scene.render.filepath = path; bpy.context.scene.render.use_file_extension = False
def shoot(path, w, h):
    s = bpy.context.scene; s.render.resolution_x = w; s.render.resolution_y = h; s.render.resolution_percentage = 100; os.makedirs(os.path.dirname(path), exist_ok=True); exr(path); t = time.time(); bpy.ops.render.render(write_still=True); print(f'picture {os.path.basename(path)} {w}x{h}: {time.time() - t:.1f} s', flush=True)
    i = bpy.data.images.load(path, check_existing=False); i.colorspace_settings.name = 'Non-Color'; a = np.empty(i.size[0] * i.size[1] * 4, dtype=np.float32); i.pixels.foreach_get(a); np.save(path.replace('.exr', '.npy'), a.reshape(i.size[1], i.size[0], 4)[::-1].astype(np.float16)); bpy.data.images.remove(i); os.remove(path)
def camera(eye, frame, aspect=None, dof=None):
    """A camera that looks straight at the wall. eye: (x, y, z), y < 0; frame: what it sees of the wall (x0, z0, x1, z1)."""
    s = bpy.context.scene; c = bpy.data.cameras.new('eye'); o = bpy.data.objects.new('eye', c); link(o); s.camera = o; D = -eye[1]; w = frame[2] - frame[0]; h = frame[3] - frame[1]; o.location = eye; o.rotation_euler = (math.pi / 2, 0, 0); c.sensor_fit = 'HORIZONTAL'; c.sensor_width = 36; c.lens = 36 * D / w; c.shift_x = ((frame[0] + frame[2]) / 2 - eye[0]) / w; c.shift_y = ((frame[1] + frame[3]) / 2 - eye[2]) / w; c.clip_start = 0.05; c.clip_end = 60
    if dof: c.dof.use_dof = True; c.dof.focus_distance = dof[0]; c.dof.aperture_fstop = dof[1]; c.dof.aperture_blades = 0
    return o
def look(eye, to, lens=50, dof=None):
    """An ordinary camera, for trying things out."""
    s = bpy.context.scene; c = bpy.data.cameras.new('look'); o = bpy.data.objects.new('look', c); link(o); s.camera = o; o.location = eye; o.rotation_euler = (Vector(to) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); c.lens = lens; c.clip_start = 0.02
    if dof: c.dof.use_dof = True; c.dof.focus_distance = (Vector(to) - Vector(eye)).length; c.dof.aperture_fstop = dof
    return o
def lamp(kind, name, at, power, color=(1, 1, 1), size=1.0, size_y=None, to=None, rot=None, spread=None, group_=None, angle=None, radius=0.05):
    l = bpy.data.lights.new(name, kind); o = bpy.data.objects.new(name, l); link(o); l.energy = power; l.color = color[:3]; o.location = at
    if kind == 'AREA': l.shape = 'RECTANGLE'; l.size = size; l.size_y = size_y or size
    if kind == 'AREA' and spread: l.spread = rad(spread)
    if kind == 'SUN' and angle is not None: l.angle = rad(angle)
    if kind in ('POINT', 'SPOT'): l.shadow_soft_size = radius
    if to is not None: o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    if rot is not None: o.rotation_euler = [rad(a) for a in rot]
    return o
def warmth(k):
    """The colour of light of k kelvin, with a green of 1 kept near white daylight (6500)."""
    def black(t):
        t /= 100; r = 255 if t <= 66 else 329.7 * (t - 60) ** -0.1332; g = 99.47 * math.log(t) - 161.12 if t <= 66 else 288.12 * (t - 60) ** -0.0755; b = 255 if t >= 66 else 0 if t <= 19 else 138.52 * math.log(t - 10) - 305.04
        return np.array([(max(0, min(255, v)) / 255) ** 2.2 for v in (r, g, b)])
    c = black(k) / black(6500); return tuple((c / c.max()).tolist())
def studio(floor='#cfcac2'):
    """A plain place to look at one thing: big soft light from the left, a pale floor."""
    g = Graph('studio'); m = g.end(g.pbr(floor, 0.9, 0.2)); n = 40; P = [(-6, 0), (0.8, 0)] + [(0.8 + 1.2 * math.sin(a), 1.2 - 1.2 * math.cos(a)) for a in np.linspace(0, math.pi / 2, 12)] + [(2.0, 5)]
    V = [(x, y, z) for y, z in P for x in (-8, 8)]; mesh('backdrop', V, [[i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2] for i in range(len(P) - 1)], m)
    lamp('AREA', 'window', (-3.2, -1.4, 2.4), 150, (0.96, 0.98, 1.0), 2.2, 2.2, to=(0, 0, 0.5)); lamp('AREA', 'fill', (3.5, -3, 2.2), 22, (1.0, 0.95, 0.88), 3, 3, to=(0, 0, 0.5)); bpy.context.scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.17, 0.175, 0.18, 1)
