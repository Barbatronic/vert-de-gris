import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { Rng, between, createRng } from '@shared/rng';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import { GIANTS, Obstacle, PONDS, PYLONS, homeland, toRoad } from './clearing';
import { scatter } from './plants';
import type { Terrain } from './terrain';

const IRON = '#4b4a48', RUST = '#8a4b2c', BARK = '#4d4238', PALE = '#c8cdc8', STRAW = '#c79a45', STRAW_DARK = '#a67c33', EARTH = '#8f7350', PRESS = '#7f5943';

/** Au-delà, la brume et l'horizon cachent tout. */
const SIGHT = 24;

/** Dessus plat d'un tronc cassé : la nuit, quelqu'un s'y pose. */
export interface Snag { x: number; y: number; z: number }

/**
 * Le décor propre à chaque biome, le même dans toutes les parties : cercles de fer et blé sauvage au sud,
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

  private put(geometry: THREE.BufferGeometry, places: { x: number; z: number; turn: number; size: number }[], moss: number, sink = 0, matter: 'ecorce' | 'terre' = 'ecorce') {
    this.land.add(scatter(geometry, styledMaterial({ moss, grain: 0.22, seeThrough: true, stump: true, matter, px: 20 }), places, this.terrain, sink));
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
    // Des bottes de paille, il ne reste que les cercles de fer, sur la bosse de terre qu'elles ont faite en pourrissant.
    const hoop = (b: MeshBuilder, at: [number, number, number], rot: [number, number, number]) => b.add(new THREE.TorusGeometry(1.06, 0.045, 5, 22), RUST, { at, rot });
    const mound = () => new MeshBuilder().ball(1, EARTH, { at: [0, -0.08, 0], scale: [1.3, 0.21, 0.9] }, 2).ball(1, EARTH, { at: [0.75, -0.08, 0.35], rot: [0, 0.6, 0], scale: [0.75, 0.2, 0.55] }, 2).ball(1, EARTH, { at: [-0.7, -0.08, -0.3], rot: [0, -0.4, 0], scale: [0.7, 0.18, 0.6] }, 2);
    // Encore debout, à moitié enfoncés ; ou l'un debout, l'autre tombé.
    const upright = hoop(hoop(mound(), [-0.42, 0.5, 0], [0.05, Math.PI / 2 - 0.12, 0]), [0.5, 0.34, 0.1], [-0.3, Math.PI / 2 + 0.25, 0]).build();
    const fallen = hoop(hoop(mound(), [-0.3, 0.42, 0], [-0.22, Math.PI / 2 + 0.1, 0]), [0.75, 0.13, 0.25], [Math.PI / 2 - 0.16, 0.1, 0]).build();
    // Les places d'avant, pour ne rien poser sur les plantations des parties en cours.
    for (let i = 0; i < 64; i++) rng();
    const list = spots(rng, 'sud', 26, 2.3).map((s) => ({ ...s, turn: rng() * 6.28, size: between(rng, 0.8, 1.12) }));
    this.put(upright, list.filter((_, i) => i % 2), 0, 0, 'terre');
    this.put(fallen, list.filter((_, i) => !(i % 2)), 0, 0, 'terre');
    // On passe à côté des cercles dressés, on enjambe celui qui est tombé.
    list.forEach(({ x, z, turn, size }, i) => {
      for (const at of i % 2 ? [-0.42, 0.5] : [-0.3]) for (const k of [-0.7, 0, 0.7]) {
        const lx = at * size, lz = k * size;
        this.obstacles.push({ x: x + Math.cos(turn) * lx + Math.sin(turn) * lz, z: z - Math.sin(turn) * lx + Math.cos(turn) * lz, r: 0.22 * size });
      }
    });

    // Le blé que personne ne sème plus : des touffes folles, jamais liées.
    const wheat = new MeshBuilder();
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4, r = 0.05 + (i / 17) * 0.3, lean = 0.1 + ((i * 7) % 5) * 0.07, h = 0.72 + ((i * 5) % 7) * 0.09;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, tx = x + Math.cos(a) * lean, tz = z + Math.sin(a) * lean;
      wheat.tube([[x, -0.05, z], [x + (tx - x) * 0.35, h * 0.55, z + (tz - z) * 0.35], [tx, h, tz]], 0.014, i % 3 ? STRAW : STRAW_DARK, 3, 3);
      wheat.ball(0.05, i % 2 ? '#dcb964' : STRAW, { at: [tx + Math.cos(a) * 0.03, h + 0.08, tz + Math.sin(a) * 0.03], rot: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4], scale: [0.7, 2.6, 0.7] }, 0);
    }
    const tufts = spots(rng, 'sud', 34, 1).map((s) => ({ ...s, turn: rng() * 6.28, size: between(rng, 0.8, 1.25) }));

    // La presse qui roulait les bottes : une chambre vide, une roue par terre, le timon dans l'herbe.
    const press = new MeshBuilder();
    press.group({ at: [0, 0.82, 0], rot: [0.1, 0, 0.13] }, () => {
      const around = (a: number, r: number): [number, number, number] => [0, Math.sin(a) * r, Math.cos(a) * r];
      press.cylinder(1.04, 1.04, 0.07, 16, PRESS, { at: [-0.78, 0, 0], rot: [0, 0, Math.PI / 2] }).cylinder(0.3, 0.3, 0.12, 9, RUST, { at: [-0.84, 0, 0], rot: [0, 0, Math.PI / 2] });
      // L'autre flanc a perdu sa tôle : il ne reste que l'armature.
      press.add(new THREE.TorusGeometry(1, 0.055, 5, 18), RUST, { at: [0.78, 0, 0], rot: [0, Math.PI / 2, 0] });
      for (const a of [0.3, 1.35, 2.4]) press.box(0.05, 1.98, 0.09, RUST, { at: [0.78, 0, 0], rot: [a, 0, 0] });
      // Capot crevé, par lames.
      for (const i of [1, 2, 3, 5, 6, 8]) {
        const a = 0.25 + i * 0.36, [, y, z] = around(a, 1.03);
        press.box(1.52, 0.05, 0.36, i % 3 ? PRESS : RUST, { at: [0, y, z], rot: [Math.PI / 2 - a, 0, 0] });
      }
      // Rouleaux.
      for (const a of [3.5, 4.1, 4.7, 5.3, 0.1]) { const [, y, z] = around(a, 0.86); press.cylinder(0.08, 0.08, 1.52, 7, IRON, { at: [0, y, z], rot: [0, 0, Math.PI / 2] }); }
      press.cylinder(0.05, 0.05, 2.5, 6, IRON, { at: [0, -0.42, -0.25], rot: [0, 0, Math.PI / 2] });
      press.add(new THREE.TorusGeometry(0.42, 0.11, 6, 13), IRON, { at: [-1.15, -0.42, -0.25], rot: [0, Math.PI / 2, 0] }).cylinder(0.32, 0.32, 0.08, 9, RUST, { at: [-1.15, -0.42, -0.25], rot: [0, 0, Math.PI / 2] });
      // Ramasseur, avec ses dents.
      press.cylinder(0.11, 0.11, 1.5, 7, RUST, { at: [0, -0.52, 1.18], rot: [0, 0, Math.PI / 2] });
      for (let i = 0; i < 9; i++) if (i !== 3 && i !== 6) press.box(0.025, 0.34, 0.025, IRON, { at: [-0.64 + i * 0.16, -0.42, 1.32], rot: [0.7 + (i % 3) * 0.25, 0, 0] });
    });
    press.tube([[-0.45, 0.6, 0.9], [-0.1, 0.42, 2], [0, 0.05, 3.1]], 0.06, RUST, 6, 5).tube([[0.45, 0.6, 0.9], [0.1, 0.42, 2], [0, 0.05, 3.1]], 0.06, RUST, 6, 5);
    press.group({ at: [1.75, 0.12, -0.5], rot: [Math.PI / 2 - 0.14, 0.1, 0] }, () => void press.add(new THREE.TorusGeometry(0.42, 0.11, 6, 13), IRON).cylinder(0.32, 0.32, 0.08, 9, RUST, { rot: [Math.PI / 2, 0, 0] }));
    const wrecks = spots(rng, 'sud', 2, 3.4, 12, 34).map((s) => ({ ...s, turn: rng() * 6.28, size: 1 }));
    // Le blé pousse au travers.
    for (const { x, z } of wrecks) for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + rng() * 0.5, d = between(rng, 0.5, 1.7);
      tufts.push({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, turn: rng() * 6.28, size: between(rng, 0.7, 1.2) });
    }
    this.land.add(scatter(wheat.build(), styledMaterial({ grain: 0.2, sway: true }), tufts, terrain));
    this.land.add(scatter(press.build(), styledMaterial({ moss: 0.45, grain: 0.22, seeThrough: true, stump: true, matter: 'metal' }), wrecks, terrain, 0.1));
    for (const { x, z, turn } of wrecks) for (const [lx, lz, r] of [[-0.45, -0.3, 0.75], [0.45, -0.3, 0.75], [-0.4, 0.6, 0.7], [0.4, 0.6, 0.7], [0, 2, 0.3]]) {
      this.obstacles.push({ x: x + Math.cos(turn) * lx + Math.sin(turn) * lz, z: z - Math.sin(turn) * lx + Math.cos(turn) * lz, r });
    }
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
