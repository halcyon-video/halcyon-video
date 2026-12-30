import test from 'node:test';
import assert from 'node:assert/strict';
import { bakeFloorLight, bakeFloorLightField, occluderHeight, type FloorRect } from '../src/floor-light-bake.ts';

const bounds = { minX: -40, maxX: 40, minZ: -45, maxZ: 15 };
const at = (field: ReturnType<typeof bakeFloorLightField>, x: number, z: number) => {
  const col = Math.floor((x - bounds.minX) / (bounds.maxX - bounds.minX) * field.width);
  const row = Math.floor((bounds.maxZ - z) / (bounds.maxZ - bounds.minZ) * field.height);
  return field.data[row * field.width + col];
};
const mean = (data: Float32Array) => data.reduce((n, v) => n + v, 0) / data.length;

test('a panel brightens the carpet under it and leaves the far corner darker', () => {
  const field = bakeFloorLightField([], [{ x: 0, z: -15 }], bounds, 12);
  assert.ok(at(field, 0, -15) > 1.2);
  assert.ok(at(field, 0, -15) > at(field, 20, -15) && at(field, 20, -15) > at(field, 38, 5));
});

test('an even grid of panels keeps the open floor at its approved brightness', () => {
  const lamps = [];
  for (let x = -35; x <= 35; x += 10) for (let z = -40; z <= 10; z += 10) lamps.push({ x, z });
  const lit = bakeFloorLightField([], lamps, bounds, 12), plain = bakeFloorLightField([], [], bounds, 12);
  assert.ok(Math.abs(mean(lit.data) - mean(plain.data)) < 0.03);
});

test('a shelf throws its shadow away from the panel, on the right side of the room', () => {
  // The other panels are far off; they keep the average from being all one pool.
  const lamps = [{ x: 0, z: -20 }, ...[-35, 35].flatMap(x => [-40, -15, 10].map(z => ({ x, z })))];
  const shelf: FloorRect = { label: 'shelving:unit-0', cx: 6, cz: -20, w: 2, d: 12, yaw: 0 };
  const field = bakeFloorLightField([shelf], lamps, bounds, 12);
  const open = bakeFloorLightField([], lamps, bounds, 12);
  const shade = (x: number, z: number) => at(field, x, z) / at(open, x, z);
  assert.ok(shade(9, -20) < 0.75 * shade(-9, -20));
  assert.ok(shade(9, -5) > 0.8 * shade(-9, -5), 'the shadow follows z, not its mirror');
});

test('a turned footprint shades where it stands', () => {
  const rack: FloorRect = { cx: 0, cz: 0, w: 12, d: 1, yaw: Math.PI / 4 };
  const field = bakeFloorLightField([rack], [], bounds, 12);
  assert.ok(at(field, 3.5, -3.5) < 0.75, 'local +X swings toward -Z');
  assert.ok(at(field, 3.5, 3.5) > 0.95);
});

test('with no known panels only the contact shading remains', () => {
  const field = bakeFloorLightField([], [], bounds, 12);
  assert.ok(Math.abs(at(field, 0, -15) - 1) < 0.01);
  assert.ok(at(field, -39.9, -15) < 0.8);
});

test('every value is finite and the texture stays small', () => {
  const rects = Array.from({ length: 60 }, (_, i) => ({ label: `fixture:f${i}`, cx: -38 + i * 1.3, cz: -40 + (i * 7) % 50, w: 3, d: 2, yaw: i }));
  const lamps = Array.from({ length: 40 }, (_, i) => ({ x: -36 + (i % 8) * 10, z: -42 + Math.floor(i / 8) * 11 }));
  const tex = bakeFloorLight(rects, lamps, bounds, 12);
  assert.ok((tex.image.data as unknown as Uint16Array).every(v => (v & 0x7c00) !== 0x7c00));
  assert.ok((tex.image.data as unknown as Uint16Array).byteLength < 300_000);
});

test('counters stand waist high and columns reach the ceiling', () => {
  assert.equal(occluderHeight('structure:return-front-angle', 12), 3.6);
  assert.equal(occluderHeight('structure:counter-band-nav', 12), 3.6);
  assert.equal(occluderHeight('fixture:mirror-column-back', 12), 12);
  assert.equal(occluderHeight('fixture:clubhouse-family-side', 12), 4.6);
});
