import test from 'node:test';
import assert from 'node:assert/strict';
import { libraryLabels } from '../src/library-labels.ts';

const movies = { name: 'Movies' };
const stream = { ...movies, streaming: true };

test('a single Movies destination keeps its name, including the public store', () => {
  assert.deepEqual(libraryLabels([stream]), ['MOVIES']);
  assert.deepEqual(libraryLabels([movies, { name: 'Kids' }]), ['MOVIES', 'KIDS']);
});

test('a mixed store keeps the local name regardless of shelf order', () => {
  assert.deepEqual(libraryLabels([movies, stream]), ['MOVIES', 'STREAMING']);
  assert.deepEqual(libraryLabels([stream, { name: ' Movies ' }]), ['STREAMING', 'MOVIES']);
  assert.equal(stream.name, 'Movies');
});

test('names from other servers cannot swallow an existing numbered destination', () => {
  const libs = [movies, movies, { name: 'Movies 2' }, stream, { name: 'Streaming' }];
  assert.deepEqual(libraryLabels(libs), ['MOVIES', 'MOVIES 3', 'MOVIES 2', 'STREAMING MOVIES', 'STREAMING']);
});
