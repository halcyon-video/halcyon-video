# Store interface design system

Halcyon has a shop floor, a counter and a front door. Each surface has a different job. The same store year and brand carry through them.

| Where the visitor is | Visual language | Working example |
| --- | --- | --- |
| Entering the store | White poster lettering on the active store colour, one outlined action | [Year picker](../src/startup-menu.css) |
| Browsing shelves | In-world markers, a short control hint and an unobstructed view of the stock | [Store controls](../src/store-touch.ts) |
| Inspecting a case | Information fits the printed window on the sleeve | [Sleeve reader](../src/sleeve-reader.ts) |
| At the counter | Monospaced terminal type, solid title and footer bars, a single highlighted choice | [Checkout menu](../src/streaming-handoff.ts) and [counter search](../src/store-search-touch.ts) |
| Managing the store | Full-screen terminal with the same focus treatment | [Settings and power menus](../src/styles.css) |

## Flat store

The [library directory](../src/flat/flat-store.ts) sits under the entrance sign. Aisles share a rack with the store year's laminate or wire shelving. The gold pointer sits beside the selected aisle name and a case comes forward. Each shelf is one tap target. On a phone the shelves stack vertically. A single library gets a full display.

Inside an aisle the fixed header holds the library name, Back, Search and Menu. Phone controls use the same icons and accessible names with shorter labels.

Each [rack](../src/flat/flat-rows.ts) owns its horizontal position. Keep artwork clear from corner to corner. Put the title, year, rating and request status on the shelf edge. A missing cover uses a title insert. The yellow outline identifies the selected case without enlarging it over the next one.

Left and Right reveal one case at a time. Up and Down follow the on-screen position to the nearest visible case on the next rack. A short shelf stops at its last visible case. Only the vertical view moves. A swipe pans one shelf, and the arrows in the heading page that shelf. Opening a case and returning leaves the shelves in place.

[Search](../src/flat/flat-search.ts) uses the counter colours for the query and the same clean covers for matches. Opening a result displays the [printed insert](../src/flat/flat-detail.ts) above the results. The sleeve uses warm lettering on a dark insert, with the store colour on the header and a gold edge on the selected action. The action strip and service picker stay dark when focused. The story and credits scroll separately from the action strip. When several services carry the title, choose one beside Check out. On a phone that choice sits above the buttons. Close returns to the same result.

## Counter panels

The small panel is shared by the version picker, candy checkout, exit confirmation and streaming checkout. [The stylesheet](../src/styles.css) supplies the glass, scanlines, gutters, bars and selected row. A native `dialog.crt-panel` adds modal focus, compact sizing and wrapping for long titles.

| Part | Shared class | What belongs here |
| --- | --- | --- |
| Header | `crt-panel-title` | A short `episode-card-label` for the task, then an `episode-card-title` for the film |
| Context | `crt-panel-detail` | The year and selected service |
| Choices | `episode-list` and `episode-item` | One full-width row per action. The focused row shows a cursor and reverses the screen colours. |
| Footer | `crt-panel-footer` | One useful instruction or consequence, such as a link opening a new tab |

The [counter palette](../src/crt-theme.ts) drives the monitor in the room. [Theme application](../src/themes.ts) passes its background, text, bar and ink colours to the touch search and checkout dialog. Early terminals use gold on black. Later terminals use white on blue. The typography comes from the bundled `--font-mono` face. The store's poster colours and display face stay with the entrance.

In the checkout menu, arrow keys move focus, OK follows the focused choice, and Back returns to the store. The link names its real destination, which may be the film, a provider search or a list of watch options. A tap activates the same row directly. The two choices remain reachable in portrait and landscape.
