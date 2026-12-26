// Outside surfaces take their ambient light from the sky and the lot, never
// from the store's interior capture.
//
// three.js applies scene.environmentIntensity, not material.envMapIntensity,
// to every standard material that falls back to scene.environment, so the old
// per-material exterior dimming never took effect: brick, coping and awnings
// wore the whole INTERIOR bake (troffers, white walls) as an even glow on every
// face, day and night alike. Exterior materials now carry their own small
// prefiltered sky dome instead: the photographed sky overhead, the
// photographed ground below. With no light arriving evenly from every side,
// the sun, the lamps and their shadows are what shape the brick.
import * as THREE from 'three';
import { setMaterialEnvironment } from './material-environment';

/** Equirect source size; the prefiltered cube faces are a quarter of its width.
 * 512 gives the 128-texel faces of the room's own environment. Three compiles
 * that size into every material, so any other width splits the facade's brick
 * and paint off from the programs the rest of the store has already built. */
const DOME_W = 512, DOME_H = 64;

/** Linear radiance of the dome straight up, at the horizon and from the
 * ground, plus the lot lamps: a warm band above the lot (+Z, the storefront's
 * outward side) peaking at the elevation of pole heads seen from the walls. */
export interface SkyDome { zenith: THREE.Color; horizon: THREE.Color; ground: THREE.Color; lamps: THREE.Color }

export class ExteriorSkyLight {
  private readonly pixels = new Uint16Array(DOME_W * DOME_H * 4);
  private readonly source = new THREE.DataTexture(this.pixels, DOME_W, DOME_H, THREE.RGBAFormat, THREE.HalfFloatType);
  private readonly pmrem: THREE.PMREMGenerator;
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly band = new THREE.Color();

  constructor(renderer: THREE.WebGLRenderer) {
    // Its own generator: refreshing in place needs a fixed size between calls.
    this.pmrem = new THREE.PMREMGenerator(renderer);
    const s = this.source;
    s.mapping = THREE.EquirectangularReflectionMapping;
    s.colorSpace = THREE.LinearSRGBColorSpace;
    s.minFilter = s.magFilter = THREE.LinearFilter;
    s.generateMipmaps = false;
  }

  /** The prefiltered dome; the same texture object across every update. */
  get texture(): THREE.Texture | null { return this.target?.texture ?? null; }

  /** Rebuild the dome in place. Time-of-day and panorama changes only. */
  update(dome: SkyDome): void {
    const { pixels, band } = this, half = THREE.DataUtils.toHalfFloat, one = half(1);
    const lit = dome.lamps.r + dome.lamps.g + dome.lamps.b > 0;
    for (let y = 0; y < DOME_H; y++) {
      // Rows run bottom-up: the first is the nadir, the last the zenith.
      const elevation = ((y + .5) / DOME_H - .5) * Math.PI;
      if (elevation < 0) band.copy(dome.ground);
      else band.copy(dome.horizon).lerp(dome.zenith, Math.sqrt(Math.sin(elevation)));
      const lampRow = elevation > 0 ? Math.sin(2 * elevation) : 0;
      const row = y * DOME_W * 4;
      if (!lit || !lampRow) { // One colour all the way round.
        pixels.set([half(band.r), half(band.g), half(band.b), one], row);
        for (let n = 4; n < DOME_W * 4; n *= 2) pixels.copyWithin(row + n, row, row + n);
        continue;
      }
      for (let x = 0, i = row; x < DOME_W; x++, i += 4) {
        // Equirect longitude: u = 0.75 looks along +Z, out over the lot.
        const toward = Math.max(0, Math.sin(((x + .5) / DOME_W - .5) * 2 * Math.PI));
        const lamp = lampRow * toward * toward;
        pixels[i] = half(band.r + dome.lamps.r * lamp);
        pixels[i + 1] = half(band.g + dome.lamps.g * lamp);
        pixels[i + 2] = half(band.b + dome.lamps.b * lamp);
        pixels[i + 3] = one;
      }
    }
    this.source.needsUpdate = true;
    this.target = this.pmrem.fromEquirectangular(this.source, this.target);
  }

  /** Light the opaque, outdoor-only standard materials under these roots with
   * the dome. Glass, self-lit layers and any material also used indoors keep
   * the room's environment. */
  apply(roots: readonly THREE.Object3D[], scene: THREE.Object3D): void {
    const texture = this.texture;
    if (!texture) return;
    const outdoor = new Set<THREE.Object3D>(), materials = new Set<THREE.Material>();
    for (const root of roots) root.traverse(o => { outdoor.add(o); eachMaterial(o, m => materials.add(m)); });
    const shared = new Set<THREE.Material>();
    scene.traverse(o => { if (!outdoor.has(o)) eachMaterial(o, m => { if (materials.has(m)) shared.add(m); }); });
    for (const m of materials) {
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;
      if (shared.has(m) || m.transparent || m.userData.lightingRole || m.userData.envGainTarget !== undefined) {
        if (m.envMap === texture) setMaterialEnvironment(m, null);
        continue;
      }
      setMaterialEnvironment(m, texture);
      m.envMapIntensity = 1;
    }
  }

  dispose(): void {
    this.target?.dispose();
    this.target = null;
    this.source.dispose();
    this.pmrem.dispose();
  }
}

function eachMaterial(o: THREE.Object3D, fn: (m: THREE.Material) => void): void {
  const mesh = o as THREE.Mesh;
  if (!mesh.isMesh || !mesh.material) return;
  for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) fn(m);
}
