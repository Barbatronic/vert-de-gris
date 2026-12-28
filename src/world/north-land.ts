import * as THREE from 'three';
import { clamp } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { between, createNoise, createRng } from '@shared/rng';
import { styledMaterial } from '../render/atmosphere';
import type { Obstacle } from './clearing';
import { GATE, NORTH } from './north';
import { scatter, treeShape } from './plants';
import type { Terrain } from './terrain';

/** Les sommets, les deux rochers du passage et les sapins sous la neige. */
export class NorthLand {
  readonly group = new THREE.Group();
  readonly obstacles: Obstacle[] = [];

  constructor(terrain: Terrain) {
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

    const firs = treeShape('veilleur', createRng(12), 0.8), spots: { x: number; z: number; turn: number; size: number }[] = [];
    for (let tries = 0; tries < 900 && spots.length < 46; tries++) {
      const a = rng() * 6.283, r = between(rng, 0.5, 0.85), x = NORTH.x + Math.sin(a) * NORTH.rx * r, z = NORTH.z + Math.cos(a) * NORTH.rz * r;
      // Le milieu reste nu : c'est par là qu'on monte.
      if (Math.abs(x - NORTH.x) < 13 || spots.some((s) => Math.hypot(s.x - x, s.z - z) < 3.4)) continue;
      spots.push({ x, z, turn: rng() * 6.28, size: between(rng, 0.55, 1) });
      this.obstacles.push({ x, z, r: 0.45 });
    }
    this.group.add(scatter(firs.wood, styledMaterial({ matter: 'ecorce', px: 20, seeThrough: true }), spots, terrain), scatter(firs.leaves, styledMaterial({ foliage: true, cards: true, seeThrough: true }), spots, terrain));
  }

  /** De loin, on n'en voit que la crête : rien ne sert de dessiner derrière nous. */
  update(at: { x: number; z: number }) {
    this.group.visible = Math.hypot(at.x - NORTH.x, (at.z - NORTH.z) * 0.85) < 84;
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
