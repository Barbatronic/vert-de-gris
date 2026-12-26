import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { damp, dampAngle } from '@shared/math';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import type { Species } from './species';

/** Animaux du bestiaire. Leur vrai nom ne viendra qu'avec un outil pour les voir de près. */
export const FAUNA = {
  papillon: {
    unknown: 'Un insecte ?',
    glimpse: "Quelque chose de léger, qui va de fleur en fleur. Je n'ai vu que du mouvement.",
    want: 'Il faudrait pouvoir le regarder de tout près, sans le toucher.',
    name: 'Voltillon',
    portrait: "Un voltillon. Le mot m'est revenu d'un coup. Quatre ailettes poudrées, une charnière minuscule au milieu, et pas la moindre pile.",
    role: "Il transporte une poudre jaune d'une fleur à l'autre. Une livraison, je crois. C'est lui qui ressème la prairie. Sans fleurs, il ne reste pas.",
  },
  oiseau: {
    unknown: 'Un oiseau ?',
    glimpse: 'Gris, avec une tache de rouille devant. Il picore au pied des plantes, puis il file.',
    want: "Il faudrait pouvoir l'observer de loin.",
    name: 'Gorge-rouille',
    portrait: 'Le dos gris comme une vieille tôle, la gorge couleur de rouille. La sienne ne gratte pas. Il penche la tête avant de picorer.',
    role: "Il ne mange pas toutes les graines : il en laisse tomber en vol. Des arbres arrivent comme ça.",
  },
} as const;

export type Animal = keyof typeof FAUNA;
export const ANIMALS = Object.keys(FAUNA) as Animal[];

export interface Flower { species: Species; at: THREE.Vector3 }

export interface Creature { kind: Animal; key: string; position: THREE.Vector3 }

/** Ce qui peut effrayer un animal. `calm` : le joueur est assis, immobile. */
export interface Threat { at: THREE.Vector3; speed: number; calm: boolean; /** Loupe en main : les insectes se laissent approcher. */ gentle: boolean }

/** Mangeoire garnie : les oiseaux s'y posent, plus nombreux et moins craintifs. */
export interface Perch { index: number; species: Species; at: THREE.Vector3 }

/** Gîte à insectes : ils s'y posent longtemps, presque sans bouger. `turn` : orientation du gîte. */
export interface Home { at: THREE.Vector3; turn: number }
/** Places sur le fagot, côté devant puis derrière : x, hauteur, sens. */
const HOLES: readonly [number, number, number][] = [[-0.1, 0.7, 1], [0.11, 0.56, 1], [0.03, 0.62, -1], [-0.13, 0.52, -1]];

const material = () => styledMaterial({ foliage: true, flutter: false, grain: 0.04 });

// --- Papillons -------------------------------------------------------------

const COLORS = ['#f3e6b8', '#e39a45', '#a9b8e6', '#f0d9e0', '#d8c04a', '#e8c9a0', '#c9d8a4', '#e3a7a0', '#b9c9e8'];

interface Insect extends Creature {
  group: THREE.Group;
  wings: THREE.Mesh[];
  velocity: THREE.Vector3;
  target: THREE.Vector3;
  on: Species | null;
  rest: number;
  errand: boolean;
  /** Gîte où il se repose, et sa place dessus. */
  home: number | null;
  hole: number;
  afraid: number;
  landed: boolean;
  seed: number;
}

export function createButterfly(color: string): { group: THREE.Group; wings: THREE.Mesh[] } {
  const group = new THREE.Group(), m = material();
  const body = new THREE.Mesh(tinted(new THREE.BoxGeometry(0.025, 0.025, 0.12), '#3a2f28'), m);
  const wings = [-1, 1].map((side) => {
    const shape = new THREE.BufferGeometry();
    const p = [0, 0, 0.05, 0.13 * side, 0, 0.09, 0.11 * side, 0, 0, 0, 0, 0.02, 0.11 * side, 0, 0, 0.08 * side, 0, -0.08, 0, 0, 0.05, 0.11 * side, 0, 0, 0, 0, 0.02];
    shape.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    shape.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    const wing = new THREE.Mesh(tinted(shape, color), m);
    group.add(wing);
    return wing;
  });
  group.add(body);
  return { group, wings };
}

/** Papillons : ils vont de fleur en fleur, ressèment les plantes, et n'aiment pas qu'on les approche. */
export class Butterflies {
  readonly group = new THREE.Group();
  onFlee: () => void = () => {};
  onVisit: (species: Species, at: THREE.Vector3) => void = () => {};
  private insects: Insect[] = [];
  private presence = 0;

  constructor() {
    COLORS.forEach((color, i) => {
      const { group, wings } = createButterfly(color);
      group.position.set(i * 2 - 4, 2, i);
      group.rotation.order = 'YXZ';
      this.group.add(group);
      this.insects.push({
        kind: 'papillon', key: `papillon-${i}`, position: group.position, group, wings, velocity: new THREE.Vector3(),
        target: group.position.clone(), on: null, rest: i * 0.7, errand: false, home: null, hole: 0, afraid: 0, landed: false, seed: i * 7.3,
      });
    });
  }

  /** Nombre de papillons dehors en ce moment. */
  get count() {
    return this.insects.filter((i) => i.group.visible).length;
  }

  get creatures(): Creature[] {
    return this.insects.filter((i) => i.group.visible && i.afraid <= 0);
  }

  /** Garde l'insecte posé le temps de l'observer. */
  hold(key: string, seconds: number) {
    const insect = this.insects.find((i) => i.key === key);
    if (!insect) return;
    insect.target.copy(insect.position);
    insect.rest = Math.max(insect.rest, seconds);
    insect.afraid = 0;
  }

  /** Envoie le plus proche porter du pollen à cet endroit. */
  visit(at: THREE.Vector3) {
    const free = this.insects.filter((i) => !i.errand && i.home === null);
    const chosen = (free.length ? free : this.insects).sort((a, b) => a.position.distanceTo(at) - b.position.distanceTo(at))[0];
    chosen.target.copy(at).y += 0.35;
    chosen.on = chosen.home = null;
    chosen.errand = true;
    chosen.rest = 0;
  }

  /** `room` : insectes que la prairie nourrit en ce moment. */
  update(dt: number, time: number, flowers: Flower[], threat: Threat, room: number, homes: Home[] = []) {
    // La nuit ils se font rares, sous la pluie ou le grand vent ils s'abritent.
    const out = flowers.length ? (1 - atmosphere.uNight.value * 0.55) * (1 - Math.min(1, atmosphere.uRain.value * 4)) : 0;
    this.presence = damp(this.presence, out * Math.min(this.insects.length, room), 1, dt);
    const alarm = threat.calm ? 0 : threat.gentle && threat.speed < 2 ? 0.35 : threat.speed > 4 ? 3.6 : threat.speed > 0.6 ? 2.5 : 1.5;

    this.insects.forEach((insect, i) => {
      const { group, velocity, target } = insect;
      const shown = Math.min(1, Math.max(0, this.presence - i));
      group.visible = shown > 0.02;
      group.scale.setScalar(1.25 * shown);
      if (!group.visible) return;

      insect.afraid -= dt;
      // Gîte repris ou déplacé : il cherche ailleurs.
      if (insect.home !== null && !(homes[insect.home] && insect.target.distanceTo(homes[insect.home].at) < 1.2)) insect.home = null;
      const settled = insect.home !== null && insect.landed;
      // Sur son gîte, il se sent chez lui : il faut courir droit dessus pour le déranger.
      const wary = !settled ? alarm : threat.calm || threat.gentle || threat.speed < 2.5 ? 0 : threat.speed > 4 ? 1.3 : 0.5;
      if (insect.afraid <= 0 && Math.hypot(group.position.x - threat.at.x, group.position.z - threat.at.z) < wary) {
        const away = group.position.clone().sub(threat.at).setY(0).normalize();
        target.copy(group.position).addScaledVector(away, 7).y = threat.at.y + 3.2;
        insect.afraid = 3.5;
        insect.on = insect.home = null;
        insect.landed = false;
        this.onFlee();
      }

      const gap = target.distanceTo(group.position);
      const landed = gap < 0.14;
      if (landed) {
        if (!insect.landed && insect.on) this.onVisit(insect.on, group.position);
        insect.rest -= dt;
        velocity.multiplyScalar(1 - Math.min(1, dt * 8));
        if (insect.rest <= 0 && flowers.length) this.choose(insect, flowers, threat, homes);
      } else {
        const speed = insect.afraid > 0 ? 4.4 : Math.min(2.6, 0.6 + gap * 0.9);
        const wander = Math.min(1, gap);
        const want = target.clone().sub(group.position).normalize().multiplyScalar(speed);
        want.x += Math.sin(time * 2.3 + insect.seed) * 1.1 * wander;
        want.y += (Math.sin(time * 3.7 + insect.seed * 2) * 0.9 + Math.min(1.2, gap * 0.12)) * wander;
        want.z += Math.cos(time * 1.9 + insect.seed) * 1.1 * wander;
        velocity.lerp(want, Math.min(1, dt * 4));
        if (insect.afraid > 0 && gap < 1.5 && flowers.length) this.choose(insect, flowers, threat, []);
      }
      insect.landed = landed;
      group.position.addScaledVector(velocity, dt);
      if (insect.home !== null && landed) {
        // Accroché au fagot, tête en haut, les ailes presque closes.
        const [, , side] = HOLES[insect.hole];
        group.rotation.y = dampAngle(group.rotation.y, homes[insect.home].turn + (side > 0 ? Math.PI : 0), 6, dt);
        group.rotation.x = damp(group.rotation.x, -1.35, 5, dt);
        const breath = 0.95 + Math.sin(time * 0.6 + insect.seed) * 0.12 + Math.pow(Math.max(0, Math.sin(time * 0.37 + insect.seed)), 30) * -0.5;
        insect.wings[0].rotation.z = -breath;
        insect.wings[1].rotation.z = breath;
        return;
      }
      group.rotation.x = damp(group.rotation.x, 0, 6, dt);
      if (velocity.lengthSq() > 0.05) group.rotation.y = dampAngle(group.rotation.y, Math.atan2(velocity.x, velocity.z), 6, dt);
      const flap = landed ? 0.75 + Math.sin(time * 2.2 + insect.seed) * 0.5 : Math.sin(time * (insect.afraid > 0 ? 34 : 24) + insect.seed) * 1.05 + 0.2;
      insect.wings[0].rotation.z = -flap;
      insect.wings[1].rotation.z = flap;
    });
  }

  private choose(insect: Insect, flowers: Flower[], threat: Threat, homes: Home[]) {
    insect.errand = false;
    // Un gîte avec de la place : il y va souvent, et il y reste.
    const left = insect.home !== null;
    insect.home = null;
    const open = left ? [] : homes.flatMap((_, home) => HOLES.map((__, hole) => ({ home, hole }))).filter(({ home, hole }) => !this.insects.some((i) => i.home === home && i.hole === hole));
    const deserted = homes.some((_, home) => !this.insects.some((i) => i.home === home));
    if (open.length && Math.random() < (deserted ? 0.75 : 0.3)) {
      const { home, hole } = open.find((o) => !this.insects.some((i) => i.home === o.home)) ?? open[0];
      const [x, y, side] = HOLES[hole], { at, turn } = homes[home], z = side * 0.2;
      insect.target.set(at.x + Math.cos(turn) * x + Math.sin(turn) * z, at.y + y, at.z - Math.sin(turn) * x + Math.cos(turn) * z);
      insect.on = null;
      insect.home = home;
      insect.hole = hole;
      insect.rest = 25 + Math.random() * 35;
      return;
    }
    insect.rest = 1.5 + Math.random() * 4;
    const range = (f: Flower) => Math.hypot(f.at.x - threat.at.x, f.at.z - threat.at.z);
    // Quand on se tient tranquille, ils finissent par venir tout près.
    const good = flowers.filter((f) => (threat.calm ? range(f) < 11 : range(f) > 3.5 && range(f) < 15));
    const list = good.length && Math.random() < 0.85 ? good : flowers;
    const flower = list[Math.floor(Math.random() * list.length)];
    insect.target.copy(flower.at);
    insect.on = flower.species;
  }
}

// --- Oiseaux ---------------------------------------------------------------

interface Bird extends Creature {
  group: THREE.Group;
  body: THREE.Object3D;
  wings: THREE.Object3D[];
  state: 'absent' | 'arrive' | 'sol' | 'fuite';
  timer: number;
  from: THREE.Vector3;
  spot: THREE.Vector3;
  species: Species | null;
  perch: number | null;
  hop: number;
  peck: number;
  seed: number;
}

export function createBird(): { group: THREE.Group; body: THREE.Group; wings: THREE.Object3D[] } {
  const group = new THREE.Group(), body = new THREE.Group(), m = material();
  const b = new MeshBuilder();
  b.ball(0.11, '#7d8288', { at: [0, 0.14, 0], scale: [0.85, 0.85, 1.25] });
  b.ball(0.085, '#a8552f', { at: [0, 0.125, 0.065], scale: [0.85, 0.9, 0.9] });
  b.ball(0.075, '#6c7177', { at: [0, 0.245, 0.1] });
  b.cylinder(0, 0.02, 0.065, 4, '#3b3226', { at: [0, 0.24, 0.195], rot: [Math.PI / 2, 0, 0] });
  for (const s of [-1, 1]) b.box(0.014, 0.018, 0.018, '#1b1815', { at: [s * 0.055, 0.262, 0.145] });
  b.box(0.075, 0.02, 0.17, '#565b62', { at: [0, 0.16, -0.19], rot: [0.25, 0, 0] });
  for (const s of [-1, 1]) b.cylinder(0.007, 0.007, 0.08, 3, '#3b3226', { at: [s * 0.035, 0.04, 0.01] });
  body.add(new THREE.Mesh(b.build(), m));
  const wings = [-1, 1].map((side) => {
    const wing = new THREE.Group();
    wing.position.set(side * 0.075, 0.18, 0);
    wing.add(new THREE.Mesh(new MeshBuilder().box(0.2, 0.014, 0.14, '#5d636a', { at: [side * 0.1, 0, -0.01] }).box(0.12, 0.012, 0.09, '#474c52', { at: [side * 0.24, 0, -0.03] }).build(), m));
    body.add(wing);
    return wing;
  });
  body.children[0].castShadow = true;
  group.add(body);
  return { group, body, wings };
}

/** Petits oiseaux qui viennent picorer au pied des plantes, et s'envolent dès qu'on approche. */
export class Birds {
  readonly group = new THREE.Group();
  onFlee: () => void = () => {};
  /** `perch` : mangeoire où l'oiseau picore, ou null s'il est au pied d'une plante. */
  onPeck: (species: Species, at: THREE.Vector3, perch: number | null) => void = () => {};
  private birds: Bird[] = [];

  constructor(private groundAt: (x: number, z: number) => number, count = 6) {
    for (let i = 0; i < count; i++) {
      const { group, body, wings } = createBird();
      group.visible = false;
      this.group.add(group);
      this.birds.push({
        kind: 'oiseau', key: `oiseau-${i}`, position: group.position, group, body, wings, state: 'absent', timer: 4 + i * 5,
        from: new THREE.Vector3(), spot: new THREE.Vector3(), species: null, perch: null, hop: 0, peck: 0, seed: i * 3.1,
      });
    }
  }

  get count() {
    return this.birds.filter((b) => b.state === 'sol').length;
  }

  get creatures(): Creature[] {
    return this.birds.filter((b) => b.state === 'sol');
  }

  update(dt: number, time: number, plants: Flower[], threat: Threat, perches: Perch[], room: number) {
    const weather = atmosphere.uNight.value < 0.5 && atmosphere.uRain.value < 0.5;
    this.birds.forEach((bird, rank) => {
      if (rank >= Math.round(room) && bird.state === 'absent') return;
      // La mangeoire les fait venir plus vite, et une fois dessus, ils prennent leur temps.
      bird.timer -= dt * (perches.length && bird.state === 'absent' ? 1.7 : 1);
      const { group } = bird;
      const range = Math.hypot(group.position.x - threat.at.x, group.position.z - threat.at.z);

      if (bird.state === 'absent') {
        if (bird.timer <= 0) {
          bird.timer = 3;
          const far = plants.filter((p) => {
            const d = Math.hypot(p.at.x - threat.at.x, p.at.z - threat.at.z);
            return d > (threat.calm ? 4.5 : 9) && d < 20;
          });
          const open = perches.filter((p) => Math.hypot(p.at.x - threat.at.x, p.at.z - threat.at.z) > (threat.calm ? 1 : 2.5) && this.birds.filter((b) => b.perch === p.index && b.state !== 'absent' && b.state !== 'fuite').length < 3);
          if (weather && open.length && Math.random() < 0.8) this.arriveOnPerch(bird, open[Math.floor(Math.random() * open.length)]);
          else if (weather && far.length) this.arrive(bird, far[Math.floor(Math.random() * far.length)]);
        }
        return;
      }
      if (bird.state === 'arrive') {
        const t = Math.min(1, 1 - bird.timer / 2.2), s = t * t * (3 - 2 * t);
        const before = group.position.clone();
        group.position.lerpVectors(bird.from, bird.spot, s);
        group.position.y = bird.spot.y + (bird.from.y - bird.spot.y) * (1 - s) * (1 - s);
        this.face(bird, group.position.x - before.x, group.position.z - before.z, dt);
        this.flap(bird, time, 1 - s * 0.4);
        if (t >= 1) {
          bird.state = 'sol';
          bird.timer = bird.perch !== null ? 35 + Math.random() * 30 : 9 + Math.random() * 12;
          bird.peck = 1.2;
        }
        return;
      }
      if (bird.state === 'fuite') {
        const t = 1 - bird.timer / 2.4;
        group.position.addScaledVector(bird.from, dt * (3.5 + t * 7));
        group.position.y += dt * (2.2 + t * 4);
        this.face(bird, bird.from.x, bird.from.z, dt);
        this.flap(bird, time, 1);
        group.scale.setScalar(1.35 * Math.min(1, bird.timer * 2));
        if (bird.timer <= 0) {
          bird.state = 'absent';
          group.visible = false;
          bird.timer = 9 + Math.random() * 14;
        }
        return;
      }

      // Au sol : petits bonds, coups de bec.
      const empty = bird.perch !== null && !perches.some((p) => p.index === bird.perch);
      const scare = threat.calm ? 0 : (threat.speed > 4 ? 8.5 : 6) * (bird.perch === null ? 1 : threat.speed > 4 ? 0.4 : threat.speed > 2.5 ? 0.25 : 0);
      if (range < scare || bird.timer <= 0 || !weather || empty) {
        if (range < scare) this.onFlee();
        bird.state = 'fuite';
        bird.timer = 2.4;
        bird.from.copy(group.position).sub(threat.at).setY(0).normalize();
        return;
      }
      bird.peck -= dt;
      bird.hop = Math.max(0, bird.hop - dt * 4);
      if (bird.peck <= 0) {
        // Sur la mangeoire, ils picorent posément et ne sautillent presque plus.
        const settled = bird.perch !== null;
        if (Math.random() < (settled ? 0.85 : 0.55)) {
          bird.peck = settled ? 2.4 + Math.random() * 2.6 : 0.9 + Math.random();
          if (bird.species) this.onPeck(bird.species, group.position, bird.perch);
        } else {
          bird.peck = 0.5 + Math.random() * 0.8;
          bird.hop = 1;
          const a = Math.random() * Math.PI * 2;
          bird.from.set(Math.cos(a), 0, Math.sin(a));
          // Ne s'éloigne pas de la plante qui l'attire.
          if (group.position.distanceTo(bird.spot) > 0.8) bird.from.copy(bird.spot).sub(group.position).setY(0).normalize();
          group.rotation.y = Math.atan2(bird.from.x, bird.from.z);
        }
      }
      if (bird.hop > 0 && bird.perch === null) group.position.addScaledVector(bird.from, dt * 1.1);
      group.position.y = (bird.perch === null ? this.groundAt(group.position.x, group.position.z) : bird.spot.y - 0.06) + Math.sin(bird.hop * Math.PI) * 0.13 + 0.06;
      const down = bird.hop <= 0 && bird.peck > 0.45 && (bird.perch === null || bird.peck < 1.3) ? Math.max(0, Math.sin(bird.peck * 11)) : 0;
      bird.body.rotation.x = down * 0.95;
      bird.wings.forEach((w, k) => w.rotation.set(0, (k ? 1 : -1) * 1.35, (k ? -1 : 1) * 0.35));
    });
  }

  /** Garde l'oiseau au sol le temps de l'observer. */
  hold(key: string, seconds: number) {
    const bird = this.birds.find((b) => b.key === key);
    if (bird) bird.timer = Math.max(bird.timer, seconds);
  }

  private arriveOnPerch(bird: Bird, perch: Perch) {
    const side = this.birds.indexOf(bird) % 3;
    this.arrive(bird, { species: perch.species, at: perch.at });
    bird.perch = perch.index;
    bird.spot.copy(perch.at).add(new THREE.Vector3((side - 1) * 0.24, 0, 0.16));
  }

  private arrive(bird: Bird, plant: Flower) {
    const a = Math.random() * Math.PI * 2;
    bird.spot.set(plant.at.x + Math.cos(a) * 0.7, 0, plant.at.z + Math.sin(a) * 0.7);
    bird.spot.y = this.groundAt(bird.spot.x, bird.spot.z) + 0.06;
    bird.from.set(bird.spot.x + Math.cos(a) * 9, bird.spot.y + 7, bird.spot.z - 8);
    bird.species = plant.species;
    bird.perch = null;
    bird.state = 'arrive';
    bird.timer = 2.2;
    bird.group.position.copy(bird.from);
    bird.group.scale.setScalar(1.35);
    bird.group.visible = true;
  }

  private face(bird: Bird, x: number, z: number, dt: number) {
    if (Math.hypot(x, z) > 1e-4) bird.group.rotation.y = dampAngle(bird.group.rotation.y, Math.atan2(x, z), 9, dt);
  }

  private flap(bird: Bird, time: number, power: number) {
    const angle = Math.sin(time * 27 + bird.seed) * 0.95 * power;
    bird.body.rotation.x = -0.15;
    bird.wings[0].rotation.set(0, 0, -angle);
    bird.wings[1].rotation.set(0, 0, angle);
  }
}

function tinted(geometry: THREE.BufferGeometry, color: string) {
  const c = new THREE.Color(color), n = geometry.attributes.position.count;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  return geometry;
}
