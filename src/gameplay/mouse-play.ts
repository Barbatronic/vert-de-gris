import * as THREE from 'three';
import { clamp } from '@shared/math';
import { Input } from '@shared/input';
import { Point } from '@shared/path-grid';
import { Companion } from '../actors/companion';
import { Player } from '../actors/player';
import { GIANTS } from '../world/clearing';
import { World } from '../world/world';
import type { Relic } from '../world/scenery';
import { ITEMS } from './inventory';
import type { Pointer } from '../cursors';
import type { Soil } from './eco';
import { MAX_BEDS } from './progress';
import { Gameplay, REACH, Target } from './gameplay';

/** Distance à l'écran, en fraction de la hauteur, pour attraper un objet à la souris. */
const GRAB = 0.055, GRAB_COMPANION = 0.05;
const RUN_FROM = 7;
/** D'aussi loin, un géant se laisse encore viser. */
const GIANT_FAR = 32;
/** Autour du centre de son coffre, c'est le coffre qu'on vise. */
const HATCH_RADIUS = 0.72;
/** Secondes à rester sur un vestige avant que la malle en parle. */
const LINGER = 1.4;
const REFUSED: Record<Exclude<Soil, 'ok'>, string> = {
  exil: "Pas adaptée à ce biome. À la lisière, peut-être",
  souche: "Au pied d'un arbre seulement",
  sec: 'Terre trop sèche : plus près du vert',
  plante: 'Trop près d\'une plante',
  butte: 'Trop près d\'une butte',
  obstacle: 'Rien ne peut tenir ici',
  limite: `Déjà ${MAX_BEDS} buttes : c'est le maximum. Une butte vide disparaît en trois jours`,
  eau: 'Cette graine veut le bord de l\'eau',
};

/** Souris : tout au clic gauche ; gauche pour agir et droit pour marcher ; ou l'inverse. */
export type Clicks = 'un' | 'deux' | 'inverse';

type Hover = { kind: 'target'; target: Target } | { kind: 'companion' } | { kind: 'giant' } | { kind: 'self' } | { kind: 'page' } | null;

/**
 * Jouer au clic : au sol pour marcher, sur un objet pour y aller et agir,
 * sur la malle pour l'ouvrir. Glisser tourne la caméra (géré par `Input`).
 */
export class MousePlay {
  hover: Hover = null;
  clicks: Clicks = 'un';
  private overScene = false;
  /** Direction et saut voulus pour cette image. */
  readonly walk = { x: 0, z: 0, run: false, jump: false };

  private route: Point[] = [];
  private goal: string | null = null;
  private placing = false;
  /** Réponse du sol sous le curseur, quand on tient de quoi agir dessus. */
  private soil: Soil | null = null;
  private direct = false;
  private stuck = 0;
  private reach = 1;
  private last = new THREE.Vector3();
  private ray = new THREE.Raycaster();
  private probe = new THREE.Vector3();

  /** Vestige sous le curseur, et depuis combien de temps. */
  private relic: Relic | null = null;
  private lingered = 0;
  private told = false;

  constructor(private world: World, private player: Player, private companion: Companion, private gameplay: Gameplay, private camera: THREE.PerspectiveCamera) {}

  /** Objet vers lequel il marche. */
  get pursued(): THREE.Vector3 | null {
    return (this.goal && this.gameplay.targets().find((t) => t.key === this.goal)?.at) || null;
  }

  get active() {
    return this.route.length > 0;
  }

  stop() {
    this.route = [];
    this.goal = null;
    this.placing = false;
    this.gameplay.destination = null;
    Object.assign(this.walk, { x: 0, z: 0, run: false, jump: false });
  }

  update(dt: number, input: Input) {
    const { pointer } = input;
    if (this.gameplay.reading || !this.gameplay.awake || this.gameplay.rising !== null || this.gameplay.scope) {
      this.hover = null;
      input.take('click');
      input.take('hold');
      input.take('aside');
      this.stop();
      return;
    }
    // Le clavier et la manette reprennent toujours la main.
    if (Math.hypot(input.move.x, input.move.y) > 0.1) this.stop();
    this.overScene = pointer.over;
    // Assis, seul le géant qui appelle se laisse viser.
    const seated = this.player.sitting && !this.gameplay.calling;
    this.hover = pointer.over && !pointer.turning ? (seated ? this.page(pointer.x, pointer.y) : this.find(pointer.x, pointer.y)) : null;

    this.reach = input.usingTouch ? 1.45 : 1;
    this.linger(dt, pointer.over && !pointer.turning && (!this.hover || (this.hover.kind === 'target' && this.hover.target.key.startsWith('energie-'))) && !input.usingTouch ? this.relicAt(pointer.x, pointer.y) : null);
    // Au doigt, le pointeur a déjà quitté la scène quand l'appui est lu.
    if (input.take('click')) {
      this.hover = seated ? this.page(pointer.x, pointer.y) : this.find(pointer.x, pointer.y);
      if (this.hover?.kind === 'page') return this.gameplay.act();
      if (this.clicks === 'inverse' && !input.usingTouch) this.stroll(pointer.x, pointer.y);
      else this.click(pointer.x, pointer.y);
    }
    if (input.take('hold') && !this.player.sitting) {
      this.hover = this.find(pointer.x, pointer.y);
      this.hold(pointer.x, pointer.y);
    }
    if (input.take('aside') && this.clicks !== 'un') {
      if (this.clicks === 'deux') this.stroll(pointer.x, pointer.y);
      else this.click(pointer.x, pointer.y);
    }
    // Le doigt n'a pas de clic droit : au toucher, rien ne change.
    this.direct = this.clicks !== 'un' && !input.usingTouch;
    this.gameplay.pressure = pointer.held;
    this.gameplay.byMouse = input.usingMouse;
    this.survey(pointer.x, pointer.y);
    this.follow(dt);
  }

  /** Le curseur reste un moment sur un vestige : la malle raconte (idée de Barbatronic). Une phrase à chaque fois qu'on y revient. */
  private linger(dt: number, relic: Relic | null) {
    if (relic !== this.relic) {
      this.lingered = 0;
      this.told = false;
    }
    this.relic = relic;
    if (!relic || this.told || (this.lingered += dt) < LINGER) return;
    this.told = this.gameplay.recall(relic.topic);
  }

  /** Le vestige le plus proche sous le curseur, là où on le voit encore bien. */
  private relicAt(x: number, y: number): Relic | null {
    const { position, aspect, fov } = this.camera, tall = 2 * Math.tan((fov * Math.PI) / 360);
    let best: Relic | null = null, near = 30;
    for (const r of this.world.relics) {
      const far = Math.hypot(r.x - position.x, r.z - position.z);
      if (far >= near) continue;
      const foot = this.probe.set(r.x, r.y, r.z).project(this.camera);
      if (foot.z > 1) continue;
      const fx = (foot.x * 0.5 + 0.5) * aspect, fy = 0.5 - foot.y * 0.5, top = this.probe.set(r.x, r.y + r.h, r.z).project(this.camera);
      const dx = (top.x * 0.5 + 0.5) * aspect - fx, dy = 0.5 - top.y * 0.5 - fy, k = clamp(((x * aspect - fx) * dx + (y - fy) * dy) / (dx * dx + dy * dy));
      if (Math.hypot(x * aspect - fx - dx * k, y - fy - dy * k) > r.r / far / tall) continue;
      best = r;
      near = far;
    }
    return best;
  }

  /** Sa page, sur ses genoux : on y prend le crayon. */
  private page(x: number, y: number): Hover {
    if (!this.gameplay.pencilFree && !this.gameplay.finished) return null;
    this.player.pageAt(this.probe).project(this.camera);
    const d = Math.hypot((this.probe.x * 0.5 + 0.5 - x) * this.camera.aspect, 0.5 - this.probe.y * 0.5 - y);
    return d < 0.13 * this.reach ? { kind: 'page' } : null;
  }

  /** Regarde ce que le sol permet sous le curseur, et trace les cercles. */
  private survey(x: number, y: number) {
    this.soil = null;
    const at = this.armed && !this.hover && this.overScene && !this.player.sitting ? this.ground(x, y) : null;
    if (at) {
      this.soil = this.gameplay.verdict(at.x, at.z);
      this.gameplay.zoneView = this.gameplay.outline(at.x, at.z, this.soil);
    } else this.gameplay.zoneView = null;
    this.gameplay.pointed = this.hover?.kind === 'target' ? this.hover.target : null;
  }

  /** Forme du curseur : ce que l'on peut faire ici. */
  get cursor(): Pointer {
    const { hover, gameplay } = this;
    if (hover?.kind === 'giant') return 'oeil';
    if (hover?.kind === 'companion') return 'malle';
    if (hover?.kind === 'self') return 'assis';
    if (hover?.kind === 'page') return this.gameplay.finished ? 'oeil' : 'crayon';
    if (hover?.kind === 'target') return hover.target.cursor;
    if (this.soil === null) return 'marche';
    return this.soil !== 'ok' ? 'non' : gameplay.sowing ? 'graine' : gameplay.digging ? 'houe' : 'poser';
  }

  /** Appui maintenu : prélever, semer ou poser. Tout ce qui change la prairie passe par là. */
  private hold(x: number, y: number) {
    if (this.hover?.kind === 'target') {
      const { at, key, held } = this.hover.target;
      this.stop();
      this.goTo(at, held?.key ?? key);
    } else if (!this.hover) this.walkTo(x, y, true);
  }

  /** Seul le coffre garde l'anneau : ailleurs, le contour ou le lavis montrent l'appui. */
  get ringed(): boolean {
    return this.holdable && this.hover?.kind === 'target' && this.hover.target.key === 'nourrir';
  }

  /** L'appui maintenu ferait-il quelque chose ici ? Sert à dessiner l'anneau autour du curseur. */
  get holdable(): boolean {
    if (this.player.sitting || this.gameplay.reading) return false;
    return this.hover ? this.hover.kind === 'target' && (this.hover.target.takes || !!this.hover.target.held) : this.soil === 'ok';
  }

  /** Tient-on de quoi agir sur le sol ? */
  private get armed() {
    return this.gameplay.placeable !== null || this.gameplay.sowing !== null || this.gameplay.digging;
  }

  /** Clic de marche : on y va, sans rien faire en arrivant. */
  private stroll(x: number, y: number) {
    this.stop();
    if (this.player.sitting) {
      if (!['peint', 'bricole', 'repose', 'rencontre'].includes(this.gameplay.seated)) this.player.sitting = false;
      return;
    }
    if (this.hover?.kind === 'target') this.goTo(this.hover.target.at, null);
    else this.walkTo(x, y);
  }

  /** Ce geste-là demande quand même d'appuyer : démonter, ou nourrir la lanterne au lieu d'ouvrir la malle. */
  private guarded(target: Target) {
    return !this.direct || !!target.slow || target.key === 'nourrir';
  }

  private click(x: number, y: number) {
    this.stop();
    const hover = this.hover;
    if (hover?.kind === 'self' && this.gameplay.hasSpyglass && !this.player.sitting) return this.gameplay.openScope('longuevue', null, undefined, Math.atan2(this.player.position.x - this.camera.position.x, this.player.position.z - this.camera.position.z));
    if (hover?.kind === 'self') return this.gameplay.sit(Math.atan2(this.player.position.x - this.camera.position.x, this.player.position.z - this.camera.position.z));
    if (hover?.kind === 'giant') return this.approachGiant();
    if (this.player.sitting) {
      // Un clic de travers n'interrompt pas la peinture.
      if (!['peint', 'bricole', 'repose', 'rencontre'].includes(this.gameplay.seated)) this.player.sitting = false;
      return;
    }
    if (hover?.kind === 'companion' || (hover?.kind === 'target' && hover.target.key === 'nourrir')) {
      if (this.gameplay.cutOff) this.goTo(this.companion.position, null);
      else this.gameplay.openBag();
    }
    // Un simple clic s'approche ; prélever demande d'appuyer.
    else if (hover?.kind === 'target' && hover.target.takes && this.guarded(hover.target)) this.goTo(hover.target.at, null);
    else if (hover?.kind === 'target') this.goTo(hover.target.at, hover.target.key);
    // Au clic d'action, le sol ne reçoit que ce qu'on tient : graine, houe ou objet à poser.
    else if (!this.direct) this.walkTo(x, y);
    else if (this.armed && this.soil === 'ok') this.walkTo(x, y, true);
  }

  private walkTo(x: number, y: number, placing = false) {
    const at = this.ground(x, y);
    if (!at) return;
    this.goTo(at, null);
    // Mangeoire, gîte ou graine en main : l'appui dit où.
    this.placing = placing && this.armed;
    // Le repère se pose là où il ira vraiment, même si le clic visait l'étang ou un mur.
    const end = this.route[this.route.length - 1];
    at.set(end.x, this.world.floorAt(end.x, end.z, at.y + 0.3), end.z);
    this.gameplay.destination = at.clone().setY(at.y + 0.45);
    this.gameplay.markClick(at);
  }

  /** Se lève s'il le faut, marche jusqu'au pied du géant, et l'écoute. */
  approachGiant() {
    this.stop();
    this.player.sitting = false;
    this.goTo(this.gameplay.camp.hatchFoot, 'geant');
  }

  private goTo(at: Point, key: string | null) {
    const p = this.player.position;
    this.goal = key;
    this.route = this.world.paths.find(p, at);
    if (!this.route.length) this.route = [{ x: at.x, z: at.z }];
    const end = this.route[this.route.length - 1];
    this.walk.run = Math.hypot(end.x - p.x, end.z - p.z) > RUN_FROM;
    this.stuck = 0;
  }

  private follow(dt: number) {
    Object.assign(this.walk, { x: 0, z: 0, jump: false });
    if ((!this.route.length && !this.goal) || this.player.busy) return;
    const p = this.player.position;

    if (this.goal) {
      // L'objet a pu disparaître, ou l'arroseur se déplacer, pendant le trajet.
      const target = this.gameplay.targets().find((t) => t.key === this.goal);
      if (!target) return this.stop();
      const close = Math.hypot(target.at.x - p.x, target.at.z - p.z) < (target.stand ?? REACH - 0.25 + target.extra);
      if (target.far || (close && this.player.grounded && target.ready())) {
        this.stop();
        this.gameplay.perform(target);
        return;
      }
    }

    if (!this.route.length) {
      // Arrivé en plein saut : l'action se fait en retombant.
      this.stuck += dt;
      if (this.stuck > 0.9) this.stop();
      return;
    }

    if (this.placing && this.route.length === 1 && Math.hypot(this.route[0].x - p.x, this.route[0].z - p.z) < 1.15) {
      const at = this.route[0];
      this.stop();
      this.gameplay.useHere(at.x, at.z);
      return;
    }
    const next = this.route[0];
    const dx = next.x - p.x, dz = next.z - p.z, d = Math.hypot(dx, dz);
    if (d < (this.route.length > 1 ? 0.35 : 0.16)) {
      this.route.shift();
      this.stuck = 0;
      if (!this.route.length && !this.goal) this.stop();
      return;
    }
    const slow = this.route.length === 1 ? Math.min(1, d / 0.7 + 0.25) : 1;
    this.walk.x = (dx / d) * slow;
    this.walk.z = (dz / d) * slow;
    // Marche trop haute devant : il saute tout seul.
    this.walk.jump = this.player.grounded && this.world.ledgeAhead(p, dx / d, dz / d);

    this.stuck = this.last.distanceTo(p) < dt * 0.5 ? this.stuck + dt : Math.max(0, this.stuck - dt);
    this.last.copy(p);
    if (this.stuck > 0.9) this.stop();
  }

  /** Objet sous le curseur, avec une marge confortable. */
  private find(x: number, y: number): Hover {
    let best: Hover = null, score = 1, front = Infinity;
    const test = (at: THREE.Vector3, lift: number, grab: number, hover: Hover) => {
      this.probe.copy(at).y += lift;
      const depth = this.probe.distanceTo(this.camera.position);
      // Ce qui est dans le dos de la caméra se projette quand même à l'écran.
      if (this.probe.project(this.camera).z > 1) return;
      const d = Math.hypot((this.probe.x * 0.5 + 0.5 - x) * this.camera.aspect, 0.5 - this.probe.y * 0.5 - y);
      const s = d / (grab * this.reach * Math.min(1.5, Math.max(0.7, 24 / depth)));
      if (s < score) {
        score = s;
        best = hover;
        front = depth;
      }
    };
    for (const target of this.gameplay.targets()) if (!target.second) test(target.at, target.lift, GRAB * target.grab, { kind: 'target', target });
    // Quand le géant appelle, son visage se laisse viser même un peu à côté.
    const { face } = this.world.sleeper;
    if (!best && this.gameplay.calling) test(face, 0, GRAB * 3.4, { kind: 'giant' });
    const giant = this.giantAt(x, y);
    if (this.player.sitting) return giant?.hover.kind === 'giant' ? giant.hover : best && (best as { kind: string }).kind === 'giant' ? best : null;
    // Le coffre passe après tout le reste : il ne doit jamais gêner un geste.
    if (!best) test(this.companion.position, 0.7, GRAB_COMPANION, { kind: 'companion' });
    // Lui-même, seulement à l'arrêt : sinon on s'assoirait en voulant marcher.
    const { velocity } = this.player;
    if (!this.route.length && !this.player.sitting && Math.hypot(velocity.x, velocity.z) < 0.3) test(this.player.position, 0.6, GRAB * 0.75, { kind: 'self' });
    // Tout le corps du géant compte (demande de Barbatronic), sauf si quelque chose se trouve devant lui. Son coffre, lui, ne déborde plus sur son ventre.
    const over = best as Hover, his = over?.kind === 'target' && /^(trappe|geant)/.test(over.target.key);
    return giant && (!best || his || front > giant.depth - 0.4) ? giant.hover : best;
  }

  /** Le géant sous le curseur : sur son coffre, on vise le coffre ; partout ailleurs, on lui parle. */
  private giantAt(x: number, y: number): { hover: NonNullable<Hover>; depth: number } | null {
    this.ray.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), this.camera);
    const p = this.player.position;
    for (const [i, { id, x: gx, z: gz }] of GIANTS.entries()) {
      if (Math.hypot(gx - p.x, gz - p.z) > GIANT_FAR) continue;
      const hit = this.ray.intersectObjects(this.world.giants[i].body, false)[0];
      if (!hit) continue;
      const at = (key: string) => this.gameplay.targets().find((t) => t.key === key), { camp } = this.gameplay;
      const mouth = i ? camp.far.get(id)!.mouth : camp.hatchMouth, chest = at(i ? `trappe-${id}` : 'trappe');
      if (chest && hit.point.distanceTo(mouth) < HATCH_RADIUS + 0.4 && this.ray.ray.distanceToPoint(mouth) < HATCH_RADIUS) return { hover: { kind: 'target', target: chest }, depth: hit.distance };
      const far = i ? at(`geant-${id}`) : null;
      if (i && !far) return null;
      return { hover: far ? { kind: 'target', target: far } : { kind: 'giant' }, depth: hit.distance };
    }
    return null;
  }

  /** Texte de l'action sous le curseur. */
  get label(): string {
    if (this.hover?.kind === 'giant') return 'Écouter le géant';
    if (this.hover?.kind === 'companion') return this.gameplay.asleep ? 'Elle dort. Il lui faut une diodelle, ou le jour' : this.gameplay.progress.lamp < 0.3 && !this.gameplay.progress.lantern[0] ? 'Ouvrir la malle (sa lanterne baisse)' : 'Ouvrir la malle';
    if (this.hover?.kind === 'self') return this.gameplay.hasSpyglass && !this.player.sitting ? 'Regarder dans la longue-vue' : "S'asseoir et regarder";
    if (this.hover?.kind === 'target') {
      const { target } = this.hover, { label, held, note } = target, more = held ? `\nMaintenir : ${held.label}` : note ? `\n${note}` : '';
      return (held ? `Clic : ${label}` : !target.takes ? label : this.guarded(target) ? `Maintenir : ${label}` : label[0].toUpperCase() + label.slice(1)) + more;
    }
    const { placeable, sowing, digging } = this.gameplay;
    if (this.route.length || !this.overScene || this.soil === null) return '';
    if (this.soil !== 'ok') return REFUSED[this.soil];
    const what = sowing ? `semer ${sowing} ici` : digging ? 'creuser une butte ici' : `poser ${ITEMS[placeable!].name.toLowerCase()} ici`;
    return this.direct ? what[0].toUpperCase() + what.slice(1) : `Maintenir : ${what}`;
  }

  /** Point du terrain sous le curseur. */
  private ground(x: number, y: number): THREE.Vector3 | null {
    this.ray.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), this.camera);
    const { origin, direction } = this.ray.ray;
    const at = new THREE.Vector3();
    let near = 2;
    for (let t = 2; t < 110; t += 0.6) {
      at.copy(origin).addScaledVector(direction, t);
      if (at.y > this.world.floorAt(at.x, at.z, at.y + 0.3)) {
        near = t;
        continue;
      }
      let far = t;
      for (let i = 0; i < 8; i++) {
        const mid = (near + far) / 2;
        at.copy(origin).addScaledVector(direction, mid);
        if (at.y > this.world.floorAt(at.x, at.z, at.y + 0.3)) near = mid;
        else far = mid;
      }
      return at;
    }
    return null;
  }
}
