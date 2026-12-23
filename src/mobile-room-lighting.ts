import * as THREE from 'three';
import { assetUrl } from './asset-url';
import { compactAssets } from './mobile-assets';
import { roomFile } from './entry-files';
import { getActiveTheme } from './themes';

type Room = {
  /** Renders the stand-in that lights the room whenever no shipped map does. */
  bake: () => THREE.Texture;
  fallback: THREE.Texture | null;
  drawn: boolean;
  texture: THREE.DataTexture | null;
  intensity: number;
};
const rooms = new WeakMap<THREE.Scene, Room>();
export function updateMobileRoomLighting(scene: THREE.Scene, mode: string): void {
  const room = rooms.get(scene); if (!room) return;
  if (scene.environment !== pending && scene.environment !== room.texture && scene.environment !== room.fallback) { rooms.delete(scene); return; }
  const shipped = mode === 'day' ? room.texture : null;
  scene.environment = shipped ?? room.fallback ?? (room.drawn ? room.fallback = room.bake() : pending);
  if (room.texture) scene.environmentIntensity = shipped ? room.intensity : .55;
}

/** Call before the room is first drawn. The shipped map has normally arrived;
 * if it has not (or never will), this is when its stand-in gets baked. */
export function settleMobileRoomLighting(scene: THREE.Scene, mode: string): void {
  const room = rooms.get(scene); if (!room) return;
  room.drawn = true;
  updateMobileRoomLighting(scene, mode);
}

/** Offline Three.js PMREM bake of the shipped daytime room, including its real
 * ceiling lights, shelving and finishes. Mobile samples this prefiltered map;
 * it never renders six room views or recompiles the store to bake reflections.
 * Floor/wall contact AO and static cast shadows remain layout-specific.
 */
/** Cube face size of every shipped baked map (384×512 CubeUV). A bootstrap
 * environment at this size shares its shader variant, so the map's arrival
 * mid-preparation cannot invalidate the prepared lit-material programs. */
export const BAKED_ROOM_CUBE_SIZE = 128;
export function mobileRoomLightingExpected(): boolean {
  return compactAssets() && (localStorage.getItem('bb_outside') || 'day') === 'day'
    && typeof DecompressionStream !== 'undefined';
}

/** Holds the environment's place while the room is built and its programs are
 * prepared: same size and mapping as the shipped map, so the same programs.
 * It is never drawn, so its pixels are never needed. */
const pending = new THREE.Texture({ width: 3 * BAKED_ROOM_CUBE_SIZE, height: 4 * BAKED_ROOM_CUBE_SIZE });
pending.mapping = THREE.CubeUVReflectionMapping;

/** The shipped maps lie byte by byte in planes (all first bytes of every pixel,
 * then all second bytes): the same light, a quarter fewer bytes after gzip. */
export function fromPlanes(planes: ArrayBuffer): ArrayBuffer {
  const from = new Uint8Array(planes), to = new Uint8Array(from.length), pixels = from.length / 8;
  for (let plane = 0, read = 0; plane < 8; plane++) for (let i = 0, write = plane; i < pixels; i++, write += 8) to[write] = from[read++];
  return to.buffer;
}

/** `bake` renders the stand-in environment. It links nine programs one after
 * the other with the visitor waiting, so it runs only if the room has to be
 * drawn without the shipped map: a slow connection, a failed download, or a
 * later change of the hour. */
export function loadMobileRoomLighting(scene: THREE.Scene, signal: AbortSignal, bake: () => THREE.Texture, render: () => void, mode: () => string): () => void {
  let texture: THREE.DataTexture | undefined, disposed = false;
  const era = getActiveTheme().id;
  if (!mobileRoomLightingExpected()) { scene.environment = bake(); return () => {}; }
  scene.environment = pending;
  const room: Room = {bake, fallback: null, drawn: false, texture: null, intensity: .55};
  rooms.set(scene, room);
  void roomFile(Promise.all([
    fetch(assetUrl(`lighting/${era}/store-environment.json`), {signal}).then(r => { if (!r.ok) throw Error('Lighting metadata unavailable'); return r.json(); }),
    fetch(assetUrl(`lighting/${era}/store-environment.planes.gz`), {signal}).then(async r => {
      if (!r.ok) throw Error('Lighting map unavailable');
      const bytes = await r.arrayBuffer();
      // Some static hosts send Content-Encoding: gzip for .gz files, so fetch
      // has already decoded them. Others deliver the compressed bytes verbatim.
      const signature = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
      return signature[0] === 31 && signature[1] === 139
        ? new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
        : bytes;
    }),
  ])).then(([meta, buffer]) => {
    if (disposed || signal.aborted || (scene.environment !== pending && scene.environment !== room.fallback)) return;
    if (!Number.isInteger(meta.width) || !Number.isInteger(meta.height) || meta.width * meta.height * 8 !== buffer.byteLength) throw Error('Invalid baked lighting');
    if (meta.height !== 4 * BAKED_ROOM_CUBE_SIZE) console.warn('[lighting] Baked map size differs from the bootstrap; lit programs will recompile');
    texture = new THREE.DataTexture(new Uint16Array(fromPlanes(buffer)), meta.width, meta.height, THREE.RGBAFormat, THREE.HalfFloatType);
    texture.name = `Offline daytime ${era} store lighting`;
    texture.mapping = THREE.CubeUVReflectionMapping;
    texture.colorSpace = THREE.LinearSRGBColorSpace;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false; texture.needsUpdate = true;
    room.texture = texture; room.intensity = meta.intensity;
    updateMobileRoomLighting(scene, mode());
    render();
  }).catch(error => { if (!signal.aborted && !disposed) console.warn('[lighting] Keeping fallback room lighting:', error); });
  return () => { disposed = true; rooms.delete(scene); if (scene.environment === texture) scene.environment = room.fallback; texture?.dispose(); };
}
