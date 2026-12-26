import * as THREE from 'three';
import { clamp, damp, dampAngle } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { styledMaterial } from '../render/atmosphere';
import { World } from '../world/world';
import type { Plant } from './eco';
import { PARTS, Part, Progress, isRepaired, needsWater, parchedNear, soak } from './progress';
import { Puffs, createPart } from './things';

/** Jusqu'où il s'éloigne du jardin pour une fleur, en mètres : assez court pour ne jamais finir dans l'étang. */
const REACH = 12;
const PAINT = '#6f8f86', DARK = '#33363a', RUST = '#7f5238', CREAM = '#cdbf98';

/** L'arroseur : petit robot en panne au bord du champ. Trois pièces, et il arrose les buttes, puis les fleurs alentour qui ont soif. */
export class Waterer {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private parts = new Map<Part, THREE.Mesh>();
  private eye = new THREE.MeshBasicMaterial({ fog: false });
  private awake = 0;
  private facing = -0.6;
  /** Il vient de sauver cette fleur de la soif. */
  onSave: (plant: Plant) => void = () => {};
  private job = -1;
  /** Fleur sauvage qu'il va arroser, quand les buttes vont bien. */
  private wild: Plant | null = null;
  private rounds = 0;
  private home: { x: number; z: number };
  private pouring = 0;
  private roll = 0;
  private spout = new THREE.Object3D();

  constructor(private world: World, private puffs: Puffs, private beds: THREE.Vector3[], x: number, z: number) {
    this.home = { x, z };
    const b = new MeshBuilder();
    b.cylinder(0.34, 0.38, 0.6, 9, PAINT, { at: [0, 0.62, 0] });
    b.cylinder(0.36, 0.36, 0.07, 9, CREAM, { at: [0, 0.83, 0] });
    b.cylinder(0.2, 0.34, 0.12, 9, DARK, { at: [0, 0.98, 0] });
    b.tube([[0, 0.5, 0.32], [0, 0.62, 0.62], [0, 0.95, 0.85]], 0.055, PAINT, 8, 6);
    b.cylinder(0.14, 0.05, 0.1, 7, RUST, { at: [0, 0.99, 0.88], rot: [0.75, 0, 0] });
    b.tube([[0, 0.95, -0.2], [0, 1.2, -0.42], [0, 0.85, -0.6], [0, 0.45, -0.38]], 0.04, DARK, 10, 5);
    b.cylinder(0.12, 0.12, 0.06, 8, DARK, { at: [0, 0.74, 0.35], rot: [Math.PI / 2, 0, 0] });
    b.box(0.06, 0.34, 0.1, DARK, { at: [-0.13, 0.27, 0] }).box(0.06, 0.34, 0.1, DARK, { at: [0.13, 0.27, 0] });
    b.cylinder(0.1, 0.1, 0.05, 7, DARK, { at: [0.38, 0.6, 0], rot: [0, 0, Math.PI / 2] });
    const mesh = new THREE.Mesh(b.build(), styledMaterial({ moss: 0.55, grain: 0.2 }));
    mesh.castShadow = mesh.receiveShadow = true;
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.085, 8), this.eye);
    eye.position.set(0, 0.74, 0.385);
    this.spout.position.set(0, 0.95, 0.98);
    this.body.add(mesh, eye, this.spout);

    // Chaque pièce manquante a son emplacement vide bien visible.
    for (const part of PARTS) {
      const piece = createPart(part);
      if (part === 'roue') piece.position.set(0, 0.3, 0), (piece.rotation.y = Math.PI / 2);
      if (part === 'engrenage') piece.position.set(0.44, 0.6, 0), (piece.rotation.y = Math.PI / 2);
      if (part === 'bobine') piece.position.set(0, 1.25, 0);
      this.parts.set(part, piece);
      this.body.add(piece);
    }
    this.group.add(this.body);
    this.group.position.set(x, world.groundAt(x, z), z);
  }

  /** Le champ a changé : il cherchera une autre pousse. */
  forget() {
    this.job = -1;
    this.wild = null;
    this.pouring = 0;
  }

  get position() {
    return this.group.position;
  }

  /** `rushed` : le temps file, il a fait tout son tour. */
  update(dt: number, time: number, progress: Progress, rushed = false) {
    for (const [part, mesh] of this.parts) mesh.visible = progress.fitted.includes(part);
    const repaired = isRepaired(progress);
    this.awake = damp(this.awake, repaired ? 1 : 0, 1.6, dt);

    let speed = 0;
    if (repaired && rushed) {
      this.forget();
      for (const bed of progress.beds) if (bed.growth !== null) bed.water = Math.max(bed.water, 0.6);
      if ((this.rounds -= dt) <= 0) {
        this.rounds = 0.5;
        for (const w of parchedNear(progress, this.home.x, this.home.z, REACH)) soak(progress, w);
      }
    } else if (repaired && this.awake > 0.85) speed = this.work(dt, progress);

    // En panne, il est affalé dans l'herbe ; réparé, il se tient en équilibre sur sa roue.
    const slump = 1 - this.awake;
    const wobble = Math.sin(time * 2.6) * 0.035 * this.awake;
    this.body.rotation.set(slump * 0.42 + speed * 0.1 + clamp(this.pouring) * 0.3, 0, slump * 0.5 + wobble);
    this.body.position.y = -slump * 0.24 + Math.abs(Math.sin(time * 5)) * 0.02 * clamp(speed);
    this.position.y = damp(this.position.y, this.world.groundAt(this.position.x, this.position.z), 14, dt);
    this.group.rotation.y = this.facing;
    this.roll += speed * dt * 3.2;
    this.parts.get('roue')!.rotation.set(0, Math.PI / 2, -this.roll);
    this.parts.get('engrenage')!.rotation.set(0, Math.PI / 2, time * 1.4 * this.awake);
    const power = this.awake * (Math.sin(time * 0.9) > -0.97 ? 1 : 0.1);
    this.eye.color.setRGB(0.05 + power * 1.0, 0.05 + power * 1.5, 0.05 + power * 1.2);
  }

  /** Va vers la butte sèche la plus proche ; quand toutes vont bien, vers une fleur qui a soif. */
  private work(dt: number, progress: Progress): number {
    const bed = progress.beds[this.job];
    if (this.pouring > 0) {
      this.pouring -= dt;
      if (bed) bed.water = clamp(bed.water + dt * 0.7);
      if (Math.random() < dt * 34) {
        this.puffs.emit(this.spout.getWorldPosition(new THREE.Vector3()), '#a8d4e0', 1, { size: 0.045, spread: 0.45, up: 0.3, gravity: 7, life: 0.5 });
      }
      if (this.pouring <= 0) {
        if (this.wild) {
          soak(progress, this.wild);
          this.onSave(this.wild);
        }
        this.job = -1;
        this.wild = null;
      }
      return 0;
    }
    if (!bed || !needsWater(bed)) this.job = this.closest(progress.beds.map((b) => (needsWater(b) ? b : null)));
    if (this.job >= 0) this.wild = null;
    else if (!this.wild || !progress.eco.plants.includes(this.wild)) {
      // Chercher les fleurs assoiffées coûte un peu : une fois par seconde suffit.
      if ((this.rounds -= dt) > 0) return 0;
      this.rounds = 1;
      const thirsty = parchedNear(progress, this.home.x, this.home.z, REACH);
      this.wild = thirsty[this.closest(thirsty)] ?? null;
    }
    const target = this.job >= 0 ? this.beds[this.job] : this.wild;
    if (!target) return 0;
    const dx = target.x - this.position.x, dz = target.z - this.position.z, d = Math.hypot(dx, dz);
    this.facing = dampAngle(this.facing, Math.atan2(dx, dz), 4, dt);
    if (d < 1.02) {
      this.pouring = 1.8;
      return 0;
    }
    const speed = 1.25;
    this.position.x += (dx / d) * speed * dt;
    this.position.z += (dz / d) * speed * dt;
    return speed;
  }

  private closest(spots: readonly ({ x: number; z: number } | null)[]): number {
    let best = -1, nearest = Infinity;
    spots.forEach((spot, i) => {
      const d = spot ? Math.hypot(spot.x - this.position.x, spot.z - this.position.z) : Infinity;
      if (d < nearest) {
        nearest = d;
        best = i;
      }
    });
    return best;
  }
}
