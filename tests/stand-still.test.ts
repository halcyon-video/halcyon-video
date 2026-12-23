import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { standStill } from '../src/stand-still.ts';

function shelf() {
  const pivot = new THREE.Group(), inner = new THREE.Group();
  pivot.position.set(12, 0, -30); pivot.rotation.y = .4; inner.position.set(-12, 0, 30);
  pivot.add(inner);
  for (let i = 0; i < 5; i++) { const board = new THREE.Mesh(); board.position.set(12, i, -30 + i); inner.add(board); }
  return { pivot, inner };
}
const places = (root: THREE.Object3D) => { const all: number[][] = []; root.traverse(o => all.push(o.matrixWorld.toArray())); return all; };

test('a shelf that stands still is in the same place, and is not composed again each frame (issue #373)', () => {
  const moving = shelf(), still = shelf(), a = new THREE.Scene(), b = new THREE.Scene();
  standStill(still.pivot); standStill(b);
  a.add(moving.pivot); b.add(still.pivot);
  a.updateMatrixWorld(); b.updateMatrixWorld();
  assert.deepEqual(places(still.pivot), places(moving.pivot));
  let composed = 0, multiplied = 0;
  const compose = THREE.Matrix4.prototype.compose;
  THREE.Matrix4.prototype.compose = function (...args) { composed++; return compose.apply(this, args); };
  const multiply = THREE.Matrix4.prototype.multiplyMatrices;
  THREE.Matrix4.prototype.multiplyMatrices = function (...args) { multiplied++; return multiply.apply(this, args); };
  try {
    b.updateMatrixWorld(); assert.deepEqual([composed, multiplied], [0, 0]);
    a.updateMatrixWorld(); assert.ok(composed >= 8 && multiplied >= 7);
  } finally { THREE.Matrix4.prototype.compose = compose; THREE.Matrix4.prototype.multiplyMatrices = multiply; }
  // The modeled board that replaces a plain one arrives seconds later.
  for (const { inner } of [moving, still]) { const late = new THREE.Mesh(); late.position.set(3, 1, 2); inner.add(late); }
  a.updateMatrixWorld(); b.updateMatrixWorld();
  assert.deepEqual(places(still.pivot), places(moving.pivot));
});
