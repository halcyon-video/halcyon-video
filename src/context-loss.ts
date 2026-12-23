// What happens when the browser takes the graphics away.
//
// Extracted from main.ts. Phones do this routinely (another app wants the
// memory, the tab slept for an hour); a 24/7 kiosk sees it on a driver reset.
// The only cure is a reload, so the rules are about not reloading at the wrong
// moment (during a movie, issue #70), not reloading forever (issue #78), and
// putting the visitor back where they stood (return-visit.ts).
import { showStoreLoadingFailure } from './store-loading';
import { rememberVisit } from './return-visit';
import { setSetting } from './settings';
import { recentLosses } from './loss-count';

// sessionStorage, not module state: the cure for a loss is a reload, and the
// count has to survive it to ever notice a repeating cause.
const BOOT_KEY = 'bb_boot_context_loss_attempts';
const BOOT_MAX = 3;
const VISIT_KEY = 'bb_context_losses';
const VISIT_MAX = 3;

let gaveUp = false;
let pendingReload = false;
/** Decode can finish on a dead context; the caller must not reveal that store. */
export function contextLossGaveUp(): boolean { return gaveUp; }
/** A loss during a movie waits for the player to close. */
export function contextLossReloadPending(): boolean { return pendingReload; }
/** A boot got past every upload: a later loss is a separate matter. */
export function contextSurvivedBoot(): void { sessionStorage.removeItem(BOOT_KEY); }

export interface ContextLossHost {
  hasStore(): boolean;
  isPlaying(): boolean;
  showLoadingScreen(): void;
  log(message: string): void;
}

/**
 * Wired once per canvas, right after it exists: a fresh one is born with every
 * StoreScene, cold boot and settings rebuild alike, and the texture load of a
 * boot is the heaviest GPU window there is.
 */
export function installContextLossRecovery(canvas: HTMLCanvasElement, host: ContextLossHost): void {
  gaveUp = false;
  const giveUp = (message: string) => {
    gaveUp = true;
    host.showLoadingScreen();
    showStoreLoadingFailure(message, { label: 'OPEN THE 2D STORE', run: () => { setSetting('bb_render_mode', 'flat'); location.reload(); } });
  };
  canvas.addEventListener('webglcontextlost', (event) => {
    if (!canvas.isConnected) return; // a rebuild retired this store (retire-renderer.ts)
    // Without this the browser treats the loss as permanent and never fires
    // webglcontextrestored.
    event.preventDefault();
    if (!host.hasStore()) {
      // Still booting or rebuilding: nothing to fall back on, nothing playing.
      const attempts = Number(sessionStorage.getItem(BOOT_KEY) || '0') + 1;
      sessionStorage.setItem(BOOT_KEY, String(attempts));
      if (attempts > BOOT_MAX) {
        host.log(`[System] WebGL context lost during startup (attempt ${attempts}) — giving up after ${BOOT_MAX} retries.`);
        giveUp('This device keeps running out of room for the 3D store. The flat catalog has the same movies.');
        return;
      }
      host.log(`[System] WebGL context lost during startup (attempt ${attempts}/${BOOT_MAX}) — restarting...`);
      setTimeout(() => location.reload(), 1000);
      return;
    }
    if (host.isPlaying()) {
      pendingReload = true;
      host.log('[System] WebGL context lost during playback — reload deferred to playback end.');
      return;
    }
    // A boot that succeeds clears its own count, so a phone that opens the
    // store and loses it a moment later used to reload without end.
    const losses = recentLosses(sessionStorage.getItem(VISIT_KEY), Date.now());
    sessionStorage.setItem(VISIT_KEY, JSON.stringify(losses));
    if (losses.length > VISIT_MAX) {
      sessionStorage.removeItem(VISIT_KEY);
      host.log(`[System] WebGL context lost ${losses.length} times in five minutes — not restarting again.`);
      giveUp('This device keeps running out of room for the 3D store. The flat catalog has the same movies.');
      return;
    }
    host.log('[System] WebGL context lost — restarting front-end...');
    rememberVisit(true);
    setTimeout(() => location.reload(), 1000);
  });
  canvas.addEventListener('webglcontextrestored', () => host.log('[System] WebGL context restored.'));
}
