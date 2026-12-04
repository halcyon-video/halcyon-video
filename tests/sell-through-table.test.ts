import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { SALE_TIERS, TABLE_FLOOR, TABLE_SCALE } from '../src/fixtures/sell-through-table-layout.ts';
import { SELL_THROUGH_TABLE_SPEC } from '../src/retail-fixture-specs.ts';

test('all twelve case bays have a physical deck and a separate clear fin at the right edge', () => {
  const bytes = readFileSync(new URL('../public/models/sell-through-table.glb', import.meta.url));
  const n = bytes.readUInt32LE(12);
  const model = JSON.parse(bytes.toString('utf8', 20, n + 20));
  const parts = model.meshes[0].primitives;
  const surfaces = parts.map((p: { material: number; indices: number; attributes: { POSITION: number } }) => {
    const v = model.accessors[p.attributes.POSITION], i = model.accessors[p.indices];
    const offset = (a: typeof v) => bytes.byteOffset + 28 + n +
      (model.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bytes.buffer, offset(v), v.count * 3), 3));
    const Index = i.componentType === 5125 ? Uint32Array : Uint16Array;
    geometry.setIndex(new THREE.BufferAttribute(new Index(bytes.buffer, offset(i), i.count), 1));
    return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({side: THREE.DoubleSide}));
  });
  const [decks, fins] = surfaces;
  assert.equal(parts.length, 2);
  assert.equal(model.materials[parts[1].material].alphaMode, 'BLEND');
  assert.equal((decks.geometry.index!.count + fins.geometry.index!.count) / 3, 15000);
  const bounds = new THREE.Box3().setFromObject(decks);
  assert.ok(Math.abs(bounds.min.y - TABLE_FLOOR) < .001);
  assert.ok((bounds.max.x - bounds.min.x) * TABLE_SCALE < SELL_THROUGH_TABLE_SPEC.w);
  assert.ok((bounds.max.z - bounds.min.z) * TABLE_SCALE < SELL_THROUGH_TABLE_SPEC.d);
  for (const { y, z, edges } of SALE_TIERS) {
    for (let col = 0; col < 6; col++) {
      const center = (edges[col] + edges[col + 1]) / 2;
      for (const dx of [-.09, .09]) {
        const ray = new THREE.Raycaster(new THREE.Vector3(center + dx, .8, z), new THREE.Vector3(0, -1, 0));
        const hit = ray.intersectObject(decks)[0];
        assert.ok(hit && Math.abs(hit.point.y - y) * TABLE_SCALE < .023, 'case bottom supported');
      }
      const ray = new THREE.Raycaster(new THREE.Vector3(center, y + .1, z), new THREE.Vector3(1, 0, 0));
      const edge = ray.intersectObject(fins)[0];
      assert.ok(edge && Math.abs(edge.point.x - edges[col + 1]) < .012, 'physical divider beside case');
    }
  }
});
