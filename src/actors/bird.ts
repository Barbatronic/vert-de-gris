import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { clamp, damp, lerp, smoothstep } from '@shared/math';
import { bead, skin, type Ring } from './soft';

type Tint = (x: number, y: number, z: number) => string;
/** Ce qui distingue un oiseau d'un autre : trois couleurs au plus, et une silhouette à lui. */
interface Look {
  body: Tint;
  /** Depuis le centre de la tête. */
  head: Tint;
  wing: string;
  tip: string;
  beak: [length: number, width: number, color: string];
  /** Corps plus ou moins redressé, plus ou moins rond. */
  upright: number;
  round: number;
  skull: number;
  tail: [length: number, width: number, fork: boolean];
  crest?: [color: string, height: number, back: number];
}
export const LOOKS = {
  /** Une petite boule grise, la gorge et la face couleur de rouille. */
  oiseau: {
    body: (_x, y, z) => (z > 0.02 && y < 0.2 && y > 0.074 ? '#c0602c' : y < 0.105 ? '#ece0c6' : '#7f848a'),
    head: (_x, y, z) => (z > 0.0 && y < 0.042 && y < 0.02 + z ? '#c0602c' : '#7f848a'),
    wing: '#686d74', tip: '#54595f', beak: [0.052, 0.018, '#33291f'], upright: 0.1, round: 1.08, skull: 1, tail: [0.11, 0.05, false],
  },
  /** Tout en or, un gros bec, la queue en fourche. */
  pinson: {
    body: (_x, y, z) => (y > 0.165 && z < 0.06 ? '#7a5632' : '#e6b63c'),
    head: (_x, y, z) => (y > 0.035 || (z < -0.03 && y > -0.02) ? '#7a5632' : '#e6b63c'),
    wing: '#6b4a2a', tip: '#f0e4c0', beak: [0.055, 0.03, '#b98a4a'], upright: 0.02, round: 0.98, skull: 0.98, tail: [0.13, 0.05, true],
  },
  /** La plus petite : grosse tête, calotte bleue et joues blanches. */
  mesange: {
    body: (_x, y, z) => (y > 0.155 && z < 0.07 ? '#5f8fae' : '#f2ecd6'),
    head: (_x, y, z) => (y > 0.026 ? '#356f9c' : z < -0.035 ? '#5f8fae' : '#f2ecd6'),
    wing: '#4f7fa3', tip: '#34586f', beak: [0.034, 0.016, '#2f2a26'], upright: 0, round: 0.96, skull: 1.12, tail: [0.1, 0.034, false], crest: ['#356f9c', 0.05, 0.4],
  },
  /** Droit comme un clou, long bec, une étincelle rouge sur la nuque. */
  pic: {
    body: (_x, y, z) => (z > 0.0 + (0.16 - y) * 0.5 - 0.04 && y < 0.215 ? '#efe7d6' : '#2e2f35'),
    head: (_x, y, z) => (z < -0.005 && y > -0.012 ? '#cf3e2c' : y < 0.02 && z > -0.03 ? '#efe7d6' : '#2e2f35'),
    wing: '#2a2b30', tip: '#efe7d6', beak: [0.115, 0.022, '#5a5148'], upright: 0.55, round: 0.9, skull: 0.96, tail: [0.15, 0.04, true], crest: ['#cf3e2c', 0.055, 0.95],
  },
} satisfies Record<string, Look>;
export type BirdKind = keyof typeof LOOKS;

export interface BirdPose {
  /** 0 posé, 1 en plein vol. */
  fly: number;
  /** Avancée du bond, de 0 à 1 ; 0 quand il est posé. */
  hop?: number;
  /** Force du coup d'ailes, de 0 (plané) à 1. */
  power?: number;
  /** En vol, 1 quand il freine pour se poser. */
  brake?: number;
}
const PECK = 1.15, SING = 1.7, RUFFLE = 0.85;
const UPRIGHT = 0.2;

/** Un oiseau rond : une grosse tête posée sur un œuf, des ailes qui se plient. */
export class BirdBody {
  readonly group = new THREE.Group();
  private trunk = new THREE.Group();
  private head = new THREE.Group();
  private eyes = new THREE.Group();
  private jaw: THREE.Mesh;
  private tail = new THREE.Group();
  private legs: THREE.Mesh;
  private folded: THREE.Group[] = [];
  private open: THREE.Group[] = [];
  private time = Math.random() * 9;
  private beat = Math.random() * 6;
  private look: Look;
  // Un oiseau ne tourne pas la tête, il la place : d'un coup, puis plus rien.
  private aim = new THREE.Vector3();
  private at = new THREE.Vector3();
  private saccade = 0.5;
  private flick = 0;
  private blink = 0;
  private peckAt = 9;
  private singAt = 9;
  private ruffleAt = 9;
  private air = 0;
  private squash = 0;
  private wasHopping = false;

  constructor(readonly kind: BirdKind, material: THREE.Material) {
    const look: Look = (this.look = LOOKS[kind]);
    const solid = (b: MeshBuilder, shadow = true) => {
      const m = new THREE.Mesh(b.build(), material);
      m.castShadow = shadow;
      m.receiveShadow = true;
      return m;
    };
    const w = look.round, egg: Ring[] = [[-0.142, 0.135, 0.018, 0.016], [-0.105, 0.13, 0.055 * w, 0.05 * w], [-0.045, 0.128, 0.093 * w, 0.086 * w], [0.025, 0.135, 0.107 * w, 0.1 * w], [0.08, 0.152, 0.088 * w, 0.09 * w], [0.115, 0.17, 0.045, 0.052]];
    const body = new MeshBuilder();
    skin(body, egg, look.body, 12, true);

    const s = look.skull, skull = new MeshBuilder();
    skin(skull, [[-0.092 * s, 0, 0.028 * s, 0.028 * s], [-0.068 * s, 0.001, 0.066 * s, 0.063 * s], [-0.02 * s, 0.002, 0.092 * s, 0.087 * s], [0.032 * s, 0, 0.086 * s, 0.081 * s], [0.07 * s, -0.005, 0.055 * s, 0.051 * s], [0.088 * s, -0.007, 0.022 * s, 0.021 * s]], look.head, 12, true);
    const [long, wide, horn] = look.beak;
    skull.cylinder(0, wide, long, 5, horn, { at: [0, -0.004, 0.08 * s + long / 2], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.85] });
    if (look.crest) {
      const [color, tall, back] = look.crest;
      skull.cylinder(0, 0.034 * s, tall * 1.6, 5, color, { at: [0, 0.08 * s, -0.03 * s - back * 0.03], rot: [-0.5 - back * 0.6, 0, 0], scale: [0.62, 1, 1.15] });
    }
    this.head.add(solid(skull));
    this.jaw = solid(new MeshBuilder().cylinder(0, wide * 0.85, long * 0.85, 4, horn, { at: [0, 0, long * 0.42], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.5] }), false);
    this.jaw.position.set(0, -0.012, 0.076 * s);
    this.head.add(this.jaw);
    const dark = new MeshBuilder(), spark = new MeshBuilder();
    for (const side of [-1, 1]) {
      bead(dark, spark, side, 0.0178, 0.95, [0.0685 * s, 0.013 * s, 0.047 * s]);
    }
    this.eyes.add(solid(dark, false), solid(spark, false));
    this.head.add(this.eyes);
    this.head.rotation.order = 'YXZ';

    const [length, breadth, fork] = look.tail, fan = new MeshBuilder();
    for (const side of fork ? [-1, 1] : [-1, 0, 1]) fan.box(breadth * (fork ? 0.8 : 0.72), 0.012, length, side ? look.wing : look.tip, { at: [side * breadth * (fork ? 0.5 : 0.42), side ? 0 : 0.006, -length / 2 + (side ? 0 : -0.012)], rot: [0, -side * (fork ? 0.26 : 0.16), side * 0.12] });
    this.tail.add(solid(fan));
    this.tail.position.set(0, 0.14, -0.115);

    for (const side of [-1, 1]) {
      const rest = new THREE.Group(), spread = new THREE.Group(), r = new MeshBuilder(), o = new MeshBuilder();
      // Pliée : une goutte couchée sur le flanc, la pointe vers la queue.
      skin(r, [[-0.115, -0.022, 0.006, 0.01], [-0.075, -0.012, 0.014, 0.028], [-0.02, 0, 0.022, 0.05], [0.035, 0.002, 0.02, 0.046], [0.065, 0, 0.008, 0.02]], (_x, _y, z) => (z < -0.052 ? look.tip : look.wing), 8);
      rest.add(solid(r, false));
      rest.position.set(side * 0.096 * w, 0.158, -0.012);
      rest.rotation.set(-0.12, side * -0.16, side * 0.2);
      // Ouverte : le bord d'attaque arrondi, les plumes en dents derrière.
      const blade = (points: [number, number][], color: string) => {
        const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x * side, z)));
        o.add(new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false }).rotateX(Math.PI / 2), color);
      };
      blade([[0, 0.045], [0.1, 0.066], [0.19, 0.05], [0.18, -0.085], [0.14, -0.07], [0.12, -0.105], [0.075, -0.085], [0.055, -0.11], [0, -0.075]], look.wing);
      blade([[0.19, 0.05], [0.26, 0.018], [0.315, -0.04], [0.27, -0.045], [0.275, -0.085], [0.225, -0.068], [0.22, -0.1], [0.18, -0.085]], look.tip);
      spread.add(solid(o));
      spread.position.set(side * 0.07, 0.175, 0.012);
      spread.visible = false;
      this.folded.push(rest);
      this.open.push(spread);
    }

    const feet = new MeshBuilder(), shin = kind === 'pic' ? '#6a625a' : '#5a4632';
    for (const side of [-1, 1]) {
      feet.cylinder(0.0085, 0.0075, 0.075, 4, shin, { at: [side * 0.038, 0.037, 0.008], rot: [0.12, 0, 0] });
      for (const a of [-0.45, 0, 0.45, Math.PI]) feet.box(0.0095, 0.008, 0.034, shin, { at: [side * 0.038 + Math.sin(a) * 0.016, 0.004, 0.014 + Math.cos(a) * 0.016], rot: [0, a, 0] });
    }
    this.legs = solid(feet, false);
    this.trunk.add(solid(body), this.head, this.tail, ...this.folded, ...this.open);
    this.group.add(this.trunk, this.legs);
    this.pose(0, { fly: 0 });
  }

  peck() {
    this.peckAt = 0;
  }

  sing() {
    this.singAt = 0;
  }

  /** Il gonfle ses plumes et se secoue. */
  ruffle() {
    this.ruffleAt = 0;
  }

  get busy() {
    return this.peckAt < PECK || this.singAt < SING || this.ruffleAt < RUFFLE;
  }

  pose(dt: number, { fly, hop = 0, power = 1, brake = 0 }: BirdPose) {
    this.time += dt;
    this.peckAt += dt;
    this.singAt += dt;
    this.ruffleAt += dt;
    const { time, look, trunk, head, tail, legs } = this, air = (this.air = damp(this.air, fly, 14, dt)), still = 1 - air;

    // --- Coup de bec : il se penche, frappe deux fois, se redresse. Le pivolt, lui, tape à toute vitesse.
    const p = this.peckAt / PECK, bow = p < 1 ? smoothstep(0, 0.16, p) * (1 - smoothstep(0.8, 1, p)) : 0;
    const strike = p < 1 && p > 0.16 && p < 0.8 ? (this.kind === 'pic' ? Math.max(0, Math.sin((p - 0.16) * 62)) : Math.max(0, Math.sin(((p - 0.16) / 0.64) * Math.PI * 4)) ** 0.7) : 0;
    // --- Chant : la gorge gonfle, le bec s'ouvre par petites notes.
    const c = this.singAt / SING, song = c < 1 ? smoothstep(0, 0.12, c) * (1 - smoothstep(0.88, 1, c)) : 0, note = song * Math.max(0, Math.sin(c * 47) * 0.6 + Math.sin(c * 21) * 0.5);
    const r = this.ruffleAt / RUFFLE, puff = r < 1 ? Math.sin(Math.min(1, r * 1.15) * Math.PI) : 0, shiver = puff * Math.sin(r * 60);

    // --- Bond : il s'écrase, part, et s'écrase encore en touchant le sol.
    const hopping = hop > 0;
    if (this.wasHopping && !hopping) this.squash = 1;
    this.wasHopping = hopping;
    this.squash = Math.max(0, this.squash - dt * 6);
    const crouch = still * (hopping ? smoothstep(0.75, 1, hop) * 0.6 - Math.sin(hop * Math.PI) * 0.5 : Math.sin(this.squash * Math.PI) * 0.8);

    const breath = Math.sin(time * 5.2) * 0.012 * still;
    const fat = 1 + breath + puff * 0.17 + song * 0.05;
    trunk.scale.set(fat + crouch * 0.05, fat - crouch * 0.1, fat);
    const lean = lerp(-UPRIGHT - look.upright * 0.75, 0.02 - brake * 0.75, air) + bow * (0.72 + look.upright * 0.75) + strike * 0.2 - song * 0.12 + (hopping ? (hop - 0.5) * 0.3 * still : 0);
    trunk.rotation.set(lean, 0, shiver * 0.16);
    // Le corps pivote sur les hanches, pas sur le ventre.
    const hip = 0.085;
    trunk.position.set(0, (hip - hip * Math.cos(lean)) - crouch * 0.018 + look.upright * 0.03 * still - bow * 0.012, hip * -Math.sin(lean));

    // --- Tête.
    if ((this.saccade -= dt) <= 0) {
      this.saccade = 0.35 + Math.random() * 1.5;
      this.aim.set((Math.random() - 0.5) * 1.9, (Math.random() - 0.4) * 0.35, Math.random() < 0.35 ? (Math.random() - 0.5) * 0.9 : 0);
      if (Math.random() < 0.3) this.flick = 1;
    }
    const calm = still * (1 - bow) * (1 - song) * (1 - puff);
    const k = dt ? 1 - Math.exp(-26 * dt) : 1;
    this.at.lerp(Z3.set(this.aim.x * calm, this.aim.y * calm, this.aim.z * calm), k);
    head.position.set(0, 0.235 + 0.008 * song - bow * 0.02 - air * 0.03, 0.072 + bow * 0.03 + strike * 0.018 + air * 0.03);
    head.rotation.set(-lean * lerp(0.92, 0.75, bow) * (1 - bow * 1.15) + this.at.y + strike * 0.35 + bow * 0.5 - song * 0.42 - note * 0.08, this.at.x, this.at.z + shiver * 0.3);
    this.jaw.visible = note > 0.05;
    this.jaw.rotation.x = 0.15 + note * 0.5;
    if (Math.random() < dt * 0.3) this.blink = 1;
    this.blink = Math.max(0, this.blink - dt * 9);
    const shut = Math.max(Math.sin(this.blink * Math.PI), puff * 0.95);
    this.eyes.scale.y = 1 - shut * 0.82;
    this.eyes.position.y = 0.014 * look.skull * shut * 0.82;
    this.eyes.children[1].visible = shut < 0.5;

    // --- Queue : un petit coup de temps en temps, un balancier quand il se penche.
    this.flick = Math.max(0, this.flick - dt * 4.5);
    tail.rotation.set(-0.1 * still + Math.sin(this.flick * Math.PI * 2) * 0.35 * still - bow * 0.35 + strike * 0.1 + brake * air * 0.9, shiver * 0.2, 0);
    tail.scale.x = 1 + air * 0.35 + brake * air * 0.9;

    // --- Ailes : pliées ou ouvertes, jamais les deux.
    this.beat += dt * lerp(30, 38, power) * (0.25 + power * 0.75);
    const wide = smoothstep(0.12, 0.6, air), flap = Math.sin(this.beat), angle = lerp(0.12, flap * 1.05 + 0.18, power);
    this.open.forEach((wing, i) => {
      const side = i ? 1 : -1;
      wing.visible = air > 0.12;
      wing.scale.set(lerp(0.3, 1, wide), 1, lerp(0.6, 1, wide));
      // À la remontée, l'aile se ramasse un peu : c'est ce qui donne le rythme.
      const gather = power * Math.max(0, Math.cos(this.beat)) * 0.42;
      wing.rotation.set(-0.12 - Math.cos(this.beat) * 0.28 * power - brake * 0.25, side * (gather + (1 - wide) * 0.9), side * angle);
      const rest = this.folded[i];
      rest.visible = !wing.visible;
      rest.rotation.z = side * (0.2 + puff * 0.35 + Math.abs(shiver) * 0.3 + (hopping ? Math.sin(hop * Math.PI) * 0.55 : 0) + Math.max(0, Math.sin(this.flick * Math.PI * 3)) * 0.12);
    });

    // --- Pattes : sous le ventre en vol, tendues vers l'avant pour se poser.
    const tuck = Math.max(air * (1 - brake), hopping ? Math.sin(hop * Math.PI) * 0.35 * still : 0);
    legs.scale.y = clamp(1 - tuck * 0.65 - crouch * 0.25, 0.3, 1.15);
    legs.rotation.x = air * (1 - brake) * 1.25 - brake * air * 0.7;
    legs.position.set(0, tuck * 0.075, -tuck * 0.05);
  }
}
const Z3 = new THREE.Vector3();
