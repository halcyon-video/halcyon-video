import { Box3, Frustum, Vector3, type BufferGeometry, type Mesh, type Object3D } from 'three';

/** Below this radius the sphere is already a close fit. */
const LARGE = 4;
/** Slack for shaders that move vertices a little. */
const MARGIN = .5;
const corner = new Vector3();
type Fit = { version: number; box: Box3; trusted: boolean };
const fits = new WeakMap<BufferGeometry, Fit>();

function fitOf(geometry: BufferGeometry): Fit {
  const position = geometry.getAttribute('position') as unknown as { version?: number; data?: { version: number } } | undefined;
  const version = position?.version ?? position?.data?.version ?? -1;
  let fit = fits.get(geometry);
  if (!fit || fit.version !== version) {
    const box = position ? new Box3().setFromBufferAttribute(geometry.getAttribute('position') as never) : new Box3();
    const sphere = geometry.boundingSphere;
    // A sphere somebody set by hand, larger than its geometry, says that more
    // is drawn than the vertices show. Leave those to the sphere.
    const trusted = !!sphere && !box.isEmpty()
      && sphere.radius <= box.getSize(corner).length() / 2 * 1.001 + 1e-4
      && !Object.keys(geometry.morphAttributes).length;
    fit = { version, box: box.expandByScalar(MARGIN), trusted };
    fits.set(geometry, fit);
  }
  return fit;
}

/** True only when the mesh's own box lies wholly outside one frustum plane. */
export function boxOutside(frustum: Frustum, object: Object3D): boolean {
  const mesh = object as Mesh & { isInstancedMesh?: boolean; isBatchedMesh?: boolean; isSkinnedMesh?: boolean };
  if (!mesh.isMesh || mesh.isInstancedMesh || mesh.isBatchedMesh || mesh.isSkinnedMesh) return false;
  const sphere = mesh.geometry.boundingSphere;
  if (!sphere || sphere.radius < LARGE) return false;
  const { box, trusted } = fitOf(mesh.geometry);
  if (!trusted) return false;
  for (const plane of frustum.planes) {
    let outside = true;
    for (let i = 0; i < 8 && outside; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
        .applyMatrix4(mesh.matrixWorld);
      outside = plane.distanceToPoint(corner) < 0;
    }
    if (outside) return true;
  }
  return false;
}

let installed = false;
/**
 * Three drops what is out of sight by its bounding sphere. The sphere round a
 * long wall or a pane of the shopfront reaches far into the room, so a visitor
 * facing the shelves still compiled and drew the glass behind their back.
 * After the sphere has said yes, large plain meshes now have to pass with their
 * box too. A box outside a plane has no pixel in the picture (nor in a shadow
 * map, whose camera asks the same question), so nothing that shows is lost.
 */
export function cullByBox(): void {
  if (installed) return;
  installed = true;
  const bySphere = Frustum.prototype.intersectsObject;
  Frustum.prototype.intersectsObject = function (this: Frustum, object: Object3D): boolean {
    return bySphere.call(this, object) && !boxOutside(this, object);
  };
}
