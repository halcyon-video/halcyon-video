import type { Material, Object3D, WebGLRenderer } from 'three';

interface Drawing { id: number; object: Object3D; material: Material & { id: number }; groupOrder: number; renderOrder: number; z: number }

/** Pictures between two looks at which program every material has: it changes with the lamps in view. */
const FRESH_FOR = 64;

/**
 * Three draws in the order the materials were made. That scatters the things of one
 * program over the whole list, and every change of program sends all the lamps to the
 * chip again: some six hundred times a picture, for two eyes at the door of a large
 * store. This order keeps a program's things together, and apart from those the same
 * material draws without instancing, which is another program. Nothing looks different:
 * what has a place of its own in the order keeps it, and depth sorts out the rest.
 */
export class ProgramOrder {
  private readonly ranks = new Map<number, number>();
  private pictures = 0;
  private readonly renderer: Pick<WebGLRenderer, 'properties'>;

  constructor(renderer: Pick<WebGLRenderer, 'properties'>) { this.renderer = renderer; }

  /** Before each picture. */
  begin(): void {
    if (this.pictures++ % FRESH_FOR === 0) this.ranks.clear();
  }

  /** For renderer.setOpaqueSort(). */
  readonly compare = (a: Drawing, b: Drawing): number =>
    a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder
    || instanced(a) - instanced(b) || this.rank(a.material) - this.rank(b.material)
    || a.material.id - b.material.id || a.z - b.z || a.id - b.id;

  private rank(material: Drawing['material']): number {
    let rank = this.ranks.get(material.id);
    if (rank === undefined) {
      const { currentProgram } = this.renderer.properties.get(material) as { currentProgram?: { id: number } };
      this.ranks.set(material.id, rank = currentProgram?.id ?? -1);
    }
    return rank;
  }
}

const instanced = ({ object }: Drawing): number => (object as { isInstancedMesh?: boolean }).isInstancedMesh ? 1 : 0;
