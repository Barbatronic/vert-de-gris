import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { Rng, between, createNoise, createRng } from '@shared/rng';
import { styledMaterial } from '../render/atmosphere';
import { CLEARING, GIANTS, PONDS, PYLONS, Obstacle, toRoad } from './clearing';
import type { Tree } from '../gameplay/trees';
import { LeafCloud } from './leaf-cloud';
import { OUTER, northness } from './north';
import { Terrain } from './terrain';

const BARK = '#5b4531', BARK_DARK = '#443628', BIRCH = '#a99b82';

interface TreeShape { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry }

type Vec = [number, number, number];

/** Le tronc et ses racines. Rend le point du tronc à la hauteur `t`, de 0 à 1. */
function trunk(wood: MeshBuilder, rng: Rng, height: number, lean: number, thick: number, bark: string) {
  const leanX = between(rng, -lean, lean), leanZ = between(rng, -lean, lean) * 0.75;
  const at = (t: number): Vec => [leanX * t * t, height * t, leanZ * t * t];
  wood.add(taperedTube([at(0), at(0.35), at(0.7), at(1)], thick, thick * 0.3), bark);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rng(), r = thick / 0.34;
    wood.add(taperedTube([[0, 0.45, 0], [Math.cos(a) * 0.42 * r, 0.12, Math.sin(a) * 0.42 * r], [Math.cos(a) * 0.95 * r, -0.25, Math.sin(a) * 0.95 * r]], 0.17 * r, 0.05), bark);
  }
  return at;
}
const limb = (wood: MeshBuilder, from: Vec, end: Vec, sag: number, thick: number, bark: string) =>
  wood.add(taperedTube([from, [(from[0] + end[0]) / 2, (from[1] + end[1]) / 2 + sag, (from[2] + end[2]) / 2], end], thick, 0.04), bark);

/** Le tôlier : trapu et large, un dôme rond. Ses bras les plus bas retombent presque jusqu'à l'herbe. */
function spreading(rng: Rng, detail: number, tones: string[], bark: string): TreeShape {
  const wood = new MeshBuilder(), leaves = new LeafCloud(rng), height = between(rng, 4.1, 4.6), at = trunk(wood, rng, height, 0.4, 0.44, bark);
  leaves.blob(new THREE.Vector3(...at(1)).setY(height + 0.35), 2.05, Math.round(200 * detail), tones, 0.72);
  for (let i = 0; i < 7; i++) {
    const low = i % 2, from = at(low ? 0.5 : 0.74), a = (i / 7) * Math.PI * 2 + between(rng, -0.2, 0.2), reach = low ? between(rng, 2.3, 2.8) : between(rng, 2, 2.5);
    const end: Vec = [from[0] + Math.cos(a) * reach, low ? between(rng, 2.1, 2.5) : between(rng, 3.5, 4), from[2] + Math.sin(a) * reach];
    limb(wood, from, end, low ? 0.55 : 0.2, 0.17, bark);
    leaves.blob(new THREE.Vector3(...end), low ? 1.3 : 1.5, Math.round((low ? 78 : 88) * detail), tones, 0.75);
  }
  return { wood: wood.build(), leaves: leaves.build() };
}

/** Le laitonnier : un parasol. Un long tronc nu, puis des plateaux de feuilles posés à plat. */
function parasol(rng: Rng, detail: number, tones: string[], bark: string): TreeShape {
  const wood = new MeshBuilder(), leaves = new LeafCloud(rng), height = between(rng, 5.6, 6.1), at = trunk(wood, rng, height, 0.7, 0.3, bark), top = at(1);
  leaves.blob(new THREE.Vector3(top[0], height + 0.65, top[2]), 1.9, Math.round(170 * detail), tones, 0.26);
  for (let i = 0; i < 6; i++) {
    const from = at(between(rng, 0.62, 0.78)), a = (i / 6) * Math.PI * 2 + between(rng, -0.25, 0.25), reach = between(rng, 1.9, 2.7);
    const end: Vec = [from[0] + Math.cos(a) * reach, height + between(rng, -0.25, 0.3), from[2] + Math.sin(a) * reach];
    limb(wood, from, end, -0.3, 0.12, bark);
    leaves.blob(new THREE.Vector3(...end), between(rng, 1.25, 1.5), Math.round(94 * detail), tones, 0.26);
  }
  return { wood: wood.build(), leaves: leaves.build() };
}

/** Le chromeau : une colonne claire et mince, le tronc visible entre ses bouquets. */
function column(rng: Rng, detail: number, tones: string[], bark: string): TreeShape {
  const wood = new MeshBuilder(), leaves = new LeafCloud(rng), height = between(rng, 8, 8.6), at = trunk(wood, rng, height, 0.5, 0.25, bark), rows = 10;
  for (let i = 0; i < rows; i++) {
    const t = 0.27 + (i / rows) * 0.66, from = at(t), a = i * 2.4 + between(rng, -0.3, 0.3), full = Math.sin(Math.PI * Math.min(1, (t - 0.12) * 1.02)), reach = 0.45 + full * 0.55;
    const end: Vec = [from[0] + Math.cos(a) * reach, from[1] + 0.75, from[2] + Math.sin(a) * reach];
    limb(wood, from, end, -0.12, 0.07, bark);
    leaves.blob(new THREE.Vector3(...end), 0.5 + full * 0.42, Math.round((38 + full * 32) * detail), tones, 1.25, 0.42);
  }
  leaves.blob(new THREE.Vector3(...at(1)), 0.55, Math.round(60 * detail), tones, 1.7, 0.42);
  return { wood: wood.build(), leaves: leaves.build() };
}

function conifer(rng: Rng, detail: number): TreeShape {
  const wood = new MeshBuilder(), leaves = new LeafCloud(rng);
  const height = between(rng, 8, 10.5);
  wood.add(taperedTube([[0, -0.2, 0], [0.05, height * 0.5, 0], [0, height, 0]], 0.3, 0.04), BARK_DARK);
  const tones = ['#2f4a2c', '#3c5a30', '#4c6a34'], color = new THREE.Color();
  const rows = 11;
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1), y = height * (0.2 + 0.8 * t), reach = 2.5 * Math.pow(1 - t, 0.8) + 0.25;
    const count = Math.round((14 + (1 - t) * 46) * detail);
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2, d = reach * Math.sqrt(0.1 + rng() * 0.9);
      const dir = new THREE.Vector3(Math.cos(a), -0.4, Math.sin(a)).normalize();
      color.set(tones[Math.floor(rng() * 3)]).multiplyScalar(0.55 + (d / reach) * 0.55);
      leaves.card(new THREE.Vector3(Math.cos(a) * d, y - d * 0.42 + rng() * 0.2, Math.sin(a) * d), dir, between(rng, 0.7, 1.15), color,
        new THREE.Vector3(Math.cos(a), 0.65, Math.sin(a)).normalize());
    }
  }
  return { wood: wood.build(), leaves: leaves.build() };
}

export function taperedTube(points: [number, number, number][], from: number, to: number) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const segments = 5, sides = 6;
  const g = new THREE.TubeGeometry(curve, segments, 1, sides);
  const position = g.attributes.position, center = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    curve.getPointAt(i / segments, center);
    const r = from + (to - from) * (i / segments);
    for (let s = 0; s <= sides; s++) {
      const k = i * (sides + 1) + s;
      p.fromBufferAttribute(position, k).sub(center).multiplyScalar(r).add(center);
      position.setXYZ(k, p.x, p.y, p.z);
    }
  }
  return g;
}

interface Spot { x: number; z: number; y?: number; turn: number; size: number; tilt?: number }

/** Place une forme à de nombreux endroits en un seul appel de rendu. */
export function scatter(geometry: THREE.BufferGeometry, material: THREE.Material, spots: Spot[], terrain: Terrain, sink = 0, cast = true) {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  spots.forEach((s, i) => {
    e.set(s.tilt ?? 0, s.turn, (s.tilt ?? 0) * 0.6);
    m.compose(new THREE.Vector3(s.x, (s.y ?? terrain.heightAt(s.x, s.z)) - sink * s.size, s.z), q.setFromEuler(e), new THREE.Vector3(s.size, s.size, s.size));
    mesh.setMatrixAt(i, m);
  });
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

const KIND_OF: Tree[] = ['tolier', 'ambrier', 'blancfut', 'veilleur'];

/** Forme d'une espèce d'arbre : chacune se reconnaît de loin à sa silhouette (demande de Barbatronic). La même graine donne toujours la même silhouette. */
export function treeShape(tree: Tree, rng: Rng, detail: number): TreeShape {
  switch (KIND_OF.indexOf(tree)) {
    case 0: return spreading(rng, detail, ['#6d7a2c', '#86892f', '#55692a'], BARK);
    case 1: return parasol(rng, detail, ['#a3872f', '#c09a3c', '#8d7a2c'], BARK);
    case 2: return column(rng, detail, ['#7d9048', '#98a45a', '#66803f'], BIRCH);
    default: return conifer(rng, detail);
  }
}

/** Modèle d'un arbre seul, pour le dessiner dans le carnet. */
export function createTree(tree: Tree): THREE.Group {
  const { wood, leaves } = treeShape(tree, createRng(77), 1.4);
  return new THREE.Group().add(new THREE.Mesh(wood, styledMaterial({ matter: 'ecorce', px: 20 })), new THREE.Mesh(leaves, styledMaterial({ foliage: true, cards: true })));
}

/** Rochers : la seule chose que la terre sèche n'a pas perdue. */
export function createRocks(terrain: Terrain, seed: number): { group: THREE.Group; obstacles: Obstacle[] } {
  const rng = createRng(seed ^ 0x51f0), group = new THREE.Group(), obstacles: Obstacle[] = [];
  const inGarden = (x: number, z: number) => Math.hypot(x - CLEARING.garden.x, z - CLEARING.garden.z) < CLEARING.garden.r + 1.6
    || CLEARING.crates.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 3);
  const rockMaterial = styledMaterial({ moss: 0.12, grain: 0.2, matter: 'pierre', px: 22 });
  for (let kind = 0; kind < 2; kind++) {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
    const bump = createNoise(900 + kind);
    for (let i = 0; i < p.count; i++) {
      const k = 0.72 + bump(p.getX(i) * 1.7 + 9, p.getZ(i) * 1.7 + p.getY(i) * 2 + 9) * 0.55;
      p.setXYZ(i, p.getX(i) * k * 1.15, p.getY(i) * k * 0.75, p.getZ(i) * k);
    }
    const rock = new MeshBuilder().add(g, '#7d776a').build();
    const spots: Spot[] = [];
    for (let tries = 0; tries < 400 && spots.length < 34; tries++) {
      const a = rng() * 6.28, r = between(rng, 8, 48), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (northness(x, z) < OUTER + 0.04 || Math.hypot(x - CLEARING.sleeper.x, z - CLEARING.sleeper.z) < 7.5 || inGarden(x, z)) continue;
      if (CLEARING.roads[0].slice(0, 6).some(([px, pz]) => Math.hypot(px - x, pz - z) < 3.4)) continue;
      const size = Math.pow(rng(), 2.2) * 1.5 + 0.22;
      spots.push({ x, z, turn: rng() * 6.28, size, tilt: between(rng, -0.25, 0.25) });
      if (size > 0.5) obstacles.push({ x, z, r: size * 0.95, top: terrain.heightAt(x, z) + size * 0.5 });
    }
    // Au-delà de la clairière, avec ses propres dés : les anciens rochers ne bougent pas.
    const far = createRng((seed ^ 0x2b17) + kind);
    for (let tries = 0; tries < 900 && spots.length < 34 + 62; tries++) {
      const a = far() * 6.28, r = Math.sqrt(between(far, 48 * 48, 91 * 91)), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (northness(x, z) < OUTER + 0.04 || toRoad(x, z) < 3 || GIANTS.some((g) => Math.hypot(x - g.x, z - g.z) < 8) || PONDS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 3) || PYLONS.some((p) => Math.hypot(x - p.x, z - p.z) < 3)) continue;
      const size = Math.pow(far(), 1.9) * 2 + 0.25;
      spots.push({ x, z, turn: far() * 6.28, size, tilt: between(far, -0.25, 0.25) });
      if (size > 0.5) obstacles.push({ x, z, r: size * 0.95, top: terrain.heightAt(x, z) + size * 0.5 });
    }
    group.add(scatter(rock, rockMaterial, spots, terrain, 0.22));
  }

  return { group, obstacles };
}

/** Version lointaine d'un feuillage : une feuille sur trois, plus grande. De loin, on ne voit pas la différence. */
export function thinOut(leaves: THREE.BufferGeometry, keep = 3, grow = 1.62): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), count = leaves.attributes.position.count / 6;
  for (const name of ['position', 'normal', 'color']) {
    const from = leaves.attributes[name] as THREE.BufferAttribute, to: number[] = [], c = [0, 0, 0];
    for (let n = 0; n < count; n += keep) {
      if (name === 'position') for (let k = 0; k < 3; k++) c[k] = (from.array[(n * 6) * 3 + k] + from.array[(n * 6 + 2) * 3 + k]) / 2;
      for (let v = n * 6; v < n * 6 + 6; v++) for (let k = 0; k < 3; k++) {
        const value = from.array[v * 3 + k];
        to.push(name === 'position' ? c[k] + (value - c[k]) * grow : value);
      }
    }
    g.setAttribute(name, new THREE.Float32BufferAttribute(to, 3));
  }
  const cards = leaves.attributes.aCard, uv: number[] = [];
  if (cards) {
    for (let n = 0; n < count; n += keep) uv.push(...Array.from(cards.array.slice(n * 12, n * 12 + 12)));
    g.setAttribute('aCard', new THREE.Float32BufferAttribute(uv, 2));
  }
  return g;
}
