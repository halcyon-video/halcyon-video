// sessionStorage, not module state: the cure for a loss is a reload, and the
// count has to survive it to ever notice a repeating cause.
export const BOOT_KEY = 'bb_boot_context_loss_attempts';
export const VISIT_KEY = 'bb_context_losses';
const VISIT_WINDOW_MS = 5 * 60_000;

/** Losses close together, newest last, with this one added. */
export function recentLosses(stored: string | null, now: number): number[] {
  let earlier: unknown = [];
  try { earlier = JSON.parse(stored ?? '[]'); } catch { /* start over */ }
  return [...(Array.isArray(earlier) ? earlier : []).filter((t): t is number => typeof t === 'number' && now - t < VISIT_WINDOW_MS && t <= now), now];
}

/** Did this tab lose its graphics while it opened the store, or in the last few minutes? */
export function graphicsJustCrashed(): boolean {
  return Number(sessionStorage.getItem(BOOT_KEY)) > 0
    || recentLosses(sessionStorage.getItem(VISIT_KEY), Date.now()).length > 1;
}
