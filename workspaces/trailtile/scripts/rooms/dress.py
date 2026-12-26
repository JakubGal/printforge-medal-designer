# What lies on the sofa: cushions and a throw. They fall onto it, so they lie as such things lie.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stuff import *
arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; fresh(); gpu(); random.seed(8); np.random.seed(8)
sofa = fetch('sofa'); bpy.context.view_layer.update(); hard = []
for o in list(sofa.children):
    if o.name.startswith(('seat', 'lean', 'arm', 'rest', 'base')) and 'cord' not in o.name: o.modifiers.clear(); hard.append(o)
def pillow(name, w, h, m, at, rot, puff=13.0, extra=-0.035, n=44, cord=None, grav=0.30, frames=34):
    o, seam = pillow_mesh(name, w, h, n, m, 0.045, 0.03); place(o, at, rot); bpy.context.view_layer.update(); cell = w / n; cloth(o, 440 * cell ** 2, 22, 0.5, 8, puff, extra, 7, grav, gap=0.003, self_hit=False); settle(frames); modify(o, 'SMOOTH', factor=0.5, iterations=2); apply_all(o); c = [piping(o, [seam], 0.0033, cord or m, 0.0)]; modify(o, 'SUBSURF', levels=1, render_levels=2); return [o] + c
def over(x, y):
    """How high the sofa is at a place, seen from above."""
    best = -1
    for o in hard:
        i = o.matrix_world.inverted(); hit, p, n, k = o.ray_cast(i @ Vector((x, y, 3)), (i.to_3x3() @ Vector((0, 0, -1))).normalized())
        if hit: best = max(best, (o.matrix_world @ p).z)
    return best
def again(*new):
    for o in hard + list(new):
        if not any(k.type == 'COLLISION' for k in o.modifiers): solid(o, 0.003, 25)
made = []
rust = fabric('#aa6a4c', '#935238', 0.0018, 0.3, 0.9, mottle=0.14, relief=1.2); wool = boucle('#ece5d8', '#c4b8a4', 0.0075, 0.004); green = fabric('#7b806b', '#646a55', 0.0018, 0.18, 0.9, mottle=0.12); stripe = fabric('#e3dccd', '#8c8573', 0.0028, 0.35, 1.0, mottle=0.08)
again(); a = pillow('rust', 0.52, 0.52, rust, (-0.64, -0.50, 0.80), (-19, 0, 6)); made += a; hard.append(a[0])
again(); b = pillow('wool', 0.46, 0.46, wool, (-0.36, -0.64, 0.775), (-27, 5, -8)); made += b; hard.append(b[0])
again(); c = pillow('green', 0.50, 0.50, green, (0.68, -0.50, 0.79), (-19, -4, -10)); made += c; hard.append(c[0])
# the throw: a strip that follows the sofa from the top of its back over the seat and hangs down in front
again(); ys = np.linspace(-0.175, -0.99, 60); zs = np.array([max(over(x, y) for x in (0.1, 0.2, 0.3, 0.4)) for y in ys]); ys, zs = ys[zs > 0.45], zs[zs > 0.45]; zs = np.convolve(np.pad(zs, 3, 'edge'), np.ones(7) / 7, 'valid'); d = np.gradient(np.stack([ys, zs], -1), axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; P = np.stack([ys, zs], -1) + np.stack([d[:, 1], -d[:, 0]], -1) * -0.0 + np.array([-0.012, 0.022]); e = P[-1]; P = np.concatenate([[P[0] + np.array([0.02, -0.10])], P[::3], [e + np.array([-0.030, -0.02]), e + np.array([-0.040, -0.06]), e + np.array([-0.042, -0.13])]]); P = curve(P, 110); print('profile', np.round(P[::10], 2).tolist())
L = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))]); s = np.linspace(0, L[-1], 122); Y = np.interp(s, L, P[:, 0]); Z = np.interp(s, L, P[:, 1]); nw = 44; wide = 0.50; U = np.linspace(-0.5, 0.5, nw); rng = np.random.default_rng(3)
X = 0.235 + U[None] * wide * (1 - 0.06 * np.sin(np.linspace(0, 3.1, 122))[:, None]) + (0.03 * np.linspace(-1, 1, 122))[:, None] + 0.002 * rng.standard_normal((122, nw)); V = np.stack([X, np.broadcast_to(Y[:, None], X.shape), np.broadcast_to(Z[:, None], X.shape) + 0.012 * np.sin(U[None] * 23 + s[:, None] * 3)], -1).reshape(-1, 3); uv = np.stack([np.tile(U * wide, 122), np.repeat(s, nw)], -1)
yarn = knit('#d8d0bf', '#9b917e', 0.0125); t = mesh('throw', V, grid_faces(122, nw)[:, ::-1], yarn, uv=uv); v = t.vertex_groups.new(name='pin'); v.add(list(range(nw * 5)), 1.0, 'REPLACE'); cloth(t, 0.12, 20, 5.0, 8, 0, -0.010, 8, 1.0, gap=0.006, self_hit=True, pin='pin'); settle(32); co = np.empty(len(t.data.vertices) * 3, dtype=np.float32); t.data.vertices.foreach_get('co', co); co = co.reshape(122, nw, 3); H = Heap()
for end, way in ((121, 1),):      # yarns that hang from its end
    for i in np.linspace(0, nw - 1, 40): k = int(round(i)); p = co[end, k].astype(float); d = p - co[end - 3 * way, k]; d /= np.linalg.norm(d); l = rng.uniform(0.075, 0.095); q = [p - d * 0.01, p + d * 0.01, p + d * l * 0.5 + rng.normal(0, 0.004, 3), p + np.array([0, 0, -1.0]) * l * 0.55 + d * l * 0.45 + rng.normal(0, 0.007, 3)]; w = curve(q, 9); H.add(*tube_data(w, np.linspace(0.0036, 0.0028, 9), 6), uv=np.stack([np.tile(np.arange(6) / 6 * 0.012, 9), np.repeat(np.linspace(0, l, 9), 6)], -1))
f = H.build('fringe', yarn); modify(t, 'SMOOTH', factor=0.5, iterations=1); modify(t, 'SUBSURF', levels=1, render_levels=1); modify(t, 'SOLIDIFY', thickness=0.009, offset=0.0); made += [t, f]
for o in made: bpy.context.view_layer.update(); w = o.matrix_world.copy(); o.parent = None; o.matrix_world = w
for o in hard: 
    for k in list(o.modifiers):
        if k.type == 'COLLISION': o.modifiers.remove(k)
store('dressing', made)
if 'show' in arg:
    for o in family(sofa):
        if o.type == 'MESH' and 'cord' not in o.name and not o.name.startswith('foot'): modify(o, 'SUBSURF', levels=1, render_levels=1)
    studio(); lamp('AREA', 'front', (0, -4, 2.6), 30, (1, 0.98, 0.95), 2, 2, to=(0, 0, .5)); look((0.0, -3.7, 1.2), (0.0, -0.45, 0.60), 42); quality(96, 0.03); shoot(OUT + '/dress.exr', 1300, 760)
