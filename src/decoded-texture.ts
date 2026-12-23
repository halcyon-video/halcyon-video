import * as THREE from 'three';

/**
 * Load an image as a texture whose pixels are already decoded.
 *
 * TextureLoader hands WebGL an <img>, and the browser decodes that inside the
 * frame that first draws it: a shopper's 2048x1920 sheet froze the opening
 * view for about half a second. An ImageBitmap is decoded on another thread.
 *
 * Rows run top-down (flipY is false either way), because not every browser
 * honours the bitmap flip option. Unpremultiplied, as an <img> upload is.
 */
export function loadDecodedTexture(
  url: string,
  onLoad: (texture: THREE.Texture<HTMLImageElement | ImageBitmap>) => void,
  onError?: (error: unknown) => void,
): void {
  if (typeof createImageBitmap !== 'function') {
    new THREE.TextureLoader().load(url, texture => { texture.flipY = false; onLoad(texture); }, undefined, onError);
    return;
  }
  new THREE.ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none' }).load(url, bitmap => {
    const texture = new THREE.Texture<HTMLImageElement | ImageBitmap>(bitmap);
    texture.flipY = false;
    texture.needsUpdate = true;
    texture.addEventListener('dispose', () => bitmap.close());
    onLoad(texture);
  }, undefined, onError);
}
