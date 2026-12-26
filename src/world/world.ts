import * as THREE from 'three';
import { CLIMB, FREE, PathGrid, WALL } from '@shared/path-grid';
import { Quality } from '../settings';
import { Eco, HABITS, Site } from '../gameplay/eco';
import { createMotes, createShafts, createWater } from './air';
import { CLEARING, Obstacle } from './clearing';
import { createGrass } from './grass';
import { Flora, LifeMap } from './flora';
import { createRocks } from './plants';
import { Sleeper, createRuins } from './relics';
import { createSky } from './sky';
import { createVapour } from './vapour';
import { Terrain, WALK_RADIUS } from './terrain';

/** Rassemble le décor et répond aux questions du jeu : où est le sol, où peut-on passer ? */
export class World {
  readonly group = new THREE.Group();
  readonly terrain: Terrain;
  readonly sleeper: Sleeper;
  readonly motes: THREE.Points;
  readonly flora: Flora;
  private lifeMap = new LifeMap();
  /** Ce qui ne bouge pas, puis les troncs, qui poussent et disparaissent. */
  private fixed: Obstacle[];
  private obstacles: Obstacle[];
  private trunks = '';
  private grid: PathGrid | null = null;

  constructor(seed: number, quality: Quality) {
    this.terrain = new Terrain(seed);
    this.sleeper = new Sleeper(this.terrain);
    this.motes = createMotes(quality.motes);
    const rocks = createRocks(this.terrain, seed);
    this.flora = new Flora(this.terrain, quality.leaves);
    const ruins = createRuins(this.terrain);
    this.obstacles = this.fixed = [...rocks.obstacles, ...ruins.obstacles, ...this.sleeper.obstacles];
    this.group.add(
      createSky(), createVapour(quality.vapour), this.terrain.mesh, createGrass(this.terrain, quality.grass), rocks.group, this.flora.group, ruins.mesh,
      this.sleeper.group, createWater(this.terrain), createShafts(quality.shafts), this.motes,
    );
  }

  groundAt(x: number, z: number) {
    return this.terrain.heightAt(x, z);
  }

  /** Carte des passages, préparée au premier clic. */
  get paths(): PathGrid {
    if (!this.grid) {
      this.grid = new PathGrid(WALK_RADIUS);
      this.grid.fill((x, z) => (Math.hypot(x, z) > WALK_RADIUS - 0.5 || this.groundAt(x, z) < CLEARING.waterY - 0.4 ? WALL : FREE));
      for (const o of this.obstacles) {
        // Un rebord bas se franchit sans sauter.
        const step = o.top !== undefined && o.top - this.groundAt(o.x, o.z) < 0.3;
        if (!step) this.grid.mark(o.x, o.z, o.r + 0.34, o.top === undefined ? WALL : CLIMB);
      }
    }
    return this.grid;
  }

  /** Y a-t-il juste devant un rebord qu'on ne peut franchir qu'en sautant ? */
  ledgeAhead(p: THREE.Vector3, dx: number, dz: number): boolean {
    const x = p.x + dx * 0.85, z = p.z + dz * 0.85;
    return this.obstacles.some((o) => o.top !== undefined && o.top - p.y > 0.34 && o.top - p.y < 1.25 && Math.hypot(x - o.x, z - o.z) < o.r);
  }

  /** Ajoute un obstacle après coup, par exemple une caisse posée par le jeu. */
  block(obstacle: Obstacle) {
    this.fixed.push(obstacle);
    this.trunks = '';
    this.grid = null;
  }

  /** Met le décor en accord avec l'écosystème. */
  grow(eco: Eco) {
    this.flora.sync(eco);
    const trunks = eco.plants.filter((p) => HABITS[p.kind].tree && p.g > 0.3);
    const sign = trunks.map((p) => `${p.id}:${p.g.toFixed(1)}`).join();
    if (sign === this.trunks) return;
    this.trunks = sign;
    this.obstacles = [...this.fixed, ...trunks.map((p) => ({ x: p.x, z: p.z, r: 0.42 * Math.min(1.1, p.g) }))];
    this.grid = null;
  }

  showLife(eco: Eco, dt: number) {
    this.lifeMap.update(eco, dt);
  }

  /** Où une plante peut-elle prendre racine ? */
  readonly site: Site = {
    free: (x, z, tree) => {
      if (Math.hypot(x, z) > WALK_RADIUS - 2 || this.groundAt(x, z) < CLEARING.waterY + (tree ? 0.7 : -0.1)) return false;
      const t = CLEARING.tent;
      if (Math.hypot(x - t.x, z - t.z) < (tree ? 5 : 1.5)) return false;
      return this.fixed.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + (tree ? 1.6 : 0.3));
    },
    shore: (x, z) => {
      const h = this.groundAt(x, z) - CLEARING.waterY;
      return h > -0.3 && h < 0.6 && Math.hypot(x - CLEARING.pond.x, z - CLEARING.pond.z) < 14;
    },
  };

  /** Hauteur où l'on se pose : le sol, ou le dessus d'un rocher si l'on est assez haut. */
  floorAt(x: number, z: number, y: number) {
    let floor = this.groundAt(x, z);
    for (const o of this.obstacles) {
      if (o.top !== undefined && o.top > floor && y >= o.top - 0.35 && Math.hypot(x - o.x, z - o.z) < o.r + 0.1) floor = o.top;
    }
    return floor;
  }

  /** Repousse un cercle hors des obstacles, de l'eau profonde et du bord du monde. */
  resolve(p: THREE.Vector3, radius: number) {
    for (const o of this.obstacles) {
      if (o.top !== undefined && p.y >= o.top - 0.35) continue;
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), min = o.r + radius;
      if (d < min) {
        p.x = o.x + (dx / (d || 1)) * min;
        p.z = o.z + (dz / (d || 1)) * min;
      }
    }
    if (this.groundAt(p.x, p.z) < CLEARING.waterY - 0.45) {
      const dx = p.x - CLEARING.pond.x, dz = p.z - CLEARING.pond.z, d = Math.hypot(dx, dz) || 1;
      for (let i = 0; i < 12 && this.groundAt(p.x, p.z) < CLEARING.waterY - 0.45; i++) {
        p.x += (dx / d) * 0.05;
        p.z += (dz / d) * 0.05;
      }
    }
    const r = Math.hypot(p.x, p.z);
    if (r > WALK_RADIUS) {
      p.x *= WALK_RADIUS / r;
      p.z *= WALK_RADIUS / r;
    }
  }
}
