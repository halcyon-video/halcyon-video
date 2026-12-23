import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { afterRoomFiles, fetchAhead, roomFile, roomFiles } from '../src/entry-files.ts';
import { mobileAssetPath } from '../src/mobile-assets.ts';

const eras = ['bb-1990', 'bb-1993', 'bb-2000', 'bb-2010'];

test('every file fetched ahead is one the hosted build ships', () => {
  for (const era of eras) for (const file of roomFiles(era)) {
    const shipped = mobileAssetPath(file, true).replace(/\.glb\.gz$/, '.glb'); // twins are written at build time
    assert.ok(existsSync(`public/${shipped}`), `${era}: ${shipped}`);
  }
});

test('the light and the counter lead, and the counter is the one that year asks for', () => {
  for (const era of eras) {
    const [, light, counter] = roomFiles(era);
    assert.equal(light, `lighting/${era}/store-environment.planes.gz`);
    const edition = era === 'bb-1990' ? '-1990' : era === 'bb-2010' ? '-2010' : '';
    assert.equal(counter, `models/checkout-counter-shield-laminate${edition}.glb.gz`);
  }
});

test('nothing more is asked for once the visitor has tapped, and a failure is no obstacle', async () => {
  const asked: string[] = [];
  let left = false;
  await fetchAhead(['a', 'b', 'c', 'd', 'e'], () => left, (async (url: string) => {
    asked.push(url);
    if (url === 'a') throw new Error('lost');
    if (url === 'c') left = true;
    return new Response('x');
  }) as typeof fetch, 1);
  assert.deepEqual(asked, ['a', 'b', 'c']);
});

test('shoppers let the light and the surfaces pass, but not for ever', async () => {
  const phone = globalThis as { matchMedia?: unknown };
  phone.matchMedia = () => ({ matches: true });
  try {
    let arrive!: () => void, shoppers = false;
    roomFile(new Promise<void>(resolve => { arrive = resolve; }));
    const waited = afterRoomFiles().then(() => { shoppers = true; });
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(shoppers, false);
    arrive(); await waited;
    roomFile(new Promise(() => {}));
    await afterRoomFiles(20);
  } finally { delete phone.matchMedia; }
});
