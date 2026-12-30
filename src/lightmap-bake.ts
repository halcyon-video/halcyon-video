// Baked contact shading for the walls (docs/lightmap-pipeline.md, Phase 1).
// The carpet's half of that phase, which also carries the ceiling panels'
// light, lives in floor-light-bake.ts.
//
// Occlusion here depends on geometry alone, so it is baked once per layout and
// stays valid until the store itself is rebuilt. Zero per-frame work.

import * as THREE from 'three';

// Wall contact shading: a 1-texel-wide vertical gradient shared by every
// wall segment. scaleWallUV keeps uv.v = worldY/roomHeight on all wall
// pieces (full walls, bands above glazing, step faces), so one gradient
// lands at the true floor/ceiling lines everywhere. Occlusion pools where
// the drywall meets the carpet and, more faintly, under the ceiling grid —
// the always-present corner shading screen-space AO only finds when the
// camera looks straight at it.
export function makeWallContactAO(roomHeightFt: number): THREE.CanvasTexture {
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = 1; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const floorDarken = 0.42;   // strength at the very floor line
  const floorReachFt = 1.3;   // fades out by this height
  const ceilDarken = 0.22;
  const ceilReachFt = 0.9;
  for (let i = 0; i < H; i++) {
    // Canvas row 0 is v=1 (ceiling) under CanvasTexture's default flipY.
    const v = 1 - (i + 0.5) / H;
    const yFt = v * roomHeightFt;
    const floorT = Math.max(0, 1 - yFt / floorReachFt);
    const ceilT = Math.max(0, 1 - (roomHeightFt - yFt) / ceilReachFt);
    // smoothstep the falloffs so neither band reads as a painted stripe
    const s = (t: number) => t * t * (3 - 2 * t);
    const ao = 1 - floorDarken * s(floorT) - ceilDarken * s(ceilT);
    const g = Math.round(255 * Math.max(0, Math.min(1, ao)));
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect(0, i, 1, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}
