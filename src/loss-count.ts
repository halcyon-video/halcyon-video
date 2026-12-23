const VISIT_WINDOW_MS = 5 * 60_000;

/** Losses close together, newest last, with this one added. */
export function recentLosses(stored: string | null, now: number): number[] {
  let earlier: unknown = [];
  try { earlier = JSON.parse(stored ?? '[]'); } catch { /* start over */ }
  return [...(Array.isArray(earlier) ? earlier : []).filter((t): t is number => typeof t === 'number' && now - t < VISIT_WINDOW_MS && t <= now), now];
}
