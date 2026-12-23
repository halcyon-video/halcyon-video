import test from 'node:test';
import assert from 'node:assert/strict';
import { describeBuildFailure } from '../src/store-loading.ts';

test('a lost download offers another try, dead graphics offer the flat store', () => {
  for (const m of ['Failed to fetch dynamically imported module: x', 'Importing a module script failed.', 'error loading dynamically imported module']) {
    assert.equal(describeBuildFailure(new TypeError(m)).retry, true, m);
  }
  assert.equal(describeBuildFailure(new Error('Error creating WebGL context.')).retry, false);
});
