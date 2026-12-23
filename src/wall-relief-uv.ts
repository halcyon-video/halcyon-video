import { Matrix3, type Texture } from 'three';

/** Where a point of a painted band lies on the wall it is painted on, both as
 * texture coordinates. Along every run the two differ by one scale and one
 * shift, so the plaster's relief can follow the band's own coordinates. A second
 * set of coordinates would make the band the only thing in the store with a
 * shader program for its kind. */
export function bandUvOnWall(
  band: { tileLength: number; height: number; bottomY: number }, wall: { storeWidth: number; roomHeight: number },
): Matrix3 {
  return new Matrix3().set(
    band.tileLength / wall.storeWidth, 0, 0,
    0, band.height / wall.roomHeight, band.bottomY / wall.roomHeight,
    0, 0, 1);
}

/** Read `texture` as `source` is read, from coordinates `uv` brings over first. */
export function followThrough(texture: Texture, source: Texture, uv: Matrix3): void {
  if (source.matrixAutoUpdate) source.updateMatrix();
  texture.matrixAutoUpdate = false; // or Three rebuilds it from repeat and offset
  texture.matrix.multiplyMatrices(source.matrix, uv);
}
