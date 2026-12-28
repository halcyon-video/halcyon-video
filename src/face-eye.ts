import { Vector3, type Camera, type Object3D, type WebGLRenderer } from 'three';

const at = new Vector3();
const size = new Vector3();

/**
 * Turn a flat figure towards the eye that is about to draw it (for onBeforeRender).
 *
 * Read where the eye is, never ask it: camera.getWorldQuaternion() first works the
 * camera's place out again from its parents. The eyes of a headset have none, so
 * asking moved the eye to the middle of the store, and everything drawn after the
 * figure was drawn from there.
 */
export function faceEye(figure: Object3D, eye: Camera, renderer: WebGLRenderer): void {
  eye.matrixWorld.decompose(at, figure.quaternion, size);
  if (renderer.xr.isPresenting) {
    // Upright, and turned by where the visitor stands instead of where they look: a
    // figure that leans and swivels with your head is a piece of cardboard.
    const { elements } = figure.matrixWorld;
    figure.rotation.set(0, Math.atan2(at.x - elements[12], at.z - elements[14]), 0);
  }
  figure.updateMatrixWorld(true); // the renderer takes it from here
}
