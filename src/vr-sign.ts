import * as THREE from 'three';

/** One printed row: the button it is about, if any, and what happens. */
export interface SignRow { key?: string; text: string }

const MARGIN = 34, TYPE = 46, LEADING = 62;

/**
 * A few words hung in the store for somebody who cannot see the page around it, in the
 * manner of the clerk's speech card. Repainted only when the words change.
 */
export class VRSign {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly canvas = document.createElement('canvas');
  private readonly texture = new THREE.CanvasTexture(this.canvas);
  private printed = '';

  /** At its widest `across` feet, and `pixels` in the drawing: together they decide the size of the type. */
  constructor(private readonly across: number, private readonly pixels: number) {
    this.canvas.width = pixels;
    this.canvas.height = LEADING;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false, toneMapped: false }));
    this.mesh.renderOrder = 970; // over the glass and the lights' glow behind it
    this.mesh.raycast = () => {};
    this.mesh.visible = false;
  }

  /** How tall the sign has become, in feet. */
  get height(): number { return this.mesh.scale.y; }

  print(rows: SignRow[]): void {
    const words = JSON.stringify(rows);
    if (words === this.printed) return;
    this.printed = words;
    const style = getComputedStyle(document.documentElement);
    const font = `400 ${TYPE}px ${style.getPropertyValue('--font-mono') || 'monospace'}`;
    const accent = style.getPropertyValue('--bb-secondary').trim() || '#f2e8c9';
    const g = this.canvas.getContext('2d')!;
    g.font = font;
    const keys = Math.max(0, ...rows.map(row => row.key ? g.measureText(row.key).width + 30 : 0));
    const lines: SignRow[] = [];
    for (const row of rows) {
      const room = this.pixels - 2 * MARGIN - keys;
      let line = '', key = row.key;
      for (const word of row.text.split(' ')) {
        const longer = line ? `${line} ${word}` : word;
        if (!line || g.measureText(longer).width <= room) { line = longer; continue; }
        lines.push({ key, text: line });
        key = undefined;
        line = word;
      }
      lines.push({ key, text: line });
    }
    const height = lines.length * LEADING + MARGIN;
    const width = Math.min(this.pixels, Math.ceil(2 * MARGIN + keys + Math.max(...lines.map(line => g.measureText(line.text).width))));
    if (this.canvas.height !== height || this.canvas.width !== width) this.texture.dispose(); // the chip's copy has a fixed size
    this.canvas.width = width;
    this.canvas.height = height; // clears it too
    g.fillStyle = 'rgba(5,10,22,.88)';
    g.fillRect(0, 0, width, height);
    g.fillStyle = accent;
    g.fillRect(0, 0, 8, height);
    g.font = font;
    g.textBaseline = 'middle';
    lines.forEach((line, i) => {
      const y = MARGIN / 2 + (i + .5) * LEADING;
      if (line.key) { g.fillStyle = accent; g.fillText(line.key, MARGIN, y); }
      g.fillStyle = '#fff';
      g.fillText(line.text, MARGIN + keys, y);
    });
    this.texture.needsUpdate = true;
    this.mesh.scale.set(this.across * width / this.pixels, this.across * height / this.pixels, 1);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
  }
}
