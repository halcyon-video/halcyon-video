import { getLastUserActivity } from './user-activity';
import { updateStoreLoading } from './store-loading';
import { initialProgramObjects } from './initial-programs';
import { createInspectionProgramProbe } from './inspection-mesh';
import * as THREE from 'three';
import type { StoreScene } from './three-scene';
import type { Movie } from './providers/media-source-provider';
import { CASE_MEDIUM, posterPixelCache, createProgramWarmupMaterials, cropFrontTextureForMedium, makePlasticMaterial } from './video-case';
import { isWhiteClamshell } from './packaging-formats';
import { retailAudio } from './audio';
import { isPublicDemo } from './demo-mode';
import { mobileStoreActive } from './mobile-store';
import { mirrorCubeWarmupMaterial } from './store-mirrors';
import { compileProgramsInStages, overrideProgramViews, prepareStaticTextures, shadowDepthProgramViews, submitPostPrograms, yieldForPrograms } from './program-warmup';

const stagedInitialRooms = new WeakSet<StoreScene>();
const preparing = new WeakSet<StoreScene>();
export const runtimeProgramsPreparing = (scene: StoreScene): boolean => preparing.has(scene);

/** Resolve the real initial pose before deciding which colour programs block entry. */
export async function prepareInitialViewPrograms(scene: StoreScene): Promise<void> {
  // Returning rentals and saved alternate roots can move through other views
  // before entry; retain their full-room preparation instead of guessing a frame.
  // The first shadow bake draws every caster with Three's derived depth
  // materials; prepare those programs in the same parallel batches.
  const shadows = scene.renderer.shadowMap.enabled
    ? shadowDepthProgramViews(scene.scene, scene.renderer.shadowMap.type, scene.programWarmupController.signal).children : [];
  // Likewise the post chain: queued now, its links finish with the room's.
  if (scene.composer) submitPostPrograms(scene.renderer, scene.composer, scene.camera);
  if (!['overview', 'walk-around'].includes(scene.mode) || scene.returnDropWatch) {
    const roots = new THREE.Group();
    roots.children = [scene.scene, ...shadows];
    try {
      await compileProgramsInStages(scene.renderer, scene.scene, scene.camera,
        scene.composer?.readBuffer ?? null, scene.programWarmupController.signal, roots);
    } finally { roots.children = []; }
    return;
  }
  stagedInitialRooms.add(scene);
  if (!scene.isWalkAroundMode) scene.snapCamera();
  const roots = new THREE.Group();
  const dynamicStock = new Set<THREE.Object3D>(scene.meshes);
  let view = initialProgramObjects(scene.scene, scene.camera, dynamicStock);
  const prepared = new Set(view);
  roots.children = [...view, ...shadows, stockArtProbe(scene.programWarmupController.signal)];
  try {
    await compileProgramsInStages(scene.renderer, scene.scene, scene.camera,
      scene.composer?.readBuffer ?? null, scene.programWarmupController.signal, roots,
      (fraction, detail) => updateStoreLoading(70 + 14 * fraction, detail), { flatRoots: true, behindScreen: true });
    // Models that finished downloading during that pass joined the view after
    // its snapshot, and they cast shadows too. Prepare them instead of linking
    // inside the first frame; everything already prepared is a cache hit. On
    // a phone connection the decorative models land while these passes run,
    // so repeat (bounded) until a pass finds no newcomers.
    for (let pass = 0; pass < 4; pass++) {
      view = initialProgramObjects(scene.scene, scene.camera, dynamicStock);
      if (pass > 0 && view.every(object => prepared.has(object))) break;
      view.forEach(object => prepared.add(object));
      roots.children = [...view,
        ...(scene.renderer.shadowMap.enabled ? shadowDepthProgramViews(scene.scene,
          scene.renderer.shadowMap.type, scene.programWarmupController.signal).children : [])];
      await compileProgramsInStages(scene.renderer, scene.scene, scene.camera,
        scene.composer?.readBuffer ?? null, scene.programWarmupController.signal, roots,
        (_fraction, detail) => updateStoreLoading(84, detail), { flatRoots: true, behindScreen: true });
    }
  } finally { roots.children = []; }
}

/** Fixture stock such as bargain-bin filler swaps in per-title cover and spine
 * materials as artwork arrives, which can be mid-preparation or after the last
 * snapshot. They are newer than the room's surface finishes, so they need
 * program variants of their own: prepare those with the opening view. The
 * probe draws nothing and keeps its programs referenced until teardown. */
function stockArtProbe(lifetime: AbortSignal): THREE.InstancedMesh {
  const geometry = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const pixels = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  pixels.colorSpace = THREE.SRGBColorSpace;
  const cover = cropFrontTextureForMedium(pixels);
  const materials = [makePlasticMaterial({ map: cover }), makePlasticMaterial({ color: 0x0f172a })];
  const probe = new THREE.InstancedMesh(geometry, materials, 1);
  probe.visible = false;
  lifetime.addEventListener('abort', () => {
    probe.dispose(); geometry.dispose();
    materials.forEach(material => material.dispose());
    if (cover !== pixels) cover.dispose();
    pixels.dispose();
  }, { once: true });
  return probe;
}

/** A title for each way a case can be made up. */
function titlesToDress(scene: StoreScene): { movie: Movie | undefined; firstSeries: Movie | null; firstAnimated: Movie | null } {
  let firstWithPoster: Movie | null = null;
  let firstSeries: Movie | null = null;
  let firstAnimated: Movie | null = null;
  for (const lib of scene.libraries) {
    for (const m of lib.movies) {
      if (!firstWithPoster && posterPixelCache.has(m.id)) firstWithPoster = m;
      if (!firstSeries && m.isSeries) firstSeries = m;
      if (!firstAnimated && isWhiteClamshell(m,CASE_MEDIUM)) firstAnimated = m;
      if (firstWithPoster && firstSeries && firstAnimated) break;
    }
  }
  return { movie: firstWithPoster ?? scene.libraries[0]?.movies[0], firstSeries, firstAnimated };
}

/** For a headset (store-vr.ts), whose programs are not the screen's: one drawable for everything a
 * case in the hand can wear. They are never drawn, and keep the programs as long as they are kept. */
export function heldCaseProbes(scene: StoreScene): { drawables: THREE.Object3D[]; dispose(): void } | null {
  const { movie, firstSeries, firstAnimated } = titlesToDress(scene);
  if (!movie) return null;
  const warm = createProgramWarmupMaterials(movie, firstAnimated, firstSeries);
  const geo = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const drawables = warm.materialSets.map(mats => {
    const probe = createInspectionProgramProbe(geo, mats);
    if (!mats.every(material => warm.unmodifiedMaterials.includes(material))) scene.applyNrBayWash?.(probe);
    return probe;
  });
  return { drawables, dispose() {
    for (const probe of drawables) probe.dispose();
    geo.dispose();
    warm.dispose();
  } };
}

export async function warmupRuntimePrograms(scene: StoreScene) {
  if (scene.warmedPrograms || preparing.has(scene)) return;
  preparing.add(scene);
  const signal = scene.programWarmupController.signal;
  // Explicit High keeps the complete depth-of-field/hero draw preparation.
  // Automatic phone tiers can prepare inspection materials after room entry.
  const background = (isPublicDemo || mobileStoreActive()) && scene.effectiveQuality !== 'high';
  const options = background ? backgroundOptions(scene, signal) : undefined;
  const instancedProbes: THREE.InstancedMesh[] = [];
  let firstInspectionProbe: THREE.InstancedMesh | undefined;
  let geo: THREE.BoxGeometry | undefined;
  let warmScene: THREE.Group | undefined;
  const bokehEnabled = scene.bokehPass?.enabled;
  try {
    // Paint the interactive view, then respect held input before making canvases
    // or probes too. Driver operations retain this same gate below.
    if (background) {
      await options?.beforeWork();
    }
    geo = new THREE.BoxGeometry(0.01, 0.01, 0.01);
    warmScene = new THREE.Group();
    // The public animation loop is already running. Probe objects must never
    // enter a visible render while Three compiles them cooperatively.
    warmScene.visible = !background;
    const { movie, firstSeries, firstAnimated } = titlesToDress(scene);
    if (!movie) {
      if (background) { await prepareRemainingRoom(); return; }
      await compileProgramsInStages(scene.renderer, scene.scene, scene.camera,
        scene.composer?.readBuffer ?? null, signal);
      return;
    }
    const warm = createProgramWarmupMaterials(movie, firstAnimated, firstSeries);
    scene.disposeWarmedPrograms = () => {
      if (warmScene) scene.scene.remove(warmScene);
      geo?.dispose();
      geo = undefined;
      warm.dispose();
    };
    const directPrograms = warm.unmodifiedMaterials.map(material => ({
      material, compile: material.onBeforeCompile, key: material.customProgramCacheKey,
    }));
    // Keep real material hooks and object flags. Compile into the composer's
    // linear target after resetting clipping, then let the driver finish before
    // the first draw. Using the canvas here warms a different program variant.
    for (const mats of warm.materialSets) {
      const mesh = new THREE.Mesh(geo, mats.length === 1 ? mats[0] : mats);
      mesh.frustumCulled = false;
      warmScene.add(mesh);
      // Factory fronts keep the room's bay-wash decoration. Heroes now use
      // identity instancing too; the undecorated poster probes below cannot
      // prepare that distinct program. Keep ordinary variants for carried cases.
      if (!mats.every(material => warm.unmodifiedMaterials.includes(material))) {
        const probe = createInspectionProgramProbe(geo, mats);
        firstInspectionProbe ??= probe;
        instancedProbes.push(probe);
        warmScene.add(probe);
      }
    }
    // Shelf batches need the instanced variant of the same undecorated
    // poster finishes. Zero instances prepare it without drawing a probe.
    for (const material of warm.unmodifiedMaterials) {
      const probe = new THREE.InstancedMesh(geo, material, 1);
      probe.count = 0;
      instancedProbes.push(probe);
      warmScene.add(probe);
    }
    // The checkout bag's glossy-plastic variant (map + alphaTest + clearcoat
    // + DoubleSide) otherwise compiles mid-checkout on its first draw.
    const bagMat = scene.entrance?.getBagWarmupMaterial();
    if (bagMat) {
      const bagWarm = new THREE.Mesh(geo, bagMat);
      bagWarm.frustumCulled = false;
      warmScene.add(bagWarm);
    }
    const mirrorMat = mirrorCubeWarmupMaterial(scene);
    if (mirrorMat) {
      const mirrorWarm = new THREE.Mesh(geo, mirrorMat);
      mirrorWarm.frustumCulled = false;
      warmScene.add(mirrorWarm);
    }
    warmScene.position.set(11, -60, 0);
    scene.scene.add(warmScene);
    // Scene-add decoration applies bay lighting to the probes. The asynchronous
    // high-detail poster swap uses undecorated materials, so warm that exact
    // variant too; factory-owned hero materials retain their normal decoration.
    for (const { material, compile, key } of directPrograms) {
      material.onBeforeCompile = compile;
      material.customProgramCacheKey = key;
      material.needsUpdate = true;
    }
    if (background && stagedInitialRooms.has(scene)) {
      // The first factory case is the next likely view. Prepare its existing
      // identity-instance variant before off-camera room families, not at entry.
      if (firstInspectionProbe) await compileProgramsInStages(scene.renderer, scene.scene, scene.camera,
        scene.composer?.readBuffer ?? null, signal, firstInspectionProbe, undefined, options);
      // Keep dummy poster maps out of the room's texture-upload snapshot. The
      // detached probes retain decoration and can still compile against its lights.
      scene.scene.remove(warmScene);
      await prepareRemainingRoom();
    }
    const t0 = performance.now();
    await compileProgramsInStages(scene.renderer, scene.scene, scene.camera,
      scene.composer?.readBuffer ?? null, signal, background ? warmScene : scene.scene, undefined, options);
    if (background) {
      // Do not bind, show or hide the visitor's hero cases, or force a composer
      // draw: they may already be browsing or inspecting while this completes.
      console.log(`[warmup] background inspection programs compiled in ${(performance.now() - t0).toFixed(0)}ms`);
      return;
    }
    await yieldForPrograms(signal);
    if (scene.composer) {
      if (scene.bokehPass) scene.bokehPass.enabled = true; // DOF programs compile on first inspect otherwise
      scene.composer.render();
      if (scene.bokehPass) scene.bokehPass.enabled = false;
    } else {
      scene.renderer.render(scene.scene, scene.camera);
    }
    scene.scene.remove(warmScene);
    geo.dispose();
    geo = undefined;
    // Retain the dummy materials: disposing their last reference deletes the
    // warmed GL programs and makes the first detailed inspection compile again.
    retailAudio.prewarm(); // first sound otherwise pays AudioContext setup mid-keypress
    // First-bind AND first-swap dry runs: the first real selection *change*
    // pays hero mesh creation, a second title's four cover-canvas draws +
    // texture uploads and the first hero-visible composite (a ~50ms
    // GPU-pipeline blip even with all programs warm) — pay both binds here,
    // each with its own composite, exactly like two real selection moves.
    const swapTo = scene.libraries[0]?.movies[1] ?? null;
    for (const bind of swapTo ? [movie, swapTo] : [movie]) {
      await yieldForPrograms(signal);
      scene.ensureHeroCases(bind);
      if (scene.heroFrontMesh && scene.heroBackMesh) {
        scene.heroFrontMesh.visible = true;
        scene.heroBackMesh.visible = true;
        const heroes = new THREE.Group();
        heroes.children = [scene.heroFrontMesh, scene.heroBackMesh];
        await compileProgramsInStages(scene.renderer, scene.scene, scene.camera,
          scene.composer?.readBuffer ?? null, signal, heroes);
        if (scene.composer) scene.composer.render();
        else scene.renderer.render(scene.scene, scene.camera);
      }
    }
    scene.hideHeroCases();
    console.log(`[warmup] hero material programs drawn+compiled in ${(performance.now() - t0).toFixed(0)}ms`);
  } catch (e) {
    if (!signal.aborted) console.warn('[warmup] runtime program warmup failed:', e);
  } finally {
    scene.warmedPrograms = true;
    preparing.delete(scene);
    instancedProbes.forEach(probe => probe.dispose());
    if (warmScene) scene.scene.remove(warmScene);
    geo?.dispose();
    if (!background && scene.bokehPass && bokehEnabled !== undefined) scene.bokehPass.enabled = bokehEnabled;
    if (!background) scene.hideHeroCases();
  }

  async function prepareRemainingRoom() {
    if (!stagedInitialRooms.has(scene)) return;
    // Preserve all room preparation and the existing full-readiness/fixture
    // release promise, including an opening-day store with no titles to inspect.
    await compileProgramsInStages(scene.renderer, scene.scene, scene.camera,
      scene.composer?.readBuffer ?? null, signal, scene.scene, undefined, options);
    await prepareStaticTextures(scene.renderer, scene.scene, signal, options?.beforeWork);
    stagedInitialRooms.delete(scene);
  }
}

/** Keep the textured fallback visible while an arriving fixture prepares its
 * actual room-lighting variants and uploads its maps, one operation at a time.
 * The hidden model is already attached so surface finishes have been applied.
 */
export async function prepareDetailModel(scene: StoreScene, model: THREE.Group, lifetime: AbortSignal): Promise<void> {
  const signal = AbortSignal.any([scene.programWarmupController.signal, lifetime]);
  const roots = new THREE.Group();
  roots.children = [model, ...passOverrideViews(scene, model)];
  try {
    await compileProgramsInStages(scene.renderer, scene.scene, scene.camera,
      scene.composer?.readBuffer ?? null, signal, roots, undefined, backgroundOptions(scene, signal));
  } finally { roots.children = []; }
  await prepareStaticTextures(scene.renderer, model, signal, backgroundOptions(scene, signal).beforeWork);
}

/** A model shown the moment it loads (no deferred detail preparation) can
 * arrive after the depth-of-field warmup frame, and that pass then links its
 * depth variant for the model's mesh kinds (a retail BatchedMesh has its own)
 * inside the first inspection. Link them in the background once the store is
 * interactive: never in front of entry, and long before that first use.
 */
export async function preparePassPrograms(scene: StoreScene, model: THREE.Object3D, lifetime: AbortSignal): Promise<void> {
  const signal = AbortSignal.any([scene.programWarmupController.signal, lifetime]);
  await Promise.race([entered(scene).promise,
    new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }))]);
  const roots = new THREE.Group();
  roots.children = passOverrideViews(scene, model);
  if (signal.aborted || !roots.children.length) return;
  await compileProgramsInStages(scene.renderer, scene.scene, scene.camera, scene.composer?.readBuffer ?? null,
    signal, roots, undefined, { ...backgroundOptions(scene, signal), flatRoots: true });
}

/** Called once the store is drawing interactively: releases preparePassPrograms,
 * and sweeps the whole room once for mesh kinds the warmup frame did not draw
 * (culled, or added by fixtures with their own loaders). Cached kinds cost nothing. */
export function markStoreEntered(scene: StoreScene): void {
  entered(scene).resolve();
  const signal = scene.programWarmupController.signal;
  void preparePassPrograms(scene, scene.scene, signal).catch(error => {
    if (!signal.aborted) console.warn('[warmup] depth-of-field program preparation failed:', error);
  });
}

const entries = new WeakMap<StoreScene, { promise: Promise<void>; resolve: () => void }>();
function entered(scene: StoreScene) {
  let entry = entries.get(scene);
  if (!entry) {
    let resolve!: () => void;
    const promise = new Promise<void>(done => { resolve = done; });
    entry = { promise, resolve };
    entries.set(scene, entry);
  }
  return entry;
}

/** BokehPass draws the scene under its own depth material; views wearing that
 * same material share the pass's programs exactly. */
function passOverrideViews(scene: StoreScene, model: THREE.Object3D): THREE.Object3D[] {
  const pass = scene.bokehPass as unknown as { _materialDepth?: THREE.Material; materialDepth?: THREE.Material } | null;
  const depth = pass?._materialDepth ?? pass?.materialDepth;
  return depth ? overrideProgramViews(model, depth) : [];
}

/** What this prepares is drawn on a screen only: a headset has programs of its own,
 * and every link here would hold up a picture that hangs in front of the visitor's eyes. */
function backgroundOptions(scene: StoreScene, signal: AbortSignal) {
  return { batchSize: 1, beforeWork: async () => {
    do { await yieldForPrograms(signal, scene.renderer.xr.isPresenting ? 500 : 16); }
    while (scene.renderer.xr.isPresenting || (!scene.attractTour && scene.reflectionInteractionActive)
      || performance.now() - getLastUserActivity() < 500);
  } };
}
