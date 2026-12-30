// The clerk is called to the register when a customer steps up to the counter
// and waits there without a time limit. However the customer leaves, she has
// to go back to work, or a store left running keeps her there for days.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, loadStoreModule } from './scene-modules.ts';

const { StoreClerk } = await loadStoreModule('clerk');
const { enterCheckout, aimAtRegister } = await loadStoreModule('store-checkout');
const THREE = await import('three');
after(closeStoreModules);

const spot = (x: number, z: number) => ({ x, z, yaw: 0 });
function counter() {
  const clerk = new StoreClerk(null, [], [], undefined, null, { register: spot(0, 0), terminals: [spot(6, 0), spot(-6, 0)] });
  const scene: any = { clerk, mode: 'overview', checkoutRunning: false, isWalkAroundMode: false, carried: null,
    camera: { aspect: 16 / 9 }, targetCameraPos: new THREE.Vector3(), targetLookAt: new THREE.Vector3(),
    entrance: { getClerkNav: () => ({ register: spot(0, 0) }), bagMouthWorld: new THREE.Vector3(), getCounterFrame: () => ({ ux: 1, uz: 0, nx: 0, nz: 1, fx: 0, fz: 0, facingYaw: Math.PI }) },
    checkoutStand: (v: any) => v, requestRender() {}, hideOverviewVisuals() {}, hideHeroCases() {}, updateSelectionArrow() {},
    triggerLibrarySelectUpdate() {}, onConsoleLog() {} };
  enterCheckout(scene);
  return scene;
}
/** Minutes until she next leaves the register, or null if she never does. */
function leavesAfter(clerk: any, minutes: number): number | null {
  for (let s = 0; s < minutes * 60; s += .1) {
    clerk.update(.1);
    if (Math.hypot(clerk.group.position.x, clerk.group.position.z) > .5) return s / 60;
  }
  return null;
}

test('walking away from the counter lets the clerk go back to work', t => {
  const scene = counter();
  t.after(() => scene.clerk.dispose());
  assert.equal(leavesAfter(scene.clerk, 30), null, 'she waits as long as the customer stands there');
  scene.mode = 'walk-around'; // walk key, search or jump index: no Back, no checkout
  const left = leavesAfter(scene.clerk, 30);
  assert.ok(left !== null, 'half an hour later she is still parked at the register');
  assert.ok(left! < 5);
});

test('she stays for a checkout that is still being bagged', t => {
  const scene = counter();
  t.after(() => scene.clerk.dispose());
  scene.checkoutRunning = true;
  scene.mode = 'overview';
  assert.equal(leavesAfter(scene.clerk, 10), null);
});

test('portrait frames the clerk, and rotating back restores the wide counter', t => {
  const scene = counter();
  t.after(() => scene.clerk.dispose());
  const original = scene.targetLookAt.clone();
  scene.camera.aspect = 390 / 844;
  aimAtRegister(scene);
  assert.equal(scene.targetLookAt.x, 0);
  assert.equal(scene.targetLookAt.z, 0);
  assert.notDeepEqual(scene.targetLookAt, original);
  scene.camera.aspect = 844 / 390;
  aimAtRegister(scene);
  assert.deepEqual(scene.targetLookAt, original);
  scene.camera.aspect = 390 / 844;
  scene.entrance.getClerkNav = () => null;
  aimAtRegister(scene);
  assert.deepEqual(scene.targetLookAt, original);
});

test('a clerk leading a visitor waits, resumes and releases the destination', t => {
  const clerk = new StoreClerk(null, [], [], undefined, null, { register: spot(0, 0), terminals: [] });
  t.after(() => clerk.dispose());
  const camera = new THREE.PerspectiveCamera();
  assert.equal(clerk.goTo(0, -18, 0, true), true);
  for (let i = 0; i < 80; i++) clerk.update(.1, camera);
  assert.ok(clerk.spot.z < -9 && clerk.spot.z > -11 && !clerk.hasArrived());
  camera.position.z = -14;
  for (let i = 0; i < 30; i++) clerk.update(.1, camera);
  assert.ok(clerk.hasArrived());
  assert.equal(clerk.spot.z, -18);
  clerk.releaseFromRegister();
  assert.ok((clerk as any).idleDuration < 10);
});
