import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Faces are asked for as soon as the module is read, so the page has to be there first.
const landing: (() => void)[] = [];
(globalThis as never as { FontFace: unknown }).FontFace = class { load() { return new Promise(done => { landing.push(() => done(this)); }); } };
(globalThis as never as { document: unknown }).document = { fonts: { add() {} } };
registerHooks({ resolve: (name, context, next) => next(name === './bundled-fonts' ? './bundled-fonts.ts' : name, context),
  load: (url, context, next) => url.endsWith('.woff2')
  ? { format: 'module', source: `export default ${JSON.stringify(url)}`, shortCircuit: true } : next(url, context) });
const { BB_ARCHIVO_BLACK, bundledFontReady, ensureBundledFont } = await import('../src/bundled-fonts.ts');
const { paintWithFont } = await import('../src/paint-with-font.ts');

test('a sign is painted twice only while its face is on the way', async () => {
  let paints = 0;
  paintWithFont(BB_ARCHIVO_BLACK, () => { paints++; });
  assert.equal(paints, 1, 'never an empty sign');
  landing.forEach(land => land());
  await new Promise<void>(done => ensureBundledFont(BB_ARCHIVO_BLACK, done));
  assert.equal(paints, 2);
  assert.ok(bundledFontReady(BB_ARCHIVO_BLACK));
  paintWithFont(BB_ARCHIVO_BLACK, () => { paints++; });
  assert.equal(paints, 3, 'with the face here, once');
  paintWithFont('a face of the host', () => { paints++; });
  assert.equal(paints, 4);
});
