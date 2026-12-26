# Things that stand in the rooms, all worked out from numbers.
from stuff import *

def board(H, size, at, along=0, rng=None, r=0.0012, tone=None):
    """One wooden board into a heap, its grain along the axis `along`. `at` is the middle of its foot."""
    rng = rng or np.random.default_rng(1); s = np.array(size, dtype=float); r = min(r, s.min() * 0.4); V = []; F = []; h = s / 2
    # a box with cut edges: on every side a face, twelve strips and eight small corners
    idx = {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                for a in range(3): p = h - r; p = p.copy(); p[a] = h[a]; idx[sx, sy, sz, a] = len(V); V.append(p * (sx, sy, sz))
    def quad(l, n):
        P = np.array([V[i] for i in l]); c = np.cross(P[1] - P[0], P[2] - P[0]); F.append(l if np.dot(c, n) > 0 else l[::-1])
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        for s1 in (-1, 1):
            k = lambda i, j: tuple(s1 if q == a else i if q == b else j for q in range(3)); n = np.zeros(3); n[a] = s1; quad([idx[(*k(-1, -1), a)], idx[(*k(1, -1), a)], idx[(*k(1, 1), a)], idx[(*k(-1, 1), a)]], n)
            for s2 in (-1, 1): m = lambda j: tuple(s1 if q == a else s2 if q == b else j for q in range(3)); n = np.zeros(3); n[a] = s1; n[b] = s2; quad([idx[(*m(-1), a)], idx[(*m(1), a)], idx[(*m(1), b)], idx[(*m(-1), b)]], n)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1): quad([idx[sx, sy, sz, 0], idx[sx, sy, sz, 1], idx[sx, sy, sz, 2]], np.array([sx, sy, sz]))
    V = np.array(V); o = [along, (along + 1) % 3, (along + 2) % 3]; g = V[:, o] + np.array([rng.uniform(0, 30), rng.uniform(-0.09, 0.09), rng.uniform(0.03, 0.22)]); H.add(V + np.array(at) + np.array([0, 0, h[2]]), F, grain=g, tone=np.full(len(V), rng.uniform(0, 1) if tone is None else tone))
def boards(name, list_, m, seed=1, r=0.0012):
    H = Heap(); rng = np.random.default_rng(seed)
    for b in list_: board(H, *b[:2], along=b[2] if len(b) > 2 else 0, rng=rng, r=b[3] if len(b) > 3 else r)
    return H.build(name, m, smooth=False)
def floor_boards(x0, x1, y0, y1, m, wide=0.165, along=1, seed=3, gap=0.0006):
    """A floor of boards, each with its own piece of a tree."""
    rng = np.random.default_rng(seed); H = Heap(); a0, a1, b0, b1 = (y0, y1, x0, x1) if along == 1 else (x0, x1, y0, y1); b = b0
    while b < b1:
        a = a0 - rng.uniform(0, 1.6)
        while a < a1:
            l = rng.uniform(1.3, 2.3); c = (a + l / 2, b + wide / 2); at = (c[1], c[0], -0.02) if along == 1 else (c[0], c[1], -0.02); size = (wide - gap, l - gap, 0.02) if along == 1 else (l - gap, wide - gap, 0.02); board(H, size, (at[0], at[1], at[2] + rng.uniform(-0.0002, 0.0002)), along, rng, 0.0011); a += l
        b += wide
    return H.build('floor', m, smooth=False)
def disc_wood(name, r, t, m, at, edge=0.006, seed=2):
    """A round table top."""
    q = np.linspace(0, np.pi / 2, 7); P = [(0, 0), (r - edge * 1.6, 0)] + [(r - edge * 1.6 + edge * 1.6 * math.sin(a), t * 0.5 - t * 0.5 * math.cos(a)) for a in q[1:]] + [(r - edge + edge * math.cos(a), t - edge + edge * math.sin(a)) for a in q] + [(0, t)]
    o = lathe(name, P, None, 128); co = np.empty(len(o.data.vertices) * 3, dtype=np.float32); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3); rng = np.random.default_rng(seed); w = 0.09; k = np.floor(co[:, 1] / w)
    a = o.data.attributes.new('grain', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', (co + np.array([5.3, 0.05, 0.13])).astype(np.float32).ravel()); a = o.data.attributes.new('tone', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.full(len(co), 0.35, dtype=np.float32)); o.data.materials.append(m); return place(o, at)
def side_table(at, r=0.225, h=0.50, m=None):
    m = m or oak(); out = [disc_wood('top', r, 0.022, m, (0, 0, h - 0.022))]; leg = oak(own=True)
    for i in range(3): a = rad(90 + 120 * i + 14); P = np.array([[math.cos(a) * r * 0.55, math.sin(a) * r * 0.55, h - 0.022], [math.cos(a) * r * 0.90, math.sin(a) * r * 0.90, 0.0]]); out.append(tube('leg', np.linspace(P[0], P[1], 8), np.linspace(0.0155, 0.0105, 8), leg, 24))
    ring = [(math.cos(a) * r * 0.60, math.sin(a) * r * 0.60, h - 0.034) for a in np.linspace(0, 2 * np.pi, 49)]; out.append(tube('apron', ring, 0.010, leg, 10)); return group('side table', out, at)
def book(w, h, t, color, at=(0, 0, 0), rot=0.0, weave=True, open_=0.0):
    """A bound book that lies flat; its back is on the left (-x)."""
    c = 0.0026; o = 0.004; q = [box('block', (w - o, h - 2 * o, t - 2 * c), pages(), (-o / 2, 0, c), 0.0006, 1)]; m = cover(color, weave=weave); a = np.linspace(-np.pi / 2, np.pi / 2, 9); H = Heap()
    line = [(w / 2, 0.0), (-w / 2, 0.0)] + [(-w / 2 - 0.006 * math.cos(b), t / 2 + t / 2 * math.sin(b)) for b in a[1:-1]] + [(-w / 2, t), (w / 2, t)]; inn = [(w / 2, c), (-w / 2, c)] + [(-w / 2 - (0.006 - c) * math.cos(b), t / 2 + (t / 2 - c) * math.sin(b)) for b in a[1:-1]] + [(-w / 2, t - c), (w / 2, t - c)]
    ring = np.array(line + inn[::-1]); n = len(ring); V = np.concatenate([np.stack([ring[:, 0], np.full(n, y), ring[:, 1]], -1) for y in (-h / 2, h / 2)]); F = [[i, (i + 1) % n, (i + 1) % n + n, i + n] for i in range(n)]; k = len(line)
    F += [[i, i + 1, n - 2 - i, n - 1 - i][::-1] for i in range(k - 1)] + [[i + n, i + 1 + n, 2 * n - 2 - i, 2 * n - 1 - i] for i in range(k - 1)]; s = mesh('cover', V, F, m, smooth=False); modify(s, 'BEVEL', width=0.0007, segments=2, limit_method='ANGLE', angle_limit=rad(50)); q.append(s); return group('book', q, at, (0, 0, rot))
def books(at, list_, seed=2, turn=9):
    """A pile. list_: (w, h, thickness, colour)"""
    rng = np.random.default_rng(seed); z = 0; out = []
    for w, h, t, c in list_: out.append(book(w, h, t, c, (rng.uniform(-0.008, 0.008), rng.uniform(-0.008, 0.008), z), rng.uniform(-turn, turn))); z += t + 0.0002
    return group('books', out, at), z
def mug(at, m=None, h=0.092, r=0.041, turn=20, full=True, inside=None):
    t = 0.0036; P = [(0, 0.002), (r * 0.62, 0.002), (r * 0.66, 0), (r * 0.72, 0.0015), (r * 0.93, h * 0.12), (r, h * 0.30), (r * 0.995, h * 0.8), (r * 0.985, h - 0.001), (r * 0.965, h + 0.0008), (r * 0.94, h), (r * 0.93, h * 0.8), (r * 0.925, h * 0.28), (r * 0.80, h * 0.10), (0, h * 0.075)]; m = m or clay(); o = [lathe('mug', P, m, 72, smooth_n=72, wobble=0.0025, seed=abs(int(turn)))]
    H = curve([(r * 0.96, 0, h * 0.80), (r * 1.35, 0, h * 0.84), (r * 1.72, 0, h * 0.60), (r * 1.55, 0, h * 0.32), (r * 0.97, 0, h * 0.22)], 36); o.append(tube('handle', H, np.interp(np.linspace(0, 1, 36), [0, 0.12, 0.5, 0.88, 1], [0.0085, 0.0058, 0.0052, 0.0058, 0.0085]), m, 16, flat=1.35))
    if full: o.append(lathe('coffee', [(0, h * 0.80), (r * 0.935, h * 0.80)], coffee(), 48, close=False))
    return group('mug', o, at, (0, 0, turn))
def floor_lamp(at, h=1.56, r=0.205, on=0.0, dark=None, kelvin=2600, color='#f7f0e2'):
    """A slim lamp with a shade of linen. on: power of its bulb in watts."""
    m = metal('#141416', 0.42) if dark is None else dark; o = [lathe('foot', [(0, 0), (0.135, 0), (0.138, 0.003), (0.138, 0.011), (0.134, 0.0155), (0.03, 0.0185), (0.012, 0.024), (0.0085, 0.05), (0, 0.05)], m, 96), tube('stem', [(0, 0, 0.02), (0, 0, h - 0.10)], 0.0075, m, 20)]
    z0, z1 = h - 0.265, h; q = shade(color); S = lathe('shade', [(r, z0), (r * 0.80, z1)], q, 128, close=False); modify(S, 'SOLIDIFY', thickness=0.0012); o.append(S)
    for z, k in ((z0, 1.0), (z1, 0.80)): o.append(tube('rim', [(math.cos(a) * r * k, math.sin(a) * r * k, z) for a in np.linspace(0, 2 * np.pi, 97)], 0.0026, q, 8))
    for a in (0.4, 0.4 + 2.094, 0.4 + 4.189): o.append(tube('spoke', [(0, 0, z1 - 0.02), (math.cos(a) * r * 0.80, math.sin(a) * r * 0.80, z1 - 0.004)], 0.0018, m, 8))
    o.append(tube('socket', [(0, 0, h - 0.16), (0, 0, h - 0.10)], 0.017, m, 20)); g = group('floor lamp', o, at)
    if on:
        b = lathe('bulb', [(0, h - 0.10), (0.012, h - 0.10), (0.018, h - 0.085), (0.030, h - 0.055), (0.030, h - 0.035), (0.018, h - 0.016), (0, h - 0.012)], glow(warmth(kelvin), on / (4 * math.pi * math.pi * 0.03 * 0.03) * 1.0), 32); place(b, at); bpy.context.view_layer.update(); w = b.matrix_world.copy(); b.parent = g; b.matrix_world = w
    return g
def cable(P, r=0.0028, m=None, n=90, name='cable'): return tube(name, curve(P, n), r, m or rubber('#1a1a1b', 0.55), 10)
def socket(at, m=None):
    m = m or lacquer('#f4f3ef', 0.3); o = [box('plate', (0.082, 0.009, 0.082), m, (0, -0.0045, -0.041), 0.004, 3)]; k = lathe('well', [(0, -0.004), (0.0195, -0.004), (0.0195, 0.0002), (0.0215, 0.0009), (0.0215, 0)], lacquer('#e9e8e4', 0.35), 48, close=False); place(k, (0, -0.0092, 0), (90, 0, 0)); o.append(k)
    for x in (-0.0095, 0.0095): h = lathe('hole', [(0, 0), (0.0024, 0)], rubber('#0b0b0b'), 16, close=False); place(h, (x, -0.0135 + 0.0085, 0), (90, 0, 0)); o.append(h)
    return group('socket', o, at)

# ---------------------------------------------------------------- plants
def leaf_data(length, width, start, up, droop=0.9, fold=0.28, wave=0.02, shape=None, nu=16, nv=9, rng=None, twist=0.0, curl=0.0):
    """One leaf as corners, faces and uv. start: the way it sets out; up: where its upper side looks at first."""
    rng = rng or np.random.default_rng(0); shape = shape or [(0, 0.02), (0.08, 0.34), (0.22, 0.55), (0.38, 0.60), (0.55, 0.82), (0.72, 1.0), (0.86, 0.90), (0.95, 0.55), (1, 0.0)]; u = np.linspace(0, 1, nu); s = np.array(shape); prof = np.interp(u, s[:, 0], s[:, 1]); prof = np.convolve(np.pad(prof, 1, 'edge'), [0.2, 0.6, 0.2], 'valid'); prof[-1] = 0.03; d = np.array(start, dtype=float); d /= np.linalg.norm(d); n = np.array(up, dtype=float); n -= d * np.dot(n, d); n /= np.linalg.norm(n) + 1e-9
    P = [np.zeros(3)]; D = [d]; N = [n]; down = np.array([0, 0, -1.0]); step = length / (nu - 1)
    for i in range(1, nu):
        d = D[-1] + (down - D[-1] * np.dot(down, D[-1])) * droop / (nu - 1) + N[-1] * -curl / (nu - 1); d /= np.linalg.norm(d); n = N[-1] - d * np.dot(N[-1], d); n /= np.linalg.norm(n); side = np.cross(n, d); a = twist / (nu - 1); n = n * math.cos(a) + side * math.sin(a); P.append(P[-1] + d * step); D.append(d); N.append(n)
    P, D, N = map(np.array, (P, D, N)); S = np.cross(N, D); v = np.linspace(-1, 1, nv); ph = rng.uniform(0, 7, 4); fr = rng.uniform(7, 13, 2); w = prof[:, None] * width / 2; A = np.abs(v)[None]; lift = np.sin(fold) * A ** 1.25 * w + wave * A ** 2 * np.where(v[None] > 0, np.sin(u[:, None] * fr[0] + ph[0]), np.sin(u[:, None] * fr[1] + ph[1])) * np.sqrt(prof)[:, None]
    V = P[:, None] + S[:, None] * (v[None] * w * np.cos(fold))[..., None] + N[:, None] * lift[..., None]; uv = np.stack(np.broadcast_arrays(u[:, None], v[None]), -1).reshape(-1, 2); return V.reshape(-1, 3), grid_faces(nu, nv)[:, ::-1], uv
def fig(at, h=1.55, seed=5, pot=None, stems=3, turn=0.0, size=0.30, lean=1.0, keep=None):
    """A fiddle leaf fig in a pot. keep(x, y, z): whether a leaf may be there (so that none grows into a wall)."""
    rng = np.random.default_rng(seed); L = Heap(); W = Heap(); z0 = 0.27
    for k in range(stems):
        top = h * (1.0, 0.80, 0.62, 0.5)[k]; a = turn + k * 2.3 + rng.uniform(-0.3, 0.3); r = lean * (0.05, 0.15, 0.19, 0.2)[k]; P = curve([(0.03 * math.cos(a), 0.03 * math.sin(a), z0 - 0.05), (0.05 * math.cos(a) + rng.normal(0, .01), 0.05 * math.sin(a) + rng.normal(0, .01), z0 + (top - z0) * 0.35), (r * 0.6 * math.cos(a) + rng.normal(0, .012), r * 0.6 * math.sin(a), z0 + (top - z0) * 0.70), (r * math.cos(a), r * math.sin(a), top)], 40)
        W.add(*tube_data(P, np.linspace(0.0135, 0.0055, 40) * (1, 0.85, 0.75, 0.7)[k], 12)); T, _, _ = frames(P); n = int((top - z0) / 0.040); b = rng.uniform(0, 7)
        for i in range(n):
            t = 0.30 + 0.70 * i / (n - 1); t = min(t, 0.999); p = P[int(t * 39)]; b += 2.4 + rng.normal(0, 0.22); young = max(0.0, (t - 0.80) / 0.20); el = rad(18 + 45 * young + rng.normal(0, 9)); out = np.array([math.cos(b), math.sin(b), 0]); d = out * math.cos(el) + np.array([0, 0, 1.0]) * math.sin(el); l = size * rng.uniform(0.82, 1.15) * (1 - 0.45 * young) * (0.85 + 0.15 * min(1, (t - 0.3) / 0.2)); stalk = rng.uniform(0.035, 0.06); q = p + d * stalk + np.array([0, 0, 0.006]); tip = q + d * l
            if keep and not (keep(*tip) and keep(*(q + d * l * 0.6))): continue
            W.add(*tube_data(curve([p, p + d * stalk * 0.5 + np.array([0, 0, 0.003]), q], 6), 0.0026, 6)); V, F, uv = leaf_data(l, l * rng.uniform(0.60, 0.72), d, np.array([0, 0, 1.0]) + out * 0.2 * rng.normal(), droop=rng.uniform(0.55, 1.15) * (1 - 0.6 * young), fold=rng.uniform(0.12, 0.34), wave=0.016 * l / 0.3, rng=rng, twist=rng.normal(0, 0.25)); L.add(V + q, F, uv=uv, tone=np.full(len(V), rng.uniform(0, 1)))
    o = [L.build('leaves', leaf('#1f3a1e', '#7f9a55', '#56733f', 0.27, 0.13)), W.build('stems', bark())]; modify(o[0], 'SUBSURF', levels=1, render_levels=1); m = pot or clay('#e9e4da', '#8a7b68', 0.5, 0.75, 1.4, '#ddd5c6', 0.2)
    o.append(lathe('pot', [(0, 0), (0.115, 0), (0.122, 0.006), (0.150, 0.10), (0.165, 0.22), (0.168, 0.300), (0.1665, 0.306), (0.160, 0.307), (0.156, 0.302), (0.153, 0.25), (0, 0.25)], m, 128, wobble=0.0016, seed=3)); e = lathe('soil', [(0, 0.266), (0.06, 0.270), (0.12, 0.262), (0.153, 0.255)], soil(), 64, close=False); o.append(e); return group('fig', o, at)
def rug(x0, x1, y0, y1, m, t=0.013, seed=1, cell=0.012, uneven=0.004):
    """A thick rug, a little wavy, its uv in metres."""
    nx, ny = int((x1 - x0) / cell), int((y1 - y0) / cell); X, Y = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(y0, y1, ny), indexing='ij'); rng = np.random.default_rng(seed); n = sum(rng.uniform(0.4, 1) / k * np.sin(k * 2.1 * X + rng.uniform(0, 7) + rng.uniform(-2, 2) * Y) * np.cos(k * 1.7 * Y + rng.uniform(0, 7)) for k in range(1, 7)); e = np.minimum(np.minimum(X - x0, x1 - X), np.minimum(Y - y0, y1 - Y)); edge = np.sqrt(np.clip(e / 0.014, 0, 1)); w = sum(rng.uniform(0.3, 1) * np.sin((3 + 4 * k) * Y + rng.uniform(0, 7)) for k in range(4)) * 0.0022; v = sum(rng.uniform(0.3, 1) * np.sin((3 + 4 * k) * X + rng.uniform(0, 7)) for k in range(4)) * 0.0022
    Z = 0.001 + edge * (t + uneven * 0.35 * (n + 1.5)); V = np.stack([X + w, Y + v, Z], -1).reshape(-1, 3); uv = np.stack([X - x0, Y - y0], -1).reshape(-1, 2); return mesh('rug', V, grid_faces(nx, ny), m, uv=uv)
def curtain(at, wide, h, m, folds=8, deep=0.045, seed=1, along=1, n=None):
    """Linen that hangs in folds. It runs along y (along=1) or x."""
    rng = np.random.default_rng(seed); nu = n or folds * 22; nz = 60; u = np.linspace(0, 1, nu); z = np.linspace(0, 1, nz); U, Z = np.meshgrid(u, z, indexing='ij'); p = sum(rng.uniform(-1, 1) / k * np.sin(k * 3 * U + rng.uniform(0, 7)) for k in (1, 2, 3)) * 0.9; dr = 0.5 * np.sin(Z * 2.2 + 5 * U + rng.uniform(0, 7)) * (1 - Z) ; ph = 2 * np.pi * folds * U + p + dr; a = deep * (0.75 + 0.35 * np.sin(7 * U + 2) * (1 - 0.4 * Z)); off = a * (np.sin(ph) + 0.18 * np.sin(2 * ph + 1)); run = wide * (U + 0.012 * np.sin(2 * ph) * 0.6)
    X, Y = (off, -run) if along == 1 else (run, off); V = np.stack([X, Y, 0.012 + Z * h + 0.004 * np.sin(ph) * (1 - Z)], -1).reshape(-1, 3); uv = np.stack([U * wide * 2.1, Z * h], -1).reshape(-1, 2); o = mesh('curtain', V, grid_faces(nu, nz), m, uv=uv); return place(o, at)

# ---------------------------------------------------------------- the shell of a room
def skirting(x0, x1, y=0.0, h=0.085, d=0.014, m=None, along=0):
    m = m or lacquer('#f1efe9', 0.38); P = [(0, 0), (-d, 0), (-d, h - 0.016), (-d * 0.86, h - 0.008), (-d * 0.55, h - 0.002), (-d * 0.28, h), (0, h)]; n = len(P); V = [(x, y + a, b) for x in (x0, x1) for a, b in P] if along == 0 else [(y - a, x, b) for x in (x0, x1) for a, b in P]; o = mesh('skirting', V, [[i, i + 1, i + 1 + n, i + n] for i in range(n - 1)] + [list(range(n)), list(range(n, 2 * n))[::-1]], m, smooth=False); modify(o, 'BEVEL', width=0.0012, segments=2, limit_method='ANGLE', angle_limit=rad(40)); return o
def plate(name, P, m): return mesh(name, P, [[0, 1, 2, 3]], m, smooth=False)
def wall_with_hole(name, x, y0, y1, h, hole, m, thick=0.16, side=-1):
    """A wall at x that runs along y, with one window hole (y0, z0, y1, z1), as thick as a real one. side: -1 when the room lies at +x."""
    a, c, b, d = hole; ys = sorted([y0, a, b, y1]); zs = [0, c, d, h]; H = Heap()
    for i in range(3):
        for j in range(3):
            if i == 1 and j == 1: continue
            H.add([(x, ys[i], zs[j]), (x, ys[i + 1], zs[j]), (x, ys[i + 1], zs[j + 1]), (x, ys[i], zs[j + 1])], [[0, 1, 2, 3]])
    X = x + side * thick
    for p, q in (((a, c), (b, c)), ((b, c), (b, d)), ((b, d), (a, d)), ((a, d), (a, c))): H.add([(x, *p), (x, *q), (X, *q), (X, *p)], [[0, 1, 2, 3]])
    for i in range(3):
        for j in range(3):
            if i == 1 and j == 1: continue
            H.add([(X, ys[i], zs[j]), (X, ys[i + 1], zs[j]), (X, ys[i + 1], zs[j + 1]), (X, ys[i], zs[j + 1])], [[0, 1, 2, 3]])
    return H.build(name, m, smooth=False)
def window_frame(x, hole, m=None, side=-1, cols=2, rows=1):
    m = m or lacquer('#f3f2ee', 0.35); a, c, b, d = hole; a, b = sorted((a, b)); X = x + side * 0.10; o = []; w = 0.055
    for y in np.linspace(a + w / 2, b - w / 2, cols + 1): o.append(box('post', (0.05, w, d - c), m, (X, y, c), 0.004))
    for z in np.linspace(c, d - w, rows + 1): o.append(box('rail', (0.046, b - a, w), m, (X, (a + b) / 2, z), 0.004))
    o.append(box('sill', (0.24, b - a + 0.08, 0.028), m, (x - side * 0.02 + side * 0.09, (a + b) / 2, c - 0.028), 0.005)); return o

# ---------------------------------------------------------------- things for a desk
def desk(at, w=1.45, d=0.66, h=0.745, m=None, seed=7):
    """An oak desk with a drawer. `at` is the middle of its back edge on the floor."""
    m = m or oak('#d0ab7c', '#a67d50', 0.38); t = 0.027; n = 5; b = d / n; top = boards('top', [((w, b, t), (0, -d + b * (i + 0.5), h - t), 0, 0.0006) for i in range(n)], m, seed); edge = []; leg = 0.046
    for x in (-1, 1):
        for y in (-1, 1): q = box('leg', (leg, leg, h - t), upright(0.38), (x * (w / 2 - 0.075), -d / 2 + y * (d / 2 - 0.07), 0), 0.004, 3); taper(q, 0.62, x, y); edge.append(q)
    a = [((w - 0.15, 0.02, 0.085), (0, -0.075, h - t - 0.085), 0), ((w - 0.15, 0.02, 0.085), (0, -d + 0.075, h - t - 0.085), 0)] + [((0.02, d - 0.16, 0.085), (x * (w / 2 - 0.075), -d / 2, h - t - 0.085), 1) for x in (-1, 1)]; edge.append(boards('apron', a, m, seed + 1)); edge.append(boards('drawer', [((0.46, 0.014, 0.070), (0.36, -d + 0.062, h - t - 0.0775), 0, 0.0016)], m, seed + 5)); k = lathe('knob', [(0, 0), (0.006, 0), (0.0055, 0.010), (0.011, 0.016), (0.0125, 0.022), (0.009, 0.026), (0, 0.027)], brass(), 40); place(k, (0.36, -d + 0.055, h - t - 0.0425), (90, 0, 0)); edge.append(k); return group('desk', [top] + edge, at)
def upright(rough=0.38):
    """Oak for legs: the trunk stands. Same colour as the top."""
    return oak_up('#d0ab7c', '#a67d50', rough)
def taper(o, k, sx, sy):
    """Makes a leg slimmer towards its foot, on the inner sides."""
    z1 = max(v.co.z for v in o.data.vertices); h = max(v.co.x for v in o.data.vertices)
    for v in o.data.vertices: f = k + (1 - k) * min(1, max(0, v.co.z / z1)); v.co.x = sx * h + (v.co.x - sx * h) * f; v.co.y = sy * h + (v.co.y - sy * h) * f
def desk_lamp(at, turn=0.0, on=0.0, kelvin=2700, m=None):
    """A small black lamp: foot, two rods, a shade like a cone. It bends towards +x."""
    m = m or metal('#17181a', 0.36); P0, P1, P2 = np.array([-0.015, 0, 0.02]), np.array([-0.085, 0, 0.30]), np.array([0.15, 0, 0.475]); o = [lathe('foot', [(0, 0), (0.082, 0), (0.0845, 0.0025), (0.0845, 0.014), (0.081, 0.0175), (0.016, 0.0195), (0.012, 0.026), (0, 0.026)], m, 96), tube('rod', [P0, P1], 0.0058, m, 16), tube('rod', [P1 + (P1 - P2) / np.linalg.norm(P1 - P2) * 0.035, P2], 0.0058, m, 16)]
    for p in (P1, P2): k = lathe('joint', [(0, -0.013), (0.011, -0.013), (0.0125, -0.011), (0.0125, 0.011), (0.011, 0.013), (0, 0.013)], m, 32); place(k, p, (90, 0, 0)); o.append(k)
    inn = lacquer('#f1efe8', 0.4); s = lathe('shade', [(0.014, 0.050), (0.021, 0.047), (0.024, 0.030), (0.034, 0.010), (0.078, -0.088), (0.0795, -0.0915)], m, 96, close=False); i = lathe('inside', [(0.012, 0.046), (0.022, 0.028), (0.032, 0.009), (0.0765, -0.088), (0.0795, -0.0915)], inn, 96, close=False); b = lathe('bulb', [(0, 0.028), (0.013, 0.026), (0.015, 0.012), (0.026, -0.018), (0.027, -0.032), (0.018, -0.049), (0, -0.054)], glow(warmth(kelvin), on / (4 * math.pi * math.pi * 0.026 ** 2)) if on else lacquer('#f7f5ef', 0.25), 40)
    for q in (s, i, b): place(q, P2 + np.array([0.012, 0, -0.012]), (0, -24, 0)); o.append(q)
    return group('desk lamp', o, at, (0, 0, turn))
def pencil(L=0.175, color='#c8452f', r=0.0036):
    a = np.arange(6) * np.pi / 3; ring = lambda k, z: np.stack([np.cos(a) * k, np.sin(a) * k, np.full(6, z)], -1); o = [mesh('barrel', np.concatenate([ring(r, 0), ring(r, L - 0.022)]), grid_faces(2, 6, close_v=True).tolist() + [list(range(6))[::-1]], pencil_paint(color), smooth=False), lathe('cone', [(r * 0.93, L - 0.022), (0.0011, L - 0.005)], raw_wood(), 24, close=False), lathe('lead', [(0.0011, L - 0.005), (0, L)], rubber('#2b2b2e', 0.4), 16, close=False), lathe('end', [(0, -0.0002), (0.0011, -0.0002)], rubber('#2b2b2e', 0.4), 12, close=False)]; return group('pencil', o)
def pencil_cup(at, seed=3, n=7, m=None):
    rng = np.random.default_rng(seed); r, h = 0.039, 0.098; m = m or clay('#ddd5c5', '#6f6252', 1.0, 0.7); o = [lathe('cup', [(0, 0), (r * 0.93, 0), (r, 0.004), (r, h - 0.002), (r * 0.97, h), (r * 0.91, h - 0.002), (r * 0.90, 0.008), (0, 0.007)], m, 72, wobble=0.003, seed=4)]; cols = ['#d7a53a', '#2f4a5e', '#b1432f', '#3c5a43', '#1d1d1f', '#d9d3c6', '#8a5a36']
    for i in range(n): a = 2 * np.pi * i / n + rng.uniform(-0.3, 0.3); L = rng.uniform(0.145, 0.182); foot = np.array([math.cos(a + 2.6) * r * 0.62, math.sin(a + 2.6) * r * 0.62, 0.009]); rim = np.array([math.cos(a) * r * 0.82, math.sin(a) * r * 0.82, h]); d = rim - foot; p = pencil(L, cols[i % 7]); p.matrix_world = Matrix.Translation(Vector(foot)) @ Vector(d).to_track_quat('Z', 'Y').to_matrix().to_4x4(); o.append(p)
    bpy.context.view_layer.update(); return group('pencils', o, at)
def pilea(at, seed=4, n=34, size=0.038, high=0.17, pot=None):
    """Round leaves on long stalks, in a clay pot."""
    rng = np.random.default_rng(seed); L = Heap(); W = Heap(); z0 = 0.078; W.add(*tube_data([(0, 0, z0 - 0.02), (0.004, 0.002, z0 + 0.03), (0.002, 0, z0 + 0.055)], [0.006, 0.0055, 0.005], 10))
    for i in range(n):
        t = i / (n - 1); a = i * 2.4 + rng.normal(0, 0.25); el = rad(8 + 66 * t + rng.normal(0, 7)); l = (0.075 + 0.055 * math.sin(math.pi * min(1, t * 1.15))) * rng.uniform(0.85, 1.2) * high / 0.17; d = np.array([math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el)]); p0 = np.array([0, 0, z0 + 0.012 + 0.042 * t]); p2 = p0 + d * l + np.array([0, 0, -0.012 * (1 - t)]); W.add(*tube_data(curve([p0, p0 + d * l * 0.55 + np.array([0, 0, 0.010]), p2], 9), np.linspace(0.0016, 0.0011, 9), 6)); r = size * rng.uniform(0.62, 1.1) * (1 - 0.35 * t)
        up = np.array([d[0] * 0.55, d[1] * 0.55, 1.0]) + rng.normal(0, 0.12, 3); up /= np.linalg.norm(up); x = np.cross(up, [0, 1, 0]); x /= np.linalg.norm(x); y = np.cross(up, x); nr, na = 7, 28; R = np.linspace(0, 1, nr); A = np.linspace(0, 2 * np.pi, na, endpoint=False); ph = rng.uniform(0, 7); H = r * (0.16 * R[:, None] ** 2 + 0.05 * R[:, None] ** 2 * np.cos(2 * A[None] + ph)) * -1; V = p2 + (x[None, None] * np.cos(A)[None, :, None] + y[None, None] * np.sin(A)[None, :, None]) * (R * r)[:, None, None] + up[None, None] * H[..., None]
        L.add(V.reshape(-1, 3), grid_faces(nr, na, close_v=True), uv=np.stack([np.repeat(R, na) * 0.6 + 0.2, np.tile(np.sin(A) * 0.5 + 0.02, nr) * np.repeat(R, na) + 0.12], -1), tone=np.full(nr * na, rng.uniform(0, 1)))
    o = [L.build('leaves', leaf('#3c6a34', '#8fae63', '#7f9d62', 0.26, 0.16, veins=2.0, vary=0.4, dust=0.02)), W.build('stalks', leaf('#6d8a45', '#8aa35c', '#7d9652', 0.4, 0.1))]; p = pot or terracotta(); r, h = 0.056, 0.098; o.append(lathe('pot', [(0, 0), (r * 0.70, 0), (r * 0.72, 0.003), (r * 0.93, h * 0.74), (r * 0.94, h * 0.76), (r * 1.04, h * 0.765), (r * 1.07, h * 0.985), (r * 1.05, h), (r * 0.98, h), (r * 0.93, h * 0.80), (0, h * 0.79)], p, 96)); o.append(lathe('saucer', [(0, 0.001), (r * 0.98, 0), (r * 1.16, 0.013), (r * 1.13, 0.014), (r * 0.96, 0.004), (0, 0.004)], p, 96)); o.append(lathe('soil', [(0, h * 0.86), (r * 0.6, h * 0.87), (r * 0.955, h * 0.82)], soil(), 48, close=False)); return group('pilea', o, at)
def notebook(at, rot=0.0, w=0.145, h=0.21, t=0.015, color='#2f4a43', pen=True):
    o = [book(w, h, t, color, weave=True)]; band = box('band', (0.006, h + 0.0012, t + 0.0012), rubber('#1c1c1d', 0.8), (w / 2 - 0.022, 0, -0.0006), 0.0005, 1); o.append(band)
    if pen: p = pencil(0.176, '#1f1f21'); place(p, (-0.035, -0.085, t + 0.0036), (-90, 0, -14)); o.append(p)
    return group('notebook', o, at, (0, 0, rot))
def map_sheet(at, rot=0.0, w=0.42, h=0.296, seed=2):
    """A hiking map that has been folded and lies open."""
    nx, ny = 97, 65; u, v = np.meshgrid(np.linspace(0, w, nx), np.linspace(0, h, ny), indexing='ij'); f = lambda s, k: np.abs(((s / k) % 2) - 1); z = 0.0012 + 0.0055 * f(u, 0.105) * (0.5 + 0.5 * np.sin(v * 9 + 1)) + 0.0035 * f(v, 0.148) + 0.004 * np.clip((u - w * 0.8) / (w * 0.2), 0, 1) ** 2; V = np.stack([u - w / 2, v - h / 2, z], -1).reshape(-1, 3); o = mesh('map', V, grid_faces(nx, ny), chart(), uv=np.stack([u, v], -1).reshape(-1, 2)); modify(o, 'SOLIDIFY', thickness=0.0002); return place(o, at, (0, 0, rot))
def standing_books(at, list_, seed=1, lean=None, depth=0.02):
    """Books in a row, their backs to the room. list_: (width of the page, height, thickness, colour). The last ones may lean on the others."""
    rng = np.random.default_rng(seed); x = 0; out = []
    for i, (w, h, t, c) in enumerate(list_):
        b = book(w, h, t, c); a = (lean or {}).get(i, 0.0); q = bpy.data.objects.new('stand', None); link(q); b.parent = q; b.matrix_world = Euler((0, 0, 0)).to_matrix().to_4x4()
        m = Matrix.Translation((x + t / 2, -depth - rng.uniform(0, 0.012), 0)) @ Matrix.Rotation(rad(a), 4, 'Y') @ Matrix.Translation((0, 0, h / 2)) @ Matrix.Rotation(rad(90), 4, 'X') @ Matrix.Rotation(rad(90), 4, 'Y') @ Matrix.Rotation(rad(0), 4, 'Z')
        # lying book: x width, y height, z thickness with its back at -x; standing: height up, back towards the room
        R = Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))); q.matrix_world = Matrix.Translation((x + t / 2 + (h / 2 * math.sin(rad(a)) if a else 0), -depth - w / 2 - rng.uniform(0, 0.012), 0)) @ Matrix.Rotation(rad(a), 4, 'Y') @ Matrix.Translation((-t / 2, 0, h / 2)) @ R; out.append(q); x += t / math.cos(rad(a)) + 0.0006 + (h * math.sin(abs(rad(a))) * 0.15 if a else 0)
    return group('row of books', out, at), x
