import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { createRng } from '@shared/rng';
import type { Species } from '../gameplay/species';
import { LeafCloud } from './leaf-cloud';

const STEM = '#5d7030', LEAF = '#718a3c';

/**
 * Forme de chaque plante, pied à l'origine.
 * `full` : le beau pied qu'on observe et qu'on cueille ; sinon une version légère pour le décor.
 */
export function buildSpecies(species: Exclude<Species, 'lueur'>, full: boolean): THREE.BufferGeometry {
  const b = new MeshBuilder();
  switch (species) {
    case 'candeline': {
      // Petites fleurs blanches à cinq pétales, à plusieurs sur un même pied.
      const stems: [number, number, number][] = full ? [[0, 0.52, 0], [0.16, 0.38, 0.09], [-0.14, 0.42, 0.08], [0.03, 0.3, -0.17]] : [[0, 0.5, 0]];
      for (const [x, h, z] of stems) {
        b.group({ rot: [z / h, 0, -x / h] }, () => {
          b.cylinder(0.011, 0.017, h, 3, STEM, { at: [0, h / 2, 0] });
          corolla(b, h, 5, 0.075, '#f4ead0', 0.25);
          b.box(0.06, 0.05, 0.06, '#e8a93a', { at: [0, h + 0.02, 0] });
        });
      }
      if (full) rosette(b, 6, 0.2, 0.05);
      break;
    }
    case 'braisette': {
      // Un gros capitule double, orange, sur une tige épaisse.
      const h = full ? 0.6 : 0.48;
      b.cylinder(0.014, 0.024, h, 4, STEM, { at: [0, h / 2, 0] });
      corolla(b, h, 8, 0.095, '#e0862c', 0.12);
      if (full) {
        corolla(b, h + 0.03, 7, 0.07, '#f0ac42', 0.5);
        for (let i = 0; i < 4; i++) {
          const a = i * 2.4;
          b.box(0.2, 0.015, 0.07, LEAF, { at: [Math.cos(a) * 0.09, 0.12 + i * 0.09, Math.sin(a) * 0.09], rot: [0, -a, 0.55] });
        }
      }
      b.box(0.075, 0.06, 0.075, '#7a3f1d', { at: [0, h + 0.035, 0] });
      break;
    }
    case 'songe': {
      // Clochettes violettes qui pendent d'une hampe courbée.
      const bells = full ? 6 : 3;
      b.tube([[0, 0, 0], [0.02, 0.3, 0], [0.1, 0.56, 0], [0.27, 0.66, 0]], 0.013, STEM, 8, 3);
      for (let i = 0; i < bells; i++) {
        const t = i / (bells - 1 || 1), y = 0.34 + t * 0.31, x = 0.03 + t * t * 0.24, side = i % 2 ? 1 : -1, z = side * 0.055 * (1 - t);
        b.cylinder(0.016, 0.052, 0.085, 5, i % 3 ? '#8d8ad0' : '#a3a0e0', { at: [x + 0.02, y - 0.055, z], rot: [side * 0.25, 0, 0.1] });
        if (full) b.cylinder(0.054, 0.066, 0.02, 5, '#c2c0f0', { at: [x + 0.024, y - 0.105, z * 1.2], rot: [side * 0.25, 0, 0.1] });
      }
      if (full) for (let i = 0; i < 4; i++) {
        const a = i * 1.7;
        b.box(0.24, 0.014, 0.05, LEAF, { at: [Math.cos(a) * 0.11, 0.1, Math.sin(a) * 0.11], rot: [0, -a, 0.75] });
      }
      break;
    }
    case 'quenouille': {
      const rng = createRng(88);
      for (let i = 0; i < (full ? 7 : 6); i++) {
        const a = rng() * 6.28, d = rng() * (full ? 0.15 : 0.22), h = 0.9 + rng() * (full ? 0.45 : 0.8), lean = (rng() - 0.5) * 0.24;
        b.cylinder(0.007, 0.021, h, 3, '#7c7a34', { at: [Math.cos(a) * d, h / 2, Math.sin(a) * d], rot: [lean, 0, lean] });
        if (i % 2 || (full && i < 3)) b.cylinder(0.036, 0.036, 0.21, 6, '#5d3a20', { at: [Math.cos(a) * d - lean * h * 0.5, h, Math.sin(a) * d + lean * h * 0.5], rot: [lean, 0, lean] });
      }
      break;
    }
    case 'ronce': {
      // Arceaux épineux emmêlés, quelques feuilles sombres et des baies violettes.
      const rng = createRng(66);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.28 + rng() * 0.6, reach = 0.55 + rng() * 0.4, h = 0.45 + rng() * 0.4;
        const at = (t: number): [number, number, number] => [Math.cos(a + t * 0.7) * reach * t, Math.sin(t * 2.75) * h, Math.sin(a + t * 0.7) * reach * t];
        b.tube([at(0), at(0.3), at(0.6), at(1)], 0.026, i % 2 ? '#6b3f4e' : '#5a3342', 9, 5);
        for (let k = 1; k < 8; k++) {
          const p = at(k / 8), s = k % 2 ? 1 : -1;
          b.cylinder(0, 0.017, 0.11, 4, '#d9b9a0', { at: [p[0] + Math.cos(a + 1.57) * 0.05 * s, p[1] + 0.035, p[2] + Math.sin(a + 1.57) * 0.05 * s], rot: [s * 1.0 * Math.sin(a), 0, -s * 1.0 * Math.cos(a)] });
          if (k % 3 === 0) b.box(0.15, 0.012, 0.09, '#4c5a34', { at: [p[0], p[1] + 0.05, p[2]], rot: [0.3, a * 2 + k, 0.35] });
        }
        const tip = at(0.62);
        for (let k = 0; k < 3; k++) b.ball(0.042, k ? '#7a4a9c' : '#9a68bd', { at: [tip[0] + k * 0.04 - 0.04, tip[1] - 0.05 - (k % 2) * 0.03, tip[2]] }, 0);
      }
      break;
    }
    case 'crosse': {
      const rng = createRng(77), cloud = new LeafCloud(rng), tone = new THREE.Color();
      const fronds = full ? 8 : 9;
      for (let i = 0; i < fronds; i++) {
        const a = (i / fronds) * Math.PI * 2;
        for (let j = 1; j < (full ? 8 : 6); j++) {
          const t = j / (full ? 7 : 5), out = new THREE.Vector3(Math.cos(a), 0.2, Math.sin(a));
          tone.set('#5c7a30').multiplyScalar(0.6 + t * 0.7);
          cloud.card(new THREE.Vector3(Math.cos(a) * t * 0.75, Math.sin(t * 2.4) * 0.5, Math.sin(a) * t * 0.75), out, 0.38 * (1.25 - t * 0.6), tone, new THREE.Vector3(0, 1, 0));
        }
      }
      return cloud.build();
    }
  }
  return b.build();
}

/** Tige de la lueur, sans son bulbe, qui a sa propre lumière. */
export function buildGlowStem(): THREE.BufferGeometry {
  const b = new MeshBuilder();
  b.tube([[0, -0.05, 0], [0.03, 0.35, 0], [0.12, 0.62, 0.02], [0.3, 0.68, 0.05]], 0.022, STEM, 8, 4);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4, r = 0.16;
    b.box(0.3, 0.018, 0.12, i % 2 ? LEAF : STEM, { at: [Math.cos(a) * r, 0.1 + (i % 3) * 0.05, Math.sin(a) * r], rot: [0, -a, 0.45] });
  }
  return b.cylinder(0.02, 0.075, 0.07, 5, STEM, { at: [0.31, 0.63, 0.05] }).build();
}

export const glowBulb = () => new THREE.IcosahedronGeometry(0.1, 0).scale(0.94, 1.27, 0.94).translate(0.31, 0.53, 0.05);

/** Touffe d'herbe qu'on peut arracher : plus haute et plus dorée que le tapis. */
export function buildTuft(): THREE.BufferGeometry {
  const b = new MeshBuilder(), rng = createRng(19), tones = ['#8a8a34', '#a8963c', '#c2a550', '#6f7c30'];
  for (let i = 0; i < 17; i++) {
    const a = rng() * 6.28, d = rng() * 0.11, lean = 0.12 + rng() * 0.42, h = 0.34 + rng() * 0.36;
    const x = Math.cos(a), z = Math.sin(a);
    b.tube([[x * d, -0.04, z * d], [x * (d + lean * h * 0.4), h * 0.6, z * (d + lean * h * 0.4)], [x * (d + lean * h), h, z * (d + lean * h)]], 0.012, tones[i % 4], 4, 3);
    if (i % 5 === 0) b.ball(0.022, '#d8bd72', { at: [x * (d + lean * h), h + 0.02, z * (d + lean * h)], scale: [0.8, 2, 0.8] }, 0);
  }
  return b.build();
}

function corolla(b: MeshBuilder, h: number, petals: number, r: number, color: string, tilt: number) {
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    b.box(r * 1.35, 0.015, r * (petals > 6 ? 0.66 : 0.92), color, { at: [Math.cos(a) * r, h + 0.005 + i * 0.004, Math.sin(a) * r], rot: [0, -a, tilt] });
  }
}

function rosette(b: MeshBuilder, leaves: number, length: number, y: number) {
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2 + 0.3;
    b.box(length, 0.014, 0.07, i % 2 ? LEAF : STEM, { at: [Math.cos(a) * length * 0.55, y, Math.sin(a) * length * 0.55], rot: [0, -a, 0.35] });
  }
}
