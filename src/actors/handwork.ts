import * as THREE from 'three';
import { clamp, smoothstep } from '@shared/math';

/** Ce que font ses mains pendant qu'il bricole : il taille le bois, tape dessus, puis noue la filasse. */
export type Task = 'taille' | 'frappe' | 'noue';

/** `beat` : durée d'un geste, en secondes. `strokes` : gestes de suite. `hit` : moment du geste où il mord, de 0 à 1. */
const RHYTHM: Record<Task, { beat: number; strokes: number; hit: number }> = {
  taille: { beat: 0.78, strokes: 3, hit: 0.24 },
  frappe: { beat: 0.42, strokes: 3, hit: 0.5 },
  noue: { beat: 1.05, strokes: 2, hit: 0.5 },
};
/** Entre deux séries, il change d'outil et tourne l'ouvrage. */
const PAUSE = 0.4;

/** Le fil d'un ouvrage : quelle tâche, où en est le geste. */
export class Handwork {
  task: Task = 'taille';
  /** Où en est le geste, de 0 à 1. */
  beat = 0;
  /** Séries déjà faites : l'ouvrage se présente chaque fois autrement. */
  round = 0;
  private stroke = 0;
  private rest = PAUSE;

  /** Moment de l'ouvrage, de 0 à 1, où il lâche le bois pour la corde, une fois taillé et frappé. */
  private tie: number;

  /** `cord` : part de filasse dans la recette. Plus il y en a, plus il noue longtemps, et toujours au moins une série. */
  constructor(cord: number, seconds: number) {
    this.tie = Math.min(1 - cord * 0.75, 1 - 3.6 / seconds);
  }

  /** Vrai à l'instant où l'outil mord : c'est là que le bruit et les copeaux partent. */
  update(dt: number, done: number): boolean {
    if (this.rest > 0) {
      this.rest -= dt;
      return false;
    }
    const { beat, strokes, hit } = RHYTHM[this.task], before = this.beat;
    this.beat += dt / beat;
    const bites = before < hit && this.beat >= hit;
    if (this.beat < 1) return bites;
    this.beat = 0;
    if (++this.stroke < strokes) return bites;
    this.stroke = 0;
    this.round++;
    this.rest = PAUSE;
    this.task = this.round > 1 && done > this.tie ? 'noue' : this.task === 'taille' ? 'frappe' : 'taille';
    return bites;
  }
}

/** Les deux mains, dans le repère du personnage assis, et le point que vise l'outil. */
export interface Hands { work: THREE.Vector3; hold: THREE.Vector3; aim: THREE.Vector3 }

export function handsAt(task: Task, beat: number, to: Hands): Hands {
  to.hold.set(0.13, 0.52, 0.46);
  if (task === 'taille') {
    // Il pousse la lame devant lui, puis la ramène au-dessus du bois.
    const push = beat < 0.5 ? smoothstep(0, 0.5, beat) : 1 - smoothstep(0.5, 1, beat), lift = beat < 0.5 ? 0 : Math.sin((beat - 0.5) * 2 * Math.PI) * 0.06;
    to.work.set(-0.19 + push * 0.08, 0.69 - push * 0.03 + lift, 0.3 + push * 0.14);
    to.aim.set(to.work.x + 0.12, to.work.y - 0.05, to.work.z + 0.16);
  } else if (task === 'frappe') {
    const up = Math.abs(Math.cos(beat * Math.PI)) ** 0.7;
    to.work.set(-0.17, 0.67 + up * 0.14, 0.32);
    to.aim.set(-0.03, 0.69 + up * 0.36, 0.52 - up * 0.05);
  } else {
    // Les mains s'écartent et tirent sur le nœud.
    const pull = clamp(smoothstep(0.1, 0.5, beat) - smoothstep(0.75, 1, beat));
    to.work.set(-0.1 - pull * 0.13, 0.68 + pull * 0.05, 0.4);
    to.hold.set(0.1 + pull * 0.13, 0.68 + pull * 0.05, 0.4);
    to.aim.copy(to.hold);
  }
  return to;
}
