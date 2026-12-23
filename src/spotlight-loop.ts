import { ShaderChunk } from 'three';

let installed = false;
/**
 * Three unrolls one copy of the whole BRDF per spot light into every lit
 * material. The store hangs fourteen, so each of its lit programs carried
 * fourteen copies, and building those was the longest wait of a phone's entry.
 *
 * Only lights with a shadow or a projected map need a constant index (GLSL ES
 * cannot index samplers dynamically). Three sorts those first and counts them
 * in NUM_SPOT_LIGHT_COORDS, so they keep their unrolled copies and every later
 * light shares one body in an ordinary loop. Same lights, same order, same sum.
 *
 * The loop's end has to be unknown until the shader runs: given a constant,
 * drivers unroll it again (measured on Mesa: 16% off the build time with a
 * constant end, 40% with this one). A cone's cosine is never above 2, so the
 * added term is always zero.
 */
export function installSpotlightLoop(): void {
  if (installed) return;
  const source = ShaderChunk.lights_fragment_begin;
  const section = source.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )');
  const open = '#pragma unroll_loop_start', close = '#pragma unroll_loop_end';
  const head = 'for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {';
  const start = source.indexOf(open, section), end = source.indexOf(close, start) + close.length;
  const unrolled = source.slice(start, end);
  if (section < 0 || start < section || end < start || !unrolled.includes(head)) {
    throw new Error('Unsupported Three spotlight shader');
  }
  const loop = unrolled.slice(open.length, -close.length).trim();
  ShaderChunk.lights_fragment_begin = source.slice(0, start)
    + unrolled.replace(head, 'for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {')
    // Past every shadow and map index, so the body's sampler blocks drop out.
    + '\n\t#define UNROLLED_LOOP_INDEX NUM_SPOT_LIGHTS'
    + '\n\tint spotLoopEnd = NUM_SPOT_LIGHTS + int( spotLights[ 0 ].coneCos > 2.0 );\n\t'
    + loop.replace(head, 'for ( int i = NUM_SPOT_LIGHT_COORDS; i < spotLoopEnd; i ++ ) {')
    + '\n\t#undef UNROLLED_LOOP_INDEX' + source.slice(end);
  installed = true;
}
