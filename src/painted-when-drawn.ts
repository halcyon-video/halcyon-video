import * as THREE from 'three';

type Look = Partial<Pick<THREE.Texture, 'colorSpace' | 'anisotropy' | 'wrapS' | 'wrapT' | 'repeat'>>;

/** Three reads a texture's picture only to upload it, so that is when it gets painted. */
class LateSource extends THREE.Source<HTMLCanvasElement> {
  constructor(paint: () => HTMLCanvasElement) {
    super(null as never);
    let picture: HTMLCanvasElement | undefined;
    Object.defineProperty(this, 'data', {
      configurable: true,
      get: () => picture ??= paint(),
      set: (value: HTMLCanvasElement | null) => { picture = value ?? undefined; },
    });
    this.needsUpdate = true;
  }
}

/**
 * Tiling textures whose canvases are painted the first time one of them is
 * uploaded. Most of the store's painted surfaces stand in for a shipped picture
 * that arrives before anything is drawn; those were painted, a normal map
 * worked out pixel by pixel included, only to be thrown away. A surface that
 * does have to be drawn is painted in that same frame, never after it.
 *
 * The pictures of one surface are painted together, in the order they always
 * were. Clones share the picture, as they do with any texture.
 */
export function paintedWhenDrawn<Slot extends string>(
  paint: () => Record<Slot, THREE.CanvasTexture>,
  looks: Record<Slot, Look>,
): Record<Slot, THREE.CanvasTexture> {
  let painted: Record<Slot, THREE.CanvasTexture> | undefined;
  const surface = {} as Record<Slot, THREE.CanvasTexture>;
  for (const slot of Object.keys(looks) as Slot[]) {
    const texture = new THREE.Texture() as THREE.CanvasTexture;
    texture.source = new LateSource(() => (painted ??= paint())[slot].image);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    const { repeat, ...look } = looks[slot];
    Object.assign(texture, look);
    if (repeat) texture.repeat.copy(repeat);
    texture.needsUpdate = true;
    surface[slot] = texture;
  }
  return surface;
}

/** The same for one canvas that already has its texture: `paint` runs once, when Three asks for the picture. */
export function paintAtUpload(texture: THREE.CanvasTexture, paint: () => void): void {
  const canvas = texture.image;
  let due = true;
  Object.defineProperty(texture.source, 'data', {
    configurable: true,
    get: () => {
      if (due) { due = false; paint(); }
      return canvas;
    },
  });
}
