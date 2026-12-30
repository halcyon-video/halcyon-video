import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StoreScene } from '../src/three-scene.ts';
import { desktopLayout } from '../src/desktop-controls.ts';

function scene(properties: Record<string, unknown>): StoreScene {
  return {
    renderer: { xr: { isPresenting: false } },
    getSelectedMovie: () => null, canHoldToCheckout: () => false,
    ...properties,
  } as unknown as StoreScene;
}

test('the room, displays and TV peek advertise the controls they own', () => {
  const room = scene({ mode: 'overview', subNav: { row: 0 } });
  assert.equal(desktopLayout(room), 'sections');
  room.subNav!.row = 1;
  assert.equal(desktopLayout(room), 'displays');
  const tv = { mode: 'overview', tvPeek: { tvIdx: 0 } };
  assert.equal(desktopLayout(scene(tv)), 'staticTv');
  assert.equal(desktopLayout(scene({ ...tv, ambientTvs: { getPlayingMovie: () => ({ id: 'film' }) } })), 'tv');
  for (const disabled of [{ isWalkAroundMode: true }, { reelMode: true }, { renderer: { xr: { isPresenting: true } } }]) {
    assert.equal(desktopLayout(scene({ mode: 'overview', ...disabled })), '');
  }
});

test('the desktop never offers to inspect a blank spot or check out an empty stack', () => {
  assert.equal(desktopLayout(scene({ mode: 'browse' })), 'empty');
  assert.equal(desktopLayout(scene({ mode: 'browse', claspCursorActive: true })), 'clasp');
  assert.equal(desktopLayout(scene({ mode: 'checkout' })), 'desk');
  assert.equal(desktopLayout(scene({ mode: 'checkout', carried: { count: 1 } })), 'register');
});

test('streaming actions follow the held face, reader and explicit handoff', () => {
  const stream = { mode: 'inspect', getSelectedMovie: () => ({ streaming: true, isSeries: true }) };
  assert.equal(desktopLayout(scene(stream)), 'stream');
  assert.equal(desktopLayout(scene({ ...stream, isFlipped: true })), 'details');
  assert.equal(desktopLayout(scene({ ...stream, isFlipped: true, sleeveReader: {} })), 'reader');
});

test('stock notices stay visible and local cases keep their own actions', () => {
  const held = (movie: object, extra = {}) => desktopLayout(scene({
    mode: 'inspect', getSelectedMovie: () => movie, ...extra,
  }));
  for (const movie of [{ comingSoon: true }, { discovery: true }, { collectionGap: true }]) {
    assert.equal(held(movie), '');
  }
  assert.equal(held({}), 'play');
  assert.equal(held({}, { carryMode: true, rentalMode: true }), 'take');
  assert.equal(held({}, { isFlipped: true, highlightedBackRegionName: 'Actor' }), 'cast');
  assert.equal(held({ isSeries: true }, { heroFace: 2 }), 'episodes');
  assert.equal(held({ isSeries: true }, { heroFace: 3 }), 'seasons');
});
