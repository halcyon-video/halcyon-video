// The browser's own Back, on a page that has only one page.
//
// A phone visitor holding a case, reading the service list or standing at the
// counter presses Back (or swipes from the edge) to step out of THAT, and the
// browser, which knows of no steps, left the store altogether. This keeps one
// history entry per step the visitor has gone in, and turns each Back into the
// store's own Back. On the shop floor there is nothing left to step out of, so
// Back leaves the site as it should.
//
// remote-tv.ts does something else on purpose: a TV viewer's Back never leaves.
import type { StoreScene } from './three-scene.ts';

export interface BackLadder {
  /** How many steps in the visitor stands, or null while there is no store yet. */
  depth(): number | null;
  /** Step out of exactly one of them. */
  step(): void;
}
type HistoryLike = Pick<History, 'state' | 'pushState' | 'go'>;
const KEY = 'halcyonDepth';
const depthOf = (state: unknown): number => Number((state as Record<string, unknown> | null)?.[KEY]) || 0;

/** The bookkeeping alone, free of the DOM: call sync() often, popped() on popstate. */
export function backTrail(history: HistoryLike, ladder: BackLadder, now = () => performance.now()) {
  let parked = depthOf(history.state);
  let last: number | null = null;
  let travellingSince: number | null = null;
  return {
    sync(): void {
      const depth = ladder.depth();
      // Checkout flies through several modes; only a depth that holds counts.
      const settled = depth !== null && depth === last;
      last = depth;
      if (!settled || depth === null) return;
      // history.go() lands later, by popstate; a browser may also ignore it.
      if (travellingSince !== null && now() - travellingSince < 1500) return;
      travellingSince = null;
      while (parked < depth) history.pushState({ [KEY]: ++parked }, '');
      if (parked > depth) { travellingSince = now(); history.go(depth - parked); }
    },
    popped(state: unknown): void {
      const arrived = depthOf(state), left = parked;
      parked = arrived;
      if (travellingSince !== null) { travellingSince = null; return; }
      const depth = ladder.depth();
      if (depth !== null && arrived < left && depth > arrived) ladder.step();
    },
  };
}

export interface StoreUi { isSearchingFromWalk?: boolean; isAnyOverlayOpen: boolean; isPlaybackActive: boolean; isLoginOpen: boolean; isSetupOpen: boolean }

export function storeDepth(scene: Pick<StoreScene, 'mode' | 'walkReturnPose'> | null, phone: boolean, ui: StoreUi,
  choosing: boolean, cardOpen: boolean): number {
  const over = (cardOpen ? 1 : 0)
    + ((ui.isAnyOverlayOpen && !ui.isLoginOpen && !ui.isSetupOpen) || ui.isPlaybackActive ? 1 : 0);
  if (!scene) return over;
  // Phones stand on the shop floor and computers in the overview.
  const overview = phone ? 1 : 0;
  // Search parks the walking camera and temporarily reveals its prior mode.
  // The visitor still needs just one Back to be standing where they were.
  if (ui.isSearchingFromWalk || scene.mode === 'walk-around') return over + (phone ? 0 : 1);
  if (scene.mode === 'overview' || scene.mode === 'library-select') return over + overview;
  if (scene.mode === 'inspect') {
    return over + (choosing ? 1 : 0) + (scene.walkReturnPose ? (phone ? 1 : 2) : overview + 2);
  }
  return over + overview + 1;
}
