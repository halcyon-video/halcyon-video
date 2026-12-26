import { ensureBundledFont } from './bundled-fonts';

/** Paint now, and again once the bundled face has landed. If the face is here already, once will do. */
export function paintWithFont(family: string, paint: () => void): void {
  let painted = false;
  ensureBundledFont(family, () => { painted = true; paint(); });
  if (!painted) paint();
}
