# The first picture of the site: near the wall, so that the pieces are large. The left two fifths stay plain wall, for the headline; below only the back of the sofa with its cushions.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from things import *
from passes import *

def build(mood='day'):
    X = -2.95; R = 3.4     # the wall with the window, outside the picture. The window is high and near the wall, so that its light falls low over the pieces
    wall = plate('wall', [(X, 0, 0), (R, 0, 0), (R, 0, 2.75), (X, 0, 2.75)], paint()); white = paint('#ffffff', 0.82); hole = (-0.36, 0.80, -2.30, 2.62); wall_with_hole('left', X, 0, -6.4, 2.75, hole, white)
    plate('right', [(R, 0, 0), (R, -6.4, 0), (R, -6.4, 2.75), (R, 0, 2.75)], white); plate('ceiling', [(X - 0.3, 0.2, 2.75), (R + 0.2, 0.2, 2.75), (R + 0.2, -6.6, 2.75), (X - 0.3, -6.6, 2.75)], paint('#ffffff', 0.85)); plate('behind', [(X, -6.4, 0), (R, -6.4, 0), (R, -6.4, 2.75), (X, -6.4, 2.75)], paint('#ffffff', 0.7)); window_frame(X, hole, cols=2)
    floor_boards(X - 0.1, R, -6.4, 0.02, oak('#c9a273', '#a37a4c', 0.36), 0.158, 1); skirting(X, R)
    sx = 0.80; fetch('sofa', (sx, -0.035, 0)); fetch('dressing', (sx, -0.035, 0)); rug(-0.5, 2.5, -2.75, -0.42, boucle('#ece5d8', '#c2b7a4', 0.010, 0.006, lines='#8a7a66', contrast=0.8))
    px, py = 1.52, -0.42; seen = lambda x, y: (x + px) * 4.6 / (4.6 + (y + py)); fig((px, py, 0), 2.05, 11, turn=0.9, size=0.33, lean=1.5, keep=lambda x, y, z: y + py < -0.03 and seen(x, y) > 1.17 and (1.30 < z < 1.47 or 1.66 < z < 1.83))
    curtain((X + 0.09, -0.14, 0), 0.36, 2.62, sheer('#f1ebdf', 0.45), 5, 0.036, 4); curtain((X + 0.09, -2.2, 0), 0.5, 2.62, sheer('#f1ebdf', 0.45), 6, 0.036, 9)
    s = bpy.context.scene; lamp('AREA', 'sky', (X - 0.3, -1.33, 1.78), 165, (0.95, 0.98, 1.0), 2.1, 2.0, rot=(0, -90, 0)); lamp('AREA', 'room', (0.8, -6.2, 1.6), 17, (1.0, 0.975, 0.94), 3.4, 2.0, rot=(90, 0, 0)); lamp('SUN', 'sun', (-6, 0, 5), 3.0, (1.0, 0.90, 0.76), to=(-6 + 1.0, -0.42, 5 - 0.92), angle=0.9)
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.86, 1.0, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.35
    return wall

ROOM = dict(name='hero', eye=(0.0, -4.6, 1.30), frame=(-1.16, 0.62, 1.40, 2.12), wall=(-2.95, 0.0, 3.4, 2.75), probe=(0.668, -0.03, 1.5))
if __name__ == '__main__': main(ROOM, build)
