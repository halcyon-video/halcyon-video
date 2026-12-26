// Weighted completed startup work, never an elapsed-time animation.
type Action = { label: string; run(): void };
type LoadingUI = { update(value: number, detail?: string): void; reset(): void; fail(message?: string, action?: Action, other?: Action): void };
function ui(): LoadingUI | undefined { return typeof window === 'undefined' ? undefined : (window as unknown as { halcyonLoading?: LoadingUI }).halcyonLoading; }
export function resetStoreLoading(): void { ui()?.reset(); }
export function showStoreLoadingFailure(message?: string, action?: Action, other?: Action): void { ui()?.fail(message, action, other); }
/** What to tell a visitor whose 3D room never got built. A chunk lost on the way is worth another try; graphics that cannot start are not. */
export function describeBuildFailure(error: unknown): { message: string; retry: boolean } {
  const text = String((error as Error | null)?.message ?? error);
  return /dynamically imported module|importing a module script|module script failed|failed to fetch|load failed/i.test(text)
    ? { message: 'The store did not finish downloading. Check your connection, then try again.', retry: true }
    : { message: 'This device could not start the 3D store. The flat catalog has the same movies.', retry: false };
}
export function updateStoreLoading(value: number, detail?: string): void { ui()?.update(value, detail); }
export async function paintStoreLoading(value: number, detail?: string): Promise<void> {
  updateStoreLoading(value, detail);
  if (typeof document !== 'undefined' && document.hidden) { await new Promise(r => setTimeout(r, 16)); return; }
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}
