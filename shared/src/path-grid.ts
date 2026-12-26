export interface Point { x: number; z: number }

export const FREE = 0, CLIMB = 1, WALL = 2;
const CLIMB_COST = 5;

/** Recherche de chemin (A*) sur une grille, pour se déplacer au clic en contournant les obstacles. */
export class PathGrid {
  private readonly side: number;
  private readonly cells: Uint8Array;

  /** Tableaux de travail, gardés d'une recherche à l'autre : `run` dit de laquelle date chaque case. */
  private work: { cost: Float32Array; parent: Int32Array; closed: Uint32Array; seen: Uint32Array; run: number } | null = null;

  constructor(private readonly radius: number, private readonly cell = 0.5) {
    this.side = Math.ceil((radius * 2) / cell) + 1;
    this.cells = new Uint8Array(this.side * this.side);
  }

  copy(): PathGrid {
    const twin = new PathGrid(this.radius, this.cell);
    twin.cells.set(this.cells);
    return twin;
  }

  /** Marque un disque ; le plus gênant l'emporte. */
  mark(x: number, z: number, r: number, kind: number) {
    const reach = Math.ceil(r / this.cell) + 1, ci = this.index(x), cj = this.index(z);
    for (let j = cj - reach; j <= cj + reach; j++) for (let i = ci - reach; i <= ci + reach; i++) {
      if (!this.has(i, j) || Math.hypot(this.at(i) - x, this.at(j) - z) > r) continue;
      const k = j * this.side + i;
      this.cells[k] = Math.max(this.cells[k], kind);
    }
  }

  /** Marque chaque case selon sa position. */
  fill(kindAt: (x: number, z: number) => number) {
    for (let j = 0; j < this.side; j++) for (let i = 0; i < this.side; i++) {
      const k = j * this.side + i;
      this.cells[k] = Math.max(this.cells[k], kindAt(this.at(i), this.at(j)));
    }
  }

  /**
   * Chemin vers le but, ou vers le point accessible le plus proche. Le départ n'est pas inclus.
   * `limit` : cases explorées au plus. Sans elle, un but inaccessible ferait fouiller tout le monde.
   */
  find(from: Point, to: Point, limit = Infinity): Point[] {
    const { side, cells } = this;
    const start = this.key(from), aimed = this.key(to), goal = this.beside(aimed);
    const gi = goal % side, gj = Math.floor(goal / side);
    const guess = (k: number) => Math.hypot((k % side) - gi, Math.floor(k / side) - gj);
    const work = (this.work ??= { cost: new Float32Array(cells.length), parent: new Int32Array(cells.length), closed: new Uint32Array(cells.length), seen: new Uint32Array(cells.length), run: 0 });
    const { cost, parent, closed, seen } = work, run = ++work.run;
    const heap = new Heap();
    let left = limit;
    cost[start] = 0;
    parent[start] = -1;
    seen[start] = run;
    heap.push(start, guess(start));
    let nearest = start, nearestGuess = guess(start);

    while (heap.size) {
      const k = heap.pop();
      if (closed[k] === run) continue;
      closed[k] = run;
      const far = guess(k);
      if (far < nearestGuess) {
        nearest = k;
        nearestGuess = far;
      }
      if (k === goal || --left <= 0) break;
      const i = k % side, j = Math.floor(k / side);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if ((!di && !dj) || !this.has(i + di, j + dj)) continue;
        const n = (j + dj) * side + i + di;
        if (closed[n] === run || cells[n] === WALL) continue;
        if (di && dj && (cells[j * side + i + di] === WALL || cells[(j + dj) * side + i] === WALL)) continue;
        const next = cost[k] + Math.hypot(di, dj) + (cells[n] === CLIMB ? CLIMB_COST : 0);
        if (seen[n] === run && next >= cost[n]) continue;
        seen[n] = run;
        cost[n] = next;
        parent[n] = k;
        heap.push(n, next + guess(n));
      }
    }

    const route: Point[] = [];
    for (let k = nearest; k !== start && k >= 0; k = parent[k]) route.unshift({ x: this.at(k % side), z: this.at(Math.floor(k / side)) });
    if (nearest === aimed) {
      route.pop();
      route.push({ x: to.x, z: to.z });
    }
    return this.straighten(from, route);
  }

  /** Le but est dans un mur : on vise la case libre la plus proche, à trois mètres au plus. */
  private beside(goal: number): number {
    if (this.cells[goal] !== WALL) return goal;
    const { side } = this, ci = goal % side, cj = Math.floor(goal / side), reach = Math.ceil(3 / this.cell);
    let best = goal, least = Infinity;
    for (let j = cj - reach; j <= cj + reach; j++) for (let i = ci - reach; i <= ci + reach; i++) {
      const d = Math.hypot(i - ci, j - cj);
      if (d < least && this.has(i, j) && this.cells[j * side + i] !== WALL) {
        least = d;
        best = j * side + i;
      }
    }
    return best;
  }

  /** Vrai si l'on peut aller tout droit sans rien croiser. */
  clear(a: Point, b: Point): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (this.cell * 0.5));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (this.cells[this.key({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })] !== FREE) return false;
    }
    return true;
  }

  private straighten(from: Point, route: Point[]): Point[] {
    const out: Point[] = [];
    let here = from, i = 0;
    while (i < route.length) {
      let far = i;
      for (let n = route.length - 1; n > i; n--) {
        if (this.clear(here, route[n])) {
          far = n;
          break;
        }
      }
      here = route[far];
      out.push(here);
      i = far + 1;
    }
    return out;
  }

  private at(i: number) {
    return i * this.cell - this.radius;
  }

  private index(v: number) {
    return Math.round((v + this.radius) / this.cell);
  }

  private has(i: number, j: number) {
    return i >= 0 && j >= 0 && i < this.side && j < this.side;
  }

  private key({ x, z }: Point) {
    const limit = (v: number) => Math.min(this.side - 1, Math.max(0, this.index(v)));
    return limit(z) * this.side + limit(x);
  }
}

/** File de priorité minimale. */
class Heap {
  private keys: number[] = [];
  private ranks: number[] = [];

  get size() {
    return this.keys.length;
  }

  push(key: number, rank: number) {
    let i = this.keys.length;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (this.ranks[up] <= rank) break;
      this.keys[i] = this.keys[up];
      this.ranks[i] = this.ranks[up];
      i = up;
    }
    this.keys[i] = key;
    this.ranks[i] = rank;
  }

  pop(): number {
    const top = this.keys[0], key = this.keys.pop()!, rank = this.ranks.pop()!;
    const n = this.keys.length;
    if (n) {
      let i = 0;
      for (;;) {
        let down = i * 2 + 1;
        if (down >= n) break;
        if (down + 1 < n && this.ranks[down + 1] < this.ranks[down]) down++;
        if (this.ranks[down] >= rank) break;
        this.keys[i] = this.keys[down];
        this.ranks[i] = this.ranks[down];
        i = down;
      }
      this.keys[i] = key;
      this.ranks[i] = rank;
    }
    return top;
  }
}
