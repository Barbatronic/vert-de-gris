import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { styledMaterial } from '../render/atmosphere';

/** Lanière enroulée sur elle-même, deux faces : l'écorce dehors, le bois clair dedans. */
function curl(): THREE.BufferGeometry {
  const strip = (inside: boolean) => {
    const g = new THREE.PlaneGeometry(1, 0.55, 7, 1), at = g.attributes.position, index = g.index!;
    for (let i = 0; i < at.count; i++) {
      const u = at.getX(i) + 0.5, turn = u * 4.4, r = 0.55 - u * 0.24;
      at.setXYZ(i, Math.cos(turn) * r, at.getY(i) + u * 0.16, Math.sin(turn) * r);
    }
    if (inside) for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i);
      index.setX(i, index.getX(i + 1));
      index.setX(i + 1, a);
    }
    g.computeVertexNormals();
    return g;
  };
  return new MeshBuilder().add(strip(false), '#ffffff').add(strip(true), '#b9a58c').build();
}

/** Écorce, bois clair, filasse : ce qui s'envole sous la lame, le maillet et la corde. */
const LOOKS = {
  ecorce: { colors: ['#8a6242', '#75502f', '#d8b17c', '#e6c692'], size: 0.078, stretch: 1, speed: 0.95 },
  eclat: { colors: ['#d8b17c', '#b98d58', '#7a5534'], size: 0.042, stretch: 0.7, speed: 1.5 },
  filasse: { colors: ['#d9c27a', '#c7ab62'], size: 0.055, stretch: 0.16, speed: 0.6 },
};

interface Shaving { p: THREE.Vector3; v: THREE.Vector3; turn: THREE.Euler; spin: THREE.Vector3; age: number; life: number; size: number; stretch: number; down: boolean }

/** Les copeaux du bricolage : ils volent en tournant, tombent autour de lui et restent un moment par terre. */
export class Shavings {
  readonly mesh: THREE.InstancedMesh;
  private live: Shaving[] = [];
  private next = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();

  constructor(private floor: (x: number, z: number) => number, private count = 90) {
    this.mesh = new THREE.InstancedMesh(curl(), styledMaterial({ grain: 0.1 }), count);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    for (let i = 0; i < count; i++) {
      this.live.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), turn: new THREE.Euler(), spin: new THREE.Vector3(), age: 1, life: 0, size: 0, stretch: 1, down: false });
      this.mesh.setColorAt(i, new THREE.Color('#fff'));
    }
  }

  /** `heading` : devant lui. Les copeaux partent de ce côté, jamais vers son visage. */
  emit(at: THREE.Vector3, heading: number, look: keyof typeof LOOKS, amount: number) {
    const { colors, size, stretch, speed } = LOOKS[look], color = new THREE.Color();
    for (let i = 0; i < amount; i++) {
      const k = this.next, c = this.live[k], a = heading + (Math.random() - 0.5) * 2.8, out = speed * (0.55 + Math.random() * 0.75);
      this.next = (k + 1) % this.count;
      c.p.copy(at);
      c.v.set(Math.sin(a) * out, 1 + Math.random() * 1.1, Math.cos(a) * out);
      c.turn.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      c.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(22);
      Object.assign(c, { age: 0, life: 4 + Math.random() * 3, size: size * (0.7 + Math.random() * 0.6), stretch, down: false });
      this.mesh.setColorAt(k, color.set(colors[Math.floor(Math.random() * colors.length)]));
    }
    this.mesh.instanceColor!.needsUpdate = true;
    this.mesh.visible = true;
  }

  update(dt: number) {
    if (!this.mesh.visible) return;
    let any = false;
    this.live.forEach((c, i) => {
      c.age += dt;
      const left = c.life - c.age;
      if (left > 0) {
        any = true;
        if (!c.down) this.fall(c, dt);
      }
      const size = left > 0 ? c.size * Math.min(1, left / 0.6) : 0;
      this.mesh.setMatrixAt(i, this.m.compose(c.p, this.q.setFromEuler(c.turn), this.s.set(size, size * c.stretch, size)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = any;
  }

  private fall(c: Shaving, dt: number) {
    // Léger : l'air le freine, il retombe en planant.
    c.v.y -= 5.2 * dt;
    c.v.multiplyScalar(1 - Math.min(1, dt * 1.5));
    c.p.addScaledVector(c.v, dt);
    c.turn.set(c.turn.x + c.spin.x * dt, c.turn.y + c.spin.y * dt, c.turn.z + c.spin.z * dt);
    const ground = this.floor(c.p.x, c.p.z) + c.size * 0.35;
    if (c.p.y > ground) return;
    c.p.y = ground;
    c.down = true;
  }
}
