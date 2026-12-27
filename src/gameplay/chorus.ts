import { clamp } from '@shared/math';
import { CELL, Eco, isTreeKind, lifeAt } from './eco';

/** Ce qu'on entend de la nature à un endroit, de 0 à 1. Terre sèche : rien que le vent, et deux ou trois feuilles. */
export interface Chorus { birds: number; insects: number; leaves: number }

export const SILENCE: Chorus = { birds: 0, insects: 0, leaves: 0 };
/** D'où porte un arbre qui bruisse, en mètres. */
const EARSHOT = 20;

export function chorusOf(eco: Eco, at: { x: number; z: number }): Chorus {
  let green = 0, n = 0;
  for (let dx = -12; dx <= 12; dx += CELL * 2) for (let dz = -12; dz <= 12; dz += CELL * 2) {
    if (dx * dx + dz * dz > 150) continue;
    green += clamp(lifeAt(eco, at.x + dx, at.z + dz) / 0.5);
    n++;
  }
  const near = green / n;
  let crowns = 0;
  for (const p of eco.plants) {
    if (p.dead || !isTreeKind(p.kind)) continue;
    crowns += p.g * clamp(1 - Math.hypot(p.x - at.x, p.z - at.z) / EARSHOT);
  }
  return {
    // Un oiseau de passage ne chante pas : il en faut un qui reste.
    birds: eco.birds < 0.5 ? 0 : Math.pow(clamp(eco.birds / 8), 0.7) * (0.3 + near * 0.7),
    insects: clamp(eco.insects / 18) * near,
    leaves: clamp(crowns / 7 + near * 0.25),
  };
}
