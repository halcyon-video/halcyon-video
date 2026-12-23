// The 2.5D store: every film can be found, and a film's own words are only words.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { closeStoreModules, FakeElement, loadStoreModule } from './scene-modules.ts';

const { buildLibraryRows } = await loadStoreModule('flat/flat-rows');
const { openDetailsOverlay } = await loadStoreModule('flat/flat-detail');
const { buildAwning } = await loadStoreModule('flat/flat-store');
after(closeStoreModules);
Object.assign(FakeElement.prototype, { toDataURL: () => 'data:,', scrollTo() {} });

const film = (id: string, more: object = {}) => ({
  id, title: id, year: 1960, duration: '90m', rating: 'PG', overview: '', director: '', actors: [], genres: ['Drama'], localPath: '', ...more,
});
const all = (el: any): any[] => [el, ...(el.children ?? []).flatMap(all)];

test('films without a genre have a row of their own', () => {
  const movies = [film('With'), film('Without', { genres: [] }), film('Unknown', { genres: undefined })];
  const rows = buildLibraryRows({ id: 'l', name: 'Films', movies, genres: ['Drama'] });
  const cases = all(rows).map((el) => el.movie?.id).filter(Boolean);
  assert.deepEqual([...new Set(cases)].sort(), ['Unknown', 'With', 'Without']);
  const titles = all(rows).filter((el) => el.className === 'flat-row-title').map((el) => el.textContent);
  assert.equal(titles.at(-1), 'More Titles');
});

test('what a server says about a film is shown, never run', () => {
  const evil = '<img src=x onerror="steal()">';
  const mount = new FakeElement('div');
  openDetailsOverlay(film('f', { title: `Tom & Jerry ${evil}`, overview: evil, director: evil, actors: [evil], studios: [evil], rating: evil, duration: evil, backdropUrl: `http://media.test/a?b=1&c="${evil}` }), new FakeElement('div'), mount);
  const html = mount.children[0].innerHTML;
  assert.doesNotMatch(html, /onerror="/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /Tom &amp; Jerry &lt;img/);
});

test('a plot keeps its line breaks and shows none of its markup', () => {
  const mount = new FakeElement('div');
  openDetailsOverlay(film('f', { overview: 'First.<br><br />Second, <i>slowly</i>. 1 < 2 <br onclick="steal()">' }), new FakeElement('div'), mount);
  const html = mount.children[0].innerHTML;
  assert.ok(html.includes('First.<br><br>Second, slowly. 1 &lt; 2 &lt;br onclick=&quot;'), html.match(/overview">[^\n]*/)?.[0]);
});

test('the name over the door is whole on a phone, and as large as ever on a desk', () => {
  const css = readFileSync(new URL('../src/flat/flat.css', import.meta.url), 'utf8');
  const rule = /\.flat-awning-text \{([^}]*)\}/.exec(css)![1];
  const lettering = (name: string, screen: number) => {
    const text = all(buildAwning(name)).find((el) => el.className === 'flat-awning-text');
    const px = (property: string, em = 0): number => Function('min', `return ${new RegExp(`${property}:([^;]+);`).exec(rule)![1]
      .replace(/var\(--awning-letters, \d+\)/, text.style['--awning-letters']).replace('calc', '')
      .replace(/([\d.]+)(rem|vw|em|px)/g, (_, n, unit) => `(${n} * ${{ rem: 16, vw: screen / 100, em, px: 1 }[unit as 'px']})`)}`)(Math.min);
    const size = px('font-size');
    return { size, spacing: px('letter-spacing', size) };
  };
  // What each name takes in the face, in em: the sum of Archivo Black's own widths.
  for (const [name, em] of [['HALCYON', 5.5], ['MOVIE PALACE VIDEO', 12.28]] as const) {
    for (const screen of [320, 360, 390, 430]) {
      const { size, spacing } = lettering(name, screen);
      assert.ok(em * size + name.length * spacing <= screen, `${name} at ${screen}: ${size}px`);
    }
  }
  const desk = lettering('HALCYON', 1280);
  assert.equal(desk.size, 60.8);
  assert.equal(Math.round(desk.spacing), 12);
});
