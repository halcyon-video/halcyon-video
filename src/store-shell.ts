import { baseboardGeometry, sillGeometry, windowFrameGeometry } from './joinery-model';
import { WOOD_GRAIN_FLAG, woodToeBoard, woodWallBacking, woodWallDeck, woodWallUpright } from './wood-shelf-model';
import { storeGumballPlacement } from './store-gumball';
import { FRAME_REVEAL_DEPTH, FRAME_REVEAL_CENTER } from './frame-reveal';
import { materialTextureLoad } from './material-texture-load';
import quickDrop from './exit-return-spec.json' with { type: 'json' };
import { installTrofferModels, trofferCeilingGeometry } from './troffer-model.ts';
import { reelSetting } from './reel-profile';
import { mobileStoreActive } from './mobile-store';
import { isPublicDemo } from './demo-mode';
import { holdModelDownloads } from './model-download-gate';
import { vestibuleSide, vestibuleLayout, counterDatumShift } from './vestibule-layout.ts';
import { exitReturnLayout, returnWindowPane } from './exit-return-layout';
import { RETAIL_FIXTURE_SPECS } from './retail-fixture-specs';
import { floorPromotionPlacements, frontRefreshmentPlacements, placeFloorSaleTable } from './floor-merchandising';
import { placeStockCart } from './fixtures/stock-cart-layout';
import { buildNrBayLighting } from './nr-bay-lighting';
import { NR_BAY_WIDTH, nrColumnX } from './nr-run-layout';
import { buildClubhouseSoffit, clubhouseSoffitPolygon } from './clubhouse-soffit';
import { CLUBHOUSE } from './fixtures/clubhouse-layout';
import { NR_RUN_DEPTH } from './store-layout';
import { installCeilingGrid } from './ceiling-grid';
import { installHvacDiffusers } from './hvac-diffuser-model';
import { moduleGridPlan } from './ceiling-grid-plan';
import { installMarqueeModel } from './marquee-bulb-model';
import { installPosterFrame } from './poster-frame-model';
import { exposedCeilingEnabled, aimLuminaire, installCeilingLuminaires, type LuminaireAnchor } from './ceiling-luminaire';
import { NrWallModelBatch } from './nr-wall-model';
import { selfLit, auditStoreMaterials } from './material-lighting';
import { exposedStructureBottom, planCeilingStructure, installCeilingStructure } from './ceiling-structure';

// Store shell builder — the room and its exterior, extracted from StoreScene
// (three-scene.ts keeps one-line delegating stubs): sky dome + facade + parking
// lot + storefront logo (buildStore), storefront glazing sections
// (createWindowSection), drop ceiling with troffers/vents/sprinklers, the
// chrome ceiling cornice (buildCeilingFrame), marquee bulb chase
// (buildMarqueeBulbs/setMarqueeAnimMode/updateMarqueeBulbs), wall decor, and
// the layout-validator hookup. Every function takes the StoreScene as its
// first parameter and reads/writes scene state exactly as the original
// methods did — behaviour-preserving move, not a redesign.
import * as THREE from 'three';
import { lowerBackrestGeometry } from './shelf-profile-geometry';
import { Movie } from './jellyfin';
import { assetUrl } from './asset-url';
import { posterQueue, loadDecorPosterTexture } from './video-case';
import { bakeFloorAO, makeWallContactAO } from './lightmap-bake';
import { buildFrontTileFloor, applyFrontTileAO } from './front-tile-floor';
import { angularFrontEra } from './front-of-store-plan';
import { buildCornice } from './ceiling-cornice';
import { corniceOffset } from './cornice-plan';
import { liveMirrorsAllowed, reflectorTargetSize } from './store-mirrors';
import { SlottedFixture } from './fixtures';
import { AmbientTvs } from './ambient-tvs';
import { EntranceCheckout } from './entrance';
import { installHalloween } from './entrance/halloween';
import { afterRoomFiles } from './entry-files';
import { prefetchCounterModel } from './entrance/counter-model';
import { installHalloweenEndcapCutouts } from './halloween-endcap-cutouts';
import { HALLOWEEN_PUMPKIN_COUNTER_U, HALLOWEEN_PUMPKIN_DESK_U, halloweenPumpkinCounterPosition } from './entrance/halloween-layout';
import { buildWindowBays } from './entrance/windows';
import { windowBayLayout } from './storefront-window-layout';
import { facadeDimensions, facadeStyle } from './storefront-architecture';
import { addGlassReflectionPane } from './glass-reflection';
import { leaveOutdoorsBehindWalls } from './outdoors-behind-walls';
import { buildExteriorEnvironment } from './exterior-environment';
import { buildExteriorPanorama } from './exterior-panorama';
import { wallBankShelfPlan } from './wall-bank-profile';
import { NR_WALL_SLOPE, nrWallDepthAtHeight, NR_WALL_SHELF_DEPTH, NR_WALL_CLEARANCE, NR_LEFT_UNIT_STANDOFF, WALL_SHELF_HEIGHTS, NR_SECTION_COLS, UNIT_SECTIONS, seededRandom01, getStorefrontSpec, vestibuleHalfWidth, posterBayIndices, entranceOpeningHalfWidth, mapWallSegmentUV, CENTER_WALKWAY, STORE_CENTER_X, FRONT_GLASS_Z } from './store-layout';
import { buildFrontSoffit, frontSoffitLidPolygon, frontSoffitPolygon, frontSoffitY, pointInSoffit, soffitConnectHalf, soffitKeyCenters, soffitTrofferCenters, tileOverlapsSoffit } from './ceiling-soffit';
import { createFixture } from './fixture-registry';
import { CandyDisplay } from './fixtures/period-fixtures';
import { TipJar } from './fixtures/tip-jar';
import { departmentArchPlacements, DEFAULT_FIXTURE_PLACEMENTS, gameSectionPlacements, counterAnchoredPlacements, promoStandPlacements, admitFixturePlacements, curtainedAlcovePlacements, momAndPopPlantPlacements } from './store-fixtures-config';
import { activeStoreFormat } from './store-format';
import { resolveOverviewVantage } from './scene-shared';
import { formatCarpetTextures, formatCarpetHex, formatWallTextures, formatWallIsPrefinished, formatShelfWood } from './format-surfaces';
import { onBrandChange } from './brand-live';
import { validateLayout, Footprint, FLOOR_DISPLAY_CLEARANCE } from './layout-validator';
import { clearPromoStandsOfShelving } from './promo-stand-clearance';
import { FLOOR_FIXTURE_MAX_Z as PROMO_FLOOR_FIXTURE_MAX_Z } from './store-layout';
import { buildAisleShelving } from './shelving';
import { ShelfModelBatch } from './shelf-model';
import { buildCounterProps93 } from './fixtures/counter-props-93';
import { buildStorefrontDressing93 } from './fixtures/storefront-dressing-93';
import { buildStorefrontCampaignPoster, campaignBannerSpan } from './fixtures/storefront-campaign-poster';
import { buildSecurityCamera93 } from './fixtures/security-camera-93';
import { isEndcapKind } from './fixtures/endcap-shelf';
import { collectionEndcapPlacements } from './fixtures/collection-endcap';
import { aisleEndBasePlacements } from './fixtures/aisle-end-base';
import { buildMembershipOvalHanger } from './fixtures/membership-oval-hanger';
import { buildRentingBetterHangers } from './fixtures/renting-better-hanger';
import { buildJoinTodayRewardsRisers } from './fixtures/join-today-rewards-riser';
import { buildSummerSequelsShelfStrips } from './fixtures/summer-sequels-shelf-strip';
import { buildGameRentals2For10Signs } from './fixtures/game-rentals-2for10-signs';
import { buildPreownedPreorderGamesSigns } from './fixtures/preowned-preorder-games-signs';
import { buildNewReleaseToppers, type NrTopperRun } from './fixtures/new-release-toppers';
import { installStoreCustomers } from './store-customer-flow';
import { StoreClerk, ClerkDest } from './clerk';
import { ClerkNavGrid, NavRect } from './clerk-nav';
import { neutralizeScanTexture, createBrandLogoBodyTexture, createBrandLogoTextTexture, createNewReleasesSignTexture, createPromoSignTexture, createCeilingTileTexture, createBrickTexture, createStuccoTexture, createStorefrontLogoYellowTexture, createShelfTextures, createShelfBayShadeTexture, createWireMeshTexture, useCheapMaterials, createGlassSurfaceNormalMap, createAcousticPanelTexture, createTrofferLensTexture, createHvacVentTexture } from './canvas-textures';
import { getActiveTheme, themeTrimDarkHex, themeKneeGoldHex, WALL_PAINT_OPTIONS } from './themes';
import { getSetting } from './settings';
import { tryLoadUserAssetTexture, loadUserAssetSurface } from './user-assets';
import { buildStorefrontFacade, WINDOW_HEAD_Y, SIDE_RIBBON_PANE_W } from './storefront-facade';
import { buildShopfrontFacade } from './storefront-facade-shop';
import { mapFacadeUV } from './facade-masonry';
import { createFacadeSlateMaterial } from './facade-slate-material';
import { setFacadeEntryLighting } from './storefront-entry-model';
import { buildWindowAwnings, setWindowAwningLighting } from './storefront-awning';
import { buildStorefrontLogo3D, fitStorefrontEmblemAnchor } from './logo-storefront';
import { create3DDoubleLayeredSign, markSignMesh, auditSignMeshes } from './sign-builders';
import { retailAudio } from './audio';
import { buildSignage, SignSlot } from './fixtures/signage';
import { buildWallStripe1990 } from './wall-stripe-1990';
import { isJellyseerrAvailable } from './jellyseerr';
import { describeSunlitRoom, type SunlitRoom } from './indoor-sun';
import type { StoreScene } from './three-scene';

// Chrome+mirror ceiling cornice intrusion (see buildCeilingFrame): standoff
// from every wall, and the horizontal depth of the band. The ceiling tile
// grid and marquee both keep clear of this envelope.
export const CORNICE_WALL_GAP = 2.0;
// 2.9 → 1.8 (feedback/044): the underside ledge read far too deep — a ~35 in
// soffit bottom — and pushed the mirror band ~5 ft off the wall. 1.8 ft is a
// believable retail cornice depth and moves the mirror in toward the wall.
export const CORNICE_BAND = 1.8;
// How far the chrome+mirror cornice body hangs below the true ceiling. The
// mirror cornice occupies the whole ring between wallTop and ceilY - CORNICE_DROP
// is the actual VISIBLE "ceiling line" as experienced from inside the store —
// anything painted on a wall above this is hidden behind the cornice from
// every normal viewing angle (wall-stripe-1990.ts positions off this).
export const CORNICE_DROP = 2.7;

export function createWindowSection(
scene: StoreScene,
  width: number,
  height: number,
  numCols: number,
  waistY: number = 3.3,
  kneeGap?: { center: number; halfWidth: number },
  frameColor: string = '#222222',
): THREE.Group {
  const group = new THREE.Group();

  const KNEE_H = 2.0; // knee-wall height (ft)

  // Glass pane — starts at the knee wall, not the floor
  const glassGeo = new THREE.PlaneGeometry(width, height - KNEE_H);
  // Physical (non-metal) glass: fresnel-driven reflectivity, so at grazing
  // angles the panes mirror the lit interior — the "lit store at dusk" look —
  // instead of the old metalness-faked uniform sheen (plan item D3).
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xddf0ff,
    transparent: true,
    // 0.12 -> 0.06: at 0.12 the panes laid a uniform gray veil over the whole
    // exterior — real float glass barely tints head-on; its presence should
    // come from the fresnel reflections, not a fog of opacity.
    opacity: 0.06,
    roughness: 0.05,
    metalness: 0.0,
    envMapIntensity: 1.2,
    // Faint "living glass" surface: a very low-amplitude clearcoat normal so
    // reflected highlights ripple subtly like real float glass, without
    // frosting or blurring the transmitted image (the glass analog of the
    // shrink-wrap wrinkle trick). Shared by all three glass materials.
    // Dropped on quality low (see setCheapMaterials): a second specular
    // lobe on DoubleSide transparent panes this large is real per-fragment
    // cost, and the ripple is invisible at that tier's resolution.
    ...(useCheapMaterials() ? {} : {
      clearcoat: 0.4,
      clearcoatRoughness: 0.05,
      clearcoatNormalMap: createGlassSurfaceNormalMap(),
      clearcoatNormalScale: new THREE.Vector2(0.1, 0.1),
    }),
    side: THREE.DoubleSide
  });
  // Keep the pane's effective reflection strength constant across day/night
  // display gains (1.2 x the day gain 1.3) — see applyExteriorEnvClamp.
  glassMat.userData.envGainTarget = 1.56;
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.position.set(0, KNEE_H + (height - KNEE_H) / 2, -FRAME_REVEAL_CENTER);
  glass.receiveShadow = true;
  group.add(glass);
  // The fresnel mirror this pane's own comment above promises ("at grazing
  // angles the panes mirror the lit interior") never actually reached the
  // screen: three multiplies the env reflection by diffuseColor.a, so the 0.06
  // opacity that keeps the glass from veiling the exterior was also cutting
  // the reflection to 6%. Restored on a separate additive pane, which leaves
  // what the glass transmits untouched (glass-reflection.ts).
  addGlassReflectionPane(glass, group);

  // Metal frame material
  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(frameColor), // sleek charcoal black by default; gray per StorefrontSpec.frameColor
    roughness: 0.5,
    metalness: 0.8
  });

  const frameThickness = 0.2;
  const frameDepth = 0.3;

  // Solid knee wall segments (skipping the door gap if any). These share the
  // room's drywall material — same paint, same mottle/orange-peel relief,
  // same contact AO — so the band under the glazing and the wall segments it
  // butts at either end read as ONE surface. It used to be flat untextured
  // amber-gold, which left a visible change of surface along the side walls
  // between the glazing and the front corner. The satin-roughness note that
  // lived here (a textureless box needs env sheen to react to light at all)
  // no longer applies: the wall material brings its own roughness map.
  const kneeMat = scene.wallSurface?.material
    ?? new THREE.MeshStandardMaterial({ color: new THREE.Color(themeKneeGoldHex()), roughness: 0.66, metalness: 0.0 });
  const kneeTrimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(themeTrimDarkHex()), roughness: 0.55, metalness: 0.05 });
  const kneeSegments: [number, number][] = [];
  if (kneeGap) {
    const a = kneeGap.center - kneeGap.halfWidth;
    const b = kneeGap.center + kneeGap.halfWidth;
    if (a - (-width / 2) > 0.05) kneeSegments.push([-width / 2, a]);
    if (width / 2 - b > 0.05) kneeSegments.push([b, width / 2]);
  } else {
    kneeSegments.push([-width / 2, width / 2]);
  }
  kneeSegments.forEach(([a, b]) => {
    const segW = b - a;
    const cxSeg = (a + b) / 2;
    const kneeGeo = new THREE.BoxGeometry(segW, KNEE_H, 0.3);
    // Sits on the floor, so vBottom 0 — the piece samples the wall texture's
    // bottom rows, exactly like the full-height wall beside it.
    if (scene.wallSurface) {
      mapWallSegmentUV(kneeGeo, segW, KNEE_H, 0, scene.wallSurface.storeWidth, scene.wallSurface.roomHeight);
    }
    // Only the room-facing plane wears interior paint; exterior reveals use the frame finish.
    const wall = new THREE.Mesh(kneeGeo, [kneeTrimMat, kneeTrimMat, kneeTrimMat, kneeTrimMat, kneeMat, kneeTrimMat]);
    wall.position.set(cxSeg, KNEE_H / 2, -.15);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    // Navy sill cap on top of the knee wall
    const cap = new THREE.Mesh(sillGeometry(segW), kneeTrimMat);
    cap.position.set(cxSeg, KNEE_H + 0.06, -.15);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);
    // Navy base kick — #134: matches baseboardMat's 0.3ft height exactly
    // (below, in the room-shell baseboards) so this window wall's trim
    // lines up with the solid walls' at every corner instead of stepping.
    const kick = new THREE.Mesh(baseboardGeometry(segW, 0.3, 0.04), kneeTrimMat);
    kick.position.set(cxSeg, 0.15, .02);
    kick.receiveShadow = true;
    group.add(kick);
  });

  // Outer border frames
  // Bottom horizontal frame — the glazing sill sits on the knee wall
  const bottomFrameGeo = windowFrameGeometry(width, frameThickness, FRAME_REVEAL_DEPTH);
  const bottomFrame = new THREE.Mesh(bottomFrameGeo, frameMat);
  bottomFrame.position.set(0, KNEE_H + frameThickness / 2, -FRAME_REVEAL_CENTER);
  bottomFrame.castShadow = true;
  bottomFrame.receiveShadow = true;
  group.add(bottomFrame);

  // Top horizontal frame
  const topFrame = new THREE.Mesh(bottomFrameGeo, frameMat);
  topFrame.position.set(0, height - frameThickness / 2, -FRAME_REVEAL_CENTER);
  topFrame.castShadow = true;
  topFrame.receiveShadow = true;
  group.add(topFrame);

  // Left/right vertical end frames — like the dividers, they stop at the
  // sill. They used to run the full height to the floor, which buried a
  // charcoal strip down the face of the knee wall at every section end
  // (feedback/041's "strange black bars extending to the floor").
  const verticalFrameGeo = windowFrameGeometry(frameThickness, height - KNEE_H, FRAME_REVEAL_DEPTH);
  const leftFrame = new THREE.Mesh(verticalFrameGeo, frameMat);
  leftFrame.position.set(-width / 2 + frameThickness / 2, KNEE_H + (height - KNEE_H) / 2, -FRAME_REVEAL_CENTER);
  leftFrame.castShadow = true;
  leftFrame.receiveShadow = true;
  group.add(leftFrame);

  const rightFrame = new THREE.Mesh(verticalFrameGeo, frameMat);
  rightFrame.position.set(width / 2 - frameThickness / 2, KNEE_H + (height - KNEE_H) / 2, -FRAME_REVEAL_CENTER);
  rightFrame.castShadow = true;
  rightFrame.receiveShadow = true;
  group.add(rightFrame);

  // Grid vertical dividers — only through the glazed span above the knee wall
  const dividerGeo = windowFrameGeometry(frameThickness, height - KNEE_H, FRAME_REVEAL_DEPTH);
  for (let c = 1; c < numCols; c++) {
    const dividerX = -width / 2 + (width / numCols) * c;
    const divider = new THREE.Mesh(dividerGeo, frameMat);
    divider.position.set(dividerX, KNEE_H + (height - KNEE_H) / 2, -FRAME_REVEAL_CENTER);
    divider.castShadow = true;
    divider.receiveShadow = true;
    group.add(divider);
  }

  // Single waist-height horizontal frame member: large top pane, short bottom
  // pane. waistY <= 0 skips it — the side-window ribbons are single tall
  // sheets on the reference building, no mid-rail.
  if (waistY > 0) {
    const waistThickness = frameThickness * 1.6; // chunkier waist rail
    const horizDividerGeo = new THREE.BoxGeometry(width, waistThickness, frameDepth + 0.05);
    const waistDivider = new THREE.Mesh(horizDividerGeo, frameMat);
    waistDivider.position.set(0, waistY, -FRAME_REVEAL_CENTER);
    waistDivider.castShadow = true;
    waistDivider.receiveShadow = true;
    group.add(waistDivider);
  }

  return group;
}

export function buildStore(scene: StoreScene) {
  const storeWidth = scene.getStoreWidth();
  // Pin the overview ("security cam") vantage inside THIS store's walls before
  // anything reads it — the authored position is sized for the corporate box
  // and would stand outside a small-format store. See resolveOverviewVantage.
  resolveOverviewVantage(storeWidth);
  // T05 storefront options (doors/windows/counter) — computed once storeWidth
  // is known (window bay widths are sized in feet) and read by both the
  // storefront window build below and the EntranceCheckout fixture (via
  // fixtureContext()).
  scene.storefrontSpec = { ...getStorefrontSpec(storeWidth), ...(angularFrontEra(getActiveTheme().id) ? { frontPlan: 'angular' as const } : {}) };
  // The entrance below holds the startup splash for its counter model; start
  // that download ahead of the decorative fixtures built in between. On phone
  // and hosted entry their model downloads wait for its bytes (and a phone's
  // for the room's light and surfaces, src/entry-files.ts), rather than
  // splitting a slow connection two dozen ways (src/model-download-gate.ts).
  const counterBytes = prefetchCounterModel(scene.storefrontSpec);
  if (isPublicDemo || mobileStoreActive()) holdModelDownloads(Promise.all([counterBytes, afterRoomFiles()]));
  const panoramaWalkDepth = activeStoreFormat().facadeStyle === 'storefront' ? 4.7
    : facadeDimensions(scene.ceilingY, vestibuleHalfWidth(scene.storefrontSpec), facadeStyle()).sidewalkDepth;
  const sky = buildExteriorPanorama(storeWidth, scene.backWallZ, scene.ceilingY, panoramaWalkDepth, scene.effectiveQuality === 'high');
  scene.scene.add(sky);
  scene.outdoor.skyMesh = sky;
  scene.camera.far = Math.max(1000, Number(sky.userData.panoramaRadius) * 2);
  scene.camera.updateProjectionMatrix();
  // Base rotation (street side at the storefront) + this visit's sun azimuth.
  scene.outdoor.applySunPlacement();
  
  // Load default skybox (which updates lights, fog, and texture asynchronously)
  scene.outdoor.updateSkybox();

  const theme = getActiveTheme();
  scene.activeTheme = theme;

  const BRICK_FEET = 4.0; // real-world size (ft) of one brick-texture tile
  const brickSrc = createBrickTexture();
  // Every material the factory produces is tracked so the optional real
  // photo-scan swap below can re-map all of them once the async load lands.
  const brickMats: THREE.MeshStandardMaterial[] = [];
  const brickMaterial = (repX: number, repY: number): THREE.MeshStandardMaterial => {
    const map = brickSrc.map.clone();
    const normalMap = brickSrc.normalMap.clone();
    const roughnessMap = brickSrc.roughnessMap.clone();
    [map, normalMap, roughnessMap].forEach((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repX, repY);
      t.needsUpdate = true;
    });
    const mat = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, roughness: 1.0, metalness: 0.0 });
    brickMats.push(mat);
    return mat;
  };
  // GH #110: a 'storefront' facade format wears its own plain painted-block/
  // stucco cladding, not the chain's brick — this knee veneer (built here,
  // independently of buildStorefrontFacade below) follows the same choice.
  const isShopFacade = activeStoreFormat().facadeStyle === 'storefront';
  const isConeCanopy = facadeStyle() === 'cone-canopy';
  const stuccoSrc = createStuccoTexture();
  const coneSlateHandle = isConeCanopy ? createFacadeSlateMaterial({ onChange: () => scene.requestRender() }) : null;
  const kneeVeneerMaterial = (repX: number, repY: number): THREE.MeshStandardMaterial => {
    if (isConeCanopy && coneSlateHandle) {
      return coneSlateHandle.material;
    }
    if (!isShopFacade) return brickMaterial(repX, repY);
    const map = stuccoSrc.map.clone();
    const normalMap = stuccoSrc.normalMap.clone();
    const roughnessMap = stuccoSrc.roughnessMap.clone();
    [map, normalMap, roughnessMap].forEach((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repX, repY);
      t.needsUpdate = true;
    });
    return new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, roughness: 1.0, metalness: 0.0 });
  };

  // The baked scene.environment is an INTERIOR capture (mid-store, troffers
  // and all). Exterior building surfaces take the outdoor rig's sky dome
  // instead (exterior-sky-light.ts): sky above, lot below, so the sun by day
  // and the lot, sign, entrance and awning lamps by night are what light them.
  // Set before the first compile so the lit programs are prepared with it.
  const lightFromSky = (root: THREE.Object3D) => {
    scene.exteriorEnvRoots.push(root);
    scene.outdoor.exteriorSky?.apply(scene.exteriorEnvRoots, scene.scene);
  };

  const KNEE_EXT_H = 2.0; // matches createWindowSection's knee-wall height
  const extVestibuleGapHalf = vestibuleHalfWidth(scene.storefrontSpec); // matches the front window's kneeGap
  const kneeVeneerThick = 0.45;
  const kneeVeneerZ = FRONT_GLASS_Z + 0.3 + kneeVeneerThick / 2; // clear of the interior knee wall/frame (z=15±0.15)

  const frontKneeSegs: [number, number][] =
    storeWidth / 2 - extVestibuleGapHalf > 0.05
      ? [[-storeWidth / 2, -extVestibuleGapHalf], [extVestibuleGapHalf, storeWidth / 2]]
      : [[-storeWidth / 2, storeWidth / 2]];
  frontKneeSegs.forEach(([a, b]) => {
    const segW = b - a;
    const veneer = new THREE.Mesh(
      new THREE.BoxGeometry(segW, KNEE_EXT_H, kneeVeneerThick),
      kneeVeneerMaterial(isShopFacade ? segW / BRICK_FEET : 1, isShopFacade ? KNEE_EXT_H / BRICK_FEET : 1));
    veneer.position.set(STORE_CENTER_X + (a + b) / 2, KNEE_EXT_H / 2, kneeVeneerZ);
    if (!isShopFacade) mapFacadeUV(veneer.geometry, veneer.position);
    veneer.castShadow = true;
    veneer.receiveShadow = true;
    lightFromSky(veneer);
    if (coneSlateHandle) veneer.addEventListener('removed', () => coneSlateHandle.dispose());
    scene.scene.add(veneer);
  });

  // Exterior masonry and its fitted entrance, selected independently of
  // the interior era, door style and store branding.
  // ACTUAL corner margin left solid by the whole-pane front glazing (>= the
  // FRONT_WINDOW_CORNER_MARGIN minimum — pane quantization widens it): the
  // exterior brick returns must fill exactly what the glass doesn't reach.
  const exteriorWindowLayout = windowBayLayout(scene.storefrontSpec.windowBays, { center: 0, halfWidth: extVestibuleGapHalf });
  const frontGlazedSpan = exteriorWindowLayout.width;
  const actualFrontCornerMargin = Math.max(0, (storeWidth - frontGlazedSpan) / 2);
  // GH #110: the format's own building, not a narrower copy of the chain's —
  // see StoreFormatSpec.facadeStyle and storefront-facade-shop.ts.
  const facade = isShopFacade
    ? buildShopfrontFacade({
        context: scene.fixtureContext(),
        storeWidth,
        backWallZ: scene.backWallZ,
        ceilingY: scene.ceilingY,
        entryHalfWidth: extVestibuleGapHalf,
        trimColor: theme.palette.secondary,
        sideRibbon: scene.sideRibbon,
        frontCornerMargin: actualFrontCornerMargin,
      })
    : buildStorefrontFacade({
        context: scene.fixtureContext(),
        storeWidth,
        backWallZ: scene.backWallZ,
        ceilingY: scene.ceilingY,
        entryHalfWidth: extVestibuleGapHalf,
        entryOpeningHalfWidth: entranceOpeningHalfWidth(scene.storefrontSpec),
        windowMasonryGaps: exteriorWindowLayout.gaps,
        brickMaterial,
        stripeColor: theme.palette.primary,
        trimColor: theme.palette.secondary,
        sideRibbon: scene.sideRibbon,
        frontCornerMargin: actualFrontCornerMargin,
      });
  lightFromSky(facade.group);
  scene.scene.add(facade.group);
  setFacadeEntryLighting(scene.scene, scene.outdoor.outsideMode);
  if (!isShopFacade && localStorage.getItem('bb_window_awnings') !== '0') {
    const awnings = buildWindowAwnings(scene.fixtureContext(), extVestibuleGapHalf);
    lightFromSky(awnings);
    scene.scene.add(awnings);
    setWindowAwningLighting(scene.scene, scene.outdoor.outsideMode);
  }

  // Optional installed masonry replaces the measured running-bond fallback.
  // The bundled scan has a different bond and module, so it is not substituted
  // for this facade. Every material brickMaterial() cloned is now in
  // brickMats; when the real map loads we re-clone it onto each, preserving that
  // material's per-mesh repeat/offset/anisotropy. A 404 leaves the procedural
  // masonry up.
  {
    const brickAssetDir = 'store-brick';
    const swapBrickSlot = (
      slot: 'map' | 'normalMap' | 'roughnessMap', file: string, srgb: boolean,
    ) => {
      tryLoadUserAssetTexture(`surfaces/${brickAssetDir}/${file}`, (tex) => {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        for (const mat of brickMats) {
          const ref = mat.map; // the existing clone carries this mesh's repeat
          if (!ref) continue;
          const clone = tex.clone();
          clone.wrapS = clone.wrapT = THREE.RepeatWrapping;
          clone.repeat.copy(ref.repeat);
          clone.offset.copy(ref.offset);
          clone.anisotropy = ref.anisotropy;
          clone.needsUpdate = true;
          mat[slot] = clone;
          mat.needsUpdate = true;
        }
        scene.requestRender();
      }, { srgb, shippedSurfaceFallback: false });
    };
    swapBrickSlot('map', 'color.png', true);
    swapBrickSlot('normalMap', 'normal.png', false);
    swapBrickSlot('roughnessMap', 'roughness.png', false);
  }

  // Exterior owns a single shared plan for the wraparound lot and its edges.
  const sidewalkDepth = isShopFacade ? 4.7 : facadeDimensions(scene.ceilingY, extVestibuleGapHalf, facadeStyle()).sidewalkDepth;

  // ─── T15: exterior environment dressing (sidewalk, lamps, cars, strip-mall
  // backdrop) — everything beyond the glass that only needs to exist for the
  // view outward. Synced to the current day/night mode immediately.
  // Also builds the GH #398 ground surround (exterior-ground-surround.ts) that
  // carries the lot's matched pavement out toward the horizon — recolored live
  // via the listener below as panos load.
  scene.exterior = buildExteriorEnvironment(scene.scene, storeWidth, sidewalkDepth, scene.effectiveQuality === 'high', () => {
    // Async exterior meshes must enter the next on-demand shadow bake too.
    scene.renderer.shadowMap.needsUpdate = true;
    scene.queueStructuralShadowRefresh();
    scene.requestRender();
  }, scene.backWallZ);
  scene.exterior.setOutsideMode(scene.outdoor.outsideMode);
  scene.exterior.setGroundColor(scene.outdoor.getGroundColor());
  scene.outdoor.setGroundColorListener((color, panorama) => scene.exterior?.setGroundColor(color, panorama));
  leaveOutdoorsBehindWalls(scene.scene, scene.camera,
    { left: STORE_CENTER_X - storeWidth / 2, right: STORE_CENTER_X + storeWidth / 2, back: scene.backWallZ, front: FRONT_GLASS_Z, ceiling: scene.ceilingY },
    () => [...scene.exteriorEnvRoots, scene.exterior?.group, scene.outdoor.skyMesh]);
  // The lot, cars and walks are not sky-lit roots: their paint and tones are
  // matched to the photograph under the room's environment (GH #398).

  // Initialize 3D wall signage textures and materials
  scene.nrTextTex = createNewReleasesSignTexture();
  scene.nrLogoBodyTex = createBrandLogoBodyTexture();
  scene.nrLogoYellowTex = createBrandLogoTextTexture();
  scene.entranceLogoYellowTex = createStorefrontLogoYellowTexture();

  // ─── Self-illuminated 3D ticket logo on the entrance tower's gable face ───
  // Anchor comes from the facade builder: centered in the gable just above
  // the spring line, exactly where the reference building wears its emblem.
  if (scene.nrLogoBodyTex && scene.entranceLogoYellowTex) {
    // LogoSpec Phase B1: a spec asking for a truly-3D sign (extruded emblem
    // or channel letters) builds through logo-storefront.ts; null means the
    // default flat layered sign below, byte-for-byte the legacy path.
    facade.logoAnchor = fitStorefrontEmblemAnchor(facade.logoAnchor);
    scene.storefrontLogo3D = buildStorefrontLogo3D(facade.logoAnchor);
    if (scene.storefrontLogo3D) {
      scene.scene.add(scene.storefrontLogo3D.group);
    } else {
      const logoW = facade.logoAnchor.width;
      const logoH = facade.logoAnchor.height;
      const bodyDepth = 0.6;
      const yellowDepth = 0.12;

      // Custom materials for the massive storefront sign
      const entranceLogoBodyMaterials: THREE.MeshStandardMaterial[] = [];
      const numBodyLayers = 20;
      for (let i = 0; i < numBodyLayers; i++) {
        const isFront = (i === numBodyLayers - 1);
        let colorFactor = 0.45;
        if (isFront) {
          colorFactor = 1.0;
        } else {
          colorFactor = 0.3 + (0.25 * i) / (numBodyLayers - 2);
        }

        entranceLogoBodyMaterials.push(selfLit(new THREE.MeshStandardMaterial({
          map: scene.nrLogoBodyTex,
          transparent: true,
          alphaTest: 0.35,
          roughness: 0.6,
          metalness: 0.05,
          color: new THREE.Color(colorFactor, colorFactor, colorFactor),
          // Subtle emissive blue so the ticket body has a dark self-glow at night
          emissive: isFront ? new THREE.Color(0x020825) : new THREE.Color(0x000000),
          emissiveIntensity: 1.0,
          side: THREE.FrontSide
        }), 'light-source'));
      }

      const entranceLogoYellowMaterials: THREE.MeshStandardMaterial[] = [];
      const numYellowLayers = 6;
      for (let i = 0; i < numYellowLayers; i++) {
        const isFront = (i === numYellowLayers - 1);
        let colorFactor = 0.5;
        if (isFront) {
          colorFactor = 1.0;
        } else {
          colorFactor = 0.4 + (0.3 * i) / (numYellowLayers - 2);
        }

        entranceLogoYellowMaterials.push(selfLit(new THREE.MeshStandardMaterial({
          map: scene.entranceLogoYellowTex,
          transparent: true,
          alphaTest: 0.35,
          roughness: 0.55,
          metalness: 0.05,
          color: new THREE.Color(colorFactor, colorFactor, colorFactor),
          // Reuse the lettering artwork so its glow preserves both brand inks.
          emissiveMap: scene.entranceLogoYellowTex,
          emissive: new THREE.Color(colorFactor, colorFactor, colorFactor),
          emissiveIntensity: 3.5, // strong glow for bloom
          side: THREE.FrontSide
        }), 'light-source'));
      }

      // Build the 3D double-layered ticket logo
      const entranceLogo = create3DDoubleLayeredSign(
        entranceLogoBodyMaterials,
        entranceLogoYellowMaterials,
        logoW,
        logoH,
        bodyDepth,
        yellowDepth
      );

      // Mount the logo on the gable face (its layered planes step outward from
      // the anchor's z, so the back plane sits just proud of the brick).
      entranceLogo.position.set(facade.logoAnchor.x, facade.logoAnchor.y, facade.logoAnchor.z);
      entranceLogo.name = 'storefrontLayeredLogo';
      scene.scene.add(entranceLogo);
    }

    // Add a PointLight directly in front of the glowing sign to illuminate the tower and building front
    const logoLightColor = new THREE.Color(theme.palette.secondary);
    const logoLight = new THREE.PointLight(logoLightColor, 15, 30); // Warm theme light
    logoLight.name = 'storefrontSignLight';
    logoLight.position.set(facade.logoAnchor.x, facade.logoAnchor.y, facade.logoAnchor.z + 3.5);
    logoLight.castShadow = scene.effectiveQuality !== 'low' && !scene.softwareGL;
    if (logoLight.castShadow) {
      logoLight.shadow.bias = -0.002;
      logoLight.shadow.mapSize.width = 1024;
      logoLight.shadow.mapSize.height = 1024;
      // On-demand only (issue #111): a PointLight's shadow is 6 cube-face passes, and
      // its 30ft radius reaches into the store, so leaving this on default autoUpdate
      // means every interior-motion rebake (case-pop settle, clerk walk, launch
      // flourish, end-cap lerp — all of which only need the SUN's map refreshed) pays
      // for this too. autoUpdate=false opts it out of those. The paired one-shot
      // needsUpdate=true bakes it once during the boot-time bake just below (~line 638)
      // so the cube depth texture still gets allocated before anything samples it — see
      // that bake's comment for why a shadow-casting light that never renders once
      // leaves the sampler bound to nothing. Stored on the rig so day/night reroll can
      // re-flag it if the exterior ever actually changes.
      logoLight.shadow.autoUpdate = false;
      logoLight.shadow.needsUpdate = true;
    }
    scene.scene.add(logoLight);
    scene.outdoor.logoLight = logoLight;
    setFacadeEntryLighting(scene.scene, scene.outdoor.outsideMode);
  }



  scene.promoSignTex = createPromoSignTexture();
  // F8-006: the promo cling must read as a LIT retail sticker, not a glowing
  // decal. No emissive (there never was one); the fix is a matte, non-metal
  // finish (high roughness, zero metalness) over the muted texture albedo, so
  // the cling takes the shelf's dim light instead of self-broadcasting. The
  // red end-panels match the toned-down sticker red (was 0xcc0000).
  scene.promoSignMat = new THREE.MeshStandardMaterial({
    map: scene.promoSignTex,
    roughness: 0.85,
    metalness: 0.0
  });
  scene.promoSignRedMat = new THREE.MeshStandardMaterial({
    color: 0x8f1e1e,
    roughness: 0.85,
    metalness: 0.0
  });

  const backWallZ = scene.backWallZ;
  const floorY = 0.0;
  const ceilingY = scene.ceilingY;
  const exposed = exposedCeilingEnabled(activeStoreFormat().id, ceilingY, typeof localStorage === 'undefined' ? null : localStorage.getItem('bb_ceiling_structure'));
  const luminaireAnchors: LuminaireAnchor[] = [];
  const luminaireKeys = new Map<LuminaireAnchor, THREE.SpotLight>();
  const roomHeight = ceilingY - floorY;
  const wallCenterY = (floorY + ceilingY) / 2;

  const sideWallLen = FRONT_GLASS_Z - backWallZ; // goes from Z = 15 to Z = backWallZ
  const sideWallZ = (FRONT_GLASS_Z + backWallZ) / 2;
  const floorCeilLen = sideWallLen;

  // 1. Realistic office suspended (drop) ceiling: acoustic tiles in a T-bar
  // grid, with recessed fluorescent troffer panels providing the light.
  // Module is oriented long-axis-across-store (X): the main sightlines run
  // down the store along Z, and a tile whose long side points away from the
  // camera foreshortens hard into a near-square under perspective — that's
  // what made the old 2x4 (long side along Z) read as squarish (issue
  // #129). Also sized a notch bigger than a real 2x4 so it reads clearly
  // at store scale instead of disappearing into the grid.
  const TILE_X = 5.0;  // tile module width, across the store (ft) — long axis
  const TILE_Z = 2.5;  // tile module depth, into the store (ft) — short axis

  // Ceiling, trim and diffusers receive the room's diffuse bounce light.
  // Their albedo/normal/roughness maps remain ordinary PBR surface inputs.
  // Plain (unlit) acoustic panel — same recessed T-bar module as a troffer,
  // but a flat matte tile instead of an emissive diffuser. Shares the
  // troffer's frame material/geometry (same metal trim), just a different
  // face. Instanced: the panel count scales with the whole ceiling area
  // (hundreds at full store scale), so unlike the sparse troffers these
  // must not be individual THREE.Mesh objects.
  const acousticPanelTex = createAcousticPanelTexture();
  const panelMat = new THREE.MeshStandardMaterial({
    // Fissured mineral-fibre texture — flat color here was a loud CG tell
    // on the second-largest surface in view.
    map: acousticPanelTex,
    color: 0xfdfdfb, roughness: 0.92, metalness: 0.0
  });

  // Pin 277: the plane is what shows as the cut tiles between the last full
  // module and the walls, so it wears the panels' own fibre with UVs in feet
  // (the grid model's TileRim grain density) instead of a printed-rail tile.
  const ceilGeo = new THREE.PlaneGeometry(storeWidth, floorCeilLen);
  const ceilUv = ceilGeo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < ceilUv.count; i++) ceilUv.setXY(i, ceilUv.getX(i) * storeWidth, ceilUv.getY(i) * floorCeilLen);
  // Mostly hidden BEHIND the instanced panels; what shows is the grid line
  // between them, so it has to sit at the panels' level. History: 0.22 flat
  // read uniform, 0.12 flat went dead — the fix for THAT was routing the glow
  // through the map (shading response returns). But 0.5 map-modulated then
  // overshot the other way: the acoustic field out-glowed the merchandise and
  // the ceiling became the brightest surface in the store (dark room "by
  // comparison"; the cornice mirror reflected the dark room and read black).
  // The plain tile field is a LIT surface, not a light — pulled to 0.24 so the
  // troffer lens panels (HDR 1.55) are unambiguously the fixtures. The map is
  // what keeps this dim value from flattening.

  const ceiling: THREE.Mesh<THREE.BufferGeometry> = new THREE.Mesh(ceilGeo, panelMat);
  ceiling.position.set(STORE_CENTER_X, ceilingY, sideWallZ);
  ceiling.rotation.x = Math.PI / 2; // Facing down
  ceiling.receiveShadow = true;
  ceiling.visible = !exposed;
  scene.scene.add(ceiling);

  // Opaque roof slab above the drop ceiling. The ceiling plane is a one-sided,
  // non-shadow-casting decoration, so without this the directional sun shone
  // straight through the "roof" and painted daylight across the whole floor —
  // interior sun patches must only come in through the storefront glass.
  // Keep the structural roof inside the masonry skin on every format.
  // A two-foot overhang protrudes through the thin parapet as a dark belt.
  // The sky bound above remains conservatively larger than the real roof.
  const roofOverhang = .25;
  const roofGeo = new THREE.BoxGeometry(storeWidth + 2 * roofOverhang, 0.5, floorCeilLen + 2 * roofOverhang);
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x35383c, roughness: 0.95 });
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.set(STORE_CENTER_X, ceilingY + 0.6, sideWallZ);
  roof.castShadow = true;
  scene.scene.add(roof);

  // Recessed troffer light panels + plain acoustic panels on a dense T-bar
  // module grid. Every module in the safe interior gets a tile — either a
  // bright emissive troffer or a plain unlit panel — arranged light, panel,
  // panel, panel, light along every row AND column (issue #128: two lit
  // troffers must never sit adjacent in a line). Their positions are
  // recorded so the lighting rig can place real area lights directly
  // beneath them.
  scene.troffers = [];
  const trofferLensTex = createTrofferLensTexture();
  const trofferMat = selfLit(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    // Prismatic-lens pattern on both channels: hot bands over the tubes and
    // a dot lattice, so the panel reads as a fixture, not a glowing quad.
    map: trofferLensTex,
    emissiveMap: trofferLensTex,
    emissive: 0xf3f6ff,
    // True HDR emitter (linear value well above 1.0). These panels are the
    // room's actual light source in the baked environment: at night the whole
    // interior is lit by what the env bake captures from them, so they must be
    // far brighter than any lit surface — like real fluorescent diffusers. AgX
    // rolls the panels themselves off to clean white instead of clipping, and
    // the 1.1 bloom threshold gives them the faint halo real diffusers have.
    // Keep emitted bounce proportional to the brighter direct ceiling keys.
    emissiveIntensity: 1.2,
    roughness: 0.4,
    metalness: 0.0
  }), 'light-source');
  // Keep the approved room bounce while restraining the visible lens halo.
  trofferMat.userData.bakeEmissiveIntensity = 1.55 * 1.56;
  // The T-bar grid itself: the rail that borders EVERY module (plain tiles,
  // troffers and diffusers all hang their face inside one of these), so it
  // draws the whole visible lattice of the ceiling.
  //
  // Was metalness 0.7, which is why the grid read as a black lattice. A metal
  // has NO diffuse term — it is lit purely by environment specular — so a
  // downward-facing metal rail reflects the env's dark-carpet lower
  // hemisphere and renders black no matter what base colour it carries. The
  // authored 0xf0f0f0 white never had a chance. Real suspended-ceiling grid is
  // PAINTED steel: a dielectric with a satin finish, not bare metal. Describing
  // it that way (metalness ~0) is what lets the colour show at all, and the
  // bounce stand-in below is what supplies the light to show it with.
  const trofferFrameMat = new THREE.MeshStandardMaterial({
    color: 0xf0f0f0, roughness: 0.5, metalness: 0.04
  });
  // A hair under the tiles: a real rail sits slightly proud of the tile face
  // and catches marginally less of the room than the tile it borders, so the
  // grid stays legible instead of dissolving into the field. Tracks the tile
  // rebalance (was 0.42) — kept just below the plane's 0.24 so the lattice
  // still reads without the whole grid glowing.

  // Plain panels use panelMat (declared with the ceiling plane above).
  // Eyeballed against reference drop ceilings: the point where tile reads as
  // lit mineral fibre rather than storm-grey or lightbox. 0.5 tipped into
  // lightbox (out-glowed the merchandise); 0.24 sits on the lit-fibre side and
  // lets the troffers be the only true emitters.

  const trofferPanelGeo = new THREE.BoxGeometry(TILE_X - 0.12, 0.04, TILE_Z - 0.12);
  const trofferFrameGeo = new THREE.BoxGeometry(TILE_X, 0.06, TILE_Z);
  const plainPanelGeo = new THREE.BoxGeometry(TILE_X - 0.12, 0.02, TILE_Z - 0.12);

  // Tiles must sit IN the T-bar grid, not float over it. The tile texture
  // is anchored at the plane's corner: tile boundaries run at
  // x = leftEdge + TILE_X*k and z = backWallZ + TILE_Z*m, so a legal module
  // occupies centre (leftEdge + TILE_X*(k+0.5), backWallZ + TILE_Z*(m+0.5)).
  // A tile is a lit troffer every 4th column AND every 4th row (k%4==0 &&
  // m%4==0) — one light per 16 modules — everything else is a plain panel;
  // that 4-module spacing on both axes is exactly light-panel-panel-panel
  // repeating along every line, and guarantees no two lights are ever
  // adjacent (issue #128). A second grid, offset by two modules on BOTH
  // axes (k%4==2 && m%4==2), sits in the gap between those lights,
  // doubling density without ever landing in the same row or column as a
  // first-grid light — the two grids are diagonal to each other, so
  // adjacency along a line (issue #128) still never happens.
  //
  // The grid must also stay clear of the chrome+mirror ceiling cornice
  // (buildCeilingFrame), which intrudes CORNICE_WALL_GAP + CORNICE_BAND
  // from every wall (issue #129b) — any tile whose footprint would cross
  // into that band is skipped entirely (partial tiles are not cut, just
  // dropped, since a clipped module would desync from the T-bar texture).
  const leftEdge = STORE_CENTER_X - storeWidth / 2;
  const rightWallX = STORE_CENTER_X + storeWidth / 2;
  const wantsCeilingCornice = getActiveTheme().id !== 'bb-2000' && activeStoreFormat().ceilingMirror;
  const cornerMargin = wantsCeilingCornice ? CORNICE_WALL_GAP + CORNICE_BAND : 0;
  const safeXMin = leftEdge + cornerMargin;
  const safeXMax = rightWallX - cornerMargin;
  const safeZMin = backWallZ + cornerMargin;
  const safeZMax = FRONT_GLASS_Z - cornerMargin;
  // Entrance vestibule volume (glass chamber runs full height to the ceiling,
  // see src/entrance/index.ts): skip any tile whose footprint would
  // intersect it rather than embedding ceiling tiles in the glass box.
  const vestHalfW = vestibuleHalfWidth(scene.storefrontSpec);
  const vestBackZ = vestibuleLayout(scene.storefrontSpec).backZ;
  // The cash-wrap soffit (buildFrontSoffit, below) hangs its own lit deck
  // FRONT_SOFFIT_DROP under this one over the whole checkout zone. A troffer
  // left up here would be sealed above that lid — invisible, but still an
  // HDR emitter in the environment bake, double-lighting the counter from a
  // fixture nobody can see. Those modules revert to plain acoustic panel.
  // The LID outline, not the band's: the lid runs on past the fascia over the
  // vestibule to the storefront wall, and every module under THAT is the one
  // that must not be a light.
  const soffitPoly = frontSoffitLidPolygon(
    scene.storefrontSpec, storeWidth, CORNICE_WALL_GAP, CORNICE_BAND,
  );

  const clubSoffitPoly = scene.plan.clubhouse ? clubhouseSoffitPolygon(leftEdge, backWallZ) : [];
  const numCols = Math.floor(storeWidth / TILE_X);
  const numRows = Math.floor(floorCeilLen / TILE_Z);
  const panelSpots: { x: number; z: number }[] = [];
  const gridSpots: { x: number; z: number }[] = [];
  const gridFallback: THREE.Object3D[] = [];
  let gridColors: THREE.InstancedBufferAttribute | null = null;
  const ventSpots: { x: number; z: number }[] = [];
  const sprinklerSpots: { x: number; z: number }[] = [];
  for (let k = 0; k < numCols && !exposed; k++) {
    const tx = leftEdge + TILE_X * (k + 0.5);
    if (tx - TILE_X / 2 < safeXMin || tx + TILE_X / 2 > safeXMax) continue;
    for (let m = 0; m < numRows; m++) {
      const tz = backWallZ + TILE_Z * (m + 0.5);
      if (tz - TILE_Z / 2 < safeZMin || tz + TILE_Z / 2 > safeZMax) continue;
      const inVestibule =
        tx + TILE_X / 2 > STORE_CENTER_X - vestHalfW &&
        tx - TILE_X / 2 < STORE_CENTER_X + vestHalfW &&
        tz + TILE_Z / 2 > vestBackZ;
      if (inVestibule) continue;
      // The back-right notch is solid building, including on mirror-free decks.
      if (scene.hasStep && tx + TILE_X/2 > scene.stepX - cornerMargin &&
          tz - TILE_Z/2 < backWallZ + scene.stepDepth + cornerMargin) continue;

      gridSpots.push({ x: tx, z: tz });
      const overSoffit = tileOverlapsSoffit(tx, tz, TILE_X / 2, TILE_Z / 2, soffitPoly) ||
        tileOverlapsSoffit(tx, tz, TILE_X / 2, TILE_Z / 2, clubSoffitPoly);
      const isLight = !overSoffit &&
        (((k % 4 === 0) && (m % 4 === 0)) || ((k % 4 === 2) && (m % 4 === 2)));
      if (isLight) {
        scene.troffers.push({ x: tx, z: tz });
      } else if (!overSoffit && (k % 4 === 2) && (m % 4 === 0) && (((k - 2) / 4 + m / 4) % 2 === 0)) {
        // A sparse diagonal of HVAC supply diffusers between the light
        // grids — a real drop ceiling is never 100% acoustic tile, and the
        // uniform grid was part of the CG read. Same module footprint.
        // The extra checkerboard term keeps only every OTHER candidate
        // module (diagonally staggered), halving the vent count — the full
        // k%4/m%4 grid read as far too many diffusers for one room.
        ventSpots.push({ x: tx, z: tz });
      } else {
        panelSpots.push({ x: tx, z: tz });
        // Sprinkler heads on their own module phase — (0,2), the one the
        // lights (0,0)/(2,2) and vents (2,0) don't use — so they run in
        // straight 20x10 ft rows across the WHOLE ceiling like a real piped
        // system. The old seeded scatter clumped several heads into one bay
        // and left the rest of the store bare (feedback pin 013). Constant
        // in-tile offset keeps them off dead-center without breaking the
        // row alignment.
        // (Same soffit guard as lights/vents: a head on a tile the front
        // soffit slices through would hang from the cut — feedback/045's
        // vent did exactly that.)
        if (!overSoffit && k % 4 === 0 && m % 4 === 2) {
          sprinklerSpots.push({ x: tx + TILE_X * 0.22, z: tz - TILE_Z * 0.18 });
        }
      }
    }
  }

  if (scene.troffers.length) {
    ceiling.geometry.dispose();
    ceiling.geometry = trofferCeilingGeometry(storeWidth, floorCeilLen,
      scene.troffers.map(t => ({ x: t.x - STORE_CENTER_X, z: t.z - sideWallZ })));
    installTrofferModels(scene.scene,
      scene.troffers.map(t => ({ ...t, y: ceilingY })), trofferFrameMat, trofferMat, scene.fixtureContext());
  }

  if (panelSpots.length > 0) {
    const panelFrameMesh = new THREE.InstancedMesh(trofferFrameGeo, trofferFrameMat, panelSpots.length);
    const panelFaceMesh = new THREE.InstancedMesh(plainPanelGeo, panelMat, panelSpots.length);
    panelFrameMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    panelFaceMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    panelFrameMesh.frustumCulled = false;
    panelFaceMesh.frustumCulled = false;
    panelFrameMesh.castShadow = panelFrameMesh.receiveShadow = true;
    panelFaceMesh.castShadow = panelFaceMesh.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const tileTint = new THREE.Color();
    panelSpots.forEach((spot, i) => {
      m4.makeTranslation(spot.x, ceilingY - 0.03, spot.z);
      panelFrameMesh.setMatrixAt(i, m4);
      m4.makeTranslation(spot.x, ceilingY - 0.06, spot.z);
      panelFaceMesh.setMatrixAt(i, m4);
      // Deterministic ±3% per-tile tone drift (aging is never uniform across
      // a grid). Seeded on the grid position so rebuilds don't shimmer.
      const drift = 0.97 + seededRandom01(`ceil_${spot.x.toFixed(1)}_${spot.z.toFixed(1)}`) * 0.06;
      tileTint.setScalar(drift);
      panelFaceMesh.setColorAt(i, tileTint);
    });
    panelFrameMesh.instanceMatrix.needsUpdate = true;
    panelFaceMesh.instanceMatrix.needsUpdate = true;
    if (panelFaceMesh.instanceColor) panelFaceMesh.instanceColor.needsUpdate = true;
    scene.scene.add(panelFrameMesh);
    scene.scene.add(panelFaceMesh);
    gridFallback.push(panelFrameMesh, panelFaceMesh);
    gridColors = panelFaceMesh.instanceColor;
  }

  // HVAC diffuser modules (see ventSpots above): T-bar frame + a slotted
  // metal face, hung a hair lower than the acoustic tiles like the real
  // thing. Instanced and static — costs one draw call.
  if (ventSpots.length > 0) {
    // Same story as the T-bar rail: metalness 0.35 on a downward face turned
    // a diffuser whose texture is light grey (#dfe1e3, dark louver slots) into
    // a black square. Painted steel, so ~dielectric. The bounce runs through
    // the vent map, which keeps the slots dark while the face reads lit —
    // exactly the contrast that makes it look like a diffuser.
    const ventTex = createHvacVentTexture();
    const ventMat = new THREE.MeshStandardMaterial({
      map: ventTex, roughness: 0.5, metalness: 0.06,
      // A small self-lit floor under the bounce: away from a troffer the
      // bounce field falls to tile-darkness, which erased the plate around
      // the slots — the louver rows then floated on bare tile and shimmered
      // like z-fighting (feedback/045). Modulated by the vent map so the
      // slots stay dark; far too dim to register as a lamp in the bake.
    });

    const ventFrameMesh = new THREE.InstancedMesh(trofferFrameGeo, trofferFrameMat, ventSpots.length);
    const ventFaceMesh = new THREE.InstancedMesh(trofferPanelGeo, ventMat, ventSpots.length);
    ventFrameMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    ventFaceMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    ventFrameMesh.frustumCulled = false;
    ventFaceMesh.frustumCulled = false;
    ventFrameMesh.castShadow = ventFrameMesh.receiveShadow = true;
    ventFaceMesh.castShadow = ventFaceMesh.receiveShadow = true;
    const vm4 = new THREE.Matrix4();
    ventSpots.forEach((spot, i) => {
      vm4.makeTranslation(spot.x, ceilingY - 0.03, spot.z);
      ventFrameMesh.setMatrixAt(i, vm4);
      vm4.makeTranslation(spot.x, ceilingY - 0.08, spot.z);
      ventFaceMesh.setMatrixAt(i, vm4);
    });
    ventFrameMesh.instanceMatrix.needsUpdate = true;
    ventFaceMesh.instanceMatrix.needsUpdate = true;
    scene.scene.add(ventFrameMesh);
    scene.scene.add(ventFaceMesh);
    gridFallback.push(ventFrameMesh);
    installHvacDiffusers(scene.fixtureContext(), scene.scene,
      ventSpots.map(spot => ({ x: spot.x, y: ceilingY - 0.03, z: spot.z })),
      [ventFrameMesh, ventFaceMesh]);
  }

  if (gridSpots.length) installCeilingGrid({
    parent: scene.scene, plan: moduleGridPlan(gridSpots, TILE_X, TILE_Z), y: ceilingY,
    paint: trofferFrameMat, fiber: panelMat, tiles: panelSpots,
    fallback: gridFallback, colors: gridColors,
    refresh: () => { scene.queueStructuralShadowRefresh(); scene.requestRender(); },
    prepare: scene.fixtureContext().prepareDetailModel,
  });

  // Sprinkler heads: a short chrome drop with a brass deflector disc,
  // scattered sparsely across the plain tiles. Two instanced meshes total.
  if (sprinklerSpots.length > 0) {
    const dropGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6);
    const discGeo = new THREE.CylinderGeometry(0.07, 0.055, 0.03, 8);
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8dadc, roughness: 0.35, metalness: 0.8 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xa8874a, roughness: 0.45, metalness: 0.75 });
    const dropMesh = new THREE.InstancedMesh(dropGeo, chromeMat, sprinklerSpots.length);
    const discMesh = new THREE.InstancedMesh(discGeo, brassMat, sprinklerSpots.length);
    dropMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    discMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    dropMesh.frustumCulled = false;
    discMesh.frustumCulled = false;
    const sm4 = new THREE.Matrix4();
    sprinklerSpots.forEach((spot, i) => {
      sm4.makeTranslation(spot.x, ceilingY - 0.12, spot.z);
      dropMesh.setMatrixAt(i, sm4);
      sm4.makeTranslation(spot.x, ceilingY - 0.24, spot.z);
      discMesh.setMatrixAt(i, sm4);
    });
    dropMesh.instanceMatrix.needsUpdate = true;
    discMesh.instanceMatrix.needsUpdate = true;
    scene.scene.add(dropMesh);
    scene.scene.add(discMesh);
  }

  // 1.5 Troffer key lights — the shadows the emissive panels can't cast.
  // The troffer panels above are pure emissive geometry folded into the
  // baked environment: that IBL is soft and omnidirectional, so it grounds
  // nothing, and the sun was the room's ONLY shadow caster — away from its
  // window rake (and at night, when it runs at intensity 0) no object in
  // the store cast any shadow at all, so everything read as floating. A
  // sparse grid of wide, soft, shadow-casting SpotLights aimed straight
  // down stands in for the aggregate troffer grid and pins every fixture
  // and case to the floor with a real downward shadow, day and night.
  // Spots rather than a second directional because the cone self-confines
  // the light to the interior: the exterior dressing (sign glow, lamp
  // pools, night darkness) is tuned separately and must never receive a
  // flat top light — and a shadow-skirt occluder big enough to protect it
  // would also block the sun.
  //
  // Shadow budget: these maps light STATIC fixtures. Like the logoLight
  // (issue #111), each spot runs per-light shadow.autoUpdate = false so the
  // hot-path rebakes — case-pop settles on every browse step, end-cap
  // lerps, the launch flourish — render the sun's map alone, not sun + one
  // pass per spot (a 7x depth-pass multiplier that landed as a hitch on
  // every shelf move). Structural changes re-flag them via
  // queueStructuralShadowRefresh(). Quality 'low' skips the shadows
  // entirely (the lights stay, so brightness balance holds).
  scene.trofferKeyLights = [];
  {
    const keyY = ceilingY - 0.2; // just under the tiles, below the roof slab
    const halfAngle = THREE.MathUtils.degToRad(62);
    const trofferShadows = (scene.effectiveQuality !== 'low' || mobileStoreActive()) && scene.renderer.shadowMap.enabled;
    const trofferMapSize = scene.effectiveQuality === 'high' ? 1024 : 512;
    // FRAGMENT-SAMPLER BUDGET — why every troffer can't cast a shadow.
    //
    // three.js binds ONE fragment sampler per shadow-casting light into
    // EVERY lit material's program (spotShadowMap[NUM_SPOT_LIGHT_SHADOWS],
    // directionalShadowMap[…], pointShadowMap[…]) on top of that material's
    // own maps and the scene environment. The ceiling is
    // MAX_TEXTURE_IMAGE_UNITS, and ANGLE's D3D11 backend reports 16 — the
    // WebGL2 floor — even on a 4090 (measured: WebGL2RenderingContext,
    // capabilities.isWebGL2 true, MAX_TEXTURE_IMAGE_UNITS 16, unmasked
    // renderer "ANGLE (NVIDIA … RTX 4090 … D3D11)"). It is NOT a WebGL1
    // fallback and it cannot be raised.
    //
    // Unbudgeted this grid put 12 shadow-casting spots (more at --full,
    // where the count scales with the store footprint) + the sun + the
    // storefront logo point = 14 of those 16 units, leaving ONE for
    // map/normalMap/roughnessMap/aoMap/envMap. Every MeshStandard/
    // MeshPhysical program then failed to LINK ("FRAGMENT shader texture
    // image units count exceeds MAX_TEXTURE_IMAGE_UNITS(16)",
    // VALIDATE_STATUS false) and three.js drew nothing for those materials
    // — walls, carpet, shelf panels all rendered fully TRANSPARENT at
    // quality high and medium (low escaped only because it skips these
    // shadows entirely).
    //
    // So: cap the shadow CASTERS at what the GPU can actually link, derived
    // from the real capability so a 32-unit desktop-GL driver keeps the lot.
    // The lights themselves all stay — brightness and pool coverage are
    // unchanged, the uncast ones simply don't ground their own fixtures.
    // Fewer depth passes at bake time is a straight perf win too.
    const MATERIAL_SAMPLER_RESERVE = 8; // worst lit material (retail cases with poster arrays) needs 8 samplers + envMap
    let OTHER_SHADOW_LIGHTS = 0;
    // Include the parking sources before allocating the remaining troffer samplers.
    scene.scene.traverse(o => { if (o instanceof THREE.Light && o.castShadow) OTHER_SHADOW_LIGHTS++; });
    const spotShadowBudget = Math.min(mobileStoreActive() ? 2 : Infinity, Math.max(0,
      scene.renderer.capabilities.maxTextures - MATERIAL_SAMPLER_RESERVE - OTHER_SHADOW_LIGHTS));
    // Spacing is set by where a pool actually still reads, not by the cone's
    // nominal 62°. Penumbra 0.85 feathers the outer 85% of the cone away, and
    // illuminance on the floor falls as cos³ of the off-axis angle on top of
    // that, so a pool is down to half brightness by ~45° off axis — about one
    // ceiling height out, not the 25ft the angle suggests. The old 1.4
    // multiplier spaced the keys 35ft apart on that optimistic reading and
    // left the carpet between them receiving ~2% of pool centre: dark gutters
    // covering most of the floor. 0.9 puts them ~22ft apart, so the midpoint
    // between neighbours keeps roughly half its light from each.
    // ...and then by the FORMAT, whose shelving may not let a cone spread the
    // way this derivation assumes (see StoreFormatSpec.keyLightSpacingScale).
    const spacing = keyY * Math.tan(halfAngle) * 0.9 * activeStoreFormat().keyLightSpacingScale;
    const cols = Math.max(1, Math.ceil(storeWidth / spacing));
    const rows = Math.max(1, Math.ceil(floorCeilLen / spacing));
    // Which spots get to cast, within the sampler budget above. Spread the
    // picks evenly across the generation order (column-major, so a stride
    // walk naturally staggers the rows it takes from each column) — an even
    // scatter keeps the store's grounding uniform instead of leaving one
    // half of the floor shadowless.
    const counterLights = soffitKeyCenters(frontSoffitPolygon(scene.storefrontSpec,storeWidth,CORNICE_WALL_GAP,CORNICE_BAND),CORNICE_BAND,!wantsCeilingCornice && scene.storefrontSpec.frontPlan !== 'angular');
    const shadowPicks = new Set<number>();
    if (trofferShadows) {
      // The counter always receives its two real fittings first. Spend only
      // the remaining sampler allowance on the wider room grid.
      const counterCasters = Math.min(counterLights.length, spotShadowBudget);
      for (let i = 0; i < counterCasters; i++) shadowPicks.add(cols * rows + i);
      const gridCasters = Math.min(cols * rows, spotShadowBudget - counterCasters);
      for (let i = 0; i < gridCasters; i++) {
        shadowPicks.add(gridCasters === 1 ? Math.floor(cols * rows / 2)
          : Math.round(i * (cols * rows - 1) / (gridCasters - 1)));
      }
    }
    for (let c = 0; c <= cols; c++) {
      const counterKey = c === cols;
      for (let r = 0; r < (counterKey ? counterLights.length : rows); r++) {
        // The corner's first key belongs to the actual lower diffuser.
        // The room grid can otherwise fall outside the enclosed nook, leaving
        // its fascia to block every direct light reaching the interior.
        const clubhouseKey = !counterKey && !!scene.plan.clubhouse && c === 0 && r === 0;
        const kx = counterKey ? counterLights[r].x : clubhouseKey ? leftEdge + 5 : leftEdge + storeWidth * ((c + 0.5) / cols);
        const kz = counterKey ? counterLights[r].z : clubhouseKey ? backWallZ + 5 : backWallZ + floorCeilLen * ((r + 0.5) / rows);
        // A key that lands over the checkout zone belongs to the soffit's
        // troffers, not the deck's: left at deck height its cone would start
        // ABOVE the lid and be clipped by the fascia, leaving the counter —
        // the one spot in the store with a customer standing at it — the
        // only unlit floor. Drop it to the lower lid.
        // Include the shade footprint so an edge bay cannot clip the soffit.
        const overKeySoffit = exposed
          ? tileOverlapsSoffit(kx, kz, .8, .8, soffitPoly)
          : pointInSoffit(kx, kz, soffitPoly);
        if (overKeySoffit && !counterKey) continue;
        const ky = pointInSoffit(kx,kz,clubSoffitPoly) ? CLUBHOUSE.height-.2 :
          overKeySoffit ? frontSoffitY(ceilingY) - 0.2 : keyY;
        // Physical units (candela, decay 2), and NO distance cutoff. The
        // cutoff is the trap here: three.js multiplies the inverse-square
        // term by pow2(saturate(1 - pow4(d / cutoff))), which is not a
        // far-clip but a window that bites across the whole range. With the
        // old cutoff of ky+4 (~17.3ft) the floor straight below (d=13.3) kept
        // only 42% of its light, and the cone's own rim — d = ky/cos(62°) ≈
        // 28ft, well past the cutoff — got exactly ZERO. Each pool died at a
        // ~11ft radius instead of the 25ft the cone angle promises, so the
        // carpet between fixtures never received any direct light at all and
        // three rounds of intensity bumps (110 -> 145 -> 180) only brightened
        // the small disc that did land. Unbounded range + pure inverse-square
        // lets the cones reach the floor and overlap into even coverage; the
        // shadow camera's far plane still clips the depth pass at the floor.
        const key = new THREE.SpotLight(
          0xf3f6ff, (scene.outdoor.outsideMode === 'night' ? 120 : 105) * 1.56 * activeStoreFormat().keyLightIntensityScale, 0, halfAngle, 0.85, 2);
        key.name = counterKey ? 'Counter ceiling illumination' : 'Store ceiling illumination';
        const fittingGain = counterKey ? (wantsCeilingCornice ? .7 : 1.2) : 1;
        key.userData.intensityScale = activeStoreFormat().keyLightIntensityScale * fittingGain;
        key.intensity *= fittingGain;
        if (counterKey) { key.angle = Math.PI * .4; key.penumbra = 1; }
        key.position.set(kx, ky, kz);
        // A hair off vertical: a perfectly straight-down lookAt runs
        // parallel to the shadow camera's up vector. Same offset on every
        // spot so all the pools lean the same way.
        key.target.position.set(kx + 0.7, floorY, kz - 0.5);
        if (exposed && !overKeySoffit &&
            !(scene.hasStep && kx > scene.stepX - 1 && kz < backWallZ + scene.stepDepth + 1)) {
          const anchor: LuminaireAnchor = {x: kx, y: exposedStructureBottom(ceilingY), z: kz, variant: c === 0 ? 'directional' : 'dome'};
          // Keep the suspension assemblies clear of the two hanging CRT rigs
          // and the genre-sign wires (panels themselves are below the shades).
          const tvZ = FRONT_GLASS_Z - floorCeilLen * .30;
          const tvXs = [(leftEdge + 7.5 + STORE_CENTER_X - CENTER_WALKWAY/2)/2,
            (STORE_CENTER_X + CENTER_WALKWAY/2 + rightWallX - 7.5)/2];
          if (getActiveTheme().id !== 'bb-2000' && tvXs.some(x => Math.abs(kx-x)<2.5 && Math.abs(kz-tvZ)<2.5)) continue;
          const lines = [...new Set(scene.plan.shelvingUnits.map(u=>u.lineId))];
          if (lines.some(id => {
            const units=scene.plan.shelvingUnits.filter(u=>u.lineId===id);
            const x=units.reduce((n,u)=>n+u.xCenter,0)/units.length;
            const z=units.reduce((n,u)=>n+scene.plan.aisleZCenter(u),0)/units.length;
            // 4.2 ft sign half-width + .75 ft shade radius, rounded up.
            return Math.hypot(kx-x,kz-z)<3;
          })) continue;
          luminaireAnchors.push(anchor); luminaireKeys.set(anchor, key); aimLuminaire(key, anchor);
          scene.troffers.push({x:kx,z:kz});
        }
        key.castShadow = shadowPicks.has(counterKey ? cols * rows + r : c * rows + r);
        key.shadow.mapSize.width = trofferMapSize;
        key.shadow.mapSize.height = trofferMapSize;
        key.shadow.bias = -0.0004;
        key.shadow.normalBias = 0.05; // wide cone grazes shelf tops — curb acne
        key.shadow.radius = 4.0; // soft diffuser-sized penumbra
        key.shadow.camera.near = 0.5;
        key.shadow.camera.far = ky + 4.0;
        // On-demand only — see the shadow-budget comment above. The one-shot
        // needsUpdate rides the boot-time bake so the depth texture is
        // allocated before anything samples it.
        key.shadow.autoUpdate = false;
        key.shadow.needsUpdate = true;
        scene.scene.add(key);
        scene.scene.add(key.target);
        scene.trofferKeyLights.push(key);
      }
    }
  }


  // 1.6 The cash-wrap soffit — the dropped lit ceiling over the checkout
  // zone, with the mirrored cornice band wrapped around its edge so the ring
  // crosses the front of the store instead of dying at the vestibule.
  // See src/ceiling-soffit.ts for the geometry contract with buildCeilingFrame.
  {
    // ShapeGeometry hands back UVs in the shape's own units (FEET here), not
    // 0..1 like the main ceiling's PlaneGeometry — so the tile map needs a
    // per-foot repeat instead of the plane-wide one ceilTex carries.
    const soffitTex = createCeilingTileTexture();
    soffitTex.wrapS = soffitTex.wrapT = THREE.RepeatWrapping;
    soffitTex.repeat.set(1 / TILE_X, 1 / TILE_Z);
    // ...which pins the printed grid to the WORLD origin, not to the main
    // deck's grid or to anything on the lid. Offset it so a tile CENTRE
    // (the half-integer, since the texture draws its T-bar at the border)
    // lands on the troffers — otherwise each fixture straddles a grid line
    // and reads as sitting on top of the tiles instead of replacing one.
    const soffitLights = soffitTrofferCenters();
    const frac = (v: number) => v - Math.floor(v);
    soffitTex.offset.set(
      frac(0.5 - soffitLights[0].x / TILE_X),
      frac(0.5 - soffitLights[0].z / TILE_Z),
    );
    const soffitMat = new THREE.MeshStandardMaterial({
      color: 0xf4f4f0, map: soffitTex, roughness: 0.92, metalness: 0.0,
      bumpMap: soffitTex, bumpScale: 0.01,
    });


    // Same derivation as the ceiling-frame mirror below (see the long note on
    // F8 pin 028 there): track the drawing buffer's size AND shape, cap by
    // quality tier. What was here instead was a square res with a HEADLESS pin
    // at 64 — so every `shot.mjs` frame showed a smeared 64px band no matter
    // what --quality asked for, and no screenshot could gate the look. The
    // harness's own fast default is quality LOW, which still lands on the cheap
    // tier, so this costs nothing on ordinary shots.
    const soffitReflectorSize = reflectorTargetSize(scene.renderer);

    const soffit = buildFrontSoffit({
      scene: scene.scene,
      ceilingY,
      storefrontSpec: scene.storefrontSpec,
      storeWidth,
      corniceWallGap: CORNICE_WALL_GAP,
      corniceBand: CORNICE_BAND,
      corniceDrop: 2.7,
      tileMaterial: soffitMat,
      trofferPanelMaterial: trofferMat,
      trofferFrameMaterial: trofferFrameMat,
      trofferContext: scene.fixtureContext(),
      tileX: TILE_X,
      tileZ: TILE_Z,
      softwareGL: !liveMirrorsAllowed(scene),
      reflectorSize: soffitReflectorSize,
      // bb-2000: all-white soffit body + inset circular can lights, no mirror
      // ring (the perimeter cornice is dropped for that store — user).
      plainWhite: !wantsCeilingCornice,
      refresh: () => { scene.queueStructuralShadowRefresh(); scene.requestRender(); },
    });
    // Keep the register of panel centres complete. Nothing reads it today —
    // the emitters reach the bake as scene geometry, not through this list —
    // but it is the store's inventory of ceiling lights, and a future reader
    // wanting "every troffer" would silently miss the checkout zone entirely.
    scene.troffers.push(...soffit.troffers);
    // 2000/2010 (#388): the bounded tile zone follows the bulkhead overhead.
    const frontTiles = scene.storefrontSpec.frontPlan === 'angular' ? buildFrontTileFloor(soffit.polygon, FRONT_GLASS_Z,
      { minX: leftEdge, maxX: leftEdge + storeWidth, minZ: backWallZ, maxZ: FRONT_GLASS_Z }, scene.effectiveQuality === 'low') : null;
    if (frontTiles) scene.scene.add(frontTiles);
  }

  if (scene.plan.clubhouse) {
    const clubSoffit=buildClubhouseSoffit(leftEdge,backWallZ,ceilingY,trofferMat,trofferFrameMat);
    scene.scene.add(clubSoffit);
  }

  // 2. The floor covering the active FORMAT is laid with: photoreal loop pile
  //    in the theme's own color on the corporate box, deep brown shag in a
  //    mom-and-pop (albedo mottle + pile normal + wear roughness either way).
  //    See format-surfaces.ts — the format decides what the floor IS, the theme
  //    only ever decided what colour it was dyed.
  const { map: carpetTex, normalMap: carpetNormTex, roughnessMap: carpetRoughTex } = formatCarpetTextures();

  const carpetFeetPerTile = 6.0;
  [carpetTex, carpetNormTex, carpetRoughTex].forEach(t =>
    t.repeat.set(storeWidth / carpetFeetPerTile, floorCeilLen / carpetFeetPerTile));

  const floorGeo = new THREE.PlaneGeometry(storeWidth, floorCeilLen);
  const floorMat = new THREE.MeshStandardMaterial({
    map: carpetTex,
    normalMap: carpetNormTex,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: carpetRoughTex,
    roughness: 0.95, // scales the wear map: burnished lanes shimmer a touch sooner
    metalness: 0.0
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.name = 'store-floor';
  floor.position.set(STORE_CENTER_X, floorY, sideWallZ);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.scene.add(floor);
  // Baked floor AO (docs/lightmap-pipeline.md Phase 1) attaches to this
  // material later in buildStore, once the fixture/counter footprints are
  // assembled — see the bakeFloorAO call by the clerk-nav block.
  scene.floorMat = floorMat;
  if (scene.effectiveQuality === 'low') {
    floorMat.customProgramCacheKey = () => 'floor-baked-contact-v1';
    floorMat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `
        #include <aomap_fragment>
        #ifdef USE_AOMAP
          reflectedLight.directDiffuse *= ambientOcclusion;
        #endif
      `);
    };
  }


  // Real photo-scanned carpet (ambientCG Carpet012, CC0): a full-res set in
  // the git-ignored user-assets tree wins, else the 1K default shipped at
  // public/textures/surfaces/ (the tryLoadUserAssetTexture fallback chain).
  // Only a build missing both keeps the procedural maps above.
  // ...but only where the format's floor IS commercial carpet. The scan is a
  // photo of one particular loop pile; dropping it over shag would replace the
  // pile the format just built with a picture of the chain's floor.
  if (activeStoreFormat().carpet === 'loop-pile') {
    const maxAniso = scene.renderer.capabilities.getMaxAnisotropy();
    const configureCarpetMap = (tex: THREE.Texture) => {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(storeWidth / carpetFeetPerTile, floorCeilLen / carpetFeetPerTile);
      tex.anisotropy = maxAniso;
    };
    tryLoadUserAssetTexture('surfaces/store-carpet/color.png', materialTextureLoad([floorMat], (tex) => {
      configureCarpetMap(tex);
      // The scan is a PHOTO of one particular carpet, so using it raw pins the
      // floor to that carpet's color and the theme's palette.carpet silently
      // stops mattering. Neutralize it to luminance and let the palette be the
      // dye — the same "scan is the texture, theme is the paint" split the
      // wall surface uses.
      const neutral = neutralizeScanTexture(tex);
      // (allowKtx2: false below — neutralizeScanTexture reads pixels back via
      // canvas drawImage/getImageData, which only works on a CPU-decodable
      // image. A KTX2Loader texture is a GPU-native CompressedTexture with no
      // such image; see the allowKtx2 note in tryLoadUserAssetTexture.)
      if (neutral) {
        configureCarpetMap(neutral);
        floorMat.color.set(formatCarpetHex());
        floorMat.map = neutral;
        tex.dispose();
        // A brand-dyed floor (Carpet Colour → Brand Primary/Secondary) follows
        // the Store Brand panel live, like the toppers and end panels.
        onBrandChange(() => {
          floorMat.color.set(formatCarpetHex());
          scene.requestRender?.();
        });
      } else {
        floorMat.map = tex;
      }
      floorMat.needsUpdate = true;
      scene.requestRender?.();
    }), { allowKtx2: false });
    tryLoadUserAssetTexture('surfaces/store-carpet/normal.png', materialTextureLoad([floorMat], (tex) => {
      configureCarpetMap(tex);
      floorMat.normalMap = tex;
      floorMat.needsUpdate = true;
      scene.requestRender?.();
    }), { srgb: false });
    tryLoadUserAssetTexture('surfaces/store-carpet/roughness.png', materialTextureLoad([floorMat], (tex) => {
      configureCarpetMap(tex);
      floorMat.roughnessMap = tex;
      floorMat.needsUpdate = true;
      scene.requestRender?.();
    }), { srgb: false });
  }

  // 2.5 Store walls, per FORMAT: amber-gold drywall with painted orange-peel
  //     relief on the corporate box; tongue-and-groove wood panelling in a
  //     mom-and-pop (format-surfaces.ts).
  const wallPrefinished = formatWallIsPrefinished();
  const { map: wallTex, normalMap: wallNormTex, roughnessMap: wallRoughTex } = formatWallTextures();

  const wallFeetPerTile = 9.0;
  [wallTex, wallNormTex, wallRoughTex].forEach(t =>
    t.repeat.set(storeWidth / wallFeetPerTile, roomHeight / wallFeetPerTile));

  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    normalMap: wallNormTex,
    // Panelling is RELIEF, not paint texture: the V-grooves between boards and
    // the shallow dome of each board are the whole point, so they are driven
    // several times harder than drywall's orange peel. Roughness likewise comes
    // straight off the map (varnished timber, ~0.66 with duller grooves) rather
    // than being scaled down toward matte plaster.
    normalScale: wallPrefinished ? new THREE.Vector2(0.9, 0.9) : new THREE.Vector2(0.25, 0.25),
    roughnessMap: wallRoughTex, // sheen drift — see createWallTextures
    roughness: wallPrefinished ? 1.0 : 0.92, // scales the map so raked paint shows its satin
    metalness: 0.0,
    // Baked wall-contact shading (docs/lightmap-pipeline.md Phase 1):
    // occlusion pools at the floor line and, faintly, under the ceiling
    // grid. Every wall segment keeps uv.v = worldY/roomHeight (see
    // scaleWallUV), so this one 1x256 gradient lands at the true
    // junction heights on all of them, via the default UV channel.
    aoMap: makeWallContactAO(roomHeight),
    aoMapIntensity: 0.8,
  });

  // Optional real photo-scanned warm painted plaster (ambientCG Plaster002,
  // CC0), multiplied by the "Wall Paint" setting (bb_wall_color) — 'auto'
  // (default) follows the era's own palette.wall (parchment for the Halcyon
  // eras, sage for bb-2000), or the user can
  // pin a fixed swatch (amber/white/blue/lime) regardless of theme. A 404
  // leaves the procedural amber map (tinted to palette.wall) untouched, and
  // the 0..1 aoMap is never replaced.
  // Skipped entirely on a PREFINISHED wall (wood panelling): the scan is
  // painted plaster and the "Wall Paint" tint multiplies over it, so applying
  // either to timber would swap the boards for a wall and then dye the grain.
  // See formatWallIsPrefinished().
  if (!wallPrefinished) {
    const wallColorChoice = getSetting<string>('bb_wall_color');
    const wallTintHex = WALL_PAINT_OPTIONS[wallColorChoice]?.hex ?? theme.palette.wall;
    const loadWallMap = materialTextureLoad([wallMat], (tex, slot: 'map' | 'normalMap' | 'roughnessMap') => {
      if (slot === 'map') wallMat.color.set(wallTintHex);
      if (slot === 'normalMap') wallMat.normalScale.set(0.35, 0.35);
      wallMat[slot] = tex;
      wallMat.needsUpdate = true;
      scene.requestRender();
    });
    loadUserAssetSurface('surfaces/store-wall', (slot, tex) => {
      loadWallMap(tex, slot);
    }, { repeat: [storeWidth / wallFeetPerTile, roomHeight / wallFeetPerTile], anisotropy: 8 });
  }

  // Back wall (full-width outer shell at backWallZ)
  const backWallGeo = new THREE.PlaneGeometry(storeWidth, roomHeight);
  const backWall = new THREE.Mesh(backWallGeo, wallMat);
  backWall.position.set(STORE_CENTER_X, wallCenterY, backWallZ);
  backWall.castShadow = backWall.receiveShadow = true;
  scene.scene.add(backWall);

  // Named mount surface for this wall (unrotated PlaneGeometry, so its
  // outward normal is world +Z — matches backWall's lack of a rotation.y
  // above). Bottom-left corner at floor level, spanning the full width.
  scene.surfaces.register({
    id: 'wall-back',
    origin: { x: STORE_CENTER_X - storeWidth / 2, y: floorY, z: backWallZ },
    uDir: { x: 1, y: 0, z: 0 },
    vDir: { x: 0, y: 1, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
    width: storeWidth,
    height: roomHeight,
  });

  // Stepped back-right corner: the right section of the back wall is pulled
  // forward toward the viewer, creating two new right-angle corners.
  const rightEdgeX = STORE_CENTER_X + storeWidth / 2;
  const stepWallZ = backWallZ + scene.stepDepth;
  const rightSectionWidth = rightEdgeX - scene.stepX;

  // The shared wallMat texture repeat is sized for a storeWidth × roomHeight
  // plane; any other segment reusing it must rescale BOTH UV axes or its
  // texels get squeezed/stretched (a narrow step face crams the full-width
  // repeats into a few feet; a short band above a window squashes the full
  // wall height into it). vBottom (ft above the floor) keeps a partial-height
  // band sampling the same texture rows as the full-height wall beside it,
  // so the orange-peel pattern lines up across the glazing head.
  const scaleWallUV = (geo: THREE.PlaneGeometry, width: number, height = roomHeight, vBottom = 0) =>
    mapWallSegmentUV(geo, width, height, vBottom, storeWidth, roomHeight);

  // The knee walls under the glazing share the wall material through this
  // same mapping, so they carry the wall's mottle/orange-peel/contact-AO
  // instead of being flat paint that reads as a different surface where it
  // butts the wall segments beside it.
  wallMat.shadowSide = THREE.DoubleSide;
  scene.wallSurface = { material: wallMat, storeWidth, roomHeight };

  // Step faces only exist when there's a notch — with bb_corner === 'none' the
  // full-width backWall above already reads as the flat back-right wall, so
  // skip these (building them at stepDepth 0 would collapse to zero-area planes).
  if (scene.hasStep) {
    // Forward-facing wall of the stepped right section (faces +Z, into the store)
    const stepFrontGeo = new THREE.PlaneGeometry(rightSectionWidth, roomHeight);
    scaleWallUV(stepFrontGeo, rightSectionWidth);
    const stepFront = new THREE.Mesh(stepFrontGeo, wallMat);
    stepFront.position.set((scene.stepX + rightEdgeX) / 2, wallCenterY, stepWallZ);
    stepFront.castShadow = stepFront.receiveShadow = true;
    scene.scene.add(stepFront);

    // Connector wall closing the inner corner (runs in Z at stepX, faces -X)
    const stepSideGeo = new THREE.PlaneGeometry(scene.stepDepth, roomHeight);
    scaleWallUV(stepSideGeo, scene.stepDepth);
    const stepSide = new THREE.Mesh(stepSideGeo, wallMat);
    stepSide.position.set(scene.stepX, wallCenterY, backWallZ + scene.stepDepth / 2);
    stepSide.rotation.y = -Math.PI / 2; // normal points -X toward the interior
    stepSide.castShadow = stepSide.receiveShadow = true;
    scene.scene.add(stepSide);
  }

  // Side walls: BOTH sides carry the reference
  // building's banded window ribbon toward the front — brick knee below,
  // glazing up to WINDOW_HEAD_Y, solid gold wall above it, behind it
  // (where the right wall's back-aligned New Releases unit lives), and in
  // the front-corner margin. With no ribbon (very shallow store) a side
  // stays fully solid, like the right wall always was.
  const sideFrameColor = getActiveTheme().frameColorOverride ?? scene.storefrontSpec.frameColor;
  const buildSideWall = (side: 'left' | 'right'): { win: THREE.Group; len: number; cols: number } | null => {
    const wallX = side === 'left' ? STORE_CENTER_X - storeWidth / 2 : STORE_CENTER_X + storeWidth / 2;
    const inwardYaw = side === 'left' ? Math.PI / 2 : -Math.PI / 2;
    const ribbon = scene.sideRibbon;
    const addSolid = (z0: number, z1: number, yBottom: number, yTop: number) => {
      if (z1 - z0 < 0.05 || yTop - yBottom < 0.05) return;
      const geo = new THREE.PlaneGeometry(z1 - z0, yTop - yBottom);
      scaleWallUV(geo, z1 - z0, yTop - yBottom, yBottom - floorY);
      const seg = new THREE.Mesh(geo, wallMat);
      seg.position.set(wallX, (yBottom + yTop) / 2, (z0 + z1) / 2);
      seg.rotation.y = inwardYaw;
      seg.castShadow = seg.receiveShadow = true;
      scene.scene.add(seg);
    };
    if (!ribbon) {
      addSolid(backWallZ, FRONT_GLASS_Z, floorY, ceilingY);
      return null;
    }
    addSolid(backWallZ, ribbon.backZ, floorY, ceilingY);                    // rear span
    addSolid(ribbon.frontZ, FRONT_GLASS_Z, floorY, ceilingY);                        // front-corner margin
    addSolid(ribbon.backZ, ribbon.frontZ, WINDOW_HEAD_Y, ceilingY);    // band above the glazing
    const len = ribbon.frontZ - ribbon.backZ;
    // The ribbon span is already quantized to whole 4-ft panes (see the
    // sideRibbon computation in the constructor), so the column count is
    // exact — every pane is precisely SIDE_RIBBON_PANE_W wide, matching the
    // front storefront's pane rhythm (six panes on the baseline store).
    const cols = Math.max(1, Math.round(len / SIDE_RIBBON_PANE_W));
    // waistY 0 skips the waist rail: the reference ribbon is single tall
    // sheets on the knee wall, no mid-rail.
    const win = scene.createWindowSection(len, WINDOW_HEAD_Y, cols, 0, undefined, sideFrameColor);
    win.position.set(wallX, floorY, (ribbon.frontZ + ribbon.backZ) / 2);
    win.rotation.y = inwardYaw;
    scene.scene.add(win);
    return { win, len, cols };
  };
  const rightRibbon = buildSideWall('right');
  const leftRibbon = buildSideWall('left');

  // 2.7 Add storefront windows over a low knee wall (front wall + side ribbons)
  // Front window facade (at Z = 15.0): built from StorefrontSpec.windowBays
  // (T05) — frame color, per-bay width, and optional center mullions all
  // come from the spec instead of a hardcoded 10-column grid. The knee wall
  // gaps out around the entrance vestibule so the doors still reach the floor.
  // Glazing stops at WINDOW_HEAD_Y: the reference
  // building runs solid brick from the window heads to the parapet, so the
  // span above is interior gold wall (below) + exterior brick (facade).
  const frontVestibuleHalfWidth = vestibuleHalfWidth(scene.storefrontSpec); // matches buildEntrance's boxW
  const returnWindowCounter = exitReturnLayout(storeWidth, {
    xL: STORE_CENTER_X-vestibuleHalfWidth(scene.storefrontSpec)+.2,frontZ:FRONT_GLASS_Z,
    sideDoorZ:vestibuleSide(scene.storefrontSpec,-1).doorZ,doorW:scene.storefrontSpec.doorWidth,
    hasChamber:scene.storefrontSpec.entryStyle==='vestibule',
  });
  const returnWindowX = returnWindowCounter ? returnWindowCounter.cx + quickDrop.receiverX*returnWindowCounter.w/15.5 : Infinity;
  const returnPane = returnWindowCounter ? returnWindowPane(scene.storefrontSpec, returnWindowCounter) : null;
  const { group: frontWindow, panes: frontPanes, width: frontGlazedWidth } = buildWindowBays(
    scene.storefrontSpec, WINDOW_HEAD_Y, { center: 0, halfWidth: frontVestibuleHalfWidth },
    scene.wallSurface ?? undefined,
    returnPane ? {x: STORE_CENTER_X-(returnPane.lo+returnPane.hi)/2, width: returnPane.hi-returnPane.lo, bottom: 2.1, top: quickDrop.hoodBackHeight} : undefined,
  );
  frontWindow.position.set(STORE_CENTER_X, floorY, FRONT_GLASS_Z);
  frontWindow.rotation.y = Math.PI; // Facing inwards
  scene.scene.add(frontWindow);

  // Interior wall band above the front glazing, flanking the vestibule
  // span (the vestibule's own transom glazing runs to the ceiling there;
  // a full-width plane would z-fight with it).
  [[-storeWidth / 2, -frontVestibuleHalfWidth], [frontVestibuleHalfWidth, storeWidth / 2]]
    .forEach(([a, b]) => {
      if (b - a < 0.05) return;
      const geo = new THREE.PlaneGeometry(b - a, ceilingY - WINDOW_HEAD_Y);
      scaleWallUV(geo, b - a, ceilingY - WINDOW_HEAD_Y, WINDOW_HEAD_Y - floorY);
      const band = new THREE.Mesh(geo, wallMat);
      band.position.set(STORE_CENTER_X + (a + b) / 2, (WINDOW_HEAD_Y + ceilingY) / 2, FRONT_GLASS_Z);
      band.rotation.y = Math.PI; // Facing inwards
      band.castShadow = band.receiveShadow = true;
      scene.scene.add(band);
    });

  // Solid corner margins flanking the front window row: the whole-pane bays
  // stop at least FRONT_WINDOW_CORNER_MARGIN ft short of each corner
  // (store-layout.ts; pane quantization can leave more), so fill
  // floor-to-glazing-head with gold wall (the full-width band above
  // covers the rest; the exterior side is brick, from buildStorefrontFacade).
  const frontGlazedHalf = frontGlazedWidth / 2;
  // Satin, matching kneeTrimMat — see the "surfaces don't react" note there.
  const marginKickMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(themeTrimDarkHex()), roughness: 0.55, metalness: 0.05 });
  [[-storeWidth / 2, -frontGlazedHalf], [frontGlazedHalf, storeWidth / 2]].forEach(([a, b]) => {
    if (b - a < 0.05) return;
    const geo = new THREE.PlaneGeometry(b - a, WINDOW_HEAD_Y - floorY);
    scaleWallUV(geo, b - a, WINDOW_HEAD_Y - floorY);
    const seg = new THREE.Mesh(geo, wallMat);
    seg.position.set(STORE_CENTER_X + (a + b) / 2, (floorY + WINDOW_HEAD_Y) / 2, FRONT_GLASS_Z);
    seg.rotation.y = Math.PI; // Facing inwards
    seg.castShadow = seg.receiveShadow = true;
    scene.scene.add(seg);
    // Navy base kick matching the knee wall's (#134) so the baseboard line
    // runs unbroken from the knee wall across the margin into the side wall.
    const kick = new THREE.Mesh(baseboardGeometry(b - a, 0.3, 0.04), marginKickMat);
    kick.position.set(STORE_CENTER_X + (a + b) / 2, floorY + 0.15, FRONT_GLASS_Z - .02);
    kick.receiveShadow = true;
    scene.scene.add(kick);
  });

  // Named mount surfaces for each front window bay (src/mount-surfaces.ts):
  // poster placement below reads these back via place() instead of
  // deriving pane centers inline. Each pane carries its own [lo, hi]
  // local-X interval (the run has a gap at the vestibule). Origin sits at
  // the bay's world-space left edge, at the old waist-rail height (Y = 3.3)
  // kept as the poster sill; normal faces into the store to match
  // the suspended posters' orientation ("Facing inwards" above).
  const bayWaistY = 3.3; // poster sill height (the physical waist rail is gone)
  const bayVisibleTop = WINDOW_HEAD_Y; // glazing head — same span the posters center in
  for (let i = 0; i < frontPanes.length; i++) {
    const { lo, hi } = frontPanes[i];
    // frontWindow is rotated 180 (rotation.y = Math.PI) about its own
    // (11.0, floorY, 15.0) origin, so local +X maps to world -X: a bay's
    // local upper edge (hi) is its world-space LEFT edge (u = 0).
    scene.surfaces.register({
      id: `window-bay-${i}`,
      origin: { x: STORE_CENTER_X - hi, y: floorY + bayWaistY, z: FRONT_GLASS_Z },
      uDir: { x: 1, y: 0, z: 0 },
      vDir: { x: 0, y: 1, z: 0 },
      normal: { x: 0, y: 0, z: -1 },
      width: hi - lo,
      height: bayVisibleTop - bayWaistY,
    });
  }

  // --- ADD POSTERS TO WINDOWS ---
  const textureLoader = new THREE.TextureLoader();
  
  let movieIndex = 0;
  const getNextNewReleaseMovie = (): Movie | null => {
    while (movieIndex < scene.recentlyAddedMovies.length) {
      const m = scene.recentlyAddedMovies[movieIndex++];
      if (m.posterUrl) return m;
    }
    return null;
  };

  // Chrome poster-frame parts (issue #61), shared across every window
  // poster: one material + two bar geometries reused by all frames, matching
  // the ceiling cornice chrome (high metalness / low roughness).
  // Sized to leave visible glass around the frame: the pane is ~4.0 ft wide ×
  // 5.7 ft tall, so a 2.5 × 3.75 poster + 0.32 frame clears ~0.4 ft each side
  // and ~0.6 ft top/bottom instead of filling the whole window.
  const posterW = 2.5, posterH = 3.75;
  const frameT = 0.32, frameD = 0.22; // chunky marquee-style bar thickness / depth
  const posterFrameMat = new THREE.MeshStandardMaterial({
    color: 0xd6dbe2, metalness: 1.0, roughness: 0.12, envMapIntensity: 1.0,
  });
  const posterFrameHGeo = new THREE.BoxGeometry(posterW + 2 * frameT, frameT, frameD);
  const posterFrameVGeo = new THREE.BoxGeometry(frameT, posterH, frameD);

  const createSuspendedPosterGroup = (movie: Movie | null, paneCenterX: number): THREE.Group => {
    const posterGroup = new THREE.Group();

    // 1. Poster Mesh — fully opaque (issue #61): these are printed posters,
    // not translucent film, so nothing behind them should show through.
    const posterMat = selfLit(new THREE.MeshBasicMaterial({
      side: THREE.FrontSide
    }), 'window-poster');

    // GH #140: Window posters read forwards from inside the store across both
    // formats. The mesh is rotated Math.PI with inverted UVs so the primary
    // face points into the store with correct text orientation.
    const posterGeo = new THREE.PlaneGeometry(posterW, posterH);
    const posterMesh = new THREE.Mesh(posterGeo, posterMat);
    posterMesh.rotation.y = 0;
    // Both prints face their viewer with standard, forward-reading UVs.

    // Center vertically in the GLAZED pane itself — knee wall top (2.0, the
    // window builders' KNEE_H) up to the glazing head. It used to center
    // between the waist rail and the head, which hung every poster high in
    // the pane (feedback/042: "more centered in the window pane").
    const paneBottom = 2.0;
    const posterCenterY = paneBottom + (WINDOW_HEAD_Y - paneBottom) / 2;

    posterMesh.position.set(0, posterCenterY, 0);
    posterGroup.add(posterMesh);
    // A separate outward print shares the artwork but has its own forward UVs.
    // No exterior bulb anchors are registered.
    const outerGeo = new THREE.PlaneGeometry(posterW, posterH);
    const outerPrint = new THREE.Mesh(outerGeo, posterMat);
    outerPrint.name = 'window-poster-outside';
    outerPrint.rotation.y = Math.PI;
    outerPrint.position.set(0, posterCenterY, -.24);
    posterGroup.add(outerPrint);

    // Window groups face inward; the print's extra rotation only serves its UVs.
    const hardware = new THREE.Group();
    hardware.position.copy(posterMesh.position);
    hardware.name = 'window-poster-hardware';
    posterGroup.add(hardware);
    const fallback = new THREE.Group();
    hardware.add(fallback);
    // Retain the existing chrome bars until the authored profile loads.
    const frameBars: Array<[THREE.BoxGeometry, number, number]> = [
      [posterFrameHGeo, 0, posterCenterY + posterH / 2 + frameT / 2],
      [posterFrameHGeo, 0, posterCenterY - posterH / 2 - frameT / 2],
      [posterFrameVGeo, -(posterW / 2 + frameT / 2), posterCenterY],
      [posterFrameVGeo, posterW / 2 + frameT / 2, posterCenterY],
    ];
    for (const [geo, fx, fy] of frameBars) {
      const bar = new THREE.Mesh(geo, posterFrameMat);
      bar.position.set(fx, fy - posterCenterY, 0);
      bar.receiveShadow = true;
      fallback.add(bar);
    }

    installPosterFrame(scene, hardware, fallback, 'window', posterFrameMat, posterW, posterH);

    // Load movie poster or fallback
    if (movie && movie.posterUrl) {
      posterQueue.load(movie, 10, () => {
        // Fixture-pinned (#97): this framed poster hangs for the scene's
        // lifetime, so its texture is exempt from the hero LRU. Window art
        // is promo, not rental stock, so it takes the sticker-free decode.
        loadDecorPosterTexture(movie, (tex) => {
          posterMat.map = tex;
          posterMat.needsUpdate = true;
        });
      });
    } else {
      const fallbackTex = textureLoader.load(assetUrl('latest_movie_poster.png'));
      fallbackTex.colorSpace = THREE.SRGBColorSpace;
      posterMat.map = fallbackTex;
    }



    // (No suspension wires/clips — feedback/042: "don't need strings above
    // them". The framed lightbox reads as mounted, and the marquee-bulb ring
    // it anchors already carries the fixture look.)

    // Position the entire group in the pane
    // Z-offset is 0.16 to sit slightly inside the store (away from the glass at Z=0 and frames extending to Z=±0.15)
    posterGroup.position.set(paneCenterX, 0, 0.16);

    // T13: record this poster as a marquee-bulb frame anchor. posterGroup
    // itself carries no rotation of its own (only its parent window group
    // does), so once the parent's matrixWorld is up to date, decomposing
    // hardware.matrixWorld gives the poster's true world position + facing
    // — buildMarqueeBulbs() uses this to ring each poster with bulbs after
    // every window (and its posters) has been added to the scene.
    // Ring dimensions land on the centreline of the frame bars, so the bulbs
    // sit ON the frame rather than floating outside it.
    scene.posterMarqueeFrames.push({ anchor: hardware, width: posterW + frameT, height: posterH + frameT });

    return posterGroup;
  };

  // Poster bays come from the same posterBayIndices() store-layout.ts uses
  // to decide which bays keep an uninterrupted pane (no center mullion,
  // #135) — sharing the one function means these always agree, however
  // many bays defaultWindowBays() resolved to for this storeWidth (#136).
  // Poster centers come from the corresponding window-bay-<i> mount surface
  // (registered just above) rather than assuming equal division, so this
  // still lands correctly if StorefrontSpec.windowBays ever carries
  // variable-width bays.
  const frontPanelsWithPosters = activeStoreFormat().id === 'mom-and-pop' ? [] : posterBayIndices(frontPanes.length)
    .filter(i => { const p=frontPanes[i]; return Math.abs(STORE_CENTER_X-(p.lo+p.hi)/2-returnWindowX)>3; });
  // Bays under the era campaign banner (bb-2010; storefront-campaign-poster.ts)
  // stay lightbox-free — a suspended poster hanging IN FRONT of the banner is
  // the clash this shares placement math to prevent.
  const bannerSpan = campaignBannerSpan(scene);
  frontPanelsWithPosters.forEach((panelIdx) => {
    if (panelIdx >= frontPanes.length) return; // fewer bays than the preset list assumes
    const movie = getNextNewReleaseMovie();
    const surfaceId = `window-bay-${panelIdx}`;
    const surface = scene.surfaces.get(surfaceId);
    if (!surface) return;
    const pose = scene.surfaces.place(surfaceId, surface.width / 2, surface.height / 2, 0.16);
    if (!pose) return;
    if (bannerSpan
      && pose.position.x + surface.width / 2 > bannerSpan.x0
      && pose.position.x - surface.width / 2 < bannerSpan.x1) return;
    // createSuspendedPosterGroup positions its group in frontWindow's own
    // local space (rotation.y = Math.PI about (11.0, floorY, 15.0)), so
    // undo that transform (world x = 11.0 - local x) to recover the same
    // local pane-center X it always used — place()'s world-space pose is
    // otherwise unused here since the poster mesh itself still parents to
    // frontWindow, unchanged.
    const paneCenterX = STORE_CENTER_X - pose.position.x;
    const posterGroup = createSuspendedPosterGroup(movie, paneCenterX);
    frontWindow.add(posterGroup);
  });

  // Posters on every second pane of BOTH side-window ribbons (skipped
  // entirely when the store is too shallow to carry a ribbon). The right
  // ribbon used to go bare — feedback/042: "this window needs posters too".
  for (const ribbon of (activeStoreFormat().id === 'mom-and-pop' ? [] : [leftRibbon, rightRibbon])) {
    if (!ribbon) continue;
    const paneW = ribbon.len / ribbon.cols;
    for (let panelIdx = 1; panelIdx < ribbon.cols; panelIdx += 2) {
      const movie = getNextNewReleaseMovie();
      const paneCenterX = -ribbon.len / 2 + (panelIdx + 0.5) * paneW;
      ribbon.win.add(createSuspendedPosterGroup(movie, paneCenterX));
    }
  }
  // ------------------------------

  // Add a dark blue baseboard along the bottom of the solid walls.
  //
  // #134: each straight run below sits its own small clearance off its own
  // wall plane (independently, to dodge z-fighting with that wall), which
  // means two perpendicular runs meeting at a corner both cover the same
  // little square of floor there and z-fight against EACH OTHER instead.
  // The insets below trim each run back to its neighbour's near edge so
  // every corner is a clean butt-join: no double coverage, no gap.
  // Satin painted millwork (see the kneeMat note) — matte navy trim read as
  // a dead flat fill from every angle.
  const baseboardMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(themeTrimDarkHex()), roughness: 0.55 });
  const BB_HALF = 0.02; // half the 0.04ft baseboard thickness

  // Back baseboard — full width; the side runs below start 0.04 ft off the
  // back wall so the corners butt cleanly against this run's front face.
  const bbBackGeo = baseboardGeometry(storeWidth, 0.3, 0.04);
  const bbBack = new THREE.Mesh(bbBackGeo, baseboardMat);
  bbBack.position.set(STORE_CENTER_X, floorY + 0.15, backWallZ + 0.02);
  bbBack.castShadow = bbBack.receiveShadow = true;
  scene.scene.add(bbBack);

  // Baseboards for the stepped right section. bbStepFront's left edge (at
  // stepX) and bbStepSide's far edge already clear each other with a
  // harmless ~0.01ft reveal; bbStepSide is inset off bbBack (near end) and
  // bbStepFront off the right-wall run (right end) so nothing overlaps.
  // Skipped when there's no notch — the flat back-right wall is covered by
  // bbBack (full storeWidth) and the right-wall run already.
  if (scene.hasStep) {
    const bbStepFrontRight = rightEdgeX - 2 * BB_HALF; // clears the right run's near edge (rightEdgeX-0.04)
    const bbStepFront = new THREE.Mesh(baseboardGeometry(bbStepFrontRight - scene.stepX, 0.3, 0.04), baseboardMat);
    bbStepFront.position.set((scene.stepX + bbStepFrontRight) / 2, floorY + 0.15, stepWallZ + 0.03);
    bbStepFront.castShadow = bbStepFront.receiveShadow = true;
    scene.scene.add(bbStepFront);

    const bbStepSideNear = backWallZ + 0.04; // clears bbBack's far edge (backWallZ+0.04)
    const bbStepSideFar = stepWallZ + 0.01; // touches bbStepFront's near edge (stepWallZ+0.01)
    const bbStepSide = new THREE.Mesh(baseboardGeometry(bbStepSideFar - bbStepSideNear, 0.3, 0.04), baseboardMat);
    bbStepSide.position.set(scene.stepX - 0.03, floorY + 0.15, (bbStepSideNear + bbStepSideFar) / 2);
    bbStepSide.rotation.y = Math.PI / 2;
    bbStepSide.castShadow = bbStepSide.receiveShadow = true;
    scene.scene.add(bbStepSide);
  }

  // Side-wall baseboards, BOTH walls, on the SOLID spans only: the window
  // ribbon's own base kick (createWindowSection, 0.04 ft deep) covers the
  // glazed span — running a baseboard behind it too made the two coplanar
  // base trims z-fight along the whole ribbon. Ends are trimmed so every
  // floor corner is a clean butt-join:
  //  - back end starts 0.04 off the back wall (clear of bbBack; on the
  //    stepped right wall, 0.05 off the step's front face, clear of
  //    bbStepFront's 0.01..0.05 z-span),
  //  - front end butts into the front corner-margin cove base, whose
  //    inner face is 0.04 ft inside the wall.
  const FRONT_KICK_INNER_Z = FRONT_GLASS_Z - 0.04;
  const buildSideBaseboards = (side: 'left' | 'right') => {
    const wallX = side === 'left' ? STORE_CENTER_X - storeWidth / 2 : STORE_CENTER_X + storeWidth / 2;
    const inward = side === 'left' ? 1 : -1;
    const rearStart = side === 'right' && scene.hasStep ? stepWallZ + 0.05 : backWallZ + 0.04;
    const segs: [number, number][] = scene.sideRibbon
      ? [[rearStart, scene.sideRibbon.backZ], [scene.sideRibbon.frontZ, FRONT_KICK_INNER_Z]]
      : [[rearStart, FRONT_KICK_INNER_Z]];
    segs.forEach(([z0, z1]) => {
      if (z1 - z0 < 0.05) return;
      const seg = new THREE.Mesh(baseboardGeometry(z1 - z0, 0.3, 0.04), baseboardMat);
      seg.position.set(wallX + inward * BB_HALF, floorY + 0.15, (z0 + z1) / 2);
      seg.rotation.y = inward * Math.PI / 2;
      seg.castShadow = seg.receiveShadow = true;
      scene.scene.add(seg);
    });
  };
  buildSideBaseboards('left');
  buildSideBaseboards('right');

  // Data-driven wall displays (T07): framed poster groups + painted murals.
  scene.buildWallDecor(storeWidth, backWallZ);

  // 3. Populate back wall shelves (New Releases area)
  // -------------------------------------------------------------
  // BACK WALL SHELVING ("NEW RELEASES") - one continuous run spanning the
  // whole back wall (minus the left sliver), following the forward step.
  // -------------------------------------------------------------
  // Deepened from 0.2 -> 0.3 (1.5x) so the New Releases wall shelves and their
  // section dividers stick out as a real ledge boxes rest on, not a thin lip.
  const backWallShelfDepth = NR_WALL_SHELF_DEPTH; // Single sided depth in feet

  // Shelf textures for the active FORMAT: frosted laminate (albedo + roughness
  // map + micro-stipple normal) on the corporate box, stained timber veneer in
  // a format whose shelving is wood. Null here means laminate, and every
  // material below then keeps exactly the values it always had.
  const shelfWood = formatShelfWood();
  const { map: shelfAlbedoTex, roughnessMap: shelfRoughnessTex, normalMap: shelfNormalTex } =
    shelfWood ? shelfWood.textures : createShelfTextures();
  // Tile the texture across shelf dimensions
  shelfAlbedoTex.repeat.set(6, 2);
  shelfRoughnessTex.repeat.set(6, 2);
  shelfNormalTex.repeat.set(6, 2);

  // Shared materials and geometries for back wall shelves (reused across all iterations)
  // MeshStandard, not Physical: every shelf board in the store shares this
  // material and it fills most of the screen while browsing, so the extra
  // clearcoat specular lobe (0.5 strength at 0.85 roughness — visually a
  // whisper on top of the 0.65-rough base) was a store-wide per-pixel cost
  // for nearly nothing. The maps carry the laminate read.
  const sharedShelfMat = new THREE.MeshStandardMaterial({
    // Timber carries its colour in its own albedo (grain, figure and knots are
    // all painted in the format's stain), so it takes a white tint and lets the
    // map speak; melamine keeps its warm off-white cast over a neutral scan.
    color: shelfWood ? 0xffffff : 0xf8f2e8, // lit shelf in the reference photo reads ~#f2e8da
    map: shelfAlbedoTex, // laminate blotch/streak/scuff — kills the flat-plastic read
    // Sealed veneer is a shade duller than satin melamine and not remotely
    // metallic; melamine keeps the env sheen that shifts with the view angle.
    roughness: shelfWood ? 0.62 : 0.55,
    metalness: shelfWood ? 0.0 : 0.1,
    roughnessMap: shelfRoughnessTex,
    normalMap: shelfNormalTex,
    normalScale: new THREE.Vector2(0.3, 0.3),
  });
  // Timber boards lay their grain along the board: kit parts read this flag.
  if (shelfWood) sharedShelfMat.userData[WOOD_GRAIN_FLAG] = true;
  // The 2000s wire-black frame reads the pale strip as a leftover white lip
  // on every shelf edge, so there it becomes a satin GUNMETAL front bar
  // matching the reworked wire frame (see shelving.ts) instead of flat
  // near-black; other themes keep the pale laminate strip.
  //
  // Satin, near-zero metal — same reasoning as nrClaspMat below, which fixed
  // this for the wall runs only. Untextured metalness (0.3, or 0.65 gunmetal)
  // mirrors the bright env bake straight down the lip, and because the merged
  // gondola strip mesh takes no shadows (shelving.ts) the result was a hot
  // white line running the length of every shelf edge that never dimmed with
  // the light around it. Aisle gondolas face the shopper head-on, so this was
  // the most visible instance of the bug, not the least.
  const sharedStripMat = theme.shelving.frame === 'wire-black'
    ? new THREE.MeshStandardMaterial({ color: 0x2e333a, roughness: 0.55, metalness: 0.2 })
    : new THREE.MeshStandardMaterial({ color: 0xd6d0c5, roughness: 0.55, metalness: 0.05 });

  // #311: straight laminate carcass with eight independently sloped trays.
  // Keep the established floor-to-eight-foot panel and local +Z wall anchors.
  const WALL_CLEARANCE = NR_WALL_CLEARANCE;
  const nrDepthAt = nrWallDepthAtHeight;
  const nrCenterZAt = (y: number): number => WALL_CLEARANCE + nrDepthAt(y) / 2;
  const nrFrontZAt = (y: number): number => WALL_CLEARANCE + nrDepthAt(y);
  const NR_ANCHOR_Z = WALL_CLEARANCE + backWallShelfDepth / 2;
  const NR_PANEL_H = 8.0;
  const NR_PANEL_CY = NR_PANEL_H / 2;
  const backSidePanelGeo = new THREE.BoxGeometry(0.04, NR_PANEL_H, backWallShelfDepth);
  const backDividerGeo = new THREE.BoxGeometry(0.04, NR_PANEL_H, backWallShelfDepth);
  for (const geometry of [backSidePanelGeo, backDividerGeo]) {
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) if (positions.getZ(i) > 0) {
      positions.setZ(i, nrDepthAt(positions.getY(i) + NR_PANEL_CY) - backWallShelfDepth / 2);
    }
    geometry.computeVertexNormals();
    // Timber: authored finished boards replace the slabs, tapered the same way.
    if (shelfWood) woodWallUpright(geometry as THREE.BoxGeometry, 0.04, NR_PANEL_H, backWallShelfDepth, nrDepthAt);
  }

  // Left-wall unit shelf width, sized from the ADAPTIVE column count
  // (the layout calc already shrank it to fit behind the side-window
  // ribbon; a hardcoded 36 here would build shelves wider than the stocked
  // columns and poke them into the window zone).
  const leftWallShelfWidth = scene.nrRuns[0]?.length ?? 0;

  // Shared materials for aisle shelving units
  const sharedAisleSignSideMat = new THREE.MeshStandardMaterial({
    // 0.05 roughness made every signboard edge a near-mirror — big flat
    // plastic panels should have a satin sheen, not specular glare. A WOOD
    // format has no painted panel to carry the house colour, so it names its
    // own darker stain in its preset (shelfEndPanelHex) and gets timber sheen
    // instead of plastic.
    color: new THREE.Color(shelfWood ? shelfWood.endPanelHex : theme.palette.primary),
    map: shelfWood ? shelfAlbedoTex : null,
    roughness: shelfWood ? 0.6 : 0.35,
    metalness: shelfWood ? 0.0 : 0.05,
  });
  // A painted panel follows the Store Brand panel live; timber keeps its stain.
  if (!shelfWood) {
    onBrandChange(() => { sharedAisleSignSideMat.color.set(getActiveTheme().palette.primary); });
  }

  const wireShelfMat = new THREE.MeshStandardMaterial({
    map: createWireMeshTexture(),
    transparent: true,
    roughness: 0.3,
    metalness: 0.8,
    side: THREE.DoubleSide
  });

  scene.gondolaMaterials = {
    shelf: sharedShelfMat,
    strip: sharedStripMat,
    signSide: sharedAisleSignSideMat,
    wireShelf: wireShelfMat
  };

  // Backing-panel material with the baked per-bay shading (see the
  // backBacking comment inside buildShelfRun). Panel spans Y 0..8.0
  // (resting on the floor); shelf boards at WALL_SHELF_HEIGHTS.
  // MeshStandard for the same reason as sharedShelfMat above: the backing
  // spans the entire New Releases wall — a huge screen area — and the baked
  // bay-shade map does the visual work, not the clearcoat lobe.
  const nrShadeTex = createShelfBayShadeTexture([...WALL_SHELF_HEIGHTS], 0, NR_PANEL_H);
  if (shelfWood) { nrShadeTex.channel = 1; nrShadeTex.colorSpace = THREE.NoColorSpace; }
  const nrBackingMat = new THREE.MeshStandardMaterial({
    // Melamine keeps baked bay-shade map as albedo; timber uses physical wood grain
    // on UV0 with baked bay-shade AO on normalized UV1.
    color: shelfWood ? 0xffffff : new THREE.Color(0xf8f2e8),
    map: shelfWood ? shelfAlbedoTex : nrShadeTex,
    aoMap: shelfWood ? nrShadeTex : null,
    aoMapIntensity: shelfWood ? 1.0 : 0.0,
    roughness: shelfWood ? 0.62 : 0.65,
    metalness: shelfWood ? 0.0 : 0.1,
    roughnessMap: shelfRoughnessTex,
    normalMap: shelfNormalTex,
    normalScale: new THREE.Vector2(0.3, 0.3),
  });

  // Optional real photo-scanned white melamine laminate (ambientCG Plastic013A,
  // CC0). sharedShelfMat keeps its warm off-white tint (color 0xf8f2e8), so the
  // neutral scan reads as satin melamine. The New Releases backing panel shares
  // the shelf normal/roughness objects, so it takes the real normal + roughness
  // too (keeping its own baked bay-shade albedo). A 404 leaves both procedural.
  // ...but never over TIMBER: the scan is white melamine, and dropping it on a
  // wood format's shelving would put the chain's fixtures back in the room the
  // format just rebuilt.
  if (!shelfWood) {
    const loadShelfMap = materialTextureLoad([sharedShelfMat, nrBackingMat], (tex, slot: 'map' | 'normalMap' | 'roughnessMap') => {
      sharedShelfMat[slot] = tex;
      sharedShelfMat.needsUpdate = true;
      if (slot === 'normalMap' || slot === 'roughnessMap') {
        nrBackingMat[slot] = tex;
        nrBackingMat.needsUpdate = true;
      }
      scene.requestRender();
    });
    loadUserAssetSurface('surfaces/store-shelf', (slot, tex) => {
      loadShelfMap(tex, slot);
    }, { repeat: [6, 2], anisotropy: 8 });
  }

  // New Releases wall clasp/strip hardware — the wall fixture's OWN material,
  // not the shared gondola strip: the shared strip's untextured metalness
  // (0.3, or 0.65 gunmetal in the 2000s theme) mirrored the bright env bake
  // across every wall shelf lip, so the clasps read as a self-glowing white
  // line that never responded to local light. Satin painted hardware
  // (matching the interior satin pass: end caps / signage at ~0.55 rough,
  // near-zero metal) takes the troffer light and shelf shadows instead.
  const nrClaspMat = theme.shelving.frame === 'wire-black'
    ? new THREE.MeshStandardMaterial({ color: 0x2e333a, roughness: 0.55, metalness: 0.2 })
    : new THREE.MeshStandardMaterial({ color: 0xd6d0c5, roughness: 0.55, metalness: 0.05 });

  // Build a continuous run of wall shelving of the given length, centered at
  // `centerPos` and rotated about Y. Shelves are built in local space (run
  // spans local X, faces local +Z), so the same builder wraps around corners.
  // `globalColStart` is the ribbon column index of this run's first column
  // (see getNewReleasesSlotTransform's run order), used to skip the section
  // divider that would bisect a double-feature.
  //
  // Every run also hands itself to the topper builder after this loop, which
  // stands one "New Releases" ticket card on each of its sections (bb-1990
  // only — see fixtures/new-release-toppers.ts).
  const shelfModels = new ShelfModelBatch();
  const nrWallModels = new NrWallModelBatch();
  const nrTopperRuns: NrTopperRun[] = [];
  const buildShelfRun =(length: number, centerPos: THREE.Vector3, rotationY: number, globalColStart: number, wallInset: number) => {
    const group = new THREE.Group();
    const nrFallback: THREE.Mesh[] = [];
    const nrPanels: number[] = [];

    WALL_SHELF_HEIGHTS.forEach((yPos, row) => {
      const depth = nrDepthAt(yPos);
      const shelfGeo = new THREE.BoxGeometry(length, .0625, depth);
      const positions = shelfGeo.getAttribute('position');
      for (let i = 0; i < positions.count; i++) {
        positions.setY(i, positions.getY(i) - .01125 + NR_WALL_SLOPE * (positions.getZ(i) - depth / 2));
      }
      shelfGeo.computeVertexNormals();
      // Timber: the authored board takes the same slope when it arrives.
      if (shelfWood) woodWallDeck(shelfGeo, length, .0625, depth, NR_WALL_SLOPE, -.01125);
      const shelf = new THREE.Mesh(shelfGeo, sharedShelfMat);
      shelf.position.set(0, yPos, nrCenterZAt(yPos));
      shelf.receiveShadow = true;
      shelf.castShadow = true;
      group.add(shelf);
      scene.shelves.push(shelf);
      nrFallback.push(shelf);
      if (row < 2) {
        const backing = new THREE.Mesh(lowerBackrestGeometry(row, length), sharedShelfMat);
        backing.rotation.y = -Math.PI / 2;
        backing.position.set(0, yPos + .02, WALL_CLEARANCE + .0825);
        backing.name = 'lower-tier internal backing';
        backing.castShadow = backing.receiveShadow = true;
        group.add(backing); scene.shelves.push(backing); nrFallback.push(backing);
        // The corporate wall model owns these; timber stamps the shelf kit's own backrest.
        if (shelfWood) shelfModels.add(backing, [{ kind: 'backrest', row, depth: 0, length }]);
      }

      const strip = new THREE.Mesh(new THREE.BoxGeometry(length, 0.03, 0.02), nrClaspMat);
      strip.position.set(0, yPos + 0.02, nrFrontZAt(yPos) + 0.01);
      // Lit hardware: without receiveShadow the clasp strip stayed uniformly
      // bright while the boards around it took shading — it read as emissive.
      strip.receiveShadow = true;
      group.add(strip);
      scene.shelves.push(strip);
      shelfModels.add(strip, [{ kind: 'rail', depth: 0, length: length - .012,
        y: -.017, z: .012, yaw: -Math.PI / 2 }]);

      if (Math.abs(yPos - 4.7) < 0.01 && scene.promoSignMat && scene.promoSignRedMat) {
        const runCols = Math.round(length / NR_BAY_WIDTH) * NR_SECTION_COLS;
        const numSections = Math.ceil(runCols / NR_SECTION_COLS);

        for (let s = 0; s < numSections; s += 2) {
          const startCol = s * NR_SECTION_COLS;
          const endCol = Math.min(runCols - 1, s * NR_SECTION_COLS + NR_SECTION_COLS - 1);
          const xCenter = (nrColumnX(length, startCol) + nrColumnX(length, endCol)) / 2;

          const signGeom = new THREE.BoxGeometry(1.2, 0.3, 0.001);
          const materials = [
            scene.promoSignRedMat,
            scene.promoSignRedMat,
            scene.promoSignRedMat,
            scene.promoSignRedMat,
            scene.promoSignMat,
            scene.promoSignRedMat
          ];
          const signMesh = markSignMesh(new THREE.Mesh(signGeom, materials)); // lit tag, not a glowing decal
          signMesh.position.set(xCenter, yPos, nrFrontZAt(yPos) + 0.021);
          group.add(signMesh);
          scene.shelves.push(signMesh);
        }
      }
    });

    // Solid backing panel behind the shelves. Its own material (not the
    // shared laminate): the map is a baked vertical bounce-occlusion
    // gradient — a soft dark pocket under every shelf board — because the
    // backing is the one surface the sun can't rake and GTAO's contact
    // radius can't reach, so with a flat material it rendered as a single
    // uniform sheet floating behind the cases.
    const backBacking = new THREE.Mesh(shelfWood ? woodWallBacking(length, NR_PANEL_H, 0.04)
      : new THREE.BoxGeometry(length, NR_PANEL_H, 0.04), nrBackingMat);
    backBacking.position.set(0, NR_PANEL_CY, WALL_CLEARANCE);
    backBacking.receiveShadow = true;
    backBacking.castShadow = true;
    group.add(backBacking);
    scene.shelves.push(backBacking);
    nrFallback.push(backBacking);

    // End panels — lit like the dividers (they had no shadow flags at all,
    // so they rendered as flat uniform slabs that ignored the room light).
    [-length / 2 - 0.02, length / 2 + 0.02].forEach((xEnd) => {
      const panel = new THREE.Mesh(backSidePanelGeo, sharedShelfMat);
      panel.position.set(xEnd, NR_PANEL_CY, NR_ANCHOR_Z);
      nrFallback.push(panel); nrPanels.push(xEnd);
      panel.receiveShadow = true;
      panel.castShadow = true;
      group.add(panel);
      scene.shelves.push(panel);
    });

    // Vertical dividers every section (6 columns) — aligned with the column
    // boundaries AND the movie-grouping sections so cases never straddle one.
    // Same front-face depth as the shelves/end-panels (#130 — used to sit
    // recessed 0.1ft behind the shelf's own front lip, leaving a gap you
    // could see straight through to the shelf/case behind it).
    const runCols = Math.round(length / NR_BAY_WIDTH) * NR_SECTION_COLS;
    for (let colDivider = NR_SECTION_COLS; colDivider < runCols; colDivider += NR_SECTION_COLS) {
      // A double-feature spans two sections as ONE display: skip the
      // divider that would bisect it (global boundary = run start + local).
      if (scene.nrSuppressedDividerCols.has(globalColStart + colDivider)) continue;
      const xDiv = -length / 2 + colDivider / NR_SECTION_COLS * NR_BAY_WIDTH;
      const div = new THREE.Mesh(backDividerGeo, sharedShelfMat);
      div.position.set(xDiv, NR_PANEL_CY, NR_ANCHOR_Z);
      nrFallback.push(div); nrPanels.push(xDiv);
      div.receiveShadow = true;
      div.castShadow = true;
      group.add(div);
      scene.shelves.push(div);
    }

    if (shelfWood) {
      // A modest recessed toe below the lowest deck; deliberately not a collider.
      // Sized from the actual bottom deck underside at its recessed Z.
      const y0 = WALL_SHELF_HEIGHTS[0];
      const recessZ = nrFrontZAt(y0) - .12;
      const toeH = y0 - .0425 + NR_WALL_SLOPE * (recessZ - .02 - nrFrontZAt(y0));
      const toe = new THREE.Mesh(woodToeBoard(length - .004, toeH, .04), sharedShelfMat);
      toe.name = 'wood-wall-toe';
      toe.position.set(0, toeH / 2, recessZ);
      toe.castShadow = toe.receiveShadow = true;
      group.add(toe);
    }

    group.position.copy(centerPos);
    group.rotation.y = rotationY;
    scene.scene.add(group);
    if (!shelfWood) nrWallModels.add(group, length, nrFallback, nrPanels);
    nrTopperRuns.push({
      parent: group,
      length,
      topY: NR_PANEL_H,
      // Cards retain the established top-of-carcass sign anchor.
      frontZ: .012 - wallInset,
      sideMaterial: sharedShelfMat,
    });
  };

  const bankPlan = wallBankShelfPlan(scene.nrRuns, theme.id);
  scene.scene.userData.wallBankShelfPlan = bankPlan;
  const midStepZ = (backWallZ + stepWallZ) / 2;
  const leftWallXCenter = STORE_CENTER_X - storeWidth / 2 + NR_LEFT_UNIT_STANDOFF;
  const leftWallZCenter = scene.nrLeftWallUnitCenterZ();
  for (const run of scene.nrRuns) if (run.cols > 0) {
    if (!bankPlan || bankPlan.run !== run) {
      buildShelfRun(run.length, new THREE.Vector3(run.x, 0, run.z), run.yaw, run.startCol, run.wallInset);
      continue;
    }
    const leftWidth = bankPlan.firstBay * NR_BAY_WIDTH;
    const rightWidth = run.length - leftWidth - bankPlan.width;
    if (leftWidth > 0) buildShelfRun(leftWidth, new THREE.Vector3(run.x - run.length / 2 + leftWidth / 2, 0, run.z), 0, run.startCol, run.wallInset);
    if (rightWidth > 0) buildShelfRun(rightWidth, new THREE.Vector3(run.x + run.length / 2 - rightWidth / 2, 0, run.z), 0, bankPlan.startCol + bankPlan.cols, run.wallInset);
    // A complete, usable fallback owns its own group so the local furniture can
    // replace it after GPU preparation without hiding neighbouring wall shelves.
    const center = new THREE.Group(); center.name = 'wall-bank-shelf-fallback';
    center.position.set(bankPlan.x, 0, run.z); scene.scene.add(center);
    const bayWidth = bankPlan.width / bankPlan.bays;
    for (let bay = 0; bay < bankPlan.bays; bay++) {
      const x = -bankPlan.width / 2 + (bay + .5) * bayWidth;
      const backing = new THREE.Mesh(new THREE.BoxGeometry(bayWidth - .03, 8.69, .05), sharedShelfMat);
      backing.position.set(x, 8.69 / 2, .48); center.add(backing); scene.shelves.push(backing);
      for (const y of bankPlan.heights) {
        const depth = bankPlan.depth - .5;
        const geometry = new THREE.BoxGeometry(bayWidth - .035, .0625, depth);
        const positions = geometry.getAttribute('position');
        for (let i = 0; i < positions.count; i++) positions.setY(i, positions.getY(i) - .01125 + NR_WALL_SLOPE * (positions.getZ(i) - depth / 2));
        geometry.computeVertexNormals();
        const shelf = new THREE.Mesh(geometry, sharedShelfMat);
        shelf.position.set(x, y, .5 + depth / 2); shelf.castShadow = shelf.receiveShadow = true;
        center.add(shelf); scene.shelves.push(shelf);
      }
    }
  }

  buildNrBayLighting(scene);

  // Section markers on top of every New Releases wall run: the 1990 store
  // names this wall with ticket cards, not paint (the wall itself carries only
  // the blue/gold stripe on that theme). No-ops on every other era, which name
  // the same wall through fixtures/signage.ts instead.
  buildNewReleaseToppers(nrTopperRuns).forEach((card) => scene.shelves.push(card));

  // 4. Freestanding aisle gondolas: structure + signage for every planned
  // unit (see shelving.ts — swap buildAisleShelving for a different
  // shelving-unit style).
  // Collection displays reserve their host ends before the shelving build
  // so their back panels replace the plain blue caps without overlap.
  const collectionEndcaps = collectionEndcapPlacements(scene);
  const endcapHostLineIds = new Set<number>();
  for (const p of collectionEndcaps) {
    if (typeof p.options?.lineId === 'number') endcapHostLineIds.add(p.options.lineId);
  }
  const plantPlacements = activeStoreFormat().plants
    ? momAndPopPlantPlacements(scene.getStoreWidth(), scene.backWallZ,
      scene.plan.openLineFrontEnds().filter(end => !endcapHostLineIds.has(end.unit.lineId))) : [];
  const plantLineIds = new Set(plantPlacements.map(p => p.options!.lineId));
  buildAisleShelving({
    shelfModels,
    scene: scene.scene,
    plan: scene.plan,
    libraries: scene.libraries,
    materials: {
      shelf: sharedShelfMat,
      strip: sharedStripMat,
      signSide: sharedAisleSignSideMat,
      wireShelf: wireShelfMat
    },
    addCollider: (obj) => scene.shelves.push(obj),
    registerEndCap: (mesh) => scene.libraryEndCaps.push(mesh),
    // The clasp is a promise that asking gets you somewhere — only built
    // when the Jellyseerr integration is there to back it (demo/harness
    // count as synthetic)...
    // ...and only where there is someone to answer it. A format with no clerk
    // (mom-and-pop, GH #33) builds no clasps either: an "ASK FOR
    // RECOMMENDATIONS!" call button on an empty floor is a promise nobody can
    // keep. No clasps also empties the whole call-button flow (hover/E/cursor
    // selection, localRecommendPool) in one place.
    registerClasp: isJellyseerrAvailable() && activeStoreFormat().clerk
      ? (placement) => scene.shelfClasps.add(placement)
      : undefined,
    suppressFrontCapLineIds: endcapHostLineIds,
  });
  // October paper cutouts standing off the top of every end cap (pin 274).
  installHalloweenEndcapCutouts(scene.scene, scene.libraryEndCaps);
  nrWallModels.finish(() => {
    scene.renderer.shadowMap.needsUpdate = true;
    scene.requestRender();
  });
  scene.shelfClasps.finish(() => {
    scene.renderer.shadowMap.needsUpdate = true;
    scene.requestRender();
  });
  shelfModels.finish(() => {
    scene.renderer.shadowMap.needsUpdate = true;
    scene.requestRender();
  });

  // 4. (Mirrored Pillars removed)

  // 4.5 Add Dynamic Custom Fixtures
  // T18: the game section only joins the fixture list when Romm actually
  // returned stock -- unconfigured/unreachable => scene.gameMovies is [], no
  // fixture. (Discovery suggestions used to add a rack here too; they now
  // shelve inline with the regular stock — see the constructor's merge.)
  for (const cap of scene.libraryEndCaps) {
    if (cap.userData.isFront && plantLineIds.has(cap.userData.lineId)) cap.userData.plantReserved = true;
  }
  // ...then filtered by what THIS STORE FORMAT admits: a mom-and-pop has no
  // open floor for floor displays and no counter band to mount a letterboard
  // on, so those never reach the build loop at all (see admitFixturePlacements).
  const fixturePlacements = admitFixturePlacements([
    ...DEFAULT_FIXTURE_PLACEMENTS.map(p => ['coming-soon-letterboard-counter-end', 'wall-track-board-registers'].includes(p.id)
      ? {...p, position:{...p.position,z:p.position.z+counterDatumShift(scene.storefrontSpec)}} : p),
    ...(scene.plan.clubhouse ? [
      { id: 'clubhouse', kind: 'clubhouse', position: scene.plan.clubhouse.center, yaw: 0, options: { admitted: true } },
    ] : []),
    // Promo floor stands: the third one exists only in a store deep enough for
    // it (see promoStandPlacements), and any stand whose campaign chain comes
    // up empty builds nothing.
    // Slid sideways in the corridor when the shelf field (herringbone tips,
    // odd library sizes) would leave them under their 3 ft clearance.
    ...clearPromoStandsOfShelving(promoStandPlacements(scene.backWallZ), [
      ...scene.plan.getUnitFootprints(),
      ...DEFAULT_FIXTURE_PLACEMENTS.filter(p => p.kind === 'bargain-bin' && p.options?.relativeToBackWall).map(p => ({
        label: `fixture:${p.id}`, kind: 'fixture' as const,
        cx: p.position.x, cz: Math.min(scene.backWallZ + Number(p.options?.zOffset ?? p.position.z), PROMO_FLOOR_FIXTURE_MAX_Z),
        // A 3 ft tub at any yaw fits inside this axis-aligned square.
        w: 4.25, d: 4.25, yaw: 0, clearance: FLOOR_DISPLAY_CLEARANCE,
      })),
    ], scene.backWallZ, storeWidth),
    // Counter validator rects + counter-anchored props follow the active
    // counter SHAPE — and, for the standalone desk, the ENTRY STYLE that
    // decides where the desk stands (see counterAnchoredPlacements).
    ...counterAnchoredPlacements(scene.storefrontSpec, storeWidth),
    ...(scene.gameMovies.length > 0 ? gameSectionPlacements(scene.getStoreWidth()) : []),
    // Franchise collection displays at their reserved run ends.
    ...collectionEndcaps,
    ...aisleEndBasePlacements(scene, endcapHostLineIds),
    // The back room, on the formats that have one (GH #33).
    ...(scene.plan.aboveRRoom ? curtainedAlcovePlacements(scene.plan.aboveRRoom.depth) : []),
    // Potted plants in mom-and-pop mode
    ...plantPlacements,
  ], {
    floorDisplays: activeStoreFormat().floorDisplays,
    counterShape: scene.storefrontSpec.counterShape,
  });
  scene.slottedFixtures = [];
  scene.candyDisplays = [];
  // Collected here (not read back off scene.slottedFixtures/candyDisplays
  // afterwards) because most fixture kinds — CandyDisplay aside — aren't
  // kept in any array once this loop ends; this is the only point with a
  // live reference to every fixture instance.
  const fixtureFootprints: Footprint[] = [];
  // Clerk stand points at browsable fixtures: one per ~4.5 ft of each face
  // of every slotted fixture's footprint, just off the face and turned to
  // face it (see StoreClerk's ClerkDest) — replaces the old single
  // fixture-centre anchor that parked her inside/facing away from stands.
  const clerkFloorDests: ClerkDest[] = [];
  const pushFixtureStandDests = (id: string, fp: Footprint) => {
    const cos = Math.cos(fp.yaw), sin = Math.sin(fp.yaw);
    const standOff = 1.25;
    // The footprint's two local axes in world space (layout-validator
    // convention), each with the half-extent along it and the length of the
    // faces it is normal to.
    const sides = [
      { nx: cos, nz: -sin, half: fp.w / 2, tx: sin, tz: cos, len: fp.d },
      { nx: sin, nz: cos, half: fp.d / 2, tx: cos, tz: -sin, len: fp.w },
    ];
    sides.forEach((s, si) => {
      for (const sign of [1, -1]) {
        const count = Math.max(1, Math.round(s.len / 4.5));
        for (let k = 0; k < count; k++) {
          const t = ((k + 0.5) / count - 0.5) * s.len;
          clerkFloorDests.push({
            x: fp.cx + sign * s.nx * (s.half + standOff) + s.tx * t,
            z: fp.cz + sign * s.nz * (s.half + standOff) + s.tz * t,
            yaw: Math.atan2(-sign * s.nx, -sign * s.nz), // face the fixture
            kind: 'stand',
            key: `stand:${id}:${si}:${sign}:${k}`,
          });
        }
      }
    });
  };
    const returnCounter=exitReturnLayout(storeWidth,{
      xL:STORE_CENTER_X-vestibuleHalfWidth(scene.storefrontSpec)+.2,frontZ:FRONT_GLASS_Z,
      sideDoorZ:vestibuleSide(scene.storefrontSpec,-1).doorZ,
      doorW:scene.storefrontSpec.doorWidth,hasChamber:scene.storefrontSpec.entryStyle==='vestibule',
    });
    const reserved: Footprint[] = [
      ...(returnCounter?[{...returnCounter,clearance:1.5}]:[]),
      { label: 'checkout circulation', kind: 'structure', cx: STORE_CENTER_X, cz: 4.5 + counterDatumShift(scene.storefrontSpec)/2, w: 23, d: 21 - counterDatumShift(scene.storefrontSpec), yaw: 0 },
      ...(scene.plan.clubhouse ? [{ label: 'clubhouse approach', kind: 'structure' as const,
        cx: STORE_CENTER_X - storeWidth / 2 + 10, cz: backWallZ + 10, w: 20, d: 20, yaw: 0 }] : []),
    ];
  // Admit movable furniture after game shelves and other fixed fixtures.
  const placementOrder = (p: typeof fixturePlacements[number]) => p.kind === 'release-cart' ? 2 : p.id === 'pv-drape-table-front' || p.id === 'bargain-bin-1' ? 1 : 0;
  fixturePlacements.sort((a,b) => placementOrder(a)-placementOrder(b));
  const buildFixture = (placement: typeof fixturePlacements[number]) => {
    if (placement.kind === 'release-cart') {
      const chosen = placeStockCart([...scene.plan.getUnitFootprints(), ...fixtureFootprints,
        { label: 'counter and entrance', kind: 'structure', cx: STORE_CENTER_X, cz: 4.5 + counterDatumShift(scene.storefrontSpec)/2, w: 23, d: 21 - counterDatumShift(scene.storefrontSpec), yaw: 0 },
        ...(scene.plan.clubhouse ? [{ label: 'clubhouse reserved', kind: 'structure' as const,
          cx: STORE_CENTER_X - storeWidth / 2 + 10, cz: backWallZ + 10, w: 20, d: 20, yaw: 0 }] : []),
      ], { minX: STORE_CENTER_X - storeWidth / 2, maxX: STORE_CENTER_X + storeWidth / 2, minZ: backWallZ, maxZ: FRONT_GLASS_Z });
      if (!chosen) return;
      placement = chosen;
    }
    if (placement.id === 'pv-drape-table-front') {
      const chosen = placeFloorSaleTable(placement,
        [...scene.plan.getUnitFootprints(), ...fixtureFootprints, ...reserved],
        {minX:STORE_CENTER_X-storeWidth/2,maxX:STORE_CENTER_X+storeWidth/2,minZ:backWallZ,maxZ:FRONT_GLASS_Z});
      if (!chosen) return;
      placement = chosen;
    }
    const fixture = createFixture(placement, scene.fixtureContext());
    fixture.build();
    if (placement.kind in RETAIL_FIXTURE_SPECS || placement.kind === 'gumball-machine' || placement.kind === 'aisle-end-base') scene.retailFixtures.push(fixture);
    const footprint = fixture.getFootprint?.();
    if (footprint) fixtureFootprints.push(footprint);
    fixtureFootprints.push(...(fixture.getFootprints?.() ?? []));
    const slotted = 'getSlots' in fixture && typeof (fixture as any).getSlots === 'function'
      ? (fixture as SlottedFixture) : null;
    // A fixture that DECLINED to build is not on the floor: an era-gated POP
    // kit outside its period, a promo stand whose campaign chain came up
    // empty, a bargain bin with nothing to dump on opening day. Each reports
    // no slots AND no footprint. Keep those out of the browsable set entirely
    // — the entrance overview builds a floating cursor for every entry here,
    // so an unbuilt one parked a ticket over bare carpet (the empty
    // opening-day store showed "PROMO-STAND-BACK" hanging over nothing).
    if (slotted && (slotted.getSlots().length > 0 || footprint)) {
      scene.slottedFixtures.push(slotted);
      // No auto stand-points around an endcap: it abuts its aisle run, so
      // the ringed dests would park the clerk against (or inside) the
      // shelving it touches — she approaches it like the aisle itself.
      if (footprint && !isEndcapKind(placement.kind)) {
        pushFixtureStandDests(placement.id, footprint);
      }
    }
    if (fixture instanceof CandyDisplay) {
      scene.candyDisplays.push(fixture);
    }
    // A jar switched off by settings still builds a fixture object; it just
    // has no meshes and no hit targets, so keep it out of the interactive set.
    if (fixture instanceof TipJar && fixture.hasArt()) {
      scene.tipJars.push(fixture);
    }
  };
  const movable = fixturePlacements.filter(p => placementOrder(p)>0);
  fixturePlacements.filter(p => placementOrder(p)===0).forEach(buildFixture);
  buildFixture(storeGumballPlacement(scene));
  if (activeStoreFormat().floorDisplays) {
    const existing = scene.slottedFixtures.filter(f => f.placement.kind === 'four-sided-display').length;
    const frontMerchandise = frontRefreshmentPlacements([...scene.plan.getUnitFootprints(), ...fixtureFootprints, ...reserved.filter(f=>f.label!=='checkout circulation')],
      { minX: STORE_CENTER_X - storeWidth / 2, maxX: STORE_CENTER_X + storeWidth / 2,
        minZ: backWallZ, maxZ: FRONT_GLASS_Z });
    frontMerchandise.forEach(buildFixture);
    movable.filter(p=>!frontMerchandise.some(f=>f.id===p.id)).forEach(buildFixture);
    floorPromotionPlacements(scene.fixtureContext().libraries, [...scene.plan.getUnitFootprints(), ...fixtureFootprints, ...reserved],
      { minX: STORE_CENTER_X - storeWidth / 2, maxX: STORE_CENTER_X + storeWidth / 2,
        minZ: backWallZ, maxZ: FRONT_GLASS_Z },
      existing + Number(frontMerchandise.some(p=>p.id==='floor-promotion-bargain-bin'))).forEach(buildFixture);
  }
  const archPlacements = departmentArchPlacements({
    format: activeStoreFormat().id, ceiling: ceilingY, exposed,
    bay: { wallX: STORE_CENTER_X - storeWidth / 2,
      frontZ: leftWallZCenter + leftWallShelfWidth / 2 + .04,
      depth: NR_LEFT_UNIT_STANDOFF + NR_RUN_DEPTH,
      length: scene.nrLeftWallCols > 0 ? leftWallShelfWidth : 0 },
    bounds: { minX: STORE_CENTER_X - storeWidth / 2, maxX: STORE_CENTER_X + storeWidth / 2,
      minZ: backWallZ, maxZ: FRONT_GLASS_Z },
    obstacles: [...fixtureFootprints, ...scene.plan.getUnitFootprints()],
  });
  for (const placement of archPlacements) {
    const fixture = createFixture(placement, scene.fixtureContext());
    fixture.build(); fixtureFootprints.push(...(fixture.getFootprints?.() ?? []));
  }
  scene.validateStoreLayout(fixtureFootprints, storeWidth, backWallZ);

  // 5. (Movie Poster Marquee removed)

  // --- Contiguous chrome + mirror cornice framing the entire ceiling ---
  // The 2000 store drops the mirrored perimeter cornice entirely (user): its
  // periwinkle room reads as a plain drop-ceiling shop, no chrome border.
  // A FORMAT can decline it too (StoreFormatSpec.ceilingMirror): mom-and-pop
  // does, because a mitred chrome band with live Reflectors in it is a chain
  // fixture, and under a 9 ft ceiling it hangs at eye height (GH #112).
  const wantsCornice = getActiveTheme().id !== 'bb-2000' && activeStoreFormat().ceilingMirror;
  if (wantsCornice) scene.buildCeilingFrame(storeWidth, backWallZ);

  // --- T13: optional old-cinema marquee bulbs (cornice rim + window posters) ---
  // Marquee bulbs are off in the 2000 store (user). They ride the CORNICE's
  // bottom rim off the same geometry constants, so wherever there is no
  // cornice they would be a ring of bulbs hanging in mid-air — same gate.
  if (wantsCornice) scene.buildMarqueeBulbs(storeWidth, backWallZ);
  // The window posters hang by now: the sun's way in is settled.
  describeSunlitRoom(sunlitRoom(scene, storeWidth));

  // --- Front entrance/exit vestibule + walk-in checkout counter ---
  scene.entrance = new EntranceCheckout(scene.fixtureContext());
  // Walking up to the vestibule doors rings the shop bell (feedback follow-up:
  // the chime previously only fired on the launch/return teleports, so
  // physically walking through the doors was silent).
  scene.entrance.onDoorsOpen = () => scene.playDoorChime();
  scene.entrance.build();

  // Named 'counter-top' mount surface (src/mount-surfaces.ts), anchored off
  // EntranceCheckout's real counter geometry (top height + spine z) rather
  // than a second hardcoded copy of 2.82. The inner counter is actually a
  // bent V (see counter.ts) — this registers one flat rectangle centred on
  // its centreline (x = cx) spanning its real front-edge extent (cx ± 6,
  // matching counter.ts's pFront0X/pFront2X), approximating rather than
  // exactly tracing both angled arms. Only registered here (after build())
  // because the real geometry doesn't exist before then — see period-fixtures.ts's
  // TapeRewinder/TapeCleanerDisplay for the consumer this can't reach.
  const counterAnchor = scene.entrance?.getCounterTopAnchor();
  const counterTopFrame = scene.entrance?.getCounterFrame();
  if (counterAnchor && counterTopFrame) {
    const counterRunHalfWidth = 6.0;
    // Laid out along the counter's OWN axes rather than world X/Z: the
    // mom-and-pop desk runs down a side wall (GH #116), and a surface pinned
    // to +X there would hang off both ends of it and out over the floor.
    const { ux, uz, nx, nz } = counterTopFrame;
    scene.surfaces.register({
      id: 'counter-top',
      origin: {
        x: counterAnchor.x - ux * counterRunHalfWidth - nx * counterAnchor.depth / 2,
        y: counterAnchor.y,
        z: counterAnchor.z - uz * counterRunHalfWidth - nz * counterAnchor.depth / 2,
      },
      uDir: { x: ux, y: 0, z: uz },
      vDir: { x: nx, y: 0, z: nz },
      normal: { x: 0, y: 1, z: 0 },
      width: counterRunHalfWidth * 2,
      height: counterAnchor.depth,
    });
    const pumpkinUsesOuterBand = activeStoreFormat().counterDressing;
    const pumpkinAnchor = scene.entrance?.getCounterTopAnchorAt(
      pumpkinUsesOuterBand ? HALLOWEEN_PUMPKIN_COUNTER_U : HALLOWEEN_PUMPKIN_DESK_U,
    );
    if (pumpkinAnchor) {
      const pumpkinPosition = halloweenPumpkinCounterPosition(pumpkinAnchor, pumpkinUsesOuterBand);
      // Side ribbons wear clings too (pin 276), clear of the posters that
      // hang on every second pane (see the ribbon poster loop above).
      const sideRuns = [leftRibbon, rightRibbon].flatMap(r => r ? [{
        parent: r.win,
        panes: Array.from({ length: r.cols }, (_, i) => ({ lo: -r.len / 2 + i * r.len / r.cols, hi: -r.len / 2 + (i + 1) * r.len / r.cols })),
        occupied: activeStoreFormat().id === 'mom-and-pop' ? [] : Array.from({ length: r.cols }, (_, i) => i).filter(i => i % 2 === 1),
      }] : []);
      installHalloween({
        windows: [{ parent: frontWindow, panes: frontPanes, occupied: [...frontPanelsWithPosters, ...frontPanes.flatMap((p,i) =>
          returnWindowX >= STORE_CENTER_X-p.hi && returnWindowX <= STORE_CENTER_X-p.lo ? [i] : [])] }, ...sideRuns],
        counterParent: scene.scene,
        pumpkinPose: {
          position: new THREE.Vector3(pumpkinPosition.x, pumpkinPosition.y, pumpkinPosition.z),
          yaw: pumpkinAnchor.rotY, faceYaw: Math.atan2(-nx, -nz),
        },
        band: scene.entrance?.getCounterBand() ?? null,
        refresh: () => { scene.renderer.shadowMap.needsUpdate = true; scene.queueStructuralShadowRefresh(); scene.requestRender(); },
        requestRender: () => scene.requestRender(),
      });
    }
  }

  // --- Ceiling-hung CRT TVs playing a family movie ---
  // ...on the formats with the headroom for them (StoreFormatSpec.ceilingTvs).
  // Everything downstream already handles their absence: `scene.ambientTvs?`
  // everywhere, and ▲ at the entrance falls back to the shelf wrap.
  const beforeTvColliders = scene.shelves.length;
  if (activeStoreFormat().ceilingTvs) {
    scene.ambientTvs = new AmbientTvs(scene.fixtureContext());
    scene.ambientTvs.build();
  }
  if (exposed) {
    // Derive service openings from the actual cabinets, including the shared
    // three-screen and wall-mounted variants, rather than duplicating anchors.
    const serviceBoxes = scene.shelves.slice(beforeTvColliders).map(object => {
      object.updateWorldMatrix(true, true);
      return new THREE.Box3().setFromObject(object).expandByScalar(.18);
    });
    const clearAnchors = luminaireAnchors.filter(anchor => {
      const envelope = new THREE.Box3(new THREE.Vector3(anchor.x - .8, anchor.y - 2, anchor.z - .8),
        new THREE.Vector3(anchor.x + .8, anchor.y, anchor.z + .8));
      if (!serviceBoxes.some(box => box.intersectsBox(envelope))) return true;
      const key = luminaireKeys.get(anchor)!;
      scene.scene.remove(key, key.target); key.shadow.dispose();
      scene.trofferKeyLights.splice(scene.trofferKeyLights.indexOf(key), 1);
      const index = scene.troffers.findIndex(point => point.x === anchor.x && point.z === anchor.z);
      if (index >= 0) scene.troffers.splice(index, 1);
      return false;
    });
    const refresh = () => { scene.queueStructuralShadowRefresh(); scene.requestRender(); };
    const structureBoxes = serviceBoxes.slice();
    if (wantsCeilingCornice) {
      const points = ceilingCornicePoints(scene, storeWidth, backWallZ);
      for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i + 1) % points.length], dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
        if (length < .01) continue;
        // The continuous upper chord passes above the trim. Lower members
        // end at its service face instead of piercing the opaque fascia.
        const corners: THREE.Vector3[] = [];
        for (const point of [a, b]) for (const d of [-CORNICE_BAND - .1, .7]) for (const y of [ceilingY - CORNICE_DROP, ceilingY + .01])
          corners.push(new THREE.Vector3(point.x - dz / length * d, y, point.z + dx / length * d));
        structureBoxes.push(new THREE.Box3().setFromPoints(corners));
      }
    }
    const structure = planCeilingStructure(leftEdge, rightWallX, backWallZ, FRONT_GLASS_Z,
      ceilingY, clearAnchors, serviceBoxes, scene.hasStep ? { x: scene.stepX, depth: scene.stepDepth } : undefined,
      wantsCeilingCornice ? CORNICE_WALL_GAP + CORNICE_BAND : 0, structureBoxes);
    installCeilingStructure(scene.scene, structure, refresh);
    installCeilingLuminaires(scene.scene, clearAnchors, refresh);
  }

  // --- Store Clerk (billboard sprite) ---
  // Her nav grid is built from the same ground-plan rectangles the layout
  // validator checks, plus the architecture the validator doesn't see as
  // fixtures: the exact counter band/inner island (from the built counter
  // geometry — the static counter-band config footprints trim their mitred
  // corners, which would read as fake walk-through gaps here, so they're
  // excluded in favour of the exact ones), the vestibule chamber, and the
  // stepped back corner.
  const entranceClerkNav = scene.entrance.getClerkNav();
  scene.clerkNavRects = [
    ...scene.nrRuns.filter(r => r.cols > 0).map(r => ({ label: `shelving:new-release-${r.startCol}`,
      kind: 'shelving' as const, cx: r.x + Math.sin(r.yaw) * NR_RUN_DEPTH / 2,
      cz: r.z + Math.cos(r.yaw) * NR_RUN_DEPTH / 2, w: r.length + .08, d: NR_RUN_DEPTH, yaw: r.yaw, clearance: .3 })),
    ...fixtureFootprints.filter(f => !f.label.startsWith('structure:counter-band')),
    ...scene.plan.getUnitFootprints(),
    // She may hug her own counter tighter than floor fixtures — the band's
    // 2.2 ft walk-through gap must stay wider than two clearance radii.
    ...(entranceClerkNav?.footprints ?? []).map(f =>
      f.label.startsWith('structure:counter-') ? { ...f, clearance: 0.5 } : f),
  ];
  {
    const rightEdge = STORE_CENTER_X + storeWidth / 2;
    if (scene.stepDepth > 0 && rightEdge - scene.stepX > 0) {
      scene.clerkNavRects.push({
        label: 'structure:stepped-corner', kind: 'structure',
        cx: (scene.stepX + rightEdge) / 2, cz: backWallZ + scene.stepDepth / 2,
        w: rightEdge - scene.stepX, d: scene.stepDepth, yaw: 0,
      } as NavRect);
    }
  }
  scene.clerkNavGrid = new ClerkNavGrid(
    { minX: STORE_CENTER_X - storeWidth / 2, maxX: STORE_CENTER_X + storeWidth / 2, minZ: backWallZ, maxZ: FRONT_GLASS_Z },
    scene.clerkNavRects,
    // Wall margin > clearance: the back/right walls carry the New Releases
    // shelving, which has no floor footprint of its own.
    { cellSize: 0.5, clearance: 0.8, wallMargin: 1.7 },
  );

  // Baked floor AO (docs/lightmap-pipeline.md Phase 1): project the same
  // ground-plan rectangles the clerk nav just consumed into the carpet's
  // aoMap — geometry-only, so no sun reroll / theme / day-night change
  // ever invalidates it. The vestibule chamber rect is excluded: it
  // represents a walkable glass box, not a solid base.
  if (scene.floorMat) {
    scene.floorAOTex?.dispose();
    scene.floorAOTex = bakeFloorAO(
      [...scene.clerkNavRects.filter(f => !(f.label ?? '').includes('vestibule')),
        ...scene.nrRuns.map(r => ({ label: 'wall-shelf', cx: r.x + Math.sin(r.yaw) * .65,
          cz: r.z + Math.cos(r.yaw) * .65, w: r.length, d: 1.3, yaw: r.yaw }))],
      { minX: STORE_CENTER_X - storeWidth / 2, maxX: STORE_CENTER_X + storeWidth / 2, minZ: backWallZ, maxZ: FRONT_GLASS_Z },
    );
    scene.floorMat.aoMap = scene.floorAOTex;
    scene.floorMat.aoMapIntensity = 0.85;
    scene.floorMat.needsUpdate = true;
    applyFrontTileAO(scene.scene, scene.floorAOTex, 0.85);
  }
  // Wall-shelf stocking spots (back + right new-release walls) so her
  // destinations aren't limited to freestanding fixtures (#50) — placed
  // within reach of the wall shelves, facing them.
  const clerkWallZ = scene.plan.backWallZ + 2.2;
  const clerkHalfW = scene.plan.getStoreWidth() / 2 - 2.4;
  for (const fx of [-0.6, -0.2, 0.2, 0.6]) {
    clerkFloorDests.push({
      x: STORE_CENTER_X + fx * clerkHalfW, z: clerkWallZ,
      yaw: Math.PI, kind: 'wall', key: `wall:back:${fx}`,
    });
  }
  for (const fz of [0.25, 0.55]) {
    clerkFloorDests.push({
      x: STORE_CENTER_X + clerkHalfW, z: scene.plan.backWallZ * fz,
      yaw: Math.PI / 2, kind: 'wall', key: `wall:right:${fz}`,
    });
  }
  // Opening day (#41): no stock, no staff. The empty shell is a store that has
  // not taken delivery yet — a clerk working the floor of it reads as a bug,
  // and she has nothing to stock, recommend or check out (owner call
  // 2026-08-09). She arrives with the first shipment, i.e. with the very next
  // scene build, since a stocked store rebuilds this whole function.
  const storeHasStock = scene.libraries.some((lib) => lib.movies.length > 0)
    || scene.gameMovies.length > 0;
  // ...and some formats simply have no staff. The owner's mom-and-pop spec is
  // "No clerk for now" (GH #33) — a one-person shop where the owner is out the
  // back, not a floor with a roaming employee on it. Everything that reaches
  // for her already does so optionally (`scene.clerk?.`), and the shelf clasps
  // that summon her are gated on the same format below.
  if (storeHasStock && activeStoreFormat().clerk) {
    const clerk = new StoreClerk(scene.plan, clerkFloorDests, scene.shelvingUnits, {
      // Only offer to chat while the player is free-roaming the floor.
      isAvailable: () => scene.mode === 'walk-around',
      getMovies: () => {
        const map = new Map<string, Movie>();
        scene.libraries.forEach((lib) => lib.movies.forEach((m) => map.set(m.id, m)));
        return Array.from(map.values());
      },
      getLocalContext: () => scene.localRecommendPool(),
      inHeadset: () => scene.renderer.xr.isPresenting,
      onShowMovie: (movie) => scene.leadTo(movie),
      // "Order it for me": the clerk-dialog twin of the inspect-view request
      // press — the shared orderTitle flow, with her toast muted because
      // she's already talking to you in the dialog.
      onRequest: async (movie) => {
        const ok = await scene.orderTitle(movie, { clerkLine: false });
        if (ok) scene.onConsoleLog(`[Clerk] Ordered "${movie.title}" through Jellyseerr.`, 'system');
        return ok;
      },
      // Route through main.ts's openSearch() so ui.isSearchOpen is set and Back
      // can close it; the bare enterSearchMode() fallback is for hosts that
      // wire no handler (the harness), where a stuck dock is harmless.
      onSearch: () => (scene.onOpenSearch ? scene.onOpenSearch() : scene.enterSearchMode()),
      onLog: (msg) => scene.onConsoleLog(msg, 'system'),
      onBlip: () => retailAudio.playBoxPickup(),
    },
    scene.clerkNavGrid,
    entranceClerkNav
      ? { register: entranceClerkNav.register, terminals: entranceClerkNav.terminals }
      : null);
    // AO-excluded: she's a billboard sprite + blob-shadow plane — screen-space
    // AO on a flat sprite is a halo artifact, and excluding her means her
    // roaming never invalidates the frozen AO term (see the GTAO wrapper).
    // aoBlendMask: also knock the AO *blend* out of her pixels each frame, or
    // the shelf shadows behind her get multiplied straight across the sprite.
    clerk.group.userData.excludeFromSSAO = true;
    clerk.group.userData.aoBlendMask = true;
    scene.scene.add(clerk.group);
    scene.clerk = clerk;
  }
  if (storeHasStock) installStoreCustomers(scene);

  // --- Dynamic Store Signage system ---
  const getLineGenreName = (lineId: number): string => {
    const lineUnits = scene.plan.shelvingUnits.filter(u => u.lineId === lineId);
    if (lineUnits.length === 0) return 'MOVIES';
    const firstUnit = lineUnits[0];
    const firstOwner = scene.plan.faceOwner(firstUnit,'front');
    const lib = scene.libraries[firstOwner.libraryIdx];
    if (!lib) return 'MOVIES';
    const layout = scene.plan.layoutFor(firstOwner.libraryIdx);
    if (!layout.categorized) {
      return lib.name;
    }
    const labels: string[] = [];
    lineUnits.forEach(u => {
      (['front', 'back'] as const).forEach(side => {
        // Labels are keyed by GLOBAL section index; each unit face holds one
        // entry block = UNIT_SECTIONS sections (see StorePlan.blockIndexOf).
        const owner = scene.plan.faceOwner(u,side);
        const block = owner.block;
        const faceLayout = scene.plan.layoutFor(owner.libraryIdx);
        for (let s = 0; s < UNIT_SECTIONS; s++) {
          const label = faceLayout.sectionLabels.get(String(block * UNIT_SECTIONS + s));
          if (label) labels.push(label);
        }
      });
    });
    if (labels.length === 0) return lib.name;
    const counts = new Map<string, number>();
    labels.forEach(l => counts.set(l, (counts.get(l) ?? 0) + 1));
    let bestLabel = labels[0];
    let maxCount = 0;
    counts.forEach((count, label) => {
      if (count > maxCount) {
        maxCount = count;
        bestLabel = label;
      }
    });
    return bestLabel;
  };

  // Each hanging sign turns its broad face toward the middle of the checkout
  // counter (centreline x=11, z=deskApexZ) so a customer standing at the
  // register reads every aisle sign head-on.
  const counterMidZ = scene.deskApexZ();
  // ...on the formats that hang an overhead wayfinding programme at all
  // (StoreFormatSpec.overheadSignage). The panel y is a chain-ceiling number;
  // under a 9 ft lid the original overhead programme built into
  // the roof void — and a shop four aisles wide has its unit signboards to say
  // what each run holds (GH #114). Empty list: nothing to place, nothing to
  // tally, no genre pass over the shelving lines.
  const ceilingSlots: SignSlot[] = [];
  if (activeStoreFormat().overheadSignage) {
    const lineIds = Array.from(new Set(scene.plan.shelvingUnits.map(u => u.lineId)));
    lineIds.forEach(lineId => {
      const lineUnits = scene.plan.shelvingUnits.filter(u => u.lineId === lineId);
      const xCenterAvg = lineUnits.reduce((sum, u) => sum + u.xCenter, 0) / lineUnits.length;
      const zCenterAvg = lineUnits.reduce((sum, u) => sum + scene.plan.aisleZCenter(u), 0) / lineUnits.length;
      const genreName = getLineGenreName(lineId);
      ceilingSlots.push({
        id: `ceiling-nav-line-${lineId}`,
        category: 'ceiling-nav',
        pos: new THREE.Vector3(xCenterAvg, 9.75, zCenterAvg),
        yaw: Math.atan2(STORE_CENTER_X - xCenterAvg, counterMidZ - zCenterAvg),
        genreName,
        ceilingY: pointInSoffit(xCenterAvg, zCenterAvg, soffitPoly) ? frontSoffitY(ceilingY) : ceilingY
      });
    });
    // GAMES wedge (owner, 2026-08-09): the games department gets its own
    // ceiling-nav hanger, centered over the game-section units (slotted
    // fixtures are installed earlier in this same build pass).
    const gameUnits = scene.slottedFixtures.filter(f => f.placement?.id?.startsWith('game-section'));
    if (gameUnits.length) {
      const gx = gameUnits.reduce((s, f) => s + f.placement.position.x, 0) / gameUnits.length;
      const gz = gameUnits.reduce((s, f) => s + f.placement.position.z, 0) / gameUnits.length;
      ceilingSlots.push({
        id: 'ceiling-nav-games-dept',
        category: 'ceiling-nav',
        pos: new THREE.Vector3(gx, 9.75, gz),
        yaw: Math.atan2(STORE_CENTER_X - gx, counterMidZ - gz),
        ceilingY: pointInSoffit(gx, gz, soffitPoly) ? frontSoffitY(ceilingY) : ceilingY,
        genreName: 'GAMES'
      });
    }
  }

  const signageSlots: SignSlot[] = [
    ...ceilingSlots,
    ...scene.entrance.getSignAnchors(),
    ...(activeStoreFormat().newReleasesWall ? [
      {
        id: 'wall-newrelease-back-left',
        category: 'wall-newrelease',
        pos: new THREE.Vector3((scene.nrBackLeftX + scene.stepX) / 2, 9.4, backWallZ),
        yaw: 0,
        length: scene.stepX - scene.nrBackLeftX,
        localZ: 0.08,
        fit: true // bounded left by the window-corner sliver, right by the step jut
      },
      {
        id: 'wall-newrelease-back-right',
        category: 'wall-newrelease',
        pos: new THREE.Vector3((scene.stepX + scene.nrBackRightEdgeX) / 2, 9.4, stepWallZ),
        yaw: 0,
        length: scene.nrBackRightEdgeX - scene.stepX,
        localZ: 0.08,
        fit: true // short stepped-front run bounded by the corner jut and right wall
      },
      {
        // #41 back-wall coverage: the connector wall of the stepped corner
        // (runs in Z at stepX, faces -X — same face its shelf run uses) had
        // shelving but no sign band. Same slot mechanics as the other two
        // back-wall runs; short length takes the fitted single-sign fallback.
        id: 'wall-newrelease-back-step',
        category: 'wall-newrelease',
        pos: new THREE.Vector3(scene.stepX, 9.4, midStepZ),
        yaw: -Math.PI / 2,
        length: scene.stepDepth,
        localZ: 0.08,
        fit: true // bounded by the two corners of the notch
      },
    ] : []),
    // The LEFT-wall run — the start of the New Releases ribbon. Position/
    // extent line up with the actual left-wall shelving (adaptive column
    // count, same X/Z/rotation used for its movie-box placement). No slot
    // at all when the side ribbon claimed the wall and the unit wasn't
    // built.
    ...(scene.nrLeftWallCols > 0 ? [{
      id: 'wall-newrelease-left-wall',
      category: 'wall-newrelease',
      pos: new THREE.Vector3(getActiveTheme().id==='bb-2000' ? STORE_CENTER_X-storeWidth/2+.06 : leftWallXCenter, 9.4, leftWallZCenter),
      yaw: Math.PI / 2,
      length: leftWallShelfWidth,
      localZ: 0.1
    }] : []),
    // Pin 194: the 2000 star programme continues onto the right wall too.
    ...(getActiveTheme().id === 'bb-2000' ? scene.nrRuns.filter(run=>run.yaw < -1 && run.x > STORE_CENTER_X + storeWidth/2 - 2 && run.cols > 0).map(run=>({
      id: 'wall-newrelease-right-wall', category: 'wall-newrelease',
      pos: new THREE.Vector3(STORE_CENTER_X+storeWidth/2-.06,9.4,run.z), yaw:run.yaw,length:run.length,localZ:.1
    })) : []),
    // (The red "$3 RENTAL / 2 EVENING NEW RELEASE" card that used to hang
    // here, in front of the New Releases back wall over the floor displays,
    // was removed entirely by owner request — GH #2. The slot construction
    // and its catalog entry are gone too, not just nulled in signage-config.)
    //
    // The yellow "INCREDIBLE VALUES / PREVIOUSLY VIEWED MOVIES" card
    // over the bargain bin (our previously-viewed tub). The bin RESOLVES its
    // own position at build time (relativeToBackWall + clamp — see
    // bargain-bin.ts), so read the built fixture's footprint, not the raw
    // config placement. Under the cash-wrap soffit the wires shorten to the
    // dropped lid instead of stabbing through it.
    ...(() => {
      // Same overhead-programme gate as the ceiling-nav slots above (GH #114).
      // Belt and braces today — the bin is a floor display, so a format with no
      // overhead signage has none of those either — but the two are separate
      // questions and a future format may answer them differently.
      if (!activeStoreFormat().overheadSignage) return [] as SignSlot[];
      const bin = fixtureFootprints.find(f => f.label.startsWith('fixture:bargain-bin'));
      if (!bin) return [] as SignSlot[];
      const underSoffit = pointInSoffit(bin.cx, bin.cz, soffitPoly);
      const hangCeil = underSoffit ? frontSoffitY(ceilingY) : ceilingY;
      return [{
        id: 'promo-previously-viewed',
        category: 'ceiling-promo',
        pos: new THREE.Vector3(bin.cx, hangCeil - 4.0, bin.cz),
        yaw: 0,
        ceilingY: hangCeil
      }] as SignSlot[];
    })()
  ];

  buildSignage(scene.fixtureContext(), signageSlots, scene.activeSignageObjects);

  // bb-1990 store fabric: the blue/yellow wall stripe riding near the top of
  // EVERY wall of the sales floor (see wall-stripe-1990.ts) — it reads the
  // room's own wall line, not the wall-bay slot set. Pure paint on a plain
  // wall; no lettering competes with it on this theme. No-ops on every other
  // theme.
  buildWallStripe1990(scene);

  // 1993 checkout dressing — VFD pole display, balloons, HOT PIX boxes,
  // receipt printer, hurricane standee, RENT A GAME card display (see
  // fixtures/counter-props-93.ts). After buildSignage: its group registers in
  // activeSignageObjects, which buildSignage clears at ITS start.
  // Chain counter furniture, so a format can decline the lot of it
  // (StoreFormatSpec.counterDressing) — and mom-and-pop must, since half of
  // this dressing anchors to a walk-in band its standalone desk doesn't have.
  if (activeStoreFormat().counterDressing) buildCounterProps93(scene);

  // 1993 storefront dressing — QUIK DROP window vinyl, RETURN BY MIDNIGHT
  // posters, letterboard hours sign, EAS pedestals (see
  // fixtures/storefront-dressing-93.ts).
  buildStorefrontDressing93(scene);

  // Era campaign banner on the front glass (bb-2000 theme; sign-lab pilot —
  // see fixtures/storefront-campaign-poster.ts).
  buildStorefrontCampaignPoster(scene);

  // The camera the library-select "security cam" view shoots from (see
  // fixtures/security-camera-93.ts). Mounts to the dropped soffit lid when
  // its spot falls under the cash-wrap soffit.
  buildSecurityCamera93(scene, (px, pz) =>
    pointInSoffit(px, pz, soffitPoly) ? frontSoffitY(ceilingY) : ceilingY);

  // MEMBERSHIP SERVICES die-cut oval over the counter's entrance wing (see
  // fixtures/membership-oval-hanger.ts) — same soffit-aware hang height, and
  // the same overhead-programme gate as the ceiling-nav signs: a corporate
  // membership kit on two monofilaments is the definition of chain overhead
  // furniture (GH #114). The security camera just above is NOT gated: a camera
  // bolted to the ceiling is store hardware rather than dressing, and the
  // library-select vantage is borrowed from it.
  if (activeStoreFormat().overheadSignage) {
    const hangCeilingAt = (px: number, pz: number) =>
      pointInSoffit(px, pz, soffitPoly) ? frontSoffitY(ceilingY) : ceilingY;
    buildMembershipOvalHanger(scene, hangCeilingAt);
    // RENTING IS BETTER THAN EVER ceiling cards over the front end of the two
    // shelf rows flanking the centre walkway (see fixtures/renting-better-hanger.ts)
    // — 2010 kit only, never over open floor, same soffit-aware tie-off.
    buildRentingBetterHangers(scene, hangCeilingAt);
  }

  // (The 2006 MOVIES IN THE MIDDLE / 99c two-tier hanger was wired over the
  // centre walkway here on 2026-08-02 and UNWIRED the same day: the owner saw
  // it in situ and called it "placed too high ... I don't think we need to
  // place this anywhere in the store as of now". The asset stays approved and
  // on disk (public/user-assets/fixtures/movies-middle-99-hanger/, with its
  // NOTES.md measurements); only the store placement is withdrawn. Re-wiring it
  // means restoring fixtures/movies-middle-hanger.ts from git history — see
  // commit df0a9ee — and deciding a lower hang height first.)

  // 2004-2008 REWARDS-relaunch JOIN TODAY riser cards, clipped to every
  // entrance-facing aisle-run end cap an endcap didn't claim (see
  // fixtures/join-today-rewards-riser.ts). The endcap reservation set is the
  // same one buildAisleShelving used to suppress those runs' front caps.
  buildJoinTodayRewardsRisers(scene, endcapHostLineIds);

  // 2007 SUMMER campaign shelf-edge talker, clipped into every aisle-shelf
  // label channel (see fixtures/summer-sequels-shelf-strip.ts). Double-gated:
  // the 2008 pop period AND the summer months on the promo calendar.
  buildSummerSequelsShelfStrips(scene);

  // 2008 games-bay promo pair — "what's NEW" pylon at each game run's aisle
  // mouth plus the "GAME RENTALS 2 for $10" shelf-edge strip (see
  // fixtures/game-rentals-2for10-signs.ts), and the 2009 pre-owned/pre-order
  // slat boards on the department's outward panel (see
  // fixtures/preowned-preorder-games-signs.ts). Both stand down when the VIDEO
  // GAMES department didn't build.
  buildGameRentals2For10Signs(scene);
  buildPreownedPreorderGamesSigns(scene);

  // Every sign in the store is now built; check none of them will read as
  // self-lit. A sign that skips receiveShadow keeps full brightness while the
  // fixture face behind it goes dark, which looks like the card is GLOWING —
  // and only on the faces the room's lights miss, so it is easy to ship
  // without noticing (it took a user report on the bargain bins and the floor
  // collection displays). Warn loudly rather than silently glow.
  if (import.meta.env.DEV) {
    const report = auditStoreMaterials(scene.scene);
    if (report.problems.length) console.warn('[materials]', report.problems);
  }
  const signProblems = auditSignMeshes(scene.scene);
  if (signProblems.length) {
    console.warn(`[signage] ${signProblems.length} sign(s) will read as self-lit:\n  ${signProblems.join('\n  ')}`);
  }

  // NOTE: this used to end by overwriting scene.environment with a PMREM of a
  // flat canvas gradient — which silently discarded the RoomEnvironment IBL set
  // up in initThree() and left the whole room lit by a featureless gradient (no
  // color bleed, no directional ambient, gradient-only reflections). The real
  // environment is now baked from the store itself in bakeEnvironment(), called
  // from the constructor once the scene exists.
}

/** What indoor-sun.ts has to know: the walls, the side windows and what hangs in them. */
function sunlitRoom(scene: StoreScene, storeWidth: number): SunlitRoom {
  const left = STORE_CENTER_X - storeWidth / 2, right = STORE_CENTER_X + storeWidth / 2;
  const ribbon = scene.sideRibbon;
  const at = new THREE.Vector3();
  const posters: SunlitRoom['posters'] = [];
  for (const { anchor, width, height } of scene.posterMarqueeFrames) {
    anchor.updateWorldMatrix(true, false);
    at.setFromMatrixPosition(anchor.matrixWorld);
    if (Math.min(at.x - left, right - at.x) > 1) continue; // in the front windows
    posters.push({ wall: at.x - left < 1 ? 'left' : 'right', z: at.z, y: at.y, width, height });
  }
  return {
    left, right, back: scene.backWallZ, front: FRONT_GLASS_Z, roof: scene.ceilingY + .8, posters,
    // Glass between the frame's own rails, above the knee wall (createWindowSection).
    windows: ribbon && { from: ribbon.backZ, to: ribbon.frontZ, sill: 2.2, head: WINDOW_HEAD_Y - .2, pane: SIDE_RIBBON_PANE_W },
  };
}

export function validateStoreLayout(scene: StoreScene, fixtureFootprints: Footprint[], storeWidth: number, backWallZ: number) {
  const bounds = {
    minX: STORE_CENTER_X - storeWidth / 2,
    maxX: STORE_CENTER_X + storeWidth / 2,
    minZ: backWallZ,
    maxZ: FRONT_GLASS_Z, // front glass
  };
  const footprints = [...fixtureFootprints, ...scene.plan.getUnitFootprints()];
  const violations = validateLayout(footprints, bounds);
  violations.forEach((v) => {
    const pair = v.b ? ` <-> ${v.b}` : '';
    const line = `[layout] ${v.severity.toUpperCase()} ${v.a}${pair}: ${v.message}`;
    if (v.severity === 'error') console.error(line);
    else console.warn(line);
  });
  (window as any).__layoutViolations = violations;
}

function ceilingCornicePoints(scene: StoreScene, storeWidth: number, backWallZ: number) {
  // The cornice keeps a 2 ft standoff from every wall (and from the stepped
  // corner and the vestibule glass, below) so the chrome body floats clear
  // of the shell instead of touching or clipping it. Shared with the
  // ceiling tile/troffer grid (buildStore) so tiles stay clear of this
  // whole intrusion — see CORNICE_WALL_GAP/CORNICE_BAND.
  const WALL_GAP = CORNICE_WALL_GAP;
  const wallLeft = STORE_CENTER_X - storeWidth / 2;
  const wallRight = STORE_CENTER_X + storeWidth / 2;
  const wallFront = FRONT_GLASS_Z;
  const leftEdge = wallLeft + WALL_GAP;
  const rightEdge = wallRight - WALL_GAP;
  const zFront = wallFront - WALL_GAP;
  const zBack = backWallZ + WALL_GAP;
  const band = CORNICE_BAND; // horizontal depth of the cornice
  // The baseline is the old mirror seat, including the stepped wall and
  // shared soffit endpoints. One CLOSED fitted section now makes both parts.
  const sx = scene.hasStep ? scene.stepX - WALL_GAP : rightEdge;
  const sz = zBack + scene.stepDepth;
  const connect = soffitConnectHalf(scene.storefrontSpec, storeWidth, WALL_GAP);
  const plan = [
    {x: STORE_CENTER_X-connect, z:zFront-band},
    {x:leftEdge+band,z:zFront-band},
    ...(scene.plan.clubhouse ? [
      // The fitted cornice caps the dropped soffit edge. The clubhouse
      // meets the lid below it; adjacent wall shelves share this ceiling.
      {x:leftEdge+band,z:backWallZ+19},
      {x:wallLeft+9,z:backWallZ+19},
      {x:wallLeft+19,z:backWallZ+9},
      {x:wallLeft+19,z:zBack+band},
    ] : [{x:leftEdge+band,z:zBack+band}]),
    {x:sx-band,z:zBack+band},
  ];
  if(scene.hasStep) plan.push({x:sx-band,z:sz+band},{x:rightEdge-band,z:sz+band});
  plan.push({x:rightEdge-band,z:zFront-band},{x:STORE_CENTER_X+connect,z:zFront-band});
  const soffit = frontSoffitPolygon(scene.storefrontSpec,storeWidth,WALL_GAP,band);
  plan.push(...soffit.slice(1,-1).reverse());
  return plan;
}

export function buildCeilingFrame(scene: StoreScene, storeWidth: number, backWallZ: number) {
  const ceilY = scene.ceilingY, drop = CORNICE_DROP;
  const wallLeft = STORE_CENTER_X - storeWidth / 2;
  const wallRight = STORE_CENTER_X + storeWidth / 2;
  const wallFront = FRONT_GLASS_Z;
  const plan = ceilingCornicePoints(scene, storeWidth, backWallZ);
  const cornice = buildCornice(scene.scene,plan,ceilY,liveMirrorsAllowed(scene),reflectorTargetSize(scene.renderer),()=>{
    scene.renderer.shadowMap.needsUpdate=true; scene.requestRender();
  }, scene.nrBayLightAnchors);
  scene.shelves.push(cornice);

  // --- Prebaked warm up-glow where the cornice meets the gold walls ---
  // The cornice's wall-facing back side throws a static warm wash down the
  // back wall and right wall (these never change, so it is baked as additive
  // emissive geometry rather than a real light). Skipped on bb-1990: that
  // wall is white (themes.ts), not the amber-gold this wash was tuned for,
  // and the owner asked for the glow gone there outright (2026-08-03) — it
  // was also what hue-bent the wall stripe's blue toward mauve above ~8.9 ft
  // in an earlier version of that stripe (wall-stripe-1990.ts).
  if (getActiveTheme().id === 'bb-1990') return;
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 8;
  glowCanvas.height = 128;
  const gCtx = glowCanvas.getContext('2d')!;
  const gGrad = gCtx.createLinearGradient(0, 0, 0, 128);
  gGrad.addColorStop(0.0, 'rgba(255, 205, 120, 0.35)'); // faint warm gold at the cornice — the old
  gGrad.addColorStop(0.45, 'rgba(255, 180, 90, 0.14)'); // orange-red wash repainted the whole banana
  gGrad.addColorStop(1.0, 'rgba(255, 160, 70, 0.0)');   // wall band orange (reference-photo mismatch)
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 8, 128);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const glowMat = selfLit(new THREE.MeshBasicMaterial({
    map: glowTex, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, fog: false, side: THREE.FrontSide, toneMapped: false
  }), 'light-spill');
  const glowH = 2.2;                 // warm spill reaches ~2.2 ft down the wall (less diffuse)
  const glowTopY = ceilY - drop;     // top of the glow sits at the cornice underside
  const glowCenterY = glowTopY - glowH / 2;

  // Back wall glow (faces +Z) — glows live ON the walls, not on the
  // stood-off cornice line, so they use the raw wall coordinates.
  const backGlow = new THREE.Mesh(new THREE.PlaneGeometry(storeWidth, glowH), glowMat);
  backGlow.position.set(STORE_CENTER_X, glowCenterY, backWallZ + 0.06);
  scene.scene.add(backGlow);

  // Right wall glow (faces -X)
  const rightGlow = new THREE.Mesh(new THREE.PlaneGeometry(wallFront - backWallZ, glowH), glowMat);
  rightGlow.position.set(wallRight - 0.06, glowCenterY, (wallFront + backWallZ) / 2);
  rightGlow.rotation.y = -Math.PI / 2;
  scene.scene.add(rightGlow);

  // Left wall glow (faces +X) — mirrors the right-wall run. The left wall's
  // window ribbon sits below the cornice (the wall above the window head is
  // solid up to the ceiling), so the full-length cornice-height wash is
  // correct here just like on the right wall.
  const leftGlow = new THREE.Mesh(new THREE.PlaneGeometry(wallFront - backWallZ, glowH), glowMat);
  leftGlow.position.set(wallLeft + 0.06, glowCenterY, (wallFront + backWallZ) / 2);
  leftGlow.rotation.y = Math.PI / 2;
  scene.scene.add(leftGlow);
}

export function buildMarqueeBulbs(scene: StoreScene, storeWidth: number, backWallZ: number) {
  const bulbsSetting = localStorage.getItem('bb_marquee_bulbs');
  const bulbsEnabled = bulbsSetting === null ? true : bulbsSetting === '1'; // default ON
  const quality = reelSetting('bb_quality') || 'high';
  if (!bulbsEnabled || quality === 'low') {
    scene.marqueeBulbsMesh = null;
    return;
  }

  // Mount the chase on the same fitted rim as the cornice, including the
  // true stepped-wall turns and the joined soffit peak. The old independent
  // path cut diagonally across the notch and buried bulbs in the rolled lip.
  const bulbY = scene.ceilingY - CORNICE_DROP + 0.10;
  const bulbSpacing = 0.5;
  const bulbRadius = 0.045;
  const spots: THREE.Vector3[] = [];
  const rotations: THREE.Quaternion[] = [];
  const addLine = (from: THREE.Vector3, to: THREE.Vector3, normal: THREE.Vector3) => {
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    const count = Math.max(2, Math.round(from.distanceTo(to) / bulbSpacing));
    for (let i = 0; i < count; i++) {
      spots.push(from.clone().lerp(to, (i + 0.5) / count));
      rotations.push(rotation);
    }
  };
  const rim = corniceOffset(ceilingCornicePoints(scene, storeWidth, backWallZ), 0.12);
  for (let i = 0; i < rim.length; i++) {
    const a = rim[i], b = rim[(i + 1) % rim.length];
    addLine(new THREE.Vector3(a.x, bulbY, a.z), new THREE.Vector3(b.x, bulbY, b.z),
      new THREE.Vector3(-(b.z-a.z), 0, b.x-a.x).normalize());
  }

  // Window poster frames: a bulb ring around each poster's rectangle, in the
  // poster's own world plane (front window posters face -Z, left window
  // posters face +X — decomposing each anchor's matrixWorld handles both
  // without special-casing which wall it's on).
  const framePos = new THREE.Vector3();
  const frameQuat = new THREE.Quaternion();
  const frameScale = new THREE.Vector3();
  for (const frame of scene.posterMarqueeFrames) {
    frame.anchor.updateWorldMatrix(true, false);
    frame.anchor.matrixWorld.decompose(framePos, frameQuat, frameScale);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(frameQuat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(frameQuat);
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(frameQuat);
    const hw = frame.width / 2;
    const hh = frame.height / 2;
    const center = framePos.clone().addScaledVector(normal, 0.16); // sit proud of the frame bars (depth 0.22)
    const tl = center.clone().addScaledVector(right, -hw).addScaledVector(up, hh);
    const tr = center.clone().addScaledVector(right, hw).addScaledVector(up, hh);
    const bl = center.clone().addScaledVector(right, -hw).addScaledVector(up, -hh);
    const br = center.clone().addScaledVector(right, hw).addScaledVector(up, -hh);
    addLine(tl, tr, normal);
    addLine(tr, br, normal);
    addLine(br, bl, normal);
    addLine(bl, tl, normal);
  }

  if (spots.length === 0) return;

  // Nine hundred bulbs of a pixel or two. The modelled lamp below has 280
  // triangles, a quarter of everything a phone drew; a plain bead has 20.
  const plain = mobileStoreActive();
  const bulbGeo = plain ? new THREE.SphereGeometry(bulbRadius, 5, 3) : new THREE.SphereGeometry(bulbRadius, 8, 6);
  const bulbMat = selfLit(new THREE.MeshStandardMaterial({
    color: 0x20140a,
    emissive: new THREE.Color(0xffd9a0),
    emissiveIntensity: 3.2, // above the bloom threshold (2.0) so lit bulbs actually glow
    roughness: 0.4,
    metalness: 0.0,
  }), 'light-source');
  // Patch in emissive * instanceColor: vanilla three.js only multiplies the
  // diffuse color by instanceColor, which would be invisible on a material
  // this emissive-dominant. vColor is the varying three.js already declares
  // for USE_INSTANCING_COLOR (see color_fragment.glsl.js) — no extra uniform
  // or attribute needed.
  bulbMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
totalEmissiveRadiance *= vColor.rgb;
#endif`
    );
  };

  const mesh = new THREE.InstancedMesh(bulbGeo, bulbMat, spots.length);
  mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false; // instances span the whole store perimeter
  mesh.name = 'marqueeBulbs'; // T13 marker (debugging/tests; not read at runtime)

  const m4 = new THREE.Matrix4();
  spots.forEach((pos, i) => {
    m4.compose(pos, rotations[i], new THREE.Vector3(1, 1, 1));
    mesh.setMatrixAt(i, m4);
  });
  mesh.instanceMatrix.needsUpdate = true;

  const colorArr = new Float32Array(spots.length * 3);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(colorArr, 3);

  scene.scene.add(mesh);
  scene.marqueeBulbsMesh = mesh;
  if (!plain) installMarqueeModel(mesh, () => scene.requestRender());

  const anim = (localStorage.getItem('bb_marquee_anim') || 'steady') as 'off' | 'steady' | 'chase';
  scene.setMarqueeAnimMode(anim);
}

export function setMarqueeAnimMode(scene: StoreScene, mode: 'off' | 'steady' | 'chase'): void {
  scene.marqueeAnimMode = mode;
  const mesh = scene.marqueeBulbsMesh;
  if (!mesh || !mesh.instanceColor) return;
  const arr = mesh.instanceColor.array as Float32Array;
  if (mode === 'off') {
    arr.fill(0.12);
  } else if (mode === 'steady') {
    arr.fill(1.0);
  } else {
    scene.marqueeChaseStep = 0;
    scene.marqueeLastChaseUpdate = 0;
    for (let i = 0; i < mesh.count; i++) {
      const on = (i % 3) === 0;
      const v = on ? 1.0 : 0.15;
      arr[i * 3] = v; arr[i * 3 + 1] = v; arr[i * 3 + 2] = v;
    }
  }
  mesh.instanceColor.needsUpdate = true;
  scene.requestRender(); // one-shot: reflect the settings change immediately
}

export function updateMarqueeBulbs(scene: StoreScene, timeMs: number): void {
  const mesh = scene.marqueeBulbsMesh;
  if (!mesh || !mesh.instanceColor || scene.marqueeAnimMode !== 'chase') return;
  if (timeMs - scene.marqueeLastChaseUpdate < 150) return;
  scene.marqueeLastChaseUpdate = timeMs;
  scene.marqueeChaseStep = (scene.marqueeChaseStep + 1) % 3;
  const arr = mesh.instanceColor.array as Float32Array;
  for (let i = 0; i < mesh.count; i++) {
    const on = (i % 3) === scene.marqueeChaseStep;
    const v = on ? 1.0 : 0.15;
    arr[i * 3] = v; arr[i * 3 + 1] = v; arr[i * 3 + 2] = v;
  }
  mesh.instanceColor.needsUpdate = true;
}

// Actor-portrait wall + film-strip ribbon décor moved to wall-decor.ts (pin
// 052 rebuild, 2026-08-06): the old version here hardcoded a fixed poster/
// mural rectangle that clipped straight through the EXIT door and the side
// window ribbon. See wall-decor.ts for the replacement (real Jellyfin actor
// data, computed wall exclusion zones, high-ceiling-only gating).
