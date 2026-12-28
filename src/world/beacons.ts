import * as THREE from 'three';
import { atmosphere } from '../render/atmosphere';
import { CLEARING, PYLONS, byWheel } from './clearing';
import { lampOf } from './poles';
import type { World } from './world';

export type PlaceKind = 'pylone' | 'roue' | 'caisse' | 'tete';
export interface Place { id: string; kind: PlaceKind; x: number; z: number; /** Hauteur de la petite lumière. */ y: number; /** Pylône à rallumer avant celui-ci. */ prev?: string }

const [garden, pond] = CLEARING.crates;

/** Lieux endormis. Les pylônes et la roue se réparent ; les autres se réveillent quand la terre revit autour. */
export const PLACES: readonly Place[] = [
  // Le petit robot, sur son ponton : c'est lui qu'on répare.
  { id: 'roue', kind: 'roue', ...byWheel(0.1, -1.3), y: 3.05 },
  { id: 'caisse-potager', kind: 'caisse', x: garden[0], z: garden[1], y: 0.9 },
  { id: 'caisse-etang', kind: 'caisse', x: pond[0], z: pond[1], y: 0.9 },
  { id: 'tete-ouest', kind: 'tete', x: CLEARING.farHead.x, z: CLEARING.farHead.z, y: 1.9 },
  ...PYLONS.map(({ id, x, z, h, prev }) => ({ id, kind: 'pylone' as const, x, z, y: h + 0.4, prev })),
];

/** On ne voit que ce qui a un sens : un pylône n'apparaît que lorsque le courant peut l'atteindre. La route se découvre pas à pas. */
export const isKnown = (place: Place, restored: readonly string[]) => !place.prev || restored.includes(place.id) || restored.includes(place.prev);

const ASLEEP = new THREE.Color(2.6, 1.05, 0.28), AWAKE = new THREE.Color(3.2, 2.3, 1.1);

/** Un lieu qui n'a plus rien à donner s'éteint : on sait qu'on est déjà passé. Seuls les pylônes restent allumés. */
export const isSpent = ({ id, kind }: Place, restored: readonly string[], taken: readonly string[]) =>
  restored.includes(id) && (kind === 'roue' || (kind !== 'pylone' && taken.includes(id)));

/** Petites lumières qu'on aperçoit à travers la poussière : elles donnent un cap. */
export class Beacons {
  readonly group = new THREE.Group();
  private light = new THREE.PointLight('#ffc27a', 0, 18, 1.3);
  /** Une étincelle saute d'un pylône : `at`, sa lampe. */
  onCrackle: (at: THREE.Vector3) => void = () => {};
  /** Lumière de chaque pylône en ce moment : son fil tremble avec lui. */
  readonly levels = new Map<string, number>();
  private views: { /** Grésillement en cours, et temps avant le prochain. */ fit: number; calm: number; place: Place; core: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; halo: THREE.Sprite; awake: number; spent: number }[];

  constructor(world: World) {
    const map = haloTexture(), ball = new THREE.IcosahedronGeometry(0.17, 0);
    this.views = PLACES.map((place) => {
      const pole = PYLONS.find((p) => p.id === place.id);
      const at = pole ? lampOf(pole, world.terrain.heightAt(pole.x, pole.z)) : new THREE.Vector3(place.x, world.groundAt(place.x, place.z) + place.y, place.z);
      const core = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ fog: false }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      core.position.copy(at);
      halo.position.copy(at);
      this.group.add(core, halo);
      return { place, core, halo, awake: 0, spent: 0, fit: 0, calm: 3 + Math.random() * 9 };
    });
    this.group.add(this.light);
  }

  update(dt: number, time: number, restored: readonly string[], taken: readonly string[], player: THREE.Vector3, current = 1) {
    const night = atmosphere.uNight.value;
    let near = 16, lit: THREE.Vector3 | null = null, glow = 1;
    this.views.forEach((view, i) => {
      const on = restored.includes(view.place.id);
      view.awake += ((on ? 1 : 0) - view.awake) * Math.min(1, dt * 1.2);
      view.spent += ((isSpent(view.place, restored, taken) ? 1 : 0) - view.spent) * Math.min(1, dt * 0.7);
      view.core.visible = view.halo.visible = view.spent < 0.98 && isKnown(view.place, restored);
      view.core.scale.setScalar(1 - view.spent);
      // Endormi : une braise qui respire lentement, et manque parfois de s'éteindre.
      const breath = Math.max(0, Math.sin(time * 0.9 + i * 2.1)) * (Math.sin(time * 7.3 + i) > -0.8 ? 1 : 0.3);
      const wired = view.place.kind === 'pylone', level = wired ? this.tremble(view, dt, time, i, current) : 1;
      // En panne, le courant arrive à peine : une braise plus faible encore, qui saute.
      const ember = wired ? (0.55 + current * 0.3 + breath * 0.45) * Math.max(level, 0.3) : 0.45 + breath * 0.55;
      const power = THREE.MathUtils.lerp(ember, level, view.awake) * (1 - view.spent);
      // Un courant maigre fait une lampe rousse ; un courant franc, une lampe claire.
      const pure = view.awake * (wired ? 0.25 + 0.75 * current : 1);
      view.core.material.color.copy(ASLEEP).lerp(AWAKE, pure).multiplyScalar(power * (0.8 + night * 0.7));
      view.halo.material.color.copy(ASLEEP).lerp(AWAKE, pure).multiplyScalar(power * (0.3 + night * 0.15) * (wired ? 0.75 : 1));
      view.halo.scale.setScalar(2.4 + power * 0.8 + view.awake * (0.8 + night * 1.6) * (wired ? 0.3 + 0.9 * current : 1));
      if (wired) this.levels.set(view.place.id, level * view.awake);
      const d = Math.hypot(view.place.x - player.x, view.place.z - player.z);
      if (on && view.place.kind === 'pylone' && d < near) {
        near = d;
        lit = view.core.position;
        glow = level;
      }
    });
    if (lit) this.light.position.copy(lit);
    // La lumière au sol suit avec retard : elle baisse et remonte, sans jamais clignoter.
    this.light.intensity += ((lit ? night * 125 * glow : 0) - this.light.intensity) * Math.min(1, dt * 2.6);
  }

  /** Une lampe mal nourrie : elle est faible, elle ondule, et de temps en temps elle grésille. */
  private tremble(view: Beacons['views'][number], dt: number, time: number, i: number, current: number) {
    const weak = 1 - current;
    view.fit -= dt;
    if (weak > 0.02 && (view.calm -= dt) <= 0) {
      view.fit = 0.35 + Math.random() * 0.75;
      // Au début, toutes les dix secondes environ. Vers la fin, presque plus.
      view.calm = view.fit + (4 + Math.random() * 9) / Math.max(0.08, weak);
      if (view.core.visible) this.onCrackle(view.core.position);
    }
    const waver = 1 - weak * (0.14 + 0.14 * Math.sin(time * 2.7 + i * 1.9) * Math.sin(time * 1.1 + i));
    const jump = view.fit > 0 ? (Math.sin(time * 41 + i * 5) * Math.sin(time * 23 + i) > -0.05 ? 1.35 : 0.12) : 1;
    return (0.1 + 0.9 * current) * waver * jump;
  }
}

export function haloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d')!, g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,.9)');
  g.addColorStop(0.2, 'rgba(255,255,255,.34)');
  g.addColorStop(0.45, 'rgba(255,255,255,.1)');
  g.addColorStop(0.72, 'rgba(255,255,255,.025)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}
