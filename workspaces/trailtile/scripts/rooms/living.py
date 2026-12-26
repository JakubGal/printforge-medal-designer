# The living room: a calm wall above a linen sofa, daylight from a tall window on the left.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from things import *
from passes import *

def build(mood='day'):
    """Builds the room. Gives what the passes need: the wall, and which lights there are."""
    night = mood == 'evening'; rng = np.random.default_rng(12)
    wall = plate('wall', [(-2.02, 0, 0), (3.3, 0, 0), (3.3, 0, 2.75), (-2.02, 0, 2.75)], paint())
    white = paint('#ffffff', 0.82); hole = (-0.62, 0.42, -2.95, 2.42); wall_with_hole('left', -2.02, 0, -6.4, 2.75, hole, white); plate('right', [(3.3, 0, 0), (3.3, -6.4, 0), (3.3, -6.4, 2.75), (3.3, 0, 2.75)], white); plate('ceiling', [(-2.3, 0.2, 2.75), (3.5, 0.2, 2.75), (3.5, -6.6, 2.75), (-2.3, -6.6, 2.75)], paint('#ffffff', 0.85)); plate('behind', [(-2.02, -6.4, 0), (3.3, -6.4, 0), (3.3, -6.4, 2.75), (-2.02, -6.4, 2.75)], paint('#ffffff', 0.7)); window_frame(-2.02, hole, cols=2)
    floor_boards(-2.1, 3.3, -6.4, 0.02, oak('#c9a273', '#a37a4c', 0.36), 0.158, 1); skirting(-2.02, 3.3); skirting(-0.0, -6.4, 2.02, along=1); r = skirting(0, -6.4, 0, along=1); place(r, (-2.02, 0, 0), (0, 0, 0), (-1, 1, 1)); 
    for o in list(bpy.data.objects):
        if o.name == 'skirting.001': bpy.data.objects.remove(o)
    # the sofa and what lies on it
    sx = 0.02; fetch('sofa', (sx, -0.035, 0)); fetch('dressing', (sx, -0.035, 0))
    rug(-1.42, 1.62, -2.75, -0.42, boucle('#ece5d8', '#c2b7a4', 0.010, 0.006, lines='#8a7a66', contrast=0.8))
    # right of it: the table with a pile of books and a mug, and the lamp behind
    tx, ty = 1.46, -0.46; side_table((tx, ty, 0), 0.225, 0.50); _, z = books((tx - 0.045, ty + 0.02, 0.50), [(0.19, 0.255, 0.024, '#31424a'), (0.165, 0.235, 0.019, '#d8cdb8'), (0.15, 0.215, 0.016, '#9c5433')], 5); mug((tx + 0.115, ty - 0.085, 0.50), turn=-35)
    lx, ly = 1.66, -0.20; floor_lamp((lx, ly, 0), 1.58, on=40 if night else 0); socket((1.93, 0, 0.20)); cable([(lx + 0.10, ly + 0.02, 0.008), (lx + 0.20, ly - 0.10, 0.0032), (lx + 0.30, ly - 0.02, 0.0032), (1.955, -0.05, 0.004), (1.935, -0.045, 0.06), (1.93, -0.04, 0.16), (1.93, -0.02, 0.20)])
    # the tree by the window, and the curtain
    fig((-1.52, -0.40, 0), 1.72, 11, turn=0.4, size=0.33, keep=lambda x, y, z: abs(y - 0) > 0 and y - 0.40 < -0.03 and x - 1.52 > -1.97)
    curtain((-1.93, -0.30, 0), 0.50, 2.62, sheer('#f1ebdf', 0.45), 6, 0.036, 4); curtain((-1.93, -2.75, 0), 0.5, 2.62, sheer('#f1ebdf', 0.45), 6, 0.036, 9); tube('rod', [(-1.93, -0.12, 2.64), (-1.93, -3.4, 2.64)], 0.011, metal('#17181a'), 16)
    # light
    s = bpy.context.scene
    if not night:
        lamp('AREA', 'sky', (-2.32, -1.785, 1.52), 108, (0.93, 0.975, 1.0), 2.5, 2.2, rot=(0, -90, 0)); lamp('AREA', 'room', (0.8, -6.2, 1.6), 27, (1.0, 0.975, 0.94), 3.4, 2.0, rot=(90, 0, 0)); lamp('SUN', 'sun', (-6, 0, 5), 3.6, (1.0, 0.90, 0.76), to=(-6 + 1.0, -0.42, 5 - 0.92), angle=0.9)
        s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.86, 1.0, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.4
    else:
        lamp('AREA', 'sky', (-2.32, -1.785, 1.52), 9.0, (0.33, 0.52, 1.0), 2.5, 2.2, rot=(0, -90, 0)); lamp('POINT', 'second lamp', (2.4, -5.0, 1.7), 62, warmth(2650), radius=0.16); lamp('POINT', 'third lamp', (-1.2, -5.4, 1.5), 40, warmth(2600), radius=0.14)
        s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.09, 0.2, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.5
    return wall

ROOM = dict(near=(-1.15, 0.40, 1.19, 1.02), fine=1.7, name='living', eye=(0.0, -4.6, 1.22), frame=(-2.36, -1.02, 2.14, 2.50), wall=(-2.02, 0.0, 3.3, 2.75))
if __name__ == '__main__': main(ROOM, build)
