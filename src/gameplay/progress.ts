/**
 * Règles du jeu, sans aucun affichage : ce qu'on possède, ce qui pousse, ce qui s'épuise,
 * ce qui disparaît. Tout tient dans `Progress`, enregistré tel quel dans la sauvegarde.
 */
import { outOfDam } from '../world/dam-place';
import { HEATERS, WARM, northShare, outOfNorth } from '../world/north';
import type { Croquis, Intro } from './intro';
import { clamp } from '@shared/math';
import type { Log } from './logs';
import { Bag, CHEST_SLOTS, FEEDER_SLOTS, HAND, Item, Placeable, Stack, add, countOf, enlarge, gather, newBag, palm, shift, split, stash, useOne } from './inventory';
import { createRng } from '@shared/rng';
import { AWAY_HAVEN, HABITS, HAVEN, oldForest, meltAway, widen, cellOf, thirstOf, Eco, Soil, Plant, Rules, defaultRules, isTreeKind, lifeAt, livingArea, newEco, OLD_TREE, ripe, uproot } from './eco';
import { LEVELS, Level } from './level';
import { ANIMALS, type Animal } from './bestiary';
import type { Link, Survey, Topic } from './field-notes';
import { GIANTS, PYLONS, Giant, toRill } from '../world/clearing';
import { Page } from './album';
import type { Clue } from './clues';
import { TREES, Tree, isTree, treeOfFruit } from './trees';
import { PLACES } from '../world/beacons';
import { BUSHES, Bush, SPECIES, SPECIES_NAMES, Species, fitsBed, infoOf, isBush, speciesOfSeed } from './species';

export const PARTS = ['roue', 'engrenage', 'bobine'] as const;
export type Part = (typeof PARTS)[number];

/** Les trois vieilles buttes du départ ; les autres se creusent à la houe. */
const OLD_BEDS = [[-3.9, 4.5], [-2.3, 5], [-0.7, 4.6]] as const;
export const MAX_BEDS = 24;
/** Une butte laissée vide aussi longtemps retourne à la terre. */
export const BED_DAYS = 3;
const DAY_SECONDS = 720;

export interface Bed {
  x: number;
  z: number;
  species: Species | null;
  /** 0 à 1 ; null quand rien n'est semé. */
  growth: number | null;
  /** Santé du sol : 1 riche, 0 épuisé. */
  soil: number;
  water: number;
  /** Jours passés sans rien porter. */
  idle?: number;
}

/** 0 inconnue, 1 dessinée : on sait alors tout ce qu'elle fait. */
export type Knowledge = 0 | 1;

export interface Progress {
  /** Façon de vivre la partie. Les parties d'avant le choix sont des aventures. */
  level?: Level;
  bag: Bag;
  /** Objets posés au sol par le joueur. */
  dropped: (Stack & { x: number; z: number })[];
  /** La prairie : sol, plantes, insectes, oiseaux. */
  eco: Eco;
  /** Réglages de l'équilibre, modifiables dans le labo. */
  rules: Rules;
  /** Pièces déjà ramassées. */
  taken: string[];
  /** Pièces montées sur l'arroseur. */
  fitted: Part[];
  /** Réserve de la lanterne, 0 à 1. */
  lamp: number;
  /** Réserve de la lanterne : une seule case, où elle se sert toute seule quand elle baisse. */
  lantern: Bag;
  /** Lanterne vide : le coffre dort là où il est. */
  asleep: boolean;
  /** Lieux réveillés, une fois la terre revenue autour. */
  places: string[];
  /** Panneaux, éoliennes et barrage : ce qui est réparé. */
  energy: string[];
  /** Mares où l'eau est revenue. */
  ponds: string[];
  /** Biomes repris : leur géant l'a dit. */
  healed: string[];
  /** Les vieilles machines ont leur place dans la partie : la prairie est assez vivante. */
  machines: boolean;
  beds: Bed[];
  herbier: Record<Species, Knowledge>;
  /** Buissons dont il a pressé les baies : leur jus remplit un godet. */
  jus: Bush[];
  /** Espèces d'arbres dessinées. */
  arbres: Tree[];
  /** Animaux aperçus (1 = silhouette, 2 = vu de près). */
  bestiaire: Record<Animal, 0 | 1 | 2>;
  /** Dernière observation assise. */
  survey: Survey | null;
  /** Aquarelles gardées dans le carnet, dans l'ordre des jours. */
  album: Page[];
  /** Liens vus entre animaux et plantes. */
  links: Link[];
  /** Conseils déjà donnés par le coffre, par sujet. */
  advice: Partial<Record<Topic | 'geant' | 'camp', number>>;
  /** Mangeoires et gîtes posés dans la clairière. */
  placed: Shelter[];
  /** Troncs couchés : frais, nids, creux, ou devenus des coffres. */
  logs: Log[];
  /** Le camp du géant : trappe dégagée, toile tendue. */
  camp: { hatch: boolean; tent: boolean };
  /** Géants lointains dont le coffre a été dégagé. */
  hatches: string[];
  /** Grand coffre, dans le ventre du géant. */
  chest: Bag;
  /** Rouille, de 0 à 1. Le compagnon l'avoue ; lui trouve des excuses. */
  rust: number;
  /** Sable du vent sec dans les rouages, de 0 à 1. Il part vite dans le vert. */
  grit: number;
  /** Ce que la dernière aquarelle a fait remarquer. */
  clue: Clue | null;
  /** Jours écoulés, à partir de 1. */
  day: number;
  /** Où en est le début de l'histoire. */
  intro: Intro;
  /** Dessins faits à la main par le joueur. */
  croquis: Croquis[];
  /** Nombre d'actions réussies : sert à cacher l'aide au bout de quelques-unes. */
  learned: number;
}

/** `food` : les cases d'une mangeoire. Un gîte n'en a pas. */
export interface Shelter { kind: Placeable; x: number; z: number; food: Bag }

const REST_SECONDS = 100;
/** Réserve à partir de laquelle il se réveille. */
const WAKE = 0.25;
const each = <T>(value: T) => Object.fromEntries(SPECIES_NAMES.map((s) => [s, value])) as Record<Species, T>;

const newBed = (x: number, z: number): Bed => ({ x, z, species: null, growth: null, soil: 1, water: 0 });

const noAnimals = () => Object.fromEntries(ANIMALS.map((a) => [a, 0])) as Record<Animal, 0 | 1 | 2>;

export const newProgress = (): Progress => ({
  bag: newBag(),
  dropped: [],
  eco: newEco(createRng(5)),
  rules: defaultRules(),
  taken: [],
  fitted: [],
  lamp: 0.8,
  lantern: [null],
  asleep: false,
  machines: false,
  places: [],
  energy: [],
  ponds: ['maison'],
  healed: [],
  beds: OLD_BEDS.map(([x, z]) => newBed(x, z)),
  herbier: each<Knowledge>(0),
  jus: [],
  arbres: [],
  bestiaire: noAnimals(),
  survey: null,
  album: [],
  links: [],
  advice: {},
  placed: [], logs: [],
  camp: { hatch: false, tent: false },
  hatches: [],
  chest: Array.from({ length: CHEST_SLOTS }, () => null),
  rust: 0,
  grit: 0,
  clue: null,
  day: 1,
  intro: 'reveil',
  croquis: [],
  learned: 0,
});

export const isLost = (bed: Bed) => bed.growth === null && (bed.idle ?? 0) >= BED_DAYS;
export const isRepaired = (p: Progress) => p.fitted.length === PARTS.length;
export const isRipe = (bed: Bed) => bed.growth !== null && bed.growth >= 1;
/** Santé moyenne du champ : c'est elle qui colore l'herbe autour. */
export const fieldHealth = (p: Progress) => (p.beds.length ? p.beds.reduce((sum, b) => sum + b.soil, 0) / p.beds.length : 1);

// --- Champ et lanterne ---

/** Fait passer le temps au champ et dans la lanterne. La prairie, elle, avance avec stepEco(). */
export function tick(p: Progress, dt: number, night: number, rain = 0, dry = 0, resting = false) {
  const { rules } = p, sun = (1 - night) * (1 - 0.6 * rain);
  if (p.asleep) {
    // Endormi, il ne dépense plus rien ; la poussière laisse passer juste assez de jour.
    p.lamp = clamp(p.lamp + (dt / rules.lampDay) * sun * (dry > 0.5 ? 0.6 : 1));
    if (p.lamp >= WAKE) p.asleep = false;
  } else {
    p.lamp = clamp(p.lamp + dt * ((sun * (1 - dry)) / rules.lampDay - (night * (resting ? 0.1 : 1)) / rules.lampNight - dry / rules.lampDry));
    if (p.lamp <= 0 && !p.lantern[0]) p.asleep = true;
  }
  refuel(p);

  // La roue garde le champ humide, et sa rigole abreuve les buttes qui la bordent.
  const wheel = p.places.includes('roue'), shaded = wheel || p.beds.some((b) => b.species && infoOf(b.species).shade);
  for (const bed of p.beds) {
    bed.water = clamp(bed.water - (dt / 25) * (shaded ? 0.4 : 1) + (rain > 0.2 ? dt / 6 : 0));
    if (wheel && bed.water < RILL_WATER && toRill(bed.x, bed.z) < RILL_REACH) bed.water = Math.min(RILL_WATER, bed.water + dt / 12);
    if (bed.growth === null || !bed.species) {
      bed.soil = clamp(bed.soil + dt / REST_SECONDS);
      bed.idle = (bed.idle ?? 0) + dt / DAY_SECONDS;
      continue;
    }
    bed.idle = 0;
    const info = infoOf(bed.species);
    const hour = info.when === 'jour' ? 1 - night : info.when === 'nuit' ? night : 1;
    const drink = bed.water > 0 ? 2.4 : info.thirsty ? 0.2 : 0.45;
    bed.growth = clamp(bed.growth + (dt / info.grow) * (0.35 + 0.65 * bed.soil) * drink * (0.06 + 0.94 * hour));
  }

}

/** Elle entame sa réserve quand il ne reste presque plus rien. */
const HUNGRY = 0.12;
/** Trois diodelles d'avance, pas plus : trois nuits. */
export const RESERVE = 4;
/** Ce que la lanterne sait brûler. */
export const burns = (item: Item) => (infoOf(speciesOfSeed(item) ?? 'crosse').light ?? 0) > 0;

/** Brûle une graine de sa réserve. */
function burn(p: Progress) {
  const seed = split(p.lantern, 0, 1);
  if (!seed) return;
  p.lamp = clamp(p.lamp + infoOf(speciesOfSeed(seed.item)!).light);
  if (p.lamp >= WAKE) p.asleep = false;
}

/** Vide ou presque, elle se sert dans sa réserve. */
export function refuel(p: Progress) {
  while (p.lantern[0] && (p.asleep || p.lamp < HUNGRY)) burn(p);
}

/** Donne à la lanterne une graine tenue en main : elle la met de côté, et la brûle tout de suite si elle dort. */
export function feedLamp(p: Progress): boolean {
  if (!shift({ bag: p.bag, index: HAND }, { bag: p.lantern, index: 0, max: RESERVE, accepts: burns }, 1)) return false;
  refuel(p);
  return true;
}

/** Heure à laquelle elle s'endormirait cette nuit, au vert, sans rien de plus ; null si elle tient jusqu'au matin. */
export function dozesAt(p: Progress, hour: number, nightAt: (hour: number) => number): number | null {
  const step = 0.05, trial = { ...p, lantern: p.lantern.map((s) => s && { ...s }) }, { rules } = p;
  // Jusqu'au prochain matin : la nuit en cours, ou celle qui vient.
  const span = hour < 6.4 ? 6.4 - hour : 30.4 - hour;
  for (let t = 0; t < span; t += step) {
    const night = nightAt((hour + t) % 24), dt = (step / 24) * DAY_SECONDS;
    trial.lamp = clamp(trial.lamp + dt * ((1 - night) / rules.lampDay - night / rules.lampNight));
    if (trial.lamp < HUNGRY) refuel(trial);
    if (trial.lamp <= 0) return (hour + t) % 24;
  }
  return null;
}

/** Creuse une butte. Il faut une terre encore un peu vivante. */
export function checkDig(p: Progress, x: number, z: number): Soil {
  if (toRill(x, z) < 0.85) return 'obstacle';
  if (lifeAt(p.eco, x, z) < 0.12) return 'sec';
  if (p.beds.length >= MAX_BEDS) return 'limite';
  if (p.beds.some((b) => Math.hypot(b.x - x, b.z - z) < 1.25)) return 'butte';
  return p.eco.plants.some((q) => Math.hypot(q.x - x, q.z - z) < (isTreeKind(q.kind) ? 1.5 : 0.6) && q.kind !== 'herbe') ? 'plante' : 'ok';
}

export function dig(p: Progress, x: number, z: number): Soil {
  const answer = checkDig(p, x, z);
  if (answer !== 'ok') return answer;
  // L'herbe retournée se perd dans la butte.
  p.eco.plants = p.eco.plants.filter((q) => q.kind !== 'herbe' || Math.hypot(q.x - x, q.z - z) >= 1.05);
  p.beds.push(newBed(x, z));
  return 'ok';
}

/** La prairie tient-elle assez bien pour s'occuper d'autre chose ? */
export const readyForMachines = (p: Progress) => p.eco.birds >= 1 && livingArea(p.eco) > 500;

/** Ce que la pluie et le vent font aux rouages, selon la façon de jouer. */
const harshness = (p: Progress) => LEVELS[p.level ?? 'aventure'].harsh;

/** La pluie rouille, l'abri et le temps sec dérouillent. */
export function weather(p: Progress, dt: number, rain: number, sheltered: boolean) {
  if (rain > 0.15 && !sheltered) p.rust = clamp(p.rust + (dt / 60) * rain * harshness(p));
  else p.rust = clamp(p.rust - dt / (sheltered ? 60 : 130));
}

/** Assez rouillé pour qu'une goutte d'huile serve à quelque chose. */
export const OILS_FROM = 0.15;
/** Presse l'olivis tenue en main sur ses rouages : la rouille s'en va d'un coup. */
export function oil(p: Progress): boolean {
  const hand = p.bag[HAND];
  if (hand?.item !== 'olivis' || p.rust < OILS_FROM) return false;
  if (--hand.count <= 0) p.bag[HAND] = null;
  p.rust = p.grit = 0;
  return true;
}

/** Secondes de vent sec avant d'être grippé, et de vert pour s'en remettre. */
const SEIZE_SECONDS = 8, CLEAN_SECONDS = 5;

/** Le vent sec souffle sur la terre morte : il grippe vite, et finit par user pour de bon. */
export function gritty(p: Progress, dt: number, dry: number, harsh = 1) {
  if (dry <= 0.3) p.grit = clamp(p.grit - dt / CLEAN_SECONDS);
  else {
    p.grit = clamp(p.grit + (dt / SEIZE_SECONDS) * dry * harsh * harshness(p));
    if (p.grit >= 1) p.rust = clamp(p.rust + dt / 25);
  }
}

/** Il s'est assis devant, il l'a dessinée : il sait tout ce qu'il y a à savoir. */
export function discover(p: Progress, species: Species) {
  p.herbier[species] = 1;
}

/** `byHand` : la malle dort, on ne garde que ce qui tient dans la main. */
function store(p: Progress, item: Item, count: number, byHand: boolean) {
  if (!byHand) return gather(p.bag, item, count);
  const left = palm(p.bag, item, count);
  return { inHand: count - left, left };
}

/** Cueille un pied adulte et connu. Il n'existe plus : la prairie devra faire sans. */
export function pickPlant(p: Progress, plant: Plant, byHand = false): { inHand: number; seeds: number } | null {
  const species = plant.kind as Species;
  if (isBush(species) || !ripe(plant) || !p.herbier[species]) return null;
  const before = p.bag.map((s) => s && { ...s }), seeds = Math.round(p.rules.seedsPicked);
  const { inHand, left } = store(p, SPECIES[species].seed, seeds, byHand);
  if (left === seeds) {
    before.forEach((s, i) => (p.bag[i] = s));
    return null;
  }
  uproot(p.eco, plant.id);
  return { inHand, seeds: seeds - left };
}

/** Baies par buisson mûr. */
export const BERRIES = 3;

/** Cueille les baies d'un buisson connu. Lui reste en place, et en refera. */
export function pickBerries(p: Progress, plant: Plant): { inHand: number; seeds: number } | null {
  if (!isBush(plant.kind) || !ripe(plant) || (plant.fruit ?? 0) < 1 || !p.herbier[plant.kind]) return null;
  const { inHand, left } = gather(p.bag, SPECIES[plant.kind].seed, BERRIES);
  if (left === BERRIES) return null;
  plant.fruit = 0;
  if (!p.jus.includes(plant.kind)) p.jus.push(plant.kind);
  return { inHand, seeds: BERRIES - left };
}

/** Coupe une touffe d'herbe : un peu de ficelle, et un pied ras qui repousse sur place. */
export function pullTuft(p: Progress, plant: Plant): boolean {
  if (plant.g < 0.6 || add(p.bag, 'fibre')) return false;
  Object.assign(plant, { g: 0.1, age: 0, cut: true });
  return true;
}

/** À quel point on est loin du vert, de 0 (à quelques pas d'une terre vivante) à 1. */
export function dryness(p: Progress, x: number, z: number): number {
  // Dans la neige, c'est le froid qui compte, pas la poussière.
  if (northShare(x, z) > 0.3) return 0;
  // Au refuge et autour de chaque butte, le coffre ne craint jamais rien.
  if (underLight(p, x, z)) return 0;
  if (Math.hypot(x - HAVEN.x, z - HAVEN.z) < HAVEN.r + 3.5 || p.beds.some((b) => Math.hypot(x - b.x, z - b.z) < 5)) return 0;
  if (GIANTS.some((g) => p.eco.woken?.includes(g.id) && Math.hypot(x - g.x, z - g.z) < AWAY_HAVEN + 3.5)) return 0;
  let best = lifeAt(p.eco, x, z);
  for (const r of [2.5, 5]) for (let i = 0; i < 8; i++) best = Math.max(best, lifeAt(p.eco, x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r) * (r > 3 ? 0.8 : 1));
  return clamp((0.2 - best) / 0.12);
}

// --- Lieux endormis ---

/** Vie de la terre autour d'un lieu, de 0 à 1 : 1 quand il peut se réveiller. */
export const readiness = (p: Progress, { x, z }: { x: number; z: number }) =>
  clamp([[1.6, 1.6], [-1.6, 1.6], [1.6, -1.6], [-1.6, -1.6]].reduce((sum, [dx, dz]) => sum + lifeAt(p.eco, x + dx, z + dz), 0) / 4 / 0.2);

/** Un pylône rallumé veille sur ses alentours : la lanterne n'y craint ni la nuit ni la poussière. */
export const underLight = (p: Progress, x: number, z: number) =>
  PLACES.some((place) => place.kind === 'pylone' && p.places.includes(place.id) && Math.hypot(place.x - x, place.z - z) < 10) ||
  // Au Nord, on ne passe que si tout est allumé.
  HEATERS.some((h) => Math.hypot(h.x - x, h.z - z) < WARM);

// --- Pylônes et géants ---

/** Ce qu'il faut pour remettre un pylône en marche. */
export const REPAIR: readonly Item[] = ['cable', 'fusible'];
export type PylonState = 'allume' | 'sans-courant' | 'a-reparer';

export function pylonState(p: Progress, id: string): PylonState {
  if (p.places.includes(id)) return 'allume';
  const prev = PYLONS.find((q) => q.id === id)?.prev;
  return prev && !p.places.includes(prev) ? 'sans-courant' : 'a-reparer';
}

/** Rend son bras au robot de la roue. Le jeu l'ajoute ensuite aux lieux réveillés. */
export const repairWheel = (p: Progress): boolean => !p.places.includes('roue') && useOne(p.bag, 'aube');
/** Jusqu'où la rigole abreuve, en mètres, et le niveau qu'elle maintient. */
export const RILL_REACH = 2.3, RILL_WATER = 0.6;

export const missingFor = (p: Progress): Item[] => REPAIR.filter((item) => !countOf(p.bag, item));

/** Répare un pylône avec les pièces de la malle. Le jeu l'ajoute ensuite aux lieux réveillés. */
export function repairPylon(p: Progress, id: string): boolean {
  if (pylonState(p, id) !== 'a-reparer' || missingFor(p).length) return false;
  for (const item of REPAIR) useOne(p.bag, item);
  return true;
}

/**
 * Force du courant dans les fils, de 0 à 1 (idée de Barbatronic). Au début, le géant n'a presque plus rien : les lampes
 * tremblent et grésillent. Chaque pylône réparé perd moins en route, et chaque géant réveillé rend un peu du sien.
 */
export function currentOf(p: Progress): number {
  const lit = PYLONS.filter((q) => p.places.includes(q.id)).length / PYLONS.length;
  return Math.min(1, 0.16 + 0.24 * lit + 0.2 * (p.eco.woken?.length ?? 0));
}

/** Le géant que ce pylône réveille, s'il dort encore. */
export const wokenBy = (p: Progress, pylon: string): Giant | null =>
  GIANTS.find((g) => g.pylon === pylon && !p.eco.woken?.includes(g.id)) ?? null;

/** Le géant se réveille, et la malle gagne une rangée. */
export function wake(p: Progress, giant: Giant) {
  (p.eco.woken ??= []).push(giant.id);
  enlarge(p.bag, p.eco.woken.length);
}

/** Ce que chaque géant gardait dans son ventre. Leurs quatre coffres n'en font qu'un. */
export const HOARDS: Record<string, readonly [Item, number][]> = {
  sud: [['huilette', 4], ['tournevisol', 4], ['epissure', 6], ['lentille', 1]],
  ouest: [['boitelle', 4], ['coqueliclic', 6], ['bruyere', 4], ['cable', 2]],
  est: [['ecaillon', 4], ['ronce', 4], ['fusible', 2]],
};

/** Dégage le coffre d'un géant. Renvoie ce qui n'y tenait plus. */
export function openHoard(p: Progress, id: string): Stack[] {
  if (p.hatches.includes(id)) return [];
  p.hatches.push(id);
  return (HOARDS[id] ?? []).map(([item, n]) => ({ item, count: stash(p.chest, item, n) })).filter((s) => s.count > 0);
}

/** Part de vert autour d'un géant, de 0 à 1 : son biome a-t-il repris ? */
export function careOf(p: Progress, { x, z }: { x: number; z: number }, reach = 22): number {
  let alive = 0, all = 0;
  for (let dx = -reach; dx <= reach; dx += 2) for (let dz = -reach; dz <= reach; dz += 2) {
    if (Math.hypot(dx, dz) > reach) continue;
    all++;
    if (lifeAt(p.eco, x + dx, z + dz) > 0.2) alive++;
  }
  return alive / all;
}

/** Part de vert qu'il faut autour d'un géant réveillé pour que la pluie y revienne. Avant de tout reverdir : c'est elle qui aide à finir. */
export const RAIN_FROM = 0.4;
export const rainReturns = (p: Progress, giant: Giant) =>
  !p.ponds.includes(giant.id) && !!p.eco.woken?.includes(giant.id) && careOf(p, giant) >= RAIN_FROM;

// --- Arbres et fruits ---

/** Fruits portés par un arbre : autant qu'on en voit, autant qu'il en tombe. */
export const FRUITS = 2;

/** Secoue un arbre : ses fruits mûrs se détachent. Renvoie ce qui tombe, ou null s'il n'y a rien de mûr. */
export function shakeFruit(plant: Plant): Item | null {
  if (!isTreeKind(plant.kind) || plant.dead || (plant.fruit ?? 0) < 1) return null;
  plant.fruit = 0;
  return TREES[plant.kind].fruit;
}

// --- Mangeoires et gîtes ---

/** Ce qu'une mangeoire accepte : tout ce qui se sème ou se mange. */
export const edible = (item: Item) => !!(speciesOfSeed(item) ?? treeOfFruit(item));
export const isFed = (s: Shelter) => s.food.some(Boolean);
export const foodIn = (s: Shelter) => s.food.reduce((sum, stack) => sum + (stack?.count ?? 0), 0);
/** Les espèces qu'on y trouve. */
export const menuOf = (s: Shelter): (Species | Tree)[] => [...new Set(s.food.flatMap((stack) => (stack ? [(speciesOfSeed(stack.item) ?? treeOfFruit(stack.item))!] : [])))];

/** Un oiseau mange une graine, de celles qu'il préfère s'il y en a. Parfois il en emporte une plus loin : c'est l'espèce qu'il faut alors ressemer. */
export function eatSeed(p: Progress, index: number, luck: number, favourite?: Species | Tree): Species | Tree | null {
  const shelter = p.placed[index], menu = shelter ? menuOf(shelter) : [];
  if (!menu.length) return null;
  const species = favourite && menu.includes(favourite) ? favourite : menu[Math.floor(luck * 997) % menu.length];
  split(shelter.food, shelter.food.findIndex((s) => s?.item === seedOf(species)), 1);
  return luck < 0.4 ? species : null;
}

// --- Pièces et robots ---

export function takePart(p: Progress, id: string, part: Part): boolean {
  if (p.taken.includes(id)) return false;
  if (add(p.bag, part)) return false;
  p.taken.push(id);
  return true;
}

/** Ramasse un objet du décor : branche, herbes, lentille. */
export function takeItem(p: Progress, id: string, item: Item): boolean {
  if (p.taken.includes(id) || add(p.bag, item)) return false;
  p.taken.push(id);
  return true;
}

/** Pièce que l'arroseur accepterait maintenant. */
export const nextPart = (p: Progress): Part | null =>
  PARTS.find((part) => !p.fitted.includes(part) && countOf(p.bag, part) > 0) ?? null;

/** Toutes les pièces qu'on pourrait lui monter tout de suite. */
export const partsAtHand = (p: Progress): Part[] => PARTS.filter((part) => !p.fitted.includes(part) && countOf(p.bag, part) > 0);

export function fitPart(p: Progress): Part | null {
  const part = nextPart(p);
  if (!part || !useOne(p.bag, part)) return null;
  p.fitted.push(part);
  return part;
}

// --- Champ ---

/** Ce qu'on planterait en pleine terre : une graine, ou le fruit d'un arbre. */
export const kindInHand = (p: Progress): Species | Tree | null => seedInHand(p) ?? treeOfFruit(p.bag[HAND]?.item);
/** La graine ou le fruit d'une espèce. */
export const seedOf = (kind: Species | Tree): Item => (isTree(kind) ? TREES[kind].fruit : SPECIES[kind].seed);
export const seedInHand = (p: Progress): Species | null => speciesOfSeed(p.bag[HAND]?.item);
export const seedsInBag = (p: Progress): Item | null => p.bag.find((s, i) => i !== HAND && speciesOfSeed(s?.item) && fitsBed(speciesOfSeed(s?.item)!))?.item ?? null;

/** On ne sème que ce qu'on tient en main. */
export function sow(p: Progress, index: number): boolean {
  const bed = p.beds[index], species = seedInHand(p), hand = p.bag[HAND];
  if (bed.growth !== null || !species || !hand || !fitsBed(species)) return false;
  // Celle de la main, jamais une de la malle : elle dort peut-être loin d'ici.
  if (--hand.count <= 0) p.bag[HAND] = null;
  bed.species = species;
  bed.growth = 0;
  return true;
}

/** L'arroseur ne fait qu'arroser. Récolter et ressemer, ce sera le métier d'un autre robot. */
export const needsWater = (bed: Bed) => bed.growth !== null && bed.growth < 1 && bed.water < 0.35;

/** Fleurs de la prairie qui ont soif, assez près pour qu'il aille les sauver. */
export const parchedNear = (p: Progress, x: number, z: number, reach: number): Plant[] =>
  p.eco.plants.filter((w) => w.kind !== 'herbe' && !isTreeKind(w.kind) && Math.hypot(w.x - x, w.z - z) < reach && thirstOf(p.eco, w) > 0.2);

/** Un arrosoir au pied d'une fleur : sa terre tient encore environ une demi-journée. */
export function soak({ eco }: Progress, w: Plant) {
  const cell = cellOf(w.x, w.z);
  if (cell >= 0) eco.life[cell] = Math.max(eco.life[cell], Math.min(1, HABITS[w.kind].soil * 1.3));
}

export interface Harvest { species: Species; item: Item; seeds: number; spilled: number; inHand: number }

/** Un sol riche rend trois graines ; un sol épuisé, juste de quoi ressemer. */
export function harvest(p: Progress, index: number, byHand = false): Harvest | null {
  const bed = p.beds[index];
  if (!isRipe(bed) || !bed.species) return null;
  const species = bed.species, info = infoOf(species);
  const seeds = bed.soil > 0.6 ? 3 : bed.soil > 0.25 ? 2 : 1;
  const { inHand, left: spilled } = store(p, info.seed, seeds, byHand);
  p.herbier[species] = 1;
  bed.growth = bed.species = null;
  bed.soil = clamp(bed.soil + info.soil);
  return { species, item: info.seed, seeds, spilled, inHand };
}

// --- Anciennes parties ---

/** Anciennes valeurs par défaut : une règle jamais touchée suit le nouveau réglage. */
const FORMER: Partial<Record<keyof Rules, number>> = { tip: 0.55, insectsCome: 1.6, insectsLeave: 2, birdsCome: 0.6, birdsLeave: 0.8, arrive: 4, seedsPicked: 2, lampNight: 150 };
const freshen = (old: Partial<Rules> = {}): Rules =>
  ({ ...defaultRules(), ...Object.fromEntries(Object.entries(old).filter(([k, v]) => v !== FORMER[k as keyof Rules])) });

type OldFood = { species: Species | Tree; count: number } | null | undefined;
/** Une mangeoire n'avait qu'une sorte de graine, sans case. */
const larder = (food: Bag | OldFood): Bag => {
  if (Array.isArray(food)) return food;
  const cases: Bag = Array.from({ length: FEEDER_SLOTS }, () => null);
  if (food) cases[0] = { item: seedOf(food.species), count: food.count };
  return cases;
};

/** Convertit toute partie enregistrée par une version précédente. */
export function upgradeProgress(old: unknown): Progress {
  const p = old as Partial<Omit<Progress, 'bag'>> & { bag: Bag | { parts: Item[]; seeds: number } };
  let bag: Bag;
  if (Array.isArray(p.bag)) {
    bag = p.bag;
  } else {
    bag = newBag();
    for (const part of p.bag.parts) add(bag, part);
    if (p.bag.seeds) add(bag, 'graine', p.bag.seeds);
  }
  enlarge(bag, p.eco?.woken?.length ?? 0);
  const fresh = newProgress();
  // Le vieil arbre a changé de place deux fois pendant l'alpha : il suit, avec ce qu'on lui a pris.
  const veteran = p.eco?.plants.find((w) => w.kind === 'tolier' && [[-8.2, 0.6], [-6.2, 1.7]].some(([x, z]) => Math.hypot(w.x - x, w.z - z) < 0.01));
  if (veteran) Object.assign(veteran, OLD_TREE);
  // La seule plante d'avant était la lueur.
  const beds = (p.beds ?? fresh.beds).map((b, i) => ({ ...b, x: b.x ?? -5.2 + ((i % 3) - 1) * 1.55, z: b.z ?? 9.2 + (i < 3 ? -0.8 : 0.8), species: b.species ?? (b.growth !== null ? ('lueur' as const) : null) }));
  // Pendant une version, l'arroseur gardait une graine pour ressemer : elle retourne dans le grand coffre.
  const chest = p.chest ?? fresh.chest;
  for (const b of beds as (Bed & { next?: Species })[]) {
    if (b.next) stash(chest, SPECIES[b.next].seed);
    delete b.next;
  }
  const herbier = { ...fresh.herbier, ...p.herbier };
  if (!p.herbier && (p.taken?.some((t) => t.startsWith('lueur')) || countOf(bag, 'graine'))) herbier.lueur = 1;
  // On apprenait en trois fois : dessiner, cueillir, cultiver. Une seule rencontre suffit.
  const jus = p.jus ?? BUSHES.filter((bush) => (herbier[bush] as number) >= 2);
  for (const kind of SPECIES_NAMES) if (herbier[kind]) herbier[kind] = 1;
  // Avant l'écosystème, les plantes étaient de simples emplacements : on ne garde que les pièces prises.
  const taken = (p.taken ?? []).filter((id) => !/-\d+$/.test(id) || /^(cable|fusible)-/.test(id));
  // Avant l'album, le carnet ne gardait qu'une aquarelle, enregistrée avec l'observation.
  const { survey } = p as { survey?: (Survey & Partial<Page>) | null };
  const album = p.album ?? (survey?.image
    ? [{ id: 'ancienne', day: survey.day ?? 1, hour: survey.hour ?? 12, sky: survey.sky ?? '', notes: survey.notes ?? [], image: survey.image }]
    : []);
  const kept = survey?.reach ? { counts: survey.counts, reach: survey.reach, trees: survey.trees } : null;
  // Le monde s'est agrandi : la terre se replace au centre, la plaine et ses arbres morts s'ajoutent.
  if (p.eco) widen(p.eco, createRng(11));
  // La forêt de l'est s'ajoute aux parties en cours, sans rien recouvrir.
  if (p.eco) oldForest(p.eco, createRng(404), [...beds, ...(p.dropped ?? []), ...(p.placed ?? [])]);
  // Les pylônes se rallumaient tout seuls : leurs pièces ne sont plus à chercher.
  for (const id of p.places ?? []) if (id.startsWith('pylone')) taken.push(...REPAIR.map((item) => `${item}-${id}`).filter((t) => !taken.includes(t)));
  const bestiaire = { ...fresh.bestiaire, ...p.bestiaire };
  // Un pylône rallumé sans celui d'avant : le courant arrive quand même.
  const places = [...(p.places ?? [])];
  for (const q of PYLONS) if (q.prev && places.includes(q.id) && !places.includes(q.prev)) places.push(q.prev);
  return { ...fresh, ...p, bestiaire, places, intro: p.intro ?? 'libre', croquis: p.croquis ?? [], bag, beds, chest, herbier, jus, taken, album, rules: freshen(p.rules), machines: p.machines ?? (p.fitted?.length ? true : taken.length > 0), survey: kept, dropped: p.dropped ?? [], placed: (p.placed ?? []).map((s) => ({ ...s, food: s.kind === 'mangeoire' ? larder(s.food) : [] })) };
}

/** Filet de sécurité : tout champ absent prend sa valeur de départ, même si la version n'a pas changé. */
export function completeProgress(p: Progress): Progress {
  const fresh = newProgress();
  // Le Nord s'est couvert de neige : ce qu'on y avait laissé attend devant la crête.
  if (p.eco?.plants) meltAway(p.eco);
  for (const o of [...(p.dropped ?? []), ...(p.placed ?? []), ...(p.beds ?? []), ...(p.logs ?? [])]) outOfDam(outOfNorth(o));
  return { ...fresh, ...p, herbier: { ...fresh.herbier, ...p.herbier }, bestiaire: { ...fresh.bestiaire, ...p.bestiaire } };
}
