import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '@shared/math';
import { createRng } from '@shared/rng';
import { CELL, Eco, HABITS, KINDS, Kind, Plant, SIZE, isTreeKind, thirstOf } from '../gameplay/eco';
import { atmosphere, styledMaterial, swayingShadow } from '../render/atmosphere';
import { FRUITS as FRUITS_EACH } from '../gameplay/progress';
import { SHADOW_HALF } from '../render/day-cycle';
import { landingOn } from './landing';
import { thinOut, treeShape } from './plants';
import type { Tree } from '../gameplay/trees';
import { MeshBuilder } from '@shared/mesh-builder';
import { isBush, isMushroom } from '../gameplay/species';
import { buildBerries, buildGlowCap, buildGlowStem, buildSpecies, buildTuft, glowBulb } from './species-models';
import type { Terrain } from './terrain';

const HERBS_MAX = 520, TREES_MAX = 170;
const THIRSTY = new THREE.Color('#c79a5c'), WELL = new THREE.Color('#ffffff'), GREY = new THREE.Color('#cfc3b2'), UNRIPE = new THREE.Color('#6f8f3a'), LOOK = new THREE.Vector3();
const AT = new THREE.Vector3(), TURN = new THREE.Quaternion(), BEND = new THREE.Quaternion(), AXIS = new THREE.Vector3(), SCALE = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

interface Batch { kind: Kind; body: THREE.InstancedMesh; leaves?: THREE.InstancedMesh; thin?: THREE.InstancedBufferAttribute; /** Feuillage allégé, pour les arbres lointains. */ far?: THREE.InstancedMesh; farThin?: THREE.InstancedBufferAttribute; fruits?: THREE.InstancedMesh; bulbs?: THREE.InstancedMesh }

/** Dessine toutes les plantes de l'écosystème. Rien ici n'est du décor : chaque pied existe dans les règles. */
export class Flora {
  readonly group = new THREE.Group();
  private batches: Batch[];
  /** Plante désignée, seule et en blanc : l'image finale en tire un contour. */
  readonly silhouette = new THREE.Scene();
  private traced = new Map<Kind, { group: THREE.Group; meshes: THREE.InstancedMesh[] }>();
  private guest: THREE.Object3D | null = null;
  private dirty = true;
  /** Plantes visibles, triées : d'abord celles dont l'ombre compte, puis du plus proche au plus loin. */
  private shown: { p: Plant; far: number; casts: boolean }[] = [];
  private seen = { dir: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0 };

  constructor(private terrain: Terrain, detail: number) {
    const soft = styledMaterial({ foliage: true, flutter: false, grain: 0.05 });
    const wood = styledMaterial({ moss: 0.35, seeThrough: true, sway: true, stump: true, matter: 'ecorce', px: 20 });
    const foliage = styledMaterial({ foliage: true, seeThrough: true, grain: 0.05, thin: true, cards: true });
    // Un fruit ne doit pas rester suspendu devant le personnage quand son arbre s'efface.
    const ripe = styledMaterial({ foliage: true, flutter: false, grain: 0.05, seeThrough: true });
    const shadow = swayingShadow(), leafShadow = swayingShadow(true);
    const many = (geometry: THREE.BufferGeometry, material: THREE.Material, max: number) => {
      const mesh = new THREE.InstancedMesh(geometry, material, max);
      mesh.count = 0;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.setColorAt(0, WELL);
      onlyNearShadows(mesh);
      this.group.add(mesh);
      return mesh;
    };
    this.batches = KINDS.map((kind) => {
      if (isTreeKind(kind)) {
        const shape = treeShape(kind, createRng(77), detail);
        const thin = new THREE.InstancedBufferAttribute(new Float32Array(TREES_MAX).fill(1), 1);
        shape.leaves.setAttribute('aThin', thin);
        const body = many(shape.wood, wood, TREES_MAX), leaves = many(shape.leaves, foliage, TREES_MAX);
        body.customDepthMaterial = shadow;
        leaves.customDepthMaterial = leafShadow;
        const thinned = thinOut(shape.leaves), farThin = new THREE.InstancedBufferAttribute(new Float32Array(TREES_MAX).fill(1), 1);
        thinned.setAttribute('aThin', farThin);
        const far = many(thinned, foliage, TREES_MAX), fruits = many(hang(FRUITS[kind], shape.leaves), ripe, TREES_MAX);
        far.castShadow = fruits.castShadow = false;
        return { kind, body, leaves, thin, far, farThin, fruits };
      }
      if (kind === 'lueur') {
        const bulbs = many(glowBulb(), new THREE.MeshBasicMaterial({ fog: false }), HERBS_MAX);
        bulbs.castShadow = bulbs.receiveShadow = false;
        return { kind, body: many(buildGlowStem(), soft, HERBS_MAX), bulbs };
      }
      if (isBush(kind)) {
        const fruits = many(buildBerries(kind), soft, HERBS_MAX);
        fruits.castShadow = false;
        return { kind, body: many(buildSpecies(kind, false), soft, HERBS_MAX), fruits };
      }
      if (kind === 'chantournelle') {
        const bulbs = many(buildGlowCap(), new THREE.MeshBasicMaterial({ fog: false }), 60);
        bulbs.castShadow = bulbs.receiveShadow = false;
        return { kind, body: many(buildSpecies(kind, false), soft, HERBS_MAX), bulbs };
      }
      const body = many(kind === 'herbe' ? buildTuft() : buildSpecies(kind, true), soft, HERBS_MAX);
      // La filasse est partout : son ombre coûterait autant qu'elle, pour presque rien.
      if (kind === 'herbe') body.castShadow = false;
      return { kind, body };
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

  /** Où pendent les fruits de cet arbre, dans le monde. */
  fruitSpots(p: Plant): THREE.Vector3[] {
    const m = this.placeOf(p, 0), { spots } = this.batches.find((b) => b.kind === p.kind)!.fruits!.geometry.userData as { spots: THREE.Vector3[] };
    return spots.map((s) => s.clone().applyMatrix4(m));
  }

  /** Où un insecte se pose sur cette plante, dans le monde. */
  landing(p: Plant): THREE.Vector3 {
    return landingOn(this.batches.find((b) => b.kind === p.kind)!.body.geometry).clone().applyMatrix4(this.placeOf(p, 0));
  }

  /** Copie d'un arbre mort, à faire tomber : son pied est à l'origine du groupe. */
  trunkOf(p: Plant): THREE.Group {
    const { geometry } = this.batches.find((b) => b.kind === p.kind)!.body, group = new THREE.Group();
    const mesh = new THREE.InstancedMesh(geometry, styledMaterial({ moss: 0.35, matter: 'ecorce', px: 20 }), 1), m = this.placeOf(p, 0);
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
    const tree = !!HABITS[p.kind].tree, a = p.id * 1.7, bend = tree || p.kind === 'olivis' ? 0 : thirst * 1.02 * smoothstep(0.15, 0.5, p.g);
    AT.set(p.x, this.terrain.heightAt(p.x, p.z) - (tree ? 0.12 : 0), p.z);
    TURN.setFromAxisAngle(UP, (p.id * 2.399) % 6.283);
    if (bend > 0.01) TURN.premultiply(BEND.setFromAxisAngle(AXIS.set(Math.cos(a), 0, Math.sin(a)), bend));
    return m.compose(AT, TURN, SCALE.setScalar(plantSize(p) * (1 - bend * 0.12)));
  }

  /** L'écosystème a bougé : à redessiner. */
  touch() {
    this.dirty = true;
  }

  /** Redessine si quelque chose a changé, ou si la caméra a tourné ou avancé. */
  refresh(eco: Eco, camera: THREE.PerspectiveCamera, focus: THREE.Vector3, force = false) {
    camera.getWorldDirection(LOOK);
    const { seen } = this;
    if (!force && !this.dirty && seen.dir.dot(LOOK) > 0.9985 && seen.at.distanceToSquared(camera.position) < 1.2 && seen.fov === Math.round(camera.fov)) return;
    this.dirty = false;
    seen.dir.copy(LOOK);
    seen.at.copy(camera.position);
    seen.fov = Math.round(camera.fov);
    this.sync(eco, camera, focus);
  }

  /** Ne garde que ce que la caméra peut voir, et ce dont l'ombre peut entrer dans l'image. */
  private sync(eco: Eco, camera: THREE.PerspectiveCamera, focus: THREE.Vector3) {
    const eye = camera.position, flat = Math.hypot(LOOK.x, LOOK.z) || 1, lx = LOOK.x / flat, lz = LOOK.z / flat;
    // Vue plongeante : l'image couvre un cône plus large au sol.
    const wide = Math.tan((camera.fov * Math.PI) / 360) * Math.max(1, camera.aspect) / Math.max(0.35, flat) + 0.12;
    const m = new THREE.Matrix4(), color = new THREE.Color();
    const next = new Map<Kind, number>();
    const batchOf = new Map(this.batches.map((b) => [b.kind, b]));
    const leafCount = new Map<Kind, number>(), farCount = new Map<Kind, number>(), fruitCount = new Map<Kind, number>();
    const bodyCasts = new Map<Kind, number>(), leafCasts = new Map<Kind, number>(), { shown } = this;
    shown.length = 0;
    for (const p of eco.plants) {
      const tree = !!HABITS[p.kind].tree, dx = p.x - eye.x, dz = p.z - eye.z, along = dx * lx + dz * lz, reach = tree ? 84 : 58;
      if (Math.hypot(p.x - focus.x, p.z - focus.z) > (tree ? 16 : 5) && (along < -2 || along > reach || Math.abs(dx * lz - dz * lx) > along * wide + (tree ? 7 : 2.5))) continue;
      shown.push({ p, far: along, casts: castsInView(p.x - focus.x, p.z - focus.z, tree) });
    }
    shown.sort((a, b) => Number(b.casts) - Number(a.casts) || a.far - b.far);
    for (const { p, far: along, casts } of shown) {
      const tree = !!HABITS[p.kind].tree;
      const batch = batchOf.get(p.kind)!, i = next.get(p.kind) ?? 0;
      if (i >= (tree ? TREES_MAX : HERBS_MAX)) continue;
      next.set(p.kind, i + 1);
      if (casts) bodyCasts.set(p.kind, i + 1);
      const thirst = thirstOf(eco, p);
      this.placeOf(p, thirst, m);
      batch.body.setMatrixAt(i, m);
      // Une plante qui manque de terre jaunit et penche avant de disparaître.
      color.copy(WELL).lerp(THIRSTY, clamp(thirst * 1.25));
      batch.body.setColorAt(i, p.dead ? GREY : color);
      if (batch.leaves && !p.dead) {
        const far = along > 34 && Math.hypot(p.x - focus.x, p.z - focus.z) > 22, counts = far ? farCount : leafCount, leaves = far ? batch.far! : batch.leaves;
        const k = counts.get(p.kind) ?? 0;
        counts.set(p.kind, k + 1);
        if (casts && !far) leafCasts.set(p.kind, k + 1);
        leaves.setMatrixAt(k, m);
        const wood = p.wood ?? 1;
        leaves.setColorAt(k, color.lerp(THIRSTY, (1 - smoothstep(0.1, 0.6, wood)) * 0.8));
        (far ? batch.farThin! : batch.thin!).setX(k, leafiness(p));
        if ((p.fruit ?? 0) > 0.25 && !far) {
          const f = fruitCount.get(p.kind) ?? 0;
          fruitCount.set(p.kind, f + 1);
          batch.fruits!.setMatrixAt(f, m);
          // Vert d'abord, puis sa vraie couleur : mûr, on peut le cueillir.
          batch.fruits!.setColorAt(f, color.copy(UNRIPE).lerp(WELL, smoothstep(0.5, 1, p.fruit!)));
        }
      }
      if (batch.fruits && !tree && (p.fruit ?? 0) > 0.25) {
        const f = fruitCount.get(p.kind) ?? 0;
        fruitCount.set(p.kind, f + 1);
        batch.fruits.setMatrixAt(f, m);
        batch.fruits.setColorAt(f, color.copy(UNRIPE).lerp(WELL, smoothstep(0.5, 1, p.fruit!)));
      }
      if (batch.bulbs && kindGlows(p.kind)) {
        batch.bulbs.setMatrixAt(i, m);
        const lit = smoothstep(0.6, 1, p.g) * (0.12 + atmosphere.uNight.value * 1.5);
        batch.bulbs.setColorAt(i, color.setRGB(0.5 + lit * 1.7, 0.3 + lit * 1.02, 0.08 + lit * 0.3));
      } else if (batch.bulbs) {
        batch.bulbs.setMatrixAt(i, m);
        // Sa lumière faiblit avec elle.
        const ready = smoothstep(0.7, 1, p.g) * (1 - thirst * 0.85), night = 0.55 + atmosphere.uNight.value * 0.9;
        batch.bulbs.setColorAt(i, color.setRGB(0.1 + ready * night * 0.75, 0.16 + ready * night * 1.9, 0.1 + ready * night * 1.45));
      }
    }
    for (const { kind, body, leaves, thin, bulbs, far, farThin, fruits } of this.batches) {
      const n = next.get(kind) ?? 0;
      show(body, n);
      body.userData.casts = bodyCasts.get(kind) ?? 0;
      if (bulbs) show(bulbs, n);
      if (leaves) {
        show(leaves, leafCount.get(kind) ?? 0);
        leaves.userData.casts = leafCasts.get(kind) ?? 0;
        thin!.needsUpdate = true;
        show(far!, farCount.get(kind) ?? 0);
        farThin!.needsUpdate = true;
      }
      if (fruits) show(fruits, fruitCount.get(kind) ?? 0);
    }
  }
}

/** Fruits de chaque arbre : couleur, et proportions. */
const FRUITS: Record<Tree, [string, number, number]> = { tolier: ['#c8642e', 1, 1], ambrier: ['#f0c23a', 0.85, 1.35], blancfut: ['#a9dbe2', 1.1, 0.8], veilleur: ['#8a5a86', 0.9, 1.3] };

/** Les fruits tiennent au bord du feuillage, à mi-hauteur : la caméra regarde d'en haut, dessous on ne les verrait pas. */
function hang([color, wide, tall]: [string, number, number], leaves: THREE.BufferGeometry) {
  const p = leaves.attributes.position as THREE.BufferAttribute, tufts: THREE.Vector3[] = [];
  // Une feuille, ce sont six sommets ; son milieu est entre le premier et le troisième.
  for (let k = 0; k < p.count; k += 6) tufts.push(new THREE.Vector3().fromBufferAttribute(p, k).add(AT.fromBufferAttribute(p, k + 2)).multiplyScalar(0.5));
  const heights = tufts.map((t) => t.y).sort((a, b) => a - b), at = (share: number) => heights[Math.floor(heights.length * share)];
  const low = at(0.12), high = at(0.5), out = (t: THREE.Vector3) => Math.hypot(t.x, t.z);
  const spots = tufts.filter((t) => t.y > low && t.y < high).map((t) => {
    // Au moins quelques feuilles autour pour le porter, et presque aucune plus à l'extérieur pour le cacher.
    const close = tufts.filter((o) => o !== t && o.distanceTo(t) < 0.5), over = close.filter((o) => out(o) > out(t) + 0.08 || o.y > t.y + 0.3).length;
    return { t, score: Math.min(close.length, 4) * 1.5 - over * 1.4 + out(t) };
  }).sort((a, b) => b.score - a.score);
  const chosen: THREE.Vector3[] = [];
  // De part et d'autre du tronc : il y en a toujours un qu'on voit.
  for (const { t } of spots) if (chosen.length < FRUITS_EACH && chosen.every((c) => c.x * t.x + c.z * t.z < -0.3 * out(c) * out(t))) chosen.push(t);
  const b = new MeshBuilder();
  for (const { x, y, z } of chosen) {
    const r = Math.hypot(x, z), ox = (x / r) * 0.1, oz = (z / r) * 0.1;
    b.ball(0.2, color, { at: [x + ox, y - 0.1, z + oz], scale: [wide, tall, wide] }, 1);
    b.tube([[x - ox * 2, y + 0.16, z - oz * 2], [x, y + 0.2, z], [x + ox, y + 0.05, z + oz]], 0.016, '#5b4531', 4, 4);
  }
  const shape = b.build();
  shape.userData.spots = chosen;
  return shape;
}

/** Part de feuilles encore en place. */
const leafiness = (p: Plant) => lerp(0.12, 1, smoothstep(0, 0.9, p.wood ?? 1));

/** Une ombre hors du cadre d'ombre ne se verrait pas. Le soir, le cadre s'allonge au sol, dans l'axe du soleil. */
function castsInView(dx: number, dz: number, tree: boolean): boolean {
  const { x, y, z } = atmosphere.uSunDir.value, flat = Math.hypot(x, z) || 1, along = (dx * x + dz * z) / flat, aside = (dx * z - dz * x) / flat;
  // De quoi couvrir la plante elle-même, et le chemin parcouru avant le prochain tri.
  const room = SHADOW_HALF + (tree ? 12 : 4);
  // Dans la profondeur, la lumière porte à 65 m de part et d'autre.
  return Math.abs(aside) < room && Math.abs(along) * Math.max(0.05, y) < room && Math.abs(along) * flat < 80;
}

/** Les premières plantes de la liste sont celles dont l'ombre compte : les autres n'entrent pas dans la carte d'ombre. */
function onlyNearShadows(mesh: THREE.InstancedMesh) {
  let all = 0;
  mesh.onBeforeShadow = () => {
    all = mesh.count;
    mesh.count = Math.min(all, (mesh.userData.casts as number | undefined) ?? all);
  };
  mesh.onAfterShadow = () => {
    mesh.count = all;
  };
}

function show(mesh: THREE.InstancedMesh, count: number) {
  mesh.count = count;
  mesh.visible = count > 0;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/** Échelle d'un pied selon sa croissance. */
const kindGlows = (kind: Kind) => kind === 'chantournelle';

export function plantSize(p: Plant) {
  if (isMushroom(p.kind)) return 1.35 * lerp(0.2, 1, Math.min(1, p.g));
  if (HABITS[p.kind].tree) return lerp(0.1, 1.12, Math.min(1.1, p.g));
  return (p.kind === 'quenouille' || p.kind === 'olivis' ? 1 : 1.45) * lerp(0.16, 1, Math.sqrt(Math.min(1, p.g)));
}

/** Vie du sol envoyée à la carte graphique : elle colore la terre, l'herbe et la poussière. */
export class LifeMap {
  private shown = new Float32Array(SIZE * SIZE);
  private bytes = new Uint8Array(SIZE * SIZE * 4);
  private texture = new THREE.DataTexture(this.bytes, SIZE, SIZE);
  private started = false;
  private wait = 0;

  constructor() {
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    atmosphere.uLife.value = this.texture;
  }

  /** Quelque chose peut-il pousser dans ce carré ? Même seuil que le tapis d'herbe, avec une case de marge pour le fondu. */
  living(x: number, z: number, side: number): boolean {
    const from = (at: number) => Math.max(0, Math.floor((at + (SIZE * CELL) / 2) / CELL) - 1), to = (at: number) => Math.min(SIZE - 1, Math.floor((at + side + (SIZE * CELL) / 2) / CELL) + 1);
    for (let j = from(z); j <= to(z); j++) for (let i = from(x); i <= to(x); i++) if (this.bytes[(j * SIZE + i) * 4] > 30) return true;
    return false;
  }

  update(eco: Eco, dt: number) {
    // Le sol change lentement : trois fois par seconde suffisent, et rien du tout quand il est à jour.
    this.wait += dt;
    if (this.started && dt > 0 && this.wait < 0.33) return;
    dt = this.wait;
    this.wait = 0;
    let moved = false;
    const k = this.started ? 1 - Math.exp(-1.4 * dt) : 1;
    this.started = true;
    for (let i = 0; i < this.shown.length; i++) {
      this.shown[i] += (eco.life[i] - this.shown[i]) * k;
      const byte = this.shown[i] * 255 | 0;
      if (byte !== this.bytes[i * 4]) moved = true;
      this.bytes[i * 4] = byte;
    }
    if (moved) this.texture.needsUpdate = true;
  }
}
