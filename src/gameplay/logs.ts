import type { Tree } from './trees';
import { Bag, HAND, ITEMS } from './inventory';

/**
 * Le tronc d'un arbre tombé (idée d'Adrien). Les insectes s'y installent, le vident, puis s'en vont.
 * Il reste l'écorce : avec un couvercle, on y range ce qu'on veut. Sans couvercle, il finit en terre.
 */
export interface Log {
  id: number;
  kind: Tree;
  /** Là où l'arbre poussait. Le tronc est couché de là vers `turn`. */
  x: number;
  z: number;
  turn: number;
  /** Jours passés au sol. */
  age: number;
  name: string;
  /** Ses cases, une fois le couvercle posé. */
  bag: Bag | null;
}
export type LogStage = 'frais' | 'nid' | 'creux' | 'garni';

export const LOG_SLOTS = 8;
/** Jours où les insectes arrivent, où ils ont fini, et où ce qu'il reste s'effrite. */
export const NEST = 0.8, HOLLOW = 4, CRUMBLE = 11;
/** Longueur et rayon du tronc, en mètres. */
export const LOG = { long: 2.3, wide: 0.36 };

export const stageOf = (log: Log): LogStage => (log.bag ? 'garni' : log.age < NEST ? 'frais' : log.age < HOLLOW ? 'nid' : 'creux');

/** Le temps passe. Renvoie les troncs retournés à la terre. */
export function ageLogs(logs: Log[], days: number): Log[] {
  for (const log of logs) if (!log.bag) log.age += days;
  return logs.filter((log) => !log.bag && log.age >= CRUMBLE);
}

/** Pose le couvercle tenu en main. */
export function closeLog(bag: Bag, log: Log): boolean {
  const hand = bag[HAND];
  if (hand?.item !== 'couvercle' || stageOf(log) !== 'creux') return false;
  bag[HAND] = hand.count > 1 ? { ...hand, count: hand.count - 1 } : null;
  log.bag = Array.from({ length: LOG_SLOTS }, () => null);
  return true;
}

/** Point du tronc, à `along` mètres de la souche. */
export const logPoint = (log: Pick<Log, 'x' | 'z' | 'turn'>, along: number) => ({ x: log.x + Math.sin(log.turn) * along, z: log.z + Math.cos(log.turn) * along });

export function touchesLog(logs: readonly Log[], x: number, z: number, margin: number): boolean {
  return logs.some((log) => {
    const dx = x - log.x, dz = z - log.z, s = Math.sin(log.turn), c = Math.cos(log.turn), along = Math.min(LOG.long, Math.max(0, dx * s + dz * c));
    return Math.hypot(dx - s * along, dz - c * along) < LOG.wide + margin;
  });
}

/** Ce qu'il y a dedans, en une ligne : les trois plus grosses piles. */
export function contentsOf(bag: Bag): string {
  const sums = new Map<string, number>();
  for (const s of bag) if (s) sums.set(ITEMS[s.item].name, (sums.get(ITEMS[s.item].name) ?? 0) + s.count);
  const list = [...sums].sort((a, b) => b[1] - a[1]), shown = list.slice(0, 3).map(([name, n]) => (n > 1 ? `${name} × ${n}` : name));
  return shown.length ? shown.join(', ') + (list.length > 3 ? '…' : '') : 'Vide';
}
