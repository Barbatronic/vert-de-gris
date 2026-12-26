/**
 * Ce que le personnage remarque en peignant. Une seule chose par aquarelle, prise d'abord dans
 * ce qu'il a sous les yeux, et marquée ensuite dans la prairie pour qu'on puisse y aller.
 */
import { HABITS, Site, bandCells, countKind, expected, isTreeKind, lifeAt, ripe, thirstOf, welcomes } from './eco';
import { Progress, readiness } from './progress';
import { TREES } from './trees';
import { SPECIES, Species, isMushroom } from './species';
import { ASLEEP, REMARQUES } from './voix';
import { PLACES, isKnown } from '../world/beacons';

export type ClueKind = 'derniere' | 'soif' | 'arrivee' | 'bordure' | 'lieu';

export interface Clue {
  kind: ClueKind;
  x: number;
  z: number;
  /** Jour de l'aquarelle : deux jours après, la marque s'efface. */
  day: number;
  /** Écrit dans le carnet. */
  note: string;
  /** Écrit au-dessus de l'endroit. */
  sign: string;
}

export interface Eyes { x: number; z: number; /** Direction du regard. */ heading: number }

/** Demi-largeur de la vue peinte, en radians, et distance où l'on distingue encore quelque chose. */
const VIEW = 0.6, SIGHT = 46;

export function seen(eyes: Eyes, x: number, z: number): boolean {
  const dx = x - eyes.x, dz = z - eyes.z, d = Math.hypot(dx, dz);
  return d > 2.5 && d < SIGHT && (dx * Math.sin(eyes.heading) + dz * Math.cos(eyes.heading)) / d > Math.cos(VIEW);
}

/** `luck` : un nombre au hasard entre 0 et 1, pour ne pas toujours montrer la même chose. */
export function findClue(p: Progress, eyes: Eyes, site: Site, luck: number): Clue | null {
  const { eco, rules } = p, list: Omit<Clue, 'day'>[] = [];
  const far = (c: { x: number; z: number }) => Math.hypot(c.x - eyes.x, c.z - eyes.z);
  const nearest = <T extends { x: number; z: number }>(all: readonly T[]) => all.reduce<T | null>((best, c) => (!best || far(c) < far(best) ? c : best), null);
  /** D'abord ce qui est dans la vue ; sinon, ce qu'il a entrevu en se retournant. */
  const pick = <T extends { x: number; z: number }>(all: readonly T[]) => nearest(all.filter((c) => seen(eyes, c.x, c.z))) ?? nearest(all);

  const flowers = eco.plants.filter((w) => w.kind !== 'herbe' && !isTreeKind(w.kind) && !isMushroom(w.kind) && w.g > 0.5 && p.herbier[w.kind]);
  const last = pick(flowers.filter((w) => ripe(w) && countKind(eco, w.kind) === 1));
  const named = (kind: Species) => SPECIES[kind].name.toLowerCase();
  if (last) list.push({ kind: 'derniere', x: last.x, z: last.z, ...REMARQUES.derniere(named(last.kind as Species)) });

  const dry = pick(flowers.filter((w) => thirstOf(eco, w) > 0.3));
  if (dry) list.push({ kind: 'soif', x: dry.x, z: dry.z, ...REMARQUES.soif(named(dry.kind as Species)) });

  const next = expected(eco, eyes);
  if (next) {
    const { ready, dry: beyond } = bandCells(eco, next, rules, site);
    const spot = ready.length ? pick(ready) : null;
    if (spot) {
      const { insects = 0, birds = 0 } = HABITS[next].after ?? {};
      const missing = welcomes(eco, next, rules) ? '' : eco.insects < insects * rules.picky ? REMARQUES.sansInsectes : eco.birds < birds * rules.picky ? REMARQUES.sansOiseaux : '';
      list.push({ kind: 'arrivee', x: spot.x, z: spot.z, ...REMARQUES.arrivee(isTreeKind(next) ? 'Un arbre' : 'Une plante', missing) });
    } else if (beyond.length) {
      // Le bord du vert le plus proche de là où elle voudrait pousser.
      const goal = pick(beyond.filter((c) => lifeAt(eco, c.x, c.z) > 0.03)) ?? pick(beyond)!;
      list.push({ kind: 'bordure', x: goal.x, z: goal.z, ...REMARQUES.bordure });
    }
  }
  const place = pick(PLACES.filter((q) => !p.places.includes(q.id) && isKnown(q, p.places)));
  if (place) list.push({ kind: 'lieu', x: place.x, z: place.z, note: place.kind !== 'pylone' && place.kind !== 'roue' && readiness(p, place) > 0.3 ? REMARQUES.presque : ASLEEP[place.kind].note, sign: ASLEEP[place.kind].sign });

  if (!list.length) return null;
  // Ce qui se perd passe avant tout ; pour le reste, jamais deux fois de suite le même sujet.
  const urgent = list.find((c) => c.kind === 'derniere' || c.kind === 'soif');
  const others = list.filter((c) => c.kind !== p.clue?.kind);
  const chosen = urgent && urgent.kind !== p.clue?.kind ? urgent : (others.length ? others : list)[Math.floor(luck * 0.999 * (others.length || list.length))];
  return { ...chosen, day: p.day };
}

/** Il marque l'endroit. Une plante attendue y viendra plus tôt, et de préférence là. */
export function mark(p: Progress, clue: Clue | null) {
  p.clue = clue;
  const next = clue && expected(p.eco, clue);
  if (clue?.kind === 'arrivee' && next) p.eco.wish = { kind: next, x: clue.x, z: clue.z };
}

export const nameOfKind = (kind: keyof typeof HABITS) => (kind === 'herbe' ? 'Filasse' : isTreeKind(kind) ? TREES[kind].name : SPECIES[kind].name);
