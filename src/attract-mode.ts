// Attract mode (#273): a slow on-rails camera dolly over the finished store
// that starts after a few idle seconds and breaks on any input. It turns the
// hosted demo's landing page into a showreel and doubles as the release-clip
// source: `?attract=1` starts the tour right after boot, `?attract=0` keeps it
// off regardless of the setting.
//
// Not a cutscene system. No new geometry, no scripted events: the tour rides
// walk mode's freecam — teleportWalk(..., free), the same lift of the walk
// clamps the shot tool uses — and drives camera.position / yaw / pitch along
// a handful of Catmull-Rom legs built from the LIVE layout (vestibule info,
// counter frame, back wall, store width), so every storefront format and
// store size gets a path that fits it instead of a baked-in one.
//
// The T23 back room is deliberately not visited. It is a rental STATE, not a
// place: entering writes a record and arms the lockout timer, leaving clears
// the ledger and runs the return-chute ritual. A screensaver must not touch
// any of that, so the tour's finale is a raised look back over the whole
// floor from the front corner, then leaves through the customer exit.
//
// Break: InputManager stamps the shared input clock on every REAL control
// input (user-activity.ts). The tour subscribes to that clock and restores
// the pre-tour view synchronously, before the key's own handler runs, so the
// key that woke the store lands in the mode the visitor left.
import * as THREE from 'three';
import { runtimeProgramsPreparing } from './store-program-warmup';
import { initialMirrorCapturePending } from './mirror-cubemap-lifecycle';
import { liveMirrorsAllowed } from './store-mirrors';
import type { StoreScene } from './three-scene';
import { getSetting } from './settings';
import { getLastUserActivity, onUserActivity } from './user-activity';
import { counterFrame } from './counter-anchors';
import { activeStoreFormat } from './store-format';
import { STORE_CENTER_X, FRONT_GLASS_Z, FLOOR_FIXTURE_MAX_Z } from './store-layout';
import { vestibuleSide } from './vestibule-layout';
import { facadeEntryGlazing, facadeStyle } from './storefront-architecture';
import { isWelcomeActive, dismissWelcome } from './store-welcome';
import { hasReachableFocusedControl } from './text-entry-focus';

export const ATTRACT_SETTING_KEY = 'bb_attract_mode';
/** Idle time before the tour starts — long enough to read the welcome card. */
export const ATTRACT_IDLE_MS = 12_000;
/** `?attract=1` (release-clip source): start almost immediately after boot. */
const FORCED_IDLE_MS = 1_000;
const POLL_MS = 500;
const EYE_Y = 5.5;

type Ease = 'in' | 'out' | 'inout' | 'none';

interface Leg {
  name: string;
  pos: THREE.CatmullRomCurve3;
  look: THREE.CatmullRomCurve3;
  /** Travel time along the leg. */
  ms: number;
  /** Dwell at the leg's end before the next leg starts. */
  holdMs: number;
  ease: Ease;
}

interface Pose { pos: THREE.Vector3; look: THREE.Vector3; leg: string }

let scene: StoreScene | null = null;
let blocked: () => boolean = () => false;
/** `?attract=1|0` overrides the setting for this page load. */
let forced: boolean | null = null;
let legs: Leg[] = [];
let totalMs = 0;
let active = false;
let pinned = false;
let raf = 0;
let poll = 0;
let startedAt = 0;
let unsubscribe: (() => void) | null = null;
let saved: { walk: boolean; x: number; y: number; z: number; yaw: number; pitch: number } | null = null;

const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function curve(points: THREE.Vector3[]): THREE.CatmullRomCurve3 {
  // Catmull-Rom wants two points minimum; a held gaze is a duplicated point.
  const pts = points.length === 1 ? [points[0], points[0].clone()] : points;
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

function leg(name: string, pos: THREE.Vector3[], look: THREE.Vector3[], ms: number, ease: Ease, holdMs = 0): Leg {
  return { name, pos: curve(pos), look: curve(look), ms, holdMs, ease };
}

function ease(u: number, kind: Ease): number {
  switch (kind) {
    case 'in': return u * u;
    case 'out': return 1 - (1 - u) * (1 - u);
    case 'inout': return u * u * (3 - 2 * u);
    default: return u;
  }
}

/**
 * The path, read off the live layout. Feet, store coordinates: +X is the
 * shopper's right when facing the shelves, −Z is deeper into the store.
 *   1. facade → front door (outside, looking at the sign, then the doors)
 *   2. vestibule → side door → shop floor (or straight in without a chamber)
 *   3. down the central walkway, gaze drifting shelf to shelf, to the back wall
 *   4. turn and come back to the customer side of the counter
 *   5. rise into an overview, leave through the exit, return to the first pose
 */
function buildTour(s: StoreScene): Leg[] {
  const v = s.entrance?.getVestibuleInfo() ?? null;
  const chamber = !!v?.hasChamber;
  const frontZ = v?.frontZ ?? FRONT_GLASS_Z;
  const backZ = v?.backZ ?? 8.6;
  const entrySide = vestibuleSide(s.storefrontSpec, 1, v?.cx);
  const exitSide = vestibuleSide(s.storefrontSpec, -1, v?.cx);
  // Entrance leaf: the +X half of a chambered door pair, the middle of a single leaf.
  const entryOffset = facadeEntryGlazing(v?.doorW ?? s.storefrontSpec.doorWidth, facadeStyle()).doorCenterOffset;
  const xE = v ? (chamber ? v.cx + entryOffset : v.cx) : 13.0;
  const xExit = v ? (chamber ? v.cx - entryOffset : v.cx) : xE;
  const cx = STORE_CENTER_X;
  const fmt = activeStoreFormat();
  // Formats without a central walkway land a shelving run ON the centreline
  // (store-plan.ts); the free lane is half a run spacing over.
  const lane = fmt.centerWalkway > 0 ? cx : cx + fmt.runSpacing / 2;
  const zb = s.backWallZ;
  const zField = FLOOR_FIXTURE_MAX_Z;
  const zMid = (zField + zb) / 2;
  const zDeep = zb + 10;
  const f = counterFrame(s);
  // +n is into the counter; the customer stands 7ft out on the −n side,
  // a couple of feet along it so the register isn't dead centre.
  const atCounter = P(f.fx - f.nx * 4.2 - f.ux * 3.5, EYE_Y, f.fz - f.nz * 4.2 - f.uz * 3.5);
  const counterLook = P(f.fx - f.ux * 1.5, 4.2, f.fz + f.nz * 2.0);
  const half = s.getStoreWidth() / 2;
  const xOverview = cx + Math.min(11, Math.max(6, half - 5));
  const zOverview = Math.min(6, frontZ - 2);
  const yOverview = Math.min(8.5, s.ceilingY - 2.0);

  const out: Leg[] = [];
  const doorstep = P(xE, EYE_Y, frontZ + 1.2);
  out.push(leg('facade',
    [P(xE + 6, 6.2, frontZ + 36), P(xE + 1.5, 5.7, frontZ + 14), doorstep],
    [P(cx, 8.5, frontZ - 1), P(xE, 5.4, frontZ - 6), P(xE, 5.2, backZ - 8)],
    14_000, 'in'));

  let floorEntry: THREE.Vector3;
  let floorGaze: THREE.Vector3;
  if (chamber) {
    // Keep each crossing straight along the opening's normal. A spline that
    // bends through an angled doorway cuts its jamb or the adjoining pane.
    const inside = P(entrySide.doorX - entrySide.cos * 2.4, EYE_Y, entrySide.doorZ + entrySide.sin * 2.4);
    const outside = P(entrySide.doorX + entrySide.cos * 2.4, EYE_Y, entrySide.doorZ - entrySide.sin * 2.4);
    floorEntry = P(outside.x + 2.5, EYE_Y, outside.z - 5);
    floorGaze = P(lane + 4, 4.6, zField - 10);
    const portalGaze = P(outside.x + entrySide.cos * 5, 5.2, outside.z - entrySide.sin * 5);
    const throughFront = P(xE, EYE_Y, frontZ - 2.4);
    out.push(leg('front-entry', [doorstep, throughFront],
      [P(xE, 5.2, backZ - 8)], 3_500, 'none'));
    out.push(leg('vestibule', [throughFront, inside],
      [P(xE, 5.2, backZ - 8), portalGaze], 3_500, 'inout'));
    out.push(leg('entry-door', [inside, outside], [portalGaze], 4_000, 'none'));
    out.push(leg('floor-entry', [outside, floorEntry], [portalGaze, floorGaze], 3_000, 'inout'));
  } else {
    floorEntry = P(xE, EYE_Y, frontZ - 3);
    floorGaze = P(lane, 4.8, zMid);
    out.push(leg('vestibule', [doorstep, floorEntry],
      [P(xE, 5.2, -12), floorGaze], 5_000, 'none'));
  }

  const backWallGaze = P(lane, 5.0, zb - 3);
  out.push(leg('aisles',
    [floorEntry, P(lane, EYE_Y, zField - 2), P(lane, EYE_Y, zMid), P(lane, EYE_Y, zDeep)],
    [floorGaze, P(lane - 8, 4.4, zMid - 2), P(lane + 8, 4.4, zDeep - 4), backWallGaze],
    26_000, 'out', 2_500));

  out.push(leg('counter',
    [P(lane, EYE_Y, zDeep), P(lane - 4, EYE_Y, zMid + 2), atCounter],
    [backWallGaze, P(lane - 6, 4.6, zMid), counterLook],
    20_000, 'inout', 3_500));

  out.push(leg('overview',
    [atCounter, P(f.fx + 4, 6.8, -2), P(xOverview, yOverview, zOverview)],
    [counterLook, P(cx, 4.5, zMid), P(cx - 2, 3.5, zMid - 4)],
    14_000, 'inout', 3_000));
  const overview = P(xOverview, yOverview, zOverview);
  const exitInside = chamber
    ? P(exitSide.doorX - exitSide.cos * 2.4, EYE_Y, exitSide.doorZ + exitSide.sin * 2.4)
    : P(xExit, EYE_Y, frontZ - 2.4);
  const exitOutside = chamber
    ? P(exitSide.doorX + exitSide.cos * 2.4, EYE_Y, exitSide.doorZ - exitSide.sin * 2.4)
    : exitInside;
  const exitGaze = P(exitOutside.x + (chamber ? exitSide.cos * 5 : 0), 5.2, exitOutside.z - (chamber ? exitSide.sin * 5 : -10));
  // Return by the customer walkway before crossing the left, exit-only door.
  // Stay on the sales-floor side of the shield; never fly across its counter.
  const floorExit = P(exitInside.x - (chamber ? 3 : 0), EYE_Y, backZ - 8);
  out.push(leg('exit-approach', [overview, P(lane, EYE_Y, -8), floorExit, exitInside],
    [P(cx - 2, 3.5, zMid - 4), P(cx - 6, 5.2, -8), exitGaze], 16_000, 'inout'));
  if (chamber) out.push(leg('exit-door', [exitInside, exitOutside],
    [exitGaze], 4_000, 'none'));
  const beforeFrontExit = P(xExit, EYE_Y, frontZ - 2.4);
  if (chamber) out.push(leg('exit-vestibule', [exitOutside, beforeFrontExit],
    [exitGaze, P(xExit, 5.2, frontZ + 16)], 4_000, 'inout'));
  const afterFrontExit = P(xExit, EYE_Y, frontZ + 3);
  out.push(leg('front-exit', [beforeFrontExit, afterFrontExit],
    [P(xExit, 5.2, frontZ + 16)], 4_000, 'none'));
  out.push(leg('return-to-start',
    [afterFrontExit, P(xExit, 5.7, frontZ + 20), out[0].pos.points[0].clone()],
    [P(xExit, 5.2, frontZ + 16), P(cx, 8.5, frontZ - 1)], 12_000, 'inout'));
  return out;
}

function poseAt(ms: number): Pose | null {
  let t = ms;
  for (const l of legs) {
    if (t < l.ms + l.holdMs) {
      const u = ease(Math.min(1, t / l.ms), l.ease);
      return { pos: l.pos.getPointAt(u), look: l.look.getPointAt(u), leg: l.name };
    }
    t -= l.ms + l.holdMs;
  }
  return null;
}

// three.js: rotation.order 'YXZ' with rotation.y = yaw, rotation.x = pitch
// gives forward = (−sin yaw · cos pitch, sin pitch, −cos yaw · cos pitch).
function apply(s: StoreScene, pose: Pose): void {
  const { pos, look } = pose;
  s.camera.position.copy(pos);
  s.currentCameraPos.copy(pos);
  s.currentLookAt.copy(look);
  const dx = look.x - pos.x, dy = look.y - pos.y, dz = look.z - pos.z;
  s.yaw = Math.atan2(-dx, -dz);
  s.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  s.camera.rotation.order = 'YXZ';
  s.camera.rotation.set(s.pitch, s.yaw, 0);
  s.requestRender();
}

function loopSeam(s: StoreScene): void {
  // The last pose is the first pose: looping needs neither a cut nor a fade.
  startedAt = performance.now();
  const first = poseAt(0);
  if (first) apply(s, first);
}

function tick(now: number): void {
  const s = scene;
  if (!active || !s) return;
  raf = requestAnimationFrame(tick);
  if (pinned) return;
  // Someone left walk mode under us (remote, F key, back room) or an overlay
  // came up: give the store back rather than fighting for the camera.
  if (s.mode !== 'walk-around' || document.visibilityState === 'hidden' || blocked()) {
    stopAttractTour();
    return;
  }
  const pose = poseAt(now - startedAt);
  if (!pose) {
    loopSeam(s);
    return;
  }
  apply(s, pose);
}

export function isAttractActive(): boolean {
  return active;
}

export function attractTourLength(): number {
  return totalMs;
}

/** Start the tour now. False when it is already running or the scene is in a state it must not hijack. */
export function startAttractTour(force = false): boolean {
  const s = scene;
  if (active || !s) return false;
  if (!force && (runtimeProgramsPreparing(s) || s.reflectionInteractionActive)) return false;
  if (!force && initialMirrorCapturePending(localStorage.getItem('bb_reflections'), liveMirrorsAllowed(s), s.mirrorCubemap)) return false;
  // Reading the back of a case, or an address card, looks exactly like being idle.
  if (!force && (s.mode === 'inspect' || document.querySelector('dialog[open]'))) return false;
  // Someone who asked their device for less motion gets no unasked-for flight.
  if (!force && forced !== true && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  if (s.mode === 'backroom' || s.mode === 'checkout' || s.mode === 'person-endcap' || hasReachableFocusedControl()) return false;
  legs = buildTour(s);
  totalMs = legs.reduce((sum, l) => sum + l.ms + l.holdMs, 0);
  const first = poseAt(0);
  if (!first) return false;
  const cam = s.camera;
  saved = s.isWalkAroundMode
    ? { walk: true, x: cam.position.x, y: cam.position.y, z: cam.position.z, yaw: s.yaw, pitch: s.pitch }
    : { walk: false, x: 0, y: EYE_Y, z: 0, yaw: 0, pitch: 0 };
  active = true;
  pinned = false;
  s.attractTour = true; // walk HUD stays down, camera counts as moving (three-scene.ts)
  s.teleportWalk(first.pos.x, first.pos.z, 0, 0, first.pos.y, true);
  // A programmatic walk toggle may still win the pointer lock on a page with
  // earlier activation; a showreel must never capture the mouse.
  if (document.pointerLockElement) document.exitPointerLock();
  s.updateWalkHUD();
  if (forced === true && isWelcomeActive()) dismissWelcome(); // clean frame for the clip
  apply(s, first);
  startedAt = performance.now();
  unsubscribe = onUserActivity(() => stopAttractTour());
  raf = requestAnimationFrame(tick);
  s.onConsoleLog?.('[Attract] Tour started — any key returns to the store.', 'system');
  return true;
}

/** Stop and put the pre-tour view back (a cut, like an arcade attract loop breaking). */
export function stopAttractTour(): void {
  const s = scene;
  if (!active || !s) return;
  active = false;
  pinned = false;
  cancelAnimationFrame(raf);
  unsubscribe?.();
  unsubscribe = null;
  s.attractTour = false;
  if (s.isWalkAroundMode && s.mode === 'walk-around') {
    if (saved?.walk) {
      s.teleportWalk(saved.x, saved.z, (saved.yaw * 180) / Math.PI, (saved.pitch * 180) / Math.PI, saved.y, false);
    } else {
      s.toggleWalkAround(); // restores savedModeBeforeWalk, fires onModeChange, re-targets the camera
      s.snapCamera();
    }
  } else {
    s.walkFreecam = false;
  }
  s.updateWalkHUD();
  s.requestRender();
  saved = null;
  s.onConsoleLog?.('[Attract] Tour ended.', 'system');
}

/**
 * Harness / shot hook: park the tour at `ms` into its loop and hold there so
 * a screenshot can catch one beat (facade ≈ 4s, aisles ≈ 35s, counter ≈ 60s).
 * Returns the leg name the frame belongs to.
 */
export function pinAttractTour(s: StoreScene, ms: number): string {
  if (!active) {
    scene = s;
    if (!startAttractTour(true)) return '';
  }
  pinned = true;
  const pose = poseAt(Math.max(0, Math.min(ms, totalMs - 1))) ?? poseAt(0);
  if (!pose) return '';
  apply(s, pose);
  return pose.leg;
}

function enabled(): boolean {
  return forced ?? !!getSetting<boolean>(ATTRACT_SETTING_KEY);
}

/**
 * Arm the idle trigger. `isBlocked` is main.ts's word on overlays, playback
 * and the screensaver (shortcutsAllowed()); the tour neither starts under
 * them nor survives one coming up.
 */
export function installAttractMode(s: StoreScene, isBlocked: () => boolean): void {
  scene = s;
  blocked = isBlocked;
  const q = new URLSearchParams(location.search).get('attract');
  if (q === '1') forced = true;
  else if (q === '0') forced = false;
  (window as unknown as Record<string, unknown>).__attract = {
    start: startAttractTour,
    stop: stopAttractTour,
    pin: (ms: number) => pinAttractTour(s, ms),
    active: isAttractActive,
    length: attractTourLength,
  };
  if (poll) window.clearInterval(poll);
  const installedAt = performance.now();
  poll = window.setInterval(() => {
    if (active || !scene || !enabled()) return;
    const lastActivity = Math.max(installedAt, getLastUserActivity());
    const idleFor = performance.now() - lastActivity;
    if (idleFor < (forced === true ? FORCED_IDLE_MS : ATTRACT_IDLE_MS)) return;
    if (document.visibilityState === 'hidden' || blocked() || hasReachableFocusedControl()) return;
    startAttractTour();
  }, POLL_MS);
}
