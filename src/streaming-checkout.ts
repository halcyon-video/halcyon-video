import { showStreamingHandoff } from './streaming-handoff.ts';
import { quickPlayback, rememberPlaybackPosition, restorePlaybackPosition } from './playback-position.ts';
import * as THREE from 'three';
import type { Movie } from './jellyfin.ts';
import type { StoreScene } from './three-scene.ts';
import type { CarryPose } from './carried-tapes.ts';
import { resolveStreamingCheckoutUrl } from './streaming-catalog.ts';
import { retailAudio } from './audio.ts';
import { showClerkToast } from './clerk-toast.ts';

export const STANDARD_INK = '#211d19';

export interface StreamingServiceChoice {
  id: string;
  name: string;
  url?: string;
}

export interface StreamingServiceChoiceState {
  movie: Movie;
  services: StreamingServiceChoice[];
  selectedIndex: number;
}

let stockResolver: (() => Movie[]) | null = null;

export function setStreamingStockResolver(resolver: () => Movie[]): void {
  stockResolver = resolver;
}

export function getLoadedStreamingMovies(): Movie[] {
  return stockResolver ? stockResolver() : [];
}

const activeChoices = new WeakMap<StoreScene, StreamingServiceChoiceState>();
const movieChoices = new Map<string, StreamingServiceChoiceState>();
const atCounter = new WeakMap<StoreScene, StreamingServiceChoiceState>();

/** Row layout bounds for click/tap hit testing on the back texture */
interface RowRegion {
  index: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
const serviceRowRegions = new Map<string, RowRegion[]>();

/**
 * Discover all available streaming services for a given movie.
 * Queries primary service on the movie object and matching titles across loaded streaming stock.
 * Deduplicates services by id.
 */
export function getAvailableStreamingServices(movie: Movie, additionalStock?: Movie[]): StreamingServiceChoice[] {
  const choices: StreamingServiceChoice[] = [];
  const seen = new Set<string>();

  const addChoice = (id: string, name: string, url?: string) => {
    const normId = id.trim().toLowerCase();
    if (!normId || seen.has(normId)) return;
    seen.add(normId);
    choices.push({ id: normId, name: name.toUpperCase(), url });
  };

  // 1. Primary service or multi-service list from the movie object
  if (Array.isArray(movie.streamingServices)) {
    for (const s of movie.streamingServices) {
      if (s && s.id) addChoice(s.id, s.name, s.url);
    }
  }
  if (movie.streamingServiceId) {
    addChoice(
      movie.streamingServiceId,
      movie.streamingServiceName || movie.streamingServiceId.toUpperCase(),
      movie.streamingUrl
    );
  }

  // 2. Matching titles across loaded streaming stock
  const allStreaming = additionalStock ?? getLoadedStreamingMovies();
  for (const m of allStreaming) {
    const matches = (typeof movie.tmdbId === 'number' && m.tmdbId === movie.tmdbId)
      || ((m.tmdbId == null || movie.tmdbId == null)
        && m.title.toLowerCase() === movie.title.toLowerCase() && m.year === movie.year);
    if (matches) {
      if (Array.isArray(m.streamingServices)) {
        for (const s of m.streamingServices) {
          if (s && s.id) addChoice(s.id, s.name, s.url);
        }
      }
      if (m.streamingServiceId) {
        addChoice(
          m.streamingServiceId,
          m.streamingServiceName || m.streamingServiceId.toUpperCase(),
          m.streamingUrl
        );
      }
    }
  }

  return choices;
}

/** Plain box-back metadata, available before the visitor chooses checkout. */
export function streamingAvailabilityText(movie: Movie): string {
  const names = getAvailableStreamingServices(movie).map(service => service.name);
  return names.length ? `AVAILABLE ON: ${names.join(' · ')}` : '';
}

export function isStreamingChoiceActive(movie: Movie | null): boolean {
  if (!movie) return false;
  return movieChoices.has(movie.id);
}

export function getStreamingChoiceState(scene: StoreScene): StreamingServiceChoiceState | null {
  return activeChoices.get(scene) ?? null;
}

export function getStreamingChoiceKey(movie: Movie | null): string {
  if (!movie) return '';
  const state = movieChoices.get(movie.id);
  if (!state) return '';
  return `streaming_choice_${state.selectedIndex}_${state.services[state.selectedIndex]?.id ?? ''}`;
}

export function startStreamingServiceChoice(scene: StoreScene, movie: Movie): boolean {
  const services = getAvailableStreamingServices(movie);
  if (services.length === 0) {
    scene.onConsoleLog('[System] No streaming services currently available for this title.', 'system');
    showClerkToast(`Sorry, hon — "${movie.title}" isn't streaming on any of your services right now.`);
    return false;
  }
  const state: StreamingServiceChoiceState = {
    movie,
    services,
    selectedIndex: 0,
  };
  return showServiceList(scene, state);
}

function showServiceList(scene: StoreScene, state: StreamingServiceChoiceState): boolean {
  const { movie } = state;
  activeChoices.set(scene, state);
  movieChoices.set(movie.id, state);

  if (scene.sleeveReader) {
    scene.sleeveReader = null;
    scene.updateCameraTarget();
  }
  // Turn to back of Halcyon case to reveal service list
  scene.isFlipped = true;
  scene.heroFace = 2;
  scene.heroSpine = false;
  scene.selectedBackCoverRegionIdx = -1;

  try { retailAudio.playBoxFlip(); } catch {}
  scene.onConsoleLog(`[System] Checkout: select a streaming service for "${movie.title}".`, 'system');
  scene.updateBackCoverHighlight?.();
  scene.onModeChange?.(scene.mode); // the line under the case now talks about services
  scene.requestRender();
  return true;
}

export function stepStreamingServiceChoice(scene: StoreScene, dir: number): boolean {
  const state = activeChoices.get(scene);
  if (!state || state.services.length <= 1) return false;

  state.selectedIndex = (state.selectedIndex + dir + state.services.length) % state.services.length;
  try { retailAudio.playKeyClick(); } catch {}
  scene.updateBackCoverHighlight?.();
  scene.requestRender();
  return true;
}

/** The chosen service goes on the title and the title into the visitor's hands. False when those are full. */
export function carryChosenService(scene: StoreScene, slotKey: string | null, from: CarryPose | null = null): boolean {
  const state = activeChoices.get(scene);
  if (!state) return false;

  const chosen = state.services[state.selectedIndex] ?? state.services[0];
  const movie = state.movie;

  // Pickup can fail when a local tape already fills the hand. Keep the
  // printed choice live and leave the title's provider untouched on refusal.
  scene.setCarryMode(true);
  const verdict = scene.ensureCarried().take(movie, slotKey, from, performance.now());
  if (verdict !== 'ok') {
    const message = verdict === 'full'
      ? 'Your hands are full — check out or return a carried title before taking this one.'
      : `You're already carrying "${movie.title}" — check it out or return it first.`;
    try { retailAudio.playDenyBuzz(); } catch {}
    showClerkToast(message);
    scene.onConsoleLog(`[System] ${message}`, 'system');
    scene.requestRender();
    return false;
  }

  // Apply chosen service properties to movie
  movie.streamingServiceId = chosen.id;
  movie.streamingServiceName = chosen.name;
  movie.streamingUrl = resolveStreamingCheckoutUrl(chosen.id, movie.title, movie.tmdbId ?? 0, chosen.url);

  // Clear choice state before flight to counter
  activeChoices.delete(scene);
  movieChoices.delete(movie.id);
  serviceRowRegions.delete(movie.id);

  rememberPlaybackPosition(scene);
  atCounter.set(scene, state);
  return true;
}

/** Take the title and fly to the front counter with it. */
export function confirmStreamingServiceChoice(scene: StoreScene): boolean {
  if (!carryChosenService(scene, scene.getActiveSlotKey())) return false;
  const movie = atCounter.get(scene)!.movie;
  if (quickPlayback() && !scene.reelMode) return completeStreamingCheckout(scene);

  try { retailAudio.playBoxPickup(); } catch {}
  scene.enterCheckout();
  scene.onConsoleLog(`[System] Taking "${movie.title}" to the counter for checkout on ${movie.streamingServiceName}.`, 'system');
  scene.requestRender();
  return true;
}

export function cancelStreamingServiceChoice(scene: StoreScene): boolean {
  const state = activeChoices.get(scene);
  if (!state) return false;

  movieChoices.delete(state.movie.id);
  serviceRowRegions.delete(state.movie.id);
  activeChoices.delete(scene);

  scene.isFlipped = false;
  scene.heroFace = 0;
  scene.heroSpine = false;
  scene.updateBackCoverHighlight?.();
  scene.requestRender();
  return true;
}

export function getStreamingCheckoutMovie(scene: StoreScene): Movie | null {
  return atCounter.get(scene)?.movie ?? null;
}

// The register keeps the service list and the marked row from the sleeve.
// Only reopen that same slot. A headset pickup can have a different focus.
export function canChangeService(scene: StoreScene): boolean {
  if (scene.mode !== 'checkout' || scene.checkoutRunning || scene.renderer?.xr?.isPresenting) return false;
  const selection = atCounter.get(scene);
  if (!selection || selection.services.length < 2) return false;
  const slot = scene.slotsByPosition.get(scene.getActiveSlotKey());
  return !!slot && !slot.hidden && slot.movie === selection.movie;
}

export function changeService(scene: StoreScene): boolean {
  const selection = atCounter.get(scene);
  if (!selection || !canChangeService(scene)) return false;
  clearStreamingCheckoutMovie(scene); // return only this sleeve, keep physical rentals
  scene.clerk?.releaseFromRegister();
  scene.mode = 'inspect';
  scene.updateCameraTarget();
  return showServiceList(scene, selection);
}

export function clearStreamingCheckoutMovie(scene: StoreScene): void {
  const movie = getStreamingCheckoutMovie(scene);
  if (movie && scene.carried) {
    if (typeof scene.carried.drop === 'function') {
      scene.carried.drop(movie.id);
    } else {
      scene.carried.clearAll(true);
    }
  }
  atCounter.delete(scene);
}

/** Called only when the counter's shared walk-out animation reaches the door. */
export function completeStreamingCheckout(scene: StoreScene): boolean {
  const movie = getStreamingCheckoutMovie(scene);
  if (!movie?.streamingUrl) return false;
  const url = movie.streamingUrl;
  clearStreamingCheckoutMovie(scene);
  scene.checkoutRunning = false;
  scene.checkoutExit = null;
  scene.entrance?.hideBag();
  scene.clerk?.releaseFromRegister();
  scene.whiteoutEl()?.classList.remove('active', 'instant');
  if (scene.reelMode) { if (scene.overviewStart) scene.enterOverview(); else scene.returnToEntrance(); }
  else restorePlaybackPosition(scene, false);
  scene.requestRender();
  // The filmed exit keeps the recorder running; visitors get a user-activated
  // external link so delayed checkout never replaces their store or hits a popup blocker.
  if (scene.reelMode) return true;
  showStreamingHandoff(movie.title, movie.streamingServiceName || 'streaming', url, movie.year);
  return true;
}

/**
 * Renders the plain black text service list in the back-panel label window of the Halcyon box.
 * No streaming logos, colored provider badges, or service-labelled aisles.
 */
export function drawStreamingChoiceOverlays(
  ctx: CanvasRenderingContext2D,
  L: { dvd2003?: boolean; imgW?: number; imgH?: number; back?: [number, number, number, number]; card?: { y: number }; window?: { x: number; y: number; width: number; bottom: number } },
  movie: Movie,
): void {
  ctx.save();
  const state = movieChoices.get(movie.id);
  const selectedIdx = state ? state.selectedIndex : 0;
  const services = state ? state.services : getAvailableStreamingServices(movie);

  const wx = L.window?.x ?? (L.card ? 44 : L.dvd2003 ? 60 : 115);
  const wMax = L.window?.width ?? (L.card ? 392 : L.dvd2003 ? 290 : 280);
  let y = L.window?.y ?? L.card?.y ?? (L.dvd2003 ? 140 : 152);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = STANDARD_INK;

  // Title at top of label window
  const titleSize = 22;
  ctx.font = `bold ${titleSize}px Arial, sans-serif`;
  if (!L.card) {
    ctx.fillText(movie.title.toUpperCase(), wx, y, wMax);
    y += titleSize + 6;
  }

  // Header: CHECKOUT — SELECT SERVICE
  const headerSize = L.card ? 22 : L.window ? 18 : 14;
  ctx.font = `bold ${headerSize}px Arial, sans-serif`;
  ctx.fillText('CHECKOUT — SELECT SERVICE', wx, y, wMax);
  y += headerSize + 12;

  // Divider line
  ctx.strokeStyle = STANDARD_INK;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(wx, y);
  ctx.lineTo(wx + wMax, y);
  ctx.stroke();
  y += 14;

  // Service options list (plain black text only)
  const rows: RowRegion[] = [];
  // A held case is about 520 CSS px tall on a phone, so 56 units is a finger's
  // width. The rows share whatever the label window has left.
  const rowH = L.window ? Math.min(56, (L.window.bottom - y - 24) / Math.max(1, services.length)) : L.card ? 44 : 28;
  for (let i = 0; i < services.length; i++) {
    const isSelected = i === selectedIdx;
    const prefix = isSelected ? '▶  ' : '   ';
    const text = `${prefix}${services[i].name}`;

    const windowSize = Math.round(Math.min(26, Math.max(15, rowH * 0.62)));
    ctx.font = L.window ? `${isSelected ? 'bold ' : ''}${windowSize}px Arial, sans-serif` : L.card ? `${isSelected ? 'bold ' : ''}26px Arial, sans-serif`
      : isSelected ? `bold 16px Arial, sans-serif` : `15px Arial, sans-serif`;
    ctx.fillText(text, wx, L.window ? y + (rowH - windowSize) / 2 : y + 4, wMax);

    const canvasH = L.imgH ?? 768;
    const canvasW = L.imgW ?? 480;
    const cropLeft = L.back?.[0] ?? 0, cropWidth = (L.back?.[2] ?? 1) - cropLeft;
    const cropTop = L.back?.[1] ?? 0, cropHeight = (L.back?.[3] ?? 1) - cropTop;
    rows.push({ index: i, x0: (wx / canvasW - cropLeft) / cropWidth,
      x1: ((wx + wMax) / canvasW - cropLeft) / cropWidth,
      y0: (y / canvasH - cropTop) / cropHeight,
      y1: ((y + rowH) / canvasH - cropTop) / cropHeight });
    y += rowH;
  }
  serviceRowRegions.set(movie.id, rows);

  // Footer prompt hint
  y = L.window ? L.window.bottom - 14 : L.card ? 706 : Math.max(y + 16, L.dvd2003 ? 420 : 430);
  ctx.font = `bold ${L.card ? 18 : 12}px Arial, sans-serif`;
  ctx.fillText('OK TO CONFIRM  •  BACK TO CANCEL', wx, y);

  ctx.restore();
}

/** Full-face service card, retained for flat renderers; the 3D store uses its wrap crop. */
export function drawStreamingChoiceBack(ctx: CanvasRenderingContext2D, w: number, h: number, movie: Movie): boolean {
  if (!isStreamingChoiceActive(movie)) return false;
  ctx.save();
  ctx.fillStyle = '#f3eadb';
  ctx.fillRect(0, 0, w, h);
  ctx.scale(w / 480, h / 768);
  drawStreamingChoiceOverlays(ctx, { dvd2003: true }, movie);
  ctx.restore();
  return true;
}

/** Both pointer paths must hit the actual back face, never a hidden shell. */
export function handleStreamingCaseHit(scene: StoreScene, hit: Pick<THREE.Intersection, 'object' | 'face' | 'uv'>): boolean {
  if (scene.mode !== 'inspect' || !scene.isFlipped || !activeChoices.has(scene)
    || !hit.object.visible || hit.face?.materialIndex !== 5 || !hit.uv
    || hit.object !== scene.heroBackMesh) return false;
  handleStreamingBackTap(scene, hit.uv);
  return true; // Consume blank space too; it must never activate cast underneath.
}

/**
 * Hit test a pointer click/tap on the back cover against the service rows.
 */
export function handleStreamingBackTap(scene: StoreScene, uv: THREE.Vector2): boolean {
  const state = activeChoices.get(scene);
  if (!state) return false;

  const rows = serviceRowRegions.get(state.movie.id);
  if (!rows || rows.length === 0) return false;

  // Texture V is bottom-up; canvas Y is top-down.
  const canvasY = 1 - uv.y;

  const hitRow = rows.find((r) => uv.x >= r.x0 && uv.x <= r.x1
    && canvasY >= r.y0 && canvasY < r.y1);
  if (hitRow) {
    if (hitRow.index === state.selectedIndex) {
      confirmStreamingServiceChoice(scene);
    } else {
      state.selectedIndex = hitRow.index;
      try { retailAudio.playKeyClick(); } catch {}
      scene.updateBackCoverHighlight?.();
      scene.requestRender();
    }
    return true;
  }
  return false;
}
