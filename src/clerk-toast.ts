import { installSpeechStyles } from './speech-bubble.ts';

// One reused bubble for spoken lines. Device notices have their own sign.
let toastEl: HTMLDivElement | null = null;
let toastTimer: number | null = null;

/** A visitor wearing a headset cannot see the page: their store hangs the same words up inside it. */
let echo: ((text: string, ms: number, speaker: string) => void) | null = null;
export function echoClerkToasts(to: typeof echo): void { echo = to; }

export function visibleClerkToast(): HTMLElement | null {
  return !echo && toastTimer !== null && !toastEl?.dataset.system ? toastEl : null;
}

export function showClerkToast(text: string, ms = 3200, speaker = 'CLERK'): void {
  if (typeof document === 'undefined') return;
  echo?.(text, ms, speaker);
  if (!toastEl) {
    toastEl = document.createElement('div');
    installSpeechStyles();
    toastEl.className = 'clerk-bubble clerk-toast';
    toastEl.setAttribute('role', 'status');
    const name = document.createElement('span');
    name.className = 'clerk-toast-speaker';
    toastEl.appendChild(name);
    const body = document.createElement('span');
    body.className = 'clerk-toast-body';
    toastEl.appendChild(body);
    document.body.appendChild(toastEl);
  }
  if (speaker === 'CLERK') delete toastEl.dataset.system;
  else toastEl.dataset.system = 'true';
  const speakerEl = toastEl.querySelector('.clerk-toast-speaker') as HTMLSpanElement | null;
  if (speakerEl) speakerEl.textContent = speaker;
  (toastEl.querySelector('.clerk-toast-body') as HTMLSpanElement).textContent = text;
  toastEl.style.opacity = '1';
  toastEl.style.transform = 'translateX(-50%) translateY(0)';
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    if (toastEl) {
      toastEl.style.opacity = '0';
      toastEl.style.transform = 'translateX(-50%) translateY(10px)';
    }
    toastTimer = null;
  }, ms);
}

/** Hide the toast now — e.g. the clerk dialog it was heralding just opened. */
export function hideClerkToast(): void {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  if (toastEl) {
    toastEl.style.opacity = '0';
    toastEl.style.transform = 'translateX(-50%) translateY(10px)';
  }
}

/** Test/teardown helper — drops the toast DOM node. */
export function disposeClerkToast(): void {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  toastEl?.remove();
  toastEl = null;
}
