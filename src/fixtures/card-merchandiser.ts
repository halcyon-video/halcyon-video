import * as THREE from 'three';
import { BB_ARCHIVO_BLACK } from '../bundled-fonts';
import type { FixtureFactory } from '../fixture-kinds';
import type { FixtureContext } from '../fixtures';
import type { FixturePlacement } from '../store-layout';
import { CARD_MERCHANDISER_SLOT } from '../retail-fixture-specs';
import { installDisplayModel } from './display-model';
import { prepareRetailModel } from './retail-model';

// The original promotion reserved 0.66 × 0.46 ft of the customer-side band.
// Depth limits the uniform scale. All coordinates below use the Meshy mesh's axes.
const SCALE = CARD_MERCHANDISER_SLOT.d / 1.1365733;
const FLOOR = -0.9525539;

function promotion(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#14092a';
  ctx.fillRect(0, 0, 512, 320);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff4fa0';
  ctx.font = `italic 900 64px ${BB_ARCHIVO_BLACK}, sans-serif`;
  ctx.fillText('RENT A GAME', 256, 84);
  ctx.fillStyle = '#39e6d0';
  ctx.fillText('GET A CARD', 256, 158);
  ctx.fillStyle = '#ffd54a';
  ctx.font = '700 34px Arial, sans-serif';
  ctx.fillText("COLLECT 'EM  •  TRADE 'EM", 256, 222);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px Arial, sans-serif';
  ctx.fillText('COLLECT ALL 50', 256, 270);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function build(placement: FixturePlacement, ctx: FixtureContext): () => void {
  const stand = new THREE.Group();
  stand.name = 'card-merchandiser';
  stand.rotation.y = placement.yaw;
  stand.position.set(placement.position.x, Number(placement.options?.surfaceY ?? 0), placement.position.z);
  stand.scale.setScalar(SCALE);
  ctx.scene.add(stand);

  const centered = new THREE.Group();
  centered.position.y = -FLOOR;
  stand.add(centered);
  const fallback = new THREE.Group();
  centered.add(fallback);
  const board = new THREE.MeshStandardMaterial({ color: 0xf0eee8 });
  const box = (name: string, w: number, h: number, d: number, x: number, y: number, z: number,
    material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    fallback.add(mesh);
    return mesh;
  };
  box('base', 1.12, .06, 1.10, 0, FLOOR + .03, 0, board);
  box('pocket-front', 1.12, .32, .05, 0, FLOOR + .17, .52, board);
  for (const side of [-1, 1]) box('pocket-side', .04, .32, .96, side * .54, FLOOR + .17, .02, board);
  const back = box('folded-header', 1.05, 1.85, .025, 0, -.01, -.16, board);
  back.rotation.x = -.104;
  for (const [i, color] of [0x2f86d4, 0x27ae60, 0xe23a2e].entries()) {
    const packet = box('booster-packet', .87, 1.08, .065, 0, -.34, .34 - .16 * i,
      new THREE.MeshStandardMaterial({ color, roughness: .4 }));
    packet.rotation.x = -.13;
  }

  // Measured at five points across the exposed board. Its front slopes from
  // z=-0.19 at y=.32 to z=-.25 at y=.92. Leave a thin print offset.
  const print = promotion();
  const label = new THREE.Mesh(new THREE.PlaneGeometry(.86, .5375),
    new THREE.MeshStandardMaterial({ map: print, roughness: .65 }));
  label.name = 'trading-card-promotion';
  label.position.set(0, .63, -.212);
  label.rotation.x = -.104;
  centered.add(label);
  const dispose = installDisplayModel(ctx, centered, fallback,
    'models/card-merchandiser.glb', {}, undefined, model => {
      model.traverse(o => { if (o instanceof THREE.Mesh) o.name = 'folded-display-and-seated-packets'; });
      prepareRetailModel(model);
    });
  return () => {
    dispose();
    stand.removeFromParent();
    const materials = new Set<THREE.Material>();
    stand.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        materials.add(object.material);
      }
    });
    materials.forEach(material => material.dispose());
    print.dispose();
  };
}

export const cardMerchandiser: FixtureFactory = (placement, ctx) => {
  let release: (() => void) | undefined;
  return {
    placement,
    build() { release?.(); release = build(placement, ctx); },
    update() {},
    dispose() { release?.(); release = undefined; },
  };
};
