// A headset's eyes: where they stand in the store, what they are shown, and that
// nothing drawn on the way moves them.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { closeStoreModules, loadStoreModule } from './scene-modules.ts';

const { placeEyes } = await loadStoreModule('store-vr');
const { faceEye } = await loadStoreModule('face-eye');
after(closeStoreModules);

const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-3, `${what}: ${a}, not ${b}`);

/** Poses the way a headset reports them, in metres; the visitor's room lies at x 13, z 12 and is turned a quarter left. */
function wear(height: number) {
  const eyes = [-0.0315, 0.0315].map(x => {
    const eye = new THREE.PerspectiveCamera();
    eye.matrix.makeTranslation(x, height, 0);
    eye.projectionMatrix.makePerspective(-0.1, 0.1, 0.1, -0.1, 0.1, 1000);
    return eye;
  });
  const head = new THREE.ArrayCamera(eyes);
  const camera = new THREE.PerspectiveCamera();
  camera.layers.enable(1);
  const xr = {
    isPresenting: true, getCamera: () => head,
    // As three does it: every eye from its own matrix, then layer 1 to the left and 2 to the right.
    updateCamera() {
      for (const eye of eyes) { eye.matrixWorld.copy(eye.matrix); eye.matrixWorldInverse.copy(eye.matrix).invert(); }
      eyes[0].layers.mask = (camera.layers.mask | 0b110) & ~0b100;
      eyes[1].layers.mask = (camera.layers.mask | 0b110) & ~0b010;
    },
  };
  const rig = new THREE.Group();
  rig.scale.setScalar(1 / 0.3048);
  rig.position.set(13, 0, 12);
  rig.rotation.y = Math.PI / 2;
  const renderer = { xr } as unknown as THREE.WebGLRenderer;
  placeEyes({ renderer, camera }, { rig });
  return { eyes, renderer };
}

test('a visitor of 1.7 metres stands five and a half feet tall, with eyes 63 millimetres apart', () => {
  const { eyes: [left, right] } = wear(1.7);
  near(left.position.y, 5.577, 'height in feet');
  near(left.position.distanceTo(right.position), 0.2067, 'between the eyes, in feet');
  near(left.position.x, 13, 'x'); near(left.position.z, 12.103, 'z');
  near(left.scale.x, 1, 'a scaled eye would change how far the lamps reach');
  const p = left.projectionMatrix.elements;
  near(p[14] / (p[10] - 1), 0.1 / 0.3048, 'the near plane, in feet');
});

test('both eyes are shown the signs that mirrors leave out', () => {
  const sign = new THREE.Layers();
  sign.set(1);
  for (const eye of wear(1.7).eyes) assert.ok(eye.layers.test(sign));
});

test('a figure in the picture leaves the eye that draws it where it is', () => {
  const { eyes, renderer } = wear(1.7);
  const figure = new THREE.Mesh();
  figure.position.set(3, 3, 2);
  figure.updateMatrixWorld();
  for (const eye of eyes) {
    const world = eye.matrixWorld.clone(), inverse = eye.matrixWorldInverse.clone();
    faceEye(figure, eye, renderer);
    eye.getWorldPosition(new THREE.Vector3()); // nor does anything else that asks
    eye.matrixWorld.elements.forEach((v, i) => near(v, world.elements[i], `matrixWorld ${i}`));
    eye.matrixWorldInverse.elements.forEach((v, i) => near(v, inverse.elements[i], `matrixWorldInverse ${i}`));
  }
  // Upright, and square to where the visitor stands.
  const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(figure.quaternion);
  near(ahead.y, 0, 'lean');
  near(ahead.x / ahead.z, (eyes[1].position.x - 3) / (eyes[1].position.z - 2), 'turned to the visitor');
});

test('on a screen a figure stays square to the picture', () => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(1, 5.5, 4);
  camera.rotation.set(-0.3, 0.7, 0, 'YXZ');
  camera.updateMatrixWorld();
  const figure = new THREE.Mesh();
  faceEye(figure, camera, { xr: { isPresenting: false } } as unknown as THREE.WebGLRenderer);
  near(figure.quaternion.angleTo(camera.quaternion), 0, 'angle to the camera');
});
