import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { CLEARING, PYLONS, Pylon } from './clearing';

const OCHRE = '#9c7a48', CREAM = '#b9aa84', IRON = '#4b4a48', DARK = '#2e2f32', RUST = '#74503a';
/** Hauteur de la grande traverse, en part du poteau, et sa pente : elle a travaillé avec le temps. */
const ARM = 0.86, SAG = 0.08;
/** Isolateurs : distance au poteau, et hauteur de la gorge où passe le câble, au-dessus de la traverse. */
const REACH = 1.05, GROOVE = 0.4;

type Point = [number, number, number];
const tilt = ({ lean, turn }: Pylon): Point => [lean * 0.4, turn, lean];
/** Le pied est enfoncé dans la terre. */
const footAt = (p: Pylon, ground: number): Point => [p.x, ground - 0.3, p.z];
/** Centre de l'ampoule, dans l'axe du poteau, juste au-dessus de sa douille. */
const bulbY = (p: Pylon) => p.h + 0.72;

/** De quel côté tourner les traverses : en travers de la ligne, comme sur un vrai poteau, sinon un câble traverse le bois. */
export function heading(p: Pylon): number {
  const from = PYLONS.find((q) => q.id === p.prev) ?? CLEARING.sleeper, to = PYLONS.find((q) => q.prev === p.id);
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
    // La douille de la lampe, au sommet.
    b.cylinder(0.24, 0.24, 0.07, 8, RUST, { at: [0, h + 0.42, 0] });
    b.cylinder(0.1, 0.15, 0.16, 8, DARK, { at: [0, h + 0.52, 0] });
    b.group({ rot: [0, heading(p) - p.turn, 0] }, () => {
      b.box(1.5, 0.16, 0.2, IRON, { at: [0, h * 0.66, 0], rot: [0, 0, -0.06] });
      b.group({ at: [0, h * ARM, 0], rot: [0, 0, SAG] }, () => {
        b.box(2.4, 0.2, 0.24, RUST);
        for (const s of [-1, 1]) {
          b.cylinder(0.13, 0.17, 0.34, 6, CREAM, { at: [s * REACH, 0.27, 0] });
          b.cylinder(0.08, 0.08, 0.08, 6, DARK, { at: [s * REACH, 0.47, 0] });
        }
      });
    });
  });
}

const placed = (p: Pylon, ground: number, at: THREE.Vector3) => at.applyEuler(new THREE.Euler(...tilt(p))).add(new THREE.Vector3(...footAt(p, ground)));

/** L'ampoule, au sommet. */
export const lampOf = (p: Pylon, ground: number) => placed(p, ground, new THREE.Vector3(0, bulbY(p), 0));

/** Où le câble tient, sur l'isolateur d'un côté (-1 ou 1). Les côtés se suivent d'un poteau à l'autre : les fils ne se croisent pas. */
export function insulatorOf(p: Pylon, ground: number, side: number) {
  const at = new THREE.Vector3(side * REACH, GROOVE, 0).applyEuler(new THREE.Euler(0, 0, SAG)).add(new THREE.Vector3(0, p.h * ARM, 0));
  return placed(p, ground, at.applyEuler(new THREE.Euler(0, heading(p) - p.turn, 0)));
}
