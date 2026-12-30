// What a headset's visitor does with their hands: point at a case, take it off the
// shelf to read, turn it over, then keep it for the counter or put it back.
//
//   Trigger        takes the case pointed at; with one in that hand, keeps it
//   Grip           the same, for as long as it is squeezed: let go and it goes back
//   A, or X        turns it over
//   B, or Y        puts it back; then the one being carried; then leaves the headset view
//   Right stick    up and down: another episode or service, printed on the back
//
// The same buttons talk to the clerk: point at her when she is close, answer with the
// trigger or A/X, choose with the stick, and B says goodbye.
//
// The case held up is the pair of the screen's inspect view (store-inspect.ts), so it
// wears the same cover and the same printed back. What is kept moves to the other hand
// (carried-tapes.ts) and leaves this one free to point.
import * as THREE from 'three';
import type { Movie } from './jellyfin';
import type { ClerkInteraction } from './clerk-interaction';
import type { CarryPose } from './carried-tapes';
import type { MovieSlot } from './store-layout';
import type { StoreScene } from './three-scene';
import { CASE_DEPTH, CASE_HEIGHT, CASE_WIDTH, getRentalCaseDepth, rentalBoxHeight } from './video-case';
import { ownCaseDims } from './own-case';
import { STREAMING_PAIR_X } from './streaming-case-pose';
import { moveSeriesEpisodeSelection } from './store-nav';
import { clearHeadsetCheckout, takeTapeIntoCarry } from './store-checkout';
import { rentalWatchlist } from './rental-watchlist';
import {
  cancelStreamingServiceChoice, carryChosenService, clearStreamingCheckoutMovie, getStreamingCheckoutMovie,
  getStreamingChoiceState, isStreamingChoiceActive, startStreamingServiceChoice, stepStreamingServiceChoice,
} from './streaming-checkout';
import { getJellyseerrConfig, isDiscoveryRequested } from './jellyseerr';
import { isRequestTitle } from './request-title';
import { recordInspect } from './clerk-recommend';
import { echoClerkToasts, showClerkToast } from './clerk-toast';
import { retailAudio } from './audio';
import { CASE_EULER_ORDER } from './scene-shared';
import { VRSign, type SignRow } from './vr-sign';

const METRES = 0.3048;
/** Feet a hand can reach along its ray: the same as a click in walk mode. */
const REACH = 14;
/** A headset's picture is coarser than eyes: what is held up to read is a little larger than life. */
const HELD_SIZE = 1.25;
/** Feet from where a hand points from to the middle of a case held by its lower edge, leaning back to be read. */
const HOLD_AT = new THREE.Vector3(0, 0.32, -0.27);
const HOLD_LEAN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.6);
const TO_HAND_MS = 320, TO_SHELF_MS = 420;
/** How long a carried case needs to fly home (carried-tapes.ts). */
const CARRIED_HOME_MS = 700;
/** How long the case a visitor has been led to stands out of its row. */
const SHOWN_MS = 7000;

interface Hand {
  ray: THREE.Object3D; // where it is and points, in the visitor's own room
  source: XRInputSource | null;
  beam: THREE.Group;
  thread: THREE.Object3D;
  aimed: MovieSlot | null;
  far: number;
  clerk: boolean; // points at her, and she is close enough to talk to
  turnDown: boolean; // buttons, as they were a frame ago
  backDown: boolean;
}

interface Held {
  hand: Hand | null; // null: on its way back to the shelf
  slot: MovieSlot;
  movie: Movie;
  squeezed: boolean;
  since: number;
  from: THREE.Vector3;
  fromTurn: THREE.Quaternion;
  fromSize: number;
}

const TALK: SignRow[] = [{ key: 'TRIGGER', text: 'TALK TO THE CLERK' }], CHECK_OUT: SignRow[] = [{ key: 'TRIGGER', text: 'CHECK OUT' }];
const WATCH_NOW: SignRow[] = [{ key: '▶', text: 'CHECK OUT' }, { key: ' ', text: 'SAVE TO PLEX PLAYLIST' }];
const WATCH_LATER: SignRow[] = [{ key: ' ', text: 'CHECK OUT' }, { key: '▶', text: 'SAVE TO PLEX PLAYLIST' }];
const _at = new THREE.Vector3(), _turn = new THREE.Quaternion(), _over = new THREE.Quaternion();
const _origin = new THREE.Vector3(), _way = new THREE.Vector3();
const _matrix = new THREE.Matrix4(), _euler = new THREE.Euler(0, 0, 0, CASE_EULER_ORDER);
const UP = new THREE.Vector3(0, 1, 0);

/** Where a case with its own cover stands on its shelf. */
export function slotFrontPose(slot: MovieSlot): CarryPose {
  const cos = Math.cos(slot.currentRotY), sin = Math.sin(slot.currentRotY);
  return {
    x: slot.currentX + slot.frontX * cos + slot.frontZ * sin, y: slot.currentY, z: slot.currentZ - slot.frontX * sin + slot.frontZ * cos,
    rotY: slot.frontRotY + slot.currentRotY, rotX: slot.currentRotX,
  };
}

/**
 * The case a hand points at: the nearest along its way, of those with their cover to the
 * visitor. Measured where cases rest, so that one which stands out because it is pointed
 * at does not thereby slip off the ray. `hit.far` becomes the distance.
 */
export function caseAlong(origin: THREE.Vector3, way: THREE.Vector3, slots: Iterable<MovieSlot>, reach: number, hit: { far: number }): MovieSlot | null {
  let found: MovieSlot | null = null, best = reach;
  for (const slot of slots) {
    if (slot.hidden || slot.taken) continue;
    const dx = slot.restingX - origin.x, dy = slot.restingY - origin.y, dz = slot.restingZ - origin.z;
    const along = dx * way.x + dy * way.y + dz * way.z;
    if (along <= 0 || along > best + 0.5 || dx * dx + dy * dy + dz * dz - along * along > 0.36) continue;
    const sin = Math.sin(slot.restingRotY), cos = Math.cos(slot.restingRotY);
    const towards = way.x * sin + way.z * cos;
    if (towards > -0.05) continue; // its back or its edge: the far side of a shelf
    const size = slot.movie.game ? ownCaseDims(slot.movie) : undefined;
    // Where the ray crosses the front, in the case's own measures.
    const far = ((dx * sin + dz * cos) + slot.depth) / towards;
    if (far <= 0 || far >= best) continue;
    const across = (way.x * far - dx) * cos - (way.z * far - dz) * sin, up = way.y * far - dy;
    if (Math.abs(across) > (size?.w ?? CASE_WIDTH) / 2 + 0.03 || Math.abs(up) > (size?.h ?? CASE_HEIGHT) / 2 + 0.05) continue;
    best = far;
    found = slot;
  }
  hit.far = best;
  return found;
}

/** A fine thread of light out of the hand, and a bead to say where the hand is. */
function makeBeam(material: THREE.Material): { beam: THREE.Group; thread: THREE.Mesh } {
  const glow = (geometry: THREE.BufferGeometry, strength: (z: number) => number) => {
    const { position } = geometry.attributes, colors = new Float32Array(position.count * 4).fill(1);
    for (let i = 0; i < position.count; i++) colors[i * 4 + 3] = strength(position.getZ(i));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.raycast = () => {};
    mesh.renderOrder = 965;
    return mesh;
  };
  const thread = glow(new THREE.CylinderGeometry(0.0007, 0.0024, 1, 6, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5), z => 0.85 * (1 + z) ** 1.5);
  const beam = new THREE.Group();
  beam.add(thread, glow(new THREE.SphereGeometry(0.007, 12, 8), () => 0.9));
  beam.visible = false;
  return { beam, thread };
}

export class VRHands {
  private readonly hands: Hand[];
  private readonly body = new THREE.Group();
  private readonly glow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false });
  private readonly hint = new VRSign(0.62, 640);
  private readonly notice = new VRSign(1.1, 1100);
  private readonly stack = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
  private readonly away = new Set<MovieSlot>();
  private homing: { slot: MovieSlot; at: number }[] = [];
  private held: Held | null = null;
  private last: Hand | null = null; // took a case last: the other one has the stack
  private turned = 0;
  private tall = 0; // the case held up, or the taller of the pair
  private frame = 0;
  private noticeUntil = 0;
  private dialogue: ReturnType<ClerkInteraction['card']> = null;
  private paying = false; // at the counter with a film: the trigger is for that
  private counterFilm: Movie | null = null;
  private save: ReturnType<typeof rentalWatchlist> = null;
  private later = false;
  private saving: Promise<void> | null = null;
  private guide: MovieSlot | null = null;
  private guideUntil = 0;
  private shown: MovieSlot | null = null; // the visitor has just been led to it
  private shownUntil = 0;
  private hung = false;
  private putBackAt = -Infinity;
  private printed: { movie?: Movie; source?: XRInputSource | null; squeezed?: boolean; choosing?: boolean; over?: boolean; ordered?: boolean } = {};

  /** `leave` ends the visit: nothing is held any more and the visitor still asks to go back. */
  constructor(private readonly scene: StoreScene, rays: THREE.Object3D[], private readonly leave: () => void,
    private readonly checkout?: () => void) {
    this.hands = rays.map(ray => {
      const hand: Hand = { ray, source: null, ...makeBeam(this.glow), aimed: null, far: 0, clerk: false, turnDown: false, backDown: false };
      ray.add(hand.beam);
      const on = ray as unknown as THREE.EventDispatcher<Record<string, { data?: XRInputSource }>>;
      on.addEventListener('connected', event => { hand.source = event.data ?? null; });
      on.addEventListener('disconnected', () => { hand.source = null; hand.aimed = null; hand.clerk = false; });
      on.addEventListener('squeezestart', () => this.squeeze(hand));
      on.addEventListener('squeezeend', () => { if (this.held?.hand === hand && this.held.squeezed) this.putBack(); });
      return hand;
    });
    this.body.visible = false;
    this.notice.mesh.material.depthTest = false; // nose to a shelf, it would hang inside it
  }

  /** A film is up to be read, and not yet kept. */
  get holding(): boolean { return !!this.held?.hand; }

  /** The headset goes on. */
  begin(): void {
    const { scene } = this;
    scene.scene.add(this.body, this.hint.mesh, this.notice.mesh);
    scene.ensureCarried().wearCovers(true);
    echoClerkToasts((text, ms, speaker) => this.say(text.replace(/\s*\(R returns[^)]*\)/, ''), ms, speaker));
  }

  /** The headset comes off: the screen shows every case on its shelf, and the store's copies in the corner. */
  end(): void {
    const { scene } = this;
    echoClerkToasts(null);
    this.resetRegister();
    if (this.held) this.land();
    for (const slot of this.away) this.stand(slot);
    this.homing = [];
    this.reachFor(null);
    for (const hand of this.hands) { hand.aimed = null; hand.clerk = hand.beam.visible = false; }
    this.stopGuide();
    scene.clerk?.talk?.leave();
    this.shown = null;
    this.hint.mesh.visible = this.notice.mesh.visible = false;
    this.noticeUntil = 0;
    this.last = null;
    for (const mesh of [scene.heroFrontMesh, scene.heroBackMesh]) if (mesh) scene.scene.add(mesh);
    scene.hideHeroCases();
    scene.heroMovieId = null; // the printed faces show what was held last: the screen draws its own
    scene.carried?.wearCovers(false);
  }

  /** The store is in front of the visitor: what the controllers do, as the screen's walk mode has it in its corner. */
  greet(): void {
    this.notice.print([{ key: 'LEFT STICK', text: 'WALK' }, { key: 'RIGHT STICK', text: 'TURN' },
      { key: 'TRIGGER', text: 'PICK UP A MOVIE' }, { key: 'B', text: 'LEAVE' }]);
    this.noticeUntil = performance.now() + 9000;
  }

  /** Everything the hands may show, for its programs to be prepared before it is needed. */
  drawables(): THREE.Object3D[] {
    const found: THREE.Object3D[] = [this.hint.mesh, this.notice.mesh];
    for (const { beam } of this.hands) found.push(...beam.children);
    return found;
  }

  /** The trigger, for a hand that has a case up already, and for talking. False when it has something else to do. */
  trigger(ray: THREE.Object3D): boolean {
    if (this.scene.checkoutRunning || this.saving) return true;
    const talk = this.scene.clerk?.talk, hand = this.hands.find(h => h.ray === ray);
    if (this.held?.hand && this.held.hand === hand) { this.keep(); return true; }
    if (talk?.isChatting()) { talk.answer(); return true; }
    if (this.paying && this.save && !this.holding) { this.confirmRegister(); return true; }
    if (!hand?.clerk || !talk) return false;
    this.noticeUntil = 0;
    talk.openAtCounter();
    return true;
  }

  /** Stand beside the cover, leaving the visitor a clear line to reach it. */
  guideTo(slot: MovieSlot): boolean {
    const { clerk } = this.scene;
    if (!clerk || slot.taken || slot.hidden) return false;
    const { restingX: x, restingZ: z, restingRotY: yaw } = slot;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    for (const offset of [1.65, -1.65]) {
      const dx = sin * 2.2 + cos * offset, dz = cos * 2.2 - sin * offset;
      if (!clerk.goTo(x + dx, z + dz, Math.atan2(-dx, -dz), true)) continue;
      this.guide = slot;
      this.guideUntil = performance.now() + 90000;
      this.shown = null;
      this.say('Right this way.', 3200, 'CLERK');
      return true;
    }
    return false;
  }

  private stopGuide(): void {
    if (!this.guide) return;
    this.guide = null;
    this.noticeUntil = 0;
    this.scene.clerk?.releaseFromRegister();
  }

  private guideVisitor(now: number, slot: MovieSlot): void {
    const { clerk, camera, slotsByPosition } = this.scene;
    if (!clerk || slot.hidden || slot.taken || slotsByPosition.get(slot.key) !== slot || now >= this.guideUntil) {
      this.stopGuide();
      return;
    }
    if (!clerk.hasArrived()) return;
    const dx = camera.position.x - slot.restingX, dz = camera.position.z - slot.restingZ;
    if (dx * dx + dz * dz > 64) return;
    this.stopGuide();
    this.shown = slot;
    this.shownUntil = now + SHOWN_MS;
    this.say(slot.movie.title, 3500, 'CLERK');
  }

  /** The trigger, for an empty hand: what it points at, else what its ray met. */
  pick(ray: THREE.Object3D, met: MovieSlot | null): boolean {
    const hand = this.hands.find(h => h.ray === ray), slot = hand?.aimed ?? met;
    if (!hand || !slot) return false;
    this.take(hand, slot, false);
    return true;
  }

  /** Take a case off its shelf, to look at. */
  private take(hand: Hand, slot: MovieSlot, squeezed: boolean): void {
    const { scene } = this, { movie } = slot;
    if (slot.taken) { this.refuse(`You already have "${movie.title}" in your hands, hon.`); return; }
    this.stopGuide();
    if (this.holding) this.putBack(); // from the other hand
    if (this.held) this.land();
    if (!scene.heroFrontMesh) scene.ensureHeroCases(movie);
    this.body.add(scene.heroFrontMesh!, scene.heroBackMesh!);
    scene.caseInHand = movie;
    scene.isFlipped = scene.heroSpine = false;
    scene.heroFace = 0;
    scene.selectedBackCoverRegionIdx = -1;
    scene.highlightedBackRegionName = '';
    scene.heroMovieId = null;
    scene.ensureHeroCases(movie);
    this.dress(movie);
    const { x, y, z, rotY, rotX } = slotFrontPose(slot);
    this.held = {
      hand, slot, movie, squeezed, since: performance.now(), fromSize: 1,
      from: new THREE.Vector3(x, y, z), fromTurn: new THREE.Quaternion().setFromEuler(_euler.set(rotX ?? 0, rotY, 0)),
    };
    this.turned = this.noticeUntil = 0;
    this.last = hand;
    slot.taken = true;
    this.away.add(slot);
    this.redraw(slot);
    this.pulse(hand, 0.5, 40);
    retailAudio.playBoxPickup();
    recordInspect(movie);
    scene.onConsoleLog(`[System] Looking at "${movie.title}".`, 'system');
  }

  /** The buttons and the right stick, once a frame for every controller. */
  read(source: XRInputSource, stickY: number): void {
    const hand = this.hands.find(h => h.source === source), buttons = source.gamepad?.buttons;
    if (!hand || !buttons) return;
    const turn = !!buttons[4]?.pressed, back = !!buttons[5]?.pressed;
    if (turn && !hand.turnDown && !this.scene.checkoutRunning && !this.saving) {
      const talk = this.scene.clerk?.talk;
      if (!this.holding && talk?.isChatting()) talk.answer();
      else if (this.paying && !this.holding) this.confirmRegister();
      else this.turnOver();
    }
    if (back && !hand.backDown) this.back();
    hand.turnDown = turn;
    hand.backDown = back;
    if (source.handedness === 'right' && stickY !== 0) this.choose(Math.sign(stickY));
  }

  /** After the eyes have been placed and before the store is drawn. */
  update(now: number, dt: number, atCounter: boolean): void {
    this.frame++;
    this.paying = atCounter && !this.holding && !this.scene.checkoutRunning && !!this.scene.carried?.count;
    const counterFilm = this.paying ? this.scene.carried!.topMovie() : null;
    if (!this.saving && counterFilm !== this.counterFilm) {
      this.counterFilm = counterFilm;
      this.save = counterFilm ? rentalWatchlist(counterFilm) : null;
      this.later = false;
      if (counterFilm) this.noticeUntil = 0;
    }
    const [one, two] = this.hands, busy = this.held?.hand ?? this.last ?? one, other = busy === one ? two : one;
    this.point(one, this.frame % 4 === 0); // twenty times a second is plenty, one hand at a time
    this.point(two, this.frame % 4 === 2);
    if (this.guide) this.guideVisitor(now, this.guide);
    if (this.shown && (now > this.shownUntil || this.held)) this.shown = null;
    this.reachFor(this.shown ?? one.aimed ?? two.aimed);
    this.holdUp(now, dt);
    while (this.homing.length && now >= this.homing[0].at) this.stand(this.homing.shift()!.slot);
    const spare = !!other.source && other.ray.visible;
    if (spare) this.poseIn(other, this.stack.at, this.stack.turn);
    this.scene.carried?.update(now, 0, 0, 0, spare ? this.stack : null);
    this.hang(now, dt);
  }

  private resetRegister(): void {
    this.saving = null;
    this.counterFilm = null;
    this.save = null;
    this.paying = this.later = false;
  }

  private confirmRegister(): void {
    if (!this.paying || this.saving || this.scene.checkoutRunning ||
        !this.counterFilm || this.scene.carried?.topMovie() !== this.counterFilm) return;
    if (!this.later || !this.save) { this.checkout?.(); return; }
    const save = this.saving = this.save();
    this.say('Saving to Plex…', Infinity);
    void save.then(() => {
      if (this.saving !== save) return; // the headset came off
      if (this.scene.carried?.topMovie() === this.counterFilm) this.returnCarried(false);
      this.resetRegister();
      this.say('Saved to Halcyon Watchlist in Plex Playlists.');
    }, () => {
      if (this.saving !== save) return;
      this.saving = null;
      this.say('Plex could not confirm the save. Check the playlist or try again.');
    });
  }

  /** A few words in front of the visitor. */
  say(text: string, ms = 4200, speaker?: string): void {
    this.dialogue = null;
    if (speaker === 'CLERK') this.notice.print(undefined, text);
    else this.notice.print([{ key: speaker, text }]);
    this.noticeUntil = performance.now() + Math.max(ms, 3200);
  }

  dispose(): void {
    this.resetRegister();
    echoClerkToasts(null);
    this.hint.dispose();
    this.notice.dispose();
    this.glow.dispose();
    this.body.removeFromParent();
    for (const { beam } of this.hands) {
      beam.removeFromParent();
      for (const mesh of beam.children) (mesh as THREE.Mesh).geometry.dispose();
    }
  }

  private point(hand: Hand, look: boolean): void {
    const free = !this.scene.checkoutRunning && !this.saving && hand.ray.visible && !!hand.source && this.held?.hand !== hand;
    hand.beam.visible = free && hand.source!.targetRayMode === 'tracked-pointer';
    if (!free) { hand.aimed = null; hand.clerk = false; return; }
    if (!look) return;
    const before = hand.aimed;
    _way.set(0, 0, -1).applyMatrix4(_matrix.extractRotation(hand.ray.matrixWorld));
    hand.aimed = caseAlong(_origin.setFromMatrixPosition(hand.ray.matrixWorld), _way, this.scene.slotsByPosition.values(), REACH, hand);
    this.meetClerk(hand);
    hand.thread.scale.z = (hand.aimed || hand.clerk ? Math.max(0.5, hand.far) : 4) * METRES;
    if (hand.aimed && hand.aimed !== before) this.pulse(hand, 0.15, 10);
  }

  /** The ray in `_origin` and `_way` ends at the clerk when she stands in it, ready to talk. */
  private meetClerk(hand: Hand): void {
    const { clerk } = this.scene;
    hand.clerk = false;
    if (this.paying || this.guide || this.holding || !clerk?.talk?.canStart()) return;
    const flat = Math.hypot(_way.x, _way.z), dx = clerk.spot.x - _origin.x, dz = clerk.spot.z - _origin.z;
    const along = (dx * _way.x + dz * _way.z) / Math.max(flat, 1e-3), aside = Math.abs(dx * _way.z - dz * _way.x) / Math.max(flat, 1e-3);
    const height = _origin.y + _way.y * along / Math.max(flat, 1e-3), far = along / Math.max(flat, 1e-3);
    if (along <= 0 || aside > 0.9 || height < 0 || height > 6.2 || (hand.aimed && hand.far < far)) return;
    hand.clerk = true;
    hand.aimed = null;
    hand.far = far;
  }

  /** The case pointed at stands out of its row, like the one a screen has selected. */
  private reachFor(slot: MovieSlot | null): void {
    const { scene } = this, before = scene.reachedSlotKey;
    if (before === (slot?.key ?? null)) return;
    scene.reachedSlotKey = slot?.key ?? null;
    for (const key of [before, scene.reachedSlotKey]) {
      const one = key && scene.slotsByPosition.get(key);
      if (one) scene.dirtySlots.add(one);
    }
  }

  private squeeze(hand: Hand): void {
    if (this.scene.checkoutRunning || this.saving || this.scene.clerk?.isChatting()) return;
    if (this.held?.hand === hand) { this.held.squeezed = true; return; }
    if (hand.aimed) { this.take(hand, hand.aimed, true); return; }
    if ((hand.source?.gamepad?.buttons.length ?? 0) < 6) this.back(); // no B or Y on it
  }

  private back(): void {
    const now = performance.now(), talk = this.scene.clerk?.talk;
    if (this.saving) return;
    if (this.scene.checkoutRunning) {
      clearHeadsetCheckout(this.scene);
      this.putBackAt = now;
      return;
    }
    if (this.holding) this.putBack();
    else if (talk?.isChatting()) talk.leave();
    else if (this.guide) this.stopGuide();
    else if (this.scene.carried?.count) this.returnCarried(true);
    else if (now - this.putBackAt > 900) this.leave(); // not the second half of a double press
    this.putBackAt = now;
  }

  private turnOver(): void {
    const { scene } = this, movie = this.holding ? this.held!.movie : null;
    if (!movie) return;
    if (isStreamingChoiceActive(movie)) cancelStreamingServiceChoice(scene); // turns it too
    else scene.isFlipped = !scene.isFlipped;
    scene.heroFace = scene.isFlipped ? 2 : 0;
    retailAudio.playBoxFlip();
  }

  private choose(dir: number): void {
    if (this.saving || this.scene.checkoutRunning) return;
    if (!this.holding) {
      if (this.scene.clerk?.isChatting()) this.scene.clerk.talk!.mark(dir);
      else if (this.paying && this.save) {
        this.later = dir > 0;
        this.noticeUntil = 0;
      }
      return;
    }
    if (isStreamingChoiceActive(this.held!.movie)) stepStreamingServiceChoice(this.scene, dir);
    else moveSeriesEpisodeSelection(this.scene, dir);
  }

  /** On to the other hand, for the counter. */
  private keep(): void {
    const { scene } = this, { movie, slot } = this.held!;
    if (this.notStocked(movie)) return;
    if (movie.streaming && !isStreamingChoiceActive(movie)) {
      if (!startStreamingServiceChoice(scene, movie)) { retailAudio.playDenyBuzz(); return; }
      // More than one: they are printed on the back now, and the next pull takes the one marked.
      if (getStreamingChoiceState(scene)!.services.length > 1) return;
    }
    // One film at a time is the house rule, and the one carried so far makes way.
    const { carried } = scene;
    if (carried?.capacity === 1 && carried.count === 1) this.returnCarried(false);
    _euler.setFromQuaternion(this.body.quaternion);
    const { x, y, z } = this.body.position, from: CarryPose = { x, y, z, rotX: _euler.x, rotY: _euler.y };
    const episode = scene.getSelectedEpisode();
    if (!(movie.streaming ? carryChosenService(scene, slot.key, from) : takeTapeIntoCarry(scene, movie, slot, from))) return;
    scene.keptEpisode = episode && { seriesId: movie.id, episode };
    this.lower();
    this.say(`"${movie.title}" is yours. Take it to the counter and pull the trigger there.`);
  }

  /** A case that only stands for a film: ask for a copy, or say why there is none. */
  private notStocked(movie: Movie): boolean {
    if (movie.streaming || !(movie.comingSoon || movie.discovery || movie.collectionGap)) return false;
    if (this.canOrder(movie)) { void this.scene.orderTitle(movie); return true; }
    this.refuse(this.ordered(movie) ? `"${movie.title}" is already on order, hon — it should be in soon.`
      : `"${movie.title}" isn't in stock, hon.`);
    return true;
  }

  private ordered(movie: Movie): boolean {
    return !!movie.comingSoon || !!movie.discoveryRequested || isDiscoveryRequested(movie.tmdbId);
  }

  private canOrder(movie: Movie): boolean {
    return !this.ordered(movie) && isRequestTitle(movie, getJellyseerrConfig() !== null);
  }

  private refuse(why: string): void {
    retailAudio.playDenyBuzz();
    showClerkToast(why);
  }

  /** Back to the shelf it came from. */
  private putBack(): void {
    const held = this.held!;
    if (isStreamingChoiceActive(held.movie)) cancelStreamingServiceChoice(this.scene);
    this.pulse(held.hand!, 0.3, 25);
    held.hand = null;
    held.since = performance.now();
    held.from.copy(this.body.position);
    held.fromTurn.copy(this.body.quaternion);
    held.fromSize = this.body.scale.x;
    this.hint.mesh.visible = false;
    retailAudio.playBoxPickup();
  }

  private returnCarried(tell: boolean): void {
    const { scene } = this, carried = scene.carried!, movie = carried.topMovie()!, key = carried.topSlotKey();
    const slot = key ? scene.slotsByPosition.get(key) : undefined, home = slot?.movie.id === movie.id ? slot : null;
    carried.putBackTop(home && slotFrontPose(home), performance.now());
    if (getStreamingCheckoutMovie(scene) === movie) clearStreamingCheckoutMovie(scene);
    if (home) this.homing.push({ slot: home, at: performance.now() + CARRIED_HOME_MS });
    retailAudio.playBoxPickup();
    if (tell) this.say(`"${movie.title}" goes back on its shelf.`);
  }

  /** The case has reached its shelf, or has to be there now. */
  private land(): void {
    const { slot } = this.held!;
    this.lower();
    this.stand(slot);
  }

  /** Nothing is held up any more. */
  private lower(): void {
    const { scene } = this;
    if (this.held && isStreamingChoiceActive(this.held.movie)) cancelStreamingServiceChoice(scene);
    this.held = null;
    this.body.visible = this.hint.mesh.visible = false;
    scene.caseInHand = null;
    scene.isFlipped = false;
    scene.heroFace = 0;
  }

  /** Its own case is on the shelf again. */
  private stand(slot: MovieSlot): void {
    slot.taken = false;
    this.away.delete(slot);
    this.redraw(slot);
  }

  private redraw(slot: MovieSlot): void {
    if (this.scene.slotsByPosition.get(slot.key) !== slot) return; // the shelf has been restocked meanwhile
    slot.needsInitialMatrixUpdate = true;
    this.scene.dirtySlots.add(slot);
  }

  /** A streaming title is a cover with the store's copy behind it, like two cards in one hand. */
  private dress(movie: Movie): void {
    const front = this.scene.heroFrontMesh!, back = this.scene.heroBackMesh!, pair = !!movie.streaming, size = ownCaseDims(movie);
    const apart = pair ? ((size?.d ?? CASE_DEPTH) + getRentalCaseDepth()) / 4 + 0.007 : 0;
    this.tall = Math.max(size?.h ?? CASE_HEIGHT, pair ? rentalBoxHeight() : 0);
    front.position.set(pair ? STREAMING_PAIR_X : 0, 0, apart);
    back.position.set(-STREAMING_PAIR_X, 0, -apart);
    for (const mesh of [front, back]) { mesh.rotation.set(0, 0, 0); mesh.scale.setScalar(1); }
    front.visible = true;
    back.visible = pair;
  }

  private holdUp(now: number, dt: number): void {
    const { held, body } = this;
    if (!held) return;
    const time = Math.min(1, (now - held.since) / (held.hand ? TO_HAND_MS : TO_SHELF_MS)), k = time * time * (3 - 2 * time);
    let size = HELD_SIZE;
    if (held.hand) this.poseIn(held.hand, _at, _turn);
    else {
      const { x, y, z, rotY, rotX } = slotFrontPose(held.slot);
      _at.set(x, y, z);
      _turn.setFromEuler(_euler.set(rotX ?? 0, rotY, 0));
      size = 1;
    }
    if (held.hand) {
      this.print(held, held.hand);
      const { mesh } = this.hint;
      mesh.visible = time === 1;
      mesh.quaternion.copy(_turn);
      mesh.position.set(0, -HELD_SIZE * this.tall / 2 - this.hint.height / 2 - 0.02, 0.03).applyQuaternion(_turn).add(_at);
      this.turned += ((this.scene.isFlipped ? Math.PI : 0) - this.turned) * (1 - Math.exp(-11 * dt));
      _turn.multiply(_over.setFromAxisAngle(UP, this.turned));
    }
    body.visible = true;
    body.position.lerpVectors(held.from, _at, k);
    body.quaternion.slerpQuaternions(held.fromTurn, _turn, k);
    body.scale.setScalar(held.fromSize + (size - held.fromSize) * k);
    if (!held.hand && time === 1) this.land();
  }

  /** What the buttons do with this case, under it. */
  private print({ movie, squeezed }: Held, { source }: Hand): void {
    const choosing = isStreamingChoiceActive(movie), said = this.printed;
    if (said.movie === movie && said.source === source && said.squeezed === squeezed && said.choosing === choosing
      && said.over === this.scene.isFlipped && said.ordered === !!movie.discoveryRequested) return;
    this.printed = { movie, source, squeezed, choosing, over: this.scene.isFlipped, ordered: !!movie.discoveryRequested };
    const left = source?.handedness === 'left', rows: SignRow[] = [];
    const absent = !movie.streaming && !!(movie.comingSoon || movie.discovery || movie.collectionGap);
    if (absent && !this.canOrder(movie)) rows.push({ text: this.ordered(movie) ? 'ON ORDER, IN SOON' : 'NOT IN STOCK' });
    else rows.push({ key: 'TRIGGER', text: choosing ? 'TAKE THIS ONE' : absent ? 'ORDER IT' : 'KEEP IT' });
    if (choosing || (movie.isSeries && !movie.streaming && this.scene.isFlipped)) rows.push({ key: 'STICK', text: choosing ? 'OTHER SERVICE' : 'OTHER EPISODE' });
    if ((source?.gamepad?.buttons.length ?? 0) > 4) rows.push({ key: left ? 'X' : 'A', text: 'TURN IT OVER' });
    if (squeezed) rows.push({ key: 'LET GO', text: 'PUT IT BACK' });
    else if ((source?.gamepad?.buttons.length ?? 0) > 5) rows.push({ key: left ? 'Y' : 'B', text: 'PUT IT BACK' });
    this.hint.print(rows);
  }

  private poseIn(hand: Hand, at: THREE.Vector3, turn: THREE.Quaternion): void {
    turn.setFromRotationMatrix(_matrix.extractRotation(hand.ray.matrixWorld));
    at.copy(HOLD_AT).applyQuaternion(turn).add(_origin.setFromMatrixPosition(hand.ray.matrixWorld));
    turn.multiply(HOLD_LEAN);
  }

  /** The notice hangs below the visitor's eyes, clear of the clerk's face, and comes along when they turn away. */
  private hang(now: number, dt: number): void {
    const { mesh } = this.notice, { camera, yaw, clerk } = this.scene, [one, two] = this.hands;
    if (this.scene.checkoutRunning) { mesh.visible = this.hung = false; return; }
    const card = clerk?.talk?.card();
    if (card) {
      if (card !== this.dialogue) {
        this.notice.print(card.answers.map((text, i) => ({ key: i === card.marked ? '▶' : ' ', text })), card.speech);
        this.dialogue = card;
      }
    } else if (now >= this.noticeUntil) {
      this.dialogue = null;
      if (!this.holding && (one.clerk || two.clerk)) this.notice.print(TALK);
      else if (this.paying) this.notice.print(this.save ? (this.later ? WATCH_LATER : WATCH_NOW) : CHECK_OUT);
      else { mesh.visible = this.hung = false; return; }
    }
    const { x, y, z } = camera.position;
    if (clerk) {
      const dx = clerk.spot.x - x, dz = clerk.spot.z - z;
      const forward = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
      this.notice.aim(forward > 0 ? (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / forward : 0);
    }
    _at.set(x - Math.sin(yaw) * 1.7, y - 0.55 - this.notice.height / 2, z - Math.cos(yaw) * 1.7);
    mesh.position.lerp(_at, this.hung ? 1 - Math.exp(-5 * dt) : 1).y = _at.y; // a longer card must not start in her face
    mesh.quaternion.setFromEuler(_euler.set(-0.25, Math.atan2(x - mesh.position.x, z - mesh.position.z), 0));
    mesh.visible = this.hung = true;
  }

  private pulse(hand: Hand, strength: number, ms: number): void {
    const motor = (hand.source?.gamepad as unknown as { hapticActuators?: { pulse?(value: number, ms: number): Promise<unknown> }[] } | undefined)?.hapticActuators?.[0];
    motor?.pulse?.(strength, ms)?.catch?.(() => {});
  }
}
