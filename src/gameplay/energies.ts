/**
 * Les trois énergies du vieux monde, à remettre en route pour ouvrir le Nord (idée de Barbatronic).
 * Chacune a son geste : on époussette et on redresse les panneaux, on graisse les éoliennes, on bouche le barrage.
 */
import { Item, countOf, useOne } from './inventory';
import type { Progress } from './progress';

export type Energy = 'soleil' | 'vent' | 'eau';
export const PANELS = 9, TURBINES = 8, COURSES = 4;
const range = (n: number, name: string) => Array.from({ length: n }, (_, i) => `${name}-${i}`);
/** Tout ce qu'il faut réparer pour chaque énergie. */
export const WORKS: Record<Energy, readonly string[]> = {
  soleil: range(PANELS, 'panneau'),
  vent: range(TURBINES, 'eolienne'),
  eau: [...range(COURSES, 'breche'), 'vanne'],
};
export const ENERGIES = Object.keys(WORKS) as Energy[];

/** Le troisième panneau de chaque rangée est tombé : il faut le redresser, pas seulement l'essuyer. */
export const isFallen = (id: string) => /^panneau-[048]$/.test(id);
/** Ce que demande chaque réparation. */
export function costOf(id: string): readonly [Item, number] | null {
  if (id.startsWith('panneau')) return isFallen(id) ? ['branche', 2] : ['fibre', 1];
  if (id.startsWith('eolienne')) return ['olivis', 1];
  return id.startsWith('breche') ? ['branche', 3] : null;
}

const done = (p: Progress, id: string) => !!p.energy?.includes(id);
export const energyOf = (id: string): Energy => ENERGIES.find((e) => WORKS[e].includes(id))!;
export const fixedOf = (p: Progress, e: Energy) => WORKS[e].filter((id) => done(p, id)).length;
export const flows = (p: Progress, e: Energy) => fixedOf(p, e) === WORKS[e].length;
/** Le prochain morceau de brèche, puis la vanne ; null quand le barrage tient. */
export const nextAtDam = (p: Progress): string | null => WORKS.eau.find((id) => !done(p, id)) ?? null;
export function canRestore(p: Progress, id: string): boolean {
  if (done(p, id) || (energyOf(id) === 'eau' && nextAtDam(p) !== id)) return false;
  const cost = costOf(id);
  return !cost || countOf(p.bag, cost[0]) >= cost[1];
}
export function restore(p: Progress, id: string): boolean {
  if (!canRestore(p, id)) return false;
  const [item, n] = costOf(id) ?? ['branche', 0];
  for (let i = 0; i < n; i++) useOne(p.bag, item);
  p.energy.push(id);
  return true;
}
/** Les quatre géants, le soleil, le vent et l'eau : de quoi allumer le Nord. */
export const allPower = (p: Progress) => (p.eco.woken?.length ?? 0) >= 3 && ENERGIES.every((e) => flows(p, e));
