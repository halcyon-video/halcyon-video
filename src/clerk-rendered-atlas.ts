// Blender color pass + an occlusion-correct uniform coverage pass. Tint once
// while loading; runtime rendering remains the existing single lit billboard.
import * as THREE from 'three';
import { assetUrl } from './asset-url';
import { tryLoadUserAssetTexture } from './user-assets';
import { resolveClerkIdentity } from './cast-catalog';
import { getActiveTheme } from './themes';
import { CLERK_ATLAS_H, CLERK_ATLAS_W, recolorClerkPixels, resolveClerkUniform } from './clerk-uniform';
import type { ClerkTint } from './clerk-atlas-worker';

function loadImage(path: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Clerk atlas unavailable: ${path}`));
    image.src = assetUrl(path);
  });
}

function validPair(pair: HTMLImageElement[]): boolean {
  return pair.length === 2 && pair.every(image => image.width === CLERK_ATLAS_W && image.height === CLERK_ATLAS_H);
}

async function loadInstalledPair(base: string): Promise<HTMLImageElement[] | null> {
  // Use the existing brand-overlay and hosted-build rules. Never mix a private
  // color sheet with a shipped coverage mask: both must describe the same body.
  const images = await Promise.all(['color', 'livery'].map(pass =>
    new Promise<HTMLImageElement | null>(resolve => {
      tryLoadUserAssetTexture(`${base}/${pass}.png`, texture => {
        const image = texture.image as HTMLImageElement;
        texture.dispose();
        resolve(image);
      }, { onMiss: () => resolve(null) });
    })));
  return images.every(image => image !== null) && validPair(images as HTMLImageElement[])
    ? images as HTMLImageElement[] : null;
}

/** The shipped pair, tinted by the worker. Rejects where a worker cannot draw. */
function tintInWorker(tint: ClerkTint): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') { reject(new Error('No canvas in workers')); return; }
    const worker = new Worker(new URL('./clerk-atlas-worker.ts', import.meta.url), { type: 'module' });
    worker.onerror = () => { worker.terminate(); reject(new Error('Clerk atlas worker failed')); };
    worker.onmessage = ({ data }: MessageEvent<{ pixels?: ArrayBuffer; error?: string }>) => {
      worker.terminate();
      if (!data.pixels) { reject(new Error(data.error)); return; }
      const texture = new THREE.DataTexture(new Uint8Array(data.pixels), CLERK_ATLAS_W, CLERK_ATLAS_H);
      texture.flipY = true; // Rows run top-down, as they do in the canvas below.
      texture.needsUpdate = true;
      resolve(texture);
    };
    worker.postMessage(tint);
  });
}

function tintOnCanvas([color, mask]: HTMLImageElement[], tint: ClerkTint): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = color.width; canvas.height = color.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(mask, 0, 0);
  const coverage = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(color, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  recolorClerkPixels(pixels.data, coverage, tint.primary, tint.secondary, tint.uniform);
  ctx.putImageData(pixels, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

export async function loadRenderedClerkAtlas(): Promise<THREE.Texture> {
  // Capture the theme before asynchronous work: an old clerk can finish loading
  // during a settings rebuild, and must retain its own palette until disposed.
  const theme = getActiveTheme();
  const palette = theme.palette;
  const primary = new THREE.Color(palette.primary).convertLinearToSRGB();
  const secondary = new THREE.Color(palette.secondary).convertLinearToSRGB();
  const uniform = resolveClerkUniform(theme.id);
  const identity = resolveClerkIdentity(localStorage.getItem('bb_clerk_identity'));
  const base = identity === 'clerk-b' ? `textures/cast/clerk-b/${uniform}`
    : uniform === 'oxford' ? 'textures/clerk/oxford' : 'textures/clerk';
  const installed = await loadInstalledPair(`clerk/${identity}/${uniform}`);
  const paths = ['color', 'livery'].map(pass => `${base}/${pass}.png`);
  const [color, mask] = paths.map(path => new URL(assetUrl(path), document.baseURI).href);
  const tint: ClerkTint = { color, mask, uniform,
    primary: [primary.r, primary.g, primary.b], secondary: [secondary.r, secondary.g, secondary.b] };
  const texture = installed ? tintOnCanvas(installed, tint) : await tintInWorker(tint).catch(async () => {
    const shipped = await Promise.all(paths.map(loadImage));
    if (!validPair(shipped)) throw new Error('Rendered clerk atlas must use the 16 by 5 sprite grid');
    return tintOnCanvas(shipped, tint);
  });
  texture.name = identity === 'clerk-a' ? `blender-clerk-atlas-${uniform}` : `blender-clerk-b-atlas-${uniform}`;
  texture.userData.installedClerkAtlas = installed !== null;
  texture.userData.atlasSpanFeet = identity === 'clerk-b' ? 6.4 : 5.7;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
