# Asset manifest

Every 3D model in `assets/models/` is generated from code by `tools/blender/build_assets.py`
(Blender 4.0, free, command line). Rebuild everything with:

```
blender -b --factory-startup -P tools/blender/build_assets.py -- assets/textures assets/models
```

Preview a model: serve the repo (`python3 -m http.server`) and open
`tools/preview/index.html?m=bldg_victorian`.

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

## Original textures (made for this project with Python/PIL, CC0)

interior_room.jpg, interior_shop.jpg, interior_office.jpg (lit window interiors), glass_reflect.jpg,
awning_red.jpg, awning_yellow.jpg, livery_city.jpg, livery_go.jpg, dest_sign.jpg, dest_go.jpg.

## Models (original, procedural, CC0)

Sizes are listed by the build script when it runs (`EXPORTED name: tris, KB`).

| Model | What | Approx. tris |
|---|---|---|
| bldg_victorian.glb | 3-storey red-brick corner shop, green storefront, awnings, window boxes, cornice | 5.2k |
| bldg_condo.glb | 6-storey brick/stone condo, glass balconies, rooftop units | 4.4k |
| bldg_modern.glb | 2-storey stone + glass commercial, wood fins, planters | 2.2k |
| bldg_greystone.glb | Montréal greystone, mansard slate roof, dormers, outdoor stairs, vines | 3.9k |
| bus_city.glb | 12 m low-floor city bus, LED destination sign | 1.7k |
| bus_go.glb | GO-style highway coach, twin rear axles | 1.8k |
| cn_tower.glb | CN Tower: Y-shaped shaft, main pod, SkyPod, antenna, podium | 3.3k |

## Reference art

Concept sheets supplied by the project owner (made with ChatGPT) are used only as visual
reference; the models are built from scratch.
