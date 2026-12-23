import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { paintedWhenDrawn } from '../src/painted-when-drawn.ts';

test('a surface is painted when it is uploaded, once, and not before', () => {
  let paints = 0;
  const pictures = { map: { id: 'map' }, normalMap: { id: 'normal' } };
  const surface = paintedWhenDrawn(() => {
    paints++;
    return { map: { image: pictures.map }, normalMap: { image: pictures.normalMap } } as never;
  }, { map: { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }, normalMap: {} });
  // What the store does with a surface before it is drawn: tile it, clone it, replace it.
  const tiled = surface.map.clone();
  tiled.repeat.set(3, 2); tiled.needsUpdate = true;
  const material = new THREE.MeshStandardMaterial({ map: tiled, normalMap: surface.normalMap });
  material.map = null; surface.map.dispose();
  assert.equal(paints, 0, 'a stand-in whose shipped picture came first is never painted');
  assert.equal(tiled.image, pictures.map);
  assert.equal(surface.normalMap.image, pictures.normalMap);
  assert.equal(paints, 1);
  assert.equal(tiled.source, surface.map.source);
  assert.ok(tiled.version > 0 && tiled.source.version > 0, 'Three only uploads what is marked');
  assert.equal(tiled.colorSpace, THREE.SRGBColorSpace);
  assert.equal(tiled.anisotropy, 8);
  assert.equal(tiled.wrapS, THREE.RepeatWrapping);
});
