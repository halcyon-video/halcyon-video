import * as THREE from 'three';
import type { FixtureContext, FixtureSlot, SlottedFixture } from '../fixtures';
import type { FixturePlacement } from '../store-layout';
import { CASE_DEPTH, CASE_HEIGHT } from '../video-case';
import { layoutFace } from '../promo-campaigns';
import type { Footprint } from '../layout-validator';
import { SELL_THROUGH_TABLE_SPEC } from '../retail-fixture-specs';
import { installDisplayModel } from './display-model';
import { SALE_TIERS, TABLE_FLOOR, TABLE_SCALE } from './sell-through-table-layout';

export class SellThroughTable implements SlottedFixture {
  cols = 6;
  capacity = this.cols * SALE_TIERS.length;
  genre = 'Videos for sale';
  shelfHeights = SALE_TIERS.map(tier => (tier.y - TABLE_FLOOR) * TABLE_SCALE);
  private stand = new THREE.Group();
  private removeModel?: () => void;
  private slots: FixtureSlot[] = [];

  constructor(public placement: FixturePlacement, private ctx: FixtureContext) {}

  getSlots(): FixtureSlot[] { return this.slots; }
  getFootprint(): Footprint | null {
    if (!this.slots.length) return null;
    const { w, d, clearance } = SELL_THROUGH_TABLE_SPEC;
    return { label: `fixture:${this.placement.id}`, kind: 'fixture', cx: this.stand.position.x,
      cz: this.stand.position.z, yaw: this.stand.rotation.y, w, d, clearance };
  }

  build(): void {
    const { placement, ctx, stand } = this;
    if (ctx.activeTheme.id !== 'bb-1993') return;
    const catalog = new Map(ctx.libraries.flatMap(lib => lib.movies).filter(m =>
      !m.game && !m.isSeries && !m.comingSoon && !m.discovery && !m.collectionGap).map(m => [m.id, m]));
    const horror = [...catalog.values()].filter(m => m.genres.some(g => g.toLowerCase() === 'horror'));
    const stock = layoutFace(horror.length ? horror : [...catalog.values()], SALE_TIERS.length, this.cols);
    if (!stock.length) return;
    stand.name = 'sell-through-table';
    stand.position.set(placement.position.x, 0, placement.position.z);
    stand.rotation.y = placement.yaw;
    ctx.scene.add(stand);
    const fallback = new THREE.Group();
    stand.add(fallback);
    const laminate = new THREE.MeshStandardMaterial({color: 0x242426, roughness: .52});
    const acrylic = new THREE.MeshStandardMaterial({color: 0xddebf5, transparent: true, opacity: .14, depthWrite: false});
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      fallback.add(mesh);
    };
    const sin = Math.sin(placement.yaw), cos = Math.cos(placement.yaw);
    SALE_TIERS.forEach((tier, row) => {
      const y = this.shelfHeights[row], z = tier.z * TABLE_SCALE;
      const depth = (row ? .415 : .768) * TABLE_SCALE;
      box(6, y, depth, 0, y / 2, row ? -.175 * TABLE_SCALE : 0, laminate);
      for (const edge of tier.edges) {
        box(.023, .53, .86, edge * TABLE_SCALE, y + .265, z, acrylic);
      }
      for (let col = 0; col < this.cols; col++) {
        const x = (tier.edges[col] + tier.edges[col + 1]) * TABLE_SCALE / 2;
        this.slots.push({ movie: stock[row * this.cols + col], side: 'front', shelfIdx: row, col,
          restingX: stand.position.x + x * cos + z * sin, restingY: y + CASE_HEIGHT / 2,
          restingZ: stand.position.z - x * sin + z * cos, restingRotY: placement.yaw, restingRotX: 0,
          depth: CASE_DEPTH, key: `fixture_${placement.id}_side_front_shelf_${row}_col_${col}` });
      }
    });
    this.removeModel = installDisplayModel(ctx, stand, fallback, 'models/sell-through-table.glb', {},
      new THREE.Vector3().setScalar(TABLE_SCALE), model => {
        model.position.y = -TABLE_FLOOR * TABLE_SCALE;
      });
  }

  update(): void {}
  dispose(): void {
    this.removeModel?.();
    this.stand.removeFromParent();
    const materials = new Set<THREE.Material>();
    this.stand.traverse(o => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); materials.add(o.material); }
    });
    materials.forEach(m => m.dispose());
    this.slots = [];
  }
}
