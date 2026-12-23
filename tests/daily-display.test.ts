// The floor displays change overnight, by the clock on the wall of the store.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.TZ = 'America/Los_Angeles';
const { closeStoreModules, loadStoreModule } = await import('./scene-modules.ts');
const { dailySeed } = await loadStoreModule('store-layout');
after(closeStoreModules);

test('the day lasts until midnight here, not until midnight in Greenwich', (t) => {
  const at = (iso: string) => { t.mock.timers.reset(); t.mock.timers.enable({ apis: ['Date'], now: new Date(iso) }); return dailySeed(); };
  const evening = at('2026-12-22T21:00:00-08:00');
  assert.equal(evening, '2026-12-22');
  assert.equal(at('2026-12-22T09:00:00-08:00'), evening);
  assert.equal(at('2026-12-23T00:01:00-08:00'), '2026-12-23');
  assert.equal(at('2026-03-05T12:00:00-08:00'), '2026-03-05');
});
