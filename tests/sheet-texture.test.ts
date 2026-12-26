import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { sheetByCell } from '../src/sheet-texture.ts';

const sheet = () => {
  const texture = new THREE.Texture({ width: 2048, height: 1920 } as never);
  texture.flipY = false; texture.needsUpdate = true;
  texture.repeat.set(1 / 8, -1 / 5);
  return texture;
};
const renderer = () => {
  const boxes: number[][] = [], calls: string[] = [], known = new Set<number>();
  return { boxes, calls,
    getContext: () => ({ UNPACK_ROW_LENGTH: 1, UNPACK_IMAGE_HEIGHT: 2, UNPACK_SKIP_PIXELS: 3, UNPACK_SKIP_ROWS: 4, UNPACK_SKIP_IMAGES: 5 }),
    state: { pixelStorei: (name: number, value: number) => { assert.equal(value, 0); known.add(name); } },
    initTexture: (texture: THREE.Texture) => { calls.push(`room, data ${texture.source.dataReady}`); },
    copyTextureToTexture: (from: THREE.Texture, to: THREE.Texture, region: THREE.Box2, at: THREE.Vector2) => {
      assert.equal(known.size, 5, 'a setting Three does not know it asks the driver for, which waits for the drawing');
      assert.notEqual(from, to);
      assert.deepEqual(at.toArray(), region.min.toArray());
      boxes.push([region.min.x, region.min.y, region.max.x, region.max.y]);
    } };
};

test('the pose that shows is uploaded before it is drawn, with a texel to spare, and only once', () => {
  const texture = sheet(), upload = sheetByCell(texture), gpu = renderer();
  assert.equal(texture.source.dataReady, false, 'whoever prepares the texture early only makes room');
  texture.offset.set(3 / 8, 2 / 5);
  upload(gpu as never); upload(gpu as never);
  assert.deepEqual(gpu.boxes, [[767, 383, 1025, 769]]);
  assert.deepEqual(gpu.calls, ['room, data false']);
  assert.equal(texture.source.dataReady, true, 'a restored context uploads the whole sheet');
});

test('a mirrored pose is the same cell, and the forty cells cover the sheet', () => {
  const texture = sheet(), upload = sheetByCell(texture), gpu = renderer();
  for (let row = 0; row < 5; row++) for (let col = 0; col < 8; col++) for (const flip of [false, true]) {
    texture.repeat.x = (flip ? -1 : 1) / 8;
    texture.offset.set((col + (flip ? 1 : 0)) / 8, (row + 1) / 5);
    upload(gpu as never);
  }
  assert.equal(gpu.boxes.length, 40);
  for (const [x0, y0, x1, y1] of gpu.boxes) assert.ok(x0 >= 0 && y0 >= 0 && x1 <= 2048 && y1 <= 1920);
  const one = gpu.boxes[0];
  assert.ok((one[2] - one[0]) * (one[3] - one[1]) * 4 < 0.41e6);
});
