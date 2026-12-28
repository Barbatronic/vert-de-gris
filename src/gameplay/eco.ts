/**
 * L'écosystème de la prairie, sans aucun affichage : sol, plantes, insectes, oiseaux.
 *
 * Le principe : les plantes nourrissent le sol autour d'elles ; un sol vivant laisse germer
 * d'autres plantes ; et plus l'ensemble est équilibré, plus la vie déborde sur la terre sèche.
 * Le jeu et le labo de réglage font tourner exactement ce même code.
 */
import { inDam } from '../world/dam-place';
import { type Way, wayOf } from './wind';
import { MUSHROOMS, SECRET, SPECIES_NAMES, Species, isBush, isMushroom } from './species';
import { TREE_NAMES, Tree } from './trees';
import { createRng } from '@shared/rng';
import { OUTER, northness, EDELVIS } from '../world/north';
import { GIANTS, PONDS, PYLONS, biomeAt, giantAt, homeland, toRoad } from '../world/clearing';

/** Côté d'une case de sol, en mètres, et nombre de cases par côté. */
export const CELL = 2, SIZE = 96;
const HALF = (SIZE * CELL) / 2;

/** Tout ce qui pousse : les espèces de l'herbier, les arbres, et l'herbe elle-même. */
export type Kind = Species | Tree | 'herbe';
export const KINDS: readonly Kind[] = ['herbe', ...SPECIES_NAMES, ...TREE_NAMES];

export interface Plant {
  id: number;
  kind: Kind;
  x: number;
  z: number;
  /** Taille, de 0 (graine) à 1 (adulte). */
  g: number;
  /** Âge en jours. */
  age: number;
  /** Arbres : branches encore disponibles, de 0 à 1. */
  wood?: number;
  /** Touffe coupée : elle repousse sur place, plus lentement qu'une jeune pousse. */
  cut?: boolean;
  /** Arbres et buissons : fruits qui mûrissent, de 0 à 1. */
  fruit?: number;
  /** Arbre mort sur pied. */
  dead?: boolean;
}

export interface Eco {
  /** Vie du sol, case par case, de 0 (terre stérile) à 1. */
  life: number[];
  plants: Plant[];
  /** Graines endormies sous la terre sèche : elles attendent que le sol revienne. */
  bank: { kind: Kind; x: number; z: number }[];
  insects: number;
  birds: number;
  /** Dans les mares : elles aussi vivent des insectes. */
  frogs?: number;
  fish?: number;
  next: number;
  /** Espèces déjà venues au moins une fois : seules les autres sont encore à attendre. */
  met?: Kind[];
  /** Jours écoulés, et jour de la dernière espèce arrivée. */
  age?: number;
  news?: number;
  /** Endroit repéré en peignant : l'espèce attendue y viendra de préférence, et plus tôt. */
  wish?: { kind: Kind; x: number; z: number };
  /** Les vieux troncs de la forêt de l'est sont en place. */
  forest?: boolean;
  /** Géants réveillés, en plus de celui de la maison : leur terre redevient un refuge. */
  woken?: string[];
}

// --- Règles réglables -------------------------------------------------------

export interface RuleInfo { group: string; label: string; hint: string; min: number; max: number; step: number; value: number }

/** Chaque règle est un curseur du labo. Changer `value` change le jeu de tout le monde. */
export const RULES = {
  speed: { group: 'Temps', label: 'Vitesse de la nature', hint: 'À 2, tout vit deux fois plus vite. Un jour dure 12 minutes.', min: 0.25, max: 6, step: 0.25, value: 0.75 },
  tip: { group: 'Équilibre', label: 'Point de bascule', hint: "Équilibre à partir duquel la prairie se met à s'étendre seule. En dessous, elle a besoin de toi.", min: 0.1, max: 0.84, step: 0.01, value: 0.7 },
  soilUp: { group: 'Sol', label: 'Le sol revit', hint: 'Vitesse à laquelle une terre entourée de plantes reprend.', min: 0.2, max: 6, step: 0.1, value: 1.5 },
  soilDown: { group: 'Sol', label: 'Le sol meurt', hint: 'Vitesse à laquelle une terre nue redevient stérile.', min: 0.05, max: 3, step: 0.05, value: 1 },
  radiate: { group: 'Équilibre', label: 'Rayonnement', hint: "Jusqu'où une zone équilibrée déborde sur la terre sèche.", min: 0.4, max: 0.98, step: 0.01, value: 0.6 },
  growth: { group: 'Plantes', label: 'Croissance', hint: 'Vitesse à laquelle tout pousse.', min: 0.25, max: 4, step: 0.05, value: 0.5 },
  seeds: { group: 'Plantes', label: 'Graines semées', hint: 'Combien de jeunes pousses chaque plante essaie de faire.', min: 0.1, max: 4, step: 0.05, value: 0.5 },
  reborn: { group: 'Plantes', label: 'Retour des fleurs', hint: "Chance qu'une fleur morte de vieillesse repousse au même endroit, si la terre est bonne.", min: 0, max: 1, step: 0.05, value: 0.8 },
  reach: { group: 'Plantes', label: 'Distance des graines', hint: 'À quelle distance une plante peut se ressemer.', min: 0.4, max: 3, step: 0.05, value: 0.8 },
  crowd: { group: 'Plantes', label: 'Densité', hint: 'Nombre de plantes que 4 m² de bonne terre supportent.', min: 0.5, max: 5, step: 0.25, value: 1.25 },
  wind: { group: 'Plantes', label: 'Graines du vent', hint: "Arrivées par jour, d'on ne sait où. Évite qu'une prairie meure pour toujours.", min: 0, max: 3, step: 0.1, value: 0.5 },
  arrive: { group: 'Arrivées', label: 'Nouvelles espèces', hint: "Combien d'essais par jour fait une espèce que la prairie peut enfin accueillir.", min: 0.5, max: 30, step: 0.5, value: 4 },
  pause: { group: 'Arrivées', label: 'Temps entre deux espèces', hint: "Jours d'attente, au moins, avant qu'une autre espèce puisse venir.", min: 0, max: 6, step: 0.25, value: 2 },
  picky: { group: 'Arrivées', label: 'Exigence des espèces', hint: "À 2, il faut deux fois plus d'insectes et d'oiseaux avant qu'une nouvelle espèce s'installe.", min: 0.25, max: 3, step: 0.05, value: 2 },
  insectsPerFlower: { group: 'Animaux', label: 'Insectes par fleur', hint: 'Combien d\'insectes une fleur ouverte peut nourrir.', min: 0.1, max: 1.5, step: 0.05, value: 0.5 },
  insectsCome: { group: 'Animaux', label: 'Retour des insectes', hint: 'Vitesse à laquelle ils reviennent.', min: 0.1, max: 20, step: 0.5, value: 4 },
  insectsLeave: { group: 'Animaux', label: 'Départ des insectes', hint: 'Vitesse à laquelle ils partent quand les fleurs manquent.', min: 0.1, max: 20, step: 0.5, value: 4 },
  birdsPerTree: { group: 'Animaux', label: 'Oiseaux par arbre', hint: "Combien d'oiseaux un grand arbre peut loger.", min: 0.1, max: 2, step: 0.05, value: 0.6 },
  birdsCome: { group: 'Animaux', label: 'Retour des oiseaux', hint: 'Vitesse à laquelle ils reviennent.', min: 0.05, max: 15, step: 0.25, value: 3 },
  birdsLeave: { group: 'Animaux', label: 'Départ des oiseaux', hint: "Vitesse à laquelle ils partent quand l'abri ou les insectes manquent.", min: 0.05, max: 15, step: 0.25, value: 2.5 },
  seedsPicked: { group: 'Joueur', label: 'Graines par cueillette', hint: "Ce que rend une plante de pleine terre. Une butte, elle, en rend jusqu'à trois.", min: 1, max: 4, step: 1, value: 1 },
  branches: { group: 'Joueur', label: 'Branches par arbre', hint: "Nombre de branches qu'on peut casser avant qu'il soit nu.", min: 1, max: 10, step: 1, value: 5 },
  branchDays: { group: 'Joueur', label: 'Repousse des branches', hint: 'Jours pour qu\'un arbre nu retrouve toutes ses branches.', min: 0.25, max: 10, step: 0.25, value: 2.5 },
  lampNight: { group: 'Lanterne', label: 'Durée la nuit', hint: "Secondes que tient une lanterne pleine, la nuit. Une nuit dure environ 4 minutes : à 220, il lui manque une diodelle pour voir le matin. Sans effet sur les courbes.", min: 40, max: 400, step: 10, value: 220 },
  lampDry: { group: 'Lanterne', label: 'Durée en terre sèche', hint: 'Secondes que tient une lanterne pleine, de jour, loin du vert.', min: 15, max: 300, step: 5, value: 75 },
  lampDay: { group: 'Lanterne', label: 'Recharge au soleil', hint: 'Secondes de jour, dans le vert, pour la remplir.', min: 40, max: 600, step: 10, value: 200 },
} satisfies Record<string, RuleInfo>;

export type RuleName = keyof typeof RULES;
export type Rules = Record<RuleName, number>;
export const defaultRules = () => Object.fromEntries(Object.entries(RULES).map(([k, r]) => [k, r.value])) as Rules;

// --- Ce que chaque plante demande et apporte ---------------------------------

export interface Habit {
  /** Rayon où elle nourrit le sol, et avec quelle force. */
  radius: number;
  power: number;
  /** Vie du sol qu'il lui faut pour germer. */
  soil: number;
  /** Jours pour devenir adulte, puis pour vieillir et mourir. */
  grow: number;
  span: number;
  /** Jeunes pousses tentées par jour, et distance. */
  seeds: number;
  fling: number;
  /** Qui transporte ses graines ou son pollen. */
  by: 'vent' | 'insectes' | 'oiseaux';
  /** Attrait pour les insectes. */
  nectar: number;
  tree?: boolean;
  /** Ne vient d'elle-même que lorsqu'il y a assez d'insectes et d'oiseaux. */
  after?: { insects?: number; birds?: number };
  /** Pousse seulement au bord de l'eau, ou à l'ombre d'un arbre. */
  needs?: 'eau' | 'ombre' | 'bois';
}

const SPORE: Habit = { radius: 2.8, power: 0.16, soil: 0, grow: 0.035, span: 1.8, seeds: 0, fling: 0, by: 'vent', nectar: 0, needs: 'bois' };

export const HABITS: Record<Kind, Habit> = {
  herbe: { radius: 2.6, power: 0.3, soil: 0.14, grow: 0.15, span: 5, seeds: 0.75, fling: 2.8, by: 'vent', nectar: 0 },
  lueur: { radius: 2.8, power: 0.34, soil: 0.26, grow: 0.3, span: 10, seeds: 0.2, fling: 4, by: 'insectes', nectar: 1 },
  // Elle enrichit la terre plus que les autres.
  candeline: { radius: 3.4, power: 0.6, soil: 0.11, grow: 0.25, span: 8, seeds: 0.35, fling: 3, by: 'insectes', nectar: 1, after: { insects: 2.2 } },
  braisette: { radius: 2.8, power: 0.34, soil: 0.32, grow: 0.22, span: 8, seeds: 0.4, fling: 3.5, by: 'insectes', nectar: 1.4, after: { insects: 4 } },
  songe: { radius: 2.8, power: 0.38, soil: 0.42, grow: 0.3, span: 10, seeds: 0.32, fling: 3.5, by: 'insectes', nectar: 1.1, after: { insects: 6 } },
  quenouille: { radius: 3.2, power: 0.5, soil: 0.25, grow: 0.35, span: 12, seeds: 0.42, fling: 4, by: 'vent', nectar: 0.2, needs: 'eau', after: { insects: 3.2 } },
  crosse: { radius: 3.4, power: 0.5, soil: 0.45, grow: 0.5, span: 14, seeds: 0.4, fling: 3, by: 'vent', nectar: 0, needs: 'ombre', after: { insects: 5 } },
  // La pionnière : presque rien ne lui suffit, et elle prépare la terre pour les autres.
  ronce: { radius: 3.8, power: 0.75, soil: 0.07, grow: 0.35, span: 14, seeds: 0.28, fling: 7, by: 'oiseaux', nectar: 1.2, after: { birds: 0.8 } },
  // Une fleur par biome lointain : elle ne vit d'elle-même qu'autour de son géant.
  tournevisol: { radius: 3.2, power: 0.45, soil: 0.28, grow: 0.35, span: 10, seeds: 0.34, fling: 4, by: 'insectes', nectar: 1.7 },
  epissure: { radius: 2.8, power: 0.32, soil: 0.22, grow: 0.22, span: 7, seeds: 0.5, fling: 3, by: 'vent', nectar: 0.2 },
  // Rien n'attire autant les insectes.
  lavrille: { radius: 3, power: 0.42, soil: 0.2, grow: 0.36, span: 14, seeds: 0.3, fling: 3, by: 'insectes', nectar: 2.6 },
  romarteau: { radius: 3.1, power: 0.5, soil: 0.12, grow: 0.4, span: 18, seeds: 0.24, fling: 3, by: 'insectes', nectar: 1.2 },
  coqueliclic: { radius: 2.9, power: 0.36, soil: 0.16, grow: 0.18, span: 6, seeds: 0.6, fling: 6, by: 'vent', nectar: 1 },
  // La lande de l'ouest : une pionnière qui remplace la barbelonce, deux graines du vent, et de quoi faire une haie.
  bruyere: { radius: 3.5, power: 0.7, soil: 0.08, grow: 0.4, span: 18, seeds: 0.3, fling: 5, by: 'insectes', nectar: 1.2 },
  aigrette: { radius: 2.8, power: 0.36, soil: 0.2, grow: 0.3, span: 9, seeds: 0.5, fling: 9, by: 'vent', nectar: 0.4 },
  pissenlit: { radius: 2.8, power: 0.4, soil: 0.14, grow: 0.2, span: 6, seeds: 0.55, fling: 8, by: 'vent', nectar: 1.2 },
  edelvis: { radius: 3.4, power: 0.62, soil: 0.12, grow: 0.4, span: 16, seeds: 0.3, fling: 5, by: 'insectes', nectar: 0.8 },
  // Les buissons : longs à venir, mais ils restent, et serrés ils coupent le vent.
  framboulon: { radius: 3.4, power: 0.55, soil: 0.24, grow: 0.32, span: 80, seeds: 0.1, fling: 6, by: 'oiseaux', nectar: 0.9, after: { birds: 1 } },
  myrtivet: { radius: 3.2, power: 0.5, soil: 0.38, grow: 0.32, span: 80, seeds: 0.1, fling: 5, by: 'oiseaux', nectar: 0.7, needs: 'ombre', after: { birds: 1.4 } },
  soudemure: { radius: 3.6, power: 0.65, soil: 0.1, grow: 0.36, span: 80, seeds: 0.09, fling: 8, by: 'oiseaux', nectar: 0.9, after: { birds: 1.8 } },
  argousier: { radius: 3.6, power: 0.62, soil: 0.11, grow: 0.36, span: 80, seeds: 0.09, fling: 8, by: 'oiseaux', nectar: 0.8 },
  olivis: { radius: 3.5, power: 0.6, soil: 0.12, grow: 0.36, span: 80, seeds: 0.09, fling: 7, by: 'oiseaux', nectar: 0.8 },
  // Les champignons n'attendent rien de la terre : ils vivent du bois.
  aimanite: { ...SPORE },
  roulemelle: { ...SPORE },
  chantournelle: { ...SPORE },
  tolier: { radius: 6.5, power: 0.9, soil: 0.42, grow: 2.4, span: 400, seeds: 0.16, fling: 9, by: 'oiseaux', nectar: 0.4, tree: true },
  ambrier: { radius: 6, power: 0.85, soil: 0.5, grow: 2.6, span: 400, seeds: 0.14, fling: 9, by: 'insectes', nectar: 1.6, tree: true },
  blancfut: { radius: 5.5, power: 0.8, soil: 0.3, grow: 1.8, span: 400, seeds: 0.2, fling: 13, by: 'vent', nectar: 0, tree: true },
  veilleur: { radius: 6, power: 0.8, soil: 0.4, grow: 2.8, span: 400, seeds: 0.12, fling: 10, by: 'vent', nectar: 0, tree: true },
};

/**
 * Les espèces viennent une par une, dans cet ordre, chacune dans sa bande autour du géant :
 * distance la plus proche et la plus lointaine, en mètres. Près de lui, seulement l'herbe et les diodelles.
 */
export const BANDS: readonly [Kind, number, number][] = [
  ['candeline', 13, 19], ['quenouille', 15, 24], ['braisette', 17, 23], ['songe', 20, 32],
];
/** Les buissons viennent à part, chacun à la suite d'une fleur : ils n'en font attendre aucune. */
const BUSH_BANDS: readonly [Kind, number, number, Kind][] = [['framboulon', 14, 25, 'quenouille']];
/** Au-delà, on a quitté la clairière. */
const FAR = 42;
/** Espèces d'un seul biome, et le géant qui veille dessus. */
const homeOf = new Map<Kind, string>(GIANTS.flatMap((g) => [[g.tree, g.id], ...(g.flower ? [[g.flower, g.id]] : []), ...(g.more ?? []).map((kind) => [kind, g.id])] as [Kind, string][]));
for (const kind of MUSHROOMS) homeOf.set(kind, 'est');
for (const kind of SECRET) homeOf.set(kind, 'nord');
/** Pied du géant : le centre des bandes. */
const CENTRE = { x: -5, z: -7 };
const bandOf = new Map(([...BANDS, ...BUSH_BANDS] as const).map(([kind, near, far]) => [kind, { near, far }]));

/** Les voyageuses : elles prennent partout, pour tenir la terre, nourrir la lanterne et border l'eau. Les autres restent dans leur biome (choix de Barbatronic). */
export const TRAVELLERS: ReadonlySet<Kind> = new Set<Kind>(['herbe', 'lueur', 'quenouille']);
/** La lisière entre la maison et un biome lointain, en force de ce biome : une bande de huit mètres où les deux se mêlent. */
const EDGE = [0.1, 0.6] as const;
/** Une plante est-elle à sa place ici ? 1 chez elle, 0 dans un biome qui n'est pas le sien ; entre les deux, à la lisière (demande de Barbatronic). */
export function suits(kind: Kind, x: number, z: number): number {
  const home = homeOf.get(kind) ?? 'maison', { id, share } = biomeAt(x, z);
  // Rien ne pousse dans la neige, sauf l'édelvis.
  if (id === 'nord' && share > 0.02) return home === 'nord' ? 1 : 0;
  // Une voyageuse prend partout, mais loin de la maison elle laisse la place aux plantes du pays.
  if (TRAVELLERS.has(kind)) return kind === 'herbe' || share < EDGE[0] ? 1 : 0.4;
  if (share >= EDGE[0] && share < EDGE[1]) return home === 'maison' || home === id ? 0.3 : 0;
  return home === (share < EDGE[0] ? 'maison' : id) ? 1 : 0;
}

/** Cette espèce peut-elle pousser d'elle-même à cet endroit ? Le joueur, lui, sème où il veut. */
export function inBand(kind: Kind, x: number, z: number): boolean {
  if (!suits(kind, x, z)) return false;
  if (homeOf.has(kind)) return true;
  // Loin de la maison, les espèces déjà connues s'installent où elles veulent.
  const band = bandOf.get(kind), d = Math.hypot(x - CENTRE.x, z - CENTRE.z);
  return !band || d > FAR || (d >= band.near && d <= band.far + 3);
}

/** Ce qui manque encore : la suite des bandes autour de la maison, puis ce qui ne pousse que chez chaque géant réveillé, l'un après l'autre. */
function missing(eco: Eco): Kind[] {
  const met = eco.met ?? [], home = BANDS.find(([kind]) => !met.includes(kind))?.[0];
  const away = GIANTS.filter((g) => eco.woken?.includes(g.id)).flatMap((g) => [g.flower, g.tree, ...(g.more ?? [])].find((k) => k && !met.includes(k)) ?? []);
  const bush = BUSH_BANDS.find(([kind, , , after]) => !met.includes(kind) && met.includes(after))?.[0];
  return [home, bush, ...away].filter((k) => k !== undefined);
}

/** Les espèces qui peuvent arriver maintenant ; vide s'il faut encore patienter. */
export function nextKinds(eco: Eco, rules: Rules): Kind[] {
  const waited = (eco.age ?? 0) - (eco.news ?? 0);
  return missing(eco).filter((kind) => {
    const turn = BANDS.findIndex(([k]) => k === kind), pause = rules.pause * (eco.wish?.kind === kind || turn < 0 ? 0.6 : 1);
    if (waited < pause) return false;
    // La précédente doit d'abord s'installer ; si elle n'y arrive pas, on ne l'attend pas toujours.
    const last = turn > 0 ? BANDS[turn - 1][0] : null;
    return !last || waited >= pause * 2.4 || eco.plants.filter((p) => p.kind === last && ripe(p)).length >= 2;
  });
}

/** La prairie est-elle assez vivante pour que cette espèce s'y risque ? */
export const welcomes = (eco: Eco, kind: Kind, rules: Rules) => {
  const { insects = 0, birds = 0 } = HABITS[kind].after ?? {};
  return eco.insects >= insects * rules.picky && eco.birds >= birds * rules.picky;
};

export const isTreeKind = (kind: Kind): kind is Tree => !!HABITS[kind].tree;
export const ripe = (p: Plant) => p.g >= 1 && !p.dead;

/**
 * Manque de bonne terre, de 0 (tout va bien) à 1 (elle dépérit).
 * Dès que ça dépasse 0, elle ne repoussera plus en mourant ; à 1, elle rapetisse.
 */
export function thirstOf(eco: Eco, p: Plant): number {
  if (p.dead || hardy(p)) return 0;
  const need = HABITS[p.kind].soil;
  if (!need) return 0;
  const t = (need * 1.02 - lifeAt(eco, p.x, p.z)) / (need * 0.47);
  return Math.min(1, Math.max(0, t));
}

/** Le monde répond : peut-on pousser là ? L'eau est-elle proche ? */
export interface Site { free: (x: number, z: number, tree: boolean) => boolean; shore: (x: number, z: number) => boolean; /** Tôles dressées, qui coupent le vent. */ walls?: readonly Wall[]; /** Sens où le vent souffle en ce moment. */ way?: Way }
export interface Wall { x: number; z: number; size: number }

/** Est-on à l'abri d'une tôle ? Juste derrière elle, jusqu'à quelques mètres sous le vent (idée de Barbatronic). */
export const inLee = (walls: readonly Wall[], way: Way, x: number, z: number) => walls.some((w) => {
  const dx = x - w.x, dz = z - w.z, along = dx * way.x + dz * way.z, across = Math.abs(dx * way.z - dz * way.x);
  return along > -0.8 && along < 5 * w.size && across < 1.3 * w.size + 0.3;
});
/** Les cases abritées, pour chacun des SECTORS caps du vent : les tôles ne bougent pas, on ne les cherche qu'une fois. */
const SECTORS = 24, lees = new WeakMap<readonly Wall[], number[][]>();
function leeCells(walls: readonly Wall[], way: Way): number[] {
  const all = lees.get(walls) ?? [], sector = (Math.round((Math.atan2(way.x, way.z) / (Math.PI * 2)) * SECTORS) + SECTORS) % SECTORS, cap = wayOf((sector / SECTORS) * Math.PI * 2);
  lees.set(walls, all);
  return (all[sector] ??= Array.from({ length: SIZE * SIZE }, (_, k) => k).filter((k) => inLee(walls, cap, ((k % SIZE) + 0.5) * CELL - HALF, (Math.floor(k / SIZE) + 0.5) * CELL - HALF)));
}
export const OPEN_SITE: Site = { free: (x, z) => Math.hypot(x, z) < 90, shore: (x, z) => Math.abs(Math.hypot(x - 13, z + 4) - 7.5) < 2 };

export const cellOf = (x: number, z: number) => {
  const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL);
  return i < 0 || j < 0 || i >= SIZE || j >= SIZE ? -1 : j * SIZE + i;
};
export const lifeAt = (eco: Eco, x: number, z: number) => eco.life[cellOf(x, z)] ?? 0;

/** Le refuge, autour du géant et du premier champ : sa terre garde toujours un peu de vie. */
export const HAVEN = { x: -2.6, z: 1.6, r: 7.5, life: 0.32 };
/** Rayon du refuge autour d'un géant lointain réveillé. */
export const AWAY_HAVEN = 7.5;
/** Jours pour que les fruits d'un arbre mûrissent. */
const FRUIT_DAYS = 3;
/** Jours pour que les baies d'un buisson reviennent. */
const BERRY_DAYS = 2;
/** Jusqu'où une haie abrite, en mètres, et combien de buissons il lui faut. */
const HEDGE_REACH = 5, HEDGE = 3;

/** Abri donné par les buissons voisins, de 0 (plein vent) à 1 (derrière une vraie haie). */
export const hedgeAt = (eco: Eco, x: number, z: number) =>
  Math.min(1, eco.plants.filter((p) => isBush(p.kind) && p.g > 0.6 && Math.hypot(p.x - x, p.z - z) < HEDGE_REACH).length / HEDGE);
/** Le campement, à côté du géant. */
const CAMP = { x: -9.7, z: -1.3, r: 4 };
const floors = new Map<string, number[]>();
/** Vie minimale du sol : autour du géant et du camp, puis autour de chaque géant réveillé. */
function floorOf(eco: Eco): number[] {
  const key = (eco.woken ?? []).join();
  let floor = floors.get(key);
  if (!floor) {
    const spots = [HAVEN, CAMP, ...GIANTS.filter((g) => eco.woken?.includes(g.id)).map((g) => ({ x: g.x, z: g.z, r: AWAY_HAVEN }))];
    floors.set(key, (floor = Array.from({ length: SIZE * SIZE }, (_, k) => {
      const x = ((k % SIZE) + 0.5) * CELL - HALF, z = (Math.floor(k / SIZE) + 0.5) * CELL - HALF;
      return Math.max(...spots.map((c) => HAVEN.life * Math.min(1, Math.max(0, (c.r + 1 - Math.hypot(x - c.x, z - c.z)) / 2))));
    })));
  }
  return floor;
}

// --- Équilibre ----------------------------------------------------------------

export interface Balance { total: number; variety: number; pollination: number; birds: number; excess: number }

/** À quel point tout se tient, de 0 à 1. C'est lui qui fait rayonner la prairie. */
export function balanceOf(eco: Eco, rules: Rules): Balance {
  const counts = new Map<Kind, number>();
  let nectar = 0, herbs = 0;
  for (const p of eco.plants) {
    // Les champignons vont et viennent : ils ne disent rien de l'équilibre.
    if (!ripe(p) || isMushroom(p.kind)) continue;
    counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1);
    nectar += HABITS[p.kind].nectar;
    if (p.kind !== 'herbe' && !isTreeKind(p.kind)) herbs++;
  }
  // Un pied isolé compte peu ; à trois, l'espèce est installée.
  let variety = 0, most = 0;
  for (const [kind, n] of counts) {
    if (kind === 'herbe') continue;
    variety += Math.min(1, n / (isTreeKind(kind) ? 1 : 3));
    if (!isTreeKind(kind)) most = Math.max(most, n);
  }
  variety = Math.min(1, variety / 8);
  const pollination = Math.min(1, nectar / 6) * Math.min(1, eco.insects / Math.max(0.5, nectar * rules.insectsPerFlower * 0.8));
  const birds = Math.min(1, eco.birds / 3);
  // Une seule espèce qui prend toute la place appauvrit le reste.
  const excess = herbs > 9 ? Math.max(0, most / herbs - 0.45) / 0.55 : 0;
  return { total: Math.max(0, (variety * 0.5 + pollination * 0.25 + birds * 0.25) * (1 - excess * 0.6)), variety, pollination, birds, excess };
}

/** Élan de la prairie : nul sous le point de bascule, plein quand tout se tient. */
export const driveOf = (balance: number, rules: Rules) => Math.min(1, Math.max(0, (balance - rules.tip) / Math.max(0.05, 0.85 - rules.tip)));

// --- Le temps passe -------------------------------------------------------------

export interface Sprout { kind: Kind; x: number; z: number; by: Habit['by'] | 'terre' }
export interface Around { /** Gîtes à insectes et mangeoires garnies posés par le joueur. */ gites: number; feeders: number; /** Fleurs mûres du champ. */ beds: number; /** Mares en eau. */ ponds?: number; /** Biomes où il pleut ; absent : partout. */ rained?: readonly string[]; /** Pluie, ou terre encore mouillée, de 0 à 1. */ wet?: number; /** Buttes cultivées : elles nourrissent aussi la terre. */ field?: { x: number; z: number; g: number }[] }
const ALONE: Around = { gites: 0, feeders: 0, beds: 0 };
const MAX_PLANTS = 1500, MAX_TREES = 330, MAX_MUSHROOMS = 46;

/** Le caractère de chaque biome : le sud pousse vite, l'ouest sème loin, la forêt de l'est garde son humidité. */
export const NATURE: Record<string, { grow: number; fling: number; dry: number; apart: number }> = {
  maison: { grow: 1, fling: 1, dry: 1, apart: 4.6 },
  sud: { grow: 1.35, fling: 1, dry: 1, apart: 4.6 },
  ouest: { grow: 1, fling: 1.7, dry: 1.15, apart: 5.2 },
  est: { grow: 1, fling: 0.7, dry: 0.55, apart: 3.1 },
  nord: { grow: 0.4, fling: 1, dry: 1, apart: 3.1 },
};
/** Vitesse à laquelle chaque case sèche. Les biomes ne bougent pas : calculé une fois. */
let drying: Float32Array | null = null;
const dryingOf = () => (drying ??= Float32Array.from({ length: SIZE * SIZE }, (_, k) => NATURE[homeland(((k % SIZE) + 0.5) * CELL - HALF, (Math.floor(k / SIZE) + 0.5) * CELL - HALF)].dry));

const cover = new Float64Array(SIZE * SIZE), crowdHere = new Uint16Array(SIZE * SIZE), shaded = new Uint8Array(SIZE * SIZE), hedged = new Uint8Array(SIZE * SIZE);

/** Le biome de chaque plante : elle ne bouge pas, on ne le cherche qu'une fois. */
const homes = new WeakMap<Plant, string>();
/** Un édelvis du Nord. */
export const hardy = (p: { kind: Kind; x: number; z: number }) => p.kind === 'edelvis' && northness(p.x, p.z) < 1;
const EDELVIS_DAYS = 1.5;
/** Au Nord ouvert, un édelvis revient peu à peu à chacune de ses places. Au premier passage, ils sont tous là. */
export function snowbloom(eco: Eco, days: number, rng: () => number) {
  const first = !eco.met?.includes('edelvis');
  for (const { x, z } of EDELVIS) {
    if (eco.plants.some((p) => p.kind === 'edelvis' && Math.hypot(p.x - x, p.z - z) < 1) || !(first || rng() < days * 0.5)) continue;
    eco.plants.push({ id: eco.next++, kind: 'edelvis', x, z, g: first ? 1 : 0.04, age: 0 });
  }
  if (first) (eco.met ??= []).push('edelvis');
}

function homeOfPlant(p: Plant): string {
  let home = homes.get(p);
  if (home === undefined) homes.set(p, (home = homeland(p.x, p.z)));
  return home;
}

/** Avance de `days` jours. Renvoie ce qui vient de germer. */
export function stepEco(eco: Eco, days: number, rules: Rules, rng: () => number, site: Site = OPEN_SITE, around: Around = ALONE): Sprout[] {
  const dt = days * rules.speed;
  const sprouts: Sprout[] = [];
  const { life, plants } = eco;
  eco.age = (eco.age ?? 0) + dt;
  const floor = floorOf(eco);
  const met = (eco.met ??= [...new Set(plants.filter((p) => !p.dead).map((p) => p.kind))]);

  // Ce que chaque plante apporte aux cases voisines.
  cover.fill(0);
  crowdHere.fill(0);
  shaded.fill(0);
  hedged.fill(0);
  if (site.walls && site.way) for (const k of leeCells(site.walls, site.way)) hedged[k] = HEDGE;
  // Un champ en fleur, serré, attire deux fois mieux qu'un pied isolé.
  let nectar = around.beds * 2, roost = 0, trees = 0;
  const nourish = (x: number, z: number, radius: number, force: number, tree: boolean) => {
    const cell = cellOf(x, z);
    if (cell < 0) return;
    const r = Math.ceil(radius / CELL), ci = cell % SIZE, cj = Math.floor(cell / SIZE);
    for (let j = Math.max(0, cj - r); j <= Math.min(SIZE - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(SIZE - 1, ci + r); i++) {
      const dx = (i + 0.5) * CELL - HALF - x, dz = (j + 0.5) * CELL - HALF - z, dd = dx * dx + dz * dz;
      if (dd >= radius * radius) continue;
      cover[j * SIZE + i] += force * (1 - (Math.sqrt(dd) / radius) * 0.7);
      if (tree) shaded[j * SIZE + i] = 1;
    }
  };
  const shield = (x: number, z: number) => {
    const cell = cellOf(x, z), r = Math.ceil(HEDGE_REACH / CELL), ci = cell % SIZE, cj = Math.floor(cell / SIZE);
    if (cell < 0) return;
    for (let j = Math.max(0, cj - r); j <= Math.min(SIZE - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(SIZE - 1, ci + r); i++)
      if (((i + 0.5) * CELL - HALF - x) ** 2 + ((j + 0.5) * CELL - HALF - z) ** 2 < HEDGE_REACH ** 2) hedged[j * SIZE + i]++;
  };
  for (const b of around.field ?? []) nourish(b.x, b.z, 2.8, 0.34 * b.g, false);
  for (const p of plants) {
    const h = HABITS[p.kind], cell = cellOf(p.x, p.z);
    if (h.tree) trees++;
    else if (cell >= 0) crowdHere[cell]++;
    if (p.dead) continue;
    const force = h.power * p.g * (h.tree ? 0.3 + 0.7 * (p.wood ?? 1) : 1);
    nourish(p.x, p.z, h.radius, force, !!h.tree && p.g > 0.5);
    if (isBush(p.kind) && p.g > 0.6) shield(p.x, p.z);
    if (p.g >= 1) {
      nectar += h.nectar;
      if (isBush(p.kind)) roost += 0.3;
      if (h.tree) roost += 0.4 + 0.6 * (p.wood ?? 1);
    }
  }

  // Le sol suit ses plantes, et déborde un peu sur ses voisins si l'ensemble est équilibré.
  const drive = driveOf(balanceOf(eco, rules).total, rules);
  const spill = rules.radiate * (0.3 + 0.7 * drive);
  const before = life.slice(), slow = dryingOf(), wet = around.wet ?? 0;
  for (let k = 0; k < life.length; k++) {
    const i = k % SIZE;
    const near = Math.max(i ? before[k - 1] : 0, i < SIZE - 1 ? before[k + 1] : 0, before[k - SIZE] ?? 0, before[k + SIZE] ?? 0);
    const goal = Math.max(1 - Math.exp(-1.7 * cover[k]), near * spill, floor[k]);
    const rate = goal > before[k] ? rules.soilUp : rules.soilDown * slow[k] * (1 - 0.75 * Math.min(1, hedged[k] / HEDGE));
    life[k] = before[k] + (goal - before[k]) * Math.min(1, rate * dt);
    if (life[k] < 0.004) life[k] = 0;
  }

  // Insectes et oiseaux vont vers ce que la prairie peut nourrir.
  const insectRoom = nectar > 0 ? nectar * rules.insectsPerFlower + around.gites * 2.5 : 0;
  // Chacun mange l'autre : plus il y a d'insectes, plus il vient de bêtes pour les manger, et l'équilibre se trouve.
  const ponds = around.ponds ?? 1, hungry = 1 + 0.2 * eco.birds + 0.05 * (eco.frogs ?? 0) + 0.03 * (eco.fish ?? 0);
  const insectGoal = insectRoom / hungry;
  eco.insects += (insectGoal - eco.insects) * Math.min(1, (insectGoal > eco.insects ? rules.insectsCome : rules.insectsLeave) * dt);
  const birdRoom = Math.min(roost * rules.birdsPerTree, eco.insects * 0.5) + around.feeders * 1.5;
  eco.birds += (birdRoom - eco.birds) * Math.min(1, (birdRoom > eco.birds ? rules.birdsCome : rules.birdsLeave) * dt);
  const follow = (now: number, room: number) => now + (room - now) * Math.min(1, (room > now ? 0.8 : 1.2) * dt);
  eco.frogs = follow(eco.frogs ?? 0, Math.min(ponds * 4, Math.max(0, eco.insects - 1.5) * 0.45));
  eco.fish = follow(eco.fish ?? 0, Math.min(ponds * 4, Math.max(0, eco.insects - 2.5) * 0.4));
  const pollen = Math.min(1, 0.05 + eco.insects / Math.max(1, nectar * rules.insectsPerFlower * 0.8));
  const carried = Math.min(1, eco.birds / 2.5);

  const sprout = (kind: Kind, x: number, z: number, by: Sprout['by']) => {
    if (!inBand(kind, x, z) || !canGrow(eco, kind, x, z, rules, site) || (HABITS[kind].tree ? trees >= MAX_TREES : plants.length >= MAX_PLANTS)) return false;
    // À la lisière, seules quelques graines prennent : un mélange léger.
    const place = suits(kind, x, z);
    if (place < 1 && rng() > place) return false;
    plants.push({ id: eco.next++, kind, x, z, g: 0.04, age: 0, ...(HABITS[kind].tree ? { wood: 1 } : {}) });
    const cell = cellOf(x, z);
    if (HABITS[kind].tree) trees++;
    else crowdHere[cell]++;
    sprouts.push({ kind, x, z, by });
    return true;
  };

  // Sous terre, les fils des champignons nourrissent les arbres voisins.
  const caps = plants.filter((p) => isMushroom(p.kind));
  const fed = (p: Plant) => caps.some((c) => c.g >= 1 && Math.hypot(c.x - p.x, c.z - p.z) < THREAD);

  // Là où la pluie est revenue chez un géant, tout se ressème mieux.
  const { rained } = around, fresh = (home: string) => (rained && home !== 'maison' && rained.includes(home) ? 1.3 : 1);

  // Chaque plante grandit, se ressème, vieillit.
  for (let n = plants.length - 1; n >= 0; n--) {
    const p = plants[n], h = HABITS[p.kind];
    if (p.dead) continue;
    const soil = life[cellOf(p.x, p.z)] ?? 0, nature = NATURE[homeOfPlant(p)], boost = nature.grow * (h.tree && caps.length && fed(p) ? 1.7 : 1);
    p.age += dt;
    // L'édelvis se passe de terre : la neige lui suffit.
    if (hardy(p)) {
      p.g = Math.min(1, p.g + dt / EDELVIS_DAYS);
      continue;
    }
    if (h.tree) {
      const wood = (p.wood ?? 1) + (dt / rules.branchDays) * Math.min(1, soil * 1.4) * boost * (p.wood! < 0.12 ? -0.6 : 1);
      p.wood = Math.min(1, Math.max(0, wood));
      // Trop dépouillé, il ne repart plus : il sèche debout.
      if (p.wood <= 0) {
        p.dead = true;
        continue;
      }
    }
    if (soil < h.soil * 0.55) p.g -= dt * (h.tree ? 0.25 : 1.6);
    else if (p.g < 1) p.g = Math.min(1, p.g + (dt / (h.grow * (p.cut ? 5 : 1))) * boost * rules.growth * (0.35 + 0.65 * Math.min(1, soil * 1.3)));
    if (p.g <= 0 || p.age > h.span * (0.7 + ((p.id * 7919) % 100) / 166)) {
      if (h.tree && p.g > 0) p.dead = true;
      // Morte de vieillesse sur une bonne terre : sa graine repart presque toujours au même endroit.
      else if (p.kind !== 'herbe' && p.g > 0 && soil >= h.soil && (!isMushroom(p.kind) || wet > 0.3) && rng() < rules.reborn) {
        p.g = 0.04;
        p.age = 0;
        delete p.fruit;
      } else plants.splice(n, 1);
      continue;
    }
    // Les baies se forment avant même qu'il ait fini de grandir.
    if (isBush(p.kind) && p.g > 0.6) p.fruit = Math.min(1, (p.fruit ?? 0) + (dt / BERRY_DAYS) * (0.5 + 0.5 * pollen));
    if (p.g < 1) continue;
    if (p.cut) delete p.cut;
    // Un arbre en bonne santé porte des fruits ; ceux du laitonnier attendent les insectes.
    if (h.tree && (p.wood ?? 1) > 0.35) p.fruit = Math.min(1, (p.fruit ?? 0) + (dt / FRUIT_DAYS) * (h.by === 'insectes' ? 0.3 + 0.7 * pollen : 1));
    const help = h.by === 'vent' ? 1 : h.by === 'insectes' ? pollen : 0.1 + 0.9 * carried;
    if (rng() < h.seeds * rules.seeds * help * fresh(homeOfPlant(p)) * (0.3 + 0.7 * drive) * dt) {
      const a = rng() * Math.PI * 2, d = 0.7 + rng() * h.fling * nature.fling * rules.reach;
      sprout(p.kind, p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, h.by);
    }
  }

  // Après la pluie, les champignons sortent au pied des troncs de la forêt, vivants ou morts.
  if (caps.length < MAX_MUSHROOMS && (!rained || rained.includes('est'))) for (const p of plants.filter((t) => HABITS[t.kind].tree && t.g > 0.4 && homeOfPlant(t) === 'est')) {
    if (rng() >= (0.02 + 0.98 * wet) * 5 * dt) continue;
    const kind = MUSHROOMS[Math.floor(rng() * MUSHROOMS.length)], a = rng() * Math.PI * 2, d = 0.75 + rng() * 1.1;
    const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
    if (homeland(x, z) === 'est' && sprout(kind, x, z, 'terre') && !met.includes(kind)) met.push(kind);
  }

  // Les graines endormies se réveillent quand la terre redevient bonne.
  for (let n = eco.bank.length - 1; n >= 0; n--) {
    const { kind, x, z } = eco.bank[n];
    if (lifeAt(eco, x, z) > HABITS[kind].soil + 0.08 && met.includes(kind) && welcomes(eco, kind, rules) && rng() < 6 * dt && sprout(kind, x, z, 'terre')) eco.bank.splice(n, 1);
  }
  // Et de temps en temps, le vent en apporte une.
  // Quand presque tout a disparu, l'herbe et les lueurs reviennent plus vite au refuge.
  const bare = plants.filter((p) => !p.dead).length < 4;
  if (rng() < rules.wind * dt * (bare ? 4 : 1)) {
    const alive: number[] = [];
    life.forEach((l, k) => l > 0.12 && alive.push(k));
    if (alive.length) {
      const k = alive[Math.floor(rng() * alive.length)];
      const able = bare ? (['herbe', 'lueur'] as const) : KINDS.filter((kind) => !isMushroom(kind) && met.includes(kind) && welcomes(eco, kind, rules));
      const kind = able[Math.floor(rng() * able.length)];
      sprout(kind, ((k % SIZE) + rng()) * CELL - HALF, (Math.floor(k / SIZE) + rng()) * CELL - HALF, 'vent');
    } else if (rng() < 0.5) {
      // Plus rien ne vit : une graine peut toujours prendre au pied du géant.
      const x = -2 + rng() * 4, z = -1 + rng() * 4;
      plants.push({ id: eco.next++, kind: rng() < 0.4 ? 'lueur' : 'herbe', x, z, g: 0.3, age: 0 });
      life[cellOf(x, z)] = Math.max(life[cellOf(x, z)], 0.35);
    }
  }

  // Une seule espèce nouvelle à la fois, et seulement sur de la terre regagnée, dans sa bande.
  for (const kind of nextKinds(eco, rules)) if (welcomes(eco, kind, rules) && rng() < rules.arrive * dt * (eco.wish ? 2 : 1)) {
    const wish = eco.wish?.kind === kind ? eco.wish : null;
    const spots: number[] = [];
    life.forEach((l, k) => l > Math.max(HABITS[kind].soil, floor[k] + 0.08) && spots.push(k));
    // Quelques essais : au bord de l'eau ou à l'ombre, il faut trouver le bon endroit.
    for (let n = 0; n < 60 && spots.length; n++) {
      const k = spots[Math.floor(rng() * spots.length)], near = wish && n < 25;
      const x = near ? wish.x + (rng() - 0.5) * 5 : ((k % SIZE) + rng()) * CELL - HALF;
      const z = near ? wish.z + (rng() - 0.5) * 5 : (Math.floor(k / SIZE) + rng()) * CELL - HALF;
      if (!sprout(kind, x, z, HABITS[kind].by)) continue;
      delete eco.wish;
      met.push(kind);
      if (!isBush(kind)) eco.news = eco.age;
      break;
    }
  }
  return sprouts;
}

/** L'espèce suivante, même s'il est trop tôt pour elle : d'abord celle du biome où l'on est. Null quand toutes sont venues. */
export function expected(eco: Eco, at?: { x: number; z: number }): Kind | null {
  const list = missing(eco), here = at && giantAt(at.x, at.z).id;
  return list.find((kind) => here && homeOf.get(kind) === here) ?? list[0] ?? null;
}

/** Cases de sa bande : celles où elle pourrait déjà prendre, et celles que le vert n'a pas encore atteintes. */
export function bandCells(eco: Eco, kind: Kind, rules: Rules, site: Site = OPEN_SITE) {
  const floor = floorOf(eco), ready: { x: number; z: number }[] = [], dry: { x: number; z: number }[] = [];
  eco.life.forEach((l, k) => {
    const x = ((k % SIZE) + 0.5) * CELL - HALF, z = (Math.floor(k / SIZE) + 0.5) * CELL - HALF;
    if (!inBand(kind, x, z) || Math.hypot(x, z) > 90) return;
    if (l <= Math.max(HABITS[kind].soil, floor[k] + 0.08)) dry.push({ x, z });
    else if (canGrow(eco, kind, x, z, rules, site)) ready.push({ x, z });
  });
  return { ready, dry };
}

/** Distance à laquelle un champignon tient à un arbre, puis à laquelle ses fils le nourrissent. */
export const THREAD = 4.5;
const onWood = (eco: Eco, x: number, z: number) => eco.plants.some((p) => HABITS[p.kind].tree && p.g > 0.3 && Math.hypot(p.x - x, p.z - z) < 2.4);

/** Une graine prendrait-elle ici ? */
export function canGrow(eco: Eco, kind: Kind, x: number, z: number, rules: Rules, site: Site = OPEN_SITE): boolean {
  const h = HABITS[kind], cell = cellOf(x, z);
  if (cell < 0 || eco.life[cell] < h.soil || !site.free(x, z, !!h.tree)) return false;
  if (h.needs === 'eau' && !site.shore(x, z)) return false;
  if (h.needs === 'bois' && !onWood(eco, x, z)) return false;
  let here = 0, shade = false;
  for (const p of eco.plants) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (h.tree) {
      if (HABITS[p.kind].tree && d < NATURE[homeland(x, z)].apart) return false;
    } else if (d < 0.55) return false;
    if (!HABITS[p.kind].tree && cellOf(p.x, p.z) === cell) here++;
    if (HABITS[p.kind].tree && !p.dead && p.g > 0.5 && d < 5) shade = true;
  }
  if (h.needs === 'ombre' && !shade) return false;
  return h.tree || here < Math.max(1, Math.round(rules.crowd * 1.4 * eco.life[cell]));
}

// --- Gestes du joueur -------------------------------------------------------------

/** Pourquoi une graine ne prendrait pas ici ; `ok` si tout va bien. */
export type Soil = 'ok' | 'souche' | 'sec' | 'plante' | 'butte' | 'obstacle' | 'eau' | 'limite' | 'exil';

/** Écart à garder avec une plante déjà là, pour semer. */
export const roomAround = (kind: Kind) => (HABITS[kind].tree ? 0.9 : 0.5);

export function checkSow(eco: Eco, kind: Kind, x: number, z: number, site: Site = OPEN_SITE): Soil {
  const h = HABITS[kind];
  // Un champignon ne demande qu'un tronc, et ne colonise rien : il meurt en deux jours.
  if (!isMushroom(kind) && !suits(kind, x, z)) return 'exil';
  if (h.needs === 'eau' && !site.shore(x, z)) return 'eau';
  if (h.needs === 'bois' && !onWood(eco, x, z)) return 'souche';
  if (lifeAt(eco, x, z) < h.soil * 0.7) return 'sec';
  if (eco.plants.some((p) => Math.hypot(p.x - x, p.z - z) < roomAround(p.kind))) return 'plante';
  return site.free(x, z, !!h.tree) ? 'ok' : 'obstacle';
}

/** Sème à la main. Moins exigeant que la nature : c'est toi qui choisis l'endroit. */
export function sowAt(eco: Eco, kind: Kind, x: number, z: number, site: Site = OPEN_SITE): Soil {
  const answer = checkSow(eco, kind, x, z, site);
  if (answer === 'ok') {
    eco.plants.push({ id: eco.next++, kind, x, z, g: 0.04, age: 0, ...(HABITS[kind].tree ? { wood: 1 } : {}) });
    if (eco.met && !eco.met.includes(kind)) eco.met.push(kind);
  }
  return answer;
}

/** Retire une plante. Le sol, privé d'elle, commencera à pâlir. */
/** Rend à la terre ce qu'elle avait donné, dans un petit rond. */
export function enrich(eco: Eco, x: number, z: number, much: number) {
  for (const [dx, dz] of [[0, 0], [CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]]) {
    const k = cellOf(x + dx, z + dz);
    if (k >= 0) eco.life[k] = Math.min(1, eco.life[k] + much * (dx || dz ? 0.6 : 1));
  }
}

export function uproot(eco: Eco, id: number): Plant | null {
  const i = eco.plants.findIndex((p) => p.id === id);
  return i < 0 ? null : eco.plants.splice(i, 1)[0];
}

/** Branches qu'on peut encore casser. */
export const branchesLeft = (p: Plant, rules: Rules) => (p.g < 0.6 ? 0 : Math.floor((p.wood ?? 0) * rules.branches + 0.02));

/** Arbre mort à qui on a tout pris : plus rien ne le tient debout. */
export const falls = (p: Plant, rules: Rules) => !!p.dead && branchesLeft(p, rules) < 1;

export function breakBranch(p: Plant, rules: Rules): boolean {
  if (branchesLeft(p, rules) < 1) return false;
  p.wood = Math.max(p.dead ? 0 : 0.01, (p.wood ?? 0) - 1 / rules.branches);
  return true;
}

export const countKind = (eco: Eco, kind: Kind) => eco.plants.reduce((n, p) => n + (p.kind === kind && !p.dead ? 1 : 0), 0);
/** Tous les pieds vivants, comptés en une seule passe. */
export function census(eco: Eco): Map<Kind, number> {
  const counts = new Map<Kind, number>();
  for (const p of eco.plants) if (!p.dead) counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1);
  return counts;
}
/** Surface vivante, en mètres carrés. */
export const livingArea = (eco: Eco) => eco.life.reduce((n, l) => n + (l > 0.2 ? 1 : 0), 0) * CELL * CELL;

// --- Le début --------------------------------------------------------------------

/** Le vieil arbre, près du piquet de la voile : il encadre le camp sans le cacher. */
export const OLD_TREE = { x: -13.1, z: 0.9 };

/** Un vieil arbre, quelques touffes et la toute dernière fleur, au pied du géant : espèce, x, z, taille. */
const SURVIVORS: readonly [Kind, number, number, number][] = [
  ['tolier', OLD_TREE.x, OLD_TREE.z, 1],
  ['lueur', -1.6, 1.6, 1],
  ['herbe', -2.7, 0.7, 1], ['herbe', -0.6, 0.5, 0.9], ['herbe', -4.2, 0.4, 0.95],
];

/** Graines endormies : de plus en plus loin, de plus en plus rares. */
const ASLEEP: readonly [Kind, number, number][] = [
  ['herbe', -4.6, 2.2], ['herbe', -7.4, 0.2], ['herbe', 1.8, 3.2], ['lueur', 1.4, 5.9],
];

export function newEco(rng: () => number): Eco {
  const eco: Eco = { life: new Array<number>(SIZE * SIZE).fill(0), plants: [], bank: ASLEEP.map(([kind, x, z]) => ({ kind, x, z })), insects: 0, birds: 0, next: 1 };
  for (const [kind, x, z, g] of SURVIVORS) eco.plants.push({ id: eco.next++, kind, x, z, g, age: 0, ...(HABITS[kind].tree ? { wood: 1 } : {}) });
  // Arbres morts dans la plaine : un peu de bois, et plus rien d'autre.
  deadwood(eco, rng, 12, 42, 24);
  deadwood(eco, rng, 46, 88, 54);
  oldForest(eco, createForestDice());
  for (let n = 0; n < 90; n++) {
    const a = rng() * Math.PI * 2, r = 9 + Math.sqrt(rng()) * 34;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, fit = KINDS.filter((k) => !isMushroom(k) && inBand(k, x, z)), kind = fit[Math.floor(rng() * fit.length)];
    if (!isTreeKind(kind) || rng() < 0.45) eco.bank.push({ kind, x, z });
  }
  meltAway(eco);
  // Le sol part déjà en accord avec ses plantes.
  const rules = defaultRules();
  for (let n = 0; n < 30; n++) settle(eco, rules);
  return eco;
}

/** Sème des arbres morts entre deux distances. L'espèce est celle du biome : de loin, on devine ce qui poussait là. */
export function deadwood(eco: Eco, rng: () => number, from: number, to: number, count: number) {
  for (let n = 0, tries = 0; n < count && tries < count * 20; tries++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(from * from + rng() * (to * to - from * from)), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!OPEN_SITE.free(x, z, true) || Math.hypot(x - 13, z + 4) < 10 || Math.hypot(x + 5.2, z - 9.2) < 6 || GIANTS.some((g) => Math.hypot(x - g.x, z - g.z) < 8.5) || PONDS.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + 3)) continue;
    if (eco.plants.some((p) => Math.hypot(p.x - x, p.z - z) < 6)) continue;
    eco.plants.push({ id: eco.next++, kind: giantAt(x, z).tree, x, z, g: 0.75 + rng() * 0.35, age: 0, wood: 0.4 + rng() * 0.3, dead: true });
    n++;
  }
}

/** La forêt de l'est : des dizaines de grands fûts morts, serrés, qui n'attendent que la pluie. `keep` : endroits à laisser libres. */
export function oldForest(eco: Eco, rng: () => number, keep: readonly { x: number; z: number }[] = []) {
  if (eco.forest) return;
  eco.forest = true;
  const est = GIANTS.find((g) => g.id === 'est')!;
  for (let n = 0, tries = 0; n < 74 && tries < 3000; tries++) {
    const a = rng() * Math.PI * 2, r = 8 + Math.sqrt(rng()) * 33, x = est.x + Math.cos(a) * r, z = est.z + Math.sin(a) * r;
    if (Math.hypot(x, z) > 97 || homeland(x, z) !== 'est' || toRoad(x, z) < 2.4) continue;
    if (PONDS.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + 2.5) || PYLONS.some((q) => Math.hypot(x - q.x, z - q.z) < 2.5) || keep.some((q) => Math.hypot(x - q.x, z - q.z) < 2.2)) continue;
    if (eco.plants.some((p) => Math.hypot(p.x - x, p.z - z) < (isTreeKind(p.kind) ? 3.2 : 0.9))) continue;
    eco.plants.push({ id: eco.next++, kind: est.tree, x, z, g: 0.6 + rng() * 0.5, age: 0, wood: 0.4 + rng() * 0.4, dead: true });
    n++;
  }
}
/** Toujours la même forêt, sans toucher aux dés du reste du monde. */
const createForestDice = () => createRng(404);

/** Anciennes parties : le monde était deux fois plus étroit. On replace la terre au centre et on ajoute la plaine. */
export function widen(eco: Eco, rng: () => number) {
  const old = Math.sqrt(eco.life.length), gap = (SIZE - old) / 2;
  if (eco.life.length === SIZE * SIZE || !Number.isInteger(old)) return;
  const life = new Array<number>(SIZE * SIZE).fill(0);
  eco.life.forEach((l, k) => (life[(Math.floor(k / old) + gap) * SIZE + (k % old) + gap] = l));
  eco.life = life;
  deadwood(eco, rng, 48, 88, 54);
}

/** Le Nord est sous la neige : ce qui poussait là avant n'y est plus. */
export function meltAway(eco: Eco) {
  const buried = (p: { x: number; z: number; kind: Kind }) => !hardy(p) && northness(p.x, p.z) < OUTER + 0.04 || inDam(p.x, p.z, 0.3);
  if (eco.plants.some(buried)) eco.plants = eco.plants.filter((p) => !buried(p));
  if (eco.bank.some(buried)) eco.bank = eco.bank.filter((p) => !buried(p));
}

function settle(eco: Eco, rules: Rules) {
  const still = { ...eco, plants: eco.plants.map((p) => ({ ...p, age: 0 })), bank: [] };
  stepEco(still, 0.12, { ...rules, seeds: 0, wind: 0, speed: 1 }, () => 1);
  eco.life = still.life;
}
