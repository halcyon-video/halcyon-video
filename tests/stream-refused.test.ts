// A stream the server will not give out lets the viewer go at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streamRefused } from '../src/stream-refused.ts';

test('a refused or unreadable playlist is final', () => {
  assert.equal(streamRefused({ details: 'manifestLoadError', response: { code: 404 } }), true);
  assert.equal(streamRefused({ details: 'manifestParsingError', response: { code: 200 } }), true);
  assert.equal(streamRefused({ details: 'fragLoadError', response: { code: 401 } }), true);
});

test('a busy server, a lost connection and a missing piece of the film are tried again', () => {
  for (const code of [0, 408, 429, 500, 503]) assert.equal(streamRefused({ details: 'manifestLoadError', response: { code } }), false);
  assert.equal(streamRefused({ details: 'manifestLoadTimeOut' }), false);
  assert.equal(streamRefused({ details: 'fragLoadError', response: { code: 404 } }), false);
  assert.equal(streamRefused({ details: 'bufferAppendError' }), false);
});
