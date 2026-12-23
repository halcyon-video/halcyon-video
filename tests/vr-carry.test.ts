// What a headset's trigger may put in the visitor's hand: a tape that can be
// carried to the counter, never a case that only stands for something else.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, loadStoreModule } from './scene-modules.ts';

const walk = await loadStoreModule('store-walk');
after(closeStoreModules);

let reached = 0;
const scene = { rentalMode: false, onConsoleLog() {}, ensureCarried() { reached++; return { capacity: 1, canTake: () => 'duplicate' }; } };
const take = (movie: object) => { reached = 0; walk.walkTakeSlot(scene, { movie: { id: 'x', title: 'X', ...movie } }); return reached; };

test('a film goes to the hand', () => { assert.equal(take({}), 1); });

for (const kind of ['streaming', 'comingSoon', 'discovery', 'collectionGap', 'game', 'isSeries'])
  test(`a case marked ${kind} stays on its shelf`, () => { assert.equal(take({ [kind]: true }), 0); });
