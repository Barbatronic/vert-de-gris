import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { createRng } from '@shared/rng';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Bush, Mushroom, Species, isBush, isMushroom } from '../gameplay/species';
import { LeafCloud } from './leaf-cloud';
import { taperedTube } from './plants';

const STEM = '#5d7030', LEAF = '#718a3c';

/**
 * Forme de chaque plante, pied à l'origine.
 * `full` : le beau pied qu'on observe et qu'on cueille ; sinon une version légère pour le décor.
 */
export function buildSpecies(species: Exclude<Species, 'lueur'>, full: boolean): THREE.BufferGeometry {
  if (isMushroom(species)) return buildMushroom(species, full);
  if (isBush(species)) return full ? mergeGeometries([buildBush(species), buildBerries(species)]) : buildBush(species);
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
    case 'tournevisol': {
      // Une tête large et dorée, inclinée vers le soleil, avec un cœur rainuré.
      for (const [x, h, z, r] of full ? [[0, 0.92, 0, 0.2], [0.2, 0.62, 0.1, 0.14]] : [[0, 0.85, 0, 0.19]]) {
        b.tube([[0, 0, 0], [x * 0.5, h * 0.5, z * 0.5], [x, h, z]], 0.024, STEM, 5, 4);
        b.group({ at: [x, h, z], rot: [0.75, 0.2, 0] }, () => {
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * 6.283;
            b.box(r * 0.62, 0.014, r * 0.34, i % 2 ? '#f2bd35' : '#e2a11f', { at: [Math.cos(a) * r, 0.01, Math.sin(a) * r], rot: [0, -a, 0.12] });
          }
          b.cylinder(r * 0.62, r * 0.66, 0.05, 9, '#6b4524', { at: [0, 0.02, 0] }).box(r * 0.95, 0.03, r * 0.16, '#3f2a18', { at: [0, 0.045, 0] });
        });
        for (const s of [-1, 1]) b.box(0.2, 0.014, 0.11, LEAF, { at: [x * 0.5 + s * 0.1, h * 0.42, z * 0.5], rot: [0, s * 0.4, s * 0.35] });
      }
      break;
    }
    case 'epissure': {
      // Le blé des vieux champs, redevenu sauvage : des épis tressés et leurs barbes.
      const rng = createRng(61);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.283 + rng() * 0.5, d = 0.03 + rng() * 0.12, h = 0.84 + rng() * 0.3, lean = 0.1 + rng() * 0.2, gold = i % 2 ? '#dcb964' : '#c79a45';
        const top: [number, number, number] = [Math.cos(a) * (d + lean), h, Math.sin(a) * (d + lean)];
        b.tube([[Math.cos(a) * d, -0.03, Math.sin(a) * d], [Math.cos(a) * (d + lean * 0.3), h * 0.55, Math.sin(a) * (d + lean * 0.3)], top], 0.011, i % 3 ? '#b99a4a' : '#8f8a42', 4, 3);
        b.group({ at: top, rot: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35] }, () => {
          for (let k = 0; k < 5; k++) for (const s of [-1, 1]) b.ball(0.036, k % 2 ? gold : '#f0d68c', { at: [s * 0.026, k * 0.052 + (s > 0 ? 0.025 : 0), 0], rot: [0, 0, -s * 0.45], scale: [0.75, 1.35, 0.85] }, 0);
          for (const s of [-1, 0, 1]) b.cylinder(0.001, 0.006, 0.18, 3, '#f2e3ae', { at: [s * 0.045, 0.34, 0], rot: [0, 0, -s * 0.3] });
        });
      }
      break;
    }
    case 'lavrille': {
      // Une touffe grise, et des hampes où les fleurs montent en vrille.
      const rng = createRng(93);
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4, d = 0.035 * Math.sqrt(i), h = 0.5 + rng() * 0.18, out = d * 1.9;
        const top: [number, number, number] = [Math.cos(a) * (d + out), h, Math.sin(a) * (d + out)];
        b.tube([[Math.cos(a) * d, 0, Math.sin(a) * d], [Math.cos(a) * (d + out * 0.4), h * 0.6, Math.sin(a) * (d + out * 0.4)], top], 0.008, '#8c9160', 4, 3);
        b.group({ at: top, rot: [Math.sin(a) * out * 1.6, 0, -Math.cos(a) * out * 1.6] }, () => {
          for (let k = 0; k < 8; k++) {
            const t = k / 7, r = 0.026 * (1.15 - t * 0.7);
            b.ball(0.024 * (1.1 - t * 0.45), ['#9a63b4', '#b583cc', '#80509a'][k % 3], { at: [Math.cos(k * 1.7) * r, t * 0.17 - 0.03, Math.sin(k * 1.7) * r] }, 0);
          }
        });
      }
      for (let i = 0; i < 12; i++) {
        const a = i * 0.524 + 0.2;
        b.box(0.2, 0.01, 0.026, i % 2 ? '#989c74' : '#828862', { at: [Math.cos(a) * 0.1, 0.09 + (i % 3) * 0.03, Math.sin(a) * 0.1], rot: [0, -a, 0.75] });
      }
      break;
    }
    case 'romarteau': {
      // Des tiges raides en bouquet, des aiguilles tout du long, quelques fleurs bleu pâle.
      const rng = createRng(118);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, out = 0.06 * Math.sqrt(i), h = 0.62 - out * 0.9 + rng() * 0.14, lean = out * 1.5;
        b.group({ at: [Math.cos(a) * out, 0, Math.sin(a) * out], rot: [Math.sin(a) * lean, 0, -Math.cos(a) * lean] }, () => {
          b.cylinder(0.007, 0.015, h, 4, '#8a6a48', { at: [0, h / 2, 0] });
          for (let k = 0; k < 11; k++) {
            const t = k / 10, y = 0.08 + t * (h - 0.06), turn = k * 2.1 + i;
            for (const s of [0, Math.PI]) b.box(0.1 * (1.15 - t * 0.55), 0.012, 0.022, k % 3 ? '#66803f' : '#8b9f5c', { at: [Math.cos(turn + s) * 0.045, y, Math.sin(turn + s) * 0.045], rot: [0, -turn - s, 0.75] });
          }
          if (i % 2 === 0) for (let k = 0; k < 3; k++) b.ball(0.022, k % 2 ? '#c4c9ee' : '#a3abe2', { at: [Math.cos(k * 2.1) * 0.035, h * (0.72 + k * 0.1), Math.sin(k * 2.1) * 0.035] }, 0);
        });
      }
      break;
    }
    case 'coqueliclic': {
      // Quatre pétales rouges froissés, et des capsules qui claquent.
      for (const [x, h, z] of full ? [[0, 0.56, 0], [0.17, 0.42, 0.08], [-0.13, 0.46, 0.12]] : [[0, 0.52, 0]]) {
        b.tube([[0, 0, 0], [x * 0.4, h * 0.6, z * 0.4], [x, h, z]], 0.011, STEM, 4, 3);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * 6.283 + x * 4;
          b.box(0.13, 0.016, 0.14, i % 2 ? '#d8352a' : '#e5492f', { at: [x + Math.cos(a) * 0.07, h + 0.03, z + Math.sin(a) * 0.07], rot: [0, -a, 0.62] });
        }
        b.ball(0.035, '#26211c', { at: [x, h + 0.03, z] }, 0);
      }
      if (full) {
        b.tube([[0, 0, 0], [-0.1, 0.25, -0.1], [-0.16, 0.4, -0.14]], 0.01, STEM, 4, 3).cylinder(0.045, 0.03, 0.08, 6, '#8f8a4e', { at: [-0.16, 0.44, -0.14] });
        rosette(b, 6, 0.17, 0.04);
      }
      break;
    }
    case 'bruyere': {
      // Un coussin de tiges serrées ; les fleurs sont de petits écrous, en grappes tout du long.
      const rng = createRng(41), mauves = ['#b0679f', '#c98abb', '#96528a'];
      for (let i = 0; i < (full ? 19 : 11); i++) {
        const a = i * 2.4, out = 0.068 * Math.sqrt(i), h = 0.44 - out * 0.62 + rng() * 0.1, lean = out * 2.1;
        b.group({ at: [Math.cos(a) * out, -0.02, Math.sin(a) * out], rot: [Math.sin(a) * lean, 0, -Math.cos(a) * lean] }, () => {
          b.cylinder(0.006, 0.014, h, 4, '#7a5a48', { at: [0, h / 2, 0] });
          for (let k = 0; k < 4; k++) b.box(0.085, 0.012, 0.024, k % 2 ? '#6f7f4c' : '#586a40', { at: [Math.cos(k * 2.3) * 0.03, 0.07 + k * 0.045, Math.sin(k * 2.3) * 0.03], rot: [0, -k * 2.3, 0.7] });
          for (let k = 0; k < (full ? 6 : 4); k++) {
            const t = k / (full ? 5 : 3), turn = k * 2.1 + i;
            b.cylinder(0.026 * (1.15 - t * 0.5), 0.026 * (1.15 - t * 0.5), 0.034, 6, mauves[(i + k) % 3], { at: [Math.cos(turn) * 0.024, h * (0.52 + t * 0.5), Math.sin(turn) * 0.024], rot: [0.5 * Math.sin(turn), 0, -0.5 * Math.cos(turn)] });
          }
        });
      }
      break;
    }
    case 'aigrette': {
      // Des fils tout fins, et au bout une houppe blanche qui penche.
      const rng = createRng(57);
      for (let i = 0; i < (full ? 8 : 6); i++) {
        const a = i * 2.4, d = 0.03 + rng() * 0.05, h = 0.62 + rng() * 0.28, lean = 0.1 + rng() * 0.14;
        const top: [number, number, number] = [Math.cos(a) * (d + lean), h, Math.sin(a) * (d + lean)];
        b.tube([[Math.cos(a) * d, -0.03, Math.sin(a) * d], [Math.cos(a) * (d + lean * 0.3), h * 0.6, Math.sin(a) * (d + lean * 0.3)], top], 0.007, i % 2 ? '#8f9a58' : '#a98f55', 4, 3);
        b.group({ at: top, rot: [Math.sin(a) * 0.7, a, -Math.cos(a) * 0.7] }, () => {
          b.ball(0.055, '#f6f3e8', { at: [0, 0.03, 0], scale: [1, 1.25, 1] }, 0).cylinder(0.02, 0.012, 0.035, 5, '#8a6238', { at: [0, -0.03, 0] });
          for (let k = 0; k < (full ? 9 : 5); k++) {
            const t = k * 2.4, w = 0.35 + (k % 3) * 0.4;
            b.cylinder(0.002, 0.02, 0.13, 3, k % 3 ? '#fffdf5' : '#dfe4e2', { at: [Math.cos(t) * 0.05 * w, 0.075 - w * 0.03, Math.sin(t) * 0.05 * w], rot: [Math.sin(t) * w, 0, -Math.cos(t) * w] });
          }
        });
      }
      for (let i = 0; i < 7; i++) b.box(0.24, 0.009, 0.018, i % 2 ? '#7f8d4a' : '#97a45c', { at: [Math.cos(i * 0.9) * 0.09, 0.12, Math.sin(i * 0.9) * 0.09], rot: [0, -i * 0.9, 0.95] });
      break;
    }
    case 'pissenlit': {
      // Des feuilles en lame de scie couchées en rosette, des soleils jaunes, et une boule prête à partir.
      const leaves = full ? 8 : 6;
      for (let i = 0; i < leaves; i++) b.group({ rot: [0, (i / leaves) * 6.283, 0] }, () => b.group({ at: [0.02, 0.03, 0], rot: [0, 0, 0.24] }, () => {
        b.box(0.29, 0.012, 0.035, i % 2 ? '#6f9236' : '#5f8030', { at: [0.15, 0, 0] });
        for (let k = 0; k < 4; k++) for (const s of [-1, 1]) b.cylinder(0, 0.026, 0.06, 3, i % 2 ? '#7fa23f' : '#6a8a34', { at: [0.08 + k * 0.062, 0, s * 0.036], rot: [s * 1.35, 0, 0.55] });
      }));
      for (const [x, h, z, r] of full ? [[0.02, 0.4, 0, 0.1], [0.15, 0.27, 0.08, 0.08]] : [[0, 0.34, 0, 0.1]]) {
        b.tube([[0, 0, 0], [x * 0.5, h * 0.6, z * 0.5], [x, h, z]], 0.011, '#a3ad62', 4, 4).cylinder(0.035, 0.022, 0.05, 6, '#6f8a3a', { at: [x, h, z] });
        for (const [n, w, y, c] of [[11, 1, 0.022, '#f0b81f'], [8, 0.62, 0.042, '#f8d23c']] as const) for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.283;
          b.box(r * w, 0.013, 0.027, c, { at: [x + Math.cos(a) * r * w * 0.5, h + y, z + Math.sin(a) * r * w * 0.5], rot: [0, -a, 0.24] });
        }
      }
      if (full) {
        const top: [number, number, number] = [-0.13, 0.48, 0.05];
        b.tube([[0, 0, 0], [-0.05, 0.28, 0.02], top], 0.01, '#a3ad62', 4, 4).ball(0.024, '#8a7a55', { at: top }, 0);
        for (let i = 0; i < 26; i++) {
          const y = 1 - (i / 25) * 1.8, flat = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4, v = new THREE.Vector3(Math.cos(a) * flat, y, Math.sin(a) * flat);
          const rot = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v));
          b.cylinder(0.002, 0.002, 0.1, 3, '#e4e2d6', { at: [top[0] + v.x * 0.055, top[1] + v.y * 0.055, top[2] + v.z * 0.055], rot: [rot.x, rot.y, rot.z] });
          b.cylinder(0.024, 0.002, 0.014, 5, '#fbfaf4', { at: [top[0] + v.x * 0.108, top[1] + v.y * 0.108, top[2] + v.z * 0.108], rot: [rot.x, rot.y, rot.z] });
        }
      }
      break;
    }
    case 'edelvis': {
      // Étoile de feutre pâle, au ras du sol, avec une petite tête fendue au milieu.
      for (const [x, h, z, r] of full ? [[0, 0.24, 0, 0.15], [0.2, 0.17, 0.12, 0.11], [-0.17, 0.19, 0.13, 0.11]] : [[0, 0.22, 0, 0.15]]) {
        b.cylinder(0.014, 0.02, h, 4, '#7c8a78', { at: [x, h / 2, z] });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * 6.283, long = i % 2 ? 1 : 0.72;
          b.box(r * long, 0.022, r * 0.36, i % 2 ? '#e9ebe2' : '#cfd6d2', { at: [x + Math.cos(a) * r * long * 0.55, h + (i % 2) * 0.014, z + Math.sin(a) * r * long * 0.55], rot: [0, -a, 0.16] });
        }
        b.cylinder(r * 0.3, r * 0.3, 0.05, 6, '#d9b85c', { at: [x, h + 0.035, z] }).box(r * 0.5, 0.02, r * 0.1, '#6d5a35', { at: [x, h + 0.062, z] });
      }
      if (full) rosette(b, 7, 0.18, 0.03);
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
      const rng = createRng(77), cloud = new LeafCloud(rng, false), tone = new THREE.Color();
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

/** Champignons, en petite famille : un grand et deux petits. `full` : avec la lueur de la chantournelle. */
function buildMushroom(kind: Mushroom, full: boolean): THREE.BufferGeometry {
  const b = new MeshBuilder();
  for (const [x, z, s, lean] of [[0, 0, 1, 0.05], [0.2, 0.1, 0.62, -0.22], [-0.13, 0.17, 0.48, 0.28]] as const) b.group({ at: [x, 0, z], rot: [lean, x * 5, lean * 0.6], scale: s }, () => {
    if (kind === 'aimanite') {
      b.lathe([[0.075, -0.03], [0.05, 0.12], [0.042, 0.3]], 7, '#e9e0c8').add(new THREE.TorusGeometry(0.058, 0.016, 4, 9).rotateX(Math.PI / 2), '#d8cba8', { at: [0, 0.22, 0] });
      b.lathe([[0.03, 0.3], [0.19, 0.27], [0.205, 0.31], [0.15, 0.4], [0.07, 0.45], [0, 0.46]], 10, '#c8322a');
      for (const [a, d, r] of [[0.4, 0.07, 0.03], [1.9, 0.12, 0.028], [3.3, 0.08, 0.026], [4.4, 0.15, 0.024], [5.6, 0.13, 0.03]]) b.ball(r, '#f3eddc', { at: [Math.cos(a) * d, 0.462 - d * d * 4.2, Math.sin(a) * d], scale: [1, 0.55, 1] }, 0);
    } else if (kind === 'roulemelle') {
      b.lathe([[0.06, -0.03], [0.034, 0.2], [0.03, 0.44]], 6, '#cdb890').add(new THREE.TorusGeometry(0.05, 0.018, 4, 8).rotateX(Math.PI / 2), '#8d9aa0', { at: [0, 0.33, 0] });
      b.lathe([[0.03, 0.43], [0.25, 0.42], [0.27, 0.45], [0.2, 0.49], [0.06, 0.515], [0, 0.53]], 12, '#c0a272').cylinder(0.05, 0.075, 0.03, 8, '#7d5b38', { at: [0, 0.525, 0] });
      for (let i = 0; i < 10; i++) b.ball(0.024, '#aeb9bd', { at: [Math.cos(i * 0.628) * 0.255, 0.43, Math.sin(i * 0.628) * 0.255] }, 0);
    } else {
      b.lathe([[0.045, -0.03], [0.036, 0.12], [0.07, 0.24], [0.17, 0.36], [0.215, 0.375]], 9, '#d99a2c');
      for (let i = 0; i < 7; i++) b.tube([[Math.cos(i * 0.9) * 0.05, 0.12, Math.sin(i * 0.9) * 0.05], [Math.cos(i * 0.9 + 0.35) * 0.1, 0.25, Math.sin(i * 0.9 + 0.35) * 0.1], [Math.cos(i * 0.9 + 0.7) * 0.2, 0.365, Math.sin(i * 0.9 + 0.7) * 0.2]], 0.011, '#a86d1c', 4, 3);
      if (full) b.lathe([[0.2, 0.378], [0.1, 0.31], [0, 0.28]], 9, '#ffdc7a');
    }
  });
  return b.build();
}

/** Creux lumineux des trois cornets de la chantournelle. */
export function buildGlowCap(): THREE.BufferGeometry {
  const b = new MeshBuilder();
  for (const [x, z, s, lean] of [[0, 0, 1, 0.05], [0.2, 0.1, 0.62, -0.22], [-0.13, 0.17, 0.48, 0.28]] as const) b.group({ at: [x, 0, z], rot: [lean, x * 5, lean * 0.6], scale: s }, () => {
    b.cylinder(0.2, 0.05, 0.05, 9, '#fff', { at: [0, 0.365, 0] });
  });
  const g = b.build();
  g.deleteAttribute('color');
  return g;
}

/** Buissons : touffes de feuilles (x, y, z, rayon), tons, bois et baies. */
const BUSH: Record<Bush, { clumps: [number, number, number, number][]; tones: string[]; wood: string; berry: string; cap: string }> = {
  framboulon: { clumps: [[0, 0.46, 0, 0.27], [0.27, 0.31, 0.09, 0.22], [-0.24, 0.33, 0.13, 0.22], [0.03, 0.29, -0.27, 0.21]], tones: ['#7fa044', '#93b352', '#668a38'], wood: '#8a5a3c', berry: '#e0426d', cap: '#f07c98' },
  myrtivet: { clumps: [[0, 0.27, 0, 0.27], [0.3, 0.2, 0.05, 0.2], [-0.27, 0.21, 0.12, 0.21], [-0.02, 0.2, -0.29, 0.2], [0.07, 0.2, 0.3, 0.19]], tones: ['#4f7a4c', '#628f56', '#8a5b4a'], wood: '#5f4636', berry: '#4a5fc0', cap: '#8fa0e0' },
  soudemure: { clumps: [[0, 0.5, 0, 0.25], [0.36, 0.34, 0.1, 0.23], [-0.34, 0.37, 0.07, 0.23], [0.06, 0.28, 0.32, 0.2], [-0.05, 0.3, -0.33, 0.22]], tones: ['#4c6b38', '#5d7d40', '#3d5932'], wood: '#5a3342', berry: '#43204a', cap: '#7a4a80' },
  argousier: { clumps: [[0, 0.72, 0, 0.26], [0.32, 0.5, 0.12, 0.23], [-0.3, 0.55, 0.06, 0.24], [0.06, 0.42, -0.31, 0.21], [-0.04, 0.38, 0.32, 0.21]], tones: ['#9fae9a', '#b9c4b0', '#7f9180'], wood: '#5d4c40', berry: '#e8782a', cap: '#f7a94c' },
  // Presque un arbre : sa couronne passe au-dessus de la tête du joueur (demande de Barbatronic).
  olivis: { clumps: [[0.12, 2.3, 0.02, 0.52], [0.66, 1.92, 0.22, 0.42], [-0.56, 2.0, 0.14, 0.46], [0.1, 1.86, -0.58, 0.4], [-0.1, 1.82, 0.58, 0.38]], tones: ['#a3a384', '#bcbb9e', '#87896a'], wood: '#6e6050', berry: '#75802f', cap: '#a8ab58' },
};

function buildBush(kind: Bush): THREE.BufferGeometry {
  const { clumps, tones, wood } = BUSH[kind], b = new MeshBuilder(), cloud = new LeafCloud(createRng(kind.length * 13), false);
  if (kind === 'olivis') {
    // Un tronc noueux qui a changé d'avis deux fois, puis des branches courtes.
    b.add(taperedTube([[0.05, -0.08, 0], [-0.1, 0.42, 0.06], [0.1, 0.82, -0.06], [0, 1.24, 0]], 0.17, 0.1), wood);
    for (let i = 0; i < 4; i++) b.add(taperedTube([[-0.02, 0.24, 0], [Math.cos(i * 1.6) * 0.16, 0.04, Math.sin(i * 1.6) * 0.16], [Math.cos(i * 1.6) * 0.34, -0.12, Math.sin(i * 1.6) * 0.34]], 0.09, 0.03), wood);
    b.ball(0.13, wood, { at: [-0.1, 0.48, 0.09], scale: [1, 0.8, 0.8] }, 0);
    for (const [x, y, z, r] of clumps) {
      b.add(taperedTube([[0, 1.16, 0], [x * 0.55, 1.5, z * 0.55], [x, y, z]], 0.075, 0.025), wood);
      cloud.blob(new THREE.Vector3(x, y, z), r, 74, tones, 0.78, 0.2);
    }
    return mergeGeometries([cloud.build(), b.build()]);
  }
  for (const [x, y, z, r] of clumps) {
    b.tube([[x * 0.15, -0.04, z * 0.15], [x * 0.75, y * 0.5, z * 0.75], [x, y, z]], 0.018, wood, 5, 4);
    cloud.blob(new THREE.Vector3(x, y, z), r, 34, tones, 0.85, 0.19);
    // Des pointes qui dépassent de partout.
    if (kind === 'argousier') for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + x * 5, up = 0.25 + (i % 3) * 0.3;
      b.group({ at: [x, y, z], rot: [Math.sin(a) * (1.4 - up), 0, -Math.cos(a) * (1.4 - up)] }, () => b.cylinder(0, 0.014, 0.17, 4, '#e6d8bd', { at: [0, r + 0.05, 0] }));
    }
  }
  return mergeGeometries([cloud.build(), b.build()]);
}

/** Les baies, à part : elles disparaissent à la cueillette et reviennent en mûrissant. */
export function buildBerries(kind: Bush): THREE.BufferGeometry {
  const { clumps, berry, cap } = BUSH[kind], b = new MeshBuilder(), rng = createRng(kind.length * 31);
  for (const [x, y, z, r] of clumps) for (let i = 0; i < 5; i++) {
    // Vers l'extérieur et le dessus : c'est de là qu'on regarde.
    const a = (i / 5) * 6.283 + rng() * 0.8, up = 0.1 + rng() * 0.75, flat = Math.sqrt(1 - up * up), d = r * 1.06;
    const at: [number, number, number] = [x + Math.cos(a) * flat * d, y + up * d * 0.85, z + Math.sin(a) * flat * d];
    if (kind === 'soudemure' || kind === 'argousier') for (const [u, v] of [[0, 0], [0.026, 0.02], [-0.024, 0.022], [0, 0.04]]) b.ball(0.029, v ? cap : berry, { at: [at[0] + u, at[1] + v - 0.01, at[2] + (v ? 0 : 0.02)] }, 0);
    else b.ball(0.044, berry, { at, scale: [1, kind === 'framboulon' || kind === 'olivis' ? 1.25 : 0.9, 1] }, 0).cylinder(0.022, 0.026, 0.018, 6, cap, { at: [at[0], at[1] + 0.046, at[2]] });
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

/** Touffe de filasse : un pied bien vert, des tiges qui blondissent vers le haut, et des épis. */
export function buildTuft(): THREE.BufferGeometry {
  const b = new MeshBuilder(), rng = createRng(19), greens = ['#6f9436', '#86a83c', '#5d8230', '#98b548'], golds = ['#d3bd58', '#c4b04a', '#e0cd74'];
  // Des feuilles basses : on voit que c'est vivant, même coupé court.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28 + rng() * 0.4, x = Math.cos(a), z = Math.sin(a), h = 0.16 + rng() * 0.12;
    b.tube([[x * 0.04, -0.03, z * 0.04], [x * 0.13, h, z * 0.13], [x * 0.25, h * 0.75, z * 0.25]], 0.02, greens[i % 4], 2, 3);
  }
  for (let i = 0; i < 15; i++) {
    const a = rng() * 6.28, d = rng() * 0.09, lean = 0.1 + rng() * 0.34, h = 0.38 + rng() * 0.34, x = Math.cos(a), z = Math.sin(a);
    const at = (t: number): [number, number, number] => [x * (d + lean * h * t * t), h * t - 0.03, z * (d + lean * h * t * t)];
    b.tube([at(0), at(0.3), at(0.58)], 0.014, greens[i % 4], 2, 3);
    b.tube([at(0.56), at(0.8), at(1)], 0.011, golds[i % 3], 1, 3);
    if (i % 2 === 0) b.cylinder(0.004, 0.022, 0.12, 3, '#ecd98c', { at: at(1.05) });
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
