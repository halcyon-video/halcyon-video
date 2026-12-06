import type { Footprint } from './layout-validator.ts';
import type { FixturePlacement } from './store-layout.ts';

// Counter-band footprint. The counter owns its floor clearance.
export const CARD_MERCHANDISER_SLOT = { w: .66, d: .46, offset: -1.35 } as const;

export function cardMerchandiserPlacement(theme: string, games: number,
  band?: { pos: { x: number; y: number; z: number }; yaw: number }): FixturePlacement | undefined {
  if (theme !== 'bb-1993' || !games || !band) return;
  const { offset } = CARD_MERCHANDISER_SLOT;
  return {
    id: 'card-merchandiser', kind: 'card-merchandiser', yaw: band.yaw,
    position: { x: band.pos.x + offset * Math.cos(band.yaw), z: band.pos.z - offset * Math.sin(band.yaw) },
    options: { surfaceY: band.pos.y },
  };
}

// The four-sided floor stand reserves a 2 ft core plus two 0.5 ft ledges.
export const SALE_PYRAMID_WIDTH = 3;

export const SELL_THROUGH_TABLE_SPEC = { w: 6.2, h: 3.1, d: 2.7, clearance: 3 } as const;

// Conservative envelopes include both the exported models and loading fallbacks.
// Feet; floor origin, X across and local +Z toward the customer.
export const RETAIL_FIXTURE_SPECS = {
  'acrylic-popcorn-bin': { w: 2.2, h: 4, d: 2.2, clearance: 3 },
  'rotating-merchandiser': { w: 2.2, h: 5.25, d: 2.2, clearance: 3 },
  'two-door-cooler': { w: 4.2, h: 6.5, d: 2.6, clearance: 1.5 },
  'chest-freezer': { w: 3.9, h: 2.8, d: 2.3, clearance: 1.5 },
  'candy-wall-gondola': { w: 4, h: 5, d: 1.6, clearance: 1.5 },
  'tape-cleaner-sidekick': { w: 2.1, h: 5.2, d: 1.0, clearance: 1.5 },
  'secondary-service-counter': { w: 5.4, h: 3.8, d: 2.9, clearance: 1.5 },
} as const;
export type RetailFixtureKind = keyof typeof RETAIL_FIXTURE_SPECS;
export function retailFixtureFootprint(kind: RetailFixtureKind, placement: FixturePlacement): Footprint {
  const { w, d, clearance } = RETAIL_FIXTURE_SPECS[kind];
  return { label: `fixture:${placement.id}`, kind: 'fixture',
    cx: placement.position.x, cz: placement.position.z, w, d, yaw: placement.yaw, clearance };
}

// The shell spans one wall bay, with room for its end panels on both sides.
// Meshy datum is the center of the shell, with the brackets at negative Z.
export const DOME_CANOPY = { width: 4.12, scale: 4.12 / 1.90315, minY: -.28228, rearZ: -.3234 } as const;
export interface DomeMount { x: number; y: number; z: number; yaw: number; dvd: boolean }

export function domeCanopyPlacement(theme: string, wood: boolean, bays: DomeMount[]): FixturePlacement | null {
  if (theme !== 'bb-2000' || wood || !bays.length) return null;
  return { id: 'wall-dome-canopies', kind: 'dome-canopy', position: { x: 0, z: 0 }, yaw: 0, options: { bays } };
}
