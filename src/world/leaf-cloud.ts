import * as THREE from 'three';
import { PIXEL } from '../render/pixel-art';
import { Rng, between } from '@shared/rng';

/** Nuage de feuilles : des losanges pliés, éclairés comme un seul volume doux. */
export class LeafCloud {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];
  private card2: number[] = [];

  /** `pixels` : bouquets découpés dans la texture de feuilles. */
  constructor(private rng: Rng, private pixels = true) {}

  card(at: THREE.Vector3, outward: THREE.Vector3, size: number, color: THREE.Color, shade: THREE.Vector3) {
    const { rng } = this;
    if (PIXEL && this.pixels) size *= 1.62;
    const axis = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).cross(outward).normalize();
    const along = outward.clone().multiplyScalar(0.55).add(new THREE.Vector3(rng() - 0.5, rng() - 0.7, rng() - 0.5)).normalize();
    const a = at.clone().addScaledVector(along, -size * 0.5), c = at.clone().addScaledVector(along, size * 0.6);
    const b = at.clone().addScaledVector(axis, size * 0.42), d = at.clone().addScaledVector(axis, -size * 0.42);
    this.card2.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    for (const p of [a, b, c, a, c, d]) {
      this.position.push(p.x, p.y, p.z);
      this.normal.push(shade.x, shade.y, shade.z);
      const lift = p === c ? 1.15 : 0.9;
      this.color.push(color.r * lift, color.g * lift, color.b * lift);
    }
  }

  blob(center: THREE.Vector3, radius: number, count: number, tones: string[], flat = 0.8, size = 0.5) {
    const { rng } = this;
    const color = new THREE.Color(), other = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const dir = new THREE.Vector3(rng() * 2 - 1, rng() * 1.7 - 0.7, rng() * 2 - 1).normalize();
      const at = dir.clone().multiplyScalar(radius * (0.6 + rng() * 0.44)).multiply(new THREE.Vector3(1, flat, 1)).add(center);
      color.set(tones[Math.floor(rng() * tones.length)]).lerp(other.set(tones[0]), rng() * 0.5);
      color.multiplyScalar(0.62 + 0.5 * (dir.y * 0.5 + 0.5));
      this.card(at, dir, size * between(rng, 0.7, 1.25), color, dir.clone().setY(dir.y + 0.25).normalize());
    }
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    if (PIXEL && this.pixels) g.setAttribute('aCard', new THREE.Float32BufferAttribute(this.card2, 2));
    return g;
  }
}
