// The rental limit is two tapes on a weeknight and four at the weekend. A store
// left running for days must follow the calendar, not the evening it opened.
import { after, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, loadStoreModule, page } from './scene-modules.ts';

const { takeTapeIntoCarry } = await loadStoreModule('store-checkout');
const THREE = await import('three');
after(closeStoreModules);
beforeEach(() => page.storage.clear());

const film = (n: number) => ({ id: `film-${n}`, title: `Film ${n}`, genres: [], year: 1994, duration: '', rating: '',
  overview: '', director: '', actors: [], localPath: '', libraryName: 'Movies' });

/** The parts of StoreScene the carry flow touches, with no renderer behind them. */
async function store() {
  const { ensureCarried } = await loadStoreModule('store-checkout');
  const scene: any = {
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), carried: null, rentalMode: true,
    slotsByPosition: new Map(), rebuildSSAOExclusionList() {}, requestRender() {}, onConsoleLog() {},
    rentalDevTimerOn: () => false,
  };
  scene.ensureCarried = () => ensureCarried(scene);
  return scene;
}
const taken = (scene: any, count: number) =>
  Array.from({ length: count }, (_, i) => film(i)).filter(m => takeTapeIntoCarry(scene, m, null)).length;

test('the weekend limit applies to a store that has been open since Thursday', async () => {
  mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 17, 20, 0) }); // Thursday evening
  try {
    const scene = await store();
    assert.equal(taken(scene, 5), 2);
    scene.carried.clearAll(true);
    mock.timers.setTime(new Date(2026, 11, 19, 20, 0).getTime()); // Saturday, same session
    assert.equal(taken(scene, 5), 4);
  } finally { mock.timers.reset(); }
});

test('a weekend limit does not outlive the weekend', async () => {
  mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 20, 20, 0) }); // Sunday evening
  try {
    const scene = await store();
    assert.equal(taken(scene, 5), 4);
    scene.carried.clearAll(true);
    mock.timers.setTime(new Date(2026, 11, 21, 20, 0).getTime()); // Monday
    assert.equal(taken(scene, 5), 2);
  } finally { mock.timers.reset(); }
});

test('without rental mode the limit stays one tape', async () => {
  const scene = await store();
  scene.rentalMode = false;
  assert.equal(taken(scene, 3), 1);
});
