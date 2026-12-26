import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ShaderChunk } from 'three';
import { describeSunlitRoom, indoorSunShader, installIndoorSun, type SunlitRoom } from '../src/indoor-sun.ts';

const room: SunlitRoom = {
  left: -34, right: 56, back: -47, front: 15, roof: 14.3,
  windows: { from: -15.25, to: 12.75, sill: 2.2, head: 8.8, pane: 4 },
  posters: [{ wall: 'left', z: 2.75, y: 5.5, width: 2.8, height: 4.2 }],
};

/** The shader's own text, run as numbers: enough GLSL for this one function. */
function sunlight(source: string, at: [number, number, number], sun: [number, number, number]): number {
  type V = number[];
  const vec = (...parts: (number | V)[]) => { const v = parts.flat(); return v; };
  const map = (f: (a: number, b: number) => number) => (a: V | number, b: V | number): any =>
    Array.isArray(a) ? a.map((x, i) => f(x, Array.isArray(b) ? b[i] : b)) : Array.isArray(b) ? b.map(y => f(a as number, y)) : f(a, b);
  const add = map((a, b) => a + b), sub = map((a, b) => a - b), mul = map((a, b) => a * b);
  const step = (lo: number, hi: number, x: number) => { const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo))); return t * t * (3 - 2 * t); };
  const soft = Number(/#define SUN_SOFT ([\d.]+)/.exec(source)![1]);
  const inPane = (p: V, e: V) => [0, 1].map(i => step(e[i] - soft, e[i] + soft, p[i]) * (1 - step(e[i + 2] - soft, e[i + 2] + soft, p[i])));
  void add; void sub; void mul; void vec;
  const numbers = (re: RegExp) => { const m = re.exec(source); assert.ok(m, String(re)); return m!.slice(1).map(Number); };
  const [minX, minZ] = numbers(/lessThan\( at, vec3\( (-?[\d.]+), -10000\.0, (-?[\d.]+) \) \)/);
  const [maxX, maxY, maxZ] = numbers(/greaterThan\( at, vec3\( (-?[\d.]+), (-?[\d.]+), (-?[\d.]+) \) \)/);
  if (at[0] < minX || at[2] < minZ || at[0] > maxX || at[1] > maxY || at[2] > maxZ) return 1;
  const [left, right] = numbers(/leftWall \? at\.x - (-?[\d.]+) : (-?[\d.]+) - at\.x/), [reach] = numbers(/across > ([\d.]+)/);
  const across = sun[0] < 0 ? at[0] - left : right - at[0];
  if (across > reach) return 0;
  const glass = [at[2] + sun[2] * across / Math.abs(sun[0]), at[1] + sun[1] * across / Math.abs(sun[0])];
  const open = inPane(glass, numbers(/open = inPane\( glass, vec4\( (-?[\d.]+), (-?[\d.]+), (-?[\d.]+), (-?[\d.]+) \) \)/));
  let lit = open[0] * open[1];
  const [from, pane] = numbers(/fract\( \( glass\.x - (-?[\d.]+) \) \/ ([\d.]+)/), turn = (glass[0] - from) / pane + .5;
  lit *= .3 + .7 * step(.05, .5, Math.abs(turn - Math.floor(turn) - .5) * pane);
  const walls = source.split('} else {');
  for (const m of walls[sun[0] < 0 ? 0 : 1].matchAll(/poster = inPane\( glass, vec4\( (-?[\d.]+), (-?[\d.]+), (-?[\d.]+), (-?[\d.]+) \) \)/g)) {
    const p = inPane(glass, m.slice(1).map(Number)); lit *= 1 - p[0] * p[1];
  }
  return lit * (1 - step(reach * .6, reach, across));
}

test('the sun stays outdoors except behind the glass of a side window', () => {
  const source = indoorSunShader(room), afternoon: [number, number, number] = [-.641, .707, .299];
  assert.equal(sunlight(source, [11, 60, 60], afternoon), 1, 'the lot is sunlit');
  assert.equal(sunlight(source, [-35, 6, 0], afternoon), 1, 'the outer face of the wall too');
  assert.equal(sunlight(source, [11, 0, -20], afternoon), 0, 'the middle of the floor never is');
  assert.equal(sunlight(source, [11, 13.5, -20], afternoon), 0, 'nor the ceiling');
  // Four feet from the left wall the ray leaves at 4.4 ft, between sill and head.
  assert.ok(sunlight(source, [-30, 0, -7.1], afternoon) > .9, 'a pane lets it in');
  assert.equal(sunlight(source, [-33.2, 0, -7.1], afternoon), 0, 'the knee wall does not');
  assert.equal(sunlight(source, [-30, 0, .9], afternoon), 0, 'nor a poster in the window');
  assert.ok(sunlight(source, [-30, 0, -9.12], afternoon) < .4, 'the bar between two panes throws its shadow');
  assert.equal(sunlight(source, [52, 0, -7], afternoon), 0, 'the far windows look away from an afternoon sun');
  assert.ok(sunlight(source, [52, 3, -7], [.9, .1, .1]) > .5, 'and take the evening one');
});

test('a store without side windows gets no sun at all indoors', () => {
  const source = indoorSunShader({ ...room, windows: null, posters: [] });
  assert.match(source, /return 0\.0;/);
  assert.doesNotMatch(source, /inPane\( glass/);
});

test('the light is only asked for where a shadow map would have been', () => {
  installIndoorSun();
  const lights = ShaderChunk.lights_fragment_begin, once = lights.length;
  const section = lights.slice(lights.indexOf('NUM_DIR_LIGHTS > 0'));
  assert.match(section, /#if ! defined\( USE_SHADOWMAP \) && \( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS \)/);
  assert.match(section, /receiveShadow \? indoorSun\(/);
  assert.match((ShaderChunk as any).indoor_sun, /return 1\.0/, 'open air until a store is described');
  installIndoorSun();
  assert.equal(ShaderChunk.lights_fragment_begin.length, once, 'installed once');
  describeSunlitRoom(room);
  assert.match((ShaderChunk as any).indoor_sun, /-33\.900|-34\.100/);
});
