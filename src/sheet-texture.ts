import * as THREE from 'three';

type Copier = Pick<THREE.WebGLRenderer, 'initTexture' | 'copyTextureToTexture' | 'getContext' | 'state'>;

/**
 * Uploads a sprite sheet cell by cell. A shopper's sheet holds forty poses in
 * 15.7 MB and one of them shows, yet the whole of it went to the graphics chip
 * in the frame that first drew the shopper, with the visitor waiting.
 *
 * Call the returned function just before the sheet is drawn, with the texture's
 * offset and repeat already on the cell: the cell is there in that same frame.
 */
export function sheetByCell(sheet: THREE.Texture): (renderer: Copier) => void {
  const image = sheet.image as { width: number; height: number };
  // Never handed to a material, so Three copies from the picture itself.
  const picture = new THREE.Texture(sheet.image as never);
  const shown = new Set<string>();
  const region = new THREE.Box2(), corner = new THREE.Vector2();
  let started = false;
  sheet.source.dataReady = false; // room on the chip, nothing in it yet
  return renderer => {
    const { offset, repeat } = sheet;
    // One texel over the edge: a filtered lookup there reads the neighbour's.
    region.min.set(
      Math.max(0, Math.round(Math.min(offset.x, offset.x + repeat.x) * image.width) - 1),
      Math.max(0, Math.round(Math.min(offset.y, offset.y + repeat.y) * image.height) - 1));
    region.max.set(
      Math.min(image.width, Math.round(Math.max(offset.x, offset.x + repeat.x) * image.width) + 1),
      Math.min(image.height, Math.round(Math.max(offset.y, offset.y + repeat.y) * image.height) + 1));
    const cell = `${region.min.x},${region.min.y}`;
    if (shown.has(cell)) return;
    shown.add(cell);
    if (!started) {
      started = true;
      renderer.initTexture(sheet);
      sheet.source.dataReady = true; // after a lost context the whole sheet goes up again
    }
    // Three puts these settings back after a copy. One it has never set it asks
    // the driver for, and the answer waits for all the drawing still queued.
    const gl = renderer.getContext() as WebGL2RenderingContext;
    for (const setting of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_IMAGE_HEIGHT, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_IMAGES])
      (renderer.state as unknown as { pixelStorei(name: number, value: number): void }).pixelStorei(setting, 0);
    renderer.copyTextureToTexture(picture, sheet, region, corner.copy(region.min));
  };
}
