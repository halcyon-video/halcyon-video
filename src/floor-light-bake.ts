// The carpet's share of the room light, worked out once when the store is built.
//
// The ceiling panels are emissive geometry: they glow, but on their own they
// put no light on the floor. The environment map lights every patch of carpet
// alike, so a panel directly overhead and a dead corner behind a rack came out
// the same. This works out what each real panel throws on each patch of floor,
// and which shelves, stands and columns stand in the way, then folds the result
// into the contact shading the carpet already samples as its aoMap.
//
// The map is half-float so a patch can be brighter than average (above 1) as
// well as darker. The average over open floor stays at 1, which keeps the
// room's overall brightness where it was tuned. No light, pass or texture read
// is added per frame; the floor's shader gains one multiply.
//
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

export interface FloorLamp { x: number; z: number }

export interface FloorLightField {
  width: number; height: number;
  /** Row 0 is the front of the store: the slab's v=0 edge. */
  data: Float32Array;
}

const PX_PER_FT = 3;
const MAX_W = 384;
/** The panels' light varies slowly, so it is gathered on a coarser grid. */
const LIGHT_PX_PER_FT = 1;

// Contact shading: a tight dark core hugging each base plus a wide faint skirt.
const CORE_SIGMA_FT = 0.5, CORE_ALPHA = 0.62;
const SKIRT_SIGMA_FT = 1.6, SKIRT_ALPHA = 0.3;
const WALL_BAND_FT = 1.1, WALL_SIGMA_FT = 0.9, WALL_ALPHA = 0.38;

// Panel light. A shadow keeps some light in it: the rest of the room bounces.
const LAMP_REACH = 1.7;        // in ceiling heights; the falloff is eased to nothing there
const LAMP_HALF_X = 1.6, LAMP_HALF_Z = 0.8; // sample spread across a 5 x 2.5 ft lens
const SHADOW_OPACITY = 0.85;
/** Above 1 because the map also shades light the panels did not send. */
const LIGHT_CONTRAST = 1.6;
const LIGHT_MIN = 0.6, LIGHT_MAX = 1.7;

/** How tall a footprint stands, from the ground-plan label it carries. */
export function occluderHeight(label: string | undefined, ceilingY: number): number {
  const name = label ?? '';
  if (/^wall-shelf|^shelving:new-release/.test(name)) return 7;
  if (/^shelving:|clubhouse-family/.test(name)) return 4.6;
  if (/counter|checkout|structure:return/.test(name)) return 3.6;
  if (/^structure:|column|clubhouse-(rear|left|front|side)/.test(name)) return ceilingY;
  if (/cooler/.test(name)) return 6.5;
  if (/bin|table|chair|sale/.test(name)) return 2.8;
  return 4.5;
}

function corners(r: FloorRect): [number, number][] {
  const c = Math.cos(r.yaw), s = Math.sin(r.yaw), w = r.w / 2, d = r.d / 2;
  return ([[-w, -d], [w, -d], [w, d], [-w, d]] as const)
    .map(([x, z]) => [r.cx + x * c + z * s, r.cz - x * s + z * c]);
}

function convexHull(points: [number, number][]): [number, number][] {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]) => {
    const out: [number, number][] = [];
    for (const q of list) {
      while (out.length > 1) {
        const a = out[out.length - 2], b = out[out.length - 1];
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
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

/** Panel light reaching each patch of floor, with 1 as the open-floor average. */
function gatherPanelLight(rects: FloorRect[], lamps: FloorLamp[], b: FloorBounds, ceilingY: number): { grid: Grid; light: Float32Array } {
  const grid = makeGrid(b, LIGHT_PX_PER_FT, MAX_W), { w, h, sx, sz } = grid;
  const light = new Float32Array(w * h), mask = new Uint8Array(w * h);
  const solids = rects.map(r => ({ base: corners(r), top: Math.min(occluderHeight(r.label, ceilingY), ceilingY * 0.96),
    x: r.cx, z: r.cz, reach: Math.hypot(r.w, r.d) / 2 }));
  const reach = LAMP_REACH * ceilingY, h2 = ceilingY * ceilingY, faint = 1 / (1 + LAMP_REACH * LAMP_REACH) ** 2;
  let stamp = 0;
  for (const lamp of lamps) {
    const near = solids.filter(s => Math.hypot(s.x - lamp.x, s.z - lamp.z) < reach + s.reach);
    for (let sample = 0; sample < 4; sample++) {
      const lx = lamp.x + (sample & 1 ? LAMP_HALF_X : -LAMP_HALF_X), lz = lamp.z + (sample & 2 ? LAMP_HALF_Z : -LAMP_HALF_Z);
      if (++stamp > 255) { mask.fill(0); stamp = 1; }
      for (const s of near) {
        const k = ceilingY / (ceilingY - s.top);
        const cast = s.base.map(([x, z]): [number, number] => [lx + (x - lx) * k, lz + (z - lz) * k]);
        fillConvex(mask, grid, convexHull([...s.base, ...cast]), stamp);
      }
      const y0 = Math.max(0, Math.floor((b.maxZ - lz - reach) * sz)), y1 = Math.min(h - 1, Math.ceil((b.maxZ - lz + reach) * sz));
      const x0 = Math.max(0, Math.floor((lx - reach - b.minX) * sx)), x1 = Math.min(w - 1, Math.ceil((lx + reach - b.minX) * sx));
      for (let y = y0; y <= y1; y++) {
        const dz = b.maxZ - (y + 0.5) / sz - lz;
        for (let x = x0; x <= x1; x++) {
          const dx = b.minX + (x + 0.5) / sx - lx, i = y * w + x;
          // A flat diffuse panel over a parallel floor: cos^4 / height^2.
          const c = h2 / (h2 + dx * dx + dz * dz), e = c * c - faint;
          if (e > 0) light[i] += mask[i] === stamp ? e * (1 - SHADOW_OPACITY) : e;
        }
      }
    }
  }
  const solid = new Uint8Array(w * h);
  for (const s of solids) fillConvex(solid, grid, convexHull(s.base), 1);
  const openMean = () => {
    let sum = 0, open = 0;
    for (let i = 0; i < light.length; i++) if (!solid[i]) { sum += light[i]; open++; }
    return open ? sum / open : 0;
  };
  const mean = openMean();
  if (!(mean > 0)) return { grid, light: light.fill(1) };
  for (let i = 0; i < light.length; i++)
    light[i] = Math.min(LIGHT_MAX, Math.max(LIGHT_MIN, 1 + (light[i] / mean - 1) * LIGHT_CONTRAST));
  // The limits trim the dark end harder than the bright one; settle back to 1.
  const level = 1 / openMean();
  for (let i = 0; i < light.length; i++) light[i] *= level;
  return { grid, light: blur(light, w, h, 0.8 * sx) };
}

export function bakeFloorLightField(rects: FloorRect[], lamps: FloorLamp[], b: FloorBounds, ceilingY: number): FloorLightField {
  const grid = makeGrid(b, PX_PER_FT, MAX_W), { w, h, sx, sz } = grid;
  const mask = new Uint8Array(w * h);
  for (const r of rects) fillConvex(mask, grid, convexHull(corners(r)), 1);
  const base = Float32Array.from(mask);
  const core = blur(base, w, h, CORE_SIGMA_FT * sx), skirt = blur(base, w, h, SKIRT_SIGMA_FT * sx);
  const wall = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (Math.min(x + 0.5, w - x - 0.5) / sx < WALL_BAND_FT || Math.min(y + 0.5, h - y - 0.5) / sz < WALL_BAND_FT) wall[y * w + x] = 1;
  }
  const band = blur(wall, w, h, WALL_SIGMA_FT * sx);
  const panel = lamps.length ? gatherPanelLight(rects, lamps, b, ceilingY) : null;
  const data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    let v = (1 - SKIRT_ALPHA * skirt[i]) * (1 - CORE_ALPHA * core[i]) * (1 - WALL_ALPHA * band[i]);
    if (panel) {
      const { grid: g, light } = panel;
      const u = Math.min(g.w - 1, Math.max(0, (x + 0.5) * g.w / w - 0.5)), t = Math.min(g.h - 1, Math.max(0, (y + 0.5) * g.h / h - 0.5));
      const x0 = Math.floor(u), y0 = Math.floor(t), x1 = Math.min(g.w - 1, x0 + 1), y1 = Math.min(g.h - 1, y0 + 1), fx = u - x0, fy = t - y0;
      v *= (light[y0 * g.w + x0] * (1 - fx) + light[y0 * g.w + x1] * fx) * (1 - fy)
        + (light[y1 * g.w + x0] * (1 - fx) + light[y1 * g.w + x1] * fx) * fy;
    }
    data[i] = v;
  }
  return { width: w, height: h, data };
}

export function bakeFloorLight(rects: FloorRect[], lamps: FloorLamp[], bounds: FloorBounds, ceilingY: number): THREE.DataTexture {
  const field = bakeFloorLightField(rects, lamps, bounds, ceilingY);
  const half = new Uint16Array(field.data.length);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(field.data[i]);
  const tex = new THREE.DataTexture(half, field.width, field.height, THREE.RedFormat, THREE.HalfFloatType);
  tex.name = 'floor-light';
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** three applies an aoMap to bounced light only. The spotlights standing in for
 * the panels are a sparse grid, so the map has to shape their light as well. */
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
