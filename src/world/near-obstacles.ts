import type { Obstacle } from './clearing';

/** Côté d'une case, et marge autour de chaque obstacle, en mètres : assez pour quelqu'un qu'on vient de repousser. */
const CASE = 4, ROOM = 4;

/** Obstacles rangés par case : on n'interroge que ceux d'à côté, au lieu de tous ceux du monde. L'ordre de la liste est gardé. */
export class NearObstacles {
  private cells = new Map<number, Obstacle[]>();

  constructor(list: readonly Obstacle[]) {
    for (const o of list) {
      const reach = o.r + ROOM;
      for (let j = Math.floor((o.z - reach) / CASE); j <= Math.floor((o.z + reach) / CASE); j++) for (let i = Math.floor((o.x - reach) / CASE); i <= Math.floor((o.x + reach) / CASE); i++) {
        const key = keyOf(i, j), cell = this.cells.get(key);
        if (cell) cell.push(o);
        else this.cells.set(key, [o]);
      }
    }
  }

  at(x: number, z: number): readonly Obstacle[] {
    return this.cells.get(keyOf(Math.floor(x / CASE), Math.floor(z / CASE))) ?? NONE;
  }
}

const NONE: readonly Obstacle[] = [];
const keyOf = (i: number, j: number) => (j + 512) * 1024 + i + 512;
