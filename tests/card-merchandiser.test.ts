import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cardMerchandiserPlacement, CARD_MERCHANDISER_SLOT } from '../src/retail-fixture-specs.ts';

test('card display requires the 1993 band and stocked games, and follows a rotated counter', () => {
  const band = { pos: { x: 8, y: 3.54, z: 5 }, yaw: Math.PI / 2 };
  assert.equal(cardMerchandiserPlacement('bb-2000', 8, band), undefined);
  assert.equal(cardMerchandiserPlacement('bb-1993', 0, band), undefined);
  assert.equal(cardMerchandiserPlacement('bb-1993', 8), undefined);
  const placement = cardMerchandiserPlacement('bb-1993', 8, band)!;
  assert.deepEqual(placement.position, { x: 8, z: 6.35 });
  assert.equal(placement.options?.surfaceY, 3.54);
  assert.equal(placement.yaw, band.yaw);
});

test('the runtime GLB has textured board and packets within the reserved band depth', () => {
  const file = readFileSync(new URL('../public/models/card-merchandiser.glb', import.meta.url));
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
  const mesh = gltf.meshes[0].primitives[0];
  const { min, max } = gltf.accessors[mesh.attributes.POSITION];
  const scale = CARD_MERCHANDISER_SLOT.d / (max[2] - min[2]);
  assert.ok((max[0] - min[0]) * scale <= CARD_MERCHANDISER_SLOT.w);
  assert.ok(Math.abs(min[1] + .9525539) < 1e-5);
  assert.equal(gltf.accessors[mesh.indices].count / 3, 12000);
  assert.ok(mesh.attributes.TEXCOORD_0 !== undefined);
  assert.equal(gltf.images[0].mimeType, 'image/jpeg');
});
