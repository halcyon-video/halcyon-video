// Device gate — the first thing a stranger's browser hits.
//
// A browser without WebGL2 (a VM, a locked-down work laptop, an old tablet,
// software rendering) cannot start 3D StoreScene rendering — its constructor
// throws, leaving a blank room.
//
// 2.5D flat mode is built out of real DOM elements (src/flat/) and needs no WebGL
// at all. This gate detects browsers lacking WebGL2 and offers flat mode instead
// of letting the boot fail. WebGL2-capable phones enter the 3D store directly.
//
// Deliberately self-contained: its own <style>, no dependency on the 3D stack,
// no dependency on styles.css having loaded. It runs on the paths where things
// are already going wrong, so it assumes as little as possible. The only thing
// it borrows is the house emblem in index.html's <defs> and the theme's palette
// custom properties (never a hardcoded house color — see CLAUDE.md signage
// rule 2), each with a fallback for the case where the theme never applied.
import { getSetting, setSetting } from './settings';
import { graphicsJustCrashed } from './loss-count';

/** Remembered answer, so a returning visitor is never asked twice. */
const ANSWER_KEY = 'bb_device_gate';
const TOUR_URL = 'https://youtu.be/TCkEpeL8Y3w';

export type GateReason = 'no-webgl2';

/** How long to wait before asking a browser that refused once more, twice. */
const ASK_AGAIN_MS = [400, 1200];
/** After a crash the card itself keeps asking, this often. */
const ASK_WAITING_MS = 3000;

/**
 * Can this browser build the 3D store at all? A throwaway probe context, freed
 * immediately: a WebGL2 context left alive here would count against the
 * browser's per-page context limit and could cost StoreScene its own.
 */
function hasWebGL2(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** Why this device needs the gate, or null if it can drive the 3D store. */
export function detectGateReason(): GateReason | null {
  // ?nogate=1 is the escape hatch for verification tools that need to drive the
  // real boot path on a device shape that would otherwise be gated.
  if (new URLSearchParams(location.search).has('nogate')) return null;
  // Already answered on this device, or already living in flat mode: nothing to
  // ask. (A returning 2.5D visitor should just get 2.5D.)
  if (localStorage.getItem(ANSWER_KEY)) return null;
  if (getSetting<string>('bb_render_mode') === 'flat') return null;

  if (!hasWebGL2()) return 'no-webgl2';
  return null;
}

interface GateAction {
  label: string;
  mode: 'flat' | '3d';
}

interface GateCopy {
  head: string;
  body: string;
  /** The card's lead recommendation — styled `.dg-primary`. */
  primary: GateAction;
  /** A second option, styled `.dg-secondary`. */
  secondary?: GateAction;
}

const COPY: Record<GateReason, GateCopy> = {
  'no-webgl2': {
    head: 'The 3D store can’t open here',
    body: 'This browser can’t draw the walk-in store. The flat catalog has the '
        + 'same movies, and it works on this device.',
    primary: { label: 'Open the 2D store', mode: 'flat' },
  },
};

/** The same refusal just after a crash. This browser can draw the store, and will be allowed to again. */
const AFTER_A_CRASH: GateCopy = {
  head: 'The 3D store needs a minute',
  body: 'The graphics crashed, and this browser has switched 3D off for a while. '
      + 'The store opens by itself when 3D is back. The flat catalog has the same '
      + 'movies, and it’s open now.',
  primary: { label: 'Open the 2D store', mode: 'flat' },
};

function styleTag(): HTMLStyleElement {
  const s = document.createElement('style');
  s.textContent = `
  #device-gate {
    position: fixed; inset: 0; z-index: 2000;
    display: flex; align-items: center; justify-content: center;
    padding: 24px; box-sizing: border-box;
    background: var(--bg-dark, #05070d);
    font-family: var(--font-body, system-ui, -apple-system, sans-serif);
    color: #fff; overflow-y: auto;
  }
  #device-gate .dg-card {
    width: 100%; max-width: 460px; text-align: center;
  }
  #device-gate .dg-logo { width: min(240px, 62vw); margin: 0 auto 28px; display: block; }
  #device-gate h1 {
    font-family: var(--font-title, var(--font-body, system-ui), sans-serif);
    font-size: clamp(24px, 7vw, 34px); line-height: 1.15; margin: 0 0 14px;
    letter-spacing: 0.01em;
  }
  #device-gate p {
    font-size: clamp(15px, 4vw, 17px); line-height: 1.5; margin: 0 0 28px;
    color: #fff;
  }
  #device-gate button, #device-gate a.dg-btn {
    display: block; width: 100%; box-sizing: border-box;
    /* 52px keeps every target above the ~44px comfortable-tap floor. */
    min-height: 52px; margin: 0 0 12px; padding: 15px 20px;
    border-radius: 0; border: 3px solid #fff; cursor: pointer;
    font: inherit; font-size: 17px; font-weight: 600;
    text-decoration: none; -webkit-tap-highlight-color: transparent;
  }
  #device-gate .dg-primary {
    background: #fff; color: var(--bb-primary, #10214a);
  }
  #device-gate .dg-secondary {
    background: transparent; color: #fff;
  }
  #device-gate .dg-tertiary {
    background: none; color: rgba(255,255,255,0.62);
    font-weight: 500; font-size: 15px; min-height: 44px; text-decoration: underline;
  }
  #device-gate .dg-foot {
    margin: 18px 0 0; font-size: 15px; color: rgba(255,255,255,0.8);
  }
  @media (prefers-reduced-motion: no-preference) {
    #device-gate { animation: dg-in 180ms ease-out; }
    @keyframes dg-in { from { opacity: 0 } to { opacity: 1 } }
  }`;
  return s;
}

/**
 * Show the gate and resolve once the visitor has chosen. Resolves immediately
 * when the device doesn't need one, so callers can always await it.
 *
 * Sets `bb_render_mode` BEFORE resolving, which is why main() awaits this ahead
 * of its boot call: the store then builds in the chosen mode first time, with
 * no reload and no 3D scene built just to tear it down.
 */
export async function runDeviceGate(): Promise<void> {
  // A graphics process that has just restarted refuses every context for a
  // second or so, then works. One refusal is not enough to turn a visitor away.
  let reason = detectGateReason();
  for (const wait of ASK_AGAIN_MS) {
    if (!reason) return;
    await new Promise((resolve) => setTimeout(resolve, wait));
    reason = detectGateReason();
  }
  if (!reason) return;

  // A WebGL2-less browser carries real information the visitor cannot otherwise get
  // (their browser provably cannot run the 3D store), so there is nothing to offer
  // alongside 2D except the tour, as consolation.
  // Unless its graphics crashed a moment ago: browsers hold 3D back from a page
  // after that, and saying it can't draw the store would be untrue.
  const crashed = graphicsJustCrashed();
  const { head, body, primary, secondary } = crashed ? AFTER_A_CRASH : COPY[reason];
  return new Promise<void>((resolve) => {
    const root = document.createElement('div');
    root.id = 'device-gate';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'device-gate-title');
    root.appendChild(styleTag());

    const card = document.createElement('div');
    card.className = 'dg-card';
    // The emblem is the one in index.html's <defs> — the active brand's board,
    // never a copy (CLAUDE.md signage rule 2).
    card.innerHTML = `
      <svg class="dg-logo" viewBox="0 0 640 400" aria-label="Halcyon Video">
        <use href="#bb-ticket-logo"/>
      </svg>
      <h1 id="device-gate-title"></h1>
      <p></p>`;
    (card.querySelector('h1') as HTMLElement).textContent = head;
    (card.querySelector('p') as HTMLElement).textContent = body;

    let waiting = 0;
    const leave = () => {
      window.clearTimeout(waiting);
      root.remove();
      resolve();
    };
    const keepAsking = () => { waiting = window.setTimeout(() => { if (detectGateReason()) keepAsking(); else leave(); }, ASK_WAITING_MS); };
    if (crashed) keepAsking();
    const finish = (mode: 'flat' | '3d') => {
      setSetting('bb_render_mode', mode);
      // A choice made while waiting is not this device's last word on 3D.
      if (!crashed) { try { localStorage.setItem(ANSWER_KEY, mode); } catch { /* private mode */ } }
      leave();
    };

    const primaryBtn = document.createElement('button');
    primaryBtn.className = 'dg-primary';
    primaryBtn.textContent = primary.label;
    primaryBtn.addEventListener('click', () => finish(primary.mode));
    card.appendChild(primaryBtn);

    if (secondary) {
      const secondaryBtn = document.createElement('button');
      secondaryBtn.className = 'dg-secondary';
      secondaryBtn.textContent = secondary.label;
      secondaryBtn.addEventListener('click', () => finish(secondary.mode));
      card.appendChild(secondaryBtn);
    }

    const tour = document.createElement('a');
    tour.className = `dg-btn ${secondary ? 'dg-tertiary' : 'dg-secondary'}`;
    tour.href = TOUR_URL;
    tour.target = '_blank';
    tour.rel = 'noopener noreferrer';
    tour.textContent = 'Watch the 45-second tour ▶';
    card.appendChild(tour);

    const foot = document.createElement('p');
    foot.className = 'dg-foot';
    foot.textContent = 'You can switch modes any time from the store menu.';
    card.appendChild(foot);

    root.appendChild(card);
    document.body.appendChild(root);
    primaryBtn.focus({ preventScroll: true });
  });
}
