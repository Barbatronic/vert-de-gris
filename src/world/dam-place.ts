import { lerp, smoothstep } from '@shared/math';

/**
 * Le barrage de la cascade, dans la forêt de l'est (idée de Barbatronic). `along` remonte le ruisseau, de la mare vers la falaise ;
 * `aside` va d'une rive à l'autre. Le mur est à `along` 0.
 */
export const DAM = { x: 70.4, z: -54, ux: 0.514, uz: -0.858 };
export const byDam = (along: number, aside: number) => ({ x: DAM.x + DAM.ux * along - DAM.uz * aside, z: DAM.z + DAM.uz * along + DAM.ux * aside });
export const fromDam = (x: number, z: number) => {
  const dx = x - DAM.x, dz = z - DAM.z;
  return { along: dx * DAM.ux + dz * DAM.uz, aside: -dx * DAM.uz + dz * DAM.ux };
};
/** Le lac derrière le mur : son milieu, son rayon, et l'eau quand elle passe par la brèche, puis quand elle monte. */
export const LAKE = { along: 5, r: 4, low: 0.5, high: 1.72 };
/** Pied du mur, et hauteur du haut de la cascade. */
export const FOOT = 0.2, CLIFF = 6;
/** Où finit le ruisseau, dans la mare. */
export const MOUTH = -8.6;

/** Distance au milieu du lac, en part de son rayon. */
const lakeness = (along: number, aside: number) => Math.hypot((along - LAKE.along) / 1.12, aside) / LAKE.r;

/** Relief autour du barrage : deux rives qui serrent le mur, une falaise derrière, et le lit du ruisseau devant. */
export function damHeight(x: number, z: number, h: number): number {
  const { along, aside } = fromDam(x, z);
  if (Math.hypot(along - 4, aside) > 15) return h;
  const d = lakeness(along, aside), cliff = smoothstep(8.2, 10.6, along) * smoothstep(7.5, 3.5, Math.abs(aside));
  const bank = smoothstep(2.3, 1.45, d) * smoothstep(-2.6, -0.2, along);
  h = lerp(h, Math.max(h, 2.5 + cliff * (CLIFF - 2.5)), bank);
  h = lerp(h, 0.05, smoothstep(1.16, 0.86, d));
  // Au pied du mur, un replat, puis le lit qui descend à la mare.
  const flat = smoothstep(6.5, 3.6, Math.abs(aside)) * smoothstep(0.6, -0.4, along) * smoothstep(-6.5, -3, along);
  h = lerp(h, FOOT + 0.12, flat);
  const bed = smoothstep(1.9, 0.7, Math.abs(aside)) * smoothstep(0.9, 0.2, along) * smoothstep(MOUTH - 1, MOUTH + 1, along);
  return lerp(h, Math.min(h, bedAt(along) - 0.12), bed);
}
/** Hauteur du ruisseau, du pied du mur à la mare. */
export const bedAt = (along: number) => lerp(-0.92, FOOT, smoothstep(MOUTH, -1.5, along));

/** Le lac, le mur ou le lit du ruisseau : rien n'y pousse, rien ne s'y pose. */
export function inDam(x: number, z: number, room = 0): boolean {
  const { along, aside } = fromDam(x, z);
  if (Math.abs(aside) > 9 || along < MOUTH || along > 13) return false;
  return lakeness(along, aside) < 1.1 + room / LAKE.r || (Math.abs(along) < 1 + room && Math.abs(aside) < 5) || (along < 0 && Math.abs(aside) < 0.8 + room) || (along > 7.5 && Math.abs(aside) < 4.5 + room);
}
/** Anciennes parties : ce qui se trouvait là attend au pied du mur, sur la rive. */
export const outOfDam = <T extends { x: number; z: number }>(o: T): T => (inDam(o.x, o.z) ? Object.assign(o, byDam(-3.2, 2.6)) : o);
