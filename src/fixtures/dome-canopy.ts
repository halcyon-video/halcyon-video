import * as THREE from 'three';
import { NR_BAY_WIDTH } from '../nr-run-layout';
import { DOME_CANOPY as spec, type DomeMount } from '../retail-fixture-specs';
import type { FixtureFactory } from '../fixture-kinds';
import type { NrTopperRun } from './new-release-toppers';
import { installDisplayModel } from './display-model';

// The reference has open wall between the two printed shells. Center them on
// real bays and skip the section cut out for the television bank.
export function domeMounts(runs: NrTopperRun[]): DomeMount[] {
  const mounts: DomeMount[] = [];
  for (const run of runs) {
    const bays = Math.floor((run.length + .001) / NR_BAY_WIDTH);
    const count = Math.min(2, Math.ceil(bays / 2));
    for (let i = 0; i < count; i++) {
      const bay = Math.floor((i + .5) * bays / count);
      const x = (bay + .5) * NR_BAY_WIDTH - run.length / 2;
      const point = run.parent.localToWorld(new THREE.Vector3(x, run.topY, run.frontZ));
      mounts.push({ x: point.x, y: point.y, z: point.z, yaw: run.parent.rotation.y, dvd: mounts.length % 2 === 1 });
    }
  }
  return mounts;
}

function facePrint(dvd: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#ffe193'; pen.textAlign = 'center';
  pen.font = 'bold 48px Georgia, serif';
  pen.fillText('New Releases', 256, dvd ? 107 : 86, 444);
  if (dvd) {
    pen.font = 'italic bold 38px Arial, sans-serif';
    pen.fillText('DVD', 256, 48);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export const domeCanopies: FixtureFactory = (placement, ctx) => {
  let release: (() => void) | undefined;
  return { placement, build() {
    release?.();
    const bays = placement.options?.bays as DomeMount[];
    const root = new THREE.Group(); root.name = placement.id;
    const fallback = new THREE.Group(); root.add(fallback); ctx.scene.add(root);
    const matrices: THREE.Matrix4[] = [];
    const black = new THREE.MeshStandardMaterial({ color: 0x171619, roughness: .48 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xdca839, metalness: .27 });
    const textures = [facePrint(false), facePrint(true)];
    const inks = textures.map(map => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    // The imported shell has an open front lip. A separate arched fascia
    // follows its inside edge and carries print while leaving the underside open.
    const arch = new THREE.Shape();
    arch.moveTo(-1.52, .13); arch.lineTo(1.52, .13); arch.lineTo(1.52, .45);
    arch.quadraticCurveTo(0, 1.28, -1.52, .45); arch.closePath();
    const fascia = new THREE.ExtrudeGeometry(arch, { depth: .035, bevelEnabled: false, curveSegments: 16 });
    const printPlane = new THREE.PlaneGeometry(2.28, .57);
    const crest = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const angle = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .11 : .24;
      const x = Math.cos(angle) * r, y = Math.sin(angle) * r;
      if (i === 0) crest.moveTo(x,y); else crest.lineTo(x,y);
    }
    crest.closePath();
    const crestShape = new THREE.ExtrudeGeometry(crest, { depth: .035, bevelEnabled: false });
    const bracket = new THREE.BoxGeometry(.07, .18, .19);
    const shell = new THREE.ExtrudeGeometry(arch, { depth: 1.15, bevelEnabled: false });
    for (const bay of bays) {
      const mount = new THREE.Group(); mount.position.set(bay.x,bay.y,bay.z);
      mount.rotation.y = bay.yaw; mount.name = bay.dvd ? 'dvd-dome' : 'release-dome'; root.add(mount);
      const plaque = new THREE.Mesh(fascia, black); plaque.position.z = 1.21; mount.add(plaque);
      const print = new THREE.Mesh(printPlane, inks[Number(bay.dvd)]);
      print.position.set(0, .485, 1.249); mount.add(print);
      if (!bay.dvd) {
        const star = new THREE.Mesh(crestShape, gold);
        const stem = new THREE.Mesh(bracket, black);
        stem.position.set(0, .9, 1.32); mount.add(stem);
        star.position.set(0, 1.015, 1.41); mount.add(star);
      }
      const builtIn = new THREE.Mesh(shell, black);
      mount.updateMatrix(); builtIn.applyMatrix4(mount.matrix); fallback.add(builtIn);
      const transform = new THREE.Matrix4().makeScale(spec.scale,spec.scale,spec.scale);
      transform.setPosition(0, -spec.minY * spec.scale, -spec.rearZ * spec.scale);
      matrices.push(mount.matrix.clone().multiply(transform));
    }
    const removeModel = installDisplayModel(ctx,root,fallback,'models/dome-canopy.glb',{},undefined,model => {
      model.updateMatrixWorld(true);
      const originals: THREE.Mesh[] = [];
      model.traverse(o => { if (o instanceof THREE.Mesh) originals.push(o); });
      for (const original of originals) {
        const batch = new THREE.InstancedMesh(original.geometry, original.material, matrices.length);
        batch.name = 'curved-shell-rim-and-rear-brackets'; batch.receiveShadow = true;
        matrices.forEach((matrix,i) => batch.setMatrixAt(i, matrix.clone().multiply(original.matrixWorld)));
        batch.computeBoundingSphere();
        original.removeFromParent(); model.add(batch);
      }
    });
    release = () => {
      removeModel(); root.removeFromParent();
      for (const resource of [black,gold,fascia,printPlane,crestShape,bracket,shell,...textures,...inks]) resource.dispose();
    };
  }, update() {}, dispose() { release?.(); release = undefined; } };
};
