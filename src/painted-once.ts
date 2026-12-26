import * as THREE from 'three';

/** Side of a canvas that holds a single colour: filtered or not, more pixels show nothing more. */
export const FLAT_SIDE = 4;

type Paint = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
const painted = new WeakMap<Paint, Map<string, THREE.CanvasTexture>>();

/**
 * A texture of its own for every caller, over one picture. `paint` has to be a
 * module's own function that always draws the same thing: it is the key. Three
 * uploads a picture once however many textures show it, and lets go of it when
 * the last of them is disposed, so each caller still disposes its own.
 */
export function paintedOnce(paint: Paint, width: number, height: number): THREE.CanvasTexture {
  let sizes = painted.get(paint);
  if (!sizes) painted.set(paint, sizes = new Map());
  const key = `${width}x${height}`;
  let first = sizes.get(key);
  if (!first) {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    paint(canvas.getContext('2d')!, width, height);
    sizes.set(key, first = new THREE.CanvasTexture(canvas));
  }
  const texture = first.clone();
  texture.needsUpdate = true;
  return texture;
}
