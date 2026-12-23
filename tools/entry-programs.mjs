#!/usr/bin/env node
// Counts what a phone visitor waits for (GH #436): shader programs linked, their
// source, texture bytes and draw calls up to the moment the store can be walked.
// Counts, not seconds: they come out alike on any machine, so a ceiling holds.
//
//   VITE_DEMO=1 npx vite build --base /halcyon-video/ --outDir scratch/entry
//   node tools/entry-programs.mjs --dist scratch/entry [--chrome <path>] [--list]
//
// It draws in software but reports a phone's renderer, because the store leaves
// shadows out on a software one. Exit code 1 above the ceiling.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer';
import { preview } from 'vite';

/** Lower this with every step that removes a program; never raise it for a feature.
 * A shopper in the doorway or not makes a difference of one. */
const CEILING = { programs: 49 };

const args = process.argv.slice(2);
const opt = (key, fallback) => { const i = args.indexOf('--' + key); return i < 0 ? fallback : args[i + 1]; };
const dist = resolve(opt('dist', 'scratch/entry'));
if (!existsSync(dist + '/index.html')) throw new Error(`${dist} holds no build`);
const server = await preview({ base: '/halcyon-video/', logLevel: 'error', build: { outDir: dist }, preview: { port: 0, host: '127.0.0.1' } });
const url = `http://127.0.0.1:${server.httpServer.address().port}/halcyon-video/`;
const chrome = opt('chrome', process.env.PUPPETEER_EXECUTABLE_PATH
  ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined));
const browser = await puppeteer.launch({ headless: true, executablePath: chrome, protocolTimeout: 180000,
  args: ['--no-sandbox', '--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

function instrument() {
  // The same shoppers every time: each finish they wear can be a program.
  let seed = 12345;
  Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const gl = WebGL2RenderingContext.prototype;
  const count = window.__entry = { programs: 0, sourceKB: 0, textureMB: 0, draws: 0 };
  const before = (name, look) => { const original = gl[name]; gl[name] = function (...a) { look(a); return original.apply(this, a); }; };
  const RENDERER = 0x9246, VENDOR = 0x9245, COMPLETE = 0x91b1;
  for (const context of [gl, WebGLRenderingContext.prototype]) {
    const read = context.getParameter;
    context.getParameter = function (key) { return key === RENDERER ? 'Adreno (TM) 740' : key === VENDOR ? 'Qualcomm' : read.call(this, key); };
  }
  // Phones link in parallel; the store then submits its programs as one batch.
  const extension = gl.getExtension, status = gl.getProgramParameter;
  gl.getExtension = function (name) { return name === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: COMPLETE } : extension.call(this, name); };
  gl.getProgramParameter = function (program, key) { return key === COMPLETE ? true : status.call(this, program, key); };
  before('linkProgram', () => { count.programs++; });
  before('shaderSource', a => { count.sourceKB += a[1].length / 1e3; });
  for (const name of ['texImage2D', 'texSubImage2D', 'texSubImage3D']) before(name, a => {
    const data = a.findLast(value => value && typeof value === 'object');
    if (data) count.textureMB += (data.byteLength ?? data.width * data.height * 4) / 1e6;
  });
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) before(name, () => { count.draws++; });
}

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 411, height: 800, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await page.setRequestInterception(true); // Covers arrive when they like; leave them out.
  page.on('request', r => void (r.url().startsWith(url) || !r.url().startsWith('http') ? r.continue() : r.abort()));
  await page.evaluateOnNewDocument(instrument);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.mobile-era-enter', { timeout: 60000 });
  await page.tap('.mobile-era-enter');
  const entry = await (await page.waitForFunction(() => {
    if (!window.storeScene?.mode || document.getElementById('boot-overlay').classList.contains('visible')) return null;
    const names = window.storeScene.renderer.info.programs.map(p => `${p.type} ${p.name}`.trim()).sort();
    return { ...window.__entry, names };
  }, { timeout: 170000, polling: 50 })).jsonValue();
  console.log(`programs ${entry.programs} (ceiling ${CEILING.programs}), source ${Math.round(entry.sourceKB)} kB, textures ${entry.textureMB.toFixed(1)} MB, draws ${entry.draws}`);
  if (args.includes('--list')) console.log(entry.names.join('\n'));
  if (entry.programs > CEILING.programs) { console.error('More shader programs before the visitor can walk than allowed.'); process.exitCode = 1; }
} finally {
  await browser.close();
  await new Promise(done => server.httpServer.close(done));
}
