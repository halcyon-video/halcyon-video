// The same paper, heavy ink and turned-up tail on the page and in a headset.
export const SPEECH_INK = '#101b36';
export const SPEECH_PAPER = '#ffedbf';
export const SPEECH_SHADE = '#e6a342';

/** A curved tip, open along its base so the speech runs right into it. */
const tail = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 32">
  <path d="M2 31 Q17 23 12 2 Q30 8 38 31" fill="${SPEECH_PAPER}" stroke="${SPEECH_INK}" stroke-width="3.5" stroke-linejoin="round"/>
</svg>`);

/** The paper stays centered. Aim just the tail at the projected speaker. */
const directions = new WeakMap<HTMLElement, number>();
export function pointSpeechAt(element: HTMLElement, screenX: number): void {
  const offset = Math.round(50 * Math.max(-1, Math.min(1, screenX)));
  if (directions.get(element) === offset) return;
  directions.set(element, offset);
  element.style.setProperty('--clerk-offset', offset + 'vw');
  element.style.setProperty('--clerk-side', offset > 0 ? '-1' : '1');
}

export function installSpeechStyles(): void {
  if (document.getElementById('store-speech-styles')) return;
  const style = document.createElement('style');
  style.id = 'store-speech-styles';
  style.textContent = `
    .clerk-bubble {
      position: relative; box-sizing: border-box; margin: 0 auto;
      width: fit-content; min-width: min(190px,100%); max-width: 100%;
      padding: 15px 32px 19px; border-radius: 52px 46px 53px 44px / 48% 56% 44% 52%;
      border: 4px solid ${SPEECH_INK}; background: ${SPEECH_PAPER}; color: ${SPEECH_INK};
      box-shadow: inset 0 -5px ${SPEECH_SHADE}, 2px 4px ${SPEECH_INK}, 0 7px 14px #0004;
      font: 700 20px/1.25 var(--font-body, 'Trebuchet MS', sans-serif);
      text-align: center; text-wrap: pretty; overflow-wrap: anywhere;
    }
    .clerk-bubble::before {
      content: ''; position: absolute; width: 62px; height: 38px; top: -37px;
      left: clamp(48px, calc(50% + var(--clerk-offset,0px) - 31px), 100% - 110px);
      transform: scaleX(var(--clerk-side, 1));
      background: url("data:image/svg+xml,${tail}") center / contain no-repeat;
    }
    .clerk-name, .clerk-toast-speaker {
      display: block; margin: 0 auto 3px; font: italic 900 15px/1.1 var(--font-body, Arial, sans-serif);
      letter-spacing: .11em; color: #804107;
    }
    .clerk-toast {
      position: fixed; left: 50%; bottom: max(108px, calc(70px + env(safe-area-inset-bottom)));
      z-index: 62; width: max-content; max-width: min(660px, calc(100vw - 32px));
      pointer-events: none; opacity: 0; transition: opacity .2s, transform .2s;
    }
    .clerk-toast[data-system] {
      background: ${SPEECH_INK}; color: #fff6df; border: 2px solid #ffcf56; border-radius: 8px;
      box-shadow: 0 3px ${SPEECH_INK}; padding: 12px 18px;
    }
    .clerk-toast[data-system]::before { display: none; }
    .clerk-toast[data-system] .clerk-toast-speaker { color: #ffcf56; }
    @media (max-width: 600px), (max-height: 510px) {
      .clerk-bubble { font-size: 17px; padding: 11px 23px 15px; border-radius: 35px 38px 37px 34px / 46% 54% 46% 54%; }
      .clerk-toast { font-size: 18px; bottom: max(80px, calc(60px + env(safe-area-inset-bottom))); }
    }
  `;
  document.head.appendChild(style);
}
