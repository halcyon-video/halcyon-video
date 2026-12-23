// Two media servers can hand out the same item id for different films. What
// the customer carries, checks out and still holds after a reload must stay
// the film they picked, not the first one in the catalog with that number.
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, loadStoreModule, page } from './scene-modules.ts';

const { CarriedTapes, CARRY_STORAGE_KEY } = await loadStoreModule('carried-tapes');
const { findTitleByCarryId } = await loadStoreModule('media-sources');
const THREE = await loadStoreModule('three-scene').then(() => import('three'));
after(closeStoreModules);
beforeEach(() => page.storage.clear());

const film = (sourceId: string | undefined, title: string) => ({ id: '101', sourceId, title, genres: [], year: 1994,
  duration: '', rating: '', overview: '', director: '', actors: [], localPath: '', libraryName: 'Movies' });
const own = film('home', 'The Film On Your Own Server'), friend = film('friend', "The Friend's Film");
const catalog = [{ movies: [own] }, { movies: [friend] }];
const tapes = (capacity = 2) => new CarriedTapes(new THREE.Scene(), new THREE.PerspectiveCamera(), capacity);

test('a finished checkout names the film that was carried to the counter', () => {
  const carried = tapes();
  assert.equal(carried.take(friend, null, null, 0), 'ok');
  let ids: string[] = [];
  const spot = { x: 0, y: 0, z: 0, rotY: 0 };
  carried.beginCheckout(0, [spot], spot, { onCounter() {}, onBagged() {}, onComplete: (done: string[]) => { ids = done; } });
  for (let now = 0; now <= 10_000; now += 50) carried.update(now, 0, 0, 0);
  assert.equal(ids.length, 1);
  assert.equal(findTitleByCarryId(catalog, ids[0])?.title, friend.title);
});

test('a reload puts the same film back in your hands', () => {
  tapes().take(friend, null, null, 0);
  const [stored] = JSON.parse(page.storage.get(CARRY_STORAGE_KEY)!);
  assert.equal(findTitleByCarryId(catalog, stored)?.title, friend.title);
});

test('two films that share a number across servers are not the same tape', () => {
  const carried = tapes();
  carried.take(own, null, null, 0);
  assert.equal(carried.take(friend, null, null, 0), 'ok');
  assert.equal(carried.take(friend, null, null, 0), 'full');
});

test('a single-server store keeps writing bare ids', () => {
  tapes().take(film(undefined, 'Only Film'), null, null, 0);
  assert.equal(page.storage.get(CARRY_STORAGE_KEY), '["101"]');
});
