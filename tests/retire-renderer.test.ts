import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { retireRenderer } from '../src/retire-renderer.ts';

test('a retired store gives its graphics context back, after its canvas has left the page', () => {
  const order: string[] = [];
  retireRenderer({
    setRenderTarget() {},
    render: (scene: any) => order.push(`last frame, ${scene.children.length} objects`),
    dispose: () => order.push('dispose'),
    domElement: { remove: () => order.push('canvas removed') },
    forceContextLoss: () => order.push('context released'),
  } as any);
  assert.deepEqual(order, ['last frame, 0 objects', 'dispose', 'canvas removed', 'context released']);
});

test('the store retires its renderer that way, and the recovery handler lets it go', () => {
  const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
  assert.match(read('three-scene.ts'), /retireRenderer\(this\.renderer\)/);
  const handler = read('context-loss.ts').split("canvas.addEventListener('webglcontextlost'")[1];
  assert.ok(handler.indexOf('if (!canvas.isConnected) return;') < handler.indexOf('location.reload'),
    'a planned release must never restart the front end');
  assert.ok(handler.indexOf('if (!canvas.isConnected) return;') > 0);
});
