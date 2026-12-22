#!/bin/bash
# pack.sh <game folder>: paints the leaves, grows the trees, writes assets/models/tree_*.glb
set -e
G="$1"; W=$(mktemp -d); H="$(cd "$(dirname "$0")" && pwd)"; T=${GLTF_TRANSFORM:-gltf-transform}
node "$H/clusters.cjs" "$W"; python3 -I "$H/build_trees.py" "$W"
for s in summer fall cherry; do $T webp "$W/tree_$s.gltf" "$W/$s.glb" --quality 86 >/dev/null; $T meshopt "$W/$s.glb" "$G/assets/models/tree_$s.glb" --level medium | tail -1; done
cp "$W"/cluster_summer.png /tmp/cluster.png; rm -r "$W"
