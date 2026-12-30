import { test } from 'node:test';
import assert from 'node:assert/strict';
import { labelWindow, sleevePages, sleevePageSpeech } from '../src/sleeve-reader.ts';
import type { BoxLayout } from '../src/video-case.ts';
import type { Movie } from '../src/jellyfin.ts';

const movie = {
  title: "The Long Journey Home", year: 1987, duration: '105 min', rating: 'PG',
  overview: ('The river flows down from the mountains. ').repeat(14).trim(),
  director: 'One Director', actors: ['First Actor', 'Second Actor'], genres: ['Family', 'Adventure'],
} as Movie;
const measure = (text: string) => [...text].length * 10;

for (const layout of [{ standardVhs: true }, { dvdBlue: true }, { dvd2003: true }, { plain: true }]) {
  test('complete text fits the printed area for ' + Object.keys(layout)[0], () => {
    const { width, y, bottom } = labelWindow(layout as BoxLayout);
    const pages = sleevePages(movie, ['MAX', 'HULU'], width, bottom - y, measure);
    for (const page of pages) {
      assert.ok(page.lines.length > 0 && 38 + page.lines.length * 22 <= bottom - y);
      for (const line of page.lines) assert.ok(measure(line) <= width - 8);
    }
    const part = (heading: string) => pages.filter(p => p.heading === heading).flatMap(p => p.lines).join(' ');
    assert.equal(part('STORY'), movie.overview);
    assert.match(part('CREDITS'), /One Director First Actor Second Actor/);
    assert.match(part('FILM DETAILS'), /1987.*105 min.*PG.*MAX HULU/);
    assert.match(sleevePageSpeech({ pages, index: 1 } as never), /Page 2 of \d+\./);
  });
}

test('very long unbroken words are preserved without crossing the print margins', () => {
  const overview = '界'.repeat(360);
  const pages = sleevePages({ ...movie, overview, director: 'Unknown Director', actors: [] }, [], 280, 288, measure);
  assert.equal(pages.filter(p => p.heading === 'STORY').flatMap(p => p.lines).join(''), overview);
  assert.ok(pages.every(p => p.lines.every(s => measure(s) <= 272)));
  assert.ok(!pages.some(p => p.heading === 'CREDITS'));
});

test('a sleeve with sparse metadata still identifies the film and avoids made-up credits', () => {
  const pages = sleevePages({ ...movie, director: 'Unknown Director', actors: [], overview: 'No synopsis available yet.', duration: 'N/A' }, [], 280, 288, measure);
  assert.deepEqual(pages.map(page => page.heading), ['FILM DETAILS']);
  assert.ok(pages[0].lines.includes(movie.title));
  assert.doesNotMatch(pages[0].lines.join(' '), /Unknown Director|N\/A|Available on/);
});
