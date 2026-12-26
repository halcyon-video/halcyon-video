// T18: renting a game -> launch the emulator.
//
// Launches the configured emulator (Tauri), opens Romm's browser player, plays
// a game from the visitor's own folder, or shows the explanatory card when
// there is nothing to play it on. Never throws.
import type { Movie } from './jellyfin';
import type { StoreScene } from './three-scene';
import { retailAudio } from './audio';
import { showClerkToast } from './clerk-toast';
import { isDemoMode } from './demo-mode';
import { isDemoPlaybackOpen, openDemoPlaybackOverlay } from './demo-playback';
import { isEsGame } from './es-library';
import { rentEsGame } from './es-player';
import { rememberPlaybackPosition, restorePlaybackPosition } from './playback-position';
import { launchGame } from './romm';
import { playSteamGame } from './steam-playback';

export interface GameRentalDeps {
  scene: () => StoreScene | null;
  log: (message: string) => void;
}

export async function rentGame(movie: Movie, deps: GameRentalDeps, startHidden = false, fromCouch = false): Promise<void> {
  const scene = deps.scene();
  if (scene && !fromCouch) rememberPlaybackPosition(scene);
  await launch(movie, deps.log, startHidden, fromCouch);
  // Out of the door after a checkout the screen is white, and stays so until
  // something takes it down. The card does when it closes; a game that opened
  // elsewhere (or did not open) leaves nobody else to do it.
  if (!scene || fromCouch || deps.scene() !== scene || isDemoPlaybackOpen()) return;
  if (scene.whiteoutEl()?.classList.contains('active')) restorePlaybackPosition(scene);
}

async function launch(movie: Movie, log: GameRentalDeps['log'], startHidden: boolean, fromCouch: boolean): Promise<void> {
  if (movie.steamAppId) { await playSteamGame(movie, (message) => log(`[Steam] ${message}`)); return; }
  // The visitor's own EmulationStation folder plays in the browser, hosted demo included.
  if (isEsGame(movie)) { if (await rentEsGame(movie, startHidden, fromCouch) === 'playing') retailAudio.playCheckoutChime(); return; }
  if (isDemoMode) {
    openDemoPlaybackOverlay(movie.title, startHidden, 'game', fromCouch);
    return;
  }
  log(`[System] Renting "${movie.title}" (${movie.platform || 'game'})...`);
  const result = await launchGame(movie);
  if (result === 'launched') {
    retailAudio.playCheckoutChime();
    log(`[System] Launching "${movie.title}" in the emulator...`);
  } else if (result === 'webplayer') {
    retailAudio.playCheckoutChime();
    log(`[System] "${movie.title}" is playing in the Romm browser emulator — check the new tab.`);
  } else if (result === 'browser') {
    retailAudio.playCheckoutChime();
    log(`[System] "${movie.title}" is ready (no game server configured).`);
    openDemoPlaybackOverlay(movie.title, startHidden, 'game', fromCouch);
  } else {
    log(`[System] Couldn't launch "${movie.title}" — check the Romm launch command in settings.`);
    showClerkToast(`Couldn't start "${movie.title}". Your browser may have blocked the new tab, or the launch command in Settings needs a look.`, 6000);
  }
}
