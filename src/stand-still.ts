import type { Object3D } from 'three';

/** For parts that never move once placed. Three composes the matrix of every
 * object of the scene again on every frame, and multiplies it with its parent's;
 * a large store has thousands of shelf boards, caps and case batches that stand
 * where they were built. Children added later still place themselves. To move
 * one all the same, call its updateMatrix() afterwards. */
export function standStill(...roots: Object3D[]): void {
  for (const root of roots) root.traverse(object => { object.updateMatrix(); object.matrixAutoUpdate = false; });
}
