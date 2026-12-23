// Tints the clerk's rendered sheet off the main thread. Decoding two 4096x1920
// images, reading them back and walking eight million pixels otherwise holds
// the visitor at the door for half a second, and a slow phone four times that.
import { CLERK_ATLAS_H, CLERK_ATLAS_W, recolorClerkPixels, type ClerkUniform } from './clerk-uniform.ts';

export interface ClerkTint {
  color: string; mask: string;
  primary: readonly number[]; secondary: readonly number[];
  uniform: ClerkUniform;
}

async function readPixels(url: string): Promise<ImageData> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Clerk atlas unavailable: ${url}`);
  const image = await createImageBitmap(await response.blob());
  const canvas = new OffscreenCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  image.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

self.onmessage = async ({ data: tint }: MessageEvent<ClerkTint>) => {
  try {
    const [sheet, coverage] = await Promise.all([readPixels(tint.color), readPixels(tint.mask)]);
    if (![sheet, coverage].every(image => image.width === CLERK_ATLAS_W && image.height === CLERK_ATLAS_H)) {
      throw new Error('Rendered clerk atlas must use the 16 by 5 sprite grid');
    }
    recolorClerkPixels(sheet.data, coverage.data, tint.primary, tint.secondary, tint.uniform);
    self.postMessage({ pixels: sheet.data.buffer }, { transfer: [sheet.data.buffer] });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
