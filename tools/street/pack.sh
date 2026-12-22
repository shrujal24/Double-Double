#!/bin/bash
# Kit (CC0) + our shops -> assets/models/street_<set>.glb.   pack.sh <kit glTF folder> <game folder> <toronto|canada>
set -e
K="$1"; G="$2"; S="$3"; W=$(mktemp -d); H="$(cd "$(dirname "$0")" && pwd)"
node "$H/signs.cjs" "$W" "$S"
python3 -I "$H/build_street.py" "$K" "$W/signs.json" "$W/street.gltf" "$S"
for t in RedBrick Trim MetalConcrete; do
  convert "$K/T_${t}_BaseColor.png" -resize 1024x1024 "$W/T_${t}_BaseColor.png"; convert "$K/T_${t}_Normal.png" -alpha off -resize 512x512 "$W/T_${t}_Normal.png"
done
T=${GLTF_TRANSFORM:-gltf-transform}
$T webp "$W/street.gltf" "$W/a.glb" --quality 82 >/dev/null
$T meshopt "$W/a.glb" "$G/assets/models/street_$S.glb" --level medium
rm -r "$W"
