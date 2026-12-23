import type { Texture, WebGLCubeRenderTarget } from 'three';

export type MirrorReflectionMode = 'auto' | 'cubemap' | 'smooth';

/** An unset or invalid preference is the inexpensive cubemap path. */
export function resolveReflectionMode(mode: string | null): MirrorReflectionMode {
  return mode === 'auto' || mode === 'smooth' ? mode : 'cubemap';
}

/** A room panorama is valid only after the stock-placement wave has settled. */
export function shouldCaptureMirrorRoomProbe(
  mode: string | null, liveMirrors: boolean, stockedReflectionReady: boolean
): boolean {
  return resolveReflectionMode(mode) === 'cubemap' && liveMirrors && stockedReflectionReady;
}

/** The automatic tour must not starve the first desktop panorama. */
export function initialMirrorCapturePending(
  mode: string | null, enabled: boolean, lifecycle: { pending: boolean; probe: Texture | null }
): boolean {
  return lifecycle.pending && !lifecycle.probe && shouldCaptureMirrorRoomProbe(mode, enabled, true);
}

export function stockPlacementSettled(
  movingSlots: number, dirtySlots: Iterable<{ needsInitialMatrixUpdate?: boolean }>
): boolean {
  if (movingSlots > 0) return false;
  for (const slot of dirtySlots) if (slot.needsInitialMatrixUpdate) return false;
  return true;
}

/** Owns the one retained, fully-stocked room panorama and its refresh state. */
export class MirrorCubemapLifecycle {
  version = 0;
  pending = false;
  ready = false;
  probe: Texture | null = null;
  /** The pending capture may reuse the room environment: it was baked under this light, fully stocked. */
  environmentCurrent = false;
  private target: WebGLCubeRenderTarget | null = null;
  private capturedMode: string | null = null;

  beginStockBuild() { this.version++; this.ready = false; this.pending = false; this.environmentCurrent = false; }
  finishStockBuild() { this.version++; this.pending = true; this.environmentCurrent = false; }
  stockChanged() { this.version++; this.ready = false; this.pending = true; this.environmentCurrent = false; }
  settled(mode: string | null = null) {
    this.ready = true; this.pending = false; this.environmentCurrent = false; this.capturedMode = mode;
  }
  /** The room was relit for another time of day: the case probes and the mirror
   * panorama still show the old one. The last capture stays up until replaced. */
  relit(mode: string) {
    if (!this.pending && this.capturedMode === mode) return;
    this.version++;
    this.environmentCurrent = !this.pending;
    this.pending = true;
  }
  replace(target: WebGLCubeRenderTarget) {
    const previous = this.target;
    this.target = target;
    this.probe = target.texture;
    previous?.dispose();
  }
  dispose() {
    this.version++;
    this.target?.dispose();
    this.target = null;
    this.probe = null;
  }
}
