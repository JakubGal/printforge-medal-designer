# Things of a runner: shoes, medals on their ribbons, a bench, a rail with pegs, a towel, a bottle. And what stands in a hallway: a sideboard, a vase with branches, a bowl with keys, a lamp.
from things import *

# ---------------------------------------------------------------- running shoes
@mat
def mesh_cloth(main='#5f7f86', deep='#31474d', accent='#e8703a', fade=0.6, thread=0.0021):
    """The knitted upper of a shoe. uv: along the shoe (0 heel, 1 toe) and up (0 at the sole, 1 at the opening); `zone`: 1 where the heel piece and the edge of the laces are."""
    g = Graph('mesh cloth'); uv = g.uv(); p = g.vec('flatmm'); z = g.attr('zone'); a = p.x / thread; b = p.y / (thread * 0.8); r = g.math('FLOOR', b); f = g.fract(a + g.fract(r * 0.5)) - 0.5; k = g.fract(b) - 0.5; d = g.math('SQRT', f * f * 1.1 + k * k); hole = 1.0 - g.smooth(d, 0.16, 0.34); open_ = g.smooth(uv.x, 0.40, 0.74) * (1.0 - g.smooth(uv.x, 0.93, 1.0)); n = g.noise(g.xyz(p.x * 160, p.y * 160, 0.0), 1.0, 3, 0.6)
    c = g.mix(g.smooth(uv.x + (n - 0.5) * 0.04, 0.10, 0.85) * fade, deep, main); c = g.mix(hole * (0.35 + 0.5 * open_), c, g.mix(0.65, c, (0, 0, 0, 1))); c = g.mix(g.smooth(z, 0.45, 0.55), c, accent); h = (1.0 - hole) * (1.0 - g.smooth(z, 0.45, 0.55)) + g.smooth(z, 0.40, 0.60) * 1.6
    return g.end(g.pbr(c, g.lerp(g.smooth(z, 0.45, 0.55), 0.86, 0.48), 0.3, Sheen_Weight=0.25, Sheen_Roughness=0.4, Normal=g.bump(h + n * 0.2, 0.75, 0.0007)))
@mat
def foam(color='#f1efe9', low='#e2ded5'):
    """The thick sole. `zone`: 0 below, 1 above."""
    g = Graph('foam'); z = g.attr('zone'); p = g.obj(); n = g.noise(p, 900, 2); c = g.mix(g.smooth(z, 0.47, 0.50), low, color); return g.end(g.pbr(g.mix(g.noise(p, 30, 3) * 0.12, c, '#b9b2a4'), 0.62, 0.35, Normal=g.bump(n, 0.25, 0.0004), Subsurface_Weight=0.05, Subsurface_Radius=(0.004, 0.004, 0.004)))
def loop(P, n, close=True):
    """A smooth closed line of n points through given ones, evenly spaced along its length."""
    P = np.asarray(P, dtype=float); Q = np.concatenate([P[-2:], P, P[:3]]); m = 24; t = np.linspace(2, 2 + len(P), len(P) * m, endpoint=False); i = t.astype(int); f = (t - i)[:, None]; a, b, c, d = Q[i - 1], Q[i], Q[i + 1], Q[(i + 2)]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3), m
def shoe(name='shoe', left=False, L=0.292, main='#5f7f86', deep='#31474d', accent='#e8703a', sole='#f3f1eb', low='#e8703a', lace='#f2efe6', tongue='#3b5157', seed=1, bow=True):
    """One running shoe, heel at x = 0, toe towards +x, on the floor. It is drawn as rings that go up from the ground: the sole, the upper, the rolled edge of the opening, the lining."""
    rng = np.random.default_rng(seed); side = 1 if left else -1
    # the outline of the sole from above, once around, 24 marks: heel, outer side, toe, inner side. In parts of the length and in metres to the side.
    O = [(0.000, 0.000), (0.012, 0.017), (0.045, 0.029), (0.110, 0.0345), (0.200, 0.0350), (0.320, 0.0345), (0.440, 0.0372), (0.560, 0.0425), (0.680, 0.0465), (0.790, 0.0440), (0.885, 0.0355), (0.955, 0.0215), (0.992, 0.0040), (0.985, -0.0150), (0.940, -0.0300), (0.860, -0.0400), (0.760, -0.0435), (0.650, -0.0410), (0.540, -0.0345), (0.420, -0.0290), (0.310, -0.0290), (0.200, -0.0315), (0.110, -0.0320), (0.045, -0.0275), (0.012, -0.0160)]
    # the edge of the opening, mark by mark: from the top of the heel along the ankle to the first eyelet, down along the laces, and back on the inner side
    T = [(0.030, 0.000, 0.100), (0.036, 0.010, 0.0985), (0.060, 0.021, 0.0930), (0.110, 0.0275, 0.0815), (0.180, 0.0290, 0.0735), (0.260, 0.0270, 0.0755), (0.340, 0.0225, 0.0880), (0.385, 0.0170, 0.0925), (0.460, 0.0145, 0.0835), (0.540, 0.0130, 0.0720), (0.610, 0.0110, 0.0630), (0.650, 0.0070, 0.0590), (0.664, 0.0010, 0.0578), (0.652, -0.0050, 0.0590), (0.612, -0.0095, 0.0630), (0.542, -0.0120, 0.0720), (0.462, -0.0140, 0.0835), (0.387, -0.0170, 0.0930), (0.342, -0.0225, 0.0895), (0.262, -0.0265, 0.0775), (0.182, -0.0285, 0.0755), (0.112, -0.0270, 0.0830), (0.062, -0.0205, 0.0935), (0.036, -0.0100, 0.0985)]
    O = O[:-1] if len(O) == 25 else O; O3 = np.array([(x * L, y, 0) for x, y in O]); T3 = np.array([(x * L, y, z) for x, y, z in T]); assert len(O3) == len(T3), (len(O3), len(T3))
    A, m = loop(O3, 0); B, _ = loop(T3, 0); n = len(A); u = A[:, 0] / L; N = np.stack([np.roll(A, -1, 0)[:, 1] - np.roll(A, 1, 0)[:, 1], -(np.roll(A, -1, 0)[:, 0] - np.roll(A, 1, 0)[:, 0])], -1); N /= np.linalg.norm(N, axis=1)[:, None]; N *= np.sign((N * (A[:, :2] - np.array([L * 0.5, 0]))).sum(1).mean()); N3 = np.concatenate([N, np.zeros((n, 1))], 1)
    sm = lambda v, a, b: (lambda q: q * q * (3 - 2 * q))(np.clip((v - a) / (b - a), 0, 1)); spring = 0.022 * np.clip((u - 0.66) / 0.34, 0, 1) ** 1.8 + 0.010 * np.clip((0.14 - u) / 0.14, 0, 1) ** 1.6      # how far the sole rises from the floor at the toe and at the heel
    top = 0.040 - 0.013 * sm(u, 0.18, 0.72) + 0.007 * sm(u, 0.90, 1.0) + 0.006 * np.exp(-((u - 0.36) / 0.12) ** 2) * (A[:, 1] < 0) + 0.006 * sm(-u, -0.10, 0.0); flare = 0.0065 - 0.003 * sm(u, 0.3, 0.7)
    ring = lambda out, z: A + N3 * np.broadcast_to(out, (n,))[:, None] + np.stack([np.zeros(n), np.zeros(n), np.broadcast_to(z, (n,))], -1); C = np.array([L * 0.48, 0, 0]); inside = lambda k, z: (A - C) * np.array([k, k * 0.9, 1]) + C + np.stack([np.zeros(n), np.zeros(n), np.broadcast_to(z, (n,))], -1); H = top - spring
    # the sole: bottom, rounded lower edge, the side with a soft waist and a line, the upper lip
    S = [inside(0.02, 0.0045 + spring * 0), inside(0.5, 0.0012 + spring * 0.35), inside(0.86, spring * 0.86), ring(-0.004 + flare * 0.6, spring), ring(flare * 0.95, spring + 0.0022), ring(flare * 1.10, spring + 0.0060)]; Z = [0, 0, 0, 0, 0, 0]
    for t in np.linspace(0.22, 0.97, 12): S.append(ring(flare * (1.12 - 0.85 * t) + 0.0016 * math.sin(math.pi * t) - 0.0022 * math.exp(-((t - 0.46) / 0.035) ** 2), spring + H * t)); Z.append(t)
    S += [ring(-0.0008, spring + H * 1.0), ring(-0.0035, spring + H * 1.0 - 0.0004)]; Z += [1, 1]; k = len(S); V = np.concatenate(S); F = grid_faces(k, n, close_v=True)[:, ::-1].tolist(); o = [mesh('sole', V, F, foam(sole, low), attrs=dict(zone=np.repeat(np.array(Z, dtype=float), n)))]
    # treads: a dark thin plate under it, seen at the toe and at the heel
    R = [inside(0.6, spring * 0.36 - 0.0002), ring(-0.003 + flare * 0.6, spring - 0.0006), ring(flare * 1.02, spring + 0.0016), ring(flare * 1.16, spring + 0.0046), ring(flare * 1.05, spring + 0.0050)]; o.append(mesh('tread', np.concatenate(R), grid_faces(len(R), n, close_v=True)[:, ::-1].tolist(), rubber('#26282b', 0.75)))
    # the upper: from the lip of the sole to the opening. It bulges a little and closes over the toes.
    a0 = ring(-0.0045, top - 0.002); toe = sm(u, 0.62, 0.97); d0 = np.stack([N3[:, 0] * (0.010 + 0.004 * toe), N3[:, 1] * 0.012, np.full(n, 0.034) + 0.010 * toe], -1); lift = np.stack([-0.052 * toe, np.sign(A[:, 1]) * -0.004 * (1 - toe), 0.018 - 0.012 * toe], -1); heel = sm(-u, -0.10, -0.01); d0 += heel[:, None] * np.array([-0.006, 0, 0.012]); lift += heel[:, None] * np.array([0.010, 0, 0.016])
    nt = 26; tt = np.linspace(0, 1, nt); U = [(1 - t) ** 3 * a0 + 3 * (1 - t) ** 2 * t * (a0 + d0) + 3 * (1 - t) * t * t * (B - lift) + t ** 3 * B for t in tt]; thick = 0.0042 * (1 - sm(np.where(u > 0.30, u, 0), 0.32, 0.46)) + 0.0012; U = np.array(U)
    # wrinkles over the ball of the foot, where every worn shoe bends
    bend = 0.0009 * np.sin((U[..., 0] / L - 0.62) * 95 + 9 * U[..., 1] / 0.04) * np.exp(-((U[..., 0] / L - 0.70) / 0.055) ** 2) * sm(np.broadcast_to(tt[:, None], U.shape[:2]), 0.2, 0.6); U[..., 2] += bend; mid = np.array([L * 0.3, 0, 0]); w = B - np.roll(B, 1, 0); T_ = np.roll(B, -1, 0) - np.roll(B, 1, 0); T_ /= np.linalg.norm(T_, axis=1)[:, None]; up = U[-1] - U[-2]; up /= np.linalg.norm(up, axis=1)[:, None]; inn = np.cross(T_, up); inn *= np.sign((inn * (np.array([L * 0.22, 0, 0.06]) - B)).sum(1))[:, None]; inn[(u > 0.62)] = np.stack([-np.ones(n), np.zeros(n), np.zeros(n)], -1)[u > 0.62] * 0.3 + inn[u > 0.62] * 0.7
    roll = [B + up * (thick * math.sin(q))[:, None] + inn * (thick * (1 - math.cos(q)))[:, None] for q in np.linspace(0.35, math.pi, 7)]; low_ = [roll[-1] + (np.stack([C[0] * 0.55 + (A[:, 0] - C[0]) * 0.72 * 1.0 + C[0] * 0.38, A[:, 1] * 0.74, top + 0.004], -1) - roll[-1]) * f for f in (0.3, 0.65, 1.0)]; W = np.concatenate([U.reshape(-1, 3)] + roll + low_); rows = nt + len(roll) + len(low_)
    along = np.linalg.norm(np.diff(np.concatenate([A, A[:1]]), axis=0), axis=1); s = np.concatenate([[0], np.cumsum(along)[:-1]]); hi = np.concatenate([[np.zeros(n)], np.cumsum(np.linalg.norm(np.diff(U, axis=0), axis=2), 0)]); flat = np.stack([np.broadcast_to(s, (nt, n)), hi, np.zeros((nt, n))], -1).reshape(-1, 3); rest = np.concatenate([np.tile(np.stack([s, hi[-1], np.zeros(n)], -1), (rows - nt, 1))]); q = np.broadcast_to(tt[:, None], (nt, n)); X = U[..., 0] / L; edge_ = (0.155 * sm(u, 0.66, 0.99))[None]; ramp_ = lambda v: np.clip(0.5 + v, 0, 1); zone = np.maximum.reduce([ramp_((0.2275 - X + 0.34 * (1 - q)) * 6), np.where(u[None] > 0.28, ramp_((q - 0.81) * 8), 0) * (u[None] < 0.96), np.where(u[None] > 0.60, ramp_((edge_ - q) * 9), 0)])
    zz = np.concatenate([zone.reshape(-1), np.zeros((rows - nt) * n)]); uvs = np.stack([np.concatenate([X.reshape(-1), np.tile(u * 0.1, rows - nt)]), np.concatenate([q.reshape(-1), np.ones((rows - nt) * n)])], -1); up_ = mesh('upper', W, grid_faces(rows, n, close_v=True)[:, ::-1].tolist(), mesh_cloth(main, deep, accent), attrs=dict(zone=zz, flatmm=np.concatenate([flat, rest])), uv=uvs); modify(up_, 'SUBSURF', levels=1, render_levels=1); o.append(up_)
    # the inner sole
    ins = low_[-1]; c = ins.mean(0); o.append(mesh('inner sole', np.concatenate([[c], c + (ins - c) * 0.5, ins * np.array([1, 1.02, 1])]), [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)] + (grid_faces(2, n, close_v=True) + 1).tolist(), fabric('#4a4d50', '#3b3e41', 0.0012, 0.2, 0.4)))
    # the tongue
    line = curve([(0.655 * L, 0.0005, 0.0545), (0.585 * L, 0.0005, 0.0660), (0.50 * L, 0, 0.0795), (0.42 * L, 0, 0.0935), (0.355 * L, 0, 0.1060), (0.318 * L, 0, 0.1165)], 26); wide = np.interp(np.linspace(0, 1, 26), [0, 0.5, 0.86, 1], [0.017, 0.024, 0.026, 0.021]); v = np.linspace(-1, 1, 17); TT, NN, _ = frames(line); nn = np.stack([-TT[:, 2], np.zeros(26), TT[:, 0]], -1); nn *= np.sign(nn[:, 2])[:, None]; P = line[:, None] + np.array([0, 1.0, 0])[None, None] * (v[None] * wide[:, None])[..., None] - nn[:, None] * (np.abs(v)[None] ** 2.2 * wide[:, None] * 0.62)[..., None]; t_ = mesh('tongue', P.reshape(-1, 3), grid_faces(26, 17), fabric(tongue, tongue, 0.0011, 0.3, 0.5), uv=np.stack([np.tile(v * 0.024, 26), np.repeat(np.linspace(0, 0.11, 26), 17)], -1)); modify(t_, 'SOLIDIFY', thickness=0.0055, offset=0.0); modify(t_, 'SUBSURF', levels=1, render_levels=1); o.append(t_)
    # the laces: flat bands from side to side over the tongue, their ends in the eyelets, and a bow
    cord = fabric(lace, lace, 0.0009, 0.3, 0.4); eye = lambda f, sd: np.array([np.interp(f, [0, 1], [0.622, 0.372]) * L, sd * np.interp(f, [0, 1], [0.0150, 0.0225]), np.interp(f, [0, 0.35, 0.7, 1], [0.0615, 0.0725, 0.0850, 0.0925])]); over = lambda f: np.array([np.interp(f, [0, 1], [0.632, 0.352]) * L, 0, np.interp(f, [0, 0.35, 0.7, 1], [0.0655, 0.0790, 0.0935, 0.1040])]); H_ = Heap(); e = 6
    def band(P, w=0.0028, t=0.42, n=22):
        V, F = tube_data(curve(P, n), w, 10, True, t); H_.add(V, F, uv=np.stack([np.tile(np.arange(10) / 10 * 0.008, n), np.repeat(np.linspace(0, 0.08, n), 10)], -1))
    for i in range(e):
        f = i / (e - 1); a, b = eye(f, 1), eye(f, -1); band([a + (0, 0.0015, -0.004), a + (0, -0.0010, 0.0012), over(f) + (0.001, 0.009, 0.0002), over(f) + (0.001, -0.009, 0.0002), b + (0, 0.0010, 0.0012), b + (0, -0.0015, -0.004)])
        if i < e - 1:
            g = (i + 1) / (e - 1)
            for sd in (1, -1): p, q = eye(f, sd), eye(g, -sd); m_ = over((f + g) / 2) + (0, 0, 0.0013 * (1.6 if sd > 0 else 0.7)); band([p + (0, -sd * 0.001, 0.0010), p * 0.6 + m_ * 0.4 + (0, 0, 0.0016), m_, q * 0.6 + m_ * 0.4 + (0, 0, 0.0016), q + (0, sd * 0.001, 0.0010)])
    if bow:
        k = over(1.0) + (0.001, 0, 0.0030); band([k + (-0.004, 0.004, 0), k + (0, 0, 0.0025), k + (0.004, -0.004, 0)], 0.0042, 0.8, 8)
        for sd in (1, -1):
            j = rng.uniform(-0.004, 0.004); band([k, k + (0.010, sd * 0.016, 0.006), k + (0.018 + j, sd * 0.034, -0.004), k + (0.022 + j, sd * 0.043, -0.020), k + (0.013 + j, sd * 0.038, -0.018), k + (0.006, sd * 0.018, -0.001), k], 0.0027, 0.42, 30); band([k, k + (0.006, sd * 0.010, 0.003), k + (0.026 + j, sd * 0.026, -0.010), k + (0.044 - j, sd * 0.036, -0.030), k + (0.050, sd * (0.041 + abs(j)), -0.046)], 0.0027, 0.42, 26)
    o.append(H_.build('laces', cord)); E = Heap()
    for i in range(e):
        for sd in (1, -1): p = eye(i / (e - 1), sd) + (0, sd * 0.0004, 0.0); a = np.linspace(0, 2 * np.pi, 15); E.add(*tube_data([p + np.array([math.cos(b) * 0.0030, sd * -0.0012 * math.sin(b), math.sin(b) * 0.0026]) for b in a], 0.0008, 6))
    o.append(E.build('eyelets', cord)); P = curve([(0.030 * L, 0, 0.074), (0.016 * L, 0, 0.090), (0.020 * L, 0, 0.108), (0.040 * L, 0, 0.1125), (0.050 * L, 0, 0.100)], 24); V, F = tube_data(P, 0.0060, 10, True, 0.18); o.append(mesh('pull', V, F, fabric(accent, accent, 0.0010, 0.2, 0.4), uv=np.stack([np.tile(np.arange(10) * 0.001, 24), np.repeat(np.linspace(0, 0.06, 24), 10)], -1)))
    g = group(name, o); return place(g, (0, 0, 0), (0, 0, 0), (1, side, 1))
def pair(at, turn=0.0, apart=0.115, askew=(0, 0), shift=(0.0, 0.0), **how):
    """Two shoes beside each other, their toes towards `turn` (0: +x). askew: how each one is turned besides."""
    o = []
    for i, left in enumerate((True, False)):
        s = shoe('shoe', left, seed=3 + i, **how); y = (apart / 2) * (1 if left else -1); place(s, (shift[i], y, 0), (0, 0, askew[i]), (1, 1 if left else -1, 1)); o.append(s)
    return group('pair of shoes', o, at, (0, 0, turn))

# ---------------------------------------------------------------- medals
@mat
def relief(color='#c9a35c', rough=0.32):
    """Cast metal with mountains and a rim on it. The object lies in x and z, its face looks to -y."""
    g = Graph('relief'); p = g.vmath('SCALE', g.obj(), 1000.0); r = g.math('SQRT', p.x * p.x + p.z * p.z); ridge = lambda at, h, k: g.smooth(at + g.abs(p.x - h) * k * -1.0 - p.z + (g.noise(p, 0.45, 3) - 0.5) * 3.0, -0.6, 0.6); a = g.max(g.max(ridge(9.0, 5.0, 0.95), ridge(4.0, -9.0, 0.85) * 0.7), ridge(-3.0, 15.0, 0.6) * 0.45); inside = 1.0 - g.smooth(r, 25.0, 25.8); line = g.smooth(r, 27.0, 27.5) * (1.0 - g.smooth(r, 28.3, 28.8)); sun_ = 1.0 - g.smooth(g.math('SQRT', (p.x + 9.0) * (p.x + 9.0) + (p.z - 12.0) * (p.z - 12.0)), 3.6, 4.2); h = a * inside + line * 0.8 + sun_ * 0.7 * (1.0 - a); n = g.noise(p, 1.6, 4, 0.7)
    c = g.mix(g.smooth(h, 0.1, 0.6) * 0.45 + n * 0.1, g.mix(0.45, color, (0, 0, 0, 1)), color); return g.end(g.pbr(c, g.lerp(h, rough + 0.16, rough), 0.5, Metallic=1.0, Normal=g.bump(h + n * 0.10, 0.9, 0.0014)))
@mat
def ribbon_cloth(a='#2f4a5e', b='#efe9dc', c='#c8452f', at=(0.16, 0.30, 0.40)):
    """Satin with stripes. uv: across from -1 to 1, along in metres."""
    g = Graph('ribbon'); uv = g.uv(); v = g.abs(uv.x); q = g.mix(g.smooth(v, at[0] - 0.012, at[0] + 0.012), c, b); q = g.mix(g.smooth(v, at[1] - 0.012, at[1] + 0.012), q, a); q = g.mix(g.smooth(v, at[2] + 0.36, at[2] + 0.384) * (1.0 - g.smooth(v, at[2] + 0.46, at[2] + 0.484)), q, b); w = g.sin(uv.y * 5200.0); e = g.smooth(v, 0.93, 0.98); return g.end(g.pbr(q, 0.42, 0.45, Sheen_Weight=0.35, Sheen_Roughness=0.3, Normal=g.bump(w * 0.5 + e, 0.35, 0.0003)))
def strip(P, wide, across, cloth_, n=60, bow=0.0):
    """A ribbon along a line. across: which way its width lies, at a few places of the line."""
    P = curve(P, n); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; k = np.asarray(across, dtype=float); X = np.stack([np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(k)), k[:, i]) for i in range(3)], -1); X -= T * (X * T).sum(1)[:, None]; X /= np.linalg.norm(X, axis=1)[:, None]; N = np.cross(T, X); v = np.linspace(-1, 1, 9); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); V = P[:, None] + X[:, None] * (v[None] * wide / 2)[..., None] + N[:, None] * (bow * (1 - v[None] ** 2))[..., None]
    o = mesh('ribbon', V.reshape(-1, 3), grid_faces(n, 9), cloth_, uv=np.stack([np.tile(v, n), np.repeat(L, 9)], -1)); modify(o, 'SOLIDIFY', thickness=0.0007, offset=0.0); return o
def medal_disc(m, r=0.032, t=0.0042):
    P = [(0, -t / 2), (r - 0.0030, -t / 2), (r - 0.0012, -t / 2), (r - 0.0002, -t / 2 + 0.0006), (r, -t / 2 + 0.0016), (r, t / 2 - 0.0016), (r - 0.0002, t / 2 - 0.0006), (r - 0.0012, t / 2), (r - 0.0040, t / 2), (r - 0.0046, t / 2 - 0.0009), (r - 0.0054, t / 2 - 0.0009), (0, t / 2 - 0.0009)]; d = lathe('medal', P, None, 96); d.data.transform(Matrix.Rotation(rad(90), 4, 'X')); d.data.materials.append(m); a = np.linspace(0, 2 * np.pi, 33); return [d, tube('eye', [(math.cos(b) * 0.0052, 0, r + 0.0042 + math.sin(b) * 0.0052) for b in a], 0.0015, m, 10), tube('ring', [(0, math.cos(b) * 0.0075, r + 0.0135 + math.sin(b) * 0.0075) for b in a], 0.0011, m, 10)]
def hung_medal(at, drop=0.40, metal_='#c9a35c', cloth_=None, turn=0.0, wide=0.026, seed=1, swing=0.0):
    """A medal that hangs from a peg by its ribbon. at: the peg, where the ribbon lies on it; the wall is behind it (+y)."""
    rng = np.random.default_rng(seed); c = cloth_ or ribbon_cloth(); e = rng.uniform(0.004, 0.009); low = np.array([swing, -0.004, -drop]); s1, s2 = 0.017 + rng.uniform(0, 0.004), 0.019 + rng.uniform(0, 0.004); a = rng.uniform(0.15, 0.4)
    o = [strip([(0, 0.004, 0.0012), (-s1 * 0.7, 0.003, -0.010), (-s1 * 1.05, 0.004, -drop * 0.35), (swing * 0.7 - s1 * 0.62, 0.002, -drop * 0.75), low + (-0.0015, 0.001, 0)], wide, [(0.35, 1, 0), (0.85, 0.55, 0.0), (1, a, 0), (1, a * 0.6, 0), (1, 0.05, 0)], c), strip([(0, -0.003, 0.0014), (s2 * 0.7, -0.005, -0.010), (s2 * 1.05, -0.006, -drop * 0.36), (swing * 0.7 + s2 * 0.60, -0.006, -drop * 0.76), low + (0.0015, -0.002, 0)], wide, [(0.35, 1, 0), (0.85, -0.5, 0.0), (1, -a, 0), (1, -a * 0.5, 0), (1, 0.05, 0)], c)]
    o.append(strip([low + (0, -0.001, 0.004), low + (0, -0.0035, -0.004), low + (0, -0.001, -0.013), low + (0, 0.0022, -0.004), low + (0, 0.001, 0.004)], wide * 0.80, [(1, 0, 0)] * 3, c, 24)); m = relief(metal_); d = group('disc', medal_disc(m), low + np.array([0, -0.0015, -0.013 - 0.046]), (rng.uniform(-3, 1), 0, turn + rng.uniform(-7, 7))); o.append(d); return group('medal on a ribbon', o, at)
def pegs(at, wide=1.1, n=6, m=None, seed=5):
    """An oak rail with turned pegs. Gives also where things hang on them."""
    m = m or oak('#d0ab7c', '#a67d50', 0.38); o = [boards('rail', [((wide, 0.020, 0.075), (0, -0.010, -0.0375), 0, 0.003)], m, seed)]; spots = []; w = upright(0.38)
    for i in range(n):
        x = (i - (n - 1) / 2) * (wide - 0.16) / (n - 1); k = lathe('peg', [(0, 0), (0.0095, 0), (0.0085, 0.012), (0.0062, 0.026), (0.0060, 0.044), (0.0078, 0.056), (0.0098, 0.062), (0.0100, 0.067), (0.0082, 0.0715), (0, 0.073)], w, 40); place(k, (x, -0.019, 0), (90 - 8, 0, 0)); o.append(k); spots.append(np.array([at[0] + x, at[1] - 0.019 - 0.036, at[2] + 0.0052 + 0.0066]))
    return group('pegs', o, at), spots

# ---------------------------------------------------------------- the hallway
def sideboard(at, w=1.62, d=0.39, h=0.80, leg=0.17, m=None, seed=9):
    """Oak, its doors of upright slats, on slim black legs. `at`: the middle of its back edge on the floor."""
    m = m or oak('#d3ae80', '#a87e51', 0.38); rng = np.random.default_rng(seed); t = 0.024; H = Heap(); up = Heap(); b = d / 3
    for i in range(3): board(H, (w, b, t), (0, -d + b * (i + 0.5), h - t), 0, rng, 0.0012)
    top = H.build('top', m, smooth=False); H = Heap(); board(H, (w - 0.004, d - 0.006, 0.020), (0, -d / 2, leg), 0, rng, 0.0012)
    for x in (-1, 1): board(H, (0.022, d - 0.006, h - t - leg - 0.020), (x * (w / 2 - 0.013), -d / 2, leg + 0.020), 2, rng, 0.0012)
    board(H, (w - 0.05, 0.012, h - t - leg - 0.022), (0, -0.012, leg + 0.020), 0, rng, 0.0008); z0, z1 = leg + 0.0235, h - t - 0.0035; doors = 3; gap = 0.004; W = (w - 0.052 - gap * (doors - 1)) / doors
    for k in range(doors):
        x0 = -(w - 0.052) / 2 + k * (W + gap); n = round(W / 0.0165); q = W / n; tone = rng.uniform(0.1, 0.9); board(up, (W, 0.010, z1 - z0), (x0 + W / 2, -d + 0.021, z0), 2, rng, 0.0006, tone=0.9)
        for i in range(n):      # half round slats
            a = np.linspace(-np.pi / 2, np.pi / 2, 9); r = q * 0.47; X = x0 + q * (i + 0.5) + np.sin(a) * r; Y = -d + 0.016 - np.cos(a) * r * 0.95; V = np.concatenate([np.stack([X, Y, np.full(9, z)], -1) for z in (z0, z1)]); F = [[j, j + 1, j + 10, j + 9] for j in range(8)] + [list(range(9))[::-1], list(range(9, 18))]; o = rng.uniform(0, 30), rng.uniform(-0.09, 0.09), rng.uniform(0.03, 0.22); up.add(V, F, grain=np.stack([V[:, 2] + o[0], V[:, 0] - x0 - q * i + o[1], V[:, 1] + d + o[2]], -1), tone=np.full(18, np.clip(tone + rng.normal(0, 0.16), 0, 1)))
    out = [top, H.build('body', m, smooth=False), up.build('slats', m, smooth=False)]; f = metal('#191a1c', 0.42)
    for x in (-1, 1):
        for y in (-0.05, -d + 0.05): out.append(tube('leg', [(x * (w / 2 - 0.13), y, leg), (x * (w / 2 - 0.115), y, 0)], 0.0105, f, 20))
        out.append(tube('bar', [(x * (w / 2 - 0.13), -0.05, leg - 0.008), (x * (w / 2 - 0.13), -d + 0.05, leg - 0.008)], 0.008, f, 16))
    return group('sideboard', out, at)
def vase(at, h=0.27, r=0.088, m=None, seed=6):
    m = m or clay('#d9d1c1', '#7a6a55', 0.9, 0.78, 2.2, '#c5b9a3', 0.18); return place(lathe('vase', [(0, 0), (r * 0.55, 0), (r * 0.60, 0.004), (r * 0.86, h * 0.18), (r, h * 0.42), (r * 0.93, h * 0.63), (r * 0.62, h * 0.82), (r * 0.40, h * 0.90), (r * 0.37, h * 0.95), (r * 0.43, h), (r * 0.40, h * 1.004), (r * 0.33, h * 0.97), (r * 0.32, h * 0.88), (r * 0.5, h * 0.80)], m, 128, smooth_n=90, wobble=0.004, seed=seed, close=False), at)
def eucalyptus(at, z=0.25, stems=7, high=0.72, seed=4, size=0.042, spread=1.0, keep=None, bias=(0, 0)):
    """Branches with round grey-green leaves, sitting in pairs. at: the mouth of the vase; bias: which way they lean."""
    rng = np.random.default_rng(seed); L = Heap(); W = Heap()
    for k in range(stems):
        a = k * 2.4 + rng.uniform(-0.4, 0.4); lean = rng.uniform(0.18, 0.62) * spread; H = high * rng.uniform(0.62, 1.0) * (1 - 0.25 * lean); r = H * lean; d = np.array([math.cos(a) + bias[0], math.sin(a) * 0.75 + bias[1]]); n = 60; P = curve([(-d[0] * 0.018, -d[1] * 0.018, -0.12), (d[0] * 0.010, d[1] * 0.010, 0.0), (d[0] * r * 0.34 + rng.normal(0, .008), d[1] * r * 0.34 + rng.normal(0, .008), H * 0.42), (d[0] * r * 0.78 + rng.normal(0, .014), d[1] * r * 0.78 + rng.normal(0, .012), H * 0.78), (d[0] * r * 1.20, d[1] * r * 1.20, H * 0.98)], n); W.add(*tube_data(P, np.linspace(0.0030, 0.0009, n), 8)); T, N, B = frames(P); m = int(H / 0.034); b = rng.uniform(0, 7)
        for i in range(m):
            t = 0.24 + 0.76 * i / (m - 1); j = min(n - 1, int(t * (n - 1))); p = P[j]; b += 1.57 + rng.normal(0, 0.25); s = size * rng.uniform(0.8, 1.15) * (1 - 0.62 * max(0, (t - 0.45) / 0.55)) * (0.75 + 0.25 * min(1, (t - 0.2) / 0.2))
            for q in (0, math.pi):
                if rng.uniform() < 0.07: continue
                out = N[j] * math.cos(b + q) + B[j] * math.sin(b + q); e = rad(rng.uniform(20, 58)); dd = out * math.cos(e) + T[j] * math.sin(e); c = p + dd * (0.006 + s * 0.12); tip = c + dd * s
                if keep and not keep(*tip + np.array(at)): continue
                V, F, uv = leaf_data(s, s * rng.uniform(0.86, 1.02), dd, T[j] - dd * 0.3 + rng.normal(0, 0.25, 3), droop=rng.uniform(0.1, 0.8), fold=rng.uniform(0.02, 0.22), wave=0.0016, rng=rng, nu=9, nv=7, shape=[(0, 0.10), (0.06, 0.42), (0.16, 0.72), (0.32, 0.95), (0.5, 1.0), (0.68, 0.92), (0.84, 0.68), (0.94, 0.38), (1, 0.0)], twist=rng.normal(0, 0.3)); L.add(V + c, F, uv=uv, tone=np.full(len(V), rng.uniform(0, 1))); W.add(*tube_data([p, c + dd * s * 0.04], 0.0007, 5))
    q = [L.build('leaves', leaf('#6d8878', '#a9b69a', '#8fa294', 0.52, 0.16, veins=4.0, vary=0.5, dust=0.22)), W.build('twigs', bark('#8a6f55', '#5d4636'))]; modify(q[0], 'SUBSURF', levels=1, render_levels=1); return group('branches', q, at)
def bowl(at, r=0.115, h=0.055, m=None):
    m = m or oak('#7d5a3c', '#472e1f', 0.36, own=True); return place(lathe('bowl', [(0, 0), (r * 0.42, 0), (r * 0.46, 0.003), (r * 0.78, h * 0.42), (r * 0.98, h * 0.96), (r * 0.985, h), (r * 0.955, h * 1.01), (r * 0.94, h * 0.96), (r * 0.74, h * 0.47), (r * 0.42, h * 0.17), (0, h * 0.13)], m, 128, smooth_n=80, wobble=0.003, seed=2), at)
def key(m, L=0.052, seed=1):
    """A small flat key in the xy plane."""
    rng = np.random.default_rng(seed); r = 0.0115; a = np.linspace(0.30, 2 * np.pi - 0.30, 26); bow = [(-r - 0.001 + math.cos(b) * r * 1.0, math.sin(b) * r * 0.95) for b in a[::-1]]; w = 0.0038; cut = [(L * 0.98, -w * 0.3), (L * 0.94, -w)] + [(x, -w + (d if i % 2 else 0)) for i, (x, d) in enumerate(zip(np.linspace(L * 0.90, L * 0.35, 12), rng.uniform(0.0012, 0.0030, 12)))] + [(L * 0.30, -w), (0.001, -w)]; top = [(0.001, w), (L * 0.94, w)]; P = bow[::-1][::-1]; ring = [(x, y) for x, y in P] + cut[::-1] + top[::-1][:0] + []
    out = [(0.001, w)] + [(-r - 0.001 + math.cos(b) * r, math.sin(b) * r * 0.95) for b in a] + cut[::-1] + [(L * 0.98, w * 0.3), (L * 0.94, w)]; hole = [(-r * 1.55 + math.cos(b) * 0.0030, math.sin(b) * 0.0042) for b in np.linspace(0, 2 * np.pi, 16, endpoint=False)]; c = bpy.data.curves.new('key', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = 0.00095; c.bevel_depth = 0.00025; c.bevel_resolution = 1
    for l in (out, hole): s = c.splines.new('POLY'); s.points.add(len(l) - 1); s.use_cyclic_u = True; [setattr(s.points[i], 'co', (x, y, 0, 1)) for i, (x, y) in enumerate(l)]
    o = bpy.data.objects.new('key', c); link(o); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); q = bpy.data.objects.new('key', me); link(q); me.materials.clear(); me.materials.append(m); return q
def keys(at, turn=0.0, seed=2):
    s = metal('#b9bcc0', 0.30, True); g = metal('#c2a261', 0.33, True); o = []
    for i, (m, a, z, tilt) in enumerate(((s, 14, 0.0032, 4), (g, -26, 0.0058, -5), (s, -64, 0.0040, 6))): k = key(m, (0.050, 0.046, 0.040)[i], seed + i); k.data.transform(Matrix.Translation((0.021, 0, 0))); place(k, (0, 0, z), (tilt, 3, a)); o.append(k)
    a = np.linspace(0, 2 * np.pi, 41); o.append(tube('ring', [(-0.006 + math.cos(b) * 0.0125, math.sin(b) * 0.0125, 0.0046 + 0.0016 * math.sin(b * 2)) for b in a], 0.0008, s, 8)); tag = strip([(-0.018, 0.0, 0.0052), (-0.034, 0.006, 0.0070), (-0.054, 0.004, 0.0045), (-0.076, 0.012, 0.0030)], 0.020, [(0, 1, 0.1), (0, 1, 0), (0.1, 1, 0)], fabric('#c8552f', '#b54a28', 0.0012, 0.2, 0.4)); o.append(tag); return group('keys', o, at, (0, 0, turn))
def table_lamp(at, h=0.52, r=0.165, on=0.0, kelvin=2650, base=None, color='#f7f0e2'):
    """A round stoneware foot and a shade of linen."""
    m = base or clay('#8f9a90', '#4c564f', 0.8, 0.62, 1.4, '#76837a', 0.3); b = 0.215; o = [lathe('foot', [(0, 0), (0.050, 0), (0.056, 0.004), (0.082, 0.045), (0.094, 0.092), (0.086, 0.140), (0.056, 0.182), (0.026, 0.203), (0.019, 0.212), (0.017, b)], m, 128, smooth_n=80, wobble=0.004, seed=8, close=False)]; f = brass(0.32); o.append(tube('neck', [(0, 0, b - 0.004), (0, 0, b + 0.050)], 0.0075, f, 24)); o.append(lathe('collar', [(0, b - 0.002), (0.0185, b - 0.002), (0.0185, b + 0.004), (0.010, b + 0.007), (0, b + 0.007)], f, 48)); z0, z1 = h - 0.225, h; q = shade(color); S = lathe('shade', [(r, z0), (r * 0.80, z1)], q, 128, close=False); modify(S, 'SOLIDIFY', thickness=0.0012); o.append(S)
    for z, k in ((z0, 1.0), (z1, 0.80)): o.append(tube('rim', [(math.cos(a) * r * k, math.sin(a) * r * k, z) for a in np.linspace(0, 2 * np.pi, 97)], 0.0024, q, 8))
    for a in (0.2, 0.2 + 2.094, 0.2 + 4.189): o.append(tube('spoke', [(0, 0, z1 - 0.022), (math.cos(a) * r * 0.80, math.sin(a) * r * 0.80, z1 - 0.004)], 0.0015, f, 8))
    e = lathe('bulb', [(0, b + 0.05), (0.012, b + 0.05), (0.018, b + 0.065), (0.029, b + 0.095), (0.029, b + 0.115), (0.018, b + 0.134), (0, b + 0.138)], glow(warmth(kelvin), on / (4 * math.pi * math.pi * 0.029 * 0.029)) if on else lacquer('#f7f5ef', 0.25), 32); o.append(e); return group('table lamp', o, at)
def herring(x0, x1, y0, y1, m, wide=0.092, long=0.552, seed=4, gap=0.0005):
    """A floor of oak in the pattern of fish bones: short boards at 45 degrees, each against the end of the next."""
    rng = np.random.default_rng(seed); H = Heap(); c, s = math.cos(math.pi / 4), math.sin(math.pi / 4); N = int(3.2 * max(x1 - x0, y1 - y0) / wide); k = round(long / wide); long = k * wide; mid = np.array([(x0 + x1) / 2, (y0 + y1) / 2])
    # in the turned grid (a, b) with cells of one board's width: board i of a staircase lies along a, the next one along b
    R = np.array([[c, -s], [s, c]])
    for j in range(-N, N, 2 * k):
        for i in range(-N, N):
            for a0, b0, along in ((i + j, i, 0), (i + j + k, i - k + 1 + 0, 1)):
                w, l = (long - gap, wide - gap) if along == 0 else (wide - gap, long - gap); A = (a0 * wide + (long if along == 0 else wide) / 2, b0 * wide + (wide if along == 0 else long) / 2); p = R @ np.array(A) + mid
                if not (x0 - 0.5 < p[0] < x1 + 0.5 and y0 - 0.5 < p[1] < y1 + 0.5): continue
                n0 = len(H.V); board(H, (w, l, 0.02), (0, 0, 0), along, rng, 0.0009); V = H.V[n0]; xy = (R @ V[:, :2].T).T + p; H.V[n0] = np.concatenate([xy, V[:, 2:] - 0.02 + rng.uniform(-0.00015, 0.00015)], 1)
    return H.build('floor', m, smooth=False)
def door_side(x, z=2.10, wide=0.095, m=None):
    """The casing of a door at the left edge of the picture, with a strip of its leaf. x: the right edge of the casing."""
    m = m or lacquer('#f3f1ec', 0.36); o = [box('casing', (wide, 0.020, z), m, (x - wide / 2, -0.010, 0), 0.004, 3), box('step', (0.018, 0.028, z), m, (x - 0.009, -0.014, 0), 0.003, 3), box('leaf', (0.80, 0.006, z - 0.01), m, (x - wide - 0.40, -0.003, 0.005), 0.001, 1), box('stop', (0.012, 0.012, z), m, (x - wide - 0.006, -0.006, 0), 0.002, 2)]
    for a, b in ((0.16, 0.86), (1.02, 1.94)):      # the inner fields of the leaf, with a small moulding around them
        w = 0.56; mid = x - wide - 0.40
        for z0, h in ((a, 0.016), (b - 0.016, 0.016)): o.append(box('moulding', (w, 0.012, h), m, (mid, -0.009, z0), 0.004, 3))
        for s in (-1, 1): o.append(box('moulding', (0.016, 0.0118, b - a - 0.024), m, (mid + s * (w / 2 - 0.008), -0.009, a + 0.012), 0.004, 3))
    return group('door', o)
def switch(at, m=None):
    m = m or lacquer('#f4f3ef', 0.3); o = [box('plate', (0.082, 0.009, 0.082), m, (0, -0.0045, -0.041), 0.004, 3), box('rocker', (0.056, 0.006, 0.056), m, (0, -0.0105, -0.028), 0.0015, 2)]; o[1].rotation_euler = (rad(2.5), 0, 0); return group('switch', o, at)
def draped_medal(at, back=0.17, drop=0.22, metal_='#c9a35c', cloth_=None, turn=6.0, wide=0.025, slant=0.012, seed=3):
    """A medal whose ribbon lies on a board and hangs over its front edge. at: the edge, on the upper side of the board."""
    c = cloth_ or ribbon_cloth(); low = np.array([slant, -0.0055, -drop]); o = []
    for k, (a, b, z) in enumerate(((-0.019, -0.0165, 0.0006), (0.016, 0.0140, 0.0015))):
        P = [(a * 2.2, back, z), (a * 1.7, back * 0.55, z + 0.0004), (a * 1.35, 0.012, z), (a * 1.30, 0.001, z - 0.0002), (a * 1.28, -0.0030, -0.0035), (a * 1.25, -0.0042, -0.012), (b * 1.1 + slant * 0.35, -0.0050, -drop * 0.45), (b * 0.55 + slant * 0.75, -0.0055, -drop * 0.80), tuple(low + (b * 0.08, 0.0004 * (1 - 2 * k), 0))]
        o.append(strip(P, wide, [(1, 0, 0)] * 9, c, 90))
    o.append(strip([low + (0, -0.001, 0.004), low + (0, -0.0035, -0.004), low + (0, -0.001, -0.013), low + (0, 0.0016, -0.004), low + (0, 0.0006, 0.004)], wide * 0.80, [(1, 0, 0)] * 3, c, 24)); o.append(group('disc', medal_disc(relief(metal_)), low + np.array([0, -0.0015, -0.013 - 0.046]), (0, 0, turn))); return group('medal over the edge', o, at)

# ---------------------------------------------------------------- a basket with walking poles
@mat
def seagrass(light='#cdb287', dark='#8f7046'):
    """Coils of twisted grass. uv: along the coil and around it, in turns of the twist."""
    g = Graph('seagrass'); uv = g.uv(); t = g.fract(uv.x + uv.y); ply = g.math('POWER', g.sin(t * math.pi), 0.55); n = g.noise(g.xyz(uv.x * 0.7, uv.y * 14.0 + uv.x * 14.0, 0.0), 1.0, 3, 0.65); w = g.noise(g.xyz(uv.x * 0.035, 0.0, g.attr('tone') * 40.0), 1.0, 2); c = g.mix(n * 0.75 + (w - 0.5) * 0.8 + 0.05, light, dark); c = g.mix((1.0 - ply) * 0.55, c, '#4d381f'); return g.end(g.pbr(c, 0.78, 0.25, Normal=g.bump(ply + n * 0.5, 0.9, 0.0012)))
def basket(at, r=0.145, h=0.33, coil=0.0085, seed=4, m=None):
    """A round basket of grass coils, a little uneven, with two handles."""
    rng = np.random.default_rng(seed); H = Heap(); m = m or seagrass(); n = int(h / (coil * 1.72)); a = np.linspace(0, 2 * np.pi, 145); q = 12
    def ring(R, z, k):
        wob = 1 + 0.010 * np.sin(2 * a + rng.uniform(0, 7) * 0.05 + k * 0.02) + 0.004 * np.sin(5 * a + k * 0.3); P = np.stack([np.cos(a) * R * wob, np.sin(a) * R * wob, z + 0.0016 * np.sin(3 * a + 1 + k * 0.05)], -1); V, F = tube_data(P, coil * rng.uniform(0.96, 1.05), q, caps=False); L = R * a / 0.021; H.add(V, F, uv=np.stack([np.repeat(L, q), np.tile(np.arange(q) / q, len(a))], -1), tone=np.full(len(V), rng.uniform(0, 1)))
    for k in range(n): t = k / (n - 1); ring(r * (0.80 + 0.26 * math.sin(min(1, t * 1.25) * math.pi / 2) - 0.05 * max(0, t - 0.6)), coil + k * coil * 1.72, k)
    for i in range(int(r * 0.8 / (coil * 1.8))): ring(r * 0.8 - i * coil * 1.8, coil * 0.9, 100 + i)
    top = coil + (n - 1) * coil * 1.72; R = r * 1.04
    for s in (0, math.pi):
        P = [(math.cos(s + b) * R * 1.0, math.sin(s + b) * R * 1.0, top - 0.004 + 0.055 * math.sin((b + 0.42) / 0.84 * math.pi) ** 0.7) for b in np.linspace(-0.42, 0.42, 40)]; V, F = tube_data(P, coil * 0.95, q); H.add(V, F, uv=np.stack([np.repeat(np.linspace(0, 8, 40), q), np.tile(np.arange(q) / q, 40)], -1), tone=np.full(len(V), 0.5))
    o = H.build('coils', m); inn = lathe('lining', [(0, coil * 1.6), (r * 0.78, coil * 1.6), (r * 1.0, h * 0.7), (r * 1.0, top - 0.01)], fabric('#d8cdb8', '#cbbfa8', 0.0014), 64, close=False); return group('basket', [o, inn], at)
@mat
def cork():
    g = Graph('cork'); p = g.obj(); v = g.voronoi(p, 420, 'F1', 'Color'); n = g.noise(p, 160, 4, 0.7); c = g.mix(g.part(v, 0) * 0.6 + n * 0.3, '#c79a63', '#a5743f'); c = g.mix(g.smooth(n, 0.60, 0.70) * 0.7, c, '#5b3a1e'); return g.end(g.pbr(c, 0.82, 0.25, Normal=g.bump(n, 0.5, 0.0008)))
def pole(foot, head, color='#d9542f', turn=0.0, L=1.18):
    """A walking pole: cork grip with its strap, foam below, two tubes and a clamp. foot, head: where its ends are."""
    A, B = np.array(foot, dtype=float), np.array(head, dtype=float); black = rubber('#1b1c1e', 0.6); f = metal('#2a2c30', 0.34); q = metal(color, 0.34); o = [lathe('lower', [(0, 0.02), (0.0058, 0.02), (0.0066, L * 0.52), (0, L * 0.52)], f, 24), lathe('upper', [(0, L * 0.50), (0.0078, L * 0.50), (0.0080, L - 0.26), (0, L - 0.26)], q, 24), lathe('tip', [(0, 0), (0.0028, 0.002), (0.0050, 0.03), (0.0068, 0.055), (0, 0.055)], black, 20), lathe('plate', [(0.006, 0.050), (0.027, 0.053), (0.0275, 0.056), (0.006, 0.060)], black, 40)]
    o.append(lathe('clamp', [(0, L * 0.485), (0.0105, L * 0.487), (0.0112, L * 0.505), (0.0108, L * 0.525), (0, L * 0.527)], black, 24)); o.append(box('lever', (0.010, 0.012, 0.040), black, (0.0125, 0, L * 0.488), 0.003, 2)); o.append(lathe('foam', [(0, L - 0.30), (0.0112, L - 0.298), (0.0125, L - 0.24), (0.0125, L - 0.155), (0.0118, L - 0.150), (0, L - 0.150)], rubber('#2b2c2f', 0.92), 24)); z = L - 0.150
    g_ = lathe('grip', [(0, z), (0.0150, z), (0.0158, z + 0.008), (0.0138, z + 0.028), (0.0152, z + 0.046), (0.0140, z + 0.064), (0.0156, z + 0.084), (0.0148, z + 0.102), (0.0168, z + 0.116), (0.0174, z + 0.128)], cork(), 40, smooth_n=50, close=False); k = lathe('knob', [(0.0174, z + 0.128), (0.0205, z + 0.134), (0.0210, z + 0.146), (0.0170, z + 0.157), (0.0080, z + 0.163), (0, z + 0.164)], black, 40, smooth_n=24, close=False)
    for e in (g_, k): e.data.transform(Matrix.Diagonal((1.18, 0.92, 1, 1))); o.append(e)
    o.append(strip([(0.004, 0.012, z + 0.142), (0.030, 0.016, z + 0.128), (0.060, 0.018, z + 0.060), (0.062, 0.014, z - 0.020), (0.044, 0.008, z - 0.052), (0.026, 0.002, z - 0.020), (0.021, -0.004, z + 0.060), (0.018, -0.008, z + 0.120), (0.004, -0.010, z + 0.142)], 0.019, [(0, 1, 0), (0, 1, 0.1), (0.1, 1, 0), (0.15, 1, 0), (0.1, 1, 0), (-0.05, 1, 0), (0, 1, 0), (0, 1, 0), (0, 1, 0)], fabric('#2b2d31', '#1f2125', 0.0011, 0.3, 0.3), 70))
    e = group('pole', o); d = Vector(B - A); e.matrix_world = Matrix.Translation(Vector(A)) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(rad(turn), 4, 'Z'); return e
def rolled(foot, head, r=0.021, m=None, L=0.62):
    """A rolled map."""
    a = np.linspace(0, 2 * np.pi * 2.6, 120); P = np.stack([np.cos(a) * (r - 0.0009 * a / 2), np.sin(a) * (r - 0.0009 * a / 2)], -1); V = np.concatenate([np.concatenate([P, np.full((120, 1), z)], 1) for z in (0, L)]); uv = np.concatenate([np.stack([a * r, np.full(120, z)], -1) for z in (0, L)]); o = mesh('roll', V, grid_faces(2, 120), m or paper('#efe9dc'), uv=uv); modify(o, 'SOLIDIFY', thickness=0.0003); d = Vector(np.array(head, dtype=float) - np.array(foot, dtype=float)); o.matrix_world = Matrix.Translation(Vector(foot)) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); return o

def handle(at, m=None):
    """A plain door handle that points to -x, and the plate of the lock below it."""
    m = m or metal('#1a1b1d', 0.36); y = -0.006; o = []
    for z, r in ((0, 0.0255), (-0.078, 0.0255)): k = lathe('rosette', [(0, 0), (r, 0), (r, 0.0060), (r - 0.0012, 0.0072), (0, 0.0072)], m, 56); place(k, (0, y, z), (90, 0, 0)); o.append(k)
    o.append(tube('neck', curve([(0, y - 0.004, 0), (0, y - 0.034, 0), (-0.004, y - 0.046, 0), (-0.016, y - 0.051, 0), (-0.060, y - 0.051, 0), (-0.128, y - 0.050, 0)], 48), 0.0088, m, 20)); k = lathe('lock', [(0, 0), (0.0085, 0), (0.0085, 0.0015), (0, 0.0015)], metal('#8d8f92', 0.35, True), 32); place(k, (0, y - 0.0072, -0.078), (90, 0, 0)); o.append(k); return group('handle', o, at)

# ---------------------------------------------------------------- the wall of a runner
def bench(at, w=1.60, d=0.36, h=0.45, m=None, seed=6):
    """A plain oak bench. `at`: the middle of its back edge on the floor."""
    m = m or oak('#cfab7e', '#a37a4c', 0.38); t = 0.036; n = 3; b = d / n; o = [boards('seat', [((w, b, t), (0, -d + b * (i + 0.5), h - t), 0, 0.0016) for i in range(n)], m, seed)]; leg = 0.044
    for x in (-1, 1):
        for y in (-1, 1): q = box('leg', (leg, leg, h - t), upright(0.38), (x * (w / 2 - 0.115), -d / 2 + y * (d / 2 - 0.050), 0), 0.005, 3); taper(q, 0.70, x, y); o.append(q)
        o.append(boards('tie', [((0.022, d - 0.144, 0.052), (x * (w / 2 - 0.115), -d / 2, h - t - 0.052), 1)], m, seed + 2 + x))
    o.append(boards('apron', [((w - 0.27, 0.020, 0.058), (0, -d / 2, h - t - 0.058), 0)], m, seed + 1)); return group('bench', o, at)
def towel(at, w=0.30, d=0.215, layers=4, color='#dfe3df', dark='#aeb6b1', turn=0.0, seed=2, band=None):
    """A folded towel: one long cloth that runs to and fro, its folds towards the room."""
    rng = np.random.default_rng(seed); t = 0.0115; r = t * 0.62; P = []; s = d / 2 - r
    for i in range(layers):
        z = t / 2 + 0.001 + i * r * 2; k = 1 if i % 2 == 0 else -1; e = rng.uniform(-0.004, 0.004, 2); P += [(0, k * (s + e[0]) * (1 - 2 * f), z + 0.0006 * math.sin(9 * f + i)) for f in np.linspace(0, 1, 22)]
        if i < layers - 1: P += [(0, -k * (s + e[0]) - k * r * math.sin(a), z + r - r * math.cos(a)) for a in np.linspace(0.3, math.pi - 0.3, 7)]
    P = np.array(P); m_ = len(P); nx = 60; x = np.linspace(-1, 1, nx); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9; L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); ph = rng.uniform(0, 7, 6); W = w / 2 * (1 + 0.012 * np.sin(L * 21 + ph[0]) + 0.008 * np.sin(L * 47 + ph[1])); X = x[None] * W[:, None]; low = 0.004 * np.sin(X * 14 + ph[2] + L[:, None] * 6) * np.sin(L[:, None] * 13 + ph[3]) * (P[:, 2:3] / (layers * r * 2)); droop = -0.0045 * np.abs(x[None]) ** 6 * (P[:, 2:3] / (layers * r * 2))
    V = np.stack([X, np.broadcast_to(P[:, 1:2], X.shape) + 0.0025 * np.sin(X * 19 + ph[4]), P[:, 2:3] + low * 0.6 + droop], -1).reshape(-1, 3); o = mesh('towel', V, grid_faces(m_, nx), boucle(color, dark, 0.0032, 0.0016), uv=np.stack([np.broadcast_to(X, X.shape).reshape(-1), np.repeat(L, nx)], -1)); modify(o, 'SOLIDIFY', thickness=t * 0.86, offset=0.0); modify(o, 'SUBSURF', levels=1, render_levels=2); return place(o, at, (0, 0, turn))
@mat
def powder(color='#2f5a52', rough=0.55):
    g = Graph('powder'); n = g.noise(g.obj(), 1400, 2, 0.6); return g.end(g.pbr(color, rough, 0.45, Normal=g.bump(n, 0.35, 0.0002)))
def bottle(at, h=0.255, r=0.0365, color='#2f5a52', turn=20.0):
    """A steel bottle with a loop on its cap."""
    m = powder(color); s = metal('#c9ccd0', 0.28, True); k = powder('#1d1e20', 0.6); b = h - 0.052; o = [lathe('body', [(0, 0), (r * 0.90, 0), (r * 0.97, 0.002), (r, 0.006), (r, b * 0.80), (r * 0.985, b * 0.85), (r * 0.90, b * 0.92), (r * 0.76, b * 0.975), (r * 0.70, b)], m, 96, close=False), lathe('ring', [(0, b), (r * 0.66, b), (r * 0.67, b + 0.001), (r * 0.67, b + 0.006), (0, b + 0.006)], s, 72), lathe('cap', [(0, b + 0.0065), (r * 0.79, b + 0.0065), (r * 0.82, b + 0.009), (r * 0.82, b + 0.030), (r * 0.78, b + 0.034), (0, b + 0.034)], k, 72), lathe('foot', [(r * 0.985, 0.0008), (r * 0.985, 0.0052), (r * 1.002, 0.0055), (r * 1.002, 0.0008)], s, 72, close=False)]
    P = [(math.cos(a) * r * 0.62, 0, b + 0.030 + math.sin(a) * 0.026) for a in np.linspace(0, math.pi, 30)]; o.append(tube('loop', P, 0.0042, k, 14, flat=1.5)); return group('bottle', o, at, (0, 0, turn))
def roller(at, r=0.070, h=0.33, color='#e2602f', turn=0.0):
    """A foam roller that stands on its end."""
    na, nz = 288, 180; a = np.linspace(0, 2 * np.pi, na, endpoint=False); z = np.linspace(0, h, nz); A, Z = np.meshgrid(a, z, indexing='xy'); q = lambda v, n, w: np.clip((0.5 - np.abs((v * n) % 1 - 0.5)) / w - 0.35, 0, 1); f = lambda v: v * v * (3 - 2 * v); k = np.floor(A / (2 * np.pi) * 9).astype(int) % 3; pad = np.where(k == 0, q(Z / h, 9, 0.16), np.where(k == 1, q(Z / h, 1, 0.02) * np.where(True, 1, 0), q(Z / h, 18, 0.24))) * q(A / (2 * np.pi), 9, 0.09); edge = np.clip(np.minimum(Z, h - Z) / 0.006, 0, 1); R = r - 0.006 + 0.006 * f(pad) - 0.004 * (1 - np.sqrt(np.clip(1 - (1 - edge) ** 2, 0, 1)))
    V = np.stack([R * np.cos(A), R * np.sin(A), Z], -1).reshape(-1, 3); m = rubber(color, 0.82); o = [mesh('foam', V, grid_faces(nz, na, close_v=True)[:, ::-1], m), lathe('core', [(r * 0.70, h * 0.02), (r * 0.70, h - 0.001), (r * 0.76, h), (r * 0.955, h)], rubber('#26272a', 0.7), 96, close=False)]; return group('roller', o, at, (0, 0, turn))
@mat
def sword(top='#2c4a30', pale='#8fa287', rim='#cfc77c'):
    """The leaf of a snake plant: pale bands across it, a yellow edge."""
    g = Graph('sword'); uv = g.uv(); v = g.abs(uv.y); t = g.attr('tone'); p = g.xyz(uv.x * 26.0 + t * 90.0, uv.y * 1.1, t * 31.0); n = g.noise(p, 1.0, 4, 0.72, 2.2, 0.7); f = g.noise(g.xyz(uv.x * 3.0, uv.y * 40.0, t * 9.0), 1.0, 2); c = g.mix(g.smooth(n, 0.44, 0.60), top, pale); c = g.mix(f * 0.25, c, '#1e3322'); c = g.mix(g.smooth(v + (f - 0.5) * 0.05, 0.80, 0.87), c, rim); return g.end(g.pbr(c, 0.40, 0.4, Normal=g.bump(f, 0.25, 0.0008), Subsurface_Weight=0.04, Subsurface_Radius=(0.003, 0.006, 0.002)))
def snake_plant(at, high=0.82, n=15, seed=3, pot=None, r=0.135, turn=0.0):
    rng = np.random.default_rng(seed); L = Heap(); z0 = 0.235
    for i in range(n):
        a = i * 2.4 + rng.uniform(-0.3, 0.3); q = math.sqrt((i + 0.4) / n) * r * 0.62; l = high * rng.uniform(0.55, 1.0) * (1.05 - 0.30 * i / n); w = rng.uniform(0.050, 0.066); lean = 0.05 + 0.20 * (i / n) + rng.uniform(-0.03, 0.05); d = np.array([math.cos(a) * lean, math.sin(a) * lean, 1.0]); b = a + rng.uniform(-0.9, 0.9)
        V, F, uv = leaf_data(l, w * 1.6, d, np.array([math.cos(b), math.sin(b), 0.0]), droop=rng.uniform(-0.05, 0.10), fold=rng.uniform(0.35, 0.60), wave=0.004, rng=rng, nu=26, nv=9, shape=[(0, 0.42), (0.12, 0.55), (0.35, 0.86), (0.60, 1.0), (0.80, 0.86), (0.92, 0.50), (0.98, 0.16), (1, 0.0)], twist=rng.normal(0, 0.7)); L.add(V + np.array([math.cos(a) * q, math.sin(a) * q, z0 - 0.01]), F, uv=uv, tone=np.full(len(V), rng.uniform(0, 1)))
    o = L.build('leaves', sword()); modify(o, 'SOLIDIFY', thickness=0.0032, offset=0.0); modify(o, 'SUBSURF', levels=1, render_levels=1); p = pot or clay('#cfd4cf', '#5f6864', 0.7, 0.7, 1.0, '#bcc3bd', 0.25); k = lathe('pot', [(0, 0), (r * 0.78, 0), (r * 0.82, 0.005), (r * 0.94, 0.09), (r, 0.20), (r, 0.262), (r * 0.985, 0.267), (r * 0.94, 0.267), (r * 0.915, 0.262), (r * 0.90, 0.22), (0, 0.22)], p, 128, wobble=0.0016, seed=5); e = lathe('soil', [(0, 0.236), (r * 0.5, 0.239), (r * 0.91, 0.228)], soil(), 64, close=False); return group('snake plant', [o, k, e], at, (0, 0, turn))
@mat
def rice_paper(color='#fbf5e8', through=0.62, seen=1.0):
    """seen: how bright a lit lamp looks in the picture itself. A photographer exposes for the paper, too, otherwise it would be only a white disc."""
    g = Graph('rice paper'); p = g.obj(); n = g.noise(g.vmath('SCALE', p, 38.0), 1.0, 4, 0.7, 2.4, 1.6); f = g.noise(g.mul(p, 260, 260, 900), 1.0, 2); c = g.mix(g.smooth(n, 0.42, 0.62) * 0.10 + f * 0.05, color, '#cdbfa2'); c = c if seen == 1 else g.mix(g.node('LightPath', 'Is Camera Ray'), c, g.mix(1 - seen, c, '#000000')); d = g.node('BsdfDiffuse', 0, None, Color=c); t = g.node('BsdfTranslucent', 0, None, Color=c); return g.end(g.blend(through, d, t))
def lantern(at, r=0.225, ceiling=2.9, on=0.0, kelvin=2700, ribs=24):
    """A round lamp of paper that hangs from the ceiling. at: its middle."""
    a = np.linspace(-1.34, 1.34, ribs * 10 + 1); k = np.abs(np.sin(np.linspace(0, ribs * np.pi, len(a)))); R = r - 0.0026 * k; P = [(math.cos(b) * q, math.sin(b) * q * 0.94) for b, q in zip(a, R)]; o = [lathe('paper', P, rice_paper(seen=0.06 if on else 1.0), 160, close=False, wobble=0.004, seed=3)]; b = metal('#1a1b1d', 0.45); H = Heap(); c = np.linspace(0, 2 * np.pi, 97)
    for i in range(ribs + 1): q = -1.34 + 2.68 * i / ribs; H.add(*tube_data([(math.cos(j) * math.cos(q) * (r - 0.0009), math.sin(j) * math.cos(q) * (r - 0.0009), math.sin(q) * r * 0.94) for j in c], 0.0009, 6, caps=False))
    o.append(H.build('ribs', raw_wood())); top = math.sin(1.34) * r * 0.94; o += [tube('cord', [(0, 0, 0.05), (0, 0, top), (0, 0, ceiling - at[2])], 0.0026, b, 10), tube('socket', [(0, 0, 0.035), (0, 0, 0.09)], 0.018, b, 24)]
    for j in (0.3, 0.3 + math.pi): o.append(tube('wire', [(0, 0, top + 0.004), (math.cos(j) * math.cos(1.34) * r, math.sin(j) * math.cos(1.34) * r, top)], 0.0012, b, 8))
    o.append(lathe('bulb', [(0, -0.055), (0.018, -0.051), (0.030, -0.034), (0.034, -0.012), (0.029, 0.010), (0.017, 0.030), (0, 0.036)], glow(warmth(kelvin), on / (4 * math.pi * math.pi * 0.032 * 0.032)) if on else lacquer('#f7f5ef', 0.25), 40)); return group('lantern', o, at)
def bib(at, number='1842', w=0.212, h=0.165, band='#c8472f', seed=2):
    """The number of a race on thin fleece, hung on two pegs by its holes. at: the middle of its upper edge."""
    nx, nz = 60, 46; u, v = np.meshgrid(np.linspace(-0.5, 0.5, nx), np.linspace(0, 1, nz), indexing='ij'); rng = np.random.default_rng(seed); ph = rng.uniform(0, 7, 4); depth = lambda u, v: -0.004 - 0.010 * v * (1 - v) * 2 - 0.0035 * np.sin(u * 9 + ph[0]) * v - 0.006 * np.cos(u * math.pi) * (1 - v) ** 3 - 0.004 * v ** 2 * np.sin(u * 5 + ph[1]); sag = lambda u, v: -0.0045 * np.cos(u * math.pi) * (1 - v) ** 2; at_ = lambda u, v, off: np.stack([u * w, depth(u, v) - off, -v * h + sag(u, v)], -1)
    m = paper('#f6f5f1', 0.75); o = [mesh('fleece', at_(u, v, 0).reshape(-1, 3), grid_faces(nx, nz), m)]; modify(o[0], 'SOLIDIFY', thickness=0.0003); lay = lambda name, u0, u1, v0, v1, c, off=0.0004, n=24: o.append(mesh(name, at_(*np.meshgrid(np.linspace(u0, u1, n), np.linspace(v0, v1, 8), indexing='ij'), off).reshape(-1, 3), grid_faces(n, 8), paper(c, 0.6)))
    lay('band', -0.5, 0.5, 0.0, 0.205, band, n=60); lay('foot', -0.5, 0.5, 0.90, 0.93, band, n=60)
    c = bpy.data.curves.new('number', 'FONT'); c.body = number; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.size = 0.090; c.offset = 0.0016; c.space_character = 1.02; c.resolution_u = 5; t = bpy.data.objects.new('number', c); link(t); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(t.evaluated_get(dg)); bpy.data.objects.remove(t); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.012], cuts=3); bm.to_mesh(me); bm.free(); co = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); co -= (co.min(0) + co.max(0)) / 2; U, V_ = co[:, 0] / w, 0.555 - co[:, 1] / h; me.vertices.foreach_set('co', at_(U, V_, 0.0007).astype(np.float32).ravel()); me.materials.clear(); me.materials.append(paper('#1d1f22', 0.6)); q = bpy.data.objects.new('number', me); link(q); o.append(q)
    for s in (-1, 1): p = at_(np.array(s * 0.095 / w), np.array(0.055), 0.0002); k = lathe('hole', [(0, 0), (0.0030, 0), (0.0042, 0)], paper('#d9d6cc'), 20, close=False); place(k, p, (90, 0, 0)); o.append(k)
    return group('bib', o, at)
