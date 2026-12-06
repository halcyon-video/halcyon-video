import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { SALE_PYRAMID_PROFILE, PYRAMID_SCALE, PYRAMID_LIFT, pyramidSaleCampaign } from '../src/fixtures/sale-pyramid.ts';
import type { JellyfinLibrary, Movie } from '../src/jellyfin.ts';

test('every sale pyramid seat meets an actual ledge on its face', () => {
  const bytes = readFileSync(new URL('../public/models/sale-pyramid.glb', import.meta.url));
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.toString('utf8', 20, n + 20));
  const p = doc.meshes[0].primitives[0];
  const v = doc.accessors[p.attributes.POSITION], idx = doc.accessors[p.indices];
  const offset = (a: typeof v) => bytes.byteOffset + 28 + n + (doc.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bytes.buffer, offset(v), v.count * 3),3));
  const Index = idx.componentType === 5125 ? Uint32Array : Uint16Array;
  geom.setIndex(new THREE.BufferAttribute(new Index(bytes.buffer, offset(idx), idx.count), 1));
  const model = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({side: THREE.DoubleSide}));
  model.scale.setScalar(PYRAMID_SCALE); model.position.y = PYRAMID_LIFT; model.updateMatrixWorld();
  assert.equal(idx.count / 3, 15000);
  for (let face = 0; face < 4; face++) {
    for (const [row, y] of SALE_PYRAMID_PROFILE.shelfHeights.entries()) {
      const cols = SALE_PYRAMID_PROFILE.shelfColumns![row];
      for (let col = 0; col < cols; col++) {
        const point = new THREE.Vector3((col - (cols-1)/2)*.58, y+.04, SALE_PYRAMID_PROFILE.shelfCenters[row]);
        point.applyAxisAngle(new THREE.Vector3(0,1,0),face*Math.PI/2);
        const hit = new THREE.Raycaster(point,new THREE.Vector3(0,-1,0),0,.07).intersectObject(model)[0];
        assert.ok(hit && Math.abs(hit.point.y-y)<.018, `face ${face}, row ${row}, column ${col}`);
      }
    }
  }
});

test('sale stock fills all four faces even in a small library and omits request titles', () => {
  assert.equal(pyramidSaleCampaign([]),null);
  const movies = [{id:'a',title:'A',communityRating:6},{id:'b',title:'B',communityRating:4},
    {id:'c',title:'C',discovery:true}] as Movie[];
  const c = pyramidSaleCampaign([{movies} as JellyfinLibrary])!;
  assert.equal(c.faces.length,4);
  assert.deepEqual(c.faces.map(f=>f.movies.length),[9,9,9,9]);
  assert.equal(c.faces[0].movies[0].id,'b');
  assert.ok(c.faces.every(f=>f.movies.every(m=>m.id==='a'||m.id==='b')));
});
