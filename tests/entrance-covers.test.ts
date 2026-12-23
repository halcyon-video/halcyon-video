import test from 'node:test';
import assert from 'node:assert/strict';
import { coversNear, ENTRANCE_COVERS } from '../src/entrance-covers.ts';
import { StorePlan } from '../src/store-plan.ts';
import type { JellyfinLibrary, Movie } from '../src/jellyfin.ts';
import type { SlottedFixture } from '../src/fixtures/index.ts';

const library = (count: number): JellyfinLibrary => ({ id: 'films', name: 'Films', genres: [],
  movies: Array.from({ length: count }, (_, i) => ({ id: 'f' + i, title: 'Made-up ' + String(i).padStart(5, '0'), year: 1990, duration: '90m',
    rating: 'PG', overview: '', director: '', actors: [], genres: [['Drama', 'Comedy', 'Action'][i % 3]], localPath: '', posterUrl: 'http://x/' + i } as Movie)) });
const eye = { x: 24, z: 9.5 };
const stand = (movie: Movie, x: number, z: number) => ({ getSlots: () => [{ movie, restingX: x, restingZ: z }] }) as unknown as SlottedFixture;

test('the covers fetched ahead stand by the door, and do not grow with the library (issue #373)', () => {
  for (const count of [300, 1000, 15000]) {
    const films = library(count), plan = new StorePlan([films]);
    plan.plan();
    const promoted = films.movies[count - 1], far = films.movies[count - 2];
    const covers = coversNear(eye, plan, [stand(far, -60, -90), stand(promoted, 22, 6)]);
    assert.equal(covers[0], promoted, 'the stand beside the door comes first');
    assert.ok(covers.length <= ENTRANCE_COVERS, `${covers.length} covers of ${count}`);
    assert.equal(new Set(covers).size, covers.length);
    assert.ok(!covers.includes(far), 'nothing from across the room');
  }
});
