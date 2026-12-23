// A phone tap that picked nothing up, answered instead of ignored.
//
// From across the store a case is narrower than a fingertip, and out of reach
// besides (store-walk.ts's WALK_INTERACT_RANGE), so a stranger told to TAP A MOVIE tapped one
// from the doorway and the store sat there. Two answers: close by, the finger
// gets the case it all but touched; farther off, the line on screen says to
// walk closer. Mouse and headset aim are exact and never come here.
import type * as THREE from 'three';
import type { MovieSlot } from './store-layout.ts';
import type { StoreScene } from './three-scene.ts';

export const WALK_CLOSER = 'WALK CLOSER TO PICK IT UP';
/** Feet between where the finger landed and the middle of the case it meant. */
const NEAR_MISS_FT = 0.8;
let restore = 0;

function sayWalkCloser(): void {
  const hint = document.getElementById('browse-hint');
  if (!hint || hint.textContent === WALK_CLOSER) return;
  const before = hint.textContent;
  hint.textContent = WALK_CLOSER;
  window.clearTimeout(restore);
  // Anything else that has written the line since then keeps it.
  restore = window.setTimeout(() => { if (hint.textContent === WALK_CLOSER) hint.textContent = before; }, 4000);
}

/** The shelved case whose middle is nearest `point`, if the finger nearly had it. */
export function nearestCase(slots: Iterable<MovieSlot>, point: { x: number; y: number; z: number }, within = NEAR_MISS_FT): MovieSlot | null {
  let found: MovieSlot | null = null, best = within * within;
  for (const slot of slots) {
    if (slot.hidden) continue;
    const dx = slot.restingX - point.x, dy = slot.restingY - point.y, dz = slot.restingZ - point.z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d < best) { best = d; found = slot; }
  }
  return found;
}

export function answerMissedTap(scene: Pick<StoreScene, 'slotsByPosition' | 'walkInspectSlot'>, hits: THREE.Intersection[], reach: number): boolean {
  // The first solid thing under the finger; glass and shadow planes are not it.
  const hit = hits.find(h => h.object.visible && !h.object.userData.excludeFromSSAO);
  if (!hit) return false;
  const near = hit.distance <= reach;
  const slot = nearestCase(scene.slotsByPosition.values(), hit.point, near ? undefined : 1.5);
  if (!slot) return false;
  if (near) scene.walkInspectSlot(slot);
  else sayWalkCloser();
  return true;
}
