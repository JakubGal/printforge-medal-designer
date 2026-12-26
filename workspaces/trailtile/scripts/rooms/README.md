# The rooms of "At home"

Every room is built by code and photographed with Blender (Cycles): no downloaded models, textures or pictures. With these scripts a room can be made again, changed, or a new one added.

```
export BLENDER="C:/Program Files/Blender Foundation/Blender 5.2/blender.exe"
bash scripts/rooms/room.sh hallway draft            # a picture of 1200 px in about ten seconds on a graphics card
bash scripts/rooms/room.sh hallway draft evening
bash scripts/rooms/room.sh hallway all 2400 320 92  # everything for the page, about twenty minutes, 2 GB of memory
```

| File | What it is for |
| --- | --- |
| `kit.py` | short words for materials, shapes, cloth, light and the camera |
| `stuff.py`, `things.py`, `run_things.py` | wood, fabric, metal; furniture, plants, lamps, books, shoes, medals |
| `sofa.py`, `dress.py` | the sofa, and the cushions and the throw that fall onto it; both are kept, because the cloth takes minutes |
| `living.py`, `hallway.py`, `runner.py`, `desk.py`, `top.py`, `hero.py` | the rooms; `top` is the desk from above, `hero` the picture of the start page |
| `passes.py` | which pictures a room needs: the photograph with a white wall, the light on the bare wall, how much light the wall gives back, where the wall can be seen, all light at one spot as 128 lamps, and the part near the pieces once more, finer |
| `pack.py`, `numbers.json` | from there to the small files in `assets/rooms/`, with the exposure and the cuts of every room |
| `dev.py` | develops one raw picture, to look at it |
| `ownphoto.py` | two test photographs of a wall, for "My own wall" |

A new room needs its script with `ROOM` (in metres: `eye` the camera, `frame` the part of the wall in the picture, `wall`, `probe` the place of the pieces, `table`), its line in `numbers.json`, its numbers in `WALLS` in `src/ui/placing.js` (in millimetres) and its name in `src/ui/room.js`. The wall is the plane y = 0 and must stay flat and matt, the camera looks at it straight on: that is what lets the page hang pieces there in true size and paint the wall.
