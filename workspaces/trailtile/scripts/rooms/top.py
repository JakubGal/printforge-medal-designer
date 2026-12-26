# The desk once more, seen from a little above, for pieces that lie on it like the model of an architect: free oak in the middle, the lamp on the left, sun from the front left.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from things import *
from passes import *

@mat
def scale():
    """A ruler of light wood with a line for every mm, longer ones every 5 and 10."""
    g = Graph('scale'); p = g.obj(); mm = p.x * 1000.0; tick = lambda every, wide: 1.0 - g.smooth(g.abs(g.fract(mm / every + 0.5) - 0.5) * every, wide * 0.5, wide * 0.5 + 0.05); y = p.y * 1000.0 + 15.0      # y: mm from the lower edge
    on = g.max(g.max(tick(1.0, 0.16) * g.math('LESS_THAN', y, 4.0), tick(5.0, 0.2) * g.math('LESS_THAN', y, 5.6)), tick(10.0, 0.24) * g.math('LESS_THAN', y, 7.4)); inside = g.math('LESS_THAN', g.abs(mm), 150.4); up = g.math('GREATER_THAN', g.part(g.node('NewGeometry', 'Normal'), 2), 0.5)
    n = g.noise(g.mul(p, 9, 500, 500), 1.0, 3, 0.6); return g.end(g.pbr(g.mix(on * inside * up * 0.9, g.mix(n, '#e2c290', '#cfa66c'), '#2a2420'), 0.38, 0.4, Coat_Weight=0.35, Coat_Roughness=0.2))
def ruler(at, rot):
    return box('ruler', (0.312, 0.030, 0.0030), scale(), at, 0.0008, 2, (0, 0, rot))
def build(mood='day'):
    night = mood == 'evening'; X = -1.75; wall = plate('wall', [(X, 0, 0), (2.6, 0, 0), (2.6, 0, 2.7), (X, 0, 2.7)], paint()); white = paint('#ffffff', 0.82); hole = (-0.55, 0.80, -2.25, 2.45); wall_with_hole('left', X, 0, -4.6, 2.7, hole, white); plate('right', [(2.6, 0, 0), (2.6, -4.6, 0), (2.6, -4.6, 2.7), (2.6, 0, 2.7)], white); plate('ceiling', [(X - 0.3, 0.2, 2.7), (2.8, 0.2, 2.7), (2.8, -4.8, 2.7), (X - 0.3, -4.8, 2.7)], paint('#ffffff', 0.85)); plate('behind', [(X, -4.6, 0), (2.6, -4.6, 0), (2.6, -4.6, 2.7), (X, -4.6, 2.7)], paint('#ffffff', 0.62)); window_frame(X, hole, cols=2)
    floor_boards(X - 0.05, 2.6, -4.6, 0.02, oak('#b98d5f', '#8a6239', 0.38), 0.14, 0, 5); skirting(X, 2.6); H = 0.745; desk((0.0, -0.012, 0), 1.60, 0.70)
    desk_lamp((-0.47, -0.235, H), -14, on=9 if night else 0); cable([(-0.52, -0.17, H + 0.006), (-0.545, -0.06, H + 0.0035), (-0.53, -0.011, H + 0.004), (-0.53, -0.006, H - 0.10), (-0.52, -0.012, 0.52)])
    standing_books((0.435, -0.03, H), [(0.17, 0.235, 0.026, '#3b4d57'), (0.15, 0.215, 0.018, '#c9bca4'), (0.165, 0.24, 0.031, '#7d4632'), (0.14, 0.205, 0.015, '#59654d'), (0.15, 0.22, 0.022, '#d8d0c0')], 3); pilea((0.645, -0.255, H), 4)
    map_sheet((-0.505, -0.500, H), 11); notebook((-0.435, -0.492, H + 0.0085), 21, pen=False); mug((0.350, -0.345, H), clay('#c9d0cd', '#5c6665', 0.6, 0.5), turn=32); pencil_cup((0.335, -0.115, H))
    ruler((0.010, -0.606, H), 3.0); p = pencil(0.172, '#c8452f'); place(p, (0.297, -0.520, H + 0.0036), (-90, 0, 56)); q = pencil(0.131, '#2f4a5e'); place(q, (0.350, -0.612, H + 0.0036), (-90, 0, 82))
    s = bpy.context.scene
    if not night:
        lamp('AREA', 'sky', (X - 0.3, -1.40, 1.62), 66, (0.94, 0.98, 1.0), 1.75, 1.9, rot=(0, -90, 0)); lamp('AREA', 'room', (0.4, -4.45, 1.5), 17, (1.0, 0.97, 0.93), 3.0, 1.9, rot=(90, 0, 0)); a, e = rad(23), rad(36); d = np.array([math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), -math.sin(e)]); lamp('SUN', 'sun', (-6, 0, 5), 3.0, (1.0, 0.91, 0.78), to=(np.array([-6, 0, 5]) + d).tolist(), angle=2.2)
        s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.86, 1.0, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.4
    else:
        lamp('AREA', 'sky', (X - 0.3, -1.40, 1.62), 2.2, (0.33, 0.52, 1.0), 1.75, 1.9, rot=(0, -90, 0)); lamp('POINT', 'room lamp', (1.7, -3.6, 1.8), 38, warmth(2700), radius=0.16); lamp('POINT', 'other lamp', (-0.9, -4.0, 1.6), 24, warmth(2700), radius=0.14); s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.09, 0.2, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.4
    return wall

ROOM = dict(name='top', eye=(0.0, -1.62, 1.56), frame=(-0.95, -0.12, 0.95, 1.62), big=(-0.95, 0.03, 0.95, 1.34), wall=(-1.75, 0.0, 2.6, 2.7), probe=(0.0, -0.03, 1.10), table=dict(z=0.745, at=(0.0, -0.36), free=(-0.30, 0.30), deep=0.70, lies=True), near=(-0.52, 0.20, 0.52, 0.93), fine=2.3)
if __name__ == '__main__': main(ROOM, build)
