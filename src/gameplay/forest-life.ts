import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { clamp, damp, dampAngle } from '@shared/math';
import { FoxBody, type Mood } from '../actors/fox';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import type { Snag } from '../world/scenery';
import type { Animal } from './bestiary';
import type { Creature, Threat } from './fauna';

const matter = () => styledMaterial({ grain: 0.13 });
const solid = (b: MeshBuilder, m: THREE.Material) => {
  const mesh = new THREE.Mesh(b.build(), m);
  mesh.castShadow = true;
  return mesh;
};

// --- Modèles -----------------------------------------------------------------

/** Queue en ressort, un écrou au bout. */
export function createSquirrel() {
  const group = new THREE.Group(), m = matter(), fur = '#a3552c', b = new MeshBuilder();
  b.ball(0.12, fur, { at: [0, 0.14, -0.02], scale: [0.85, 1.1, 1.05] }).ball(0.085, '#e8d5b0', { at: [0, 0.15, 0.06], scale: [0.75, 1.05, 0.7] }).ball(0.08, fur, { at: [0, 0.31, 0.09], scale: [0.9, 0.9, 1.1] });
  b.ball(0.016, '#1c1512', { at: [0, 0.3, 0.182] }, 0);
  for (const s of [-1, 1]) {
    b.cylinder(0, 0.026, 0.085, 4, fur, { at: [s * 0.05, 0.4, 0.06], rot: [0, 0, -s * 0.15] }).ball(0.014, '#17120f', { at: [s * 0.056, 0.33, 0.145] }, 0);
    b.tube([[s * 0.07, 0.2, 0.06], [s * 0.075, 0.17, 0.13], [s * 0.03, 0.19, 0.16]], 0.018, fur, 4, 4).box(0.045, 0.03, 0.12, fur, { at: [s * 0.07, 0.02, 0.03] });
  }
  const tail = new THREE.Group(), t = new MeshBuilder(), coil: [number, number, number][] = [];
  for (let i = 0; i <= 44; i++) {
    const k = i / 44, r = 0.035 + Math.sin(k * Math.PI) * 0.055, a = k * 34;
    coil.push([Math.cos(a) * r, k * 0.42, -0.02 - Math.sin(k * 2.6) * 0.13 + Math.sin(a) * r]);
  }
  t.tube(coil, 0.02, '#c06a34', 88, 4).add(new THREE.TorusGeometry(0.038, 0.018, 4, 6), '#c9a24a', { at: [0, 0.45, -0.1], rot: [0.5, 0, 0] });
  tail.add(solid(t, m));
  tail.position.set(0, 0.08, -0.12);
  group.add(solid(b, m), tail);
  return { group, tail };
}

/** Deux gros yeux ronds comme des phares, une tête montée sur un axe. */
export function createOwl() {
  const group = new THREE.Group(), m = matter(), b = new MeshBuilder(), down = '#7d6a52', pale = '#cbb892';
  b.ball(0.19, down, { at: [0, 0.23, 0], scale: [0.95, 1.25, 0.9] }).ball(0.15, pale, { at: [0, 0.22, 0.065], scale: [0.85, 1.15, 0.75] });
  for (let i = 0; i < 9; i++) b.box(0.045, 0.02, 0.012, '#8a7350', { at: [((i % 3) - 1) * 0.07, 0.14 + Math.floor(i / 3) * 0.075, 0.175 - Math.abs((i % 3) - 1) * 0.02], rot: [0, ((i % 3) - 1) * 0.5, 0] });
  for (const s of [-1, 1]) b.box(0.06, 0.3, 0.2, '#64533f', { at: [s * 0.175, 0.23, -0.02], rot: [0.12, 0, s * 0.12] }).box(0.06, 0.03, 0.09, '#b0843a', { at: [s * 0.07, 0.01, 0.07] });
  b.box(0.16, 0.03, 0.16, '#64533f', { at: [0, 0.06, -0.16], rot: [-0.6, 0, 0] });
  const head = new THREE.Group(), h = new MeshBuilder();
  h.cylinder(0.1, 0.12, 0.04, 8, '#8d9aa0', { at: [0, -0.01, 0] }).ball(0.165, down, { at: [0, 0.12, 0], scale: [1.08, 0.88, 0.95] });
  for (const s of [-1, 1]) {
    h.cylinder(0.082, 0.082, 0.05, 10, pale, { at: [s * 0.08, 0.13, 0.125], rot: [Math.PI / 2, 0, 0] }).add(new THREE.TorusGeometry(0.066, 0.013, 4, 10), '#b0843a', { at: [s * 0.08, 0.13, 0.152] });
    h.cylinder(0, 0.035, 0.11, 4, '#64533f', { at: [s * 0.12, 0.27, 0], rot: [0, 0, -s * 0.35] });
  }
  h.cylinder(0, 0.024, 0.07, 4, '#3b3226', { at: [0, 0.09, 0.17], rot: [Math.PI * 0.8, 0, 0] });
  const eyes = new THREE.MeshBasicMaterial({ color: '#ffcf5a', fog: false });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.052, 10), eyes);
    eye.position.set(s * 0.08, 0.13, 0.153);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.02, 8), new THREE.MeshBasicMaterial({ color: '#15110c' }));
    iris.position.set(s * 0.08, 0.13, 0.156);
    head.add(eye, iris);
  }
  head.add(solid(h, m));
  head.position.y = 0.45;
  group.add(solid(b, m), head);
  const wings = [-1, 1].map((s) => {
    const wing = new THREE.Group();
    wing.add(solid(new MeshBuilder().box(0.5, 0.025, 0.24, '#64533f', { at: [s * 0.27, 0, -0.02] }).box(0.24, 0.02, 0.18, down, { at: [s * 0.6, 0, -0.04] }), m));
    wing.position.set(s * 0.14, 0.34, 0);
    wing.visible = false;
    group.add(wing);
    return wing;
  });
  return { group, head, wings, eyes };
}

/** Un corps long sur quatre pattes. */
function walker(parts: { body: MeshBuilder; neck: MeshBuilder; neckAt: [number, number, number]; leg: (b: MeshBuilder) => void; feet: [number, number, number][]; tail?: { mesh: MeshBuilder; at: [number, number, number] } }) {
  const group = new THREE.Group(), m = matter(), neck = new THREE.Group(), tail = new THREE.Group();
  neck.add(solid(parts.neck, m));
  neck.position.set(...parts.neckAt);
  const legs = parts.feet.map((at) => {
    const leg = new THREE.Group(), b = new MeshBuilder();
    parts.leg(b);
    leg.add(solid(b, m));
    leg.position.set(...at);
    return leg;
  });
  if (parts.tail) {
    tail.add(solid(parts.tail.mesh, m));
    tail.position.set(...parts.tail.at);
  }
  group.add(solid(parts.body, m), neck, tail, ...legs);
  return { group, neck, tail, legs };
}

/** Couleur de rouille, chaussettes de suie. */
export const createFox = () => new FoxBody(matter());

/** Très haut, gris de mousse, avec des bois en tube de cuivre où pendent des écrous. */
export function createStag() {
  const coat = '#6f5a44', pale = '#b8a384', copper = '#b0703c', moss = '#6d7f3a';
  const body = new MeshBuilder().ball(0.32, coat, { at: [0, 1.12, 0], scale: [0.82, 0.92, 1.85] }).ball(0.24, pale, { at: [0, 1.0, 0.05], scale: [0.75, 0.7, 1.9] });
  for (let i = 0; i < 9; i++) body.ball(0.085, moss, { at: [Math.sin(i * 2.4) * 0.14, 1.39 - Math.abs(i - 4) * 0.012, -0.42 + i * 0.1], scale: [1.4, 0.4, 1.3] }, 0);
  body.ball(0.1, pale, { at: [0, 1.18, -0.58], scale: [0.8, 1, 0.6] });
  const neck = new MeshBuilder().tube([[0, -0.1, -0.12], [0, 0.22, 0.1], [0, 0.56, 0.2]], 0.135, coat, 5, 7).tube([[0, -0.16, 0], [0, 0.12, 0.2], [0, 0.4, 0.28]], 0.09, pale, 4, 6);
  neck.ball(0.135, coat, { at: [0, 0.66, 0.24], scale: [0.88, 0.95, 1.15] }).cylinder(0.06, 0.1, 0.27, 7, coat, { at: [0, 0.61, 0.43], rot: [Math.PI / 2 + 0.2, 0, 0] }).ball(0.052, '#1d1714', { at: [0, 0.585, 0.56] }, 0);
  for (const s of [-1, 1]) {
    neck.ball(0.022, '#15110d', { at: [s * 0.098, 0.69, 0.33] }, 0).ball(0.06, coat, { at: [s * 0.18, 0.75, 0.18], scale: [1.7, 0.55, 0.8] });
    neck.tube([[s * 0.06, 0.76, 0.2], [s * 0.26, 1.05, 0.06], [s * 0.42, 1.42, 0.12], [s * 0.36, 1.78, 0.28]], 0.032, copper, 10, 5);
    for (const [y, x, z, to] of [[0.98, 0.21, 0.09, 0.3], [1.24, 0.36, 0.08, 0.32], [1.5, 0.42, 0.15, 0.28]]) neck.tube([[s * x, y, z], [s * (x + 0.05), y + to * 0.45, z + 0.17], [s * (x + 0.02), y + to, z + 0.24]], 0.024, copper, 6, 4);
    neck.add(new THREE.TorusGeometry(0.045, 0.018, 4, 6), '#c9a24a', { at: [s * 0.43, 1.3, 0.1], rot: [0.3, 0.8, 0] });
  }
  const w = 0.16, leg = (b: MeshBuilder) => void b.cylinder(0.068, 0.04, 0.5, 6, coat, { at: [0, -0.22, 0] }).cylinder(0.034, 0.03, 0.46, 5, '#4d3f32', { at: [0, -0.68, 0] }).cylinder(0.045, 0.055, 0.08, 5, '#26201b', { at: [0, -0.93, 0] });
  return walker({ body, neck, neckAt: [0, 1.22, 0.46], tail: { mesh: new MeshBuilder().ball(0.055, pale, { at: [0, -0.05, -0.02], scale: [0.8, 1.6, 0.7] }), at: [0, 1.25, -0.6] }, leg, feet: [[-w, 0.97, 0.4], [w, 0.97, 0.4], [-w, 0.97, -0.4], [w, 0.97, -0.4]] });
}

// --- Vie ----------------------------------------------------------------------

export interface Wood { trees: readonly { x: number; z: number }[]; snags: readonly Snag[]; /** 0 hors de la forêt, 1 au cœur. */ share: number; /** Part de vert du biome. */ care: number; /** Roulemelle en main. */ lure: boolean; mushrooms: readonly { x: number; z: number }[] }
type Ground = (x: number, z: number) => number;

/** Base commune : apparaître, s'effacer, marcher vers un but. */
abstract class Beast implements Creature {
  abstract readonly kind: Animal;
  abstract readonly key: string;
  readonly position: THREE.Vector3;
  protected goal = new THREE.Vector3();
  protected rest = 4;
  protected stride = 0;
  shown = 0;

  constructor(readonly group: THREE.Group, protected ground: Ground, protected scale: number) {
    this.position = group.position;
    group.visible = false;
  }

  get present() {
    return this.group.visible && this.shown > 0.6;
  }

  hold(seconds: number) {
    this.rest = Math.max(this.rest, seconds);
    this.goal.copy(this.position);
  }

  protected appear(x: number, z: number) {
    this.position.set(x, this.ground(x, z), z);
    this.goal.copy(this.position);
    this.group.visible = true;
  }

  /** `on` : il est là ; sinon il s'efface doucement. */
  protected fade(dt: number, on: boolean, pace = 1.6) {
    this.shown = damp(this.shown, on ? 1 : 0, pace, dt);
    this.group.scale.setScalar(this.scale * this.shown);
    if (!on && this.shown < 0.04) this.group.visible = false;
  }

  /** Avance vers son but ; renvoie la distance qui reste. */
  protected walk(dt: number, speed: number): number {
    const dx = this.goal.x - this.position.x, dz = this.goal.z - this.position.z, gap = Math.hypot(dx, dz);
    if (gap > 0.12) {
      const step = Math.min(gap, speed * dt);
      this.position.x += (dx / gap) * step;
      this.position.z += (dz / gap) * step;
      this.group.rotation.y = dampAngle(this.group.rotation.y, Math.atan2(dx, dz), 5, dt);
      this.stride += dt * speed;
    }
    this.position.y = this.ground(this.position.x, this.position.z);
    return gap;
  }

  protected face(at: THREE.Vector3, dt: number, pace = 3) {
    this.group.rotation.y = dampAngle(this.group.rotation.y, Math.atan2(at.x - this.position.x, at.z - this.position.z), pace, dt);
  }
}

const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const any = <T>(list: readonly T[]): T | undefined => list[Math.floor(Math.random() * list.length)];
const dry = (ground: Ground, x: number, z: number) => ground(x, z) > -0.7 && Math.hypot(x, z) < 97;

/** Il court d'un tronc à l'autre, enterre ce qu'il a trouvé, et grimpe si on lui court après. */
class Squirrel extends Beast {
  readonly kind = 'ecureuil';
  private climb = 0;
  private home: { x: number; z: number } | null = null;
  onBury: (at: THREE.Vector3) => void = () => {};

  constructor(ground: Ground, private view: ReturnType<typeof createSquirrel>, readonly key: string) {
    super(view.group, ground, 1.35);
  }

  update(dt: number, time: number, wood: Wood, threat: Threat) {
    const out = wood.share > 0.4 && atmosphere.uNight.value < 0.6 && atmosphere.uRain.value < 0.7, { group, position } = this;
    if (!group.visible) {
      if ((this.rest -= dt) > 0 || !out) return;
      const tree = any(wood.trees.filter((t) => flat(t, threat.at) > 7 && flat(t, threat.at) < 17));
      this.rest = 3;
      if (!tree) return;
      this.home = tree;
      this.climb = 0;
      this.appear(tree.x + 0.7, tree.z);
    }
    const range = flat(position, threat.at), scared = !threat.calm && range < (threat.speed > 3.6 ? 6.5 : threat.speed > 1 ? 2.6 : 0);
    if (scared && this.climb === 0 && this.home) {
      this.climb = 0.01;
      this.goal.set(this.home.x, 0, this.home.z);
    }
    this.fade(dt, out && range < 26 && this.climb < 3.2);
    if (!group.visible) {
      this.rest = 7 + Math.random() * 8;
      return;
    }
    if (this.climb > 0) {
      // Au pied du tronc, puis droit vers le haut.
      if (flat(this.goal, position) > 0.5) this.walk(dt, 5.2);
      else {
        this.climb += dt * 2.6;
        position.y = this.ground(position.x, position.z) + this.climb;
        group.rotation.x = -1.35;
      }
      return;
    }
    group.rotation.x = 0;
    const gap = this.walk(dt, 2.3);
    this.view.tail.rotation.x = Math.sin(time * 2.4) * 0.1 - (gap > 0.15 ? 0.7 : 0);
    if (gap > 0.15) position.y += Math.abs(Math.sin(this.stride * 5)) * 0.09;
    else {
      // Il gratte la terre, puis se redresse pour écouter.
      group.rotation.x = this.rest > 2.2 ? Math.max(0, Math.sin(time * 9)) * 0.35 : 0;
      if ((this.rest -= dt) <= 0) {
        this.rest = 3.5 + Math.random() * 4;
        if (Math.random() < 0.3) this.onBury(position);
        const tree = any(wood.trees.filter((t) => flat(t, position) < 9 && flat(t, position) > 1.5));
        if (tree) {
          this.home = tree;
          const a = Math.random() * 6.283;
          this.goal.set(tree.x + Math.cos(a) * 0.8, 0, tree.z + Math.sin(a) * 0.8);
        }
      }
    }
  }
}

/** La nuit, sur un tronc cassé. Sa tête tourne cran par cran, et s'arrête sur toi. */
class Owl extends Beast {
  readonly kind = 'hibou';
  readonly key = 'hibou-0';
  private perch: Snag | null = null;
  private flight = 1;
  private from = new THREE.Vector3();
  private notch = 0;
  private wait = 0;
  onHoot: () => void = () => {};

  constructor(ground: Ground, private view = createOwl()) {
    super(view.group, ground, 1.45);
  }

  update(dt: number, time: number, wood: Wood, threat: Threat) {
    const out = wood.share > 0.4 && atmosphere.uNight.value > 0.45, { group, position } = this, { head, wings, eyes } = this.view;
    const near = wood.snags.filter((s) => flat(s, threat.at) < 21 && s !== this.perch);
    if (!group.visible) {
      if ((this.rest -= dt) > 0 || !out) return;
      const snag = any(near.filter((s) => flat(s, threat.at) > 6));
      this.rest = 3;
      if (!snag) return;
      this.perch = snag;
      this.flight = 1;
      this.appear(snag.x, snag.z);
      position.y = snag.y;
    }
    const range = flat(position, threat.at);
    this.fade(dt, out && range < 30);
    if (!group.visible) {
      this.rest = 6;
      return;
    }
    eyes.color.setRGB(2.2, 1.5, 0.45);
    if (this.flight < 1 && this.perch) {
      this.flight = Math.min(1, this.flight + dt / 2.6);
      const t = this.flight, s = t * t * (3 - 2 * t);
      position.set(this.from.x + (this.perch.x - this.from.x) * s, this.from.y + (this.perch.y - this.from.y) * s + Math.sin(t * Math.PI) * 1.6, this.from.z + (this.perch.z - this.from.z) * s);
      this.face(new THREE.Vector3(this.perch.x, 0, this.perch.z), dt, 5);
      wings.forEach((w, k) => {
        w.visible = true;
        w.rotation.z = Math.sin(time * 8.5) * 0.75 * (k ? 1 : -1);
      });
      head.rotation.y = damp(head.rotation.y, 0, 6, dt);
      return;
    }
    for (const w of wings) w.visible = false;
    // Trop près, trop vite : il change de tronc sans un bruit.
    if (!threat.calm && range < (threat.speed > 3.6 ? 5 : threat.speed > 1 ? 1.6 : 0)) {
      const next = any(near.filter((s) => flat(s, threat.at) > 8));
      if (next) {
        this.from.copy(position);
        this.perch = next;
        this.flight = 0;
        return;
      }
    }
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.5 + Math.random() * 1.6;
      // Un cran de 45 degrés à la fois, jamais entre deux.
      const want = Math.atan2(threat.at.x - position.x, threat.at.z - position.z) - group.rotation.y;
      const turn = Math.atan2(Math.sin(want), Math.cos(want)), aim = range < 13 ? Math.round(turn / (Math.PI / 4)) : Math.floor(Math.random() * 7) - 3;
      this.notch += Math.sign(aim - this.notch);
      if (Math.random() < 0.09) this.onHoot();
    }
    head.rotation.y = damp(head.rotation.y, this.notch * (Math.PI / 4), 16, dt);
  }
}

/** Il suit de loin. Si on s'assoit, ou si on tient une roulemelle, il finit par venir. */
class Fox extends Beast {
  readonly kind = 'renard';
  readonly key = 'renard-0';
  private bold = 0;
  private pace = 0;
  private turn = 0;
  private mood: Mood = 'libre';
  /** Depuis combien de temps tout est calme autour de lui. */
  private quiet = 0;

  constructor(ground: Ground, private body = createFox()) {
    super(body.group, ground, 1.3);
  }

  /** Observé de près, il pose, sauf s'il dort déjà. */
  override hold(seconds: number) {
    super.hold(seconds);
    if (this.mood !== 'dort') this.mood = 'assis';
  }

  update(dt: number, _time: number, wood: Wood, threat: Threat) {
    const out = wood.share > 0.3 && atmosphere.uRain.value < 0.8, { group, position, body } = this;
    if (!group.visible) {
      if ((this.rest -= dt) > 0 || !out) return;
      this.rest = 2;
      const a = Math.random() * 6.283, x = threat.at.x + Math.cos(a) * 15, z = threat.at.z + Math.sin(a) * 15;
      if (!dry(this.ground, x, z)) return;
      this.mood = 'libre';
      this.quiet = this.pace = 0;
      this.appear(x, z);
    }
    const range = flat(position, threat.at), chased = !threat.calm && threat.speed > 3.6 && range < 6;
    this.fade(dt, out && range < 27);
    if (!group.visible) {
      this.rest = 8 + Math.random() * 10;
      return;
    }
    // La confiance vient lentement et repart d'un coup.
    const trust = threat.calm ? 1 : wood.lure ? 0.85 : 0;
    this.bold = chased ? 0 : damp(this.bold, trust, 0.14, dt);
    this.quiet = threat.calm ? this.quiet + dt : 0;
    if (chased) body.startle();
    const ring = 11 - this.bold * 8.6;
    const x = position.x - threat.at.x, z = position.z - threat.at.z, d = Math.hypot(x, z) || 1;
    // Endormi, il ne se réveille que si on se relève.
    const asleep = this.mood === 'dort' && threat.calm;
    if (!asleep && !body.leaping && ((this.rest -= dt) <= 0 || chased)) {
      this.rest = chased ? 0.3 : 2.4 + Math.random() * 3.6;
      const a = Math.atan2(z, x) + (Math.random() - 0.5) * (chased ? 0.3 : 0.9), r = chased ? 15 : ring;
      const gx = threat.at.x + Math.cos(a) * r, gz = threat.at.z + Math.sin(a) * r;
      const leaves = chased || Math.abs(d - ring) > 2 || (Math.random() < 0.3 && this.quiet < 20);
      if (leaves && dry(this.ground, gx, gz)) this.goal.set(gx, 0, gz);
      else this.settle();
    }
    const before = group.rotation.y, speed = chased ? 6 : d > ring + 5 ? 3.4 : 1.35;
    const moving = !body.leaping && flat(this.goal, position) > 0.15;
    this.pace = damp(this.pace, moving ? speed : 0, moving ? (chased ? 7 : 2.6) : 6, dt);
    if (moving) this.mood = 'libre';
    this.walk(dt, moving ? Math.max(0.3, this.pace) : 0);
    // Assis ou debout, il nous fait face ; le nez au sol, il nous oublie.
    if (!moving && !body.leaping && (this.mood === 'libre' || this.mood === 'assis')) this.face(threat.at, dt, 2.2);
    const veer = Math.atan2(Math.sin(group.rotation.y - before), Math.cos(group.rotation.y - before));
    this.turn = damp(this.turn, dt ? clamp(veer / dt, -3, 3) : 0, 6, dt);
    const way = Math.atan2(-x, -z) - group.rotation.y, yaw = Math.atan2(Math.sin(way), Math.cos(way));
    const look = range < 13 && Math.abs(yaw) < 1.7 ? { yaw, pitch: -0.5 / Math.max(2, range) } : undefined;
    const ahead = body.pose(dt, moving ? this.pace / this.scale : 0, this.turn, this.mood, look) * this.scale;
    if (ahead) {
      const nx = position.x + Math.sin(group.rotation.y) * ahead, nz = position.z + Math.cos(group.rotation.y) * ahead;
      if (dry(this.ground, nx, nz)) position.set(nx, this.ground(nx, nz), nz);
      this.goal.copy(position);
    }
  }

  /** Arrêté : s'asseoir, flairer, et parfois sauter sur ce qui bouge sous l'herbe. */
  private settle() {
    this.goal.copy(this.position);
    if (this.quiet > 35 && this.bold > 0.85) this.mood = 'dort';
    else if (this.mood === 'flaire' && Math.random() < 0.55) {
      this.mood = 'libre';
      this.rest = 3.6;
      this.body.pounce();
    } else this.mood = Math.random() < 0.62 ? 'assis' : Math.random() < 0.75 ? 'flaire' : 'libre';
  }
}

/** Quand la forêt a repris, il passe à l'aube, au soir ou dans le brouillard. Il ne reste pas longtemps. */
class Stag extends Beast {
  readonly kind = 'cerf';
  readonly key = 'cerf-0';
  private leaving = false;
  private stay = 0;

  constructor(ground: Ground, private view = createStag()) {
    super(view.group, ground, 1.25);
    this.rest = 20;
  }

  update(dt: number, time: number, wood: Wood, threat: Threat) {
    const { uNight, uMist } = atmosphere, night = uNight.value, { group, position } = this, { neck, legs } = this.view;
    const hour = (night > 0.04 && night < 0.96) || uMist.value > 0.88, out = wood.share > 0.4 && wood.care > 0.45 && hour && !this.leaving;
    if (!group.visible) {
      if ((this.rest -= dt) > 0 || !out) {
        if (this.rest <= 0) this.leaving = false;
        return;
      }
      this.rest = 3;
      const a = Math.random() * 6.283, x = threat.at.x + Math.cos(a) * 17, z = threat.at.z + Math.sin(a) * 17;
      if (!dry(this.ground, x, z) || wood.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.6)) return;
      this.stay = 70 + Math.random() * 40;
      this.appear(x, z);
    }
    const range = flat(position, threat.at);
    this.stay -= dt;
    if (!this.leaving && (this.stay < 0 || (!threat.calm && range < (threat.speed > 3.6 ? 12 : 7.5)))) {
      this.leaving = true;
      const x = position.x - threat.at.x, z = position.z - threat.at.z, d = Math.hypot(x, z) || 1;
      this.goal.set(position.x + (x / d) * 16, 0, position.z + (z / d) * 16);
    }
    this.fade(dt, !this.leaving && range < 34 && wood.share > 0.2, this.leaving ? 0.7 : 0.9);
    if (!group.visible) {
      this.rest = 90 + Math.random() * 90;
      return;
    }
    const gap = this.walk(dt, this.leaving ? 3.6 : 0.8), moving = gap > 0.15;
    legs.forEach((leg, i) => (leg.rotation.x = moving ? Math.sin(this.stride * 3 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.42 : damp(leg.rotation.x, 0, 5, dt)));
    // Tantôt il broute, tantôt il relève la tête et regarde.
    const graze = !moving && Math.sin(time * 0.33) > 0.15;
    neck.rotation.x = damp(neck.rotation.x, graze ? 1.75 : 0, 1.8, dt);
    if (!moving && !graze) this.face(threat.at, dt, 0.8);
    if (!this.leaving && (this.rest -= dt) <= 0) {
      this.rest = 9 + Math.random() * 9;
      const a = Math.random() * 6.283, x = position.x + Math.cos(a) * 3, z = position.z + Math.sin(a) * 3;
      if (dry(this.ground, x, z) && Math.hypot(x - threat.at.x, z - threat.at.z) > 11) this.goal.set(x, 0, z);
    }
  }

  override hold(seconds: number) {
    super.hold(seconds);
    this.stay = Math.max(this.stay, seconds + 6);
  }
}

/** Tout ce qui vit entre les troncs de l'est. */
export class ForestLife {
  readonly group = new THREE.Group();
  /** Il a enterré quelque chose, et l'oubliera peut-être. */
  onBury: (at: THREE.Vector3) => void = () => {};
  onHoot: () => void = () => {};
  private squirrels: Squirrel[];
  private beasts: (Squirrel | Owl | Fox | Stag)[];

  constructor(ground: Ground) {
    this.squirrels = [0, 1].map((i) => new Squirrel(ground, createSquirrel(), `ecureuil-${i}`));
    const owl = new Owl(ground);
    this.beasts = [...this.squirrels, owl, new Fox(ground), new Stag(ground)];
    for (const s of this.squirrels) s.onBury = (at) => this.onBury(at);
    owl.onHoot = () => this.onHoot();
    this.group.add(...this.beasts.map((b) => b.group));
  }

  get creatures(): Creature[] {
    return this.beasts.filter((b) => b.present);
  }

  hold(key: string, seconds: number) {
    this.beasts.find((b) => b.key === key)?.hold(seconds);
  }

  update(dt: number, time: number, wood: Wood, threat: Threat) {
    for (const beast of this.beasts) beast.update(dt, time, wood, threat);
  }
}
