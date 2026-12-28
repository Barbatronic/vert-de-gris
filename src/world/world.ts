import * as THREE from 'three';
import { CLIMB, FREE, PathGrid, WALL } from '@shared/path-grid';
import { Quality } from '../settings';
import { Eco, HABITS, Site } from '../gameplay/eco';
import { createMotes, createShafts, createWater } from './air';
import { CLEARING, GIANTS, Obstacle, PONDS, Pond, pondAt, toRill, underTrough } from './clearing';
import { PIXEL } from '../render/pixel-art';
import { Grass } from './grass';
import { NearObstacles } from './near-obstacles';
import { Flora, LifeMap } from './flora';
import { createRocks } from './plants';
import { PowerLine, Sleeper, createRuins } from './relics';
import { Relic, Scenery, Snag } from './scenery';
import { NorthLand } from './north-land';
import { Dam } from './dam';
import { DAM, inDam } from './dam-place';
import { INNER, inCorridor, keepOut, northness, onRidge } from './north';
import { createSky } from './sky';
import { Threads } from './threads';
import { WaterWheel } from './wheel';
import { createVapour } from './vapour';
import { Terrain, WALK_RADIUS } from './terrain';

/** Rassemble le décor et répond aux questions du jeu : où est le sol, où peut-on passer ? */
export class World {
  readonly group = new THREE.Group();
  readonly terrain: Terrain;
  readonly sleeper: Sleeper;
  /** Tous les géants ; le premier est celui de la maison. */
  readonly giants: Sleeper[];
  /** Celui qui parle, ou à qui l'on parle. */
  speaker: Sleeper;
  readonly power: PowerLine;
  readonly motes: THREE.Points;
  readonly flora: Flora;
  private scenery: Scenery;
  readonly north: NorthLand;
  readonly dam: Dam;
  /** Le Nord est-il ouvert ? Fermé, le vent en barre l'entrée. */
  private northOpen = false;
  /** Première image : ce qui marchait déjà est allumé d'emblée. */
  private fresh = true;
  private threads: Threads;
  readonly wheel: WaterWheel;
  readonly grass: Grass;
  private water: THREE.Mesh[];
  /** Mares remplies. */
  private wet: readonly string[] = ['maison'];
  private lifeMap = new LifeMap();
  /** Ce qui ne bouge pas, puis les troncs, qui poussent et disparaissent. */
  private fixed: Obstacle[];
  private obstacles: Obstacle[];
  private lying: Obstacle[] = [];
  /** Les mêmes, rangés par case. Vidé dès que la liste change. */
  private sorted: NearObstacles | null = null;
  private trunks = '';
  private grid: PathGrid | null = null;
  private ground: PathGrid | null = null;

  constructor(seed: number, quality: Quality) {
    this.terrain = new Terrain(seed);
    this.giants = GIANTS.map((g) => new Sleeper(this.terrain, g));
    this.sleeper = this.speaker = this.giants[0];
    this.power = new PowerLine(this.terrain, this.sleeper.group.localToWorld(new THREE.Vector3(1.1, 6.5, -1.3)), this.giants);
    this.motes = createMotes(quality.motes);
    const rocks = createRocks(this.terrain, seed);
    this.flora = new Flora(this.terrain, quality.leaves);
    const ruins = createRuins(this.terrain);
    this.scenery = new Scenery(this.terrain);
    this.site.walls = this.scenery.walls;
    this.north = new NorthLand(this.terrain, this.sleeper.group.localToWorld(new THREE.Vector3(-1.1, 6.5, -1.3)));
    this.dam = new Dam(this.terrain);
    this.threads = new Threads(this.terrain);
    this.wheel = new WaterWheel(this.terrain);
    this.group.add(this.scenery.group, this.north.group, this.dam.group, this.threads.mesh, this.wheel.group);
    this.obstacles = this.fixed = [...rocks.obstacles, ...this.scenery.obstacles, ...this.north.obstacles, ...this.dam.obstacles, ...ruins.obstacles, ...this.giants.flatMap((g) => g.obstacles)];
    this.group.add(
      createSky(), createVapour(quality.vapour), this.terrain.mesh, (this.grass = new Grass(this.terrain, PIXEL ? Math.round(quality.grass * 1.25) : quality.grass, (x, z, side) => this.lifeMap.living(x, z, side))).group, rocks.group, this.flora.group, ruins.mesh,
      ...this.giants.map((g) => g.group), this.power.group, ...(this.water = createWater(this.terrain)), createShafts(PIXEL ? 0 : quality.shafts), this.motes,
    );
  }

  /** Troncs cassés de la forêt : la chouette s'y pose. */
  get snags(): readonly Snag[] {
    return this.scenery.snags;
  }

  /** Vestiges dont la malle a quelque chose à dire. */
  get relics(): readonly Relic[] {
    return this.scenery.relics;
  }

  /** Ce qui bouge dans le décor. */
  animate(dt: number, at: { x: number; z: number }) {
    this.scenery.update(dt, at);
    this.north.update(dt, at, this.northOpen, this.fresh);
    this.fresh = false;
    this.dam.group.visible = Math.hypot(at.x - DAM.x, at.z - DAM.z) < 52;
  }

  /** Panneaux et éoliennes remis en route. */
  restore(fixed: readonly string[]) {
    if (this.scenery.restore(fixed)) this.sorted = this.grid = null;
  }

  /** Le Nord s'ouvre, ou se referme. */
  openNorth(open: boolean) {
    if (open === this.northOpen) return;
    this.northOpen = open;
    this.grid = this.ground = null;
  }

  /** Part des brins d'herbe à dessiner, de 0 à 1. */
  thinGrass(share: number) {
    this.grass.share = share;
  }

  groundAt(x: number, z: number) {
    return this.terrain.heightAt(x, z);
  }

  /** Carte des passages, préparée au premier clic. */
  get paths(): PathGrid {
    if (!this.grid) {
      // Le relief ne change jamais : on ne le mesure qu'une fois.
      if (!this.ground) (this.ground = new PathGrid(REACH)).fill((x, z) => (beyond(x, z, 0.5) || onRidge(x, z) || (!this.northOpen && northness(x, z) < 1) || this.groundAt(x, z) < CLEARING.waterY - 0.4 ? WALL : FREE));
      this.grid = this.ground.copy();
      for (const o of this.obstacles) {
        // Un rebord bas se franchit sans sauter.
        const step = o.top !== undefined && o.top - this.groundAt(o.x, o.z) < 0.3;
        if (!step) this.grid.mark(o.x, o.z, o.r + 0.34, o.top === undefined ? WALL : CLIMB);
      }
    }
    return this.grid;
  }

  private near(x: number, z: number) {
    return (this.sorted ??= new NearObstacles(this.obstacles)).at(x, z);
  }

  /** Y a-t-il juste devant un rebord qu'on ne peut franchir qu'en sautant ? */
  ledgeAhead(p: THREE.Vector3, dx: number, dz: number): boolean {
    const x = p.x + dx * 0.85, z = p.z + dz * 0.85;
    return this.near(x, z).some((o) => o.top !== undefined && o.top - p.y > 0.34 && o.top - p.y < 1.25 && Math.hypot(x - o.x, z - o.z) < o.r);
  }

  /** Ajoute un obstacle après coup, par exemple une caisse posée par le jeu. */
  block(obstacle: Obstacle) {
    this.fixed.push(obstacle);
    this.sorted = null;
    this.trunks = '';
    this.grid = null;
  }

  /** Troncs couchés : on les contourne, ou on saute dessus. */
  lay(logs: Obstacle[]) {
    this.lying = logs;
    this.trunks = '';
    this.grid = null;
  }

  /** Met le décor en accord avec l'écosystème. */
  grow(eco: Eco) {
    this.flora.touch();
    this.threads.weave(eco);
    const trunks = eco.plants.filter((p) => p.g > 0.3 && (HABITS[p.kind].tree || p.kind === 'olivis'));
    const sign = trunks.map((p) => `${p.id}:${p.g.toFixed(1)}`).join();
    if (sign === this.trunks) return;
    this.trunks = sign;
    this.obstacles = [...this.fixed, ...this.lying, ...trunks.map((p) => ({ x: p.x, z: p.z, r: (p.kind === 'olivis' ? 0.22 : 0.42) * Math.min(1.1, p.g) }))];
    this.sorted = null;
    this.grid = null;
  }

  /** Fait monter l'eau dans les creux dont la terre a reverdi. */
  fill(dt: number, wet: readonly string[]) {
    this.wet = wet;
    this.water.forEach((mesh, i) => {
      const goal = wet.includes(PONDS[i].id) ? CLEARING.waterY : -2.7;
      mesh.position.y = dt ? mesh.position.y + Math.sign(goal - mesh.position.y) * Math.min(Math.abs(goal - mesh.position.y), dt * 0.16) : goal;
      mesh.visible = mesh.position.y > -2.5;
    });
  }

  showLife(eco: Eco, dt: number) {
    this.lifeMap.update(eco, dt);
  }

  /** Où une plante peut-elle prendre racine ? */
  readonly site: Site = {
    free: (x, z, tree) => {
      if (Math.hypot(x, z) > WALK_RADIUS - 2 || northness(x, z) < 1.14 || this.groundAt(x, z) < CLEARING.waterY + (tree ? 0.7 : -0.1)) return false;
      if (underTrough(x, z) || inDam(x, z, tree ? 1.4 : 0.2)) return false;
      if (toRill(x, z) < (tree ? 1.8 : 0.5)) return false;
      const t = CLEARING.tent;
      if (Math.hypot(x - t.x, z - t.z) < (tree ? 5 : 1.5)) return false;
      return this.fixed.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + (tree ? 1.6 : 0.3));
    },
    shore: (x, z) => {
      const h = this.groundAt(x, z) - CLEARING.waterY;
      return h > -0.3 && h < 0.6 && beside(pondAt(x, z), x, z) && this.wet.includes(pondAt(x, z).id);
    },
  };

  /** Hauteur où l'on se pose : le sol, ou le dessus d'un rocher si l'on est assez haut. */
  floorAt(x: number, z: number, y: number) {
    let floor = this.groundAt(x, z);
    for (const o of this.near(x, z)) {
      if (o.top !== undefined && o.top > floor && y >= o.top - 0.35 && Math.hypot(x - o.x, z - o.z) < o.r + 0.1) floor = o.top;
    }
    return floor;
  }

  /** Repousse un cercle hors des obstacles, de l'eau profonde et du bord du monde. */
  resolve(p: THREE.Vector3, radius: number) {
    for (const o of this.near(p.x, p.z)) {
      if (o.top !== undefined && p.y >= o.top - 0.35) continue;
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), min = o.r + radius;
      if (d < min) {
        p.x = o.x + (dx / (d || 1)) * min;
        p.z = o.z + (dz / (d || 1)) * min;
      }
    }
    if (this.groundAt(p.x, p.z) < CLEARING.waterY - 0.45) {
      const pond = pondAt(p.x, p.z), dx = p.x - pond.x, dz = p.z - pond.z, d = Math.hypot(dx, dz) || 1;
      for (let i = 0; i < 12 && this.groundAt(p.x, p.z) < CLEARING.waterY - 0.45; i++) {
        p.x += (dx / d) * 0.05;
        p.z += (dz / d) * 0.05;
      }
    }
    keepOut(p, this.northOpen);
    const r = Math.hypot(p.x, p.z);
    if (r > WALK_RADIUS && northness(p.x, p.z) > INNER + 0.01) {
      p.x *= WALK_RADIUS / r;
      p.z *= WALK_RADIUS / r;
    }
  }
}

/** Demi-côté de la carte des passages : le Nord dépasse du cercle où l'on marche. */
const REACH = 145;
const beyond = (x: number, z: number, room: number) => Math.hypot(x, z) > WALK_RADIUS - room && northness(x, z) > INNER && !inCorridor(x, z);
const beside = (pond: Pond, x: number, z: number) => Math.hypot(x - pond.x, z - pond.z) < pond.r + 8;
