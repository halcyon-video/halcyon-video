import test from 'node:test';
import assert from 'node:assert/strict';
import { nearestCase, answerMissedTap, WALK_CLOSER } from '../src/walk-tap.ts';
import { welcomeHUDText } from '../src/store-welcome.ts';

const slot = (x: number, y: number, z: number, hidden = false) => ({ restingX: x, restingY: y, restingZ: z, hidden }) as never;

test('a finger that lands beside a case gets that case', () => {
  const a = slot(0, 3, 0), b = slot(0.5, 3, 0);
  assert.equal(nearestCase([a, b], { x: 0.35, y: 3, z: 0.1 }), b);
  assert.equal(nearestCase([a, b], { x: 0, y: 0, z: 0 }), null, 'the carpet is not a case');
  assert.equal(nearestCase([slot(0, 3, 0, true)], { x: 0, y: 3, z: 0 }), null, 'an empty space is not a case');
});

test('a case out of reach is answered on screen and never picked up', () => {
  const line = { textContent: 'before' };
  Object.assign(globalThis, { document: { getElementById: () => line }, window: { clearTimeout() {}, setTimeout: () => 1 } });
  try {
    let picked = 0;
    const scene = { slotsByPosition: new Map([['a', slot(0, 3, -20)]]), walkInspectSlot: () => { picked++; } } as never;
    const hit = (distance: number) => [{ distance, point: { x: 0, y: 3, z: -20 }, object: { visible: true, userData: {} } }] as never;
    assert.equal(answerMissedTap(scene, hit(20), 14), true);
    assert.equal(line.textContent, WALK_CLOSER); assert.equal(picked, 0);
    assert.equal(answerMissedTap(scene, hit(9), 14), true); assert.equal(picked, 1);
  } finally { Reflect.deleteProperty(globalThis, 'document'); Reflect.deleteProperty(globalThis, 'window'); }
});

test('the first line a phone shows says how to walk', () => {
  assert.match(welcomeHUDText(true), /THUMBSTICK/);
});
