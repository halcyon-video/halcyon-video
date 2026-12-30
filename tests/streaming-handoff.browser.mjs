// Run with node tests/streaming-handoff.browser.mjs. Exercise the actual
// counter panel and remote keys without contacting a streaming provider.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer';

const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 1482, strictPort: true },
  plugins: [{
    name: 'handoff-fixture',
    configureServer(vite) {
      vite.middlewares.use('/handoff-test', (_, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/styles.css"><div id="hud-overlay"><button id="return">Return</button></div>');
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
  const loadFixture = () => page.evaluate(async () => {
    const { showStreamingHandoff } = await import('/src/streaming-handoff.ts');
    const { THEMES, applyThemeCssVars } = await import('/src/themes.ts');
    const { dispatchFlatInput } = await import('/src/flat/flat-input.ts');
    window.remote = dispatchFlatInput;
    const { openTouchSearch } = await import('/src/store-search-touch.ts');
    window.openSearch = () => openTouchSearch({ type() {}, pick() {}, move() {}, back() {} });
    window.openChoice = (year, url, name) => {
      applyThemeCssVars(THEMES['bb-' + year]);
      document.getElementById('return').focus();
      showStreamingHandoff(name, 'Example', url, 2005);
    };
    window.links = [];
    window.addEventListener('click', event => {
      if (event.target.tagName !== 'A') return;
      event.preventDefault();
      window.links.push(event.target.href);
    }, true);
  });
  const title = 'A Long Film Title That Has to Wrap on a Phone Without Hiding the Return Action';
  const closed = () => page.waitForFunction(() => !document.querySelector('dialog') && document.activeElement.id === 'return');
  for (const [year, width, height, url, label] of [
    [1993, 320, 568, 'https://example.com/title/1', 'OPEN ON EXAMPLE'],
    [2000, 568, 320, 'https://example.com/search?q=example', 'SEARCH EXAMPLE'],
    [2010, 1280, 720, 'https://www.themoviedb.org/movie/1/watch', 'WATCH OPTIONS ON TMDB'],
  ]) {
    await page.setViewport({ width, height, isMobile: width < 800, hasTouch: width < 800 });
    // Switching mobile emulation reloads the document in Chromium.
    await page.goto('http://127.0.0.1:1482/handoff-test');
    await loadFixture();
    await page.evaluate((...args) => window.openChoice(...args), year, url, title);
    const panel = await page.evaluate(async () => {
      await document.fonts.ready;
      const d = document.querySelector('dialog.crt-panel[open]');
      const link = d.querySelector('a'), back = d.querySelector('button');
      const rect = d.getBoundingClientRect();
      return {
        overflow: [d.scrollHeight - d.clientHeight, d.scrollWidth - d.clientWidth],
        fits: rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth,
        hudHidden: !document.getElementById('hud-overlay').getClientRects().length,
        large: [link, back].every(el => el.getBoundingClientRect().height >= 44),
        title: d.querySelector('h2').textContent, action: link.textContent, href: link.href,
        bar: getComputedStyle(d.querySelector('.crt-panel-title')).backgroundColor,
        selected: document.activeElement === link && getComputedStyle(link).backgroundColor === getComputedStyle(d.querySelector('.crt-panel-footer')).backgroundColor,
      };
    });
    assert.deepEqual(panel, {
      overflow: [0, 0], fits: true, hudHidden: true, large: true, title, action: label, href: url,
      bar: year === 1993 ? 'rgb(255, 204, 0)' : 'rgb(255, 255, 255)', selected: true,
    });
    if (width === 320) await page.tap('dialog button');
    else if (width === 568) await page.keyboard.press('Escape');
    else {
      await page.evaluate(() => window.remote('ArrowDown'));
      assert.equal(await page.evaluate(() => document.activeElement.tagName), 'BUTTON');
      await page.evaluate(() => window.remote('Enter'));
    }
    await closed();
    assert.deepEqual(await page.evaluate(() => window.links), []);
    const searchBar = await page.evaluate(() => {
      const search = window.openSearch();
      const color = getComputedStyle(document.querySelector('#store-search header')).backgroundColor;
      search.close();
      return color;
    });
    assert.equal(searchBar, panel.bar);
  }
  await page.evaluate(() => {
    window.openChoice(1990, 'https://example.com/title/2', 'Two');
    window.remote('Enter');
    window.remote('Enter');
  });
  await closed();
  assert.deepEqual(await page.evaluate(() => window.links), ['https://example.com/title/2']);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
