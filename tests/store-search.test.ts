import test from 'node:test';
import assert from 'node:assert/strict';
import type { Title } from '../src/providers/media-source-provider.ts';
import { catalogSearch, moveSearchSelection, searchScreen, searchShowsCase } from '../src/store-search.ts';

function movie(id: string, title: string, fields: Partial<Title> = {}): Title {
  return { id, title, year: 1995, director: '', actors: [], genres: [], duration: '',
    rating: '', overview: '', localPath: '', ...fields };
}

test('title matches precede credits and genres, preserving shelf order within each group', () => {
  const credits = movie('1', 'Far Away', { actors: ['Léa Harp'] });
  const contains = movie('2', 'The Harp');
  const starts = movie('3', 'Harp Lessons');
  const exact = movie('4', 'Harp');
  const director = movie('5', 'Strings', { director: 'D. Harp', genres: ['Music'] });
  const find = catalogSearch([{ movies: [credits, contains, starts, exact, director] }]);
  assert.deepEqual(find(' HARP '), [exact, starts, contains, credits, director]);
  assert.deepEqual(find('lea harp'), [credits]);
  assert.deepEqual(find('music'), [director]);
  assert.deepEqual(find('   '), []);
});

test('a release year narrows a remake or a credit without hiding a numeric title', () => {
  const first = movie('1', 'Au-delà', { year: 1987, director: 'O’Neill' });
  const second = movie('2', 'Au-delà', { year: 2018 });
  const number = movie('3', '1987', { year: 2010 });
  const find = catalogSearch([{ movies: [first, second, number] }]);
  assert.deepEqual(find('au dela (2018)'), [second]);
  assert.deepEqual(find("o'neill 1987"), [first]);
  assert.deepEqual(find('1987'), [number, first]);
  assert.deepEqual(find('au dela 2010'), []);
});

test('remove duplicate copies within a server without losing equal ids from another', () => {
  const a = movie('42', 'Sea', { sourceId: 'a' });
  const b = movie('42', 'Sky', { sourceId: 'b' });
  assert.deepEqual(catalogSearch([{ movies: [a, b] }, { movies: [a] }])('s'), [a, b]);
});

test('the highlighted row follows the selection through pages, wrap and a short last page', () => {
  const matches = Array.from({ length: 14 }, (_, i) => movie(String(i), 'Film ' + i, { streaming: true }));
  for (const [from, delta, to] of [[5, 1, 6], [6, -1, 5], [0, -1, 13], [13, 1, 0], [10, 6, 13], [6, -6, 0]]) {
    const index = moveSearchSelection(from, delta, matches.length);
    assert.equal(index, to);
    const { lines, selectedLine } = searchScreen('film', matches, index);
    assert.ok(selectedLine !== undefined);
    assert.equal(lines[selectedLine].trim().split(/\s{2,}/)[0], 'FILM ' + to);
    assert.ok(lines[1].startsWith((to + 1) + ' OF 14 '));
    assert.ok(lines.length <= 10 && lines.every(line => line.length <= 40));
  }
  assert.equal(moveSearchSelection(0, 1, 0), 0);
  assert.equal(searchScreen('no results', [], 0).selectedLine, undefined);
});

test('long queries keep the typed end visible and long names keep their year', () => {
  const film = movie('1', 'A very long title which stretches beyond the counter display');
  const screen = searchScreen('x'.repeat(100) + 'end', [film], 0);
  assert.match(screen.lines[0], /END$/);
  assert.ok(screen.lines[0].length <= 38);
  assert.match(screen.lines[2], /…\s+1995$/);
  assert.equal(searchShowsCase(film), false);
  assert.equal(searchShowsCase({ ...film, streaming: true }), true);
  assert.equal(searchShowsCase({ ...film, isSeries: true }), true);
});
