import test from 'node:test';
import assert from 'node:assert/strict';
import { FLAT_SIDE, paintedOnce } from '../src/painted-once.ts';

const canvases: { width: number; height: number }[] = [];
globalThis.document = { createElement: () => {
  const canvas = { width: 0, height: 0, getContext: () => ({}) };
  canvases.push(canvas);
  return canvas;
} } as never;

test('the same print on three plinths is one picture with three owners', () => {
  let paints = 0;
  const ribbon = () => { paints++; };
  const made = canvases.length;
  const plinths = [0, 1, 2].map(() => paintedOnce(ribbon, 1024, 669));
  assert.equal(paints, 1);
  assert.equal(canvases.length, made + 1);
  assert.equal(new Set(plinths).size, 3, 'each fixture disposes a texture of its own');
  assert.equal(new Set(plinths.map(texture => texture.source)).size, 1, 'Three uploads a source once');
  assert.ok(plinths.every(texture => texture.version > 0));
  assert.notEqual(paintedOnce(ribbon, 1024, 700).source, plinths[0].source);
  assert.ok(FLAT_SIDE <= 16);
});
