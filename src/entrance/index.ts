import { FRAME_REVEAL_DEPTH, FRAME_REVEAL_CENTER } from '../frame-reveal';
import { vestibuleLayout, vestibuleSide, vestibuleStraightSide, vestibuleBackHalf } from '../vestibule-layout.ts';
import { buildExitReturnCounter } from './exit-return-counter';
import { addInformationSign1990 } from './information-sign-1990';
import { buildWalkOffMats } from './walk-off-mats';
import { installCounterOfficeKit } from '../fixtures/counter-office-kit';
import { installPriceLabelGun } from '../fixtures/price-label-gun';
import { counterOfficeKitAnchor, priceLabelGunAnchor } from '../store-fixtures-config';
import { finishEquipmentSurfaces } from '../fixtures/equipment-surfaces';
import { disposeDetachedModel } from '../model-resources';
import { installHvacDiffusers } from '../hvac-diffuser-model';
import { selfLit } from '../material-lighting';
// Front entrance vestibule + walk-in checkout desk, modelled on the classic
// Entrance airlock. Self-contained fixture: owns the glazed chamber, the
// shield-pentagon counter, the desk CRT rental terminals (whose screen doubles
// as the live search terminal), and the rental bag the launch flourish drops
// movies into.
//
// T05 split this out of a single ~840-line entrance.ts into src/entrance/:
// doors.ts (door style variants), counter.ts (counter style/top variants),
// and this façade, which composes them and keeps its original public surface
// (bagMouthWorld, getSearchCameraPose(), dropIntoBag(), etc. — see
// three-scene.ts's call sites) unchanged so swapping StorefrontSpec doesn't
// ripple outward.
//
// Viewed from above (looking from outside, -Z into the store), the vestibule is
// a square box sitting against the front glass wall (Z = 15):
//
//                 store side (-Z)
//        +-----------------------------+   <- top wall = counter back (solid)
//        |              |              |
//   left |   EXIT       |   ENTRANCE   | right
//   door |  chamber     |   chamber    | door  ->  into store
//  (from |   (-X)       |    (+X)      |
//  store)|              |  glass       |
//        +--sl-[exit][entr]-sl---------+   <- front wall (Z = 15, street side)
//                 street side (+X = right when seen from outside)
//
//  - Front (street, +Z): the reference photo's composition — TWO full-glass
//    aluminum-framed doors separated by masonry in the gabled facade, with
//    a full-height sidelight ("sl") flanking each. Each door has its own
//    transom below a broad aluminum head. Other facades retain paired doors.
//    Exit leaf on the left (-X),
//    entrance leaf on the right (+X).
//  - A glass pane down the centre (X = cx) splits entrance (right) from exit
//    (left).
//  - Right wall (+X): a door from the entrance chamber on into the store.
//  - Left wall (-X): a door letting exiters step from the store into the chamber.
//  - Top wall (-Z): solid; it doubles as the back of the trapezoidal checkout
//    counter (white body, blue top, yellow pinstripe) that faces the store.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createGlassSurfaceNormalMap, createHvacVentTexture, useCheapMaterials } from '../canvas-textures';
import { getTubeMaskCanvas } from '../crt-tube';
import { makeCrtGlassMaterial, addVestibuleReflection } from '../glass-reflection';
import { assetUrl } from '../asset-url';
import { FixtureContext, StoreFixture } from '../fixtures';
import { getActiveTheme, themeKneeGoldHex } from '../themes';
import { mapWallSegmentUV, vestibuleHalfWidth } from '../store-layout';
import { facadeEntryGlazing, facadeStyle } from '../storefront-architecture';
import { vestibuleCeilingY } from '../ceiling-soffit';
import { WINDOW_HEAD_Y } from '../storefront-facade';
import { buildVestibuleDoor, updateVestibuleDoors, VestibuleDoor } from './doors';
import { counterMount, placeOnCounterMount } from './counter-mounts';
import { buildCheckoutCounter, ClerkStanding, CounterBandEdge, CounterFrame } from './counter';
import { buildCounterTv } from './counter-tv';
import { Footprint } from '../layout-validator';
import { CheckoutBag } from '../checkout-bag';
import { ReturnSlot } from './return-slot';
import { activeStoreFormat } from '../store-format';
import type { Movie } from '../jellyfin';
import { counterCrtPalette } from '../crt-theme';
import { brandString } from '../brand-pack';
import { APP_VERSION } from '../app-version';
import { textureArrayManager } from '../poster-textures';
import { counterMonitorAsset, counterMonitorUsesTubeEffects, terminalPictureDistance, fitTerminalPitch, posterShortfallLines } from '../counter-terminal';

// The title bar's right-hand version tag, built once.
const TERMINAL_VERSION = `v${APP_VERSION}`;

export class EntranceCheckout implements StoreFixture {
  // The counter's store-facing point Z (used by StoreScene to frame the checkout camera move).
  public deskApexZ = 2.0;
  // Where the launch flourish drops the chosen movie case.
  public bagMouthWorld: THREE.Vector3 | null = null;
  // The bag's rest spot on the counter top (its group origin) — the launch
  // flourish's exit choreography drags the bag off from here toward the door.
  public bagBaseWorld: THREE.Vector3 | null = null;
  // The bag group's rest yaw (bagSpine.rotY) — the checkout hand-carry blends
  // from this to the walk heading so the pick-up-to-carry turn is seamless.
  public bagRestYaw = 0;

  // Real inner-counter-top geometry, kept around so StoreScene can register a
  // 'counter-top' MountSurface (src/mount-surfaces.ts) off actual build()
  // output rather than a second hardcoded copy of these numbers. Populated by
  // build(); null until then.
  private counterModelReady: Promise<THREE.Group | null> = Promise.resolve(null);
  whenCounterModelReady() { return this.counterModelReady; }

  /** Re-seat complete terminal groups, including their live screen and dock. */
  seatCounterTerminals(model: THREE.Group): void {
    for (let i = 0; i < this.terminalStations.length; i++) {
      const mount = counterMount(model, `mount_terminal_${i}`);
      const station = this.ctx.scene.getObjectByName(`counter-terminal-station-${i}`);
      if (!mount || !station) continue;
      const housing = this.ctx.scene.getObjectByName(`counter-cash-housing-${i}`);
      placeOnCounterMount(station, mount, Number(housing?.userData.supportHeight ?? 0));
      station.getWorldPosition(this.terminalStations[i]);
      if (i === 0) {
        this.searchStationOrigin.copy(this.terminalStations[i]);
        this.searchStationRotY = mount.rotY;
      }
    }
    this.ctx.requestShadowRefresh();
    this.ctx.requestRender();
  }

  private counterTopInfo: {
    cx: number;
    topY: number;
    depth: number;
    frame: CounterFrame;
    spineAt: (u: number) => { x: number; z: number; rotY: number };
  } | null = null;

  // Anchor for a counter-top MountSurface at world-X `x` (defaults to the
  // counter's own centreline): real top height + spine z/rotY, straight from
  // counter.ts's build() output. Null until build() has run.
  //
  // World-X only makes sense on a counter that faces the store down −Z, which
  // is every shape but the side-wall desk (GH #116); the one prop pack that
  // passes an x is chain-only. Anything that must work on the desk asks
  // getCounterTopAnchorAt() for a point ALONG the counter instead.
  getCounterTopAnchor(x?: number): { x: number; y: number; z: number; rotY: number; depth: number } | null {
    if (!this.counterTopInfo) return null;
    return this.getCounterTopAnchorAt(x === undefined ? 0 : x - this.counterTopInfo.cx);
  }

  // Anchor on the counter top `u` feet ALONG the counter from its centre —
  // the shape- and orientation-independent form of the above.
  getCounterTopAnchorAt(u: number): { x: number; y: number; z: number; rotY: number; depth: number } | null {
    if (!this.counterTopInfo) return null;
    const { topY, depth, spineAt } = this.counterTopInfo;
    const s = spineAt(u);
    return { x: s.x, y: topY, z: s.z, rotY: s.rotY, depth };
  }

  // The counter's world frame (see CounterFrame): the centre of its
  // customer-facing face, the direction it runs, the direction into its body,
  // and the heading it faces. Every camera vantage, cursor anchor and walk
  // waypoint that used to pair `x = 11` with `deskApexZ` reads this instead,
  // which is what let the desk turn onto a side wall. Null until build().
  getCounterFrame(): CounterFrame | null {
    return this.counterTopInfo?.frame ?? null;
  }

  // The walk-in band's customer-facing faces (none on a standalone desk).
  // Null until build().
  private counterBand: { edges: CounterBandEdge[]; topY: number } | null = null;
  getCounterBand(): { edges: CounterBandEdge[]; topY: number } | null {
    return this.counterBand;
  }

  // Everything the clerk's navigation needs from the entrance architecture:
  // exact counter footprints (band + inner island, real walk-through gap kept
  // open), the whole vestibule chamber as one keep-out rect, and her work
  // spots (register + a standing spot at each rental terminal). Populated by
  // build(); null until then.
  private clerkNavInfo: {
    footprints: Footprint[];
    gate: Footprint[];
    register: ClerkStanding;
    terminals: ClerkStanding[];
  } | null = null;

  getClerkNav(): { footprints: Footprint[]; gate: Footprint[]; register: ClerkStanding; terminals: ClerkStanding[] } | null {
    return this.clerkNavInfo;
  }

  // Resolved vestibule chamber geometry (feet, world space) — the glass box's
  // extents, the centre divider, and the two store-side door lines. Published
  // so fixtures that must stand ON a door line (the EAS pedestals in
  // fixtures/storefront-dressing-93.ts) read the real doors instead of
  // re-deriving boxW/backZ/sideDoorZ from the storefront spec in another
  // module — the drift that put one pedestal of a "gate" in each chamber,
  // with the centre divider glass between them. Populated by build().
  private vestibuleInfo: {
    cx: number; xL: number; xR: number; frontZ: number; backZ: number;
    doorW: number; sideDoorZ: number; hasChamber: boolean;
  } | null = null;

  getVestibuleInfo(): {
    cx: number; xL: number; xR: number; frontZ: number; backZ: number;
    doorW: number; sideDoorZ: number; hasChamber: boolean;
  } | null {
    return this.vestibuleInfo;
  }

  // Soft-body checkout bag (src/checkout-bag.ts): a glossy white plastic
  // pillow-bag cloth sim that deforms around whatever dropIntoBag() puts in
  // it. Hidden and inert except during the checkout/exit flourish
  // (showBag/hideBag); it also sleeps itself the moment the plastic settles.
  private bag: CheckoutBag | null = null;
  // "RETURN TAPES HERE" chute on the counter band's in-store shoulder face,
  // just left of the walk-in door (bb-90s theme only — null otherwise). Owns
  // the drop-tapes-on-re-entry ritual.
  private returnSlot: ReturnSlot | null = null;
  private signAnchors: { id: string; pos: THREE.Vector3; yaw: number; category: string }[] = [];

  private group: THREE.Group | null = null;
  private terminalCanvas: HTMLCanvasElement | null = null;
  private terminalTex: THREE.CanvasTexture | null = null;
  private terminalLcdCanvas: HTMLCanvasElement | null = null;
  private terminalLcdTex: THREE.CanvasTexture | null = null;
  private terminalLines: string[] | null = null; // null = idle screen
  private terminalCursorOn = true;
  private terminalLastBlink = 0;
  // Which line gets the blinking cursor block; null = last line (legacy idle
  // behaviour). The diegetic search terminal pins this to the query line (0)
  // so the cursor doesn't wander down into the result list.
  private terminalCursorLine: number | null = null;
  private terminalHighlight?: number;

  // The station-0 monitor screen doubles as the live search terminal. Its
  // world transform (once the CRT model has loaded) lets the camera dock
  // right in front of it; searchStationOrigin is the station's world origin
  // (known synchronously, before the GLTF resolves) so a camera move can be
  // requested immediately even on a cold start.
  private searchScreenMesh: THREE.Mesh | null = null;
  private terminalGlass: THREE.MeshPhysicalMaterial | null = null;
  private searchStationOrigin = new THREE.Vector3();
  private searchStationRotY = 0;
  private doors: VestibuleDoor[] = [];
  private terminalStations: THREE.Vector3[] = [];

  // Fired on the frame a vestibule door starts opening for the player —
  // StoreScene rings the shop bell here (the walk-in "door entry" sound).
  public onDoorsOpen: (() => void) | null = null;

  constructor(private ctx: FixtureContext) {}

  build(): void {
    const group = new THREE.Group();
    this.group = group;
    this.ctx.scene.add(group);

    const spec = this.ctx.storefrontSpec;

    const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      // Glass must not shadow as an opaque slab — the sun patches on the carpet
      // have to come straight through the vestibule glazing.
      const isGlass = mat instanceof THREE.MeshPhysicalMaterial && mat.transparent;
      m.castShadow = !isGlass;
      m.receiveShadow = true;
      group.add(m);
      this.ctx.addCollider(m);
      // Only the solid panel is a collider.
      if (isGlass) addVestibuleReflection(m, group);
      return m;
    };

    // ----- Vestibule footprint -----
    const cx = 11.0;             // centred on the store
    const doorH = 7.0;
    const doorW = spec.doorWidth;
    // entryStyle 'storefront-door' (GH #110): no chamber at all — a real
    // small shop has a door in the front wall, not an airlock. See the branch
    // below and StoreFormatSpec.entryStyle.
    const hasChamber = spec.entryStyle === 'vestibule';
    // Entrance footprint width. DERIVED from vestibuleHalfWidth() rather than
    // re-stating its formula, because that function is what the facade's
    // entry opening, the storefront knee-wall gap and the baseline store
    // width are all sized from — and it is FORMAT-DRIVEN (a mom-and-pop's
    // chamber is a 4.6 ft lobby with one leaf, not a 9 ft airlock with two;
    // a storefront-door format has no chamber at all, just a door + jamb
    // reveal). A second copy of the formula here is exactly how the facade
    // and the entrance would drift apart on a new format.
    const boxW = hasChamber ? 2 * vestibuleHalfWidth(spec) - 0.4 : 2 * vestibuleHalfWidth(spec);
    const chamber = vestibuleLayout(spec);
    const boxDepth = chamber.depth;
    const frontZ = 15.0;         // street side (front glass wall)
    const backZ = frontZ - boxDepth; // store side (= counter back); == frontZ with no chamber
    const xL = cx - boxW / 2;    // -X (left) wall
    const xR = cx + boxW / 2;    // +X (right) wall
    // The chamber is capped at the cash-wrap soffit's height rather than
    // running the full height of the sales floor. A vestibule that opens
    // straight onto the 13.5 ft deck reads as a two-storey atrium — the doors
    // and their transom become a sliver at the bottom of a glass shaft. Capping
    // it puts the door head, transom and glazing head back into normal
    // storefront proportion, and taking the height from the soffit (rather than
    // a lower number of its own) means the front of the store carries ONE
    // dropped ceiling instead of two lids with a slot between them. Nothing is
    // left exposed outside: the facade's entry header already bricks in
    // everything above WINDOW_HEAD_Y + 0.15 (storefront-facade.ts).
    //
    // soffitCapY is that soffit height at the LIVE ceiling — on 'high' it
    // scales up right along with ceilingY, which used to carry the glass
    // transom up with it too. Real storefront glass doesn't grow with an
    // interior's ceiling height, and every extra foot of transom just
    // handed more of the entrance tower's exterior brick (which backs the
    // glass the whole way up — storefront-facade.ts's "solid face above
    // the entry") straight through to the sales floor (feedback/057:
    // "the yellow wall gives way to brick here... the vestibule should
    // never be this tall"). wallH now clamps to what the DEFAULT ceiling
    // height would produce, so the glass itself keeps a normal storefront
    // proportion no matter the preset; on a normal ceiling this clamp is a
    // no-op (soffitCapY already equals it) so today's look is unchanged.
    // The gap this opens up between the (now shorter) glass and the soffit
    // is closed by a solid, wall-colored capping soffit instead — see
    // "Solid soffit cap" below.
    const soffitCapY = vestibuleCeilingY(this.ctx.ceilingY);
    const wallH = Math.min(hasChamber ? soffitCapY - 1.5 : soffitCapY, WINDOW_HEAD_Y);
    const wallT = 0.12;          // glazing thickness

    // ----- Materials -----
    // Frame + glass match the store's storefront windows: charcoal (or gray,
    // per StorefrontSpec.frameColor) mullions, clear glossy glass (no blue
    // tint), with frame members on the same levels.
    // Theme-driven frame color (frameColorOverride) wins over the storefront
    // preset's frameColor when the active theme defines one — see StoreTheme.frameColorOverride.
    const resolvedFrameColor = getActiveTheme().frameColorOverride ?? spec.frameColor;
    const frameMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(resolvedFrameColor), roughness: 0.5, metalness: 0.8 });
    // A visitor looks through a closed box, not a flat window. Its outward
    // normals give us one front face from either direction. Tinting both
    // faces with the lit window material turned the counter grey, especially
    // under the public store's bright environment. Keep the tint just visible
    // here and let the separate reflection show the outline of the glass.
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xddf0ff, transparent: true, opacity: 0.006, side: THREE.FrontSide,
      roughness: 0.05, metalness: 0, envMapIntensity: 1.2,
      ...(useCheapMaterials() ? {} : { clearcoat: 0.4, clearcoatRoughness: 0.05, clearcoatNormalMap: createGlassSurfaceNormalMap(), clearcoatNormalScale: new THREE.Vector2(0.1, 0.1) }),
    });
    // Constant effective reflection strength across day/night display gains
    // (1.2 x the day gain 1.3) — the vestibule chamber runs full height, and
    // its fresnel-grazing panes overhead blew out white under night's 3.0 env
    // gain, reading as "the ceiling is way too bright". See
    // StoreScene.applyExteriorEnvClamp.
    glassMat.userData.envGainTarget = 1.56;
    const chrome = new THREE.MeshStandardMaterial({ color: 0xcfd4da, roughness: 0.2, metalness: 0.9 });
    const frameT = 0.2;          // frame member thickness (matches window frameThickness)
    const frameD = 0.3;          // frame member depth

    // A framed glazed wall matching the store windows: clear glossy glass with a
    // black border and vertical mullions (no mid-height waist rail — the glazing
    // reads as one clean pane, matching the real building). `gaps` are the
    // X-or-Z centres of door openings (full height up to doorH) left in the glass.
    // orient 'X' = wall runs along X at constant Z (fixed); 'Z' = runs along Z at
    // constant X.
    //
    // `opts` shape the FRONT wall into the reference photo's storefront
    // composition: `transomY` adds full-width transom rails at the door head
    // and at the glazing head (the band between them reads as the continuous
    // transom), keeps interior mullions door-height only (nothing interrupts
    // the transom glass), and `extraMullions` adds door-height posts that
    // delineate the narrow sidelights beside the door pair.
    const buildGlazedWall = (
      orient: 'X' | 'Z', fixed: number, s0: number, s1: number, gaps: number[],
      opts?: { transomY?: number; extraMullions?: number[]; splitTransom?: boolean; sillY?: number; frontSillY?: number; singlePanels?: boolean; doorWidth?: number },
    ) => {
      // place a box whose long axis lies along the wall's run direction
      const along = (center: number, lenAlong: number, y: number, h: number, thick: number, mat: THREE.Material) => {
        // The exterior front frame must cover the interior liner and brick
        // reveal together. Chamber glazing retains its slim frame depth.
        const exteriorFront = orient === 'X' && Math.abs(fixed - frontZ) < .01;
        const exteriorFrame = exteriorFront && mat === frameMat;
        if (orient === 'X') {
          const mesh = box(lenAlong, h, exteriorFrame ? FRAME_REVEAL_DEPTH : thick, mat, center, y, fixed + (exteriorFront ? FRAME_REVEAL_CENTER : 0));
          if (exteriorFrame) mesh.name = 'entrance-exterior-reveal-frame';
        }
        else box(thick, h, lenAlong, mat, fixed, y, center);
      };
      const gapHalf = (opts?.doorWidth ?? doorW) / 2;
      const intervals = gaps.map((g) => [g - gapHalf, g + gapHalf] as [number, number]).sort((a, b) => a[0] - b[0]);
      // solid (glazed) panel intervals = complement of the door gaps
      const panels: [number, number][] = [];
      let cur = s0;
      intervals.forEach(([a, b]) => { if (a - cur > 0.01) panels.push([cur, a]); cur = Math.max(cur, b); });
      if (s1 - cur > 0.01) panels.push([cur, s1]);

      // glass: lower panels beside the doors + a full-width transom above the doors
      const sillY = opts?.sillY ?? 0;
      panels.forEach(([a, b]) => along((a + b) / 2, b - a, (doorH + sillY) / 2, doorH - sillY, wallT, glassMat));
      along((s0 + s1) / 2, s1 - s0, doorH + (wallH - doorH) / 2, wallH - doorH, wallT, glassMat);

      // vertical mullions at every panel/gap boundary (adjacent door gaps
      // dedupe into ONE post at their shared edge — the pair's center stile),
      // plus a mid-mullion in wide panels and any requested sidelight posts.
      // With a transom the interior posts stop at the door head so the transom
      // glass runs uninterrupted; only the wall's end posts run full height.
      const verts = new Set<number>([s0, s1]);
      intervals.forEach(([a, b]) => { verts.add(a); verts.add(b); });
      if (!opts?.transomY && !opts?.singlePanels) panels.forEach(([a, b]) => { if (b - a > 4.5) verts.add((a + b) / 2); });
      opts?.extraMullions?.forEach((v) => verts.add(v));
      const posts: { at: number; bottom: number; top: number }[] = [];
      verts.forEach((v) => {
        const fullHeight = opts?.splitTransom || !opts?.transomY || Math.abs(v - s0) < 0.01 || Math.abs(v - s1) < 0.01;
        // Only door jambs reach the floor. Fixed sidelight posts sit on the
        // masonry sill instead of cutting a dark stripe through its face.
        const isDoorJamb = intervals.some(([a, b]) => Math.abs(v - a) < 0.01 || Math.abs(v - b) < 0.01);
        const bottom = isDoorJamb ? 0 : (orient === 'Z' && Math.abs(v - s1) < .01 ? opts?.frontSillY ?? sillY : sillY);
        const top = fullHeight ? wallH : doorH + frameT / 2;
        posts.push({ at: v, bottom, top });
        along(v, frameT, (top + bottom) / 2, top - bottom, frameD, frameMat);
      });

      // Butt front rails into the posts instead of drawing overlapping box
      // faces over their intersections. Deep reveal frames made those shared
      // faces visible all the way across the exterior trim.
      const rail = (a: number, b: number, y: number, h: number) => {
        let segments: [number, number][] = [[a, b]];
        if (orient === 'X' && Math.abs(fixed - frontZ) < .01) {
          for (const post of posts) {
            if (post.bottom >= y + h / 2 || post.top <= y - h / 2) continue;
            const lo = post.at - frameT / 2, hi = post.at + frameT / 2;
            segments = segments.flatMap(([start, end]): [number, number][] => {
              if (hi <= start || lo >= end) return [[start, end]];
              const pieces: [number, number][] = [];
              if (lo > start) pieces.push([start, lo]);
              if (hi < end) pieces.push([hi, end]);
              return pieces;
            });
          }
        }
        for (const [start, end] of segments) {
          if (end - start > .001) along((start + end) / 2, end - start, y, h, frameD, frameMat);
        }
      };

      // horizontal rails: top (continuous), bottom (skips the door gaps),
      // and the door-head line. With a transom the head rail runs the FULL
      // width (one continuous bar over doors and sidelights alike) plus a
      // second full-width rail at the glazing head; otherwise a short head
      // rail across each door opening, as before.
      if (!opts?.splitTransom) rail(s0, s1, wallH - frameT / 2, frameT);
      panels.forEach(([a, b]) => rail(a, b, sillY + frameT / 2, frameT));
      if (opts?.transomY) {
        if (opts.splitTransom) {
          intervals.forEach(([a, b]) => rail(a, b, doorH + .10, .28));
          rail(s0, s1, opts.transomY - .325, .65);
        } else {
          rail(s0, s1, doorH, frameT);
          if (opts.transomY < wallH - frameT) rail(s0, s1, opts.transomY, frameT);
        }
      } else {
        intervals.forEach(([a, b]) => rail(a, b, doorH, frameT));
      }
    };

    const sideDoorZ = hasChamber ? vestibuleSide(spec,-1,cx).doorZ : chamber.sideDoorZ;
    this.vestibuleInfo = { cx, xL, xR, frontZ: frontZ + (hasChamber ? FRAME_REVEAL_CENTER : 0), backZ, doorW, sideDoorZ, hasChamber };
    const doorMats = { frameMat, glassMat, chrome };
    if (hasChamber && this.ctx.wallSurface) {
      const surface = this.ctx.wallSurface;
      const liner = (lo: number, hi: number, bottom: number, top: number) => {
        if (hi <= lo || top <= bottom) return;
        const geo = new THREE.BoxGeometry(hi - lo, top - bottom, .3);
        mapWallSegmentUV(geo, hi - lo, top - bottom, bottom, surface.storeWidth, surface.roomHeight);
        const mesh = new THREE.Mesh(geo, surface.material);
        // Match the room-facing plane of the rotated front-window wall at
        // z=frontZ.  Centering this liner inside the room made the jamb project
        // through the vestibule frame by almost four inches.
        mesh.name = 'vestibule-interior-masonry'; mesh.position.set((lo + hi) / 2, (bottom + top) / 2, frontZ + .15);
        mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
      };
      const glazing = facadeEntryGlazing(doorW, facadeStyle());
      liner(xL - .2, xR + .2, WINDOW_HEAD_Y, soffitCapY);
      liner(xL - .2, cx - glazing.openingHalfWidth, 0, WINDOW_HEAD_Y);
      liner(cx + glazing.openingHalfWidth, xR + .2, 0, WINDOW_HEAD_Y);
      if (glazing.dividerWidth) {
        liner(cx - glazing.dividerWidth / 2, cx + glazing.dividerWidth / 2, 0, WINDOW_HEAD_Y);
        const doorOuter = glazing.doorCenterOffset + doorW / 2;
        liner(cx - glazing.openingHalfWidth, cx - doorOuter, 0, 1.82);
        liner(cx + doorOuter, cx + glazing.openingHalfWidth, 0, 1.82);
      }
    }


    if (hasChamber) {
      // Gabled stores have separate entry/exit doors and transoms around a
      // masonry divider. Other facade styles retain the adjacent door pair.
      const glazing = facadeEntryGlazing(doorW, facadeStyle());
      const exitX = cx - glazing.doorCenterOffset;
      const entrX = cx + glazing.doorCenterOffset;
      if (glazing.dividerWidth) {
        // Separate transoms end at the masonry instead of crossing its face.
        const entryGlazing = { transomY: WINDOW_HEAD_Y, splitTransom: true, sillY: 1.82 };
        buildGlazedWall('X', frontZ, cx - glazing.openingHalfWidth, cx - glazing.dividerWidth / 2, [exitX], entryGlazing);
        buildGlazedWall('X', frontZ, cx + glazing.dividerWidth / 2, cx + glazing.openingHalfWidth, [entrX], entryGlazing);
        const divider = box(glazing.dividerWidth, WINDOW_HEAD_Y, .32, frameMat, cx, WINDOW_HEAD_Y / 2, frontZ);
        divider.visible = false; // collision proxy; the facade owns its masonry finish
      } else {
        // The opening endpoints are the sidelight jambs. An extra post .35 ft
        // inside the masonry created a spurious narrow third pane.
        buildGlazedWall('X', frontZ, cx - glazing.openingHalfWidth, cx + glazing.openingHalfWidth,
          [exitX, entrX], { transomY: WINDOW_HEAD_Y });
      }
      // The glazed wall above already frames the paired opening completely: the
      // full-width transom bar at the door head is the shared header, and the
      // posts at cx ± doorW (hinge jambs) and cx (the meeting stile) are the
      // uprights — so each leaf's own static frame parts are all suppressed
      // (duplicating them would coincide with those posts and z-fight).
      //
      // Viewed from outside, the entrance hinges left and opens inward.
      // The exit swings outward into the vestibule.
      const noFrame = { header: false, jambLeft: false, jambRight: false };
      this.doors.push(buildVestibuleDoor(this.ctx, group, doorMats, spec, exitX, frontZ + FRAME_REVEAL_CENTER, doorH, true, true, -1.4, noFrame));
      this.doors.push(buildVestibuleDoor(this.ctx, group, doorMats, spec, entrX, frontZ + FRAME_REVEAL_CENTER, doorH, true, true, 1.4, noFrame));

      // ----- Back wall (Z = backZ): glass too, so the whole chamber is glazed -----
      const backHalf = vestibuleBackHalf(spec);
      buildGlazedWall('X', backZ, cx - backHalf, cx + backHalf, []);

      // Straight frontage panels turn into diagonal door assemblies at the
      // checkout corners, mirroring the shield shoulders.
      for (const side of [-1, 1] as const) {
        const wall = vestibuleSide(spec, side, cx);
        const straight = vestibuleStraightSide(spec,side,cx);
        buildGlazedWall('Z', straight.x, straight.z, frontZ + FRAME_REVEAL_CENTER - .15, [], {singlePanels:true});
        const assembly = new THREE.Group(); assembly.name = `vestibule-side-${side}`;
        const first = group.children.length;
        buildGlazedWall('Z', 0, 0, wall.length, [wall.doorAlong], {singlePanels:true,doorWidth:wall.doorWidth});
        for (const child of group.children.slice(first)) assembly.add(child);
        // Both diagonal side leaves hinge at the outer frame (where the angled
        // panel meets the straight side glass) with hingeOnLeftOrInner=false.
        // The exit door (side=-1) swings outward from the right into the vestibule.
        // The entrance door (side=1) swings inward into the sales floor.
        const door = buildVestibuleDoor(this.ctx, assembly, doorMats, {...spec,doorWidth:wall.doorWidth}, 0, wall.doorAlong,
          doorH, false, false, -1.4, noFrame);
        assembly.position.set(wall.x, 0, wall.z); assembly.rotation.y = wall.yaw;
        group.add(assembly);
        door.center.set(wall.doorX, door.center.y, wall.doorZ);
        this.doors.push(door);
      }

      // ----- Central glass divider splitting entrance (+X) from exit (-X) -----
      buildGlazedWall('Z', cx, backZ, frontZ + FRAME_REVEAL_CENTER, []);

      // ----- Solid soffit cap (opens up only when soffitCapY > wallH, i.e. the
      // 'high' ceiling preset) -----
      // Every wall above closed its glass at the clamped wallH, leaving a gap
      // up to the soffit's real height (soffitCapY) that used to be more
      // glass. Instead of glazing it, box it in solid and finish it in the
      // store's own wall material — "the vestibule top half should be a
      // solid soffit that extends from the upper soffit, [with] walls that
      // match the color of the store walls" (feedback/057). Reuses the same
      // wallSurface material + mapWallSegmentUV helper every other recycled
      // wall surface in the store goes through (store-shell.ts's knee walls,
      // the front window's kneeSurface, ...) so it carries the same mottle/
      // orange-peel/contact-AO as the rest of the room instead of a flat
      // patch of color, and falls back to the theme's knee-gold approximation
      // in a context with no live wall build (matching store-shell.ts's own
      // kneeMat fallback) rather than a hardcoded hex.
      const capH = soffitCapY - wallH;
      if (capH > 0.05) {
        // 2000/2010 (#388): the wide reference shows the glazing running up to
        // the pale bulkhead, so the head takes the bulkhead's paint there.
        const wallSurf = spec.frontPlan === 'angular' ? undefined : this.ctx.wallSurface;
        const capMat = spec.frontPlan === 'angular'
          ? new THREE.MeshStandardMaterial({ name: 'VestibuleHeadPaint', color: 0xe6e3da, roughness: 0.95, metalness: 0 })
          : wallSurf?.material
          ?? new THREE.MeshStandardMaterial({ color: new THREE.Color(themeKneeGoldHex()), roughness: 0.92, metalness: 0.0 });
        const corner = vestibuleStraightSide(spec,1,cx);
        const outline = new THREE.Shape();
        outline.moveTo(-backHalf,-backZ);
        outline.lineTo(backHalf,-backZ);
        outline.lineTo(corner.x-cx,-corner.z);
        outline.lineTo(corner.x-cx,-frontZ);
        outline.lineTo(cx-corner.x,-frontZ);
        outline.lineTo(cx-corner.x,-corner.z);
        outline.closePath();
        const capGeo = new THREE.ExtrudeGeometry(outline,{depth:capH,bevelEnabled:false});
        capGeo.rotateX(-Math.PI/2);
        if (wallSurf) {
          // Extrusion UVs are already in feet, unlike the normalized box UVs.
          // Project each vertical face along its tangent at the wall texture density.
          const pos = capGeo.getAttribute('position'), normal = capGeo.getAttribute('normal');
          const uv = capGeo.getAttribute('uv');
          for (let i = 0; i < pos.count; i++) {
            const u = pos.getX(i) * normal.getZ(i) - pos.getZ(i) * normal.getX(i);
            if (Math.abs(normal.getY(i)) > .5) {
              uv.setXY(i,pos.getX(i)/wallSurf.storeWidth,-pos.getZ(i)/wallSurf.roomHeight);
            } else uv.setXY(i, u / wallSurf.storeWidth, (pos.getY(i) + wallH) / wallSurf.roomHeight);
          }
          uv.needsUpdate = true;
        }
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.name = 'vestibule-solid-cap';
        cap.position.set(cx, wallH, 0);
        cap.castShadow = true;
        cap.receiveShadow = true;
        group.add(cap);
        this.ctx.addCollider(cap);

        // HVAC diffusers on the entrance (+X chamber) and exit (-X chamber)
        // sides — "maybe an AC vent on the entrance and exit sides" — set
        // into the cap's underside over each chamber, same spot the walk-off
        // mats below centre on (cx ± boxW/4), and the same slotted-diffuser
        // texture/material recipe the main ceiling's own vents use
        // (createHvacVentTexture, store-shell.ts).
        const ventTex = createHvacVentTexture();
        const ventMat = new THREE.MeshStandardMaterial({
          map: ventTex, roughness: 0.5, metalness: 0.06,
        });
        const ventW = Math.min(boxDepth * 0.6, 2.0);
        const ventH = ventW / 2; // matches the texture's 256x128 (2:1) aspect
        const ventFallback: THREE.Object3D[] = [];
        [cx + boxW / 4, cx - boxW / 4].forEach((vx) => {
          const vent = new THREE.Mesh(new THREE.PlaneGeometry(ventW, ventH), ventMat);
          // Just BELOW the cap's own bottom face (which sits exactly at wallH) —
          // proud of it toward the chamber, or the solid box's opaque underside
          // wins the depth test and hides the vent plane entirely.
          vent.position.set(vx, wallH - 0.01, (frontZ + backZ) / 2);
          vent.rotation.x = Math.PI / 2; // normal points down, into the chamber below
          group.add(vent);
          ventFallback.push(vent);
        });
        installHvacDiffusers(this.ctx, group,
          [cx + boxW / 4, cx - boxW / 4].map(vx => ({
            x: vx, y: wallH - 0.01, z: (frontZ + backZ) / 2, scale: ventW / 5,
          })), ventFallback);
      }

      // ----- Vestibule ceiling -----
      // There isn't one, and there are no fittings in it either. The cash-wrap
      // soffit's lid runs on past its fascia, over this chamber, and into the
      // storefront wall (frontSoffitLidPolygon in src/ceiling-soffit.ts), so the
      // front of the store carries ONE tile deck at vestibuleCeilingY ==
      // frontSoffitY with no joint over the entrance. A second lid here only ever
      // meant a seam to get wrong — at a different height it was a slot you could
      // see through, and at the same height it was coplanar overlap, i.e.
      // z-fighting.
      //
      // The two flush lenses that used to hang under it went with it. They were
      // there to keep the chamber off black after dark back when it had its own
      // low lid closing it off from the room; sitting proud of a deck that now
      // runs straight through, they read as two panels stuck on the ceiling for
      // no reason. The deck's own troffers and the marquee carry the entrance.

      // ----- Walk-off mats -----
      // Ribbed charcoal rubber mats on each half of the vestibule floor (entry
      // +X, exit -X) — every real retail vestibule has them, and they break up
      // what was pristine carpet running straight to the door line.
      {
        const matW = (boxW / 2) - doorW * 0.55;
        // Keep the rectangular mats wholly behind the clipped side doorway.
        const matBack = backZ + Math.max(0, boxW / 4 + matW / 2 - vestibuleBackHalf(spec)) + .2;
        const matFront = frontZ - .55;
        const matD = matFront - matBack;
        buildWalkOffMats(this.ctx, group, matW, matD,
          [cx + boxW / 4, cx - boxW / 4], (matFront + matBack) / 2);
      }
    } else {
      // ----- Storefront door (GH #110): ONE door leaf set directly into the
      // front wall, in a solid wall finished like the sales floor's own
      // walls — no chamber, no sidelights, no divider. What a real small
      // shop's front wall has. The exterior side of this same opening is
      // dressed by storefront-facade-shop.ts, which is exterior-only
      // (z > 15) and never builds anything on the walkable glass line — this
      // interior wall is the one thing standing at frontZ. -----
      const doorHalf = doorW / 2;
      const wallSurf = this.ctx.wallSurface;
      const doorWallMat = wallSurf?.material
        ?? new THREE.MeshStandardMaterial({ color: new THREE.Color(themeKneeGoldHex()), roughness: 0.92, metalness: 0.0 });
      const panel = (w: number, h: number, x: number, y: number, yStart: number) => {
        if (w < 0.05 || h < 0.05) return;
        const geo = new THREE.BoxGeometry(w, h, wallT * 3);
        if (wallSurf) mapWallSegmentUV(geo, w, h, yStart, wallSurf.storeWidth, wallSurf.roomHeight);
        const m = new THREE.Mesh(geo, doorWallMat);
        m.position.set(x, y, frontZ);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        this.ctx.addCollider(m);
      };
      // Jamb reveals flanking the door, floor to door head.
      const jambW = boxW / 2 - doorHalf;
      panel(jambW, doorH, (xL + (cx - doorHalf)) / 2, doorH / 2, 0);
      panel(jambW, doorH, ((cx + doorHalf) + xR) / 2, doorH / 2, 0);
      // Header above the door, straight up to the soffit — no glass transom
      // to keep proportioned, so this runs to the LIVE ceiling's soffit
      // height (soffitCapY) rather than the wallH clamp the chamber uses.
      panel(boxW, soffitCapY - doorH, cx, doorH + (soffitCapY - doorH) / 2, doorH);

      this.doors.push(buildVestibuleDoor(this.ctx, group, doorMats, spec, cx, frontZ, doorH, true, true, -1.4));

      // A single walk-off mat at the door.
      {
        const matD = 2.2;
        buildWalkOffMats(this.ctx, group, doorW + 1.0, matD,
          [cx], frontZ - 0.1 - matD / 2);
      }
    }

    // ----- Checkout counter: the classic shield pentagon, now a WALK-IN desk -----
    // Same inverted-shield footprint as before (wide flat edge at the vestibule
    // glass, flared shoulders, two long edges tapering to a point aimed into the
    // store), but instead of a solid slab the counter is a hollow band following
    // that outline, with a walk-through gap at the shoulder nearest the exit
    // door (the store-facing point stays closed, so the customer-facing front
    // reads as one continuous face) so people can step into the middle. Inside
    // sits a straight inner counter carrying the rental terminals (beige CRTs +
    // keyboards, gold-on-black screens) and the bag stand. See counter.ts for
    // the counterStyle/counterTop variants — the footprint below is identical
    // across styles so every anchor below is unaffected by which style is active.
    const counterResult = buildCheckoutCounter(this.ctx, group, cx, backZ, spec, this.ctx.storeWidth);
    if (activeStoreFormat().counterDressing) addInformationSign1990(this.ctx, group, counterResult);
    this.counterModelReady = counterResult.modelReady;
    const officeAnchor = counterOfficeKitAnchor(spec.counterShape, cx, backZ);
    if (officeAnchor && this.ctx.activeTheme.id !== 'bb-2010' && activeStoreFormat().counterDressing) {
      installCounterOfficeKit(this.ctx, group, officeAnchor);
    }
    const labelGunAnchor = priceLabelGunAnchor(spec.counterShape, cx, backZ, this.ctx.activeTheme.id);
    if (labelGunAnchor && activeStoreFormat().counterDressing) {
      installPriceLabelGun(this.ctx, group, labelGunAnchor);
    }
    void this.counterModelReady.then(model => {
      if (!model) return;
      this.seatCounterTerminals(model);
      const bag = counterMount(model, 'mount_bag');
      if (bag && this.bag) {
        this.bag.setRestPose(bag.x, bag.y, bag.z, bag.rotY);
        this.bagBaseWorld?.set(bag.x, bag.y, bag.z);
        this.bagRestYaw = bag.rotY;
      }
    });
    this.deskApexZ = counterResult.deskApexZ;
    const { getInnerCounterSpine, spineAt, standingAt, innerH, innerDepth } = counterResult;
    this.counterTopInfo = {
      cx, topY: innerH + 0.12, depth: innerDepth,
      frame: counterResult.frame, spineAt,
    };
    this.counterBand = { edges: counterResult.bandEdges, topY: counterResult.bandTopY };

    // Clerk nav data: counter rects + the vestibule chamber (glass box, never
    // walkable for her) + work spots at the register and the two terminals
    // (same cx±4 the terminal props are anchored at, below).
    this.clerkNavInfo = {
      footprints: [
        ...counterResult.navFootprints,
        {
          label: 'structure:vestibule', kind: 'structure',
          cx, cz: (frontZ + backZ) / 2, w: boxW + 0.24, d: boxDepth + 0.24, yaw: 0,
        },
      ],
      // Shoppers' extra keep-out: the band with the staff gap shut (pin 265).
      gate: counterResult.gateFootprints,
      register: counterResult.registerStanding,
      // Same anchors the terminal props are built at, below.
      terminals: spec.counterShape === 'desk'
        ? [standingAt(1.3)]
        : [standingAt(spec.counterShape === 'usquare' ? -3.5 : -4), standingAt(spec.counterShape === 'usquare' ? 3.5 : 4)],
    };

    this.clerkNavInfo.footprints.push(...buildExitReturnCounter(this.ctx, group, { ...this.vestibuleInfo, frontZ }));

    // Anchor offsets ALONG the inner island, in feet from its centre. The
    // usquare counter's island is shorter (±5.0 vs the shield's ±6.0 — see
    // counter.ts islandHalf), so everything that parks ON it pulls
    // proportionally toward the centre. 'desk' (the mom-and-pop format's
    // standalone 6 ft counter, islandHalf 3.0) is the tight one: the owner's
    // spec is a counter "that fits a single computer", so the terminal sits
    // just up-counter of centre and the bag waits just down-counter of it,
    // both well inside the desk's own ends.
    //
    // These are ALONG-counter offsets, not world X: the desk runs down a side
    // wall (GH #116) and +u there points away from the door, which is what
    // keeps the bag at the end the walk-out passes without re-tuning a single
    // number here. spineAt() is the accessor that makes them portable.
    const sq = spec.counterShape === 'usquare';
    const isDesk = spec.counterShape === 'desk';
    const termOff = isDesk ? 1.3 : (sq ? 3.5 : 4.0);
    const bagOff = isDesk ? 1.9 : (sq ? 4.6 : 5.4);
    const term1 = spineAt(-termOff);
    const term2 = spineAt(termOff);
    const bagSpine = spineAt(-bagOff);

    // Rental terminals on the inner counter, screens facing the clerk side
    // (away from the store) like a real register — the gold-on-black rental
    // system reads to whoever is working the register, not the customer.
    // A single computer on the desk format, the classic pair otherwise.
    this.buildDeskTerminals(group, isDesk
      ? [{ x: term2.x, y: innerH + 0.12, z: term2.z, rotY: term2.rotY }]
      : [
          { x: term1.x, y: innerH + 0.12, z: term1.z, rotY: term1.rotY },
          { x: term2.x, y: innerH + 0.12, z: term2.z, rotY: term2.rotY },
        ]);

    // Glossy white plastic rental bag waiting at the end of the counter
    // nearest the exit door — the launch flourish drops your movie into it
    // before you leave.
    this.bag = new CheckoutBag(group, bagSpine.x, innerH + 0.12, bagSpine.z, bagSpine.rotY);
    this.bagMouthWorld = this.bag.mouthWorld;
    this.bagBaseWorld = new THREE.Vector3(bagSpine.x, innerH + 0.12, bagSpine.z);
    this.bagRestYaw = bagSpine.rotY;

    // A television on a bracket behind the counter (StoreFormatSpec.counterTv,
    // GH #110) — near the desk's far end from the bag, clear of the terminal.
    if (activeStoreFormat().counterTv) {
      const tvOff = isDesk ? 2.2 : (sq ? 4.6 : 5.4);
      const tvSpine = spineAt(tvOff);
      buildCounterTv(this.ctx, group, tvSpine.x, innerH + 0.12, tvSpine.z, tvSpine.rotY);
    }

    // "RETURN TAPES HERE" chute grown off the counter band INSIDE the store,
    // on the shoulder face nearest the entrance-side door — immediately on
    // your LEFT as you step out of the vestibule into the store, before you
    // pass the counter (it used to poke into the glass entrance chamber, where
    // the re-entry camera never framed it and the drop ritual played unseen).
    // 90s video stores only. The face is picked per counter shape from
    // the same outline constants counter.ts builds from (mirrored here like
    // the BAND_H trio below — that file stays layout-agnostic): the shield's
    // right shoulder edge runs (cx+10.5, zBackC-4.3) -> (cx+6.2, zBackC), the
    // usquare's right side sits flat at x = cx+6.8. Both faces clear the
    // vestibule glazing (z >= 8.6) and the store-side door's swing. The chute
    // protrudes into walkable floor now, so its footprint joins the clerk nav
    // rects below.
    // A RETURN TAPES chute belongs to the VHS-rental store — the tape eras
    // (1990 / 1993 / 2000), not the DVD-era 2010. And it belongs to a store
    // big enough to bolt one to: it is chain counter furniture, so a FORMAT
    // can decline it (StoreFormatSpec.counterDressing). Mom-and-pop does —
    // its whole counter is a 6 ft desk, and a drop box standing off the end
    // of it was wider than the desk was deep (GH #112). Every consumer of the
    // return ritual already guards on hasReturnSlot(), because the 2010 store
    // has had none since the theme shipped; tapes still come back, they just
    // come back without the drop animation. Which STATION stands there —
    // the two-mouth chute or the single-slot housing (GH #403) — is the
    // storefront's returnStation; both take the same anchor and face.
    const chuteTheme = getActiveTheme();
    if (chuteTheme.defaultMedium === 'vhs' && activeStoreFormat().counterDressing) {
      const zBackC = backZ - 0.1; // counter.ts's band outline datum
      // Mirrored from return-slot.ts's CHUTE_BACK, the same way BAND_H is
      // mirrored from counter.ts below — those files stay layout-agnostic.
      const RETURN_CHUTE_BACK = 1.5;
      let anchor: { x: number; z: number };
      let faceYaw: number;
      if (isDesk) {
        // Standalone desk: there is no band to grow the chute OUT OF, so it
        // stands as its own drop box off the desk's far end (the end away
        // from the door), slot turned to face the customer side.
        //
        // The anchor is the SLOT FACE, and the body runs CHUTE_BACK (1.5 ft)
        // behind it — that depth exists to tuck the chute's rear wall inside
        // the counter band it normally bumps out of. Anchoring it at the desk's
        // own end face therefore buried 1.5 ft of chute IN the desk, on top of
        // the terminal: from the manager terminal the blue shell covered a
        // third of the screen. Offsetting by that same depth stands its rear
        // wall flush with the desk end instead. Stepped along the counter's
        // own axis so it follows the desk onto its side wall (GH #116).
        const end = spineAt(3.0 + RETURN_CHUTE_BACK);
        anchor = { x: end.x, z: end.z };
        faceYaw = counterResult.frame.facingYaw;
      } else if (sq) {
        // Flat right side, facing +X; biased toward the back (door) end but
        // clear of the back corner's square cut.
        anchor = { x: cx + 6.8, z: zBackC - 3.2 };
        faceYaw = Math.PI / 2;
      } else {
        // Midpoint of the shield's right shoulder edge, facing its outward
        // normal (out toward the walk-in corridor along the vestibule).
        const ax = cx + 10.5, az = zBackC - (10.5 - 6.2); // shoulder vertex
        const bx = cx + 6.2, bz = zBackC;        // back-right vertex
        anchor = { x: (ax + bx) / 2, z: (az + bz) / 2 };
        // Edge tangent (t) -> outward normal (t.z, -t.x); yaw with n = (sin, cos).
        const tl = Math.hypot(bx - ax, bz - az);
        faceYaw = Math.atan2((bz - az) / tl, -(bx - ax) / tl);
      }
      this.returnSlot = new ReturnSlot(this.ctx, group, anchor, faceYaw, spec.returnStation);
      this.clerkNavInfo.footprints.push(this.returnSlot.getFootprint());
    }

    // Populate sign placement anchors on the register counter top spine.
    //
    // ...unless the format wears no counter dressing (mom-and-pop, GH #112):
    // the four register slots carry BE KIND REWIND, the rental-policy and
    // membership snap frames and NEXT REGISTER PLEASE, which is chain signage
    // in a family shop. Two of the four are ALSO impossible here — they are
    // anchored to the blue top of the walk-in BAND at y 3.54 (see the BAND_H
    // note above) and a standalone desk has no band, so the REWIND tent hung
    // in mid-air over the clerk's floor. Leaving the anchor list empty is the
    // whole mechanism: buildSignage() only ever builds slots it is handed, and
    // its drift check runs the other way (a slot BUILT but unregistered is the
    // error), so no config, catalog entry or slot-id list changes.
    if (!activeStoreFormat().counterDressing) {
      this.signAnchors = [];
      return;
    }

    const rightSignOff = sq ? 4.4 : 5.4;
    // The membership snap frame sits 0.8 ft up the island's right arm from
    // the apex (was 1.8). At 1.8 it stood on the same bearing as the tip
    // jar's sign holder on the band in front of it (store-fixtures-config.ts,
    // 3.4 ft along the band), so from where a customer stands facing the
    // apex the TIPS card covered the frame's outer half (visual sweep
    // 2026-09-04). The holder can't move instead: outward it lands on the
    // 1993 NEXT REGISTER tent's band spot (cx + 3.6), inward it only slides
    // further in front of the frame. 0.8 clears the holder's bearing by a
    // margin on both counter shapes and stays clear of the LED pole display
    // (1.5 ft down the LEFT arm) and the rewinder (cx + 2.9 on this arm).
    const middleSignOff = 0.8;
    const leftAnchor = getInnerCounterSpine(cx - 1.8);
    const middleAnchor = getInnerCounterSpine(cx + middleSignOff);
    const rightAnchor = getInnerCounterSpine(cx + rightSignOff);

    // #37: the "Please Rewind" tent sign belongs on the BLUE band-top rim of
    // the outer shield counter (counter.ts's `counterTopBlue`, at height
    // bandH=3.4 + a 0.14 cap — both private to counter.ts and mirrored here
    // since that file is off-limits to edit), not on the inner service
    // counter's spine used above for the other two register signs, which is
    // WHITE by default (innerTopMat falls back to the plain counterWhite
    // finish for the default 'white' counterTop spec). The inner spine sits
    // (bandD/2 + innerDepth/2) further inward — along the same per-edge
    // normal used to build it in counter.ts — than the band-top's own
    // midline, so undo just that one offset (same x/z direction, same rotY:
    // parallel edges share a tangent) to land the sign on the band top.
    const BAND_H = 3.4, BAND_CAP = 0.14, BAND_D = 1.5;
    const bandShift = BAND_D / 2 + innerDepth / 2;
    const registerLeftOnBand = {
      x: (cx - 1.8) - Math.sin(leftAnchor.rotY) * bandShift,
      y: BAND_H + BAND_CAP,
      z: leftAnchor.z - Math.cos(leftAnchor.rotY) * bandShift,
    };

    // 1993 footage pack: the yellow "NEXT REGISTER PLEASE" tent stands on the
    // blue band top too, on the stretch between the middle and right register
    // positions — the lane no clerk is standing at.
    const nextSpine = getInnerCounterSpine(cx + 3.6);
    const registerNextOnBand = {
      x: (cx + 3.6) - Math.sin(nextSpine.rotY) * bandShift,
      y: BAND_H + BAND_CAP,
      z: nextSpine.z - Math.cos(nextSpine.rotY) * bandShift,
    };

    // Half-square counter: the rental-policy snap frame goes on the BAND
    // top too, at the front run's right end. Its 10 ft island (cx ± 5) has
    // no clear stretch left on the right arm — terminal at cx + 3.5 with its
    // printer, rewinder at cx + 2.5, phone at cx + 5.3 on the clerk side —
    // and at cx + 4.4 on the spine the frame's inner third stood inside the
    // CRT's case (visual sweep 2026-09-04). cx + 5.3 on the band sits 0.7 ft
    // clear of the 1993 NEXT REGISTER tent (cx + 3.6) and mirrors the
    // PLEASE REWIND tent's band spot on the left. The shield keeps its
    // island spot: its 12 ft island has room past the terminal.
    const rightOnBandX = cx + 5.3;
    const rightBandSpine = getInnerCounterSpine(rightOnBandX);
    const registerRightOnBand = {
      x: rightOnBandX - Math.sin(rightBandSpine.rotY) * bandShift,
      y: BAND_H + BAND_CAP,
      z: rightBandSpine.z - Math.cos(rightBandSpine.rotY) * bandShift,
    };

    // A sign anchor's `yaw` is the direction the PRINT faces — the same
    // convention MountSurface.place() returns and FixturePlacement.yaw uses,
    // so fixtures/signage.ts can drop a fixture on it with
    // `rotation.y = slot.yaw` and have it read to the shopper.
    // getInnerCounterSpine()'s rotY is the counter edge's INWARD normal (it
    // points into the clerk's work strip — that's what getTerminalStanding
    // walks along), so every anchor takes the half-turn here, ONCE, instead
    // of each consumer remembering to. Without it the register snap frames
    // printed at the clerk's back (user report: "this sign is facing the
    // clerk. why?").
    const facing = (rotY: number) => rotY + Math.PI;
    this.signAnchors = [
      {
        id: 'register-left',
        pos: new THREE.Vector3(registerLeftOnBand.x, registerLeftOnBand.y, registerLeftOnBand.z),
        yaw: facing(leftAnchor.rotY),
        category: 'register'
      },
      {
        id: 'register-next',
        pos: new THREE.Vector3(registerNextOnBand.x, registerNextOnBand.y, registerNextOnBand.z),
        yaw: facing(nextSpine.rotY),
        category: 'register'
      },
      {
        id: 'register-middle',
        pos: new THREE.Vector3(cx + middleSignOff, innerH + 0.12, middleAnchor.z),
        yaw: facing(middleAnchor.rotY),
        category: 'register'
      },
      sq
        ? {
            id: 'register-right',
            pos: new THREE.Vector3(registerRightOnBand.x, registerRightOnBand.y, registerRightOnBand.z),
            yaw: facing(rightBandSpine.rotY),
            category: 'register'
          }
        : {
            id: 'register-right',
            pos: new THREE.Vector3(cx + rightSignOff, innerH + 0.12, rightAnchor.z),
            yaw: facing(rightAnchor.rotY),
            category: 'register'
          }
    ];
  }

  getSignAnchors(): { id: string; pos: THREE.Vector3; yaw: number; category: string }[] {
    return this.signAnchors;
  }

  // ===========================================================================
  // Front-desk rental terminals: CRT/LCD variants + the shared keyboard models
  // (tools/models/counter-terminal.py — molded parts with baked occlusion and
  // ABS grain, see docs/counter-terminal-model.md), finished beige per
  // material role like a late-80s register, each with a gold-on-black
  // rental-system screen. The screen canvas doubles as the live search
  // terminal (setTerminalText mirrors the search overlay).
  // ===========================================================================
  private buildDeskTerminals(
    parent: THREE.Group,
    stations: { x: number; y: number; z: number; rotY: number }[]
  ) {
    this.terminalStations = stations.map((st) => new THREE.Vector3(st.x, st.y, st.z));
    // Real depth (ft) of the inner counter island the terminals sit on —
    // set synchronously above in build(), well before any of this method's
    // async GLTF callbacks run. Used below to size the monitor's overhang
    // off the ACTUAL counter geometry instead of a hardcoded half-depth.
    const islandDepth = this.counterTopInfo!.depth;
    // Shared terminal screen texture (one canvas drives every desk CRT).
    // Sized generously (2x the old 512x384) so the diegetic search terminal
    // reads crisply once the camera docks close in front of it.
    const monitorAssets = stations.map((_, i) => counterMonitorAsset(this.ctx.activeTheme.id, i, stations.length));
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 768;
    this.terminalCanvas = canvas;
    const hasLcd = monitorAssets.some((asset) => !counterMonitorUsesTubeEffects(asset));
    const lcdCanvas = hasLcd ? document.createElement('canvas') : null;
    if (lcdCanvas) {
      lcdCanvas.width = canvas.width;
      lcdCanvas.height = canvas.height;
    }
    this.terminalLcdCanvas = lcdCanvas;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    this.terminalTex = tex;
    const lcdTex = lcdCanvas ? new THREE.CanvasTexture(lcdCanvas) : null;
    if (lcdTex) {
      lcdTex.colorSpace = THREE.SRGBColorSpace;
      lcdTex.minFilter = THREE.LinearFilter;
      lcdTex.magFilter = THREE.LinearFilter;
    }
    this.terminalLcdTex = lcdTex;
    this.drawTerminal();

    const screenMat = selfLit(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 'light-source');
    const lcdScreenMat = lcdTex
      ? selfLit(new THREE.MeshBasicMaterial({ map: lcdTex, toneMapped: false }), 'light-source')
      : null;
    const beige = new THREE.MeshStandardMaterial({ color: 0xd9cdb2, roughness: 0.62, metalness: 0.03 });
    const beigeDark = new THREE.MeshStandardMaterial({ color: 0xc4b89e, roughness: 0.68, metalness: 0.03 });
    // Dark tube face for the model's own screen primitives — beige-tinting
    // them painted the glass as shell plastic, which made the UI plane read as
    // a card stuck onto the monitor instead of its screen.
    const crtFaceMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.35, metalness: 0.05 });
    const loader = new GLTFLoader();

    // Bounding box of a model's BODY. The authored terminals carry a power
    // cable that snakes down the back and along the deck, and it must not
    // count toward the fit: scaling the monitor "cable tip to bezel" would
    // shrink it, and seating the keyboard by its cable's end would push it off
    // the island. Meshes wearing the CableRubber role are left out of the
    // measurement (they still render and still shadow). Detached models never
    // get a renderer matrix pass, so the world matrices are refreshed first or
    // the box describes where the meshes USED to be, not where they render.
    const bodyBox = (obj: THREE.Object3D, out = new THREE.Box3()) => {
      obj.updateMatrixWorld(true);
      out.makeEmpty();
      obj.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const m = child.material;
        if (!Array.isArray(m) && m.name.endsWith('CableRubber')) return;
        out.expandByObject(child);
      });
      return out;
    };

    // Fit a loaded model: uniform-scale to targetH tall, sit on y=0, centre x/z.
    const fitModel = (obj: THREE.Object3D, targetH: number) => {
      const bb = bodyBox(obj);
      const size = bb.getSize(new THREE.Vector3());
      const s = targetH / Math.max(size.y, 1e-4);
      obj.scale.setScalar(s);
      bodyBox(obj, bb);
      const ctr = bb.getCenter(new THREE.Vector3());
      obj.position.x -= ctr.x;
      obj.position.z -= ctr.z;
      obj.position.y -= bb.min.y;
      return bodyBox(obj);
    };

    // Per-role finishes for the authored models. The colours are the beige
    // family the register has always worn; what makes each surface read as
    // molded plastic — the baked occlusion in `map`, the ABS grain in
    // `normalMap` — comes from the model itself. The old tintBeige pass swapped
    // every material for one flat MeshStandardMaterial, which is exactly why
    // the desk computer looked unlit and untextured. Retint per authored role
    // instead and keep the maps.
    type RoleTint = { color: number; roughness: number; emissive?: number };
    const MONITOR_TINTS: Record<string, RoleTint> = {
      CabinetABS: { color: 0xd9cdb2, roughness: 0.42 },
      BezelABS: { color: 0xcfc3a8, roughness: 0.4 },
      TrimDark: { color: 0x2b2a2a, roughness: 0.6 },
      CableRubber: { color: 0x232323, roughness: 0.72 },
      PowerLed: { color: 0x2c6a3a, roughness: 0.4, emissive: 0x2dff5a },
    };
    const KEYBOARD_TINTS: Record<string, RoleTint> = {
      KeyboardShell: { color: 0xc4b89e, roughness: 0.46 },
      KeyCaps: { color: 0xd6cbb1, roughness: 0.42 },
      KeyCapsDark: { color: 0x9a917c, roughness: 0.62 },
      TrimDark: { color: 0x2b2a2a, roughness: 0.6 },
      CableRubber: { color: 0x232323, roughness: 0.72 },
      PowerLed: { color: 0x2c6a3a, roughness: 0.4, emissive: 0x2dff5a },
      // The downloaded Kenney keyboard this replaced, should it ever come
      // back: its recessed key panels were the only two-tone it had.
      metalMedium: { color: 0x9a917c, roughness: 0.72 },
    };
    const finishModel = (
      obj: THREE.Object3D,
      tints: Record<string, RoleTint>,
      fallback: THREE.Material,
      cache: Map<THREE.Material, THREE.Material>,
    ) => {
      const finish = (m: THREE.Material): THREE.Material => {
        const done = cache.get(m);
        if (done) return done;
        if (m.name === 'LCDScreen') return crtFaceMat;
        const tint = tints[m.name];
        // LCD finishes and their baked maps stay authored; CRT tints retain their contract.
        let out = m.name.startsWith('LCD') ? m.clone() : fallback;
        if (tint && m instanceof THREE.MeshStandardMaterial) {
          const c = m.clone();
          c.color.setHex(tint.color);
          c.roughness = tint.roughness;
          c.metalness = 0;
          if (tint.emissive !== undefined) {
            c.emissive.setHex(tint.emissive);
            c.emissiveIntensity = 1.4;
            selfLit(c, 'light-source');
          }
          out = c;
        }
        cache.set(m, out);
        return out;
      };
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.material = Array.isArray(child.material) ? child.material.map(finish) : finish(child.material);
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
    };

    const terminalRoot = new THREE.Group();
    terminalRoot.name = 'counter-terminal-hardware';
    terminalRoot.userData.catalogTerminal = true;
    parent.add(terminalRoot);
    const stationGroups = stations.map((st, index) => {
      const g = new THREE.Group();
      g.name = `counter-terminal-station-${index}`;
      g.position.set(st.x, st.y, st.z);
      g.rotation.y = st.rotY;
      // Keep the whole terminal out of the GTAO G-buffer (feedback/004): the
      // screen/glass/bezel z-sandwich is thousandths of a foot deep — far
      // below the AO radius — so once the post-move AO settle fades in, the
      // pass paints hard black blotches over the screens.
      g.userData.excludeFromSSAO = true;
      // ...and knock the AO *blend* out of its pixels too, otherwise the AO of
      // the counter/shelves BEHIND the hidden terminal is multiplied straight
      // across the bezel and the lit screen (see the GTAO wrapper).
      g.userData.aoBlendMask = true;
      terminalRoot.add(g);
      return g;
    });
    // Station 0's world origin is known immediately (no GLTF round-trip
    // needed) so the search camera dock has somewhere to aim even before the
    // monitor model resolves.
    if (stationGroups[0]) {
      this.searchStationOrigin.copy(stationGroups[0].position);
      this.searchStationRotY = stations[0].rotY;
    }

    let retired = false;
    let screenTextureDisposed = false;
    let lcdTextureDisposed = false;
    tex.addEventListener('dispose', () => { retired = true; screenTextureDisposed = true; });
    lcdTex?.addEventListener('dispose', () => { lcdTextureDisposed = true; });
    // Entrance.dispose removes its entire group before the store's scene-wide
    // disposal (same boundary counter-model.ts releases at). The loaded
    // terminals own their geometry, retinted materials and the baked maps
    // those materials carry; release them there too, once, for every station.
    const disposeTerminals = () => {
      parent.removeEventListener('removed', disposeTerminals);
      retired = true;
      // Dispose shared resources once, including templates with no loaded consumer.
      const usedMaterials = new Set<THREE.Material>();
      terminalRoot.traverse(o => {
        if (o instanceof THREE.Mesh) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => usedMaterials.add(m));
        }
      });
      disposeDetachedModel(terminalRoot);
      for (const m of [screenMat, lcdScreenMat, beige, beigeDark, crtFaceMat]) {
        if (!m) continue;
        if (!usedMaterials.has(m)) m.dispose();
      }
      if (!screenTextureDisposed) tex.dispose();
      if (lcdTex && !lcdTextureDisposed) lcdTex.dispose();
      if (this.terminalTex === tex) this.terminalTex = null;
      if (this.terminalLcdTex === lcdTex) this.terminalLcdTex = null;
      terminalRoot.removeFromParent();
    };
    parent.addEventListener('removed', disposeTerminals);
    const MON_H = 1.55;
    for (const modelPath of new Set(monitorAssets)) {
      loader.load(assetUrl(modelPath), (gltf) => {
        if (retired) { disposeDetachedModel(gltf.scene); return; }
        const monitorFinish = new Map<THREE.Material, THREE.Material>();
        stationGroups.forEach((g, idx) => {
          if (monitorAssets[idx] !== modelPath) return;
          const monitor = gltf.scene.clone(true);
          monitor.name = 'rental-terminal-model';
          monitor.userData.hardwareVariant = modelPath.includes('flat-panel') ? 'lcd' : 'crt';
          // Identify the model's screen primitives by their authored material
          // roles BEFORE the finish pass: 'CrtGlass' is the pillow glass pane
          // (frontmost — the real bezel opening), 'CrtTube' the recessed tube
          // face behind it. 'mat16' / 'mat17' were the same two surfaces on the
          // downloaded model this one replaced, kept so a swap back still works.
          let glassMesh: THREE.Mesh | null = null;
          const tubeMeshes: THREE.Mesh[] = [];
          monitor.traverse((child) => {
            if (child instanceof THREE.Mesh && !Array.isArray(child.material)) {
              const matName = (child.material as THREE.Material).name;
              if (matName === 'CrtGlass' || matName === 'mat16') glassMesh = child;
              else if (matName === 'CrtTube' || matName === 'mat17' || matName === 'LCDScreen') tubeMeshes.push(child);
            }
          });
          finishModel(monitor, MONITOR_TINTS, beige, monitorFinish);
          finishEquipmentSurfaces(monitor, true);
          tubeMeshes.forEach((m) => { m.material = crtFaceMat; });
          // The model's own curved glass pane becomes REAL glass — an ADDITIVE
          // reflection of the store off the baked environment (glass-reflection.ts),
          // which slides across the dome as you move along the counter — instead
          // of opaque tube-black. This is what embeds the screen in the bezel.
          // One material PER STATION: the monitors face different ways, and
          // teardown disposes materials. Same rule as the vestibule glazing:
          // transparent glass must not shadow as an opaque slab (the finish pass
          // set castShadow on every mesh).
          if (glassMesh) {
            // Dimmer than the ceiling sets: the authored pane is a proper pillow
            // dome, and at the tube default it mirrors the whole bright store
            // over the rental menu the clerk has to read (the old flat pane only
            // ever caught the ceiling lights).
            (glassMesh as THREE.Mesh).material = this.monitorGlass(idx);
            (glassMesh as THREE.Mesh).castShadow = false;
            (glassMesh as THREE.Mesh).renderOrder = 1;
          }
          // The model's bezel faces its -Z; spin it so the face matches the
          // screen plane we add on the station's +Z side.
          monitor.rotation.y = Math.PI;
          const bb = fitModel(monitor, MON_H);
          // This station group's local +Z is the island's front->back offset
          // axis (matches getInnerCounterSpine's rotY: local Z = -islandDepth/2
          // is the island's FRONT face, i.e. the customer side — and it sits
          // FLUSH, zero clearance, against the solid outer counter band, for
          // both counter shapes (counter.ts builds pFront directly on the
          // band's own inner face line). Local Z = +islandDepth/2 is the BACK
          // face, the clerk side, opening onto the open counter well she works
          // in. This model is nearly as deep as the whole island even centered
          // (measured: ~1.55 ft of body on a 1.6 ft island, ~0.3 in of slack
          // total), so it has to overhang SOMEWHERE. The old
          // `monitor.position.z -= 0.3` overhung it toward the flush FRONT,
          // driving the tube ~0.27 ft into the solid band — the owner's "the
          // computer monitors are clipping with the front counter". Overhang
          // into the open well instead (the safe side), and size the shift off
          // the model's own measured bounding box rather than a fixed number:
          // keep a real clearance off the flush front plane, capped so the
          // back overhang stays well short of the clerk's stand point (~1.15 ft
          // beyond this edge — see counter.ts getTerminalStanding's standOff).
          const halfIslandD = islandDepth / 2;
          const FRONT_CLEARANCE = 0.12;
          const BACK_OVERHANG_CAP = 0.35;
          const shiftZ = THREE.MathUtils.clamp(
            (-halfIslandD + FRONT_CLEARANCE) - bb.min.z,
            0,
            (halfIslandD + BACK_OVERHANG_CAP) - bb.max.z,
          );
          monitor.position.z += shiftZ;
          bodyBox(monitor, bb);
          // Bezel-opening bounds must be measured while the monitor is still
          // detached (setFromObject uses world space; g already carries the
          // station transform).
          const glassBox = glassMesh ? new THREE.Box3().setFromObject(glassMesh) : null;
          // The actual picture area is the recessed tube face (mat17) — the
          // glass pane (mat16) spans the whole shell opening, bezel included,
          // and sizing the UI to it made the screen read as a sticker slapped
          // over the monitor's face.
          const tubeBox = tubeMeshes.length
            ? tubeMeshes.reduce((acc, m) => acc.union(new THREE.Box3().setFromObject(m)), new THREE.Box3())
            : null;
          g.add(monitor);
          // Gold-on-black screen plane fitted to the tube face and recessed
          // BEHIND the (now transparent, glossy) glass pane, with the old
          // whole-model heuristic as fallback if the glb's material names ever
          // change. The authored tube face IS the bezel opening (its box stops
          // where the funnel starts), so the plane matches it exactly; the
          // canvas keeps only a slim margin (drawTerminal's safe area).
          let screenW = (bb.max.x - bb.min.x) * 0.62;
          let screenH = MON_H * 0.48;
          let sx = 0, sy = MON_H * 0.55, sz = bb.max.z + 0.012;
          const fitBox = tubeBox ?? glassBox;
          if (fitBox) {
            screenW = fitBox.max.x - fitBox.min.x;
            screenH = fitBox.max.y - fitBox.min.y;
            sx = (fitBox.min.x + fitBox.max.x) / 2;
            sy = (fitBox.min.y + fitBox.max.y) / 2;
            // Between the tube face and the back of the glass dome — never
            // inside the tube geometry itself.
            sz = glassBox
              ? Math.max(glassBox.min.z - 0.004, tubeBox ? tubeBox.max.z + 0.003 : -Infinity)
              : fitBox.max.z + 0.008;
          }
          const liveScreenMat = counterMonitorUsesTubeEffects(modelPath)
            ? screenMat : (lcdScreenMat ?? screenMat);
          const screen = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), liveScreenMat);
          screen.position.set(sx, sy, sz);
          screen.name = 'counter-terminal-live-screen';
          g.add(screen);
          if (idx === 0) this.searchScreenMesh = screen; // this one doubles as the search terminal
        });
        const sourceMaterials = new Set<THREE.Material>();
        gltf.scene.traverse(o => {
          if (o instanceof THREE.Mesh) {
            (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => sourceMaterials.add(m));
          }
        });
        sourceMaterials.forEach(m => m.dispose());
        this.ctx.requestShadowRefresh();
      }, undefined, () => {
        if (retired) return;
        // Model unavailable (offline) — box-monitor fallback so the desk still works.
        stationGroups.forEach((g, idx) => {
          if (monitorAssets[idx] !== modelPath) return;
          const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 1.2), beige);
          body.name = 'counter-terminal-fallback';
          body.position.y = 0.7;
          body.castShadow = true;
          g.add(body);
          const usesTubeEffects = counterMonitorUsesTubeEffects(modelPath);
          const liveScreenMat = usesTubeEffects ? screenMat : (lcdScreenMat ?? screenMat);
          const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.72), liveScreenMat);
          screen.name = 'counter-terminal-live-screen';
          screen.position.set(0, 0.72, 0.615);
          g.add(screen);
          if (usesTubeEffects) {
            const gloss = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.72), this.monitorGlass(idx));
            gloss.position.set(0, 0.72, 0.619);
            gloss.renderOrder = 1;
            g.add(gloss);
          }
          if (idx === 0) this.searchScreenMesh = screen;
        });
        this.ctx.requestShadowRefresh();
      });
    }

    loader.load(assetUrl('models/rental-keyboard.glb'), (gltf) => {
      if (retired) { disposeDetachedModel(gltf.scene); return; }
      const keyboardFinish = new Map<THREE.Material, THREE.Material>();
      stationGroups.forEach((g) => {
        const kb = gltf.scene.clone(true);
        kb.name = 'rental-keyboard-model';
        // Shell, key caps and the dark modifier/nav caps are separate roles
        // (KEYBOARD_TINTS) — a flat one-colour pass turned the old model into
        // a featureless wedge (feedback/046).
        finishModel(kb, KEYBOARD_TINTS, beigeDark, keyboardFinish);
        finishEquipmentSurfaces(kb, true);
        // The model's low front edge faces its -Z; spin it to face the clerk
        // like the monitor screen does (feedback/046 "looks backwards").
        kb.rotation.y = Math.PI;
        kb.position.set(0, 0, 0);
        const bb = bodyBox(kb);
        const size = bb.getSize(new THREE.Vector3());
        const s = 0.85 / Math.max(size.x, 1e-4); // ~0.85 ft wide
        kb.scale.setScalar(s);
        bodyBox(kb, bb);
        const ctr = bb.getCenter(new THREE.Vector3());
        // Seat ON the deck (bottom at y=0), back edge just inside the
        // island's clerk-side face (islandDepth/2, measured off the same
        // real counter geometry the monitor shift above uses — was a
        // hardcoded 0.8/0.78) with its back half tucked under the CRT's
        // bezel lip — the only strip of deck the monitor leaves free. The old
        // `-ctr.z + 0.95` push left the near half cantilevered past the
        // island edge, reading as a floating slab (feedback/046). This stays
        // safely inside [-islandDepth/2, islandDepth/2] (measured: z spans
        // ~0.42..0.78 on a +-0.8 island) — no counter-clipping here.
        kb.position.set(-ctr.x, -bb.min.y, (islandDepth / 2 - 0.02) - bb.max.z);
        g.add(kb);
      });
      this.ctx.requestShadowRefresh();
    }, undefined, () => { /* keyboardless fallback is fine */ });
  }

  // Redraw the desk-CRT terminal canvas to the 1993 POS reference look
  // (a 1993 rental POS terminal): GOLD phosphor on black, a solid
  // gold reverse-video TITLE BAR up top and FOOTER BAR along the bottom, faint
  // scanlines, blinking block cursor. Content is either the idle rental screen
  // or whatever setTerminalText mirrored from the search overlay.
  private drawTerminal() {
    const canvas = this.terminalLcdCanvas ?? this.terminalCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const W = canvas.width, H = canvas.height;
    const palette = counterCrtPalette(this.ctx.activeTheme.id);
    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, W, H);

    // Safe area. The screen plane matches the authored CRT's tube opening
    // (the bezel funnel starts exactly at its edge), so this inset is only the
    // pillow-glass margin plus the rounded tube corners — a full-width line
    // must still clear the funnel on both sides in a docked view. (The
    // downloaded monitor this replaced hid the outer ~10% of the plane behind
    // its bezel, which is why the pads used to be 15%.)
    const PAD_X = W * 0.07;
    const PAD_Y = H * 0.07;
    const SAFE_W = W - PAD_X * 2;
    // 40 columns of Courier across the safe width (advance ≈ 0.6em) — matches
    // the 40-char clip below, so a full-width line exactly fills the screen.
    const CH = SAFE_W / 40;
    const FONT_PX = Math.floor(CH / 0.6);
    const LINE_H = Math.round(FONT_PX * 1.24);
    const BAR_H = Math.round(LINE_H * 1.3);

    // ── Title bar: solid gold, dark text (the DOS-era POS sandwich, top) ──
    ctx.textBaseline = 'top';
    ctx.fillStyle = palette.bar;
    ctx.fillRect(PAD_X - CH * 0.5, PAD_Y, SAFE_W + CH, BAR_H);
    ctx.font = `bold ${FONT_PX}px "Courier New", monospace`;
    ctx.fillStyle = palette.ink;
    const title = brandString('pos-system-title', 'HALCYON RENTAL SYSTEM');
    const titleY = PAD_Y + (BAR_H - FONT_PX) / 2;
    ctx.fillText(title, PAD_X, titleY);
    // The release version at the bar's right end, so a self-hoster can tell
    // which build their server pulled. A long custom brand title keeps its
    // room: the version gives way, never the name.
    const versionW = ctx.measureText(TERMINAL_VERSION).width;
    if (ctx.measureText(title).width + CH * 2 + versionW <= SAFE_W) {
      ctx.fillText(TERMINAL_VERSION, PAD_X + SAFE_W - versionW, titleY);
    }

    // The idle screen is also the manager terminal's only in-world signpost
    // (UX pass 2026-08): the Left press at the counter was taught nowhere,
    // and "/" is keyboard-only advice — a remote user needs the other line.
    //
    // #60: past the poster layer budget (see poster-textures.ts), titles
    // shelve without cover art with no explanation. posterShortfallLines
    // returns [] on a healthy store (below budget), so the idle screen is
    // byte-for-byte the original 8 lines whenever nothing is wrong — a
    // diagnostic that shows a scary number on every install would be worse
    // than the silence it replaced. It only appears here, not on the
    // MANAGER MENU screen (counter-terminal.ts): that screen spends its rows
    // on the button ring — which already outgrew the default pitch (#77) —
    // and a diagnostic would crowd it further.
    const lines = this.terminalLines ?? [
      'STORE #55746   GREEN BAY, WI',
      '',
      'READY.',
      '',
      'PRESS / TO SEARCH CATALOG',
      'AT COUNTER: LEFT = STORE TERMINAL',
      ...posterShortfallLines(textureArrayManager.shortfall, textureArrayManager.layerBudget),
      '',
      '>',
    ];
    ctx.font = `${FONT_PX}px "Courier New", monospace`;
    ctx.fillStyle = palette.text;
    // Body starts one blank row below the title bar; the footer bar (drawn
    // below) reserves its own strip so text never collides with it. The tube's
    // curve eats more of the canvas at the BOTTOM than the side padding does
    // (verified against counterterm shots): anything below ~80% of the canvas
    // vanishes behind the bezel, so the footer bar is pinned above that line
    // rather than mirrored off PAD_Y.
    //
    // #77: the body box seats ~10 default-pitch rows and the manager menu is
    // 12 — the old maxLines slice() dropped MANAGER OVERRIDE and RETURN TO
    // STORE with no trace. fitTerminalPitch keeps this pitch when everything
    // fits and tightens toward 1.0 leading when it doesn't (the bars above
    // and below stay at the default pitch). If even the floor pitch can't
    // seat the list, the clip is loud: a MORE marker in the last visible row
    // plus a console.warn, never a silent drop.
    const bodyTop = PAD_Y + LINE_H * 2;
    // The footer bar sits at the bottom of the safe area: the authored tube face is the
    // whole bezel opening, so the body gets every row the glass can show.
    const footTop = H - PAD_Y - BAR_H;
    const { lineH, maxLines } = fitTerminalPitch(lines.length, LINE_H, FONT_PX, footTop - bodyTop);
    const shown = Math.min(lines.length, maxLines);
    if (lines.length > maxLines) {
      console.warn(`[terminal] body overflow: ${lines.length} lines, ${maxLines} fit at floor pitch — clipping`);
    }
    const cursorIdx = this.terminalCursorLine ?? shown - 1;
    const drawn = lines.slice(0, shown);
    if (lines.length > shown && shown > 0) {
      drawn[shown - 1] = `-- ${lines.length - shown + 1} MORE --`;
    }
    drawn.forEach((line, i) => {
      const y = bodyTop + i * lineH;
      const text = line.slice(0, 40);
      // Reverse video survives a curved tube and keeps the query cursor
      // separate from the result that will open on confirmation.
      const highlighted = i === this.terminalHighlight;
      if (highlighted) {
        ctx.fillStyle = palette.bar;
        ctx.fillRect(PAD_X - CH * 0.5, y - 2, SAFE_W + CH, lineH);
        ctx.fillStyle = palette.ink;
      }
      ctx.fillText(text, PAD_X, y);
      if (highlighted) ctx.fillStyle = palette.text;
      if (i === cursorIdx && this.terminalCursorOn) {
        const w = ctx.measureText(text).width;
        ctx.fillRect(PAD_X + w + CH * 0.4, y + FONT_PX * 0.1, CH * 0.7, FONT_PX * 0.9);
      }
    });

    // ── Footer bar: solid gold status strip (the sandwich, bottom) ──
    ctx.fillStyle = palette.bar;
    ctx.fillRect(PAD_X - CH * 0.5, footTop, SAFE_W + CH, BAR_H);
    ctx.font = `bold ${FONT_PX}px "Courier New", monospace`;
    ctx.fillStyle = palette.ink;
    const footY = footTop + (BAR_H - FONT_PX) / 2;
    // feedback/037 (owner: reword all "be kind rewind" to "please rewind") —
    // was 'BE KIND' paired with the left-aligned 'REMEMBER TO REWIND'.
    ctx.fillText('REMEMBER TO REWIND', PAD_X, footY);
    const rightText = 'PLEASE REWIND';
    ctx.fillText(rightText, PAD_X + SAFE_W - ctx.measureText(rightText).width, footY);

    // LCD stations keep this clean raster. CRT stations copy it, then receive
    // scanlines at the canvas's native pitch and the shared curved-tube mask
    // (crt-tube.ts: rounded corners falling off dark, edge vignette). Nothing
    // here paints a highlight: the room reflection is a separate additive
    // glass pane on the monitor's own dome (glass-reflection.ts), so it moves
    // the camera instead of being frozen into this bitmap. The mask spans the
    // whole canvas: the plane is the tube opening itself (see the safe-area
    // note above), so the rounded tube corners land where the glass meets
    // the bezel. One cached drawImage; the cursor-blink redraw cost is
    // unchanged.
    const crtCanvas = this.terminalCanvas;
    const crtCtx = crtCanvas?.getContext('2d') ?? null;
    if (crtCtx) {
      if (crtCanvas !== canvas) {
        crtCtx.clearRect(0, 0, W, H);
        crtCtx.drawImage(canvas, 0, 0);
      }
      crtCtx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let y = 0; y < H; y += 8) crtCtx.fillRect(0, y, W, 4);
      crtCtx.drawImage(getTubeMaskCanvas(), 0, 0, W, H);
    }

    if (this.terminalTex) this.terminalTex.needsUpdate = true;
    if (this.terminalLcdTex) this.terminalLcdTex.needsUpdate = true;
  }

  // Keep passing reflections while the desk is idle. Close to the tube the
  // same highlight can obscure the first few letters of an entire column.
  // Loading the model after a menu opened must give the same result.
  private monitorGlass(station: number): THREE.MeshPhysicalMaterial {
    const glass = makeCrtGlassMaterial({ intensity: 0.5, roughness: 0.14 });
    if (station === 0) {
      this.terminalGlass = glass;
      this.updateTerminalGlare();
    }
    return glass;
  }

  private updateTerminalGlare() {
    if (this.terminalGlass) this.terminalGlass.opacity = this.terminalLines ? 0.035 : 1;
  }

  // Mirror arbitrary text onto the desk CRTs (the diegetic search terminal
  // feeds its query + results through here every keystroke). Pass null to
  // fall back to the idle screen. `cursorLine` pins the blinking cursor block
  // to a specific line (e.g. 0 for the query line); omitted = last line.
  setTerminalText(lines: string[] | null, cursorLine?: number, highlight?: number) {
    this.terminalLines = lines;
    this.updateTerminalGlare();
    this.terminalCursorLine = cursorLine ?? null;
    this.terminalHighlight = highlight;
    this.drawTerminal();
  }

  // #60: the FIRST drawTerminal() call happens inside build(), which runs
  // before textureArrayManager.init() has counted this store's catalog
  // against the poster layer budget (buildStore() constructs the entrance
  // before buildAllMovieBoxes() stocks the shelves — see three-scene.ts) —
  // so that first paint always shows shortfall=0, whether or not one exists.
  // StoreScene calls this right after buildAllMovieBoxes() returns, once the
  // real number is settled, to repaint the idle screen with it. A no-op
  // while the terminal is showing anything else (menu, search, a sub-screen)
  // — those already redraw themselves from their own live state whenever it
  // changes, and this must never stomp a screen a user is mid-interaction with.
  refreshIdleTerminal(): void {
    if (this.terminalLines === null) this.drawTerminal();
  }

  // Camera dock pose for the diegetic search terminal: stand on the far side
  // of the station-0 screen (the direction its face-normal points, i.e. the
  // clerk side) close enough that the screen fills most of the view. Falls
  // back to the station's known layout position if the CRT model hasn't
  // finished loading yet, so search can be triggered immediately on a cold
  // start without waiting on the GLTF.
  getSearchCameraPose(): { camPos: THREE.Vector3; lookAt: THREE.Vector3 } {
    let width = 1.4, height = 1.05;
    let screenPos: THREE.Vector3;
    let normal: THREE.Vector3;
    if (this.searchScreenMesh) {
      screenPos = new THREE.Vector3();
      this.searchScreenMesh.getWorldPosition(screenPos);
      const quat = new THREE.Quaternion();
      this.searchScreenMesh.getWorldQuaternion(quat);
      const scale = this.searchScreenMesh.getWorldScale(new THREE.Vector3());
      const parameters = (this.searchScreenMesh.geometry as THREE.PlaneGeometry).parameters;
      width = parameters.width * Math.abs(scale.x);
      height = parameters.height * Math.abs(scale.y);
      normal = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
    } else {
      const quat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.searchStationRotY);
      const localOffset = new THREE.Vector3(0, 0.85, 0.6).applyQuaternion(quat);
      screenPos = this.searchStationOrigin.clone().add(localOffset);
      normal = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
    }
    const distance = terminalPictureDistance(width, height, this.ctx.camera.aspect, this.ctx.camera.fov);
    const camPos = screenPos.clone().addScaledVector(normal, distance);
    return { camPos, lookAt: screenPos };
  }

  // ===========================================================================
  // Glossy white plastic rental bag on the inner counter — a soft-body cloth
  // sim that deforms around its contents (src/checkout-bag.ts). The launch
  // flourish drops the chosen movie into its mouth (bagMouthWorld); pickUpBag()
  // pinches the die-cut handle and lifts, the plastic drooping around the
  // tapes, before setting it back down for the exit walk.
  // ===========================================================================

  // Trigger the "you picked up the bag" flourish once the launched case has
  // landed inside it. (`_now` kept for call-site compatibility — the bag runs
  // on its own fixed-step clock.)
  pickUpBag(_now: number) {
    this.bag?.pickUp();
  }

  // Freeze the settled bag so the launch flourish can lay it on its side and
  // carry it off the counter as a rigid piece (see CheckoutBag.freeze).
  freezeBag(): void {
    this.bag?.freeze();
  }

  // Drive the frozen bag's exit pose: lay it flat (logo up) and drag it off the
  // counter toward the door (see CheckoutBag.setExitPose). `worldYaw`, when
  // given, is an absolute upright yaw — the checkout hand-carry uses it so
  // the bag turns with the walker rounding the counter.
  setBagExitPose(layT: number, carry: THREE.Vector3, tumble = 0, worldYaw?: number): void {
    this.bag?.setExitPose(layT, carry, tumble, worldYaw);
  }

  // Make the (single) bag appear and start simulating — called at the start of
  // the checkout flourish. Resets the cloth to its rest pose so each trip looks
  // the same, then the solver runs (sleeping whenever settled) until hideBag().
  showBag(floating = true): void {
    this.bag?.show(floating);
  }

  // Hide + freeze the bag once the exit walk completes; it costs nothing until
  // the next checkout.
  hideBag(): void {
    this.bag?.hide();
  }

  // True while the checkout bag is visible (e.g. a prior harness staging left
  // it up) — debugStageCheckoutExit uses it to reset the cloth deterministically
  // when re-staged from the same boot.
  isBagShown(): boolean {
    return this.bag?.isShown ?? false;
  }

  // Reuse the bag's glossy plastic envMap for the scene's current reflection
  // probe, mirroring updateGlobalMaterialsEnvMap() in video-case.ts so the
  // bag visibly picks up store lighting/reflections.
  setEnvMap(envMap: THREE.Texture | null) {
    this.bag?.setEnvMap(envMap);
  }

  // Drop an item (movie case today, candy per T19) into the bag: it falls from
  // the mouth to a leaning rest pose inside, and the plastic collides with and
  // wraps around it. Caller owns the mesh's geometry/material lifetime — this
  // fixture never disposes them, only detaches once evicted.
  dropIntoBag(mesh: THREE.Object3D) {
    this.bag?.drop(mesh);
  }

  // The bag's physical material (glossy white + printed brand + alphaTest
  // hole) for StoreScene's boot-time GL program warm-up — its shader variant
  // otherwise compiles mid-checkout on first draw.
  getBagWarmupMaterial(): THREE.Material | null {
    return this.bag?.material ?? null;
  }

  // ===========================================================================
  // Tape-return chute (see ./return-slot.ts) — bb-90s theme only. StoreScene
  // triggers the drop ritual on every store re-entry that returns tapes
  // (playback return through the doors, rental back-room release).
  // ===========================================================================

  hasReturnSlot(): boolean {
    return this.returnSlot !== null;
  }

  /** Slide `movies`' cases into the return slot starting at `startAt` (ms). */
  dropReturnedTapes(movies: Movie[], startAt: number): void {
    this.returnSlot?.drop(movies, startAt);
  }

  /** True while the return-drop ritual is animating (pins ACTIVE tier). */
  isReturnDropActive(): boolean {
    return this.returnSlot?.isActive() ?? false;
  }

  /** Harness (`--state return --x <ms>`): pin the ritual at a fixed elapsed. */
  debugFreezeReturnDrop(elapsedMs: number): void {
    this.returnSlot?.debugFreeze(elapsedMs);
  }

  /** The slot opening's world centre (camera framing), or null. */
  getReturnSlotMouth(): THREE.Vector3 | null {
    return this.returnSlot?.mouthWorld ?? null;
  }

  /**
   * World yaw of the slot face's outward normal, n = (sin yaw, 0, cos yaw) —
   * cameras framing the ritual stand along n and look back at the mouth.
   */
  getReturnSlotYaw(): number | null {
    return this.returnSlot?.faceYaw ?? null;
  }

  // Harness hooks (--state bag / baglift): settle the cloth synchronously so
  // screenshots are deterministic, and freeze the carry mid-hold to
  // photograph the droop.
  debugSettleBag(ms: number): void {
    this.bag?.debugFastForward(ms);
  }

  debugHoldBagLift(): void {
    this.bag?.debugHoldLift();
  }

  /**
   * Does update() still have visible work to do this frame? Everything it
   * animates rides along on frames the scene was compositing anyway (it never
   * calls requestRender), so the partial-composite path — which re-draws ONLY
   * the ambient TV screens and leaves the rest of the frame cached (see
   * src/partial-composite.ts) — has to fall back to a full composite whenever
   * the answer is yes, or a due cursor blink / mid-swing door would freeze.
   * Conservative by construction: each clause is the same condition update()
   * itself uses to decide it has work.
   */
  wantsFrame(timeMs: number): boolean {
    if (this.terminalTex && timeMs - this.terminalLastBlink > 530) {
      const camPos = this.ctx.camera.position;
      for (const st of this.terminalStations) {
        if (camPos.distanceToSquared(st) < 144) return true; // a repaint is due
      }
    }
    return this.hasMovingGeometry();
  }

  /** The blinking terminal changes pixels, but only these props change depth. */
  hasMovingGeometry(): boolean {
    if (this.bag?.isShown) return true; // soft-body solver may still be stepping
    // Doors: their lerp is geometric and never exactly lands, so the threshold
    // is perceptual, not numerical. DOOR_SETTLED rad of swing left to go moves
    // a 3 ft leaf by ~0.003 ft over the whole remaining travel — orders of
    // magnitude under a pixel. (At 1e-4 a leaf that shut minutes ago still
    // reported "moving" and blocked the partial composite forever.)
    const DOOR_SETTLED = 1e-3;
    for (const d of this.doors) {
      // Same proximity test updateVestibuleDoors() steers the lerp with.
      const open = this.ctx.camera.position.distanceTo(d.center) < 7.0;
      if (Math.abs(d.currentAngle - (open ? d.openAngle : 0)) > DOOR_SETTLED) {
        return true; // mid-swing
      }
    }
    return false;
  }

  // Per-frame: blink the desk terminal cursor (~530 ms), a cheap 1024x768
  // canvas redraw, drive the bag's pick-up lift/settle and reactive wobble
  // if either is running, and swing/slide the vestibule doors for the player.
  update(timeMs: number): void {
    if (this.terminalTex && timeMs - this.terminalLastBlink > 530) {
      this.terminalLastBlink = timeMs;
      // Gate the redraw on camera distance to the nearest station (< 12.0 ft)
      const camPos = this.ctx.camera.position;
      let nearStation = false;
      for (const st of this.terminalStations) {
        if (camPos.distanceToSquared(st) < 144) {
          nearStation = true;
          break;
        }
      }
      if (nearStation) {
        this.terminalCursorOn = !this.terminalCursorOn;
        this.drawTerminal();
      }
    }
    // Soft-body bag: steps only while shown AND awake (see checkout-bag.ts).
    this.bag?.update(timeMs);

    // Return-chute drop ritual: no-op unless a drop is live.
    this.returnSlot?.update(timeMs);

    // Animate the vestibule doors (swing or slide, per StorefrontSpec.doorStyle)
    // based on player proximity; ring the shop bell the moment one starts opening.
    if (updateVestibuleDoors(this.doors, this.ctx.camera.position)) this.onDoorsOpen?.();
  }

  dispose(): void {
    if (this.group) {
      this.ctx.scene.remove(this.group);
      this.group = null;
    }
    this.terminalTex?.dispose();
    this.terminalLcdTex?.dispose();
    this.terminalTex = null;
    this.terminalLcdTex = null;
    this.terminalCanvas = null;
    this.terminalLcdCanvas = null;
    this.searchScreenMesh = null;
    this.terminalGlass = null;
    this.bagMouthWorld = null;
    this.bag?.dispose(); // dropped items' geometry/materials are caller-owned — only refs drop
    this.bag = null;
    this.returnSlot?.dispose();
    this.returnSlot = null;
    this.doors.forEach(d => d.dispose?.());
    this.doors = [];
  }
}
