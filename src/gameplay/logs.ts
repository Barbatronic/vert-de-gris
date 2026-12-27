import type { Tree } from './trees';
import { Bag, HAND } from './inventory';

/**
 * Le tronc d'un arbre tombé (idée de Barbatronic). Les insectes s'y installent, le vident, puis s'en vont.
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

const DAYS = ['', 'un jour', 'deux jours', 'trois jours', 'quatre jours'];
/** Son nom au survol, et ce que la malle en dit quand on le montre. `speed` : vitesse de la nature. `ready` : un couvercle attend dans la malle. */
export function stateOf(log: Log, speed = 1, ready = false): { label: string; words: string } {
  const stage = stageOf(log);
  // Ce qu'il contient reste son secret : c'est au joueur d'écrire dessus.
  if (stage === 'garni') return { label: log.name || 'Tronc sans nom', words: '' };
  if (stage === 'frais') return { label: 'Tronc couché', words: "Son bois est encore dur. Les insectes ne l'ont pas trouvé." };
  if (stage === 'creux') return {
    label: 'Tronc creux',
    words: ready ? 'On a déjà un couvercle. Prends-le en main, et pose-le dessus.'
      : log.age > CRUMBLE - 2 ? "Il s'effrite. Sans couvercle, la terre va le reprendre." : 'Il est vide ! Quatre branches, deux filasses, et mon atelier te fait un couvercle.',
  };
  const done = (log.age - NEST) / (HOLLOW - NEST), left = Math.ceil((HOLLOW - log.age) / speed), when = DAYS[left] ?? `${left} jours`;
  return { label: "Tronc plein d'insectes", words: done < 0.33 ? `Ils commencent tout juste à creuser. Il leur faudra ${when}.` : done < 0.7 ? `Ils en ont creusé la moitié. Encore ${when}.` : `Il est presque vide. Encore ${when}.` };
}
