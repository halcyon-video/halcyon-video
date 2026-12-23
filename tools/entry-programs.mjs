#!/usr/bin/env node
// Counts what a phone visitor waits for (GH #436): shader programs linked, their
// source, texture bytes and draw calls up to the moment the store can be walked.
// Counts, not seconds: they come out alike on any machine, so a ceiling holds.
//
//   VITE_DEMO=1 npx vite build --base /halcyon-video/ --outDir scratch/entry
//   node tools/entry-programs.mjs --dist scratch/entry [--chrome <path>] [--list]
//     --textures  each upload: megabytes, size, where its picture came from, who wears it
//     --profile   main-thread time from the tap to walking: self time by function with
//                 the call that asked for it, and total time (build with --minify false)
//     --slow <n>  processor slowed n times
//     --json <f>  everything counted, for a comparison of two builds
//
// It draws in software but reports a phone's renderer, because the store leaves
// shadows out on a software one. Exit code 1 above a ceiling.
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer';
import { preview } from 'vite';
import { inclusiveTimes, selfTimes } from './entry-profile.mjs';

/** Lower these with every step that removes something; never raise one for a feature.
 * A shopper in the doorway or not makes a difference of one. */
const CEILING = { programs: 49, textureMB: 46 };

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
  // How many pixels of the view each texture covers, with what stands in front
  // taken off: every opaque finish drawn flat in a colour of its own.
  window.__seen = ({ scene, camera, renderer }) => {
    let Basic;
    const own = new Map(), worn = new Map(), hidden = [], finishes = [];
    scene.traverse(object => { if (!Basic && object.material?.isMeshBasicMaterial) Basic = object.material.constructor; });
    const make = material => {
      if (own.has(material)) return own.get(material);
      finishes.push(material);
      const flat = new Basic({ side: material.side, toneMapped: false, fog: false,
        ...(material.alphaTest ? { map: material.map, alphaTest: material.alphaTest } : {}) });
      flat.color.setHex(finishes.length, 'srgb-linear'); flat.visible = material.visible && !material.transparent;
      own.set(material, flat); return flat;
    };
    scene.traverse(object => {
      if (!object.material) return;
      if (!object.isMesh) { if (object.visible) { hidden.push(object); object.visible = false; } return; }
      worn.set(object, object.material);
      object.material = Array.isArray(object.material) ? object.material.map(make) : make(object.material);
    });
    const { background } = scene; scene.background = null;
    const target = renderer.getRenderTarget(), gl = renderer.getContext(), size = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    const tone = renderer.toneMapping, space = renderer.outputColorSpace;
    renderer.toneMapping = 0; renderer.outputColorSpace = 'srgb-linear'; renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    const pixels = new Uint8Array(size[0] * size[1] * 4), counts = new Map();
    gl.readPixels(0, 0, ...size, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    for (let i = 0; i < pixels.length; i += 4) {
      const material = finishes[(pixels[i] << 16 | pixels[i + 1] << 8 | pixels[i + 2]) - 1];
      if (material) counts.set(material, (counts.get(material) ?? 0) + 1);
    }
    for (const [object, material] of worn) object.material = material;
    hidden.forEach(object => { object.visible = true; });
    scene.background = background; renderer.toneMapping = tone; renderer.outputColorSpace = space; renderer.setRenderTarget(target);
    const byTexture = new Map();
    for (const [material, count] of counts) for (const map of new Set(Object.values(material).filter(value => value?.isTexture))) {
      const handle = renderer.properties.get(map).__webglTexture;
      byTexture.set(handle, (byTexture.get(handle) ?? 0) + count);
    }
    return byTexture;
  };
  // The same shoppers every time: each finish they wear can be a program.
  let seed = 12345;
  Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const gl = WebGL2RenderingContext.prototype;
  const count = window.__entry = { programs: 0, sourceKB: 0, textureMB: 0, draws: 0, longTasks: 0, longMs: 0 };
  new PerformanceObserver(list => { for (const task of list.getEntries()) { count.longTasks++; count.longMs += task.duration; } }).observe({ entryTypes: ['longtask'] });
  const before = (name, look) => { const original = gl[name]; gl[name] = function (...a) {
    const noted = look(a), start = noted && performance.now(), result = original.apply(this, a);
    if (noted) noted.ms = performance.now() - start;
    return result;
  }; };
  const RENDERER = 0x9246, VENDOR = 0x9245, COMPLETE = 0x91b1;
  for (const context of [gl, WebGLRenderingContext.prototype]) {
    const read = context.getParameter;
    context.getParameter = function (key) { return key === RENDERER ? 'Adreno (TM) 740' : key === VENDOR ? 'Qualcomm' : read.call(this, key); };
  }
  // Phones link in parallel; the store then submits its programs as one batch.
  const extension = gl.getExtension, status = gl.getProgramParameter;
  gl.getExtension = function (name) { return name === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: COMPLETE } : extension.call(this, name); };
  gl.getProgramParameter = function (program, key) { return key === COMPLETE ? true : status.call(this, program, key); };
  // A canvas has no address, so it is known by the functions that made it.
  const origin = new WeakMap(), bound = new Map(), uploads = window.__uploads = [];
  let unit = 0;
  const stack = skip => new Error().stack.split('\n').slice(skip).map(line => (/at (?:async )?(?:new )?([\w$.<>]+) \(/.exec(line) ?? [])[1])
    .filter(name => name && !/^(document|Object|HTML|Image)\b/.test(name)).slice(0, 5).join(' < ');
  const create = document.createElement;
  document.createElement = function (tag, ...rest) {
    const element = create.call(this, tag, ...rest);
    if (tag === 'canvas') origin.set(element, stack(3));
    return element;
  };
  const bitmap = window.createImageBitmap;
  window.createImageBitmap = function (source, ...rest) {
    const from = origin.get(source) || source.src || stack(3);
    return bitmap.call(window, source, ...rest).then(result => { origin.set(result, 'bitmap ' + from); return result; });
  };
  before('activeTexture', a => void (unit = a[0]));
  before('bindTexture', a => { bound.set(unit + ':' + a[0], a[1]); });
  const megabytes = (a, data) => (data.byteLength ?? (a.length === 9 ? a[4] * a[5] : data.width * data.height) * 4) / 1e6;
  const upload = (a, data) => {
    const part = a.length === 9 && !data.byteLength; // a cell of a sheet: x, y, width, height, format, type, picture
    const target = a[0] >= 0x8515 && a[0] <= 0x851a ? 0x8513 : a[0];
    const noted = { data, texture: bound.get(unit + ':' + target), at: performance.now(), mb: megabytes(a, data),
      width: part ? a[4] : data.width ?? a[a.length > 9 ? 5 : 3], height: part ? a[5] : data.height ?? a[a.length > 9 ? 6 : 4],
      from: data.currentSrc || origin.get(data) || data.constructor.name, by: stack(4) };
    uploads.push(noted);
    return noted;
  };
  before('linkProgram', () => { count.programs++; });
  before('shaderSource', a => { count.sourceKB += a[1].length / 1e3; });
  for (const name of ['texImage2D', 'texSubImage2D', 'texSubImage3D']) before(name, a => {
    const data = a.findLast(value => value && typeof value === 'object');
    if (data) { count.textureMB += megabytes(a, data); return upload(a, data); }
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
  const cdp = await page.createCDPSession();
  if (opt('slow')) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(opt('slow')) });
  if (args.includes('--profile')) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
    await cdp.send('Profiler.start');
  }
  await page.evaluate(() => { window.__entry.longTasks = window.__entry.longMs = 0; });
  const tapped = Date.now();
  await page.tap('.mobile-era-enter');
  const entry = await (await page.waitForFunction(() => {
    if (!window.storeScene?.mode || document.getElementById('boot-overlay').classList.contains('visible')) return null;
    const names = window.storeScene.renderer.info.programs.map(p => `${p.type} ${p.name}`.trim()).sort();
    return { ...window.__entry, names, uploaded: window.__uploads.length };
  }, { timeout: 170000, polling: 50 })).jsonValue();
  entry.seconds = (Date.now() - tapped) / 1e3;
  const profile = args.includes('--profile') && (await cdp.send('Profiler.stop')).profile;
  // Looking closer costs programs and time of its own, so it comes after the counts.
  entry.uploads = await page.evaluate((uploaded, marks) => {
    // Who wears each uploaded picture, and whether that is inside the first view.
    const { scene, camera, renderer } = window.storeScene, wearers = new Map();
    scene.traverse(object => {
      for (const material of [object.material].flat()) if (material) for (const [slot, map] of Object.entries(material)) {
        const handle = map?.isTexture && renderer.properties.get(map).__webglTexture;
        if (!handle) continue;
        if (!wearers.has(handle)) wearers.set(handle, new Set());
        wearers.get(handle).add(`${slot} of ${object.name || object.parent?.name || object.type}/${material.name || material.type}`);
      }
    });
    // Pictures with the same mark are the same picture, paid for more than once.
    const mark = data => {
      const drawn = data.width && !data.byteLength;
      if (!drawn) return '';
      const canvas = new OffscreenCanvas(data.width, data.height), context = canvas.getContext('2d', { willReadFrequently: true });
      try { context.drawImage(data, 0, 0); } catch { return ''; } // closed after its upload
      const pixels = new Uint32Array(context.getImageData(0, 0, data.width, data.height).data.buffer);
      let hash = 0;
      for (const pixel of pixels) hash = (Math.imul(hash, 31) + pixel) | 0;
      return (hash >>> 0).toString(16);
    };
    const seen = marks ? window.__seen(window.storeScene) : new Map();
    const flat = data => {
      if (!data.width || data.byteLength) return '';
      const canvas = new OffscreenCanvas(data.width, data.height), context = canvas.getContext('2d', { willReadFrequently: true });
      try { context.drawImage(data, 0, 0); } catch { return ''; }
      const p = new Uint32Array(context.getImageData(0, 0, data.width, data.height).data.buffer), w = data.width;
      return (p.every((v, i) => i < w || v === p[i - w]) ? 'rows alike ' : '') + (p.every((v, i) => i % w === 0 || v === p[i - 1]) ? 'columns alike ' : '');
    };
    return window.__uploads.slice(0, uploaded).map(({ texture, data, ...rest }) => ({ ...rest, mark: marks ? mark(data) : '', seen: seen.get(texture) ?? 0, flat: marks ? flat(data) : '', wearers: [...wearers.get(texture) ?? []].slice(0, 4), wornBy: wearers.get(texture)?.size ?? 0 }));
  }, entry.uploaded, args.includes('--textures'));
  console.log(`programs ${entry.programs} (ceiling ${CEILING.programs}), source ${Math.round(entry.sourceKB)} kB, textures ${entry.textureMB.toFixed(1)} MB in ${entry.uploaded} uploads (ceiling ${CEILING.textureMB} MB), draws ${entry.draws}`);
  console.log(`${entry.seconds.toFixed(1)} s from the tap, ${(entry.longMs / 1e3).toFixed(1)} s of it in ${entry.longTasks} long tasks (an indication: it draws in software)`);
  if (args.includes('--list')) console.log(entry.names.join('\n'));
  if (args.includes('--textures')) for (const u of entry.uploads.sort((a, b) => b.mb - a.mb))
    console.log(`${u.mb.toFixed(2)} MB ${u.ms.toFixed(0)} ms ${u.width}x${u.height} ${u.mark} seen ${u.seen} px ${u.flat}${u.from}\n    worn: ${u.wearers.join(', ') || 'nobody'} (${u.wornBy})\n    by: ${u.by}`);
  if (profile) {
    entry.self = selfTimes(profile); entry.total = inclusiveTimes(profile);
    console.log('\nSelf time:');
    for (const f of entry.self.slice(0, 40)) console.log(`${f.ms.toFixed(0).padStart(6)} ms  ${f.name}  < ${f.callers.map(c => `${c.name} ${c.ms.toFixed(0)}`).join(', ')}`);
    console.log('\nWith what it called:');
    for (const f of entry.total.slice(0, 90)) console.log(`${f.ms.toFixed(0).padStart(6)} ms  ${f.name}`);
  }
  if (opt('json')) writeFileSync(opt('json'), JSON.stringify(entry));
  if (entry.textureMB > CEILING.textureMB) { console.error('More texture data before the visitor can walk than allowed.'); process.exitCode = 1; }
  if (entry.programs > CEILING.programs) { console.error('More shader programs before the visitor can walk than allowed.'); process.exitCode = 1; }
} finally {
  await browser.close();
  await new Promise(done => server.httpServer.close(done));
}
