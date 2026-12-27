import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';

type P = [number, number, number];
export const TWINE = '#c9ab6b', TWINE_DARK = '#a98a4e';

/** Quelques tours de filasse autour d'une branche : `along` donne le sens de la branche. */
export function lash(b: MeshBuilder, at: P, along: P, r: number, turns = 3, thick = 0.011) {
  const d = new THREE.Vector3(...along).normalize(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d));
  for (let i = 0; i < turns; i++) {
    const s = (i - (turns - 1) / 2) * thick * 1.7;
    // Jamais deux tours tout à fait pareils : c'est noué à la main.
    b.add(new THREE.TorusGeometry(r * (1 + (i % 2) * 0.08), thick, 4, 9), i % 3 === 1 ? TWINE_DARK : TWINE, { at: [at[0] + d.x * s, at[1] + d.y * s, at[2] + d.z * s], rot: [e.x + (i % 2 ? 0.07 : -0.05), e.y + 0.06 * (i - 1), e.z] });
  }
}

/** Bout de ficelle qui pend. */
export const strand = (b: MeshBuilder, points: P[], thick = 0.008) => b.tube(points, thick, TWINE, 6, 3);

/** Une petite feuille restée sur la branche. */
export function leaf(b: MeshBuilder, at: P, rot: P, size = 0.06, color = '#7f9440') {
  const g = new THREE.BufferGeometry(), s = size;
  const up = [[0, 0, 0], [0.42, 0.12, 0.5], [0, 0.06, 1.1], [-0.42, 0.12, 0.5]].map(([x, y, z]) => [x * s, y * s, z * s]);
  const faces = [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2].flatMap((i) => up[i]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(faces, 3));
  g.computeVertexNormals();
  b.add(g, color, { at, rot });
}
