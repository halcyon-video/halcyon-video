// node tests/flat-store.browser.mjs — real shelf geometry, input and modal returns.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer';

const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'flat-fixture',
    configureServer(vite) {
      vite.middlewares.use('/flat-test', (_, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/styles.css"><div id="canvas-container"></div>');
      });
    },
  }],
});

let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({
    args: ['--no-sandbox'], env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: 'unix:path=/dev/null' },
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const [width, height] of [[1280, 720], [390, 844], [320, 568], [568, 320]]) {
    const phone = width < 800;
    await page.setViewport({ width, height, isMobile: phone, hasTouch: phone });
    await page.goto(server.resolvedUrls.local[0] + 'flat-test');
    await page.evaluate(async () => {
      const { bootFlatStore } = await import('/src/flat/flat-store.ts');
      const { dispatchFlatInput } = await import('/src/flat/flat-input.ts');
      const { openFlatSearchOverlay } = await import('/src/flat/flat-search.ts');
      const root = document.getElementById('canvas-container');
      const films = ['Action', 'Comedy', 'Drama'].flatMap((genre, row) =>
        Array.from({ length: row === 2 ? 1 : 32 }, (_, n) => ({
          id: genre + n, title: genre + ' Movie ' + n, year: 1998, rating: 'PG',
          genres: [genre], overview: 'A long synopsis. '.repeat(120), duration: '97m',
          actors: ['An Actor'], director: 'A Director', localPath: '', is4k: true,
          posterUrl: n === 31 ? undefined : '/demo-posters/metropolis.jpg',
          primaryImageAspectRatio: row === 1 && n % 3 === 0 ? 1.36 : .67,
        })));
      Object.assign(films[0], {
        streaming: true, streamingServices: [
          { name: 'First', url: 'https://example.org/1' },
          { name: 'Second', url: 'https://example.org/2' },
        ],
      });
      window.open = url => { window.chosenLink = url; };
      const libraries = [{ id: 'l', name: 'Family films and home movies', movies: films }];
      window.HTPC = { openSearch: () => openFlatSearchOverlay(libraries, 'l', root) };
      window.remote = dispatchFlatInput;
      bootFlatStore(libraries, root);
      await document.fonts.ready;
    });
    const press = key => page.keyboard.press(key);
    const remote = key => page.evaluate(k => window.remote(k), key);
    const tracks = () => page.evaluate(() => Array.from(document.querySelectorAll('.flat-row-scroll-container'), t => t.scrollLeft));
    if (phone) await page.tap('.flat-library-card');
    else await press('Enter');
    await page.waitForSelector('.case.is-focused');
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => {
      const face = document.querySelector('.case__front');
      return face.children.length === 1 && face.firstElementChild.tagName === 'IMG'
        && getComputedStyle(face, '::before').content === 'none'
        && getComputedStyle(face, '::after').content === 'none'
        && document.querySelector('.case__front--missing').textContent === 'Action Movie 31'
        && document.querySelector('.flat-header').scrollWidth <= innerWidth
        && document.querySelector('.flat-content').scrollWidth <= innerWidth;
    }), true);

    // Pan both rows to different places. Park the pointer over the rack so
    // synthetic hover events caused by the scroll cannot hijack the remote.
    await page.mouse.move(60, 160);
    for (let i = 0; i < 17; i++) await remote('ArrowRight');
    await page.evaluate(() => { document.querySelectorAll('.flat-row-scroll-container')[1].scrollLeft = 170; });
    const before = await tracks();
    assert.ok(before[0] > 170 && before[1] === 170);
    const below = await page.evaluate(() => {
      const item = document.activeElement.getBoundingClientRect();
      const x = item.left + item.width / 2;
      const cases = [...document.querySelectorAll('.flat-row:nth-child(2) .case')];
      const distance = el => {
        const rect = el.getBoundingClientRect();
        return Math.max(rect.left - x, x - rect.right, 0);
      };
      return cases.sort((a, b) => distance(a) - distance(b))[0].dataset.movieId;
    });
    const selected = () => page.evaluate(() => document.activeElement.dataset.movieId);
    await press('ArrowDown');
    assert.equal(await selected(), below);
    assert.deepEqual(await tracks(), before);
    await remote('ArrowDown');
    assert.equal(await selected(), 'Drama0');
    assert.deepEqual(await tracks(), before);
    await remote('ArrowUp');
    await press('ArrowUp');
    assert.deepEqual(await tracks(), before);
    await press('Enter');
    await page.waitForSelector('.flat-detail-overlay.visible');
    await press('Escape');
    await page.waitForSelector('.flat-detail-overlay', { hidden: true });
    assert.deepEqual(await tracks(), before);
    await press('Escape');
    await page.waitForSelector('.flat-library-card.is-focused');
    await press('Enter');
    await page.waitForSelector('.flat-row-turn:last-of-type:not(:disabled)');
    await page.click('.flat-row-turn:last-of-type');
    assert.ok((await tracks())[0] > 0);
    const afterPage = await tracks();
    const activate = selector => phone ? page.tap(selector) : page.click(selector);
    await activate('#btn-flat-search');
    await page.waitForSelector('.flat-search-input');
    await page.keyboard.type('Action');
    await page.waitForSelector('.flat-search-results-grid .case');
    await activate('.flat-search-results-grid .case');
    await page.waitForSelector('.flat-detail-overlay.visible');
    assert.ok(await page.$eval('.flat-search-overlay', el => el.inert));
    const sleeve = await page.evaluate(() => {
      const sheet = document.querySelector('.flat-detail-container');
      const reader = document.querySelector('.flat-sleeve-body');
      const buttons = [...sheet.querySelectorAll('button, select')];
      return {
        title: sheet.querySelector('h1').textContent,
        fits: sheet.scrollWidth <= sheet.clientWidth && reader.scrollWidth <= reader.clientWidth,
        actions: buttons.length === 3 && buttons.every(el => {
          const box = el.getBoundingClientRect();
          return box.top >= 0 && box.bottom <= innerHeight && box.height >= 44;
        }),
      };
    });
    assert.deepEqual(sleeve, { title: 'Action Movie 0', fits: true, actions: true });
    await remote('ArrowUp');
    await remote('ArrowRight');
    await remote('ArrowDown');
    await remote('Enter');
    assert.equal(await page.evaluate(() => window.chosenLink), 'https://example.org/2');
    await remote('ArrowDown');
    assert.ok(await page.$eval('.flat-sleeve-body', el => el.scrollTop > 0));
    await activate('.flat-detail-btn--close');
    await page.waitForSelector('.flat-search-results-grid .case.is-focused');
    assert.equal(await selected(), 'Action0');
    assert.ok(await page.$eval('.flat-search-overlay', el => !el.inert));
    await activate('.flat-search-back');
    assert.deepEqual(await tracks(), afterPage);
    console.log(width, height, 'shelves', before, 'down to', below);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
