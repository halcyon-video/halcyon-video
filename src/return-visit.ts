// Coming back to a page the phone threw away.
//
// A tab left for an hour is often discarded, and a lost graphics context can
// only be cured by a reload. Either way the visitor did not ask to start over,
// yet they were asked for the store year again and set down at the door. This
// keeps the year and the spot on the floor, for reloads they did not choose. A
// refresh they did choose still starts at the door, with the year to pick.
import type { StoreScene } from './three-scene.ts';

const KEY = 'halcyon_return_visit';
const KEEP_MS = 12 * 3600_000;
export interface VisitPlace { at: number; ours: boolean; x: number; y: number; z: number; yaw: number; pitch: number }

export function parseVisit(raw: string | null, discarded: boolean, now: number): VisitPlace | null {
  try {
    const place = JSON.parse(raw ?? 'null') as VisitPlace | null;
    if (!place || !(place.ours || discarded) || !(now - place.at < KEEP_MS)) return null;
    return [place.x, place.y, place.z, place.yaw, place.pitch].every(Number.isFinite) ? place : null;
  } catch { return null; }
}

let returning: VisitPlace | null | undefined;
function visit(): VisitPlace | null {
  if (returning === undefined) {
    const discarded = !!(document as Document & { wasDiscarded?: boolean }).wasDiscarded;
    try {
      returning = parseVisit(sessionStorage.getItem(KEY), discarded, Date.now());
      sessionStorage.removeItem(KEY);
    } catch { returning = null; }
  }
  return returning;
}
/** The visitor already chose a year in this visit and lost the page since. */
export function isReturnVisit(): boolean { return visit() !== null; }

let scene: StoreScene | null = null;
let leaving = false;
export function rememberVisit(ours: boolean): void {
  // Our own reload hides the page on its way out; that must not rewrite the note.
  if (!scene || leaving) return;
  leaving = ours;
  const back = scene.isWalkAroundMode ? null : scene.walkReturnPose;
  if (!scene.isWalkAroundMode && !back) return;
  const deg = 180 / Math.PI;
  const place: VisitPlace = { at: Date.now(), ours, x: back?.x ?? scene.camera.position.x, y: 5.5, z: back?.z ?? scene.camera.position.z,
    yaw: (back?.yaw ?? scene.yaw) * deg, pitch: (back?.pitch ?? scene.pitch) * deg };
  try { sessionStorage.setItem(KEY, JSON.stringify(place)); } catch { /* storage refused: they start at the door */ }
}

/** Called for every built scene; the first one takes a returning visitor back to their spot. */
export function resumeVisit(built: StoreScene): void {
  const place = visit();
  const first = scene === null;
  scene = built;
  if (first) window.addEventListener('visibilitychange', () => { if (document.hidden) rememberVisit(false); }, true);
  if (first && place && built.isWalkAroundMode) built.teleportWalk(place.x, place.z, place.yaw, place.pitch, place.y);
  returning = null;
}
