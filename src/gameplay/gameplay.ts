import { Mound } from './mound';
import { SHEETS, Subject, isAnimal, campTopics, keepCroquis, keepInside, oneOf } from './intro';
import { AILLEURS, COURANT, FIL, GEANTS, ROUTE, ATTENTE, CAMP, CUEILLIR, DANGER, DEJA_VU, DERNIERE, LAISSER, DEVINE, GEANT, MALLE, MONTRE, PLUS_TARD, RECONNAIT, REVEIL } from './voix';
import * as THREE from 'three';
import { clamp, damp } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { createRng } from '@shared/rng';
import { Companion } from '../actors/companion';
import { Player } from '../actors/player';
import type { Support } from '../actors/postures';
import { Audio } from '../audio';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import { CLEARING, GIANTS, Giant, PONDS, PYLONS, biomeAt, giantAt, homeland, pondAt } from '../world/clearing';
import { chronicle } from '../chronicle';
import { findClue, mark, nameOfKind } from './clues';
import { HEART, LogView } from '../world/log';
import { buildWreck } from '../world/wreck';
import { LOG, type Log, ageLogs, closeLog, logPoint, stageOf, stateOf, touchesLog } from './logs';
import { landingOn } from '../world/landing';
import { Beacons, PLACES, Place, isKnown } from '../world/beacons';
import { Camp } from '../world/camp';
import { World } from '../world/world';
import { HEATERS, LAST, OUTER, galeAt, northShare, northness } from '../world/north';
import { WALK_RADIUS } from '../world/terrain';
import { Zone, ZoneView } from '../world/zone';
import type { Pointer } from '../cursors';
import { Site, Soil, Plant as Wild, checkSow, roomAround, balanceOf, census, branchesLeft, breakBranch, falls, enrich, uproot, isTreeKind, lifeAt, ripe, sowAt, stepEco, snowbloom, canGrow, thirstOf, hedgeAt, inLee, HABITS } from './eco';
import { Handwork, Task } from '../actors/handwork';
import { Shavings } from './shavings';
import { Recipe, craft, hasRoom, rushOf } from './crafting';
import { ForestLife, Wood } from './forest-life';
import { Birds, Creature, Flower, Hedgehog, Home, Insects, Perch, Threat } from './fauna';
import { Animal, FAUNA, FOREST, animalInfo } from './bestiary';
import { PondLife } from './pond-life';
import { pictures } from '../settings';
import { keepPage, nextPage, tearPage } from './album';
import { nightAt } from '../render/day-cycle';
import { TREES, Tree, isTree, treeOfFruit } from './trees';
import { Bag, CHEST, FEEDER, FEEDER_SLOTS, FEEDER_STACK, HAND, ITEMS, Item, LAMP, TRUNK, Placeable, Slot, Stack, add, countOf, isPlaceable, onlyHand, palm, shift, split, stash, stow } from './inventory';
import { ADVICE, FULL, Link, Topic, nextAdvice, surveyOf, writeNotes } from './field-notes';
import {
  Part, Progress, Shelter, checkDig, dig, discover, oil, OILS_FROM, feedLamp, readiness, readyForMachines, underLight, eatSeed, burns, dozesAt, edible, foodIn, isFed, menuOf, refuel, RESERVE, fieldHealth, fitPart, harvest, isLost, isRepaired, isRipe, BED_DAYS, dryness, gritty, nextPart, pickPlant, pullTuft,
  REPAIR, currentOf, careOf, partsAtHand, kindInHand, missingFor, shakeFruit, FRUITS, BERRIES, pickBerries, pylonState, repairPylon, repairWheel, rainReturns, openHoard, wake, wokenBy,
  seedInHand, seedsInBag, sow, takeItem, takePart, tick, weather,
} from './progress';
import { SPECIES, SPECIES_NAMES, Species, fitsBed, infoOf, isBush, isMushroom } from './species';
import { Aura, Auras, Plant, Puffs, buildShelter, createItem, createPart, createPlant } from './things';
import { BREACH, VALVE } from '../world/dam';
import { DAM } from '../world/dam-place';
import { blizzardAt, chill, heaterAt } from './cold';
import { WORKS, allPower, canRestore, costOf, energyOf, fixedOf, flows, isFallen, nextAtDam, restore } from './energies';
import { Waterer } from './waterer';

/** Une chose avec laquelle on peut agir en ce moment. */
export interface Target {
  key: string;
  at: THREE.Vector3;
  /** Hauteur du milieu de l'objet, pour le viser à la souris. */
  lift: number;
  /** Portée en plus de la normale. */
  extra: number;
  /** Faux si le joueur n'est pas placé pour l'atteindre, par exemple trop bas. */
  ready: () => boolean;
  /** Se fait sans se pencher. */
  handsFree: boolean;
  /** Plante jamais observée : floue, et l'action consiste à la dessiner. */
  unknown: boolean;
  /** Ce que le clic va faire, écrit au-dessus du curseur. */
  label: string;
  /** Facilité à viser : moins de 1 pour les petites bêtes, qui ne doivent pas gêner. */
  grab: number;
  /** Se fait de loin, sans s'approcher. */
  far: boolean;
  /** Prélève quelque chose de vivant : à la souris, il faut maintenir l'appui. */
  takes: boolean;
  /** Forme du curseur au-dessus. */
  cursor: Pointer;
  /** Travail long, qu'on ne lance jamais d'un simple appui au clavier. */
  slow?: boolean;
  /** Second geste au même endroit : il faut garder E, le clic ou le doigt appuyé. */
  second?: boolean;
  /** Clé du second geste, et ce qu'il fait, écrit sous le premier. */
  held?: { key: string; label: string };
  /** Ligne de plus sous l'action. */
  note?: string;
  /** Distance où il s'arrête en venant, quand il faut du recul pour bien voir. */
  stand?: number;
  run: () => void;
}

export type Section = 'clairiere' | 'herbier' | 'bestiaire' | 'liens' | 'croquis';

/** Paroles affichées en bas de l'écran ; le jeu attend. */
export interface Talk { who: string; lines: readonly string[]; /** Dessin montré pendant les premières phrases. */ image?: string; giant: boolean; /** Quel géant parle ; sans précision, celui de la maison. */ from?: string; skippable?: boolean; /** Autre chose à faire que « Suivant ». */ choice?: { label: string; run: () => void }; /** Une vraie décision : deux boutons, et on ne ferme pas d'un clic à côté. Ici, le bouton qui renonce. */ refuse?: string; /** Ce que la caméra regarde de près. */ focus?: THREE.Vector3; done?: () => void }
/** Page blanche ouverte : une plante à dessiner, ou ce qu'on veut. */
export interface Desk { subject?: Subject; /** Dessin demandé par le géant. */ asked?: boolean; /** Plante qu'on vient de découvrir. */ found?: boolean }
/** Assis devant une inconnue : il regarde, puis la page se remplit. Tant qu'elle n'est pas finie, on peut prendre le crayon. */
/** `fini` : le dessin est posé sur ses genoux, et il reste assis tant qu'on veut. */
interface Sitting {
  kind: Subject; asked: boolean; heading: number; phase: 'regarde' | 'dessine' | 'bureau' | 'fini' | 'lit'; time: number;
  /** Déjà dans le carnet, et déjà lu ? */
  known?: boolean;
  /** Bête dessinée, et le verre qui sert à la vérifier. */
  creature?: Creature; tool?: Look['tool'];
  /** Coup d'œil en cours, en secondes, et combien il en a déjà donné. */
  glance: number; glances: number;
}
export interface NotebookView { /** On choisit un croquis à montrer au géant. */ show?: boolean; section?: Section; species?: Species; tree?: Tree; animal?: Animal; /** Il faut arracher une page. */ full?: boolean; fresh?: 'dessin' | 'paysage' }
/** Regard à travers un verre. Longue-vue : on vise où l'on veut. Loupe : on tourne autour de `at`. */
export interface Look { tool: 'longuevue' | 'loupe'; at: THREE.Vector3; yaw: number; pitch: number; /** 0 large, 1 tout près. */ zoom: number; /** Bête au milieu du verre. */ subject: Creature | null; /** Loupe : bête suivie, plutôt qu'un gîte. */ fixed: boolean; age: number }
interface Flight { mesh: THREE.Object3D; from: THREE.Vector3; to: () => THREE.Vector3; age: number; done: () => void }

export const REACH = 1.55;
/** Temps passé à dessiner une plante, en secondes. */
const SKETCH_SECONDS = 3.2;
/** De si loin, on voit qu'une machine peut être réparée. */
const MEND_SIGHT = 22;
/** Rencontre d'une plante : il regarde, trace au crayon, puis met la couleur. */
/** Moments du dessin où il relève les yeux vers la bête, et le temps d'un coup d'œil : lever le verre, regarder, le reposer. */
const GLANCES = [1.7, 4.6, 7.2], RAISE = 0.65, PEEK = 2.1, LOWER = 0.45;
const LOOK_SECONDS = 2.6, LINE_SECONDS = 5, WASH_SECONDS = 3.6;
/** Temps assis avant que la page de paysage soit finie. */
const SURVEY_SECONDS = 15, SETTLE_SECONDS = 1.3;
/** Heures où la ronce-voile rétracte ses épines. */
const THORNS_OPEN = [11, 14];
/** Secondes pour démonter une mangeoire ou un gîte. */
const DISMANTLE_SECONDS = 3;
/** Autour d'une butte, rien ne pousse de si près. */
const BED_CLEAR = 1.05;

const bounce = (t: number, long: number, high: number) => high * 4 * (t / long) * (1 - t / long);
const inBag = (i: number) => i < CHEST && i !== HAND;
const pickFrom = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
/** Distance au-delà de laquelle une plante ne réagit plus au curseur. */
const AWARE = 17;
/** La prairie avance par petits pas, en secondes. Un jour de jeu dure 12 minutes. */
const ECO_STEP = 0.5, DAY_SECONDS = 720, REST_PACE = 80, DUSK = 19.3;
/** Où les insectes se posent sur un tronc couché : de côté, en hauteur, le long. */
const NOOKS = [[0.06, 0.66, -0.55], [-0.12, 0.64, 0.1], [0.1, 0.65, 0.5], [-0.05, 0.66, 0.85]] as const;
/** Particules réservées aux plantes proches. */
const PLANT_AURAS = 26;

/** Relie les règles (`progress.ts`) au monde visible. Rien n'est écrit à l'écran. */
export class Gameplay {
  readonly group = new THREE.Group();
  readonly puffs = new Puffs();
  private shavings = new Shavings((x, z) => this.world.groundAt(x, z));
  /** Ce que la touche d'action ferait maintenant. */
  target: Target | null = null;
  /** La malle est ouverte : le personnage s'arrête, la souris range. */
  bagOpen = false;
  /** Le grand coffre du géant est ouvert avec la malle. */
  chestOpen = false;
  /** Mangeoire ouverte devant nous, si c'est elle qu'on remplit. */
  feederOpen: Shelter | null = null;
  private dusk = 24;
  /** Elle a encore son mot à dire sur la nuit qui vient. */
  private toBid = false;
  readonly camp: Camp;
  private beacons: Beacons;
  private zone: Zone;
  /** Ce que montrent les cercles au sol. */
  zoneView: ZoneView | null = null;
  /** Cible sous le curseur, et appui en cours de 0 à 1. */
  pointed: Target | null = null;
  pressure = 0;
  byMouse = false;
  /** Force du contour blanc. */
  outlined = 0;
  private nextCreak = 0;
  private drip = 0;
  private stiff = 0;
  private work: { recipe: Recipe; done: number; hands: Handwork } | null = null;
  /** Page ouverte du carnet, ou null. */
  notebook: NotebookView | null = null;
  /** Conversation en cours. */
  talk: Talk | null = null;
  /** Feuille de dessin ouverte. */
  desk: Desk | null = null;
  /** Faux tant que l'écran de départ couvre la scène. */
  awake = true;
  /** Au tout début, il dort encore dans la paume (-1), puis s'éveille : secondes écoulées. Null une fois levé. */
  rising: number | null = null;
  /** Le géant s'est réveillé à son tour. */
  private roused = false;
  private alone = 0;
  private upright = 0;
  private nextCensus = 60;
  private nextRoad = 40;
  private strayed = 0;
  /** Temps avant que la malle prenne la parole, au camp. */
  private welcome = 0;
  /** L'œil derrière la longue-vue ou la loupe. */
  scope: Look | null = null;
  /** Repos en cours : heures de jeu qu'il reste à laisser passer. */
  private restLeft = 0;
  private painting: { url: string; image: Blob; hour: number; sky: string } | null = null;
  /** Assis, la direction où porte le regard du joueur ; null debout. */
  outlook: number | null = null;
  private pageReady = false;
  private pageSeen = false;
  /** Temps passé à peindre ; null tant qu'il regarde seulement. */
  private brushwork: number | null = null;
  private finds: { id: string; item: Item; mesh: THREE.Object3D; at: THREE.Vector3 }[] = [];
  private shelters: { data: Shelter; group: THREE.Group; seeds: THREE.Mesh; at: THREE.Vector3 }[] = [];
  private windfall = 40;
  /** Arbre déjà poussé une fois : la seconde poussée vient toute seule. */
  private pushing: Wild | null = null;
  private dropping: { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; age: number; hits: number }[] = [];
  private trunks: { data: Log; view: LogView; at: THREE.Vector3; dust: number }[] = [];
  /** Tronc creux ouvert à côté de la malle. */
  logOpen: Log | null = null;
  /** Couvercle tout juste posé : il s'ouvre dès que ses mains sont libres. */
  private toName: Log | null = null;
  /** Tronc qu'on montre à la malle. */
  private eyed = { key: '', time: 0, told: false };
  private wrecking: { shelter: Gameplay['shelters'][number]; left: number; beat: number } | null = null;
  private ecoClock = 0;
  /** L'écosystème a changé : le décor doit suivre. */
  stale = true;
  private barren = 0;
  /** Temps pendant lequel l'endroit peint se signale même hors champ. */
  private pointing = 0;
  private auraSlots: { id: number; at: THREE.Vector3; power: number }[] = Array.from({ length: PLANT_AURAS }, () => ({ id: -1, at: new THREE.Vector3(), power: 0 }));
  private known: Target[] | null = null;
  private spots = new Map<number, THREE.Vector3>();
  private stung = 0;
  private hour = 12;
  /** Le jeu doit peindre la vue : le personnage vient de s'installer. */
  wantsPainting = false;
  /** Phrase du coffre, tant qu'elle est affichée. */
  speech: string | null = null;
  private speechLeft = 0;
  private quiet = 6;
  private refusals = 0;
  private sat = 0;
  /** Plante en train d'être dessinée ; `clarity` va de 0 à 1. */
  private session: Sitting | null = null;
  /** Les deux états d'une planche : au crayon, puis en couleur. */
  plates: (kind: Subject) => { pencil: string; color: string } = () => ({ pencil: '', color: '' });
  study: { at: THREE.Vector3; clarity: number; /** Trop grand pour s'en approcher. */ wide?: boolean } | null = null;
  /** Objet survolé à la souris : ses particules s'avivent. */
  hovered: THREE.Vector3 | null = null;
  /** Endroit où le joueur a cliqué, tant qu'il n'y est pas arrivé. */
  destination: THREE.Vector3 | null = null;
  /** Objet à mettre en avant à l'ouverture de la malle. */
  suggested: Item | null = null;
  private marker = new THREE.Vector3();

  private loot: { id: string; part: Part; mesh: THREE.Mesh; at: THREE.Vector3; needsHeight: number }[] = [];
  private ground: { mesh: THREE.Mesh; drop: Progress['dropped'][number] }[] = [];
  private auras: Auras;
  private heldItem: Item | null = null;
  private beds: { at: THREE.Vector3; mound: Mound; species: Species | null; plant: Plant | null }[] = [];
  private bedSpots: THREE.Vector3[] = [];
  /** Terre morte sous les pieds, de 0 à 1. */
  private dry = 0;
  private dozing = false;
  private insects = new Insects();
  private hedgehog: Hedgehog;
  private pondLife: PondLife;
  private forestLife: ForestLife;
  /** Part de vert de la forêt, comptée de temps en temps. */
  private woodCare = 0;
  private nextWood = 0;
  private nextPull = 0;
  private entered = '';
  private trunksNear: Wild[] = [];
  private capsNear: Wild[] = [];
  private nextPond = 3;
  /** Fleurs et arbres mûrs des environs, relevés plusieurs fois par seconde. */
  private around: { flowers: Flower[]; trees: Flower[]; wait: number } = { flowers: [], trees: [], wait: 0 };
  /** Pieds vivants par espèce. */
  private counts = new Map<string, number>();
  private birds: Birds;
  private nextScratch = 0;
  /** Mare qui attend encore ses premières gouttes. */
  private thirsty: string | null = null;
  /** La pluie revient ici pour la première fois : au ciel de jouer. */
  onRain: () => void = () => {};
  private waterer: Waterer;
  private flights: Flight[] = [];
  private falling: { group: THREE.Object3D; axis: THREE.Vector3; age: number; landed: boolean; /** Ce qu'il en restera au sol. */ log: Log | null }[] = [];
  private blight = 0;
  private splash = new THREE.Vector3();

  constructor(private world: World, private player: Player, private companion: Companion, private audio: Audio, readonly progress: Progress, pixel: number) {
    this.group.add(this.puffs.mesh, this.shavings.mesh);

    const palm = world.sleeper.palm;
    const spots: [string, Part, THREE.Vector3, number][] = [
      ['roue-etang', 'roue', this.onCrate(0), -Infinity],
      ['engrenage-main', 'engrenage', palm.clone().add(new THREE.Vector3(-0.35, 0.42, 0.35)), palm.y - 0.35],
      ['bobine-pylone', 'bobine', this.onCrate(1), -Infinity],
    ];
    for (const [id, part, at, needsHeight] of spots) {
      const mesh = createPart(part);
      mesh.position.copy(at);
      mesh.rotation.set(-0.15, 0.3, 0.12);
      mesh.scale.setScalar(1.5);
      this.loot.push({ id, part, mesh, at, needsHeight });
      this.group.add(mesh);
    }

    this.site.walls = world.site.walls;
    this.birds = new Birds((x, z) => world.groundAt(x, z));
    this.hedgehog = new Hedgehog((x, z) => world.groundAt(x, z));
    this.pondLife = new PondLife((x, z) => world.groundAt(x, z));
    this.forestLife = new ForestLife((x, z) => world.groundAt(x, z));
    this.forestLife.onHoot = () => audio.hoot();
    this.forestLife.onBury = (at) => this.bury(at);
    this.pondLife.prey = (near, reach) => this.insects.preyNear(near, reach);
    this.pondLife.onCroak = () => audio.croak();
    this.pondLife.onEat = (animal) => this.glimpse(animal);
    this.pondLife.onSplash = (at, big) => {
      if (at.distanceTo(player.position) < 16) audio.plop(big);
      this.puffs.emit(at.clone().setY(CLEARING.waterY + 0.05), '#dbe8ec', big ? 8 : 6, { size: 0.045, spread: 0.7, up: 1.6, gravity: 6, life: 0.6 });
    };
    this.insects.onFlee = () => this.advise('insecte');
    this.birds.onFlee = () => {
      audio.wings();
      this.advise('oiseau');
    };
    this.insects.onVisit = (animal, species, at) => this.witness(animal, species, at);
    this.birds.onPeck = (animal, species, at, perch) => {
      this.witness(animal, species, at);
      if (perch !== null && Math.random() < 0.06) this.feedBird(perch, species);
    };
    this.group.add(this.insects.group, this.birds.group, this.hedgehog.group, this.pondLife.group, this.forestLife.group);

    progress.beds.forEach((bed) => this.showBed(bed));

    this.waterer = new Waterer(world, this.puffs, this.bedSpots, CLEARING.garden.x + 3.1, CLEARING.garden.z - 1.5);
    this.group.add(this.waterer.group);
    this.auras = new Auras(pixel);
    this.group.add(this.auras.points);
    progress.dropped.forEach((drop) => this.showDrop(drop));
    progress.placed.forEach((shelter) => this.showShelter(shelter));
    progress.logs.forEach((log) => this.showLog(log));
    this.scatterFinds();
    this.camp = new Camp(world);
    this.group.add(this.camp.group);
    this.beacons = new Beacons(world);
    world.fill(0, progress.ponds);
    world.giants.forEach((sleeper, i) => (sleeper.dormant = i > 0 && !progress.eco.woken?.includes(GIANTS[i].id)));
    world.power.update(0, progress.places);
    this.zone = new Zone(world);
    this.group.add(this.beacons.group, this.zone.group);
    this.beacons.onCrackle = (at) => {
      const d = at.distanceTo(this.player.position);
      if (d > 26 || !this.awake) return;
      this.audio.crackle(1 - d / 26);
      this.puffs.emit(at, '#ffd98a', 5, { size: 0.028, spread: 0.9, up: 0.5, gravity: 4.5, life: 0.7 });
    };
    player.onCreak = () => audio.creak(Math.max(progress.rust, progress.grit * 0.8));
    this.waterer.onSave = (w) => chronicle.add(`L'arroseur sauve : ${nameOfKind(w.kind)} n° ${w.id} (${w.x.toFixed(0)}, ${w.z.toFixed(0)})`);
    world.grow(progress.eco);
    this.counts = census(progress.eco);
    world.showLife(progress.eco, 0);

    player.onRoll = (at, weight) => {
      this.puffs.emit(at, '#a08a66', weight > 0.7 ? 3 : 1, { size: 0.045 + weight * 0.03, spread: 0.45, up: 0.4 });
    };
    player.onJump = () => {
      audio.jump();
      companion.hopAlong();
      this.puffs.emit(player.position, '#a08a66', 5, { size: 0.08, spread: 1.1, up: 0.4 });
    };
    player.onLand = (impact) => {
      audio.step(0.8 + impact);
      this.puffs.emit(player.position, '#a08a66', 6 + Math.round(impact * 8), { size: 0.1, spread: 1.9, up: 0.5 });
    };
  }

  private showBed({ x, z }: { x: number; z: number }) {
    const i = this.beds.length, at = new THREE.Vector3(x, this.world.groundAt(x, z) + 0.02, z);
    const mound = new Mound(at, i * 1.3);
    this.group.add(mound.mesh);
    this.beds.push({ at, mound, species: null, plant: null });
    // Rien d'autre que la plante semée : l'herbe folle s'arrête au pied de la butte.
    const { eco, beds } = this.progress;
    eco.plants = eco.plants.filter((w) => w.kind !== 'herbe' || Math.hypot(w.x - x, w.z - z) > BED_CLEAR);
    this.world.terrain.mow(beds);
    this.stale = true;
    this.bedSpots.push(at);
  }

  /** Les buttes oubliées s'affaissent, puis disparaissent. */
  private settleBeds() {
    const { beds } = this.progress;
    // Jamais sous la main du joueur : une butte visée, ou en plein travail, attend encore un peu.
    if (this.player.busy && !this.player.sitting) return;
    if (this.hovered || [this.target, this.pointed].some((t) => t?.key.startsWith('butte-'))) return;
    for (let i = beds.length - 1; i >= 0; i--) {
      if (!isLost(beds[i])) continue;
      chronicle.add(`Butte ${i + 1} effacée : vide depuis ${BED_DAYS} jours`);
      const [view] = this.beds.splice(i, 1);
      view.mound.dispose();
      this.puffs.emit(view.at, '#7a5c40', 8, { size: 0.07, spread: 1, up: 0.5 });
      this.bedSpots.splice(i, 1);
      beds.splice(i, 1);
      this.world.terrain.mow(beds);
      this.waterer.forget();
      this.known = null;
      this.murmur('oubli');
    }
  }

  /** Rien ne prend tout seul au milieu d'une butte. */
  readonly site: Site = {
    free: (x, z, tree) => this.world.site.free(x, z, tree) && !touchesLog(this.progress.logs, x, z, tree ? 1.2 : 0.12) && this.progress.beds.every((b) => Math.hypot(b.x - x, b.z - z) > (tree ? 2.4 : BED_CLEAR)),
    shore: (x, z) => this.world.site.shore(x, z),
  };

  /** Ce que le compagnon a repéré : la pièce la plus proche, ou l'arroseur si tu as de quoi le réparer. */
  private spotted(): { at: THREE.Vector3; distance: number } | null {
    const p = this.player.position;
    const { machines, taken } = this.progress;
    const places = machines ? this.loot.filter((l) => !taken.includes(l.id)).map((l) => l.at) : [];
    if (machines && nextPart(this.progress)) places.push(this.waterer.position);
    // Il flaire aussi les pièces des pylônes, mais de tout près : à toi de chercher.
    for (const f of this.finds) if (f.item !== 'lentille' && !taken.includes(f.id) && Math.hypot(f.at.x - p.x, f.at.z - p.z) < 10) places.push(f.at);
    let best: { at: THREE.Vector3; distance: number } | null = null;
    for (const at of places) {
      const distance = Math.hypot(at.x - p.x, at.z - p.z);
      if (!best || distance < best.distance) best = { at, distance };
    }
    return best;
  }

  /** Objet assez proche pour l'intriguer : il le fixe et sautille. */
  get lure(): THREE.Vector3 | null {
    const spot = this.spotted();
    return spot && spot.distance < 7 ? spot.at : null;
  }

  // --- Le début : le géant parle, le temps attend ---

  /** Avant que le géant ait vu le dessin, rien ne pousse et rien ne meurt. */
  get frozen() {
    return this.progress.intro !== 'libre';
  }

  /** Le géant attend qu'on l'écoute : un signe flotte au-dessus de sa tête. */
  get calling() {
    return !this.reading && ((this.progress.intro === 'reveil' && this.roused) || this.progress.intro === 'montrer');
  }

  /** Laisse le temps de regarder autour de soi, puis le géant remue à son tour. */
  private rouse(dt: number) {
    if (this.roused || !this.awake || this.rising !== null || this.progress.intro !== 'reveil') return;
    this.alone += dt;
    if (!this.player.sitting) this.upright += dt;
    if (this.upright < 6 && this.alone < 30) return;
    this.roused = true;
    this.audio.heave();
  }

  /** La caméra cadre le géant et la main ouverte. */
  get cinema() {
    return !!this.talk?.giant;
  }

  say(talk: Talk) {
    this.speech = null;
    if (talk.giant) this.world.speaker = this.world.giants[Math.max(0, GIANTS.findIndex((g) => g.id === talk.from))];
    this.talk = talk;
  }

  /** Fin d'une conversation, ou « Passer ». */
  /** Le dernier pied d'une espèce : on ne le cueille pas sans y penser. */
  private lastOne(plant: Wild, at: THREE.Vector3, name: string, gather: () => void) {
    this.audio.worry();
    this.companion.shake();
    this.say({ who: this.progress.asleep ? 'Moi' : MALLE, lines: [DERNIERE(name)], giant: false, focus: at, refuse: LAISSER, choice: { label: CUEILLIR, run: () => {
      if (this.progress.eco.plants.includes(plant)) this.player.act(at, gather);
    } } });
  }

  /** L'autre réponse proposée pendant une conversation. */
  choose() {
    const { talk } = this;
    this.talk = null;
    talk?.choice?.run();
  }

  hush(skipped = false) {
    const { talk } = this;
    this.talk = null;
    if (skipped) this.progress.intro = 'libre';
    else talk?.done?.();
    if (talk?.skippable) this.player.sitting = false;
  }

  /** On s'adresse au géant : ce qu'il répond dépend de là où en est l'histoire. */
  hearGiant() {
    const { progress } = this;
    if (this.reading) return;
    if (progress.intro === 'reveil') return this.say({ who: GEANT, lines: REVEIL, giant: true, skippable: true, done: () => (progress.intro = 'dessiner') });
    if (progress.intro === 'dessiner') return this.say({ who: GEANT, lines: ATTENTE, giant: true });
    if (progress.intro === 'montrer') {
      return this.say({ who: GEANT, lines: MONTRE, image: progress.croquis[progress.croquis.length - 1]?.id ?? 'plante:lueur', giant: true, done: () => {
        progress.intro = 'libre';
        progress.healed.push('courant');
        this.quiet = 14;
      } });
    }
    // Partie commencée avant qu'il en parle : il le dit maintenant.
    if (!progress.healed.includes('courant') && !progress.places.some((id) => id.startsWith('pylone'))) {
      progress.healed.push('courant');
      return this.say({ who: GEANT, lines: COURANT, giant: true });
    }
    // Un autre géant s'est réveillé : il l'a senti dans le fil.
    const others = progress.eco.woken?.length ?? 0;
    if (others && !progress.healed.includes(`fil-${others}`)) {
      for (let n = 1; n <= others; n++) if (!progress.healed.includes(`fil-${n}`)) progress.healed.push(`fil-${n}`);
      return this.say({ who: GEANT, lines: FIL[Math.min(others, FIL.length) - 1], giant: true });
    }
    // La clairière tient toute seule : il montre la route, une fois.
    if (!progress.healed.includes('maison') && careOf(progress, GIANTS[0]) > 0.75 && balanceOf(progress.eco, progress.rules).total > 0.7) {
      progress.healed.push('maison');
      return this.say({ who: GEANT, lines: ROUTE, giant: true });
    }
    const said = progress.advice.geant ?? 0;
    progress.advice.geant = said + 1;
    this.say({ who: GEANT, lines: [PLUS_TARD[said % PLUS_TARD.length]], giant: true, ...(progress.croquis.length ? { choice: { label: 'Lui montrer un dessin', run: () => this.openNotebook({ section: 'croquis', show: true }) } } : {}) });
  }

  /** Les autres géants : endormis tant que leur dernier pylône est éteint. */
  private hearFar(giant: Giant) {
    const { progress } = this, voice = GEANTS[giant.id];
    if (this.reading || !voice) return;
    const healed = careOf(progress, giant) > 0.55, first = healed && !progress.healed.includes(giant.id);
    if (first) {
      progress.healed.push(giant.id);
      chronicle.add(`Biome repris : ${giant.id}`);
      return this.say({ who: voice.nom, lines: voice.repris, giant: true, from: giant.id, done: () => this.gift(giant, 0, 3) });
    }
    const said = progress.advice.geant ?? 0, list = healed ? voice.apres : voice.attente;
    progress.advice.geant = said + 1;
    this.say({ who: voice.nom, lines: [list[said % list.length]], giant: true, from: giant.id });
  }

  /** Il ouvre la main : quelques graines de sa fleur, et des fruits de son arbre. */
  private gift(giant: Giant, seeds: number, fruits: number) {
    const from = this.farFoot(giant).clone().setY(this.world.groundAt(giant.x, giant.z) + 2), { bag } = this.progress;
    const give = (item: Item, count: number) => {
      if (!count) return;
      const left = add(bag, item, count);
      if (left) this.layDown({ item, count: left });
      this.sendSeeds(item, from, count - left, 0);
    };
    if (giant.flower) give(SPECIES[giant.flower].seed, seeds);
    give(TREES[giant.tree].fruit, fruits);
  }

  /** Devant un géant, là où l'on s'arrête pour l'écouter. */
  private farFoot(giant: Giant) {
    return this.onGround(giant.x + Math.sin(giant.turn) * 5.4, giant.z + Math.cos(giant.turn) * 5.4, 0);
  }

  /** Il regarde un croquis et répond. On retient qu'il l'a vu : cela servira plus tard. */
  showGiant(id: string) {
    const { croquis } = this.progress, page = croquis.find((c) => c.id === id);
    if (!page) return;
    const seen = croquis.filter((c) => c.shown).length;
    const line = page.shown ? DEJA_VU[0] : page.subject ? RECONNAIT[seen % RECONNAIT.length](oneOf(page.subject)) : DEVINE[seen % DEVINE.length];
    page.shown = true;
    this.notebook = null;
    this.say({ who: GEANT, lines: [line], image: id, giant: true, ...(croquis.length > 1 ? { choice: { label: 'Lui en montrer un autre', run: () => this.openNotebook({ section: 'croquis', show: true }) } } : {}) });
  }

  /** Assis, n'importe où : la malle dit ce qu'elle voit. Un autre sujet à chaque fois. */
  askTrunk() {
    const { progress } = this;
    if (progress.asleep || this.reading) return;
    const topics = campTopics(progress), topic = topics[(progress.advice.camp ?? 0) % topics.length];
    progress.advice.camp = (progress.advice.camp ?? 0) + 1;
    this.say({ who: MALLE, lines: (this.home ? null : AILLEURS[topic]) ?? CAMP[topic], giant: false });
  }

  /** S'installe sur le banc. La première fois, la malle prend la parole. */
  private settle() {
    this.sit(this.camp.tentTurn, 'banc');
    if (!this.player.sitting) return;
    this.player.perch = this.camp.benchAt;
    this.welcome = this.progress.advice.camp ? 0 : 2.2;
  }

  /** Une feuille blanche. `subject` : la plante à regarder en dessinant. */
  openDesk(desk: Desk = {}) {
    this.notebook = null;
    this.desk = desk;
    this.audio.page();
  }

  /** Finalement, c'est le personnage qui dessine. */
  leaveDesk() {
    const { desk } = this;
    this.desk = null;
    // Finalement, c'est lui qui dessine, sous nos yeux.
    const s = this.session;
    if (s?.known) {
      s.phase = 'fini';
      this.player.showSketch(this.plates(s.kind).pencil, this.plates(s.kind).color, 1, 1);
    } else if (s) Object.assign(s, { phase: 'dessine', time: 0, glances: 0 });
    else if (desk?.subject && (desk.asked || desk.found)) this.record(desk.subject, desk.asked);
  }

  /** Dans le carnet, et la page s'ouvre. */
  private record(kind: Subject, asked = false) {
    this.learn(kind, asked);
    this.showPage(kind);
  }

  /** La page de ce qu'il vient de dessiner. Fermée, on le retrouve assis où il était. */
  private showPage(kind: Subject) {
    if (this.session) {
      const { pencil, color } = this.plates(kind);
      Object.assign(this.session, { phase: 'fini' });
      this.player.showSketch(pencil, color, 1, 1);
    }
    this.audio.page();
    this.notebook = isAnimal(kind) ? { section: 'bestiaire', animal: kind, fresh: 'dessin' } : { section: 'herbier', ...(isTree(kind) ? { tree: kind } : { species: kind }) };
  }

  /** La plante ou la bête entre dans le carnet, avec la planche du personnage ou le dessin du joueur. */
  private learn(kind: Subject, asked = false) {
    const { progress } = this;
    if (this.session) this.session.known = true;
    this.audio.pick(1);
    if (isAnimal(kind)) progress.bestiaire[kind] = 2;
    else if (isTree(kind)) {
      if (!progress.arbres.includes(kind)) progress.arbres.push(kind);
    } else if (asked) {
      discover(progress, kind);
      progress.intro = 'montrer';
    } else discover(progress, kind);
  }

  /**
   * Première rencontre : il s'assoit devant la plante et sort son carnet, page blanche.
   * Il se met à dessiner de lui-même ; si l'on prend le crayon, la page s'ouvre et la main est à nous.
   * Le dessin fini, il reste assis : on regarde, on lit la page, on dessine à son tour, ou on se relève.
   */
  private observe(kind: Species | Tree, at: THREE.Vector3, asked = false) {
    const { player } = this, p = player.position, wide = isTree(kind);
    const dx = p.x - at.x, dz = p.z - at.z, d = Math.hypot(dx, dz) || 1;
    // Là où il s'est arrêté, sans avoir le nez dessus, ni être dans un rocher.
    const far = wide ? clamp(d, 3.6, 7.5) : kind === 'olivis' ? clamp(d, 3, 3.8) : isBush(kind) ? clamp(d, 1.7, 2.1) : clamp(d, 1.25, 1.7);
    const spot = new THREE.Vector3(at.x + (dx / d) * far, 0, at.z + (dz / d) * far);
    this.world.resolve(spot, 0.3);
    spot.y = this.world.groundAt(spot.x, spot.z);
    this.begin(kind, at, spot, { asked });
  }

  /** Une bête : il s'assoit là où il est, elle ne bouge plus, et il la vérifie de temps en temps dans son verre. */
  private portray(creature: Creature, tool?: Look['tool']) {
    this.scope = null;
    this.speech = null;
    this.begin(creature.kind, creature.position, this.player.position.clone(), { creature, tool });
  }

  private begin(kind: Subject, at: THREE.Vector3, spot: THREE.Vector3, more: Partial<Sitting>) {
    const { player } = this, heading = Math.atan2(at.x - spot.x, at.z - spot.z);
    player.sit(heading);
    player.perch = spot;
    player.painting = true;
    this.brushwork = null;
    this.sat = 0;
    this.session = { kind, asked: false, heading, phase: 'regarde', time: 0, glance: 0, glances: 0, ...more };
    this.study = { at, clarity: 0, wide: true };
    this.audio.page();
  }

  /** Il lève son verre, vérifie un détail, et y retourne. Le dessin attend. */
  private glance(s: Sitting, dt: number) {
    const { creature, tool, glance } = s;
    if (!creature || !tool || glance <= 0) return;
    s.glance -= dt;
    const looking = s.glance < PEEK + LOWER && s.glance > LOWER;
    if (!looking) this.scope = null;
    else {
      const p = this.player.position, dx = creature.position.x - p.x, dz = creature.position.z - p.z, hung = tool === 'loupe' ? this.insects.viewOf(creature.key) : null;
      this.scope ??= { tool, at: creature.position, yaw: 0, pitch: 0, zoom: tool === 'loupe' ? 0.7 : 0.62, subject: creature, fixed: true, age: 0 };
      this.scope.yaw = hung ?? Math.atan2(dx, dz);
      this.scope.pitch = tool === 'longuevue' ? Math.atan2(creature.position.y + 0.15 - (p.y + 1.45), Math.hypot(dx, dz)) : hung === null ? -0.42 : -0.12;
    }
  }

  /** Est-ce lui qui regarde dans le verre, pendant qu'il dessine ? */
  get glancing() {
    return !!this.session && !!this.scope;
  }

  /** Où en est la rencontre. S'il se lève avant la fin, la plante reste inconnue. */
  private meet(dt: number, time: number) {
    const s = this.session;
    if (!s) return;
    if (!this.player.sitting) return this.rise();
    this.sat += dt;
    if (s.creature) this.detain(s.creature, 3);
    if (s.glance > 0) return this.glance(s, dt);
    s.time += dt;
    const sketch = this.plates(s.kind), draw = (line: number, wash: number) => this.player.showSketch(sketch.pencil, sketch.color, line, wash);
    if (s.phase === 'regarde') {
      draw(0, 0);
      if (s.time < LOOK_SECONDS) return;
      Object.assign(s, { phase: 'dessine', time: 0 });
    } else if (s.phase === 'dessine') {
      if (s.tool && s.time > (GLANCES[s.glances] ?? Infinity)) {
        s.glances++;
        s.glance = RAISE + PEEK + LOWER;
        this.player.peek(s.glance - 0.2);
      }
      const line = clamp(s.time / LINE_SECONDS), wash = clamp((s.time - LINE_SECONDS) / WASH_SECONDS);
      draw(line, wash);
      if (wash < 1 && time > this.nextScratch) {
        this.nextScratch = time + 0.12 + Math.random() * (line < 1 ? 0.3 : 0.7);
        this.audio.scratch();
      }
      if (s.time < LINE_SECONDS + WASH_SECONDS + 1.1) return;
      this.progress.learned++;
      this.learn(s.kind, s.asked);
      s.phase = 'fini';
    } else if (s.phase === 'lit' && !this.reading) this.rise();
  }

  /** Il range son carnet et se relève. */
  private rise() {
    this.scope = null;
    this.session = null;
    this.study = null;
    this.player.sitting = false;
    this.player.painting = false;
    this.player.showSketch(null);
  }

  /** La page est sur ses genoux et le crayon à portée : on peut encore dessiner soi-même. */
  get pencilFree(): boolean {
    const s = this.session;
    return !!s && !this.reading && (s.phase === 'regarde' || s.phase === 'dessine' || s.phase === 'fini') && this.sat > 0.6 && this.progress.croquis.length < SHEETS;
  }

  /** Le dessin est fini, posé sur ses genoux. */
  get drawn(): boolean {
    return this.session?.phase === 'fini';
  }

  /** Une page finie est sur ses genoux, plante, bête ou paysage : on peut l'observer sans se lever. */
  get finished(): boolean {
    return this.drawn || this.seated === 'fini';
  }

  /** Observe la page qu'il vient de finir. Refermée, on le retrouve assis où il était. */
  readPage() {
    if (this.reading || !this.finished) return;
    if (this.session) return this.showPage(this.session.kind);
    this.openNotebook({ section: 'clairiere', ...(this.pageSeen ? {} : { fresh: 'paysage' as const }) });
    this.pageSeen = true;
  }

  /** Prend le crayon : la page s'ouvre, blanche. */
  takePencil() {
    const s = this.session;
    if (!s || !this.pencilFree) return;
    s.phase = 'bureau';
    s.glance = 0;
    this.scope = null;
    this.player.showSketch(this.plates(s.kind).pencil);
    this.openDesk({ subject: s.kind, ...(s.known ? {} : s.asked ? { asked: true } : { found: true }) });
  }

  /** Le dessin est fini : il rejoint le carnet. */
  keepDrawing(id: string) {
    const { desk, progress } = this;
    this.desk = null;
    if (!desk || !keepCroquis(progress, { id, day: progress.day, ...(desk.subject ? { subject: desk.subject } : {}) })) return;
    this.audio.pick(1);
    if (desk.asked) {
      discover(progress, 'lueur');
      progress.intro = 'montrer';
      if (this.session) this.session.phase = 'lit';
    } else if ((desk.found || this.session) && desk.subject) this.record(desk.subject);
    else this.openNotebook({ section: 'croquis', fresh: 'dessin' });
  }

  tearSketch(index: number): boolean {
    if (!this.progress.croquis.splice(index, index < 0 ? 0 : 1).length) return false;
    this.audio.tear();
    return true;
  }

  /** La malle barre la route : on ne sort pas du petit bout de terre. */
  private confine(dt: number) {
    this.strayed -= dt;
    if (!this.frozen || !keepInside(this.player.position)) return;
    this.destination = null;
    if (this.strayed > 0) return;
    this.strayed = 7;
    this.companion.shake();
    this.speak(DANGER[this.progress.intro === 'montrer' ? 1 : 0]);
  }

  act() {
    if (this.visiting) return this.player.sitting ? this.sit() : undefined;
    if (this.scope) return this.scope.subject && this.progress.bestiaire[this.scope.subject.kind] !== 2 ? this.drawThrough() : this.closeScope();
    if (this.session) return this.drawn ? this.readPage() : this.takePencil();
    if (this.frozen && this.player.sitting) return this.sit();
    if (this.seated === 'regarde') return this.paint();
    if (this.seated === 'fini') return this.readPage();
    if (this.player.busy || !this.player.grounded) return;
    if (this.target) this.perform(this.target);
    else if (this.placeable || this.sowing || this.digging) this.placeAhead();
    else if (this.hasSpyglass) this.openScope('longuevue');
    else this.openBag();
  }

  private placeAhead() {
    const p = this.player.position, a = this.player.heading;
    const x = p.x + Math.sin(a) * 1.05, z = p.z + Math.cos(a) * 1.05;
    this.useHere(x, z);
  }

  perform(target: Target) {
    if (this.player.busy) return;
    this.known = null;
    if (target.handsFree) return target.run();
    this.player.act(target.at, () => {
      target.run();
      this.progress.learned++;
    });
  }

  /** Le jeu attend : malle ou carnet ouverts. */
  get reading() {
    return this.bagOpen || !!this.notebook || !!this.talk || !!this.desk;
  }

  openNotebook(view: NotebookView = {}) {
    if (this.frozen || this.visiting) return;
    this.notebook = view;
    this.audio.page();
  }

  // --- Observer ---

  /** S'assoit face à `direction`, ou se relève. */
  sit(direction = 0, on: Support = 'sol') {
    if (this.player.sitting) {
      this.player.sitting = false;
    } else if (!this.player.busy && this.player.grounded) {
      this.player.sit(direction, on);
      this.stiff = this.progress.rust;
      this.sat = 0;
      this.painting = null;
      this.pageReady = false;
    }
  }

  /** Direction de la plante qu'il découvre, ou null. */
  get facing(): number | null {
    return this.session?.heading ?? null;
  }

  /** Un arbre se dessine la tête levée. */
  get looksUp(): boolean {
    return !!this.session && isTree(this.session.kind);
  }

  /** Assis, il regarde, puis il peint si on le lui demande, puis la page attend. */
  get seated(): 'debout' | 'regarde' | 'bricole' | 'peint' | 'fini' | 'repose' | 'rencontre' {
    if (!this.player.sitting) return 'debout';
    if (this.session) return 'rencontre';
    if (this.restLeft > 0) return 'repose';
    if (this.work) return 'bricole';
    return this.pageReady ? 'fini' : this.brushwork === null ? 'regarde' : 'peint';
  }

  /** Au campement : on peut s'y installer pour de bon, et laisser passer le temps. */
  get home() {
    const { position } = this.player;
    return position.distanceTo(this.camp.tentAt) < 3.6 || position.distanceTo(this.camp.hatchFoot) < 3.4;
  }

  /** Se repose pendant tant d'heures. La nature, elle, continue. */
  repose(hours: number) {
    if (this.seated === 'regarde' && this.home) this.restLeft = hours;
  }

  /** Vitesse du temps : une journée passe en neuf secondes quand on se repose. */
  get pace() {
    if (this.restLeft > 0) return REST_PACE;
    // Ses mains sont prises, et dehors les ombres tournent.
    return this.work && !this.reading && this.player.sitting ? rushOf(this.work.recipe, this.work.done, DAY_SECONDS) : 1;
  }

  private slumber(dt: number) {
    if (this.restLeft <= 0) return;
    if (!this.player.sitting) this.restLeft = 0;
    this.restLeft -= (dt * REST_PACE * 24) / DAY_SECONDS;
    // Les oiseaux picorent pendant ce temps-là : une mangeoire dure un jour et demi.
    this.progress.placed.forEach((s, i) => isFed(s) && Math.random() < (dt * REST_PACE * 6) / DAY_SECONDS && this.feedBird(i));
    if (this.restLeft > 0) return;
    this.restLeft = 0;
    if (this.player.sitting) this.murmur('repos');
  }

  /** Où irait une nouvelle aquarelle. */
  get paper() {
    return nextPage(this.progress.album, this.progress.day);
  }

  tear(index: number): boolean {
    if (!tearPage(this.progress.album, index)) return false;
    this.audio.tear();
    return true;
  }

  /** Sort le carnet : à partir de là, le personnage ne bouge plus. */
  paint() {
    if (this.session && !this.drawn) return this.takePencil();
    if (this.finished) return this.readPage();
    if (this.seated !== 'regarde' || this.sat < 0.6 || this.frozen) return;
    // Plus une page blanche : il faut d'abord en sacrifier une.
    if (this.paper === 'plein') return this.openNotebook({ section: 'clairiere', full: true });
    this.brushwork = 0;
    this.player.painting = true;
  }

  private watch(dt: number, time: number) {
    if (!this.player.sitting) {
      if (!this.pageReady && (this.brushwork ?? 0) > 3) this.advise('assis');
      this.pageReady = false;
      this.sat = 0;
      this.brushwork = null;
      this.painting = null;
      this.player.painting = false;
      this.player.showPainting(null, 0);
      return;
    }
    if (this.reading) return;
    this.sat += dt;
    if (this.brushwork === null) return;
    const before = this.brushwork;
    this.brushwork += dt;
    if (before < SETTLE_SECONDS && this.brushwork >= SETTLE_SECONDS) this.wantsPainting = true;
    const done = Math.max(0, this.brushwork - SETTLE_SECONDS) / (SURVEY_SECONDS - SETTLE_SECONDS);
    if (this.painting) this.player.showPainting(this.painting.url, Math.min(1, done));
    if (done < 1 && time > this.nextScratch) {
      this.nextScratch = time + 0.18 + Math.random() * (Math.sin(time * 0.6) > 0.5 ? 1.8 : 0.4);
      this.audio.scratch();
    }
    if (done >= 1 && this.painting && !this.pageReady) this.finishPage();
  }

  /** Le jeu rend l'aquarelle ; elle se remplit peu à peu sur les genoux du personnage. */
  receivePainting(image: Blob, hour: number, sky: string) {
    if (this.player.sitting) this.painting = { url: URL.createObjectURL(image), image, hour, sky };
  }

  private finishPage() {
    const { progress } = this;
    const scene = { balance: balanceOf(progress.eco, progress.rules), butterflies: this.insects.count, birds: this.birds.count, rain: atmosphere.uRain.value, night: atmosphere.uNight.value, stiff: this.stiff };
    const notes = writeNotes(progress, scene, progress.survey);
    progress.survey = surveyOf(progress);
    // En peignant, il remarque une chose, et la marque dans la prairie.
    const { x, z } = this.player.position, clue = findClue(progress, { x, z, heading: this.outlook ?? this.player.heading }, this.site, Math.random());
    mark(progress, clue);
    this.pointing = 45;
    if (clue) {
      notes.unshift(clue.note);
      notes.splice(4);
      chronicle.add(`Aquarelle : ${clue.kind} (${clue.x.toFixed(0)}, ${clue.z.toFixed(0)})`);
    }
    const { image, hour, sky } = this.painting!, id = `p${Date.now()}`;
    keepPage(progress.album, { id, day: progress.day, hour, sky, notes });
    void pictures.put(id, image);
    this.pageReady = true;
    this.pageSeen = false;
    this.audio.pick(1);
  }

  /** Santé de la prairie, de 0 à 1 : elle donne sa couleur à l'aquarelle. */
  get life() {
    const { eco, rules } = this.progress, p = this.player.position;
    return clamp(0.15 + balanceOf(eco, rules).total * 0.5 + lifeAt(eco, p.x, p.z) * 0.45);
  }

  /** Vu en étant assis : la bête entre dans le carnet, encore floue. */
  private glimpse(animal: Animal) {
    if (!this.player.sitting || this.sat < 2 || this.progress.bestiaire[animal]) return;
    this.progress.bestiaire[animal] = 1;
    this.audio.scratch();
  }

  /** Où il ne pleut pas encore : 1 au cœur d'un biome resté sec, 0 à la maison. */
  get drought() {
    const { x, z } = this.player.position, { id, share } = biomeAt(x, z);
    return this.progress.ponds.includes(id) ? 0 : share;
  }

  /** La pluie revient chez un géant quand assez de vert l'entoure, et seulement sous les yeux du joueur. L'eau de la mare suit. */
  private soakPonds(dt: number, time: number) {
    const { progress } = this;
    if (this.thirsty && atmosphere.uRain.value > 0.3) {
      this.thirsty = null;
      this.murmur('mare');
    }
    this.world.fill(dt * Math.min(20, this.pace), this.thirsty ? progress.ponds.filter((id) => id !== this.thirsty) : progress.ponds);
    if (time < this.nextPond) return;
    this.nextPond = time + 3;
    if (this.visiting || this.reading || this.speech || progress.asleep || this.cutOff || this.pace > 1) return;
    const { x, z } = this.player.position, giant = giantAt(x, z);
    if (biomeAt(x, z).share < 0.6 || !rainReturns(progress, giant)) return;
    const pond = PONDS.find((p) => p.id === giant.id)!;
    progress.ponds.push(pond.id);
    this.thirsty = pond.id;
    // La terre boit : autour du creux, elle redevient bonne à semer.
    for (let i = 0; i < 10; i++) enrich(progress.eco, pond.x + Math.cos(i * 0.628) * (pond.r + 2.5), pond.z + Math.sin(i * 0.628) * (pond.r + 2.5), 0.3);
    this.stale = true;
    chronicle.add(`Pluie revenue : ${pond.id}`);
    this.world.giants[GIANTS.indexOf(giant)].stir();
    this.onRain();
    this.murmur('averse');
  }

  /** Un fil n'est tracé que si l'on était assis à regarder. */
  private witness(animal: Animal, species: Species | Tree, at: THREE.Vector3) {
    if (!this.player.sitting || this.sat < 2 || Math.hypot(at.x - this.player.position.x, at.z - this.player.position.z) > 15) return;
    const { progress } = this, link: Link = `${animal}>${species}`;
    if (!progress.bestiaire[animal]) chronicle.add(`Aperçu : ${FAUNA[animal].name}`);
    progress.bestiaire[animal] = Math.max(1, progress.bestiaire[animal]) as 1 | 2;
    if (progress.links.includes(link)) return;
    progress.links.push(link);
    this.audio.scratch();
    this.puffs.emit(at, '#fff0c4', 3, { size: 0.03, spread: 0.3, up: 0.5, gravity: 0.2, life: 0.8 });
  }

  /** Le coffre donne son avis : rarement, et jamais deux fois la même phrase. */
  /** La malle est pleine : le coffre le dit tout de suite, même s'il vient de parler. */
  private refuse() {
    // La main est pleine, et la malle dort au loin : personne pour en parler.
    if (this.cutOff) return this.audio.tap();
    this.companion.shake();
    this.audio.tap();
    if (this.speech && FULL.includes(this.speech)) return;
    this.speech = FULL[this.refusals++ % FULL.length];
    this.speechLeft = 2.2 + this.speech.length * 0.055;
    this.quiet = this.speechLeft + 5;
  }

  /** Le curseur s'attarde sur un vestige : la malle s'en souvient. Faux si elle est occupée à dire autre chose. */
  recall(topic: Topic): boolean {
    if (this.speech || this.cutOff || this.progress.asleep) return false;
    this.murmur(topic);
    return true;
  }

  /** Une phrase même assis, quand l'instant s'y prête. */
  private murmur(topic: Topic) {
    if (this.speech || this.visiting) return;
    this.quiet = 0;
    this.advise(topic);
    // Une réponse à un geste : mieux vaut se répéter que rester muet.
    if (!this.speech && !this.reading) this.speak(pickFrom(ADVICE[topic]));
  }

  advise(topic: Topic) {
    if (this.quiet > 0 || this.reading || this.visiting) return;
    const line = nextAdvice(this.progress, topic);
    if (line) this.speak(line);
  }

  private speak(line: string) {
    this.speech = line;
    this.speechLeft = 2.6 + line.length * 0.055;
    this.quiet = this.speechLeft + 9;
  }

  /** Ce que les bêtes de la forêt savent des environs. */
  private woodAround(time: number): Wood {
    const { progress } = this, p = this.player.position, { id, share } = biomeAt(p.x, p.z), here = id === 'est' ? share : 0;
    if (time > this.nextWood) {
      this.nextWood = time + 5;
      this.woodCare = here ? careOf(progress, giantAt(p.x, p.z)) : 0;
      this.trunksNear = here ? progress.eco.plants.filter((w) => isTreeKind(w.kind) && w.g > 0.5 && Math.hypot(w.x - p.x, w.z - p.z) < 26) : [];
      this.capsNear = here ? progress.eco.plants.filter((w) => isMushroom(w.kind) && ripe(w)) : [];
      // La première fois qu'on entre dans un biome, la malle le remarque.
      if (share > 0.45 && this.entered !== id) {
        this.entered = id;
        this.advise(id === 'est' ? 'foret' : id === 'sud' ? 'sudSec' : 'ouestVent');
      }
      if (this.capsNear.some((w) => Math.hypot(w.x - p.x, w.z - p.z) < 7)) this.advise('champignon');
    }
    return { trees: this.trunksNear, snags: this.world.snags, share: here, care: this.woodCare, lure: progress.bag[HAND]?.item === 'roulemelle', mushrooms: this.capsNear };
  }

  /** Aimanite en main : de la limaille file vers la pièce perdue la plus proche. */
  private dowse(time: number) {
    if (this.progress.bag[HAND]?.item !== 'aimanite' || time < this.nextPull || this.frozen) return;
    this.nextPull = time + 0.85;
    const p = this.player.position, reach = (f: { at: THREE.Vector3 }) => Math.hypot(f.at.x - p.x, f.at.z - p.z);
    const lost = this.finds.filter((f) => f.mesh.visible && this.freed(f.id) && /^(cable|fusible|aube)/.test(f.id) && reach(f) < 70).sort((a, b) => reach(a) - reach(b))[0];
    if (!lost) return;
    this.advise('aimant');
    const d = reach(lost) || 1;
    for (let i = 1; i <= 7; i++) {
      const far = Math.min(d, 0.5 + i * 0.42), at = new THREE.Vector3(p.x + ((lost.at.x - p.x) / d) * far, p.y + 0.75, p.z + ((lost.at.z - p.z) / d) * far);
      setTimeout(() => this.puffs.emit(at, '#d8dfe2', 1, { size: 0.05, spread: 0.08, up: 0.1, gravity: 0.3, life: 0.6 }), i * 55);
    }
  }

  /** L'écroureuil enterre un écaillon. Si la terre est bonne, un arbre pousse là où il l'a oublié. */
  private bury(at: THREE.Vector3) {
    this.puffs.emit(at.clone(), '#5a4329', 4, { size: 0.05, spread: 0.5, up: 0.7 });
    const { eco } = this.progress;
    if (this.visiting) return;
    if (Math.random() > 0.12 || eco.plants.filter((w) => w.kind === 'veilleur' && !w.dead && w.g < 1).length > 5) return;
    if (canGrow(eco, 'veilleur', at.x, at.z, this.progress.rules, this.site) && sowAt(eco, 'veilleur', at.x, at.z, this.site) === 'ok') {
      this.stale = true;
      chronicle.add(`Un écroureuil a oublié un écaillon (${at.x.toFixed(0)}, ${at.z.toFixed(0)})`);
    }
  }

  private chatter(dt: number) {
    this.quiet -= dt;
    if (this.speech && (this.speechLeft -= dt) <= 0) this.speech = null;
    if (this.quiet > 0 || this.player.sitting) return;
    const { progress } = this;
    if (progress.asleep || this.frozen) return;
    if (progress.lamp < 0.35 && this.dry < 0.5) this.advise('lampe');
    else if (fieldHealth(progress) < 0.55) this.advise('terre');
    else if (SPECIES_NAMES.some((s) => !isMushroom(s) && progress.herbier[s] && this.wildLeft(s) === 0)) this.advise('eteinte');
  }

  wildLeft(kind: Species | Tree) {
    return this.counts.get(kind) ?? 0;
  }

  hasSeed(species: Species) {
    // Même dans la malle endormie, elle est bien à lui.
    return this.progress.bag.some((s) => s?.item === SPECIES[species].seed);
  }

  /** Plante, arbre ou diodelle du géant : on choisit qui dessine, puis on s'approche. */
  private pick(plant: Wild) {
    const species = plant.kind as Species, at = this.spotOf(plant).clone();
    const picked = pickPlant(this.progress, plant, this.freeHand(SPECIES[species].seed));
    if (!picked) return this.refuse();
    this.audio.pluck();
    this.bareEarth(at);
    if (species === 'romarteau') this.advise('parfum');
    this.sendSeeds(SPECIES[species].seed, at, picked.seeds, picked.inHand);
  }

  /** Il cueille à pleine main ; le buisson reste, un peu secoué. */
  private pickBush(plant: Wild) {
    const species = plant.kind as Species, at = this.spotOf(plant).clone();
    this.freeHand(SPECIES[species].seed);
    const picked = pickBerries(this.progress, plant);
    if (!picked) return this.refuse();
    this.stale = true;
    this.audio.pluck();
    this.audio.rustle(0.3);
    atmosphere.uShake.value.set(plant.x, plant.z, 0.4, 0);
    this.sendSeeds(SPECIES[species].seed, at, picked.seeds, picked.inHand);
    this.advise(species === 'olivis' ? 'olivis' : 'baie');
  }

  private pull(plant: Wild) {
    const at = this.spotOf(plant).clone();
    this.freeHand('fibre');
    if (!pullTuft(this.progress, plant)) return this.refuse();
    this.stale = true;
    this.puffs.emit(at.clone().setY(at.y + 0.3), '#c9b45c', 8, { size: 0.045, spread: 0.8, up: 0.9 });
    this.audio.pluck();
    this.fly(createItem('fibre'), at, () => this.companion.swallow());
    this.advise('touffe');
  }

  /** Casse une branche. L'arbre s'éclaircit aussitôt ; à trop lui prendre, il sèche. */
  private snap(tree: Wild) {
    const { progress } = this, at = this.spotOf(tree).clone();
    this.freeHand('branche');
    if (add(progress.bag, 'branche')) return this.refuse();
    if (!breakBranch(tree, progress.rules)) return;
    this.stale = true;
    this.audio.tap();
    this.audio.creak(0.5);
    // Plus il reste de feuilles, plus ça bruisse.
    if (!tree.dead) this.audio.rustle(0.35 + (tree.wood ?? 1) * 0.65);
    atmosphere.uShake.value.set(tree.x, tree.z, tree.dead ? 0.45 : 1, 0);
    const from = at.clone().setY(at.y + 2.2);
    this.puffs.emit(from, tree.dead ? '#8b7a66' : '#8fa04a', tree.dead ? 6 : 16, { size: 0.09, spread: 1.6, up: 0.4, gravity: 2.4, life: 1.4 });
    this.fly(createItem('branche'), from, () => this.companion.swallow());
    const left = branchesLeft(tree, progress.rules);
    if (tree.dead) this.advise('bois');
    else if (left === 0) this.murmur('nu');
    else if (left <= progress.rules.branches * 0.5) this.advise('arbre');
    else this.advise('bois');
  }

  /** Trop petit pour cueillir là-haut : il pousse le tronc, deux fois, et les fruits tombent. */
  private shakeTree(tree: Wild, push = 1) {
    atmosphere.uShake.value.set(tree.x, tree.z, 0.75 + push * 0.35, 0);
    this.audio.rustle(0.45 + push * 0.2);
    this.audio.creak(0.3);
    const at = this.spotOf(tree);
    this.puffs.emit(at.clone().setY(at.y + 2.8), '#8fa04a', 5 + push * 4, { size: 0.08, spread: 2.2, up: 0.2, gravity: 1.8, life: 1.6 });
    if (push === 1) {
      this.pushing = tree;
      return;
    }
    const spots = this.world.flora.fruitSpots(tree), item = shakeFruit(tree);
    if (!item) return;
    this.stale = true;
    this.known = null;
    spots.forEach((from, i) => {
      // Il tombe presque à l'aplomb, puis roule un peu. Jamais dans l'eau.
      const out = new THREE.Vector3(from.x - tree.x, 0, from.z - tree.z).normalize();
      let x = from.x + out.x * 0.35 + (Math.random() - 0.5) * 0.5, z = from.z + out.z * 0.35 + (Math.random() - 0.5) * 0.5;
      if (!this.world.site.free(x, z, false)) [x, z] = [tree.x + out.x * 0.9, tree.z + out.z * 0.9];
      const drop = { item, count: 1, x, z };
      this.progress.dropped.push(drop);
      this.showDrop(drop);
      const { mesh } = this.ground[this.ground.length - 1];
      this.dropping.push({ mesh, from, to: mesh.position.clone(), age: -0.12 - i * 0.22, hits: 0 });
      mesh.position.copy(from);
    });
  }

  /** Seconde poussée, puis chute et rebonds des fruits. */
  private tumble(dt: number) {
    const tree = this.pushing;
    if (tree && !this.player.busy) {
      this.pushing = null;
      const p = this.player.position;
      if (!this.reading && this.progress.eco.plants.includes(tree) && Math.hypot(tree.x - p.x, tree.z - p.z) < REACH + 0.8) this.player.act(this.spotOf(tree), () => this.shakeTree(tree, 2));
    }
    this.dropping = this.dropping.filter((f) => {
      f.age += dt;
      const { mesh, from, to } = f;
      if (!mesh.parent) return false;
      if (f.age <= 0) return true;
      const high = from.y - to.y, fall = Math.sqrt(high / 4.9), t = f.age;
      // Chute libre, puis deux rebonds de plus en plus bas.
      const [y, hits] = t < fall ? [high - 4.9 * t * t, 0] : t < fall + 0.42 ? [bounce(t - fall, 0.42, 0.34), 1] : t < fall + 0.68 ? [bounce(t - fall - 0.42, 0.26, 0.1), 2] : [0, 3];
      const share = clamp(t / (fall + 0.68));
      mesh.position.set(from.x + (to.x - from.x) * share, to.y + y, from.z + (to.z - from.z) * share);
      mesh.rotation.x += dt * 6 * (1 - share);
      if (hits > f.hits) {
        f.hits = hits;
        if (hits === 1) {
          this.audio.step(0.7);
          this.puffs.emit(to, '#a08a66', 4, { size: 0.05, spread: 0.6, up: 0.5 });
        }
      }
      return hits < 3;
    });
  }

  /** Un arbre mort sans branche s'abat, à l'opposé du personnage, puis se défait. */
  private fell(tree: Wild) {
    uproot(this.progress.eco, tree.id);
    this.stale = true;
    this.known = null;
    chronicle.add(`Arbre mort abattu : ${nameOfKind(tree.kind)} n° ${tree.id} (${tree.x.toFixed(0)}, ${tree.z.toFixed(0)})`);
    const log = tree.g >= 0.8 ? this.layLog(tree) : null;
    if (this.pace > 1) return void (log && this.showLog(log));
    const p = this.player.position, group = this.world.flora.trunkOf(tree), away = log ? new THREE.Vector3(Math.sin(log.turn), 0, Math.cos(log.turn)) : new THREE.Vector3(tree.x - p.x, 0, tree.z - p.z).normalize();
    this.group.add(group);
    this.falling.push({ group, axis: new THREE.Vector3(away.z, 0, -away.x), age: 0, landed: false, log });
    if (group.position.distanceTo(p) > 16) return;
    this.audio.creak(1);
    this.murmur('tombe');
  }

  private topple(dt: number) {
    this.falling = this.falling.filter((f) => {
      f.age += dt;
      const t = clamp(f.age / 1.5), { group, axis } = f;
      // Il hésite, puis part d'un coup ; au sol, il rebondit à peine.
      group.setRotationFromAxisAngle(axis, 1.5 * t * t * t - (f.landed ? Math.max(0, 0.07 * Math.sin((f.age - 1.5) * 9) * Math.exp((1.5 - f.age) * 5)) : 0));
      if (t >= 1 && !f.landed) {
        f.landed = true;
        const along = new THREE.Vector3(-axis.z, 0, axis.x), near = group.position.distanceTo(this.player.position) < 20;
        for (let i = 0; i < 5; i++) this.puffs.emit(this.onGround(group.position.x + along.x * i * 0.8, group.position.z + along.z * i * 0.8, 0.15), '#a08a66', 5, { size: 0.11, spread: 1.6, up: 0.7, gravity: 1.6, life: 1.1 });
        if (near) this.audio.step(2.2);
      }
      // Le fût se brise : il en reste un beau morceau, là où il s'est couché.
      if (f.log && f.age > 2.1) {
        for (let i = 0; i < 6; i++) this.puffs.emit(this.onGround(group.position.x - axis.z * i * 0.75, group.position.z + axis.x * i * 0.75, 0.3), i % 2 ? '#b8925c' : '#a08a66', 8, { size: 0.12, spread: 1.7, up: 0.9, gravity: 1.8, life: 1.2 });
        if (group.position.distanceTo(this.player.position) < 20) this.audio.creak(0.8);
        if (this.progress.logs.includes(f.log)) this.showLog(f.log);
        group.removeFromParent();
        return false;
      }
      if (f.age > 5) group.position.y -= dt * 0.35;
      if (f.age < 7.5) return true;
      group.removeFromParent();
      return false;
    });
  }

  // --- Troncs couchés ---

  /** Couche le tronc à l'opposé du personnage, ou là où il y a de la place. Null s'il n'y en a nulle part. */
  private layLog(tree: Wild): Log | null {
    const { progress } = this, { eco } = progress, p = this.player.position, away = Math.atan2(tree.x - p.x, tree.z - p.z);
    const clear = (turn: number, strict: boolean) => [0.7, 1.3, 1.9, 2.5].every((d) => {
      const x = tree.x + Math.sin(turn) * d, z = tree.z + Math.cos(turn) * d;
      if (!this.site.free(x, z, false) || progress.placed.some((s) => Math.hypot(s.x - x, s.z - z) < 0.9) || Math.abs(this.world.groundAt(x, z) - this.world.groundAt(tree.x, tree.z)) > 0.55) return false;
      return !eco.plants.some((w) => w !== tree && w.kind !== 'herbe' && Math.hypot(w.x - x, w.z - z) < (isTreeKind(w.kind) ? 0.85 : strict ? 0.6 : 0));
    });
    const around = Array.from({ length: 12 }, (_, i) => away + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6));
    const turn = around.find((a) => clear(a, true)) ?? around.find((a) => clear(a, false));
    if (turn === undefined) return null;
    const log: Log = { id: eco.next++, kind: tree.kind as Tree, x: tree.x, z: tree.z, turn, age: 0, name: '', bag: null };
    progress.logs.push(log);
    for (const w of eco.plants.filter((w) => w.kind === 'herbe' && touchesLog([log], w.x, w.z, 0.1))) uproot(eco, w.id);
    return log;
  }

  private showLog(data: Log) {
    const mid = logPoint(data, LOG.long / 2), end = logPoint(data, LOG.long), high = this.world.groundAt(data.x, data.z), low = this.world.groundAt(end.x, end.z);
    const view = new LogView(data.kind, data.id, (moss) => styledMaterial({ moss, grain: 0.2, matter: 'ecorce', px: 24 })), at = new THREE.Vector3(mid.x, (high + low) / 2, mid.z);
    view.group.position.set(data.x, high, data.z);
    view.group.rotation.set(Math.atan2(high - low, LOG.long), data.turn, 0, 'YXZ');
    view.show(stageOf(data));
    view.update(1, false);
    this.group.add(view.group);
    this.trunks.push({ data, view, at, dust: 1 });
    this.layAll();
  }

  /** Dit au décor où sont les troncs. */
  private layAll() {
    this.known = null;
    this.world.lay(this.trunks.flatMap(({ data }) => [0.05, 0.6, 1.15, 1.7, 2.2].map((d) => {
      const { x, z } = logPoint(data, d);
      return { x, z, r: LOG.wide, top: this.world.groundAt(x, z) + HEART + LOG.wide - 0.06 };
    })));
  }

  /** Les insectes creusent, la sciure tombe, et un matin il est vide. */
  private rot(days: number) {
    const { progress } = this, gone = ageLogs(progress.logs, days);
    for (const log of gone) {
      // Il s'est défait. La terre s'en souviendra.
      progress.logs = progress.logs.filter((l) => l !== log);
      const trunk = this.trunks.find((t) => t.data === log);
      trunk?.view.group.removeFromParent();
      this.trunks = this.trunks.filter((t) => t !== trunk);
      for (const d of [0.3, 1.1, 1.9]) {
        const { x, z } = logPoint(log, d);
        enrich(progress.eco, x, z, 0.45);
        if (trunk) this.puffs.emit(this.onGround(x, z, 0.2), '#7a5c40', 6, { size: 0.09, spread: 1.1, up: 0.5, gravity: 1.4 });
      }
    }
    if (gone.length) this.layAll();
  }

  private stateOfLog(data: Log) {
    return stateOf(data, this.progress.rules.speed, countOf(this.progress.bag, 'couvercle') > 0);
  }

  private tellLog(data: Log) {
    const { words } = this.stateOfLog(data);
    // Le couvercle est déjà dans ses mains : l'étiquette suffit.
    if (this.progress.bag[HAND]?.item === 'couvercle' && stageOf(data) === 'creux') return;
    if (words && !this.progress.asleep && !this.reading) this.speak(words);
  }

  /** On lui montre un tronc : la malle dit où il en est (idée de Barbatronic). Une fois par coup d'œil. */
  private showing(dt: number) {
    const key = !this.reading && this.pointed?.key.startsWith('tronc-') ? this.pointed.key : '', { eyed } = this;
    if (key !== eyed.key) this.eyed = { key, time: 0, told: false };
    else if (key && !eyed.told && (eyed.time += dt) > 0.45 && !this.speech) {
      eyed.told = true;
      const trunk = this.trunks.find((t) => `tronc-${t.data.id}` === key);
      if (trunk) this.tellLog(trunk.data);
    }
  }

  private dress(dt: number) {
    this.showing(dt);
    if (this.toName && !this.player.busy) {
      const fresh = this.toName;
      this.toName = null;
      this.openLog(fresh);
    }
    for (const t of this.trunks) {
      const { data, view, at } = t, stage = stageOf(data), close = at.distanceTo(this.player.position) < 14;
      if (view.show(stage)) {
        this.known = null;
        if (close && stage === 'nid') this.murmur('nid');
        if (close && stage === 'creux') this.murmur('creux');
      }
      view.update(dt, this.bagOpen && this.logOpen === data);
      if (stage !== 'nid' || !close || (t.dust -= dt) > 0) continue;
      t.dust = 0.5 + Math.random() * 1.6;
      const { x, z } = logPoint(data, 0.4 + Math.random() * 1.7), side = Math.random() < 0.5 ? -1 : 1;
      this.puffs.emit(this.splash.set(x + Math.cos(data.turn) * side * 0.33, at.y + 0.42, z - Math.sin(data.turn) * side * 0.33), '#d3b27a', 2, { size: 0.03, spread: 0.25, up: 0.1, gravity: 1.6, life: 0.8 });
    }
  }

  /** Pose le couvercle tenu en main sur un tronc creux, puis l'ouvre pour qu'on lui donne un nom. */
  private coverLog(data: Log) {
    if (!closeLog(this.progress.bag, data)) return;
    this.known = null;
    this.audio.tap();
    this.puffs.emit(this.onGround(logPoint(data, LOG.long).x, logPoint(data, LOG.long).z, 0.4), '#c9a878', 6, { size: 0.05, spread: 0.7, up: 0.5 });
    this.murmur('couvercle');
    this.toName = data;
  }

  private openLog(data: Log) {
    if (this.frozen || !data.bag || (this.player.busy && this.seated !== 'regarde')) return;
    this.logOpen = data;
    this.feederOpen = null;
    this.suggested = null;
    this.bagOpen = true;
    this.chestOpen = false;
    this.audio.hatch();
  }

  nameLog(name: string) {
    if (this.logOpen) this.logOpen.name = name.slice(0, 28);
    this.known = null;
  }

  /** La terre reste nue là où l'on vient de prendre. */
  private bareEarth(at: THREE.Vector3) {
    this.stale = true;
    this.puffs.emit(at, '#8a6a48', 8, { size: 0.07, spread: 0.9, up: 0.9 });
  }

  /** Espèce qu'on sèmerait maintenant, en toutes lettres, ou null. */
  get sowing(): string | null {
    const kind = kindInHand(this.progress);
    return kind && (isTree(kind) ? TREES[kind].name : SPECIES[kind].name).toLowerCase();
  }

  /** Sème la graine tenue en main. La terre sèche la refuse : elle n'est pas perdue. */
  sowHere(x: number, z: number) {
    const { progress } = this, species = kindInHand(progress), hand = progress.bag[HAND];
    if (!species || !hand || this.player.busy) return;
    const at = new THREE.Vector3(x, this.world.groundAt(x, z), z);
    this.player.act(at, () => {
      const answer = this.verdict(x, z);
      if (answer === 'ok') sowAt(progress.eco, species, x, z, this.site);
      else {
        this.puffs.emit(at, '#c9ab7c', 7, { size: 0.06, spread: 0.8, up: 0.6 });
        this.audio.step(0.5);
        this.murmur(answer);
        return;
      }
      if (--hand.count <= 0) progress.bag[HAND] = null;
      this.stale = true;
      this.audio.plant();
      this.puffs.emit(at, '#7a5c40', 6);
      if (isBush(species) && progress.eco.plants.filter((w) => isBush(w.kind) && Math.hypot(w.x - x, w.z - z) < 5).length >= 3) this.advise('haie');
    });
  }

  get digging() {
    return this.progress.bag[HAND]?.item === 'houe';
  }

  /** Ce que le sol répondrait ici à ce qu'on tient en main. */
  verdict(x: number, z: number): Soil {
    const { progress } = this, species = kindInHand(progress);
    if (this.digging) return this.world.groundAt(x, z) < CLEARING.waterY + 0.35 ? 'obstacle' : checkDig(progress, x, z);
    if (!species) return this.world.groundAt(x, z) < CLEARING.waterY + 0.15 ? 'obstacle' : 'ok';
    if (progress.beds.some((b) => Math.hypot(b.x - x, b.z - z) < 0.8)) return 'butte';
    return checkSow(progress.eco, species, x, z, this.site);
  }

  /** Cercles autour du curseur : ce que la plante nourrirait, et ce qui la gêne. */
  outline(x: number, z: number, answer: Soil): ZoneView {
    const species = kindInHand(this.progress), { eco, beds } = this.progress;
    const near = answer === 'plante' ? eco.plants.filter((p) => Math.hypot(p.x - x, p.z - z) < (this.digging ? 1.5 : roomAround(p.kind)) + 0.1).map((p) => ({ x: p.x, z: p.z, r: this.digging ? 0.6 : roomAround(p.kind) }))
      : answer === 'butte' ? beds.filter((b) => Math.hypot(b.x - x, b.z - z) < 1.3).map((b) => ({ x: b.x, z: b.z, r: this.digging ? 1.25 : 0.8 })) : [];
    return { x, z, radius: species ? HABITS[species].radius : this.digging ? 0.6 : 0.5, ok: answer === 'ok', near };
  }

  /** Cerne de blanc la plante que l'on s'apprête à prendre. */
  private designate(dt: number) {
    const target = this.reading || this.player.sitting ? null : this.pointed ?? (this.byMouse ? null : this.target), key = target?.takes || target?.held || /^(butte|tronc)-/.test(target?.key ?? '') ? target!.key : '';
    const plant = /^(plante|cime)-/.test(key) ? this.progress.eco.plants.find((p) => String(p.id) === key.split('-')[1]) ?? null : null;
    const bed = key.startsWith('butte-') ? Number(key.slice(6)) : -1, grown = bed >= 0 && this.progress.beds[bed] && isRipe(this.progress.beds[bed]) ? this.beds[bed].plant?.group ?? null : null;
    const trunk = key.startsWith('tronc-') ? this.trunks.find((t) => `tronc-${t.data.id}` === key)?.view.group ?? null : null, whole = grown ?? trunk;
    const { flora } = this.world;
    // Le trait s'efface sur la dernière plante désignée avant de disparaître.
    if (plant || whole) flora.trace(plant, whole, plant ? thirstOf(this.progress.eco, plant) : 0);
    this.outlined = damp(this.outlined, plant || whole ? 0.6 + this.pressure * 0.4 : 0, plant || whole ? 14 : 10, dt);
    if (this.outlined < 0.02) flora.trace(null);
  }

  /** Emploie ce qu'on tient, à cet endroit du sol. */
  useHere(x: number, z: number) {
    if (this.sowing) this.sowHere(x, z);
    else if (this.digging) this.digHere(x, z);
    else this.place(x, z);
  }

  private digHere(x: number, z: number) {
    if (this.player.busy || this.world.groundAt(x, z) < CLEARING.waterY + 0.35) return;
    const { progress } = this, at = new THREE.Vector3(x, this.world.groundAt(x, z), z);
    this.known = null;
    this.player.act(at, () => {
      const answer = dig(progress, x, z);
      this.audio.plant();
      this.puffs.emit(at, answer === 'sec' ? '#c9ab7c' : '#6d4d33', 14, { size: 0.09, spread: 1.2, up: 1.3, gravity: 5 });
      if (answer !== 'ok') return this.murmur(answer);
      this.stale = true;
      this.showBed(progress.beds[progress.beds.length - 1]);
    });
  }

  /** Le coffre dort trop loin : rien ne peut plus y entrer ni en sortir. */
  get cutOff() {
    const { position } = this.companion;
    return this.progress.asleep && Math.hypot(position.x - this.player.position.x, position.z - this.player.position.z) > 3;
  }

  get asleep() {
    return this.progress.asleep;
  }

  /** La malle dort : ce qu'on prend va dans la main. Loin d'elle, on pose d'abord ce qu'on tenait ; près d'elle, seules les graines qui éclairent. */
  private freeHand(item: Item): boolean {
    const { bag, asleep } = this.progress, hand = bag[HAND];
    if (this.cutOff) {
      onlyHand(bag, true);
      if (hand && hand.item !== item) {
        bag[HAND] = null;
        this.layDown(hand);
      }
      return true;
    }
    return asleep && burns(item) && (!hand || hand.item === item);
  }

  /** La terre est revenue autour d'un lieu : il se réveille. */
  private awaken(place: Place) {
    chronicle.add(`Lieu réveillé : ${place.id}`);
    this.progress.places.push(place.id);
    const at = this.onGround(place.x, place.z, 1);
    this.puffs.emit(at, '#ffe2a0', 26, { size: 0.07, spread: 2, up: 1.8, gravity: 1.2, life: 1.8 });
    this.puffs.emit(at, '#8fae4a', 14, { size: 0.08, spread: 1.8, up: 1, gravity: 2.4, life: 1.4 });
    this.audio.hatch();
    this.audio.pick(1);
    this.murmur(place.kind);
  }

  private offerPlaces(offer: (key: string, at: THREE.Vector3, run: () => void, more?: Partial<Target>) => void) {
    const { progress } = this, here = this.player.position;
    for (const place of PLACES) {
      if (!isKnown(place, progress.places) || Math.hypot(place.x - here.x, place.z - here.z) > 45) continue;
      const key = `lieu-${place.id}`, at = place.kind === 'roue' ? new THREE.Vector3(place.x, CLEARING.waterY, place.z) : this.onGround(place.x, place.z, 0), awake = progress.places.includes(place.id), more = { extra: 0.7, lift: 0.7, grab: 1.1 };
      const tell = (label: string) => offer(key, at, () => {}, { ...more, ready: () => false, cursor: 'oeil', label });
      if (place.kind === 'pylone') {
        if (awake) tell('Pylône réparé : ici, ni nuit ni vent sec');
        else if (pylonState(progress, place.id) === 'sans-courant') tell("Pylône éteint. Le courant n'arrive pas jusqu'ici");
        else {
          const lack = missingFor(progress);
          if (lack.length) tell(`Pylône en panne. Il lui faut ${lack.map((i) => `un ${ITEMS[i].name.toLowerCase()}`).join(' et ')}`);
          else offer(key, at, () => this.mend(place), { ...more, label: 'Réparer le pylône (1 câble, 1 fusible)' });
        }
      } else if (place.kind === 'roue' && !awake) {
        if (countOf(progress.bag, 'aube')) offer(key, at, () => this.mendWheel(place), { ...more, lift: 0.95, extra: 1, grab: 1.5, label: 'Lui rendre son bras' });
        else offer(key, at, () => {}, { ...more, lift: 0.95, extra: 1, grab: 1.5, ready: () => false, cursor: 'oeil', label: 'Petit robot en panne, près de sa roue. Il lui manque un bras : cherche au bord de la mare' });
      } else if (!awake) {
        const what = { roue: '', caisse: 'Caisse coincée dans la terre sèche. Il faut du vert autour', tete: 'Une machine endormie. Son œil est pris dans la terre sèche : il faut du vert autour' }[place.kind];
        tell(readiness(progress, place) > 0.3 ? 'La terre revient autour… encore un peu' : what);
      } else if (place.kind === 'roue') offer(key, at, () => {}, { ...more, lift: 0.95, extra: 1, grab: 1.5, ready: () => false, cursor: 'oeil', label: "Il tourne la manivelle : la roue monte l'eau pour les buttes au bord de la rigole" });
      else if (place.kind === 'caisse' && !progress.taken.includes(place.id)) offer(`cache-${place.id}`, at, () => this.openCache(place), { ...more, cursor: 'malle', label: 'Ouvrir la caisse' });
    }
    this.offerEnergies(offer);
    if (this.northOpen && Math.hypot(LAST.x - here.x, LAST.z - here.z) < 30) offer('dernier', this.onGround(LAST.x, LAST.z + 4.5, 0), () => {}, { ready: () => false, lift: 1.6, grab: 1.8, cursor: 'oeil', label: 'Le dernier géant. Il dort sous la neige' });
    for (const giant of GIANTS.slice(1)) {
      const at = this.farFoot(giant);
      if (at.distanceTo(here) > 30) continue;
      const hatch = this.camp.far.get(giant.id)!;
      if (progress.eco.woken?.includes(giant.id)) {
        if (!progress.hatches.includes(giant.id)) offer(`trappe-${giant.id}`, hatch.foot, () => this.clearFar(giant), { lift: 1.7, extra: 0.6, grab: 1.3, label: 'Dégager son coffre' });
        else offer(`trappe-${giant.id}`, hatch.foot, () => this.openBag(), { lift: 1.7, extra: 0.6, grab: 1.3, handsFree: true, cursor: 'malle', label: 'Ouvrir le grand coffre' });
      }
      if (progress.eco.woken?.includes(giant.id)) offer(`geant-${giant.id}`, at, () => this.hearFar(giant), { extra: 2.6, lift: 1.6, grab: 1.8, handsFree: true, cursor: 'oeil', label: 'Écouter le géant' });
      else offer(`geant-${giant.id}`, at, () => {}, { ready: () => false, lift: 1.6, grab: 1.8, cursor: 'oeil', label: "Un autre géant. Il dort, faute de courant" });
    }
  }

  /** Panneaux, éoliennes et barrage : ce qui reste à remettre en route par ici. */
  private get works(): { id: string; at: THREE.Vector3 }[] {
    const p = this.player.position, list: { id: string; at: THREE.Vector3 }[] = [];
    for (const r of this.world.relics) if (r.id && Math.hypot(r.x - p.x, r.z - p.z) < 30) list.push({ id: r.id, at: new THREE.Vector3(r.x, r.y, r.z) });
    if (Math.hypot(DAM.x - p.x, DAM.z - p.z) < 30) {
      const next = nextAtDam(this.progress);
      list.push({ id: next ?? 'vanne', at: next?.startsWith('breche') ? this.onGround(BREACH.x, BREACH.z, 0).setY(0.4) : this.onGround(VALVE.x, VALVE.z, 0) });
    }
    return list;
  }

  private offerEnergies(offer: (key: string, at: THREE.Vector3, run: () => void, more?: Partial<Target>) => void) {
    const { progress } = this;
    for (const { id, at } of this.works) {
      const key = `energie-${id}`, kind = id.split('-')[0], more = { extra: kind === 'breche' ? 1.4 : 0.7, lift: kind === 'breche' ? 0.6 : 1, grab: kind === 'panneau' ? 1.2 : 1 }, energy = energyOf(id), cost = costOf(id);
      const tell = (label: string) => offer(key, at, () => {}, { ...more, ready: () => false, cursor: 'oeil', label }), need = cost ? `${cost[1]} ${ITEMS[cost[0]].name.toLowerCase()}${cost[1] > 1 && !ITEMS[cost[0]].name.endsWith('s') ? 's' : ''}` : '';
      const count = `${fixedOf(progress, energy)} sur ${WORKS[energy].length}`;
      if (progress.energy.includes(id)) tell({ panneau: `Panneau en marche : il suit le soleil (${count})`, eolienne: `Éolienne graissée : elle donne son courant (${count})`, vanne: "Le barrage tient : sa roue donne son courant" }[kind]!);
      else if (canRestore(progress, id)) offer(key, at, () => this.mendEnergy(id, at), { ...more, label: { panneau: isFallen(id) ? `Redresser et caler le panneau (${need})` : `Essuyer le sable du panneau (${need})`, eolienne: `Presser une olivis dans le graisseur (${need})`, breche: `Boucher la brèche (${need})`, vanne: 'Ouvrir la vanne' }[kind]! });
      else tell({ panneau: isFallen(id) ? `Panneau tombé. Pour le caler, il faudrait ${need}` : `Panneau couvert de sable. Pour l'essuyer, il faudrait ${need}`, eolienne: `Elle grince et n'avance pas. Il lui faudrait de l'huile : ${need}`, breche: `Le barrage est crevé. Pour boucher la brèche, il faudrait ${need}` }[kind] ?? '');
    }
  }

  /** Un morceau du vieux monde repart. Le dernier d'une énergie la rallume tout entière. */
  private mendEnergy(id: string, at: THREE.Vector3) {
    const { progress, audio } = this;
    if (!restore(progress, id)) return;
    const energy = energyOf(id), kind = id.split('-')[0], up = at.clone().setY(at.y + 1);
    this.known = null;
    if (kind === 'eolienne' || kind === 'vanne') audio.creak(1);
    else if (kind === 'panneau' && !isFallen(id)) audio.scratch();
    else audio.craft();
    this.puffs.emit(up, { panneau: '#c9ab7c', eolienne: '#b7a83c', breche: '#8a6b46', vanne: '#dbeaee' }[kind]!, 16, { size: 0.07, spread: 1.5, up: 1.1, gravity: 3 });
    chronicle.add(`Énergie : ${id} réparé`);
    this.quiet = 0;
    if (!flows(progress, energy)) {
      if (kind !== 'breche') this.advise('reparer');
      return;
    }
    audio.repaired();
    this.puffs.emit(up, '#ffe2a0', 26, { size: 0.07, spread: 2, up: 1.8, gravity: 1.2, life: 1.8 });
    this.murmur(({ soleil: 'soleil', vent: 'souffle', eau: 'ruisseau' } as const)[energy]);
    this.world.sleeper.stir();
    chronicle.add(`Énergie rallumée : ${energy}`);
  }

  /** La cascade s'entend de loin, et la roue éclabousse. */
  private pourDam(dt: number, now = false) {
    const { dam } = this.world, { progress } = this, p = this.player.position, far = Math.hypot(dam.fall.x - p.x, dam.fall.z - p.z);
    this.world.restore(progress.energy);
    dam.update(dt, WORKS.eau.filter((id) => id !== 'vanne' && progress.energy.includes(id)).length, progress.energy.includes('vanne'), now);
    if (far > 34) return;
    this.audio.stream = Math.max(this.audio.stream, clamp(1 - (far - 5) / 26) * 1.6);
    if (far < 16) this.advise('barrage');
    if (Math.random() < dt * 40) this.puffs.emit(dam.turning && Math.random() < 0.35 ? dam.spout : dam.fall, '#dbeaee', 1, { size: 0.06, spread: 0.9, up: 0.7, gravity: 4, life: 0.7 });
  }

  /** Ce qu'on peut réparer sur-le-champ, pièces en poche, sans aller loin : une bulle le montre au-dessus. */
  get mendable(): { key: string; at: THREE.Vector3; items: readonly Item[] }[] {
    const { progress } = this, p = this.player.position, list: { key: string; at: THREE.Vector3; items: readonly Item[] }[] = [];
    if (progress.intro !== 'libre' || this.reading || this.player.sitting || this.scope) return list;
    const near = (x: number, z: number) => Math.hypot(x - p.x, z - p.z) < MEND_SIGHT;
    const { position } = this.waterer, parts = progress.machines ? partsAtHand(progress) : [];
    if (parts.length && near(position.x, position.z)) list.push({ key: 'arroseur', at: position.clone().setY(position.y + 1.25), items: parts });
    const whole = !missingFor(progress).length, blade = countOf(progress.bag, 'aube') > 0;
    for (const place of PLACES) {
      if (progress.places.includes(place.id) || !near(place.x, place.z)) continue;
      const items = place.kind === 'roue' && blade ? (['aube'] as const) : place.kind === 'pylone' && whole && pylonState(progress, place.id) === 'a-reparer' ? REPAIR : null;
      if (items) list.push({ key: place.id, at: new THREE.Vector3(place.x, place.kind === 'roue' ? CLEARING.waterY + 1.75 : this.world.groundAt(place.x, place.z) + 2.5, place.z), items });
    }
    for (const { id, at } of this.works) {
      const cost = costOf(id);
      if (cost && near(at.x, at.z) && canRestore(progress, id)) list.push({ key: id, at: at.setY(at.y + (id.startsWith('panneau') ? 3 : 2.3)), items: [cost[0]] });
    }
    return list;
  }

  /** Il retrouve son bras : l'œil s'allume, la roue grince, hésite, puis part. */
  private mendWheel(place: Place) {
    if (!repairWheel(this.progress)) return;
    this.audio.craft();
    this.awaken(place);
    this.audio.creak(1);
    for (const at of [500, 1100, 1900]) setTimeout(() => this.audio.creak(0.8), at);
  }

  /** L'eau tombe de la roue, et on l'entend de près. */
  private pourWheel(dt: number) {
    const { wheel } = this.world, p = this.player.position, far = Math.hypot(wheel.spout.x - p.x, wheel.spout.z - p.z);
    wheel.update(dt, this.progress.places.includes('roue'), false, p);
    this.audio.stream = wheel.turning ? clamp(1 - (far - 2) / 13) : 0;
    if (wheel.turning && far < 26 && Math.random() < dt * 26) this.puffs.emit(wheel.flowing && Math.random() < 0.4 ? wheel.fall : wheel.spout, '#dbeaee', 1, { size: 0.045, spread: 0.3, up: 0.25, gravity: 6, life: 0.5 });
  }

  /** La mousse cède : ce qu'il gardait rejoint le grand coffre, que les quatre géants partagent. */
  private clearFar(giant: Giant) {
    const hatch = this.camp.far.get(giant.id)!;
    this.audio.scratch();
    this.puffs.emit(hatch.mouth, '#6f8a3a', 22, { size: 0.09, spread: 1.4, up: 1, gravity: 4 });
    for (const stack of openHoard(this.progress, giant.id)) this.layDown(stack);
    this.audio.hatch();
    this.world.giants[GIANTS.indexOf(giant)].stir();
    this.quiet = 0;
    this.advise('coffres');
    chronicle.add(`Coffre dégagé : ${giant.id}`);
  }

  /** Un câble, un fusible : le courant passe, et la route avance d'un pas. */
  private mend(place: Place) {
    const { progress } = this;
    if (!repairPylon(progress, place.id)) return;
    this.audio.craft();
    this.awaken(place);
    const giant = wokenBy(progress, place.id);
    if (!giant) return;
    wake(progress, giant);
    this.stale = true;
    const sleeper = this.world.giants[GIANTS.indexOf(giant)];
    sleeper.dormant = false;
    sleeper.stir();
    this.audio.heave();
    chronicle.add(`Géant réveillé : ${giant.id}`);
    const voice = GEANTS[giant.id];
    // Le temps de voir ses lampes s'allumer.
    setTimeout(() => this.say({ who: voice.nom, lines: voice.reveil, giant: true, from: giant.id, done: () => {
      this.gift(giant, 5, 2);
      this.quiet = 0;
      this.murmur('rangee');
      this.quiet = 25;
    } }), 1600);
  }

  /** Des graines que quelqu'un avait mises de côté. */
  private openCache(place: Place) {
    const item: Item = place.id === 'caisse-etang' ? 'songe' : 'braisette';
    this.freeHand(item);
    const left = add(this.progress.bag, item, 4);
    if (left === 4) return this.refuse();
    this.progress.taken.push(place.id);
    if (left) this.layDown({ item, count: left });
    this.sendSeeds(item, this.onGround(place.x, place.z, 0.5), 4 - left, 0);
    this.murmur('cache');
  }

  /** Vent qui sort du Nord, à l'endroit du joueur : 0 à 1. */
  gale = 0;
  /** Toute l'énergie du monde est-elle réunie ? */
  get northOpen(): boolean {
    return allPower(this.progress);
  }
  /** Le froid du Nord, de 0 à 1. */
  cold = 0;
  /** Gelé : tout devient blanc, puis il se réveille près d'un poêle. Secondes écoulées, ou -1. */
  private swoon = -1;
  /** Dernier poêle où il s'est réchauffé. */
  private hearth = HEATERS[0];
  /** Givre sur l'image, de 0 à 1. */
  get frost() {
    return this.swoon < 0 ? this.cold * this.cold * 0.75 : clamp(this.swoon < 1.4 ? 0.75 + this.swoon / 4 : (3.4 - this.swoon) / 2);
  }

  /** Entre deux poteaux, le froid monte ; près du poêle, il s'en va (idée de Barbatronic). */
  private freeze(dt: number) {
    const { player, companion } = this, p = player.position;
    if (this.swoon >= 0) {
      const before = this.swoon;
      this.swoon += dt;
      if (before < 1.4 && this.swoon >= 1.4) {
        // Le dernier poêle, du côté où l'on arrivait.
        player.place(this.hearth.x, this.hearth.z + 2.6);
        companion.place(player.position);
        this.cold = 0.35;
        this.quiet = 0;
        this.murmur('gele');
        chronicle.add('Gelé dans le blizzard');
      }
      if (this.swoon > 3.4) this.swoon = -1;
      return;
    }
    const { heater, warmth } = heaterAt(p.x, p.z), inside = northShare(p.x, p.z) > 0.5;
    // Assis contre la malle, à dessiner ou à lire, le froid attend : rien ne l'interrompt.
    const held = player.sitting || !!this.reading || !!this.study;
    this.cold = held ? Math.min(this.cold, chill(this.cold, dt, p.x, p.z)) : chill(this.cold, dt, p.x, p.z);
    if (inside && warmth > 0.3) {
      this.hearth = heater;
      this.advise('poele');
    }
    if (this.cold > 0.45 && warmth < 0.3) this.advise('froid');
    if (this.cold >= 1) this.swoon = 0;
    if (inside && Math.hypot(p.x - LAST.x, p.z - LAST.z) < 13) this.advise('dernier');
  }

  /** Le vent sec : il file sur la terre morte, grippe les rouages, et tombe dès qu'on revient au vert. */
  private blow(dt: number, dry: number) {
    const { progress, player } = this, { uDust } = atmosphere, before = progress.grit;
    // Au bord du monde, le vent devient un mur : il repousse au lieu d'arrêter net.
    const p = player.position, out = Math.hypot(p.x, p.z), edge = northness(p.x, p.z) < OUTER ? 0 : clamp((out - (WALK_RADIUS - 6)) / 5.5);
    if (edge > 0) {
      p.x -= (p.x / out) * edge * edge * 6.4 * dt;
      p.z -= (p.z / out) * edge * edge * 6.4 * dt;
      if (edge > 0.3) this.advise('bord');
    }
    // Le vent du Nord garde le passage : plus on approche, plus il pousse (idée de Barbatronic).
    const open = this.northOpen, gale = open ? 0 : galeAt(p.x, p.z), storm = open ? blizzardAt(p.x, p.z) : 0;
    this.world.openNorth(open);
    if (open) this.advise('nordOuvert');
    this.freeze(dt);
    // Dedans, le blizzard freine sans barrer la route.
    if (storm > 0) p.z += storm * (0.55 + 0.3 * Math.sin(atmosphere.uTime.value * 0.7)) * dt;
    if (gale > 0) {
      p.z += gale * gale * 7.6 * dt;
      if (gale > 0.35) this.advise('nord');
    }
    this.gale = damp(this.gale, Math.max(gale, storm * 0.85), 2, dt);
    atmosphere.uSnow.value = this.gale;
    // Derrière une haie, le vent sec ne passe presque plus.
    const force = Math.max(edge, dry * (1 - 0.9 * (this.site.walls && this.site.way && inLee(this.site.walls, this.site.way, p.x, p.z) ? 1 : hedgeAt(progress.eco, p.x, p.z))) * (1 - atmosphere.uRain.value * 0.5));
    uDust.value = damp(uDust.value, force, 1.6, dt);
    if (this.pace > 1) progress.grit = 0;
    else gritty(progress, dt, force, homeland(p.x, p.z) === 'ouest' ? 1.7 : 1);
    player.grit = Math.max(progress.grit, this.swoon >= 0 ? 1 : this.cold * 0.55);
    if (before < 0.35 && progress.grit >= 0.35) this.advise('vent');
    if (before < 0.75 && progress.grit >= 0.75) {
      this.murmur('vent');
      chronicle.add('Rouages grippés par le vent sec');
    }
    if (force > 0.4 && Math.random() < dt * 9 * progress.grit) {
      const at = player.position.clone();
      at.y += 0.5 + Math.random() * 0.6;
      this.puffs.emit(at, '#b08a58', 1, { size: 0.045, spread: 0.7, up: 0.5, gravity: 1.5, life: 0.7 });
    }
  }

  /** L'endroit remarqué en peignant, tant que la marque tient. */
  get clueSpot(): { at: THREE.Vector3; text: string; fresh: boolean } | null {
    const { clue } = this.progress;
    if (!clue || this.reading || this.player.sitting) return null;
    return { at: this.onGround(clue.x, clue.z, 0), text: clue.sign, fresh: this.pointing > 0 };
  }

  private feed() {
    if (!feedLamp(this.progress)) return;
    this.companion.open(0.8);
    this.gulp();
    if (!this.progress.asleep && !this.dozing) this.murmur('merci');
  }

  /** Il presse le fruit sur ses rouages : quelques gouttes dorées, et plus un grincement. */
  private oilUp() {
    if (!oil(this.progress)) return;
    this.audio.gulpOil();
    this.puffs.emit(this.player.handPosition(), '#d9c04a', 9, { size: 0.04, spread: 0.5, up: 0.5, gravity: 5 });
    this.advise('huile');
  }

  /** Une graine tombe dans la lanterne, ou elle en brûle une. */
  private gulp() {
    this.companion.swallow();
    this.audio.pick(1);
    this.puffs.emit(this.companion.mouth(), '#d8ffb0', 10, { size: 0.05, spread: 0.7, up: 1, gravity: 0.6, life: 1.1 });
  }

  /** Ce que la malle sait de sa nuit. `sec` : la terre la vide en ce moment même. */
  get vigil(): { state: 'dort' | 'sec' | 'tient' | 'manque'; until: number } {
    const { progress } = this;
    if (progress.asleep) return { state: 'dort', until: 0 };
    if (this.dry > 0.5) return { state: 'sec', until: 0 };
    const until = underLight(progress, this.companion.position.x, this.companion.position.z) ? null : dozesAt(progress, this.hour, nightAt);
    return until === null ? { state: 'tient', until: 0 } : { state: 'manque', until };
  }

  /** Chaque soir, avant qu'il fasse noir, elle dit si elle a de quoi veiller. */
  private bidNight() {
    const { hour } = this;
    if (this.dusk < DUSK && hour >= DUSK) this.toBid = true;
    if (hour < DUSK || hour > DUSK + 2) this.toBid = false;
    this.dusk = hour;
    if (!this.toBid || this.speech || this.reading || this.frozen || this.progress.asleep || this.cutOff) return;
    const { state } = this.vigil;
    // Quand tout va bien, elle attend son tour pour le dire.
    if (state === 'tient' && this.quiet > 0) return;
    this.toBid = false;
    if (state === 'tient') this.advise('veillee');
    else this.murmur('veille');
  }

  /** Position au sol d'une plante, gardée en mémoire. */
  private spotOf(p: Wild): THREE.Vector3 {
    let at = this.spots.get(p.id);
    if (!at) this.spots.set(p.id, (at = new THREE.Vector3(p.x, this.world.groundAt(p.x, p.z), p.z)));
    return at;
  }

  /** Fait avancer la nature d'un coup, pour voir l'effet d'un réglage. */
  skip(days: number) {
    const { eco, rules } = this.progress;
    for (let done = 0; done < days; done += 0.04) stepEco(eco, 0.04, rules, Math.random, this.site);
    this.stale = true;
  }

  /** Fait vivre la prairie, par petits pas réguliers. */
  private live(dt: number, time: number) {
    const { progress } = this, { eco, rules } = progress;
    if (!this.frozen) this.ecoClock += dt * this.pace;
    atmosphere.uShake.value.w += dt;
    let stepped = false;
    if (this.ecoClock >= (this.pace > 1 ? 8 : ECO_STEP)) {
      const nests = progress.logs.filter((l) => stageOf(l) === 'nid').length;
      const around = { gites: progress.placed.filter((s) => s.kind === 'gite').length + nests, feeders: progress.placed.filter(isFed).length, beds: progress.beds.filter(isRipe).length, ponds: progress.ponds.length, rained: progress.ponds, wet: Math.max(atmosphere.uRain.value, atmosphere.uWet.value), field: progress.beds.map((b) => ({ x: b.x, z: b.z, g: Math.max(0.55, b.growth ?? 0) })) };
      const buzzing = eco.insects, met = new Set(eco.met);
      chronicle.now = `J${progress.day} ${this.hour.toFixed(1)}h`;
      const before = eco.plants.filter((w) => w.kind !== 'herbe' && !w.dead);
      const sprouts = stepEco(eco, this.ecoClock / DAY_SECONDS, rules, Math.random, this.site, around);
      if (this.northOpen) snowbloom(eco, (this.ecoClock / DAY_SECONDS) * rules.speed, Math.random);
      this.rot((this.ecoClock / DAY_SECONDS) * rules.speed);
      this.ecoClock = 0;
      this.stale = stepped = true;
      const bare = eco.plants.find((w) => falls(w, rules));
      if (bare && !this.player.busy) this.fell(bare);
      const alive = new Set(eco.plants);
      for (const w of before) if (w !== bare && (!alive.has(w) || w.dead)) chronicle.add(`${nameOfKind(w.kind)} n° ${w.id} : ${w.dead ? 'arbre mort' : w.g <= 0 ? 'morte, terre trop sèche' : 'morte de vieillesse'} (${w.x.toFixed(0)}, ${w.z.toFixed(0)})`);
      for (const k of eco.met!) if (met.size && !met.has(k)) chronicle.add(`Nouvelle espèce : ${nameOfKind(k)}`);
      for (const s of sprouts) if (s.kind !== 'herbe') chronicle.add(`${nameOfKind(s.kind)} germe (${s.by}) (${s.x.toFixed(0)}, ${s.z.toFixed(0)})`);
      if (buzzing < 1.6 && eco.insects >= 1.6) this.murmur('insectes');
      if (eco.insects > 3 && eco.birds < 1 && !progress.placed.some((s) => s.kind === 'mangeoire')) this.advise('graines');
      if (met.size && eco.met!.some((k) => !met.has(k))) this.advise('nouvelle');
      for (const place of PLACES) if (place.kind !== 'pylone' && place.kind !== 'roue' && !progress.places.includes(place.id) && readiness(progress, place) >= 1) this.awaken(place);
      if (!progress.machines && readyForMachines(progress)) {
        progress.machines = true;
        this.murmur('machines');
      }
      for (const s of sprouts) {
        const at = new THREE.Vector3(s.x, this.world.groundAt(s.x, s.z), s.z);
        if (s.by === 'insectes' && s.kind !== 'herbe') this.insects.visit(at, s.kind);
        if (at.distanceTo(this.player.position) < 14) this.puffs.emit(at, '#a9c46a', 3, { size: 0.04, spread: 0.3, up: 0.5, gravity: 0.8, life: 0.9 });
      }
      if (sprouts.length && balanceOf(eco, rules).total > rules.tip) this.advise('revient');
      if (this.spots.size > eco.plants.length * 2 + 50) this.spots.clear();
    }
    // Un pas de la nature et sa mise en place ne tombent jamais sur la même image : sinon elle arrive en retard.
    if (this.stale && !stepped) {
      this.stale = false;
      this.counts = census(eco);
      this.world.grow(eco);
    }
    this.world.showLife(eco, this.pace > 1 ? dt * 5 : dt);

    if (this.frozen) {
      this.beacons.update(dt, time, progress.places, progress.taken, this.player.position, currentOf(progress));
      return;
    }

    // Le grand vent casse de lui-même quelques branches.
    this.windfall -= dt * (atmosphere.uWind.value > 1.6 ? 1 : 0);
    if (this.windfall <= 0) {
      this.windfall = 45;
      const giving = eco.plants.filter((p) => isTreeKind(p.kind) && !p.dead && p.g > 0.7 && (p.wood ?? 0) > 0.6);
      const tree = giving[Math.floor(Math.random() * giving.length)];
      if (tree && progress.dropped.filter((d) => d.item === 'branche').length < 4) {
        const a = Math.random() * 6.28, at = this.onGround(tree.x + Math.cos(a) * 1.7, tree.z + Math.sin(a) * 1.7, 0.25);
        const drop = { item: 'branche' as const, count: 1, x: at.x, z: at.z };
        progress.dropped.push(drop);
        this.showDrop(drop);
      }
    }

    // La terre morte : le coffre n'aime pas ça.
    const parched = dryness(progress, this.player.position.x, this.player.position.z);
    this.barren = parched > 0.8 ? this.barren + dt : 0;
    this.blow(dt, parched);
    if (this.barren > 2.5) this.advise('sterile');
    const low = progress.lamp, saved = progress.lantern[0]?.count ?? 0;
    this.bidNight();
    this.dry = damp(this.dry, dryness(progress, this.companion.position.x, this.companion.position.z), 2.5, dt);
    tick(progress, dt * this.pace, atmosphere.uNight.value, atmosphere.uRain.value, this.dry, this.pace > 1 || underLight(progress, this.companion.position.x, this.companion.position.z));
    if ((progress.lantern[0]?.count ?? 0) < saved) this.gulp();
    this.soakPonds(dt, time);
    this.pourWheel(dt);
    this.pourDam(dt);
    this.beacons.update(dt, time, progress.places, progress.taken, this.player.position, currentOf(progress));
    this.world.power.update(time, progress.places, this.beacons.levels);
    if (this.dry > 0.5 && !progress.asleep && ((low >= 0.5 && progress.lamp < 0.5) || (low >= 0.25 && progress.lamp < 0.25))) this.murmur('retour');
    if (progress.asleep !== this.dozing) {
      chronicle.add(progress.asleep ? 'La malle s\'endort' : 'La malle se réveille');
      this.dozing = progress.asleep;
      this.speech = null;
      this.murmur(this.dozing ? 'dodo' : 'reveil');
    }
    if (time > 5) this.advise('debut');
    if (time > this.nextRoad) {
      this.nextRoad = time + 30;
      if (!progress.eco.woken?.length && balanceOf(eco, rules).total > 0.7) this.advise('route');
      const others = progress.eco.woken?.length ?? 0;
      if (others > (progress.advice.fil ?? 0) && !progress.healed.includes(`fil-${others}`)) this.advise('fil');
    }
    if (progress.clue) {
      this.pointing -= dt;
      // Deux jours après, ou une fois sur place, la marque s'efface.
      const { x, z, day } = progress.clue, p = this.player.position;
      if (day < progress.day - 1 || Math.hypot(x - p.x, z - p.z) < 2.2) {
        progress.clue = null;
        this.audio.pick(1);
      }
    }
    if (time > 240 && parched < 0.1 && progress.learned > 6 && !progress.album.some((page) => page.day === progress.day)) this.advise('peindre');
    if (time > this.nextCensus) {
      this.nextCensus = time + 20;
      if (progress.herbier.candeline && balanceOf(eco, rules).excess > 0.6) this.advise('monotone');
    }
    // Une fleur connue qui penche, tout près : la malle le remarque.
    if (this.quiet <= 0) {
      const p = this.player.position, sad = eco.plants.some((w) => w.kind !== 'herbe' && !isTreeKind(w.kind) && w.g > 0.5 && Math.hypot(w.x - p.x, w.z - p.z) < 5 && progress.herbier[w.kind] && thirstOf(eco, w) > 0.35);
      if (sad) this.advise('soif');
    }
    if (time > 75 && this.dry < 0.2) this.advise('loin');
    if (progress.herbier.lueur && progress.learned > 12 && this.sowing) this.advise('semer');
    if (countOf(progress.bag, 'branche') >= 2 && !progress.asleep) this.advise('houe');
  }

  /** Au pied du géant ou sous la voile : le grand coffre est à portée de main. */
  get atCamp() {
    return this.nearHatch !== null;
  }

  /** Le coffre à portée : « maison », le nom d'un géant lointain, ou null. */
  private get nearHatch(): string | null {
    const { position } = this.player, { hatches, camp } = this.progress;
    for (const [id, hatch] of this.camp.far) if (hatches.includes(id) && position.distanceTo(hatch.foot) < 3.4) return id;
    return camp.hatch && (position.distanceTo(this.camp.hatchFoot) < 3.4 || (this.progress.camp.tent && position.distanceTo(this.camp.tentAt) < 3.6)) ? 'maison' : null;
  }

  /** Le ventre ouvert le plus proche, pour y accrocher la bulle. */
  get hatchMouth(): THREE.Vector3 {
    return this.camp.far.get(this.nearHatch ?? '')?.mouth ?? this.camp.hatchMouth;
  }

  /** Où l'atelier peut se servir, en plus de la malle. */
  get supplies(): Bag {
    return this.atCamp ? this.progress.chest : [];
  }

  /** Au camp sans la malle, qui dort ailleurs : il reste la main et le grand coffre. */
  get bagAway() {
    return this.cutOff && (this.atCamp || !!this.feederOpen || !!this.logOpen);
  }

  openBag(suggested: Item | null = null) {
    if (this.drawn) return this.takePencil();
    if (this.frozen || this.visiting) return;
    if ((this.player.busy && this.seated !== 'regarde') || (this.cutOff && !this.atCamp)) return;
    this.suggested = suggested;
    this.bagOpen = true;
    // Près du géant, son ventre s'ouvre en même temps que la malle.
    this.chestOpen = this.atCamp;
    if (this.chestOpen) this.audio.hatch();
    if (!this.progress.asleep) this.companion.call();
  }

  /** Les cases de la mangeoire, à côté de celles de la malle. */
  private openFeeder(shelter: Shelter) {
    if (this.frozen || (this.player.busy && this.seated !== 'regarde')) return;
    this.feederOpen = shelter;
    this.suggested = this.progress.bag.find((s, i) => i !== HAND && s && edible(s.item))?.item ?? null;
    this.bagOpen = true;
    this.chestOpen = false;
    this.audio.pick(0);
  }

  /** Où accrocher la bulle : la mangeoire ouverte, le ventre du géant, ou null pour la malle. */
  get bagAnchor(): THREE.Vector3 | null {
    const feeder = this.feederOpen && this.shelters.find((s) => s.data === this.feederOpen);
    if (this.logOpen) return this.splash.copy(this.onGround(logPoint(this.logOpen, 1.4).x, logPoint(this.logOpen, 1.4).z, 0)).clone();
    return feeder ? feeder.at : this.bagAway ? this.hatchMouth : null;
  }

  /** Depuis sa bulle : on la démonte. */
  dismantleFeeder() {
    const shelter = this.shelters.find((s) => s.data === this.feederOpen);
    this.bagOpen = false;
    this.feederOpen = null;
    if (shelter) this.dismantle(shelter);
  }

  // --- Observer un animal avec un outil ---

  private observeAnimal(animal: Animal, creature: Creature, spyglass: boolean) {
    if (spyglass) return this.openScope('longuevue', creature);
    if (FAUNA[animal].family === 'insecte') return this.openScope('loupe', creature);
    const look = (seconds: number, then: () => void) => {
      this.detain(creature, seconds + 1.5);
      this.study = { at: creature.position, clarity: 0 };
      this.player.sketch(creature.position, seconds, () => {
        this.study = null;
        then();
      });
    };
    if (this.progress.bestiaire[animal] === 2) return look(SKETCH_SECONDS, () => this.audio.pick(1));
    this.portray(creature);
  }

  /** Garde une bête sur place, le temps de la regarder. */
  private detain({ kind, key }: Creature, seconds: number) {
    const { family } = FAUNA[kind];
    if (kind === 'herisson') this.hedgehog.hold(seconds);
    else if (FOREST.includes(kind)) this.forestLife.hold(key, seconds);
    else if (family === 'bete') this.pondLife.hold(key, seconds);
    else (family === 'insecte' ? this.insects : this.birds).hold(key, seconds);
  }

  // --- Regarder à travers un verre ---

  /** Longue-vue en main : porte-t-on l'œil dedans d'un simple geste ? */
  get hasSpyglass() {
    return this.progress.bag[HAND]?.item === 'longuevue';
  }

  openScope(tool: Look['tool'], subject: Creature | null = null, at?: THREE.Vector3, yaw?: number) {
    if (this.player.busy || this.reading || this.frozen || this.visiting) return;
    const p = this.player.position, aim = at ?? subject?.position ?? p, dx = aim.x - p.x, dz = aim.z - p.z;
    const hung = tool === 'loupe' && subject ? this.insects.viewOf(subject.key) : null;
    const toward = yaw ?? hung ?? (Math.hypot(dx, dz) > 0.1 ? Math.atan2(dx, dz) : this.player.heading);
    const rise = tool === 'longuevue' && subject ? Math.atan2(aim.y + 0.15 - (p.y + 1.45), Math.hypot(dx, dz)) : tool === 'loupe' ? (hung === null ? -0.42 : -0.12) : -0.04;
    this.scope = { tool, at: aim, yaw: toward, pitch: rise, zoom: subject ? 0.6 : 0.3, subject, fixed: tool === 'loupe' && !!subject, age: 0 };
    this.speech = null;
    this.audio.pick(0);
  }

  closeScope() {
    if (this.session) this.session.glance = 0;
    this.scope = null;
  }

  /** Dessine la bête qu'on a dans le verre. */
  drawThrough() {
    const { scope } = this, c = scope?.subject;
    if (!scope || !c || this.progress.bestiaire[c.kind] === 2) return;
    this.portray(c, scope.tool);
  }

  /** Suit le regard : qui est au milieu du verre ? */
  private peer(dt: number) {
    const { scope, player } = this;
    if (!scope || this.session) return;
    scope.age += dt;
    const tool = this.progress.bag[HAND]?.item;
    if (tool !== scope.tool) return this.closeScope();
    player.lookTo(scope.yaw);
    if (scope.tool === 'loupe') {
      if (scope.fixed && scope.subject) this.detain(scope.subject, 2);
      else {
        // Devant un gîte : l'insecte posé le plus proche du milieu, d'abord ceux qu'on ne connaît pas.
        const near = this.insects.creatures.filter((c) => c.position.distanceTo(scope.at) < 0.42 && (c.position.x - scope.at.x) * Math.sin(scope.yaw) + (c.position.z - scope.at.z) * Math.cos(scope.yaw) < 0.05);
        scope.subject = near.sort((a, b) => Number(this.progress.bestiaire[a.kind] === 2) - Number(this.progress.bestiaire[b.kind] === 2) || a.position.distanceTo(scope.at) - b.position.distanceTo(scope.at))[0] ?? null;
        if (scope.subject) this.detain(scope.subject, 2);
      }
      return;
    }
    const eye = player.position.clone().setY(player.position.y + 1.45), look = new THREE.Vector3(Math.sin(scope.yaw) * Math.cos(scope.pitch), Math.sin(scope.pitch), Math.cos(scope.yaw) * Math.cos(scope.pitch)), to = new THREE.Vector3();
    let best = 0.9985 - (1 - scope.zoom) * 0.008;
    scope.subject = null;
    for (const c of [...this.birds.creatures, ...this.insects.creatures, ...this.pondLife.creatures, ...this.forestLife.creatures, ...(this.hedgehog.present && this.hedgehog.curled <= 0 ? [this.hedgehog] : [])]) {
      const far = to.copy(c.position).setY(c.position.y + 0.12).sub(eye).length();
      if (far > 34) continue;
      const d = to.divideScalar(far).dot(look);
      if (d <= best) continue;
      best = d;
      scope.subject = c;
    }
  }

  // --- Fabriquer et poser ---

  /** S'assoit avec la malle et se met à l'ouvrage. Faux s'il manque quelque chose. */
  make(recipe: Recipe): boolean {
    if (this.cutOff || !hasRoom(this.progress.bag, recipe, this.supplies)) return false;
    if (this.seated === 'debout') this.sit(this.player.heading);
    if (this.seated !== 'regarde') return false;
    this.bagOpen = false;
    const { fibre = 0, branche = 0 } = recipe.needs, hands = new Handwork(fibre / (fibre + branche), recipe.seconds);
    this.work = { recipe, done: 0, hands };
    this.player.startWork(createItem(recipe.makes), hands);
    return true;
  }

  /** L'objet se monte pièce par pièce. S'il se relève, rien n'est perdu : tout est resté dans la malle. */
  private tinker(dt: number) {
    const { work, player } = this;
    if (!work) return;
    if (!player.sitting) {
      this.work = null;
      player.startWork(null);
      return;
    }
    if (this.reading) return;
    this.companion.open(0.25);
    work.done += dt / work.recipe.seconds;
    player.showWork(work.done);
    if (work.hands.update(dt, work.done)) this.chip(work.hands.task);
    if (work.done < 1) return;
    this.work = null;
    if (craft(this.progress.bag, work.recipe, this.supplies)) {
      this.audio.pick(0);
      this.fly(createItem(work.recipe.makes), player.workAt(), () => this.companion.swallow());
    }
    player.startWork(null);
  }

  /** L'outil vient de mordre : un bruit, et ce qui s'envole. */
  private chip(task: Task) {
    const { player, audio, shavings } = this, at = player.workAt();
    if (task === 'taille') {
      audio.whittle();
      shavings.emit(at, player.heading, 'ecorce', 4 + Math.floor(Math.random() * 3));
    } else if (task === 'frappe') {
      audio.knock();
      shavings.emit(at, player.heading, 'eclat', 5);
      this.puffs.emit(at, '#d9bd90', 4, { size: 0.03, spread: 0.6, up: 0.5, gravity: 1.5, life: 0.7 });
    } else {
      audio.cinch();
      shavings.emit(at, player.heading, 'filasse', 5);
    }
  }

  /** Mangeoire ou gîte tenu en main. */
  get placeable(): Placeable | null {
    const item = this.progress.bag[HAND]?.item;
    return isPlaceable(item) ? item : null;
  }

  place(x: number, z: number) {
    this.known = null;
    const kind = this.placeable, hand = this.progress.bag[HAND];
    if (!kind || !hand || this.player.busy || this.world.groundAt(x, z) < CLEARING.waterY + 0.15) return;
    const at = this.onGround(x, z, 0);
    this.player.act(at, () => {
      if (--hand.count <= 0) this.progress.bag[HAND] = null;
      const shelter: Shelter = { kind, x: at.x, z: at.z, food: Array.from({ length: kind === 'mangeoire' ? FEEDER_SLOTS : 0 }, () => null) };
      this.progress.placed.push(shelter);
      this.showShelter(shelter);
      this.audio.step(1);
      this.puffs.emit(at, '#a08a66', 9, { size: 0.08 });
    });
  }

  private showShelter(data: Shelter) {
    const at = this.onGround(data.x, data.z, 0), group = new THREE.Group();
    const b = new MeshBuilder();
    buildShelter(b, data.kind);
    const body = new THREE.Mesh(b.build(), styledMaterial({ grain: 0.2 }));
    body.castShadow = body.receiveShadow = true;
    const seeds = new THREE.Mesh(new MeshBuilder().ball(0.17, '#c79a4e', { scale: [1.2, 0.35, 0.9] }).build(), body.material);
    seeds.position.y = 0.985;
    group.add(body, seeds);
    group.position.copy(at);
    group.rotation.y = data.x * 0.7;
    this.group.add(group);
    this.shelters.push({ data, group, seeds, at });
  }

  /** Démonter prend du temps et se voit : on ne le fait plus par erreur. */
  private dismantle(shelter: (typeof this.shelters)[number]) {
    if (this.player.busy) return;
    const { bag } = this.progress;
    if (!this.cutOff && add(bag.map((s) => s && { ...s }), shelter.data.kind)) return this.refuse();
    this.wrecking = { shelter, left: DISMANTLE_SECONDS, beat: 0.3 };
    this.player.sketch(shelter.at, DISMANTLE_SECONDS, () => {
      this.wrecking = null;
      if (this.shelters.includes(shelter)) this.takeBack(shelter);
    });
  }

  /** Avancement du démontage, de 0 à 1, ou null. */
  get wreckage(): number | null {
    return this.wrecking && 1 - this.wrecking.left / DISMANTLE_SECONDS;
  }

  private wreck(dt: number) {
    const { wrecking } = this;
    if (!wrecking) return;
    wrecking.left = Math.max(0, wrecking.left - dt);
    const { group, at } = wrecking.shelter;
    group.rotation.z = Math.sin(wrecking.left * 26) * 0.025;
    if ((wrecking.beat -= dt) > 0) return;
    wrecking.beat = 0.35 + Math.random() * 0.4;
    this.audio.tap();
    this.puffs.emit(at.clone().setY(at.y + 0.8), '#c9a878', 3, { size: 0.04, spread: 0.8, up: 0.6, gravity: 3 });
  }

  /** Un second geste attend-il ici ? E n'agit alors qu'une fois relâché, pour laisser le temps de choisir. */
  get torn(): boolean {
    return !!this.target && !this.reading && !!this.second();
  }

  private second() {
    const p = this.player.position;
    return this.targets().find((t) => t.second && Math.hypot(t.at.x - p.x, t.at.z - p.z) - t.extra < REACH);
  }

  /** Clavier : E gardé appuyé, près d'une mangeoire, d'un gîte ou d'un arbre chargé de fruits. */
  pry() {
    if (this.visiting) return;
    const other = this.player.sitting ? undefined : this.second();
    if (other) return this.perform(other);
    const p = this.player.position, target = this.targets().find((t) => t.slow && Math.hypot(t.at.x - p.x, t.at.z - p.z) < REACH);
    if (target && !this.player.busy) target.run();
  }

  private takeBack(shelter: (typeof this.shelters)[number]) {
    const { data, group, at } = shelter;
    this.freeHand(data.kind);
    if (add(this.progress.bag, data.kind)) return this.refuse();
    for (const stack of data.food) {
      const left = stack ? add(this.progress.bag, stack.item, stack.count) : 0;
      if (stack && left) this.layDown({ item: stack.item, count: left });
    }
    this.audio.pick(0);
    this.fly(createItem(data.kind), at.clone().setY(at.y + 0.6), () => this.companion.swallow());
    group.removeFromParent();
    this.shelters = this.shelters.filter((s) => s !== shelter);
    this.progress.placed = this.progress.placed.filter((s) => s !== data);
  }

  private feedBird(perch: number, favourite?: Species | Tree) {
    if (this.visiting) return;
    const species = eatSeed(this.progress, perch, Math.random(), favourite);
    if (!species) return;
    // L'oiseau laisse tomber la graine quelque part où la terre vit encore.
    const { eco } = this.progress;
    for (let tries = 0; tries < 12; tries++) {
      const near = eco.plants[Math.floor(Math.random() * eco.plants.length)];
      if (!near || near.dead) continue;
      const a = Math.random() * 6.28, d = 1 + Math.random() * 4, x = near.x + Math.cos(a) * d, z = near.z + Math.sin(a) * d;
      if (sowAt(eco, species, x, z, this.site) !== 'ok') continue;
      this.stale = true;
      this.puffs.emit(this.onGround(x, z, 0.5), '#fff0c4', 4, { size: 0.03, spread: 0.3, up: 0.4, gravity: 0.6, life: 1 });
      return;
    }
  }

  // --- Trouvailles : les deux lentilles ---

  /** Un câble et un fusible par pylône, à quelques pas de la route, dans la terre sèche. */
  private scatterParts(lay: (id: string, item: Item, at: THREE.Vector3, rot: [number, number, number], scale: number) => void) {
    const placed: { x: number; z: number }[] = [];
    PYLONS.forEach((pylon, n) => {
      const from = PYLONS.find((q) => q.id === pylon.prev) ?? pylon;
      REPAIR.forEach((item, k) => {
        const rng = createRng(4200 + n * 17 + k * 5);
        for (let tries = 0; tries < 900; tries++) {
          // Autour du chemin déjà ouvert : jamais plus loin que le pylône à réparer.
          const t = from === pylon ? 0 : 0.35 + rng() * 0.6, a = rng() * 6.283, r = 6 + rng() * 6.5 + tries / 150;
          const x = from.x + (pylon.x - from.x) * t + Math.cos(a) * r, z = from.z + (pylon.z - from.z) * t + Math.sin(a) * r;
          if (tries < 600 && (Math.hypot(x + 2.6, z - 1.6) < 12.5 || placed.some((p) => Math.hypot(p.x - x, p.z - z) < 5))) continue;
          // Aucune place libre en neuf cents essais : tant pis, au pied du pylône plutôt que nulle part.
          if (tries < 899 && !this.world.site.free(x, z, true)) continue;
          placed.push({ x, z });
          lay(`${item}-${pylon.id}`, item, this.onGround(x, z, item === 'cable' ? 0.16 : 0.13), [item === 'cable' ? -1.15 : 0.3, rng() * 6, 0.2], 1.7);
          return;
        }
      });
    });
  }

  /** L'œil lointain reste pris dans la croûte tant que le vert n'est pas revenu autour. */
  private freed(id: string) {
    return id !== 'tete-ouest' || this.progress.places.includes(id);
  }

  private scatterFinds() {
    const lay = (id: string, item: Item, at: THREE.Vector3, rot: [number, number, number], scale: number) => {
      const mesh = createItem(item);
      mesh.position.copy(at);
      mesh.rotation.set(...rot);
      mesh.scale.setScalar(scale);
      this.finds.push({ id, item, mesh, at });
      this.group.add(mesh);
    };
    // Têtes de machines éteintes, dans la terre sèche : leur œil fera une lentille.
    for (const [id, { x, z, turn }] of [['oeil', CLEARING.deadHead], ['tete-ouest', CLEARING.farHead]] as const) {
      const y = this.world.groundAt(x, z);
      const b = new MeshBuilder();
      b.cylinder(0.95, 0.95, 1.9, 9, '#8a7350', { at: [0, 0.35, 0], rot: [0.3, 0, Math.PI / 2 + 0.25] });
      for (const s of [-1, 1]) b.cylinder(1.02, 1.02, 0.24, 9, '#a39878', { at: [s * 0.86, 0.35 + s * 0.22, 0], rot: [0.3, 0, Math.PI / 2 + 0.25] });
      b.box(1.35, 0.62, 0.3, '#2e2f32', { at: [0, 0.55, 0.86], rot: [-0.15, 0, 0.25] }).box(1.5, 0.16, 0.5, '#74503a', { at: [-0.1, 0.95, 0.88], rot: [0.2, 0, 0.25] });
      b.cylinder(0.24, 0.24, 0.1, 8, '#1a1a1c', { at: [-0.36, 0.44, 1.03], rot: [Math.PI / 2, 0, 0] });
      b.tube([[-1.1, 0.3, -0.3], [-2.1, 0.5, 0.2], [-2.7, -0.2, 0.6]], 0.1, '#4b4a48', 8, 5);
      const head = new THREE.Mesh(b.build(), styledMaterial({ moss: 0.55, grain: 0.24 }));
      head.position.set(x, y - 0.05, z);
      head.rotation.y = turn;
      head.castShadow = head.receiveShadow = true;
      this.group.add(head);
      this.world.block({ x, z, r: 1.05 });
      head.updateMatrixWorld();
      lay(id, 'lentille', head.localToWorld(new THREE.Vector3(0.3, 0.63, 1.08)), [0, turn, 0.2], 1.5);
    }
    // Le bras du robot de la roue, échoué au bord de la mare, non loin de lui.
    const { pond } = CLEARING, away = Math.atan2(5.5 - pond.z, 10.2 - pond.x);
    let far = pond.r - 1.5;
    while (far < 12 && this.world.groundAt(pond.x + Math.cos(away) * far, pond.z + Math.sin(away) * far) < CLEARING.waterY + 0.16) far += 0.15;
    lay('aube-roue', 'aube', this.onGround(pond.x + Math.cos(away) * far, pond.z + Math.sin(away) * far, 0.16), [0.5, 0.7, 0.35], 1.7);
    this.world.openNorth(this.northOpen);
    this.world.wheel.update(0, this.progress.places.includes('roue'), true);
    this.pourDam(0, true);
    this.scatterParts(lay);
  }

  // --- Le camp et la rouille ---

  private dwell(dt: number, time: number) {
    const { progress, player, companion, camp } = this, rain = atmosphere.uRain.value;
    const sheltered = camp.covers(player.position, progress.camp.tent);
    if (!this.bagOpen) {
      this.chestOpen = false;
      this.feederOpen = this.logOpen = null;
    }
    camp.update(dt, progress.camp, progress.hatches, this.chestOpen || this.work ? this.nearHatch : null);
    camp.corners.forEach((c, i) => atmosphere.uSail.value[i].copy(c));
    atmosphere.uSailUp.value = progress.camp.tent ? 1 : 0;
    // L'eau file vers le coin bas et goutte.
    if (progress.camp.tent && rain > 0.2 && (this.drip -= dt * rain) <= 0) {
      this.drip = 0.1 + Math.random() * 0.16;
      this.puffs.emit(camp.corners[2], '#dbe8ec', 1, { size: 0.035, spread: 0.06, up: 0, gravity: 7, life: 0.8 });
    }
    weather(progress, this.frozen ? 0 : dt * Math.min(8, this.pace), rain, sheltered);
    player.rust = progress.rust;
    companion.rust = Math.max(progress.rust, progress.grit * 0.6);
    player.nestled = sheltered;
    if (progress.rust > 0.3 && !this.reading && time > this.nextCreak) {
      this.nextCreak = time + 4 + Math.random() * 7;
      this.audio.creak(progress.rust * 0.6);
      if (!sheltered) this.advise(!progress.camp.tent && progress.advice.rouille ? 'toile' : 'rouille');
    }
    if (sheltered && rain > 0.3 && player.sitting && this.sat > 5 && this.sat < 6) this.murmur('maison');
  }

  private clearHatch() {
    this.audio.scratch();
    this.puffs.emit(this.camp.hatchMouth, '#6f8a3a', 22, { size: 0.09, spread: 1.4, up: 1, gravity: 4 });
    this.progress.camp.hatch = true;
    this.audio.hatch();
    this.world.sleeper.stir();
    this.quiet = 0;
    this.advise('trappe');
  }

  /** Toile en main : l'endroit où la tendre, à montrer à l'écran. */
  get sailSpot(): THREE.Vector3 | null {
    const { camp, bag } = this.progress;
    return !camp.tent && bag[HAND]?.item === 'toile' && !this.reading && !this.player.busy ? this.camp.tentAt : null;
  }

  private pitchTent() {
    const hand = this.progress.bag[HAND];
    if (hand?.item !== 'toile') return;
    this.progress.bag[HAND] = null;
    this.progress.camp.tent = true;
    this.audio.craft();
    this.puffs.emit(this.camp.tentAt.clone().setY(this.camp.tentAt.y + 2.6), '#c2ad7c', 24, { size: 0.09, spread: 2.2, up: 1.2, gravity: 3 });
  }

  // --- Épines ---

  private suffer(dt: number) {
    const { player, progress } = this, p = player.position;
    player.hindrance = progress.bag[HAND]?.item === 'loupe' ? 1 : 0;
    this.stung -= dt;
    if (this.stung > 0 || this.thornsSafe || !player.grounded) return;
    const near = (at: THREE.Vector3) => Math.hypot(at.x - p.x, at.z - p.z) < 0.8;
    const wild = progress.eco.plants.find((w) => w.g > 0.6 && !isTreeKind(w.kind) && w.kind !== 'herbe' && infoOf(w.kind).thorns && Math.hypot(w.x - p.x, w.z - p.z) < 0.8);
    const bed = this.beds.find((b, i) => progress.beds[i].species === 'ronce' && (progress.beds[i].growth ?? 0) > 0.6 && near(b.at));
    if (wild) this.sting(this.spotOf(wild));
    else if (bed) this.sting(bed.at);
  }

  /** Pince en main, ou milieu de journée : on peut la toucher. */
  private get thornsSafe() {
    return this.progress.bag[HAND]?.item === 'pince' || (this.hour >= THORNS_OPEN[0] && this.hour <= THORNS_OPEN[1]);
  }

  private sting(at: THREE.Vector3) {
    this.stung = 1.2;
    this.player.recoil(at);
    this.progress.lamp = clamp(this.progress.lamp - 0.06);
    this.audio.hurt();
    this.puffs.emit(this.player.position.clone().setY(this.player.position.y + 0.7), '#d98a7a', 7, { size: 0.045, spread: 1.5, up: 1, gravity: 4 });
    this.advise('ronce');
  }

  /** Petit cercle de grains dorés à l'endroit du clic. */
  markClick(at: THREE.Vector3) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      this.splash.set(at.x + Math.cos(a) * 0.4, at.y + 0.4, at.z + Math.sin(a) * 0.4);
      this.puffs.emit(this.splash, '#fff0c4', 1, { size: 0.05, spread: 0.2, up: 0.55, gravity: 0.4, life: 0.8 });
    }
  }

  // --- Rangement, commandé par la bulle ---

  touchItem() {
    this.audio.pick(1);
  }

  /** La case qui porte ce numéro, ou null si elle est hors d'atteinte. */
  private slot(i: number): Slot | null {
    const { bag, chest, lantern } = this.progress;
    if (i < CHEST) return i < bag.length && !(this.bagAway && inBag(i)) ? { bag, index: i } : null;
    if (i < FEEDER) return this.chestOpen ? { bag: chest, index: i - CHEST } : null;
    if (i < LAMP) return this.feederOpen ? { bag: this.feederOpen.food, index: i - FEEDER, max: FEEDER_STACK, accepts: edible } : null;
    if (i > LAMP) return this.logOpen?.bag ? { bag: this.logOpen.bag, index: i - TRUNK } : null;
    return this.cutOff ? null : { bag: lantern, index: 0, max: RESERVE, accepts: burns };
  }

  /** `count` : combien en déplacer ; toute la pile si on ne dit rien. */
  moveItem(from: number, to: number, count?: number): boolean {
    const a = this.slot(from), b = this.slot(to);
    if (!a || !b || !shift(a, b, count)) return false;
    if (to === LAMP) {
      refuel(this.progress);
      this.gulp();
    } else this.audio.sow();
    return true;
  }

  /** D'un double appui, un objet passe de l'autre côté : grand coffre, mangeoire ou main. */
  toggleHand(index: number) {
    const { bag, chest, lantern } = this.progress, feeder = this.feederOpen?.food;
    const from = this.slot(index), stack = from?.bag[from.index];
    if (!from || !stack) return;
    if (index === LAMP) lantern[0] = this.rest(stack, add(bag, stack.item, stack.count));
    else if (feeder) {
      if (index >= FEEDER) feeder[from.index] = this.rest(stack, this.bagAway ? palm(bag, stack.item, stack.count) : add(bag, stack.item, stack.count));
      else if (edible(stack.item)) bag[index] = this.rest(stack, stash(feeder, stack.item, stack.count, FEEDER_STACK));
      else return;
    } else if (this.logOpen?.bag) {
      if (index > LAMP) this.logOpen.bag[from.index] = this.rest(stack, this.bagAway ? palm(bag, stack.item, stack.count) : add(bag, stack.item, stack.count));
      else bag[index] = this.rest(stack, stash(this.logOpen.bag, stack.item, stack.count));
    } else if (this.bagAway) {
      if (index === HAND) stow(bag, chest, HAND);
      else if (bag[HAND] && bag[HAND]!.item !== stack.item) this.moveItem(index, HAND);
      else chest[from.index] = this.rest(stack, palm(bag, stack.item, stack.count));
    } else if (this.chestOpen) stow(bag, chest, index);
    else {
      const free = bag.findIndex((s, i) => !s && i !== HAND);
      if (index !== HAND) this.moveItem(index, HAND);
      else if (free >= 0) this.moveItem(HAND, free);
      return;
    }
    this.audio.sow();
  }

  /** Ce qu'il reste d'une pile une fois le déplacement fait. */
  private rest = (stack: Stack, left: number): Stack | null => (left ? { ...stack, count: left } : null);

  dropItem(index: number, count?: number) {
    const from = this.slot(index), stack = from && split(from.bag, from.index, count);
    if (stack) this.layDown(stack);
  }

  private layDown(stack: Stack) {
    const a = Math.random() * 1.6 + 0.7;
    const at = this.onGround(this.player.position.x + Math.cos(a) * 1.05, this.player.position.z + Math.sin(a) * 1.05, 0.25);
    const drop = { ...stack, x: at.x, z: at.z };
    this.progress.dropped.push(drop);
    this.audio.sow();
    this.showDrop(drop);
    this.puffs.emit(at, '#a08a66', 5, { size: 0.06 });
  }

  private showDrop(drop: Progress['dropped'][number]) {
    const mesh = createItem(drop.item);
    mesh.position.copy(this.onGround(drop.x, drop.z, 0.28));
    mesh.rotation.set(-0.5, drop.x * 3, 0.3);
    mesh.scale.setScalar(1.25);
    this.ground.push({ mesh, drop });
    this.group.add(mesh);
  }

  /** Graines visibles dans les mangeoires. */
  private showFood() {
    for (const { data, seeds } of this.shelters) {
      seeds.visible = isFed(data);
      seeds.scale.setScalar(0.45 + Math.min(1, foodIn(data) / 18) * 0.65);
    }
  }

  private shadeField() {
    const { beds } = this.progress, middle = beds.reduce((m, b) => ({ x: m.x + b.x / beds.length, z: m.z + b.z / beds.length }), { x: 0, z: 0 });
    atmosphere.uBlight.value.set(middle.x, middle.z, this.blight);
  }

  /** Insectes, oiseaux et bêtes autour du joueur. */
  private wildlife(dt: number, time: number) {
    const { progress } = this;
    const here = this.player.position, { around } = this;
    if ((around.wait -= dt) <= 0) {
      around.wait = 0.3;
      around.flowers = [];
      around.trees = [];
      for (const w of progress.eco.plants) {
        if (w.kind === 'herbe' || !ripe(w) || Math.abs(w.x - here.x) > 26 || Math.abs(w.z - here.z) > 26) continue;
        if (isTreeKind(w.kind)) around.trees.push({ species: w.kind, at: this.spotOf(w) });
        else around.flowers.push({ species: w.kind, at: this.world.flora.landing(w) });
      }
      this.beds.forEach((view, i) => {
        const { species } = progress.beds[i];
        const bloom = view.plant?.group.children[0];
        if (species && bloom instanceof THREE.Mesh && isRipe(progress.beds[i])) around.flowers.push({ species, at: landingOn(bloom.geometry).clone().applyMatrix4(bloom.matrixWorld) });
      });
    }
    const { velocity } = this.player;
    // Au pas, avec un brin de romarteau en main, il ne sent plus le métal : on ne se méfie presque plus de lui.
    const speed = Math.hypot(velocity.x, velocity.z), scented = progress.bag[HAND]?.item === 'romarteau' && speed <= 3.6;
    const threat: Threat = { at: this.player.position, speed: scented ? Math.min(speed, 0.5) : speed, scented, calm: this.player.sitting || !!this.study || !!this.scope, gentle: progress.bag[HAND]?.item === 'loupe' };
    const perches: Perch[] = progress.placed.flatMap((s, index) => {
      const view = this.shelters.find((v) => v.data === s);
      return view ? menuOf(s).map((species) => ({ index, species, at: view.at.clone().setY(view.at.y + 0.98) })) : [];
    });
    const homes: Home[] = this.shelters.filter((s) => s.data.kind === 'gite').map((s): Home => ({ at: s.at, turn: s.group.rotation.y })).concat(this.trunks.filter((t) => stageOf(t.data) === 'nid').map((t) => ({ at: t.at, turn: t.data.turn, holes: NOOKS })));
    this.insects.update(dt, time, [...around.flowers, ...around.trees.filter((t) => t.species === 'ambrier').map((t) => ({ ...t, at: t.at.clone().setY(t.at.y + 2.6) }))], threat, progress.eco.insects + (homes.length ? 1 : 0), homes);
    const pond = pondAt(here.x, here.z), close = progress.ponds.includes(pond.id) && Math.hypot(pond.x - here.x, pond.z - here.z) < 30;
    this.pondLife.update(dt, time, close ? pond : null, { frogs: Math.min(4, (progress.eco.frogs ?? 0) / Math.max(1, progress.ponds.length * 0.6)), fish: Math.min(4, (progress.eco.fish ?? 0) / Math.max(1, progress.ponds.length * 0.6)) }, threat);
    // Les buissons attirent comme les arbres, à hauteur de bec.
    const larder = [...around.trees, ...around.flowers.filter((f) => isBush(f.species))];
    this.hedgehog.update(dt, time, larder, threat);
    this.forestLife.update(dt, time, this.woodAround(time), threat);
    this.dowse(time);
    this.birds.update(dt, time, larder, threat, perches, progress.eco.birds + (perches.length ? 1 : 0));
  }

  private showBeds(time: number) {
    const { progress } = this;
    this.beds.forEach((view, i) => {
      const bed = progress.beds[i];
      if (bed.species !== view.species) {
        view.plant?.group.removeFromParent();
        view.species = bed.species;
        view.plant = bed.species && createPlant(bed.species);
        if (view.plant) {
          view.plant.group.position.copy(view.at).y += 0.09;
          view.plant.group.rotation.y = i * 2.4;
          this.group.add(view.plant.group);
        }
      }
      if (bed.growth !== null) view.plant?.update(time, bed.growth, bed.soil, Math.min(1, bed.water / 0.3));
      // Vide depuis longtemps, elle s'aplatit : c'est le signe qu'elle va se perdre.
      const left = 1 - clamp(((bed.idle ?? 0) - 1) / (BED_DAYS - 1));
      view.mound.update(bed.soil, bed.water, left);
    });
  }

  /** Éclaboussures autour du joueur. */
  private patter(dt: number) {
    const rain = atmosphere.uRain.value;
    if (Math.random() < rain * dt * 45) {
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 11;
      const x = this.player.position.x + Math.cos(a) * r, z = this.player.position.z + Math.sin(a) * r;
      this.splash.set(x, Math.max(this.world.groundAt(x, z), CLEARING.waterY) + 0.05, z);
      this.puffs.emit(this.splash, '#b9c8cc', 2, { size: 0.03, spread: 0.7, up: 1.1, gravity: 7, life: 0.3 });
    }
  }

  // --- En visite chez quelqu'un : on regarde, l'hôte fait vivre la clairière ---

  /** Invité dans la clairière d'un autre joueur. */
  visiting = false;

  /** Ce que l'hôte vient d'envoyer. */
  receive(news: Partial<Progress>) {
    const { progress } = this, { eco, beds, dropped, placed, logs, ...rest } = news;
    Object.assign(progress, rest);
    if (eco) {
      Object.assign(progress.eco, eco);
      this.stale = true;
      this.world.giants.forEach((sleeper, i) => (sleeper.dormant = i > 0 && !progress.eco.woken?.includes(GIANTS[i].id)));
    }
    if (beds) {
      const moved = beds.length !== progress.beds.length || beds.some((b, i) => b.x !== progress.beds[i].x || b.z !== progress.beds[i].z);
      progress.beds.splice(0, Infinity, ...beds);
      if (moved) {
        for (const view of this.beds) {
          view.mound.dispose();
          view.plant?.group.removeFromParent();
        }
        this.beds = [];
        this.bedSpots.length = 0;
        beds.forEach((bed) => this.showBed(bed));
      }
    }
    if (dropped) {
      progress.dropped = dropped;
      for (const { mesh } of this.ground) mesh.removeFromParent();
      this.ground = [];
      dropped.forEach((drop) => this.showDrop(drop));
    }
    if (placed) {
      progress.placed = placed;
      for (const { group } of this.shelters) group.removeFromParent();
      this.shelters = [];
      placed.forEach((shelter) => this.showShelter(shelter));
    }
    if (logs) {
      // Les mêmes troncs, un peu plus vieux : on garde leur dessin.
      if (logs.length === this.trunks.length && logs.every((log, i) => log.id === this.trunks[i].data.id)) {
        progress.logs = this.trunks.map(({ data }, i) => Object.assign(data, logs[i]));
        return;
      }
      progress.logs = logs;
      for (const { view } of this.trunks) view.group.removeFromParent();
      this.trunks = [];
      logs.forEach((log) => this.showLog(log));
      this.layAll();
    }
  }

  /** Une image chez un invité : tout se voit, rien ne se décide. */
  private visit(dt: number, time: number) {
    const { progress, player, companion, camp, world } = this, p = player.position;
    if (this.stale) {
      this.stale = false;
      this.counts = census(progress.eco);
      world.grow(progress.eco);
    }
    world.showLife(progress.eco, dt);
    atmosphere.uShake.value.w += dt;
    world.fill(dt, progress.ponds);
    this.pourWheel(dt);
    this.pourDam(dt);
    this.beacons.update(dt, time, progress.places, progress.taken, p, currentOf(progress));
    world.power.update(time, progress.places, this.beacons.levels);
    camp.update(dt, progress.camp, progress.hatches, null);
    camp.corners.forEach((c, i) => atmosphere.uSail.value[i].copy(c));
    atmosphere.uSailUp.value = progress.camp.tent ? 1 : 0;
    player.nestled = camp.covers(p, progress.camp.tent);
    for (const find of this.finds) find.mesh.visible = !progress.taken.includes(find.id);
    for (const l of this.loot) l.mesh.visible = progress.machines && !progress.taken.includes(l.id);
    this.showFood();
    this.target = null;
    this.wildlife(dt, time);
    this.showBeds(time);
    this.dress(dt);
    this.blight = damp(this.blight, clamp((1 - fieldHealth(progress)) * 1.5), 0.8, dt);
    this.shadeField();
    this.audio.wheel = player.rolling;
    companion.fuel = progress.lamp;
    companion.reserve = progress.lantern[0]?.count ?? 0;
    companion.asleep = progress.asleep;
    this.dry = damp(this.dry, dryness(progress, companion.position.x, companion.position.z), 2.5, dt);
    companion.alarm = this.dry;
    this.patter(dt);
    this.puffs.update(dt);
    this.shavings.update(dt);
  }

  update(dt: number, time: number, hour: number) {
    const { progress } = this;
    this.known = null;
    if (this.visiting) {
      this.hour = hour;
      return this.visit(dt, time);
    }
    onlyHand(progress.bag, this.cutOff);
    this.hour = hour;
    this.slumber(dt);
    this.live(dt, time);
    this.confine(dt);
    this.rouse(dt);
    if (this.welcome > 0 && this.player.sitting && !this.reading && (this.welcome -= dt) <= 0) this.askTrunk();
    this.peer(dt);
    this.wreck(dt);
    this.suffer(dt);
    this.dwell(dt, time);
    this.tinker(dt);
    for (const find of this.finds) find.mesh.visible = !progress.taken.includes(find.id);
    this.showFood();
    this.target = this.reading || this.player.sitting || this.scope ? null : this.findTarget();

    if (this.study) {
      this.study.clarity = Math.min(1, this.study.clarity + dt / SKETCH_SECONDS);
      if (!this.session && time > this.nextScratch) {
        this.nextScratch = time + 0.13 + Math.random() * 0.22;
        this.audio.scratch();
      }
    }

    const spot = this.spotted();
    this.companion.attentive = this.bagOpen || !!this.study || this.player.sitting;
    this.companion.guide = (!progress.camp.tent && progress.bag[HAND]?.item === 'toile' ? this.camp.tentAt : null) ?? (spot && spot.distance < 17 ? spot.at : null);
    if (this.bagOpen) this.companion.open(0.25);
    this.auras.update(dt, this.listAuras());

    const inHand = progress.bag[HAND]?.item ?? null;
    if (inHand !== this.heldItem) {
      this.heldItem = inHand;
      this.player.hold(inHand && createItem(inHand), inHand);
    }

    for (const l of this.loot) {
      l.mesh.visible = progress.machines && !progress.taken.includes(l.id);
      l.mesh.rotation.y = 0.3 + Math.sin(time * 0.8) * 0.5;
    }
    this.wildlife(dt, time);
    this.meet(dt, time);
    if (!this.session) this.watch(dt, time);
    this.chatter(dt);
    this.showBeds(time);
    this.settleBeds();
    this.waterer.update(dt, time, progress, this.pace > 1);

    // Un champ épuisé ternit l'herbe tout autour.
    this.blight = damp(this.blight, clamp((1 - fieldHealth(progress)) * 1.5), 0.8, dt);
    this.shadeField();
    this.audio.wheel = this.player.rolling;
    this.companion.fuel = progress.lamp;
    this.companion.reserve = progress.lantern[0]?.count ?? 0;
    this.companion.asleep = progress.asleep;
    this.companion.alarm = this.dry;

    this.patter(dt);

    this.flights = this.flights.filter((f) => {
      f.age += dt / 0.5;
      const t = clamp(f.age);
      f.mesh.position.lerpVectors(f.from, f.to(), t * t * (3 - 2 * t));
      f.mesh.position.y += Math.sin(t * Math.PI) * 0.9;
      f.mesh.rotation.x += dt * 9;
      f.mesh.scale.setScalar(1 - t * 0.55);
      if (t < 1) return true;
      f.mesh.removeFromParent();
      f.done();
      return false;
    });
    this.topple(dt);
    this.dress(dt);
    this.tumble(dt);
    this.zone.update(dt, this.reading || this.player.sitting ? null : this.zoneView, this.pressure);
    this.designate(dt);
    this.puffs.update(dt);
    this.shavings.update(dt);
  }

  /** Tout ce qui réagit à la touche d'action a ses particules ; elles s'avivent à portée. */
  private listAuras(): Aura[] {
    const { progress } = this, p = this.player.position;
    const seed = seedInHand(progress), needed = progress.machines && !!nextPart(progress);
    const held = progress.bag[HAND]?.item;
    const calm = (at: THREE.Vector3, base: number) => {
      const pointed = this.hovered && Math.hypot(at.x - this.hovered.x, at.z - this.hovered.z) < 0.1;
      return base * (pointed ? 2.4 : Math.hypot(at.x - p.x, at.z - p.z) < REACH + 0.6 ? 1.7 : 1);
    };
    const list: Aura[] = [];
    // Toujours le même ordre et le même nombre : une aura éteinte garde sa place.
    const put = (at: THREE.Vector3, on: boolean, power: number, tall: number, glint = false) =>
      list.push({ at, power: on ? calm(at, power) : 0, tall, glint });
    for (const l of this.loot) put(l.at, l.mesh.visible, 0.9, 1.5, true);
    put(this.waterer.position.clone().setY(this.waterer.position.y + 0.6), needed, 0.8, 1.3, true);
    for (const slot of this.nearbyAuras()) list.push({ at: slot.at, power: slot.power > 0 ? calm(slot.at, slot.power) : 0, tall: 0.9 });
    this.beds.forEach((view, i) => {
      const ready = isRipe(progress.beds[i]);
      put(view.at, ready || (progress.beds[i].growth === null && !!seed && fitsBed(seed)), ready ? 0.35 : 0.1, ready ? 0.9 : 0.5);
    });
    if (!progress.camp.hatch) put(this.camp.hatchMouth, true, 0.35, 0.8, false);
    if (!progress.camp.tent && progress.bag[HAND]?.item === 'toile') put(this.camp.tentAt, true, 0.9, 1.6, true);
    put(this.camp.tentAt, held !== 'toile' && !this.player.sitting, 0.2, 0.7);
    for (const f of this.finds) put(f.at, f.mesh.visible && this.freed(f.id) && Math.hypot(f.at.x - p.x, f.at.z - p.z) < 32, 0.9, 1.4, true);
    // Repère du clic : quelques grains qui restent jusqu'à l'arrivée.
    if (this.destination) this.marker.copy(this.destination);
    const here = this.destination ? 1.7 : 0;
    list.push({ at: this.marker, power: here, tall: 0.8 }, { at: this.marker, power: here, tall: 1.1 });
    for (const g of this.ground) put(g.mesh.position, true, 0.35, 0.8);
    return list;
  }

  /** Les plantes mûres les plus proches ; chacune garde sa place, pour que ses particules ne sautent pas. */
  private nearbyAuras() {
    const p = this.player.position, { eco, herbier } = this.progress;
    const wanted = eco.plants.filter((w) => ripe(w) && !isTreeKind(w.kind) && (w.kind === 'herbe' || herbier[w.kind as Species]) && Math.hypot(w.x - p.x, w.z - p.z) < 9);
    const ids = new Set(wanted.map((w) => w.id));
    for (const slot of this.auraSlots) if (!ids.has(slot.id)) slot.power = 0;
    for (const w of wanted) {
      const slot = this.auraSlots.find((s) => s.id === w.id) ?? this.auraSlots.find((s) => s.power === 0 && !ids.has(s.id));
      if (!slot) break;
      if (slot.id !== w.id) slot.at.copy(this.spotOf(w));
      slot.id = w.id;
      slot.power = w.kind === 'herbe' ? 0.12 : 0.26;
    }
    return this.auraSlots;
  }

  private findTarget(): Target | null {
    const p = this.player.position;
    let best: Target | null = null, nearest = REACH;
    for (const target of this.targets()) {
      // Il est toujours dans nos pattes : au clavier, on ne le nourrit que s'il en a besoin.
      if (target.key === 'nourrir' && !!this.progress.lantern[0] && !this.progress.asleep) continue;
      if (target.key === 'geant' && !this.calling) continue;
      if (target.slow || target.second) continue;
      const d = Math.hypot(target.at.x - p.x, target.at.z - p.z) - target.extra;
      if (d < nearest && target.ready()) {
        nearest = d;
        best = target;
      }
    }
    return best;
  }

  /** Tout ce avec quoi on peut agir dans la clairière, à portée ou non. */
  targets(): Target[] {
    // Demandée plusieurs fois par image : on ne la dresse qu'une fois.
    return (this.known ??= this.listTargets());
  }

  private listTargets(): Target[] {
    // En visite, rien à prendre ni à poser.
    if (this.visiting) return [];
    const { progress } = this;
    const list: Target[] = [];
    const offer = (key: string, at: THREE.Vector3, run: () => void, more: Partial<Target> = {}) =>
      list.push({ key, at, run, lift: 0, extra: 0, ready: () => true, handsFree: false, unknown: false, label: '', grab: 1, far: false, takes: false, cursor: more.unknown ? 'crayon' : 'main', ...more });

    // On lui parle en s'approchant de ses pieds ; un clic sur lui y mène de n'importe où.
    if (!this.frozen || this.calling) offer('geant', this.camp.hatchFoot, () => this.hearGiant(), { extra: 3.3, lift: 1.4, grab: 0.01, handsFree: true, cursor: 'oeil', label: 'Écouter le géant' });
    if (progress.intro === 'reveil' || progress.intro === 'montrer') return list;
    if (progress.intro === 'dessiner') {
      const flower = progress.eco.plants.find((w) => w.kind === 'lueur');
      if (flower) offer('modele', this.spotOf(flower), () => this.observe('lueur', this.spotOf(flower), true), { lift: 0.35, handsFree: true, unknown: true, grab: 1.4, label: 'Dessiner la diodelle' });
      return list;
    }
    for (const l of this.loot) {
      if (l.mesh.visible) offer(l.id, l.at, () => this.collect(l.id, l.part, l.at), { ready: () => this.player.position.y >= l.needsHeight, label: `Prendre : ${ITEMS[l.part].name.toLowerCase()}` });
    }
    const seed = seedInHand(progress);
    this.offerPlants(offer);
    this.offerPlaces(offer);
    this.ground.forEach((g) => offer(`sol-${g.mesh.id}`, g.mesh.position, () => this.pickUp(g), { label: `Ramasser : ${ITEMS[g.drop.item].name.toLowerCase()}` }));
    if (progress.machines && nextPart(progress)) offer('arroseur', this.waterer.position, () => this.repair(), { lift: 0.6, extra: 0.3, label: `Monter : ${ITEMS[nextPart(progress)!].name.toLowerCase()}` });
    else offer('arroseur', this.waterer.position, () => {}, { ready: () => false, cursor: 'oeil', lift: 0.6, grab: 0.9, label: isRepaired(progress) ? 'Arroseur : il arrose les buttes, et les fleurs proches qui ont soif' : `Petit robot en panne : ${progress.fitted.length} pièce${progress.fitted.length > 1 ? 's' : ''} sur 3` });
    this.beds.forEach((view, i) => {
      const bed = progress.beds[i];
      if (isRipe(bed)) offer(`butte-${i}`, view.at, () => {
        const crop = harvest(progress, i, this.freeHand(SPECIES[bed.species!].seed));
        if (crop) {
          this.audio.pluck();
          this.sendSeeds(crop.item, view.at, crop.seeds - crop.spilled, crop.inHand);
          if (crop.spilled) {
            this.layDown({ item: crop.item, count: crop.spilled });
            if (!progress.asleep) this.refuse();
          }
        }
        this.puffs.emit(view.at, '#7a5c40', 6);
      }, { lift: 0.3, label: `Récolter : ${SPECIES[bed.species!].name.toLowerCase()}` });
      else if (bed.growth === null && !seed) {
        // Des graines, mais dans la malle : le compagnon l'ouvre pour que tu les prennes en main.
        const stored = seedsInBag(progress);
        if (stored && this.cutOff) offer(`butte-${i}`, view.at, () => {}, { ready: () => false, cursor: 'oeil', label: 'Rien à semer dans ma main. Les autres graines dorment avec la malle' });
        else if (stored) offer(`butte-${i}`, view.at, () => this.openBag(stored), { handsFree: true, cursor: 'malle', label: 'Prendre une graine pour semer' });
      } else if (bed.growth === null && !fitsBed(seed!)) offer(`butte-${i}`, view.at, () => {}, { ready: () => false, cursor: 'oeil', label: isMushroom(seed!) ? "Un champignon ne pousse que sur du bois : au pied d'un arbre" : 'Un buisson ne tiendrait pas sur une butte : à planter en pleine terre' });
      else if (bed.growth === null) offer(`butte-${i}`, view.at, () => {
        sow(progress, i);
        this.audio.plant();
        this.puffs.emit(view.at, '#7a5c40', 5);
      }, { cursor: 'graine', label: `Semer sur la butte : ${SPECIES[seed!].name.toLowerCase()} (jusqu'à 3 graines)` });
      if (bed.growth !== null && !isRipe(bed)) offer(`butte-${i}`, view.at, () => {}, { ready: () => false, cursor: 'oeil', lift: 0.15, label: `${SPECIES[bed.species!].name}, encore jeune. ${bed.water > 0.04 ? 'Sa terre a bu : ça pousse vite' : 'Sa terre est sèche : ça pousse lentement'}` });
    });
    const kept = progress.lantern[0];
    if (seed && infoOf(seed).light && (!kept || (kept.item === SPECIES[seed].seed && kept.count < RESERVE))) {
      offer('nourrir', this.companion.position, () => this.feed(), { lift: 0.7, grab: 0.9, takes: true, cursor: 'lueur', label: `mettre dans la lanterne : une graine de ${SPECIES[seed].name.toLowerCase()}` });
    }
    const { camp } = progress, held = progress.bag[HAND]?.item;
    // Sur lui-même : une goutte d'huile, juste devant ses mains. Tout le reste passe avant.
    if (held === 'olivis' && progress.rust >= OILS_FROM) offer('huile', this.player.position, () => this.player.act(this.player.workAt(), () => this.oilUp()), { handsFree: true, lift: 0.6, extra: -1, grab: 0.75, label: 'Presser une olivis : son huile enlève la rouille' });
    if (!camp.hatch) offer('trappe', this.camp.hatchFoot, () => this.clearHatch(), { lift: 1.7, extra: 0.6, grab: 1.3, label: 'Arracher la mousse' });
    else offer('trappe', this.camp.hatchFoot, () => this.openBag(), { lift: 1.7, extra: 0.6, grab: 1.3, handsFree: true, cursor: 'malle', label: 'Ouvrir le grand coffre' });
    if (!camp.tent && held === 'toile') offer('toile', this.camp.tentAt, () => this.pitchTent(), { lift: 0.4, extra: 1.2, grab: 1.6, label: 'Tendre la voile ici' });
    else offer('camp', this.camp.tentAt, () => this.settle(), { lift: 0.4, extra: 0.6, grab: 1.7, handsFree: true, cursor: 'assis', label: "S'installer au camp" });
    for (const find of this.finds) {
      if (!progress.taken.includes(find.id) && this.freed(find.id)) offer(find.id, find.at, () => this.gatherFind(find), { label: `Ramasser : ${ITEMS[find.item].name.toLowerCase()}`, extra: find.item === 'lentille' ? 0.5 : 0 });
    }
    this.trunks.forEach(({ data, at }) => {
      const stage = stageOf(data), key = `tronc-${data.id}`, { label, words } = this.stateOfLog(data), more = { lift: 0.4, extra: 1, grab: 1.5, handsFree: true, label };
      if (stage === 'garni') offer(key, at, () => this.openLog(data), { ...more, cursor: 'malle' });
      else if (stage === 'creux' && held === 'couvercle') offer(key, at, () => this.coverLog(data), { ...more, handsFree: false, label: 'Poser le couvercle' });
      else if (stage === 'creux' && !this.cutOff && countOf(progress.bag, 'couvercle')) offer(key, at, () => this.openBag('couvercle'), { ...more, cursor: 'malle', label: 'Tronc creux : prendre le couvercle en main' });
      // La malle dort : à défaut de sa voix, l'étiquette dit l'essentiel.
      else offer(key, at, () => this.tellLog(data), { ...more, cursor: 'oeil', ...(progress.asleep ? { note: words } : {}) });
    });
    this.shelters.forEach((shelter, i) => {
      const { data, at } = shelter, name = ITEMS[data.kind].name.toLowerCase();
      if (data.kind === 'mangeoire') offer(`abri-${i}`, at, () => this.openFeeder(data), { lift: 0.8, handsFree: true, cursor: 'graine', label: isFed(data) ? 'Ouvrir la mangeoire' : 'Ouvrir la mangeoire vide' });
      else if (data.kind === 'gite' && held === 'loupe') offer(`abri-${i}`, at, () => {
        const { y } = shelter.group.rotation, side = Math.sin(y) * (here.x - at.x) + Math.cos(y) * (here.z - at.z) > 0 ? 1 : -1;
        this.openScope('loupe', null, at.clone().setY(at.y + 0.6), y + (side > 0 ? Math.PI : 0));
      }, { lift: 0.7, handsFree: true, cursor: 'oeil', label: 'Regarder le gîte à la loupe' });
      else offer(`abri-${i}`, at, () => this.dismantle(shelter), { lift: 0.7, takes: true, handsFree: true, slow: true, label: `démonter : ${name}` });
    });
    // Les bêtes : sans outil, on peut toujours essayer de s'approcher.
    const tool = progress.bag[HAND]?.item, here = this.player.position;
    for (const c of [...this.insects.creatures, ...this.birds.creatures]) {
      const info = FAUNA[c.kind], seen = progress.bestiaire[c.kind] === 2, unknown = !seen;
      if (info.family === 'insecte' && tool === 'loupe') {
        offer(c.key, c.position, () => this.observeAnimal(c.kind, c, false), { handsFree: true, unknown, grab: 0.8, lift: 0.1, label: 'Observer à la loupe' });
      } else if (info.family === 'oiseau' && tool === 'longuevue' && c.position.distanceTo(here) < 32) {
        offer(c.key, c.position, () => this.observeAnimal(c.kind, c, true), { handsFree: true, far: true, ready: () => false, unknown, grab: 0.9, lift: 0.15, label: 'Observer à la longue-vue' });
      } else {
        offer(c.key, c.position, () => {}, { ready: () => false, unknown, grab: 0.62, lift: 0.1, cursor: 'oeil', label: seen ? info.name : info.family === 'insecte' ? "S'approcher pour l'observer. Il faudrait une loupe" : "L'observer de loin. Il faudrait une longue-vue" });
      }
    }
    // Les plus craintives : à la longue-vue seulement (réglage de Barbatronic).
    const spy = (c: Creature, lift: number) => {
      const seen = progress.bestiaire[c.kind] === 2;
      if (tool === 'longuevue' && c.position.distanceTo(here) < 32) offer(c.key, c.position, () => this.observeAnimal(c.kind, c, true), { handsFree: true, far: true, ready: () => false, unknown: !seen, grab: 1.1, lift, label: 'Observer à la longue-vue' });
      else offer(c.key, c.position, () => {}, { ready: () => false, unknown: !seen, grab: 0.8, lift, cursor: 'oeil', label: seen ? FAUNA[c.kind].name : "L'observer de loin. Il faudrait une longue-vue" });
    };
    // Les autres bêtes de la mare s'observent du bord, sans outil, en marchant doucement.
    for (const c of this.pondLife.creatures) {
      if (animalInfo(c.kind).tool === 'longuevue') {
        spy(c, 0.1);
        continue;
      }
      const seen = progress.bestiaire[c.kind] === 2;
      offer(c.key, c.position, () => this.observeAnimal(c.kind, c, false), { handsFree: true, unknown: !seen, grab: 0.75, lift: 0.1, extra: 3.6, label: seen ? FAUNA[c.kind].name : "L'observer du bord, sans courir" });
    }
    // Dans la forêt, le hiboulon et le rouenard se laissent approcher, avec de la patience.
    for (const c of this.forestLife.creatures) {
      if (animalInfo(c.kind).tool === 'longuevue') {
        spy(c, c.kind === 'cerf' ? 1.3 : 0.3);
        continue;
      }
      const seen = progress.bestiaire[c.kind] === 2, far = { hibou: 3.4, renard: 2.4 }[c.kind as string]!;
      offer(c.key, c.position, () => this.observeAnimal(c.kind, c, false), { handsFree: true, unknown: !seen, grab: 0.95, lift: 0.3, extra: far, label: seen ? FAUNA[c.kind].name : "L'observer sans l'effrayer" });
    }
    const pig = this.hedgehog;
    if (pig.present) {
      const unknown = progress.bestiaire.herisson !== 2;
      if (pig.curled > 0) offer(pig.key, pig.position, () => {}, { ready: () => false, unknown, grab: 0.8, lift: 0.15, cursor: 'oeil', label: "Il s'est mis en boule. Marche doucement, ou assieds-toi" });
      else spy(pig, 0.15);
    }
    return list;
  }

  private offerPlants(offer: (key: string, at: THREE.Vector3, run: () => void, more?: Partial<Target>) => void) {
    const { progress } = this, p = this.player.position;
    for (const w of progress.eco.plants) {
      if (Math.abs(w.x - p.x) > AWARE || Math.abs(w.z - p.z) > AWARE) continue;
      const key = `plante-${w.id}`, at = this.spotOf(w), { kind } = w;
      if (kind === 'herbe') {
        if (w.g > 0.6) offer(key, at, () => this.pull(w), { lift: 0.25, grab: 0.7, takes: true, label: 'couper la filasse' });
        else if (w.cut) offer(key, at, () => {}, { ready: () => false, cursor: 'oeil', lift: 0.15, grab: 0.6, label: 'Filasse coupée : elle repousse' });
      } else if (isTreeKind(kind)) {
        if (w.g < 0.35) continue;
        const known = progress.arbres.includes(kind), left = branchesLeft(w, progress.rules), extra = 0.42 * w.g + 0.1;
        const name = w.dead ? 'arbre mort' : TREES[kind].name.toLowerCase();
        if (!known && !w.dead && w.g >= 0.6) offer(key, at, () => this.observe(kind, at.clone().setY(at.y + 1.5)), { extra, stand: 7.2, lift: 1.5, handsFree: true, unknown: true, grab: 1.2, label: "S'asseoir et dessiner cet arbre" });
        else if ((w.fruit ?? 0) >= 1 && !w.dead) {
          // Deux gestes, où qu'on vise l'arbre : bref, on fait tomber les fruits ; gardé, on casse une branche.
          const label = `faire tomber les fruits (${ITEMS[TREES[kind].fruit].name.toLowerCase()} × ${FRUITS})`, snap = `casser une branche (encore ${left})`;
          offer(`cime-${w.id}`, at, () => this.shakeTree(w), { extra, lift: 2.1, grab: 2.3, label, ...(left > 0 ? { held: { key, label: snap } } : {}) });
          if (left > 0) offer(key, at, () => this.snap(w), { extra, lift: 1.1, grab: 0.01, takes: true, second: true, label: snap });
        }
        else if (left > 0) offer(key, at, () => this.snap(w), { extra, lift: 1.5, grab: 1.1, takes: true, ...(w.dead || !ripe(w) ? {} : { note: (w.fruit ?? 0) > 0.25 ? 'Ses fruits sont encore verts' : 'Pas encore de fruits' }), label: w.dead && left === 1 ? 'casser la dernière branche : il va tomber' : `casser une branche (${name}, encore ${left})` });
        else offer(key, at, () => {}, { ready: () => false, cursor: 'oeil', lift: 1.5, grab: 0.9, label: w.dead ? 'Arbre mort' : w.g < 0.6 ? `Jeune ${name}` : `${TREES[kind].name} : plus rien à prendre` });
      } else if (!progress.herbier[kind]) {
        // Un buisson se reconnaît tôt ; une fleur, seulement quand elle est presque ouverte.
        const enough = isBush(kind) ? 0.3 : 0.7;
        if (w.g <= enough) offer(key, at, () => {}, { ready: () => false, cursor: 'oeil', lift: 0.3, grab: 0.6, label: 'Une jeune pousse que je ne connais pas. Trop petite pour la dessiner' });
        else offer(key, at, () => this.observe(kind, kind === 'olivis' ? at.clone().setY(at.y + 1.1) : at), { extra: infoOf(kind).thorns ? 0.85 : 0, lift: 0.35, handsFree: true, unknown: true, label: "S'asseoir et dessiner cette plante" });
      } else if (isBush(kind)) {
        const { name } = SPECIES[kind], berry = ITEMS[SPECIES[kind].seed].name.toLowerCase();
        if (ripe(w) && (w.fruit ?? 0) >= 1) offer(key, at, () => (infoOf(kind).thorns && !this.thornsSafe ? this.sting(at) : this.pickBush(w)), { lift: kind === 'olivis' ? 1.6 : 0.55, extra: 0.4, grab: 1.2, takes: true, label: `cueillir des baies (${berry} × ${BERRIES})${infoOf(kind).thorns && !this.thornsSafe ? ' (il pique !)' : ''}` });
        else offer(key, at, () => {}, { ready: () => false, cursor: 'oeil', lift: kind === 'olivis' ? 0.3 + 1.3 * w.g : 0.55, grab: 0.8, label: `${ripe(w) ? name : `Jeune ${name.toLowerCase()}`} : ${(w.fruit ?? 0) > 0.6 ? 'ses baies sont presque mûres' : ripe(w) ? 'ses baies poussent' : 'il grandit encore'}` });
      } else if (ripe(w)) {
        // La toute dernière : la malle l'arrête, et il décide.
        const name = SPECIES[kind].name.toLowerCase(), alone = !isMushroom(kind) && this.wildLeft(kind) === 1;
        const hurts = infoOf(kind).thorns && !this.thornsSafe;
        const gather = () => (hurts ? this.sting(at) : this.pick(w));
        offer(key, at, alone ? () => this.lastOne(w, at, name, gather) : gather, { lift: 0.35, handsFree: alone, takes: true, label: isMushroom(kind) ? `cueillir : ${name}` : `cueillir ${alone ? 'la dernière : ' : ''}${name} (${progress.rules.seedsPicked > 1 ? `${progress.rules.seedsPicked} graines` : '1 graine'})${hurts ? ' (elle pique !)' : ''}${thirstOf(progress.eco, w) > 0.25 ? '. Sa terre sèche' : ''}` });
      }
    }
  }

  private gatherFind(find: { id: string; item: Item; at: THREE.Vector3 }) {
    this.freeHand(find.item);
    if (!takeItem(this.progress, find.id, find.item)) return this.refuse();
    this.audio.pick(0);
    this.fly(createItem(find.item), find.at, () => this.companion.swallow());
    this.quiet = 0;
    chronicle.add(`Trouvé : ${ITEMS[find.item].name.toLowerCase()}`);
    this.advise(find.item === 'lentille' ? 'lentille' : find.item === 'aube' ? 'aube' : 'piece');
  }

  private collect(id: string, part: Part, at: THREE.Vector3) {
    this.freeHand(part);
    if (!takePart(this.progress, id, part)) return this.refuse();
    this.audio.pick(0);
    this.fly(createPart(part), at, () => this.companion.swallow());
  }

  private pickUp(found: { mesh: THREE.Mesh; drop: Progress['dropped'][number] }) {
    const { drop, mesh } = found;
    const byHand = this.freeHand(drop.item);
    const left = byHand ? palm(this.progress.bag, drop.item, drop.count) : add(this.progress.bag, drop.item, drop.count);
    if (left === drop.count) return this.refuse();
    this.audio.pick(0);
    if (treeOfFruit(drop.item)) this.advise('fruit');
    this.fly(createItem(drop.item), mesh.position, () => byHand || this.companion.swallow(), byHand);
    if (left > 0) {
      drop.count = left;
      return;
    }
    mesh.removeFromParent();
    this.ground = this.ground.filter((g) => g !== found);
    this.progress.dropped = this.progress.dropped.filter((d) => d !== drop);
  }

  /** Les `inHand` premières graines volent vers la main, les autres vers la malle. */
  private sendSeeds(item: Item, at: THREE.Vector3, count: number, inHand: number) {
    setTimeout(() => this.audio.pick(1), 340);
    for (let i = 0; i < count; i++) {
      const seed = createItem(item);
      const start = at.clone().add(new THREE.Vector3(0.2 * i, 0.5, 0));
      setTimeout(() => this.fly(seed, start, () => i >= inHand && this.companion.swallow(), i < inHand), i * 110);
    }
  }

  private repair() {
    if (!fitPart(this.progress)) return;
    const at = this.waterer.position.clone().setY(this.waterer.position.y + 0.7);
    this.audio.pick(2);
    this.puffs.emit(at, '#ffd890', 9, { size: 0.05, spread: 1.6, up: 1.4, gravity: 5 });
    if (isRepaired(this.progress)) {
      this.audio.repaired();
      chronicle.add('Arroseur réparé');
      this.murmur('arroseur');
      this.companion.call();
      // Au loin, le géant l'a senti.
      this.world.sleeper.stir();
    }
  }

  private fly(mesh: THREE.Object3D, from: THREE.Vector3, done: () => void, toHand = false) {
    // La malle dort au loin : tout vole vers la main.
    if (this.cutOff && !toHand) [toHand, done] = [true, () => {}];
    mesh.position.copy(from);
    this.group.add(mesh);
    if (!toHand) this.companion.open(1);
    this.flights.push({ mesh, from: from.clone(), to: () => (toHand ? this.player.handPosition() : this.companion.mouth()), age: 0, done });
  }

  /** Pose une caisse et renvoie l'endroit où se dresse la pièce, au-dessus des herbes. */
  private onCrate(index: number) {
    const [x, z] = CLEARING.crates[index];
    const at = new THREE.Vector3(x, this.world.groundAt(x, z), z);
    const crate = new THREE.Mesh(buildWreck(index + 1), styledMaterial({ moss: 0.5, grain: 0.22, matter: 'planche', px: 30 }));
    crate.position.copy(at);
    crate.rotation.set(0.05, index * 1.9 + 0.4, -0.06);
    crate.castShadow = crate.receiveShadow = true;
    this.group.add(crate);
    this.world.block({ x, z, r: 0.48, top: at.y + 0.5 });
    return at.setY(at.y + 0.74);
  }

  private onGround(x: number, z: number, lift: number) {
    const p = new THREE.Vector3(x, 0, z);
    this.world.resolve(p, 0.35);
    return p.setY(this.world.groundAt(p.x, p.z) + lift);
  }
}
