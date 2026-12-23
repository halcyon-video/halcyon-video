import { MeshDepthMaterial, type Texture } from 'three';

let installed = false;
/**
 * Three hands every caster's pictures to the shadow pass's depth material, and
 * a picture there makes another program. The depth shader reads it for one
 * thing only: which texels an alpha test throws away. Without such a test the
 * picture is sampled and forgotten, so a solid caster now shares the program
 * of a plain one. What lands in the shadow map is the same.
 */
export function shareSolidShadowDepth(): void {
  if (installed) return;
  installed = true;
  for (const slot of ['map', 'alphaMap'] as const) {
    const given = new WeakMap<MeshDepthMaterial, Texture | null>();
    Object.defineProperty(MeshDepthMaterial.prototype, slot, {
      configurable: true,
      get(this: MeshDepthMaterial) { return this.alphaTest > 0 ? given.get(this) ?? null : null; },
      set(this: MeshDepthMaterial, texture: Texture | null) { given.set(this, texture); },
    });
  }
}
