# The hallway: an oak sideboard under a calm wall, a door on the left, light from a tall window on the right. The pieces hang above the sideboard or stand on it.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run_things import *
from passes import *

def build(mood='day'):
    night = mood == 'evening'; X0, X1, Y, Z = -2.3, 2.1, -5.2, 2.62; wall = plate('wall', [(X0, 0, 0), (X1, 0, 0), (X1, 0, Z), (X0, 0, Z)], paint()); white = paint('#ffffff', 0.82); hole = (-0.72, 0.30, -2.55, 2.36); wall_with_hole('right', X1, 0, Y, Z, hole, white, side=1); window_frame(X1, hole, side=1, cols=2, rows=2); plate('left', [(X0, 0, 0), (X0, Y, 0), (X0, Y, Z), (X0, 0, Z)], white); plate('ceiling', [(X0 - 0.2, 0.2, Z), (X1 + 0.2, 0.2, Z), (X1 + 0.2, Y - 0.2, Z), (X0 - 0.2, Y - 0.2, Z)], paint('#ffffff', 0.85)); plate('behind', [(X0, Y, 0), (X1, Y, 0), (X1, Y, Z), (X0, Y, Z)], paint('#ffffff', 0.62))
    m = oak('#c4a27a', '#9a784f', 0.38); herring(X0, X1, -2.7, 0.02, m, 0.085, 0.51, 4); floor_boards(X0, X1, Y, -3.1, m, 0.158, 0, 5); plate('under', [(X0, 0.1, -0.021), (X1, 0.1, -0.021), (X1, Y, -0.021), (X0, Y, -0.021)], paint('#ffffff', 0.25))
    door_side(-1.30); handle((-1.452, -0.006, 1.05)); skirting(-1.30, X1); switch((-1.14, 0, 1.08))
    H = 0.80; sideboard((0, -0.014, 0), h=H, m=oak('#b18d64', '#83633f', 0.36))
    vase((-0.49, -0.205, H)); eucalyptus((-0.49, -0.205, H + 0.262), stems=11, high=0.74, seed=9, keep=lambda x, y, z: y < -0.015 and x < -0.20 + 0.10 * max(0, z - 1.45), bias=(-0.30, -0.10))
    _, z = books((0.225, -0.215, H), [(0.195, 0.262, 0.027, '#2f4148'), (0.165, 0.235, 0.020, '#b98a6d')], 4, 7); bowl((0.215, -0.220, H + z), 0.078, 0.042); draped_medal((0.262, -0.404, H), 0.14, 0.235)
    table_lamp((0.555, -0.190, H), on=24 if night else 0); keys((0.395, -0.330, H), 110)
    pair((-0.46, -0.46, 0), -28, 0.118, (3, -9), (0.0, 0.045), main='#5f7f86', deep='#31474d', accent='#e8703a')
    basket((1.17, -0.215, 0)); pole((1.13, -0.23, 0.03), (1.045, -0.030, 1.17), turn=200); pole((1.20, -0.26, 0.03), (1.215, -0.026, 1.18), turn=150); rolled((1.20, -0.17, 0.03), (1.30, -0.12, 0.62)); rolled((1.24, -0.23, 0.03), (1.27, -0.24, 0.55), 0.017, chart())
    s = bpy.context.scene
    if not night:
        lamp('AREA', 'sky', (X1 + 0.30, -1.635, 1.33), 84, (0.93, 0.975, 1.0), 2.3, 2.0, rot=(0, 90, 0)); lamp('AREA', 'room', (-0.4, Y + 0.15, 1.5), 22, (1.0, 0.975, 0.94), 3.2, 1.9, rot=(90, 0, 0)); lamp('SUN', 'sun', (6, 0, 5), 2.6, (1.0, 0.92, 0.82), to=(6 - 1.0, 0.25, 5 - 0.60), angle=0.9)
        s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.86, 1.0, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.4
    else:
        lamp('AREA', 'sky', (X1 + 0.30, -1.635, 1.33), 2.2, (0.33, 0.52, 1.0), 2.3, 2.0, rot=(0, 90, 0)); lamp('POINT', 'room lamp', (-1.3, -4.2, 1.9), 27, warmth(2700), radius=0.16); lamp('POINT', 'other lamp', (1.2, -4.4, 1.6), 12, warmth(2700), radius=0.14); s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.09, 0.2, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.4
    return wall

ROOM = dict(near=(-0.80, 0.62, 0.80, 1.86), fine=1.7, name='hallway', eye=(0.0, -3.3, 1.15), frame=(-1.72, -0.66, 1.72, 2.35), wall=(-1.30, 0.0, 2.1, 2.62), probe=(0.02, -0.03, 1.36), table=dict(z=0.80, at=(-0.11, -0.17), free=(-0.35, 0.115), deep=0.39))
if __name__ == '__main__': main(ROOM, build)
