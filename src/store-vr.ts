// WebXR VR walk mode (issue #79, v1) — everything VR lives here; main.ts only
// calls setupVRAffordance() once the store is open. Feature-detects
// navigator.xr and, if immersive-vr is supported, unhides the standalone
// "Enter VR" button (the vr-entry-overlay in index.html — outside the walk
// HUD, because a headset browser has no F key to reach walk mode, so the
// button must be clickable from any flat view; enterVR() enters walk mode
// itself first). Every function here takes the StoreScene as its first
// parameter, matching the store-*.ts extraction pattern; nothing is ever
// bolted onto the class.
//
// Design invariant (issue #97 tightened this from issue #79's original): a
// VR session never outlives walk-around mode, AND picking up a case never
// ends it either — the trigger takes a shelf case into the visitor's hand
// (vr-hands.ts: read it, then keep it or put it back, all in walk mode)
// instead of walkInspectSlot() (flat inspect view, which still ends the
// session exactly as before for every OTHER walk-mode exit). Playback can
// only start by physically walking a kept case to the checkout counter and
// confirming there — see onSelectStart's near-counter fallback and confirmCheckoutInVR() —
// so "end the session before starting playback" now falls out of two
// checks instead of one: the walk-mode check in onXRFrame (unchanged), plus
// confirmCheckoutInVR() ending the session itself as the one deliberate
// exception, right before finishCheckout() hands off to playback. Nothing
// else reachable from walk mode can start playback without leaving walk
// mode first, and leaving walk mode for any other reason still ends the
// session immediately.
//
// CONTROLLER MAPPING (either hand — handedness only matters for the sticks):
//   Trigger (select)    -> OK: raycasts from that controller and resolves it
//                          through resolveWalkRaycastHit(), the exact same
//                          tail the mouse-look reticle's click uses, but a
//                          case goes to the hand. If the ray hits nothing AND
//                          the player is standing near the checkout counter,
//                          the same trigger instead confirms checkout — see
//                          confirmCheckoutInVR().
//   Grip, A/B/X/Y and
//   right thumbstick Y  -> what is done with a case: vr-hands.ts. B or Y with
//                          empty hands is Back: toggleWalkAround() + end the
//                          session, the same call main.ts's onBack makes for the
//                          keyboard/gamepad Back binding while isWalkAroundMode.
//   Left thumbstick      -> locomotion, through constrainWalkPosition() (the
//                          same clamp WASD/gamepad movement uses), the way you
//                          faced when you pushed it.
//   Right thumbstick X   -> snap-turn, 45 degrees, comfort default.
//
// Feet and metres: the store is built in feet, a headset measures in metres.
// placeEyes() and the rig turn one into the other, for the eyes and for the
// hands. Without that a visitor of 1.7 m stood 1.7 feet tall.
//
// Render path: VR always renders at the low tier, structurally — every VR
// frame calls renderer.render(scene, camera) directly instead of going
// through three-scene.ts's EffectComposer chain (SSAO/bloom/FXAA/film-grain/
// vignette), which is a 2D screen-space pipeline built around one mono
// render target and isn't stereo/XR aware. The resolution knob is the WebXR-
// native equivalent of the flat loop's resScale: setFramebufferScaleFactor(),
// backed by localStorage bb_vr_render_scale (default 1.0).
import * as THREE from 'three';
import type { StoreScene } from './three-scene';
import type { Movie } from './jellyfin';
import { resolveWalkRaycastHit } from './store-walk';
import { tickShelfVisibility } from './shelf-visibility';
import { markUserActivity } from './user-activity';
import { fileDecodedCovers } from './poster-textures';
import { PhoneFrames } from './phone-frames';
import { VRLoading } from './vr-loading';
import { compileProgramsInStages } from './program-warmup';
import { heldCaseProbes } from './store-program-warmup';
import { VRHands } from './vr-hands';
import { ProgramOrder } from './program-order';
import { _checkoutStand } from './scene-shared';

const VR_RENDER_SCALE_KEY = 'bb_vr_render_scale';

const FEET_PER_METRE = 1 / 0.3048;
const VR_WALK_SPEED = 8.0;             // ft/s — matches the flat walk loop's WALK_SPEED
const VR_DEADZONE = 0.15;              // matches the flat loop's gamepad stick deadzone
const VR_SNAP_TURN_RAD = Math.PI / 4;  // 45 degrees, comfort default
const VR_SNAP_ENGAGE = 0.7;            // stick deflection that fires a snap-turn
const VR_SNAP_RESET = 0.3;             // must fall back below this before it can fire again
const VR_EYE_HEIGHT_FT = 5.5;          // matches the flat walk mode's forced eye height
const VR_PITCH_PAD = 0.05;             // matches the flat loop's pitch clamp pole padding
// issue #97: how close (ft, horizontal only) the visitor must be to
// StoreScene.checkoutStand() — the same spot the flat "C" checkout glides
// the camera to — before an empty trigger pull (raycast hit nothing) counts
// as a checkout confirm instead of just... nothing. The hands say so from here on.
const VR_CHECKOUT_RANGE_FT = 6.0;
/** From where a visitor led to a shelf can read its covers and reach them. */
const VR_BEFORE_SHELF_FT = 3.5;
/** Preparing the store that says nothing for this long has stopped; open it as it is. */
const VR_PREPARE_SILENCE_MS = 10_000;

interface VRState {
  // The visitor's own room, laid over the store: where the middle of its floor
  // lies, which way it is turned, and metres made feet. Carries the hands;
  // placeEyes() puts the eyes in it.
  rig: THREE.Group;
  // Where the next frame has to stand the visitor, wherever in their room they are.
  stand: { x: number; z: number; yaw: number } | null;
  heading: number;     // the way the feet go while the stick is held
  walking: boolean;
  covers: PhoneFrames; // a headset is a phone in a visor: covers reach its chip the same careful way
  order: ProgramOrder; // everything is drawn twice, so the order of it counts twice
  hands: VRHands;
  probes: ReturnType<typeof heldCaseProbes>; // keeps the programs of a held case
  loading: VRLoading | null; // what the visitor sees until the store's programs are ready
  reflections: THREE.Object3D[]; // taken off the glass for the session
  raycaster: THREE.Raycaster;
  session: XRSession | null;
  pending: boolean;    // requestSession() in flight — guards a double-click racing the promise
  snapReady: boolean;
  chooseReady: boolean; // the same for the stick's other axis
  lastTime: number;
  // One-shot hand-off run at the END of cleanupAfterSession (issue #97's
  // VR checkout confirm): stashed by confirmCheckoutInVR right before it
  // triggers the normal exit-VR path, so the sale completes (and starts
  // playback) only once the session has actually finished tearing down and
  // the flat camera is restored — never while VR is still presenting.
  onExited: (() => void) | null;
}

const vrStates = new WeakMap<StoreScene, VRState>();

// Scratch registers reused every VR frame — no per-frame allocations (see
// CLAUDE.md's performance directive; three-scene.ts's own walk loop follows
// the same pattern with _walkFwd/_walkRight/_walkMove).
const _vrFwd = new THREE.Vector3();
const _vrRight = new THREE.Vector3();
const _vrMove = new THREE.Vector3();
const _vrEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _vrHere = new THREE.Matrix4();
const _vrUp = new THREE.Vector3(0, 1, 0);
const _tmpMatrix = new THREE.Matrix4();

/** Which way a pose faces, also while it looks straight up or down. */
const yawOf = ({ elements: e }: THREE.Matrix4) => Math.atan2(-e[2], e[0]);

function readRenderScale(): number {
  const raw = localStorage.getItem(VR_RENDER_SCALE_KEY);
  const parsed = raw !== null ? parseFloat(raw) : NaN;
  if (!Number.isFinite(parsed) || parsed <= 0) return 1.0;
  return THREE.MathUtils.clamp(parsed, 0.5, 1.5);
}

function setVRButtonEnabled(enabled: boolean): void {
  const btn = document.getElementById('walk-vr-enter') as HTMLButtonElement | null;
  if (btn) btn.disabled = !enabled;
}

function getOrCreateState(scene: StoreScene): VRState {
  const existing = vrStates.get(scene);
  if (existing) return existing;

  const rig = new THREE.Group();
  rig.scale.setScalar(FEET_PER_METRE);
  scene.scene.add(rig);
  scene.renderer.xr.cameraAutoUpdate = false; // placeEyes() does it
  const controllers = [0, 1].map(i => scene.renderer.xr.getController(i));
  rig.add(...controllers);
  const state: VRState = {
    rig, stand: null, heading: 0, walking: false, covers: new PhoneFrames(scene), order: new ProgramOrder(scene.renderer), loading: null, reflections: [],
    hands: new VRHands(scene, controllers, () => { scene.toggleWalkAround(); requestExitVR(scene); }), probes: null,
    raycaster: new THREE.Raycaster(), session: null, pending: false, snapReady: true, chooseReady: true, lastTime: 0, onExited: null,
  };
  vrStates.set(scene, state);
  for (const controller of controllers) controller.addEventListener('selectstart', () => onSelectStart(scene, state, controller));

  // The single teardown path, regardless of who ended the session (our own
  // requestExitVR, or the headset/OS side) — see cleanupAfterSession.
  scene.renderer.xr.addEventListener('sessionend', () => cleanupAfterSession(scene, state));

  return state;
}

const disposedScenes = new WeakSet<StoreScene>();

// Called when the store goes on screen, not while it is built: the button lies
// above the loading screen, and led into a half-stocked room. Feature-detects
// navigator.xr + immersive-vr support and, if present, unhides the standalone
// Enter VR button (vr-entry-overlay, index.html) — no-ops cleanly on Tauri
// desktop or any non-XR browser, where navigator.xr is undefined.
export function setupVRAffordance(scene: StoreScene): void {
  const btn = document.getElementById('walk-vr-enter') as HTMLButtonElement | null;
  if (!btn || !navigator.xr) return;

  navigator.xr.isSessionSupported('immersive-vr').then((supported) => {
    if (!supported || disposedScenes.has(scene)) return;
    btn.hidden = false;
    btn.onclick = () => {
      btn.disabled = true;
      void enterVR(scene);
    };
  }).catch(() => { /* isSessionSupported itself can reject on some UAs — stay hidden */ });
}

export async function enterVR(scene: StoreScene): Promise<void> {
  if (!navigator.xr) return;

  const state = getOrCreateState(scene);
  if (state.session || state.pending) return; // already presenting or mid-request

  // VR only runs over walk mode (see the module header invariant), but the
  // player can't be required to already BE there: a headset browser has no F
  // key, so from any flat view entering VR enters walk mode itself first.
  // toggleWalkAround() can refuse (backroom lockout) — bail rather than start
  // a session over a view the rig can't drive. Track whether WE walked, so a
  // failed session request can toggle back out instead of stranding a
  // keyboardless player in walk mode with no way to leave it.
  let walkedForVR = false;
  if (!scene.isWalkAroundMode) {
    scene.toggleWalkAround();
    if (!scene.isWalkAroundMode) { setVRButtonEnabled(true); return; }
    walkedForVR = true;
  }
  state.pending = true;

  let session: XRSession;
  try {
    session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
  } catch {
    state.pending = false;
    setVRButtonEnabled(true);
    if (walkedForVR && scene.isWalkAroundMode) scene.toggleWalkAround();
    scene.onConsoleLog('[System] VR session request was denied or failed.', 'system');
    return;
  }

  scene.renderer.xr.enabled = true;
  scene.renderer.xr.setFramebufferScaleFactor(readRenderScale());

  // Not every runtime grants local-floor; 'local' is the universal fallback
  // (WebXR's only other mandatory-support space besides 'viewer'). That one
  // knows where the head was at the start, not where the floor is.
  const floor = await session.requestReferenceSpace('local-floor').then(() => true, () => false);
  try {
    scene.renderer.xr.setReferenceSpaceType(floor ? 'local-floor' : 'local');
    await scene.renderer.xr.setSession(session);
  } catch {
    state.pending = false;
    setVRButtonEnabled(true);
    scene.renderer.xr.enabled = false;
    if (walkedForVR && scene.isWalkAroundMode) scene.toggleWalkAround();
    scene.onConsoleLog('[System] VR session failed to start.', 'system');
    await session.end().catch(() => { /* already dead — nothing to clean up */ });
    return;
  }

  state.pending = false;
  state.session = session;
  state.snapReady = true;
  state.walking = false;
  state.lastTime = performance.now();

  // Entering VR never teleports the player: the first frame stands them where
  // the flat view stood, facing the same way. So does the headset's own
  // recentre, which moves the middle of their room under them.
  state.rig.position.y = floor ? 0 : VR_EYE_HEIGHT_FT;
  const stay = () => { state.stand = { x: scene.camera.position.x, z: scene.camera.position.z, yaw: scene.yaw }; };
  stay();
  scene.renderer.xr.getReferenceSpace()?.addEventListener('reset', stay);

  // three-scene.ts's animate() is the flat render-on-demand loop (its own
  // manual requestAnimationFrame chain); an XR session needs continuous
  // frames instead, driven by the session's own rAF under
  // renderer.setAnimationLoop. pauseRendering()/resumeRendering() (already
  // used for playback and the screensaver) is the exact pause/resume seam
  // this needs — reused as-is, not forked.
  scene.pauseRendering();
  // A reflection is light added over the glass, which the screen's effects tone
  // down with the rest. A headset's picture is toned while it is drawn, and at
  // the door the sum was one white glare.
  scene.scene.traverse(object => { if (object.userData.glassReflection && object.visible) state.reflections.push(object); });
  for (const pane of state.reflections) pane.visible = false;
  state.hands.begin();
  scene.renderer.setOpaqueSort(state.order.compare);
  void prepareStore(scene, state);
  scene.renderer.setAnimationLoop((time, frame) => onXRFrame(scene, state, time, frame));
  scene.onConsoleLog('[System] Entered VR.', 'system');
}

/**
 * A headset's picture gets its tone and colours in each material instead of in
 * the screen's effects chain, which makes another program of every material.
 * The first picture used to build them all in one go: some twenty seconds in
 * the dark. Here they are built a few at a time behind the loading meter.
 */
async function prepareStore(scene: StoreScene, state: VRState): Promise<void> {
  const loading = state.loading = new VRLoading();
  const stop = new AbortController(), closed = scene.programWarmupController.signal;
  let silence = 0;
  const heard = (fraction = 0) => {
    clearTimeout(silence);
    if (state.loading !== loading || closed.aborted) { stop.abort(); return; }
    loading.show(fraction);
    silence = window.setTimeout(() => stop.abort(), VR_PREPARE_SILENCE_MS);
  };
  const room = new THREE.Group();
  scene.scene.traverseVisible(object => { if ((object as THREE.Mesh).material) room.children.push(object); });
  // And what the first case taken off a shelf will need, or it would arrive with a jolt.
  state.probes ??= heldCaseProbes(scene);
  room.children.push(...state.hands.drawables(), ...state.probes?.drawables ?? []);
  try {
    heard();
    await compileProgramsInStages(scene.renderer, scene.scene, scene.camera, null, stop.signal, room, heard,
      { flatRoots: true, behindScreen: true });
  } catch (error) {
    if (!stop.signal.aborted) console.warn('[vr] Preparing the store failed:', error); // the first picture builds the rest
  } finally {
    clearTimeout(silence);
    room.children = [];
    if (state.loading === loading) { stopLoading(state); state.hands.greet(); }
  }
}

function stopLoading(state: VRState): void {
  state.loading?.dispose();
  state.loading = null;
}

/** Take the visitor to a title's shelf, facing it. False when it stands on none. */
export function standBefore(scene: StoreScene, movie: Movie): boolean {
  const state = vrStates.get(scene);
  let place = scene.slotsByPosition.get(scene.findSlotKeyForMovie(movie.id) ?? '');
  if (!place) for (const slot of scene.slotsByPosition.values()) if (slot.movie.id === movie.id && !slot.hidden) { place = slot; break; }
  if (!state?.session || !place) return false;
  const yaw = place.restingRotY;
  state.stand = { x: place.restingX + Math.sin(yaw) * VR_BEFORE_SHELF_FT, z: place.restingZ + Math.cos(yaw) * VR_BEFORE_SHELF_FT, yaw };
  state.hands.showCase(place);
  return true;
}

function requestExitVR(scene: StoreScene): void {
  const state = vrStates.get(scene);
  if (!state?.session) return;
  void state.session.end().catch(() => { /* already ending — cleanupAfterSession handles the rest */ });
}

// Horizontal-only distance from the visitor to the flat mode's checkout stand
// spot (see store-checkout.ts's checkoutStand) — eye height doesn't matter
// for "are you standing at the counter".
function nearCheckoutCounter(scene: StoreScene): boolean {
  const stand = scene.checkoutStand(_checkoutStand);
  const dx = scene.camera.position.x - stand.x;
  const dz = scene.camera.position.z - stand.z;
  return dx * dx + dz * dz <= VR_CHECKOUT_RANGE_FT * VR_CHECKOUT_RANGE_FT;
}

// The counter half of issue #97: confirming checkout in VR must not fly the
// camera through the flat flourish (confirmCheckout's wrap/slide/walk-out
// ritual is timed off the flat animate() loop, which doesn't run during a
// WebXR session — see store-checkout.ts's confirmCheckoutVR header). Instead
// this ends the session through the exact same path grip/Back already uses
// (requestExitVR, the single cleanupAfterSession teardown), and only once
// that teardown has actually finished — camera restored, flat rendering
// resumed — does the stashed hand-off fire confirmCheckoutVR(), which is what
// starts playback. A deny (nothing carried, over the rental cap) is checked
// FIRST with no side effects (canConfirmCheckout), so a bad-timed trigger
// pull never tears down the headset view for nothing — confirmCheckoutVR()
// still runs to voice the same deny buzz/toast confirmCheckout() would, but
// entirely in-session.
function confirmCheckoutInVR(scene: StoreScene, state: VRState): void {
  if (!scene.canConfirmCheckout()) {
    scene.confirmCheckoutVR();
    return;
  }
  state.onExited = () => scene.confirmCheckoutVR();
  requestExitVR(scene);
}

function onSelectStart(scene: StoreScene, state: VRState, controller: THREE.Object3D): void {
  if (!state.session || state.loading || state.hands.trigger(controller)) return;
  _tmpMatrix.identity().extractRotation(controller.matrixWorld);
  state.raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
  state.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(_tmpMatrix);
  const hit = resolveWalkRaycastHit(scene, state.raycaster.intersectObjects(scene.scene.children, true),
    (_, slot) => state.hands.pick(controller, slot));
  if (!hit && !state.hands.pick(controller, null) && nearCheckoutCounter(scene)) {
    confirmCheckoutInVR(scene, state);
    return;
  }
  // A hit that still ended walk mode some other way (a clasp/tip-jar flow
  // with no VR story yet) ends the session to match — picking up a case no
  // longer does this.
  if (!scene.isWalkAroundMode) requestExitVR(scene);
}

/** Lay the visitor's room over the store so that the eye it reports ends up here, facing that way. */
function standAt({ rig }: Pick<VRState, 'rig'>, eye: THREE.Matrix4, x: number, z: number, yaw: number): void {
  const e = eye.elements;
  rig.rotation.y = yaw - yawOf(eye);
  const c = Math.cos(rig.rotation.y) * FEET_PER_METRE, s = Math.sin(rig.rotation.y) * FEET_PER_METRE;
  rig.position.x = x - (e[12] * c + e[14] * s);
  rig.position.z = z - (e[14] * c - e[12] * s);
}

/**
 * Put both eyes in the store, in feet, from the poses the headset reported.
 *
 * Three can do this through a parent of the camera. But the eyes themselves
 * have no parent, so whatever asks one for its place while a frame is drawn
 * (getWorldPosition and its like) moved it back to the middle of the store.
 * And a parent that turns metres into feet shrinks the space every light's
 * falloff is worked out in. So an eye's own matrix is its place in the store,
 * and scene.camera reads the same as it does on a screen.
 */
export function placeEyes({ renderer, camera }: Pick<StoreScene, 'renderer' | 'camera'>, { rig }: Pick<VRState, 'rig'>): void {
  const head = renderer.xr.getCamera();
  rig.updateMatrixWorld();
  for (const eye of head.cameras) {
    eye.matrix.premultiply(rig.matrixWorld).decompose(eye.position, eye.quaternion, eye.scale);
    eye.scale.set(1, 1, 1);
    eye.updateMatrix();
    // The one length in a projection: where its near plane lies.
    eye.projectionMatrix.elements[14] *= FEET_PER_METRE;
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
  }
  head.matrix.copy(head.cameras[0].matrix);
  renderer.xr.updateCamera(camera);
  // Three shows layer 1 to the left eye alone and layer 2 to the right. In the
  // store layer 1 holds the signs a mirror leaves out, and both eyes read those.
  for (const eye of head.cameras) eye.layers.mask = camera.layers.mask;
}

function onXRFrame(scene: StoreScene, state: VRState, time: number, frame?: XRFrame): void {
  if (!state.session || !frame) return; // three also calls from the page's own clock, where that still runs
  if (!scene.isWalkAroundMode) { requestExitVR(scene); return; }
  // Tracking lost: three still holds the last eyes, and those have been placed already.
  const space = scene.renderer.xr.getReferenceSpace();
  if (!space || !frame.getViewerPose(space)) return;
  markUserActivity(); // nobody is away from a store they are wearing

  const eye = scene.renderer.xr.getCamera().cameras[0].matrix;
  if (state.stand) {
    standAt(state, eye, state.stand.x, state.stand.z, state.stand.yaw);
    state.stand = null;
  }
  state.rig.updateMatrixWorld();
  const { elements: here } = _vrHere.multiplyMatrices(state.rig.matrixWorld, eye);
  const x = here[12], z = here[14], facing = yawOf(_vrHere);
  const dt = Math.min(0.1, (time - state.lastTime) / 1000);
  state.lastTime = time;

  let moveX = 0, moveY = 0, turnX = 0, chooseY = 0;
  if (!state.loading) for (const src of frame.session.inputSources) {
    const gp = src.gamepad;
    if (!gp || gp.axes.length < 2) continue;
    // 'xr-standard' gamepad mapping: axes[2]/[3] are the thumbstick on any
    // controller that also has a touchpad at axes[0]/[1]; two-axis
    // controllers (stick only, no touchpad) put it at axes[0]/[1] instead.
    const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0];
    const ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1];
    if (src.handedness === 'left') {
      if (Math.abs(ax) > VR_DEADZONE) moveX = ax;
      if (Math.abs(ay) > VR_DEADZONE) moveY = ay;
    } else if (src.handedness === 'right') {
      turnX = ax;
      // Once per push, like the snap-turn, and not by a push that means a turn.
      if (Math.abs(ay) < VR_SNAP_RESET) state.chooseReady = true;
      else if (Math.abs(ay) > VR_SNAP_ENGAGE && Math.abs(ay) > Math.abs(ax) && state.chooseReady) { chooseY = ay; state.chooseReady = false; }
    }
    state.hands.read(src, chooseY);
  }

  // Snap-turn: fires once per push past VR_SNAP_ENGAGE, then waits for the
  // stick to fall back under VR_SNAP_RESET before it can fire again — the
  // hysteresis gap is what stops a held-over stick from spinning
  // continuously instead of stepping once.
  if (Math.abs(turnX) > VR_SNAP_ENGAGE) {
    if (state.snapReady) {
      const turn = -Math.sign(turnX) * VR_SNAP_TURN_RAD;
      standAt(state, eye, x, z, facing + turn); // round the visitor, not round the middle of their room
      state.heading += turn;
      state.snapReady = false;
    }
  } else if (Math.abs(turnX) < VR_SNAP_RESET) {
    state.snapReady = true;
  }

  // Locomotion: constrainWalkPosition() is the exact clamp the flat WASD/
  // gamepad walk uses (store-walk.ts / three-scene.ts animate()) — reused,
  // not forked. You set off the way you face, and keep going that way until
  // the stick is let go: a look at the shelves on either side must not steer
  // you into them.
  const walking = moveX !== 0 || moveY !== 0;
  if (walking) {
    if (!state.walking) state.heading = facing;
    const forward = _vrFwd.set(0, 0, -1).applyAxisAngle(_vrUp, state.heading);
    const right = _vrRight.set(1, 0, 0).applyAxisAngle(_vrUp, state.heading);
    const move = _vrMove.set(0, 0, 0).addScaledVector(right, moveX).addScaledVector(forward, -moveY);
    if (move.lengthSq() > 1) move.normalize();
    const stepDist = VR_WALK_SPEED * dt;
    const constrained = scene.constrainWalkPosition(
      x, z,
      x + move.x * stepDist, z + move.z * stepDist,
      scene.getStoreWidth(),
      scene.backWallZ + 1.5,
    );
    state.rig.position.x += constrained.x - x;
    state.rig.position.z += constrained.z - z;
  }
  state.walking = walking;

  placeEyes(scene, state);
  // Keep the flat walk state live for anything that reads it off-loop — e.g.
  // store-walk.ts's walkInspectSlot() snapshots currentCameraPos/yaw/pitch
  // into walkReturnPose the instant a case is picked up, so backing out of
  // the resulting flat inspect view resumes exactly where VR left off rather
  // than wherever the player was standing when the headset went on.
  scene.currentCameraPos.set(scene.camera.position.x, VR_EYE_HEIGHT_FT, scene.camera.position.z);
  scene.yaw = yawOf(scene.camera.matrixWorld);
  scene.pitch = THREE.MathUtils.clamp(_vrEuler.setFromQuaternion(scene.camera.quaternion, 'YXZ').x,
    -Math.PI / 2 + VR_PITCH_PAD, Math.PI / 2 - VR_PITCH_PAD);

  // What the flat animate() loop, asleep while renderer.setAnimationLoop owns
  // the frame (see enterVR), otherwise does: hand decoded covers to the chip,
  // ask for those of the cases in view, and keep the store going.
  const now = performance.now();
  fileDecodedCovers(state.loading ? 8 : 2);
  state.covers.begin(now);
  tickShelfVisibility(scene, now);
  scene.liveInHeadset(time, dt);

  if (!state.loading) state.hands.update(now, dt, nearCheckoutCounter(scene));

  // renderer.render() detects renderer.xr.isPresenting itself and draws both
  // eyes — see the module header for why this deliberately bypasses
  // three-scene.ts's EffectComposer chain.
  state.order.begin();
  if (state.loading) state.loading.draw(scene.renderer, scene.camera);
  else scene.renderer.render(scene.scene, scene.camera);
  state.covers.drawn();
}

function cleanupAfterSession(scene: StoreScene, state: VRState): void {
  if (!state.session) return; // stray sessionend with nothing of ours active
  state.session = null;

  scene.renderer.setAnimationLoop(null);
  scene.renderer.xr.enabled = false;
  state.covers.rest();
  stopLoading(state);
  state.hands.end();
  scene.renderer.setOpaqueSort(null!); // three's own order again; its types leave the null out
  for (const pane of state.reflections.splice(0)) pane.visible = true;

  scene.camera.position.y = VR_EYE_HEIGHT_FT;
  // WebXRManager overwrote fov/zoom from the eye projection for the
  // session's duration (see updateUserCamera in three's WebXRManager.js) —
  // restore initThree()'s PerspectiveCamera(60, ...) baseline.
  scene.camera.fov = 60;
  scene.camera.zoom = 1;
  scene.camera.rotation.order = 'YXZ';
  scene.camera.rotation.set(scene.pitch, scene.yaw, 0);
  scene.camera.updateProjectionMatrix();
  scene.currentCameraPos.copy(scene.camera.position);
  const lookDir = new THREE.Vector3(0, 0, -1).applyQuaternion(scene.camera.quaternion);
  scene.currentLookAt.copy(scene.camera.position).add(lookDir);

  // Resumes the render-on-demand rAF chain exactly like coming back from
  // playback or the screensaver — the same seam, not a VR-specific fork.
  scene.resumeRendering();
  setVRButtonEnabled(true);
  scene.onConsoleLog('[System] Exited VR.', 'system');

  // issue #97: a VR checkout confirm stashes its completion here (see
  // confirmCheckoutInVR) so the sale — and the playback it starts — lands
  // only once the flat camera above is fully restored, never while VR was
  // still presenting. Every OTHER way of leaving VR (grip/Back, the headset's
  // own exit, walking away and picking something else) leaves this null.
  const onExited = state.onExited;
  state.onExited = null;
  onExited?.();
}

/**
 * Tear down any active VR session and release DOM affordances on StoreScene disposal.
 * Called from StoreScene.destroy().
 */
export function disposeVR(scene: StoreScene): void {
  disposedScenes.add(scene);
  const state = vrStates.get(scene);
  if (state) {
    if (state.session) {
      void state.session.end().catch(() => { /* already dead — nothing to clean up */ });
      state.session = null;
      state.covers.rest();
      stopLoading(state);
    }
    state.hands.dispose();
    state.probes?.dispose();
    vrStates.delete(scene);
  }
  try {
    if (scene.renderer?.xr) {
      scene.renderer.setAnimationLoop(null);
      scene.renderer.xr.enabled = false;
    }
  } catch {
    /* ignore renderer disposal errors */
  }
  const btn = document.getElementById('walk-vr-enter') as HTMLButtonElement | null;
  if (btn) {
    btn.hidden = true; // until the next store is open
    btn.onclick = null;
  }
  setVRButtonEnabled(true);
}
