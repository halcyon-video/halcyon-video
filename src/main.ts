import { quickPlayback, rememberPlaybackPosition, restorePlaybackPosition } from './playback-position';
import { installReelRecorder, refreshReelControls, toggleReelRecording, toggleReelCamera, stopReelRecording, reelRecordingActive } from './reel-recorder';
import { paintStoreLoading, updateStoreLoading, showStoreLoadingFailure, describeBuildFailure } from './store-loading';
import { mobileStoreActive } from './mobile-store';
import { beginMobileEraChoice, finishMobileEraChoice } from './mobile-era-choice';
import { isRequestTitle } from './request-title';
import { buildSteamControls } from './steam-settings';
import { buildEsControls, ES_GAMES_BUTTON_ID, hookUpEsGames } from './es-settings';
import { esConfigured, isEsGame, loadEsGames } from './es-library';
import { loadSteamGames } from './providers/steam-provider';
import { isExternalGameActive, onExternalGameChange } from './external-game-state.ts';
import { isStoreForeground, onStoreForegroundChange, setWindowForeground } from './store-foreground';
import { playSteamGame } from './steam-playback';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { measureDisplayHz } from './display-hz';
import { keyboardOwnedByControl, textEntryHasFocus, hasReachableFocusedControl } from './text-entry-focus';
import { installDebugLog, debugLogPath } from './debug-log';

// Before anything else that might fail: a packaged build has no devtools and
// no stdout, so without this every console line is written to nowhere.
installDebugLog();

// Sample the compositor's real refresh rate while the boot overlay is up, so
// the dynamic resolution scaler chases 120fps on a 120Hz display instead of
// its historical 60Hz-tuned thresholds.
measureDisplayHz();

const isTauri = !!(window as any).__TAURI_INTERNALS__;
function closeApp() { isTauri ? getCurrentWindow().close() : window.close(); }
import {
  Movie,
  JellyfinLibrary,
  isHevcPassThroughEnabled,
  pickSubtitleDelivery,
  MediaPlaybackInfo,
  MovieVersion,
  Episode,
} from './jellyfin';
import { syncedCollectionMetadata } from './catalog-sync';
// Playback endpoints differ per backend; this routes them (GH #32). The
// catalog went through the provider in 0.5.3 and playback did not, which was
// invisible until a second backend existed.
import {
  directStreamUrl,
  subtitleTrackUrl as buildSourceSubtitleTrackUrl,
  transcodeStreamUrl,
  transcodeStreamUrlSync,
  probeItemPlaybackInfo,
  playbackIsDirectSafe,
  playbackStarted,
  playbackProgressed,
  playbackStopped,
} from './playback-routing';
import {
  activeProvider as provider,
  providerForSource as providerFor,
  sessionOf,
} from './providers/active-provider';
// GH #84: a title knows which connected server shelved it, and every call
// made ABOUT a title routes back to that one.
import { connectionForTitle, findTitleByCarryId } from './media-sources';
import { isMomAndPop } from './store-format';
import {
  fetchComingSoonMovies,
  fetchDiscoverMovies,
  fetchCollectionGaps,
  resolveCollectionTmdbIds,
  CollectionGapTarget,
  requestMovie,
  isDiscoveryRequested,
  getJellyseerrConfig,
  pingJellyseerr,
} from './jellyseerr';
import { reportError } from './error-telemetry';
import { verifySeerrCredentialsLive } from './seerr-service-status';
import { fetchGames, launchGame, getRommConfig } from './romm';
import { rentEsGame } from './es-player';
import { storeCatalog } from './games-only';
import { buildStreamingLibraries, resolveEnabledServices, resolveStreamingCheckoutUrl } from './streaming-catalog';
import { showStreamingHandoff } from './streaming-handoff';
import {
  getStreamingMovies,
  loadStreamingMovies,
  streamingEnabled,
  streamingStockIsStale,
} from './streaming-stock';
import { isMembershipPickerOpen } from './membership-cards';
import {
  initBootFlow,
  showBootOverlay,
  hideBootOverlay,
  showLoginOrCards,
  switchMember,
  startDemoAndLoad,
  checkCredentialsAndLoad,
  setupLoginHandlers,
  maybeOpenSetupTerminal, isSetupPending,
  logOutToOpeningDay,
  FORGET_SERVER_KEY, activateForgetServer,
} from './boot-flow';
import { setupTerminalInput } from './store-setup-flow';
import { registerLibraryToggles } from './library-settings';
import { formatAmbientTvStatus } from './ambient-tv-status';
import { getActiveTheme, applyThemeCssVars, THEMES, resolveThemeId } from './themes';
import { runDeviceGate, detectGateReason } from './device-gate';
import {
  activeMediaCutoff,
  filterLibrariesByCutoff,
  filterMoviesByCutoff,
  loadMediaReleasePin,
  eraThemeIdForDate,
  toDateOnly,
} from './media-release-date';
import { refreshStoreDateStamp, destroyStoreDateStamp } from './media-date-badge';
import { retailAudio } from './audio';
import { BB_ARCHIVO_BLACK, bundledFontsReady } from './bundled-fonts';
import { brandString, loadBrandPack } from './brand-pack';
import { loadWallBankProfile } from './wall-bank-profile';
import { loadFloorDisplayProfiles } from './fixtures/load-floor-display-profiles';
import type { StoreScene } from './three-scene';
import { waitForStartupModel } from './startup-reveal';
import { InputManager, type InputCallbacks } from './input';
import { configureFlatInput, flatInputTarget } from './flat/flat-input';
import { installBrowserBack } from './browser-back';
import { syncTouchAction, installStoreTouchControls, isTouchInputActive, touchHUDText, touchMovieHUDText } from './store-touch';
import { isStreamingChoiceActive, cancelStreamingServiceChoice, setStreamingStockResolver } from './streaming-checkout';
setStreamingStockResolver(getStreamingMovies);
import { triggerHostedWelcome, isWelcomeActive, dismissWelcome, welcomeHUDText } from './store-welcome';
import { showClerkToast } from './carried-tapes';
import { initSharedPlace } from './shared-place-ui';
import { canHoldToReturn } from './carry-return-state';
import { refreshHoldHints, setHoldCheckoutProgress, setHoldDismissProgress, setHoldReturnProgress } from './hold-hints';
import {
  setupRemotePlay, isRemoteInstance, isRemotelyDriven, reportRemoteFatal,
  clearRemoteFatal, remoteViewerCount, notifyStoreRebuilt,
} from './remote-play';
import { enableFpsMeter, FPS_METER_KEY } from './fps-meter';
import { VideoPlayer } from './video-player';
// initCaseMedium and refreshPosterCrop are dynamically imported to avoid loading Three.js on boot in 2.5D mode.
import {
  registerCoreSettings,
  allSettings,
  settingsInGroup,
  settingsInSubpage,
  visibleGroups,
  getSetting,
  setSetting,
  getSettingDef,
  nextCycleValue,
  currentValueLabel,
  resolveHint,
  buildStoreBrandPanel,
  activateBrandRow,
  BRAND_ROW_PREFIX,
  SETTINGS_SUBPAGE_PREFIX,
} from './settings';
import type { SettingDef, SettingGroup } from './settings';
import {
  closeEmblemStudio, emblemStudioActivate, emblemStudioBack, emblemStudioMove,
  EMBLEM_OPEN_ROW_KEY, isEmblemStudioOpen,
} from './emblem-editor';
import {
  counterTerminalClose, counterTerminalInput, counterTerminalOpen, counterTerminalOpenPage, initCounterTerminalFlow,
} from './counter-terminal-flow';
import { PROJECT_PAGE_BUTTON_ID, PROJECT_PAGE_URL, counterTerminalRows } from './counter-terminal';
import { SettingsSurface } from './settings-surface';
import { GROUP_HINTS, SUBPAGE_HINTS, SETTINGS_ACTIONS } from './settings-navigation';
import { buildControlsHelpPanel, HELP_ROW_PREFIX } from './controls-help';
import type { CandyRow } from './fixtures/period-fixtures';
import { getCandyDeliveryAdapter } from './candy-delivery';
import { loadOperatorDefaults } from './operator-defaults';
import { scheduleConfigPush, flushConfigPush } from './store-config-sync';
import { isDemoMode, isPublicDemo } from './demo-mode';
import { startScreensaverAnimation, stopScreensaverAnimation } from './screensaver';
import { buildDemoDiscovery, makeSyntheticEpisodes, demoPoster } from './demo-library';
import { EMPTY_STAFF_PICKS, loadStaffPicks, StaffPicks } from './staff-picks-loader';
import { titleMatchKeys } from './staff-picks';
import { initDemoPlayback, openDemoPlaybackOverlay, revealDemoPlaybackOverlay, closeDemoPlaybackOverlay, isDemoPlaybackOpen } from './demo-playback';
import { installAttractMode, isAttractActive } from './attract-mode';
import {
  episodeLabel,
  markWatchedAndFindNext,
  resolveActiveItemTiming,
  resolveMpvPrefArgs,
  playLocalWithMpv,
} from './playback-flow';
// ─── Application State ────────────────────────────────────────────────────────

let librariesList: JellyfinLibrary[] = [];
// Requested-but-not-yet-downloaded titles from an (optional) Jellyseerr server
// -- see jellyseerr.ts. Populated alongside librariesList right before the
// store scene is built; stays [] if Jellyseerr isn't configured or unreachable.
let comingSoonMovies: Movie[] = [];
// Jellyseerr trending/popular suggestions NOT in the library — shelved inline
// with the regular stock as REQUEST-stickered cases (see StoreScene's merge).
// Stays [] if Jellyseerr isn't configured/reachable, same as comingSoonMovies.
let discoveryMovies: Movie[] = [];
// T18: video-game stock from an (optional) Romm server, for the VIDEO GAMES
// section -- see romm.ts. Stays [] if Romm isn't configured/reachable, same
// never-block-boot treatment as the Jellyseerr lists above.
let gameMovies: Movie[] = [];
// What the STORE is built from, as opposed to what was fetched. Normally these
// alias librariesList/gameMovies exactly; with GAMES ONLY on (games-only.ts)
// the Romm platforms stand in as the libraries and the game department empties,
// because its stock is already out on every aisle. Refreshed at the single
// scene-build funnel (initializeStoreScene), so every consumer below — search,
// checkout lookup, staff picks, the flat store — sees one consistent catalog.
// The fetched lists are left untouched, which is what makes toggling back off
// a rebuild rather than a full re-sync.
let storeLibraries: JellyfinLibrary[] = [];
let storeGameMovies: Movie[] = [];
// Store-facing views of the Jellyseerr lists, gated like the libraries above.
let storeComingSoon: Movie[] = [];
let storeDiscovery: Movie[] = [];
function refreshStoreCatalog() {
  const catalog = storeCatalog(librariesList, gameMovies);
  // GH #86: one synthetic library per streaming service with surviving stock,
  // appended after games-only's own library swap so a streaming aisle can
  // stand alongside either the real libraries or (unusually) a games-only
  // floor plan. Built fresh every call (cheap — capped at ~24 titles/service)
  // rather than cached, so toggling the master switch off and back on without
  // a re-fetch still reflects the current setting immediately.
  const streamingLibs = streamingEnabled()
    ? buildStreamingLibraries(getStreamingMovies(), resolveEnabledServices(getSetting<string>('bb_streaming_services')))
    : [];
  const mergedLibraries = [...catalog.libraries, ...streamingLibs];
  // Per-library toggles (#41 Store Libraries / #39 Overhead TVs) register
  // here — the one funnel that sees every catalog, login, demo and rebuild
  // alike. The drawer builds its pages at open time, so late registration is
  // enough. Synthetic games-only/streaming "libraries" aren't real libraries.
  registerLibraryToggles(mergedLibraries.filter((l) => !l.games && !l.streaming).map((l) => ({ id: l.id, name: l.name })));
  // Media Release Date pin (#42): everything premiering after the rolling
  // cutoff is absent from the store entirely. Filtered COPIES of the fetched
  // lists — clearing the pin is a rebuild, never a re-sync.
  const cutoff = activeMediaCutoff();
  storeLibraries = cutoff ? filterLibrariesByCutoff(mergedLibraries, cutoff) : mergedLibraries;
  storeGameMovies = cutoff ? filterMoviesByCutoff(catalog.games, cutoff) : catalog.games;
  storeComingSoon = cutoff ? filterMoviesByCutoff(comingSoonMovies, cutoff) : comingSoonMovies;
  storeDiscovery = cutoff ? filterMoviesByCutoff(discoveryMovies, cutoff) : discoveryMovies;
  // The corner STORE DATE stamp reads the cutoff THIS build was filtered with,
  // so the caption can never drift from the stock it describes (the pin rolls
  // forward daily; the shelves only change on a rebuild). Raised here, at the
  // one funnel, so 3D and 2.5D boots and every rebuild all get it — and so
  // clearing the pin takes it down on the same pass that restocks the store.
  refreshStoreDateStamp(cutoff);
  if (!cutoff) return;
  // MATCH STORE ERA: the decor tracks the pin's effective date (and crosses
  // era boundaries as the rolling date does). Persist-only — we're already
  // inside the build funnel, so the scene about to build reads the new era.
  // This is the one override that SHOULD win without asking (that's what the
  // follow is for), so when it actually changes the era, say so — the store
  // looking different today needs a line explaining why.
  // ...unless the store IS the mom-and-pop format (owner ruling 2026-08-23:
  // that pick shares the Store Theme cycle, mutually exclusive with the eras)
  // — the little shop keeps its own look whichever era the date falls in.
  if (loadMediaReleasePin()?.matchEra && !isMomAndPop()) {
    const era = eraThemeIdForDate(cutoff, Object.keys(THEMES));
    if (era && resolveThemeId(getSetting<string>('bb_theme')) !== era) {
      setSetting('bb_theme', era);
      logToConsole(`[System] Media Release Date: the store has crossed into its ${THEMES[era].name} era.`, 'system');
    }
  }
  logToConsole(`[System] Media Release Date: store pinned to ${toDateOnly(cutoff)} — later releases are absent.`, 'system');
}
// Watch-history staff picks (ranked candidates) -- see staff-picks.ts.
// Computed right before the 3D scene is built; stays empty without watch
// history or a Jellyseerr integration (real or synthetic).
let staffPicks: StaffPicks = EMPTY_STAFF_PICKS;
let storeScene: StoreScene | null = null;
let videoPlayer: VideoPlayer | null = null;
// WebGL context died during playback; reload when the player closes (issue #70).
let pendingContextLostReload = false;

// Bounded-retry bookkeeping for a context loss that hits DURING boot/rebuild
// (storeScene is null the whole time the store is being built — see
// installContextLossRecovery below). sessionStorage, not a module variable,
// because the recovery for a boot-time loss IS a reload — the counter has to
// survive that reload to ever notice a repeating cause. Cleared once a boot
// actually finishes so an old, fully-recovered loss never eats into a later,
// unrelated one's budget.
const BOOT_CONTEXT_LOSS_KEY = 'bb_boot_context_loss_attempts';
const BOOT_CONTEXT_LOSS_MAX_ATTEMPTS = 3;
// Set once a boot-time loss exceeds the bound above and this run stops
// retrying. texturesReadyPromise tracks DECODE, not GPU upload (see its
// resolution in initializeStoreScene) — image decode keeps running on the CPU
// even with the GPU context dead and preventDefault()ed, and on the demo's
// small, browser-cached poster set it can still finish and resolve that
// promise seconds later. Without this flag that resolution would go on to
// call hideBootOverlay() anyway, silently swapping the give-up message for a
// "ready" store that can't actually render anything — the exact blank-canvas
// failure this fix exists to prevent, just delayed instead of immediate.
let contextLossGaveUp = false;

/**
 * WebGL context-loss recovery for the store canvas, wired ONCE per canvas
 * (a fresh canvas is born with every `new StoreScene(...)` — cold boot and
 * every settings rebuild alike, see initializeStoreScene). On a 24/7 kiosk
 * the GPU context can be lost (driver reset, GPU hang, VRAM pressure) at any
 * point in the store's life, including the heaviest GPU window there is: the
 * boot/rebuild texture load itself. That window used to have NO listener at
 * all (it was installed only after texturesReadyPromise resolved), so a loss
 * there left a permanently blank, dead canvas with nothing watching it and
 * nothing on screen to explain why (issue #78). Registering here, right
 * after the canvas exists, closes that gap; everything after boot keeps the
 * behaviour issue #70 already established (defer the reload past an active
 * movie), unified into this one handler instead of a second competing one.
 */
function installContextLossRecovery(canvas: HTMLCanvasElement) {
  canvas.addEventListener('webglcontextlost', (event) => {
    // Without this, the browser treats the loss as permanent and never fires
    // webglcontextrestored — reload is the only escape either way, but a
    // future GPU-side recovery (or three.js's own restore path) needs this
    // call to even be possible.
    event.preventDefault();

    if (!storeScene) {
      // Still booting or rebuilding: texturesReadyPromise hasn't resolved
      // (storeScene is set only once it has — see initializeStoreScene), so
      // there is no scene to fall back on and no movie that could be
      // playing. A transient loss here is worth a couple of automatic
      // retries, but a DETERMINISTIC cause (a broken video decoder, a GPU
      // that can't actually run this app) must not turn into an endless
      // reload loop — bound it and say so on screen instead.
      const attempts = Number(sessionStorage.getItem(BOOT_CONTEXT_LOSS_KEY) || '0') + 1;
      sessionStorage.setItem(BOOT_CONTEXT_LOSS_KEY, String(attempts));
      if (attempts > BOOT_CONTEXT_LOSS_MAX_ATTEMPTS) {
        contextLossGaveUp = true;
        showStoreLoadingFailure();
        logToConsole(
          `[System] WebGL context lost during startup (attempt ${attempts}) — giving up after ${BOOT_CONTEXT_LOSS_MAX_ATTEMPTS} retries. `
          + 'Close and reopen Halcyon, or restart this device, to try again.',
          'system'
        );
        return;
      }
      logToConsole(`[System] WebGL context lost during startup (attempt ${attempts}/${BOOT_CONTEXT_LOSS_MAX_ATTEMPTS}) — restarting...`, 'system');
      setTimeout(() => location.reload(), 1000);
      return;
    }

    if (ui.isPlaybackActive) {
      // Don't interrupt the movie — but re-arm the reload so the store
      // doesn't come back as a permanently dead context when playback
      // ends (the player's onClose checks this flag). Issue #70.
      pendingContextLostReload = true;
      logToConsole('[System] WebGL context lost during playback — reload deferred to playback end.', 'system');
      return;
    }
    logToConsole('[System] WebGL context lost — restarting front-end...', 'system');
    setTimeout(() => location.reload(), 1000);
  });

  canvas.addEventListener('webglcontextrestored', () => {
    logToConsole('[System] WebGL context restored.', 'system');
  });
}

/**
 * Fetch Jellyseerr's coming-soon titles without ever letting a failure there
 * block Jellyfin login/sync -- the feature is purely additive.
 */
async function loadComingSoonMovies(): Promise<void> {
  const TIMEOUT_MS = 15_000;
  const timeoutPromise = new Promise<Movie[]>((resolve) =>
    setTimeout(() => resolve([]), TIMEOUT_MS)
  );
  try {
    comingSoonMovies = await Promise.race([fetchComingSoonMovies(), timeoutPromise]);
  } catch (e) {
    console.warn('[Jellyseerr] Failed to load coming-soon titles:', e);
    comingSoonMovies = [];
  }
}

/**
 * Fetch Jellyseerr's discovery (trending/popular) suggestions for the inline
 * REQUEST-stickered shelf cases, same never-block-boot treatment as
 * loadComingSoonMovies.
 */
async function loadDiscoveryMovies(): Promise<void> {
  // Demo: no Jellyseerr server, but the shelved suggestions and the clerk's
  // "want me to order it?" dialog should still be showcased.
  if (isDemoMode) {
    discoveryMovies = buildDemoDiscovery(24);
    return;
  }
  const TIMEOUT_MS = 15_000;
  const timeoutPromise = new Promise<Movie[]>((resolve) =>
    setTimeout(() => resolve([]), TIMEOUT_MS)
  );
  try {
    discoveryMovies = await Promise.race([fetchDiscoverMovies(), timeoutPromise]);
  } catch (e) {
    console.warn('[Jellyseerr] Failed to load discovery titles:', e);
    discoveryMovies = [];
  }
}

/**
 * One boot-console line that always states where Jellyseerr stands. The
 * loaders above swallow every failure (never-block-boot), so without this a
 * rejected API key or unreachable server is indistinguishable from "nothing
 * to show" — the user stares at a store with no request-stickered cases, no
 * clasps, and no clue why.
 */
let loggedDebugPath = false;

/** Tell the player where the session log lives, once the sink has resolved it. */
function logDebugLogPath(): void {
  if (loggedDebugPath) return;
  const path = debugLogPath();
  if (!path) return;
  loggedDebugPath = true;
  logToConsole(`[System] Session log: ${path}`, 'system');
}

async function logJellyseerrStatus(gapCount: number): Promise<void> {
  logDebugLogPath();
  if (gapCount > 0) {
    logToConsole(`[System] Jellyseerr: ${gapCount} missing title(s) shelved in partly-owned collections.`, 'system');
  }
  if (comingSoonMovies.length > 0) {
    logToConsole(`[System] Jellyseerr: ${comingSoonMovies.length} coming-soon title(s) found.`, 'system');
  }
  if (discoveryMovies.length > 0) {
    logToConsole(`[System] Jellyseerr: ${discoveryMovies.length} trending title(s) shelved with a REQUEST sticker.`, 'system');
  }
  if (isDemoMode || gapCount + comingSoonMovies.length + discoveryMovies.length > 0) return;

  if (!getJellyseerrConfig()) {
    logToConsole('[System] Jellyseerr: not configured — coming-soon and recommendations disabled.', 'system');
    return;
  }
  const ping = await pingJellyseerr();
  if (ping.ok) {
    logToConsole('[System] Jellyseerr: connected, but no requests or discoveries to shelve.', 'system');
  } else {
    logToConsole(`[System] Jellyseerr ERROR: ${ping.reason} — coming-soon and recommendations are OFF. Re-check the URL and API key on the membership screen.`, 'system');
    reportError(`[Jellyseerr Misconfigured] ${ping.reason} — coming-soon and recommendations are OFF.`, undefined, 'warn', 'boot');
  }
}

/**
 * Fill the holes in partly-owned collections: for every Jellyfin BoxSet that
 * carries a TMDB collection id, ask Jellyseerr for the full member list and
 * splice the titles you DON'T own into the same library's movie list, so they
 * take their real chronological place on the shelf (see fetchCollectionGaps).
 *
 * Must run after the Jellyfin sync — it reads collectionTmdbIds, which the
 * membership pass populates — and before StoreScene builds its layouts, since
 * StorePlan.buildLibraryLayouts() memoizes on first use.
 *
 * Same never-block-boot treatment as the loaders above: any failure just means
 * shelves with no gap cases on them.
 */
async function mergeCollectionGaps(libraries: JellyfinLibrary[]): Promise<number> {
  const TIMEOUT_MS = 15_000;
  const { syncStats: stats, tmdbIds } = syncedCollectionMetadata();

  // Only ask about collections actually represented on these shelves, and let
  // the owned members supply the library + genres each gap should inherit.
  const targets: CollectionGapTarget[] = [];
  const genresByCollection = new Map<string, Set<string>>();
  const libraryByCollection = new Map<string, string>();
  // One owned member's own TMDB id per collection, to recover a collection id
  // for BoxSets that carry none (the common case for hand-made collections).
  const memberTmdbByCollection = new Map<string, number>();
  for (const lib of libraries) {
    for (const m of lib.movies) {
      if (!m.collectionName) continue;
      if (!libraryByCollection.has(m.collectionName)) libraryByCollection.set(m.collectionName, lib.name);
      if (typeof m.tmdbId === 'number' && !memberTmdbByCollection.has(m.collectionName)) {
        memberTmdbByCollection.set(m.collectionName, m.tmdbId);
      }
      let genres = genresByCollection.get(m.collectionName);
      if (!genres) { genres = new Set<string>(); genresByCollection.set(m.collectionName, genres); }
      for (const g of m.genres || []) genres.add(g);
    }
  }

  // A BoxSet id is the fast path, not the only path: anything shelved but
  // unscraped gets its collection id looked up through a member instead.
  const collectionIds = new Map(tmdbIds);
  const unresolved: { collectionName: string; memberTmdbId: number }[] = [];
  for (const [collectionName, memberTmdbId] of memberTmdbByCollection) {
    if (collectionIds.has(collectionName)) continue;
    unresolved.push({ collectionName, memberTmdbId });
  }
  if (unresolved.length > 0) {
    logToConsole(
      `[System] Collections: ${unresolved.length} of ${stats.boxSets} carry no TMDB collection id — ` +
      'looking them up through a title you own.',
      'system'
    );
    try {
      // Same never-block-boot contract as every other loader here: one lookup
      // per collection is a lot of round trips, so cap the whole step rather
      // than let a slow server hold the store closed. Partial results are
      // fine — whatever resolved in time still gets its gaps.
      const recovered = await Promise.race([
        resolveCollectionTmdbIds(unresolved),
        new Promise<Map<string, number>>((resolve) =>
          setTimeout(() => resolve(new Map()), TIMEOUT_MS)
        ),
      ]);
      recovered.forEach((id, name) => collectionIds.set(name, id));
    } catch (e) {
      console.warn('[Jellyseerr] Collection id recovery failed:', e);
    }
  }

  if (collectionIds.size === 0) {
    logToConsole(
      `[System] Collections: ${stats.boxSets} found, none could be matched to a TMDB collection — ` +
      'no missing-entry cases possible.',
      'system'
    );
    return 0;
  }

  for (const [collectionName, tmdbCollectionId] of collectionIds) {
    if (!libraryByCollection.has(collectionName)) continue; // BoxSet with no synced members
    targets.push({
      collectionName,
      tmdbCollectionId,
      libraryName: libraryByCollection.get(collectionName),
      genres: [...(genresByCollection.get(collectionName) || [])],
    });
  }
  if (targets.length === 0) {
    logToConsole(
      `[System] Collections: ${collectionIds.size} matched collection(s), but none has a title ` +
      'on these shelves to hang its missing entries beside — no missing-entry cases possible.',
      'system'
    );
    return 0;
  }
  logToConsole(
    `[System] Collections: checking ${targets.length} of ${stats.boxSets} for missing entries.`,
    'system'
  );

  let gaps: Movie[] = [];
  try {
    const timeoutPromise = new Promise<Movie[]>((resolve) =>
      setTimeout(() => resolve([]), TIMEOUT_MS)
    );
    gaps = await Promise.race([fetchCollectionGaps(targets), timeoutPromise]);
  } catch (e) {
    console.warn('[Jellyseerr] Failed to load collection gaps:', e);
    return 0;
  }

  // Local ownership join before shelving: Jellyseerr already skipped entries
  // its own records call available, but a Jellyfin item scraped with no (or a
  // different) Tmdb provider id slips that check — and a "missing" case for a
  // film standing two slots over is the worst lie a shelf can tell. Same
  // title within a year counts as the same film; a conflicting year is a
  // genuinely different entry (collections hold same-named remakes) and keeps
  // its gap case.
  const ownedTmdbIds = new Set<number>();
  const ownedYearsByTitle = new Map<string, number[]>();
  for (const lib of libraries) {
    for (const m of lib.movies) {
      if (m.collectionGap || m.discovery || m.comingSoon || m.game) continue;
      if (typeof m.tmdbId === 'number') ownedTmdbIds.add(m.tmdbId);
      for (const key of titleMatchKeys(m.title)) {
        const years = ownedYearsByTitle.get(key);
        if (years) years.push(m.year);
        else ownedYearsByTitle.set(key, [m.year]);
      }
    }
  }
  let merged = 0;
  const skippedOwned: string[] = [];
  for (const gap of gaps) {
    const lib = libraries.find((l) => l.name === gap.libraryName) || libraries[0];
    if (!lib) continue;
    const years: number[] = [];
    for (const key of titleMatchKeys(gap.title)) {
      const ys = ownedYearsByTitle.get(key);
      if (ys) years.push(...ys);
    }
    if (
      (typeof gap.tmdbId === 'number' && ownedTmdbIds.has(gap.tmdbId)) ||
      years.some((y) => !(y > 0) || !(gap.year > 0) || Math.abs(y - gap.year) <= 1)
    ) {
      skippedOwned.push(`"${gap.title}" (${gap.year || '?'})`);
      continue;
    }
    lib.movies.push(gap);
    merged++;
  }
  if (skippedOwned.length > 0) {
    logToConsole(
      `[System] Collections: skipped ${skippedOwned.length} "missing" entr(ies) already on the shelf: ` +
      `${skippedOwned.join(', ')}.`,
      'system'
    );
  }
  // Collections to check but nothing missing in any of them is either a
  // complete library or a failed Jellyseerr lookup — the loaders swallow the
  // difference, so at least don't leave the shelf silently unchanged.
  if (merged === 0) {
    logToConsole(
      `[System] Collections: checked ${targets.length}, found nothing missing — ` +
      'either you own them complete, or Jellyseerr rejected the lookup (see its status line).',
      'system'
    );
  }
  return merged;
}

/**
 * Fetch the Romm video-game library for the T18 VIDEO GAMES section, same
 * never-block-boot treatment as the Jellyseerr loaders. No-op / [] when Romm
 * isn't configured, so an unconfigured store issues zero game requests. Also
 * a no-op — zero Romm requests, no game section — while the Video Games
 * feature itself is switched off (bb_games_enabled, default false): fetchGames()
 * would otherwise happily return demo titles even with no Romm server
 * configured, so the section has to be gated here rather than on config alone.
 */
async function loadGameMovies(): Promise<void> {
  if (!getSetting<boolean>('bb_games_enabled')) { gameMovies = []; return; }
  const steamEnabled = localStorage.getItem('steam_enabled') === '1';
  // Both optional sources own their timeouts. Steam review scanning can take
  // longer than the small Romm department and reports its progress in settings.
  // A chosen EmulationStation folder is a real library too, so it displaces the
  // bundled demo titles exactly as a connected Steam account does.
  const [romm, steam, es] = await Promise.allSettled([
    !getRommConfig() && (steamEnabled || esConfigured() || localStorage.getItem('steam_configured') === '1') ? Promise.resolve([] as Movie[]) : fetchGames(),
    loadSteamGames(),
    loadEsGames(),
  ]);
  gameMovies = [...(romm.status === 'fulfilled' ? romm.value : []), ...(steam.status === 'fulfilled' ? steam.value : []), ...(es.status === 'fulfilled' ? es.value : [])];
  if (romm.status === 'rejected') logToConsole('[System] Romm could not refresh its games.', 'system');
  if (steam.status === 'rejected') logToConsole('[System] Steam needs attention in Video Games settings.', 'system');
  logToConsole(`[System] Video games: ${gameMovies.length} titles loaded.`, 'system');
}

/**
 * Consolidated UI state — replaces the scattered individual booleans.
 */
const ui = {
  isPowerMenuOpen: false,
  isSettingsDrawerOpen: false,
  isLoginOpen: false,
  isExitConfirmOpen: false,
  isPlaybackActive: false,
  isScreensaverActive: false,
  isVersionPickerOpen: false,
  isSearchOpen: false,
  isCandyCheckoutOpen: false,
  isFeedbackOpen: false,
  // The clerk's terminal at the checkout counter, showing the same options as
  // the power menu but drawn on the desk CRT (counter-terminal-flow.ts). Not an
  // overlay — it's in-scene — but it owns the arrow keys while docked, so it
  // joins isAnyOverlayOpen to keep shelf navigation from running underneath.
  isCounterTerminalOpen: false,
  // NEW STORE SETUP on the same CRT (#41, store-setup-flow.ts): the opening-
  // day / failure-state terminal the empty store docks to. Same in-scene-but-
  // owns-the-keys treatment as the manager terminal above.
  isSetupOpen: false,

  /**
   * The emblem studio (#111) — the logo composer's own wide surface, opened
   * over the Store Brand drawer page. A GETTER rather than a flag: the studio
   * module already knows whether it is built, and a second copy of that
   * answer here is one more thing that can disagree with the DOM.
   */
  get isEmblemStudioOpen(): boolean {
    return isEmblemStudioOpen();
  },

  /** True if any overlay is blocking main navigation */
  get isAnyOverlayOpen(): boolean {
    return this.isPowerMenuOpen || this.isSettingsDrawerOpen || this.isLoginOpen || this.isExitConfirmOpen
      || this.isVersionPickerOpen || this.isSearchOpen || this.isCandyCheckoutOpen
      || this.isFeedbackOpen || this.isCounterTerminalOpen || this.isSetupOpen
      || this.isEmblemStudioOpen || isMembershipPickerOpen();
  }
};

let powerMenuIndex = 0;
// Demo mode replaces the unusable logout/exit rows with the standing project route (#133).
const powerButtons = isDemoMode
  ? ['btn-settings', ES_GAMES_BUTTON_ID, 'btn-suspend', 'btn-cec-toggle', PROJECT_PAGE_BUTTON_ID, 'btn-cancel']
  : ['btn-settings', ES_GAMES_BUTTON_ID, 'btn-suspend', 'btn-cec-toggle', 'btn-logout', 'btn-exit', 'btn-cancel'];

// The single CEC row toggles the display: we track the last state WE commanded
// (there's no CEC status read-back) and alternate standby/wake. If reality
// drifts (someone used the TV remote), one extra press resyncs — both CEC
// commands are idempotent no-ops when the display is already in that state.
let cecDisplayAssumedOn = true;

// Help lives in Store Settings; the terminal keeps only distinct actions.
const COUNTER_TERMINAL_ALL_ROWS = counterTerminalRows(powerButtons);
// The row list the CRT is actually drawing. counter-terminal-flow.ts holds this
// array BY REFERENCE and re-reads it on every render, so rewriting its contents
// in place is how the menu changes shape between openings.
const counterTerminalButtons = [...COUNTER_TERMINAL_ALL_ROWS];
// Rows a remote viewer must never be offered. SWITCH TO 2D MODE destroys the 3D
// scene, and the stream IS that scene's canvas — so the one system menu a
// viewer can reach (the glass power menu is DOM, invisible to them) used to
// carry the row that kills their own session, with no way back through it.
const REMOTE_HIDDEN_TERMINAL_ROWS = ['btn-flat-mode'];

/**
 * Open the desk CRT, having first rebuilt its rows for whoever is driving.
 * "Remotely driven" is a live condition, not a boot-time one, so the filter
 * runs at open time — and only at open time, since the menu index is reset
 * there too and a list that changed length mid-menu would move the cursor.
 */
function openCounterTerminal(): void {
  const remote = isRemotelyDriven();
  const rows = COUNTER_TERMINAL_ALL_ROWS.filter(
    (id) => !(remote && REMOTE_HIDDEN_TERMINAL_ROWS.includes(id)),
  );
  counterTerminalButtons.length = 0;
  counterTerminalButtons.push(...rows);
  counterTerminalOpen();
}

// Settings drawer navigation state. `settingsRowKeys` is the flat top-to-bottom
// order of focusable rows generated from the registry, with the sentinel
// '__close__' appended for the Apply & Close button. Rebuild/reload intents
// accumulate as look/performance settings change and fire once on close.
let settingsRowKeys: string[] = [];
let settingsIndex = 0;
let settingsPendingRebuild = false;
let settingsPendingReload = false;
// Set alongside settingsPendingRebuild when a bb_platform_* toggle changes —
// those are the only rebuild-triggering settings that affect what fetchGames()
// returns (platform filtering happens at request time, see romm.ts), so a
// rebuild only needs to refetch the Romm catalog when this is set. Every other
// rebuild-scene setting (theme/arrangement/medium/...) reuses the in-memory
// gameMovies list instead of paying a network round trip to redraw the wall.
let settingsPendingGameRefetch = false;
window.addEventListener('steam-catalog-changed', () => {
  gameMovies = gameMovies.filter(movie => !movie.steamAppId);
  settingsPendingGameRefetch = true;
  settingsPendingRebuild = true;
});
// Connection edits made in the drawer: a new Jellyfin password typed there is
// held here (never persisted — checkCredentialsAndLoad purges any plaintext
// password at boot) and exchanged for a fresh token on drawer close; a
// server/username change committed WITHOUT a new password sets the reset flag
// so the stale token is dropped and boot goes straight to the login/cards
// picker instead of retry-looping against the new server.
let settingsPendingJellyfinPassword: string | null = null;
let settingsPendingAuthReset = false;
let exitConfirmIndex = 1; // Default to "No, Return"
const exitButtons = ['btn-confirm-exit', 'btn-confirm-cancel'];
let aisleIndicatorInterval: number | null = null;

// Candy checkout state (T19). Focus index walks [candy rows..., Order btn,
// Skip btn] as one flat list, matching the settings drawer's single-column
// nav rather than adding a second axis just for two buttons.
const CANDY_ZIP_KEY = 'candy_delivery_zip';
let candyCheckoutRows: CandyRow[] = [];
let candyCheckoutSelected: Set<string> = new Set();
let candyCheckoutIndex = 0;
let candyCheckoutOnDone: (() => void) | null = null;

// Search state — the terminal lives on the clerk's monitor (see entrance.ts /
// StoreScene.setTerminalText), so the query itself is tracked here rather
// than read out of a DOM <input>.
let searchQuery = '';
let searchResults: Movie[] = [];
let searchResultIndex = 0;

// ─── UI Helpers ───────────────────────────────────────────────────────────────

const MAX_LOG_ENTRIES = 200;
// Ring buffer of recent log lines, attached to Shift+C feedback pins (saved as
// log.txt next to the pin) so playback narration reaches disk even when the
// on-screen log is hidden behind the video overlay.
const recentLogLines: string[] = [];

function logToConsole(message: string, type: 'system' | 'cec' | 'video' = 'system') {
  const container = document.getElementById('console-logs-container');
  const bootContainer = document.getElementById('boot-console-logs-container');

  const now = new Date();
  const timeStr = now.toTimeString().split(' ')[0];
  const formattedText = `[${timeStr}] ${message}`;

  console.log(`[UI Log] ${formattedText}`);
  recentLogLines.push(formattedText);
  if (recentLogLines.length > MAX_LOG_ENTRIES) recentLogLines.shift();

  if (container) {
    const entry = document.createElement('div');
    entry.className = `log-entry ${type}`;
    entry.innerText = formattedText;
    container.appendChild(entry);
    while (container.childNodes.length > MAX_LOG_ENTRIES) {
      container.removeChild(container.firstChild!);
    }
    container.scrollTop = container.scrollHeight;
  }

  if (bootContainer) {
    const entry = document.createElement('div');
    entry.className = `log-entry ${type}`;
    entry.innerText = formattedText;
    bootContainer.appendChild(entry);
    while (bootContainer.childNodes.length > MAX_LOG_ENTRIES) {
      bootContainer.removeChild(bootContainer.firstChild!);
    }
    bootContainer.scrollTop = bootContainer.scrollHeight;
  }
}

// Global error listener to dump frontend crashes to terminal
window.addEventListener('error', (e) => {
  const line = `[Frontend Crash] ${e.message} at ${e.filename}:${e.lineno}:${e.colno}`;
  console.error(line);
  reportError(line, { filename: e.filename, lineno: e.lineno, colno: e.colno }, 'error', 'frontend');
});
window.addEventListener('unhandledrejection', (e) => {
  const reason = e.reason?.message || e.reason?.stack || String(e.reason);
  const line = `[Frontend Unhandled Rejection] ${reason}`;
  console.error(line);
  reportError(line, undefined, 'error', 'frontend');
});

function updateMovieHUD(movie: Movie | null) {
  if (!movie || isWelcomeActive()) return;

  const isInspecting = storeScene?.mode === 'inspect';
  const requestable = isRequestTitle(movie, getJellyseerrConfig() !== null);
  const isRequestedDiscovery = typeof movie.tmdbId === 'number' &&
    (movie.discoveryRequested || isDiscoveryRequested(movie.tmdbId));

  // Update the floating bottom hint with movie-specific detail (e.g. "coming
  // soon" titles can't be played yet, so their hint differs from a normal one).
  // Remote-truthful copy (review §4.5): the couch remote has arrows, OK and
  // BACK only — never advertise letter keys, clicks, or hold gestures here.
  const hint = document.getElementById('browse-hint');
  if (hint) {
    if (isTouchInputActive()) {
      hint.textContent = touchMovieHUDText(
        !!isInspecting, !!movie.game, !!movie.discovery, !!movie.collectionGap,
        !!movie.comingSoon, !!isRequestedDiscovery, !!movie.streaming, !!(movie.streaming && isStreamingChoiceActive(movie)), requestable);
      return;
    }
    if (isInspecting) {
      if (movie.game) {
        hint.textContent = 'FLIP CASE  •  OK TO RENT & PLAY THIS GAME';
      } else if (movie.streaming) {
        hint.textContent = isStreamingChoiceActive(movie)
          ? 'ARROWS SELECT SERVICE  •  OK TO CONFIRM  •  BACK TO CANCEL'
          : 'FLIP CASE  •  OK TO CHECK OUT';
      } else if ((movie.discovery || movie.collectionGap) && !requestable) {
        hint.textContent = 'FLIP CASE  •  NOT IN STOCK';
      } else if (movie.discovery) {
        hint.textContent = isRequestedDiscovery
          ? 'FLIP CASE  •  ALREADY REQUESTED'
          : 'FLIP CASE  •  NOT IN STOCK — OK TO ORDER IT OR PASS';
      } else if (movie.collectionGap) {
        hint.textContent = isRequestedDiscovery
          ? 'FLIP CASE  •  ON ORDER — COMING SOON'
          : 'FLIP CASE  •  NOT IN STOCK — OK TO ORDER IT OR PASS';
      } else {
        hint.textContent = movie.comingSoon
          ? 'FLIP CASE  •  COMING SOON — NOT YET AVAILABLE'
          : 'FLIP CASE  •  OK TO PLAY  •  PICK A NAME ON THE BACK';
      }
    } else {
      hint.textContent = 'OK TO EXAMINE  •  BACK OUT  •  SETTINGS & HELP AT THE COUNTER';
    }
  }
}

/**
 * Sets the single-line, low-opacity floating hint shown near the bottom of
 * the screen. Only the hints that are actually valid in the given mode are
 * shown — no persistent full-width tips bar. Visibility (fade in/out) is
 * handled separately by updateBrowseHUDVisibility(), which runs continuously
 * so the hint (and the locator above it) disappear smoothly behind menus,
 * search, video playback, etc.
 */
function updateHUDForMode(mode: string) {
  const hint = document.getElementById('browse-hint');
  if (!hint) return;

  if (isWelcomeActive()) {
    hint.textContent = welcomeHUDText(isTouchInputActive());
    return;
  }

  if (isTouchInputActive()) {
    const touchText = touchHUDText(mode, !!storeScene?.canHoldToCheckout(), !!storeScene?.carryMode);
    if (touchText !== null) {
      hint.textContent = touchText;
      return;
    }
  }

  // Remote-truthful copy (review §4.5): arrows/OK/BACK vocabulary only. The
  // checkout path advertised is the one a momentary remote can actually
  // drive — BACK up to the shelf cursors, point at CHECKOUT, OK. Keyboards
  // quietly keep their extras (HOLD ENTER, C, R, X, /) unadvertised.
  let text = '';
  switch (mode) {
    case 'library-select':
      text = 'OK TO BROWSE THIS SECTION  •  BACK TO EXIT';
      break;
    case 'overview':
      // The jump index IS this view (store-subnav.ts) — say what its four
      // directions do, since there is no free-look here to advertise any more.
      text = '◀ ▶ PICK A SECTION  •  ▼ THE DISPLAYS  •  ▲ THE TVs  •  OK TO GO';
      break;
    case 'genre-select':
      // Genre picker is its own full overlay with its own chrome.
      text = '';
      break;
    case 'browse':
      // T22: with a tape in hand, surface the route to the counter.
      text = storeScene?.canHoldToCheckout()
        ? 'OK TO EXAMINE  •  CHECK OUT: BACK, THEN THE COUNTER'
        : 'OK TO EXAMINE  •  BACK OUT  •  SETTINGS & HELP AT THE COUNTER';
      break;
    case 'inspect':
      // T22: with carry mode on, the confirm takes the tape instead of playing.
      text = storeScene?.carryMode
        ? (storeScene.canHoldToCheckout()
          ? 'OK TO TAKE IT  •  CHECK OUT: BACK, THEN THE COUNTER'
          : 'OK TO TAKE IT  •  BACK TO THE SHELF')
        : 'OK TO PLAY  •  BACK TO THE SHELF  •  PICK A NAME ON THE BACK';
      break;
    case 'checkout':
      // The Left press is the manager terminal's front door — say so here,
      // standing at the very counter it lives on (UX pass 2026-08).
      text = 'OK TO CHECK OUT  •  ◀ STORE TERMINAL  •  BACK TO BROWSE';
      break;
    case 'backroom':
      // T23: home with the rentals. Arrows pick a tape, OK reads/plays it,
      // BACK tries the door (locked until the due-back time).
      text = 'ARROWS PICK A TAPE  •  OK TO READ OR PLAY  •  BACK FOR THE DOOR';
      break;
    case 'person-endcap':
      text = 'OK TO GO TO THE MOVIE  •  BACK TO RETURN';
      break;
    case 'walk-around':
      // Desktop-only surface (walk mode needs a keyboard to enter at all) —
      // the one hint that may keep its desktop vocabulary.
      text = 'WASD TO WALK  •  MOUSE / ARROWS TO LOOK  •  F TO EXIT WALK MODE';
      break;
    default:
      text = '';
  }
  hint.textContent = text;
}

/**
 * Runs continuously (see aisleIndicatorInterval) to fade the floating browse
 * locator + hint in/out based on whatever's currently on top — any modal
 * overlay, video playback, the screensaver, or the genre-select overlay
 * (which isn't tracked by `ui.*` since it's driven entirely by scene.mode).
 * Also keeps the locator's section/aisle name fresh, since library/aisle
 * changes while browsing don't otherwise push an update (only library-select
 * does, via onLibrarySelectUpdate).
 */
// Cached refs + last-written state for updateBrowseHUDVisibility: the 200 ms
// poll runs for the life of the scene (including days of deep idle), so each
// tick must cost ~nothing when nothing changed — no element lookups, and no
// classList/textContent writes that dirty style/layout with the same values.
// The elements are static in index.html and never rebuilt, so caching is safe.
let browseHudVisible: boolean | null = null;
let browseHudName: string | null = null;

function updateBrowseHUDVisibility() {
  if (isExternalGameActive()) return;
  refreshHoldCheckoutHint(); // piggyback on the same 200ms poll (cheap when unchanged)
  const locator = document.getElementById('browse-locator');
  const hint = document.getElementById('browse-hint');
  // Only present on a touch-primary device (store-touch.ts) — absent everywhere else.
  const touchControls = document.getElementById('store-touch-controls');
  if (!storeScene || !locator || !hint) return;

  const suppressed = ui.isAnyOverlayOpen || ui.isPlaybackActive || ui.isScreensaverActive
    || storeScene.mode === 'genre-select'
    // The sub-nav jump index (▼ at the bottom shelf row) owns the bottom of
    // the screen and the arrow keys while it's up — same treatment as any
    // other overlay, but it's scene-driven so `ui.*` doesn't track it.
    || storeScene.isSubNavOpen() || isAttractActive();

  // A terminal owns navigation but still needs the phone's controls. DOM
  // dialogs keep their own inputs and suppress these scene controls.
  const terminal = ui.isSetupOpen || ui.isCounterTerminalOpen || ui.isSettingsDrawerOpen || ui.isSearchOpen;
  const terminalBlocked = ui.isLoginOpen || ui.isPowerMenuOpen || ui.isExitConfirmOpen
    || ui.isVersionPickerOpen || ui.isCandyCheckoutOpen || ui.isFeedbackOpen
    || ui.isEmblemStudioOpen || isMembershipPickerOpen() || ui.isPlaybackActive || ui.isScreensaverActive;
  if (touchControls && touchControls.dataset.mode !== storeScene.mode) touchControls.dataset.mode = storeScene.mode;
  touchControls?.classList.toggle('terminal', terminal);
  syncTouchAction(storeScene, terminal);
  touchControls?.classList.toggle('visible', terminal ? !terminalBlocked : !suppressed);

  if (suppressed) {
    if (browseHudVisible !== false) {
      browseHudVisible = false;
      locator.classList.remove('visible');
      hint.classList.remove('visible');
    }
    return;
  }

  if (browseHudVisible !== true) {
    browseHudVisible = true;
    locator.classList.add('visible');
    hint.classList.add('visible');
  }

  const name = storeScene.getActiveAisleName();
  if (name !== browseHudName) {
    browseHudName = name;
    const nameEl = document.getElementById('browse-locator-name');
    if (nameEl) nameEl.textContent = name;
  }
}

// ─── Action prompt pills (live in hold-hints.ts) ─────────────────────────────
// Two extra actions advertise themselves while they're available: checking
// out with a tape in hand (T22), and crossing off a not-in-stock case ("not
// interested"). The pill copy names the remote path (review §4.5 — momentary
// buttons can't hold); the keyboard/gamepad HOLD ENTER / HOLD ▼ gestures keep
// working and the fill bars still double as their live hold-progress meters.

/**
 * True when nothing owns the keyboard, so a bare-letter shortcut (c / r / x /
 * f) or a hold gesture may fire. `ui.isAnyOverlayOpen` covers the DOM overlays
 * and the two in-scene CRT terminals; `isNavOverlayOpen()` covers the
 * scene-driven ones (▼ jump index, ceiling-TV peek) that `ui.*` cannot see.
 * Every shortcut goes through here — checking `ui.isAnyOverlayOpen` alone is
 * what let `c` open the checkout counter underneath a live jump index.
 */
function shortcutsAllowed(): boolean {
  if (isExternalGameActive()) return false;
  return !!storeScene && !ui.isAnyOverlayOpen && !ui.isPlaybackActive
    && !ui.isScreensaverActive && !storeScene.isNavOverlayOpen()
    && !hasReachableFocusedControl();
}

/** True when nothing modal/immersive should be eating the hold shortcuts. */
function holdHintsAllowed(): boolean {
  return shortcutsAllowed() && !storeScene!.isWalkAroundMode;
}

/** Show/hide the pills; cheap no-op when nothing changed (called from the HUD poll). */
function refreshHoldCheckoutHint() {
  const allowed = holdHintsAllowed();
  refreshHoldHints({
    checkout: allowed && !!storeScene?.canHoldToCheckout(),
    dismiss: allowed && !!storeScene?.canDismissSelected(),
  });
}

/** Briefly flashes/bounces a locator arrow as feedback for a left/right key press. */
function flashLocatorArrow(direction: 'left' | 'right') {
  const el = document.getElementById(`browse-locator-arrow-${direction}`);
  if (!el || el.classList.contains('hidden')) return;
  el.classList.remove('flash');
  // Force reflow so re-adding the class restarts the animation.
  void (el as HTMLElement).offsetWidth;
  el.classList.add('flash');
}

// ─── Power Menu ───────────────────────────────────────────────────────────────

function setPowerMenuSelection(index: number) {
  powerMenuIndex = index;
  powerButtons.forEach((id, idx) => {
    const btn = document.getElementById(id);
    if (btn) {
      if (idx === index) {
        btn.classList.add('selected');
        btn.focus();
      } else {
        btn.classList.remove('selected');
      }
    }
  });
}

function openPowerMenu() {
  // The pending handoff will open playback; don't put another modal under it.
  if (storeScene?.checkoutRunning || storeScene?.launchAnim) return;
  if (ui.isExitConfirmOpen) closeExitConfirm();
  ui.isPowerMenuOpen = true;
  document.getElementById('power-menu-overlay')!.classList.add('visible');
  setPowerMenuSelection(0);
  logToConsole('[Power] Opened System Control menu.', 'system');
}

function closePowerMenu() {
  ui.isPowerMenuOpen = false;
  document.getElementById('power-menu-overlay')!.classList.remove('visible');
  logToConsole('[Power] Closed System Control menu.', 'system');
}

// ─── Counter terminal (diegetic power menu) ──────────────────────────────────
//
// The same actions as the power menu above, drawn on the clerk's desk CRT
// instead of a glass overlay: press Left at the checkout counter and the camera
// docks to the terminal (reusing the diegetic-search dock, see
// StoreScene.enterSearchMode) with the options rendered in amber phosphor.
//
// Rows are the SAME `powerButtons` ids the overlay uses (plus the CRT-only
// STREAMING SERVICES and MEDIA RELEASE DATE rows — see counterTerminalButtons)
// and dispatch through the same executePowerMenuAction(), so the two views can
// never drift out of sync. The controller itself (menu state + the #42 date
// sub-screen) lives in counter-terminal-flow.ts; this is its one wiring point.
initCounterTerminalFlow({
  scene: () => storeScene,
  ui,
  buttons: counterTerminalButtons,
  execute: (btnId) => executePowerMenuAction(btnId),
  openSettings: () => openSettingsDrawer(null, true),
  keyClick: () => retailAudio.playKeyClick(),
  log: (msg) => logToConsole(msg, 'system'),
  rebuild: () => rebuildStoreScene(),
});

// ─── Settings Drawer ───────────────────────────────────────────────────────
//
// A single schema-driven drawer generated from the settings registry
// (src/settings.ts), replacing the old per-option overlays that each called
// location.reload(). Changes accumulate while the drawer is open: 'live'
// settings apply instantly, while 'rebuild-scene' and 'reload' settings just
// persist and flag their intent, so an entire drawer session collapses into at
// most one scene rebuild (no page reload) or one reload — never one per toggle.

const SETTINGS_CLOSE_KEY = '__close__';
const SWITCH_MEMBER_KEY = '__switch_member__';
const SETTINGS_BACK_KEY = '__back__';
const SETTINGS_GROUP_PREFIX = '__group__:';
// SETTINGS_SUBPAGE_PREFIX comes from settings.ts: custom panels emit sub-page
// rows of their own (the Store Brand page's Emblem Editor row), so the prefix
// can't live only here.

// The drawer is paginated: a category index page (settingsPage === null) with
// one row per settings group, and one sub-page per group. Keeping each area
// (store layout vs. game platforms vs. connection...) on its own page stops
// the drawer from being a single overwhelming scroll of every setting.
// Groups can nest sub-pages, such as Video Games → Platforms.
// 'Controls' is the Controls & Help reference page (src/controls-help.ts) —
// inert rows, no registry entries, same nav machinery.
let settingsPage: SettingGroup | 'Controls' | null = null;
const settingsSurface = new SettingsSurface();
let settingsSubpage: string | null = null;

/** Build the drawer DOM for the current page. Rows are updated in place. */
function generateSettingsDrawer() {
  const groupsEl = document.getElementById('settings-groups');
  if (!groupsEl) return;
  settingsSurface.setPage(settingsPage);
  groupsEl.innerHTML = '';
  groupsEl.scrollTop = 0;
  settingsRowKeys = [];

  const titleEl = document.querySelector('#settings-drawer-overlay .settings-title');
  if (titleEl) {
    titleEl.textContent =
      settingsPage === 'Controls' ? 'CONTROLS & HELP'
          : settingsSubpage ? settingsSubpage.toUpperCase()
            : settingsPage ? settingsPage.toUpperCase()
              : 'STORE SETTINGS';
  }

  const makeRow = (key: string, label: string, hint: string | undefined, value: string, valueId?: string) => {
    const row = document.createElement('button');
    row.className = 'settings-row';
    row.id = `setting-row-${key}`;
    row.type = 'button';
    // Hints render as ONE line in the gold footer bar for the selected row
    // only (updateSettingsCrtChrome) — never as a paragraph inside the row.
    if (hint) row.dataset.hint = hint;
    row.innerHTML = `
      <span class="settings-row-main">
        <span class="settings-row-label">${label}</span>
      </span>
      <span class="settings-row-leader" aria-hidden="true"></span>
      <span class="settings-row-value"${valueId ? ` id="${valueId}"` : ''}>${value}</span>
    `;
    const rowIndex = settingsRowKeys.length;
    row.addEventListener('click', () => {
      setSettingsSelection(rowIndex);
      activateSetting(key, 1);
    });
    row.addEventListener('pointerenter', () => setSettingsSelection(rowIndex));
    settingsRowKeys.push(key);
    return row;
  };

  // Text/secret settings (the Connection group) render an actual <input>
  // instead of a cycling value span. Commits happen on the input's 'change'
  // event — i.e. blur or Enter, never per keystroke — so editing a URL doesn't
  // queue a reload on every character.
  const makeTextRow = (def: SettingDef) => {
    const row = document.createElement('div');
    row.className = 'settings-row settings-text-row';
    row.id = `setting-row-${def.key}`;
    row.tabIndex = -1; // focusable by setSettingsSelection, not in tab order
    const textHint = resolveHint(def);
    if (textHint) row.dataset.hint = textHint; // footer-bar hint, see makeRow
    const main = document.createElement('span');
    main.className = 'settings-row-main';
    main.innerHTML = `
      <span class="settings-row-label">${def.label}</span>
    `;
    const input = document.createElement('input');
    input.type = def.kind === 'secret' ? 'password' : 'text';
    input.className = 'settings-row-input';
    input.id = `setting-input-${def.key}`;
    input.autocomplete = 'off';
    input.spellcheck = false;
    // jellyfin_password is never persisted, so its input always starts blank.
    let committed = getSetting<string>(def.key) || '';
    input.value = committed;
    input.placeholder = def.kind === 'secret' ? '••••••••' : '(not set)';
    input.addEventListener('change', () => {
      committed = input.value.trim();
      input.value = committed;
      commitTextSetting(def.key, committed);
    });
    input.addEventListener('keydown', (e) => {
      // InputManager ignores all keys while an input has focus, so edit-mode
      // exits are handled here: Enter commits (via the change event), Escape
      // reverts; both hand focus back to the row so remote nav resumes.
      // stopPropagation, or the same keystroke reaches InputManager's window
      // listener AFTER focus moved back to the row and re-enters edit mode.
      if (e.key === 'Escape') input.value = committed;
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        input.blur();
        row.focus();
      }
    });
    const rowIndex = settingsRowKeys.length;
    row.addEventListener('pointerenter', () => setSettingsSelection(rowIndex));
    row.addEventListener('click', () => {
      setSettingsSelection(rowIndex);
      input.focus();
    });
    row.appendChild(main);
    row.appendChild(input);
    settingsRowKeys.push(def.key);
    return row;
  };

  if (settingsPage === null) {
    // Category index page: one row per group.
    const groupEl = document.createElement('div');
    groupEl.className = 'settings-group';
    for (const group of visibleGroups()) {
      groupEl.appendChild(makeRow(SETTINGS_GROUP_PREFIX + group, group, GROUP_HINTS[group], '›'));
    }
    // Controls & Help (UX pass 2026-08): the controls reference, top-level so
    // a new user finds it before they need it.
    groupEl.appendChild(makeRow(
      SETTINGS_GROUP_PREFIX + 'Controls', 'Controls & Help',
      'What every button does — remote, keyboard, gamepad.', '›'));
    groupsEl.appendChild(groupEl);

    // Account (T17): not a settings-registry entry -- switching who's logged
    // in isn't a persisted "value," it tears down the session and re-shows the
    // membership card picker. Only worth showing once we actually have a
    // server URL to fetch cards from.
    if (localStorage.getItem('jellyfin_url') || localStorage.getItem('plex_account_token')) {
      const accountGroupEl = document.createElement('div');
      accountGroupEl.className = 'settings-group';
      const accountTitleEl = document.createElement('div');
      accountTitleEl.className = 'settings-group-title';
      accountTitleEl.textContent = 'Account';
      accountGroupEl.appendChild(accountTitleEl);
      accountGroupEl.appendChild(makeRow(SWITCH_MEMBER_KEY, 'Switch Member', 'Return to the membership card picker.', ''));
      accountGroupEl.appendChild(makeRow(FORGET_SERVER_KEY, 'Forget This Server & Start Over', 'Wipe every saved credential. Press again to confirm.', ''));
      groupsEl.appendChild(accountGroupEl);
    }


  } else {
    // One group's settings (or a sub-page), headed by a
    // Back row.
    const groupEl = document.createElement('div');
    groupEl.className = 'settings-group';
    groupEl.appendChild(makeRow(SETTINGS_BACK_KEY, '‹ Back', 'Return to all settings.', ''));
    const appendDefRow = (def: SettingDef) => {
      if (def.kind === 'text' || def.kind === 'secret') {
        groupEl.appendChild(makeTextRow(def));
      } else {
        groupEl.appendChild(makeRow(def.key, def.label, resolveHint(def), '', `setting-value-${def.key}`));
      }
    };
    if (settingsPage === 'Video Games' && settingsSubpage === null) buildSteamControls(groupEl, {
      registerRow: (key) => { settingsRowKeys.push(key); return settingsRowKeys.length - 1; },
      selectRow: setSettingsSelection,
      dirty: () => { settingsPendingGameRefetch = true; settingsPendingRebuild = true; refreshSettingsValues(); updateSettingsStatus(); },
    });
    if (settingsPage === 'Video Games' && settingsSubpage === null) buildEsControls(groupEl, {
      registerRow: (key) => { settingsRowKeys.push(key); return settingsRowKeys.length - 1; },
      selectRow: setSettingsSelection,
      dirty: () => { settingsPendingGameRefetch = true; settingsPendingRebuild = true; refreshSettingsValues(); updateSettingsStatus(); },
    });
    if (settingsPage === 'Store Brand') {
      for (const def of settingsInGroup('Store Brand')) appendDefRow(def);
      // Custom LogoSpec editor page (live preview, presets, pickers/sliders) —
      // built by settings.ts; its rows join settingsRowKeys / the selection
      // flow here, and activateSetting() delegates back via activateBrandRow.
      buildStoreBrandPanel(groupEl, {
        onDirty: () => {
          scheduleConfigPush();
          settingsPendingRebuild = true;
          updateSettingsStatus();
        },
        // Backing out of the emblem studio (#111) lands here. Not cosmetic: the
        // Emblem Editor row's "N layers" value is stale by then, and rebuilding
        // the panel is what makes its row kit the current one again after the
        // studio's displaced it.
        onRefreshPage: () => {
          if (!ui.isSettingsDrawerOpen) return;
          generateSettingsDrawer();
          refreshSettingsValues();
          setSettingsSelection(Math.max(0, settingsRowKeys.indexOf(EMBLEM_OPEN_ROW_KEY)));
        },
        // W3 custom-wrap uploads change box-panel art cached on shared +
        // per-title materials a no-reload rebuild preserves — full reload,
        // same as the bb_cover_* rows.
        onNeedsReload: () => {
          settingsPendingReload = true;
          updateSettingsStatus();
        },
        registerRow: (key) => {
          settingsRowKeys.push(key);
          return settingsRowKeys.length - 1;
        },
        selectRow: (idx) => setSettingsSelection(idx),
      });
    } else if (settingsPage === 'Controls') {
      // Controls & Help: inert reference rows (src/controls-help.ts).
      buildControlsHelpPanel(groupEl, {
        registerRow: (key) => {
          settingsRowKeys.push(key);
          return settingsRowKeys.length - 1;
        },
        selectRow: (idx) => setSettingsSelection(idx),
      });
    } else if (settingsSubpage !== null) {
      for (const def of settingsInSubpage(settingsPage, settingsSubpage)) appendDefRow(def);
    } else {
      for (const action of SETTINGS_ACTIONS.filter(a => a.group === settingsPage && getSetting<string>('bb_render_mode') !== 'flat'))
        groupEl.appendChild(makeRow(action.id, action.label, action.hint, '›'));
      // Group page: plain rows in registration order, with each sub-page
      // collapsed into a single "<name> ›" row at its first member's slot.
      const subpagesSeen = new Set<string>();
      for (const def of allSettings()) {
        if (def.group !== settingsPage || def.hidden) continue;
        if (def.visibleWhen && !def.visibleWhen()) continue;
        if (def.subpage) {
          if (!subpagesSeen.has(def.subpage)) {
            subpagesSeen.add(def.subpage);
            const subpageHint = def.subpage === 'Overhead TVs'
              ? `Ceiling CRT TV status: ${formatAmbientTvStatus()}. Configure library feeds and fallback.`
              : SUBPAGE_HINTS[def.subpage];
            groupEl.appendChild(makeRow(
              SETTINGS_SUBPAGE_PREFIX + def.subpage, def.subpage,
              subpageHint, '›'));
          }
          continue;
        }
        appendDefRow(def);
      }
    }
    groupsEl.appendChild(groupEl);
  }

  settingsRowKeys.push(SETTINGS_CLOSE_KEY);
  const closeBtn = document.getElementById('btn-settings-close');
  if (closeBtn) {
    // Property assignment (not addEventListener): the drawer regenerates on
    // every page change and the fixed close button must not stack listeners.
    const closeIndex = settingsRowKeys.length - 1;
    closeBtn.dataset.hint = 'Apply your choices and return to the store.';
    closeBtn.onclick = () => closeSettingsDrawer();
    closeBtn.onpointerenter = () => setSettingsSelection(closeIndex);
  }
}

function updateSettingsCrtChrome() {
  settingsSurface.update(settingsRowKeys, settingsIndex);
}

/** Refresh every row's displayed value from the registry / live scene state. */
function refreshSettingsValues() {
  // Mirror live scene state back into the registry so the rows show reality
  // (e.g. the outside mode randomized at boot) rather than stale defaults.
  if (storeScene) {
    setSetting('bb_outside', storeScene.getOutsideMode());
  }
  // Rows outside the current page have no element to update.
  for (const def of allSettings()) {
    const el = document.getElementById(`setting-value-${def.key}`);
    if (el) el.textContent = currentValueLabel(def.key);
    const rowEl = document.getElementById(`setting-row-${def.key}`);
    if (rowEl) {
      const hint = resolveHint(def);
      if (hint) rowEl.dataset.hint = hint;
    }
  }
  const tvSubpageRow = document.getElementById(`setting-row-${SETTINGS_SUBPAGE_PREFIX}Overhead TVs`);
  if (tvSubpageRow) {
    tvSubpageRow.dataset.hint = `Ceiling CRT TV status: ${formatAmbientTvStatus()}. Configure library feeds and fallback.`;
  }
}

function setSettingsSelection(index: number) {
  settingsIndex = index;
  // Show the selected option on the active surface before moving focus.
  updateSettingsCrtChrome();
  settingsRowKeys.forEach((key, idx) => {
    const id = key === SETTINGS_CLOSE_KEY ? 'btn-settings-close' : `setting-row-${key}`;
    const el = document.getElementById(id);
    if (!el) return;
    if (idx === index) {
      el.classList.add('selected');
      el.focus();
    } else {
      el.classList.remove('selected');
    }
  });
}

/** Apply a change to one setting. `dir` is +1 (next) or -1 (previous). */
function activateSetting(key: string, dir: number) {
  if (key === SETTINGS_CLOSE_KEY) {
    closeSettingsDrawer();
    return;
  }
  if (key === SETTINGS_BACK_KEY) {
    if (settingsSubpage !== null) {
      // Back off a sub-page: return to its group page, on the sub-page's row.
      const fromSub = settingsSubpage;
      settingsSubpage = null;
      generateSettingsDrawer();
      refreshSettingsValues();
      const idx = settingsRowKeys.indexOf(SETTINGS_SUBPAGE_PREFIX + fromSub);
      setSettingsSelection(Math.max(0, idx));
      return;
    }
    const fromPage = settingsPage;
    settingsPage = null;
    generateSettingsDrawer();
    refreshSettingsValues();
    // Return to the category row we came from.
    const idx = settingsRowKeys.indexOf(SETTINGS_GROUP_PREFIX + fromPage);
    setSettingsSelection(Math.max(0, idx));
    return;
  }
  if (key.startsWith(HELP_ROW_PREFIX)) {
    return; // Controls & Help rows are a reference card, not knobs
  }
  if (key.startsWith(SETTINGS_GROUP_PREFIX)) {
    if (dir < 0) return; // Left on a category row shouldn't open its page
    settingsPage = key.slice(SETTINGS_GROUP_PREFIX.length) as SettingGroup;
    settingsSubpage = null;
    generateSettingsDrawer();
    refreshSettingsValues();
    // Row 0 is Back; land on the first actual setting.
    setSettingsSelection(settingsRowKeys.length > 2 ? 1 : 0);
    return;
  }
  if (key.startsWith(SETTINGS_SUBPAGE_PREFIX)) {
    if (dir < 0) return; // Left on a sub-page row shouldn't open it
    settingsSubpage = key.slice(SETTINGS_SUBPAGE_PREFIX.length);
    generateSettingsDrawer();
    refreshSettingsValues();
    setSettingsSelection(settingsRowKeys.length > 2 ? 1 : 0);
    return;
  }
  if (key === SWITCH_MEMBER_KEY) {
    closeSettingsDrawer(false);
    switchMember();
    return;
  }
  if (key === FORGET_SERVER_KEY) { if (activateForgetServer()) closeSettingsDrawer(false); return; }
  if (key.startsWith(BRAND_ROW_PREFIX)) {
    // Store Brand rows carry their own controls; settings.ts routes dir.
    activateBrandRow(key, dir);
    return;
  }
  const action = SETTINGS_ACTIONS.find(a => a.id === key);
  if (action) {
    if (dir < 0) return;
    void Promise.resolve(closeSettingsDrawer(false)).then(() =>
      counterTerminalOpenPage(action.id, () => openSettingsDrawer(action.group)));
    return;
  }
  const def = allSettings().find((d) => d.key === key);
  if (!def) return;
  if (def.kind === 'readout') {
    return; // Readout rows are informational and cannot be toggled
  }

  if (def.kind === 'toggle') {
    setSetting(key, !getSetting<boolean>(key));
  } else if (def.kind === 'cycle') {
    // nextCycleValue wraps forward; for a backward step, walk to the entry
    // before the current one.
    if (dir < 0 && def.values && def.values.length > 0) {
      const cur = String(getSetting(key));
      const i = def.values.findIndex((v) => v.id === cur);
      const prev = def.values[(i - 1 + def.values.length) % def.values.length];
      setSetting(key, prev.id);
    } else {
      setSetting(key, nextCycleValue(key));
    }
  } else {
    // text/secret: activation just moves focus into the row's input; the
    // commit happens on the input's change event (see commitTextSetting).
    document.getElementById(`setting-input-${key}`)?.focus();
    return;
  }

  if (key === 'bb_theme') {
    applyThemeCssVars(getActiveTheme());
    // The cycle's "Mom & pop" entry changes the STORE FORMAT, which only a
    // full page load can apply (store-format.ts header) — so a pick that
    // crosses the era/mom-and-pop line escalates the batched rebuild to a
    // reload. The row's onChange keeps bb_store_format itself in lockstep.
    if ((String(getSetting('bb_theme')) === 'mom-and-pop') !== isMomAndPop()) {
      settingsPendingReload = true;
    }
  }

  // Route the change by apply mode.
  if (def.applyMode === 'live' && def.apply && storeScene) {
    def.apply(getSetting(def.key), storeScene);
    // Render-on-demand (issue #24): a live settings tweak changes the picture but
    // doesn't move the camera, so wake the throttled renderer explicitly.
    storeScene.requestRender();
  } else if (def.applyMode === 'rebuild-scene') {
    settingsPendingRebuild = true;
    // Arrangement changes must be marked as an explicit user choice, or the
    // next boot resets bb_arrangement to herringbone (see initializeStoreScene).
    if (key === 'bb_arrangement') localStorage.setItem('bb_arrangement_user', '1');
    // Platform toggles change what fetchGames() returns, so the rebuild needs
    // a fresh Romm fetch; every other rebuild-scene setting can reuse gameMovies.
    // GAMES ONLY changes it the most of all — it swaps a 192-case budgeted
    // slice for the entire Romm library (and back) — so it refetches too.
    if (key.startsWith('bb_platform_') || key === 'bb_games_only' || key === 'bb_games_enabled' || key === 'bb_steam_review_tier') settingsPendingGameRefetch = true;
  } else if (def.applyMode === 'reload') {
    settingsPendingReload = true;
  }

  // The FPS overlay is scene-independent (a DOM box fed by the perf tracer), so
  // apply it even when the live branch above bailed for want of a StoreScene —
  // i.e. from the drawer in 2.5D mode. enableFpsMeter is idempotent.
  if (key === FPS_METER_KEY) enableFpsMeter(getSetting<boolean>(key));

  // Toggling the games master switch changes which rows exist on this page
  // (platform toggles and Romm fields are gated on it via visibleWhen), so
  // rebuild the page in place to reveal/hide them immediately. GAMES ONLY does
  // the same to Platforms; rental mode reveals its short test timer.
  if (key === 'bb_games_enabled' || key === 'bb_games_only' || key === 'bb_rental_mode') {
    generateSettingsDrawer();
    refreshSettingsValues();
    setSettingsSelection(Math.max(0, settingsRowKeys.indexOf(key)));
  }

  // Post-commit hook (e.g. changing Store Theme detaches era-follow so the
  // pick can stick). Runs BEFORE the value/hint refresh below so both render
  // the post-hook truth — the theme row must lose its "(AUTO)" the moment the
  // follow detaches, not on the next drawer open.
  const note = def.onChange?.(getSetting(key));
  if (typeof note === 'string') logToConsole(`[System] ${note}`, 'system');
  if (typeof def.hint === 'function') {
    const row = document.getElementById(`setting-row-${key}`);
    if (row) row.dataset.hint = def.hint();
    updateSettingsCrtChrome(); // the footer bar shows the selected row's hint
  }

  const el = document.getElementById(`setting-value-${key}`);
  if (el) el.textContent = currentValueLabel(key);
  updateSettingsStatus();
  updateSettingsCrtChrome();
  logToConsole(`[Settings] ${def.label}: ${currentValueLabel(key)}`, 'system');
}

/**
 * Commit a text/secret drawer edit (fires on the input's change event — i.e.
 * blur or Enter, never per keystroke). An empty value clears the stored key,
 * same as leaving the matching login-form field blank.
 */
function commitTextSetting(key: string, raw: string) {
  const def = getSettingDef(key);
  if (!def) return;
  const value = raw.trim();
  if (key === 'jellyfin_password') {
    // Never persisted: held in memory and exchanged for a fresh token on
    // drawer close (see finishConnectionEditsAndReload). Blank = keep session.
    settingsPendingJellyfinPassword = value || null;
    if (value) settingsPendingReload = true;
    updateSettingsStatus();
    return;
  }
  const prev = getSetting<string>(key) || '';
  if (value === prev) return; // no-op edit — don't queue a reload
  if (value) setSetting(key, value);
  else localStorage.removeItem(key);
  // A different server or user invalidates the saved token; flag it so the
  // reload path can drop the token unless a new password re-auths first.
  if (key === 'jellyfin_url' || key === 'jellyfin_username') settingsPendingAuthReset = true;
  if (def.applyMode === 'reload') settingsPendingReload = true;
  if (key === 'jellyseerr_url' || key === 'jellyseerr_apikey') {
    void verifySeerrCredentialsLive(undefined, 'settings').then((res) => {
      updateSettingsCrtChrome();
      if (res.ok) {
        logToConsole('[Settings] Jellyseerr connected.', 'system');
      } else if (res.reason && res.reason !== 'not configured') {
        logToConsole(`[Settings] Jellyseerr error: ${res.reason}`, 'system');
      }
    });
  }
  updateSettingsStatus();
  updateSettingsCrtChrome();
  logToConsole(`[Settings] ${def.label} updated.`, 'system');
}

/** Advance / activate whatever row is currently selected. */
function activateSelectedSetting(dir: number = 1) {
  activateSetting(settingsRowKeys[settingsIndex], dir);
}

function updateSettingsStatus() {
  const status = document.getElementById('settings-status');
  if (!status) return;
  if (settingsPendingReload) {
    status.textContent = 'Changes saved — the app will restart when you close this menu.';
  } else if (settingsPendingRebuild) {
    status.textContent = 'Store look will update when you close this menu.';
  } else {
    status.textContent = 'Changes apply as you make them.';
  }
}

let elementBeforeSettingsOpened: HTMLElement | null = null;

/** Open ordinary settings on the desk CRT; visual editors use the full screen. */
function openSettingsDrawer(page: SettingGroup | 'Controls' | null = null, fromTerminal = false) {
  if (ui.isPowerMenuOpen) closePowerMenu();

  if (getSetting<string>('bb_render_mode') === 'flat') {
    elementBeforeSettingsOpened = document.querySelector('.case.is-focused, .flat-library-card.is-focused, .flat-menu-btn.is-focused, .flat-back-btn.is-focused') as HTMLElement;
    if (elementBeforeSettingsOpened) {
      elementBeforeSettingsOpened.classList.remove('is-focused');
    }
  }

  settingsSurface.open(getSetting<string>('bb_render_mode') === 'flat' ? null : storeScene, fromTerminal);
  ui.isSettingsDrawerOpen = true;
  settingsPendingRebuild = false;
  settingsPendingReload = false;
  settingsPendingGameRefetch = false;
  settingsPendingJellyfinPassword = null;
  settingsPendingAuthReset = false;
  settingsPage = page;
  settingsSubpage = null;
  generateSettingsDrawer();
  refreshSettingsValues();
  updateSettingsStatus();
  document.getElementById('settings-drawer-overlay')!.classList.add('visible');
  // Opening straight onto a page: row 0 is Back, land on the first setting.
  setSettingsSelection(page !== null && settingsRowKeys.length > 2 ? 1 : 0);
  if (page === 'Connection') {
    void verifySeerrCredentialsLive(undefined, 'settings').then(() => updateSettingsCrtChrome());
  }
  logToConsole('[Settings] Opened store settings.', 'system');
}

function closeSettingsDrawer(returnToTerminal = true) {
  ui.isSettingsDrawerOpen = false;
  // Clearing the flag FIRST is what stops the studio's onClose from rebuilding
  // a drawer that is on its way out.
  if (isEmblemStudioOpen()) closeEmblemStudio();
  document.getElementById('settings-drawer-overlay')!.classList.remove('visible');
  const resumeTerminal = settingsSurface.close() && returnToTerminal && !settingsPendingRebuild && !settingsPendingReload;
  if (resumeTerminal) counterTerminalOpen();
  logToConsole('[Settings] Closed store settings.', 'system');

  if (getSetting<string>('bb_render_mode') === 'flat' && elementBeforeSettingsOpened) {
    if (document.body.contains(elementBeforeSettingsOpened)) {
      elementBeforeSettingsOpened.classList.add('is-focused');
      elementBeforeSettingsOpened.focus();
    }
    elementBeforeSettingsOpened = null;
  }

  if (settingsPendingReload) {
    settingsPendingReload = false;
    settingsPendingRebuild = false;
    settingsPendingGameRefetch = false;
    logToConsole('[Settings] Restarting to apply settings...', 'system');
    showBootOverlay();
    return finishConnectionEditsAndReload();
  }
  if (settingsPendingRebuild) {
    settingsPendingRebuild = false;
    return rebuildStoreScene();
  }
}

/**
 * Reload tail for drawer connection edits. If the user typed a new Jellyfin
 * password, exchange it for a fresh token right now (it only ever lives in
 * memory); otherwise, if the server/username changed, drop the stale token so
 * boot goes straight to the login/cards flow instead of retry-looping against
 * the new server with the old session. Non-Jellyfin edits (Jellyseerr/Romm)
 * fall through to a plain reload.
 */
async function finishConnectionEditsAndReload() {
  await flushConfigPush();
  const password = settingsPendingJellyfinPassword;
  settingsPendingJellyfinPassword = null;
  const url = localStorage.getItem('jellyfin_url');
  const username = localStorage.getItem('jellyfin_username');
  if (password && url && username) {
    try {
      const session = await provider().authenticate(url, { username, password });
      localStorage.setItem('jellyfin_token', session.accessToken);
      localStorage.setItem('jellyfin_userid', session.userId);
      localStorage.setItem('jellyfin_last_userid', session.userId);
      logToConsole('[Settings] Re-authenticated with the new credentials.', 'system');
    } catch (e: any) {
      logToConsole(`[Settings] Re-auth failed (${e?.message ?? e}) — boot will show the login screen.`, 'system');
      localStorage.removeItem('jellyfin_token');
      localStorage.removeItem('jellyfin_userid');
    }
  } else if (settingsPendingAuthReset) {
    localStorage.removeItem('jellyfin_token');
    localStorage.removeItem('jellyfin_userid');
  }
  settingsPendingAuthReset = false;
  setTimeout(() => location.reload(), 400);
}

window.addEventListener('halcyon:tv-status', () => {
  if (ui.isSettingsDrawerOpen) {
    refreshSettingsValues();
    updateSettingsCrtChrome();
  }
});

// ─── Feedback Pin (C) ────────────────────────────────────────────────────────
// Lets a user who can't read code flag a visual bug in place: C grabs the
// exact camera pose + a screenshot via StoreScene.captureFeedbackSnapshot()
// (called before this overlay can show, so the camera hasn't moved yet), then
// this textarea collects what looks wrong. Saved via the vite dev-server
// middleware in vite.config.ts, which writes it to feedback/NNN/.
const FEEDBACK_CONFIG_KEYS = [
  'bb_theme', 'bb_store_format', 'bb_browse_camera', 'bb_medium', 'bb_arrangement', 'bb_library_organization', 'bb_outside', 'bb_corner',
  'bb_ceiling', 'bb_ceiling_structure', 'bb_storefront', 'bb_facade', 'bb_cone_canopy_finish', 'bb_promo_date', 'bb_render_mode', 'bb_quality', 'bb_reflections', 'bb_walldecor',
] as const;

let feedbackOverlayEl: HTMLDivElement | null = null;
let feedbackTextareaEl: HTMLTextAreaElement | null = null;
let feedbackSnapshot: { walk: string; png: string } | null = null;
let feedbackSaving = false;

function buildFeedbackOverlay(): HTMLDivElement {
  const overlay = document.createElement('div');
  overlay.id = 'feedback-pin-overlay';
  overlay.innerHTML = `
    <div class="feedback-pin-card">
      <h2 class="feedback-pin-title">Feedback pin</h2>
      <textarea id="feedback-pin-textarea" class="feedback-pin-textarea" rows="4"
        placeholder="Describe what looks wrong — view + screenshot are attached automatically"></textarea>
      <p class="feedback-pin-status" id="feedback-pin-status"></p>
      <div class="feedback-pin-options">
        <button class="feedback-pin-btn" id="feedback-pin-save" type="button">SAVE</button>
        <button class="feedback-pin-btn" id="feedback-pin-cancel" type="button">CANCEL</button>
      </div>
      <p class="episode-card-hint">CTRL+ENTER Save &nbsp;|&nbsp; ESC Cancel</p>
    </div>
  `;
  document.body.appendChild(overlay);

  const textarea = overlay.querySelector('#feedback-pin-textarea') as HTMLTextAreaElement;
  textarea.addEventListener('keydown', (e) => {
    // Mirror makeTextRow's edit-mode pattern (settings drawer text inputs):
    // stopPropagation so the keystroke doesn't also reach the window-level
    // C/InputManager listeners.
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeFeedbackPin();
      return;
    }
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault();
      e.stopPropagation();
      void saveFeedbackPin();
    }
  });

  overlay.querySelector('#feedback-pin-save')?.addEventListener('click', () => void saveFeedbackPin());
  overlay.querySelector('#feedback-pin-cancel')?.addEventListener('click', () => closeFeedbackPin());

  feedbackTextareaEl = textarea;
  return overlay;
}

function openFeedbackPin() {
  if (!storeScene || ui.isFeedbackOpen) return;
  // Capture BEFORE the overlay paints, so the screenshot is the view the user
  // was actually looking at, not the feedback card.
  feedbackSnapshot = storeScene.captureFeedbackSnapshot(1600);
  if (!feedbackOverlayEl) feedbackOverlayEl = buildFeedbackOverlay();
  const status = document.getElementById('feedback-pin-status');
  if (status) status.textContent = '';
  if (feedbackTextareaEl) feedbackTextareaEl.value = '';
  ui.isFeedbackOpen = true;
  feedbackOverlayEl.classList.add('visible');
  feedbackTextareaEl?.focus();
}

function closeFeedbackPin() {
  ui.isFeedbackOpen = false;
  feedbackOverlayEl?.classList.remove('visible');
  feedbackSnapshot = null;
}

async function saveFeedbackPin() {
  if (feedbackSaving || !feedbackSnapshot || !feedbackTextareaEl) return;
  const comment = feedbackTextareaEl.value.trim();
  const status = document.getElementById('feedback-pin-status');
  const config: Record<string, string | null> = {};
  for (const key of FEEDBACK_CONFIG_KEYS) config[key] = localStorage.getItem(key);

  feedbackSaving = true;
  if (status) status.textContent = 'Saving...';
  try {
    const res = await fetch('/__feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        comment,
        walk: feedbackSnapshot.walk,
        config,
        timestamp: new Date().toISOString(),
        png: feedbackSnapshot.png,
        log: recentLogLines.slice(-100),
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    logToConsole(`[Feedback] saved as #${data.id}`, 'system');
    closeFeedbackPin();
  } catch (err) {
    // The endpoint lives on the vite dev AND preview servers (npm run dev /
    // npm run serve — the desktop launcher), so this only fires with no local
    // server behind the page at all (a bundled Tauri app) or a transient fetch
    // failure. Keep the overlay open either way so the comment the user just
    // typed isn't lost.
    console.warn('[Feedback] save failed:', err);
    if (status) status.textContent = 'Could not save — feedback pins need the local server (npm run dev / the desktop launcher).';
  } finally {
    feedbackSaving = false;
  }
}

// ─── Exit Confirmation ────────────────────────────────────────────────────────

function openExitConfirm() {
  if (ui.isPowerMenuOpen) closePowerMenu();
  ui.isExitConfirmOpen = true;
  document.getElementById('exit-confirm-overlay')!.classList.add('visible');
  setExitConfirmSelection(1); // Default to NO, RETURN
  logToConsole('[System] Opened Exit Confirmation menu.', 'system');
}

function closeExitConfirm() {
  ui.isExitConfirmOpen = false;
  document.getElementById('exit-confirm-overlay')!.classList.remove('visible');
  logToConsole('[System] Closed Exit Confirmation menu.', 'system');
}

function setExitConfirmSelection(index: number) {
  exitConfirmIndex = index;
  exitButtons.forEach((id, idx) => {
    const btn = document.getElementById(id);
    if (btn) {
      if (idx === index) {
        btn.classList.add('selected');
        btn.focus();
      } else {
        btn.classList.remove('selected');
      }
    }
  });
}

async function executeExitConfirmAction(btnId: string) {
  closeExitConfirm();
  
  if (btnId === 'btn-confirm-exit') {
    logToConsole(`[System] ${brandString('app-closing-log', 'Closing Halcyon app...')}`, 'system');
    setTimeout(() => {
      closeApp();
    }, 500);
  }
}

// The DOM episode-picker overlay (and its nav state/handlers) is retired: a
// TV series now presents as a 3D season boxset whose episode-list side panel
// is the picker (see three-scene.ts's rotateHeroFace/getSelectedEpisode and
// video-case.ts's drawSeriesEpisodePanel).

// ─── Version Picker (4K / 1080p) ─────────────────────────────────────────────
//
// Shown at play time for a title with 2+ quality versions (Movie.versions —
// a server-side-merged item's MediaSources and/or duplicate 4K/1080p entries
// collapsed to one shelf box at sync). One box on the shelf, the quality
// choice at the counter. Escape/Back cancels the play entirely; the picker
// resolves BEFORE any candy checkout / play flourish starts, so cancelling
// leaves the store exactly where it was.
//
// Input routing: gamepad arrives through the InputManager callback branches
// below (3D mode). Keyboard uses the capture-phase listener here instead —
// in flat mode InputManager deliberately ignores the keyboard while a
// .flat-detail-overlay is up, and this picker must work on top of that
// overlay too. The capture listener stops propagation, so in 3D mode the
// InputManager never double-handles the same keypress.

// Generic rows: the same overlay also serves the not-in-stock ORDER / NOT
// INTERESTED choice (see resolveGapChoice) — any short remote-drivable list.
let versionPickerRows: { code: string; name: string }[] = [];
let versionPickerIndex = 0;
let versionPickerItemEls: HTMLDivElement[] = [];
let versionPickerResolve: ((idx: number | null) => void) | null = null;

function updateVersionPickerSelection(prevIndex: number) {
  versionPickerItemEls[prevIndex]?.classList.remove('selected');
  const current = versionPickerItemEls[versionPickerIndex];
  current?.classList.add('selected');
  current?.scrollIntoView({ block: 'nearest' });
}

function moveVersionPickerSelection(delta: number) {
  if (versionPickerRows.length === 0) return;
  const prevIndex = versionPickerIndex;
  versionPickerIndex = (versionPickerIndex + delta + versionPickerRows.length) % versionPickerRows.length;
  updateVersionPickerSelection(prevIndex);
}

/** Resolve the pending openListPicker promise and tear the overlay down. */
function closeVersionPicker(result: number | null) {
  if (!ui.isVersionPickerOpen) return;
  ui.isVersionPickerOpen = false;
  document.getElementById('version-picker-overlay')!.classList.remove('visible');
  const resolve = versionPickerResolve;
  versionPickerResolve = null;
  versionPickerRows = [];
  versionPickerItemEls = [];
  resolve?.(result);
}

function chooseVersionPickerSelection() {
  closeVersionPicker(versionPickerRows.length > 0 ? versionPickerIndex : null);
}

/**
 * Arrow-driven list choice on the version-picker overlay: resolves the picked
 * row index, or null on cancel (Back). Fully remote-drivable — Up/Down/OK/Back.
 */
function openListPicker(title: string, rows: { code: string; name: string }[], label = 'CHOOSE A VERSION'): Promise<number | null> {
  // A picker somehow already up (double-tapped play): settle the old promise
  // as cancelled before the state is reused.
  closeVersionPicker(null);

  versionPickerRows = rows;
  versionPickerIndex = 0;
  versionPickerItemEls = [];

  const labelEl = document.getElementById('version-picker-label');
  if (labelEl) labelEl.textContent = label;
  document.getElementById('version-picker-title')!.textContent = title.toUpperCase();
  const container = document.getElementById('version-list-container')!;
  container.innerHTML = '';
  rows.forEach((r, idx) => {
    const row = document.createElement('div');
    row.className = 'episode-item' + (idx === 0 ? ' selected' : '');
    const code = document.createElement('span');
    code.className = 'episode-code';
    code.textContent = r.code;
    const name = document.createElement('span');
    name.className = 'episode-name';
    name.textContent = r.name;
    row.appendChild(code);
    row.appendChild(name);
    row.addEventListener('click', () => {
      versionPickerIndex = idx;
      chooseVersionPickerSelection();
    });
    container.appendChild(row);
    versionPickerItemEls.push(row);
  });

  ui.isVersionPickerOpen = true;
  document.getElementById('version-picker-overlay')!.classList.add('visible');
  return new Promise<number | null>((resolve) => {
    versionPickerResolve = resolve;
  });
}

/** "Which version tonight?" — resolves the chosen version, or null on cancel. */
async function openVersionPicker(movie: Movie, versions: MovieVersion[]): Promise<MovieVersion | null> {
  const idx = await openListPicker(movie.title,
    versions.map((v) => ({ code: v.is4k ? '4K' : 'HD', name: v.label })));
  return idx === null ? null : versions[idx] ?? null;
}

/**
 * The not-in-stock case's confirm choice (review §4.5): a momentary remote
 * can't HOLD ▼, so the deliberate OK press asks instead of ordering blind —
 * order the title, or cross it off ("not interested"). Back = neither.
 * Keyboards keep their shortcuts (X dismisses, HOLD ▼ still works).
 */
async function resolveGapChoice(movie: Movie): Promise<'order' | 'dismiss' | null> {
  if (!isRequestTitle(movie, getJellyseerrConfig() !== null)) return null;
  const idx = await openListPicker(movie.title, [
    { code: 'ORDER', name: 'Order it — the store will get a copy in' },
    { code: 'PASS', name: 'Not interested — never show me this title again' },
  ], 'NOT IN STOCK');
  return idx === 0 ? 'order' : idx === 1 ? 'dismiss' : null;
}

// Capture-phase keyboard driver (see the routing note above). Registered once
// at module load; a no-op unless the picker is up.
window.addEventListener(
  'keydown',
  (e: KeyboardEvent) => {
    if (!ui.isVersionPickerOpen) return;
    switch (e.key) {
      case 'ArrowUp': case 'w': case 'W':
        moveVersionPickerSelection(-1);
        break;
      case 'ArrowDown': case 's': case 'S':
        moveVersionPickerSelection(1);
        break;
      case 'Enter': case ' ': case 'e': case 'E':
        if (!e.repeat) chooseVersionPickerSelection();
        break;
      case 'Escape': case 'Backspace': case 'q': case 'Q':
        closeVersionPicker(null);
        break;
      default:
        return; // let unrelated keys through untouched
    }
    e.preventDefault();
    e.stopPropagation();
  },
  true,
);

/**
 * Play-time version resolution, shared by every fresh-launch call site.
 * Returns undefined when there's nothing to choose (single-version title —
 * launch proceeds exactly as before), the picked version, or null when the
 * user backed out (callers abort the launch).
 */
async function resolvePlayVersion(movie: Movie): Promise<MovieVersion | null | undefined> {
  if (movie.isSeries || movie.game || movie.discovery || movie.comingSoon) return undefined;
  const versions = movie.versions;
  if (!versions || versions.length < 2) return undefined;
  return openVersionPicker(movie, versions);
}

// ─── Candy Checkout (T19) ───────────────────────────────────────────────────
//
// Gate in front of the two "rent this movie" call sites below. Off (default)
// or no candy rack on the floor -> onDone() runs immediately and the rental
// flow is byte-for-byte what it was before this ticket. On + candy rows
// present -> a "Snacks for tonight?" screen lets the player pick candy and
// either hand it to the DoorDash deep-link adapter (candy-delivery.ts) or
// skip; either way onDone() (the actual rental/playback kickoff) runs once
// the screen closes.
function maybeRunCandyCheckout(onDone: () => void) {
  if (quickPlayback() || !getSetting<boolean>('candy_delivery_enabled')) {
    onDone();
    return;
  }
  const rows = storeScene?.getCandyRows() ?? [];
  if (rows.length === 0) {
    onDone();
    return;
  }
  openCandyCheckout(rows, onDone);
}

function openCandyCheckout(rows: CandyRow[], onDone: () => void) {
  candyCheckoutRows = rows;
  candyCheckoutSelected = new Set();
  candyCheckoutIndex = rows.length + 1; // default focus: "No thanks" — safe default, never orders on a stray Enter
  candyCheckoutOnDone = onDone;
  ui.isCandyCheckoutOpen = true;

  const zipInput = document.getElementById('candy-zip-input') as HTMLInputElement | null;
  if (zipInput) zipInput.value = localStorage.getItem(CANDY_ZIP_KEY) || '';
  const statusEl = document.getElementById('candy-status-msg');
  if (statusEl) statusEl.textContent = '';

  renderCandyCheckout();
  document.getElementById('candy-checkout-overlay')!.classList.add('visible');
  logToConsole(`[Checkout] "Snacks for tonight?" — ${rows.length} candy row(s) available.`, 'system');
}

function renderCandyCheckout() {
  const listEl = document.getElementById('candy-list-container');
  if (listEl) {
    listEl.innerHTML = '';
    candyCheckoutRows.forEach((row, idx) => {
      const item = document.createElement('div');
      const checked = candyCheckoutSelected.has(row.id);
      item.className = 'candy-item' + (idx === candyCheckoutIndex ? ' focused' : '') + (checked ? ' checked' : '');
      item.innerHTML = `
        <span class="candy-item-check"></span>
        <span class="candy-item-name">${row.name}</span>
        <span class="candy-item-size">${row.size}</span>
      `;
      item.addEventListener('click', () => {
        candyCheckoutIndex = idx;
        toggleCandyItem(row.id);
      });
      item.addEventListener('pointerenter', () => {
        candyCheckoutIndex = idx;
        renderCandyCheckout();
      });
      listEl.appendChild(item);
    });
  }

  const orderBtn = document.getElementById('btn-candy-order');
  const skipBtn = document.getElementById('btn-candy-skip');
  orderBtn?.classList.toggle('focused', candyCheckoutIndex === candyCheckoutRows.length);
  skipBtn?.classList.toggle('focused', candyCheckoutIndex === candyCheckoutRows.length + 1);
}

function toggleCandyItem(id: string) {
  if (candyCheckoutSelected.has(id)) candyCheckoutSelected.delete(id);
  else candyCheckoutSelected.add(id);
  renderCandyCheckout();
}

function candyCheckoutMoveFocus(dir: number) {
  const total = candyCheckoutRows.length + 2; // + Order btn + Skip btn
  candyCheckoutIndex = (candyCheckoutIndex + dir + total) % total;
  renderCandyCheckout();
}

function candyCheckoutActivate() {
  if (candyCheckoutIndex < candyCheckoutRows.length) {
    toggleCandyItem(candyCheckoutRows[candyCheckoutIndex].id);
  } else if (candyCheckoutIndex === candyCheckoutRows.length) {
    confirmCandyOrder();
  } else {
    skipCandyCheckout();
  }
}

async function confirmCandyOrder() {
  const items = candyCheckoutRows.filter((r) => candyCheckoutSelected.has(r.id));
  if (items.length === 0) {
    // Nothing picked — equivalent to skipping, no reason to hit the adapter.
    skipCandyCheckout();
    return;
  }
  const zipInput = document.getElementById('candy-zip-input') as HTMLInputElement | null;
  const zip = zipInput?.value.trim() || '';
  if (zip) localStorage.setItem(CANDY_ZIP_KEY, zip);

  const statusEl = document.getElementById('candy-status-msg');
  if (statusEl) statusEl.textContent = 'Opening DoorDash…';

  const orderItems = items.map((r) => ({ id: r.id, name: r.name, size: r.size, qty: 1 }));
  const result = await getCandyDeliveryAdapter().order(orderItems, zip);
  logToConsole(`[CandyDelivery] ${result.message}`, 'system');

  storeScene?.dropCandyIntoBag(items.length);
  closeCandyCheckout();
}

function skipCandyCheckout() {
  closeCandyCheckout();
}

function closeCandyCheckout() {
  ui.isCandyCheckoutOpen = false;
  document.getElementById('candy-checkout-overlay')!.classList.remove('visible');
  const onDone = candyCheckoutOnDone;
  candyCheckoutOnDone = null;
  candyCheckoutRows = [];
  candyCheckoutSelected = new Set();
  if (onDone) onDone();
}

// ─── Text Search ──────────────────────────────────────────────────────────────

async function openSearch() {
  if (getSetting<string>('bb_render_mode') === 'flat') {
    ui.isSearchOpen = true;
    const { openFlatSearchOverlay } = await import('./flat/flat-search');
    const mount = document.getElementById('canvas-container') as HTMLElement;
    const activeContent = document.querySelector('.flat-content') as HTMLElement;
    const activeLibraryId = activeContent?.dataset.activeLibraryId || null;
    openFlatSearchOverlay(storeLibraries, activeLibraryId, mount, undefined, () => { ui.isSearchOpen = false; });
    logToConsole('[Search] Flat search overlay opened.', 'system');
    return;
  }

  ui.isSearchOpen = true;
  searchQuery = '';
  searchResults = [];
  searchResultIndex = 0;
  storeScene?.enterSearchMode(); // camera glides in behind the counter to the monitor
  updateSearchTerminal();
  logToConsole('[Search] Search terminal opened.', 'system');
}

async function closeSearch() {
  if (getSetting<string>('bb_render_mode') === 'flat') {
    ui.isSearchOpen = false;
    const { closeFlatSearchOverlay } = await import('./flat/flat-search');
    closeFlatSearchOverlay();
    logToConsole('[Search] Flat search overlay closed.', 'system');
    return;
  }

  ui.isSearchOpen = false;
  storeScene?.exitSearchMode(); // camera returns to where the player was, desk CRT goes idle
  logToConsole('[Search] Search terminal closed.', 'system');
}

async function openSearchWithQuery(initialQuery: string) {
  ui.isSearchOpen = true;
  const { openFlatSearchOverlay } = await import('./flat/flat-search');
  const mount = document.getElementById('canvas-container') as HTMLElement;
  const activeContent = document.querySelector('.flat-content') as HTMLElement;
  const activeLibraryId = activeContent?.dataset.activeLibraryId || null;
  openFlatSearchOverlay(storeLibraries, activeLibraryId, mount, initialQuery, () => { ui.isSearchOpen = false; });
  logToConsole('[Search] Flat search overlay opened with query: ' + initialQuery, 'system');
}

// Redraw the clerk monitor's search terminal (query line + result list) to
// match the current searchQuery/searchResults/searchResultIndex. The cursor
// is pinned to line 0 (the query line) so it doesn't wander into the results.
function updateSearchTerminal() {
  if (!storeScene) return;
  const lines: string[] = [`SEARCH> ${searchQuery.toUpperCase()}`, ''];
  if (searchQuery.trim() === '') {
    lines.push('AWAITING QUERY...');
  } else if (searchResults.length === 0) {
    lines.push('NO MATCHES FOUND.');
  } else {
    lines.push(`${searchResults.length} MATCH(ES):`);
    searchResults.slice(0, 6).forEach((m, i) => {
      lines.push(`${i === searchResultIndex ? '>' : ' '} ${m.title.toUpperCase().slice(0, 30)} (${m.year})`);
    });
  }
  storeScene.setTerminalText(lines, 0);
}

// Recompute searchResults from searchQuery against the loaded library, then
// redraw the terminal. Mirrors the old DOM overlay's filter exactly.
function updateSearchResults() {
  const q = searchQuery.trim().toLowerCase();
  if (q === '') {
    searchResults = [];
    searchResultIndex = 0;
    updateSearchTerminal();
    return;
  }

  const results: Movie[] = [];
  storeLibraries.forEach(lib => {
    lib.movies.forEach(m => {
      if (m.title.toLowerCase().includes(q) || m.director.toLowerCase().includes(q) ||
          m.genres.some(g => g.toLowerCase().includes(q))) {
        results.push(m);
      }
    });
  });

  // Deduplicate by id
  const seen = new Set<string>();
  searchResults = results.filter(m => { if (seen.has(m.id)) return false; seen.add(m.id); return true; });
  searchResultIndex = 0;
  updateSearchTerminal();
}

// While the search terminal is open, this owns every keystroke: it's
// registered on the capture phase so it runs (and stops propagation) before
// InputManager's own bubble-phase listener ever sees the event -- the same
// job the old focused <input> did implicitly (InputManager already ignores
// keydowns while an <input>/<textarea>/<select> is focused; there's no DOM
// input anymore, so this listener is what stands in for that).
function handleSearchKeydown(e: KeyboardEvent) {
  if (!ui.isSearchOpen) return;
  if (getSetting<string>('bb_render_mode') === 'flat') return;
  // The dedicated record key still stops a take while search owns typing.
  if (e.key === 'F9' && !e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  e.stopImmediatePropagation();

  if (e.key === 'Escape') {
    closeSearch();
    return;
  }
  if (e.key === 'Enter') {
    confirmSearchSelection();
    return;
  }
  if (e.key === 'ArrowDown') {
    if (searchResults.length > 0) {
      searchResultIndex = (searchResultIndex + 1) % searchResults.length;
      updateSearchTerminal();
    }
    return;
  }
  if (e.key === 'ArrowUp') {
    if (searchResults.length > 0) {
      searchResultIndex = (searchResultIndex - 1 + searchResults.length) % searchResults.length;
      updateSearchTerminal();
    }
    return;
  }
  if (e.key === 'Backspace') {
    if (searchQuery.length > 0) {
      searchQuery = searchQuery.slice(0, -1);
      retailAudio.playKeyClick();
      updateSearchResults();
    }
    return;
  }
  if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
    searchQuery += e.key;
    retailAudio.playKeyClick();
    updateSearchResults();
  }
  // Any other key (Tab, Shift, function keys, ...) is simply swallowed.
}

function setupSearchInputCapture() {
  window.addEventListener('keydown', handleSearchKeydown, true);
}

async function confirmSearchSelection() {
  if (searchResults.length === 0) return;
  const movie = searchResults[searchResultIndex];
  closeSearch();
  logToConsole(`[Search] Selected: "${movie.title}"`, 'system');
  if (movie.isSeries && storeScene?.jumpToTitle(movie.id)) {
    // Land on the series' 3D boxset in inspect mode — its episode-list side
    // panel replaced the DOM episode picker.
    updateMovieHUD(storeScene.getSelectedMovie() || null);
  } else {
    await launchVideoPlayback(movie);
  }
}

// ─── Scene / Store ────────────────────────────────────────────────────────────

/**
 * Re-apply every 'live' setting the user has explicitly chosen to a freshly
 * built scene. Guarded on an explicit localStorage value so behaviors that are
 * intentionally randomized at boot (e.g. day/night outside mode) aren't forced
 * to a default on the very first build.
 */
function applyLiveSettings(scene: StoreScene) {
  if (typeof localStorage === 'undefined') return;
  for (const def of allSettings()) {
    if (def.applyMode !== 'live' || !def.apply) continue;
    if (localStorage.getItem(def.key) === null) continue; // no explicit user choice
    try {
      def.apply(getSetting(def.key), scene);
    } catch (e) {
      console.warn(`[Settings] live apply failed for ${def.key}:`, e);
    }
  }
}

/**
 * Rebuild the 3D store in place with the current settings — no page reload, no
 * Jellyfin refetch, no poster re-download. The old scene is disposed with its
 * poster cache preserved and reconstructed from the already-fetched
 * `librariesList`. Used by the settings drawer to apply batched look/quality
 * changes on close.
 */
async function rebuildStoreScene() {
  stopReelRecording('Saved before rebuilding the store.');
  if (!settingsPendingGameRefetch && librariesList.length === 0 && gameMovies.length === 0 && getStreamingMovies().length === 0 && storeLibraries.length === 0 && !streamingStockIsStale()) return; // nothing loaded yet
  logToConsole('[System] Applying store changes (rebuilding scene, no reload)...', 'system');
  showBootOverlay();
  // Nothing is interactive behind the overlay — drain texture uploads at burst
  // rate instead of letting the just-pressed drawer key hold them to the polite
  // interactive budget. Self-clears when the queue empties.
  (await import('./video-case')).beginRebuildDrain();
  // Let the overlay actually paint before the synchronous scene rebuild below
  // freezes the main thread — without an awaited tick here, a settings change
  // with no network await in front of it (the common case now that the games
  // refetch is skipped below) would commit the freeze against a stale frame.
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

  // Platform filtering happens at request time inside fetchGames(), so only a
  // bb_platform_* toggle actually requires a fresh Romm round trip; every other
  // rebuild-scene setting (theme/arrangement/medium/...) reuses the in-memory
  // gameMovies list instead of blocking the rebuild behind a ~20s-worst-case fetch.
  if (settingsPendingGameRefetch) {
    settingsPendingGameRefetch = false;
    await loadGameMovies();
  }

  // The chosen streaming services (#86/#96) can change between boot and this
  // rebuild -- at the manager terminal or in the settings drawer -- and the
  // aisles are built from the fetched stock, not from the setting. Re-fetch
  // only when the choice actually moved, so every other rebuild-scene setting
  // still costs no round trip. The loader is never-block-boot and swallows its
  // own failures, so a dead source degrades to empty aisles, not a stuck store.
  if (streamingStockIsStale()) await loadStreamingMovies();

  const mode = getSetting<string>('bb_render_mode');
  if (mode !== 'flat') {
    // Pick up a media-format change: recompute case geometry + poster crop, and
    // push the new crop into the persisted global shaders.
    const { initCaseMedium, refreshPosterCrop } = await import('./video-case');
    initCaseMedium();
    refreshPosterCrop();
  }
  await initializeStoreScene(true);
}

let isSwitchingMode = false;
/**
 * Swap between the 3D store and the flat 2.5D shelf in-process — no page reload,
 * no Jellyfin re-fetch, no poster re-download. Reuses rebuildStoreScene()'s
 * boot-wipe + in-place initializeStoreScene(), which now disposes the outgoing
 * mode and builds the incoming one from the already-loaded catalog. Replaces the
 * old location.reload() path that cost ~2 minutes of full cold re-sync. Exposed
 * on window.HTPC so the flat menu's "3D Store Mode" item can call it too.
 */
async function switchRenderMode(target: 'flat' | '3d') {
  if (isSwitchingMode || getSetting<string>('bb_render_mode') === target) return;
  isSwitchingMode = true;
  try {
    closePowerMenu(); // dismiss the manager-terminal/power overlay if it's up
    setSetting('bb_render_mode', target);
    await rebuildStoreScene();
  } finally {
    isSwitchingMode = false;
  }
}

async function initializeStoreScene(preservePosterCache = false) {
  // Single funnel for every boot and rebuild, 3D and flat — resolve which
  // catalog this store is made of before anything reads it.
  await finishMobileEraChoice();
  refreshStoreCatalog();
  const mode = getSetting<string>('bb_render_mode');
  if (mode === 'flat') {
    // Swapping in from the 3D store: dispose its scene first (keeping the poster
    // cache so a later swap back is fast) so the three.js render loop and GPU
    // resources don't keep running underneath the flat DOM. No-op on a cold
    // flat boot where no scene was ever built.
    if (storeScene) {
      storeScene.destroy(true);
      storeScene = null;
    }
    const canvasContainer = document.getElementById('canvas-container') as HTMLDivElement;
    if (canvasContainer) {
      canvasContainer.innerHTML = '';
    }
    const hud = document.getElementById('hud-overlay');
    if (hud) {
      hud.style.display = 'none';
    }
    const { bootFlatStore } = await import('./flat/flat-store');
    const { registerPlaybackLauncher } = await import('./flat/flat-detail');
    // Flat-mode plays route through the same version resolution as the 3D
    // store: multi-version titles open the picker (its capture-phase keyboard
    // driver works over the flat detail overlay), single-version titles
    // launch exactly as before. Episode plays (overrideItemId) skip it.
    registerPlaybackLauncher(async (movie, overrideItemId, overridePath) => {
      if (overrideItemId) {
        await launchVideoPlayback(movie, overrideItemId, overridePath);
        return;
      }
      const version = await resolvePlayVersion(movie);
      if (version === null) return; // user backed out of the version picker
      await launchVideoPlayback(movie, undefined, undefined, false, false, version);
    });
    // A prior 3D boot merges discovery suggestions into the library lists
    // (StoreScene's constructor); the flat store shows them as its own row
    // instead, so strip any merged copies before booting it.
    for (const lib of storeLibraries) {
      for (let i = lib.movies.length - 1; i >= 0; i--) {
        if (lib.movies[i].discovery) lib.movies.splice(i, 1);
      }
    }
    bootFlatStore(storeLibraries, canvasContainer, storeGameMovies, storeDiscovery);
    // 2.5D is DOM, not a canvas, so there is nothing for Remote Play to
    // capture and every viewer freezes on their last store frame — a new one
    // just gets "Store is still booting…" for a store that isn't booting.
    // A spawned instance can't BOOT into this mode (the server strips
    // bb_render_mode out of the seed), but a shared kiosk with viewers
    // attached can be SWITCHED into it at any time, so both are told.
    if (isRemoteInstance() || remoteViewerCount() > 0) {
      reportRemoteFatal('The store is in 2.5D mode, which has no 3D view to stream. '
        + 'Switch it back to 3D Store Mode on the machine running the store.');
    }
    hideBootOverlay();
    return;
  }
  // Swapping in from flat mode: abort its window listeners, clear its DOM, and
  // restore the HUD before we build the 3D scene into the same container. The
  // dynamic import only fires when flat was actually mounted (so a cold 3D boot
  // never pulls in the flat modules / CSS).
  const flatMount = document.getElementById('canvas-container') as HTMLDivElement;
  if (flatMount?.classList.contains('flat-store-root')) {
    const { teardownFlatStore } = await import('./flat/flat-store');
    teardownFlatStore(flatMount);
  }
  if (storeScene) {
    storeScene.destroy(preservePosterCache);
    storeScene = null;
  }

  // The shelf arrangement defaults to herringbone and only sticks when the user
  // picked one in the arrangement menu (bb_arrangement_user marker). Screenshot
  // scripts and other tooling write bb_arrangement on this same origin, which
  // used to silently re-lay the store between launches.
  if (localStorage.getItem('bb_arrangement') && !localStorage.getItem('bb_arrangement_user')) {
    localStorage.setItem('bb_arrangement', 'herringbone');
  }

  // Clear any existing aisle indicator interval to prevent leaks on scene rebuild
  if (aisleIndicatorInterval !== null) {
    clearInterval(aisleIndicatorInterval);
    aisleIndicatorInterval = null;
  }

  const canvasContainer = document.getElementById('canvas-container') as HTMLDivElement;
  try {
    const jfUrl = localStorage.getItem('jellyfin_url') ?? '';
    const jfToken = localStorage.getItem('jellyfin_token') ?? '';
    // Built into a local `scene` first and only published to the module-level
    // `storeScene` (and revealed to the user) after setup below. Local media
    // waits for its covers; the public store reveals while they load. Until then, the
    // boot overlay stays up and `storeScene?.` call sites elsewhere are all
    // no-ops, so neither the view nor input can reach the half-dressed scene.
    // Watch-history staff picks (ranked candidates, see
    // staff-picks.ts): computed here so login, demo, and settings-rebuild
    // boots all get them. Raced like the other Jellyseerr loaders — never
    // blocks boot; a late ranked pool remains available to recommendations.
    {
      const TIMEOUT_MS = 15_000;
      const work = loadStaffPicks(storeLibraries, isDemoMode ? { posterFor: demoPoster } : {})
        .catch(() => EMPTY_STAFF_PICKS);
      const budget = new Promise<null>((resolve) => setTimeout(() => resolve(null), TIMEOUT_MS));
      const result = await Promise.race([work, budget]);
      if (result) {
        staffPicks = result;
      } else {
        work.then((late) => {
          staffPicks = late;
          if (late.ownedPicks.length > 0) storeScene?.applyStaffPicks(late);
        });
      }
    }

    // Measured GPU quality calibration (src/quality-calibrate.ts), behind the
    // boot overlay and BEFORE the real (expensive) renderer exists. Dynamic
    // import keeps it out of 2.5D flat-mode's chunk (this line is already
    // past the flat-mode early return above) and out of the harness, which
    // never calls initializeStoreScene() at all. No-ops instantly when an
    // explicit bb_quality is set or a cached calibration still matches.
    const { calibrateQualityIfNeeded, armQualityBackstop } = await import('./quality-calibrate');
    await calibrateQualityIfNeeded();

    await paintStoreLoading(25, 'Building the room');
    const { StoreScene } = await import('./three-scene');
    // Every carried library belongs on the floor. Keep stock construction
    // batched and offscreen shelves culled without paging away departments.
    const plannedTitles = storeLibraries.reduce((sum, lib) => sum + lib.movies.length, 0) + storeGameMovies.length;
    logToConsole(`[System] Planning the store floor for ${plannedTitles} title(s)...`, 'system');
    contextLossGaveUp = false;
    const scene = new StoreScene(canvasContainer, storeLibraries, logToConsole, jfUrl, jfToken, storeComingSoon.slice(0, 100), storeDiscovery.slice(0, 100), storeGameMovies, staffPicks, { libraries: storeLibraries, games: storeGameMovies });
    // ready includes asynchronous stock construction. A context can die during
    // that heavy startup work, so recovery must already be listening.
    installContextLossRecovery(scene.renderer.domElement);
    try { await scene.ready; } catch (error) { scene.destroy(); throw error; }
    updateStoreLoading(85, 'Preparing the entrance');
    armQualityBackstop();
    let lastLoggedPct = -1;
    scene.onTextureLoadProgress = (loaded, total) => {
      if (total === 0) return;
      const pct = Math.floor((loaded / total) * 100);
      if (pct !== lastLoggedPct && (pct % 10 === 0 || loaded === total)) {
        lastLoggedPct = pct;
        logToConsole(`[System] Loading store textures... ${pct}% (${loaded}/${total})`, 'system');
      }
    };

    // Wire up selection change callback
    scene.onSelectionChange = (movie) => {
      updateMovieHUD(movie);
    };

    // Episode list for the series-boxset side panel — fetched lazily, only
    // when a series is actually inspected (never at boot).
    scene.onFetchEpisodes = async (movie) => {
      if (isDemoMode) return makeSyntheticEpisodes(movie);
      // Routed to the server THIS series came from (GH #84) — on a two-server
      // store the friend's series would otherwise be asked for from your own
      // box, which answers 404 and paints the season panel NONE.
      // Address and token are the credentials; a user id is not one (GH #66).
      // It is a Jellyfin concept, and a Plex session's is empty whenever
      // plex.tv didn't resolve the server — so requiring it here returned []
      // for every Plex series and painted the season panel NONE. It is still
      // PASSED, because the Jellyfin provider needs it; the provider decides.
      const conn = connectionForTitle(movie);
      if (!conn) return [];
      return providerFor(conn.source).fetchSeriesEpisodes(conn.url, conn.session, movie.id);
    };

    // Canvas click on an already-selected slot: confirm selection directly,
    // bypassing the global keyboard event path so no overlay state can intercept.
    scene.onBrowseConfirm = async () => {
      if (ui.isAnyOverlayOpen || ui.isPlaybackActive) return;
      const action = storeScene?.selectAction();
      const movie = storeScene?.getSelectedMovie();
      if (action === 'inspect') {
        updateMovieHUD(movie || null);
      } else if (action === 'play' && movie) {
        if (storeScene?.reelMode) { showClerkToast('Movie playback is off in Reel Recording Mode.'); return; }
        // Version choice resolves before the candy checkout / flourish — see
        // the onEnter play path.
        const version = await resolvePlayVersion(movie);
        if (version === null) return;
        const scene = storeScene;
        if (scene) {
          maybeRunCandyCheckout(() => {
            launchVideoPlayback(movie, undefined, undefined, true, false, version);
            scene.startPlayAnimation(() => { revealVideoPlayback(); });
          });
        } else {
          await launchVideoPlayback(movie, undefined, undefined, false, false, version);
        }
      } else if (action === 'request' && movie) {
        // Same explicit ORDER / NOT INTERESTED choice as the onEnter path.
        const choice = await resolveGapChoice(movie);
        if (choice === 'order') await handleDiscoveryRequest(movie);
        else if (choice === 'dismiss') handleGapDismiss();
      } else if (action === 'launch' && movie) {
        if (isDemoMode) scene.startPlayAnimation(() => { revealVideoPlayback(); });
        await handleGameLaunch(movie, isDemoMode);
      } else if (action === 'streaming' && movie) {
        handleStreamingLaunch(movie);
      }
    };

    // T22 checkout at the front counter: starts playback or reveals game demo beat.
    scene.onCheckoutComplete = (items) => {
      logToConsole(`[System] Checkout complete: ${items.length} title(s) rented (${items.join(', ')}).`, 'system');
      // A reel records the complete checkout ritual without launching a film/game.
      if (scene.reelMode || scene.rentalMode || items.length === 0) return;
      const movie = findTitleByCarryId(storeLibraries, items[0])
        ?? storeGameMovies.find((g) => g.id === items[0]);
      if (!movie) {
        logToConsole(`[Video] Checked-out title ${items[0]} not found in any library — cannot start playback.`, 'video');
        scene.returnToEntrance();
        return;
      }
      if (movie.game) {
        void handleGameLaunch(movie, false);
      } else if (movie.streaming) {
        // Checkout completes after an animation, outside the visitor's tap:
        // hand over a real link rather than a popup the browser may block.
        if (movie.streamingUrl) showStreamingHandoff(movie.title, movie.streamingServiceName || 'Your streaming service', movie.streamingUrl);
        scene.returnToEntrance();
      } else {
        void launchVideoPlayback(movie);
      }
    };

    // T22: carried-count changes retune the control hint (the route to the
    // counter appears with a tape in hand) and the checkout-shortcut pill.
    scene.onCarriedChange = () => {
      updateHUDForMode(scene.mode);
      refreshHoldCheckoutHint();
    };

    // T23: a rented tape confirmed from the couch (after the insert beat) —
    // play it FULLSCREEN, exactly like every other title in the app. The
    // room's CRT never shows the picture (owner ruling 2026-08-16); the only
    // thing the couch changes is where playback lets you out, which is back
    // into the room rather than the store entrance (see finishPlayback).
    scene.onBackRoomPlay = (movie) => {
      void launchVideoPlayback(movie, undefined, undefined, false, true).catch(() => {
        logToConsole(`[System] Couldn't start "${movie.title}". Please try again.`, 'system');
      }).finally(() => {
        // The launch is asynchronous, and an expiring session tears the scene
        // down mid-flight (expireSession) — this closure still holds the dead
        // one, so touching the room here would poke a room that no longer
        // exists.
        if (storeScene !== scene) return;
        // Nothing started at all (demo mode, no stream, a refused external
        // player): don't leave the room stuck "watching" nothing. mpv counts
        // as started even though it opens no in-app player — it sets
        // isPlaybackActive as it spawns.
        if (!videoPlayer?.isOpen && !ui.isPlaybackActive) scene.endBackRoomWatching();
      });
    };

    // Wire up state machine callbacks
    scene.onModeChange = (mode) => {
      logToConsole(`[System] Mode changed to: ${mode}`, 'system');
      // Set the generic per-mode hint first; for browse/inspect,
      // updateMovieHUD() below immediately refines it with movie-specific
      // detail (e.g. "coming soon" titles), so it must run last.
      updateHUDForMode(mode);
      if (mode === 'browse' || mode === 'inspect') {
        updateMovieHUD(storeScene?.getSelectedMovie() || null);
      }
    };

    // Left at the checkout counter reaches for the clerk's terminal.
    scene.onCounterTerminal = () => openCounterTerminal();
    scene.onOpenSearch = () => { void openSearch(); };
    scene.onEnterFlatMode = () => executePowerMenuAction('btn-flat-mode');

    // Library-select (end-cap) left/right nav arrows on the floating locator.
    // hasLeft/hasRight only apply while actually choosing a section, so the
    // arrows fade to nothing outside that mode instead of showing stale state.
    scene.onLibrarySelectUpdate = (libraryName, hasLeft, hasRight, hasUp, hasDown, visible) => {
      const leftArrow = document.getElementById('browse-locator-arrow-left');
      const rightArrow = document.getElementById('browse-locator-arrow-right');
      const upArrow = document.getElementById('browse-locator-arrow-up');
      const downArrow = document.getElementById('browse-locator-arrow-down');
      leftArrow?.classList.toggle('hidden', !(visible && hasLeft));
      rightArrow?.classList.toggle('hidden', !(visible && hasRight));
      upArrow?.classList.toggle('hidden', !(visible && hasUp));
      downArrow?.classList.toggle('hidden', !(visible && hasDown));

      if (visible) {
        const nameEl = document.getElementById('browse-locator-name');
        if (nameEl) nameEl.textContent = libraryName;
        browseHudName = libraryName; // keep the poll's last-written cache coherent
      }
    };

    scene.onGenreMenuUpdate = (libraryName, genres, selectedIdx, visible) => {
      const overlay = document.getElementById('genre-menu-overlay')!;
      if (!visible) {
        overlay.classList.remove('visible');
        return;
      }

      overlay.classList.add('visible');
      document.getElementById('genre-library-indicator')!.innerText = libraryName.toUpperCase();

      const listContainer = document.getElementById('genre-list-container')!;
      listContainer.innerHTML = '';

      genres.forEach((genre, idx) => {
        const item = document.createElement('div');
        item.className = 'genre-item';
        if (idx === selectedIdx) {
          item.className += ' selected';
        }
        item.innerText = genre.toUpperCase();

        item.addEventListener('click', () => {
          storeScene?.selectGenre(idx);
        });

        listContainer.appendChild(item);

        if (idx === selectedIdx) {
          item.scrollIntoView({ block: 'nearest' });
        }
      });
    };

    logToConsole('[System] Loading store textures...', 'system');

    // Keep the existing splash over the counter's crude loading solids. Covers
    // still stream progressively in the public store; the model grace is bounded.
    ((isPublicDemo || mobileStoreActive()) ? Promise.resolve() : scene.texturesReadyPromise).then(async () => {
      document.getElementById('boot-overlay')?.classList.add('preparing-models');
      await paintStoreLoading(92, 'Finishing the counter');
      await waitForStartupModel(scene.entrance?.whenCounterModelReady());
      if (contextLossGaveUp || scene.renderer.getContext().isContextLost()) {
        document.getElementById('boot-overlay')?.classList.remove('preparing-models');
        // A lost context cannot be a successful boot or clear the retry count.
        // A boot-time context loss may already have exhausted its retries and put the
        // give-up message on screen (see installContextLossRecovery) — decode
        // finishing later doesn't change that the GPU context is still dead,
        // so don't swap that message for a "ready" reveal nothing can render.
        logToConsole('[System] Graphics context unavailable at startup completion — keeping recovery visible.', 'system');
        return;
      }
      storeScene = scene;
      if (!isStoreForeground()) {
        scene.pauseRendering(); scene.pauseAmbientTvs(); scene.suspendChimeForIdle();
      }
      refreshReelControls(scene);
      // The boot/rebuild that just finished got past every texture upload
      // without a context loss (or recovered from one) — a fully separate,
      // later loss shouldn't inherit whatever was left of this run's retry
      // budget. See installContextLossRecovery.
      sessionStorage.removeItem(BOOT_CONTEXT_LOSS_KEY);
      // There is a canvas to capture again, so any "can never host" this store
      // reported earlier (2.5D, a renderer that threw) has stopped being true —
      // without this, switching a kiosk to 2D and back would leave Remote Play
      // answering 'fatal' forever, and only a page reload would revive it.
      clearRemoteFatal();
      // Same "there is a fresh canvas" moment matters to an already-attached
      // Remote Play viewer, not just the fatal-state cache: without this call,
      // ensureStream() only notices a rebuild's canvas swap on its next
      // signalling long-poll iteration — up to 35s away — leaving a live
      // viewer frozen on the old canvas's last frame the whole time (issue
      // #73). Must run AFTER `storeScene = scene` above, so notifyStoreRebuilt
      // captures THIS new canvas rather than re-capturing the one just
      // disposed.
      notifyStoreRebuilt();
      (window as any).storeScene = storeScene;
      (window as any).librariesList = storeLibraries;
      // Which overlay owns the keyboard, as the app itself sees it. Several
      // of these (search, the two in-scene CRT terminals) have no DOM tell, so
      // a black-box reader can only guess at them; exposing the real object
      // lets the nav-state verifier assert on the actual input owner.
      (window as any).__uiState = ui;

      // Re-apply the user's explicit live preferences (outside mode, library
      // view) to the fresh scene so a rebuild preserves them.
      applyLiveSettings(scene);

      updateMovieHUD(scene.getSelectedMovie());
      updateHUDForMode(scene.mode);
      scene.triggerLibrarySelectUpdate(true);

      // Keep the floating browse locator/hint fresh and faded in/out correctly
      // as menus, search, playback, etc. come and go. Runs frequently (rather
      // than being wired into every single overlay open/close call site) so
      // the fade reacts quickly no matter which path caused it.
      updateBrowseHUDVisibility();
      aisleIndicatorInterval = window.setInterval(updateBrowseHUDVisibility, 200);

      logToConsole((isPublicDemo || mobileStoreActive()) ? '[System] Store ready. Artwork continues loading.' : '[System] All textures loaded. Store ready.', 'system');
      initSharedPlace(scene, isSetupPending(), () => storeScene, () => ui.isLoginOpen || textEntryHasFocus(), showClerkToast);
      // Opening day (#41): dock the counter CRT's NEW STORE SETUP before the
      // overlay drops, so the player wakes already at the terminal.
      maybeOpenSetupTerminal();
      hideBootOverlay();
      // Restore detailed fixtures progressively, one idle load at a time.
      // Full-room reflection bakes still stay off the phone startup path.
      if (isPublicDemo || mobileStoreActive()) {
        void scene.warmupRuntimePrograms().finally(() => scene.detailLoads?.release())
          .catch(error => console.warn('[warmup] Hosted preparation failed:', error));
      }
      // You've just come in through the doors — ring the entry chime. (May stay
      // silent if the browser hasn't seen a user gesture yet; that's fine.)
      scene.playDoorChime();
      triggerHostedWelcome({
        isDemo: isDemoMode,
        isTouch: isTouchInputActive(),
        showToast: showClerkToast,
        brandGreeting: brandString('clerk-welcome', 'Hey there! Welcome to Halcyon — take a look around, or come ask me if you need a recommendation!'),
        onDismiss: () => {
          if (!storeScene) return;
          updateHUDForMode(storeScene.mode);
          if (storeScene.mode === 'browse' || storeScene.mode === 'inspect') {
            updateMovieHUD(storeScene.getSelectedMovie() || null);
          }
        },
      });
      installAttractMode(scene, () => scene.reelMode || !shortcutsAllowed()); // #273: idle showreel; any input breaks it
    });

  } catch (err: any) {
    console.error('[System] Failed to initialize 3D Store Scene:', err);
    logToConsole(`[System] 3D graphics initialization failed: ${err.message || err}. Falling back to 2D UI.`, 'system');
    // Remote Play streams the 3D canvas; with no scene there is nothing to
    // capture and this instance can never host. Falling back to the 2.5D DOM
    // store is the right answer for a person sitting here, but a remote viewer
    // sees only a black screen — so say what happened rather than leaving them
    // on a "still booting" message that will never come true.
    if (isRemoteInstance()) {
      reportRemoteFatal(`The store server couldn’t start its 3D renderer: ${err?.message || err}`);
    }
    // Lowering the boot screen here left the visitor an empty page.
    const failure = describeBuildFailure(err);
    showBootOverlay();
    showStoreLoadingFailure(failure.message, failure.retry ? undefined
      : { label: 'OPEN THE 2D STORE', run: () => { setSetting('bb_render_mode', 'flat'); location.reload(); } });
  }
}

/**
 * Resolve once the browser has actually PAINTED a frame — two rAFs, because
 * the first callback runs before that frame's paint and the second only fires
 * after it. Raced against a short timer: rAF is throttled to a standstill in a
 * hidden tab (the kiosk's own host tab, among others), and a boot that waits
 * for a frame that never comes would be a worse bug than the one this fixes.
 */
function nextPaintedFrame(timeoutMs = 250): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => { if (!settled) { settled = true; resolve(); } };
    setTimeout(done, timeoutMs);
    requestAnimationFrame(() => requestAnimationFrame(done));
  });
}

async function waitForFontsAndInit() {
  // Let the boot overlay reach the screen before anything long-running starts.
  // Every caller (openStore, enterOpeningDay, the demo) raises the overlay and
  // hands straight to this function, and on a warm cache each await below can
  // settle without the browser ever getting a rendering opportunity — so the
  // `visible` class was set but never painted, and the store build's long
  // synchronous stretch began with the PREVIOUS frame still on screen. At
  // catalog scale that stretch is ~10s of dead thread (measured, 6000-title
  // library, fast desktop GPU), and what stays up through it is whatever the
  // counter CRT last painted: the CATALOG SYNC readout, frozen mid-sync. It is
  // indistinguishable from a crash, and it is what a #help report described as
  // "stuck on this page for about an hour" — see
  // tickets/catalog-scale-2026-08-20.md. Pairs with showBootOverlay(), which
  // raises the overlay without its fade so this one frame shows it at full
  // opacity rather than 2% of the way in. Debug-only override, never surfaced
  // in Settings, kept for the A/B that proved it: bb_debug_no_boot_paint=1.
  if (!localStorage.getItem('bb_debug_no_boot_paint')) await nextPaintedFrame();
  await paintStoreLoading(21, 'Loading the lettering');
  if (document.fonts) {
    try {
      // Explicitly wait for the display face used in canvas texture rendering.
      // document.fonts.ready has a race condition with @import stylesheets — it can
      // resolve before the browser has even started fetching the font file, causing
      // canvas text to fall back to sans-serif and bake the wrong glyphs into textures.
      await document.fonts.load(`normal 16px ${BB_ARCHIVO_BLACK}`);
    } catch (e) {
      // Proceed even if the font fails to load rather than blocking the app.
    }
  }
  // The installed brand pack's manifest, BEFORE the font gate below: it may
  // declare faces of its own, and registering them here is what puts them in
  // bundledFontsReady()'s wait rather than a repaint that never comes. Never
  // rejects — no pack installed is the normal case (src/brand-pack.ts).
  await paintStoreLoading(22, 'Loading the store identity');
  await Promise.all([loadBrandPack(), loadFloorDisplayProfiles(), loadWallBankProfile()]);
  // Same reason, for the bundled display faces (Anton / Archivo Black / Outfit /
  // Orbitron / Yellowtail): most of the canvases that set them are painted once
  // into a texture cache and never repainted, so a face landing after the store
  // build bakes a fallback in permanently. On the hosted site this wait is a
  // download on the phone connection, which is why the faces ship as WOFF2.
  await paintStoreLoading(23, 'Preparing the lettering');
  await bundledFontsReady();
  await paintStoreLoading(24, 'Preparing the catalog');
  await initializeStoreScene();
}

// ─── Credentials / Boot ───────────────────────────────────────────────────────
// The whole boot/credentials flow lives in boot-flow.ts (extracted at the
// line-budget ceiling, #41 prerequisite); main.ts hands it state setters and
// loaders through initBootFlow() inside main() below.

// ─── Power Action ─────────────────────────────────────────────────────────────

async function executePowerMenuAction(btnId: string) {
  switch (btnId) {
    case 'btn-settings':
      openSettingsDrawer();
      return;

    case ES_GAMES_BUTTON_ID:
      // One pick turns the games section and every system in the folder on; the store restocks in
      // place (no reload). Called straight from the click/Enter so the folder dialog may open.
      closePowerMenu();
      try {
        if (!(await hookUpEsGames())) return;
        settingsPendingGameRefetch = true;
        await rebuildStoreScene();
      } catch (error) { logToConsole(`[System] That folder could not be read: ${error}`, 'system'); }
      return;

    case 'btn-controls':
      // Controls & Help reference (UX pass 2026-08): every input the app
      // understands, on one page — reachable from all three menus.
      openSettingsDrawer('Controls');
      return;

    case 'btn-flat-mode':
      // Diegetic 2D-kiosk switch: flip the store into the flat "2.5D Shelf
      // Explorer" in-process — no reload, no Jellyfin re-fetch. switchRenderMode
      // tears the 3D scene down and rebuilds flat from the loaded catalog.
      await switchRenderMode('flat');
      return;

    case 'btn-suspend':
      closePowerMenu();
      if (!isTauri) {
        logToConsole('[Power] Suspend not available outside Tauri.', 'cec');
        break;
      }
      logToConsole('[Power] Invoking suspend_system...', 'cec');
      try {
        const res = await invoke<string>('suspend_system');
        logToConsole(`[Power] suspend_system result: ${res}`, 'cec');
      } catch (e) {
        logToConsole(`[Power] Failed to suspend: ${e}`, 'cec');
      }
      break;

    case 'btn-cec-toggle': {
      // One row, both directions (review §4.6): standby if we believe the
      // display is on, wake otherwise — see cecDisplayAssumedOn above.
      if (!isTauri) {
        logToConsole('[CEC] CEC not available outside Tauri.', 'cec');
        break;
      }
      const action = cecDisplayAssumedOn ? 'sleep' : 'wake';
      cecDisplayAssumedOn = !cecDisplayAssumedOn;
      logToConsole(`[CEC] Sending ${action === 'sleep' ? 'standby' : 'active source'} CEC commands...`, 'cec');
      try {
        const res = await invoke<string>('execute_cec_command', { action });
        logToConsole(`[CEC] result: ${res}`, 'cec');
      } catch (e) {
        logToConsole(`[CEC] Error: ${e}`, 'cec');
      }
      break;
    }

    case PROJECT_PAGE_BUTTON_ID:
      logToConsole('[System] Opening Halcyon project page on GitHub...', 'system');
      try { window.open(PROJECT_PAGE_URL, '_blank', 'noopener'); } catch {}
      return;

    case 'btn-logout':
      if (isDemoMode) break; // no session in the demo (button is hidden too)
      // #41: CHANGE SERVER / LOG OUT re-enters the empty store's NEW STORE
      // SETUP terminal (flat mode keeps the classic login overlay).
      logOutToOpeningDay();
      break;

    case 'btn-exit':
      if (isDemoMode) break; // nothing to close in the demo (button is hidden too)
      logToConsole(`[System] ${brandString('app-closing-log', 'Closing Halcyon app...')}`, 'system');
      setTimeout(() => {
        closeApp();
      }, 500);
      break;

    case 'btn-cancel':
      closePowerMenu();
      return;
  }
}

// ─── Not-in-stock case requests ────────────────────────────────────────────

/**
 * The not-in-stock case's equivalent of "checkout": the same deliberate
 * confirm press used to rent a normal title instead sends a real Jellyseerr
 * request. Plays the existing checkout chime on success and restyles the
 * in-store case (both live, via StoreScene.markDiscoveryRequested, and
 * persisted, via jellyseerr.ts's localStorage-backed request-id set) so the
 * state survives a reload. Never throws -- logs and leaves the case
 * unrequested on failure so the player can just try again.
 */
async function handleDiscoveryRequest(movie: Movie) {
  if (!isRequestTitle(movie, getJellyseerrConfig() !== null)) return;
  if (typeof movie.tmdbId !== 'number') {
    logToConsole(`[System] "${movie.title}" can't be requested (missing TMDB id).`, 'system');
    return;
  }
  logToConsole(`[System] Requesting "${movie.title}" through Jellyseerr...`, 'system');
  // StoreScene.orderTitle owns the flow (POST, chime, case restyle, and the
  // clerk's "we don't have any copies" line for collection gaps) so the
  // harness/demo input path stays identical to this one. This handler only
  // runs from 3D-scene action callbacks, but keep a bare-request fallback so
  // a missing scene degrades to the old behavior instead of a dead button.
  const ok = storeScene
    ? await storeScene.orderTitle(movie)
    : await requestMovie(movie.tmdbId);
  if (ok) {
    movie.discoveryRequested = true; // keep this session's in-memory Movie in sync immediately
    logToConsole(`[System] Requested "${movie.title}" -- it'll show as REQUESTED here once it's picked up.`, 'system');
    updateMovieHUD(movie);
  } else {
    logToConsole(`[System] Failed to request "${movie.title}" (Jellyseerr unreachable or rejected the request).`, 'system');
  }
}

/**
 * "Not interested" (X) on an inspected not-in-stock case (missing collection
 * entry or inline discovery suggestion): the scene owns the whole flow
 * (persist the dismissed tmdbId, drop the case from the shelf live, clerk
 * line) — see StoreScene.dismissGapTitle. Guarded no-op for anything that
 * isn't an un-ordered shelved case, so the key is safe to press anywhere.
 */
function handleGapDismiss() {
  if (!storeScene || storeScene.mode !== 'inspect') return;
  const movie = storeScene.getSelectedMovie();
  if (!movie?.collectionGap && !movie?.discovery) return;
  if (storeScene.dismissGapTitle(movie)) {
    logToConsole(`[System] "${movie.title}" won't be stocked or suggested again.`, 'system');
    updateMovieHUD(storeScene.getSelectedMovie() || null);
  }
}

// ─── T18: Renting a game -> launch the emulator ─────────────────────────────
/**
 * Renting a game: launches configured emulator (Tauri), opens Romm browser player
 * (EmulatorJS), or shows the demo explanatory card when no game server is configured.
 * Plays checkout chime when rental goes through. Never throws.
 */
async function handleGameLaunch(movie: Movie, startHidden = false, fromCouch = false) {
  if (storeScene && !fromCouch) rememberPlaybackPosition(storeScene);
  if (movie.steamAppId) { await playSteamGame(movie, (message) => logToConsole(`[Steam] ${message}`, 'system')); return; }
  // The visitor's own EmulationStation folder plays in the browser, hosted demo included.
  if (isEsGame(movie)) { if (await rentEsGame(movie, startHidden, fromCouch) === 'playing') retailAudio.playCheckoutChime(); return; }
  if (isDemoMode) {
    openDemoPlaybackOverlay(movie.title, startHidden, 'game', fromCouch);
    return;
  }
  logToConsole(`[System] Renting "${movie.title}" (${movie.platform || 'game'})...`, 'system');
  const result = await launchGame(movie);
  if (result === 'launched') {
    retailAudio.playCheckoutChime();
    logToConsole(`[System] Launching "${movie.title}" in the emulator...`, 'system');
  } else if (result === 'webplayer') {
    retailAudio.playCheckoutChime();
    logToConsole(`[System] "${movie.title}" is playing in the Romm browser emulator — check the new tab.`, 'system');
  } else if (result === 'browser') {
    retailAudio.playCheckoutChime();
    logToConsole(`[System] "${movie.title}" is ready (no game server configured).`, 'system');
    openDemoPlaybackOverlay(movie.title, startHidden, 'game', fromCouch);
  } else {
    logToConsole(`[System] Couldn't launch "${movie.title}" — check the Romm launch command in settings.`, 'system');
  }
}

// ─── GH #86: streaming-service titles -> hand off to the service ───────────
/**
 * The streaming-section equivalent of "play": there is no local copy to
 * stream, so selecting the case opens the service's own page for the title in
 * a new tab/window after the selected checkout ritual.
 * Never throws; a title synthesized without a link (shouldn't happen —
 * synthesizeStreamingMovie always sets one) just logs and does nothing.
 */
function handleStreamingLaunch(movie: Movie) {
  if (movie.streamingServiceId && movie.tmdbId) movie.streamingUrl = resolveStreamingCheckoutUrl(movie.streamingServiceId, movie.title, movie.tmdbId, movie.streamingUrl);
  if (!movie.streamingUrl) {
    logToConsole(`[System] "${movie.title}" has no streaming link.`, 'system');
    return;
  }
  logToConsole(`[System] Opening ${movie.streamingServiceName || 'the streaming service'} for "${movie.title}"...`, 'system');
  try {
    window.open(movie.streamingUrl, '_blank', 'noopener');
  } catch {
    logToConsole(`[System] Couldn't open the link for "${movie.title}" (popup blocked?).`, 'system');
  }
}

// ─── Video Playback ───────────────────────────────────────────────────────────

// Silent token/library resilience on wake (issue #16). A days-idle box holds a
// token the server may have rotated; validate it and, if stale, re-auth from
// the cached credentials and refresh localStorage (the playback path reads the
// token live from localStorage, so this heals streaming without a reload).
// Any network blip is swallowed — a wake must never wedge the UI.
let wakeRefreshInFlight = false;

// Bumped once per session teardown. A play action that chose NOT to wait for
// the token check (the grace race below) captures this and re-reads it after
// every await, so a teardown landing mid-launch can't be overtaken by a player
// opening on top of the login screen.
let sessionGeneration = 0;

/**
 * Retire a dead Jellyfin session — the ONE path that clears credentials and
 * sends the user back to the login screen.
 *
 * Order matters, and it is the whole point of this function. The player comes
 * down FIRST: the credentials it is streaming on have just been thrown away,
 * so it can only sit there showing nothing, and a transport bar stranded over
 * the login screen was the bug the owner hit. It also holds the input lock,
 * which would leave the login screen underneath unreachable. Only once the
 * player is closed do the scene, the indicator timer and the HUD go.
 */
function expireSession(reason: string) {
  sessionGeneration++;
  localStorage.removeItem('jellyfin_token');
  localStorage.removeItem('jellyfin_userid');

  if (videoPlayer?.isOpen) {
    // close() runs the player's own onClose, which reports the stop, detaches
    // the back-room CRT texture and clears ui.isPlaybackActive.
    logToConsole(`[Video] Playback stopped — ${reason}`, 'video');
    videoPlayer.close();
  }
  // A launch that was still in flight never got a player to close, but it may
  // already have taken the input lock (it is set before the stream is built).
  ui.isPlaybackActive = false;
  // Drop the play-flourish handshake too: a reveal firing after this would
  // otherwise spawn the parked mpv launch on credentials that no longer exist.
  revealPendingHidden = false;
  pendingHiddenMpvLaunch = null;

  if (storeScene) {
    storeScene.destroy();
    storeScene = null;
  }
  if (aisleIndicatorInterval !== null) {
    clearInterval(aisleIndicatorInterval);
    aisleIndicatorInterval = null;
  }
  updateMovieHUD(null);
  // There is no store left to caption — and the next member to sign in may not
  // be browsing a pinned one. The build funnel raises it again if they are.
  destroyStoreDateStamp();

  void showLoginOrCards(reason);
}

async function wakeRefresh() {
  if (isExternalGameActive()) return;
  if (wakeRefreshInFlight) return;
  const url = localStorage.getItem('jellyfin_url');
  const token = localStorage.getItem('jellyfin_token');
  if (!url || !token) return;
  wakeRefreshInFlight = true;
  try {
    // validateSession resolves false only on a definitive 401/403; a merely
    // unreachable/wedged server throws instead and lands in the catch below,
    // so a network blip can never trigger the logout teardown (issue #125).
    // Routed through the provider (not jellyfin.ts's validateToken directly)
    // so a Plex install checks its own token shape instead of Jellyfin's
    // /Users/Me, which a real Plex server rejects as unauthorized on every
    // wake and would otherwise log Plex users out constantly.
    if (await provider().validateSession(url, sessionOf(token, ''))) return; // still good — nothing to do
    logToConsole(`[System] ${provider().displayName} token stale — returning to login screen.`, 'system');
    expireSession('Session expired. Please log in again.');
  } catch {
    logToConsole('[System] Wake token check failed (will retry on next wake).', 'system');
  } finally {
    wakeRefreshInFlight = false;
  }
}


// ─── Video Playback ───────────────────────────────────────────────────────────

// `fromCouch` (T23): the tape was started from the back room's couch. It plays
// FULLSCREEN like every other title — the room's CRT is a prop, not a screen
// (owner ruling 2026-08-16, replacing the diegetic-CRT presentation) — so the
// only thing this changes is the exit: playback lets you out back into the
// room, tape ejected, instead of at the store entrance. It has to, since the
// rental lockout is still running and the store is exactly where you can't be.
// `version` (4K/1080p picker, see resolvePlayVersion): the specific quality
// version to stream. Absent on a multi-version title, the movie's own item /
// default media source plays — callers that can't sensibly show the picker
// (checkout-complete autoplay, the back-room couch) just get the default.
// Up-next queue for the series currently playing: the full episode list, in
// season-then-episode order (see fetchSeriesEpisodes), so an episode running to
// its end rolls into the next one — across season boundaries too. Rebuilt on
// every launch; a movie clears it.
// nextEpisodeInQueue/episodeLabel/markWatchedAndFindNext live in
// playback-flow.ts — shared with the mpv exit handler below.
let seriesQueue: { seriesId: string; episodes: Episode[] } | null = null;

/**
 * Where playback lets you out, once nothing is left to roll into.
 *
 * From the couch (T23) that is the back room, tape ejected. It cannot be the
 * store entrance: the rental lockout that put you home is still running, and
 * the store's ambient TVs stay paused precisely because you are still in the
 * room — exitBackRoomToStore is what resumes them, when the door opens.
 * Everything else fades back in at the entrance in library-select, so shelves
 * can be picked right away.
 *
 * Callers report the stop themselves (the ids differ per path) and call this
 * last.
 */
function finishPlayback(movie: Movie, fromCouch: boolean): void {
  storeScene?.resumeRendering();
  if (fromCouch) {
    storeScene?.endBackRoomWatching();
    logToConsole(`[Video] Stopped "${movie.title}". Back on the couch.`, 'video');
    return;
  }
  storeScene?.resumeAmbientTvs();
  if (storeScene) restorePlaybackPosition(storeScene);
  updateMovieHUD(storeScene?.getSelectedMovie() || null);
  logToConsole(`[Video] Stopped "${movie.title}". Back in the store.`, 'video');
}

export async function launchVideoPlayback(movie: Movie, overrideItemId?: string, overridePath?: string, startHidden = false, fromCouch = false, version?: MovieVersion) {
  if (storeScene?.reelMode) { showClerkToast('Movie playback is off in Reel Recording Mode.'); return; }
  if (storeScene && !fromCouch) rememberPlaybackPosition(storeScene);
  // Every entry point, including home rentals and the flat catalog, must
  // dispatch games before any media-server lookup or movie player is opened.
  if (movie.game || movie.steamAppId) {
    await handleGameLaunch(movie, startHidden, fromCouch);
    return;
  }
  if (movie.streaming) {
    handleStreamingLaunch(movie);
    return;
  }
  revealPendingHidden = false; // fresh launch — clear any stale reveal handshake
  // The session this launch belongs to. Anything that retires the session
  // while we're awaiting invalidates the whole attempt — see sessionLost().
  const launchedInSession = sessionGeneration;
  const sessionLost = () => {
    if (sessionGeneration === launchedInSession) return false;
    logToConsole(`[Video] Session ended before "${movie.title}" could start.`, 'video');
    return true;
  };

  // Demo mode: no media server, so no stream. The couch caller checks right
  // after this resolves and ejects the tape gracefully when nothing started —
  // keep that path overlay-free. Everything else lands on the fullscreen
  // PLAYBACK DISABLED card instead.
  if (isDemoMode) {
    if (fromCouch) {
      logToConsole(`[Video] Demo mode: no media server to stream "${movie.title}" — the tape ejects.`, 'video');
      return;
    }
    openDemoPlaybackOverlay(movie.title, startHidden);
    return;
  }

  // Ensure the token is valid/refreshed before starting playback — but never
  // let a slow/wedged server hold the play action hostage (issue #125): after
  // a short grace period proceed with the cached token; wakeRefresh keeps
  // running in the background and heals a genuinely stale token on its own.
  await Promise.race([wakeRefresh(), new Promise<void>((resolve) => setTimeout(resolve, 1500))]);
  // wakeRefresh only LOST that race — it is still running, and it can retire
  // the session at any point from here on. If it already has, the credentials
  // this launch would stream on are gone; opening a player now would drop a
  // transport bar on top of the login screen.
  if (sessionLost()) return;

  // A series with no specific episode resolves one from the 3D boxset: the
  // episode highlighted on the boxset's episode-list face if that's what the
  // user confirmed, otherwise the season's first episode (play-season face,
  // search selections, any other caller). This replaces the old DOM episode
  // picker overlay — the boxset side panel IS the picker now.
  if (movie.isSeries && !overrideItemId) {
    const selected = storeScene?.getSelectedEpisode();
    if (selected) {
      overrideItemId = selected.id;
      overridePath = selected.path || undefined;
    } else {
      const seriesConn = connectionForTitle(movie);
      const first = seriesConn
        ? await providerFor(seriesConn.source).fetchFirstEpisodeOfSeries(
            seriesConn.url, seriesConn.session, movie.id)
        : null;
      if (!first) {
        logToConsole(`[Video] Could not resolve an episode for "${movie.title}".`, 'video');
        return;
      }
      overrideItemId = first.id;
      overridePath = first.path || undefined;
    }
  }

  // An episode override (series) always wins; otherwise a picked version's
  // item + media source; otherwise the movie's own item.
  if (overrideItemId) version = undefined;
  const playbackId = overrideItemId || version?.itemId || movie.id;
  const mediaSourceId = version?.mediaSourceId;
  const localPath = overridePath || version?.localPath || movie.localPath;

  // The server this very title came from (GH #84), not "the" server: a store
  // stocked from two boxes must stream each title back to whichever one
  // shelved it, or every title from the second server plays the wrong file or
  // none at all.
  const titleConn = connectionForTitle(movie);
  const jellyfinUrl = titleConn?.url ?? null;
  const token = titleConn?.token ?? null;
  // …and which BACKEND that server speaks, so a mixed Jellyfin+Plex store
  // builds each title's URLs in the right shape rather than the primary's.
  const titleKind = titleConn?.source.kind;
  // Never a credential test — see the note on onFetchEpisodes. Carried so the
  // Jellyfin provider can address /Users/<id>/..., empty on Plex by design.
  const userId = titleConn?.userId ?? '';

  // Without a media-server endpoint there's nothing to stream into the webview
  // — fall back to the external player on the original file.
  if (!jellyfinUrl || !token) {
    logToConsole(`[Video] No ${provider().displayName} stream available; using external player.`, 'video');
    await playExternally(localPath);
    return;
  }

  // Build the up-next queue. The inspected boxset already fetched the episode
  // list, so reuse it; every other entry point (search, checkout autoplay, the
  // back-room couch, an auto-advance step) fetches it once here.
  if (movie.isSeries) {
    let episodes = storeScene?.getSeriesEpisodes(movie.id) ?? null;
    if (!episodes?.length) {
      episodes = await providerFor(titleConn?.source).fetchSeriesEpisodes(jellyfinUrl, sessionOf(token, userId), movie.id);
    }
    seriesQueue = episodes?.length ? { seriesId: movie.id, episodes } : null;
  } else {
    seriesQueue = null;
  }

  // Resume position (0 = start over) and, for the mpv path's natural-end vs.
  // quit check below, the item's known runtime — see resolveActiveItemTiming.
  const { resumeTicks, durationTicks } = resolveActiveItemTiming(movie, overrideItemId, seriesQueue);

  // Prime the selected media source for reporting, including local mpv playback.
  const staticSrc = directStreamUrl(jellyfinUrl, token, playbackId, mediaSourceId, titleKind);

  // Local playback first. When the file is on this machine, mpv plays it
  // directly — the only path that gives real HDR and the original soundtrack,
  // and the only one that doesn't have Jellyfin spooling the film to disk as
  // it goes. Falls through to in-app streaming when there's no local path, no
  // local endpoint (production bundle), or the file is outside the media roots.
  // Diegetic (back-room CRT) playback is excluded: that one has to render into
  // a texture inside the scene, which an external window can't do.
  // /__play spawns mpv on the machine running the vite server, so a browser
  // visiting over the network (tailscale IP) must never take this branch —
  // it would start the movie on the server's screen, not the viewer's.
  // A Remote Play session defeats that hostname test on its own: the browser
  // driving it IS this machine's kiosk (or a headless instance on it), while
  // the human is somewhere else entirely — isRemotelyDriven() is what sees it.
  const clientIsServerMachine =
    isTauri || ['localhost', '127.0.0.1', '::1', '[::1]'].includes(window.location.hostname);
  if (localPath && clientIsServerMachine && !isRemotelyDriven()
      && getSetting<boolean>('bb_local_mpv') !== false) {
    const spawnMpv = async (): Promise<boolean> => {
      const started = await playLocalWithMpv(
        localPath, playbackId, resumeTicks, durationTicks, await resolveMpvPrefArgs(),
        (_positionTicks, endedNaturally) => {
          ui.isPlaybackActive = false;
          // Series binge-watching, same as the HTML5 path below: a natural
          // end rolls straight into the next queued episode; mpv is spawned
          // again via the ordinary recursive launch, same as a fresh play.
          const nextEp = markWatchedAndFindNext(movie, endedNaturally, seriesQueue, playbackId, () => storeScene?.restockSlottedFixtures());
          if (nextEp) {
            logToConsole(`[Video] "${movie.title}" — up next: ${episodeLabel(nextEp)}.`, 'video');
            void launchVideoPlayback(movie, nextEp.id, nextEp.path || undefined, false, fromCouch);
            return;
          }
          finishPlayback(movie, fromCouch);
        },
        (msg) => logToConsole(msg, 'video'),
        // Report progress to the server that shelved this title (GH #84).
        { url: jellyfinUrl, token, kind: titleKind },
      );
      if (started) {
        // The store is behind a fullscreen window now — stop drawing it.
        ui.isPlaybackActive = true;
        storeScene?.pauseAmbientTvs();
        storeScene?.pauseRendering();
      }
      return started;
    };
    // mpv is an external window — it can't open hidden the way the in-app
    // player can, so spawning it during the play flourish would slam it over
    // the tape-into-bag/carry-out ritual and pause the store mid-animation.
    // Park the spawn until revealVideoPlayback() fires at the end of the
    // walk-out; the flourish's whiteout masks mpv's startup beat.
    if (startHidden && !revealPendingHidden) {
      ui.isPlaybackActive = true; // input stays locked while the flourish runs
      pendingHiddenMpvLaunch = async () => {
        if (await spawnMpv()) return;
        // The local endpoint refused/vanished during the flourish — fall back
        // to the in-app player, revealed immediately (the ritual already ran).
        ui.isPlaybackActive = false;
        await launchVideoPlayback(movie, overrideItemId, overridePath, false, fromCouch, version);
      };
      return;
    }
    if (await spawnMpv()) {
      // The flourish may have already finished (revealPendingHidden) — mpv is
      // up now, so that pending reveal is satisfied.
      revealPendingHidden = false;
      return;
    }
  }

  ui.isPlaybackActive = true;


  // Decide direct-play vs. HLS transcode from the item's real container/codecs
  // BEFORE playing: WebKitGTK silently drops audio tracks whose codec isn't in
  // its allowlist (AC3/EAC3/DTS, typical movie-rip audio) with no error, so
  // the player's own direct→HLS error fallback never has a chance to trigger.
  // Movies carry this info from the catalog sync (Fields=MediaSources); a
  // series episode (overrideItemId) isn't in the catalog, so probe it here.
  // The `userId &&` that used to guard this probe skipped it on every Plex
  // install, so a Plex EPISODE reached the direct-play decision with no
  // container or codec information at all — exactly the blind spot the comment
  // above warns about, and the audio would go silently missing. Plex doesn't
  // use the user id here anyway (probeItemPlaybackInfo branches to
  // fetchPlexItemPlaybackInfo, which takes only server/token/itemId), and the
  // Jellyfin branch is unchanged because a Jellyfin install always has one —
  // it also already returns undefined rather than throwing if the probe fails.
  const mediaInfo: MediaPlaybackInfo | undefined = overrideItemId
    ? await probeItemPlaybackInfo(jellyfinUrl, token, userId, playbackId, titleKind)
    : (version?.mediaPlaybackInfo ?? movie.mediaPlaybackInfo);
  // Codec hint for buildHlsStreamUrl: HEVC sources get hevc pass-through
  // (fMP4) when the webview can decode it; everything else stays on TS.
  const sourceVideoCodec = mediaInfo?.videoCodec;

  // Track picker data: the item's audio/subtitle streams came in with the
  // catalog (Fields=MediaSources). For a series episode played by override id
  // the series container has no streams — the picker then offers quality only
  // and the Playback language/CC preferences below can't resolve a track.
  const streams = (overrideItemId ? [] : (version?.mediaStreams ?? movie.mediaStreams)) || [];
  const trackLabel = (s: { displayTitle?: string; language?: string; index: number }) =>
    s.displayTitle || s.language || `Track ${s.index}`;
  const audioTracks = streams.filter((s) => s.type === 'Audio').map((s) => ({ index: s.index, label: trackLabel(s) }));
  const subtitleTracks = streams.filter((s) => s.type === 'Subtitle').map((s) => ({ index: s.index, label: trackLabel(s) }));

  // Playback preferences (Settings ▸ Playback): resolve the preferred audio
  // language and default-captions state to concrete stream indices BEFORE the
  // first stream URL is built, so they hold from frame one rather than only
  // after a round-trip through the picker. Jellyfin's Language is usually an
  // ISO 639-2 code ("eng"), but users type anything from "en" to "English",
  // so match code prefixes and the display title.
  const prefLang = String(getSetting<string>('bb_audio_lang') ?? '').trim().toLowerCase();
  const matchesPrefLang = (s: { language?: string; displayTitle?: string }): boolean => {
    if (!prefLang) return false;
    const lang = (s.language ?? '').toLowerCase();
    if (lang && (lang.startsWith(prefLang) || prefLang.startsWith(lang))) return true;
    return (s.displayTitle ?? '').toLowerCase().includes(prefLang);
  };
  const audioStreams = streams.filter((s) => s.type === 'Audio');
  const containerDefaultAudio = audioStreams.find((s) => s.isDefault) ?? audioStreams[0];
  const preferredAudio = audioStreams.find(matchesPrefLang);
  // The container's default track plays without any index override — only a
  // DIFFERENT track needs one (and with it, the transcode path).
  const initialAudioIndex =
    preferredAudio && preferredAudio.index !== containerDefaultAudio?.index ? preferredAudio.index : undefined;
  const wantSubtitles = getSetting<boolean>('bb_subtitles_default');
  const subtitleStreams = streams.filter((s) => s.type === 'Subtitle');
  const initialSubtitleIndex = wantSubtitles
    ? (subtitleStreams.find(matchesPrefLang) ?? subtitleStreams.find((s) => s.isDefault) ?? subtitleStreams[0])?.index
    : undefined;
  if (initialAudioIndex !== undefined || initialSubtitleIndex !== undefined || resumeTicks > 0) {
    logToConsole(
      `[Video] Playback prefs: audio=${initialAudioIndex !== undefined ? trackLabel(preferredAudio!) : 'default'}, ` +
        `subtitles=${initialSubtitleIndex !== undefined ? 'on' : 'off'}, ` +
        `resume=${resumeTicks > 0 ? `${Math.round(resumeTicks / 10_000_000)}s` : 'no'}.`,
      'video',
    );
  }

  // How the chosen subtitle reaches the screen decides whether the server has
  // to re-encode the film at all. A TEXT track is a WebVTT sidecar the browser
  // draws itself — free, instantly switchable, and it leaves direct play
  // intact. Only bitmap subtitles (PGS/DVD/DVB) still have to be burned into
  // the picture, because there is no client renderer for them.
  const subtitleDelivery = pickSubtitleDelivery(streams, initialSubtitleIndex);
  const subtitleTrackUrl = subtitleDelivery.kind === 'text'
    ? buildSourceSubtitleTrackUrl(jellyfinUrl, token, playbackId, subtitleDelivery.streamIndex, mediaSourceId, titleKind)
    : undefined;
  const burnInSubtitleIndex = subtitleDelivery.kind === 'burn-in' ? subtitleDelivery.streamIndex : undefined;

  // Direct play can't switch audio tracks, and burned-in subtitles are encoded
  // server-side — either forces the HLS transcode path. Text subtitles no
  // longer do.
  const directPlayable = playbackIsDirectSafe(mediaInfo, titleKind) && initialAudioIndex === undefined && burnInSubtitleIndex === undefined;
  let hlsSrc: string;
  try {
    hlsSrc = await transcodeStreamUrl(jellyfinUrl, token, playbackId, {
      sourceVideoCodec,
      mediaSourceId,
      audioStreamIndex: initialAudioIndex,
      subtitleStreamIndex: burnInSubtitleIndex,
      startPositionTicks: resumeTicks || undefined,
    }, titleKind);
  } catch (e: any) {
    // On Plex this is where a failed /decision pre-flight surfaces (#76) —
    // the real playback error, not a bare hls.js 400 the player would
    // otherwise have to guess the cause of.
    logToConsole(`[Video] Could not start "${movie.title}": ${e?.message ?? e}`, 'video');
    ui.isPlaybackActive = false;
    return;
  }
  const hevcCopy = isHevcPassThroughEnabled() && (sourceVideoCodec === 'hevc' || sourceVideoCodec === 'h265');
  const mediaInfoSummary =
    `container=${mediaInfo?.container ?? 'unknown'} video=${mediaInfo?.videoCodec ?? 'unknown'} ` +
    `audio=${mediaInfo?.audioCodecs?.length ? mediaInfo.audioCodecs.join(',') : 'unknown'}`;

  logToConsole(
    `[Video] Streaming "${movie.title}"${version ? ` [${version.label}]` : ''} in-app (${directPlayable ? 'direct play' : `HLS, hevc pass-through ${hevcCopy ? 'on' : 'off'}`}): ${mediaInfoSummary}.`,
    'video',
  );
  // Last gate before the player exists: the media-info fetch and the stream
  // URL build above are more awaits the background token check can land
  // inside.
  if (sessionLost()) { ui.isPlaybackActive = false; return; }

  // Fire-and-forget: awaiting here would sever the user-gesture chain before
  // video.play(), tripping autoplay policy. (It never rejects — errors are
  // caught and logged inside.)
  playbackStarted(jellyfinUrl, token, playbackId, titleKind);

  // Yield GPU/CPU to the decoder (only if not hidden). Couch playback yields
  // too now that it is fullscreen: nothing of the room is on screen behind it.
  // (Its pauseAmbientTvs is a no-op — being home already paused them, and
  // finishPlayback deliberately leaves them that way.)
  if (!startHidden) {
    storeScene?.pauseAmbientTvs();
    storeScene?.pauseRendering();
  }

  videoPlayer?.open({
    hlsSrc,
    staticSrc,
    directPlayable,
    mediaInfoSummary,
    title: movie.title,
    // Which server is encoding this (GH #84), so closing the player tears the
    // transcode down on THAT box rather than on whichever one is primary.
    server: { url: jellyfinUrl, token, kind: titleKind },
    audioTracks,
    subtitleTracks,
    defaultAudioIndex: initialAudioIndex,
    defaultSubtitleIndex: initialSubtitleIndex,
    subtitlesDefaultOn: wantSubtitles,
    subtitleTrackUrl,
    // Picking a subtitle in the player asks here how to deliver it: a URL
    // means "text — hang this sidecar on the <video>, keep playing"; null
    // means "bitmap — only a burned-in re-encode can show this", and the
    // player falls back to rebuilding the stream.
    buildSubtitleTrack: (streamIndex) => {
      const d = pickSubtitleDelivery(streams, streamIndex);
      return d.kind === 'text'
        ? (buildSourceSubtitleTrackUrl(jellyfinUrl, token, playbackId, d.streamIndex, mediaSourceId, titleKind) ?? null)
        : null;
    },
    startPositionTicks: resumeTicks || undefined,
    // Store playback exits through returnToEntrance() (onClose below) — gate
    // user-initiated exits behind an "are you sure?" so a Back meant to
    // dismiss the controls doesn't dump the viewer at the storefront. Couch
    // playback just drops back onto the couch, so no confirm is needed.
    confirmExit: !fromCouch,
    buildStream: (sel) => transcodeStreamUrlSync(jellyfinUrl, token, playbackId, { ...sel, sourceVideoCodec, mediaSourceId }, titleKind),
    log: (msg) => logToConsole(msg, 'video'),
    onProgress: (positionTicks, isPaused) => {
      playbackProgressed(jellyfinUrl, token, playbackId, positionTicks, isPaused, titleKind);
    },
    onClose: (positionTicks, endedNaturally) => {
      ui.isPlaybackActive = false;
      if (pendingContextLostReload) {
        // The WebGL context died while the movie played; the store behind the
        // player is a dead canvas. Report the stop, then take the reload we
        // deferred instead of "resuming" a frozen scene. Issue #70.
        playbackStopped(jellyfinUrl, token, playbackId, positionTicks, movie.runTimeTicks, titleKind);
        logToConsole('[System] Applying deferred context-loss reload...', 'system');
        setTimeout(() => location.reload(), 250);
        return;
      }
      // Optimistic local watch-state update + up-next lookup (see
      // markWatchedAndFindNext in playback-flow.ts, shared with the mpv exit
      // handler above) — only a natural end counts as "watched"/advances.
      // startHidden stays false: the tape animation is the gesture for
      // STARTING a title, not for continuing one.
      const nextEp = markWatchedAndFindNext(movie, endedNaturally, seriesQueue, playbackId, () => storeScene?.restockSlottedFixtures());
      if (nextEp) {
        playbackStopped(jellyfinUrl, token, playbackId, positionTicks, movie.runTimeTicks, titleKind);
        logToConsole(`[Video] "${movie.title}" — up next: ${episodeLabel(nextEp)}.`, 'video');
        videoPlayer?.beginTransition(`Up next — ${episodeLabel(nextEp)}`);
        void launchVideoPlayback(movie, nextEp.id, nextEp.path || undefined, false, fromCouch)
          .finally(() => {
            // The next episode bailed before opening (no stream, external
            // fallback): drop the holding overlay so the store isn't stuck
            // behind a dead spinner.
            if (!videoPlayer?.isOpen) videoPlayer?.endTransition();
          });
        return;
      }
      playbackStopped(jellyfinUrl, token, playbackId, positionTicks, movie.runTimeTicks, titleKind);
      finishPlayback(movie, fromCouch);
    },
    onFatalError: () => {
      logToConsole('[Video] In-app playback failed; opening external player.', 'video');
      videoPlayer?.close(); // restores HUD + resumes rendering via onClose
      playExternally(localPath || staticSrc);
    },
  }, startHidden);

  // The play animation may already have finished while we waited on
  // wakeRefresh — its reveal no-op'd against a not-yet-open player, so
  // perform the reveal it left pending now that the player exists.
  if (startHidden && revealPendingHidden) revealVideoPlayback();
}

// Set when the play animation finishes before the hidden player has opened
// (e.g. wakeRefresh ate its grace period above) so launchVideoPlayback can
// perform the reveal itself once the player is ready — otherwise the player
// would open hidden with no reveal trigger left (issue #125).
let revealPendingHidden = false;

// A hidden mpv launch parked until the play flourish finishes: the external
// window can't be "revealed" like the in-app player, it has to be spawned at
// reveal time. Set only while the flourish runs; consumed (or replaced by the
// next launch) in revealVideoPlayback().
let pendingHiddenMpvLaunch: (() => Promise<void>) | null = null;

// ─── Demo playback block ─────────────────────────────────────────────────────
// The PLAYBACK DISABLED card lives in src/demo-playback.ts; main.ts owns only
// the wiring it needs — the ui flags, the console, the live scene and the HUD.
initDemoPlayback({
  ui,
  scene: () => storeScene,
  log: logToConsole,
  returnToStore: () => { if (storeScene) restorePlaybackPosition(storeScene); },
  onClosed: () => updateMovieHUD(storeScene?.getSelectedMovie() || null),
});

/** Reveal the video player once the 3D transition animation finishes. */
function revealVideoPlayback() {
  // A hidden mpv launch parked itself until the flourish finished — spawn the
  // external player now (the flourish's whiteout is covering the screen).
  if (pendingHiddenMpvLaunch) {
    const launch = pendingHiddenMpvLaunch;
    pendingHiddenMpvLaunch = null;
    void launch();
    return;
  }
  // Demo launches never open the real player — reveal the disabled card the
  // same way the real path reveals the hidden player.
  if (isDemoPlaybackOpen()) {
    revealDemoPlaybackOverlay();
    return;
  }
  if (!ui.isPlaybackActive || !videoPlayer?.isOpen) {
    revealPendingHidden = true;
    return;
  }
  revealPendingHidden = false;

  // Now perform the standard transition/pausing
  storeScene?.pauseAmbientTvs();
  storeScene?.pauseRendering();

  videoPlayer.reveal();
}

/** Launch the original file in the system media player (mpv/VLC) as a fallback. */
async function playExternally(path: string) {
  if (!isTauri) {
    logToConsole('[Video] External player not available outside Tauri.', 'video');
    return;
  }
  try {
    const result = await invoke<string>('play_video', { path });
    logToConsole(`[Video] External player launched: ${result}`, 'video');
  } catch (error) {
    logToConsole(`[Video] External playback error: ${error}`, 'video');
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  // Also installs window.__fpsMeter and raises the FPS overlay if bb_fps_meter
  // (or ?fps=1) says so — see the tail of registerCoreSettings.
  registerCoreSettings();
  applyThemeCssVars(getActiveTheme());
  generateSettingsDrawer();
  // No manual video-case warmup here: video-case.ts self-runs initCaseMedium()
  // at module scope, and three-scene.ts statically imports video-case, so the
  // `await import('./three-scene')` inside initializeStoreScene loads and
  // initializes it exactly when it's actually needed. Fetching this chunk
  // eagerly here just serialized it ahead of checkCredentialsAndLoad() below
  // for no benefit (flat mode never imports three-scene, so it never paid this
  // cost either way).
  initBootFlow({
    log: logToConsole,
    ui,
    scene: () => storeScene,
    keyClick: () => retailAudio.playKeyClick(),
    setLibraries: (libs) => { librariesList = libs; },
    setGames: (games) => { gameMovies = games; },
    loadComingSoon: loadComingSoonMovies,
    loadDiscovery: loadDiscoveryMovies,
    loadGames: loadGameMovies,
    loadStreaming: loadStreamingMovies,
    mergeCollectionGaps,
    logJellyseerrStatus,
    gameCount: () => gameMovies.length,
    launchStore: () => { void waitForFontsAndInit(); },
    teardownScene: () => {
      if (storeScene) {
        storeScene.destroy();
        storeScene = null;
      }
      if (aisleIndicatorInterval !== null) {
        clearInterval(aisleIndicatorInterval);
        aisleIndicatorInterval = null;
      }
      updateMovieHUD(null);
    },
  });
  setupLoginHandlers();
  setupSearchInputCapture();
  
  // Register global keydown listener for typing letters to open search overlay in 2.5D
  window.addEventListener('keydown', (e) => {
    if (!flatInputTarget() || e.defaultPrevented || e.key === ' ' || e.key === '/' || e.key.toLowerCase() === 'q') return;
    if (ui.isSearchOpen || ui.isSettingsDrawerOpen || ui.isLoginOpen || document.querySelector('.flat-detail-overlay') || videoPlayer?.isOpen) {
      return;
    }
    if (e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey) {
      return;
    }
    if (keyboardOwnedByControl()) {
      return;
    }
    e.preventDefault();
    openSearchWithQuery(e.key);
  });

  // Feedback pin (Shift+C): works in every render mode / camera state, unlike the
  // listener above. Ignored while an input/textarea has focus (so it doesn't
  // fire mid-typing elsewhere, e.g. the settings drawer's text rows) or while
  // the login overlay is up (no scene to screenshot yet).
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'c' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
    if (!storeScene || ui.isLoginOpen || ui.isFeedbackOpen) return;
    // Only text-entry fields block Shift+C. A plain tag check would also match the
    // video player's volume slider (<input type=range>), which keeps focus
    // after a click and made Shift+C dead for the rest of playback.
    if (textEntryHasFocus()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    openFeedbackPin();
  }, true);

  // Demo mode: hide logout/exit and reveal the standing project link route (#133).
  if (isDemoMode) {
    for (const id of ['btn-logout', 'btn-exit']) document.getElementById(id)?.style.setProperty('display', 'none');
    const projectBtn = document.getElementById(PROJECT_PAGE_BUTTON_ID);
    if (projectBtn) projectBtn.style.display = '';
  }

  videoPlayer = new VideoPlayer();
  logToConsole('[System] Initializing HTPC interface...', 'system');
  
  // Start up tauri app in full screen mode after a delay
  // to prevent WebKitGTK window realization deadlocks on startup on Linux.
  if (isTauri) setTimeout(() => {
    try {
      const win = getCurrentWindow();
      win.setFullscreen(true).then(() => {
        logToConsole('[System] Fullscreen mode activated.', 'system');
      }).catch((err) => {
        console.warn('[System] Failed to enter fullscreen mode:', err);
      });
    } catch (err) {
      console.warn('[System] Failed to enter fullscreen mode:', err);
    }
  }, 1000);

  // Input callback hooks mapping HTPC inputs.
  // Stored as a named object so the virtual remote can call them directly
  // instead of relying on fragile synthetic KeyboardEvent dispatch.
  configureFlatInput(() => !!videoPlayer?.isOpen || ui.isPlaybackActive
    || ui.isPowerMenuOpen || ui.isSettingsDrawerOpen || ui.isLoginOpen || ui.isExitConfirmOpen
    || ui.isVersionPickerOpen || ui.isCandyCheckoutOpen || ui.isFeedbackOpen
    || ui.isCounterTerminalOpen || ui.isSetupOpen || ui.isEmblemStudioOpen || isMembershipPickerOpen());
  const inputCallbacks: InputCallbacks = {
    onLeft: () => {
      if (storeScene?.isWalkAroundMode) return;
      if (isDemoPlaybackOpen()) return; // demo PLAYBACK DISABLED card is up
      if (videoPlayer?.isOpen) { videoPlayer.navigateHorizontal(-1); return; }
      if (ui.isLoginOpen) return;
      if (ui.isSetupOpen) { void setupTerminalInput('left'); return; }
      if (ui.isSearchOpen) return;
      if (ui.isPowerMenuOpen) return;
      if (ui.isCounterTerminalOpen) { counterTerminalInput('left'); return; }
      // The emblem studio opens OVER the settings drawer, so it is tested first
      // — while it is up, the drawer underneath must not see a key.
      if (ui.isEmblemStudioOpen) { emblemStudioActivate(-1); return; }
      if (ui.isSettingsDrawerOpen) {
        if (settingsRowKeys[settingsIndex] !== SETTINGS_CLOSE_KEY) activateSelectedSetting(-1);
        return;
      }
      if (ui.isVersionPickerOpen) return;
      if (ui.isCandyCheckoutOpen) return;
      if (ui.isExitConfirmOpen) {
        const nextIdx = (exitConfirmIndex - 1 + exitButtons.length) % exitButtons.length;
        setExitConfirmSelection(nextIdx);
        return;
      }
      flashLocatorArrow('left');
      storeScene?.moveLeft();
      updateMovieHUD(storeScene?.getSelectedMovie() || null);
    },
    onRight: () => {
      if (storeScene?.isWalkAroundMode) return;
      if (isDemoPlaybackOpen()) return; // demo PLAYBACK DISABLED card is up
      if (videoPlayer?.isOpen) { videoPlayer.navigateHorizontal(1); return; }
      if (ui.isLoginOpen) return;
      if (ui.isSetupOpen) { void setupTerminalInput('right'); return; }
      if (ui.isSearchOpen) return;
      if (ui.isPowerMenuOpen) return;
      // Right steps back out of the terminal to the counter — the mirror of
      // the Left press that reached for it (or moves field focus while the
      // date sub-screen is up; the flow decides).
      if (ui.isCounterTerminalOpen) { counterTerminalInput('right'); return; }
      if (ui.isEmblemStudioOpen) { emblemStudioActivate(1); return; }
      if (ui.isSettingsDrawerOpen) {
        if (settingsRowKeys[settingsIndex] !== SETTINGS_CLOSE_KEY) activateSelectedSetting(1);
        return;
      }
      if (ui.isVersionPickerOpen) return;
      if (ui.isCandyCheckoutOpen) return;
      if (ui.isExitConfirmOpen) {
        const nextIdx = (exitConfirmIndex + 1) % exitButtons.length;
        setExitConfirmSelection(nextIdx);
        return;
      }
      flashLocatorArrow('right');
      storeScene?.moveRight();
      updateMovieHUD(storeScene?.getSelectedMovie() || null);
    },
    onUp: () => {
      if (storeScene?.isWalkAroundMode) return;
      if (isDemoPlaybackOpen()) return; // demo PLAYBACK DISABLED card is up
      if (videoPlayer?.isOpen) { videoPlayer.navigateVertical(-1); return; }
      if (ui.isLoginOpen) return;
      if (ui.isSetupOpen) { void setupTerminalInput('up'); return; }
      if (ui.isSearchOpen) return;
      if (ui.isExitConfirmOpen) return;

      if (ui.isEmblemStudioOpen) {
        emblemStudioMove(-1);
      } else if (ui.isSettingsDrawerOpen) {
        const nextIdx = (settingsIndex - 1 + settingsRowKeys.length) % settingsRowKeys.length;
        setSettingsSelection(nextIdx);
      } else if (ui.isPowerMenuOpen) {
        const nextIdx = (powerMenuIndex - 1 + powerButtons.length) % powerButtons.length;
        setPowerMenuSelection(nextIdx);
        logToConsole(`[Input] Power menu selection: ${powerButtons[nextIdx]}`, 'system');
      } else if (ui.isCounterTerminalOpen) {
        counterTerminalInput('up');
      } else if (ui.isVersionPickerOpen) {
        moveVersionPickerSelection(-1);
      } else if (ui.isCandyCheckoutOpen) {
        candyCheckoutMoveFocus(-1);
      } else {
        storeScene?.moveUp();
        updateMovieHUD(storeScene?.getSelectedMovie() || null);
      }
    },
    onDown: () => {
      if (storeScene?.isWalkAroundMode) return;
      if (isDemoPlaybackOpen()) return; // demo PLAYBACK DISABLED card is up
      if (videoPlayer?.isOpen) { videoPlayer.navigateVertical(1); return; }
      if (ui.isLoginOpen) return;
      if (ui.isSetupOpen) { void setupTerminalInput('down'); return; }
      if (ui.isSearchOpen) return;
      if (ui.isExitConfirmOpen) return;

      if (ui.isEmblemStudioOpen) {
        emblemStudioMove(1);
      } else if (ui.isSettingsDrawerOpen) {
        const nextIdx = (settingsIndex + 1) % settingsRowKeys.length;
        setSettingsSelection(nextIdx);
      } else if (ui.isPowerMenuOpen) {
        const nextIdx = (powerMenuIndex + 1) % powerButtons.length;
        setPowerMenuSelection(nextIdx);
        logToConsole(`[Input] Power menu selection: ${powerButtons[nextIdx]}`, 'system');
      } else if (ui.isCounterTerminalOpen) {
        counterTerminalInput('down');
      } else if (ui.isVersionPickerOpen) {
        moveVersionPickerSelection(1);
      } else if (ui.isCandyCheckoutOpen) {
        candyCheckoutMoveFocus(1);
      } else {
        storeScene?.moveDown();
        updateMovieHUD(storeScene?.getSelectedMovie() || null);
      }
    },
    onEnter: async () => {
      if (storeScene?.isWalkAroundMode) {
        storeScene.walkInteract();
        return;
      }
      if (videoPlayer?.isOpen) {
        if (!videoPlayer.activateFocused()) videoPlayer.togglePlayPause();
        return;
      }
      if (ui.isLoginOpen) return;
      if (ui.isSetupOpen) { await setupTerminalInput('ok'); return; }

      if (ui.isEmblemStudioOpen) {
        emblemStudioActivate(0);
        return;
      }

      if (ui.isSettingsDrawerOpen) {
        activateSelectedSetting(settingsRowKeys[settingsIndex]?.startsWith(BRAND_ROW_PREFIX) ? 0 : 1);
        return;
      }

      if (ui.isPowerMenuOpen) {
        await executePowerMenuAction(powerButtons[powerMenuIndex]);
        return;
      }

      // Docked at the counter terminal: Enter runs the highlighted row rather
      // than falling through to selectAction(), which in checkout mode would
      // confirm the rental.
      if (ui.isCounterTerminalOpen) {
        await counterTerminalInput('ok');
        return;
      }

      if (ui.isExitConfirmOpen) {
        await executeExitConfirmAction(exitButtons[exitConfirmIndex]);
        return;
      }

      if (ui.isVersionPickerOpen) {
        chooseVersionPickerSelection();
        return;
      }

      if (ui.isCandyCheckoutOpen) {
        candyCheckoutActivate();
        return;
      }

      if (ui.isSearchOpen) return; // keyboard handles it

      if (ui.isPlaybackActive) return;

      const action = storeScene?.selectAction();
      const movie = storeScene?.getSelectedMovie();

      if (action === 'inspect') {
        updateMovieHUD(movie || null);
      } else if (action === 'play' && movie) {
        if (storeScene?.reelMode) { showClerkToast('Movie playback is off in Reel Recording Mode.'); return; }
        // Multi-version titles (4K + 1080p) pick their quality FIRST — before
        // the candy checkout and the play flourish — so backing out of the
        // picker leaves the store untouched.
        const version = await resolvePlayVersion(movie);
        if (version === null) return; // user backed out of the version picker
        // Play the spin-and-fly flourish on the rental copy, then start playback.
        const scene = storeScene;
        if (scene) {
          maybeRunCandyCheckout(() => {
            launchVideoPlayback(movie, undefined, undefined, true, false, version);
            scene.startPlayAnimation(() => { revealVideoPlayback(); });
          });
        } else {
          await launchVideoPlayback(movie, undefined, undefined, false, false, version);
        }
      } else if (action === 'request' && movie) {
        // Remote-truthful path (review §4.5): OK on a not-in-stock case opens
        // an explicit ORDER / NOT INTERESTED choice — both actions land
        // without hold gestures or letter keys. Keyboards keep X and HOLD ▼.
        const choice = await resolveGapChoice(movie);
        if (choice === 'order') await handleDiscoveryRequest(movie);
        else if (choice === 'dismiss') handleGapDismiss();
      } else if (action === 'launch' && movie) {
        await handleGameLaunch(movie);
      } else if (action === 'streaming' && movie) {
        handleStreamingLaunch(movie);
      }
    },
    onBack: () => {
      if (storeScene?.isWalkAroundMode && !ui.isAnyOverlayOpen) {
        if (mobileStoreActive()) return;
        storeScene.toggleWalkAround();
        return;
      }
      // Demo PLAYBACK DISABLED card: Back is the "stop watching" path.
      if (isDemoPlaybackOpen()) { closeDemoPlaybackOverlay(); return; }
      if (videoPlayer?.isOpen) { if (!videoPlayer.handleBack()) videoPlayer.requestClose(); return; }
      if (ui.isLoginOpen) return;
      if (ui.isSetupOpen) { void setupTerminalInput('back'); return; }

      // The studio is one level deep, so Back closes it — back onto the Store
      // Brand page it was opened from, which is what the drawer regenerates.
      if (ui.isEmblemStudioOpen) {
        emblemStudioBack();
        return;
      }

      if (ui.isSettingsDrawerOpen) {
        // Back from a group page returns to the category index; back from the
        // index closes the drawer.
        if (settingsPage !== null) activateSetting(SETTINGS_BACK_KEY, 1);
        else closeSettingsDrawer();
        return;
      }

      if (ui.isSearchOpen) {
        closeSearch();
        return;
      }

      if (ui.isVersionPickerOpen) {
        closeVersionPicker(null); // cancel the launch entirely
        return;
      }

      if (ui.isCandyCheckoutOpen) {
        skipCandyCheckout(); // ESC = skip ordering but still proceed with the rental
        return;
      }

      if (ui.isCounterTerminalOpen) {
        counterTerminalInput('back'); // steps the date sub-screen out first
        return;
      }

      if (ui.isPowerMenuOpen) {
        closePowerMenu();
        return;
      }

      if (ui.isExitConfirmOpen) {
        closeExitConfirm();
        return;
      }

      if (storeScene && cancelStreamingServiceChoice(storeScene)) {
        updateMovieHUD(storeScene.getSelectedMovie() || null);
        return;
      }
      const handled = storeScene?.backAction();
      if (handled) {
        updateMovieHUD(storeScene?.getSelectedMovie() || null);
      } else {
        if (storeScene && storeScene.mode === 'library-select') {
          openExitConfirm();
        }
      }
    },
    onPower: () => {
      if (storeScene?.isWalkAroundMode) return;
      // Same hard-stop the power key gives the real player.
      if (isDemoPlaybackOpen()) { closeDemoPlaybackOverlay(); return; }
      if (videoPlayer?.isOpen) { videoPlayer.close(); return; }
      if (ui.isLoginOpen) return;
      // No power menu over NEW STORE SETUP — there's no store behind it yet.
      if (ui.isSetupOpen) return;

      if (ui.isSettingsDrawerOpen) {
        closeSettingsDrawer();
        return;
      }

      if (ui.isVersionPickerOpen) { closeVersionPicker(null); return; }
      if (ui.isCandyCheckoutOpen) { skipCandyCheckout(); return; }
      if (ui.isSearchOpen) { closeSearch(); return; }
      // P while the diegetic version is already up closes it rather than
      // stacking the glass overlay on top of the same options.
      if (ui.isCounterTerminalOpen) { counterTerminalClose(); return; }

      if (ui.isExitConfirmOpen) {
        closeExitConfirm();
      }

      if (ui.isPowerMenuOpen) {
        closePowerMenu();
      } else if (isRemotelyDriven()) {
        // A remote viewer sees the WebGL canvas and nothing else: the glass
        // power menu is a DOM sibling of it, so P looked like a dead key from
        // over there. The desk CRT is the same menu (same ids, same
        // executePowerMenuAction) drawn INSIDE the scene, so it reaches them —
        // and it docks its own camera, so there's no positional precondition.
        openCounterTerminal();
      } else {
        openPowerMenu();
      }
    },
    onSearch: () => {
      // Slash must not stop a take or replace the menu being recorded.
      if (reelRecordingActive()) return;
      if (storeScene?.isWalkAroundMode) return;
      // / while search is up closes it, from anywhere.
      if (ui.isSearchOpen) { closeSearch(); return; }
      // The power menu and the exit dialog are lightweight menus that / is
      // allowed to SUPERSEDE — close them, then open search in their place.
      if (ui.isPowerMenuOpen) closePowerMenu();
      if (ui.isExitConfirmOpen) closeExitConfirm();
      // Everything else owns the keyboard and must not have search stacked on
      // top of it: the settings drawer, the two in-scene CRT terminals (which
      // share search's camera dock), the candy/version/membership modals, the
      // login and setup typing sessions, playback, and the scene-driven jump
      // index. Testing the individual flags here is what let / open a second
      // live overlay over the settings drawer and the manager terminal.
      if (flatInputTarget()) {
        if (!document.querySelector('.flat-detail-overlay')) void openSearch();
        return;
      }
      if (!shortcutsAllowed()) return;
      openSearch();
    },
    onActivity: () => {
      if (!isStoreForeground()) return;
      if (isOccluded) onReveal();
      if (isWelcomeActive()) dismissWelcome();
      if (ui.isScreensaverActive) {
        ui.isScreensaverActive = false;
        document.getElementById('screensaver-overlay')!.classList.remove('visible');
        stopScreensaverAnimation();
        retailAudio.resumeFromIdle();
        storeScene?.resumeRendering();
        storeScene?.resumeAmbientTvs();
        logToConsole('[System] HTPC woke up from screensaver.', 'system');
      } else if (!ui.isPlaybackActive && document.visibilityState !== 'hidden') {
        // A spurious blur (Wayland/kiosk focus quirks) can park the render loop
        // via onOcclude() with no matching focus event ever arriving — leaving
        // the store frozen while the user is right there pressing keys. Input
        // proves the window really is in the foreground, so treat it as a
        // reveal; resumeRendering() is a guarded no-op when already running.
        if (isOccluded) onReveal();
        else storeScene?.resumeRendering();
      }
    },
    onIdle: () => {
      if (isExternalGameActive() || reelRecordingActive()) return;
      // An abandoned exit-confirm must not pin the renderer/audio awake
      // forever (onIdle fires ONCE per idle period, so bailing here meant the
      // screensaver never engaged until the next input). The dialog is
      // dismissable — Back is its cancel — so auto-cancel it and let the
      // saver take over. Login keeps blocking: it's a typing session.
      if (ui.isExitConfirmOpen && !ui.isPlaybackActive && !ui.isLoginOpen) closeExitConfirm();
      // NEW STORE SETUP is a typing session like login — never screensave it.
      if (!ui.isPlaybackActive && !ui.isScreensaverActive && !ui.isLoginOpen && !ui.isSetupOpen && !ui.isExitConfirmOpen) {
        ui.isScreensaverActive = true;
        document.getElementById('screensaver-overlay')!.classList.add('visible');
        retailAudio.suspendForIdle();
        storeScene?.suspendChimeForIdle();
        storeScene?.pauseAmbientTvs();
        storeScene?.pauseRendering();
        // The idle timer keeps running even while occluded (issue #102), so if
        // the window is already occluded there's no visible surface to animate
        // for -- onReveal() starts the rAF loop once the window is actually
        // shown again, rather than spinning it while backgrounded.
        if (!isOccluded) startScreensaverAnimation();
        logToConsole('[System] Inactivity detected. Entering screensaver...', 'system');
      }
    },
    onToggleWalkAround: () => {
      if (toggleReelCamera()) return;
      // Whatever owns the keyboard also owns the camera. This used to check
      // only playback/screensaver/login/exit-confirm, so F walked away from a
      // docked CRT — and on opening day that was unrecoverable: NEW STORE
      // SETUP still swallowed every key (ui.isSetupOpen), while nothing left
      // could bring the camera back to the terminal. Same trap at the manager
      // terminal. isAnyOverlayOpen covers all of them, plus the old four.
      if (!shortcutsAllowed() || (mobileStoreActive() && storeScene?.isWalkAroundMode)) return;
      storeScene?.toggleWalkAround();
    },
    // T22: carry-mode shortcuts. Both are guarded no-ops with the 'Carry &
    // checkout' toggle off (or while any overlay owns the keyboard).
    onCheckout: () => {
      if (!shortcutsAllowed()) return;
      if (storeScene?.isWalkAroundMode) {
        storeScene.walkInteract();
        return;
      }
      storeScene?.enterCheckout();
    },
    onReturnTape: (fromKeyboard = false) => {
      // L1 is a dedicated record control; bare R belongs to the active menu.
      if (fromKeyboard && !shortcutsAllowed()) return;
      if (toggleReelRecording()) return;
      if (!shortcutsAllowed()) return;
      storeScene?.returnCarriedTape();
    },
    onNotInterested: () => {
      if (!shortcutsAllowed()) return;
      handleGapDismiss();
    },
    // T22: hold-select-to-checkout. While a tape is in hand (and nothing modal
    // is on top), holding Enter / gamepad A jumps straight to the counter; a
    // quick tap still performs the normal select action on release.
    isHoldSelectArmed: () => {
      if (!shortcutsAllowed()) return false;
      if (videoPlayer?.isOpen) return false;
      if (storeScene?.isWalkAroundMode) return false;
      return !!storeScene?.canHoldToCheckout();
    },
    onHoldSelect: () => {
      setHoldCheckoutProgress(0);
      storeScene?.enterCheckout();
    },
    onHoldSelectProgress: (p) => setHoldCheckoutProgress(p),
    // Hold ▼ on an inspected not-in-stock case = "not interested". A tap still
    // does Down's normal job (flip the case), so the gesture only arms on the
    // cases it can actually cross off.
    isHoldDownArmed: () => holdHintsAllowed() && !!storeScene?.canDismissSelected(),
    onHoldDown: () => {
      setHoldDismissProgress(0);
      handleGapDismiss();
    },
    onHoldDownProgress: (p) => setHoldDismissProgress(p),
    // Hold Back with a tape in hand = return the tape to the shelf. A quick tap
    // still does Back's normal navigation on RELEASE.
    isHoldBackArmed: () => {
      if (!shortcutsAllowed()) return false;
      if (videoPlayer?.isOpen) return false;
      if (storeScene?.isWalkAroundMode) return false;
      if (ui.isAnyOverlayOpen) return false;
      return !!storeScene && canHoldToReturn(storeScene);
    },
    onHoldBack: () => {
      setHoldReturnProgress(0);
      storeScene?.returnCarriedTape();
    },
    onHoldBackProgress: (p) => setHoldReturnProgress(p),
  };

  installReelRecorder(() => storeScene, shortcutsAllowed);
  const inputManager = new InputManager(inputCallbacks);
  onExternalGameChange((active) => {
    if (active) {
      isOccluded = true;
      stopScreensaverAnimation();
      retailAudio.suspendForIdle();
      storeScene?.suspendChimeForIdle();
      storeScene?.pauseAmbientTvs();
      storeScene?.pauseRendering();
      if (aisleIndicatorInterval !== null) { clearInterval(aisleIndicatorInterval); aisleIndicatorInterval = null; }
    } else {
      // Let ordinary focus/visibility rules decide when sound and video wake.
      ui.isScreensaverActive = false;
      document.getElementById('screensaver-overlay')?.classList.remove('visible');
      if (document.visibilityState !== 'hidden' && document.hasFocus()) {
        isOccluded = true;
        onReveal();
      }
      if (aisleIndicatorInterval === null) aisleIndicatorInterval = window.setInterval(updateBrowseHUDVisibility, 200);
    }
  });


  // Touch layer for the 3D store (issue #126) — a no-op DOM-wise on anything
  // but a touch-primary device. See src/store-touch.ts for why this calls
  // `inputCallbacks` directly rather than synthesizing key events.
  installStoreTouchControls(inputCallbacks, () => inputManager.poke(), () => storeScene);
  if (!isTauri && !isRemoteInstance()) installBrowserBack(ui, () => storeScene, () => inputCallbacks.onToggleWalkAround?.());

  // Remote Play: stream the store to /remote.html viewers when the option is
  // on (Connection settings, or ?remote=1). The getter tracks storeScene
  // across settings rebuilds.
  setupRemotePlay(() => storeScene, () => videoPlayer?.videoElement ?? null);

  // ── Idle governor: window occlusion (issue #16) ──────────────────────────
  // When the box's window is hidden or loses OS focus (the user flipped to
  // IPTV or a game on the same HTPC) we drop to the deepest idle *immediately*,
  // instead of waiting out the input-idle timer: fully suspend the render loop
  // (the rAF stops — verify via storeScene.getPerfInfo().frames), pause the
  // ambient-TV video textures, and suspend the AudioContext so CPU + GPU fall
  // to near-zero while occluded. Local controllers stay parked with audio;
  // an in-app movie pauses until the user deliberately resumes playback.
  let isOccluded = false;
  function onOcclude() {
    inputManager.suspendLocalInput();
    videoPlayer?.videoElement.pause();
    stopReelRecording('Saved when the store lost focus.');
    if (isOccluded) return;
    isOccluded = true;
    retailAudio.suspendForIdle();
    // Door-chime context parks with the retail bus; playDoorChime() resumes
    // it on the next ring, so no matching call is needed in onReveal().
    storeScene?.suspendChimeForIdle();
    // The screensaver's DVD-bounce rAF loop (issue #102) has no visibility
    // check of its own -- freeze it here so a Wayland/kiosk blur that lands
    // while the screensaver is already up doesn't keep compositing a
    // background window indefinitely. isScreensaverActive stays true.
    if (ui.isScreensaverActive) stopScreensaverAnimation();
    storeScene?.pauseAmbientTvs();
    storeScene?.pauseRendering();
  }
  function onReveal() {
    if (!isStoreForeground()) return;
    if (!isOccluded) return;
    isOccluded = false;
    if (ui.isScreensaverActive) {
      // Still idle -- only restart the screensaver loop that onOcclude froze
      // (or that onIdle skipped while occluded). Audio/ambient/rendering stay
      // parked until real activity wakes the screensaver via onActivity.
      startScreensaverAnimation();
    } else {
      retailAudio.resumeFromIdle();
      if (!ui.isPlaybackActive) {
        storeScene?.resumeAmbientTvs();
        storeScene?.resumeRendering();
      }
    }
    void wakeRefresh();
  }
  // A spawned Remote Play instance (headless, never focused, nobody at ITS
  // screen) must not deep-idle on occlusion — its whole job is rendering for
  // a remote viewer. Input-idle tiers and the screensaver still apply there.
  if (!isRemoteInstance()) {
    onStoreForegroundChange(foreground => foreground ? onReveal() : onOcclude());
    if (isTauri) {
      const nativeWindow = getCurrentWindow();
      let focusEvents = 0;
      nativeWindow.onFocusChanged(({ payload: focused }) => {
        focusEvents++;
        setWindowForeground(focused);
      }).then(() => {
        const observed = focusEvents;
        void nativeWindow.isFocused().then(focused => {
          if (observed === focusEvents) setWindowForeground(focused);
        }).catch(() => {});
      }).catch(() => {});
    }
  }

  // The old on-screen perf HUD (#perf-monitor + ?perf=1 detail rows) is gone;
  // run-forever diagnostics stay available programmatically via
  // storeScene.getPerfInfo() and window.__perfTrace.report().

  // Neither kiosk-maintenance loop applies to the demo: there's no Jellyfin
  // library to refresh nor a token to keep alive.
  if (!isDemoMode) {
    // Nightly maintenance reload. The Jellyfin library is only fetched at boot,
    // so on a 24/7 box new media never appears until a reload. Once per day at
    // ~4 AM — while the screensaver is up and nothing is playing — reload the
    // front-end to pick up library changes. A localStorage date stamp guarantees
    // at most one reload per calendar day so the minute-poll can't loop.
    window.setInterval(() => {
      if (isExternalGameActive()) return;
      const now = new Date();
      if (now.getHours() !== 4) return;
      if (!ui.isScreensaverActive || ui.isPlaybackActive) return;
      const today = now.toDateString();
      if (localStorage.getItem('bb_last_nightly_reload') === today) return;
      localStorage.setItem('bb_last_nightly_reload', today);
      logToConsole('[System] Nightly maintenance — reloading to refresh library...', 'system');
      setTimeout(() => location.reload(), 1000);
    }, 60_000);

    // Periodic token self-heal (issue #68).
    // A kiosk running foreground 24/7 may never trigger the window focus/blur wake path.
    // Periodically refresh the token (every 6 hours) to prevent expiration.
    window.setInterval(() => {
      void wakeRefresh();
    }, 6 * 60 * 60 * 1000);
  }

  // Floating browse locator arrows — click-to-navigate for mouse users.
  // Wired once here (the arrows are static DOM elements now, not recreated
  // per update) rather than inside onLibrarySelectUpdate.
  document.getElementById('browse-locator-arrow-left')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if ((e.currentTarget as HTMLElement).classList.contains('hidden')) return;
    storeScene?.moveLeft();
  });
  document.getElementById('browse-locator-arrow-right')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if ((e.currentTarget as HTMLElement).classList.contains('hidden')) return;
    storeScene?.moveRight();
  });

  // Minimize / restore the HTPC Operations Log overlay.
  const devConsole = document.getElementById('dev-console');
  const devConsoleToggle = document.getElementById('dev-console-toggle');
  devConsoleToggle?.addEventListener('click', () => {
    const minimized = devConsole?.classList.toggle('minimized');
    if (devConsoleToggle) {
      devConsoleToggle.textContent = minimized ? '▢' : '_';
      devConsoleToggle.title = minimized ? 'Restore log' : 'Minimize log';
      devConsoleToggle.setAttribute('aria-label', minimized ? 'Restore log' : 'Minimize log');
    }
  });

  // Setup click and hover listeners for power buttons
  powerButtons.forEach((id, idx) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('click', () => {
        executePowerMenuAction(id);
      });
      el.addEventListener('pointerenter', () => {
        setPowerMenuSelection(idx);
      });
    }
  });

  // Setup hover listeners for exit confirmation buttons
  exitButtons.forEach((id, idx) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('pointerenter', () => {
        setExitConfirmSelection(idx);
      });
    }
  });

  // Register click events for exit confirmation buttons
  document.getElementById('btn-confirm-exit')?.addEventListener('click', () => {
    executeExitConfirmAction('btn-confirm-exit');
  });
  document.getElementById('btn-confirm-cancel')?.addEventListener('click', () => {
    executeExitConfirmAction('btn-confirm-cancel');
  });

  // Register click events for the candy checkout screen (T19)
  document.getElementById('btn-candy-order')?.addEventListener('click', () => { confirmCandyOrder(); });
  document.getElementById('btn-candy-order')?.addEventListener('pointerenter', () => {
    candyCheckoutIndex = candyCheckoutRows.length;
    renderCandyCheckout();
  });
  document.getElementById('btn-candy-skip')?.addEventListener('click', () => { skipCandyCheckout(); });
  document.getElementById('btn-candy-skip')?.addEventListener('pointerenter', () => {
    candyCheckoutIndex = candyCheckoutRows.length + 1;
    renderCandyCheckout();
  });

  // A WebGL2-less browser cannot render the 3D store; offer 2.5D instead of
  // letting the boot dead-end. Capable phones enter directly. Awaited here,
  // before the boot call below, so the chosen mode is already settled and the
  // store builds it first time — no 3D scene raised only to be torn down.
  // Resolves immediately on hardware that's fine, which is every kiosk.
  //
  // EXCEPT inside a spawned Remote Play instance, where there is nobody at the
  // screen to answer it: awaiting a modal no one can dismiss hangs the boot
  // forever, and since the whole page exists to host a stream, every viewer is
  // parked on "Store is still booting…" for as long as the instance lives.
  // That is exactly what a GPU-less container does — no WebGL2, so the gate
  // fires — and it is why Remote Play never loaded under Docker Desktop, which
  // cannot pass a GPU into a container. Tell the viewer instead, and let the
  // boot carry on (a scene that still can't build reports through the same
  // channel from initializeStoreScene's catch).
  if (isRemoteInstance()) {
    if (detectGateReason() === 'no-webgl2') {
      reportRemoteFatal(
        'This store server has no GPU available, so it can’t render the 3D store for a '
        + 'private session. In Docker, map a GPU into the container (devices: /dev/dri) — '
        + 'Docker Desktop on Mac and Windows can’t. Otherwise open the store in a browser '
        + 'on a machine with a display and turn Remote Play on: viewers then share that view.'
      );
    }
  } else {
    await runDeviceGate();
  }

  // What this server provides on its operator's behalf (GH #129), before
  // anything reads a connection config: getRommConfig()/getJellyseerrConfig()
  // fall back to these defaults, so a store that asked first would build its
  // shelves as an unconfigured one. One short request, capped at 4s, and every
  // failure mode — static host, Tauri, no operator config — resolves to "none"
  // rather than throwing, so this can't hold up a boot it doesn't apply to.
  if (!isRemoteInstance() && mobileStoreActive()) beginMobileEraChoice();
  await loadOperatorDefaults();

  // Check saved credentials and try connection in background (demo mode
  // skips the credential gate entirely and never shows the login overlay).
  if (isDemoMode) startDemoAndLoad();
  else checkCredentialsAndLoad();
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    main();
  });
} else {
  main();
}

// Expose modal/settings triggers globally for flat store navigation
(window as any).HTPC = {
  openSettingsDrawer,
  openPowerMenu,
  switchMember,
  switchRenderMode,
  // The flat store's header search button (flat-store.ts) — the touch path to
  // an overlay that was previously only reachable through the "/" key.
  openSearch,
};
