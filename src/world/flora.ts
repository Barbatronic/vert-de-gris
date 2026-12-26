import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '@shared/math';
import { createRng } from '@shared/rng';
import { Eco, HABITS, KINDS, Kind, Plant, SIZE, isTreeKind, thirstOf } from '../gameplay/eco';
import { atmosphere, styledMaterial, swayingShadow } from '../render/atmosphere';
import { treeShape } from './plants';
import { buildGlowStem, buildSpecies, buildTuft, glowBulb } from './species-models';
import type { Terrain } from './terrain';

const HERBS_MAX = 520, TREES_MAX = 90;
const THIRSTY = new THREE.Color('#c79a5c'), WELL = new THREE.Color('#ffffff'), GREY = new THREE.Color('#cfc3b2');
const AT = new THREE.Vector3(), TURN = new THREE.Quaternion(), BEND = new THREE.Quaternion(), AXIS = new THREE.Vector3(), SCALE = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

interface Batch { kind: Kind; body: THREE.InstancedMesh; leaves?: THREE.InstancedMesh; thin?: THREE.InstancedBufferAttribute; bulbs?: THREE.InstancedMesh }

/** Dessine toutes les plantes de l'écosystème. Rien ici n'est du décor : chaque pied existe dans les règles. */
export class Flora {
  readonly group = new THREE.Group();
  private batches: Batch[];
  /** Plante désignée, seule et en blanc : l'image finale en tire un contour. */
  readonly silhouette = new THREE.Scene();
  private traced = new Map<Kind, { group: THREE.Group; meshes: THREE.InstancedMesh[] }>();
  private guest: THREE.Object3D | null = null;

  constructor(private terrain: Terrain, detail: number) {
    const soft = styledMaterial({ foliage: true, flutter: false, grain: 0.05 });
    const wood = styledMaterial({ moss: 0.35, seeThrough: true, sway: true });
    const foliage = styledMaterial({ foliage: true, seeThrough: true, grain: 0.05, thin: true });
    const shadow = swayingShadow();
    const many = (geometry: THREE.BufferGeometry, material: THREE.Material, max: number) => {
      const mesh = new THREE.InstancedMesh(geometry, material, max);
      mesh.count = 0;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.setColorAt(0, WELL);
      this.group.add(mesh);
      return mesh;
    };
    this.batches = KINDS.map((kind) => {
      if (isTreeKind(kind)) {
        const shape = treeShape(kind, createRng(77), detail);
        const thin = new THREE.InstancedBufferAttribute(new Float32Array(TREES_MAX).fill(1), 1);
        shape.leaves.setAttribute('aThin', thin);
        const body = many(shape.wood, wood, TREES_MAX), leaves = many(shape.leaves, foliage, TREES_MAX);
        body.customDepthMaterial = leaves.customDepthMaterial = shadow;
        return { kind, body, leaves, thin };
      }
      if (kind === 'lueur') {
        const bulbs = many(glowBulb(), new THREE.MeshBasicMaterial({ fog: false }), HERBS_MAX);
        bulbs.castShadow = bulbs.receiveShadow = false;
        return { kind, body: many(buildGlowStem(), soft, HERBS_MAX), bulbs };
      }
      return { kind, body: many(kind === 'herbe' ? buildTuft() : buildSpecies(kind, true), soft, HERBS_MAX) };
    });
  }

  /** Désigne une plante, ou un objet quelconque, ou rien. */
  trace(p: Plant | null, object: THREE.Object3D | null = null, thirst = 0) {
    for (const t of this.traced.values()) t.group.visible = false;
    if (object !== this.guest) {
      if (this.guest) this.silhouette.remove(...this.silhouette.children.filter((c) => c.userData.guest));
      this.guest = object;
      if (object) {
        const copy = object.clone(), white = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide, fog: false });
        copy.traverse((o) => o instanceof THREE.Mesh && (o.material = white));
        copy.userData.guest = true;
        this.silhouette.add(copy);
      }
    }
    if (!p) return;
    let view = this.traced.get(p.kind);
    if (!view) {
      const batch = this.batches.find((b) => b.kind === p.kind)!, group = new THREE.Group();
      const lone = (geometry: THREE.BufferGeometry, options: Parameters<typeof styledMaterial>[0]) => {
        const mesh = new THREE.InstancedMesh(geometry, styledMaterial({ ...options, grain: 0, silhouette: true }), 1);
        mesh.frustumCulled = false;
        group.add(mesh);
        return mesh;
      };
      // D'un arbre, on ne cerne que le tronc et ses branches : feuille par feuille, le trait brouillerait tout.
      const tree = !!batch.leaves, meshes = [lone(batch.body.geometry, tree ? { sway: true } : { foliage: true, flutter: false })];
      if (batch.bulbs) meshes.push(lone(batch.bulbs.geometry, { foliage: true, flutter: false }));
      this.silhouette.add(group);
      this.traced.set(p.kind, (view = { group, meshes }));
    }
    const m = this.placeOf(p, thirst);
    view.group.visible = true;
    for (const mesh of view.meshes) {
      mesh.setMatrixAt(0, m);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Copie d'un arbre mort, à faire tomber : son pied est à l'origine du groupe. */
  trunkOf(p: Plant): THREE.Group {
    const { geometry } = this.batches.find((b) => b.kind === p.kind)!.body, group = new THREE.Group();
    const mesh = new THREE.InstancedMesh(geometry, styledMaterial({ moss: 0.35 }), 1), m = this.placeOf(p, 0);
    group.position.setFromMatrixPosition(m);
    mesh.setMatrixAt(0, m.setPosition(0, 0, 0));
    mesh.setColorAt(0, GREY);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return group;
  }

  /** Où et comment une plante se tient. Assoiffée, une fleur penche, de plus en plus. */
  private placeOf(p: Plant, thirst: number, m = new THREE.Matrix4()) {
    const tree = !!HABITS[p.kind].tree, a = p.id * 1.7, bend = tree ? 0 : thirst * 1.02 * smoothstep(0.15, 0.5, p.g);
    AT.set(p.x, this.terrain.heightAt(p.x, p.z) - (tree ? 0.12 : 0), p.z);
    TURN.setFromAxisAngle(UP, (p.id * 2.399) % 6.283);
    if (bend > 0.01) TURN.premultiply(BEND.setFromAxisAngle(AXIS.set(Math.cos(a), 0, Math.sin(a)), bend));
    return m.compose(AT, TURN, SCALE.setScalar(plantSize(p) * (1 - bend * 0.12)));
  }

  /** Remet chaque pied à sa place et à sa taille. À appeler quand l'écosystème a bougé. */
  sync(eco: Eco) {
    const m = new THREE.Matrix4(), color = new THREE.Color();
    const next = new Map<Kind, number>();
    const batchOf = new Map(this.batches.map((b) => [b.kind, b]));
    let leafCount = new Map<Kind, number>();
    for (const p of eco.plants) {
      const batch = batchOf.get(p.kind)!, i = next.get(p.kind) ?? 0, tree = !!HABITS[p.kind].tree;
      if (i >= (tree ? TREES_MAX : HERBS_MAX)) continue;
      next.set(p.kind, i + 1);
      const thirst = thirstOf(eco, p);
      this.placeOf(p, thirst, m);
      batch.body.setMatrixAt(i, m);
      // Une plante qui manque de terre jaunit et penche avant de disparaître.
      color.copy(WELL).lerp(THIRSTY, clamp(thirst * 1.25));
      batch.body.setColorAt(i, p.dead ? GREY : color);
      if (batch.leaves && !p.dead) {
        const k = leafCount.get(p.kind) ?? 0;
        leafCount.set(p.kind, k + 1);
        batch.leaves.setMatrixAt(k, m);
        const wood = p.wood ?? 1;
        batch.leaves.setColorAt(k, color.lerp(THIRSTY, (1 - smoothstep(0.1, 0.6, wood)) * 0.8));
        batch.thin!.setX(k, leafiness(p));
      }
      if (batch.bulbs) {
        batch.bulbs.setMatrixAt(i, m);
        // Sa lumière faiblit avec elle.
        const ready = smoothstep(0.7, 1, p.g) * (1 - thirst * 0.85), night = 0.55 + atmosphere.uNight.value * 0.9;
        batch.bulbs.setColorAt(i, color.setRGB(0.1 + ready * night * 0.75, 0.16 + ready * night * 1.9, 0.1 + ready * night * 1.45));
      }
    }
    for (const { kind, body, leaves, thin, bulbs } of this.batches) {
      const n = next.get(kind) ?? 0;
      show(body, n);
      if (bulbs) show(bulbs, n);
      if (leaves) {
        show(leaves, leafCount.get(kind) ?? 0);
        thin!.needsUpdate = true;
      }
    }
  }
}

/** Part de feuilles encore en place. */
const leafiness = (p: Plant) => lerp(0.12, 1, smoothstep(0, 0.9, p.wood ?? 1));

function show(mesh: THREE.InstancedMesh, count: number) {
  mesh.count = count;
  mesh.visible = count > 0;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/** Échelle d'un pied selon sa croissance. */
export function plantSize(p: Plant) {
  if (HABITS[p.kind].tree) return lerp(0.1, 1.12, Math.min(1.1, p.g));
  return (p.kind === 'quenouille' ? 1 : 1.45) * lerp(0.16, 1, Math.sqrt(Math.min(1, p.g)));
}

/** Vie du sol envoyée à la carte graphique : elle colore la terre, l'herbe et la poussière. */
export class LifeMap {
  private shown = new Float32Array(SIZE * SIZE);
  private bytes = new Uint8Array(SIZE * SIZE * 4);
  private texture = new THREE.DataTexture(this.bytes, SIZE, SIZE);
  private started = false;

  constructor() {
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    atmosphere.uLife.value = this.texture;
  }

  update(eco: Eco, dt: number) {
    const k = this.started ? 1 - Math.exp(-1.4 * dt) : 1;
    this.started = true;
    for (let i = 0; i < this.shown.length; i++) {
      this.shown[i] += (eco.life[i] - this.shown[i]) * k;
      this.bytes[i * 4] = this.shown[i] * 255;
    }
    this.texture.needsUpdate = true;
  }
}
