import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { Rng, between, createRng } from '@shared/rng';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import { GIANTS, Obstacle, PONDS, PYLONS, homeland, toRoad } from './clearing';
import { scatter } from './plants';
import type { Terrain } from './terrain';

const IRON = '#4b4a48', RUST = '#8a4b2c', BARK = '#4d4238', PALE = '#c8cdc8', STRAW = '#c79a45', STRAW_DARK = '#a67c33';

/** Au-delà, la brume et l'horizon cachent tout. */
const SIGHT = 24;

/** Dessus plat d'un tronc cassé : la nuit, quelqu'un s'y pose. */
export interface Snag { x: number; y: number; z: number }

/**
 * Le décor propre à chaque biome, le même dans toutes les parties : bottes de paille au sud,
 * éoliennes et tôles dressées à l'ouest, souches et troncs couchés dans la forêt de l'est.
 */
export class Scenery {
  readonly group = new THREE.Group();
  readonly obstacles: Obstacle[] = [];
  readonly snags: Snag[] = [];
  /** Un groupe par biome : on ne dessine que celui où l'on est. */
  private lands = new Map<string, THREE.Group>();
  private rotors: { mesh: THREE.Object3D; speed: number }[] = [];

  private land = new THREE.Group();

  constructor(private terrain: Terrain) {
    const taken: { x: number; z: number; r: number }[] = [];
    /** Des places libres dans un biome, loin de la route, de l'eau, des pylônes et du géant. */
    const spots = (rng: Rng, biome: string, count: number, room: number, near = 9, far = 42) => {
      const g = GIANTS.find((q) => q.id === biome)!, list: { x: number; z: number }[] = [];
      for (let tries = 0; list.length < count && tries < count * 60; tries++) {
        const a = rng() * 6.283, r = Math.sqrt(between(rng, near * near, far * far)), x = g.x + Math.cos(a) * r, z = g.z + Math.sin(a) * r;
        if (Math.hypot(x, z) > 97 || homeland(x, z) !== biome || toRoad(x, z) < 1.6 + room) continue;
        if (PONDS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 1.5 + room) || PYLONS.some((p) => Math.hypot(x - p.x, z - p.z) < 1.6 + room)) continue;
        if (taken.some((t) => Math.hypot(x - t.x, z - t.z) < t.r + room)) continue;
        taken.push({ x, z, r: room });
        list.push({ x, z });
      }
      return list;
    };
    for (const [id, build] of [['est', this.forest], ['sud', this.meadow], ['ouest', this.moor]] as const) {
      const land = new THREE.Group();
      this.lands.set(id, land);
      this.group.add((this.land = land));
      build.call(this, spots);
    }
  }

  private put(geometry: THREE.BufferGeometry, places: { x: number; z: number; turn: number; size: number }[], moss: number, sink = 0) {
    this.land.add(scatter(geometry, styledMaterial({ moss, grain: 0.22, seeThrough: true, stump: true, matter: 'ecorce', px: 20 }), places, this.terrain, sink));
  }

  private forest(spots: (rng: Rng, biome: string, count: number, room: number, near?: number, far?: number) => { x: number; z: number }[]) {
    const rng = createRng(911), { terrain } = this;
    // Troncs cassés net, à hauteur de regard, avec un plateau d'échardes.
    const snag = new MeshBuilder().cylinder(0.3, 0.46, 3, 7, BARK, { at: [0, 1.4, 0] }).cylinder(0.24, 0.3, 0.1, 7, '#a08a62', { at: [0, 2.93, 0] });
    for (let i = 0; i < 6; i++) snag.cylinder(0, 0.07, 0.35 + (i % 3) * 0.16, 3, BARK, { at: [Math.cos(i * 1.1 + 2) * 0.25, 3.02, Math.sin(i * 1.1 + 2) * 0.25] });
    for (let i = 0; i < 4; i++) snag.tube([[Math.cos(i * 1.57) * 0.3, 0.5, Math.sin(i * 1.57) * 0.3], [Math.cos(i * 1.57) * 0.62, 0.08, Math.sin(i * 1.57) * 0.62], [Math.cos(i * 1.57) * 0.95, -0.15, Math.sin(i * 1.57) * 0.95]], 0.12, BARK, 4, 4);
    snag.tube([[0.2, 2, 0], [0.7, 2.25, 0.1], [0.95, 2.6, 0.1]], 0.06, BARK, 4, 4);
    const tall = spots(rng, 'est', 24, 1.5).map((s) => ({ ...s, turn: rng() * 6.28, size: between(rng, 0.75, 1.2) }));
    this.put(snag.build(), tall, 1);
    for (const { x, z, size } of tall) {
      this.obstacles.push({ x, z, r: 0.42 * size });
      this.snags.push({ x, z, y: terrain.heightAt(x, z) + 2.98 * size });
    }

    // Souches : on peut monter dessus.
    const stump = new MeshBuilder().cylinder(0.42, 0.55, 0.62, 9, BARK, { at: [0, 0.2, 0] }).cylinder(0.36, 0.36, 0.03, 9, '#a08a62', { at: [0, 0.52, 0] }).cylinder(0.2, 0.2, 0.035, 8, '#7d6a48', { at: [0, 0.525, 0] });
    for (let i = 0; i < 5; i++) stump.tube([[Math.cos(i * 1.26) * 0.4, 0.2, Math.sin(i * 1.26) * 0.4], [Math.cos(i * 1.26) * 0.8, -0.02, Math.sin(i * 1.26) * 0.8], [Math.cos(i * 1.26) * 1.05, -0.2, Math.sin(i * 1.26) * 1.05]], 0.1, BARK, 4, 4);
    const low = spots(rng, 'est', 40, 0.9).map((s) => ({ ...s, turn: rng() * 6.28, size: between(rng, 0.7, 1.25) }));
    this.put(stump.build(), low, 1);
    for (const { x, z, size } of low) this.obstacles.push({ x, z, r: 0.45 * size, top: terrain.heightAt(x, z) + 0.53 * size });

    // Troncs couchés, à moitié rentrés dans le sol.
    const log = new MeshBuilder().cylinder(0.36, 0.45, 4.6, 8, BARK, { at: [0, 0.26, 0], rot: [0, 0, Math.PI / 2] }).cylinder(0.3, 0.3, 0.04, 8, '#a08a62', { at: [-2.31, 0.26, 0], rot: [0, 0, Math.PI / 2] });
    log.tube([[0.8, 0.5, 0.1], [0.9, 1, 0.3], [1.3, 1.35, 0.4]], 0.07, BARK, 4, 4).tube([[-0.9, 0.4, -0.2], [-1, 0.7, -0.6], [-1.3, 0.85, -0.9]], 0.06, BARK, 4, 4);
    const down = spots(rng, 'est', 17, 2.4).map((s) => ({ ...s, turn: rng() * 6.28, size: between(rng, 0.85, 1.2) }));
    this.put(log.build(), down, 1.2);
    for (const { x, z, turn, size } of down) for (const k of [-1.7, -0.85, 0, 0.85, 1.7]) {
      const ox = x + Math.cos(turn) * k * size, oz = z - Math.sin(turn) * k * size;
      this.obstacles.push({ x: ox, z: oz, r: 0.46 * size, top: terrain.heightAt(x, z) + 0.62 * size });
    }
  }

  private meadow(spots: (rng: Rng, biome: string, count: number, room: number, near?: number, far?: number) => { x: number; z: number }[]) {
    const rng = createRng(922), { terrain } = this;
    // Grosses bottes rondes, cerclées de fer, que personne n'est venu chercher.
    const bale = new MeshBuilder().cylinder(1.05, 1.05, 1.5, 14, STRAW, { at: [0, 0.92, 0], rot: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) for (const [r, c] of [[0.86, STRAW_DARK], [0.56, STRAW], [0.28, STRAW_DARK]] as const) bale.cylinder(r, r, 0.03, 12, c, { at: [s * (0.755 + (1 - r) * 0.03), 0.92, 0], rot: [0, 0, Math.PI / 2] });
    for (const x of [-0.45, 0.45]) bale.add(new THREE.TorusGeometry(1.06, 0.03, 4, 18).rotateY(Math.PI / 2), RUST, { at: [x, 0.92, 0] });
    for (let i = 0; i < 16; i++) bale.box(0.02, 0.02, 0.5, '#dcb964', { at: [between(rng, -0.9, 0.9), 0.03 + rng() * 0.04, between(rng, -1.3, 1.3)], rot: [0, rng() * 3, 0] });
    const list = spots(rng, 'sud', 26, 2.3).map((s) => ({ ...s, turn: rng() * 6.28, size: between(rng, 0.8, 1.12) }));
    this.put(bale.build(), list, 0.18, 0.06);
    for (const { x, z, size } of list) this.obstacles.push({ x, z, r: 1.02 * size, top: terrain.heightAt(x, z) + 1.85 * size });
    // Javelles debout : trois gerbes appuyées l'une contre l'autre.
    const sheaf = new MeshBuilder();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.283, r = 0.34 + (i % 3) * 0.05;
      sheaf.tube([[Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * 0.09, 0.62, Math.sin(a) * 0.09], [Math.cos(a) * 0.3, 1.12 + (i % 4) * 0.05, Math.sin(a) * 0.3]], 0.024, i % 2 ? STRAW : '#dcb964', 4, 3);
    }
    sheaf.add(new THREE.TorusGeometry(0.13, 0.035, 4, 9).rotateX(Math.PI / 2), RUST, { at: [0, 0.62, 0] });
    this.put(sheaf.build(), spots(rng, 'sud', 34, 1).map((s) => ({ ...s, turn: rng() * 6.28, size: between(rng, 0.8, 1.2) })), 0);
  }

  private moor(spots: (rng: Rng, biome: string, count: number, room: number, near?: number, far?: number) => { x: number; z: number }[]) {
    const rng = createRng(933), { terrain } = this;
    // Tôles dressées par le vent, plantées de travers comme des pierres levées.
    const slab = new MeshBuilder().box(0.95, 2.5, 0.16, PALE, { at: [0, 1, 0], rot: [0.1, 0, 0.12] }).box(0.8, 0.5, 0.19, RUST, { at: [0.02, 0.35, 0], rot: [0.1, 0, 0.12] });
    for (let i = 0; i < 4; i++) slab.cylinder(0.04, 0.04, 0.24, 5, IRON, { at: [-0.32 + (i % 2) * 0.62 - 0.12, 0.8 + Math.floor(i / 2) * 1.05, 0.05], rot: [Math.PI / 2, 0, 0] });
    const list = spots(rng, 'ouest', 30, 1.6).map((s) => ({ ...s, turn: 0.5 + between(rng, -0.5, 0.5), size: between(rng, 0.55, 1.35) }));
    this.put(slab.build(), list, 0.25, 0.1);
    for (const { x, z, size } of list) this.obstacles.push({ x, z, r: 0.42 * size });

    // Vieilles éoliennes. Elles tournent encore, pour personne.
    const mast = new MeshBuilder().cylinder(0.11, 0.24, 7.4, 7, PALE, { at: [0, 3.6, 0] }).cylinder(0.5, 0.62, 0.3, 8, IRON, { at: [0, 0.08, 0] }).box(0.42, 0.42, 1.15, PALE, { at: [0, 7.4, -0.12] }).box(0.05, 0.8, 0.7, RUST, { at: [0, 7.55, -0.95] });
    for (let i = 0; i < 5; i++) mast.box(0.34, 0.04, 0.05, RUST, { at: [0, 0.7 + i * 0.42, 0.2] });
    const blades = new MeshBuilder().cylinder(0.16, 0.22, 0.3, 8, IRON, { rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 3; i++) blades.group({ rot: [0, 0, (i / 3) * 6.283] }, () => {
      blades.box(0.32, 2.7, 0.05, PALE, { at: [0.06, 1.45, 0], rot: [0, 0.35, 0] });
      blades.box(0.3, 0.4, 0.055, RUST, { at: [0.06, 2.62, 0], rot: [0, 0.35, 0] });
    });
    const tower = mast.build(), rotor = blades.build(), metal = styledMaterial({ moss: 0.2, grain: 0.2, matter: 'metal', seeThrough: true });
    for (const { x, z } of spots(rng, 'ouest', 8, 5, 12, 40)) {
      const size = between(rng, 0.8, 1.15), one = new THREE.Group(), body = new THREE.Mesh(tower, metal), wheel = new THREE.Mesh(rotor, metal);
      body.castShadow = wheel.castShadow = body.receiveShadow = true;
      wheel.position.set(0, 7.4, 0.62);
      one.add(body, wheel);
      one.position.set(x, terrain.heightAt(x, z) - 0.05, z);
      // Face au vent, à peu près.
      one.rotation.y = -1.05 + between(rng, -0.25, 0.25);
      one.scale.setScalar(size);
      this.land.add(one);
      this.rotors.push({ mesh: wheel, speed: between(rng, 0.7, 1.25) });
      this.obstacles.push({ x, z, r: 0.5 * size });
    }
  }

  update(dt: number, at: { x: number; z: number }) {
    for (const g of GIANTS) {
      const land = this.lands.get(g.id);
      if (land) land.visible = Math.hypot(g.x - at.x, g.z - at.z) < 42 + SIGHT;
    }
    if (!this.lands.get('ouest')!.visible) return;
    for (const { mesh, speed } of this.rotors) mesh.rotation.z -= dt * speed * Math.min(3.4, atmosphere.uWind.value) * 0.85;
  }
}
