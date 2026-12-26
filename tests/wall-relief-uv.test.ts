import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { bandUvOnWall, followThrough } from '../src/wall-relief-uv.ts';

const band = { tileLength: 8, height: 1, bottomY: 9.1 }, wall = { storeWidth: 62, roomHeight: 13 };

test('the plaster under the band lies where its own coordinates put it before', () => {
  const plaster = new THREE.Texture(), relief = new THREE.Texture();
  plaster.repeat.set(7, 2.5); plaster.offset.set(.2, .4);
  followThrough(relief, plaster, bandUvOnWall(band, wall));
  assert.equal(relief.matrixAutoUpdate, false);
  assert.equal(relief.channel, 0);
  for (const length of [3, 14.2, 62]) for (const along of [0, .3, 1]) for (const up of [0, .5, 1]) {
    // The second set the band used to carry: feet along the run, feet up the wall.
    const before = new THREE.Vector2(along * length / wall.storeWidth, (band.bottomY + up * band.height) / wall.roomHeight)
      .applyMatrix3(plaster.matrix);
    const now = new THREE.Vector2(along * length / band.tileLength, up).applyMatrix3(relief.matrix);
    assert.ok(before.distanceTo(now) < 1e-9, `${before.toArray()} is not ${now.toArray()}`);
  }
});

test('the band stays on the program of the wall: one set of coordinates', () => {
  const source = readFileSync('src/wall-stripe-1990.ts', 'utf8');
  assert.doesNotMatch(source, /setAttribute\('uv1'|\.channel = [1-9]/);
});
