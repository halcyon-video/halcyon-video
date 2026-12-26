import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { shadowDepthProgramViews } from '../src/program-warmup.ts';
import { shareSolidShadowDepth } from '../src/shadow-depth-maps.ts';

shareSolidShadowDepth();
const picture = new THREE.Texture();
const caster = (options: THREE.MeshStandardMaterialParameters) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(options));
  mesh.castShadow = true;
  return mesh;
};
const depths = (...meshes: THREE.Mesh[]) => {
  const room = new THREE.Scene();
  room.add(...meshes);
  return shadowDepthProgramViews(room, THREE.PCFShadowMap, new AbortController().signal).children
    .map(view => (view as THREE.Mesh).material as THREE.MeshDepthMaterial);
};

test('a solid caster needs one depth program, whatever pictures it wears', () => {
  const materials = depths(caster({}), caster({ map: picture }), caster({ map: picture, alphaMap: picture }));
  assert.equal(materials.length, 1);
  assert.equal(materials[0].map, null);
});

test('a cut-out caster keeps the picture its shadow is cut from', () => {
  const [solid, cut] = depths(caster({ map: picture }), caster({ map: picture, alphaTest: .5 }));
  assert.equal(solid.map, null);
  assert.equal(cut.map, picture);
});

test('the material Three reuses for every caster follows each one in turn', () => {
  // WebGLShadowMap assigns alphaMap, alphaTest and map to one shared material.
  const shared = new THREE.MeshDepthMaterial();
  shared.alphaTest = .5; shared.map = picture;
  assert.equal(shared.map, picture);
  shared.alphaTest = 0; shared.map = picture;
  assert.equal(shared.map, null);
  shared.alphaTest = .5;
  assert.equal(shared.clone().map, picture);
});
