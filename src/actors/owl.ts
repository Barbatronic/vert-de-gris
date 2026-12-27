import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { damp, lerp, smoothstep } from '@shared/math';
import { skin } from './soft';

const DOWN = '#86684a', DEEP = '#5f4833', CREAM = '#eadbb9';
const HOOT = 1.9, RUFFLE = 1.1;

/** Hiboulon : un œuf de plumes, deux aigrettes, et des yeux qui prennent toute la place. */
export class OwlBody {
  readonly group = new THREE.Group();
  /** Iris : ils accrochent la moindre lumière, la nuit. */
  readonly iris = new THREE.MeshBasicMaterial({ color: '#f0b23c', fog: false });
  private trunk = new THREE.Group();
  private head = new THREE.Group();
  private lids: THREE.Group[] = [];
  private folded: THREE.Group[] = [];
  private open: THREE.Group[] = [];
  private tail: THREE.Mesh;
  private feet: THREE.Mesh;
  private time = Math.random() * 9;
  private air = 0;
  private beat = 0;
  private hootAt = 9;
  private ruffleAt = 9;
  private blink = [0, 0];
  private bobAt = 0;
  private tilt = 0;
  private lean = 0;

  constructor(material: THREE.Material) {
    const solid = (b: MeshBuilder, shadow = true) => {
      const m = new THREE.Mesh(b.build(), material);
      m.castShadow = shadow;
      m.receiveShadow = true;
      return m;
    };
    // Les anneaux montent : on couche la peau, puis on la redresse. L'avant est donc du côté des y négatifs.
    const upright = { rot: [-Math.PI / 2, 0, 0] as [number, number, number] };
    const b = new MeshBuilder();
    b.group(upright, () => skin(b, [[0.025, 0.02, 0.07, 0.065], [0.06, 0.012, 0.125, 0.115], [0.15, 0, 0.17, 0.158], [0.25, 0, 0.176, 0.162], [0.35, 0.004, 0.15, 0.138], [0.42, 0.008, 0.112, 0.106]], (x, y) => (y < -0.05 && Math.abs(x) < 0.115 ? CREAM : DOWN), 14, true));
    // Quelques larmes brunes sur le plastron.
    for (const [x, y] of [[-0.055, 0.31], [0.05, 0.325], [0, 0.27], [-0.075, 0.23], [0.075, 0.235], [-0.025, 0.19], [0.04, 0.175], [-0.06, 0.145]]) {
      const depth = 0.158 * Math.sqrt(1 - (x / 0.18) ** 2) - Math.max(0, y - 0.25) * 0.16 - Math.max(0, 0.17 - y) * 0.12;
      b.ball(0.0165, DEEP, { at: [x, y, depth], scale: [0.62, 1.35, 0.32] }, 1);
    }
    this.trunk.add(solid(b));

    const h = new MeshBuilder();
    h.group(upright, () => skin(h, [[-0.075, 0, 0.09, 0.085], [-0.04, 0, 0.145, 0.13], [0.03, 0, 0.17, 0.148], [0.1, 0, 0.158, 0.138], [0.155, 0.004, 0.112, 0.1], [0.185, 0.008, 0.05, 0.045]], () => DOWN, 14, true));
    for (const s of [-1, 1]) {
      // Disque du visage : une assiette de plumes autour de chaque œil.
      h.cylinder(0.079, 0.093, 0.032, 14, DEEP, { at: [s * 0.071, 0.045, 0.121], rot: [Math.PI / 2, 0, -s * 0.26] }).cylinder(0.07, 0.081, 0.034, 14, CREAM, { at: [s * 0.071, 0.045, 0.1265], rot: [Math.PI / 2, 0, -s * 0.26] });
      h.cylinder(0, 0.042, 0.13, 5, DEEP, { at: [s * 0.1, 0.205, 0.028], rot: [-0.2, 0, -s * 0.36], scale: [1, 1, 0.62] });
      const lid = new THREE.Group(), look = s * 0.24;
      const disc = new THREE.Mesh(new THREE.SphereGeometry(0.0475, 12, 8), this.iris);
      disc.scale.set(1, 1, 0.36);
      const ink = solid(new MeshBuilder().ball(0.031, '#1b1410', { at: [0, 0, 0.0125], scale: [1, 1, 0.36] }, 2).ball(0.0088, '#fff8e8', { at: [0.0115, 0.0135, 0.0235] }, 1), false);
      lid.add(disc, ink);
      lid.position.set(s * 0.071, 0.045, 0.143);
      lid.rotation.y = look;
      this.lids.push(lid);
    }
    h.cylinder(0, 0.021, 0.062, 4, '#3b2e22', { at: [0, 0.008, 0.162], rot: [Math.PI * 0.86, 0, 0], scale: [0.8, 1, 1] });
    this.head.add(solid(h), ...this.lids);
    this.head.rotation.order = 'YXZ';
    this.head.position.set(0, 0.445, 0.008);
    this.trunk.add(this.head);

    this.tail = solid(new MeshBuilder().box(0.075, 0.018, 0.17, DEEP, { at: [-0.05, 0, -0.07], rot: [0, 0.2, 0.08] }).box(0.075, 0.018, 0.17, DEEP, { at: [0.05, 0, -0.07], rot: [0, -0.2, -0.08] }).box(0.075, 0.018, 0.185, DOWN, { at: [0, 0.01, -0.075] }));
    this.tail.position.set(0, 0.1, -0.12);
    this.trunk.add(this.tail);
    for (const s of [-1, 1]) {
      const rest = new THREE.Group(), wide = new THREE.Group(), r = new MeshBuilder(), o = new MeshBuilder();
      skin(r, [[-0.2, 0, 0.01, 0.022], [-0.13, 0, 0.026, 0.056], [-0.03, 0, 0.037, 0.082], [0.06, 0, 0.034, 0.078], [0.12, 0, 0.012, 0.036]], (_x, _y, z) => (z < -0.075 ? DEEP : DOWN), 8, true);
      rest.add(solid(r, false));
      rest.position.set(s * 0.166, 0.25, -0.02);
      rest.rotation.set(-1.12, 0, s * 0.1);
      const blade = (points: [number, number][], color: string) => {
        const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x * s, z)));
        o.add(new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: false }).rotateX(Math.PI / 2), color);
      };
      // De larges ailes rondes, au bord effrangé : c'est ce qui le rend silencieux.
      blade([[0, 0.09], [0.17, 0.13], [0.37, 0.115], [0.36, -0.17], [0.31, -0.145], [0.26, -0.19], [0.2, -0.16], [0.14, -0.195], [0.08, -0.16], [0, -0.15]], DOWN);
      blade([[0.37, 0.115], [0.52, 0.07], [0.61, -0.01], [0.55, -0.02], [0.575, -0.09], [0.505, -0.085], [0.51, -0.15], [0.44, -0.13], [0.42, -0.185], [0.36, -0.17]], DEEP);
      wide.add(solid(o));
      wide.position.set(s * 0.12, 0.31, 0.0);
      wide.visible = false;
      this.folded.push(rest);
      this.open.push(wide);
    }
    this.trunk.add(...this.folded, ...this.open);
    const f = new MeshBuilder();
    for (const s of [-1, 1]) {
      f.ball(0.04, CREAM, { at: [s * 0.062, 0.032, 0.05], scale: [0.95, 0.9, 1.1] }, 1);
      for (const a of [-0.4, 0, 0.4]) f.cylinder(0.004, 0.012, 0.05, 4, '#3b2e22', { at: [s * 0.062 + Math.sin(a) * 0.04, 0.009, 0.052 + Math.cos(a) * 0.045], rot: [Math.PI / 2, 0, -a] });
    }
    this.feet = solid(f, false);
    this.group.add(this.trunk, this.feet);
    this.pose(0, 0, 0);
  }

  hoot() {
    this.hootAt = 0;
  }

  ruffle() {
    this.ruffleAt = 0;
  }

  /** `turn` : où pointe la tête, en radians, presque jusqu'au demi-tour. `fly` de 0 à 1. */
  pose(dt: number, turn: number, fly: number) {
    this.time += dt;
    this.hootAt += dt;
    this.ruffleAt += dt;
    this.bobAt -= dt;
    const { time, trunk, head } = this, air = (this.air = damp(this.air, fly, 7, dt)), still = 1 - air;
    const c = this.hootAt / HOOT, call = c < 1 ? Math.max(0, Math.sin(Math.min(1, c / 0.3) * Math.PI)) * (c < 0.3 ? 1 : 0) + (c > 0.42 ? Math.sin(((c - 0.42) / 0.58) * Math.PI) : 0) : 0;
    const r = this.ruffleAt / RUFFLE, puff = r < 1 ? Math.sin(r * Math.PI) : 0, shiver = puff * Math.sin(r * 52);

    const breath = Math.sin(time * 2) * 0.009, fat = 1 + breath + puff * 0.14 + call * 0.05;
    this.lean = damp(this.lean, call * 0.2, 10, dt);
    trunk.scale.set(fat, 1 + breath * 0.5 + puff * 0.03, fat);
    trunk.rotation.set(this.lean + air * 1.12, 0, shiver * 0.06 + Math.sin(time * 0.6) * 0.012 * still);
    this.beat += dt * 8.5;
    const flap = Math.sin(this.beat);
    trunk.position.set(0, air * (0.1 - flap * 0.035), -air * 0.2);

    // --- Tête : elle ne tourne pas, elle change de cran. Parfois elle se penche, pour mieux mesurer.
    if (this.bobAt <= 0) {
      this.bobAt = 2 + Math.random() * 5;
      this.tilt = Math.random() < 0.55 ? (Math.random() - 0.5) * 1.1 : 0;
    }
    head.rotation.y = damp(head.rotation.y, turn * still, 16, dt);
    head.rotation.z = damp(head.rotation.z, this.tilt * still * (1 - Math.min(1, call * 2)), 9, dt);
    head.rotation.x = -trunk.rotation.x * 0.94 + call * 0.12 + shiver * 0.08;
    head.position.set(0, 0.445 - call * 0.012 - air * 0.03, 0.008 + air * 0.03);
    this.lids.forEach((lid, i) => {
      // Il cligne d'un œil, puis de l'autre, sans se presser.
      if (Math.random() < dt * 0.16) this.blink[i] = 1;
      this.blink[i] = Math.max(0, this.blink[i] - dt * 2.4);
      lid.scale.y = Math.max(0.12, 1 - Math.max(Math.sin(this.blink[i] * Math.PI), puff * 0.9, call * 0.55));
    });

    this.open.forEach((wing, i) => {
      const s = i ? 1 : -1, wide = smoothstep(0.1, 0.7, air);
      wing.visible = air > 0.1;
      wing.scale.set(lerp(0.3, 1, wide), 1, lerp(0.7, 1, wide));
      // Le corps est couché en vol : l'aile se redresse d'autant.
      wing.rotation.set(-1.0 * air - Math.cos(this.beat) * 0.22, s * Math.max(0, Math.cos(this.beat)) * 0.22, s * (flap * 0.72 + 0.12));
      const rest = this.folded[i];
      rest.visible = !wing.visible;
      rest.rotation.z = s * (0.1 + puff * 0.3 + Math.abs(shiver) * 0.2);
    });
    this.tail.rotation.x = lerp(-0.75, -0.2, air);
    this.feet.position.set(0, air * 0.05, -air * 0.13);
    this.feet.rotation.x = air * 0.9;
    this.feet.scale.setScalar(1 - air * 0.25);
  }
}
