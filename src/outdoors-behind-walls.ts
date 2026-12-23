import * as THREE from 'three';

/** The room's shell in world feet: solid side walls towards the back, a solid back wall. */
export interface RoomShell { left: number; right: number; back: number; front: number; ceiling: number }

/** Slack for corner posts and for whatever stands proud of the walls. */
const MARGIN = .5;
const corner = new THREE.Vector3();

/**
 * True when all a camera can see ends on the back wall, the floor or the
 * ceiling: it stands in the room and its four corner rays reach the back wall
 * between the side walls. The windows, the ribbon in the side walls and the
 * doors are then all outside the picture, and with them everything outdoors.
 */
export function viewEndsOnBackWall(camera: THREE.Camera, room: RoomShell): boolean {
  const e = camera.matrixWorld.elements, x = e[12], y = e[13], z = e[14];
  if (!(x > room.left + MARGIN && x < room.right - MARGIN && y > MARGIN && y < room.ceiling - MARGIN
    && z > room.back + MARGIN && z < room.front - MARGIN)) return false;
  for (let i = 0; i < 4; i++) {
    corner.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 1).applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld);
    const dz = corner.z - z;
    if (dz >= 0) return false; // this corner never reaches the back wall
    const at = x + (corner.x - x) * (room.back - z) / dz;
    if (at < room.left + MARGIN || at > room.right - MARGIN) return false;
  }
  return true;
}

let current: { frustum: THREE.Frustum; closed: boolean } | undefined;
let outdoors = new WeakSet<THREE.Object3D>(), indoors = new WeakSet<THREE.Object3D>();
let roots: () => readonly (THREE.Object3D | null | undefined)[] = () => [];

function isOutdoors(object: THREE.Object3D): boolean {
  if (outdoors.has(object)) return true;
  if (indoors.has(object)) return false;
  const all = roots();
  let at: THREE.Object3D | null = object;
  while (at && !all.includes(at)) at = at.parent;
  (at ? outdoors : indoors).add(object);
  return !!at;
}

/** The same planes to the last bit: the visitor's own view, not a shadow map's or a mirror's. */
const same = (a: THREE.Frustum, b: THREE.Frustum) =>
  a.planes.every((plane, i) => plane.constant === b.planes[i].constant && plane.normal.equals(b.planes[i].normal));

let installed = false;
function install(): void {
  if (installed) return;
  installed = true;
  const before = THREE.Frustum.prototype.intersectsObject;
  THREE.Frustum.prototype.intersectsObject = function (this: THREE.Frustum, object: THREE.Object3D): boolean {
    if (current?.closed && isOutdoors(object) && same(this, current.frustum)) return false;
    return before.call(this, object);
  };
}

/**
 * The lot, the sidewalk, the facade and the photograph beyond them go all the
 * way round the room, so their bounds always meet the view and a visitor facing
 * the shelves still uploaded and drew every one of them behind the back wall.
 * Leave them out of `camera`'s own picture while it ends on that wall. They
 * stay visible objects: shadow maps, mirrors and the first view through a
 * window ask for themselves and get them in that same frame.
 */
export function leaveOutdoorsBehindWalls(
  scene: THREE.Scene, camera: THREE.Camera, room: RoomShell, outside: typeof roots,
): void {
  install();
  outdoors = new WeakSet(); indoors = new WeakSet(); roots = outside;
  const view = { frustum: new THREE.Frustum(), closed: false }, projection = new THREE.Matrix4();
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (...args) {
    before.apply(this, args);
    const eye = args[2] as THREE.Camera & { reversedDepth?: boolean };
    current = view;
    view.closed = eye === camera && viewEndsOnBackWall(camera, room);
    if (view.closed) view.frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), THREE.WebGLCoordinateSystem, eye.reversedDepth);
  };
}
