import test from 'node:test';
import assert from 'node:assert/strict';
import { backTrail, storeDepth } from '../src/back-trail.ts';

/** A browser's back stack: go() is asynchronous, as it is in every browser. */
function browser() {
  const entries: unknown[] = [null];
  let at = 0, pending = 0, left = false;
  let trail: ReturnType<typeof backTrail>;
  let depth: number | null = null;
  const steps: number[] = [];
  const history = {
    get state() { return entries[at]; },
    pushState(state: unknown) { entries.splice(++at, Infinity, state); },
    go(delta?: number) { pending += delta ?? 0; },
  };
  const move = (delta: number) => {
    if (at + delta < 0) { left = true; return; }
    at += delta; trail.popped(entries[at]);
  };
  let clock = 0;
  trail = backTrail(history, { depth: () => depth, step: () => { steps.push(depth!); depth!--; } }, () => clock);
  return {
    steps, stand(d: number | null) { depth = d; this.settle(); },
    settle() { for (let i = 0; i < 4; i++) { trail.sync(); clock += 150; if (pending) { const p = pending; pending = 0; move(p); } } },
    back() { move(-1); this.settle(); },
    get left() { return left; }, get length() { return entries.length; }, get at() { return at; },
  };
}

test('Back steps out of the service list, then the case, then leaves from the floor', () => {
  const b = browser();
  b.stand(null); b.stand(0); assert.equal(b.length, 1, 'the shop floor adds no entry');
  b.stand(1); b.stand(2);
  b.back(); assert.deepEqual(b.steps, [2]); assert.equal(b.left, false);
  b.back(); assert.deepEqual(b.steps, [2, 1]); assert.equal(b.left, false);
  b.back(); assert.equal(b.left, true, 'nothing left to step out of');
});

test("the store's own BACK takes its history entry with it", () => {
  const b = browser();
  b.stand(2); b.stand(0);
  assert.equal(b.at, 0); assert.deepEqual(b.steps, [], 'the cleanup is not a press');
  b.back(); assert.equal(b.left, true, 'one press leaves, not three');
});

test('a Back the store refuses is still a Back next time', () => {
  const b = browser();
  b.stand(1); b.back(); b.stand(1);
  b.back(); assert.deepEqual(b.steps, [1, 1]); assert.equal(b.left, false);
});

const ui = { isAnyOverlayOpen: false, isPlaybackActive: false, isLoginOpen: false, isSetupOpen: false };
const at = (mode: string, walkReturnPose: unknown = null) => ({ mode, walkReturnPose }) as never;
test('the floor is home on a phone and the overview is home on a computer', () => {
  assert.equal(storeDepth(at('walk-around'), true, ui, false, false), 0);
  assert.equal(storeDepth(at('overview'), true, ui, false, false), 1);
  assert.equal(storeDepth(at('overview'), false, ui, false, false), 0);
  assert.equal(storeDepth(at('walk-around'), false, ui, false, false), 1);
  assert.equal(storeDepth(at('inspect', {}), true, ui, true, false), 2);
  assert.equal(storeDepth(at('walk-around'), true, ui, false, true), 1, 'the address card');
  assert.equal(storeDepth(null, true, { ...ui, isAnyOverlayOpen: true, isLoginOpen: true }, false, false), 0, 'sign-in is an entrance');
});

test('a clerk search counts once above the standing spot, regardless of the parked camera', () => {
  const search = { ...ui, isAnyOverlayOpen: true, isSearchingFromWalk: true };
  for (const phone of [true, false]) {
    const walking = storeDepth(at('walk-around'), phone, ui, false, false);
    for (const under of ['library-select', 'overview', 'browse']) {
      assert.equal(storeDepth(at(under), phone, search, false, false), walking + 1);
    }
  }
});
