// A server that answers the headers and then goes quiet. The timeouts used to
// be cancelled at the headers, so the body could be waited on forever.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createMediaBrowserClient } from '../src/media-browser-client.ts';
import { fetchPlexLibraryList } from '../src/plex.ts';

const turn = () => new Promise((resolve) => setImmediate(resolve));

function body(t: TestContext) {
  let out!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({ start(c) { out = c; } });
  t.mock.method(globalThis, 'fetch', async () => new Response(stream));
  return {
    send: async (text: string) => { out.enqueue(new TextEncoder().encode(text)); await turn(); await turn(); },
    end: async () => { out.close(); await turn(); await turn(); },
  };
}

/** Outcome of a promise as far as it has got, without waiting on it. */
function watch(p: Promise<unknown>) {
  const seen = { state: 'waiting', value: undefined as unknown };
  p.then((v) => { seen.state = 'done'; seen.value = v; }, (e) => { seen.state = 'failed'; seen.value = e.message; });
  return seen;
}

test('a media server that stops mid-answer is given up on', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const wire = body(t);
  const seen = watch(createMediaBrowserClient('jellyfin').fetchPublicUsers('http://media.test'));
  await turn();
  await wire.send('[{"Id":"a",');
  t.mock.timers.tick(60_000);
  await turn(); await turn();
  assert.equal(seen.state, 'failed', 'it must not wait forever');
  assert.match(String(seen.value), /timed out/);
});

test('a slow answer that keeps arriving is never cut off', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const wire = body(t);
  const seen = watch(createMediaBrowserClient('jellyfin').fetchPublicUsers('http://media.test'));
  await turn();
  for (const part of ['[{"Id":"a",', '"Name":"Zo', 'e"}', ']']) {
    await wire.send(part);
    t.mock.timers.tick(50_000);
    await turn();
  }
  await wire.end();
  assert.equal(seen.state, 'done');
  assert.equal((seen.value as any)[0].name, 'Zoe');
});

test('a Plex server that stops mid-answer fails by name', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const wire = body(t);
  const seen = watch(fetchPlexLibraryList('http://plex.test:32400', 'tok'));
  await turn();
  await wire.send('{"MediaContainer":');
  t.mock.timers.tick(40_000);
  await turn(); await turn();
  assert.equal(seen.state, 'failed');
  assert.match(String(seen.value), /library list did not answer/);
});
