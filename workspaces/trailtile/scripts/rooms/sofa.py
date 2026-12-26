# The sofa: a soft low one for two or three, its cushions filled by real pressure so that they crease like cloth.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stuff import *
arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; fast = 'fast' in arg; fresh(); gpu(); random.seed(4); np.random.seed(4)
W, D, ARM, SEAT, BACK, LEG = 2.16, 0.92, 0.15, 0.44, 0.79, 0.13; cell = 0.026 if fast else 0.015
cream = fabric('#e2dccf', '#cec5b5', 0.0026, 0.35, 1.0, mottle=0.09, relief=1.4)
def pinned(o, f):
    """Corners of the cloth that stay where they are, because one never sees them; f(x, y, z) in the object's own metres."""
    g = o.vertex_groups.new(name='pin'); ids = [v.index for v in o.data.vertices if f(*v.co)]; g.add(ids, 1.0, 'REPLACE'); return 'pin'
def soft_box(name, size, at, r=0.03, puff=4.0, shrink=-0.012, rot=(0, 0, 0), bend=1.2, stiff=30, grav=0.0, hit=True, hold=None):
    """at: the middle of its foot. Gives the cloth and its seams."""
    o, seams = block_mesh(name, size, cell, cream, r); place(o, (at[0], at[1], at[2] + size[2] / 2), rot); bpy.context.view_layer.update(); cloth(o, 440 * cell ** 2, stiff, bend, 6, puff, shrink, 7, grav, gap=0.003, hit=hit, pin=pinned(o, hold) if hold else ''); return o, seams
base, _ = block_mesh('base', (W - 0.02, D - 0.03, 0.20), 0.04, cream, 0.022); place(base, (0, -D / 2, LEG + 0.10)); inner = W - 2 * ARM
# arms and back: cloth over a firm filling, only a little round
firm = [soft_box(f'arm{s}', (ARM + 0.01, D, 0.60 - LEG), (s * (W / 2 - ARM / 2), -D / 2, LEG), 0.035, 3.0, -0.012, stiff=60, bend=8, hit=False, hold=lambda x, y, z: z < -0.232) for s in (-1, 1)]
firm += [soft_box('rest', (inner + 0.01, 0.17, BACK - LEG - 0.06), (0, -0.09, LEG), 0.04, 3.0, -0.012, stiff=60, bend=8, hit=False, hold=lambda x, y, z: z < -0.29)]
settle(16); hard = [base] + [p[0] for p in firm]
for o in hard: solid(o, 0.003, 14)
# seat cushions, then back cushions that lean on the rest
sw = inner / 2 - 0.002; seats = [soft_box(f'seat{s}', (sw, D - 0.17, 0.165), (s * (inner / 4), -(D - 0.17) / 2 - 0.170, LEG + 0.205), 0.035, 7.0, -0.026, grav=0.5, hold=lambda x, y, z: z < -0.08 and y > -0.30) for s in (-1, 1)]
settle(30)
for o in hard + [p[0] for p in seats]: solid(o, 0.003, 16)
backs = [soft_box(f'lean{s}', (sw + 0.002, 0.18, 0.45), (s * (inner / 4), -0.278, SEAT + 0.040), 0.06, 11.0, -0.042, rot=(-10, 0, s * 0.8), grav=0.35, stiff=24, bend=1.0, hold=lambda x, y, z: y > 0.085 and abs(x) < sw / 2 - 0.14 and abs(z) < 0.13) for s in (-1, 1)]
settle(40); cords = []; still = firm + seats + backs
for o, seams in still:
    m = modify(o, 'SMOOTH', factor=0.5, iterations=2); apply_all(o)
    if o.name.startswith(('seat', 'lean')): cords.append(piping(o, seams, 0.0036, cream, 0.001))
    modify(o, 'SUBSURF', levels=1, render_levels=1)
feet = [lathe('foot', [(0, 0), (0.0225, 0), (0.024, 0.005), (0.031, LEG + 0.004), (0, LEG + 0.004)], black_oak(), 32, (x * (W / 2 - 0.13), y, 0)) for x in (-1, 1) for y in (-0.10, -D + 0.10)]
store('sofa', [base] + [o for o, _ in still] + cords + feet)
if 'show' in arg:
    studio(); lamp('AREA', 'front', (0, -4, 2.6), 30, (1, 0.98, 0.95), 2, 2, to=(0, 0, .5)); look((-0.9, -3.4, 1.25), (0.0, -0.45, 0.42), 42); quality(48 if fast else 96, 0.03); shoot(OUT + '/sofa.exr', 1200, 700)
