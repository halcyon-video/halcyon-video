import test from 'node:test';
import assert from 'node:assert/strict';
import { storeVoiceLine } from '../src/store-voice.ts';

test('a listener hears the case, its back and the service', () => {
  const movie = { title: 'A Film', year: 1999, overview: 'Things happen.' };
  assert.equal(storeVoiceLine('inspect', movie, false, null, ''), 'In your hand: A Film, 1999.');
  assert.equal(storeVoiceLine('inspect', movie, true, null, 'AVAILABLE ON: HULU'), 'Back of the case. Things happen. AVAILABLE ON: HULU.');
  const services = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
  assert.match(storeVoiceLine('inspect', movie, true, { services, selectedIndex: 1 }, ''), /B, 2 of 2/);
});
