import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import ts from 'typescript';

const map = { width: 384, height: 512, intensity: 1.4 };
const settled = () => new Promise(resolve => setTimeout(resolve, 5));

/** The real module on a phone whose lighting download answers with `response`. */
async function phoneLighting(response: object) {
  const stubs: Record<string, string> = {
    three: import.meta.resolve('three'),
    './asset-url': 'data:text/javascript,export const assetUrl = path => path;',
    './mobile-assets': 'data:text/javascript,export const compactAssets = () => true;',
    './entry-files': 'data:text/javascript,export const roomFile = file => file;',
    './themes': 'data:text/javascript,export const getActiveTheme = () => ({ id: "bb-1990" });',
  };
  const source = readFileSync('src/mobile-room-lighting.ts', 'utf8').replace(/from '([^']+)'/g, (_, name) => `from ${JSON.stringify(stubs[name])}`);
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  Object.assign(globalThis, { localStorage: { getItem: () => null }, fetch: async () => response });
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
}

const standIn = new THREE.Texture();
function room(lighting: { loadMobileRoomLighting: Function }) {
  const scene = new THREE.Scene(), bakes = { count: 0 };
  lighting.loadMobileRoomLighting(scene, new AbortController().signal, () => { bakes.count++; return standIn; }, () => {}, () => 'day');
  return { scene, bakes };
}

test('a phone that has the shipped map in time never bakes the stand-in', async () => {
  const lighting = await phoneLighting({ ok: true, json: async () => map, arrayBuffer: async () => new ArrayBuffer(map.width * map.height * 8) });
  const { scene, bakes } = room(lighting);
  assert.equal((scene.environment!.image as { height: number }).height, map.height, 'same program variant while waiting');
  lighting.updateMobileRoomLighting(scene, 'day');
  await settled();
  lighting.settleMobileRoomLighting(scene, 'day');
  assert.equal(bakes.count, 0);
  assert.equal(scene.environmentIntensity, map.intensity);
  // Another hour of the day has no shipped map: the stand-in is baked then, once.
  lighting.updateMobileRoomLighting(scene, 'night');
  assert.equal(scene.environment, standIn);
  assert.equal(scene.environmentIntensity, .55);
  lighting.updateMobileRoomLighting(scene, 'day');
  lighting.updateMobileRoomLighting(scene, 'night');
  assert.equal(bakes.count, 1);
});

test('without the shipped map the stand-in is baked just before the first draw', async t => {
  t.mock.method(console, 'warn', () => {});
  const lighting = await phoneLighting({ ok: false });
  const { scene, bakes } = room(lighting);
  await settled();
  lighting.updateMobileRoomLighting(scene, 'day');
  assert.equal(bakes.count, 0);
  lighting.settleMobileRoomLighting(scene, 'day');
  assert.equal(bakes.count, 1);
  assert.equal(scene.environment, standIn);
});

test('the scene settles its lighting before anything draws the room', () => {
  const source = readFileSync('src/three-scene.ts', 'utf8');
  const entry = source.slice(source.indexOf('const entranceOnly ='), source.indexOf('public deskApexZ()'));
  assert.ok(entry.indexOf('if (!entranceOnly) settleMobileRoomLighting') < entry.indexOf('prepareInitialViewPrograms'));
  assert.match(entry, /settleMobileRoomLighting\(this\.scene, this\.outdoor\.outsideMode\);\s*this\.animate\(\);/);
});
