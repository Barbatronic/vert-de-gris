import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { CLEARING, GIANTS, Giant, PYLONS as ROADS, Pylon } from './clearing';
import { LAST, NORTH_POLES } from './north';

/** Ceux des trois routes, puis ceux du Nord. */
const PYLONS: readonly Pylon[] = [...ROADS, ...NORTH_POLES];

const OCHRE = '#9c7a48', CREAM = '#b9aa84', IRON = '#4b4a48', DARK = '#2e2f32', RUST = '#74503a';
/** Le câble tient d'un côté, la lampe pend de l'autre : toujours les mêmes, pour que la ligne ne traverse aucun poteau. */
const WIRE = -1, LAMP = 1;
/** Hauteur de la branche du câble, en part du poteau, et sa pente : elle a travaillé avec le temps. */
const ARM = 0.86, SAG = 0.08;
/** Isolateur : distance au poteau, et hauteur de la gorge où passe le câble, au-dessus de la branche. */
const REACH = 1.05, GROOVE = 0.4;
/** Lanterne : distance au poteau, et hauteur de l'ampoule par rapport au haut du bois. */
const HANG = 1.1, BULB = -0.12;

type Point = [number, number, number];
const tilt = ({ lean, turn }: Pylon): Point => [lean * 0.4, turn, lean];
/** Le pied est enfoncé dans la terre. */
const footAt = (p: Pylon, ground: number): Point => [p.x, ground - 0.3, p.z];
/** De quel côté tourner les branches : en travers de la ligne, comme sur un vrai poteau. */
export function heading(p: Pylon): number {
  const from = PYLONS.find((q) => q.id === p.prev) ?? CLEARING.sleeper, to = PYLONS.find((q) => q.prev === p.id) ?? GIANTS.find((g) => g.pylon === p.id) ?? (p.id === NORTH_POLES[NORTH_POLES.length - 1].id ? LAST : undefined);
  const way = new THREE.Vector2(p.x - from.x, p.z - from.z).normalize();
  if (to) way.add(new THREE.Vector2(to.x - p.x, to.z - p.z).normalize());
  return Math.atan2(way.x, way.y);
}

export function buildPole(b: MeshBuilder, p: Pylon, ground: number) {
  const { h } = p;
  b.group({ at: footAt(p, ground), rot: tilt(p) }, () => {
    b.cylinder(0.75, 0.95, 0.7, 8, '#8d8674', { at: [0, 0.3, 0] });
    b.cylinder(0.2, 0.32, h, 6, IRON, { at: [0, h / 2 + 0.4, 0] });
    b.box(0.6, 0.75, 0.42, OCHRE, { at: [0, 1.55, 0.26] });
    b.cylinder(0.12, 0.23, 0.1, 6, RUST, { at: [0, h + 0.44, 0] });
    b.group({ rot: [0, heading(p) - p.turn, 0] }, () => {
      b.group({ at: [0, h * ARM, 0], rot: [0, 0, SAG] }, () => {
        b.box(1.4, 0.2, 0.24, RUST, { at: [WIRE * 0.55, 0, 0] });
        b.cylinder(0.13, 0.17, 0.34, 6, CREAM, { at: [WIRE * REACH, 0.27, 0] });
        b.cylinder(0.08, 0.08, 0.08, 6, DARK, { at: [WIRE * REACH, 0.47, 0] });
      });
      // Une jambe de force, sous la branche.
      b.box(0.86, 0.09, 0.1, IRON, { at: [WIRE * 0.45, h * ARM - 0.38, 0], rot: [0, 0, WIRE * 0.76] });
      lantern(b, h + 0.4);
    });
  });
}

/** De quelle épaule le géant prend le courant : celle qui regarde son dernier poteau. */
export function shoulderOf({ x, z, turn, pylon }: Giant): 1 | -1 {
  const p = PYLONS.find((q) => q.id === pylon);
  return !p || (p.x - x) * Math.cos(turn) - (p.z - z) * Math.sin(turn) > 0 ? 1 : -1;
}
/** Un isolateur, pied à l'origine. Le fil se prend à `SOCKET`. */
export const SOCKET = 0.5;
export function buildSocket(b: MeshBuilder) {
  b.box(0.6, 0.22, 0.6, RUST).cylinder(0.15, 0.2, 0.34, 6, CREAM, { at: [0, 0.27, 0] }).cylinder(0.09, 0.09, 0.1, 6, DARK, { at: [0, 0.49, 0] });
}

/** Le lampadaire : un bras en col de cygne, et une petite lanterne ouverte qui garde l'ampoule. `top` : haut du bois. */
function lantern(b: MeshBuilder, top: number) {
  const x = LAMP * HANG, y = top + BULB;
  b.tube([[0, top - 0.62, 0], [LAMP * 0.38, top - 0.02, 0], [LAMP * 0.8, top + 0.36, 0], [x, top + 0.3, 0], [x, y + 0.3, 0]], 0.05, IRON, 14, 5);
  b.cylinder(0.05, 0.27, 0.15, 6, RUST, { at: [x, y + 0.29, 0] });
  b.cylinder(0.19, 0.13, 0.07, 6, DARK, { at: [x, y - 0.24, 0] });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    b.cylinder(0.014, 0.014, 0.44, 4, IRON, { at: [x + Math.cos(a) * 0.2, y, Math.sin(a) * 0.2] });
  }
}

const placed = (p: Pylon, ground: number, at: THREE.Vector3) => at.applyEuler(new THREE.Euler(...tilt(p))).add(new THREE.Vector3(...footAt(p, ground)));

const turned = (p: Pylon, ground: number, at: THREE.Vector3) => placed(p, ground, at.applyEuler(new THREE.Euler(0, heading(p) - p.turn, 0)));

/** L'ampoule, dans sa lanterne. */
export const lampOf = (p: Pylon, ground: number) => turned(p, ground, new THREE.Vector3(LAMP * HANG, p.h + 0.4 + BULB, 0));

/** Où le câble tient, dans la gorge de l'isolateur. */
export const insulatorOf = (p: Pylon, ground: number) =>
  turned(p, ground, new THREE.Vector3(WIRE * REACH, GROOVE, 0).applyEuler(new THREE.Euler(0, 0, SAG)).add(new THREE.Vector3(0, p.h * ARM, 0)));
