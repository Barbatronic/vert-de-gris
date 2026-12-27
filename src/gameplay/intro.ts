import { SPECIES, Species, infoOf } from './species';
import { TREES, Tree, isTree } from './trees';
import type { Progress } from './progress';
import { Animal, FAUNA, animalInfo } from './bestiary';
import { BANDS, HABITS, balanceOf } from './eco';
import { CAMP } from './voix';
import { PLACES } from '../world/beacons';

/** Le début de l'histoire, pas à pas. Tant qu'il n'est pas « libre », le temps est arrêté. */
export type Intro = 'reveil' | 'dessiner' | 'montrer' | 'libre';

/** Le petit bout de terre qu'on ne quitte pas avant d'avoir montré son dessin. */
export const CIRCLE = { x: -2.8, z: 0.2, r: 8.4 };

/** Ramène un point dans le cercle. Vrai s'il en sortait. */
export function keepInside(p: { x: number; z: number }, circle = CIRCLE): boolean {
  const dx = p.x - circle.x, dz = p.z - circle.z, d = Math.hypot(dx, dz);
  if (d <= circle.r) return false;
  p.x = circle.x + (dx / d) * circle.r;
  p.z = circle.z + (dz / d) * circle.r;
  return true;
}

export type CampTopic = keyof typeof CAMP;

/** Ce que la malle aurait à dire, quand on est assis : le premier besoin non satisfait. */
export function campTopics(p: Progress): CampTopic[] {
  const holds = (item: string) => p.bag.some((s) => s?.item === item);
  const glowing = p.eco.plants.filter((w) => w.kind === 'lueur').length + p.beds.filter((b) => b.species === 'lueur').length;
  const list: CampTopic[] = [];
  if (!p.camp.tent) list.push(holds('toile') ? 'tendre' : 'toile');
  if (glowing < 4) list.push('graines');
  if (balanceOf(p.eco, p.rules).excess > 0.4 && (p.eco.met ?? []).filter((k) => k !== 'herbe' && !HABITS[k].tree).length > 1) list.push('melange');
  if (!p.camp.hatch) list.push('trappe');
  if (!holds('houe') && !p.chest.some((s) => s?.item === 'houe') && p.beds.length <= 3) list.push('houe');
  if (p.eco.insects < 1.6) list.push('insectes');
  else if (p.eco.birds < 1 && !p.placed.some((s) => s.kind === 'mangeoire')) list.push('oiseaux');
  if (p.eco.insects >= 1.6 && BANDS.some(([kind]) => !p.eco.met?.includes(kind))) list.push('bordure');
  if (!p.eco.woken?.length && balanceOf(p.eco, p.rules).total > 0.7) list.push('route');
  if (!p.album.some((page) => page.day === p.day)) list.push('peindre');
  if (p.places.length < PLACES.length) list.push('lumieres');
  return [...list, 'calme'];
}

// --- Dessins faits à la main dans le carnet ---

export interface Croquis {
  /** Nom de l'image, rangée à part de la partie. */
  id: string;
  day: number;
  /** Plante ou bête dessinée d'après nature ; absente pour un dessin libre. */
  subject?: Subject;
  /** Le géant l'a vu. */
  shown?: boolean;
}

/** Tout ce qu'on peut dessiner d'après nature. */
export type Subject = Species | Tree | Animal;
export const isAnimal = (kind: Subject): kind is Animal => kind in FAUNA;
/** « le » ou « la » : seules les plantes de l'herbier sont féminines. */
export const isMale = (kind: Subject) => (isAnimal(kind) ? !animalInfo(kind).female : isTree(kind) || !!infoOf(kind).male);
/** « Diodelle », « Tôlier », « Voltillon »… */
export const nameOf = (kind: Subject) => (isAnimal(kind) ? FAUNA[kind].name : isTree(kind) ? TREES[kind].name : SPECIES[kind].name);
/** « une diodelle », « un tôlier »… */
export const oneOf = (kind: Subject) => `${isMale(kind) ? 'un' : 'une'} ${nameOf(kind).toLowerCase()}`;

/** Feuilles réservées aux dessins libres. */
export const SHEETS = 24;

export function keepCroquis(p: Progress, croquis: Croquis): boolean {
  if (p.croquis.length >= SHEETS) return false;
  p.croquis.push(croquis);
  return true;
}

/** Images à garder avec la partie : aquarelles et dessins. */
export const picturesOf = (p: Progress) => [...p.album, ...p.croquis].map((page) => page.id);
