import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { damp, dampAngle } from '@shared/math';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import type { Species } from './species';
import { Tree, isTree } from './trees';
import { Animal, BIRDS, INSECTS, birdOf, likes } from './bestiary';

export interface Flower { species: Species | Tree; at: THREE.Vector3 }

export interface Creature { kind: Animal; key: string; position: THREE.Vector3 }

/** Ce qui peut effrayer un animal. `calm` : le joueur est assis, immobile. */
export interface Threat { at: THREE.Vector3; speed: number; calm: boolean; /** Loupe en main : les insectes se laissent approcher. */ gentle: boolean }

/** Mangeoire garnie : les oiseaux s'y posent, plus nombreux et moins craintifs. */
export interface Perch { index: number; species: Species | Tree; at: THREE.Vector3 }

/** Gîte à insectes : ils s'y posent longtemps, presque sans bouger. `turn` : orientation du gîte. */
export interface Home { at: THREE.Vector3; turn: number }
/** Places sur le fagot, côté devant puis derrière : x, hauteur, sens. */
const HOLES: readonly [number, number, number][] = [[-0.1, 0.7, 1], [0.11, 0.56, 1], [0.03, 0.62, -1], [-0.13, 0.52, -1]];

const material = () => styledMaterial({ foliage: true, flutter: false, grain: 0.04 });

// --- Insectes -------------------------------------------------------------

/** Allure de chaque insecte. `wings` : ailes larges, lames étroites, ou capot qui s'ouvre. */
interface Style {
  colors: readonly string[];
  wings: 'voile' | 'lame' | 'capot';
  body: string;
  /** Rayures ou points sur le corps. */
  mark?: string;
  /** Longueur et largeur du corps. */
  size: [number, number];
  speed: number;
  /** Ampleur des détours en vol. */
  drift: number;
  beat: number;
  /** Activité le jour, puis la nuit. */
  hours: [number, number];
  glow?: boolean;
  scale: number;
}
const STYLES: Partial<Record<Animal, Style>> = {
  luciole: { colors: ['#6b5a3a', '#7a6640', '#5e5238', '#74603c'], wings: 'capot', body: '#3a3226', size: [0.1, 0.04], speed: 0.6, drift: 1.2, beat: 26, hours: [0.55, 1], glow: true, scale: 1.05 },
  papillon: { colors: ['#f3e6b8', '#a9b8e6', '#f0d9e0', '#d8c04a', '#b9c9e8'], wings: 'voile', body: '#3a2f28', size: [0.12, 0.025], speed: 1, drift: 1, beat: 24, hours: [1, 0.25], scale: 1.25 },
  abeille: { colors: ['#e9f0ee', '#e9f0ee', '#e9f0ee', '#e9f0ee'], wings: 'lame', body: '#d99a2b', mark: '#3a2a1a', size: [0.11, 0.075], speed: 1.35, drift: 0.55, beat: 60, hours: [1, 0], scale: 1 },
  libellule: { colors: ['#cfeaf2', '#d6f0e6', '#cfeaf2'], wings: 'lame', body: '#2f7fa8', mark: '#1d4e70', size: [0.26, 0.026], speed: 2, drift: 0.3, beat: 48, hours: [1, 0.05], scale: 1.45 },
  scarabee: { colors: ['#3f6a4a', '#5a4a7a', '#2f5f66'], wings: 'capot', body: '#23211f', size: [0.13, 0.08], speed: 0.65, drift: 0.7, beat: 38, hours: [0.8, 0.7], scale: 1.15 },
  cigale: { colors: ['#e8d9a0', '#ecdfae', '#e8d9a0'], wings: 'lame', body: '#b8892c', mark: '#6b4a1a', size: [0.17, 0.07], speed: 1.1, drift: 0.5, beat: 44, hours: [1, 0], scale: 1.15 },
  coccinelle: { colors: ['#d23b2a', '#de4a2e', '#c93424'], wings: 'capot', body: '#1d1a18', mark: '#1d1a18', size: [0.1, 0.09], speed: 0.8, drift: 0.8, beat: 36, hours: [1, 0.1], scale: 1.05 },
  phalene: { colors: ['#c9c4b8', '#b9b6b0', '#d6d0bf'], wings: 'voile', body: '#6f6a62', size: [0.12, 0.035], speed: 0.85, drift: 1.4, beat: 18, hours: [0.12, 1], scale: 1.35 },
};

interface Insect extends Creature {
  group: THREE.Group;
  wings: THREE.Object3D[];
  velocity: THREE.Vector3;
  target: THREE.Vector3;
  style: Style;
  lamp: THREE.MeshBasicMaterial | null;
  shown: number;
  /** Secondes avant qu'un autre prenne sa place, quand il a été mangé. */
  eaten: number;
  on: Species | Tree | null;
  rest: number;
  errand: boolean;
  /** Gîte où il se repose, et sa place dessus. */
  home: number | null;
  hole: number;
  afraid: number;
  landed: boolean;
  seed: number;
}

export function createInsect(kind: Animal, color?: string): { group: THREE.Group; wings: THREE.Object3D[]; lamp: THREE.MeshBasicMaterial | null } {
  const style = STYLES[kind]!, tone = color ?? style.colors[0], group = new THREE.Group(), m = material();
  const [long, wide] = style.size, b = new MeshBuilder();
  if (wide < 0.03) b.box(wide, wide, long, style.body);
  else b.ball(0.5, style.body, { scale: [wide, wide * 0.85, long] }, 1);
  // Rayures, ou une tête et des anneaux pour les corps en aiguille.
  if (style.mark && kind !== 'coccinelle') for (let i = 0; i < 3; i++) b.box(wide * 0.92, wide * 0.86, long * 0.12, style.mark, { at: [0, wide * 0.03, long * (0.2 - i * 0.24)] });
  b.ball(0.5, style.mark ?? style.body, { at: [0, 0, long * 0.5], scale: [Math.max(0.035, wide * 0.6), Math.max(0.035, wide * 0.6), 0.04] }, 0);
  if (kind === 'phalene' || kind === 'papillon') for (const s of [-1, 1]) b.box(0.004, 0.004, 0.06, style.body, { at: [s * 0.018, 0.02, long * 0.5 + 0.04], rot: [-0.5, s * 0.4, 0] });
  group.add(new THREE.Mesh(b.build(), m));
  const wings = [-1, 1].map((side) => {
    const wing = new THREE.Group();
    const shape = new THREE.BufferGeometry();
    const quad = (a: number[], c: number[], d: number[], e: number[]) => [...a, ...c, ...d, ...a, ...d, ...e];
    const p = style.wings === 'voile'
      ? [0, 0, 0.05, 0.13 * side, 0, 0.09, 0.11 * side, 0, 0, 0, 0, 0.02, 0.11 * side, 0, 0, 0.08 * side, 0, -0.08, 0, 0, 0.05, 0.11 * side, 0, 0, 0, 0, 0.02]
      : style.wings === 'lame'
      ? [...quad([0, 0, 0.04], [0.15 * side, 0, 0.075], [0.155 * side, 0, 0.045], [0, 0, 0.015]), ...quad([0, 0, 0.0], [0.13 * side, 0, 0.0], [0.13 * side, 0, -0.03], [0, 0, -0.022])]
      : quad([0, 0, 0.03], [0.1 * side, 0, 0.05], [0.11 * side, 0, -0.03], [0, 0, -0.03]);
    shape.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    shape.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    wing.add(new THREE.Mesh(tinted(shape, style.wings === 'capot' ? '#d9d4c4' : tone), m));
    if (kind === 'phalene') wing.add(new THREE.Mesh(tinted(new THREE.CircleGeometry(0.018, 6).rotateX(-Math.PI / 2).translate(side * 0.075, 0.004, 0.035), '#f2ecd6'), m));
    group.add(wing);
    return wing;
  });
  let lamp: THREE.MeshBasicMaterial | null = null;
  if (style.wings === 'capot') {
    // Le capot : deux demi-coques posées sur le dos.
    const shell = new MeshBuilder();
    for (const s of [-1, 1]) shell.ball(0.5, tone, { at: [s * wide * 0.27, wide * 0.16, -long * 0.06], scale: [wide * 0.62, wide * 0.85, long * 0.92] }, 1);
    if (kind === 'coccinelle') for (const [x, z] of [[-0.3, 0.12], [0.3, 0.12], [-0.38, -0.18], [0.38, -0.18], [-0.18, -0.4], [0.18, -0.4], [0, 0.32]]) shell.box(0.018, 0.01, 0.018, '#1d1a18', { at: [x * wide * 1.25, wide * (0.6 - Math.abs(x) * 0.42), z * long * 1.1] });
    group.add(new THREE.Mesh(shell.build(), m));
  }
  if (style.glow) {
    lamp = new THREE.MeshBasicMaterial({ color: '#d8ff9a', fog: false });
    const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.024, 0), lamp);
    bulb.position.set(0, -0.004, -long * 0.5);
    group.add(bulb);
  }
  return { group, wings, lamp };
}

/** Insectes : chacun va vers ses fleurs, les ressème, et n'aime pas qu'on l'approche. */
export class Insects {
  readonly group = new THREE.Group();
  onFlee: () => void = () => {};
  onVisit: (animal: Animal, species: Species | Tree, at: THREE.Vector3) => void = () => {};
  private insects: Insect[] = [];
  private presence = new Map<Animal, number>();

  constructor() {
    for (const kind of INSECTS) STYLES[kind]!.colors.forEach((color, i) => {
      const { group, wings, lamp } = createInsect(kind, color), n = this.insects.length;
      group.position.set((n % 9) * 2 - 8, 2, n % 5);
      group.rotation.order = 'YXZ';
      group.visible = false;
      this.group.add(group);
      this.insects.push({
        kind, key: `${kind}-${i}`, position: group.position, group, wings, lamp, style: STYLES[kind]!, shown: 0, eaten: 0, velocity: new THREE.Vector3(),
        target: group.position.clone(), on: null, rest: i * 0.7, errand: false, home: null, hole: 0, afraid: 0, landed: false, seed: n * 7.3,
      });
    });
  }

  /** Nombre d'insectes dehors en ce moment. */
  get count() {
    return this.insects.filter((i) => i.group.visible).length;
  }

  get creatures(): Creature[] {
    return this.insects.filter((i) => i.group.visible && i.afraid <= 0);
  }

  /** Un insecte à portée d'une bête affamée : il disparaît, et un autre viendra. */
  preyNear(at: THREE.Vector3, reach: number): THREE.Vector3 | null {
    const caught = this.insects.find((i) => i.group.visible && i.shown > 0.9 && i.position.distanceTo(at) < reach);
    if (!caught) return null;
    const spot = caught.position.clone();
    caught.eaten = 6 + Math.random() * 8;
    return spot;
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
  visit(at: THREE.Vector3, kind: Species | Tree) {
    const fans = this.insects.filter((i) => i.group.visible && likes(i.kind, kind)), free = fans.filter((i) => !i.errand && i.home === null);
    if (!fans.length) return;
    const chosen = (free.length ? free : fans).sort((a, b) => a.position.distanceTo(at) - b.position.distanceTo(at))[0];
    chosen.target.copy(at).y += 0.35;
    chosen.on = chosen.home = null;
    chosen.errand = true;
    chosen.rest = 0;
  }

  /** `room` : insectes que la prairie nourrit en ce moment. */
  update(dt: number, time: number, flowers: Flower[], threat: Threat, room: number, homes: Home[] = []) {
    const shelter = 1 - Math.min(1, atmosphere.uRain.value * 4), night = atmosphere.uNight.value;
    // Chaque espèce prend sa part, selon ce que ses fleurs offrent ici.
    const fans = new Map(INSECTS.map((kind) => [kind, flowers.filter((f) => likes(kind, f.species))]));
    const total = Math.max(1, [...fans.values()].reduce((n, list) => n + Math.sqrt(list.length), 0));
    for (const kind of INSECTS) {
      const mine = fans.get(kind)!, [day, dark] = STYLES[kind]!.hours, want = mine.length && room > 0.5 ? Math.max(1, Math.min(14, room) * (Math.sqrt(mine.length) / total)) : 0;
      this.presence.set(kind, damp(this.presence.get(kind) ?? 0, want * (day + (dark - day) * night) * shelter, 1, dt));
    }
    const alarm = threat.calm ? 0 : threat.gentle && threat.speed < 2 ? 0.35 : threat.speed > 4 ? 3.6 : threat.speed > 0.6 ? 2.5 : 1.5;

    const ranks = new Map<Animal, number>();
    for (const insect of this.insects) {
      const { group, velocity, target, style } = insect, i = ranks.get(insect.kind) ?? 0, liked = fans.get(insect.kind)!;
      ranks.set(insect.kind, i + 1);
      insect.eaten -= dt;
      const shown = insect.eaten > 0 ? 0 : Math.min(1, Math.max(0, this.presence.get(insect.kind)! - i));
      insect.shown = shown;
      // Il réapparaît près de ses fleurs, pas là où on l'avait laissé.
      if (shown > 0.02 && !group.visible && liked.length) {
        const flower = liked[Math.floor(Math.random() * liked.length)];
        group.position.copy(flower.at).add(new THREE.Vector3(Math.random() * 2 - 1, 1.6, Math.random() * 2 - 1));
        this.choose(insect, liked, threat, homes);
      }
      group.visible = shown > 0.02;
      group.scale.setScalar(style.scale * shown);
      if (!group.visible) continue;
      if (insect.lamp) {
        // Sa loupiote s'allume et s'éteint à son rythme ; de jour, à peine.
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(time * 1.4 + insect.seed), 2) * (0.25 + night * 2.6);
        insect.lamp.color.setRGB(0.3 + pulse * 0.75, 0.34 + pulse, 0.12 + pulse * 0.3);
      }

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
        if (!insect.landed && insect.on) this.onVisit(insect.kind, insect.on, group.position);
        insect.rest -= dt;
        velocity.multiplyScalar(1 - Math.min(1, dt * 8));
        if (insect.rest <= 0 && liked.length) this.choose(insect, liked, threat, homes);
      } else {
        const speed = insect.afraid > 0 ? 4.4 : Math.min(2.6, 0.6 + gap * 0.9) * style.speed;
        const wander = Math.min(1, gap) * style.drift;
        const want = target.clone().sub(group.position).normalize().multiplyScalar(speed);
        want.x += Math.sin(time * 2.3 + insect.seed) * 1.1 * wander;
        want.y += (Math.sin(time * 3.7 + insect.seed * 2) * 0.9 + Math.min(1.2, gap * 0.12)) * wander;
        want.z += Math.cos(time * 1.9 + insect.seed) * 1.1 * wander;
        velocity.lerp(want, Math.min(1, dt * 4));
        if (insect.afraid > 0 && gap < 1.5 && liked.length) this.choose(insect, liked, threat, []);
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
        if (style.wings === 'capot') for (const w of insect.wings) w.visible = false;
        continue;
      }
      group.rotation.x = damp(group.rotation.x, 0, 6, dt);
      if (velocity.lengthSq() > 0.05) group.rotation.y = dampAngle(group.rotation.y, Math.atan2(velocity.x, velocity.z), 6, dt);
      const flap = landed ? (style.wings === 'capot' ? 0.02 : style.wings === 'lame' ? 0.3 : 0.75 + Math.sin(time * 2.2 + insect.seed) * 0.5) : Math.sin(time * style.beat * (insect.afraid > 0 ? 1.4 : 1) + insect.seed) * 1.05 + 0.2;
      insect.wings[0].rotation.z = -flap;
      insect.wings[1].rotation.z = flap;
      if (style.wings === 'capot') for (const w of insect.wings) w.visible = !landed;
    }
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
  species: Species | Tree | null;
  scale: number;
  perch: number | null;
  hop: number;
  peck: number;
  seed: number;
}

/** Plumage de chaque oiseau : dos, poitrine, tête, ailes, bout des ailes, et bec. */
const PLUMAGE: Partial<Record<Animal, { back: string; chest: string; head: string; wing: string; tip: string; cap?: string; beak: number; scale: number }>> = {
  oiseau: { back: '#7d8288', chest: '#a8552f', head: '#6c7177', wing: '#5d636a', tip: '#474c52', beak: 0.065, scale: 1.35 },
  pinson: { back: '#7a5b34', chest: '#e2b23a', head: '#8a6a3a', wing: '#5e4527', tip: '#efe6c8', beak: 0.055, scale: 1.3 },
  mesange: { back: '#6f93a8', chest: '#f0ead2', head: '#f4f1e4', wing: '#4f7fa3', tip: '#34586f', cap: '#2f6f9f', beak: 0.04, scale: 1.12 },
  pic: { back: '#26272b', chest: '#e6e0d2', head: '#2b2c31', wing: '#222327', tip: '#ece7da', cap: '#c8372c', beak: 0.11, scale: 1.6 },
};

export function createBird(kind: Animal = 'oiseau'): { group: THREE.Group; body: THREE.Group; wings: THREE.Object3D[] } {
  const look = PLUMAGE[kind]!, group = new THREE.Group(), body = new THREE.Group(), m = material();
  const b = new MeshBuilder();
  b.ball(0.11, look.back, { at: [0, 0.14, 0], scale: [0.85, 0.85, 1.25] });
  b.ball(0.085, look.chest, { at: [0, 0.125, 0.065], scale: [0.85, 0.9, 0.9] });
  b.ball(0.075, look.head, { at: [0, 0.245, 0.1] });
  if (look.cap) b.ball(0.062, look.cap, { at: [0, 0.285, kind === 'pic' ? 0.055 : 0.095], scale: [1, 0.62, 1.05] });
  b.cylinder(0, 0.02, look.beak, 4, '#3b3226', { at: [0, 0.24, 0.165 + look.beak / 2], rot: [Math.PI / 2, 0, 0] });
  for (const s of [-1, 1]) b.box(0.014, 0.018, 0.018, '#1b1815', { at: [s * 0.055, 0.262, 0.145] });
  b.box(0.075, 0.02, 0.17, look.tip, { at: [0, 0.16, -0.19], rot: [0.25, 0, 0] });
  for (const s of [-1, 1]) b.cylinder(0.007, 0.007, 0.08, 3, '#3b3226', { at: [s * 0.035, 0.04, 0.01] });
  body.add(new THREE.Mesh(b.build(), m));
  const wings = [-1, 1].map((side) => {
    const wing = new THREE.Group();
    wing.position.set(side * 0.075, 0.18, 0);
    wing.add(new THREE.Mesh(new MeshBuilder().box(0.2, 0.014, 0.14, look.wing, { at: [side * 0.1, 0, -0.01] }).box(0.12, 0.012, 0.09, look.tip, { at: [side * 0.24, 0, -0.03] }).build(), m));
    body.add(wing);
    return wing;
  });
  body.children[0].castShadow = true;
  group.add(body);
  return { group, body, wings };
}

/** Oiseaux : chacun son arbre. Ils viennent picorer à son pied, et s'envolent dès qu'on approche. */
export class Birds {
  readonly group = new THREE.Group();
  onFlee: () => void = () => {};
  /** `perch` : mangeoire où l'oiseau picore, ou null s'il est au pied d'un arbre. */
  onPeck: (animal: Animal, species: Species | Tree, at: THREE.Vector3, perch: number | null) => void = () => {};
  private birds: Bird[] = [];

  constructor(private groundAt: (x: number, z: number) => number) {
    for (const kind of BIRDS) for (let i = 0; i < 4; i++) {
      const { group, body, wings } = createBird(kind);
      group.visible = false;
      this.group.add(group);
      this.birds.push({
        kind, key: `${kind}-${i}`, scale: PLUMAGE[kind]!.scale, position: group.position, group, body, wings, state: 'absent', timer: 3 + i * 5 + Math.random() * 3,
        from: new THREE.Vector3(), spot: new THREE.Vector3(), species: null, perch: null, hop: 0, peck: 0, seed: this.birds.length * 3.1,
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
    let out = this.birds.filter((b) => b.state !== 'absent').length;
    this.birds.forEach((bird) => {
      if (bird.state === 'absent' && out >= Math.round(Math.min(8, room))) return;
      // La mangeoire les fait venir plus vite, et une fois dessus, ils prennent leur temps.
      bird.timer -= dt * (perches.length && bird.state === 'absent' ? 1.7 : 1);
      const { group } = bird;
      const range = Math.hypot(group.position.x - threat.at.x, group.position.z - threat.at.z);

      if (bird.state === 'absent') {
        if (bird.timer <= 0) {
          bird.timer = 3;
          const far = plants.filter((p) => {
            if (!likes(bird.kind, p.species)) return false;
            const d = Math.hypot(p.at.x - threat.at.x, p.at.z - threat.at.z);
            return d > (threat.calm ? 4.5 : 9) && d < 20;
          });
          const open = perches.filter((p) => birdOf(p.species) === bird.kind && Math.hypot(p.at.x - threat.at.x, p.at.z - threat.at.z) > (threat.calm ? 1 : 2.5) && this.birds.filter((b) => b.perch === p.index && b.state !== 'absent' && b.state !== 'fuite').length < 3);
          if (weather && open.length && Math.random() < 0.8) this.arriveOnPerch(bird, open[Math.floor(Math.random() * open.length)]);
          else if (weather && far.length) this.arrive(bird, far[Math.floor(Math.random() * far.length)]);
          if ((bird.state as string) !== 'absent') out++;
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
        group.scale.setScalar(bird.scale * Math.min(1, bird.timer * 2));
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
          if (bird.species) this.onPeck(bird.kind, bird.species, group.position, bird.perch);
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
    const gap = isTree(plant.species) ? 1.1 + Math.random() * 0.9 : 0.7;
    bird.spot.set(plant.at.x + Math.cos(a) * gap, 0, plant.at.z + Math.sin(a) * gap);
    bird.spot.y = this.groundAt(bird.spot.x, bird.spot.z) + 0.06;
    bird.from.set(bird.spot.x + Math.cos(a) * 9, bird.spot.y + 7, bird.spot.z - 8);
    bird.species = plant.species;
    bird.perch = null;
    bird.state = 'arrive';
    bird.timer = 2.2;
    bird.group.position.copy(bird.from);
    bird.group.scale.setScalar(bird.scale);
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

// --- Hérivis ---------------------------------------------------------------

export function createHedgehog(): { group: THREE.Group; walk: THREE.Object3D; ball: THREE.Object3D } {
  const group = new THREE.Group(), m = styledMaterial({ grain: 0.12 }), rng = (n: number) => ((Math.sin(n * 127.1) * 43758.5) % 1 + 1) % 1;
  const spines = (b: MeshBuilder, y: number, r: number, whole: boolean) => {
    for (let i = 0; i < 46; i++) {
      const a = rng(i) * 6.283, up = whole ? rng(i + 60) * 1.7 - 0.5 : 0.12 + rng(i + 60) * 0.9, flat = Math.sqrt(Math.max(0, 1 - Math.min(1, up * up)));
      const d: [number, number, number] = [Math.cos(a) * flat, Math.min(1, up), Math.sin(a) * flat * (whole ? 1 : 1.2)];
      if (!whole && d[2] > 0.75) continue;
      b.cylinder(0, 0.014, 0.1, 3, i % 3 ? '#8a7a62' : '#c9b48a', { at: [d[0] * r, y + d[1] * r * 0.9, d[2] * r], rot: [d[2] * 1.3, 0, -d[0] * 1.3] });
    }
  };
  const b = new MeshBuilder();
  b.ball(0.17, '#5b4a38', { at: [0, 0.15, -0.02], scale: [0.95, 0.85, 1.2] }).ball(0.085, '#c2a37c', { at: [0, 0.12, 0.19], scale: [1, 0.95, 1.15] });
  b.cylinder(0.008, 0.045, 0.1, 5, '#b8946a', { at: [0, 0.105, 0.29], rot: [Math.PI / 2, 0, 0] }).ball(0.018, '#1d1815', { at: [0, 0.108, 0.345] }, 0);
  for (const s of [-1, 1]) {
    b.box(0.016, 0.02, 0.016, '#15110e', { at: [s * 0.05, 0.16, 0.255] }).ball(0.026, '#a07f5c', { at: [s * 0.065, 0.2, 0.17] }, 0);
    for (const z of [-0.1, 0.1]) b.box(0.04, 0.06, 0.05, '#6d5540', { at: [s * 0.08, 0.025, z] });
  }
  spines(b, 0.15, 0.17, false);
  const c = new MeshBuilder().ball(0.17, '#5b4a38', { at: [0, 0.16, 0] });
  spines(c, 0.16, 0.17, true);
  const walk = new THREE.Mesh(b.build(), m), ball = new THREE.Mesh(c.build(), m);
  walk.castShadow = ball.castShadow = true;
  ball.visible = false;
  group.add(walk, ball);
  return { group, walk, ball };
}

/** Un hérivis sort le soir, d'arbre en arbre. Effrayé, il se met en boule ; au calme, il repart. */
export class Hedgehog implements Creature {
  readonly kind = 'herisson';
  readonly key = 'herisson-0';
  readonly group: THREE.Group;
  readonly position: THREE.Vector3;
  private view = createHedgehog();
  private target = new THREE.Vector3();
  private rest = 20;
  /** Temps qu'il reste roulé en boule. */
  curled = 0;
  private shown = 0;

  constructor(private groundAt: (x: number, z: number) => number) {
    this.group = this.view.group;
    this.position = this.group.position;
    this.group.visible = false;
  }

  get present() {
    return this.group.visible;
  }

  hold(seconds: number) {
    this.rest = Math.max(this.rest, seconds);
    this.target.copy(this.position);
  }

  update(dt: number, time: number, trees: Flower[], threat: Threat) {
    const near = trees.filter((t) => Math.hypot(t.at.x - threat.at.x, t.at.z - threat.at.z) < 20);
    const out = near.length >= 3 && (atmosphere.uNight.value > 0.25 || atmosphere.uRain.value > 0.3);
    const { group, position } = this, { walk, ball } = this.view;
    if (!group.visible) {
      this.rest -= dt;
      if (!out || this.rest > 0) return;
      const tree = near[Math.floor(Math.random() * near.length)];
      if (Math.hypot(tree.at.x - threat.at.x, tree.at.z - threat.at.z) < 5) return;
      position.copy(tree.at).x += 0.9;
      this.target.copy(position);
      group.visible = true;
      this.rest = 2;
    }
    const range = Math.hypot(position.x - threat.at.x, position.z - threat.at.z);
    this.shown = damp(this.shown, out || range < 7 ? 1 : 0, 1.5, dt);
    group.scale.setScalar(1.25 * this.shown);
    if (this.shown < 0.03) {
      group.visible = false;
      this.rest = 25;
      return;
    }
    // Courir vers lui le ferme ; marcher doucement, à peine.
    if (!threat.calm && range < (threat.speed > 3.6 ? 5.5 : threat.speed > 1 ? 1.5 : 0)) this.curled = 4.5;
    this.curled = Math.max(0, this.curled - dt);
    walk.visible = !(ball.visible = this.curled > 0);
    const gap = Math.hypot(this.target.x - position.x, this.target.z - position.z);
    if (this.curled > 0) ball.rotation.z = Math.sin(time * 22) * 0.03 * Math.max(0, this.curled - 3.5);
    else if (gap > 0.15) {
      const dx = (this.target.x - position.x) / gap, dz = (this.target.z - position.z) / gap;
      position.x += dx * dt * 0.55;
      position.z += dz * dt * 0.55;
      group.rotation.y = dampAngle(group.rotation.y, Math.atan2(dx, dz), 5, dt);
      walk.rotation.z = Math.sin(time * 13) * 0.07;
    } else {
      // Il fouille le sol du museau.
      walk.rotation.set(Math.max(0, Math.sin(time * 5)) * 0.16, 0, 0);
      if ((this.rest -= dt) <= 0 && near.length) {
        this.rest = 3 + Math.random() * 6;
        const tree = near[Math.floor(Math.random() * near.length)], a = Math.random() * 6.283;
        this.target.set(tree.at.x + Math.cos(a) * 1.2, 0, tree.at.z + Math.sin(a) * 1.2);
      }
    }
    position.y = this.groundAt(position.x, position.z);
  }
}

function tinted(geometry: THREE.BufferGeometry, color: string) {
  const c = new THREE.Color(color), n = geometry.attributes.position.count;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  return geometry;
}
