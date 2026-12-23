import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ShaderChunk } from 'three';
import { installDirectLightVisibility } from '../src/direct-light-visibility.ts';
import { installDiffuseSpotlights } from '../src/diffuse-spotlight.ts';
import { installSpotlightLoop } from '../src/spotlight-loop.ts';

const spotSection = (s: string) => s.slice(s.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )'), s.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'));
// What three does to the chunk before handing it to the driver.
const expand = (s: string, spots: number, shadows: number, maps: number, shadowsWithMaps: number) => s
  .replace(/NUM_SPOT_LIGHTS/g, `${spots}`).replace(/NUM_SPOT_LIGHT_MAPS/g, `${maps}`)
  .replace(/NUM_SPOT_LIGHT_COORDS/g, `${shadows + maps - shadowsWithMaps}`)
  .replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g, `${shadowsWithMaps}`).replace(/NUM_SPOT_LIGHT_SHADOWS/g, `${shadows}`)
  .replace(/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g,
    (_, from, to, body) => Array.from({ length: Math.max(0, to - from) }, (_v, i) =>
      body.replace(/\[\s*i\s*\]/g, `[ ${+from + i} ]`).replace(/UNROLLED_LOOP_INDEX/g, `${+from + i}`)).join(''));
const calls = (s: string) => s.split('RE_Direct( directLight,').length - 1;

test('spot lights without a shadow or a map share one body', () => {
  installDirectLightVisibility();
  const before = ShaderChunk.lights_fragment_begin;
  assert.equal(calls(expand(spotSection(before), 14, 2, 0, 0)), 14);
  installSpotlightLoop();
  const after = ShaderChunk.lights_fragment_begin;
  const store = expand(spotSection(after), 14, 2, 0, 0);
  assert.equal(calls(store), 3); // two shadowed copies and the loop
  assert.match(store, /int spotLoopEnd = 14 [+] int/);
  assert.match(store, /for \( int i = 2; i < spotLoopEnd; i \+\+ \)/);
  // Samplers only ever take a constant index.
  assert.ok(store.includes('spotShadowMap[ 0 ]') && store.includes('spotShadowMap[ 1 ]'));
  assert.ok(store.indexOf('#define UNROLLED_LOOP_INDEX 14') > store.indexOf('spotShadowMap[ 1 ]'));
  // Projected maps keep their own copies too: two shadowed (one mapped) + one mapped.
  assert.match(expand(spotSection(after), 5, 2, 2, 1), /for \( int i = 3; i < spotLoopEnd; i \+\+ \)/);
  // The point and directional sections are untouched, and a second call is a no-op.
  assert.equal(after.replace(spotSection(after), ''), before.replace(spotSection(before), ''));
  installSpotlightLoop();
  assert.equal(ShaderChunk.lights_fragment_begin, after);
});

test('a diffuse-only spot light is honoured in both copies', () => {
  installSpotlightLoop();
  installDiffuseSpotlights();
  assert.equal(spotSection(ShaderChunk.lights_fragment_begin).split('if ( spotLight.decay < 0.0 )').length - 1, 2);
});
