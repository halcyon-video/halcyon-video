import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { boxOutside, cullByBox } from '../src/cull-by-box.ts';
import { initialProgramObjects } from '../src/initial-programs.ts';

cullByBox();
/** Eyes at the doors, facing the shelves (-z). */
const camera = new THREE.PerspectiveCamera(60, 411 / 800, .1, 200);
camera.updateMatrixWorld(true);
const frustum = new THREE.Frustum().setFromProjectionMatrix(
  new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
const mesh = (size: [number, number, number], z: number, x = 0) => {
  const object = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial());
  object.geometry.computeBoundingSphere();
  object.position.set(x, 0, z);
  object.updateMatrixWorld(true);
  return object;
};

test('a long shopfront behind the visitor is neither compiled nor drawn', () => {
  const behind = mesh([60, 10, .2], 5), ahead = mesh([60, 10, .2], -20), room = new THREE.Scene();
  room.add(behind, ahead);
  assert.deepEqual(initialProgramObjects(room, camera), [ahead]);
});

test('nothing with a vertex in the picture is ever dropped', () => {
  let random = 7;
  const next = () => (random = (random * 16807) % 2147483647) / 2147483647;
  let dropped = 0;
  for (let i = 0; i < 4000; i++) {
    const object = mesh([1 + next() * 60, 1 + next() * 12, .1 + next() * 30], next() * 80 - 40, next() * 80 - 40);
    object.rotation.set(next() * 3, next() * 6, next()); object.updateMatrixWorld(true);
    if (!boxOutside(frustum, object)) continue;
    dropped++;
    const position = object.geometry.attributes.position, point = new THREE.Vector3();
    for (let u = 0; u <= 1; u += .125) for (let v = 0; v < position.count - 1; v++) {
      point.fromBufferAttribute(position, v).lerp(new THREE.Vector3().fromBufferAttribute(position, v + 1), u).applyMatrix4(object.matrixWorld);
      assert.equal(frustum.containsPoint(point), false);
    }
  }
  assert.ok(dropped > 100, 'the test has to see some dropped');
});

test('a hand-set sphere, moved vertices and instances are respected', () => {
  const reach = mesh([20, 2, 2], 12);
  reach.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 40);
  assert.equal(frustum.intersectsObject(reach), true);
  const wall = mesh([20, 2, 2], 12);
  assert.equal(frustum.intersectsObject(wall), false);
  const position = wall.geometry.attributes.position as THREE.BufferAttribute;
  position.setZ(0, -40); position.needsUpdate = true; wall.geometry.computeBoundingSphere();
  assert.equal(frustum.intersectsObject(wall), true);
  const many = new THREE.InstancedMesh(new THREE.BoxGeometry(60, 10, .2), new THREE.MeshStandardMaterial(), 1);
  many.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, 5));
  assert.equal(frustum.intersectsObject(many), true);
});
