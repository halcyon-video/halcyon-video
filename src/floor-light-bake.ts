// Bake only soft contact under fixed fixtures and around the perimeter.
// Moving objects use the live depth pass.
// Plain arithmetic, no canvas: the blur the old map relied on (ctx.filter) is
// missing from Safari, where every contact shadow was a hard-edged rectangle.

import * as THREE from 'three';

export interface FloorRect {
  label?: string;
  cx: number; cz: number;   // world-space centre, feet
  w: number; d: number;     // extents at yaw=0, feet
  yaw: number;              // radians
}

export interface FloorBounds {
  minX: number; maxX: number; // world X span of the slab, feet
  minZ: number; maxZ: number; // world Z span (back wall .. front glass)
}

export interface FloorLightField {
  width: number; height: number;
  /** Row 0 is the front of the store: the slab's v=0 edge. */
  data: Float32Array;
}

const PX_PER_FT = 3;
const MAX_W = 384;
// Contact shading: a tight dark core hugging each base plus a wide faint skirt.
const CORE_SIGMA_FT = 0.5, CORE_ALPHA = 0.62;
const SKIRT_SIGMA_FT = 1.6, SKIRT_ALPHA = 0.3;
const WALL_BAND_FT = 1.1, WALL_SIGMA_FT = 0.9, WALL_ALPHA = 0.38;

function corners(r: FloorRect): [number, number][] {
  const c = Math.cos(r.yaw), s = Math.sin(r.yaw), w = r.w / 2, d = r.d / 2;
  return ([[-w, -d], [w, -d], [w, d], [-w, d]] as const)
    .map(([x, z]) => [r.cx + x * c + z * s, r.cz - x * s + z * c]);
}

interface Grid { w: number; h: number; sx: number; sz: number; minX: number; maxZ: number }

/** Mark every texel whose centre lies inside a convex polygon. */
function fillConvex(mask: Uint8Array, g: Grid, poly: [number, number][], stamp: number): void {
  let lo = Infinity, hi = -Infinity;
  const pts = poly.map(([x, z]): [number, number] => [(x - g.minX) * g.sx - 0.5, (g.maxZ - z) * g.sz - 0.5]);
  for (const [, y] of pts) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
  for (let y = Math.max(0, Math.ceil(lo)); y <= Math.min(g.h - 1, Math.floor(hi)); y++) {
    let x0 = Infinity, x1 = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      if ((ay > y) === (by > y) && ay !== y && by !== y) continue;
      const x = ay === by ? ax : ax + (bx - ax) * Math.min(1, Math.max(0, (y - ay) / (by - ay)));
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      if (ay === by) { x0 = Math.min(x0, bx); x1 = Math.max(x1, bx); }
    }
    const from = Math.max(0, Math.ceil(x0)), to = Math.min(g.w - 1, Math.floor(x1));
    if (to >= from) mask.fill(stamp, y * g.w + from, y * g.w + to + 1);
  }
}

/** Three box passes stand in for a gaussian; edges repeat. */
function blur(src: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const radius = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  let a = src.slice(), b = new Float32Array(src.length);
  const span = 1 / (2 * radius + 1);
  const pass = (from: Float32Array, to: Float32Array, count: number, lines: number, step: number, stride: number) => {
    const last = count - 1, near = Math.min(radius, last), far = Math.max(near, last - radius);
    for (let line = 0; line < lines; line++) {
      const o = line * stride, first = from[o], end = from[o + last * step];
      let sum = first * (radius + 1);
      for (let i = 1; i <= radius; i++) sum += i > last ? end : from[o + i * step];
      let i = 0, at = o;
      const lead = (radius + 1) * step, tail = radius * step;
      for (; i < near; i++, at += step) { to[at] = sum * span; sum += (i + radius + 1 > last ? end : from[at + lead]) - first; }
      for (; i < far; i++, at += step) { to[at] = sum * span; sum += from[at + lead] - from[at - tail]; }
      for (; i < count; i++, at += step) { to[at] = sum * span; sum += end - (i < radius ? first : from[at - tail]); }
    }
  };
  for (let n = 0; n < 3; n++) { pass(a, b, w, h, 1, w); pass(b, a, h, w, w, 1); }
  return a;
}

function makeGrid(b: FloorBounds, pxPerFt: number, maxW: number): Grid {
  const spanX = Math.max(1, b.maxX - b.minX), spanZ = Math.max(1, b.maxZ - b.minZ);
  const scale = Math.min(pxPerFt, maxW / spanX);
  const w = Math.max(4, Math.round(spanX * scale)), h = Math.max(4, Math.round(spanZ * scale));
  return { w, h, sx: w / spanX, sz: h / spanZ, minX: b.minX, maxZ: b.maxZ };
}

export function bakeFloorLightField(rects: FloorRect[], b: FloorBounds): FloorLightField {
  const grid = makeGrid(b, PX_PER_FT, MAX_W), { w, h, sx, sz } = grid;
  const mask = new Uint8Array(w * h);
  for (const r of rects) fillConvex(mask, grid, corners(r), 1);
  const base = Float32Array.from(mask);
  const core = blur(base, w, h, CORE_SIGMA_FT * sx), skirt = blur(base, w, h, SKIRT_SIGMA_FT * sx);
  const wall = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (Math.min(x + 0.5, w - x - 0.5) / sx < WALL_BAND_FT || Math.min(y + 0.5, h - y - 0.5) / sz < WALL_BAND_FT) wall[y * w + x] = 1;
  }
  const band = blur(wall, w, h, WALL_SIGMA_FT * sx);
  const data = new Float32Array(w * h);
  for (let i = 0; i < data.length; i++) {
    data[i] = (1 - SKIRT_ALPHA * skirt[i]) * (1 - CORE_ALPHA * core[i]) * (1 - WALL_ALPHA * band[i]);
  }
  return { width: w, height: h, data };
}

export function bakeFloorLight(rects: FloorRect[], bounds: FloorBounds): THREE.DataTexture {
  const field = bakeFloorLightField(rects, bounds);
  const half = new Uint16Array(field.data.length);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(field.data[i]);
  const tex = new THREE.DataTexture(half, field.width, field.height, THREE.RedFormat, THREE.HalfFloatType);
  tex.name = 'floor-light';
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Low quality has no live shadows, so contacts shade the direct light too. */
export function shapeDirectLight(material: THREE.MeshStandardMaterial, cacheKey: string): void {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `
        #include <aomap_fragment>
        #ifdef USE_AOMAP
          reflectedLight.directDiffuse *= ambientOcclusion;
        #endif
      `);
  };
}
