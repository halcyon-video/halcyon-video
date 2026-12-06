# 3D Model Attribution

The six `checkout-counter-*.glb` variants are original Halcyon millwork, covered
by the repository's license. Editable Blender source and the reproducible
mesh-authoring script live in `tools/models/checkout-counter.blend` and
`tools/models/checkout-counter.py`. They contain no downloaded geometry,
textures, or chain trademarks. See `docs/checkout-counter-model.md` for the
construction and placement contract.

Downloaded from [Poly Pizza](https://poly.pizza) and [Sketchfab](https://sketchfab.com),
used for the store's prop dressing.

| File | Model | Author | License |
|---|---|---|---|
| `retro_tv.glb` | [Retro TV](https://poly.pizza/m/2tfjTOK1Lh4) | Alex Safayan | [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| `customer-car-{sedan,hatchback,wagon,minivan}[-lite].glb` | Original unbadged period customer cars (#392) | Halcyon contributors | Repository license; [source and contract](../../docs/customer-cars-model.md) |
| `car_sports.glb` | [Sports Car](https://poly.pizza/m/1mkmFkAz5v) | Quaternius | CC0 |


| `coffee_table.glb` | Original Halcyon oak/glass coffee table (#215) | Halcyon contributors | Repository license; embedded ambientCG WoodFloor043 maps CC0 |
| `tv_ceiling.glb` / `tv_hero.glb` | [CRT-TV](https://sketchfab.com/3d-models/crt-tv-bc61b13e2ac2472dbfcdd1dd2fa8c584) | pawelk1568890 | [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `balloon.glb` | Original generic latex balloon, neck, knot and continuous cotton tether; scripted geometry and procedural surface maps | Halcyon contributors | Repository license; [source and contract](../../docs/balloon-model.md) |

The `vcr.glb` and `dvd_player.glb` decks are original Halcyon models, covered by
this repository's license. They replace previously unfilled download slots;
no geometry or textures from those proposed downloads were used. Editable
collections and the reproducible authoring script are in
`tools/models/av-decks.blend` and `tools/models/av-decks.py`. See
`docs/av-deck-models.md` for dimensions, construction, resource costs and the
live display contract.

The originally vetted free TVs — Zgon's "Old Television from 90's" and
LiuMeowMeow's "TV Sony Trinitron", both CC-BY 4.0 — remain vetted alternates
if the user-supplied TV ever needs replacing.

The `rental-terminal.glb` and `rental-keyboard.glb` register models are
original Halcyon Blender meshes under this repository's license, authored by
`tools/models/counter-terminal.py` (editable `tools/models/counter-terminal.blend`).
They replaced the downloaded `crt_monitor.glb` ("CRT Monitor" by Jarlan Perez,
CC-BY 3.0, poly.pizza/m/8jVB0zIXKCv) and `keyboard.glb` ("Computer Keyboard" by
Kenney, CC0): the monitor's overall proportions were measured from that CC-BY
model so the approved silhouette carried over, but no geometry, UVs or imagery
from either download is in the new files, and their embedded occlusion and
grain maps are generated. See `docs/counter-terminal-model.md`.

The `ceiling-television.glb` and `screening-television.glb` models are original
Halcyon Blender meshes under this repository's license (an earlier
`rental-terminal.glb` from the same script was superseded by the register
models above). Editable source and the reproducible script are
`tools/models/store-crts.blend` and `tools/models/store-crts.py`. Their embedded roughness map is generated
original material grain, not downloaded imagery. See
`docs/store-remodel-models.md` for dimensions, materials and integration.

The expanded `shelf-components.glb` and corresponding Blender source/script are
original Halcyon construction under this repository's license, including the
laminate carcass profiles, end panels, steel standards and formed feet.

The `genre-endcap-tapered.glb`, `genre-endcap-straight.glb`,
`four-sided-merchandiser.glb` and `bargain-tub.glb` fixtures are original
Halcyon Blender meshes under this repository's license. Each has an editable
same-named `.blend` in `tools/models/`; `tools/models/display-fixtures.py`
reproduces all four. No downloaded geometry, photographs, embedded textures
or chain marks are included. See `docs/display-fixture-models.md` for the
construction, stock anchors, named finish roles and measured resource costs.

The `customer-pole-display.glb` customer VFD is an original generic Halcyon
model under this repository's license. Named editable parts and the scripted
mesh authoring source are `tools/models/customer-pole-display.blend` and
`tools/models/customer-pole-display.py`. It contains no downloaded geometry,
images or manufacturer marks. See `docs/customer-pole-display-model.md` for
its dimensions, material roles, resource costs and stable message/anchor contract.

The `tape-rewinder.glb` countertop shell is original generic Halcyon construction
under this repository's license. Editable named parts and reproducible mesh
authoring live in `tools/models/tape-rewinder.blend` and
`tools/models/tape-rewinder.py`. No downloaded meshes, images or manufacturer
marks are included. See `docs/tape-rewinder-model.md` for its dimensions,
resource costs and preserved live reel, logo and placement contracts.

The `recessed-downlight.glb` commercial downlight luminaire is original generic
Halcyon construction under this repository's license. Editable named parts and
reproducible mesh authoring live in `tools/models/recessed-downlight.blend` and
`tools/models/recessed-downlight.py`. No downloaded meshes, images or manufacturer
marks are included. See `docs/recessed-downlight-model.md` for its dimensions,
material roles, resource costs and ceiling soffit integration.

## Customer information terminal surround

`customer-information-terminal.glb` is original scripted Blender geometry for
#280: a generic, unplaced construction study with no embedded reference images
or branded print. Editable source, generator, uncertainty and attachment contract:
`tools/models/customer-information-terminal.blend`,
`tools/models/customer-information-terminal.py`, and
`docs/customer-information-terminal-model.md`. The source photograph was inspected
privately; no faithful skin is distributed. The runtime display is an explicitly
generic envelope pending device and placement references.

The `customer-car-*.glb` sedan, hatchback, station wagon and minivan, each with a
lighter `-lite` level of detail, are original generic Halcyon scripted Blender
construction, covered by this repository's license. Editable parts and the
authoring script: `tools/models/customer-cars.blend` and
`tools/models/customer-cars.py`. They replace the earlier scripted hatchback and
sedan; no downloaded geometry, textures, badges or lettering are used, and no
real make or model is replicated. See `docs/customer-cars-model.md`.

### Concrete sidewalk, curb and gutter kit (#265)

`curb-kit.glb` is original generic Halcyon geometry, authored by scripted Blender
mesh construction from existing scene dimensions; no external models, branded
references or texture images. Editable source and generator are
`tools/models/curb-kit.blend` and `tools/models/curb-kit.py`. Runtime reuses the
existing procedural concrete texture. See `docs/curb-kit-model.md` for dimensions,
material roles, fitting and validation.

### Exterior tape-return kiosk

`exterior-return-kiosk.glb` is original generic Blender mesh work for Halcyon
(#262), under the repository license. Editable source and generator are in
`tools/models/exterior-return-kiosk.*`; dimensions/provenance are documented in
`docs/exterior-return-kiosk-model.md`. No third-party textures or geometry, chain
branding, or claimed reference-exact QuikDrop reconstruction.

## Entrance bollard (`entrance-bollard.glb`)

Original generic scripted Blender mesh for #263; no external geometry or textures. Editable source and generator: `tools/models/entrance-bollard.blend` and `tools/models/entrance-bollard.py`. Dimensions, material roles, provenance and installation: [`docs/entrance-bollard-model.md`](../../docs/entrance-bollard-model.md). Not a measured period replica.


## Parking-lot light pole and shoebox luminaire (#264)

- `parking-lamp.glb`: original generic fixture, scripted mesh authoring in Blender 5.2; no downloaded geometry, textures, branded art, or manufacturer likeness.
- Editable source: `tools/models/parking-lamp.blend`; reproducible generator: `tools/models/parking-lamp.py`.
- Dimensions are design estimates fitted to the existing 13-foot lamp anchors, not measured period hardware.
- Geometry and delivery contract: `docs/parking-lamp-model.md`. Distributed under the repository's license.

## Parked sports coupe

`car_sports.glb` is now original Halcyon scripted Blender geometry under this
repository's license. Editable named parts, UVs and material roles are in
`tools/models/sports-coupe.blend`; `tools/models/sports-coupe.py` reproduces the
source and optimized export. No downloaded geometry, images or manufacturer
marks are included. The former CC0 Quaternius
[Sports Car](https://poly.pizza/m/1mkmFkAz5v) was inspected for the parking anchor
and street-facing orientation, and replaced in full. Nissan's
[1990 180SX heritage photograph](https://www.nissan-global.com/EN/HERITAGE_COLLECTION/nissan_180SX_TYPE_II.html)
was inspected as a period design study only. See
`docs/sports-coupe-model.md` for dimensions, provenance limits, geometry costs
and the preserved normalization, finish, fallback and lifecycle contracts.

## Projection reel (#245)

projection-reel.glb, projection-reel-wound.glb and the six alpha poses under
projection-reel/ are original generic scripted Blender artwork for Halcyon.
No downloaded mesh or source photograph is incorporated; no period-replica
claim is made. Editable source and generators: tools/models/projection-reel*.
See docs/projection-reel-model.md for assumptions, UVs, roles and consumer.

## Marquee bulb and socket (#241)

`marquee-bulb.glb` — original generic Halcyon fixture, authored with scripted
Blender meshes; no external mesh or texture sources. Editable source and script:
`tools/models/marquee-bulb.blend`, `tools/models/marquee-bulb.py`.
Dimensions, material roles and runtime contract: `docs/marquee-bulb-model.md`.

## Window and portrait poster frames (#240)

`poster-frame-window.glb` and `poster-frame-wall.glb` are original generic Halcyon
geometry under this repository's license. No downloaded meshes, branded artwork
or reference photographs are incorporated. Blender 5.2 source and reproducible
script: `tools/models/poster-frames.blend` and `tools/models/poster-frames.py`.
The existing scene supplies dimensions; this is not a measured period replica.
See `docs/poster-frames-model.md` for axes, UVs, named finish roles, resource cost
and integration/lifecycle evidence.

## Counter coming-soon letterboard (#239)

`coming-soon-letterboard.glb` is original generic scripted Blender mesh geometry,
under the repository license. No downloaded mesh, external texture or branded
art is included. `tools/models/coming-soon-letterboard.blend` and `.py` provide
editable source and reproduction. The envelope follows existing scene dimensions;
the original owner photo is unavailable, and hidden construction is inferred,
not a claim of manufacturer or period fidelity. See
`docs/coming-soon-letterboard-model.md` for dimensions, UVs, finishes and evidence.

## Alcove bead curtain (#232)

`alcove-curtain.glb` — original generic model authored for Halcyon using Blender
scripted mesh construction; no third-party assets or branded reference derivatives.
Editable source and generator: `tools/models/alcove-curtain.blend` and `.py`.
Dimensions, material roles, shared doorway attachment boundary and evidence:
`docs/alcove-curtain-model.md`. Distributed under the project license.

## Entrance walk-off mat (`entrance-mat.glb`)

Original generic scripted Blender mesh and procedural pile bakes for #222; no imported geometry, photographs or branded artwork. Editable source and generator: `tools/models/entrance-mat.blend` and `tools/models/entrance-mat.py`. Dimensions, material roles, UVs, resource costs and integration: [`docs/entrance-mat-model.md`](../../docs/entrance-mat-model.md). Design dimensions follow the existing scene, not a measured historical product.

## Service door and panic hardware (#223)

`service-door.glb` is original generic scripted Blender geometry under the
repository license. No external mesh, texture, or branded art was used.
Editable source and generator: `tools/models/service-door.blend` and `.py`.
Construction dimensions are estimates fitted to the existing solid-wall doorway;
this is not a manufacturer replica. See `docs/service-door-model.md` for the
paired mounting-plane adaptation, units, UVs, material roles, and delivery costs.

## Screening-room coffee table (#215)

Original scripted Blender geometry, replacing the downloaded Kenney table.
Editable source and generator: `tools/models/coffee-table.blend` and `.py`.
Wood grain derives from the existing CC0 ambientCG WoodFloor043 maps; see
`public/textures/surfaces/table-wood/NOTES.md`. Other finish maps are original.
Dimensions, construction, material roles and verification: [model notes](../../docs/coffee-table-model.md).

## Independent-shop counter television (#210)

`counter-tv.glb` is original generic scripted Blender geometry with original
seeded normal/roughness textures, distributed under the repository license.
No external mesh or branded artwork is included. Editable source and authoring:
`tools/models/counter-tv.blend` and `.py`. Dimensions follow the existing store
contract, not a measured historical product. See [model notes](../../docs/counter-tv-model.md).

## Counter-wall apparel (#205)

`counter-apparel.glb` is original generic scripted Blender geometry with original
procedural yarn and micrograin textures, under the repository license. No external
mesh, photograph or branded artwork is included. Historical garment specifics
are unverified; dimensions and mounting hardware are design estimates. Editable
source and generator: `tools/models/counter-apparel.blend` and `.py`. See
[model notes](../../docs/counter-apparel-model.md).

## Late-era checkout flat panel (#189)

`flat-panel-terminal.glb` is original generic scripted Blender geometry with
original seeded grain-normal and roughness textures under the repository license.
No source-photo pixels, logos, or downloaded geometry are included. The mixed
CRT/LCD workstation reference was inspected; dimensions and concealed construction
remain design estimates. Editable source and generator:
`tools/models/flat-panel-terminal.blend` and `.py`. See
[model notes](../../docs/flat-panel-terminal-model.md) for material, attachment,
keyboard reuse and evidence contracts.

## Tape-cleaner retail carton

`cleaner-carton.glb` is original generic scripted Blender paperboard geometry
for #181. Source, packed procedural fibre textures and generator are in
`tools/models/cleaner-carton.*` and `cleaner-carton-*.png`; no third-party artwork
or geometry. Dimensions, material roles, UVs, provenance and integration contract:
`docs/cleaner-carton-model.md`.

## Spiral gumball dispenser

`gumball-machine.glb` is original scripted Blender geometry under the repository
license, with a barrel hopper, spiral trough, rounded coin cabinet and squat
plinth. No third-party geometry, imagery, logos or reference reconstruction is
included. Source and generator: `tools/models/gumball-machine.blend` and `.py`.
See `docs/gumball-machine-model.md` for the shared runtime envelope and placement.

## Counter mug, acrylic holders and cleaner tray

`tip-mug.glb`, `acrylic-l-holder.glb`, `acrylic-tent-holder.glb` and
`cleaner-display-tray.glb` are original scripted Blender mesh authoring under
the repository license. Editable source and generator are
`tools/models/counter-accessories.blend` and `.py`. The synchronous acrylic
geometry data is exported from the same Blender source. No downloaded geometry,
reference photographs, brand graphics or external textures are included.
See `docs/counter-accessories-model.md` for physical construction, preserved
runtime anchors, named materials, measured costs and verification.

## Draped sale table and bent-wire rack

`sale-table.glb` and `sale-table-rack.glb` are original Halcyon scripted Blender
construction under the repository license. The editable source, generator and
metrics are `tools/models/sale-table.blend`, `.py` and `-metrics.json`.
No downloaded mesh, external texture or source-photo pixels are embedded.
See `docs/sale-table-model.md` for the preserved stock/footprint contract,
visible geometry, measured costs and actual consumer verification.

## Visible architectural joinery

`visible-joinery.glb` is original scripted Blender mesh authoring: eased window
and sill profiles, coved skirting, door rings and push bars, finished trim panels,
and the fitted open television stand. Editable source and generator are in
`tools/models/visible-joinery.blend` and `visible-joinery.py`; dimensions,
consumer ownership and verification are in `docs/visible-joinery-model.md`.
No external geometry, source imagery or texture assets are included.

## Twin-monitor merchandise tower

`twin-crt-tower.glb` is original Blender-authored display construction, with
visible television fronts reused from this project's original CRT family.
No external mesh, photographic art or branded skin is included. Source,
reproduction and placement contracts are in `tools/models/twin-crt-tower.py`,
`tools/models/twin-crt-tower.blend` and `docs/twin-crt-tower-model.md`.

## Deformable rental-bag rest mesh

`rental-bag-rest.glb` and the matching solver-node data are original scripted
Blender mesh authoring. The preview includes only an unbranded, generated
handle-cutout mask. The application retains its existing live printed finish.
Editable source and reproduction script: `tools/models/rental-bag.blend` and
`rental-bag.py`. Mapping and verification: `docs/rental-bag-model.md`.

## Paperboard cartons and season slipboxes

`packaging-game-carton-{stock,hero}.glb` and
`packaging-series-boxset-{stock,hero}.glb` are original scripted Blender geometry
under the repository license. They reuse the project's packaging exporter and
live artwork/material mapping, and embed no images or external mesh data.
Editable source, generator, metrics and integration contract are documented in
`docs/packaging-extras-model.md`.

## Exposed ceiling construction

`ceiling-structure.glb` is original scripted Blender geometry: paired-angle joists,
open webs, duct skins and bends, formed straps, collars and discharge louvers.
It contains no external meshes, textures or source-photo pixels. The editable
source, generator, measured cost and installation contract are documented in
`docs/ceiling-structure-model.md`.

## Wooden and single-faced shelf variants

The original shelf-components kit includes closed half-depth upright, end-panel
and foot variants. Wooden wall boards reuse the original visible-joinery profiles.
These are scripted Blender geometry under the repository license, with existing
procedural finishes and no additional image assets. Source and installation
contracts are in `docs/wood-and-game-shelves.md`.

`tv-wall-bank.glb` is original generic asymmetric wall-bank casework under the
repository license. The editable source and reproducible Blender script are
`tools/models/tv-wall-bank.blend` and `tools/models/tv-wall-bank.py`.
No downloaded geometry, imagery, marks or textures are included. Existing live
screen and bezel modules remain runtime-owned. See `docs/tv-wall-bank-model.md`.

## Alcove doorway and partition trim (#231)

`alcove-partition.glb` — original generic model authored for Halcyon using Blender
scripted mesh construction; no third-party assets or branded reference derivatives.
Editable source and generator: `tools/models/alcove-partition.blend` and `.py`.
Dimensions, material roles and integration: `docs/alcove-partition-model.md`.
Distributed under the project license.
`now-showing-lightbox.glb` is an original generic hanging poster lightbox under
the repository license: moulded frame, bulb sockets, hollow box, rods and header
plaque. Editable source `tools/models/now-showing-lightbox.blend`, reproducible
script `tools/models/now-showing-lightbox.py`. No downloaded geometry, imagery,
marks or textures. See `docs/now-showing-lightbox-model.md`.

### Trading-card countertop merchandiser

`card-merchandiser.glb` was generated on 2026-12-04 with Meshy `meshy-7.1`, task `01a24167-52eb-7159-914f-4913881bdb78`. The runtime copy uses the supplied mesh and UVs with a 1024-pixel JPEG texture. The promotion on the header is applied in the store.

Prompt: A small countertop cardboard merchandiser for trading card booster packs: a folded display board standing on a flat base with a slanted back support leg, an angled front pocket tray holding a neat row of sealed foil booster packets, and a blank flat header panel. About 10 inches wide, 12 inches tall and 5 inches deep. Generic packaging, no text, no logos, plain bright colors, checkout counter promo display, clean game asset.

Texture prompt: plain bright cardboard display, glossy foil booster packets in assorted plain colors, blank header panel, no text, no logos

### Black tiered sell-through table

`sell-through-table.glb` was generated on 2026-12-04 with Meshy `meshy-7.1`, task `01a24167-52cc-71c6-a557-c04c174124be`. The delivered 1024-pixel textured mesh retains its vertices and UVs. The divider-fin triangles are indexed separately and assigned a transparent acrylic material. The stocked cases are live store inventory.

Prompt: A black tiered sale table for a video rental store: a long rectangular stepped carcass about 6 feet long and 3 feet deep with two tiers rising from front to back, black laminate sides and a recessed toe kick, clear acrylic divider fins standing upright between merchandise bays on each tier, and small metal clip-strip mounts along the front lip. Empty, no products, no text, no logos, 1990s retail fixture, clean hard-surface game asset.

Texture prompt: black laminate carcass, clear glossy acrylic fins, brushed metal clip strips, no text, no logos

### Previously viewed sale pyramid

`sale-pyramid.glb` was generated on 2026-12-04 with Meshy `meshy-7.1`, task `01a24167-527b-726f-a074-c481fd9cb32e`. The runtime copy preserves the delivered mesh and UVs with its 1024-pixel texture. Store stock and header lettering are separate from the model.

Prompt: A freestanding retail video-store sale display, a four-sided stepped pyramid merchandiser about 4.5 feet square at the base and 4.5 feet tall: a stable black laminate plinth base, four ascending tiers of angled shelf steps with a front retaining lip on every side, narrow risers, and a small square topper sign post at the apex. Empty, no products, no text, no logos. Matte black and grey laminate with chrome corner trim, 1990s big-box retail fixture, symmetrical, clean hard-surface game asset.

Texture prompt: matte black laminate, grey laminate steps, chrome corner trim, clean plain retail fixture, no text, no logos

### Rounded wall-bay canopy

`dome-canopy.glb` was generated on 2026-12-04 with Meshy `meshy-7.1`, task `01a24167-52d4-7159-b277-55bb6790f50f`. The runtime model preserves the original curved shell, integral brackets, UVs and a 1024-pixel texture. Its fascia prints and optional crest are separate store parts.

Prompt: A shallow rounded black dome canopy shell that mounts above a retail wall shelving bay: a wide curved arched fascia about 4 feet wide, 1 foot deep and 1.2 feet tall, smooth glossy black shell with a slim lighter rim edge, a visible concave underside, and two small metal mounting brackets at the rear. No text, no logos, symmetrical, 2000s video store fixture, clean hard-surface game asset.

Texture prompt: glossy black shell, light grey rim, dull metal brackets, no text, no logos
