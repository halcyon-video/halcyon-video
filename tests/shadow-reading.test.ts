import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k),
};
const { isPowerVR, mayReadShadows, rememberShadowReadingStopped, shadowReadingStopped } = await import('../src/shadow-reading.ts');
const { isSyncedConfigKey } = await import('../src/store-config-keys.ts');
const chip = (units: number) => ({ MAX_TEXTURE_IMAGE_UNITS: 34930, getParameter: () => units }) as any;
beforeEach(() => kept.clear());

test('the PowerVR family is known by name, or by its texture units when a browser hides the name', () => {
  for (const name of ['ANGLE (Imagination Technologies, PowerVR D-Series DXT-48-1536, OpenGL ES 3.2)', 'PowerVR B-Series BXM-8-256', 'PowerVR Rogue GE8320, or similar']) {
    assert.ok(isPowerVR(name, 16), name);
    assert.equal(mayReadShadows(name, chip(16)), false);
  }
  assert.equal(mayReadShadows('mTJkyZs0', chip(24)), false, 'Brave on a Pixel 10');
  for (const [name, units] of [['ANGLE (ARM, Mali-G715, OpenGL ES 3.2)', 16], ['ANGLE (Qualcomm, Adreno (TM) 830, OpenGL ES 3.2)', 16],
    ['Apple GPU', 16], ['ANGLE (AMD, AMD Radeon 860M Graphics, OpenGL ES 3.2)', 32], ['ANGLE (NVIDIA, NVIDIA GeForce RTX 5090 Direct3D11)', 16]] as const) {
    assert.equal(mayReadShadows(name, chip(units)), true, name);
  }
});

test('a device that broke on shadow maps goes without for a month, and only that device', () => {
  const now = Date.UTC(2026, 11, 26), day = 24 * 60 * 60_000;
  rememberShadowReadingStopped(now);
  assert.equal(shadowReadingStopped(now + 29 * day), true);
  assert.equal(shadowReadingStopped(now + 31 * day), false, 'drivers get repaired');
  assert.equal(shadowReadingStopped(now - 400 * day), false, 'a clock set back does not lock it in');
  assert.equal(isSyncedConfigKey([...kept.keys()][0]), false, 'another machine must not inherit it');
});

test('the hand switch wins either way', () => {
  kept.set('bb_debug_shadow_reading', '1');
  assert.equal(mayReadShadows('PowerVR D-Series DXT-48-1536', chip(24)), true);
  kept.set('bb_debug_shadow_reading', '0');
  assert.equal(mayReadShadows('Apple GPU', chip(16)), false);
});
