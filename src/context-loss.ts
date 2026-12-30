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
import { BOOT_KEY, recentLosses, VISIT_KEY } from './loss-count';
import { mobileStoreActive } from './mobile-store';
import { rememberShadowReadingStopped } from './shadow-reading';

const BOOT_MAX = 3;
const VISIT_MAX = 3;

let gaveUp = false;
let pendingReload = false;
/** Decode can finish on a dead context; the caller must not reveal that store. */
export function contextLossGaveUp(): boolean { return gaveUp; }
/** A loss during a movie waits for the player to close. */
export function contextLossReloadPending(): boolean { return pendingReload; }
/** A boot got past every upload: a later loss is a separate matter. */
export function contextSurvivedBoot(): void { sessionStorage.removeItem(BOOT_KEY); }

/** The built-in player asks contextLossReloadPending() as it closes. Local mpv,
 *  a game, the demo card and a film that never started do not, and handed back
 *  a dead picture. Three quiet looks in a row, so the pause between two
 *  episodes is not taken for the end. */
function reloadAfterPlayback(host: ContextLossHost): void {
  let quiet = 0;
  let done = false;
  const look = setInterval(() => {
    if (done) return;
    quiet = host.isPlaying() ? 0 : quiet + 1;
    if (quiet < 3) return;
    done = true;
    clearInterval(look);
    host.log('[System] Applying deferred context-loss reload...');
    rememberVisit(true);
    location.reload();
  }, 1000);
}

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
    // The one thing phone drivers are known to break on (shadow-reading.ts). In
    // the background a phone takes the graphics from anyone; that proves nothing.
    if (mobileStoreActive() && !document.hidden) rememberShadowReadingStopped();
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
      reloadAfterPlayback(host);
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
