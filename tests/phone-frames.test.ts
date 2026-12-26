// A phone that cannot keep up, from the first slow frame to the last resort.
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, loadStoreModule } from './scene-modules.ts';

const { PhoneFrames } = await loadStoreModule('phone-frames');
const { shadowReadingStopped } = await loadStoreModule('shadow-reading');
const three = await import('three');
after(closeStoreModules);

const kept = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k),
} });
let asked: { message: string; go: any; stay: any } | null = null;
beforeEach(() => {
  kept.clear(); asked = null;
  (globalThis as any).window.halcyonLoading = { fail: (message: string, go: any, stay: any) => { asked = { message, go, stay }; }, update() {}, reset() {} };
});

/** As much of a store as the frames touch. The chip finishes a frame when told to. */
function store(shadowMaps = true) {
  const chip = { done: true, fences: 0 };
  const gl = { SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3, isContextLost: () => false, getExtension: () => null,
    fenceSync: () => { chip.fences++; return {}; }, deleteSync() { chip.fences--; }, getSyncParameter: () => chip.done ? 3 : 4 };
  const spot = new three.SpotLight(); spot.castShadow = true;
  const sun = new three.DirectionalLight(); sun.castShadow = true;
  const material = new three.MeshStandardMaterial();
  const scene = new three.Scene(); scene.add(spot, sun, new three.Mesh(new three.BoxGeometry(), material));
  const seen: string[] = [];
  const it: any = {
    scene, camera: new three.PerspectiveCamera(), composer: null, outdoor: { sunLight: sun }, isRendering: true, resScale: 1, resScaleMin: .5, resScaleCap: 1,
    renderer: { getContext: () => gl, shadowMap: { enabled: shadowMaps, needsUpdate: false }, info: { programs: [] }, getRenderTarget: () => null, setRenderTarget() {},
      getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, render() {}, compile() { seen.push('compile'); } },
    programWarmupController: new AbortController(),
    pauseRendering() { it.isRendering = false; it.phone.rest(); seen.push('pause'); }, resumeRendering() { it.isRendering = true; seen.push('resume'); },
    applyRenderResolution() { seen.push(`scale ${it.resScale}`); }, requestRender() {},
  };
  it.phone = new PhoneFrames(it);
  let now = 1000;
  const frames = (count: number, ms: number) => { for (let i = 0; i < count; i++) { it.phone.begin(now); it.phone.drawn(); now += ms; } it.phone.begin(now); };
  return { it, chip, spot, sun, material, seen, frames };
}
const settled = async (ready: () => boolean) => { for (let i = 0; i < 200 && !ready(); i++) await new Promise(r => setTimeout(r, 5)); assert.ok(ready(), 'never settled'); };

test('one frame every five seconds: lighter first, then the visitor is asked once', async () => {
  const s = store(), screen = { up: false, show() { this.up = true; }, hide() { this.up = false; } };
  s.frames(5, 5000);
  assert.deepEqual(s.seen, [], 'what happens behind the loading screen is nobody\'s slow frame');
  s.it.phone.entered({ show: () => screen.show(), hide: () => screen.hide() });
  const version = s.material.version;
  s.frames(3, 5000);
  assert.deepEqual(s.seen, [], 'nothing is built inside the frame that decides');
  await settled(() => s.seen.includes('resume'));
  assert.equal(s.seen[0], 'pause', 'the last picture stays up while the shaders are rebuilt');
  assert.deepEqual(s.seen.slice(-2), ['scale 0.5', 'resume']);
  assert.equal(s.it.renderer.shadowMap.enabled, false);
  assert.equal(s.it.resScaleCap, .7);
  assert.equal(s.spot.castShadow, false);
  assert.equal(s.sun.castShadow, true, 'indoor-sun.ts knows the sun by its flag');
  assert.ok(s.material.version > version, 'its program is looked for again');
  assert.ok(shadowReadingStopped(), 'the next visit starts without');

  s.frames(3, 5000);
  assert.match(asked!.message, /2D store has the same movies/);
  assert.equal(screen.up, true); assert.equal(s.it.isRendering, false, 'the answer must not wait behind a slow frame');
  asked!.stay.run();
  assert.equal(screen.up, false); assert.equal(s.it.isRendering, true);
  asked = null; s.frames(10, 5000);
  assert.equal(asked, null, 'they said so');
});

test('a phone that recovers gets its sharpness back, and one that never crawled is left alone', async () => {
  const s = store(false); s.it.phone.entered({ show() {}, hide() {} });
  s.frames(600, 40); assert.deepEqual(s.seen, []);
  s.frames(20, 600); await settled(() => s.seen.includes('resume'));
  assert.ok(!s.seen.includes('compile'), 'no shadow maps to drop, nothing to rebuild');
  s.frames(200, 17); assert.equal(s.it.resScaleCap, .7);
  s.frames(60, 17); assert.equal(s.it.resScaleCap, 1);
});
