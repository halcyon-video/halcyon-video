// What a phone's frames need from the store: covers handed over only while the
// chip is free to take them, and help, unasked, when the frames crawl.
import * as THREE from 'three';
import type { StoreScene } from './three-scene';
import { compileProgramsInStages } from './program-warmup';
import { initialProgramObjects } from './initial-programs';
import { dropSpotShadows, rememberShadowReadingStopped } from './shadow-reading';
import { pendingTextureUploads, setUploadsFrameDriven, uploadBeforeFrame } from './poster-textures';
import { showStoreLoadingFailure } from './store-loading';
import { setSetting } from './settings';
import { RES_SCALE_MAX } from './store-resolution';
import { FramePace, coverBudgetMs } from './frame-pace';

/** Pixels per side a phone that needed help is held to, until it runs smoothly. */
const EASED_SCALE = 0.7;
/** Frames in a row without a hitch that earn full sharpness back: some four seconds. */
const SMOOTH_FRAMES = 240;

export class PhoneFrames {
  private readonly gl: WebGL2RenderingContext;
  private readonly pace = new FramePace();
  private fence: WebGLSync | null = null;
  private drew = false;
  private lastStart = 0;
  private lastCovers = 0;
  private frameMs = 16;
  private driving = false;
  private screen: { show(): void; hide(): void } | null = null;
  private helped = false;
  private asked = false;
  private smooth = 0;

  constructor(private readonly scene: StoreScene) {
    this.gl = scene.renderer.getContext() as WebGL2RenderingContext;
  }

  /** The visitor is in: from here on a slow frame is one they are looking at.
   * `screen` is the loading screen, for the day nothing else helps. */
  entered(screen: { show(): void; hide(): void }): void { this.screen = screen; this.pace.reset(); }

  /** First thing in the frame loop, before anything is drawn from the covers. */
  begin(now: number): void {
    if (!this.driving) setUploadsFrameDriven(this.driving = true);
    const took = now - this.lastStart;
    this.lastStart = now;
    if (this.drew) {
      this.drew = false;
      this.frameMs += (Math.min(took, 10_000) - this.frameMs) * 0.2;
      if (this.screen) this.judge(took);
    }
    if (!this.chipBusy()) this.lastCovers = now;
    const budget = coverBudgetMs(now - this.lastCovers, this.frameMs);
    if (budget === 0) return;
    this.lastCovers = now;
    uploadBeforeFrame(budget);
  }

  /** A frame has just been handed to the chip. */
  drawn(): void {
    this.drew = true;
    if (this.fence) this.gl.deleteSync(this.fence);
    this.fence = pendingTextureUploads() > 0 ? this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
  }

  /** The loop stops for a film, a hidden tab or a teardown: what follows is no frame time. */
  rest(): void { this.drew = false; this.pace.reset(); setUploadsFrameDriven(this.driving = false); }

  private chipBusy(): boolean {
    if (!this.fence) return false;
    if (this.gl.getSyncParameter(this.fence, this.gl.SYNC_STATUS) !== this.gl.SIGNALED && !this.gl.isContextLost()) return true;
    this.gl.deleteSync(this.fence);
    this.fence = null;
    return false;
  }

  private judge(took: number): void {
    if (this.pace.add(took)) { this.help(); return; }
    if (!this.helped || this.scene.resScaleCap === RES_SCALE_MAX) return;
    this.smooth = took < 34 ? this.smooth + 1 : 0;
    if (this.smooth >= SMOOTH_FRAMES) this.scene.resScaleCap = RES_SCALE_MAX;
  }

  private help(): void {
    this.pace.reset();
    this.smooth = 0;
    if (this.helped) { this.offerFlatStore(); return; }
    this.helped = true;
    // Once the present frame is out: nothing below may be built inside it.
    setTimeout(() => void this.ease());
  }

  /** Fewer pixels, and no shadow maps. The last picture stays up meanwhile. */
  private async ease(): Promise<void> {
    const { scene } = this, { signal } = scene.programWarmupController;
    if (signal.aborted || !scene.isRendering) { this.helped = false; return; }
    const maps = scene.renderer.shadowMap.enabled;
    console.log(`[phone] Frames take ${Math.round(this.frameMs)} ms: drawing fewer pixels${maps ? ' and no shadow maps' : ''}.`);
    scene.pauseRendering();
    if (maps) {
      rememberShadowReadingStopped();
      await stopReadingShadows(scene);
    }
    if (signal.aborted) return;
    scene.resScaleCap = EASED_SCALE;
    scene.resScale = scene.resScaleMin;
    scene.applyRenderResolution();
    // A film that started meanwhile wakes the store itself when it ends.
    const playing = (window as unknown as { __uiState?: { isPlaybackActive?: boolean } }).__uiState?.isPlaybackActive;
    if (!playing) scene.resumeRendering();
  }

  /** Nothing left to take away: the same films, without the room. */
  private offerFlatStore(): void {
    if (this.asked || !this.screen) return;
    this.asked = true;
    const { show, hide } = this.screen;
    this.scene.pauseRendering(); // or the answer waits behind the next slow frame
    show();
    showStoreLoadingFailure('This phone struggles to draw the 3D store. The 2D store has the same movies.',
      { label: 'OPEN THE 2D STORE', run: () => { setSetting('bb_render_mode', 'flat'); location.reload(); } },
      { label: 'STAY IN 3D', run: () => { hide(); this.scene.resumeRendering(); } });
  }
}

/** Mid-visit, with the frame loop at rest. The lights stop casting, which makes
 * three look for every lit material's program again, on screen or not; those of
 * the present view are built here, so that no frame waits for them one by one. */
async function stopReadingShadows(scene: StoreScene): Promise<void> {
  const { renderer } = scene, { signal } = scene.programWarmupController;
  renderer.shadowMap.enabled = false;
  dropSpotShadows(scene.scene);
  const sun = scene.outdoor.sunLight;
  sun?.shadow.map?.dispose();
  if (sun) sun.shadow.map = null;
  scene.scene.traverse(object => {
    const material = (object as THREE.Mesh).material;
    for (const one of Array.isArray(material) ? material : material ? [material] : []) one.needsUpdate = true;
  });
  const view = new THREE.Group();
  view.children = initialProgramObjects(scene.scene, scene.camera);
  try {
    await compileProgramsInStages(renderer, scene.scene, scene.camera, scene.composer?.readBuffer ?? null,
      signal, view, undefined, { flatRoots: true });
  } catch (error) {
    if (!signal.aborted) console.warn('[phone] Preparing the lighter shaders failed:', error);
  } finally { view.children = []; }
}
