# Store interface design system

Halcyon has a shop floor, a counter and a front door. Each surface has a different job. The same store year and brand carry through them.

| Where the visitor is | Visual language | Working example |
| --- | --- | --- |
| Entering the store | White poster lettering on the active store colour, one outlined action | [Year picker](../src/startup-menu.css) |
| Browsing shelves | In-world markers, a short control hint and an unobstructed view of the stock | [Store controls](../src/store-touch.ts) |
| Inspecting a case | Information fits the printed window on the sleeve | [Sleeve reader](../src/sleeve-reader.ts) |
| At the counter | Monospaced terminal type, solid title and footer bars, a single highlighted choice | [Checkout menu](../src/streaming-handoff.ts) and [counter search](../src/store-search-touch.ts) |
| Managing the store | Full-screen terminal with the same focus treatment | [Settings and power menus](../src/styles.css) |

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
