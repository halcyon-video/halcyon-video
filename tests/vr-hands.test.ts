// A headset's hands: which case they point at, and what becomes of one that is
// kept, returned or cannot be carried at all.
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { closeStoreModules, loadStoreModule, page } from './scene-modules.ts';

globalThis.getComputedStyle ??= (() => ({ getPropertyValue: () => '' })) as any; // the signs ask for the page's type
const { VRHands, caseAlong } = await loadStoreModule('vr-hands');
const { CarriedTapes } = await loadStoreModule('carried-tapes');
const checkout = await loadStoreModule('store-checkout');
const { getStreamingCheckoutMovie } = await loadStoreModule('streaming-checkout');
after(closeStoreModules);
beforeEach(() => page.storage.clear());

const film = (id: string, more = {}) => ({ id, title: `Film ${id}`, genres: [], year: 1994, duration: '', rating: '', overview: '', director: '', actors: [], localPath: '', libraryName: 'Movies', ...more });
const slot = (key: string, movie: object, x = 0, y = 4, z = 0, rotY = 0) => ({ key, movie, hidden: false, depth: 0.045,
  restingX: x, restingY: y, restingZ: z, restingRotY: rotY, currentX: x, currentY: y, currentZ: z, currentRotY: rotY, currentRotX: 0, frontX: 0, frontZ: 0, frontRotY: 0 }) as any;
const ahead = new THREE.Vector3(0, 0, -1), eye = new THREE.Vector3(0, 4, 5), hit = { far: 0 };

test('a hand points at the nearest case that shows it its cover', () => {
  const near = slot('near', film('1')), behind = slot('behind', film('2'), 0, 4, -2), aside = slot('aside', film('3'), 0.6);
  assert.equal(caseAlong(eye, ahead, [behind, aside, near], 14, hit), near);
  assert.ok(Math.abs(hit.far - 4.955) < 1e-3, `its front is ${hit.far} ft off`);
  assert.equal(caseAlong(eye, ahead, [slot('far side', film('4'), 0, 4, 0, Math.PI)], 14, hit), null, 'the far side of a shelf');
  assert.equal(caseAlong(eye, ahead, [slot('far', film('5'), 0, 4, -12)], 14, hit), null, 'out of reach');
  assert.equal(caseAlong(eye, ahead, [{ ...near, taken: true }, { ...near, hidden: true }], 14, hit), null, 'nothing stands there');
});

/** A store with two hands in it, and only as much around them as they touch. */
function store(...slots: any[]) {
  const said: string[] = [];
  const mesh = () => new THREE.Mesh(new THREE.BufferGeometry(), [0, 1, 2, 3, 4, 5].map(() => new THREE.MeshBasicMaterial()));
  const scene: any = {
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), slotsByPosition: new Map(slots.map(s => [s.key, s])), dirtySlots: new Set(),
    heroFrontMesh: mesh(), heroBackMesh: mesh(), carried: null, reachedSlotKey: null, caseInHand: null, keptEpisode: null, yaw: 0, mode: 'walk-around', isWalkAroundMode: true,
    ensureHeroCases() {}, hideHeroCases() {}, updateBackCoverHighlight() {}, rebuildSSAOExclusionList() {}, requestRender() {}, setCarryMode() {}, getSelectedEpisode: () => null,
    getSelectedMovie: () => scene.caseInHand, onConsoleLog: (line: string) => said.push(line), orderTitle: async (movie: any) => { said.push(`ordered ${movie.title}`); return true; },
    ensureCarried: () => scene.carried ??= new CarriedTapes(scene.scene, scene.camera, 1), slotBackBoxPose: () => null, currentCameraPos: new THREE.Vector3(),
  };
  let left = 0;
  const rays = [new THREE.Group(), new THREE.Group()], hands = new VRHands(scene, rays, () => left++);
  rays.forEach((ray, i) => (ray as any).dispatchEvent({ type: 'connected', data: { handedness: i ? 'left' : 'right', targetRayMode: 'tracked-pointer', gamepad: { buttons: Array.from({ length: 7 }, () => ({ pressed: false })) } } }));
  hands.begin();
  const after = (ms: number) => { const from = performance.now(); for (let t = 0; t <= ms; t += 50) hands.update(from + t, 0.05, false); };
  return { scene, hands, rays, said, after, left: () => left };
}
const button = (on: any, ray: any, index: number) => { const source = on.hands.hands.find((h: any) => h.ray === ray).source; source.gamepad.buttons[index].pressed = true; on.hands.read(source, 0); source.gamepad.buttons[index].pressed = false; on.hands.read(source, 0); };

test('a case is read first and kept second, and its place on the shelf stays empty', () => {
  const place = slot('a', film('1')), on = store(place), [right] = on.rays;
  assert.ok(on.hands.pick(right, place));
  assert.equal(on.scene.caseInHand, place.movie);
  assert.equal(on.scene.carried.count, 0);
  assert.ok(on.hands.trigger(right));
  assert.deepEqual(on.scene.carried.ids(), ['1']);
  assert.equal(on.scene.caseInHand, null);
  assert.ok(place.taken);
  on.hands.end();
  assert.equal(place.taken, false, 'the screen shows every case on its shelf');
});

test('back puts down what is up, then what is carried, and only then leaves', () => {
  const [a, b] = [slot('a', film('1')), slot('b', film('2'), 1)], on = store(a, b), [right] = on.rays;
  on.hands.pick(right, a); on.hands.trigger(right); on.hands.pick(right, b);
  button(on, right, 5); on.after(600);
  assert.equal(b.taken, false); assert.equal(on.scene.carried.count, 1);
  button(on, right, 5); on.after(1500);
  assert.equal(on.scene.carried.count, 0); assert.equal(a.taken, false);
  button(on, right, 5);
  assert.equal(on.left(), 0, 'the second half of a double press');
  (on.hands as any).putBackAt = -Infinity; button(on, right, 5);
  assert.equal(on.left(), 1);
});

test('the grip holds a case only while it is squeezed', () => {
  const place = slot('a', film('1'), 0, 4, 0), on = store(place), [right] = on.rays;
  right.position.set(0, 4, 3); right.updateMatrixWorld(); on.after(400);
  assert.equal(on.scene.reachedSlotKey, 'a');
  right.dispatchEvent({ type: 'squeezestart' } as any);
  assert.equal(on.scene.caseInHand, place.movie);
  right.dispatchEvent({ type: 'squeezeend' } as any); on.after(600);
  assert.equal(on.scene.caseInHand, null); assert.equal(place.taken, false); assert.equal(on.left(), 0);
});

test('one film at a time: another one kept sends the first back to its shelf', () => {
  const [a, b] = [slot('a', film('1')), slot('b', film('2'), 1)], on = store(a, b), [right] = on.rays;
  for (const place of [a, b]) { on.hands.pick(right, place); on.hands.trigger(right); }
  assert.deepEqual(on.scene.carried.ids(), ['2']);
  on.after(1500);
  assert.equal(a.taken, false); assert.ok(b.taken);
});

test('a streaming title goes to the counter with its service', () => {
  const place = slot('a', film('1', { streaming: true, streamingServiceId: 'netflix', streamingServiceName: 'Netflix', tmdbId: 9, streamingUrl: 'https://www.netflix.com/title/1' })), on = store(place), [right] = on.rays;
  on.hands.pick(right, place); on.hands.trigger(right);
  assert.equal(getStreamingCheckoutMovie(on.scene), place.movie);
  assert.ok(checkout.canConfirmCheckout(on.scene));
  button(on, right, 5); on.after(1500);
  assert.equal(getStreamingCheckoutMovie(on.scene), null, 'put back, there is nothing to check out');
});

test('a title on two services asks which, on its back, before it is kept', () => {
  const services = [{ id: 'netflix', name: 'Netflix', url: 'https://www.netflix.com/title/1' }, { id: 'max', name: 'Max', url: 'https://play.max.com/movie/1' }];
  const place = slot('a', film('1', { streaming: true, streamingServices: services, tmdbId: 9 })), on = store(place), [right] = on.rays;
  on.hands.pick(right, place); on.hands.trigger(right);
  assert.equal(on.scene.carried.count, 0); assert.ok(on.scene.isFlipped, 'turned to the list'); assert.equal(on.scene.caseInHand, place.movie);
  on.hands.read((on.hands as any).hands[0].source, 1); // the stick, down
  on.hands.trigger(right);
  assert.deepEqual(on.scene.carried.ids(), ['1']);
  assert.equal((place.movie as any).streamingServiceId, 'max');
});

for (const kind of ['comingSoon', 'discovery', 'collectionGap'])
  test(`a case marked ${kind} can be read but not carried`, () => {
    const place = slot('a', film('1', { [kind]: true })), on = store(place), [right] = on.rays;
    on.hands.pick(right, place);
    assert.equal(on.scene.caseInHand, place.movie);
    on.hands.trigger(right);
    assert.equal(on.scene.carried.count, 0);
    assert.equal(on.scene.caseInHand, place.movie, 'still up, to be put back');
  });

test('the clerk answers a visitor in a headset, and sends nobody to a terminal they cannot see', async () => {
  const { ClerkInteraction } = await loadStoreModule('clerk-interaction');
  const led: any[] = [], pick = film('7', { genres: ['Drama'], communityRating: 8 });
  const talk = new ClerkInteraction({ isAvailable: () => true, inHeadset: () => true, getMovies: () => [pick], onSearch: () => assert.fail('no search in a headset'), onShowMovie: (movie: any) => { led.push(movie); return true; } });
  const on = store(), [right] = on.rays;
  on.scene.clerk = { spot: new THREE.Vector3(0, 0, -5), talk, isChatting: () => talk.isChatting() };
  right.position.set(0, 4, 0); right.updateMatrixWorld();
  on.after(300);
  assert.equal(on.hands.trigger(right), false, 'too far away to talk to');
  talk.setNear(true); on.after(300);
  assert.ok(on.hands.trigger(right));
  assert.match(talk.card()!.speech, /help you find/);
  assert.ok(!talk.card()!.answers.some((answer: string) => /search|specific/i.test(answer)), talk.card()!.answers.join(', '));
  button(on, right, 4); // A confirms "What do you recommend?" without flipping a case
  assert.match(talk.card()!.speech, /Film 7/);
  on.hands.trigger(right); // Show me that one
  assert.deepEqual(led, [pick]);
  assert.equal(talk.card(), null);
  talk.setNear(false); talk.setNear(true); on.after(300); on.hands.trigger(right); button(on, right, 5);
  assert.equal(talk.isChatting(), false, 'B says goodbye'); assert.equal(on.left(), 0);
});

test('a guide waits for both arrivals, highlights the right case, and lets B cancel the walk', () => {
  const place = slot('pick', film('7'), 0, 4, -20), on = store(place), [right] = on.rays;
  let arrived = false, released = 0;
  on.scene.clerk = {
    spot: new THREE.Vector3(-2, 0, -5),
    goTo(x: number, z: number, yaw: number, lead: boolean) {
      assert.ok(lead && x !== 0 && z > -20 && Number.isFinite(yaw)); return true;
    },
    hasArrived: () => arrived,
    releaseFromRegister: () => released++,
  };
  assert.ok(on.hands.guideTo(place));
  on.after(100);
  assert.deepEqual(on.scene.camera.position.toArray(), [0, 0, 0]);
  const bubble = on.hands.notice.mesh.material.map;
  const left = bubble.version;
  on.scene.clerk.spot.x = -1.9; on.after(100);
  assert.equal(bubble.version, left, 'small head movements do not repaint the bubble');
  on.scene.clerk.spot.x = 2; on.after(100);
  assert.equal(bubble.version, left + 1, 'the tail changes sides when the clerk crosses the view');
  arrived = true; on.after(100);
  assert.equal(on.scene.reachedSlotKey, null);
  on.scene.camera.position.z = -16; on.after(100);
  assert.equal(on.scene.reachedSlotKey, 'pick');
  assert.equal(released, 1);
  arrived = false; on.hands.guideTo(place); button(on, right, 5);
  assert.equal(released, 2);
  assert.equal(on.left(), 0);
  place.taken = true;
  assert.equal(on.hands.guideTo(place), false);
});

function register() {
  const on = store(), scene = on.scene;
  const drops: string[] = [];
  scene.entrance = {
    bagMouthWorld: new THREE.Vector3(3, 4, 0),
    showBag: () => drops.push('opened'), dropIntoBag: () => drops.push('bagged'), hideBag: () => drops.push('closed'),
  };
  scene.checkoutCounterSpots = () => [{ x: 0, y: 3, z: 0, rotY: 0 }];
  scene.carried.take(film('7'), null, null, 0);
  const start = () => checkout.ringUpInHeadset(scene, () => drops.push('exit'));
  return { ...on, drops, start };
}

test('ring up in the headset, bag first, then hand the sale off once', () => {
  const { scene, start, drops, after } = register();
  start(); start();
  after(1100);
  assert.deepEqual(drops, ['opened']);
  assert.equal(scene.carried.checkoutActive, true);
  after(2800);
  assert.deepEqual(drops, ['opened', 'bagged']);
  after(4200);
  assert.deepEqual(drops, ['opened', 'bagged', 'exit']);
  checkout.clearHeadsetCheckout(scene);
  assert.equal(scene.carried.checkoutActive, false);
});

test('interrupting a bagged sale before exit restores a usable hand and never starts playback', () => {
  const { scene, start, drops, after, hands, rays } = register();
  start(); after(2800); button({ hands }, rays[0], 5); after(5000);
  assert.deepEqual(drops, ['opened', 'bagged', 'closed']);
  assert.equal(scene.checkoutRunning, false);
  assert.deepEqual(scene.carried.ids(), ['7']);
  assert.equal(scene.carried.entries[0].mesh.visible, true);
  assert.equal(scene.carried.putBackTop(null, performance.now()).id, '7');
});

test('quick playback skips headset bagging on purpose', () => {
  page.storage.set('bb_quick_playback', '1');
  const { start, drops } = register();
  start();
  assert.deepEqual(drops, ['exit']);
});

test('choosing a Plex playlist locks out repeat confirms and keeps a failed save in hand', async () => {
  const { scene, hands, rays } = register();
  const source = hands.hands[0].source;
  hands.update(performance.now(), .02, true);
  let requests = 0;
  hands.save = async () => { requests++; throw Error('offline'); };
  hands.read(source, 1);
  button({ hands }, rays[0], 4);
  hands.trigger(rays[0]);
  await Promise.resolve();
  assert.equal(requests, 1);
  assert.equal(scene.carried.count, 1);
  assert.equal(hands.saving, null);
  hands.save = async () => { requests++; };
  hands.trigger(rays[0]);
  await Promise.resolve();
  assert.equal(requests, 2);
  assert.equal(scene.carried.count, 0);
});

test('a headset streaming checkout bags only its sleeve when also carrying a physical film', () => {
  const { scene, start, drops, after, hands, rays } = register();
  scene.carried.setCapacity(2);
  const online = slot('online', film('8', { streaming: true, streamingServiceId: 'netflix',
    streamingServiceName: 'Netflix', tmdbId: 9, streamingUrl: 'https://www.netflix.com/title/1' }));
  scene.slotsByPosition.set(online.key, online);
  hands.pick(rays[0], online);
  hands.trigger(rays[0]);
  assert.deepEqual(scene.carried.ids(), ['7', '8']);
  start(); after(4200);
  assert.deepEqual(drops, ['opened', 'bagged', 'exit']);
  assert.equal(scene.carried.entries[0].bagged, false);
  checkout.clearHeadsetCheckout(scene);
  assert.equal(scene.carried.checkoutActive, false);
  assert.deepEqual(scene.carried.ids(), ['7', '8']);
  assert.ok(getStreamingCheckoutMovie(scene)?.streamingUrl);
});
