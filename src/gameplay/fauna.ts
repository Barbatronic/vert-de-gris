import * as THREE from 'three';
import { damp, dampAngle, smoothstep } from '@shared/math';
import { BirdBody, type BirdKind } from '../actors/bird';
import { HedgehogBody } from '../actors/hedgehog';
import { InsectBody, type InsectKind } from '../actors/insect';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import type { Species } from './species';
import { Tree, isTree } from './trees';
import { Animal, BIRDS, INSECTS, birdOf, likes } from './bestiary';

export interface Flower { species: Species | Tree; at: THREE.Vector3 }

export interface Creature { kind: Animal; key: string; position: THREE.Vector3 }

/** Ce qui peut effrayer un animal. `calm` : le joueur est assis, immobile. */
export interface Threat { at: THREE.Vector3; speed: number; calm: boolean; /** Loupe en main : les insectes se laissent approcher. */ gentle: boolean; /** Romarteau en main : il ne sent plus le métal. */ scented?: boolean }

/** Mangeoire garnie : les oiseaux s'y posent, plus nombreux et moins craintifs. */
export interface Perch { index: number; species: Species | Tree; at: THREE.Vector3 }

/** Gîte à insectes : ils s'y posent longtemps, presque sans bouger. `turn` : orientation du gîte. */
export interface Home { at: THREE.Vector3; turn: number; /** Places à lui, posé à plat : un tronc couché. */ holes?: readonly (readonly [number, number, number])[] }
/** Places sur le fagot, côté devant puis derrière : x, hauteur, sens. */
const HOLES: readonly [number, number, number][] = [[-0.1, 0.7, 1], [0.11, 0.56, 1], [0.03, 0.62, -1], [-0.13, 0.52, -1]];

// --- Insectes -------------------------------------------------------------

/** Allure de chaque insecte : une couleur par individu. Le corps est dans `actors/insect.ts`. */
interface Style {
  colors: readonly string[];
  speed: number;
  /** Ampleur des détours en vol. */
  drift: number;
  /** Activité le jour, puis la nuit. */
  hours: [number, number];
  scale: number;
}
const same = (n: number) => Array<string>(n).fill('#ffffff');
const STYLES: Record<InsectKind, Style> = {
  luciole: { colors: ['#6b5a3a', '#7a6640', '#5e5238', '#74603c'], speed: 0.6, drift: 1.2, hours: [0.55, 1], scale: 1.1 },
  papillon: { colors: ['#ecd98f', '#8fa3e0', '#e9b9c6', '#dfa63f', '#a9c3ea'], speed: 1, drift: 1, hours: [1, 0.25], scale: 1.25 },
  abeille: { colors: same(4), speed: 1.35, drift: 0.55, hours: [1, 0], scale: 0.95 },
  libellule: { colors: same(3), speed: 2, drift: 0.3, hours: [1, 0.05], scale: 1.4 },
  scarabee: { colors: ['#3f7a4a', '#6a558f', '#2f6d74'], speed: 0.65, drift: 0.7, hours: [0.8, 0.7], scale: 1 },
  cigale: { colors: same(3), speed: 1.1, drift: 0.5, hours: [1, 0], scale: 1.05 },
  coccinelle: { colors: ['#d8402c', '#e0552f', '#c93424'], speed: 0.8, drift: 0.8, hours: [1, 0.1], scale: 0.95 },
  phalene: { colors: ['#c9c0ae', '#bdb3a4', '#d6ccb4'], speed: 0.85, drift: 1.4, hours: [0.12, 1], scale: 1.35 },
};

interface Insect extends Creature {
  group: THREE.Group;
  body: InsectBody;
  velocity: THREE.Vector3;
  target: THREE.Vector3;
  style: Style;
  /** Quand il se tournera un peu, posé sur sa fleur, et vers où. */
  turn: number;
  facing: number;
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

export const createInsect = (kind: Animal, color = STYLES[kind as InsectKind].colors[0], seed = 0) => new InsectBody(kind as InsectKind, color, seed);

/** Insectes : chacun va vers ses fleurs, les ressème, et n'aime pas qu'on l'approche. */
export class Insects {
  readonly group = new THREE.Group();
  onFlee: () => void = () => {};
  onVisit: (animal: Animal, species: Species | Tree, at: THREE.Vector3) => void = () => {};
  private insects: Insect[] = [];
  private presence = new Map<Animal, number>();

  constructor() {
    for (const kind of INSECTS) STYLES[kind as InsectKind].colors.forEach((color, i) => {
      const n = this.insects.length, body = createInsect(kind, color, n), { group } = body;
      group.position.set((n % 9) * 2 - 8, 2, n % 5);
      group.rotation.order = 'YXZ';
      group.visible = false;
      this.group.add(group);
      this.insects.push({
        kind, key: `${kind}-${i}`, position: group.position, group, body, turn: 1, facing: 0, style: STYLES[kind as InsectKind], shown: 0, eaten: 0, velocity: new THREE.Vector3(),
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

  /** Accroché à un gîte : de quel côté le regarder pour l'avoir en face. */
  viewOf(key: string): number | null {
    const insect = this.insects.find((i) => i.key === key);
    return insect && insect.home !== null && insect.landed && insect.group.rotation.x < -0.6 ? insect.group.rotation.y : null;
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
      const mine = fans.get(kind)!, [day, dark] = STYLES[kind as InsectKind].hours, want = mine.length && room > 0.5 ? Math.max(1, Math.min(14, room) * (Math.sqrt(mine.length) / total)) : 0;
      this.presence.set(kind, damp(this.presence.get(kind) ?? 0, want * (day + (dark - day) * night) * shelter, 1, dt));
    }
    const alarm = threat.calm ? 0 : threat.gentle && threat.speed < 2 ? 0.35 : threat.speed > 4 ? 3.6 : threat.speed > 0.6 ? 2.5 : 1.5;

    const ranks = new Map<Animal, number>();
    for (const insect of this.insects) {
      const { group, velocity, target, style } = insect, i = ranks.get(insect.kind) ?? 0, liked = fans.get(insect.kind)!;
      ranks.set(insect.kind, i + 1);
      insect.eaten -= dt;
      // Là, ou pas là : jamais un insecte à moitié grand.
      const shown = insect.eaten > 0 ? 0 : damp(insect.shown, this.presence.get(insect.kind)! - i > (insect.shown > 0.5 ? 0.3 : 0.45) ? 1 : 0, 3, dt);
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
      if (insect.body.lamp) {
        // Sa loupiote s'allume et s'éteint à son rythme ; de jour, à peine.
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(time * 1.4 + insect.seed), 2) * (0.25 + night * 2.6);
        insect.body.lamp.color.setRGB(0.3 + pulse * 0.75, 0.34 + pulse, 0.12 + pulse * 0.3);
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
        // Il finit sa descente et pose vraiment ses pattes.
        group.position.lerp(target, 1 - Math.exp(-7 * dt));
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
      const far = Math.hypot(group.position.x - threat.at.x, group.position.z - threat.at.z) > 9;
      if (insect.home !== null && landed) {
        // Accroché au fagot, tête en haut, à moitié endormi.
        const side = HOLES[insect.hole]?.[2] ?? 1, flat = !!homes[insect.home].holes;
        group.rotation.y = dampAngle(group.rotation.y, homes[insect.home].turn + (side > 0 ? Math.PI : 0), 6, dt);
        group.rotation.x = damp(group.rotation.x, flat ? 0 : -1.35, 5, dt);
        insect.body.pose(dt, { air: false, home: true, far });
        continue;
      }
      group.rotation.x = damp(group.rotation.x, 0, 6, dt);
      if (landed) {
        // Il fait le tour de sa fleur, par petits à-coups.
        if ((insect.turn -= dt) < 0) {
          insect.turn = 0.8 + Math.random() * 1.8;
          insect.facing = group.rotation.y + (Math.random() - 0.5) * 1.8;
        }
        group.rotation.y = dampAngle(group.rotation.y, insect.facing, 7, dt);
      } else if (velocity.lengthSq() > 0.05) {
        group.rotation.y = dampAngle(group.rotation.y, Math.atan2(velocity.x, velocity.z), 6, dt);
        insect.facing = group.rotation.y;
      }
      insect.body.pose(dt, { air: !landed, haste: insect.afraid > 0, far });
    }
  }

  private choose(insect: Insect, flowers: Flower[], threat: Threat, homes: Home[]) {
    insect.errand = false;
    // Un gîte avec de la place : il y va souvent, et il y reste.
    const left = insect.home !== null;
    insect.home = null;
    const open = left ? [] : homes.flatMap((_, home) => (homes[home].holes ?? HOLES).map((__, hole) => ({ home, hole }))).filter(({ home, hole }) => !this.insects.some((i) => i.home === home && i.hole === hole));
    const deserted = homes.some((_, home) => !this.insects.some((i) => i.home === home));
    if (open.length && Math.random() < (deserted ? 0.75 : 0.3)) {
      const { home, hole } = open.find((o) => !this.insects.some((i) => i.home === o.home)) ?? open[0];
      const { at, turn, holes } = homes[home], [x, y, last] = (holes ?? HOLES)[hole], z = holes ? last : last * 0.2;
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
    const near = good.length && Math.random() < 0.85 ? good : flowers, free = near.filter((f) => !this.insects.some((i) => i !== insect && i.group.visible && i.target.distanceToSquared(f.at) < 0.01));
    // Une fleur où personne n'est posé, s'il en reste.
    const list = free.length ? free : near;
    const flower = list[Math.floor(Math.random() * list.length)];
    insect.target.copy(flower.at);
    insect.on = flower.species;
  }
}

// --- Oiseaux ---------------------------------------------------------------

interface Bird extends Creature {
  group: THREE.Group;
  body: BirdBody;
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

/** Taille de chacun dans le monde. */
const SIZE: Record<BirdKind, number> = { oiseau: 1.35, pinson: 1.3, mesange: 1.12, pic: 1.6 };
/** Une fois posé, juste au-dessus du sol : les pattes ne s'enfoncent pas dans l'herbe. */
const STAND = 0.02;

export const createBird = (kind: Animal = 'oiseau', matter: THREE.Material = styledMaterial({ grain: 0.07, matter: 'poil', px: 90 })) => new BirdBody(kind as BirdKind, matter);

/** Oiseaux : chacun son arbre. Ils viennent picorer à son pied, et s'envolent dès qu'on approche. */
export class Birds {
  readonly group = new THREE.Group();
  onFlee: () => void = () => {};
  /** `perch` : mangeoire où l'oiseau picore, ou null s'il est au pied d'un arbre. */
  onPeck: (animal: Animal, species: Species | Tree, at: THREE.Vector3, perch: number | null) => void = () => {};
  private birds: Bird[] = [];

  constructor(private groundAt: (x: number, z: number) => number) {
    const matter = styledMaterial({ grain: 0.07, matter: 'poil', px: 90 });
    for (const kind of BIRDS) for (let i = 0; i < 4; i++) {
      const body = createBird(kind, matter), { group } = body;
      group.visible = false;
      this.group.add(group);
      this.birds.push({
        kind, key: `${kind}-${i}`, scale: SIZE[kind as BirdKind], position: group.position, group, body, state: 'absent', timer: 3 + i * 5 + Math.random() * 3,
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
        // Il freine des ailes et tend les pattes juste avant de toucher.
        bird.body.pose(dt, { fly: t < 0.97 ? 1 : 0, power: this.gust(bird, time, t > 0.6), brake: smoothstep(0.66, 0.9, t) });
        if (t >= 1) {
          bird.state = 'sol';
          bird.timer = bird.perch !== null ? 35 + Math.random() * 30 : 9 + Math.random() * 12;
          bird.peck = 0.9;
        }
        return;
      }
      if (bird.state === 'fuite') {
        const t = 1 - bird.timer / 2.4;
        group.position.addScaledVector(bird.from, dt * (3.5 + t * 7));
        group.position.y += dt * (2.2 + t * 4);
        this.face(bird, bird.from.x, bird.from.z, dt);
        bird.body.pose(dt, { fly: 1, power: this.gust(bird, time, t < 0.45) });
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
      const scare = threat.calm ? 0 : (threat.speed > 4 ? 8.5 : threat.scented ? 2.4 : 6) * (bird.perch === null ? 1 : threat.speed > 4 ? 0.4 : threat.speed > 2.5 ? 0.25 : 0);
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
        const settled = bird.perch !== null, mood = Math.random();
        if (mood < 0.1) {
          bird.peck = 2.1;
          bird.body.sing();
        } else if (mood < 0.17) {
          bird.peck = 1.4;
          bird.body.ruffle();
        } else if (Math.random() < (settled ? 0.85 : 0.55)) {
          bird.peck = settled ? 2.4 + Math.random() * 2.6 : 1.3 + Math.random();
          bird.body.peck();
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
      group.position.y = (bird.perch === null ? this.groundAt(group.position.x, group.position.z) + STAND : bird.spot.y) + Math.sin(bird.hop * Math.PI) * 0.13;
      bird.body.pose(dt, { fly: 0, hop: bird.hop > 0 ? 1 - bird.hop : 0 });
    });
  }

  /** Garde l'oiseau au sol le temps de l'observer. */
  hold(key: string, seconds: number) {
    const bird = this.birds.find((b) => b.key === key);
    if (bird) bird.timer = Math.max(bird.timer, seconds);
  }

  private arriveOnPerch(bird: Bird, perch: Perch) {
    // Deux devant, un derrière : ils sont ronds, il leur faut de la place.
    const [x, z] = [[-0.19, 0.15], [0.19, 0.15], [0, -0.15]][this.birds.indexOf(bird) % 3];
    this.arrive(bird, { species: perch.species, at: perch.at });
    bird.perch = perch.index;
    bird.spot.copy(perch.at).add(new THREE.Vector3(x, 0, z));
  }

  private arrive(bird: Bird, plant: Flower) {
    const a = Math.random() * Math.PI * 2;
    const gap = isTree(plant.species) ? 1.1 + Math.random() * 0.9 : 0.7;
    bird.spot.set(plant.at.x + Math.cos(a) * gap, 0, plant.at.z + Math.sin(a) * gap);
    bird.spot.y = this.groundAt(bird.spot.x, bird.spot.z) + STAND;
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

  /** Quelques coups d'ailes, puis il se laisse porter. `hard` : il bat sans relâche. */
  private gust(bird: Bird, time: number, hard: boolean) {
    return hard ? 1 : smoothstep(-0.4, 0.3, Math.sin(time * 6 + bird.seed));
  }
}

// --- Hérivis ---------------------------------------------------------------

export const createHedgehog = () => new HedgehogBody(styledMaterial({ grain: 0.08, matter: 'poil', px: 90 }));

/** Un hérivis sort le soir, d'arbre en arbre. Effrayé, il se met en boule ; au calme, il repart. */
export class Hedgehog implements Creature {
  readonly kind = 'herisson';
  readonly key = 'herisson-0';
  readonly group: THREE.Group;
  readonly position: THREE.Vector3;
  private body = createHedgehog();
  private target = new THREE.Vector3();
  private rest = 20;
  /** Temps qu'il reste roulé en boule. */
  curled = 0;
  private shown = 0;

  constructor(private groundAt: (x: number, z: number) => number) {
    this.group = this.body.group;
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
    const { group, position } = this;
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
    const gap = Math.hypot(this.target.x - position.x, this.target.z - position.z);
    const ball = this.curled > 0, moving = !ball && gap > 0.15;
    if (moving) {
      const dx = (this.target.x - position.x) / gap, dz = (this.target.z - position.z) / gap;
      position.x += dx * dt * 0.55;
      position.z += dz * dt * 0.55;
      group.rotation.y = dampAngle(group.rotation.y, Math.atan2(dx, dz), 5, dt);
    } else if (!ball) {
      if ((this.rest -= dt) <= 0 && near.length) {
        this.rest = 3 + Math.random() * 6;
        const tree = near[Math.floor(Math.random() * near.length)], a = Math.random() * 6.283;
        this.target.set(tree.at.x + Math.cos(a) * 1.2, 0, tree.at.z + Math.sin(a) * 1.2);
      }
    }
    // Rassuré, il ressort d'abord le nez. Arrêté, il fouille les feuilles, puis il écoute.
    this.body.pose(dt, { speed: moving ? 0.45 : 0, ball, peek: ball && this.curled < 1.9, dig: !moving && Math.sin(time * 0.8) > -0.35 });
    position.y = this.groundAt(position.x, position.z);
  }
}
