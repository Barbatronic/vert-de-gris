import * as THREE from 'three';
import { clamp } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { between, createNoise, createRng } from '@shared/rng';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import { haloTexture } from './beacons';
import type { Obstacle } from './clearing';
import { EDELVIS, GATE, HEATERS, LAST, NORTH, NORTH_POLES } from './north';
import { buildPole, insulatorOf, lampOf } from './poles';
import { Sleeper, stretch } from './relics';
import { scatter, treeShape } from './plants';
import type { Terrain } from './terrain';

/** Les sommets, les deux rochers du passage et les sapins sous la neige. */
export class NorthLand {
  readonly group = new THREE.Group();
  readonly obstacles: Obstacle[] = [];

  /** Le dernier géant : il dort sous la neige. */
  readonly last: Sleeper;
  private lamps: { core: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; halo: THREE.Sprite; grille: THREE.MeshBasicMaterial | null }[] = [];
  private wires: THREE.MeshBasicMaterial[] = [];
  /** Le courant, qui court de poteau en poteau : 0 rien, puis un de plus à chaque poteau allumé. */
  private lit = 0;

  /** `home` : où le premier câble part du géant de la maison. */
  constructor(terrain: Terrain, home: THREE.Vector3) {
    const rng = createRng(1957), stone = styledMaterial({ grain: 0.2, matter: 'pierre', px: 18, seeThrough: true });
    // Le pied d'un sommet s'enfonce jusqu'au point le plus bas autour de lui : aucun ne flotte.
    const foot = (x: number, z: number, size: number) => Math.min(...Array.from({ length: 12 }, (_, i) => terrain.heightAt(x + Math.cos(i * 0.524) * 5.4 * size, z + Math.sin(i * 0.524) * 5.4 * size))) - 0.6;
    // Des sommets à facettes, tout le long de la crête.
    for (let kind = 0; kind < 3; kind++) {
      const spots: { x: number; y: number; z: number; turn: number; size: number }[] = [];
      for (let i = kind; i < 78; i += 3) {
        const a = (i / 78) * Math.PI * 2 + between(rng, -0.02, 0.02), r = between(rng, 0.97, 1.09), x = NORTH.x + Math.sin(a) * NORTH.rx * r, z = NORTH.z + Math.cos(a) * NORTH.rz * r;
        const size = between(rng, 0.8, 1.35) * (z < NORTH.z ? 1.25 : 0.92);
        if (z > NORTH.z && Math.abs(x - GATE.x) < 5.6 + size * 2.4) continue;
        spots.push({ x, z, y: foot(x, z, size), turn: rng() * 6.28, size: size * 1.3 });
      }
      this.group.add(scatter(peak(70 + kind), stone, spots, terrain));
    }
    // Les deux rochers qui gardent l'entrée.
    const guard = [-1, 1].map((s) => ({ x: GATE.x + s * 5.3, z: GATE.z + (s > 0 ? 0.6 : -0.4), turn: s * 0.5, size: s > 0 ? 0.8 : 0.88 }));
    this.group.add(scatter(peak(91), stone, guard.map((g) => ({ ...g, y: foot(g.x, g.z, g.size * 0.8) })), terrain));
    for (const g of guard) this.obstacles.push({ x: g.x, z: g.z, r: 2.5 });

    this.last = new Sleeper(terrain, { id: 'nord', ...LAST, tree: 'veilleur', pylon: NORTH_POLES[NORTH_POLES.length - 1].id, paint: '#dfe6f0', meadow: '#8d97a3' });
    this.last.dormant = true;
    this.obstacles.push(...this.last.obstacles);
    this.group.add(this.last.group);
    this.poles(terrain, home);

    const firs = treeShape('veilleur', createRng(12), 0.8), spots: { x: number; z: number; turn: number; size: number }[] = [];
    for (let tries = 0; tries < 900 && spots.length < 46; tries++) {
      const a = rng() * 6.283, r = between(rng, 0.5, 0.85), x = NORTH.x + Math.sin(a) * NORTH.rx * r, z = NORTH.z + Math.cos(a) * NORTH.rz * r;
      // Le milieu reste nu : c'est par là qu'on monte.
      if (Math.abs(x - NORTH.x) < 13 || spots.some((s) => Math.hypot(s.x - x, s.z - z) < 3.4) || EDELVIS.some((s) => Math.hypot(s.x - x, s.z - z) < 2.2)) continue;
      spots.push({ x, z, turn: rng() * 6.28, size: between(rng, 0.55, 1) });
      this.obstacles.push({ x, z, r: 0.45 });
    }
    this.group.add(scatter(firs.wood, styledMaterial({ matter: 'ecorce', px: 20, seeThrough: true }), spots, terrain), scatter(firs.leaves, styledMaterial({ foliage: true, cards: true, seeThrough: true }), spots, terrain));
  }

  /** Les poteaux et leurs câbles, éteints depuis toujours. Au-delà du passage, chacun a un poêle à son pied. */
  private poles(terrain: Terrain, home: THREE.Vector3) {
    const wood = new MeshBuilder(), map = haloTexture(), ball = new THREE.IcosahedronGeometry(0.17, 0), ground = (p: { x: number; z: number }) => terrain.heightAt(p.x, p.z);
    let from = home;
    for (const p of NORTH_POLES) {
      const y = ground(p), at = lampOf(p, y), to = insulatorOf(p, y), wire = stretch(from, to);
      buildPole(wood, p, y);
      this.obstacles.push({ x: p.x, z: p.z, r: p.heat ? 1.15 : 0.95 });
      this.wires.push(wire.material);
      const core = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ fog: false })), halo = new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      core.position.copy(at);
      halo.position.copy(at);
      this.group.add(wire, core, halo);
      let grille: THREE.MeshBasicMaterial | null = null;
      if (p.heat) {
        // Un poêle rond autour du pied : des ailettes, et la braise entre elles.
        wood.cylinder(1.12, 1.2, 0.16, 12, '#2e2f32', { at: [p.x, y + 0.1, p.z] }).cylinder(1.02, 1.12, 0.14, 12, '#74503a', { at: [p.x, y + 0.98, p.z] });
        for (let i = 0; i < 12; i++) wood.box(0.09, 0.78, 0.2, '#4b4a48', { at: [p.x + Math.sin(i * 0.524) * 1.02, y + 0.54, p.z + Math.cos(i * 0.524) * 1.02], rot: [0, i * 0.524, 0] });
        grille = new THREE.MeshBasicMaterial({ fog: false });
        const embers = new THREE.Mesh(new THREE.CylinderGeometry(0.97, 0.97, 0.74, 12, 1, true), grille);
        embers.position.set(p.x, y + 0.54, p.z);
        this.group.add(embers);
      }
      this.lamps.push({ core, halo, grille });
      from = to;
    }
    const end = stretch(from, this.last.socket);
    this.wires.push(end.material);
    this.group.add(end);
    const mesh = new THREE.Mesh(wood.build(), styledMaterial({ moss: 0.35, grain: 0.22 }));
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  /** De loin, on n'en voit que la crête : rien ne sert de dessiner derrière nous. `power` : toute l'énergie est réunie. */
  update(dt: number, at: { x: number; z: number }, power: boolean, now = false) {
    this.group.visible = Math.hypot(at.x - NORTH.x, (at.z - NORTH.z) * 0.85) < 84;
    this.last.group.visible = this.group.visible && Math.hypot(at.x - LAST.x, at.z - LAST.z) < 48;
    // Les lampes s'allument l'une après l'autre, vers le nord. Le dernier fil reste noir : le géant dort encore.
    const all = NORTH_POLES.length;
    this.lit = !power ? 0 : now ? all : Math.min(all, this.lit + dt * 0.9);
    const time = atmosphere.uTime.value, night = atmosphere.uNight.value;
    this.lamps.forEach(({ core, halo, grille }, i) => {
      const on = clamp(this.lit - i), glow = on * (0.94 + 0.06 * Math.sin(time * 2.3 + i * 2));
      core.material.color.setRGB(0.06 + 3.2 * glow, 0.06 + 2.3 * glow, 0.07 + 1.1 * glow);
      halo.material.color.setRGB(3.2 * glow, 2.2 * glow, glow).multiplyScalar(0.34 + night * 0.12);
      halo.visible = on > 0.01;
      halo.scale.setScalar(4.6 + night);
      grille?.color.setRGB(0.03 + 2.6 * glow, 0.03 + 0.85 * glow, 0.03 + 0.16 * glow);
      const heater = HEATERS.indexOf(NORTH_POLES[i]);
      if (heater >= 0) atmosphere.uHeat.value[heater].set(NORTH_POLES[i].x, NORTH_POLES[i].z, on);
      this.wires[i].color.setRGB(0.08 + 0.75 * glow, 0.07 + 0.42 * glow, 0.07 + 0.12 * glow);
    });
    this.wires[all].color.setRGB(0.08, 0.07, 0.07);
    if (this.last.group.visible) this.last.update(time, dt, 0);
  }
}

/** Un sommet : un cône mal taillé, aux arêtes franches. */
function peak(seed: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(4.6, 11, 8, 5), p = g.attributes.position, bump = createNoise(seed);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = clamp((y + 5.5) / 11), a = Math.atan2(z, x);
    // Le même point de la couture reçoit le même décalage.
    const k = 0.72 + bump(Math.cos(a) * 1.6 + 9, Math.sin(a) * 1.6 + up * 3.1 + 9) * 0.62;
    p.setXYZ(i, x * k + up * up * (bump(seed, 3) - 0.5) * 3, y + 5.5 + (bump(Math.cos(a) * 2 + 4, Math.sin(a) * 2 + 4) - 0.5) * 1.6 * Math.sin(up * 3.14), z * k);
  }
  return new MeshBuilder().add(g, '#6d7079').build();
}
