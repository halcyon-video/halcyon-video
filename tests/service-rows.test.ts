import test from 'node:test';
import assert from 'node:assert/strict';
import { drawStreamingChoiceOverlays, startStreamingServiceChoice, cancelStreamingServiceChoice } from '../src/streaming-checkout.ts';

test('a finger fits each service row, and the mode is announced so the line can follow', () => {
  const changes: string[] = [];
  const scene = { mode: 'inspect', onModeChange: (m: string) => changes.push(m), onConsoleLog() {}, requestRender() {} } as never;
  const movie = { id: 'm', title: 'A Film', year: 1999, streaming: true,
    streamingServices: ['a', 'b', 'c'].map(id => ({ id, name: id, url: 'https://example.com' })) } as never;
  startStreamingServiceChoice(scene, movie);
  const rows: { y: number; size: number }[] = [];
  const ctx = { font: '', save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    fillText(text: string, _x: number, y: number) { if (/^\W*[ABC]$/.test(text)) rows.push({ y, size: Number(/(\d+)px/.exec(this.font)![1]) }); } };
  drawStreamingChoiceOverlays(ctx as never, { imgH: 683, window: { x: 60, y: 140, width: 300, bottom: 389 } }, movie);
  // 683 units is roughly 580 CSS px on a 390 px phone.
  assert.ok((rows[1].y - rows[0].y) * 0.85 >= 40, `rows ${rows[1].y - rows[0].y} units apart`);
  assert.ok(rows[0].size * 0.85 >= 18, `${rows[0].size} units of type`);
  assert.deepEqual(changes, ['inspect']);
  cancelStreamingServiceChoice(scene);
});
