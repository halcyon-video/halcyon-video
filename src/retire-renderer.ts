import { Camera, Scene, type WebGLRenderer } from 'three';

/**
 * Give a retired renderer's graphics context back now.
 *
 * WebGLRenderer.dispose() frees programs and caches but not the context, and
 * leaves every texture, buffer and render target in it to the garbage
 * collector. Ours never came: case materials deliberately outlive a rebuild,
 * and three registers each material's dispose listener against the renderer
 * that first drew it. A browser also allows only about sixteen contexts and
 * then takes the oldest away.
 *
 * The canvas leaves the page first: context-loss.ts treats a lost context on a canvas
 * that is still showing as a fault and restarts the front end.
 */
export function retireRenderer(renderer: Pick<WebGLRenderer, 'render' | 'autoClear' | 'setRenderTarget' | 'dispose' | 'domElement' | 'forceContextLoss'>): void {
  // compile() leaves its scene's light list as the renderer's current state
  // until the next render. Those same surviving materials reach the renderer,
  // so without an empty last frame they reach the whole retired store too.
  renderer.autoClear = false;
  renderer.setRenderTarget(null);
  renderer.render(new Scene(), new Camera());
  renderer.dispose();
  renderer.domElement.remove();
  renderer.forceContextLoss();
}
