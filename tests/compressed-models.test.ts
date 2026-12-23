import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const { decodeModelBytes, fetchModelBytes } = await import('../src/compressed-models.ts');

const glb = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 9, 9, 9]);
const buffer = (bytes: Uint8Array) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

test('gzip twins decode to the original glTF bytes', async () => {
  const decoded = await decodeModelBytes(buffer(gzipSync(glb)));
  assert.deepEqual(new Uint8Array(decoded!), glb);
});

test('a host-decoded twin passes through; an HTML fallback page is rejected', async () => {
  assert.deepEqual(new Uint8Array((await decodeModelBytes(buffer(glb)))!), glb);
  assert.equal(await decodeModelBytes(buffer(new TextEncoder().encode('<!doctype html>'))), null);
});

test('fetch prefers the twin and falls back to the plain model', async () => {
  const requested: string[] = [];
  const serve = (twin: Uint8Array | null) => {
    globalThis.fetch = (async (url: string) => {
      requested.push(url);
      if (url.endsWith('.gz')) return twin ? new Response(twin) : new Response('missing', { status: 404 });
      return new Response(glb);
    }) as typeof fetch;
  };
  serve(gzipSync(glb));
  assert.deepEqual(new Uint8Array(await fetchModelBytes('models/a.glb', undefined, true)), glb);
  assert.deepEqual(requested, ['models/a.glb.gz']);
  requested.length = 0; serve(null);
  assert.deepEqual(new Uint8Array(await fetchModelBytes('models/a.glb', undefined, true)), glb);
  assert.deepEqual(requested, ['models/a.glb.gz', 'models/a.glb']);
  requested.length = 0; serve(gzipSync(glb));
  await fetchModelBytes('models/a.glb', undefined, false);
  assert.deepEqual(requested, ['models/a.glb']);
});

test('a twin with smaller pictures keeps every other byte of the model', async () => {
  const { withSmallerPictures } = await import('../tools/compressed-models.mjs' as string);
  const read = (glb: Buffer) => {
    const length = glb.readUInt32LE(12), gltf = JSON.parse(glb.toString('utf8', 20, 20 + length)), bin = glb.subarray(28 + length);
    return { gltf, bytes: (view: number) => { const { byteOffset = 0, byteLength } = gltf.bufferViews[view]; return bin.subarray(byteOffset, byteOffset + byteLength); } };
  };
  const plain = readFileSync('public/models/entrance-mat.glb'), small = withSmallerPictures(plain) as Buffer;
  const before = read(plain), after = read(small);
  assert.ok(small.length < plain.length * .7, `${plain.length} to ${small.length} bytes`);
  assert.equal(small.readUInt32LE(8), small.length);
  assert.deepEqual(after.gltf.accessors, before.gltf.accessors);
  assert.deepEqual(after.gltf.materials, before.gltf.materials);
  const pictures = new Set(before.gltf.images.map((image: { bufferView: number }) => image.bufferView));
  before.gltf.bufferViews.forEach((view: { byteLength: number }, index: number) => {
    if (!pictures.has(index)) assert.ok(before.bytes(index).equals(after.bytes(index)), `buffer view ${index}`);
  });
  for (const texture of after.gltf.textures) {
    const image = after.gltf.images[texture.extensions.EXT_texture_webp.source];
    assert.equal(image.mimeType, 'image/webp');
    assert.equal(after.bytes(image.bufferView).toString('latin1', 8, 12), 'WEBP');
  }
  assert.equal(withSmallerPictures(plain, () => null), plain, 'a model without a smaller picture is left as it is');
});

test('all bundled props come through their compressed twins', () => {
  assert.match(readFileSync('src/props.ts', 'utf8'), /fetchModelBytes\(url/);
});
