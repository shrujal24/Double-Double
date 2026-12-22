# Asset manifest

Every 3D model in `assets/models/` is generated from code by `tools/blender/build_assets.py`
(Blender 4.0, free, command line). Rebuild everything with:

```
blender -b --factory-startup -P tools/blender/build_assets.py -- assets/textures assets/models
```

Preview a model: serve the repo (`python3 -m http.server`) and open
`tools/preview/index.html?m=bench`.

No paid services, subscriptions or paid APIs are used.

## Third-party textures and HDRI (all CC0, no attribution required)

| File(s) in assets/ | Source | Author | License | Processing |
|---|---|---|---|---|
| textures/red_brick_03_* | https://polyhaven.com/a/red_brick_03 | Rob Tuytel | CC0 | 1k JPG → 512 px, q82 |
| textures/white_sandstone_blocks_02_* | https://polyhaven.com/a/white_sandstone_blocks_02 | Poly Haven | CC0 | 1k JPG → 512 px |
| textures/greystone_diff_512.jpg | derived from white_sandstone_blocks_02 | — | CC0 | greyscale + colourise (limestone) |
| textures/stone_brick_wall_001_* | https://polyhaven.com/a/stone_brick_wall_001 | Poly Haven | CC0 | 1k JPG → 512 px |
| textures/concrete_wall_003_* | https://polyhaven.com/a/concrete_wall_003 | Poly Haven | CC0 | 1k JPG → 512 px |
| textures/roof_slates_02_*, slate_dark_diff_512.jpg | https://polyhaven.com/a/roof_slates_02 | Poly Haven | CC0 | 1k → 512 px; dark slate colourised |
| textures/synthetic_wood_* | https://polyhaven.com/a/synthetic_wood | Poly Haven | CC0 | 1k JPG → 512 px |
| textures/square_concrete_pavers_* | https://polyhaven.com/a/square_concrete_pavers | Poly Haven | CC0 | 1k JPG → 512 px |
| hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr | https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky | Greg Zaal, Jarod Guest | CC0 | 1k HDR, used for reflections |

## Third-party models

| File(s) in assets/ | Source | Author | License | Processing |
|---|---|---|---|---|
| models/pony.glb, models/open_car.glb | [Generic passenger car pack](https://sketchfab.com/3d-models/20f9af9b8a404d5cb022ac6fe87f21f5) | Comrade1280 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | One coupe taken from the pack, repainted blue; stripes added (pony) or roof removed and seats added (open_car); compressed. Built by `tools/blender/fun_cars.py` |

textures/jokes.jpg (the joke road signs) is original, drawn by `tools/street/jokes.cjs`.

## Original textures (made for this project with Python/PIL, CC0)

interior_room.jpg, interior_shop.jpg, interior_office.jpg (lit window interiors), glass_reflect.jpg,
awning_red.jpg, awning_yellow.jpg, livery_city.jpg, livery_go.jpg, dest_sign.jpg, dest_go.jpg.

## Models (original, procedural, CC0)

The mall, the McGill, Loyola and downtown Concordia campuses, the stadium and Mount Royal are built in code (`src/mall.js`, `src/mcgill.js`, `src/loyola.js`, `src/campus.js`, `src/colleges.js` (Sheridan and Mohawk), `src/stadium.js`, `src/royal.js`) after what the real places look like. No third-party models, photographs or logos are used in them; shops have parody names.

- **Ballpark in the big turn** (`src/stadium.js`) and **Mount Royal with the city view** (`src/royal.js`): drawn in code for this game. "Rodgers Centre" and the team name are parodies; no real logos. The lookout's paving and walls use the Poly Haven pictures listed on this page.

Sizes are listed by the build script when it runs (`EXPORTED name: tris, KB`).

| Model | What | Approx. tris |
|---|---|---|
| bus_city.glb | 12 m low-floor city bus, LED destination sign | 1.7k |
| bus_go.glb | GO-style highway coach, twin rear axles | 1.8k |
| cn_tower.glb | CN Tower: Y-shaped shaft, main pod, SkyPod, antenna, podium | 3.3k |

## Reference art

Concept sheets supplied by the project owner (made with ChatGPT) are used only as visual
reference; the models are built from scratch.


## Models added Dec 2026 (all original, built by `tools/blender/build_assets.py`, licence: same as the game, no third-party geometry)

Decal textures come from `tools/textures/make_props_textures.py` (Pillow, original drawings): dest_504, chevron, arrowboard, stripes, parking_sign, street_blade, ped_signal, bin_front, pizza, leaves_summer/fall/cherry/pine (alpha leaf cards), banner_maple, banner_van. Bark on trees reuses Poly Haven `synthetic_wood` (CC0).

| Model | Size | Notes |
|---|---|---|
| arrow_board | 84 KB | |
| barricade | 21 KB | |
| bench | 173 KB | |
| bicycle | 102 KB | |
| bike_rack | 15 KB | |
| bixi | 117 KB | |
| bollard | 19 KB | |
| bush | 11 KB | |
| chevron_sign | 33 KB | |
| cn_tower | 467 KB | |
| cone | 26 KB | |
| fence | 137 KB | |
| flower_basket | 55 KB | |
| goose | 24 KB | |
| hydrant | 28 KB | |
| jersey | 109 KB | |
| lantern_maple | 64 KB | |
| lantern_van | 63 KB | |
| parking_sign | 23 KB | |
| ped_signal | 29 KB | |
| pine | 57 KB | |
| pine_snow | 143 KB | |
| planter_box | 171 KB | |
| pothole | 19 KB | |
| raccoon | 46 KB | |
| raccoon_pizza | 80 KB | |
| recycle_bin | 43 KB | |
| signal_mast | 211 KB | |
| street_light | 132 KB | |
| streetcar | 468 KB | |
| tree_cherry | 71 KB | |
| tree_fall | 116 KB | |
| tree_summer | 116 KB | |
| tree_winter | 89 KB | |
| truck | 604 KB | |
| truck_wheel | 37 KB | |
| water_barrier | 43 KB | |

Rebuild everything: `python3 tools/textures/make_props_textures.py && blender -b --factory-startup -P tools/blender/build_assets.py -- assets/textures assets/models`

## Music

Ten songs in `assets/music/` (played while driving) are original, composed and synthesised for this game by `tools/music/compose.py` (no samples, recordings or outside melodies), so there is nothing to license. Rebuild: `python3 tools/music/compose.py` (numpy, scipy, ffmpeg).

`midnight-cruiser.mp3` (loading and home page): "Midnight Cruiser" by Zane Little Music, CC0 1.0, https://opengameart.org/content/midnight-cruiser (licence read on the page on Dec 22, 2026). Changed: 320 to 96 kb/s, volume matched to the other songs, short fade at the end.

## Vehicles (modelled)

| File | Made from | Licence | What was changed |
|---|---|---|---|
| truck.glb, truck_wheel.glb | ["Rancher '50 Custom"](https://sketchfab.com/3d-models/rancher-50-custom-low-poly-model-7f75854aba96417f8279bd9f1b24e6b2) by Daniel Zhabotinsky | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Repainted red, antlers, load, driver and plate added, simplified (`tools/blender/hero_truck.py`) |
| traffic.glb, traffic*.webp | ["Generic passenger car pack"](https://sketchfab.com/3d-models/20f9af9b8a404d5cb022ac6fe87f21f5) and ["Generic civil service vehicles pack"](https://sketchfab.com/3d-models/8ff2a13f30914932a70c7950cfa58465) by Comrade1280 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Twelve vehicles picked, scaled, simplified, packed into one picture with a paint mask (`tools/vehicles/build_vehicles.py`) |
| owdy.glb | ["AUDI RS7 low poly"](https://sketchfab.com/3d-models/d54df8dbc0904a3980d0dd1a8095caf8) by BlackSnow02 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Badges and letters removed, maple leaf badge added, plain materials, fewer triangles, `tools/vehicles/build_brands.py` |
| bmeh.glb | ["BMW M4 low poly"](https://sketchfab.com/3d-models/225b190bcaa5496ea9059162f01571f0) by Cosmo_312 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Badges and letters removed, maple leaf badge added, plain materials, fewer triangles, `tools/vehicles/build_brands.py` |
| mersay.glb | ["Mercedes-Benz G-class W263"](https://sketchfab.com/3d-models/1a2a52b16cad4e618af347461817895c) by Lexyc16 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Badges and letters removed, maple leaf badge added, plain materials, fewer triangles, `tools/vehicles/build_brands.py` |
| moosetang.glb | ["1965 Ford Mustang"](https://sketchfab.com/3d-models/7e93cc22b96a4788897a513374ef4486) by David_Holiday | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Badges and letters removed, maple leaf badge added, plain materials, fewer triangles, `tools/vehicles/build_brands.py` |
| cruiser.glb | ["Harley Davidson Iron 883 2018"](https://sketchfab.com/3d-models/94c9d48a23a1407190e973001da63e50) by EmanuelRestrepoVelez | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Letters removed, repainted; the rider is ["Nathan Animated 003 - Walking"](https://sketchfab.com/3d-models/143a2b1ea5eb4385ae90a73657aca3bc) by renderpeople (CC BY 4.0), posed and dressed, `tools/vehicles/build_brands.py` |
| sportbike.glb | ["Honda NR750 1994"](https://sketchfab.com/3d-models/89a79e0a3c334b23830561961f9644c8) by comrade1280 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Letters removed, repainted; the rider is ["Nathan Animated 003 - Walking"](https://sketchfab.com/3d-models/143a2b1ea5eb4385ae90a73657aca3bc) by renderpeople (CC BY 4.0), posed and dressed, `tools/vehicles/build_brands.py` |
| plow.glb | The garbage truck of "Generic civil service vehicles pack" (above) by Comrade1280 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Repainted orange; blade, spreader and beacons added, `tools/vehicles/build_work.py` |
| scooter.glb | Original work | | `tools/vehicles/build_work.py` |

## Toronto street

| File | Made from | Licence | What was changed |
|---|---|---|---|
| street_toronto.glb | [Downtown City MegaKit](https://quaternius.com/packs/downtowncitymegakit.html) by Quaternius | CC0 | Pieces assembled into eight shop buildings with new signs and interiors, `tools/street/build_street.py` |
| street_canada.glb | [Downtown City MegaKit](https://quaternius.com/packs/downtowncitymegakit.html) by Quaternius | CC0 | Pieces of the kit with our own walls, stairs, balconies, roofs and parody signs: eleven buildings for Montréal, Calgary and Vancouver (`tools/street/`) |
| moose.glb | Our own work (`tools/animals/build_moose.py`) | ours | Soft shapes melted together, turned into a mesh |
| people.bin, textures/people.webp | [Low Detail Animated Crowd](https://sketchfab.com/3d-models/4fe76fdec12d456f9b0db06b45cc53d6) by shahriyarshahrabi | CC BY 4.0 | Walk baked to 12 poses, clothes made colourable, winter clothes added (`tools/people/`) |
| riders.bin | the same crowd by shahriyarshahrabi | CC BY 4.0 | Nine people posed on a scooter (1 pose) or a bicycle (8 poses of pedalling), helmets added in code (`tools/people/build_riders.py`) |
| textures/grass_ground_512.jpg | [Grass Ground](https://polyhaven.com/a/grass_ground) by Poly Haven | CC0 | Resized to 512 px, grey |
| asphalt_02_*.jpg | [Asphalt 02](https://polyhaven.com/a/asphalt_02) by Poly Haven | CC0 | Resized to 512 px |
| tree_summer, tree_fall, tree_cherry | Original work | | `tools/trees/build_trees.py` |
