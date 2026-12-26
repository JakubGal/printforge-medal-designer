# The desk: an oak table by a wall, morning light from the left. The piece stands on it or hangs above it.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from things import *
from passes import *

def build(mood='day'):
    night = mood == 'evening'; X = -1.75; wall = plate('wall', [(X, 0, 0), (2.6, 0, 0), (2.6, 0, 2.7), (X, 0, 2.7)], paint()); white = paint('#ffffff', 0.82); hole = (-0.35, 0.80, -1.95, 2.35); wall_with_hole('left', X, 0, -4.6, 2.7, hole, white); plate('right', [(2.6, 0, 0), (2.6, -4.6, 0), (2.6, -4.6, 2.7), (2.6, 0, 2.7)], white); plate('ceiling', [(X - 0.3, 0.2, 2.7), (2.8, 0.2, 2.7), (2.8, -4.8, 2.7), (X - 0.3, -4.8, 2.7)], paint('#ffffff', 0.85)); plate('behind', [(X, -4.6, 0), (2.6, -4.6, 0), (2.6, -4.6, 2.7), (X, -4.6, 2.7)], paint('#ffffff', 0.62)); window_frame(X, hole, cols=2)
    floor_boards(X - 0.05, 2.6, -4.6, 0.02, oak('#b98d5f', '#8a6239', 0.38), 0.14, 0, 5); skirting(X, 2.6); H = 0.745; desk((0.0, -0.012, 0))
    desk_lamp((-0.55, -0.24, H), 8, on=11 if night else 0); cable([(-0.60, -0.17, H + 0.006), (-0.615, -0.06, H + 0.0035), (-0.60, -0.011, H + 0.004), (-0.60, -0.006, H - 0.10), (-0.575, -0.012, 0.52), (-0.60, -0.03, 0.40), (-0.60, -0.035, 0.335), (-0.60, -0.018, 0.30)]); socket((-0.60, 0, 0.30))
    standing_books((0.40, -0.03, H), [(0.17, 0.235, 0.026, '#3b4d57'), (0.15, 0.215, 0.018, '#c9bca4'), (0.165, 0.24, 0.031, '#7d4632'), (0.14, 0.205, 0.015, '#59654d'), (0.15, 0.22, 0.022, '#d8d0c0')], 3); pilea((0.605, -0.285, H), 4)
    pencil_cup((0.345, -0.235, H)); map_sheet((-0.155, -0.50, H), 9); notebook((-0.10, -0.485, H + 0.0085), 24, pen=True); mug((0.30, -0.47, H), clay('#c9d0cd', '#5c6665', 0.6, 0.5), turn=25)
    s = bpy.context.scene
    if not night:
        lamp('AREA', 'sky', (X - 0.3, -1.15, 1.58), 62, (0.94, 0.98, 1.0), 1.7, 1.8, rot=(0, -90, 0)); lamp('AREA', 'room', (0.4, -4.45, 1.5), 15, (1.0, 0.97, 0.93), 3.0, 1.9, rot=(90, 0, 0)); lamp('SUN', 'sun', (-6, 0, 5), 2.6, (1.0, 0.89, 0.74), to=(-6 + 1.0, -0.16, 5 - 0.60), angle=1.2)
        s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.86, 1.0, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.4
    else:
        lamp('AREA', 'sky', (X - 0.3, -1.15, 1.58), 2.2, (0.33, 0.52, 1.0), 1.7, 1.8, rot=(0, -90, 0)); lamp('POINT', 'room lamp', (1.7, -3.6, 1.8), 36, warmth(2700), radius=0.16); lamp('POINT', 'other lamp', (-0.9, -4.0, 1.6), 20, warmth(2700), radius=0.14); s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.09, 0.2, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.4
    return wall

ROOM = dict(near=(-0.44, 0.56, 0.48, 1.16), fine=2.2, name='desk', eye=(0.0, -2.75, 1.20), frame=(-1.0, -0.25, 1.0, 2.0), big=(-1.0, 0.12, 1.0, 2.0), wall=(-1.75, 0.0, 2.6, 2.7), probe=(0.0, -0.03, 1.40), table=dict(z=0.745, at=(0.0, -0.20), free=(-0.36, 0.31), deep=0.67))
if __name__ == '__main__': main(ROOM, build)
