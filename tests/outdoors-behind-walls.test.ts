import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { leaveOutdoorsBehindWalls, viewEndsOnBackWall } from '../src/outdoors-behind-walls.ts';

const room = { left: -25, right: 47, back: -47, front: 15, ceiling: 13.5 };
const look = (x: number, z: number, yaw: number, pitch = 0) => {
  const camera = new THREE.PerspectiveCamera(60, 411 / 800, .1, 1000);
  camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.position.set(x, 5.5, z); camera.updateMatrixWorld(true);
  return camera;
};
const frustumOf = (camera: THREE.Camera) => new THREE.Frustum().setFromProjectionMatrix(
  new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));

test('no view that is called closed has a point of a side wall or the front in it', () => {
  let random = 11, closed = 0;
  const next = () => (random = (random * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 6000; i++) {
    const camera = look(-30 + next() * 85, -52 + next() * 75, next() * 7 - 3.5, next() * 1.4 - .7);
    if (!viewEndsOnBackWall(camera, room)) continue;
    closed++;
    const frustum = frustumOf(camera), point = new THREE.Vector3();
    for (let z = room.back; z <= room.front; z += 2) for (let y = 0; y <= room.ceiling; y += 1.5) for (const x of [room.left, room.right])
      assert.equal(frustum.containsPoint(point.set(x, y, z)), false);
    for (let x = room.left; x <= room.right; x += 2) for (let y = 0; y <= room.ceiling; y += 1.5)
      assert.equal(frustum.containsPoint(point.set(x, y, room.front)), false);
  }
  assert.ok(closed > 200, `${closed} closed views`);
});

test('the doorway view is closed; a turn, a step outside or a look at the wall opens it at once', () => {
  assert.equal(viewEndsOnBackWall(look(24, 9.5, 0), room), true);
  assert.equal(viewEndsOnBackWall(look(24, 9.5, Math.PI), room), false);
  assert.equal(viewEndsOnBackWall(look(24, 9.5, -1), room), false);
  assert.equal(viewEndsOnBackWall(look(24, 30, 0), room), false);
  assert.equal(viewEndsOnBackWall(look(24, 9.5, 0, 1.2), room), false, 'straight up says nothing about the back wall');
});

test('only the visitor\'s own picture leaves the lot out, and only while it is closed', () => {
  const scene = new THREE.Scene(), camera = look(24, 9.5, 0), lot = new THREE.Group();
  const mesh = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(300, .1, 300)); m.updateMatrixWorld(true); return m; };
  const pavement = mesh(), carpet = mesh();
  lot.add(pavement); scene.add(lot, carpet);
  let earlier = 0;
  scene.onBeforeRender = () => { earlier++; };
  leaveOutdoorsBehindWalls(scene, camera, room, () => [null, lot]);
  const begin = (eye: THREE.Camera) => (scene.onBeforeRender as (...args: unknown[]) => void)(null, scene, eye, null);
  begin(camera);
  assert.equal(earlier, 1);
  assert.equal(frustumOf(camera).intersectsObject(pavement), false);
  assert.equal(frustumOf(camera).intersectsObject(carpet), true);
  const sun = new THREE.OrthographicCamera(-80, 80, 80, -80, .1, 300);
  sun.position.y = 100; sun.lookAt(0, 0, 0); sun.updateMatrixWorld(true);
  assert.equal(frustumOf(sun).intersectsObject(pavement), true, 'the shadow map of that same frame');
  begin(sun);
  assert.equal(frustumOf(camera).intersectsObject(pavement), true, 'another camera from the same place, a mirror');
  camera.rotation.y = Math.PI; camera.updateMatrixWorld(true); begin(camera);
  assert.equal(frustumOf(camera).intersectsObject(pavement), true, 'the first frame of a turn');
});
