import test from 'node:test';
import assert from 'node:assert/strict';
import { bakeFloorLight, bakeFloorLightField, type FloorRect } from '../src/floor-light-bake.ts';

const bounds = { minX: -40, maxX: 40, minZ: -45, maxZ: 15 };
const at = (field: ReturnType<typeof bakeFloorLightField>, x: number, z: number) => {
  const col = Math.floor((x - bounds.minX) / (bounds.maxX - bounds.minX) * field.width);
  const row = Math.floor((bounds.maxZ - z) / (bounds.maxZ - bounds.minZ) * field.height);
  return field.data[row * field.width + col];
};

test('a turned footprint shades where it stands', () => {
  const rack: FloorRect = { cx: 0, cz: 0, w: 12, d: 1, yaw: Math.PI / 4 };
  const field = bakeFloorLightField([rack], bounds);
  assert.ok(at(field, 3.5, -3.5) < 0.75, 'local +X swings toward -Z');
  assert.ok(at(field, 3.5, 3.5) > 0.95);
});

test('open floor stays even and only wall contact darkens the edges', () => {
  const field = bakeFloorLightField([], bounds);
  assert.ok(Math.abs(at(field, 0, -15) - 1) < 0.01);
  assert.ok(at(field, -39.9, -15) < 0.8);
});

test('every value is finite and the texture stays small', () => {
  const rects = Array.from({ length: 60 }, (_, i) => ({ label: `fixture:f${i}`, cx: -38 + i * 1.3, cz: -40 + (i * 7) % 50, w: 3, d: 2, yaw: i }));
  const tex = bakeFloorLight(rects, bounds);
  assert.ok((tex.image.data as unknown as Uint16Array).every(v => (v & 0x7c00) !== 0x7c00));
  assert.ok((tex.image.data as unknown as Uint16Array).byteLength < 300_000);
});
