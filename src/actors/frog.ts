import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { damp, lerp, smoothstep } from '@shared/math';
import { along, bead, skin, Soft } from './soft';

const GREEN = '#7b8d38', CREAM = '#e8dcae', RUST = '#c0602c';
type V = readonly [number, number, number];
const vec = (v: V) => new THREE.Vector3(...v);
/** Patte arrière : hanche, genou, cheville, pied. Ramassée, tendue au départ, puis rendue vers l'avant. */
const HIND: Record<'posee' | 'tendue' | 'rendue', V[]> = {
  posee: [[0.075, 0.075, -0.075], [0.165, 0.105, 0.02], [0.135, 0.03, -0.085], [0.165, 0.014, 0.005]],
  tendue: [[0.07, 0.055, -0.1], [0.105, 0.035, -0.2], [0.085, 0.02, -0.3], [0.1, 0.005, -0.39]],
  rendue: [[0.075, 0.06, -0.07], [0.15, 0.05, 0.0], [0.13, -0.01, -0.08], [0.16, -0.05, 0.03]],
};
/** Patte avant : épaule, coude, main. */
const FORE: Record<'posee' | 'tendue' | 'rendue', V[]> = {
  posee: [[0.082, 0.095, 0.075], [0.125, 0.055, 0.075], [0.108, 0.014, 0.118]],
  tendue: [[0.082, 0.08, 0.07], [0.115, 0.045, 0.02], [0.105, 0.03, -0.06]],
  rendue: [[0.08, 0.075, 0.09], [0.1, 0.03, 0.14], [0.095, -0.04, 0.185]],
};
const THIGH: [number, number][] = [[0.03, 0.03], [0.044, 0.05], [0.04, 0.045], [0.028, 0.03], [0.022, 0.022], [0.019, 0.019], [0.016, 0.014], [0.014, 0.012]];
const ARM: [number, number][] = [[0.026, 0.026], [0.024, 0.026], [0.018, 0.018], [0.016, 0.014]];
const SWALLOW = 0.7;

/** Grenrouille : un coussin, deux gros yeux posés dessus, et des ressorts à la place des cuisses. */
export class FrogBody {
  readonly group = new THREE.Group();
  /** Bouche, dans le repère du groupe : c'est de là que part la langue. */
  readonly mouth = new THREE.Vector3(0, 0.1, 0.17);
  private carried = new THREE.Group();
  private limbs: Soft;
  private feet: THREE.Mesh[] = [];
  private eyes: THREE.Group[] = [];
  private balls: THREE.Mesh[] = [];
  private throat: THREE.Mesh;
  private leg = HIND.posee.map(vec);
  private arm = FORE.posee.map(vec);
  private hind = THIGH.map(() => new THREE.Vector3());
  private fore = ARM.map(() => new THREE.Vector3());
  private time = Math.random() * 9;
  private blink = 0;
  private gulp = 9;
  private croaking = 9;
  private swell = 0;
  private land = 0;
  private before = 1;

  constructor(material: THREE.Material) {
    const solid = (b: MeshBuilder, shadow = true) => {
      const m = new THREE.Mesh(b.build(), material);
      m.castShadow = shadow;
      m.receiveShadow = true;
      return m;
    };
    const b = new MeshBuilder();
    // La bouche est une simple frontière : vert dessus, crème dessous.
    skin(b, [[-0.135, 0.062, 0.035, 0.026], [-0.1, 0.07, 0.092, 0.056], [-0.02, 0.09, 0.122, 0.077], [0.055, 0.112, 0.124, 0.076], [0.115, 0.122, 0.108, 0.062], [0.155, 0.122, 0.066, 0.038], [0.172, 0.121, 0.028, 0.018]],
      (_x, y, z) => (y < 0.066 + Math.max(0, z) * 0.33 + (z > 0.1 ? 0.014 : 0) ? CREAM : GREEN), 14, true);
    // Trois plaques couleur de rouille sur le dos.
    for (const [x, z, r] of [[0.035, -0.045, 0.03], [-0.045, -0.005, 0.026], [0.01, 0.03, 0.017]]) b.ball(r, RUST, { at: [x, 0.171 + z * 0.29 - Math.abs(x) * 0.22, z], scale: [1, 0.34, 1.15], rot: [-0.28, 0, -x * 5] }, 1);
    this.carried.add(solid(b));
    for (const s of [-1, 1]) {
      const pod = new THREE.Group(), lid = new MeshBuilder(), dark = new MeshBuilder(), spark = new MeshBuilder();
      lid.ball(0.043, GREEN, { scale: [0.95, 1, 1] }, 1);
      bead(dark, spark, s, 0.031, 0.62, [0.0165, 0.004, 0.0215]);
      const ball = solid(dark, false), glint = solid(spark, false);
      pod.add(solid(lid), ball, glint);
      pod.position.set(s * 0.07, 0.185, 0.085);
      this.eyes.push(pod);
      this.balls.push(ball, glint);
      this.carried.add(pod);
    }
    this.throat = solid(new MeshBuilder().ball(0.062, CREAM, {}, 2), false);
    this.carried.add(this.throat);
    this.limbs = new Soft([...[0, 1].map(() => ({ rings: THIGH, sides: 7 })), ...[0, 1].map(() => ({ rings: ARM, sides: 6 }))], material);
    // Pieds palmés : trois doigts et la peau entre.
    this.feet = [0, 1, 2, 3].map((i) => {
      const f = new MeshBuilder(), s = i % 2 ? 1 : -1, k = i < 2 ? 1 : 0.62;
      const shape = new THREE.Shape(([[0, -0.012], [0.034, 0.04], [0.02, 0.043], [0.006, 0.062], [-0.01, 0.045], [-0.032, 0.046], [-0.012, -0.004]] as const).map(([x, z]) => new THREE.Vector2(x * k * s, -z * k)));
      f.add(new THREE.ExtrudeGeometry(shape, { depth: 0.009, bevelEnabled: false }).rotateX(-Math.PI / 2), i < 2 ? RUST : GREEN);
      return solid(f, false);
    });
    this.group.add(this.carried, this.limbs.mesh, ...this.feet);
    this.pose(0, 1);
    for (const i of [0, 1]) {
      this.limbs.paint(i, (_x, y, _z, t) => (t > 0.12 && t < 0.4 && y > 0.088 ? RUST : GREEN));
      this.limbs.paint(i + 2, () => GREEN);
    }
  }

  croak() {
    this.croaking = 0;
  }

  /** Elle avale en fermant les yeux : ce sont eux qui poussent. */
  swallow() {
    this.gulp = 0;
  }

  get busy() {
    return this.croaking < 1.6 || this.gulp < SWALLOW;
  }

  /** `leap` : avancée du saut, de 0 à 1 ; 1 quand elle est posée. `night` : elle respire plus fort. */
  pose(dt: number, leap: number, night = 0) {
    this.time += dt;
    this.gulp += dt;
    this.croaking += dt;
    const { time, carried } = this, air = leap < 1;
    if (!air && this.before < 1) this.land = 1;
    this.before = leap;
    this.land = Math.max(0, this.land - dt * 4.2);
    // Détente au départ, pattes rendues vers le sol à l'arrivée.
    const kick = air ? smoothstep(0, 0.16, leap) * (1 - smoothstep(0.42, 0.72, leap)) : 0, reach = air ? smoothstep(0.42, 0.78, leap) : 0;
    const squat = Math.sin(this.land * Math.PI) * 0.9;
    const c = this.croaking / 1.6, croak = c < 1 ? Math.max(0, Math.sin(c * Math.PI * 3)) ** 0.6 * (1 - c * 0.25) : 0;
    this.swell = damp(this.swell, croak, 16, dt);
    const breath = Math.max(0, Math.sin(time * 5)) * (0.1 + night * 0.12);

    const tilt = air ? lerp(-0.62, 0.42, smoothstep(0.08, 0.95, leap)) : -this.swell * 0.1;
    carried.rotation.x = tilt;
    carried.scale.set(1 + squat * 0.09 + this.swell * 0.035, 1 - squat * 0.2 + Math.sin(time * 2.5) * 0.012, 1 + kick * 0.13 - squat * 0.03);
    carried.position.y = -squat * 0.012 + this.swell * 0.008;
    const big = 0.72 + breath + this.swell * 0.62;
    this.throat.scale.set(big * 1.08, big, big);
    this.throat.position.set(0, 0.087 - this.swell * 0.012, 0.1 + this.swell * 0.035);

    if (Math.random() < dt * 0.22) this.blink = 1;
    this.blink = Math.max(0, this.blink - dt * 5);
    const g = this.gulp / SWALLOW, sunk = Math.max(Math.sin(this.blink * Math.PI), g < 1 ? Math.sin(g * Math.PI) : 0, air ? 0 : squat * 0.5);
    for (const pod of this.eyes) pod.position.y = 0.185 - sunk * 0.034;
    for (const ball of this.balls) ball.visible = sunk < 0.72;

    const cos = Math.cos(tilt), sin = Math.sin(tilt), pitch = (p: THREE.Vector3) => (air ? p.set(p.x, p.y * cos - p.z * sin, p.y * sin + p.z * cos) : p);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1;
      HIND.posee.forEach((rest, k) => {
        const p = this.leg[k].copy(A.set(...rest)).lerp(A.set(...HIND.tendue[k]), kick).lerp(A.set(...HIND.rendue[k]), reach);
        if (!air && k < 2) p.y -= squat * (k ? 0.01 : 0.016), (p.x += squat * 0.014);
        p.x *= s;
        pitch(p);
      });
      this.hind.forEach((p, k) => along(this.leg, k / (THIGH.length - 1), p));
      this.limbs.lay(i, this.hind, X);
      this.foot(i, this.leg[3], s * 0.45 * (1 - kick), kick * 1.5 + tilt * (air ? 1 : 0));

      FORE.posee.forEach((rest, k) => {
        const p = this.arm[k].copy(A.set(...rest)).lerp(A.set(...FORE.tendue[k]), kick).lerp(A.set(...FORE.rendue[k]), reach);
        if (!air && k < 2) p.y -= squat * 0.016;
        p.x *= s;
        pitch(p);
      });
      this.fore.forEach((p, k) => along(this.arm, k / (ARM.length - 1), p));
      this.limbs.lay(i + 2, this.fore, X);
      this.foot(i + 2, this.arm[2], s * 0.3, kick * 1.2 + tilt * (air ? 1 : 0));
    }
    this.limbs.flush();
    this.mouth.set(0, 0.115, 0.165);
  }

  private foot(i: number, at: THREE.Vector3, turn: number, drop: number) {
    const foot = this.feet[i];
    foot.position.copy(at).y -= 0.012;
    foot.rotation.set(drop, turn, 0, 'YXZ');
  }
}
const A = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
