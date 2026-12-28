import { HEATERS, WARM, northShare } from '../world/north';

/** Secondes de blizzard avant d'être gelé, et de chaleur pour s'en remettre. */
export const FREEZE = 20, THAW = 4;

/** Le poteau chauffant le plus proche, et sa chaleur ici : 1 tout contre, 0 au bord de la neige. */
export function heaterAt(x: number, z: number): { heater: (typeof HEATERS)[number]; warmth: number } {
  const far = (h: { x: number; z: number }) => Math.hypot(h.x - x, h.z - z), heater = HEATERS.reduce((a, b) => (far(b) < far(a) ? b : a));
  return { heater, warmth: Math.min(1, Math.max(0, (WARM - far(heater)) / 1.5)) };
}

/** Force du blizzard à un endroit, de 0 à 1 : il s'arrête au bord de la chaleur. */
export const blizzardAt = (x: number, z: number) => northShare(x, z) * (1 - 0.8 * heaterAt(x, z).warmth);

/** Le froid qui monte, de 0 à 1. À 1, il ne peut plus avancer. */
export function chill(cold: number, dt: number, x: number, z: number): number {
  const north = northShare(x, z), { warmth } = heaterAt(x, z);
  const next = north > 0.5 && warmth < 0.3 ? cold + dt / FREEZE : cold - dt / THAW;
  return Math.min(1, Math.max(0, next));
}
