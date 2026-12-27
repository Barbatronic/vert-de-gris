import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { clamp, damp, lerp, smoothstep } from '@shared/math';
import { along, bead, horn, knee, skin, Soft } from './soft';

const COAT = '#94603a', CREAM = '#ecdcba', DARK = '#4a3226', BONE = '#cdb588';
type V = readonly [number, number, number];
const vec = (v: V) => new THREE.Vector3(...v);
/** De la croupe à la nuque, en une seule ligne : le cou fait partie du dos. */
const POSES = {
  debout: { line: [[0, 0.98, -0.53], [0, 1.03, -0.37], [0, 0.985, 0], [0, 1.01, 0.33], [0, 1.2, 0.52], [0, 1.43, 0.62], [0, 1.64, 0.68]], tilt: 0.1, pace: 2.4 },
  broute: { line: [[0, 1.0, -0.53], [0, 1.04, -0.37], [0, 0.98, 0], [0, 0.94, 0.34], [0, 0.82, 0.57], [0, 0.58, 0.75], [0, 0.35, 0.86]], tilt: 0.95, pace: 1.7 },
  marche: { line: [[0, 0.98, -0.53], [0, 1.03, -0.37], [0, 0.985, 0], [0, 1.01, 0.33], [0, 1.16, 0.55], [0, 1.35, 0.7], [0, 1.53, 0.8]], tilt: 0.14, pace: 3 },
  file: { line: [[0, 0.98, -0.55], [0, 1.02, -0.38], [0, 0.98, 0], [0, 1.0, 0.36], [0, 1.18, 0.56], [0, 1.39, 0.68], [0, 1.58, 0.76]], tilt: -0.08, pace: 4 },
} satisfies Record<string, { line: V[]; tilt: number; pace: number }>;
export type StagMood = 'debout' | 'broute';

const RINGS: [number, number][] = [[0.085, 0.1], [0.185, 0.2], [0.21, 0.225], [0.2, 0.215], [0.205, 0.235], [0.215, 0.262], [0.17, 0.225], [0.115, 0.165], [0.094, 0.128], [0.086, 0.106], [0.078, 0.09]];
const HIND: [number, number][] = [[0.1, 0.15], [0.105, 0.165], [0.075, 0.11], [0.05, 0.064], [0.042, 0.052], [0.034, 0.038], [0.034, 0.038], [0.045, 0.054]];
const FORE: [number, number][] = [[0.075, 0.1], [0.08, 0.105], [0.058, 0.07], [0.043, 0.048], [0.043, 0.047], [0.033, 0.036], [0.033, 0.037], [0.044, 0.052]];
const legs = [[-1, 1], [1, 1], [-1, 0], [1, 0]] as const;

/** Cervo : un cerf, tout simplement. Grand, lent, et jamais pressé d'être vu. */
export class StagBody {
  readonly group = new THREE.Group();
  private soft: Soft;
  private head = new THREE.Group();
  private ears: THREE.Group[] = [];
  private eyes = new THREE.Group();
  private tail: THREE.Mesh;
  private line = POSES.debout.line.map(vec);
  private bend = POSES.debout.line.map(vec);
  private spine = RINGS.map(() => new THREE.Vector3());
  private limb = HIND.map(() => new THREE.Vector3());
  private bones = [0, 1, 2].map(() => new THREE.Vector3());
  private tilt = 0.1;
  private time = Math.random() * 9;
  private phase = 0;
  private quick = 0;
  private aim = new THREE.Vector2();
  private turned = new THREE.Vector2();
  private twitch = [0, 0];
  private cock = [0, 0];
  private blink = 0;
  private flick = 0;

  constructor(material: THREE.Material) {
    const solid = (b: MeshBuilder, shadow = true) => {
      const m = new THREE.Mesh(b.build(), material);
      m.castShadow = shadow;
      m.receiveShadow = true;
      return m;
    };
    this.soft = new Soft([{ rings: RINGS, sides: 11 }, ...legs.map(([, f]) => ({ rings: f ? FORE : HIND, sides: 7 }))], material);

    // Depuis la nuque : le front large, le chanfrein qui descend, un mufle clair.
    const h = new MeshBuilder();
    skin(h, [[-0.085, 0.01, 0.045, 0.045], [-0.05, 0.02, 0.094, 0.09], [0.03, 0.022, 0.112, 0.108], [0.12, 0.002, 0.096, 0.092], [0.21, -0.03, 0.068, 0.066], [0.3, -0.055, 0.058, 0.052], [0.345, -0.06, 0.038, 0.034]],
      (_x, y, z) => (y < -0.052 + z * -0.06 || z > 0.27 ? CREAM : COAT), 12, true);
    h.ball(0.041, '#1f1612', { at: [0, -0.042, 0.345], scale: [1, 0.72, 0.6] }, 1);
    for (const s of [-1, 1]) {
      // Les bois : une perche qui part en arrière et revient, trois pointes chacune.
      horn(h, [[s * 0.05, 0.11, 0.0], [s * 0.17, 0.3, -0.12], [s * 0.31, 0.52, -0.12], [s * 0.34, 0.76, 0.02]], 0.037, 0.011, BONE, 9, 6);
      horn(h, [[s * 0.075, 0.15, -0.02], [s * 0.1, 0.2, 0.09], [s * 0.115, 0.31, 0.15]], 0.025, 0.006, BONE, 5);
      horn(h, [[s * 0.205, 0.36, -0.13], [s * 0.225, 0.44, -0.02], [s * 0.22, 0.56, 0.05]], 0.024, 0.006, BONE, 5);
      horn(h, [[s * 0.315, 0.55, -0.11], [s * 0.41, 0.66, -0.13], [s * 0.46, 0.8, -0.1]], 0.022, 0.006, BONE, 5);
    }
    const dark = new MeshBuilder(), spark = new MeshBuilder();
    for (const s of [-1, 1]) bead(dark, spark, s, 0.0265, 0.98, [0.094, 0.034, 0.075]);
    this.eyes.add(solid(dark, false), solid(spark, false));
    for (const s of [-1, 1]) {
      const ear = new THREE.Group(), e = new MeshBuilder();
      // Une feuille, creuse et claire devant.
      e.ball(0.075, COAT, { at: [s * 0.095, 0, 0], scale: [1.35, 0.62, 0.3] }, 1).ball(0.058, CREAM, { at: [s * 0.098, -0.002, 0.012], scale: [1.35, 0.5, 0.22] }, 1);
      ear.add(solid(e));
      ear.position.set(s * 0.083, 0.082, -0.035);
      this.ears.push(ear);
    }
    this.head.add(solid(h), this.eyes, ...this.ears);
    this.head.rotation.order = 'YXZ';
    this.tail = solid(new MeshBuilder().ball(0.07, COAT, { at: [0, -0.075, -0.02], scale: [0.7, 1.5, 0.55] }, 1).ball(0.055, CREAM, { at: [0, -0.095, -0.002], scale: [0.72, 1.5, 0.6] }, 1));
    this.group.add(this.soft.mesh, this.head, this.tail);

    this.pose(0, 0);
    // Le ventre et le derrière clairs, une bavette sous le cou.
    this.soft.paint(0, (_x, y, z, t) => (z < -0.5 || (y < 0.83 && z < 0.32) || (t > 0.72 && z > 0.6 && y > 1.3 && y < 1.62 && z > 0.5 + (y - 1.2) * 0.55) ? CREAM : COAT));
    legs.forEach((_, i) => this.soft.paint(i + 1, (_x, _y, _z, t) => (t > 0.86 ? DARK : t > 0.55 ? '#7d4f30' : COAT)));
  }

  /** `speed` à son échelle. `look` : lacet et hauteur du regard. */
  pose(dt: number, speed: number, mood: StagMood = 'debout', look?: { yaw: number; pitch: number }) {
    this.time += dt;
    const { time, head } = this;
    this.quick = damp(this.quick, speed, 5, dt);
    const v = this.quick, go = smoothstep(0.03, 0.35, v), fast = smoothstep(1.2, 2.2, v), still = speed < 0.05;
    const want = still ? POSES[mood] : fast > 0.5 ? POSES.file : POSES.marche, k = dt ? 1 - Math.exp(-want.pace * dt) : 1;
    this.line.forEach((p, i) => p.lerp(A.set(...want.line[i]), k));
    this.tilt = lerp(this.tilt, want.tilt, k);
    const eats = mood === 'broute' && still ? smoothstep(0.7, 0.45, this.line[6].y) : 0;

    // --- Allure : un pas long et lent, puis un trot qui rebondit.
    const length = lerp(1.12, 2.05, fast), duty = lerp(0.64, 0.4, fast);
    this.phase = (this.phase + (v * dt) / length) % 1;
    const beat = this.phase * Math.PI * 2, bob = go * Math.cos(beat * 2) * lerp(0.012, 0.045, fast), breath = Math.sin(time * 1.5) * 0.006;
    this.bend.forEach((p, i) => {
      p.copy(this.line[i]);
      const neck = Math.max(0, i - 3) / 3;
      p.y += bob * (1 - neck * 0.4) + (i === 2 ? breath : 0);
      p.x += Math.sin(beat + (i < 3 ? 1.6 : 0)) * 0.014 * go * (1 - neck);
      // La tête avance à chaque pas, comme pour donner l'élan.
      p.z += Math.sin(beat * 2 + 0.6) * 0.026 * neck * go * (1 - fast);
      p.x += (this.turned.x * 0.16 + Math.sin(time * 0.55) * 0.07 * eats) * neck * neck;
      p.y += eats * Math.sin(time * 6.3) * 0.009 * neck;
    });
    this.spine.forEach((p, i) => along(this.bend, i / (RINGS.length - 1), p));
    this.soft.lay(0, this.spine, X, (r) => (r > 1 && r < 6 ? 1 + breath * 2.2 : 1));

    const starts = [lerp(0.25, 0.5, fast), lerp(0.75, 1, fast), 0, 0.5];
    legs.forEach(([s, f], i) => {
      const [hip, mid, hoof] = this.bones, root = this.bend[f ? 3 : 1], u = (this.phase + starts[i]) % 1, half = length * duty * 0.5;
      const step = u < duty ? lerp(half, -half, u / duty) : lerp(-half, half, smoothstep(0.05, 1, (u - duty) / (1 - duty))), up = u < duty ? 0 : Math.sin(((u - duty) / (1 - duty)) * Math.PI);
      hip.set(root.x + s * (f ? 0.115 : 0.12), root.y - (f ? 0.09 : 0.05), root.z + (f ? 0.03 : -0.015));
      hoof.set(s * (f ? 0.115 : 0.125), 0.035 + up * lerp(0.13, 0.27, fast) * go, (f ? 0.37 : -0.41) + step * go);
      // Au repos, une patte arrière se délasse.
      if (!f) hoof.z += (i === 2 ? 0.045 : -0.02) * (1 - go);
      knee(hip, hoof, f ? 0.915 : 0.975, f ? FRONT : BACK, mid);
      this.limb.forEach((p, n) => along(this.bones, n / (this.limb.length - 1), p));
      this.soft.lay(i + 1, this.limb, X);
    });
    this.soft.flush();

    // --- Tête : il écoute d'abord avec les oreilles.
    if (Math.random() < dt * 0.28) this.aim.set((Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 0.25);
    const free = 1 - eats, seen = look ?? { yaw: this.aim.x, pitch: this.aim.y };
    this.turned.x = damp(this.turned.x, clamp(seen.yaw, -1.25, 1.25) * free * (1 - go * 0.65), 2.6, dt);
    this.turned.y = damp(this.turned.y, clamp(seen.pitch, -0.35, 0.35) * free, 2.6, dt);
    head.position.copy(this.bend[6]).add(A.set(0, 0.015, 0.03));
    head.rotation.set(this.tilt + this.turned.y - bob * 0.8 + eats * Math.sin(time * 6.3) * 0.05, this.turned.x * 0.85 + eats * Math.sin(time * 0.55 + 0.5) * 0.2, this.turned.x * -0.08 + eats * Math.sin(time * 3.1) * 0.03);
    this.ears.forEach((ear, i) => {
      const s = i ? 1 : -1;
      if (Math.random() < dt * 0.4) this.cock[i] = (Math.random() - 0.3) * 0.9;
      if (Math.random() < dt * 0.22) this.twitch[i] = 1;
      this.twitch[i] = Math.max(0, this.twitch[i] - dt * 2.8);
      const shake = Math.sin(this.twitch[i] * Math.PI * 4) * this.twitch[i];
      ear.rotation.set(shake * 0.25, damp(ear.rotation.y, s * (this.cock[i] * (1 - fast) + fast * 0.8), 9, dt), s * (0.42 - fast * 0.25 + shake * 0.35));
    });
    if (Math.random() < dt * 0.24) this.blink = 1;
    this.blink = Math.max(0, this.blink - dt * 5);
    const shut = Math.sin(this.blink * Math.PI);
    this.eyes.scale.y = 1 - shut * 0.84;
    this.eyes.position.y = 0.034 * shut * 0.84;
    this.eyes.children[1].visible = shut < 0.5;

    if (Math.random() < dt * 0.2) this.flick = 1;
    this.flick = Math.max(0, this.flick - dt * 1.7);
    this.tail.position.copy(this.bend[0]).add(A.set(0, 0.07, -0.035));
    this.tail.rotation.set(0.18 + fast * 1.5, 0, Math.sin(this.flick * 22) * 0.5 * this.flick);
  }
}
const A = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), FRONT = new THREE.Vector3(0, 0, 1), BACK = new THREE.Vector3(0, 0, -1);
