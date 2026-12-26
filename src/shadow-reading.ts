// Which devices may read a shadow map.
//
// PowerVR phones (every Pixel 10, several Moto and Redmi models) must not. Their
// driver stalls, or drops the graphics altogether, once more than a dozen or so
// drawings a frame sample one, whatever its type or size; writing one is fine.
// Every lit surface of the store samples three (six at night), in some five
// hundred drawings a frame.
// Projects that tested real Pixel 10s: mrdoob/three.js#34311, laanlabs/openPlan3D#137,
// mephistopheles4/stacks#381 (Google issue 541322087).
//
// Such a phone keeps every light, the baked shading of floor and walls, and the
// sunlight at the windows (indoor-sun.ts). Only the map is gone.
//
// Knowing the chip is a head start, not the rule: a phone that loses its graphics
// (context-loss.ts) or crawls (phone-frames.ts) while reading maps stops as well.

import type { Scene, SpotLight } from 'three';

/** Texture units of one fragment shader. In the OpenGL ES hardware database 24
 * belongs to PowerVR alone (24 of 24 reports, B and D series), which matters
 * because Brave and other private browsers hide the chip's name. */
const POWERVR_TEXTURE_UNITS = 24;

export function isPowerVR(name: string, textureUnits: number): boolean {
  return /powervr|imagination/i.test(name) || textureUnits === POWERVR_TEXTURE_UNITS;
}

const STOPPED_KEY = 'bb_shadow_reading_stopped';
/** Drivers get repaired: try again after a month. */
const REMEMBER_MS = 30 * 24 * 60 * 60_000;

export function rememberShadowReadingStopped(now = Date.now()): void {
  try { localStorage.setItem(STOPPED_KEY, String(now + REMEMBER_MS)); } catch { /* storage refused: this visit only */ }
}

export function shadowReadingStopped(now = Date.now()): boolean {
  try {
    const until = Number(localStorage.getItem(STOPPED_KEY));
    // A clock set back must not leave a phone without shadows for years.
    return until > now && until <= now + REMEMBER_MS;
  } catch { return false; }
}

/** Without a map a spotlight's shadow flag only costs: such lights share one body
 * in the shaders (spotlight-loop.ts). The sun keeps its flag, which is how
 * indoor-sun.ts knows it. */
export function dropSpotShadows(scene: Scene): void {
  scene.traverse(object => {
    const spot = object as SpotLight;
    if (!spot.isSpotLight || !spot.castShadow) return;
    spot.castShadow = false;
    spot.shadow.map?.dispose();
    spot.shadow.map = null;
  });
}

/** bb_debug_shadow_reading = '1' or '0' settles it by hand, for trying a device out. */
export function mayReadShadows(gpuName: string, gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  let forced: string | null = null;
  try { forced = localStorage.getItem('bb_debug_shadow_reading'); } catch { /* storage refused */ }
  if (forced === '1' || forced === '0') return forced === '1';
  return !isPowerVR(gpuName, Number(gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS))) && !shadowReadingStopped();
}
