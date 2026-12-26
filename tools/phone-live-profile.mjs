#!/usr/bin/env node
// GH #436: CPU-profile the hosted (or local --url) phone entry and print the heaviest
// functions by self time, bucketed into 1 s windows. Companion to phone-live-scorecard.mjs.
//   node tools/phone-live-profile.mjs --puppeteer <dir> [--url U] [--cpu 1] [--out f.json]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const a = process.argv.slice(2);
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const url = opt('url', 'https://halcyon-video.github.io/halcyon-video/');
const cpu = Number(opt('cpu', '1'));
const puppeteer = createRequire(opt('puppeteer', process.cwd()) + '/')('puppeteer');
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 180000,
  args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=gl-egl'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await page.setCacheEnabled(false);
const cdp = await page.createCDPSession();
if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
await cdp.send('Profiler.start');
await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#mobile-era-choice .mobile-era-enter', { timeout: 90000 });
await page.tap('#mobile-era-choice .mobile-era-enter');
await page.waitForFunction(() => window.storeScene?.mode && !document.getElementById('boot-overlay')?.classList.contains('visible'), { timeout: 90000 });
const { profile } = await cdp.send('Profiler.stop');
await browser.close();
writeFileSync(opt('out', 'profile.json'), JSON.stringify(profile));
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const self = new Map(); const winSelf = new Map();
const t0 = profile.startTime;
let t = t0;
profile.samples.forEach((id, i) => {
  const dt = profile.timeDeltas[i]; t += dt;
  const n = byId.get(id); const cf = n.callFrame;
  const key = `${cf.functionName || '(anon)'} ${cf.url.split('/').slice(-1)[0].slice(0, 40)}:${cf.lineNumber}`;
  self.set(key, (self.get(key) || 0) + dt);
  const w = Math.floor((t - t0) / 1e6);
  const m = winSelf.get(w) || new Map(); m.set(key, (m.get(key) || 0) + dt); winSelf.set(w, m);
});
const top = (m, n) => [...m].sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => `${(v / 1000).toFixed(0).padStart(6)} ms  ${k}`);
console.log('== top self time (whole entry) ==\n' + top(self, 25).join('\n'));
for (const [w, m] of [...winSelf].sort((x, y) => x[0] - y[0])) console.log(`\n== window ${w}-${w + 1}s ==\n` + top(m, 5).join('\n'));
