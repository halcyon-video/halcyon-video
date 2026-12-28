import * as THREE from 'three';

const WIDTH = 1024, HEIGHT = 288;
/** Feet: how wide the sign is, and how far ahead of the visitor it hangs. */
const ACROSS = 6, AHEAD = 8;

/**
 * The loading screen's meter for a visitor who has the headset on already, hung
 * in the dark in front of them until the store can be drawn.
 */
export class VRLoading {
  private readonly scene = new THREE.Scene();
  private readonly canvas = document.createElement('canvas');
  private readonly texture = new THREE.CanvasTexture(this.canvas);
  private readonly sign: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private hung = false;
  private percent = -1;

  constructor() {
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.sign = new THREE.Mesh(new THREE.PlaneGeometry(ACROSS, ACROSS * HEIGHT / WIDTH),
      new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }));
    this.scene.background = new THREE.Color(0);
    this.scene.add(this.sign);
    this.show(0);
  }

  /** How far the work is, 0 to 1. */
  show(fraction: number): void {
    const percent = Math.round(fraction * 100);
    if (percent <= this.percent) return;
    this.percent = percent;
    const g = this.canvas.getContext('2d')!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, WIDTH, HEIGHT);
    g.fillStyle = g.strokeStyle = '#fff';
    g.textAlign = 'center';
    g.font = `400 132px ${getComputedStyle(document.documentElement).getPropertyValue('--startup-display') || 'sans-serif'}`;
    g.fillText('LOADING', WIDTH / 2, 142);
    g.lineWidth = 6;
    g.strokeRect(115, 194, WIDTH - 230, 52);
    g.fillRect(115, 194, (WIDTH - 230) * percent / 100, 52);
    this.texture.needsUpdate = true;
  }

  draw(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    if (!this.hung) {
      this.hung = true;
      const { elements: e } = camera.matrixWorld;
      const yaw = Math.atan2(-e[2], e[0]);
      this.sign.position.set(e[12] - Math.sin(yaw) * AHEAD, e[13], e[14] - Math.cos(yaw) * AHEAD);
      this.sign.rotation.y = yaw;
    }
    renderer.render(this.scene, camera);
  }

  dispose(): void {
    this.sign.geometry.dispose();
    this.sign.material.dispose();
    this.texture.dispose();
  }
}
