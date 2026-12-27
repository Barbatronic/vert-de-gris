import * as THREE from 'three';

/** Par terre, sa tunique s'étale autour de lui ; sur un banc, elle retombe devant. */
export type Support = 'sol' | 'banc';

/**
 * Une façon d'être assis. Tout est donné face à +z, l'assise à hauteur zéro.
 * `hands` : la main du côté -x, puis celle du côté +x.
 */
export interface Posture {
  hands: [THREE.Vector3, THREE.Vector3];
  /** Poids posé sur chaque main, de 0 à 1 : la manche se tend, et la tunique se plaque sous elle. */
  press: [number, number];
  /** Tassement du cou, buste vers l'avant, buste vers +x, tête baissée. */
  sink: number; lean: number; tilt: number; nod: number;
  /** Possible seulement sur un banc, ou seulement par terre. */
  needs?: Support;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Les mains ne se touchent jamais : jointes au bout des manches, on les croirait menottées. */
const BASE: Posture[] = [
  // Les deux mains à plat sur l'assise, de chaque côté.
  { hands: [v(-0.43, 0.11, 0.08), v(0.43, 0.11, 0.08)], press: [1, 1], sink: 0.05, lean: 0.03, tilt: 0, nod: 0, needs: 'banc' },
  // Une main sur chaque genou.
  { hands: [v(-0.24, 0.27, 0.33), v(0.24, 0.27, 0.33)], press: [0, 0], sink: 0, lean: 0.03, tilt: 0, nod: 0.04 },
  // Une main sur l'assise, l'autre sur le genou, le poids d'un côté.
  { hands: [v(-0.24, 0.27, 0.32), v(0.45, 0.11, 0.02)], press: [0, 1], sink: 0.04, lean: 0, tilt: 0.06, nod: 0, needs: 'banc' },
  // Un bras passé sur le dossier.
  { hands: [v(-0.24, 0.27, 0.32), v(0.62, 0.64, -0.34)], press: [0, 0.5], sink: 0.01, lean: -0.05, tilt: 0.05, nod: -0.04, needs: 'banc' },
  // En arrière sur ses mains, le nez en l'air.
  { hands: [v(-0.44, 0.11, -0.16), v(0.44, 0.11, -0.16)], press: [1, 1], sink: 0.03, lean: -0.06, tilt: 0, nod: -0.2, needs: 'banc' },
  // Penché, le menton dans une main.
  { hands: [v(-0.24, 0.27, 0.32), v(0.1, 0.66, 0.36)], press: [0, 0], sink: 0.05, lean: 0.15, tilt: 0.03, nod: 0.02 },
  // Par terre, une main sur le genou, l'autre posée à côté, sur le tissu étalé.
  { hands: [v(-0.24, 0.27, 0.33), v(0.5, 0.22, 0.2)], press: [0, 0], sink: 0.02, lean: 0, tilt: 0.06, nod: -0.04, needs: 'sol' },
];

const mirror = (p: Posture): Posture => ({
  ...p, tilt: -p.tilt, press: [p.press[1], p.press[0]],
  hands: [p.hands[1].clone().setX(-p.hands[1].x), p.hands[0].clone().setX(-p.hands[0].x)],
});

/** Chaque pose bancale existe des deux côtés. */
export const POSTURES: Posture[] = BASE.flatMap((p) => (p.tilt ? [p, mirror(p)] : [p]));

/** La plus paisible : une main sur chaque genou. */
export const KNEES = 1;
export const fits = (p: Posture, on: Support) => !p.needs || p.needs === on;

/** Par terre, la tunique s'étale : les mains reposent dessus, pas dedans. */
const onCloth = (p: Posture): Posture => {
  const [a, b] = p.hands.map((h) => (h.z > 0 && h.y < 0.5 ? v(h.x, h.y + 0.08, h.z + 0.03) : h));
  return { ...p, hands: [a, b] };
};

const HOLD = [50, 100], SHIFT = 2.6, LATE = 0.8;
const ease = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

/** Il garde une pose un moment, puis en change, une main après l'autre. */
export class Fidget {
  readonly now: Posture = { hands: [v(0, 0, 0), v(0, 0, 0)], press: [0, 0], sink: 0, lean: 0, tilt: 0, nod: 0 };
  index = -1;
  private from: Posture;
  private to: Posture;
  private clock = SHIFT + LATE;
  private left = 20;
  private first = 0;

  constructor(private random: () => number = Math.random) {
    this.from = this.to = POSTURES[0];
  }

  /** Il vient de s'asseoir : il est tout de suite dans une pose, sans chercher ses mains. `quiet` : la plus paisible. */
  settle(on: Support, quiet = false) {
    this.pick(on, quiet);
    this.from = this.to;
    this.clock = SHIFT + LATE;
    this.blend();
  }

  /** `idle` : les mains sont libres. Occupées, il ne change pas de pose. */
  update(dt: number, on: Support, idle: boolean) {
    this.clock += dt;
    if (idle && (this.left -= dt) <= 0) {
      this.from = { ...this.now, hands: [this.now.hands[0].clone(), this.now.hands[1].clone()], press: [...this.now.press] };
      this.pick(on);
      this.clock = 0;
    }
    this.blend();
  }

  private pick(on: Support, quiet = false) {
    const pool = quiet ? [KNEES] : POSTURES.map((_, i) => i).filter((i) => fits(POSTURES[i], on) && i !== this.index);
    this.index = pool[Math.min(pool.length - 1, Math.floor(this.random() * pool.length))];
    this.to = on === 'sol' ? onCloth(POSTURES[this.index]) : POSTURES[this.index];
    this.first = this.random() < 0.5 ? 0 : 1;
    this.left = HOLD[0] + this.random() * (HOLD[1] - HOLD[0]);
  }

  private blend() {
    const { now, from, to, clock } = this, k = ease(clock / (SHIFT + LATE)), mix = (a: number, b: number) => a + (b - a) * k;
    now.sink = mix(from.sink, to.sink);
    now.lean = mix(from.lean, to.lean);
    now.tilt = mix(from.tilt, to.tilt);
    now.nod = mix(from.nod, to.nod);
    for (const i of [0, 1] as const) {
      const t = ease((clock - (i === this.first ? 0 : LATE)) / SHIFT), far = from.hands[i].distanceTo(to.hands[i]), arc = Math.sin(t * Math.PI) * Math.min(0.12, far * 0.35);
      // La main passe par-dessus la tunique, un peu en dehors.
      now.hands[i].lerpVectors(from.hands[i], to.hands[i], t);
      now.hands[i].y += arc;
      now.hands[i].x += (i ? 1 : -1) * arc * 0.5;
      now.press[i] = from.press[i] + (to.press[i] - from.press[i]) * t;
    }
  }
}

/** Le réveil, en secondes depuis le premier clic : la tête se relève, il s'étire, il regarde autour de lui, puis il se lève. */
export const RISING = { head: 1.9, end: 8.6 };
const between = (a: number, b: number, t: number) => ease((t - a) / (b - a));
/** Bras levés, de 0 à 1. */
export const stretchAt = (t: number) => between(1.8, 3.4, t) * (1 - between(4.1, 5.3, t));
/** Où va son regard, vers +x : d'un côté, puis vers la malle qui l'attend. */
export const peerAt = (t: number) => 0.8 * between(5, 5.9, t) - 1.3 * between(6.5, 7.6, t);

const VIA = [v(-0.66, 0.72, 0.22), v(0.66, 0.72, 0.22)], HIGH = [v(-0.42, 1.18, 0.02), v(0.42, 1.18, 0.02)];
/** La main part du genou, passe au large, et monte : jamais à travers la capuche. */
export function raise(hand: THREE.Vector3, i: 0 | 1, k: number): THREE.Vector3 {
  const u = 1 - k, a = VIA[i], b = HIGH[i];
  return hand.set(u * u * hand.x + 2 * u * k * a.x + k * k * b.x, u * u * hand.y + 2 * u * k * a.y + k * k * b.y, u * u * hand.z + 2 * u * k * a.z + k * k * b.z);
}
