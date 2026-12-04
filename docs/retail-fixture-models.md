# Original retail fixture studies

Six original fixture studies are available to the chain store's measured layout: an acrylic popcorn bin, impulse spinner, two-door cooler, chest freezer, candy gondola and secondary service counter. Editable Blender files and reproducible authoring scripts live beside their metrics in `tools/models/`; the corresponding runtime GLBs live in `public/models/`. These are original designs, not authenticated period replicas. The decorative secondary service counter is dormant; checkout remains at the main counter.

Coordinates are feet: Blender `(x, -store_z, height)` becomes glTF Y-up. The spinner's source caster bottoms are 0.055 feet above the source datum; runtime installation lowers its unchanged export by that amount. Conservative shared envelopes in `src/retail-fixture-specs.ts` contain both exports and loading fallbacks.

| Fixture | Exported width × depth × height, ft | Reserved width × depth, ft | Triangles | Runtime mesh draws |
|---|---:|---:|---:|---:|
| Open acrylic bin | 1.82 × 1.82 × 3.00 | 2.20 × 2.20 | 6,156 | 10 |
| Impulse spinner | 1.859 × 1.947 × 5.185 | 2.20 × 2.20 | 14,724 | 8 |
| Two-door cooler | 4.01 × 2.405 × 6.50 | 4.20 × 2.60 | 16,612 | 36 |
| Chest freezer | 3.84 × 2.24 × 2.80 | 3.90 × 2.30 | 5,328 | 12 |
| Candy gondola | 3.90 × 1.146 × 5.00 | 4.00 × 1.60 | 5,616 | 12 |
| Service counter | 5.30 × 2.85 × 3.72 | 5.40 × 2.90 | 4,104 | 13 |

Static opaque parts sharing a material are batched through Three.js `mergeGeometries`. Glass and translucent bottles remain separate for correct sorting. Source meshes remain editable and unchanged. These are geometry/resource measurements, not physical-phone frame-rate results.

Concessions form short runs near the registers, checked against existing fixtures, shelving and reserved checkout/entrance space. They do not migrate to the distant game-department wall. The popcorn tray is open, with low acrylic sides and individually sealed pillow bags; the cooler has closed door-frame joins and original red-and-white side finishes without a beverage brand.

Fixed fixtures and game shelves are built first, then concessions, then movable sale furniture and the stock cart. The era-specific draped sale table reserves its actual 6.20 × 2.70-foot footprint and three feet of surrounding clearance, including the whole return-counter enclosure. Small or obstructed stores receive fewer objects; independent-store floor-display exclusions remain in force.

The existing model loader owns installation and cancellation. The scene retains these fixture instances and disposes them before renderer teardown, so late loads cannot attach to a discarded scene. The service counter's imported accent finish uses the active store palette and follows live brand edits. Generic package geometry represents visual stock, not purchasable inventory.

Validation covers actual GLB bounds, normals, UVs, triangle counts, transparent-part preservation and runtime draw budgets; several store widths and blocked layouts; loaded/failed/pending model teardown; live brand updates; independent-store exclusion; and mobile scene, navigation and touch checks. Historical identification, adoption dates and any further reference-fidelity model work remain open.

## September 20 concessions revision

The queue candy rack joins the concessions line instead of facing it across
an obstructed checkout aisle. The shelf and popcorn display each have a
back-to-back partner, and the cooler turns 90 degrees counterclockwise.
The aggregate admission envelope includes every member and preserves the
three-foot customer approach. The chest freezer is dormant. Sale tables only
use front-half pockets, and the supplemental table requires five-foot clearance.

The cooler export includes rolled can rims, recessed lids, pull tabs, profiled
bottle shoulders, necks and caps, plus open wire decks. Gondola snack pouches
have sealed ends and bulged profiles rather than solid cartons. Runtime original
product wraps distinguish soda, candy and popcorn; clear acrylic/glass keeps
stock visible. Existing object scale, origin and collision envelopes are retained.
The authoring scripts and editable Blender sources reproduce the public exports.

### Trading-card counter display

The 1993 checkout places the card promotion on the customer-facing band when the game department has stock. The angled pocket holds the foil packets. The original promotion prints on a separate plane on the folded header. The band owns the floor clearance and the registration follows the counter's signage lifecycle. A small built-in display occupies the same slot while the textured model waits for nearby detail loading.

The original band reservation was 0.66 × 0.46 ft. Fitting its depth uniformly gives a display 0.48 ft wide, 0.77 ft high and 0.46 ft deep. The delivered mesh combines the board, support, pocket and seated packets in one UV-mapped material. Local +Z faces the shopper. The mount lifts the mesh’s center origin to seat the base on the band.

### 1993 sell-through table

Two fixed black laminate tiers face the shopper, with individual dividers and front clip mounts. The later draped banquet table uses a separate wire rack and serves previously viewed stock. The 1993 table draws its sale assortment from eligible horror titles, falling back to other films in the library. Six full-width bays per tier each support one browsable case.

The 6 ft top gives a uniform scale of 3.153 store ft per mesh unit. At that scale the carcass is 2.49 ft deep and 3.02 ft high, with +Z toward the shopper. The same placement search as the draped table reserves 6.2 × 2.7 ft plus 3 ft of approach clearance. Stores without stocked movies or an available floor pocket omit it.

### Previously viewed sale pyramid

The 1993 store uses the existing four-sided promotion position for a stepped sale pyramid. The other stand has a straight core and projecting shelves. Here each higher ledge retreats towards the center, so each face holds four, three and two cases from bottom to top. The four-sided stock and browsing adapter follows the measured ledges and the incline of the Meshy backs. It ranks eligible sale films by audience score and repeats the assortment for small libraries. Each case is individually browsable.

Fitting the existing 3 ft square browsing footprint gives a 4.29 ft overall height. The imported mesh includes the plinth, angled trays with retaining lips, post and frame. Its two separate house-printed header faces reuse the existing promotion artwork.

### Rounded wall-bay canopies

The 2000 store mounts shallow black shells on the 8 ft top of its laminate New Releases runs. The two prints alternate along the wall. The DVD variant has a two-line face. The other print has a small attached gold crest, an interpretation of the front-view reference. The larger wall medallions have their own mounts. Each fixture takes its position from a complete bay, including on rotated walls and runs cut around the TV bank.

A uniform 4.12 ft shell width gives a 1.22 ft rise and 1.40 ft projection. The back of the bracket sits at the mounting plane. The case rows remain below the shell and the 9.4 ft sign datum stays above its crown. The store batches the imported shell, rim and brackets across the wall, and owns the separate printed inserts and crest. Shelf stocking and picking continue to use the existing bay slots.
