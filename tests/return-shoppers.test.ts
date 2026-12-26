// Coming back from a film may be coming back into the evening: the shoppers on
// the floor belong to the hour, so they change with it.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { closeStoreModules, loadStoreModule } from './scene-modules.ts';

const { StoreScene } = await loadStoreModule('three-scene');
after(closeStoreModules);

/** Walk back in through the doors while the light outside turns to `mode`. */
function comeBack(mode: string) {
  let sentHome = 0;
  const outdoor = { outsideMode: 'day', rerollOutsideLighting() { this.outsideMode = mode; } };
  const scene = Object.assign(Object.create(StoreScene.prototype), {
    outdoor, customers: { dispose: () => { sentHome++; } }, exterior: null, clerkNavGrid: null, entrance: null,
    libraries: [], pendingReturnDrop: [], selectedLibraryIdx: 0, storefrontSpec: { doorWidth: 3 }, overviewStart: true,
    currentCameraPos: new THREE.Vector3(), currentLookAt: new THREE.Vector3(), camera: new THREE.PerspectiveCamera(),
    requestRender() {}, hideHeroCases() {}, enterOverview() {}, playDoorChime() {}, onConsoleLog() {},
    collectHeldTapesForReturn: () => [], queueStructuralShadowRefresh() {},
  });
  scene.returnToEntrance();
  return sentHome;
}

test('another time of day brings its own shoppers', () => assert.equal(comeBack('night'), 1));
test('in the same light the shoppers stay where they are', () => assert.equal(comeBack('day'), 0));
