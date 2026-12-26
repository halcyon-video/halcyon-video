import test from 'node:test';
import assert from 'node:assert/strict';
import { fits } from '../src/floor-merchandising.ts';
import { validateLayout, type Footprint } from '../src/layout-validator.ts';

const bounds = { minX: -20, maxX: 42, minZ: -60, maxZ: 15 };
let seed = 11;
const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const shape = (label: string, spread: number): Footprint => ({
  label, kind: next() < .3 ? 'structure' : next() < .5 ? 'shelving' : 'fixture',
  cx: 11 + (next() - .5) * spread, cz: -20 + (next() - .5) * spread,
  w: .3 + next() * 14, d: .3 + next() * 6, yaw: next() < .5 ? 0 : next() * 6.3,
  ...(next() < .5 ? { clearance: next() * 5 } : {}),
});
/** The question as it is put to the validator, without looking at distance first. */
function clearByValidator(fp: Footprint, o: Footprint): boolean {
  const gap = Math.max(fp.clearance ?? 0, o.clearance ?? 0, o.kind === 'structure' ? 0 : 1.5) + .02;
  return !validateLayout([{ ...fp, w: fp.w + 2 * gap, d: fp.d + 2 * gap, clearance: 0 }, { ...o, clearance: 0 }],
    bounds, { minWalkway: 0 }).some(v => v.b && v.severity === 'error');
}

test('leaving out obstacles across the room never changes where a display may stand', () => {
  let free = 0, blocked = 0;
  for (let i = 0; i < 20000; i++) {
    const fp = shape('display', 20), o = shape('obstacle', 50);
    if (validateLayout([fp], bounds).length) continue;
    const answer = fits(fp, [o], bounds);
    assert.equal(answer, clearByValidator(fp, o), JSON.stringify([fp, o]));
    if (answer) free++; else blocked++;
  }
  assert.ok(free > 1000 && blocked > 1000, 'both answers have to occur');
});

test('an obstacle across the room is dismissed without measuring it', () => {
  let measured = 0;
  const far: Footprint = { label: 'far', kind: 'fixture', cx: 35, cz: -50, w: 3, d: 3,
    get yaw() { measured++; return 0; } };
  const display: Footprint = { label: 'display', kind: 'fixture', cx: 0, cz: 0, w: 3, d: 3, yaw: 0, clearance: 3 };
  assert.equal(fits(display, Array(50).fill(far), bounds), true);
  assert.equal(measured, 0);
});
