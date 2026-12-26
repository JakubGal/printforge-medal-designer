# The pictures of a room: a quick draft, or all that the page needs.
#   -- draft [evening] [wide=1200] [n=64]
#   -- final [evening] [wide=2880] [n=320]     the photograph, the light on the bare wall, how much of all light the wall gives back, the mask of the wall, the lamps
#   -- near [evening]                          the part near the pieces once more, much finer (near=(x0, z0, x1, z1), fine=pixels in a mm)
from kit import *
import json

def wall_paint(back):
    """The wall as the camera sees it is always white; `back` is how much of the light it really gives back into the room."""
    g = Graph('wall paint'); see = g.node('LightPath', 'Is Camera Ray'); return g.end(g.node('BsdfDiffuse', 0, None, Color=g.mix(see, (back, back, back, 1), (0.8, 0.8, 0.8, 1)), Roughness=0.0))
def probe(path, at, wall, N=128, w=192, n=(0, -1, 0), round_=False):
    """All light that reaches a spot on the wall, as a few points in the room: [x, y, z, r, g, b, size] in metres. Every point stands for the same amount of light.
    n: where the piece looks; round_: also what comes from behind, for a piece that stands free."""
    s = bpy.context.scene; c = bpy.data.cameras.new('probe'); o = bpy.data.objects.new('probe', c); link(o); old = s.camera; s.camera = o; c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; o.location = at; o.rotation_euler = (math.pi / 2, 0, math.pi); c.clip_start = 0.01; h = w // 2
    areas = [q for q in bpy.data.objects if q.type == 'LIGHT' and q.data.type == 'AREA']
    for q in areas: q.visible_camera = True
    quality(1024, 0.0, denoise=True); shoot(path + '-probe.exr', w, h); s.camera = old; bpy.context.view_layer.update()
    for q in areas: q.visible_camera = False
    planes = [(q.matrix_world.inverted(), q.data.size / 2, q.data.size_y / 2) for q in areas]
    L = np.load(path + '-probe.npy')[..., :3].astype(float); v, u = np.meshgrid((np.arange(h) + 0.5) / h, (np.arange(w) + 0.5) / w, indexing='ij'); th = (0.5 - v) * np.pi; ph = (u - 0.5) * 2 * np.pi      # the middle of the picture looks away from the wall
    D = np.stack([-np.sin(ph) * np.cos(th), -np.cos(ph) * np.cos(th), np.sin(th)], -1); dw = np.cos(th) * (np.pi / h) * (2 * np.pi / w); dg = bpy.context.evaluated_depsgraph_get(); far = np.zeros((h, w)); eye = Vector(at); cosn = np.clip(D @ np.array(n, dtype=float), 0, None)
    for j in range(h):
        for i in range(w):
            d = Vector(D[j, i])
            if d.y > -0.02 and not round_: continue
            hit, p, *_ = s.ray_cast(dg, eye, d); best = (p - eye).length if hit else 9.0
            for m, a, b in planes:      # lamps with a surface
                e0 = m @ eye; e1 = m.to_3x3() @ d; q = -e0.z / e1.z if abs(e1.z) > 1e-6 else -1; k = e0 + e1 * q
                if 0 < q < best and abs(k.x) <= a and abs(k.y) <= b: best = q
            far[j, i] = best
    E = L.max(-1) * dw * (cosn * 0.8 + 0.2) * (far > 0); E[far > 0] += E.sum() * 1e-7; cells = [(0, h, 0, w)]
    while len(cells) < N:      # always cut the part with the most light into two halves of equal light
        k = max(range(len(cells)), key=lambda q: E[cells[q][0]:cells[q][1], cells[q][2]:cells[q][3]].sum() * ((cells[q][1] - cells[q][0]) * (cells[q][3] - cells[q][2]) > 1)); a, b, c0, d0 = cells.pop(k); e = E[a:b, c0:d0]; tall = (b - a) > (d0 - c0) * max(0.15, math.cos((0.5 - (a + b) / 2 / h) * math.pi)); m = np.cumsum(e.sum(1 if tall else 0)); q = int(np.clip(np.searchsorted(m, m[-1] / 2) + 1, 1, len(m) - 1)); cells += [(a, a + q, c0, d0), (a + q, b, c0, d0)] if tall else [(a, b, c0, c0 + q), (a, b, c0 + q, d0)]
    out = []; P = np.array(at) + D * far[..., None]
    for a, b, c0, d0 in cells:
        cos = cosn[a:b, c0:d0]; g = E[a:b, c0:d0] * cos; side = round_ and g.sum() < E[a:b, c0:d0].sum() * 0.25; g = E[a:b, c0:d0] if side else g
        if g.sum() <= 0: continue
        f = g / g.sum(); p = (P[a:b, c0:d0] * f[..., None]).sum((0, 1)); v = p - np.array(at); v /= np.linalg.norm(v); col = (L[a:b, c0:d0] * (dw[a:b, c0:d0] * (1.0 if side else cos))[..., None]).sum((0, 1)) / (1.0 if side else max(float(v @ np.array(n, dtype=float)), 0.03)); r = math.sqrt((((P[a:b, c0:d0] - p) ** 2).sum(-1) * f).sum()); out.append([*p, *col, r])
    for q in [q for q in bpy.data.objects if q.type == 'LIGHT' and q.data.type == 'SUN']:      # no camera sees the sun itself; where it shines on this spot, it comes as four more points far away
        d = q.matrix_world.to_3x3() @ Vector((0, 0, 1)); d.normalize(); free = not s.ray_cast(dg, eye, d, distance=8.0)[0]; print('the sun shines there:', free)
        if free: p = eye + d * 8.0; out += [[*p, *(q.data.energy * q.data.color[i] / 4 for i in range(3)), 8.0 * math.tan(q.data.angle / 2)]] * 4
    out.sort(key=lambda q: -max(q[3:6])); print(f'lights {len(out)}; light on the wall there', np.round(sum(np.array(q[3:6]) * max(0, float((np.array(q[:3]) - at) @ np.array(n, dtype=float)) / np.linalg.norm(np.array(q[:3]) - at)) for q in out) * 0.8 / math.pi, 3)); return out

def mask(wall, tb, path, W, H):
    """Red: the wall can be seen; green: the top of the table. Nothing can be rendered in this scene afterwards."""
    s = bpy.context.scene; g = Graph('on'); on = g.end(g.node('Emission', 0, None, Color=(1, 0, 0, 1), Strength=1.0)); g = Graph('table'); green = g.end(g.node('Emission', 0, None, Color=g.xyz(0.0, g.math('GREATER_THAN', g.part(g.node('NewGeometry', 'Normal'), 2), 0.7), 0.0), Strength=1.0)); g = Graph('off'); off = g.end(g.node('Emission', 0, None, Color=(0, 0, 0, 1), Strength=0.0)); wall.data.materials.clear(); wall.data.materials.append(on)
    for o in [o for o in bpy.data.objects if o.type in ('MESH', 'CURVES', 'CURVE') and o != wall]:
        if hasattr(o.data, 'materials'):
            for i in range(max(1, len(o.data.materials))):
                m = green if tb and o.name == tb.get('name', 'top') else off
                if len(o.data.materials) <= i: o.data.materials.append(m)
                else: o.data.materials[i] = m
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0; quality(96, 0.0, bounces=0, denoise=False); shoot(path, W, H)
def main(R, build):
    arg = sys.argv[sys.argv.index('--') + 1:]; val = {a.split('=')[0]: float(a.split('=')[1]) for a in arg if '=' in a}; mood = 'evening' if 'evening' in arg else 'day'
    t = time.time(); fresh(); gpu(); wall = build(mood); s = bpy.context.scene; print(f'built in {time.time() - t:.0f} s; {sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH") / 1e6:.2f} million faces', flush=True)
    x0, z0, x1, z1 = R['frame']; W = int(val.get('wide', 1200 if 'draft' in arg else 2880)); H = round(W * (z1 - z0) / (x1 - x0)); n = int(val.get('n', 64 if 'draft' in arg else 320)); camera(R['eye'], R['frame'], dof=R.get('dof')); name = f"{OUT}/{R['name']}-{mood}"; low = (720, round(720 * H / W))
    if 'draft' in arg: quality(n, 0.03); shoot(name + '-draft.exr', W, H); return
    wall.data.materials.clear(); wall.data.materials.append(wall_paint(0.8))
    if 'near' in arg:
        x0, z0, x1, z1 = R['near']; W = round((x1 - x0) * 1000 * R['fine']); H = round((z1 - z0) * 1000 * R['fine']); camera(R['eye'], R['near'], dof=R.get('dof')); quality(n, 0.01); shoot(name + '-near.exr', W, H)
        if mood == 'day': mask(wall, R.get('table'), name + '-near-mask.exr', W, H)
        return
    if 'probe' not in arg: quality(n, 0.01); shoot(name + '-white.exr', W, H)
    lights = probe(name, (*R.get('probe', (0.0, -0.03, 1.5)),), wall); tb = R.get('table'); more = {}
    if tb: a = rad(12); at = (tb['at'][0], tb['at'][1], tb['z'] + (0.05 if tb.get('lies') else 0.13)); more = dict(table=tb, probe2=at, lights2=probe(name + '-table', at, wall, n=(0, 0, 1) if tb.get('lies') else (0, -math.cos(a), math.sin(a)), round_=True))      # what lies on the table looks up, what stands there looks into the room
    if 'probe' in arg: json.dump(dict(lights=lights, **more), open(name + '.json', 'w')); return
    quality(256, 0.0); others = [o for o in bpy.data.objects if o.type in ('MESH', 'CURVES', 'CURVE') and o != wall]; black = wall_paint(0.0); small = R.get('small')
    for o in others: o.visible_camera = False
    shoot(name + '-bare.exr', *low); wall.data.materials[0] = black; shoot(name + '-bare0.exr', *low)
    for o in others: o.visible_camera = True
    shoot(name + '-black.exr', *low); json.dump(dict(eye=R['eye'], frame=R['frame'], size=[W, H], lights=lights, wall=R['wall'], probe=R.get('probe', (0.0, -0.03, 1.5)), big=R.get('big'), **more), open(name + '.json', 'w'))
    if mood == 'day' or 'mask' in arg: mask(wall, tb, name.replace('-evening', '-day') + '-mask.exr', W, H)
