import { CLERK_IDENTITY_SETTING } from './cast-catalog';
import { organizeSetting } from './settings-navigation';
import { REEL_MODE_KEY } from './reel-profile';
import { STEAM_REVIEW_TIERS } from './steam-catalog';
// ─── Schema-driven settings registry ───────────────────────────────────────
//
// The single source of truth for every user-facing configuration knob and how
// it applies. Before this, the settings UI was hand-wired DOM in main.ts where
// every toggle called `location.reload()`, so you couldn't change two options
// without restarting and each change nuked the whole scene.
//
// A setting declares its localStorage key, how it's edited (toggle/cycle/text/
// secret), which group it belongs to in the drawer, and — crucially — its
// `applyMode`:
//   - 'live'          applies instantly via apply(value, scene); no rebuild.
//   - 'rebuild-scene' batches into a single StoreScene rebuild on drawer close
//                     (no page reload, no Jellyfin refetch, no poster
//                     re-download — see rebuildStoreScene in main.ts).
//   - 'reload'        batches into a single full page reload (credentials).
//
// Modules elsewhere may keep reading localStorage directly for now; this
// registry is the source of truth for the *UI* and the *apply behavior*, not a
// mandate to migrate every read.

import { isDemoMode } from './demo-mode';
import { operatorDefault, type OperatorServiceId } from './operator-defaults';
// The key-space rule comes from the import-free module, the push from the
// transport one — settings.ts is imported by nearly everything, so it takes
// the lighter dependency where it can.
import { isSyncedConfigKey } from './store-config-keys';
import { scheduleConfigPush } from './store-config-sync';
import { enableFpsMeter, initFpsMeter, FPS_METER_KEY } from './fps-meter';
import { setRemotePlayEnabled } from './remote-play';
import { THEMES, getActiveTheme, resolveThemeId, WALL_PAINT_OPTIONS, applyThemeCssVars } from './themes';
import { refreshBrand } from './brand-live';
import { COVER_VARIANTS, DEFAULT_COVER_SELECTION, USER_WRAP_SPECS, getUserWrap, setUserWrap } from './video-case';
import type { CaseMedium } from './video-case';
import { DEFAULT_LOGO_SPECS, getActiveLogoSpec } from './logo-spec';
import {
  activeBrandPackId, brandPackSource, brandPackStatus, getBrandPack,
} from './brand-pack';
import { brandDropReport, misplacedBrandArt } from './brand-drop';
import type { LogoShape, LogoSpec } from './logo-spec';
import { drawLogo, getLogoFontString } from './logo-renderer';
import { activatePanelRow, SettingsRowKit } from './settings-rows';
import { buildEmblemEditorRow } from './emblem-editor';
import { emblemDocActive } from './emblem-doc';
import { loadEmblemDoc, saveEmblemDoc, applyEmblemToSpec } from './emblem-render';
import { brandFontOptions } from './brand-fonts';
import { mobileStoreActive } from './mobile-store';
import { buildControlsHelpPanel } from './controls-help';
import { registerStoreFormatSetting } from './store-format-setting';
import { STORE_FORMATS, STORE_FORMAT_KEY } from './store-format';
import { loadMediaReleasePin, saveMediaReleasePin } from './media-release-date';
import { formatUnlockLabel, makeRentalRecord, rentalCapacityAt } from './rental-clock';
import { activeProviderKind } from './providers/provider-registry';
import { topStudiosInLibrary } from './promo-campaigns';
import { ALL_DEFAULT_STREAMING_SERVICES_CSV } from './streaming-catalog';
import { getSeerrValidationStatus } from './seerr-service-status';
import type { StoreScene } from './three-scene';
import type { JellyfinLibrary } from './jellyfin';
import { getAmbientTvStatus, formatAmbientTvStatus } from './ambient-tv-status';

export type SettingKind = 'toggle' | 'cycle' | 'text' | 'secret' | 'readout';
export type ApplyMode = 'live' | 'rebuild-scene' | 'reload';
export type SettingGroup = 'Connection' | 'Store Look' | 'Store Brand' | 'Playback' | 'Performance' | 'Video Games' | 'Catalog' | 'Browsing & Rentals' | 'Overhead TVs';

export interface SettingChoice {
  id: string;
  label: string;
}

export interface SettingDef<T = unknown> {
  /** localStorage key. */
  key: string;
  label: string;
  kind: SettingKind;
  /** Which drawer section this appears under. */
  group: SettingGroup;
  /** Choices for a 'cycle' setting, in cycle order. */
  values?: SettingChoice[];
  default: T;
  applyMode: ApplyMode;
  /** For 'live' settings: apply the new value to the running scene in place. */
  apply?: (value: T, scene: StoreScene) => void;
  /**
   * One-line helper text shown under the row. A function form is re-resolved
   * every time the drawer (re)builds a row — for rows whose advice depends on
   * live state (e.g. Store Theme while era-follow is driving it). Read it
   * through resolveHint(), never directly.
   */
  hint?: string | (() => string);
  /**
   * Decorates the row's displayed value at render time (currentValueLabel) —
   * e.g. Store Theme shows "… (AUTO)" while the Media Release Date pin is
   * driving the era. Receives the plain label, returns what to show.
   */
  valueLabel?: (label: string) => string;
  /**
   * Runs after a drawer commit persists a new value (cycle/toggle rows).
   * A returned string is logged to the boot console — the hook for side
   * effects a change must announce (e.g. changing the theme detaches
   * era-follow so the pick can actually stick).
   */
  onChange?: (value: unknown) => string | void;
  /** Internal compatibility key; not shown in the settings menu. */
  hidden?: boolean;
  /**
   * Couch sub-page this row lives on. Rows sharing a subpage collapse into a
   * single "<name> ›" row on their group's page (one focus stop), which opens
   * a page listing just them — e.g. the 13 Video Games platform toggles.
   */
  subpage?: string;
  /**
   * Extra gate beyond `hidden`, re-evaluated every time the drawer renders
   * (e.g. per-platform Video Games toggles and the Romm connection fields
   * only make sense once `bb_games_enabled` is on). Omit for "always visible
   * (unless `hidden`)".
   */
  visibleWhen?: () => boolean;
}

const registry = new Map<string, SettingDef>();
const order: string[] = [];

export function registerSetting(def: SettingDef): void {
  def = organizeSetting(def);
  if (!registry.has(def.key)) order.push(def.key);
  registry.set(def.key, def as SettingDef);
}

export function getSettingDef(key: string): SettingDef | undefined {
  return registry.get(key);
}

/** All registered settings, in registration order. */
export function allSettings(): SettingDef[] {
  return order.map((k) => registry.get(k)!).filter(Boolean);
}

/**
 * Visible (non-hidden, not conditionally hidden) settings on a group's MAIN
 * page, registration order preserved. Rows that live on a sub-page are
 * excluded — they're reached through their single "<name> ›" row instead.
 */
export function settingsInGroup(group: SettingGroup): SettingDef[] {
  return allSettings().filter((d) => d.group === group && !d.hidden && !d.subpage && (!d.visibleWhen || d.visibleWhen()));
}

/** Visible settings on one of a group's sub-pages, registration order preserved. */
export function settingsInSubpage(group: SettingGroup, subpage: string): SettingDef[] {
  return allSettings().filter((d) => d.group === group && !d.hidden && d.subpage === subpage && (!d.visibleWhen || d.visibleWhen()));
}

/** Sub-page names in a group that currently have at least one visible row. */
export function subpagesInGroup(group: SettingGroup): string[] {
  const names: string[] = [];
  for (const d of allSettings()) {
    if (d.group !== group || !d.subpage || d.hidden) continue;
    if (d.visibleWhen && !d.visibleWhen()) continue;
    if (!names.includes(d.subpage)) names.push(d.subpage);
  }
  return names;
}

/** Groups that currently have at least one visible setting, in a fixed order. */
export function visibleGroups(): SettingGroup[] {
  const wanted: SettingGroup[] = ['Catalog', 'Store Look', 'Store Brand', 'Browsing & Rentals', 'Playback', 'Overhead TVs', 'Video Games', 'Performance', 'Connection'];
  // Store Brand has no registry rows — its page is the custom logo-editor
  // panel (buildStoreBrandPanel below), so it's always visible. The public
  // demo has no servers to connect to, so its Connection group is hidden.
  return wanted.filter((g) =>
    !(isDemoMode && g === 'Connection') && (g === 'Catalog' || g === 'Store Brand' || settingsInGroup(g).length > 0 || subpagesInGroup(g).length > 0));
}

/**
 * Read the effective value of a setting: the persisted localStorage value if
 * present, otherwise the declared default. Toggles are stored as '1'/'0'.
 */
export function getSetting<T = unknown>(key: string): T {
  const def = registry.get(key);
  if (typeof localStorage !== 'undefined') {
    const raw = localStorage.getItem(key);
    if (raw !== null) {
      if (def?.kind === 'toggle') return (raw === '1') as unknown as T;
      return raw as unknown as T;
    }
  }
  if (typeof import.meta.env !== 'undefined') {
    const envKey = `VITE_${key.toUpperCase()}`;
    const envVal = (import.meta.env as Record<string, string | undefined>)[envKey];
    if (envVal !== undefined && envVal !== '') {
      if (def?.kind === 'toggle') return (envVal === '1' || envVal === 'true') as unknown as T;
      return envVal as unknown as T;
    }
  }
  return (def ? (def.default as unknown as T) : (undefined as unknown as T));
}

/**
 * Persist a setting value. Toggles serialize to '1'/'0'.
 *
 * Also the one place a settings change becomes a SAVE (GH #123): the push is
 * debounced and whole-snapshot, so hooking the single writer covers every
 * caller — including the handful of rows whose onChange writes a companion key
 * straight to localStorage, since the snapshot is read at flush time rather
 * than assembled from the value passed here.
 */
export function setSetting<T = unknown>(key: string, value: T): void {
  if (typeof localStorage === 'undefined') return;
  const def = registry.get(key);
  if (def?.kind === 'toggle') {
    localStorage.setItem(key, value ? '1' : '0');
  } else {
    localStorage.setItem(key, String(value));
  }
  if (isSyncedConfigKey(key)) scheduleConfigPush();
}

/** The next value id for a 'cycle' setting, wrapping around. */
export function nextCycleValue(key: string): string {
  const def = registry.get(key);
  if (!def?.values || def.values.length === 0) return String(getSetting(key));
  const cur = String(getSetting(key));
  const idx = def.values.findIndex((v) => v.id === cur);
  return def.values[(idx + 1) % def.values.length].id;
}

/** Human-readable current value, for display on a drawer row. */
export function currentValueLabel(key: string): string {
  const def = registry.get(key);
  if (!def) return '';
  const decorate = (label: string) => (def.valueLabel ? def.valueLabel(label) : label);
  if (def.kind === 'toggle') return decorate(getSetting<boolean>(key) ? 'On' : 'Off');
  if (def.kind === 'cycle') {
    const cur = String(getSetting(key));
    return decorate(def.values?.find((v) => v.id === cur)?.label ?? cur);
  }
  if (def.kind === 'readout') {
    const val = getSetting<string>(key);
    return decorate(val || '');
  }
  const val = getSetting<string>(key);
  if (def.kind === 'secret') return decorate(val ? '••••••••' : '(not set)');
  return decorate(val || '(not set)');
}

/** A def's hint for THIS render — resolves the dynamic (function) form. */
export function resolveHint(def: SettingDef): string | undefined {
  return typeof def.hint === 'function' ? def.hint() : def.hint;
}

// ─── Core registrations ─────────────────────────────────────────────────────
//
// Every existing localStorage key the app already used, now declared in one
// place. Call registerCoreSettings() once at boot before building the drawer.

let coreRegistered = false;

/**
 * (Re-)register the per-medium rental-cover rows from the CURRENT contents of
 * COVER_VARIANTS. Split out of registerCoreSettings because the variant lists
 * are dynamic now: uploading/removing a user wrap (W3, see the Custom Wrap
 * block in buildStoreBrandPanel) adds/drops the 'user' entry mid-session, and
 * the row's cycle values must follow without a reboot.
 */
export function registerCoverVariantSettings(): void {
  for (const medium of ['vhs', 'dvd'] as const) {
    const variants = COVER_VARIANTS[medium];
    if (variants.length < 2) continue;
    registerSetting({
      key: `bb_cover_${medium}`,
      subpage: 'Movie Cases',
      label: `${medium.toUpperCase()} Rental Cover`,
      kind: 'cycle',
      group: 'Store Look',
      values: variants.map((v) => ({ id: v.id, label: v.label })),
      default: DEFAULT_COVER_SELECTION[medium],
      // Same caching rationale as Rental Case Art below: the panel art lives
      // on shared + per-title materials a no-reload rebuild preserves.
      applyMode: 'reload',
      hint:
        medium === 'vhs'
          ? 'Which 1988 wrap the VHS rental clamshell wears. “Ticket back” prints are all-ticket wraps with no synopsis window or spine fields, so they carry no movie metadata.'
          : 'Which wrap the DVD-era rental case wears.',
    });
  }
}

/**
 * One line describing the brand pack's actual state — what the brand pack
 * row reports and what the Store Brand page's status row is built from.
 * "Asked for a pack and did not get one" is the case worth naming: a misspelt
 * directory renders exactly like no pack at all.
 */
function brandPackDiagnostic(): string {
  const id = activeBrandPackId();
  if (!id) {
    return brandPackSource() === 'drop'
      ? `Blank — and a logo is dropped in user-assets/brand/, which is dressing the store. ${brandDropDiagnostic()}`
      : 'Directory under user-assets/brands/ to dress the store from. Blank = the drop folder user-assets/brand/, else the built-in brand.';
  }
  const status = brandPackStatus();
  if (status === 'loaded') {
    const pack = getBrandPack();
    const parts = Object.keys(pack ?? {}).filter((k) => k !== 'version' && k !== 'id');
    return `${id}: loaded${parts.length ? ` — ${parts.join(', ')}` : ''}.`;
  }
  if (status === 'failed') return `${id}: FAILED to load — see the console. Using the built-in brand.`;
  return `${id}: not installed (no brands/${id}/brand.json). Using the built-in brand.`;
}

/**
 * The rental-mode row's hint, resolved fresh every render so it quotes the rule
 * that is actually in force AS YOU READ IT: the weeknight/weekend carry limit,
 * and the wall-clock instant tonight's checkout would lock the store until.
 *
 * This row commits you to hours without your own library — a weekend checkout
 * shuts the store until Monday 8 AM — so the hint leads with that, names the
 * escape (switching the row off clears the lockout), and never makes anyone
 * infer it from the word "lockout" alone.
 */
function rentalModeHint(): string {
  const now = new Date();
  const cap = rentalCapacityAt(now);
  // Written to fit the footer bar's 62-char clip WHOLE — a warning that gets
  // truncated mid-sentence is no warning. The full version (what still plays
  // during the lockout, how to reopen) is logged when the row is switched on.
  if (getSetting<boolean>('bb_rental_dev')) {
    return `Checkout locks the store for 5 min (dev timer). Limit ${cap}.`;
  }
  const unlock = formatUnlockLabel(makeRentalRecord([], now, false));
  return `Checkout locks the store until ${unlock}. Limit ${cap} tapes.`;
}

/**
 * One line describing the SIMPLE DROP — user-assets/brand/. This is the tier
 * with no setting to look at, so the diagnostic is the only way to answer "did
 * it see my file, and what did it make of it?": which file, where the name came
 * from, whether the silhouette came through, what colours it sampled.
 *
 * Ordered LEAST-ESSENTIAL-LAST: the footer bar clips its real (viewport- and
 * pagination-dependent) tail with an ellipsis rather than a fixed character
 * count (see main.ts's updateSettingsCrtChrome), so whatever comes last here
 * is what a narrow viewport loses first. Any notes lead — they're the honest
 * "something's off" the row exists to surface (#136) — then the file and its
 * silhouette outcome, then where the name came from, then colours, which are
 * visible on the rendered emblem regardless.
 */
function brandDropDiagnostic(): string {
  const drop = brandDropReport();
  if (!drop) {
    if (activeBrandPackId()) return 'Not consulted — a named Brand Pack wins over the drop folder.';
    const stray = misplacedBrandArt();
    if (stray) return `${stray} is in brands/ (packs only) — simple drops go in user-assets/brand/.`;
    return 'Create user-assets/brand/, drop logo.png or logo.svg, reload.';
  }
  if (activeBrandPackId()) {
    return `${drop.file} found, but a named Brand Pack wins over it.`;
  }
  const emblemDoc = loadEmblemDoc();
  if (emblemDoc && emblemDocActive(emblemDoc)) {
    return `${drop.file} found, but Emblem Studio composition is active — clear it in Emblem Studio to use this drop.`;
  }
  const rawLogo = typeof localStorage !== 'undefined' ? localStorage.getItem('bb_logo') : null;
  if (rawLogo) {
    return `${drop.file} found, but custom brand edits are active — select Theme Default preset to reset to this drop.`;
  }
  const shape = drop.silhouette === 'outline' ? 'outline traced'
    : drop.silhouette === 'alpha-contour' ? 'alpha traced'
    : 'no silhouette — plain board';
  const inks = [drop.bodyColor && `body ${drop.bodyColor}`, drop.textColor && `letters ${drop.textColor}`]
    .filter(Boolean).join(', ');
  const bits = [
    ...drop.notes,
    `${drop.file}: ${shape}${drop.artLayers ? `, ${drop.artLayers} layer${drop.artLayers === 1 ? '' : 's'}` : ''}`,
    drop.nameFrom === 'default' ? 'default name' : `name from ${drop.nameFrom}`,
    inks || 'no colours sampled',
  ];
  return bits.join(' · ');
}

/**
 * The Featured Studios row's hint: as many names off topStudiosInLibrary's
 * ranking (the row's candidate menu — see promo-campaigns.ts) as the footer
 * bar's 62-char clip has room for. Reads window.storeScene directly:
 * main.ts's only external handle on the live catalog, and this is a
 * batched-rebuild row (applyMode 'rebuild-scene'), not a 'live' one with its
 * own scene reference to read instead.
 */
function studioPicksHint(): string {
  const libs = (window as unknown as { storeScene?: { libraries?: JellyfinLibrary[] } }).storeScene?.libraries;
  if (!libs?.length) return 'Comma-separated studio names. Blank = a curated fallback list.';
  const names = topStudiosInLibrary(libs, 20).map((t) => t.name);
  if (!names.length) return 'No studio data in your library yet. Blank = a curated fallback list.';
  const prefix = 'Top studios: ';
  const room = 62 - prefix.length;
  const list = names.join(', ');
  return prefix + (list.length > room ? `${list.slice(0, Math.max(0, room - 1))}…` : list);
}

export function registerCoreSettings(): void {
  if (coreRegistered) return;
  coreRegistered = true;

  // Store Look ---------------------------------------------------------------
  // While the Media Release Date pin's MATCH STORE ERA is on (#42), this row
  // is being DRIVEN: the scene-build funnel re-derives bb_theme from the pin
  // every rebuild. Auto-brightness rules apply — the row wears "(AUTO)" and
  // says who's driving BEFORE you touch it, and touching it takes control
  // back (onChange detaches the follow) instead of losing a silent fight
  // with the funnel one rebuild later.
  const eraFollowOn = (): boolean => !!loadMediaReleasePin()?.matchEra;
  // ONE store choice (owner ruling 2026-08-23): the mom-and-pop FORMAT is an
  // entry in this cycle, mutually exclusive with the era themes, instead of a
  // separate row tucked away on the Building & Storefront sub-page — a format
  // brings its own building, floor plan and finishes, so an era theme and the
  // little shop were never really independent knobs. bb_store_format stays the
  // load-bearing key (store-layout.ts derives its geometry from it at module
  // evaluation — see store-format.ts's header); this row DRIVES it via
  // onChange, and a small reconciliation at the bottom of registerCoreSettings
  // keeps the two keys in lockstep for stores that set either one by hand
  // (harness --set, old installs).
  registerSetting({
    key: 'bb_theme',
    label: 'Store Theme',
    kind: 'cycle',
    group: 'Store Look',
    values: [
      ...Object.values(THEMES).map((t) => ({ id: t.id, label: t.name })),
      { id: 'mom-and-pop', label: STORE_FORMATS['mom-and-pop'].name },
    ],
    default: 'bb-1990',
    applyMode: 'rebuild-scene',
    // Footer bar clips hints at 62 chars — the follow-mode line is written
    // to fit whole, so the "detaches" half is never truncated away.
    hint: () => eraFollowOn()
      ? 'Following the Media Release Date pin. A change detaches it.'
      : 'Era styling for the store; Mom & pop is its own building.',
    valueLabel: (label) => (eraFollowOn() ? `${label} (AUTO)` : label),
    onChange: (value) => {
      // Keep the store FORMAT in lockstep with the pick: Mom & pop IS the
      // mom-and-pop format, every era entry is the corporate box. (getActiveTheme
      // resolves the 'mom-and-pop' id to the default era's finishes, and the
      // format's own overrides — wood, shag, its building — do the rest.)
      if (typeof localStorage !== 'undefined') {
        if (value === 'mom-and-pop') localStorage.setItem(STORE_FORMAT_KEY, 'mom-and-pop');
        else localStorage.removeItem(STORE_FORMAT_KEY);
      }
      const pin = loadMediaReleasePin();
      if (!pin?.matchEra) return;
      saveMediaReleasePin({ ...pin, matchEra: false });
      return 'Store era detached from the Media Release Date pin — era follow is off.';
    },
  });

  registerSetting({
    key: 'bb_above_r_room', label: 'NC-17 / X back room', kind: 'toggle',
    group: 'Store Look', default: false, applyMode: 'rebuild-scene',
    visibleWhen: () => localStorage.getItem(STORE_FORMAT_KEY) === 'mom-and-pop'
      || localStorage.getItem('bb_theme') === 'mom-and-pop',
    hint: 'Separate explicitly rated NC-17 or X movies. Empty rooms stay hidden.',
  });

  registerSetting(CLERK_IDENTITY_SETTING);

  // Store Brand -------------------------------------------------------------
  // Brand pack selection lives with the logo editor and its preview.
  registerSetting({
    key: 'bb_brand_pack',
    label: 'Brand Pack',
    kind: 'text',
    group: 'Store Brand',
    default: '',
    // The manifest, its fonts and its emblem art are read ONCE before the
    // store builds (src/brand-pack.ts) — a rebuild would repaint textures
    // around a pack that was never loaded.
    applyMode: 'reload',
    // Live getter, not a fixed string: this row's hint IS the brand
    // diagnostic (the drawer's footer bar prints the selected row's hint), and
    // a pack that failed to load is otherwise indistinguishable from no pack.
    get hint() { return brandPackDiagnostic(); },
  });

  // Studio-spotlight floor stands used to pick from a fixed curated list
  // (PROMO_STUDIOS in promo-campaigns.ts) — meaningless to a library with
  // none of those houses in it, and prone to two stands landing on the same
  // studio when few curated entries were viable (issue #26, "duplicate
  // facings"). This row lets the user pick from their OWN library's most-
  // represented studios instead (topStudiosInLibrary); blank keeps the old
  // curated-list behavior, which is still the right default for a library
  // with no saved preference.
  registerSetting({
    key: 'bb_browse_camera', label: 'Shelf Camera', kind: 'cycle', group: 'Store Look',
    values: [{ id: 'steady', label: 'Steady' }, { id: 'floaty', label: 'Walking Glide' }],
    default: 'steady', applyMode: 'rebuild-scene',
    hint: 'Gently angle along the aisle in your direction of travel. Shelf height stays the same.',
  });

  const desktopBrowsing = () => !mobileStoreActive() && localStorage.getItem('bb_render_mode') !== 'flat';
  registerSetting({
    key: 'bb_bottom_controls', label: 'Bottom Controls', kind: 'toggle', group: 'Browsing & Rentals',
    default: false, applyMode: 'live', visibleWhen: desktopBrowsing,
    hint: 'Show clickable keyboard shortcuts along the bottom.',
  });
  registerSetting({
    key: 'bb_browse_title', label: 'Movie Title', kind: 'toggle', group: 'Browsing & Rentals',
    default: false, applyMode: 'live', visibleWhen: desktopBrowsing,
    hint: 'Show the selected title and year beside the aisle name.',
  });

  registerSetting({
    key: 'bb_new_releases',
    label: 'New Releases',
    kind: 'cycle',
    group: 'Catalog',
    values: [
      { id: 'added', label: 'Date added' },
      { id: 'release', label: 'Release date' },
    ],
    default: 'added',
    applyMode: 'rebuild-scene',
    hint: () => loadMediaReleasePin()
      ? 'The catalog date takes precedence until you clear it.'
      : 'Stock the newest films or the latest additions to your library.',
  });

  registerSetting({
    key: 'bb_studio_picks',
    label: 'Featured Studios',
    kind: 'text',
    group: 'Store Look',
    default: '',
    applyMode: 'rebuild-scene',
    hint: studioPicksHint,
  });

  registerSetting({
    key: 'bb_medium',
    label: 'Media Format',
    kind: 'cycle',
    group: 'Store Look',
    subpage: 'Movie Cases',
    values: [
      { id: 'dvd', label: 'DVD' },
      { id: 'vhs', label: 'VHS' },
    ],
    default: 'dvd',
    applyMode: 'rebuild-scene',
    hint: 'Case shape used for every title on the shelves.',
  });

  registerSetting({
    key: 'bb_case_art',
    label: 'Rental Case Art',
    kind: 'cycle',
    group: 'Store Look',
    subpage: 'Movie Cases',
    values: [
      { id: 'auto', label: 'Auto' },
      { id: 'vhs', label: 'VHS Box' },
      { id: 'dvd', label: 'DVD Box' },
    ],
    default: 'cubemap',
    // 'reload' (not rebuild-scene): the rental front/back/spine art is
    // cached on shared + per-title materials that a no-reload scene rebuild
    // deliberately preserves (see clearVideoCaseCache's 'rebuild' mode in
    // video-case.ts), so only a full reinit picks up a forced art change.
    applyMode: 'reload',
    hint: 'Force the VHS/DVD rental box design. Auto follows format.',
  });

  // Swappable rental-cover scans (COVER_VARIANTS in video-case.ts), one
  // setting per design family so a forced Rental Case Art keeps its own pick.
  // A row only appears once its medium has more than one scan to choose from
  // (DVD ships with one today — drop a second scan into COVER_VARIANTS.dvd
  // and its row lights up here with no further wiring).
  registerCoverVariantSettings();

  // Keep the legacy format key registered; Store Theme is its only UI.
  registerStoreFormatSetting();
  // Reconcile bb_theme and bb_store_format at boot (see the Store Theme row's
  // header comment): either key can be set alone by hand (harness --set, an
  // install predating the merged row, legacy format preferences) — whenever
  // ONE of them says mom-and-pop, both do. Runs after the row registrations so
  // the drawer renders the reconciled truth on first open. The page already
  // BUILT from the pre-reconcile bb_store_format, which is unchanged for every
  // path except a hand-edited bb_theme — that one becomes right on next load.
  if (typeof localStorage !== 'undefined') {
    const fmt = localStorage.getItem(STORE_FORMAT_KEY);
    const theme = localStorage.getItem('bb_theme');
    if (fmt === 'mom-and-pop' && theme !== 'mom-and-pop') {
      localStorage.setItem('bb_theme', 'mom-and-pop');
    } else if (theme === 'mom-and-pop' && fmt !== 'mom-and-pop') {
      localStorage.setItem(STORE_FORMAT_KEY, 'mom-and-pop');
    }
  }

  registerSetting({
    key: 'bb_library_organization',
    label: 'Library Organization',
    kind: 'cycle',
    group: 'Store Look',
    values: [
      { id: 'genre', label: 'Genre' },
      { id: 'alphabetical', label: 'Alphabetical' },
    ],
    default: 'genre',
    applyMode: 'rebuild-scene',
    hint: 'Alphabetical files each library by title, ignoring A, An and The; numbered titles use natural order.',
  });

  registerSetting({
    key: 'bb_arrangement',
    label: 'Shelf Arrangement',
    kind: 'cycle',
    group: 'Store Look',
    values: [
      { id: 'herringbone', label: 'Herringbone' },
      { id: 'straight', label: 'Straight' },
      { id: 'diagonal', label: 'Diagonal' },
    ],
    default: 'herringbone',
    applyMode: 'rebuild-scene',
    hint: 'How the aisles are oriented on the floor.',
  });

  // bb_outside once offered a 'streetview' mode (removed 2026-08 with its
  // photo pano); resolve a stale saved value so the cycle row lands on a
  // real option instead of an off-menu id.
  if (typeof localStorage !== 'undefined' && localStorage.getItem('bb_outside') === 'streetview') {
    localStorage.setItem('bb_outside', 'day');
  }
  registerSetting({
    key: 'bb_outside',
    label: 'Time of Day',
    kind: 'cycle',
    group: 'Store Look',
    values: [
      { id: 'morning', label: 'Morning' },
      { id: 'day', label: 'Afternoon' },
      { id: 'sunset', label: 'Sunset' },
      { id: 'night', label: 'Nighttime' },
    ],
    default: 'day',
    applyMode: 'live',
    apply: (value, scene) => scene.setOutsideMode(value as 'morning' | 'day' | 'night' | 'sunset'),
    hint: 'Store lighting and automatic customer traffic: quiet mornings, busiest at sunset.',
  });

  registerSetting({
    key: 'bb_ceiling_structure', label: 'Ceiling Structure', kind: 'cycle', group: 'Store Look',
    values: [{id:'tile',label:'Acoustic tile'}, {id:'exposed',label:'Exposed joists & pendants'}],
    default: 'tile', applyMode: 'rebuild-scene', subpage: 'Building & Storefront',
    hint: 'Industrial pendants in corporate stores at standard or high ceiling height.',
  });

  registerSetting({
    key: 'bb_ceiling',
    label: 'Ceiling Height',
    kind: 'cycle',
    group: 'Store Look',
    values: [
      { id: 'standard', label: 'Standard' },
      { id: 'high', label: 'High' },
    ],
    default: 'standard',
    applyMode: 'rebuild-scene',
    hint: 'Standard drop ceiling or a raised high-ceiling shell.',
    subpage: 'Building & Storefront',
  });

  registerSetting({
    key: 'bb_walldecor',
    label: 'Wall Displays',
    kind: 'toggle',
    group: 'Store Look',
    default: false,
    applyMode: 'rebuild-scene',
    hint: 'Featured-actor portraits + film-strip ribbon, right wall. High ceiling only.',
    subpage: 'Building & Storefront',
  });

  registerSetting({
    key: 'bb_wall_color',
    label: 'Wall Paint',
    kind: 'cycle',
    group: 'Store Look',
    values: [
      { id: 'auto', label: 'Theme Default' },
      ...Object.entries(WALL_PAINT_OPTIONS).map(([id, v]) => ({ id, label: v.label })),
    ],
    default: 'auto',
    applyMode: 'rebuild-scene',
    hint: 'Wall paint tint. Theme Default follows the era.',
    subpage: 'Building & Storefront',
  });

  registerSetting({
    key: 'bb_carpet_color',
    label: 'Carpet Colour',
    kind: 'cycle',
    group: 'Store Look',
    values: [
      { id: 'auto', label: 'Theme Default' },
      { id: 'primary', label: 'Brand Primary' },
      { id: 'secondary', label: 'Brand Secondary' },
    ],
    default: 'auto',
    applyMode: 'rebuild-scene',
    hint: 'Floor dye. Theme Default follows the era; Brand Primary is the Store Brand background colour, Brand Secondary its outline colour.',
    subpage: 'Building & Storefront',
  });

  registerSetting({
    key: 'bb_marquee_bulbs',
    label: 'Marquee Bulbs',
    kind: 'toggle',
    group: 'Store Look',
    default: true,
    applyMode: 'rebuild-scene',
    hint: 'Bulb rows on cornice + window posters. Off at Low quality.',
    subpage: 'Building & Storefront',
  });

  registerSetting({
    key: 'bb_marquee_anim',
    label: 'Marquee Animation',
    kind: 'cycle',
    group: 'Store Look',
    subpage: 'Building & Storefront',
    values: [
      { id: 'off', label: 'Unlit' },
      { id: 'steady', label: 'Steady' },
      { id: 'chase', label: 'Chase' },
    ],
    default: 'steady',
    applyMode: 'live',
    apply: (value, scene) => scene.setMarqueeAnimMode(value as 'off' | 'steady' | 'chase'),
    hint: 'Chase never wakes the idle renderer by itself.',
  });

  registerSetting({
    key: 'bb_storefront',
    label: 'Storefront',
    kind: 'cycle',
    group: 'Store Look',
    values: [
      { id: 'standard', label: 'Standard' },
      { id: 'rounded-counter', label: 'Rounded Counter' },
      { id: 'usquare-counter', label: 'Half-Square Counter' },
      // The tape-return station rides with the counter (GH #403): the first
      // three carry the "Return tapes here" chute, this one the single slot.
      { id: 'single-slot-return', label: 'Single Slot Return' },
    ],
    default: 'standard',
    applyMode: 'rebuild-scene',
    hint: 'Doors, storefront window framing, counter style and its tape return: Return tapes here, or Single slot.',
    subpage: 'Building & Storefront',
  });

  registerSetting({
    key: 'bb_facade',
    label: 'Building facade',
    kind: 'cycle',
    group: 'Store Look',
    subpage: 'Building & Storefront',
    values: [
      { id: 'gabled-brick', label: 'Gabled Brick' },
      { id: 'flat-parapet', label: 'Flat Parapet' },
      { id: 'arcaded-brick', label: 'Arcaded Brick' },
      { id: 'cone-canopy', label: 'Slate Cone Canopy' },
    ],
    default: 'gabled-brick',
    applyMode: 'rebuild-scene',
    hint: 'The large store’s exterior architecture, independent of its era and brand.',
  });

  registerSetting({
    key: 'bb_cone_canopy_finish',
    label: 'Cone canopy finish',
    kind: 'cycle',
    group: 'Store Look',
    subpage: 'Building & Storefront',
    values: [
      { id: 'brand-accent', label: 'Brand Accent' },
      { id: 'full-slate', label: 'Full Slate' },
    ],
    default: 'brand-accent',
    applyMode: 'rebuild-scene',
    hint: 'Center canopy and pillars finish for the Slate Cone Canopy facade: brand accent or full slate.',
  });

  registerSetting({
    key: 'bb_window_awnings',
    label: 'Window awnings',
    kind: 'toggle',
    group: 'Store Look',
    subpage: 'Building & Storefront',
    default: true,
    applyMode: 'rebuild-scene',
    hint: 'Rounded, illuminated canopies over the large store’s front windows.',
  });


  // The tip jar on the counter (src/fixtures/tip-jar.ts). ON by default and
  // deliberately easy to find here: the same build runs on a family TV, and
  // whether that living room carries a donation ask is the owner's call, not
  // ours. Off = the fixture builds nothing at all, so the counter is
  // byte-identical to a build that never had one.
  registerSetting({
    key: 'bb_tip_jar',
    label: 'Tip jar on the counter',
    kind: 'toggle',
    group: 'Store Look',
    default: true,
    applyMode: 'rebuild-scene',
    hint: 'A card and a cup by the register, linking the project’s Ko-fi.',
  });

  // #273: the attract-mode tour — a slow on-rails camera dolly over the store
  // after a few idle seconds, broken by any input (attract-mode.ts). ON for
  // the hosted demo, where the landing page is a showreel; OFF on a real
  // HTPC, where an idle screen means someone stepped away. `?attract=1|0`
  // overrides it for one page load (the release-clip source).
  registerSetting({
    key: 'bb_attract_mode',
    label: 'Attract-mode tour when idle',
    kind: 'toggle',
    group: 'Store Look',
    default: isDemoMode,
    applyMode: 'live',
    hint: 'A slow camera dolly through the store after a few idle seconds. Any key brings you back.',
  });

  // T22: carried tapes + front-counter checkout. Default OFF until T23 ships
  // rental mode — when off, the instant play-from-the-shelf flow is untouched.
  registerSetting({
    key: 'bb_quick_playback',
    label: 'Quick playback',
    kind: 'toggle',
    group: 'Store Look',
    subpage: 'Browsing & Rentals',
    default: false,
    applyMode: 'live',
    hint: 'Skip checkout and tape return animations. Return to your place on the shelf.',
  });
  registerSetting({
    key: 'bb_carry_mode',
    label: 'Carry & checkout',
    kind: 'toggle',
    group: 'Store Look',
    subpage: 'Browsing & Rentals',
    default: false,
    applyMode: 'live',
    apply: (value, scene) => scene.setCarryMode(!!value),
    hint: 'Carry a tape (OK), check out at the counter to play it.',
  });

  // T23: rental mode ("hardcore mode") — limited tapes per night and a real
  // lockout in the back room after checkout. Forces carry & checkout ON.
  registerSetting({
    key: 'bb_rental_mode',
    label: 'Rental mode (real lockout)',
    kind: 'toggle',
    group: 'Store Look',
    subpage: 'Browsing & Rentals',
    default: false,
    applyMode: 'live',
    apply: (value, scene) => scene.setRentalMode(!!value),
    // The consequence, spelled out with TONIGHT'S actual numbers, before the
    // row is ever pressed. The old hint said "lockout" and left the reader to
    // guess it meant hours of no store — which is exactly what it means, and
    // the one thing anyone would want to know first (owner report 2026-08-12).
    hint: rentalModeHint,
  });

  // Dev timer: ships available but OFF (ticket). Read at checkout time, so a
  // live toggle needs no scene hook.
  registerSetting({
    key: 'bb_rental_dev',
    label: 'Rental dev timer (5 min)',
    kind: 'toggle',
    group: 'Store Look',
    subpage: 'Browsing & Rentals',
    default: false,
    applyMode: 'live',
    hint: '5-minute lockout for testing. Applies to the NEXT checkout.',
    visibleWhen: () => getSetting<boolean>('bb_rental_mode'),
  });

  // Playback -------------------------------------------------------------------
  // Both are read at launchVideoPlayback time (main.ts), so 'live' with no
  // scene hook — they only shape the NEXT playback's initial track selection.
  registerSetting({
    key: 'bb_audio_lang',
    label: 'Preferred Audio Language',
    kind: 'text',
    group: 'Playback',
    default: '',
    applyMode: 'live',
    hint: 'Track picked at start, e.g. "eng". Blank = file default.',
  });

  registerSetting({
    key: 'bb_local_mpv',
    label: 'Play Files Off Disk (mpv)',
    kind: 'toggle',
    group: 'Playback',
    default: true,
    applyMode: 'live',
    hint: 'Play local files in mpv: real HDR + original surround.',
  });

  registerSetting({
    key: 'bb_subtitles_default',
    label: 'Closed Captions On By Default',
    kind: 'toggle',
    group: 'Playback',
    default: false,
    applyMode: 'live',
    hint: 'Start every movie with subtitles showing.',
  });

  // Overhead TVs (issue #307) ---------------------------------------------------
  // Live CRT stream status & diagnostics, plus fallback configuration.
  registerSetting({
    key: 'bb_tv_status',
    label: 'Stream Status',
    kind: 'readout',
    group: 'Playback',
    subpage: 'Overhead TVs',
    default: '',
    applyMode: 'live',
    valueLabel: () => formatAmbientTvStatus(),
    hint: () => {
      const status = getAmbientTvStatus();
      if (status.source === 'stream') {
        return status.title
          ? `Active stream: "${status.title}" from media server library.`
          : 'Active stream from media server library.';
      }
      if (status.source === 'loop') {
        return status.lastFailureReason
          ? `Fallback active: server stream failed (${status.lastFailureReason}).`
          : 'Playing bundled promo loop (Big Buck Bunny).';
      }
      return status.lastFailureReason
        ? `Overhead TVs off: ${status.lastFailureReason}.`
        : 'Overhead TVs are off.';
    },
  });

  registerSetting({
    key: 'bb_tv_fallback',
    label: 'Fallback Mode',
    kind: 'cycle',
    group: 'Playback',
    subpage: 'Overhead TVs',
    values: [
      { id: 'loop', label: 'Demo Loop (Big Buck Bunny)' },
      { id: 'dark', label: 'Dark Tubes (Turn Off)' },
      { id: 'testcard', label: 'Test Card (SMPTE)' },
    ],
    default: 'loop',
    applyMode: 'rebuild-scene',
    hint: 'When server stream fails: play demo, keep tubes dark, or show test card.',
  });

  registerSetting({
    key: 'bb_tv_layout', label: 'Ceiling Mount', kind: 'cycle',
    group: 'Playback', subpage: 'Overhead TVs',
    values: [{id: 'era', label: 'Era Default'}, {id: 'paired', label: 'Separate Sets'},
      {id: 'triple', label: 'Shared Three-Screen Frame'}],
    default: 'era', applyMode: 'rebuild-scene',
    hint: 'Choose separate ceiling sets or one shared frame. The 2000 wall bank stays wall-mounted.',
  });

  // Tone mapping (research-driven, see three-scene initThree): AgX is the
  // filmic default; Khronos PBR Neutral reproduces authored colors exactly
  // below its highlight knee — box art and brand colors read truer, at the
  // cost of the filmic highlight rolloff.
  registerSetting({
    key: 'bb_tonemap',
    label: 'Color Response',
    kind: 'cycle',
    group: 'Store Look',
    subpage: 'Color & Lighting',
    values: [
      { id: 'neutral', label: 'True Color (PBR Neutral)' },
      { id: 'agx', label: 'Filmic (AgX)' },
    ],
    default: 'neutral',
    applyMode: 'rebuild-scene',
    hint: 'True Color keeps art as printed; Filmic softens highlights.',
  });

  // Color warmth (store-grade.ts): a display-space white-balance lean toward
  // tungsten in the final photo-grade pass. Value ids are the NUMERIC warmth
  // (also the bb_grade_warmth sweep knob — `--set bb_grade_warmth=0.42` in the
  // harness still works and simply shows its raw number here). Default is a
  // modest warm lean: real rental floors ran warm-white fluorescents and the
  // era's cameras rendered them warmer still.
  registerSetting({
    key: 'bb_grade_warmth',
    label: 'Color Warmth',
    kind: 'cycle',
    group: 'Store Look',
    subpage: 'Color & Lighting',
    values: [
      { id: '0', label: 'Neutral' },
      { id: '0.18', label: 'Subtle' },
      { id: '0.35', label: 'Warm' },
      { id: '0.7', label: 'Cozy' },
    ],
    default: '0.35',
    applyMode: 'live',
    apply: (value, scene) => scene.setGradeWarmth(parseFloat(String(value))),
    hint: 'Warm leans tungsten, like 90s film. Neutral is pure white.',
  });

  // Optional nostalgia film LUT (store-grade.ts): a procedural 33³ 3D-LUT in
  // the same always-compiled grade pass — toggling is a uniform write, cost is
  // one trilinear texture fetch per pixel (measured ~free; branch-skipped
  // when off).
  registerSetting({
    key: 'bb_grade_lut',
    label: 'Film Look (LUT)',
    kind: 'toggle',
    group: 'Store Look',
    subpage: 'Color & Lighting',
    default: false,
    applyMode: 'live',
    apply: (value, scene) => scene.setGradeLut(!!value),
    hint: 'Film-look grade: floated blacks, amber midtones. Free.',
  });

  // Performance --------------------------------------------------------------
  registerSetting({
    key: REEL_MODE_KEY, label: 'Reel Recording Mode', kind: 'toggle',
    group: 'Performance', default: false, applyMode: 'rebuild-scene',
    hint: 'High detail, 4K pixel budget and reflections. L1/F9 records; R1/F flies. Silent, clean video; full-screen playback off. Close settings to apply.',
  });

  registerSetting({
    key: 'bb_render_mode',
    label: 'Render Mode',
    kind: 'cycle',
    group: 'Performance',
    values: [
      { id: '3d', label: '3D Store' },
      { id: 'flat', label: '2.5D Shelf' }
    ],
    default: '3d',
    // In-process swap (no page reload / Jellyfin re-fetch): on drawer close this
    // flows through rebuildStoreScene(), which tears down the outgoing mode and
    // rebuilds the incoming one from the loaded catalog — same path the diegetic
    // manager-terminal / flat-menu switches use (switchRenderMode in main.ts).
    applyMode: 'rebuild-scene',
    hint: 'Full 3D store, or a flat shelf UI for low-power clients.',
    // Also switchable diegetically (power menu, counter CRT, flat menu); this
    // row exists so the mode is FINDABLE where users look for it (UX pass
    // 2026-08: performance controls must live on the couch tree).
  });

  registerSetting({
    key: 'bb_quality',
    label: 'Render Quality',
    kind: 'cycle',
    group: 'Performance',
    values: [
      { id: 'high', label: 'High' },
      { id: 'medium', label: 'Medium' },
      { id: 'low', label: 'Low' },
    ],
    default: 'high',
    applyMode: 'rebuild-scene',
    hint: 'Reflections and post-processing detail. Auto-picked per GPU.',
  });

  registerSetting({
    key: 'bb_reflections',
    label: 'Mirror Reflections',
    kind: 'cycle',
    group: 'Performance',
    values: [
      { id: 'auto', label: 'Auto' },
      { id: 'cubemap', label: 'Cubemap (fast)' },
      { id: 'smooth', label: 'Planar (frequent)' },
    ],
    default: 'auto',
    applyMode: 'rebuild-scene',
    hint: 'Cubemap: sharp, wide views across the room with approximate perspective; moving objects are not live. Planar: more frequent accurate updates on High quality, at extra rendering cost.',
  });

  registerSetting({
    key: 'bb_ao',
    label: 'Ambient Occlusion Engine',
    kind: 'cycle',
    group: 'Performance',
    values: [
      { id: 'n8ao', label: 'N8AO (half-res)' },
      { id: 'gtao', label: 'GTAO (legacy)' },
    ],
    default: 'n8ao',
    applyMode: 'rebuild-scene',
    hint: 'N8AO: cheaper half-res AO. GTAO is the older fallback.',
  });

  registerSetting({
    key: 'bb_fps_cap',
    label: 'FPS Cap',
    kind: 'cycle',
    group: 'Performance',
    values: [
      { id: 'auto', label: 'Auto' },
      { id: '0', label: 'Uncapped' },
      { id: '30', label: '30' },
    ],
    default: 'auto',
    // fpsCapOverride is read once in initThree() (three-scene.ts), like the
    // other bb_* boot flags this group cycles — needs the same scene rebuild
    // every other Performance row here takes.
    applyMode: 'rebuild-scene',
    hint: 'ACTIVE render rate. Auto: uncapped on GPUs that earned the supersample grant (and any explicit quality override), else paced to ~60fps at an even display-refresh divisor.',
  });

  // On-screen frame-rate readout. Live toggle: the meter is a pure DOM overlay
  // that passively observes composited frames through the always-on hitch
  // tracer (see src/fps-meter.ts), so switching it on/off neither rebuilds the
  // scene nor wakes the render-on-demand loop.
  registerSetting({
    key: FPS_METER_KEY,
    label: 'FPS Counter',
    kind: 'toggle',
    group: 'Performance',
    default: false,
    applyMode: 'live',
    apply: (value) => enableFpsMeter(!!value),
    hint: 'Corner readout: FPS, frame time, 1% low. IDLE when parked.',
  });

  // (Removed) 'bb_security_cam' — the security-camera angle is now the ONLY
  // library-select view; the legacy first-person section navigation is gone.

  // Candy delivery (T19) -------------------------------------------------------
  // Lives under Playback (it's a checkout-time behavior; a one-row "Delivery"
  // group wasn't worth a couch focus stop — review §4.3). Off by default and
  // otherwise zero-cost: when off, checkout is byte-for-byte identical to
  // before this ticket (see main.ts's maybeRunCandyCheckout()).
  // The ZIP used to build the deep link is a separate raw localStorage field
  // ('candy_delivery_zip', edited inline on the checkout screen itself) rather
  // than a registry entry -- there's no generic free-text row in this drawer
  // yet (only credentials get that treatment), and a delivery ZIP isn't a
  // credential, so it isn't worth building one just for this.
  registerSetting({
    key: 'candy_delivery_enabled',
    label: 'Candy Delivery',
    kind: 'toggle',
    group: 'Playback',
    default: false,
    applyMode: 'live',
    hint: 'Adds a "Snacks?" checkout step. Order opens in DoorDash.',
  });

  // Connection -----------------------------------------------------------------
  // Editable from the drawer's Connection group (text/secret rows, rendered as
  // real <input>s — see makeTextRow in main.ts) as well as the boot login
  // overlay; both write the same localStorage keys, so an edit in either place
  // is picked up by the other. jellyfin_password is registered so the row
  // exists, but is never persisted (see commitTextSetting's special case).
  // The keys stay jellyfin_* for both backends (renaming them would strand
  // existing installs' saved sessions) — 'jellyfin_url' holds a Plex server's
  // address just as well as a Jellyfin one. Username/password re-auth here is
  // Jellyfin-specific (Plex has no password to type), so those two rows only
  // show on a Jellyfin install; a Plex reconnect goes through the login/setup
  // PIN flow instead.
  const cred = (key: string, label: string, kind: SettingKind, opts?: Partial<SettingDef>): void =>
    registerSetting({ key, label, kind, group: 'Connection', default: '', applyMode: 'reload', ...opts });
  const jellyfinAuthVisible = (): boolean => activeProviderKind() !== 'plex';
  cred('jellyfin_url', 'Media Server URL', 'text');
  cred('jellyfin_username', 'Server Username', 'text', { visibleWhen: jellyfinAuthVisible });
  cred('jellyfin_password', 'Server Password', 'secret', {
    hint: 'Blank keeps session. A password re-authenticates.',
    visibleWhen: jellyfinAuthVisible,
  });

  // Connection rows this instance's OPERATOR supplies for everyone (#129).
  // The API-key row goes away entirely: there is no key for this visitor to
  // type — it lives on the server — and pasting one would only swap a working
  // connection for a personal one. The URL row stays, because entering an
  // address of your own is exactly how you opt out onto your own server, and
  // its hint (re-resolved on every render, so it tracks the live state) says
  // what is in force. Both gates read the URL rather than the resolved config,
  // which is what makes a visitor's own address take the rows back.
  const operatorManaged = (id: OperatorServiceId, urlKey: string) => (): boolean =>
    !!operatorDefault(id) && !getSetting<string>(urlKey);
  const operatorHint = (id: OperatorServiceId, urlKey: string, otherwise: string | (() => string) = '') => (): string => {
    if (!operatorManaged(id, urlKey)()) return typeof otherwise === 'function' ? otherwise() : otherwise;
    return `Provided by this store's server (${operatorDefault(id)!.url}) — its API key stays there `
      + 'and never reaches your browser. Enter an address to use your own instead.';
  };

  const seerrStatusHint = (): string => {
    const status = getSeerrValidationStatus();
    if (status.testing) return 'Verifying Jellyseerr connection…';
    if (status.lastChecked) {
      if (status.ok) return '✓ Connected to Jellyseerr' + (status.email ? ` (${status.email})` : '');
      return `✗ Connection error: ${status.reason || 'Failed to connect'}`;
    }
    const hasUrl = !!getSetting<string>('jellyseerr_url') || !!operatorDefault('jellyseerr');
    if (!hasUrl) return 'Connect Jellyseerr or Overseerr to enable Coming Soon and recommendations.';
    return 'URL for Jellyseerr or Overseerr server.';
  };

  cred('jellyseerr_url', 'Jellyseerr / Overseerr URL', 'text', {
    hint: operatorHint('jellyseerr', 'jellyseerr_url', seerrStatusHint),
  });
  cred('jellyseerr_apikey', 'Jellyseerr / Overseerr API Key', 'secret', {
    hint: seerrStatusHint,
    visibleWhen: () => !operatorManaged('jellyseerr', 'jellyseerr_url')(),
  });

  // Streaming-service sections' primary source (GH #86 follow-up, owner
  // correction 2026-08-21): a direct TMDB key works with no Jellyseerr
  // install at all -- see src/tmdb.ts + streaming-catalog.ts's
  // resolveStreamingSource. Accepts either TMDB credential shape (a v3 key or
  // a v4 read-access token; src/tmdb.ts tells them apart).
  cred('tmdb_apikey', 'TMDB API Key', 'secret', {
    hint: 'A v3 API key or v4 Read Access Token. Powers streaming-service sections directly, no Jellyseerr required.',
  });

  // Permanent release-date bounds on everything Jellyseerr SUGGESTS (discovery
  // shelves, staff-pick seeds, un-ordered collection gaps) — a static window
  // that does NOT move with the clock, unlike the terminal's rolling Media
  // Release Date pin. The two compose: tighter bound wins (#42).
  const seerrOn = (): boolean => !!getSetting<string>('jellyseerr_url') || !!operatorDefault('jellyseerr');
  cred('jellyseerr_suggest_from', 'Suggestions From', 'text', {
    visibleWhen: seerrOn,
    hint: 'YYYY or YYYY-MM-DD. Never suggest titles released earlier.',
  });
  cred('jellyseerr_suggest_until', 'Suggestions Until', 'text', {
    visibleWhen: seerrOn,
    hint: 'YYYY or YYYY-MM-DD. Never suggest titles released later. The Media Release Date pin still applies if tighter.',
  });

  // Streaming-service sections (GH #86): movies on subscriptions the owner
  // actually has, sourced from TMDB watch-provider data — directly
  // (src/tmdb.ts) when tmdb_apikey is set, via Jellyseerr
  // (jellyseerr.ts's fetchStreamingMovies) as a fallback, or the bundled
  // snapshot (streaming-snapshot.ts) with neither configured; see
  // streaming-catalog.ts's resolveStreamingSource for the ladder.
  //
  // bb_streaming_services is the CHOICE itself (owner ruling 2026-08-21):
  // blank means none chosen, which is a fresh LOCAL install's default — no
  // streaming aisles, the opening-day empty store (#41) stands as-is until
  // the setup terminal's STREAMING SERVICES step (store-setup-screens.ts)
  // picks some. The HOSTED DEMO build (isDemoMode) defaults to the full
  // eight instead, so a visitor's very first boot is already stocked — "a
  // user should be able to click into a hosted site and it just works".
  registerSetting({
    key: 'bb_streaming_enabled',
    label: 'Streaming-service sections',
    kind: 'toggle',
    group: 'Connection',
    default: true,
    applyMode: 'rebuild-scene',
    hint: 'Shelve watch-provider titles per streaming service. Movies only. Off = no streaming aisles built.',
  });
  registerSetting({
    key: 'bb_streaming_services',
    label: 'Streaming services',
    kind: 'text',
    group: 'Connection',
    default: isDemoMode ? ALL_DEFAULT_STREAMING_SERVICES_CSV : '',
    applyMode: 'rebuild-scene',
    hint: 'Comma list of CHOSEN streaming services (Netflix, Prime Video, Disney+, Hulu, Max, Apple TV+, Paramount+, Peacock). Movies only. Blank = none. Easier: tick them off at the counter terminal — STREAMING SERVICES.',
    visibleWhen: () => getSetting<boolean>('bb_streaming_enabled'),
  });

  // Remote Play: stream this running store, peer-to-peer, to any browser on
  // the network (see src/remote-play.ts). Live toggle — starts/stops hosting
  // without a rebuild.
  registerSetting({
    key: 'bb_remote_play',
    label: 'Remote Play Stream',
    kind: 'toggle',
    group: 'Connection',
    default: false,
    applyMode: 'live',
    apply: (value) => setRemotePlayEnabled(!!value),
    hint: 'Streams the store to any browser at /remote.html. Connecting queries a public STUN server.',
  });

  // Romm connection fields only make sense once the Video Games section itself
  // is switched on (see bb_games_enabled below).
  const gamesOn = (): boolean => getSetting<boolean>('bb_games_enabled');
  cred('romm_url', 'Romm URL', 'text', {
    visibleWhen: gamesOn,
    hint: operatorHint('romm', 'romm_url'),
  });
  cred('romm_apikey', 'Romm API Key', 'secret', {
    visibleWhen: () => gamesOn() && !operatorManaged('romm', 'romm_url')(),
  });

  // Video Games -----------------------------------------------------------------
  // Off by default: an unconfigured store issues zero Romm requests and shows
  // no game section (see loadGameMovies in main.ts). This master toggle is
  // registered first so it's always the top (and, when off, only) row in the
  // group; every setting below it is gated on gamesOn().
  registerSetting({
    key: 'bb_games_enabled',
    label: 'Enable video game section',
    kind: 'toggle',
    group: 'Video Games',
    default: false,
    applyMode: 'rebuild-scene',
    hint: 'Adds a Video Games shelf stocked from Romm, Steam, an EmulationStation folder (or demo).',
  });

  registerSetting({ key: 'bb_steam_review_tier', label: 'Steam review tier', kind: 'cycle', group: 'Video Games', default: 'all',
    values: STEAM_REVIEW_TIERS, applyMode: 'rebuild-scene', hint: 'An exact Steam rating tier, or Everything. Refresh the Steam library after changing this.',
    visibleWhen: () => typeof window !== 'undefined' && !!(window as any).__TAURI_INTERNALS__ });
  registerSetting({ key: 'bb_steam_shelving', label: 'Steam shelving', kind: 'cycle', group: 'Video Games', default: 'realistic',
    values: [{ id: 'realistic', label: 'Realistic front shelves' }, { id: 'full', label: 'Full library alongside movies' }], applyMode: 'rebuild-scene',
    hint: 'Realistic uses the existing front game department. Full adds aisles for every matching Steam game and keeps your movies.',
    visibleWhen: () => typeof window !== 'undefined' && !!(window as any).__TAURI_INTERNALS__ });

  // The native launch path (romm.ts launchGame -> Tauri's launch_game) has
  // always read this key, but nothing ever registered it — so the only way to
  // set it was to write localStorage by hand, and the feature read as missing
  // to anyone who looked for it. The Rust side splits at unquoted spaces and spawns
  // an argv ARRAY (no shell) with the program checked against a fixed emulator
  // allowlist, so a typo here fails closed rather than running something.
  // Desktop only: a browser build has no __TAURI_INTERNALS__ and falls through
  // to Romm's EmulatorJS player regardless of what is typed.
  registerSetting({
    key: 'romm_launch_cmd',
    label: 'Emulator Command',
    kind: 'text',
    group: 'Video Games',
    default: '',
    applyMode: 'live',
    hint: 'Desktop app only. e.g. "retroarch -L /path/to/core.so {path}" — {path} becomes the rom file. Put "quotes" around a path with spaces. Blank uses Romm\'s in-browser player.',
    visibleWhen: () => getSetting<boolean>('bb_games_enabled'),
  });

  // GAMES ONLY: the games stop being a department and become the store (see
  // games-only.ts). Every Romm platform gets its own aisles, signed with the
  // platform name, and the movies step out entirely — so this also overrides
  // the platform toggles below, which exist to ration a 192-case department
  // budget that no longer applies.
  registerSetting({
    key: 'bb_games_only',
    label: 'Video games only',
    kind: 'toggle',
    group: 'Video Games',
    default: false,
    applyMode: 'rebuild-scene',
    hint: 'The whole store becomes the game store — every game in your connected library, no movies.',
    visibleWhen: gamesOn,
  });

  // Video Games Platforms -----------------------------------------------------
  // All 13 toggles live on one "Platforms" sub-page — a single focus stop on
  // the Video Games page instead of 13 couch-facing rows (review §4.3).
  // Ignored entirely while GAMES ONLY is on (see above), so they hide there —
  // a toggle that visibly does nothing reads as a bug.
  const perPlatformPicking = (): boolean =>
    gamesOn() && !getSetting<boolean>('bb_games_only');
  const registerPlatformSetting = (key: string, label: string, defVal: boolean) => {
    registerSetting({
      key: `bb_platform_${key}`,
      label,
      kind: 'toggle',
      group: 'Video Games',
      subpage: 'Platforms',
      default: defVal,
      applyMode: 'rebuild-scene',
      hint: `Show ${label} section on the Video Games shelf.`,
      visibleWhen: perPlatformPicking,
    });
  };

  registerPlatformSetting('snes', 'Super Nintendo', true);
  registerPlatformSetting('sfam', 'Super Famicom', false);
  registerPlatformSetting('nes', 'Nintendo NES', false);
  registerPlatformSetting('n64', 'Nintendo 64', true);
  registerPlatformSetting('3ds', 'Nintendo 3DS', false);
  registerPlatformSetting('genesis', 'Sega Genesis', true);
  registerPlatformSetting('psx', 'PlayStation', true);
  registerPlatformSetting('ps2', 'PlayStation 2', false);
  registerPlatformSetting('gamecube', 'Nintendo GameCube', false);
  registerPlatformSetting('dreamcast', 'Sega Dreamcast', false);
  registerPlatformSetting('saturn', 'Sega Saturn', false);
  registerPlatformSetting('psp', 'PlayStation Portable', false);
  registerPlatformSetting('dsi', 'Nintendo DSi', false);
  registerPlatformSetting('switch', 'Nintendo Switch', false);
  registerPlatformSetting('wiiu', 'Wii U', false);
  registerPlatformSetting('xbox', 'Xbox', false);
  registerPlatformSetting('gba', 'Game Boy Advance', false);
  registerPlatformSetting('gbc', 'Game Boy Color', false);
  registerPlatformSetting('gb', 'Game Boy', false);
  registerPlatformSetting('arcade', 'Arcade', false);
  registerPlatformSetting('atari', 'Atari', false);

  // The FPS overlay is the one setting with no scene dependency at all — it's a
  // DOM box fed by the always-on hitch tracer. Honour it here, at the single
  // point every shell shares (main(), the screenshot harness / public demo,
  // remote-play instances), so `?fps=1` and a saved bb_fps_meter work even in
  // the shells that never run main.ts's overlay wiring. Idempotent and free
  // when the setting is off.
  initFpsMeter();
}

// ─── Store Brand panel (LogoSpec editor) ─────────────────────────────────────
//
// The "Store Brand" drawer page is not schema rows: it's a custom panel (live
// logo preview, preset strip, color pickers, sliders) built here so the drawer
// generator in main.ts stays generic. Rows still join the drawer's
// single-column remote navigation: main.ts registers each row key via the
// hooks below and delegates Left/Right/Enter back through activateBrandRow().
//
// Persistence: only the DIFF from the active theme's default LogoSpec is
// stored (localStorage 'bb_logo', deep-merged back by getActiveLogoSpec), so a
// saved brand follows theme switches for every field the user didn't touch.
// Changes apply the way the theme control does: onDirty() flags one scene
// rebuild that runs when the drawer closes — nothing reloads per keystroke.
// The preview canvas redraws only from control events, never rAF.

export const BRAND_ROW_PREFIX = '__brand__:';

/**
 * Sub-page row keys. main.ts owns the routing (activateSetting parses this
 * prefix and repaints the drawer), but a custom panel has to be able to emit
 * one — the emblem editor is reached from a row on the Store Brand page.
 */
export const SETTINGS_SUBPAGE_PREFIX = '__subpage__:';

/** The Store Brand sub-page the emblem editor is built on. */
export const EMBLEM_SUBPAGE = 'Emblem Editor';

export interface BrandPanelHooks {
  /** The persisted bb_logo actually changed — flag the drawer-close rebuild. */
  onDirty?: () => void;
  /**
   * A change that only a full page reload picks up (the W3 custom-wrap
   * uploads: box-panel art lives on shared + per-title material caches that a
   * no-reload rebuild deliberately preserves — same rationale as the
   * bb_cover_* rows' applyMode: 'reload').
   */
  onNeedsReload?: () => void;
  /**
   * Rebuild the page it is on. The emblem studio (#111) asks for this when it
   * closes: it opens OVER this page, and the page it hands back has a stale
   * "N layers" readout and a row kit that is no longer the current one.
   */
  onRefreshPage?: () => void;
  /** Add a row to the drawer's flat nav list; returns its selection index. */
  registerRow?: (key: string) => number;
  /** Move the drawer selection to a registered row (pointerenter parity). */
  selectRow?: (index: number) => void;
}

// Row-activation delegates for the CURRENT panel build (the drawer regenerates
// its DOM on every page change, which rebuilds this map).
const brandRowActivate = new Map<string, (dir: number) => void>();

/**
 * main.ts's activateSetting() hands BRAND_ROW_PREFIX keys back through here.
 *
 * Both the Store Brand form and the emblem editor build their rows on
 * SettingsRowKit and share this one prefix, so the routing in main.ts stays a
 * single branch however many custom brand pages there are. The local map is
 * kept for any row a panel registers by hand rather than through the kit.
 */
export function activateBrandRow(key: string, dir: number): void {
  const local = brandRowActivate.get(key);
  if (local) {
    local(dir);
    return;
  }
  activatePanelRow(key, dir);
}

const BRAND_SHAPES: { id: LogoShape; label: string }[] = [
  { id: 'rect', label: 'House board' },
  { id: 'rounded-rect', label: 'Soft corners' },
  { id: 'oval', label: 'Oval badge' },
  { id: 'circle', label: 'Roundel' },
  { id: 'half-circle', label: 'Arch' },
  { id: 'shield', label: 'Shield' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'none', label: 'Lettering only' },
];

const BRAND_SUB_QUICKS = ['VIDEO', 'VIDEOS', 'ENTERTAINMENT'];

// Looks change the design, never the owner's store name. The house is canon;
// the alternatives pair a legible face with a restrained two-ink palette.
const BRAND_PRESETS: { label: string; spec: Partial<LogoSpec> }[] = [
  { label: 'House blue & white', spec: {} },
  { label: 'Midnight cinema', spec: { shape: 'rounded-rect', bodyColor: '#17263e', textColor: '#ffffff', borderColor: '#ffffff', fontFamily: 'Bebas Neue', textTilt: 0 } },
  { label: 'Evergreen club', spec: { shape: 'oval', bodyColor: '#234c40', textColor: '#f2e8c9', borderColor: '#f2e8c9', fontFamily: 'Outfit', textTilt: 0 } },
  { label: 'Burgundy picturehouse', spec: { shape: 'rect', bodyColor: '#782f40', textColor: '#f2e8c9', borderColor: '#f2e8c9', fontFamily: 'Anton', textTilt: 0 } },
  { label: 'Paper & ink', spec: { shape: 'rounded-rect', bodyColor: '#f2e8c9', textColor: '#17263e', borderColor: '#17263e', fontFamily: 'Outfit', textTilt: 0 } },
];

// Flat (non-nested) LogoSpec fields the editor can change, for diffing.
const BRAND_DIFF_KEYS = [
  'shape', 'tornEdge', 'bodyColor', 'textColor', 'borderColor', 'innerBorder',
  'mainText', 'subText', 'bandText', 'taglineText', 'fontFamily', 'fontStyle',
  'textTilt', 'textOverflow',
] as const;

function cloneLogoSpec(spec: LogoSpec): LogoSpec {
  return { ...spec, storefront: { ...spec.storefront } };
}

function mergeLogoPartial(base: LogoSpec, partial: Partial<LogoSpec>): LogoSpec {
  return { ...base, ...partial, version: 1, storefront: { ...base.storefront, ...(partial.storefront ?? {}) } };
}

/** Only what differs from the theme default — what bb_logo stores. */
function logoSpecDiff(spec: LogoSpec, base: LogoSpec): Partial<LogoSpec> | null {
  const diff: Record<string, unknown> = {};
  for (const k of BRAND_DIFF_KEYS) {
    if (spec[k] !== base[k]) diff[k] = spec[k];
  }
  const sf: Record<string, unknown> = {};
  if (spec.storefront.mode !== base.storefront.mode) sf.mode = spec.storefront.mode;
  if (spec.storefront.extrudeDepth !== base.storefront.extrudeDepth) sf.extrudeDepth = spec.storefront.extrudeDepth;
  if (Object.keys(sf).length > 0) diff.storefront = sf;
  return Object.keys(diff).length > 0 ? (diff as Partial<LogoSpec>) : null;
}

/**
 * Build the Store Brand editor into `container` (the page's .settings-group
 * element, after main.ts's Back row). Markup mirrors the drawer's native rows
 * (.settings-row / -label / -hint / -input) so the page reads as one menu.
 */
/**
 * Build a drawer page that ISN'T rows of settings — the Store Brand form, the
 * Controls & Help card. Returns false for a page the registry generator should
 * handle instead — as a type guard, so the caller's remaining branches still
 * narrow the page they're left with.
 *
 * No sub-page argument: the emblem editor used to be one, and since #111 it is
 * its own surface opened over the drawer rather than a page inside it.
 *
 * The routing lives here rather than in main.ts's drawer generator because
 * this is where the panels are: main.ts should know that some pages build
 * their own DOM, not which ones or in what order. (main.ts is the file the
 * build budget calls the next split candidate, and every custom page added
 * there was another branch in it.)
 */
export function buildCustomSettingsPage(
  page: SettingGroup | 'Controls' | null,
  container: HTMLElement,
  hooks: BrandPanelHooks,
): page is 'Store Brand' | 'Controls' {
  if (page === 'Store Brand') {
    buildStoreBrandPanel(container, hooks);
    return true;
  }
  if (page === 'Controls') {
    buildControlsHelpPanel(container, hooks);
    return true;
  }
  return false;
}

export function buildStoreBrandPanel(container: HTMLElement, hooks: BrandPanelHooks = {}): void {
  brandRowActivate.clear();

  const themeId = resolveThemeId(getSetting<string>('bb_theme'));
  const themeBase = DEFAULT_LOGO_SPECS[themeId] ?? DEFAULT_LOGO_SPECS['bb-1990'];
  const packLogo = getBrandPack()?.logo;
  let baseSpec = packLogo ? mergeLogoPartial(themeBase, packLogo) : themeBase;
  let working = cloneLogoSpec(getActiveLogoSpec(undefined, false));
  let lastSaved = typeof localStorage !== 'undefined' ? localStorage.getItem('bb_logo') : null;

  // ── Live preview (event-driven redraws only — no rAF, no polling) ─────────
  const previewRow = document.createElement('div');
  previewRow.className = 'settings-row settings-brand-preview';
  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = 960;
  previewCanvas.height = 260;
  previewCanvas.className = 'brand-preview-canvas';
  previewRow.appendChild(previewCanvas);
  container.appendChild(previewRow);

  // Redraw again once a newly-selected font family finishes loading (a
  // one-shot promise per font string — event-driven, not a poll).
  previewCanvas.setAttribute('aria-label', 'Live store logo preview');
  const loadedFonts = new Set<string>();
  const ensurePreviewFont = () => {
    const fontStr = getLogoFontString(working, 90);
    if (loadedFonts.has(fontStr) || typeof document.fonts?.load !== 'function') return;
    loadedFonts.add(fontStr);
    document.fonts.load(fontStr, working.mainText || 'ABC').then(() => redrawPreview()).catch(() => {});
  };

  const redrawPreview = () => {
    const ctx = previewCanvas.getContext('2d');
    if (!ctx) return;
    const W = previewCanvas.width;
    const H = previewCanvas.height;
    // Dark fascia backdrop so gold/white lettering reads like it does in-store.
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#1a2029');
    grad.addColorStop(1, '#0c0f14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    drawLogo(ctx, applyEmblemToSpec({ ...working, emblem: loadEmblemDoc() ?? working.emblem }), { x: W * 0.05, y: H * 0.05, w: W * 0.9, h: H * 0.9 });
    ensurePreviewFont();
  };

  /** Persist the diff; only an actual change dirties the drawer session. */
  const commit = (force = false) => {
    const diff = logoSpecDiff(working, baseSpec);
    const next = diff ? JSON.stringify(diff) : null;
    redrawPreview();
    if (!force && next === lastSaved) return;
    if (typeof localStorage !== 'undefined') {
      if (next) localStorage.setItem('bb_logo', next);
      else localStorage.removeItem('bb_logo');
    }
    lastSaved = next;
    // Re-publish the theme's CSS vars: --bb-knockout is derived from the
    // emblem's textColor, so a live recolor here has to reach the DOM chrome
    // (clasp/clerk prompts) immediately rather than waiting for a reload.
    applyThemeCssVars(getActiveTheme());
    // …and repaint the 3D store's brand surfaces in place, so the colour you
    // are choosing is on the signs, the plaque and the bag while you choose it.
    // onDirty still fires: a few things (box-panel art on shared/per-title case
    // materials) genuinely can't repaint live and still want the drawer-close
    // rebuild, and flagging it twice is harmless.
    refreshBrand();
    hooks.onDirty?.();
  };

  // Every control commits through the kit, and an individual edit means no
  // preset owns the result anymore — so the strip's highlight comes off.
  const kit = new SettingsRowKit({
    container,
    prefix: BRAND_ROW_PREFIX,
    hooks,
    preview: redrawPreview,
    commit: () => commit(),
  });

  const snapshot = () => ({
    logo: localStorage.getItem('bb_logo'), emblem: loadEmblemDoc(),
    builtin: localStorage.getItem('bb_brand_builtin'),
  });
  let previous: ReturnType<typeof snapshot> | null = null;
  const useHouseBase = () => {
    const hadPack = !!getBrandPack();
    localStorage.setItem('bb_brand_builtin', '1');
    saveEmblemDoc(null);
    baseSpec = themeBase;
    if (hadPack) hooks.onNeedsReload?.();
  };
  let pendingLook = '0';
  kit.select('presets', 'Starting look', 'Choose a look with Left or Right, then use the row below to apply it.',
    BRAND_PRESETS.map((p, i) => ({ id: String(i), label: p.label })),
    () => pendingLook, (v) => { pendingLook = v; }, false);
  kit.confirmAction('apply-look', 'Use this look', 'OK applies the chosen colours, font and background. Your store name stays yours.', () => {
    previous = snapshot();
    const { mainText, subText, bandText, taglineText } = working;
    useHouseBase();
    working = mergeLogoPartial(themeBase, { ...BRAND_PRESETS[Number(pendingLook)].spec, mainText, subText, bandText, taglineText });
    kit.syncAll();
    commit(true);
  });

  kit.select('shape', 'Emblem background', 'Left or Right changes the sign shape. Replaces a custom emblem; lettering and colours stay.',
    BRAND_SHAPES, () => {
      const doc = loadEmblemDoc() ?? working.emblem;
      return doc && emblemDocActive(doc) ? 'path' : working.shape;
    }, (v) => {
      previous = snapshot();
      saveEmblemDoc(null);
      working = { ...working, shape: v as LogoShape, tornEdge: false, emblem: undefined,
        pathD: undefined, imageSrc: undefined, artLayers: undefined, wordmarkPathD: undefined };
      kit.syncAll();
      commit(true);
    });
  kit.select('font', 'Lettering', 'Left or Right previews each face. All six fonts work offline.',
    brandFontOptions, () => working.fontFamily, (v) => { working.fontFamily = v; });
  buildEmblemEditorRow(kit, hooks);
  kit.confirmAction('reset', 'Reset to Halcyon', 'OK restores our blue, white and original logo. Undo brings your design back.', () => {
    previous = snapshot();
    useHouseBase();
    working = cloneLogoSpec(themeBase);
    pendingLook = '0';
    kit.syncAll();
    commit(true);
  });
  kit.confirmAction('undo', 'Undo design replacement', 'Restore the design from before the last look, background or reset.', () => {
    if (!previous) return;
    const restore = previous;
    previous = snapshot();
    for (const [key, value] of [['bb_logo', restore.logo], ['bb_brand_builtin', restore.builtin]]) {
      if (value === null) localStorage.removeItem(key!); else localStorage.setItem(key!, value!);
    }
    saveEmblemDoc(restore.emblem);
    baseSpec = getBrandPack()?.logo ? mergeLogoPartial(themeBase, getBrandPack()!.logo!) : themeBase;
    working = cloneLogoSpec(getActiveLogoSpec(undefined, false));
    lastSaved = localStorage.getItem('bb_logo');
    kit.syncAll();
    redrawPreview();
    applyThemeCssVars(getActiveTheme());
    refreshBrand();
    hooks.onDirty?.();
    if (restore.builtin !== previous.builtin) hooks.onNeedsReload?.();
  });

  kit.color('body', 'Background colour', 'OK or click opens the 100-shade palette grid.',
    () => working.bodyColor, (v) => { working.bodyColor = v; });
  kit.color('text', 'Lettering colour', 'OK or click opens the 100-shade palette grid.',
    () => working.textColor, (v) => { working.textColor = v; });
  kit.color('border', 'Outline colour', 'OK or click opens the 100-shade palette grid for outline and sign sides.',
    () => working.borderColor, (v) => { working.borderColor = v; });
  kit.toggle('outline', 'Inset outline', 'A fine border inside the emblem background.',
    () => working.innerBorder, (v) => { working.innerBorder = v; });

  kit.text('main', 'Store name', 'OK edits the name; OK again finishes.',
    () => working.mainText, (v) => { working.mainText = v; });

  // Sub text quick-picks (datalist) — the classic "…VIDEO" suffixes.
  const datalistId = 'brand-sub-quicks';
  document.getElementById(datalistId)?.remove();
  const datalist = document.createElement('datalist');
  datalist.id = datalistId;
  for (const q of BRAND_SUB_QUICKS) {
    const opt = document.createElement('option');
    opt.value = q;
    datalist.appendChild(opt);
  }
  container.appendChild(datalist);
  kit.text('sub', 'Sub Text', 'Small line under the wordmark — VIDEO, VIDEOS, ENTERTAINMENT…',
    () => working.subText, (v) => { working.subText = v; }, datalistId);

  kit.text('band', 'Band Text', 'Rotated side band, e.g. OPEN ALL NIGHT.',
    () => working.bandText, (v) => { working.bandText = v; });
  kit.text('tagline', 'Tagline', 'Banner under the emblem.',
    () => working.taglineText, (v) => { working.taglineText = v; });

  kit.slider('tilt', 'Lettering angle', 'Left or Right adjusts the angle. Zero keeps the name level.',
    { min: 0, max: 20, step: 0.5, navStep: 1 },
    (v) => `${(Math.round(v * 10) / 10).toString()}°`,
    () => working.textTilt, (v) => { working.textTilt = v; });

  kit.toggle('overflow', 'Text Overflow', 'Let the wordmark spill past the emblem edges.',
    () => working.textOverflow, (v) => { working.textOverflow = v; });

  kit.select('sfmode', 'Storefront Sign', 'Emblem board, or channel letters straight on the fascia.',
    [{ id: 'emblem', label: 'Emblem' }, { id: 'letters', label: 'Letters' }],
    () => working.storefront.mode, (v) => { working.storefront.mode = v as 'emblem' | 'letters'; });

  kit.slider('sfdepth', 'Sign Extrusion', '3D depth of the storefront sign. 0 = flat.',
    { min: 0, max: 1.5, step: 0.05, navStep: 0.1 }, (v) => `${v.toFixed(2)} ft`,
    () => working.storefront.extrudeDepth, (v) => { working.storefront.extrudeDepth = v; });

  if (activeBrandPackId() || brandDropReport() || misplacedBrandArt()) {
    kit.readout('pack', 'Installed artwork', 'Your installed artwork is kept when you return to the house brand.',
      () => localStorage.getItem('bb_brand_builtin') === '1' ? 'House brand in use' : getBrandPack()?.displayName ?? 'Custom artwork');
    kit.confirmAction('installed', 'Use installed artwork', 'Return to your installed logo and colours. Reopens the store when you leave this menu.', () => {
      previous = snapshot();
      localStorage.removeItem('bb_brand_builtin');
      localStorage.removeItem('bb_logo');
      saveEmblemDoc(null);
      working = cloneLogoSpec(getActiveLogoSpec(undefined, false));
      baseSpec = getBrandPack()?.logo ? mergeLogoPartial(themeBase, getBrandPack()!.logo!) : themeBase;
      lastSaved = null;
      kit.syncAll();
      redrawPreview();
      applyThemeCssVars(getActiveTheme());
      refreshBrand();
      hooks.onDirty?.();
      hooks.onNeedsReload?.();
    });
  }

  // ── Custom Wrap (W3): drop-in full box-wrap image, one per medium ─────────
  // For original cases procedural art can't recreate (e.g. a real 2003 DVD
  // cover's film-reel artwork): the user supplies ONE flat wrap image that is
  // cover-fit-normalized to the medium's exact scan canvas, stored as a data
  // URL (bb_wrap_user_<medium>), and rendered by the 'user' cover variant in
  // video-case.ts as final print — no metadata is typed over it.
  {
    const title = document.createElement('div');
    title.className = 'settings-group-title brand-wrap-title';
    title.textContent = 'Custom Wrap';
    container.appendChild(title);

    const spec = document.createElement('p');
    spec.className = 'brand-wrap-spec';
    spec.textContent = 'One image: BACK | SPINE | FRONT, 1024×762 (VHS) / 1024×683 (DVD). Stored in this browser — keep uploads under ~2 MB (they are downscaled to the target canvas before storing).';
    container.appendChild(spec);

    for (const medium of ['vhs', 'dvd'] as CaseMedium[]) makeWrapUploadRow(medium);
  }

  function makeWrapUploadRow(medium: CaseMedium): void {
    const ws = USER_WRAP_SPECS[medium];
    const coverKey = `bb_cover_${medium}`;

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/png,image/jpeg';
    fileInput.className = 'brand-wrap-file';
    fileInput.tabIndex = -1;

    const status = document.createElement('span');
    status.className = 'settings-row-value brand-wrap-status';

    const uploadBtn = document.createElement('button');
    uploadBtn.type = 'button';
    uploadBtn.className = 'brand-preset-btn';
    uploadBtn.textContent = 'Upload…';

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'brand-preset-btn brand-wrap-clear';
    clearBtn.textContent = 'Remove';

    const sync = () => {
      const stored = getUserWrap(medium);
      if (stored) {
        const kb = Math.max(1, Math.round(stored.length / 1024));
        const inUse = String(getSetting(coverKey)) === 'user';
        status.textContent = `≈${kb} KB${inUse ? ' · in use' : ''}`;
        clearBtn.style.display = '';
      } else {
        status.textContent = '(none)';
        clearBtn.style.display = 'none';
      }
    };
    sync();

    /** Normalize + persist: cover-fit onto the exact scan canvas, then store
     *  the smallest encoding that fits the ~2 MB practical cap. */
    const applyFile = (file: File) => {
      const objUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        const canvas = document.createElement('canvas');
        canvas.width = ws.w;
        canvas.height = ws.h;
        const ctx = canvas.getContext('2d');
        if (!ctx || !img.naturalWidth) {
          status.textContent = 'Could not read image';
          return;
        }
        // Cover-fit: fill the whole wrap canvas, cropping overflow evenly.
        const scale = Math.max(ws.w / img.naturalWidth, ws.h / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.drawImage(img, (ws.w - dw) / 2, (ws.h - dh) / 2, dw, dh);
        const CAP = 2 * 1024 * 1024; // ~2 MB practical localStorage budget
        let best = canvas.toDataURL('image/png');
        for (const q of [0.92, 0.85, 0.75]) {
          const jpeg = canvas.toDataURL('image/jpeg', q);
          if (jpeg.length < best.length) best = jpeg;
          if (best.length <= CAP) break;
        }
        try {
          setUserWrap(medium, best);
        } catch {
          status.textContent = 'Too large to store';
          return;
        }
        // Uploading selects the wrap: the medium's cover pick flips to 'user'
        // and the Store Look row's cycle values now include it.
        setSetting(coverKey, 'user');
        registerCoverVariantSettings();
        sync();
        hooks.onNeedsReload?.();
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        status.textContent = 'Could not read image';
      };
      img.src = objUrl;
    };

    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      fileInput.value = ''; // re-selecting the same file must re-fire change
      if (file) applyFile(file);
    });

    const clear = () => {
      if (!getUserWrap(medium)) return;
      setUserWrap(medium, null);
      // A pick pointing at the removed upload falls back to the default scan.
      if (String(getSetting(coverKey)) === 'user') {
        setSetting(coverKey, COVER_VARIANTS[medium][0].id);
      }
      registerCoverVariantSettings();
      sync();
      hooks.onNeedsReload?.();
    };

    uploadBtn.addEventListener('click', (e) => { e.stopPropagation(); fileInput.click(); });
    clearBtn.addEventListener('click', (e) => { e.stopPropagation(); clear(); });

    // Remote nav: Enter/Right opens the file picker, Left removes the upload.
    const row = kit.rowShell(
      `wrap-${medium}`,
      `${medium.toUpperCase()} Wrap Image`,
      `Your own print on every ${medium.toUpperCase()} rental case — normalized to ${ws.w}×${ws.h}, fold lines at x=${ws.folds[0]} and x=${ws.folds[1]}. PNG or JPEG. Enter uploads; Left removes.`,
      (dir) => {
        if (dir < 0) clear();
        else fileInput.click();
      },
    );
    const controls = document.createElement('span');
    controls.className = 'brand-wrap-controls';
    controls.appendChild(status);
    controls.appendChild(uploadBtn);
    controls.appendChild(clearBtn);
    controls.appendChild(fileInput);
    row.appendChild(controls);
  }

  // First paint (and a repaint when the app's fonts finish loading, so a
  // freshly-booted drawer doesn't show fallback glyphs — one-shot, no poll).
  redrawPreview();
  document.fonts?.ready?.then(() => redrawPreview()).catch(() => {});
}

// ─── Harness drawer preview (W3, tools/shot.mjs --state settings) ────────────
//
// Render the ordinary text choices for the screenshot harness.
// A group/subpage path selects the same rows used by the live settings menu.
export function buildSettingsGroupPreview(container: HTMLElement, group: SettingGroup | `${SettingGroup}/${string}`): number {
  const defs = group.includes('/')
      ? settingsInSubpage(group.split('/')[0] as SettingGroup, group.split('/')[1])
      : settingsInGroup(group as SettingGroup);
  for (const def of defs) {
    if (def.kind === 'text' || def.kind === 'secret') continue;
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'settings-row';
    row.id = `setting-row-${def.key}`;
    const rowHint = resolveHint(def);
    if (rowHint) row.dataset.hint = rowHint; // one-line footer-bar hint (CRT chrome)
    row.innerHTML = `
      <span class="settings-row-main">
        <span class="settings-row-label">${def.label}</span>
      </span>
      <span class="settings-row-leader" aria-hidden="true"></span>
      <span class="settings-row-value" id="setting-value-${def.key}">${currentValueLabel(def.key)}</span>
    `;
    container.appendChild(row);
  }
  return 0;
}
