import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOME_CANOPY, domeCanopyPlacement } from '../src/retail-fixture-specs.ts';
import { NR_BAY_WIDTH } from '../src/nr-run-layout.ts';
import { WALL_SHELF_HEIGHTS } from '../src/store-layout.ts';

test('domes require a mounted bay of the 2000 laminate wall', () => {
  const bays = [{ x: 0, y: 8, z: 0, yaw: 0, dvd: true }];
  assert.equal(domeCanopyPlacement('bb-2000', false, bays)?.options?.bays, bays);
  assert.equal(domeCanopyPlacement('bb-2000', true, bays), null);
  assert.equal(domeCanopyPlacement('bb-2000', false, []), null);
  for (const theme of ['bb-1990','bb-1993','bb-2010','hv-90s'])
    assert.equal(domeCanopyPlacement(theme, false, bays), null);
});

test('shell and crest fit between top cases and wall signage at uniform scale', () => {
  const bytes = readFileSync(new URL('../public/models/dome-canopy.glb', import.meta.url));
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  const pos = doc.accessors[doc.meshes[0].primitives[0].attributes.POSITION];
  const width = (pos.max[0] - pos.min[0]) * DOME_CANOPY.scale;
  assert.ok(width < NR_BAY_WIDTH && Math.abs(width - DOME_CANOPY.width) < .001);
  const bottom = 8 + (pos.min[1] - DOME_CANOPY.minY) * DOME_CANOPY.scale;
  assert.ok(bottom > WALL_SHELF_HEIGHTS.at(-1)! + 1);
  assert.ok(8 + Math.max((pos.max[1] - DOME_CANOPY.minY) * DOME_CANOPY.scale, 1.255) < 9.4);
  assert.ok((pos.max[2] - pos.min[2]) * DOME_CANOPY.scale > 1.3);
});
