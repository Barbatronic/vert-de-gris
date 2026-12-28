import { smoothstep } from '@shared/math';

/**
 * Le Nord enneigé, la fin du jeu (idée de Barbatronic) : une cuvette entourée d'une crête, qu'on n'atteint que par un couloir
 * étroit entre deux rochers. La même ellipse sert ici et dans `snowAt`, côté GLSL.
 */
export const NORTH = { x: 1.5, z: -96, rx: 40, rz: 46 };
/** Le passage, et la moitié de sa largeur. */
export const GATE = { x: 1.5, z: -50, half: 2.3 };
/** La crête, de son pied intérieur à son pied extérieur, en part de l'ellipse. */
export const INNER = 0.86, OUTER = 1.12;

/** 0 au centre du Nord, 1 sur la crête, plus au-dehors. */
export const northness = (x: number, z: number) => Math.hypot((x - NORTH.x) / NORTH.rx, (z - NORTH.z) / NORTH.rz);
/** Force du Nord à un endroit : 0 dehors, 1 dedans. */
export const northShare = (x: number, z: number) => smoothstep(OUTER, 0.9, northness(x, z));
export const inCorridor = (x: number, z: number) => Math.abs(x - GATE.x) < GATE.half && z > NORTH.z;
/** La crête elle-même : on n'y marche pas. */
export function onRidge(x: number, z: number): boolean {
  const d = northness(x, z);
  return d > INNER && d < OUTER && !inCorridor(x, z);
}

/** Le vent qui sort du passage tant que le Nord est éteint : 0 on ne le sent pas, 1 on n'avance plus. */
export function galeAt(x: number, z: number): number {
  const wide = 3.4 + Math.max(0, z - GATE.z) * 0.35;
  return smoothstep(-37, -47, z) * (1 - smoothstep(wide, wide + 3, Math.abs(x - GATE.x))) * (z > NORTH.z ? 1 : 0);
}

/** Repousse un point hors de la crête, et loin du Nord s'il est fermé. */
export function keepOut(p: { x: number; z: number }, open: boolean) {
  if (!open && p.z > NORTH.z && Math.abs(p.x - GATE.x) < 6 && p.z < GATE.z) p.z = GATE.z;
  if (!onRidge(p.x, p.z)) return;
  const d = northness(p.x, p.z), dx = p.x - GATE.x;
  // Dans le couloir, ce sont les parois qui le gardent au milieu.
  if (p.z > NORTH.z && Math.abs(dx) < GATE.half + 1.2) {
    p.x = GATE.x + Math.sign(dx) * GATE.half * 0.99;
    return;
  }
  const to = (open && d < (INNER + OUTER) / 2 ? INNER - 0.002 : OUTER + 0.002) / d;
  p.x = NORTH.x + (p.x - NORTH.x) * to;
  p.z = NORTH.z + (p.z - NORTH.z) * to;
}

/** Anciennes parties : ce qui se trouvait là avant la neige se retrouve juste devant la crête. */
export function outOfNorth<T extends { x: number; z: number }>(o: T): T {
  const d = northness(o.x, o.z);
  if (d >= OUTER + 0.06) return o;
  const dx = o.x - NORTH.x, dz = Math.max(4, o.z - NORTH.z), to = (OUTER + 0.08) / Math.hypot(dx / NORTH.rx, dz / NORTH.rz);
  return Object.assign(o, { x: NORTH.x + dx * to, z: NORTH.z + dz * to });
}

/** Relief du Nord : la cuvette monte doucement vers le fond, la crête l'entoure, et le couloir la coupe. */
export function northHeight(x: number, z: number, h: number, rough: number): number {
  const d = northness(x, z);
  if (d > 1.3) return h;
  const inside = smoothstep(1.16, 0.92, d), floor = 0.5 + smoothstep(-55, -135, z) * 7 + (rough - 0.5) * 2.4;
  const cut = z > NORTH.z ? smoothstep(GATE.half + 0.4, GATE.half + 4.5, Math.abs(x - GATE.x)) : 1;
  const ridge = smoothstep(0.84, 0.97, d) * smoothstep(1.17, 1.05, d);
  return h * (1 - inside) + floor * inside + ridge * cut * (4.2 + rough * 3.5);
}
