/**
 * Parties d'essai (demande de Barbatronic) : des états tout prêts, pour voir la suite du jeu et ses dialogues
 * sans la rejouer. Aucun affichage ici : on règle quelques curseurs, on reçoit une partie.
 */
import { createRng, hashSeed } from '@shared/rng';
import { GATE, HEATERS, LAST } from '../world/north';
import { byDam } from '../world/dam-place';
import { PLACES } from '../world/beacons';
import { CLEARING, GIANTS, PONDS, PYLONS, homeland } from '../world/clearing';
import { ANIMALS } from './bestiary';
import { CELL, HABITS, KINDS, Kind, SIZE, Site, OPEN_SITE, canGrow, inBand, isTreeKind, stepEco, suits } from './eco';
import { ENERGIES, WORKS } from './energies';
import { ADVICE } from './field-notes';
import { Item, add, stash } from './inventory';
import { PARTS, Progress, REPAIR, careOf, newProgress, readiness, wake } from './progress';
import { MUSHROOMS, SECRET, SPECIES_NAMES, Species } from './species';
import { TREE_NAMES, Tree } from './trees';

/** Le dépôt est public : on n'y écrit que l'empreinte du code. C'est un petit loquet, pas une serrure. */
export const opens = (code: string) => hashSeed(code.toUpperCase().replace(/[^A-Z0-9]/g, '')) === 3960659866;

export const BIOMES = ['maison', 'sud', 'ouest', 'est'] as const;
export type Biome = (typeof BIOMES)[number];
/** `bientot` : tout est fait sauf la dernière réparation. */
export type Step = 'non' | 'bientot' | 'oui';

export const SPOTS = {
  maison: 'Le géant de la maison', sud: 'Le géant du sud', ouest: "Le géant de l'ouest", est: "Le géant de l'est",
  poteau: 'Le prochain poteau à réparer', soleil: 'Les panneaux solaires', vent: 'Les éoliennes', eau: 'Le barrage',
  passage: 'Le passage du Nord', poele: 'Le dernier poêle du Nord', sommet: 'Le dernier géant',
} as const;
export type Spot = keyof typeof SPOTS;

/** Tout ce qui s'apprend, dans l'ordre où on le rencontre : la maison, le sud, l'ouest, l'est, puis le Nord. */
const countryOf = (kind: Species | Tree) => SECRET.includes(kind as Species) ? 9 : MUSHROOMS.includes(kind as never) ? 3
  : Math.max(0, GIANTS.findIndex((g) => g.tree === kind || g.flower === kind || g.more?.includes(kind as never)));
export const FLORA: readonly (Species | Tree)[] = [...SPECIES_NAMES, ...TREE_NAMES].sort((a, b) => countryOf(a) - countryOf(b));

export interface Trial {
  start: boolean;
  /** Part de vert autour de chaque géant, de 0 à 100. */
  green: Record<Biome, number>;
  /** Combien de plantes et d'animaux sont déjà dans le carnet. */
  plants: number;
  animals: number;
  giants: Record<Exclude<Biome, 'maison'>, Step>;
  energies: Step;
  day: number;
  hour: number;
  spot: Spot;
  /** Les dialogues et les grands moments restent à vivre. */
  fresh: boolean;
  /** De quoi tout réparer dans la malle et le grand coffre. */
  stocked: boolean;
}

export const TRIAL: Trial = {
  start: false, green: { maison: 85, sud: 60, ouest: 60, est: 60 }, plants: 20, animals: 12,
  giants: { sud: 'oui', ouest: 'oui', est: 'oui' }, energies: 'non', day: 40, hour: 10, spot: 'maison', fresh: true, stocked: true,
};

const asleep = { sud: 'non', ouest: 'non', est: 'non' } as const, dry = { sud: 0, ouest: 0, est: 0 };
export interface Preset { label: string; text: string; set: Partial<Trial> }
export const PRESETS: readonly Preset[] = [
  { label: 'Tout début', text: "La main du géant et ses premiers mots.", set: { start: true } },
  { label: 'La clairière reprend', text: 'Jour 8, à moitié verte, le carnet commence.', set: { green: { maison: 50, ...dry }, plants: 2, animals: 4, giants: asleep, day: 8 } },
  { label: 'La clairière est sauvée', text: 'Le géant de la maison montre la route.', set: { green: { maison: 95, ...dry }, plants: 7, animals: 8, giants: asleep, day: 20 } },
  { label: 'Un géant va se réveiller', text: "Il manque un poteau. Répare-le et écoute.", set: { green: { maison: 90, ...dry }, plants: 7, animals: 8, giants: { ...asleep, sud: 'bientot' }, day: 22, spot: 'poteau' } },
  { label: 'La pluie revient', text: 'Au sud, le vert vient de passer 40 %.', set: { green: { maison: 90, ...dry, sud: 45 }, plants: 10, animals: 9, giants: { ...asleep, sud: 'oui' }, day: 28, spot: 'sud' } },
  { label: 'Trois géants réveillés', text: 'Les biomes ont repris, chacun a quelque chose à dire.', set: { green: { maison: 95, sud: 75, ouest: 75, est: 75 }, plants: 20, animals: 16 } },
  { label: 'Dernière réparation', text: 'Une éolienne, un panneau et la vanne, puis le Nord.', set: { green: { maison: 95, sud: 80, ouest: 80, est: 80 }, plants: 26, animals: 20, energies: 'bientot', day: 55, spot: 'eau' } },
  { label: "Le Nord s'ouvre", text: 'Tout est alimenté, devant le passage.', set: { green: { maison: 95, sud: 85, ouest: 85, est: 85 }, plants: FLORA.length - 1, animals: ANIMALS.length - 3, energies: 'oui', day: 60, spot: 'passage' } },
  { label: 'Devant le dernier géant', text: 'Tout est vert, le carnet est complet.', set: { green: { maison: 100, sud: 100, ouest: 100, est: 100 }, plants: FLORA.length, animals: ANIMALS.length, energies: 'oui', day: 70, spot: 'sommet' } },
];

const HALF = (SIZE * CELL) / 2;

/** Reverdit un biome autour de son géant, jusqu'à la part demandée : la terre, puis ce qui y pousse d'habitude. */
function flourish(p: Progress, id: Biome, share: number, rng: () => number, site: Site) {
  const { eco } = p, giant = GIANTS.find((g) => g.id === id)!;
  if (share <= 0) return;
  // Un bord un peu irrégulier, et un peu court : le vert gagne deux mètres en s'installant. Tout vert, il déborde.
  const reach = 22 * Math.sqrt(share) - 1.7 + 6.7 * Math.max(0, share - 0.8) / 0.2, cells: { x: number; z: number }[] = [];
  eco.life.forEach((l, k) => {
    const x = ((k % SIZE) + 0.5) * CELL - HALF, z = (Math.floor(k / SIZE) + 0.5) * CELL - HALF;
    if (Math.hypot(x - giant.x, z - giant.z) > reach + (rng() - 0.5) * 2 || homeland(x, z) === 'nord') return;
    eco.life[k] = Math.max(l, 0.8);
    cells.push({ x, z });
  });
  const near = (x: number, z: number) => Math.hypot(x - giant.x, z - giant.z) < reach;
  // Les vieux troncs du coin reprennent, mais pas tous : la forêt garde ses souches.
  for (const w of eco.plants) if (w.dead && near(w.x, w.z) && rng() < 0.8) {
    delete w.dead;
    Object.assign(w, { g: 1, wood: 1, fruit: rng() });
  }
  const plant = (kind: Kind, x: number, z: number) => {
    if (!inBand(kind, x, z) || rng() > suits(kind, x, z) || !canGrow(eco, kind, x, z, p.rules, site)) return false;
    const h = HABITS[kind];
    return !!eco.plants.push({ id: eco.next++, kind, x, z, g: 1, age: rng() * h.span * 0.4, ...(h.tree ? { wood: 1, fruit: rng() } : {}) });
  };
  const local = KINDS.filter((k) => !MUSHROOMS.includes(k as never) && k !== 'herbe');
  const throwOne = (kind: Kind) => {
    const c = cells[Math.floor(rng() * cells.length)];
    return !!c && plant(kind, c.x + (rng() - 0.5) * CELL, c.z + (rng() - 0.5) * CELL);
  };
  // D'abord quelques pieds de chaque espèce du pays, même celles qui cherchent l'eau ou l'ombre.
  const live = local.filter((kind) => cells.some((c) => inBand(kind, c.x, c.z)));
  for (const kind of [...live.filter(isTreeKind), ...live.filter((k) => !isTreeKind(k))])
    for (let n = 0, tries = 0; n < 4 && tries < 200; tries++) if (throwOne(kind)) n++;
  for (const c of cells) {
    if (rng() > 0.62) continue;
    const kind = rng() < 0.4 ? 'herbe' : live[Math.floor(rng() * live.length)];
    if (!isTreeKind(kind) || rng() < 0.4) plant(kind, c.x + (rng() - 0.5) * CELL, c.z + (rng() - 0.5) * CELL);
  }
}

/** Une partie dans l'état demandé. `relic` : où se trouve tel panneau ou telle éolienne, que seul le monde connaît. */
export function makeTrial(t: Trial, site: Site = OPEN_SITE, relic: (id: string) => { x: number; z: number } | undefined = () => undefined): { progress: Progress; player: { x: number; z: number }; hour: number } {
  const p = newProgress(), rng = createRng(77);
  if (t.start) return { progress: p, player: { ...CLEARING.start }, hour: 11 };
  p.intro = 'libre';
  p.day = t.day;
  p.lamp = 1;
  p.learned = 99;
  p.camp = { hatch: true, tent: t.day > 6 };

  // Les géants, et les poteaux qui mènent jusqu'à eux. Celui de la clairière d'abord.
  let next: { x: number; z: number } | null = null;
  const lit = new Set<string>();
  for (const giant of GIANTS) {
    const step = giant.id === 'maison' ? null : t.giants[giant.id as keyof Trial['giants']];
    if (!step || step === 'non') continue;
    const chain: string[] = [];
    for (let id = giant.pylon; id; id = PYLONS.find((q) => q.id === id)!.prev) chain.unshift(id);
    if (step === 'bientot') {
      const last = chain.pop();
      next ??= PYLONS.find((q) => q.id === last) ?? null;
    } else wake(p, giant);
    chain.forEach((id) => lit.add(id));
  }
  p.places.push(...lit);
  for (const id of lit) p.taken.push(...REPAIR.map((item) => `${item}-${id}`));
  next ??= PYLONS.find((q) => !lit.has(q.id) && (!q.prev || lit.has(q.prev))) ?? null;

  for (const e of ENERGIES) if (t.energies !== 'non') p.energy.push(...(t.energies === 'oui' ? WORKS[e] : WORKS[e].slice(0, -1)));

  // La prairie, puis une journée pour que bêtes et insectes trouvent leur compte.
  for (const id of BIOMES) flourish(p, id, t.green[id] / 100, rng, site);
  p.eco.met = [...new Set(p.eco.plants.filter((w) => !w.dead).map((w) => w.kind))];
  const woken = p.eco.woken?.length ?? 0;
  for (let n = 0; n < 20; n++) stepEco(p.eco, 0.05, p.rules, rng, site, { gites: 0, feeders: 0, beds: 0, ponds: 1 + woken });
  if (t.green.maison >= 50) {
    p.places.push('roue');
    p.fitted = [...PARTS];
    p.machines = true;
    // Les caisses de la clairière se sont dégagées depuis longtemps.
    for (const place of PLACES) if (place.kind === 'caisse' && readiness(p, place) >= 1) p.places.push(place.id);
  }

  // Le carnet.
  for (const kind of FLORA.slice(0, t.plants)) {
    if ((TREE_NAMES as readonly string[]).includes(kind)) p.arbres.push(kind as Tree);
    else p.herbier[kind as Species] = 1;
  }
  for (const a of ANIMALS.slice(0, t.animals)) p.bestiaire[a] = 2;

  // Déjà entendu, ou encore à vivre : les drapeaux des dialogues, les phrases de la malle, le retour de la pluie.
  for (const pond of PONDS) if (p.eco.woken?.includes(pond.id)) {
    const share = careOf(p, GIANTS.find((g) => g.id === pond.id)!);
    // Tout juste au-dessus du seuil, la pluie reste à voir revenir.
    if (share >= (t.fresh ? 0.55 : 0.4)) p.ponds.push(pond.id);
  }
  // Les mots des tout premiers jours n'ont plus leur place.
  p.advice = { debut: ADVICE.debut.length };
  if (!t.fresh) {
    p.healed = ['courant', ...Array.from({ length: woken }, (_, i) => `fil-${i + 1}`)];
    if (t.green.maison >= 75) p.healed.push('maison');
    for (const g of GIANTS) if (p.eco.woken?.includes(g.id) && careOf(p, g) > 0.55) p.healed.push(g.id);
    p.advice = Object.fromEntries(Object.entries(ADVICE).map(([topic, lines]) => [topic, lines.length]));
  }

  if (t.stocked) {
    const kit: [Item, number][] = [['cable', 2], ['fusible', 2], ['branche', 16], ['fibre', 16], ['olivis', 8], ['longuevue', 1], ['loupe', 1], ['graine', 8]];
    for (const [item, n] of kit) stash(p.chest, item, add(p.bag, item, n));
    for (const [item, n] of [['pince', 1], ['houe', 1], ['branche', 32], ['fibre', 32], ['cable', 6], ['fusible', 6], ['olivis', 8]] as [Item, number][]) stash(p.chest, item, n);
  }

  const before = (id: string) => {
    const g = GIANTS.find((q) => q.id === id)!;
    return { x: g.x + Math.sin(g.turn) * 6.4, z: g.z + Math.cos(g.turn) * 6.4 };
  };
  const beside = (at: { x: number; z: number } | null | undefined, other: string) => (at ? { x: at.x + 1.6, z: at.z + 1.6 } : before(other));
  const heater = HEATERS[HEATERS.length - 1];
  const player = {
    maison: () => ({ ...CLEARING.start }), sud: () => before('sud'), ouest: () => before('ouest'), est: () => before('est'),
    poteau: () => beside(next, 'maison'),
    soleil: () => beside(relic(WORKS.soleil[WORKS.soleil.length - 1]), 'sud'),
    vent: () => beside(relic(WORKS.vent[WORKS.vent.length - 1]), 'ouest'),
    eau: () => byDam(-4, 1.5),
    passage: () => ({ x: GATE.x, z: GATE.z + 9 }),
    poele: () => ({ x: heater.x + 1.5, z: heater.z + 1.5 }),
    sommet: () => ({ x: LAST.x, z: LAST.z + 9 }),
  }[t.spot]();
  return { progress: p, player, hour: t.hour };
}
