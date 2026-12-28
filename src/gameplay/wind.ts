import { dampAngle } from '@shared/math';

/** Sens où le vent souffle, vecteur de longueur 1. */
export interface Way { x: number; z: number }

/** Le vent dominant, celui qui a planté les tôles. Un angle, comme partout : x = sin, z = cos. */
export const PREVAILING = 1.11;
export const wayOf = (turn: number): Way => ({ x: Math.sin(turn), z: Math.cos(turn) });

/**
 * Le vent tourne (demande de Barbatronic). Toutes les une à trois minutes il change d'idée : le plus souvent
 * autour du vent dominant, de temps en temps de n'importe où. Il met une bonne demi-minute à s'y ranger.
 */
export class Wind {
  /** Toujours le même objet : ceux qui le gardent suivent le vent. */
  readonly way: Way = wayOf(PREVAILING);
  turn = PREVAILING;
  /** Force d'un vent plus fort que lui, celui qui sort du Nord : 0 à 1. Il souffle droit vers le sud. */
  gale = 0;
  private aim = PREVAILING;
  private left = 40;

  constructor(private rng: () => number = Math.random) {}

  update(dt: number) {
    if ((this.left -= dt) <= 0) {
      const { rng } = this;
      this.left = 60 + rng() * 110;
      this.aim = rng() < 0.25 ? rng() * Math.PI * 2 : PREVAILING + (rng() + rng() - 1) * 1.3;
    }
    this.turn = this.gale > 0.05 ? dampAngle(this.turn, 0, this.gale * 1.6, dt) : dampAngle(this.turn, this.aim, 0.07, dt);
    Object.assign(this.way, wayOf(this.turn));
  }
}
