import * as THREE from 'three';
import type { Wall } from '../gameplay/eco';
import { PREVAILING } from '../gameplay/wind';
import type { Topic } from '../gameplay/field-notes';
import { damp, dampAngle } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { Rng, between, createRng } from '@shared/rng';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import { GIANTS, Obstacle, PONDS, PYLONS, homeland, toRoad } from './clearing';
import { inDam } from './dam-place';
import { scatter } from './plants';
import type { Terrain } from './terrain';

const IRON = '#4b4a48', RUST = '#8a4b2c', BARK = '#4d4238', PALE = '#c8cdc8', STRAW = '#c79a45', STRAW_DARK = '#a67c33', EARTH = '#8f7350', PRESS = '#7f5943', CELL = '#22405e', CELL_DULL = '#3a5266';
/** Où était le soleil, le jour où les panneaux se sont arrêtés. */
const LAST_SUN = 0.7;

/** Au-delà, la brume et l'horizon cachent tout. */
const SIGHT = 24;

/** Dessus plat d'un tronc cassé : la nuit, quelqu'un s'y pose. */
export interface Snag { x: number; y: number; z: number }

/** Vestige dont la malle se souvient quand le curseur s'y attarde. De `y` à `y + h`, large de `r`. */
export interface Relic { /** Ce qu'on peut y remettre en route. */ id?: string; topic: Topic; x: number; y: number; z: number; h: number; r: number }

/**
 * Le décor propre à chaque biome, le même dans toutes les parties : cercles de fer, blé sauvage et panneaux solaires au sud,
 * éoliennes et tôles dressées à l'ouest, souches et troncs couchés dans la forêt de l'est.
 */
export class Scenery {
  readonly group = new THREE.Group();
  readonly obstacles: Obstacle[] = [];
  readonly snags: Snag[] = [];
  readonly relics: Relic[] = [];
  /** Les tôles de l'ouest : on est à l'abri derrière. */
  readonly walls: Wall[] = [];
  /** Un groupe par biome : on ne dessine que celui où l'on est. */
  private lands = new Map<string, THREE.Group>();
  /** `base` : de combien l'éolienne est déjà tournée sur son pied. `spin` : vitesse de la roue. */
  private rotors: { mesh: THREE.Object3D; head: THREE.Object3D; base: number; seed: number; speed: number; spin: number; lamp: THREE.MeshBasicMaterial }[] = [];

  /** Les panneaux : leur sable, et où ils se tiennent une fois redressés. */
  private panels: { head: THREE.Mesh; dust: THREE.Mesh; fallen: boolean; props: Obstacle[]; y: number; x: number; z: number; clean: number }[] = [];
  private fixed: readonly string[] = [];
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
    // Rien dans le lac du barrage ; les autres gardent leur place d'avant.
    const rng = createRng(911), { terrain } = this, dry = (s: { x: number; z: number }) => !inDam(s.x, s.z, 1.6);
    // Troncs cassés net, à hauteur de regard, avec un plateau d'échardes.
    const snag = new MeshBuilder().cylinder(0.3, 0.46, 3, 7, BARK, { at: [0, 1.4, 0] }).cylinder(0.24, 0.3, 0.1, 7, '#a08a62', { at: [0, 2.93, 0] });
    for (let i = 0; i < 6; i++) snag.cylinder(0, 0.07, 0.35 + (i % 3) * 0.16, 3, BARK, { at: [Math.cos(i * 1.1 + 2) * 0.25, 3.02, Math.sin(i * 1.1 + 2) * 0.25] });
    for (let i = 0; i < 4; i++) snag.tube([[Math.cos(i * 1.57) * 0.3, 0.5, Math.sin(i * 1.57) * 0.3], [Math.cos(i * 1.57) * 0.62, 0.08, Math.sin(i * 1.57) * 0.62], [Math.cos(i * 1.57) * 0.95, -0.15, Math.sin(i * 1.57) * 0.95]], 0.12, BARK, 4, 4);
    snag.tube([[0.2, 2, 0], [0.7, 2.25, 0.1], [0.95, 2.6, 0.1]], 0.06, BARK, 4, 4);
    const tall = spots(rng, 'est', 24, 1.5).map((s) => ({ ...s, turn: rng() * 6.28, size: between(rng, 0.75, 1.2) })).filter(dry);
    this.put(snag.build(), tall, 1);
    for (const { x, z, size } of tall) {
      this.obstacles.push({ x, z, r: 0.42 * size });
      this.snags.push({ x, z, y: terrain.heightAt(x, z) + 2.98 * size });
    }

    // Souches : on peut monter dessus.
    const stump = new MeshBuilder().cylinder(0.42, 0.55, 0.62, 9, BARK, { at: [0, 0.2, 0] }).cylinder(0.36, 0.36, 0.03, 9, '#a08a62', { at: [0, 0.52, 0] }).cylinder(0.2, 0.2, 0.035, 8, '#7d6a48', { at: [0, 0.525, 0] });
    for (let i = 0; i < 5; i++) stump.tube([[Math.cos(i * 1.26) * 0.4, 0.2, Math.sin(i * 1.26) * 0.4], [Math.cos(i * 1.26) * 0.8, -0.02, Math.sin(i * 1.26) * 0.8], [Math.cos(i * 1.26) * 1.05, -0.2, Math.sin(i * 1.26) * 1.05]], 0.1, BARK, 4, 4);
    const low = spots(rng, 'est', 40, 0.9).map((s) => ({ ...s, turn: rng() * 6.28, size: between(rng, 0.7, 1.25) })).filter(dry);
    this.put(stump.build(), low, 1);
    for (const { x, z, size } of low) this.obstacles.push({ x, z, r: 0.45 * size, top: terrain.heightAt(x, z) + 0.53 * size });

    // Troncs couchés, à moitié rentrés dans le sol.
    const log = new MeshBuilder().cylinder(0.36, 0.45, 4.6, 8, BARK, { at: [0, 0.26, 0], rot: [0, 0, Math.PI / 2] }).cylinder(0.3, 0.3, 0.04, 8, '#a08a62', { at: [-2.31, 0.26, 0], rot: [0, 0, Math.PI / 2] });
    log.tube([[0.8, 0.5, 0.1], [0.9, 1, 0.3], [1.3, 1.35, 0.4]], 0.07, BARK, 4, 4).tube([[-0.9, 0.4, -0.2], [-1, 0.7, -0.6], [-1.3, 0.85, -0.9]], 0.06, BARK, 4, 4);
    const down = spots(rng, 'est', 17, 2.4).map((s) => ({ ...s, turn: rng() * 6.28, size: between(rng, 0.85, 1.2) })).filter(dry);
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
    this.solar(spots(rng, 'sud', 3, 4.4, 12, 40), rng);
  }

  /** Panneaux solaires, par rangées de trois : deux regardent là où était le soleil quand tout s'est arrêté, le troisième est tombé (idée de Barbatronic). */
  private solar(centres: { x: number; z: number }[], rng: Rng) {
    const { terrain } = this;
    const post = new MeshBuilder().cylinder(0.42, 0.52, 0.3, 8, '#8d8674', { at: [0, 0.06, 0] }).cylinder(0.08, 0.11, 1.9, 7, IRON, { at: [0, 0.95, 0] }).box(0.24, 0.34, 0.16, RUST, { at: [0, 0.85, 0.12] });
    /** Regarde vers +z. `gone` : cellules perdues, on voit le cadre au travers. */
    const panel = (gone: number[]) => {
      const b = new MeshBuilder().cylinder(0.06, 0.06, 1.5, 6, IRON, { at: [0, 0, -0.08], rot: [0, 0, Math.PI / 2] }).box(0.2, 0.22, 0.2, RUST, { at: [0, -0.02, -0.12] });
      for (const y of [-0.76, 0, 0.76]) b.box(2.5, 0.06, 0.08, PALE, { at: [0, y, 0] });
      for (const x of [-1.22, -0.61, 0, 0.61, 1.22]) b.box(0.05, 1.56, 0.075, PALE, { at: [x, 0, 0] });
      for (let i = 0; i < 8; i++) if (!gone.includes(i)) b.box(0.56, 0.7, 0.03, (i * 5) % 8 < 3 ? CELL_DULL : CELL, { at: [-0.915 + (i % 4) * 0.61, i < 4 ? 0.38 : -0.38, 0.01] });
      // Une cellule brisée garde un éclat dans son coin.
      for (const i of gone) b.box(0.26, 0.2, 0.03, CELL_DULL, { at: [-0.915 + (i % 4) * 0.61 - 0.14, (i < 4 ? 0.38 : -0.38) - 0.24, 0.01], rot: [0, 0, 0.35] });
      return b.build();
    };
    const shapes = [panel([]), panel([6]), panel([1, 7])], metal = styledMaterial({ moss: 0.12, grain: 0.16, matter: 'metal', seeThrough: true });
    const drift = new MeshBuilder();
    for (const [x, y, w, h, a] of [[-0.55, -0.42, 1.25, 0.62, 0.05], [0.5, -0.5, 1.2, 0.5, -0.06], [-0.75, 0.3, 0.75, 0.6, 0.12], [0.2, 0.22, 0.95, 0.5, -0.1], [0.9, 0.4, 0.5, 0.55, 0.08]]) drift.box(w, h, 0.02, x > 0 ? '#a8946c' : '#b39c70', { at: [x, y, 0.035 + Math.abs(a) * 0.05], rot: [0, 0, a] });
    const sand = drift.build(), matt = styledMaterial({ grain: 0.3, matter: 'terre' });
    const posts: { x: number; z: number; turn: number; size: number }[] = [];
    centres.forEach((c, row) => {
      const along = rng() * 6.283, lost = row % 3;
      for (let i = 0; i < 3; i++) {
        const x = c.x + Math.cos(along) * (i - 1) * 3.1, z = c.z + Math.sin(along) * (i - 1) * 3.1, y = terrain.heightAt(x, z), head = new THREE.Mesh(shapes[(row + i) % 3], metal);
        head.castShadow = head.receiveShadow = true;
        head.rotation.order = 'YXZ';
        posts.push({ x, z, turn: rng() * 6.28, size: 1 });
        this.obstacles.push({ x, z, r: 0.42 });
        this.relics.push({ id: `panneau-${this.panels.length}`, topic: 'panneau', x, y, z, h: 2.4, r: 0.9 });
        if (i === lost) {
          // Tombé, il s'appuie contre son poteau.
          const turn = rng() * 6.283, fx = Math.sin(turn), fz = Math.cos(turn);
          head.position.set(x + fx * 0.62, y + 0.66, z + fz * 0.62);
          head.rotation.set(-0.62, turn, 0.13);
          for (const k of [-0.9, -0.3, 0.3, 0.9]) this.obstacles.push({ x: x + fx * 0.8 + fz * k, z: z + fz * 0.8 - fx * k, r: 0.38 });
        } else {
          head.position.set(x, y + 1.98, z);
          head.rotation.set(-between(rng, 0.6, 0.85), LAST_SUN + between(rng, -0.16, 0.16), between(rng, -0.07, 0.07));
        }
        // Le sable s'y est posé, par plaques.
        const dust = new THREE.Mesh(sand, matt);
        dust.receiveShadow = true;
        head.add(dust);
        this.panels.push({ head, dust, fallen: i === lost, props: i === lost ? this.obstacles.slice(-4) : [], x, y, z, clean: 0 });
        this.land.add(head);
      }
    });
    this.land.add(scatter(post.build(), metal, posts, terrain));
  }

  private moor(spots: (rng: Rng, biome: string, count: number, room: number, near?: number, far?: number) => { x: number; z: number }[]) {
    const rng = createRng(933), { terrain } = this;
    // Tôles dressées par le vent, plantées de travers comme des pierres levées.
    const slab = new MeshBuilder().box(0.95, 2.5, 0.16, PALE, { at: [0, 1, 0], rot: [0.1, 0, 0.12] }).box(0.8, 0.5, 0.19, RUST, { at: [0.02, 0.35, 0], rot: [0.1, 0, 0.12] });
    for (let i = 0; i < 4; i++) slab.cylinder(0.04, 0.04, 0.24, 5, IRON, { at: [-0.32 + (i % 2) * 0.62 - 0.12, 0.8 + Math.floor(i / 2) * 1.05, 0.05], rot: [Math.PI / 2, 0, 0] });
    const list = spots(rng, 'ouest', 30, 1.6).map((s) => ({ ...s, turn: PREVAILING + Math.PI + between(rng, -0.5, 0.5), size: between(rng, 0.55, 1.35) }));
    this.put(slab.build(), list, 0.25, 0.1);
    for (const { x, z, size } of list) {
      this.obstacles.push({ x, z, r: 0.42 * size });
      this.walls.push({ x, z, size });
      this.relics.push({ topic: 'tole', x, y: terrain.heightAt(x, z), z, h: 2.2 * size, r: 0.55 * size });
    }

    // Vieilles éoliennes. Elles tournent encore, pour personne.
    const mast = new MeshBuilder().cylinder(0.11, 0.24, 7.4, 7, PALE, { at: [0, 3.6, 0] }).cylinder(0.5, 0.62, 0.3, 8, IRON, { at: [0, 0.08, 0] });
    // La tête pivote sur le mât : la dérive, derrière, la tourne face au vent.
    const nacelle = new MeshBuilder().cylinder(0.17, 0.17, 0.2, 7, IRON, { at: [0, -0.2, 0] }).box(0.42, 0.42, 1.15, PALE, { at: [0, 0, -0.12] }).box(0.05, 0.8, 0.7, RUST, { at: [0, 0.15, -0.95] });
    for (let i = 0; i < 5; i++) mast.box(0.34, 0.04, 0.05, RUST, { at: [0, 0.7 + i * 0.42, 0.2] });
    const blades = new MeshBuilder().cylinder(0.16, 0.22, 0.3, 8, IRON, { rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 3; i++) blades.group({ rot: [0, 0, (i / 3) * 6.283] }, () => {
      blades.box(0.32, 2.7, 0.05, PALE, { at: [0.06, 1.45, 0], rot: [0, 0.35, 0] });
      blades.box(0.3, 0.4, 0.055, RUST, { at: [0.06, 2.62, 0], rot: [0, 0.35, 0] });
    });
    const tower = mast.build(), rotor = blades.build(), top = nacelle.build(), metal = styledMaterial({ moss: 0.2, grain: 0.2, matter: 'metal', seeThrough: true });
    for (const { x, z } of spots(rng, 'ouest', 8, 5, 12, 40)) {
      const size = between(rng, 0.8, 1.15), one = new THREE.Group(), body = new THREE.Mesh(tower, metal), wheel = new THREE.Mesh(rotor, metal), head = new THREE.Mesh(top, metal);
      body.castShadow = wheel.castShadow = head.castShadow = body.receiveShadow = true;
      wheel.position.set(0, 0, 0.62);
      head.position.y = 7.4;
      head.add(wheel);
      one.add(body, head);
      one.position.set(x, terrain.heightAt(x, z) - 0.05, z);
      one.rotation.y = between(rng, -0.25, 0.25);
      head.rotation.y = PREVAILING + Math.PI - one.rotation.y;
      one.scale.setScalar(size);
      this.land.add(one);
      const lamp = new THREE.MeshBasicMaterial({ fog: false }), bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 5), lamp);
      bulb.position.set(0, 0.3, 0.2);
      head.add(bulb);
      this.rotors.push({ lamp, mesh: wheel, head, base: one.rotation.y, seed: x * 0.37 + z * 0.21, speed: between(rng, 0.7, 1.25), spin: 0 });
      this.obstacles.push({ x, z, r: 0.5 * size });
      this.relics.push({ id: `eolienne-${this.rotors.length - 1}`, topic: 'eolienne', x, y: terrain.heightAt(x, z), z, h: 8.4 * size, r: 0.8 });
    }
  }

  update(dt: number, at: { x: number; z: number }) {
    for (const g of GIANTS) {
      const land = this.lands.get(g.id);
      if (land) land.visible = Math.hypot(g.x - at.x, g.z - at.z) < 42 + SIGHT;
    }
    if (this.lands.get('ouest')!.visible) this.turnToWind(dt);
    if (this.lands.get('sud')!.visible) this.turnToSun(dt);
  }

  /** Ce qui marche de nouveau. */
  restore(fixed: readonly string[]): boolean {
    this.fixed = fixed;
    // Redressé, il ne barre plus le passage.
    const up = this.panels.filter((p, i) => p.props.length && fixed.includes(`panneau-${i}`));
    for (const p of up) {
      for (const o of p.props) o.r = -1;
      p.props = [];
    }
    return up.length > 0;
  }

  /** Un panneau essuyé se remet à suivre le soleil (idée de Barbatronic). La nuit, il l'attend du côté où il se lève. */
  private turnToSun(dt: number) {
    const sun = atmosphere.uSunDir.value, night = atmosphere.uNight.value > 0.6, yaw = night ? Math.PI / 2 : Math.atan2(sun.x, sun.z), pitch = night ? -0.35 : -Math.min(1.25, Math.max(0.3, Math.asin(Math.min(1, Math.max(0, sun.y)))));
    this.panels.forEach((p, i) => {
      if (!this.fixed.includes(`panneau-${i}`)) return;
      const { head } = p;
      p.clean = damp(p.clean, 1, 1.4, dt);
      p.dust.scale.setScalar(Math.max(0.001, 1 - p.clean));
      p.dust.visible = p.clean < 0.96;
      if (p.fallen) {
        head.position.x = damp(head.position.x, p.x, 1.6, dt);
        head.position.y = damp(head.position.y, p.y + 1.98, 1.6, dt);
        head.position.z = damp(head.position.z, p.z, 1.6, dt);
      }
      head.rotation.set(damp(head.rotation.x, pitch, 0.8, dt), dampAngle(head.rotation.y, yaw, 0.8, dt), damp(head.rotation.z, 0, 0.8, dt));
    });
  }

  /** Les éoliennes : la dérive tourne la tête face au vent, et la roue suit sa force. */
  private turnToWind(dt: number) {
    const wind = Math.min(3.4, atmosphere.uWind.value), time = atmosphere.uTime.value, way = atmosphere.uWay.value, upwind = Math.atan2(-way.x, -way.y);
    for (const [i, r] of this.rotors.entries()) {
      // Sans graisse, elle peine et accroche. Graissée, elle file, et sa lampe s'allume.
      const free = this.fixed.includes(`eolienne-${i}`), drag = free ? 1.35 : 0.42 + 0.2 * Math.sin(time * 1.3 + r.seed);
      r.lamp.color.setStyle('#ffce6e').multiplyScalar(free ? 0.75 + 0.2 * Math.sin(time * 2.1 + r.seed) : 0.05);
      // Les rafales passent d'une éolienne à l'autre. La tête les cherche, la roue les suit avec son poids.
      const gust = Math.sin(time * 0.31 - r.seed) * 0.6 + Math.sin(time * 0.83 - r.seed * 2.3) * 0.4, veer = Math.sin(time * 0.17 - r.seed) * 0.24 + Math.sin(time * 0.47 - r.seed * 1.7) * 0.1;
      r.head.rotation.y = dampAngle(r.head.rotation.y, upwind - r.base + veer, 0.25 + wind * 0.5, dt);
      r.spin = damp(r.spin, r.speed * wind * drag * (0.85 + gust * 0.3), 0.7, dt);
      r.mesh.rotation.z -= dt * r.spin;
    }
  }
}
