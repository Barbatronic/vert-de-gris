/** L'envers du décor, en texte : sert au mode débogage de l'alpha. Aucun affichage ici. */
import { WORKS, fixedOf } from './energies';
import { HABITS, Plant, bandCells, balanceOf, driveOf, expected, inBand, isTreeKind, lifeAt, livingArea, nextKinds, thirstOf, welcomes } from './eco';
import { careOf, missingFor, pylonState, BED_DAYS, Bed, MAX_BEDS, Progress, Shelter, needsWater, dryness, isRepaired, readiness, readyForMachines } from './progress';
import { nameOfKind } from './clues';
import { isSpent, type Place } from '../world/beacons';
import type { Site } from './eco';
import { giantAt } from '../world/clearing';

const pc = (x: number) => `${Math.round(x * 100)} %`;
const n1 = (x: number) => x.toFixed(1);
const at = (o: { x: number; z: number }) => `(${n1(o.x)}, ${n1(o.z)})`;

export function inspectPlant(p: Progress, w: Plant): string[] {
  const h = HABITS[w.kind], soil = lifeAt(p.eco, w.x, w.z), end = h.span * (0.7 + ((w.id * 7919) % 100) / 166);
  const why = w.dead ? 'arbre mort' : w.g < 1 ? 'pas encore adulte' : !inBand(w.kind, w.x, w.z) ? 'pas à sa place : ne se ressème pas ici' : `se ressème (${h.by})`;
  return [
    `${nameOfKind(w.kind)} n° ${w.id} ${at(w)}`,
    `taille ${pc(w.g)}${w.cut ? ', coupée' : ''}, âge ${n1(w.age)} / ${n1(end)} j`,
    `sol ${soil.toFixed(2)}, besoin ${h.soil}, soif ${pc(thirstOf(p.eco, w))}`,
    soil < h.soil * 0.55 ? 'rapetisse : terre trop sèche' : why,
    ...(h.tree ? [`bois ${pc(w.wood ?? 1)}, fruits ${pc(w.fruit ?? 0)}`] : []),
  ];
}

export const inspectBed = (p: Progress, b: Bed, i: number): string[] => [
  `Butte ${i + 1} ${at(b)}`,
  b.species ? `${nameOfKind(b.species)}, pousse ${pc(b.growth ?? 0)}` : `vide, s'efface dans ${n1(BED_DAYS - (b.idle ?? 0))} j`,
  `terre ${pc(b.soil)}, eau ${pc(b.water)}`,
  `arroseur : ${isRepaired(p) ? (needsWater(b) ? 'à arroser' : 'rien à faire') : 'en panne'}`,
];

export const inspectPlace = (p: Progress, place: Place): string[] => [
  `${place.id} ${at(place)}`,
  place.kind === 'pylone' && !p.places.includes(place.id) ? `${pylonState(p, place.id)}, manque : ${missingFor(p).join(', ') || 'rien'}` : p.places.includes(place.id) ? `réveillé${isSpent(place, p.places, p.taken) ? ', lumière éteinte' : ''}` : `endormi, terre ${pc(readiness(p, place))}`,
];

export const inspectShelter = (s: Shelter): string[] => [`${s.kind} ${at(s)}`, s.food.flatMap((f) => (f ? [`${f.count} × ${f.item}`] : [])).join(', ') || 'vide'];

/** Pourquoi la prochaine espèce n'est pas encore là. */
export function inspectNext(p: Progress, site: Site, here?: { x: number; z: number }): string {
  const { eco, rules } = p, kind = expected(eco, here);
  if (!kind) return 'toutes venues';
  const { insects = 0, birds = 0 } = HABITS[kind].after ?? {}, { ready } = bandCells(eco, kind, rules, site), why: string[] = [];
  if (!welcomes(eco, kind, rules)) {
    if (eco.insects < insects * rules.picky) why.push(`insectes ${n1(eco.insects)}/${n1(insects * rules.picky)}`);
    if (eco.birds < birds * rules.picky) why.push(`oiseaux ${n1(eco.birds)}/${n1(birds * rules.picky)}`);
  }
  if (!ready.length) why.push('pas de bonne terre dans sa bande');
  if (!nextKinds(eco, rules).includes(kind)) why.push(`pause, ${n1((eco.age ?? 0) - (eco.news ?? 0))} j depuis la dernière`);
  return `${nameOfKind(kind)} : ${why.length ? why.join(', ') : `peut arriver (${ready.length} cases)`}${eco.wish ? ', endroit peint' : ''}`;
}

export function inspectWorld(p: Progress, here: { x: number; z: number }, site: Site): string[] {
  const { eco, rules } = p, b = balanceOf(eco, rules);
  const counts = new Map<string, number>();
  for (const w of eco.plants) if (!w.dead) counts.set(nameOfKind(w.kind), (counts.get(nameOfKind(w.kind)) ?? 0) + 1);
  return [
    `équilibre ${pc(b.total)} (bascule ${pc(rules.tip)}), élan ${pc(driveOf(b.total, rules))}`,
    `variété ${pc(b.variety)}, pollen ${pc(b.pollination)}, excès ${pc(b.excess)}`,
    `vert ${Math.round(livingArea(eco))} m², insectes ${n1(eco.insects)}, oiseaux ${n1(eco.birds)}, grenouilles ${n1(eco.frogs ?? 0)}, poissons ${n1(eco.fish ?? 0)}`,
    `biome ${giantAt(here.x, here.z).id} : ${pc(careOf(p, giantAt(here.x, here.z)))} de vert, géants réveillés ${(p.eco.woken?.length ?? 0) + 1}/4, mares ${p.ponds.length}/4`,
    `à venir : ${inspectNext(p, site, here)}`,
    `ici ${at(here)} : sol ${lifeAt(eco, here.x, here.z).toFixed(2)}, sec ${pc(dryness(p, here.x, here.z))}`,
    `rouille ${pc(p.rust)}, sable ${pc(p.grit)}, lanterne ${pc(p.lamp)}${p.asleep ? ' (endormie)' : ''}`,
    `énergies : soleil ${fixedOf(p, 'soleil')}/${WORKS.soleil.length}, vent ${fixedOf(p, 'vent')}/${WORKS.vent.length}, eau ${fixedOf(p, 'eau')}/${WORKS.eau.length}`,
    `buttes ${p.beds.length}/${MAX_BEDS}, arroseur ${isRepaired(p) ? 'réparé' : `${p.fitted.length}/3${p.machines ? '' : readyForMachines(p) ? '' : ' (pièces pas encore visibles)'}`}`,
    [...counts].map(([k, n]) => `${k} ${n}`).join(', '),
  ];
}

export const isFlower = (w: Plant) => w.kind !== 'herbe' && !isTreeKind(w.kind);
