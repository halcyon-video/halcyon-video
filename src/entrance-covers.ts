// Which covers a store that is still being built will ask for first.
//
// The boot fetches some covers ahead (poster-prefetch.ts). It used to take the
// first 640 titles of the catalog, in the server's order. The boxes by the door
// come from the floor plan, so in a library of thousands next to none of those
// covers were ever asked for, and they were downloaded again on every visit.
import type { Movie } from './jellyfin';
import type { StorePlan } from './store-plan';
import type { SlottedFixture } from './fixtures';
import { SECTION_CAPACITY, UNIT_DEPTH, UNIT_SECTIONS, UNIT_SIDE_CAPACITY } from './store-layout.ts';

/** As far as store-stock's updateLOD promotes covers, in feet. */
const REACH = 30;
/** Four of its batches: the entrance view, not the whole front of a large store. */
export const ENTRANCE_COVERS = 96;

/** The titles standing nearest to `eye`, nearest first, each once. */
export function coversNear(eye: { x: number; z: number }, plan: StorePlan, fixtures: readonly SlottedFixture[]): Movie[] {
  const near: { d: number; movies: (Movie | null)[] }[] = [];
  const consider = (x: number, z: number, movies: () => (Movie | null)[]) => {
    const d = Math.hypot(x - eye.x, z - eye.z);
    if (d <= REACH) near.push({ d, movies: movies() });
  };
  for (const fixture of fixtures) for (const slot of fixture.getSlots()) {
    consider(slot.restingX, slot.restingZ, () => [slot.movie]);
  }
  for (const unit of plan.shelvingUnits) for (const side of ['front', 'back'] as const) {
    if (unit.singleSided && side === 'back') continue;
    const { libraryIdx, block } = plan.faceOwner(unit, side);
    const outward = (side === 'front' ? unit.browseSign : -unit.browseSign) * UNIT_DEPTH / 2;
    for (let section = 0; section < UNIT_SECTIONS; section++) {
      const at = plan.unitToWorld(unit, unit.xCenter + outward,
        plan.aisleColZ(unit, (section + .5) * unit.cols / UNIT_SECTIONS - .5, side));
      const start = block * UNIT_SIDE_CAPACITY + section * SECTION_CAPACITY;
      consider(at.x, at.z, () => plan.layoutFor(libraryIdx).entries.slice(start, start + SECTION_CAPACITY));
    }
  }
  near.sort((a, b) => a.d - b.d);
  const first = new Set<Movie>();
  for (const { movies } of near) for (const movie of movies) {
    if (movie?.posterUrl && first.size < ENTRANCE_COVERS) first.add(movie);
  }
  return [...first];
}
