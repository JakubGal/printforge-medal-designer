# The wall of a runner: a large plain wall with a bench, shoes under it, medals on a rail, a paper lamp. Light from a high window on the left. Room for many pieces.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run_things import *
from passes import *

def build(mood='day'):
    night = mood == 'evening'; X0, X1, Y, Z = -2.75, 3.2, -6.6, 2.9; wall = plate('wall', [(X0, 0, 0), (X1, 0, 0), (X1, 0, Z), (X0, 0, Z)], paint()); white = paint('#ffffff', 0.82); hole = (-0.75, 0.95, -3.35, 2.68); wall_with_hole('left', X0, 0, Y, Z, hole, white); window_frame(X0, hole, cols=2, rows=1); plate('right', [(X1, 0, 0), (X1, Y, 0), (X1, Y, Z), (X1, 0, Z)], white); plate('ceiling', [(X0 - 0.2, 0.2, Z), (X1 + 0.2, 0.2, Z), (X1 + 0.2, Y - 0.2, Z), (X0 - 0.2, Y - 0.2, Z)], paint('#ffffff', 0.85)); plate('behind', [(X0, Y, 0), (X1, Y, 0), (X1, Y, Z), (X0, Y, Z)], paint('#ffffff', 0.66))
    floor_boards(X0, X1, Y, 0.02, oak('#d6bd97', '#b3966c', 0.40), 0.185, 0, 8); skirting(X0, X1)
    H = 0.45; bench((0.22, -0.055, 0), h=H); towel((-0.27, -0.235, H), turn=5); bottle((0.02, -0.215, H)); roller((1.22, -0.245, 0), turn=25)
    pair((-0.30, -0.115, 0), -88, 0.112, (4, -7), (0.0, 0.02), main='#d9d6cc', deep='#b9b6ab', accent='#2f6f8c', sole='#f3f1eb', low='#2f6f8c', lace='#f6f4ee', tongue='#b9b6ab'); pair((0.20, -0.100, 0), -93, 0.112, (-3, -5), (0.012, 0.0), main='#262a31', deep='#14161a', accent='#f0bf2c', sole='#f3f1eb', low='#f0bf2c', lace='#f0bf2c', tongue='#1c1f24'); pair((0.70, -0.120, 0), -82, 0.118, (6, -12), (0.0, 0.035), main='#dd6544', deep='#a43c29', accent='#24303a', sole='#f3f1eb', low='#24303a', lace='#f2efe6', tongue='#7f2f22')
    _, S = pegs((-1.62, 0, 1.80), 1.11, 6); hung_medal(S[0], 0.40, '#c9a35c', ribbon_cloth('#2f4a5e', '#efe9dc', '#c8452f'), seed=1); hung_medal(S[1], 0.44, '#c4c6c9', ribbon_cloth('#7b2f2a', '#efe9dc', '#d7a53a'), seed=2); hung_medal(S[2], 0.38, '#b87a4b', ribbon_cloth('#3f5a45', '#efe9dc', '#efe9dc'), seed=5); bib(((S[4][0] + S[5][0]) / 2, S[4][1] + 0.008, S[4][2] + 0.001))
    lantern((1.62, -0.55, 1.98), ceiling=Z, on=78 if night else 0); snake_plant((1.88, -0.30, 0), turn=30)
    s = bpy.context.scene
    if not night:
        lamp('AREA', 'sky', (X0 - 0.30, -2.05, 1.82), 125, (0.93, 0.975, 1.0), 1.9, 2.7, rot=(0, -90, 0)); lamp('AREA', 'room', (0.6, Y + 0.15, 1.6), 34, (1.0, 0.975, 0.94), 3.8, 2.1, rot=(90, 0, 0)); lamp('SUN', 'sun', (-6, 0, 5), 2.8, (1.0, 0.92, 0.82), to=(-6 + 1.0, -0.36, 5 - 0.95), angle=0.9)
        s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.86, 1.0, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.4
    else:
        lamp('AREA', 'sky', (X0 - 0.30, -2.05, 1.82), 1.3, (0.33, 0.52, 1.0), 1.9, 2.7, rot=(0, -90, 0)); lamp('POINT', 'room lamp', (-1.5, -5.2, 1.9), 22, warmth(2700), radius=0.18); lamp('POINT', 'other lamp', (2.2, -5.4, 1.6), 8, warmth(2700), radius=0.14); s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.09, 0.2, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.4
    return wall

ROOM = dict(near=(-0.80, 0.0, 1.35, 0.80), fine=1.5, name='runner', eye=(0.0, -4.9, 1.35), frame=(-2.4, -0.85, 2.4, 2.55), wall=(-2.75, 0.0, 3.2, 2.9), probe=(0.2, -0.03, 1.55))
if __name__ == '__main__': main(ROOM, build)
