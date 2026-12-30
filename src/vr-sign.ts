import * as THREE from 'three';
import { SPEECH_INK, SPEECH_PAPER, SPEECH_SHADE } from './speech-bubble';

export interface SignRow { key?: string; text: string }
const MARGIN = 34, TYPE = 46, LEADING = 62;
const TAIL = 74, INSET = 12, SPEECH_PAD = 65, GAP = 21;
const NO_ROWS: SignRow[] = [];

/** Break long unspaced titles too: they must not run through the outline. */
function wrap(g: CanvasRenderingContext2D, text: string, room: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (g.measureText(next).width <= room) { line = next; continue; }
    if (line) lines.push(line);
    line = '';
    for (const letter of word) {
      if (line && g.measureText(line + letter).width > room) { lines.push(line); line = ''; }
      line += letter;
    }
  }
  lines.push(line);
  return lines;
}

/** One continuous ink line around the balloon, including the curved tail. */
function balloon(g: CanvasRenderingContext2D, width: number, bottom: number, side: number) {
  const left = INSET, right = width - INSET, top = INSET + TAIL;
  const radius = Math.min(108, (bottom - top) / 2);
  const mid = width / 2 + side * Math.max(0, width / 2 - radius - 58);
  const tip = mid + (side ? side * 108 : -44);
  g.beginPath();
  g.moveTo(left + radius, top);
  g.lineTo(mid - 44, top);
  g.quadraticCurveTo(mid - 20, top - 22, tip, INSET);
  g.quadraticCurveTo(mid + 24, top - 30, mid + 44, top);
  g.lineTo(right - radius, top);
  g.bezierCurveTo(right + 12, top, right + 12, bottom, right - radius, bottom);
  g.lineTo(left + radius, bottom);
  g.bezierCurveTo(left - 12, bottom, left - 12, top, left + radius, top);
  g.closePath();
  g.strokeStyle = SPEECH_INK;
  g.lineWidth = 11;
  g.lineJoin = 'round';
  g.fillStyle = SPEECH_SHADE;
  g.save();
  g.translate(0, 12);
  g.fill();
  g.stroke();
  g.restore();
  g.fillStyle = SPEECH_PAPER;
  g.fill();
  g.stroke();
}

/** Spoken lines and the visitor's choices share one texture. Only the
 * speaker gets a tail. The same plane can also carry a plain control legend. */
export class VRSign {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly canvas = document.createElement('canvas');
  private readonly texture = new THREE.CanvasTexture(this.canvas);
  private rows: SignRow[] | null = null;
  private speech = '';
  private side = 0;

  constructor(private readonly across: number, private readonly pixels: number) {
    this.canvas.width = pixels;
    this.canvas.height = LEADING;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false, toneMapped: false }));
    this.mesh.renderOrder = 970;
    this.mesh.raycast = () => {};
    this.mesh.visible = false;
  }

  get height(): number { return this.mesh.scale.y; }

  /** Three positions keep a moving speaker's tail in the right direction
   * without repainting the texture with every slight movement of the head. */
  aim(offset: number): void {
    if (!this.speech) return;
    const side = Math.abs(offset) > .11 ? Math.sign(offset) : Math.abs(offset) < .06 ? 0 : this.side;
    if (side !== this.side) {
      this.side = side;
      this.paint();
    }
  }

  print(rows: SignRow[] = NO_ROWS, speech = ''): void {
    if (rows === this.rows && speech === this.speech) return;
    this.rows = rows;
    this.speech = speech;
    this.paint();
  }

  private paint(): void {
    const rows = this.rows ?? NO_ROWS;
    const style = getComputedStyle(document.documentElement);
    const font = `400 ${TYPE}px ${style.getPropertyValue('--font-mono').trim() || 'monospace'}`;
    const voice = `700 50px ${style.getPropertyValue('--font-body').trim() || 'Arial, sans-serif'}`;
    const g = this.canvas.getContext('2d')!;
    g.font = voice;
    const words = this.speech ? wrap(g, this.speech, this.pixels - 2 * SPEECH_PAD) : [];
    const bubbleWidth = words.length ? Math.max(350, ...words.map(t => 2 * SPEECH_PAD + g.measureText(t).width)) : 0;
    const bubbleHeight = words.length ? TAIL + 2 * INSET + 72 + words.length * LEADING : 0;
    g.font = font;
    const keys = Math.max(0, ...rows.map(row => row.key ? g.measureText(row.key).width + 30 : 0));
    const lines: SignRow[] = [];
    for (const row of rows) {
      const parts = wrap(g, row.text, this.pixels - 2 * MARGIN - keys);
      parts.forEach((text, i) => lines.push({key: i ? undefined : row.key, text}));
    }
    const trayWidth = lines.length ? 2 * MARGIN + keys + Math.max(...lines.map(l => g.measureText(l.text).width)) : 0;
    const trayTop = bubbleHeight + (bubbleHeight && lines.length ? GAP : 0);
    const height = trayTop + (lines.length ? lines.length * LEADING + MARGIN : 0);
    const width = Math.min(this.pixels, Math.ceil(Math.max(bubbleWidth, trayWidth)));
    if (this.canvas.height !== height || this.canvas.width !== width) this.texture.dispose();
    this.canvas.width = width;
    this.canvas.height = height;
    if (words.length) {
      balloon(g, width, bubbleHeight - INSET - 12, this.side);
      g.font = voice;
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      g.fillStyle = SPEECH_INK;
      words.forEach((text, i) => g.fillText(text, width / 2, TAIL + INSET + 30 + (i + .5) * LEADING));
    }
    if (lines.length) {
      g.beginPath();
      g.roundRect(5, trayTop + 5, width - 10, height - trayTop - 10, 20);
      g.fillStyle = SPEECH_INK;
      g.fill();
      g.strokeStyle = '#ffcf56';
      g.lineWidth = 5;
      g.stroke();
      g.font = font;
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      lines.forEach((line, i) => {
        const y = trayTop + MARGIN / 2 + (i + .5) * LEADING;
        if (line.key) { g.fillStyle = '#ffcf56'; g.fillText(line.key, MARGIN, y); }
        g.fillStyle = line.key === '▶' ? '#ffcf56' : '#fff4d9';
        g.fillText(line.text, MARGIN + keys, y);
      });
    }
    this.texture.needsUpdate = true;
    this.mesh.scale.set(this.across * width / this.pixels, this.across * height / this.pixels, 1);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
