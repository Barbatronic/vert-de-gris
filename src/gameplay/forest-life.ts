import * as THREE from 'three';
import { clamp, damp, dampAngle } from '@shared/math';
import { FoxBody, type Mood } from '../actors/fox';
import { OwlBody } from '../actors/owl';
import { SquirrelBody } from '../actors/squirrel';
import { StagBody } from '../actors/stag';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import type { Snag } from '../world/scenery';
import type { Animal } from './bestiary';
import type { Creature, Threat } from './fauna';

const matter = () => styledMaterial({ grain: 0.13, matter: 'poil', px: 90 });

// --- Modèles -----------------------------------------------------------------

/** Fin et roux, une queue plus grande que lui. */
export const createSquirrel = () => new SquirrelBody(matter());

/** Un œuf de plumes, deux aigrettes et de très grands yeux. */
export const createOwl = () => new OwlBody(matter());

/** Couleur de rouille, chaussettes de suie. */
export const createFox = () => new FoxBody(matter());

/** Un cerf, tout simplement. */
export const createStag = () => new StagBody(matter());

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
  /** Une fois sur deux, il a gardé quelque chose à grignoter. */
  private hungry = false;
  private home: { x: number; z: number } | null = null;
  onBury: (at: THREE.Vector3) => void = () => {};

  constructor(ground: Ground, private body: SquirrelBody, readonly key: string) {
    super(body.group, ground, 1.35);
    body.group.rotation.order = 'YXZ';
  }

  update(dt: number, _time: number, wood: Wood, threat: Threat) {
    const out = wood.share > 0.4 && atmosphere.uNight.value < 0.6 && atmosphere.uRain.value < 0.7, { group, position, body } = this;
    if (!group.visible) {
      if ((this.rest -= dt) > 0 || !out) return;
      const tree = any(wood.trees.filter((t) => flat(t, threat.at) > 7 && flat(t, threat.at) < 17));
      this.rest = 3;
      if (!tree) return;
      this.home = tree;
      this.climb = 0;
      this.appear(tree.x + 0.7, tree.z);
    }
    const range = flat(position, threat.at), scared = !threat.calm && range < (threat.speed > 3.6 ? 10 : threat.speed > 1 ? 6.5 : 0);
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
      // Au pied du tronc, puis droit vers le haut, le ventre contre l'écorce.
      const high = flat(this.goal, position) <= 0.5 || this.climb > 0.02;
      if (!high) this.walk(dt, 5.2);
      else {
        this.climb += dt * 2.6;
        const x = position.x - this.goal.x, z = position.z - this.goal.z, d = Math.hypot(x, z) || 1, near = damp(d, 0.3, 12, dt) / d;
        position.set(this.goal.x + x * near, 0, this.goal.z + z * near);
        position.y = this.ground(position.x, position.z) + this.climb;
        group.rotation.y = dampAngle(group.rotation.y, Math.atan2(-x, -z), 16, dt);
        group.rotation.x = damp(group.rotation.x, -1.5, 16, dt);
      }
      body.pose(dt, (high ? 2.6 : 5.2) / this.scale, 'ecoute', high ? 1 : 0);
      return;
    }
    group.rotation.x = 0;
    const gap = this.walk(dt, 2.3), moving = gap > 0.15;
    // Il gratte la terre, puis il se redresse pour écouter, ou pour grignoter.
    body.pose(dt, moving ? 2.3 / this.scale : 0, this.rest > 2.2 ? 'gratte' : this.hungry ? 'grignote' : 'ecoute');
    if (!moving) {
      if ((this.rest -= dt) <= 0) {
        this.hungry = Math.random() < 0.5;
        this.rest = (this.hungry ? 5 : 3.5) + Math.random() * 4;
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

  constructor(ground: Ground, private body = createOwl()) {
    super(body.group, ground, 1.45);
  }

  update(dt: number, _time: number, wood: Wood, threat: Threat) {
    const out = wood.share > 0.4 && atmosphere.uNight.value > 0.45, { group, position, body } = this;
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
    // La nuit, ses yeux accrochent la moindre lumière.
    const night = atmosphere.uNight.value;
    body.iris.color.setRGB(0.85 + night * 0.45, 0.46 + night * 0.3, 0.07 + night * 0.06);
    if (this.flight < 1 && this.perch) {
      this.flight = Math.min(1, this.flight + dt / 2.6);
      const t = this.flight, s = t * t * (3 - 2 * t);
      position.set(this.from.x + (this.perch.x - this.from.x) * s, this.from.y + (this.perch.y - this.from.y) * s + Math.sin(t * Math.PI) * 1.6, this.from.z + (this.perch.z - this.from.z) * s);
      this.face(new THREE.Vector3(this.perch.x, 0, this.perch.z), dt, 5);
      body.pose(dt, 0, t < 0.93 ? 1 : 0);
      return;
    }
    // Trop près, trop vite : il change de tronc sans un bruit.
    if (!threat.calm && range < (threat.speed > 3.6 ? 3.5 : threat.speed > 1 ? 1.5 : 0)) {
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
      if (Math.random() < 0.09) {
        this.onHoot();
        body.hoot();
        this.wait = 2.2;
      } else if (Math.random() < 0.05) body.ruffle();
    }
    body.pose(dt, this.notch * (Math.PI / 4), 0);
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
    const range = flat(position, threat.at), chased = !threat.calm && range < (threat.speed > 3.6 ? 3.5 : threat.speed > 1 ? 1.5 : 0);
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
  private pace = 0;

  constructor(ground: Ground, private body = createStag()) {
    super(body.group, ground, 1.25);
    this.rest = 20;
  }

  update(dt: number, time: number, wood: Wood, threat: Threat) {
    const { uNight, uMist } = atmosphere, night = uNight.value, { group, position } = this;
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
    const moving = flat(this.goal, position) > 0.15, speed = this.leaving ? 3.6 : 0.8;
    this.pace = damp(this.pace, moving ? speed : 0, moving ? 1.8 : 4, dt);
    this.walk(dt, moving ? Math.max(0.2, this.pace) : 0);
    // Tantôt il broute, tantôt il relève la tête et regarde.
    const graze = !moving && Math.sin(time * 0.33) > 0.15;
    const way = Math.atan2(threat.at.x - position.x, threat.at.z - position.z) - group.rotation.y, yaw = Math.atan2(Math.sin(way), Math.cos(way));
    this.body.pose(dt, moving ? this.pace / this.scale : 0, graze ? 'broute' : 'debout', !moving && Math.abs(yaw) < 1.9 ? { yaw, pitch: 0.06 } : undefined);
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
