import test from 'node:test';
import assert from 'node:assert/strict';
import { CLERK_ATLAS_H, CLERK_ATLAS_W, recolorClerkPixels } from '../src/clerk-uniform.ts';

type Reply = { pixels?: ArrayBuffer; error?: string };
let size = [CLERK_ATLAS_W, CLERK_ATLAS_H], reply: (message: Reply) => void = () => {};
const cloth = [200, 180, 160, 255], covered = [255, 0, 0, 255];

// Just enough of a worker's world: every image is one flat colour, named by its address.
class Canvas {
  width: number;
  height: number;
  constructor(width: number, height: number) { this.width = width; this.height = height; }
  getContext() {
    let paint: number[] = [];
    return {
      drawImage: (image: { paint: number[] }) => { paint = image.paint; },
      getImageData: (_x: number, _y: number, width: number, height: number) => {
        const data = new Uint8ClampedArray(width * height * 4);
        for (let i = 0; i < data.length; i += 4) data.set(paint, i);
        return { width, height, data };
      },
    };
  }
}
const scope = {
  self: globalThis, OffscreenCanvas: Canvas,
  fetch: async (url: string) => ({ ok: true, blob: async () => url }),
  createImageBitmap: async (url: string) => ({ width: size[0], height: size[1], paint: url === 'color' ? cloth : covered, close() {} }),
  postMessage: (message: Reply) => reply(message),
  onmessage: null as unknown as (event: object) => void,
};
Object.assign(globalThis, scope);
await import('../src/clerk-atlas-worker.ts');

const tint = { color: 'color', mask: 'mask', primary: [.1, .2, .9], secondary: [1, .8, 0], uniform: 'polo' as const };
const ask = () => new Promise<Reply>(resolve => {
  reply = resolve;
  (globalThis as unknown as typeof scope).onmessage({ data: tint });
});

test('the worker returns the whole sheet with the store colours on it', async () => {
  const { pixels, error } = await ask();
  assert.equal(error, undefined);
  assert.equal(pixels!.byteLength, CLERK_ATLAS_W * CLERK_ATLAS_H * 4);
  const expected = new Uint8ClampedArray(cloth);
  recolorClerkPixels(expected, new Uint8ClampedArray(covered), tint.primary, tint.secondary, tint.uniform);
  assert.deepEqual([...new Uint8Array(pixels!, 0, 4)], [...expected]);
  assert.notDeepEqual([...expected], cloth);
});

test('a sheet of another size is refused, not stretched over the sprite grid', async () => {
  size = [1024, 480];
  const { pixels, error } = await ask();
  assert.equal(pixels, undefined);
  assert.match(error!, /sprite grid/);
});
