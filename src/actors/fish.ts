import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { along, bead, Soft } from './soft';

const GOLD = '#cf8d38', CREAM = '#f0dfb6', RUST = '#b1582a';
const RINGS: [number, number][] = [[0.016, 0.02], [0.03, 0.044], [0.05, 0.078], [0.063, 0.102], [0.066, 0.108], [0.06, 0.096], [0.046, 0.068], [0.024, 0.034]];
const HEAD = 0.25, TAIL = -0.25;

/** Carpiston : un poisson doré, trois bandes claires au milieu du corps. */
export class FishBody {
  readonly group = new THREE.Group();
  private soft: Soft;
  private fan: THREE.Mesh;
  private fins: THREE.Mesh;
  private back: THREE.Mesh;
  private face = new THREE.Group();
  private bones = [0, 1, 2, 3, 4].map(() => new THREE.Vector3());
  private line = Array.from({ length: 15 }, () => new THREE.Vector3());
  private time = Math.random() * 9;

  constructor(material: THREE.Material) {
    const solid = (b: MeshBuilder) => {
      const m = new THREE.Mesh(b.build(), material);
      m.castShadow = true;
      return m;
    };
    const rings = this.line.map((_, i) => {
      const f = (i / (this.line.length - 1)) * (RINGS.length - 1), k = Math.min(RINGS.length - 2, Math.floor(f));
      return [0, 1].map((a) => RINGS[k][a] + (RINGS[k + 1][a] - RINGS[k][a]) * (f - k)) as [number, number];
    });
    this.soft = new Soft([{ rings, sides: 10 }], material);
    /** Nageoire plate : un profil dans le plan z, y. */
    const fin = (points: [number, number][], thick = 0.01) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y))), { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2).rotateY(Math.PI / 2);
    this.fan = solid(new MeshBuilder().add(fin([[0.02, 0.012], [-0.06, 0.06], [-0.135, 0.125], [-0.125, 0.05], [-0.09, 0], [-0.125, -0.05], [-0.135, -0.115], [-0.06, -0.055], [0.02, -0.012]]), RUST));
    this.back = solid(new MeshBuilder().add(fin([[0.1, 0], [0.055, 0.062], [0.0, 0.072], [-0.03, 0.05], [-0.075, 0.044], [-0.12, 0.012], [-0.1, -0.02]]), RUST));
    const side = new MeshBuilder();
    for (const s of [-1, 1]) side.add(fin([[0.03, 0.012], [-0.03, 0.026], [-0.095, 0.0], [-0.075, -0.035], [0.02, -0.012]], 0.008), RUST, { at: [s * 0.062, -0.045, 0.07], rot: [0.1, -s * 0.65, s * 0.75] });
    side.add(fin([[0.03, 0.01], [-0.055, -0.045], [-0.06, 0.0], [-0.03, 0.02]], 0.008), RUST, { at: [0, -0.095, -0.07] });
    this.fins = solid(side);
    const dark = new MeshBuilder(), spark = new MeshBuilder();
    for (const s of [-1, 1]) bead(dark, spark, s, 0.0155, 1.15, [0.05, 0.018, -0.048]);
    // Une petite bouche ronde, toujours un peu étonnée.
    this.face.add(solid(dark), solid(spark), solid(new MeshBuilder().add(new THREE.TorusGeometry(0.0165, 0.0075, 5, 9), CREAM, { at: [0, -0.008, 0.004] })));
    this.group.add(this.soft.mesh, this.fan, this.back, this.fins, this.face);
    this.pose(0, 0);
    this.soft.paint(0, (_x, y, _z, t) => (y < -0.05 || [5, 7, 9].includes(Math.floor(t * 14)) ? CREAM : GOLD));
  }

  /** `swim` : ampleur du coup de queue. `arch` : il se cambre, en plein saut. */
  pose(dt: number, swim: number, arch = 0, beat = 9) {
    this.time += dt;
    const w = this.time * beat;
    this.bones.forEach((p, i) => {
      const u = i / 4, back = 1 - u;
      p.set(Math.sin(w + u * 3.4) * 0.062 * swim * (0.15 + back * back), arch * -0.16 * (u - 0.45) * (u - 0.45) * 4, TAIL + (HEAD - TAIL) * u);
    });
    this.line.forEach((p, i) => along(this.bones, i / (this.line.length - 1), p));
    this.soft.lay(0, this.line, X);
    this.soft.flush();
    const [tail, before] = this.line, aim = (m: THREE.Object3D, i: number) => {
      const a = this.line[Math.max(0, i - 1)], b = this.line[Math.min(this.line.length - 1, i + 1)];
      m.position.copy(this.line[i]);
      m.rotation.set(-Math.atan2(b.y - a.y, b.z - a.z), Math.atan2(b.x - a.x, b.z - a.z), 0, 'YXZ');
    };
    this.fan.position.copy(tail);
    // La nageoire finit le geste avec un temps de retard.
    this.fan.rotation.set(-Math.atan2(before.y - tail.y, before.z - tail.z), Math.atan2(before.x - tail.x, before.z - tail.z) + Math.cos(w - 0.6) * 0.55 * swim, 0, 'YXZ');
    aim(this.back, 8);
    this.back.position.y += 0.094;
    aim(this.fins, 8);
    this.fins.position.z -= 0.02;
    aim(this.face, 14);
  }
}
const X = new THREE.Vector3(1, 0, 0);
