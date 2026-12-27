import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { clamp, damp, lerp, smoothstep } from '@shared/math';
import { along, bead, knee, skin, Soft } from './soft';

const RED = '#a94f2a', CREAM = '#f0dfbc', DARK = '#5a2c1c', TUFT = '#c8703a';
type V = readonly [number, number, number];
const vec = (v: V) => new THREE.Vector3(...v), DEG = Math.PI / 180;
interface Pose { back: V[]; head: V; tilt: number; hand: V; foot: V; /** Inclinaison de chaque segment de la queue, en degrés au-dessus de l'horizontale. */ tail: readonly number[]; pace: number }
const POSES = {
  /** Debout sur ses pattes arrière, les mains sur le ventre. */
  ecoute: {
    back: [[0, 0.055, -0.085], [0, 0.09, -0.055], [0, 0.205, -0.004], [0, 0.272, 0.03]], head: [0, 0.27, 0.03], tilt: 0, hand: [0.03, 0.172, 0.112], foot: [0.068, 0.014, 0.012],
    tail: [18, 52, 86, 108, 102, 74, 18], pace: 9,
  },
  /** Le nez et les mains dans la terre. */
  gratte: {
    back: [[0, 0.125, -0.135], [0, 0.135, -0.085], [0, 0.11, 0.04], [0, 0.125, 0.105]], head: [0, 0.125, 0.105], tilt: 0.62, hand: [0.035, 0.014, 0.16], foot: [0.066, 0.014, -0.075],
    tail: [20, 48, 76, 96, 94, 66, 22], pace: 8,
  },
  court: {
    back: [[0, 0.12, -0.16], [0, 0.128, -0.1], [0, 0.128, 0.05], [0, 0.165, 0.12]], head: [0, 0.165, 0.12], tilt: 0.05, hand: [0.045, 0.014, 0.1], foot: [0.062, 0.014, -0.08],
    tail: [14, 30, 34, 18, -4, -16, 2], pace: 14,
  },
} satisfies Record<string, Pose>;
export type SquirrelMood = 'ecoute' | 'gratte' | 'grignote';

const BODY: [number, number][] = [[0.026, 0.024], [0.063, 0.06], [0.069, 0.066], [0.057, 0.056], [0.05, 0.049], [0.037, 0.039]];
const THIGH: [number, number][] = [[0.028, 0.034], [0.036, 0.048], [0.027, 0.031], [0.015, 0.016], [0.0185, 0.012], [0.01, 0.007]];
const ARM: [number, number][] = [[0.02, 0.022], [0.0165, 0.0165], [0.0125, 0.0125], [0.0135, 0.011]];
/** La queue : mince à la base, puis tout en panache. */
const JOINT = 0.068, PLUME = [0.018, 0.034, 0.055, 0.069, 0.075, 0.073, 0.062, 0.042, 0.014], TUFTS = 15;

/** Écroureuil : tout en finesse, avec une queue plus grande que lui. */
export class SquirrelBody {
  readonly group = new THREE.Group();
  private soft: Soft;
  private head = new THREE.Group();
  private eyes = new THREE.Group();
  private snack: THREE.Mesh;
  private back = POSES.ecoute.back.map(vec);
  private bend = POSES.ecoute.back.map(vec);
  private neck = vec(POSES.ecoute.head);
  private tilt = 0;
  private hand = vec(POSES.ecoute.hand);
  private foot = vec(POSES.ecoute.foot);
  // Queue : une chaîne de segments qui se transmettent le mouvement, chacun avec un peu de retard.
  private tail = POSES.ecoute.tail.map((d) => d * DEG);
  private tilts = POSES.ecoute.tail.map(() => ({ up: 0, upSpeed: 0, side: 0, sideSpeed: 0 }));
  private core = [...POSES.ecoute.tail, 0].map(() => new THREE.Vector3());
  private rump = 0.09;
  private facing = 0;
  private spine = BODY.map(() => new THREE.Vector3());
  private thigh = THIGH.map(() => new THREE.Vector3());
  private arm = ARM.map(() => new THREE.Vector3());
  private bones = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private three = [0, 1, 2].map(() => new THREE.Vector3());
  private plume = Array.from({ length: TUFTS + 1 }, () => new THREE.Vector3());
  private time = Math.random() * 9;
  private phase = 0;
  private quick = 0;
  private saccade = 0;
  private aim = new THREE.Vector3();
  private at = new THREE.Vector3();
  private blink = 0;
  private mood: SquirrelMood = 'ecoute';
  private munch = 0;

  constructor(material: THREE.Material) {
    const solid = (b: MeshBuilder, shadow = true) => {
      const m = new THREE.Mesh(b.build(), material);
      m.castShadow = shadow;
      m.receiveShadow = true;
      return m;
    };
    const brush = Array.from({ length: TUFTS + 1 }, (_, i) => {
      const f = (i / TUFTS) * (PLUME.length - 1), n = Math.min(PLUME.length - 2, Math.floor(f)), r = lerp(PLUME[n], PLUME[n + 1], f - n);
      return [r * 0.8, r] as [number, number];
    });
    this.soft = new Soft([{ rings: BODY, sides: 10 }, { rings: THIGH, sides: 7 }, { rings: THIGH, sides: 7 }, { rings: ARM, sides: 6 }, { rings: ARM, sides: 6 }, { rings: brush, sides: 9 }], material);
    const y = 0.052, z = 0.03, h = new MeshBuilder();
    skin(h, [[z - 0.088, y, 0.034, 0.034], [z - 0.06, y + 0.002, 0.068, 0.066], [z - 0.012, y + 0.002, 0.09, 0.082], [z + 0.038, y - 0.01, 0.081, 0.067], [z + 0.066, y - 0.02, 0.053, 0.045], [z + 0.089, y - 0.022, 0.026, 0.023]],
      (px, py, pz) => (py < y - 0.02 && pz > z - 0.03 ? CREAM : pz > z + 0.07 && Math.abs(px) < 0.04 && py < y ? CREAM : RED), 12, true);
    const dark = new MeshBuilder(), spark = new MeshBuilder();
    for (const s of [-1, 1]) {
      // Oreilles à pinceaux.
      h.cylinder(0.014, 0.032, 0.058, 5, RED, { at: [s * 0.053, y + 0.092, z - 0.022], rot: [-0.08, 0, -s * 0.2], scale: [1, 1, 0.6] }).cylinder(0, 0.014, 0.045, 4, DARK, { at: [s * 0.063, y + 0.138, z - 0.026], rot: [-0.1, 0, -s * 0.22], scale: [1, 1, 0.7] });
      bead(dark, spark, s, 0.0185, 0.78, [0.0665, y + 0.008, z + 0.032]);
    }
    h.ball(0.0125, '#1f1612', { at: [0, y - 0.011, z + 0.093] }, 1);
    this.eyes.add(solid(dark, false), solid(spark, false));
    this.head.add(solid(h), this.eyes);
    this.head.scale.setScalar(0.96);
    this.head.rotation.order = 'YXZ';
    this.snack = solid(new MeshBuilder().ball(0.028, '#7d6a52', { scale: [0.85, 1.15, 0.85] }, 1).cylinder(0.02, 0.026, 0.016, 7, '#4d3f32', { at: [0, 0.024, 0] }), false);
    this.snack.visible = false;
    this.group.add(this.soft.mesh, this.head, this.snack);
    this.pose(0, 0);
    this.soft.paint(0, (_x, py, pz) => (pz > 0.008 + (py - 0.15) * 0.1 && py > 0.075 ? CREAM : RED));
    for (const i of [1, 2]) this.soft.paint(i, (_x, _y, _z, t) => (t > 0.62 ? DARK : RED));
    for (const i of [3, 4]) this.soft.paint(i, (_x, _y, _z, t) => (t > 0.72 ? DARK : RED));
    this.soft.paint(5, (_x, _y, _z, t) => (t > 0.8 ? TUFT : RED));
  }

  /** `speed` à son échelle. `climb` : le long d'un tronc, les pattes écartées. */
  pose(dt: number, speed: number, mood: SquirrelMood = 'ecoute', climb = 0) {
    this.time += dt;
    const { time, head } = this, before = this.quick;
    this.quick = damp(this.quick, speed, 12, dt);
    const go = smoothstep(0.1, 0.7, this.quick), still = 1 - go;
    if (mood !== this.mood) {
      this.mood = mood;
      this.munch = 0;
    }
    this.munch += dt;
    const want: Pose = speed > 0.1 ? POSES.court : POSES[mood === 'grignote' ? 'ecoute' : mood], k = dt ? 1 - Math.exp(-want.pace * dt) : 1;
    this.back.forEach((p, i) => p.lerp(A.set(...want.back[i]), k));
    this.neck.lerp(A.set(...want.head), k);
    this.tilt = lerp(this.tilt, want.tilt, k);
    this.hand.lerp(A.set(...want.hand), k);
    this.foot.lerp(A.set(...want.foot), k);

    // --- Course : les pattes arrière poussent ensemble, il s'étire en l'air, les mains reçoivent, le dos se ramasse.
    const length = climb > 0.5 ? 0.34 : lerp(0.6, 1.05, smoothstep(1.9, 3.8, this.quick));
    this.phase = (this.phase + (this.quick * dt) / length) % 1;
    const f = this.phase, beat = f * Math.PI * 2, spring = go * (1 - climb), arc = (from: number, to: number) => (f > from && f < to ? Math.sin(((f - from) / (to - from)) * Math.PI) : 0);
    const hopUp = (arc(0.2, 0.56) * 0.078 + arc(0.7, 1) * 0.03) * spring, pitch = -0.3 * Math.cos(beat - 1.35) * spring, stretch = Math.cos(beat - 2.4) * spring;
    const breath = Math.sin(time * 6) * 0.0025 * still, digs = mood === 'gratte' ? still : 0, eats = mood === 'grignote' ? still : 0;
    const cos = Math.cos(pitch), sin = Math.sin(pitch);
    const carry = (p: THREE.Vector3) => p.set(p.x, 0.125 + (p.y - 0.125) * cos - p.z * sin + hopUp, (p.y - 0.125) * sin + p.z * cos);
    this.bend.forEach((p, i) => {
      p.copy(this.back[i]);
      p.z += stretch * (i - 1.5) * 0.026;
      p.y += breath * i + (i === 1 || i === 2 ? -stretch * 0.024 : stretch * 0.008) + digs * Math.sin(time * 19) * 0.004;
      p.x += digs * Math.sin(time * 9.5) * 0.006 * (i > 1 ? 1 : -1) + climb * go * Math.sin(beat) * 0.012 * (i - 1.5);
      if (go > 0.02) carry(p);
    });
    /** Un pied : posé, il recule exactement à la vitesse du sol ; en l'air, il revient en se levant. */
    const tread = (start: number, reach: number, trail: number, high: number) => {
      const u = (f - start + 2) % 1, down = Math.min(0.45, (reach + trail) / length);
      if (u < down) return [lerp(reach, -trail, u / down), 0];
      const back = (u - down) / (1 - down);
      return [lerp(-trail, reach, smoothstep(0.18, 1, back)), Math.sin(Math.pow(back, 0.75) * Math.PI) * high];
    };
    this.spine.forEach((p, i) => along(this.bend, i / (BODY.length - 1), p));
    this.soft.lay(0, this.spine, X);

    for (const i of [0, 1]) {
      const s = i ? 1 : -1, w = beat + (i ? Math.PI : 0);
      const [hip, mid, heel, toe] = this.bones, root = this.bend[1];
      hip.set(root.x + s * 0.05, root.y + 0.004, root.z + 0.008);
      heel.set(s * (this.foot.x + climb * 0.03), this.foot.y, this.foot.z);
      if (go > 0.02) {
        const [z, y] = climb > 0.5 ? [Math.sin(w) * -0.05, Math.max(0, Math.cos(w)) * 0.02] : tread(i * 0.04, 0.115, 0.1, 0.055);
        heel.z += (z + (climb > 0.5 ? 0 : 0.02)) * go;
        heel.y += y * go + (y > 0 ? hopUp * 0.8 : 0);
      }
      knee(hip, heel, 0.165, A.set(s * 0.35, 0.25, 1), mid);
      toe.copy(heel).add(A.set(s * 0.012, -Math.max(0, heel.y - 0.014) * 0.5 - 0.002, 0.052));
      this.thigh.forEach((p, n) => along(this.bones, n / (THIGH.length - 1), p));
      this.soft.lay(i + 1, this.thigh, X);

      const [shoulder, elbow, palm] = this.three, chest = this.bend[2], v = beat + (i ? 0 : Math.PI);
      shoulder.set(chest.x + s * 0.055, chest.y + 0.006, chest.z + 0.018);
      palm.set(s * (this.hand.x + climb * 0.05), this.hand.y, this.hand.z);
      if (go > 0.02) {
        const [z, y] = climb > 0.5 ? [Math.sin(v) * -0.05, Math.max(0, Math.cos(v)) * 0.02] : tread(0.5 + i * 0.05, 0.085, 0.075, 0.05);
        palm.z += z * go;
        palm.y += y * go + (y > 0 ? hopUp * 0.8 : 0);
      }
      if (digs) {
        // Il gratte à toute vitesse, une main après l'autre.
        const g = time * 21 + i * Math.PI;
        palm.y += Math.max(0, Math.sin(g)) * 0.034 * digs;
        palm.z += Math.cos(g) * 0.036 * digs;
      }
      if (eats) palm.lerp(A.set(s * 0.024, 0.247 + Math.sin(time * 24) * 0.0025, 0.128), eats);
      knee(shoulder, palm, 0.138, A.set(s * 0.6, -0.5, -0.45), elbow);
      this.arm.forEach((p, n) => along(this.three, n / (ARM.length - 1), p));
      this.soft.lay(i + 3, this.arm, X);
    }
    this.snack.visible = eats > 0.6 && this.munch > 0.25;
    if (this.snack.visible) {
      this.snack.position.set(0, 0.252 + Math.sin(time * 24) * 0.0025, 0.142);
      this.snack.rotation.set(0.3, Math.floor(time * 1.6) * 1.1, 0);
    }

    // --- Queue : chaque segment court après le précédent. Le bond y passe en vague, de la croupe jusqu'au bout.
    const step = Math.min(dt, 1 / 30), root = this.bend[0], rise = dt ? clamp((root.y - this.rump) / dt, -1.6, 1.6) : 0, jolt = dt ? clamp((this.quick - before) / dt, -16, 16) : 0;
    const veer = dt ? clamp(Math.atan2(Math.sin(this.group.rotation.y - this.facing), Math.cos(this.group.rotation.y - this.facing)) / dt, -7, 7) : 0;
    this.rump = root.y;
    this.facing = this.group.rotation.y;
    // La croupe monte, la queue traîne en bas ; il freine, elle passe par-dessus.
    let up = -pitch * 0.5 - rise * 0.95 * go - jolt * 0.02, side = veer * 0.09 + Math.sin(time * 1.6) * 0.05 * still + digs * Math.sin(time * 9.5) * 0.1;
    this.twang = Math.max(0, this.twang - dt * 1.3);
    this.core[0].copy(root).add(A.set(0, 0.008, 0));
    this.tilts.forEach((t, i) => {
      const n = i / (this.tilts.length - 1), stiff = lerp(330, 150, n), ease = lerp(21, 11, n);
      this.tail[i] = lerp(this.tail[i], want.tail[i] * DEG, dt ? 1 - Math.exp(-want.pace * lerp(0.9, 0.4, n) * dt) : 1);
      const flick = this.twang * Math.sin(this.twang * 24 - n * 2.4) * 0.3 * n * still;
      for (let k = 0; k < 2; k++) {
        t.upSpeed = (t.upSpeed + (up * 1.1 + flick - t.up) * stiff * (step / 2)) * Math.exp(-ease * (step / 2));
        t.up += t.upSpeed * (step / 2);
        t.sideSpeed = (t.sideSpeed + (side * 1.08 - t.side) * stiff * (step / 2)) * Math.exp(-ease * (step / 2));
        t.side += t.sideSpeed * (step / 2);
      }
      up = t.up = clamp(t.up, -1.1, 1.1);
      side = t.side = clamp(t.side, -0.9, 0.9);
      const a = this.tail[i] + t.up + Math.sin(time * 1.9 - n * 2.2) * 0.05 * n * still;
      this.core[i + 1].copy(this.core[i]).add(A.set(Math.sin(t.side) * Math.max(0.35, Math.abs(Math.cos(a))), Math.sin(a), -Math.cos(a) * Math.cos(t.side)).multiplyScalar(JOINT));
      // Jamais sous la terre.
      if (climb < 0.5) this.core[i + 1].y = Math.max(this.core[i + 1].y, 0.045 + n * 0.02);
    });
    this.plume.forEach((p, i) => along(this.core, i / TUFTS, p));
    this.soft.lay(5, this.plume, X);
    this.soft.flush();

    // --- Tête : des coups d'œil secs, puis plus un poil ne bouge.
    if ((this.saccade -= dt) <= 0) {
      this.saccade = 0.5 + Math.random() * 1.6;
      this.aim.set((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 0.35, Math.random() < 0.3 ? (Math.random() - 0.5) * 0.7 : 0);
      if (Math.random() < 0.35) this.twang = 1;
    }
    const calm = still * (1 - digs) * (1 - eats * 0.85);
    this.at.lerp(A.set(this.aim.x * calm, this.aim.y * calm, this.aim.z * calm), dt ? 1 - Math.exp(-20 * dt) : 1);
    head.position.copy(this.neck);
    head.position.y += breath * 3;
    if (go > 0.02) carry(head.position);
    const chew = eats * Math.sin(time * 24);
    head.rotation.set(this.tilt + this.at.y - pitch * 0.55 + eats * 0.16 + chew * 0.022 + digs * Math.sin(time * 19) * 0.05, this.at.x, this.at.z);
    if (Math.random() < dt * 0.28) this.blink = 1;
    this.blink = Math.max(0, this.blink - dt * 8);
    const shut = Math.max(Math.sin(this.blink * Math.PI), eats * (Math.sin(time * 0.9) > 0.55 ? 0.8 : 0));
    this.eyes.scale.y = 1 - shut * 0.82;
    this.eyes.position.y = 0.06 * shut * 0.82;
    this.eyes.children[1].visible = shut < 0.5;
  }
  private twang = 0;
}
const A = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
