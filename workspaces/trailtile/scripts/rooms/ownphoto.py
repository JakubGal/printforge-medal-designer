# Two photos of a wall as a phone takes them, for testing "My own wall": from the front and from the side. Prints where known corners lie in them.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from things import *
from passes import *
from bpy_extras.object_utils import world_to_camera_view
import json
L = lambda h: tuple(((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (1, 3, 5)) + (1.0,)
fresh(); gpu(); X, R = -2.4, 3.2; green = paint(L('#a9b39d')); wall = plate('wall', [(X, 0, 0), (R, 0, 0), (R, 0, 2.62), (X, 0, 2.62)], green); white = paint('#ffffff', 0.82); hole = (-0.7, 0.45, -2.9, 2.35); wall_with_hole('left', X, 0, -5.4, 2.62, hole, white)
plate('right', [(R, 0, 0), (R, -5.4, 0), (R, -5.4, 2.62), (R, 0, 2.62)], white); plate('ceiling', [(X - 0.3, 0.2, 2.62), (R + 0.2, 0.2, 2.62), (R + 0.2, -5.6, 2.62), (X - 0.3, -5.6, 2.62)], paint('#ffffff', 0.85)); plate('behind', [(X, -5.4, 0), (R, -5.4, 0), (R, -5.4, 2.62), (X, -5.4, 2.62)], paint('#ffffff', 0.7)); window_frame(X, hole, cols=2)
floor_boards(X - 0.1, R, -5.4, 0.02, oak('#b98c5c', '#8f6539', 0.36), 0.14, 2); skirting(X, 1.36); fetch('sofa', (-0.55, -0.035, 0)); fetch('dressing', (-0.55, -0.035, 0))
w = lacquer('#efece4', 0.4); box('leaf', (0.80, 0.03, 1.97), w, (1.85, -0.004, 0), 0.003)      # a door, 80 x 197 cm
for x in (1.85 - 0.44, 1.85 + 0.44): box('case', (0.075, 0.03, 2.05), w, (x, -0.012, 0), 0.004)
box('top_', (0.955, 0.03, 0.075), w, (1.85, -0.012, 1.975), 0.004)
for z, h in ((0.14, 0.80), (1.08, 0.76)): box('panel', (0.56, 0.012, h), w, (1.85, -0.022, z), 0.005)
for s in (-1, 1): box('fr', (0.02, 0.025, 0.70), black_oak(), (0.86 + s * 0.24, -0.013, 1.20), 0.002)      # a picture, 50 x 70 cm
for z in (1.20, 1.88): box('fr', (0.50, 0.025, 0.02), black_oak(), (0.86, -0.013, z), 0.002)
box('sheet', (0.46, 0.004, 0.66), paint(L('#e9e2d2')), (0.86, -0.008, 1.22), 0.0005); box('ink', (0.26, 0.001, 0.36), paint(L('#b9755a')), (0.86, -0.0105, 1.37), 0.0002)
lamp('AREA', 'sky', (X - 0.3, -1.8, 1.45), 120, (0.93, 0.975, 1.0), 2.4, 2.1, rot=(0, -90, 0)); lamp('AREA', 'room', (0.8, -5.2, 1.6), 30, (1.0, 0.95, 0.88), 3.0, 2.0, rot=(90, 0, 0)); s = bpy.context.scene; s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.86, 1.0, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.4
KNOWN = dict(door=[(1.45, 1.97), (2.25, 1.97), (2.25, 0.0), (1.45, 0.0)], frame=[(0.61, 1.90), (1.11, 1.90), (1.11, 1.20), (0.61, 1.20)], square=[(-0.75, 1.70), (-0.45, 1.70), (-0.45, 1.40), (-0.75, 1.40)]); out = {}
for name, eye, to in (('front', (0.35, -3.35, 1.45), (0.35, 0.0, 1.45)), ('side', (-1.75, -2.45, 1.50), (0.55, 0.0, 1.30))):
    c = look(eye, to, 25.95); s.render.resolution_x, s.render.resolution_y = 2048, 1536; bpy.context.view_layer.update(); out[name] = {k: [[round(q.x, 5), round(1 - q.y, 5)] for q in (world_to_camera_view(s, c, Vector((x, 0, z))) for x, z in v)] for k, v in KNOWN.items()}; quality(160, 0.02); shoot(f'{OUT}/own-{name}.exr', 2048, 1536)
json.dump(out, open(f'{OUT}/own.json', 'w')); print(json.dumps(out))
