#!/bin/bash
# The rooms of "At home", made with Blender 5.2 and Python (numpy, Pillow).
#   bash scripts/rooms/room.sh hallway draft [evening]        a quick picture to look at
#   bash scripts/rooms/room.sh hallway all [width] [samples] [quality]     all pictures of the room, then assets/rooms/hallway*
# BLENDER: the program, ROOMS_OUT: where the raw pictures go (without it the folder for temporary files).
cd "$(dirname "$0")" || exit 1; blender=${BLENDER:-blender}; room=$1; what=${2:-draft}
export ROOMS_OUT=${ROOMS_OUT:-$(python -c "import os, tempfile; print(os.path.join(tempfile.gettempdir(), 'trailtile-rooms').replace(os.sep, '/'))")}
run() { local out; out=$("$blender" -b --factory-startup --python "$1.py" -- "${@:2}" 2>&1); echo "$out" | grep "^picture\|^lights\|^built\|^stored"; if echo "$out" | grep -q "Traceback\|Malloc\|out of memory"; then echo "$out" | tail -20; exit 1; fi; }
if [ "$room" = living ] || [ "$room" = hero ]; then for thing in sofa dress; do f=$([ $thing = dress ] && echo dressing || echo sofa); [ -f "$ROOMS_OUT/things/$f.blend" ] || run $thing; done; fi      # the cloth takes some minutes, once
if [ "$what" = draft ]; then mood=${3:-day}; run "$room" draft $mood; python dev.py "$ROOMS_OUT/$room-$mood-draft.npy" "$ROOMS_OUT/$room-$mood-draft.jpg" "$(python -c "import json; print(','.join(map(str, json.load(open('numbers.json'))['$room']['exposure']['$mood'])))")"; exit; fi
for mood in $(python -c "import json; print(*json.load(open('numbers.json'))['$room']['exposure'])"); do run "$room" final $mood wide=${3:-2400} n=${4:-320}; python -c "import json, sys; sys.exit('near' not in json.load(open('numbers.json'))['$room'])" && run "$room" near $mood n=${4:-320}; done
python pack.py "$room" ${5:-90}
