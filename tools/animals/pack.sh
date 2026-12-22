#!/bin/bash
# The moose -> assets/models/moose.glb.   pack.sh <game folder>
set -e
W=$(mktemp -d); H="$(cd "$(dirname "$0")" && pwd)"; T=${GLTF_TRANSFORM:-gltf-transform}
python3 -I "$H/build_moose.py" "$W/m.gltf"
$T simplify "$W/m.gltf" "$W/s.glb" --ratio 0.14 --error 0.004 >/dev/null
$T meshopt "$W/s.glb" "$1/assets/models/moose.glb" --level medium
rm -r "$W"
