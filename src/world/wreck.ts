import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { between, createRng } from '@shared/rng';

const ROT = ['#6d5a42', '#5c4b38', '#7a684c', '#51432f'], DAMP = '#352a20', RUST = '#7d4527', MOSS = ['#6f7f3a', '#5c6d33'];

/** Planche rongée : un bout déchiqueté, plus sombre là où l'eau est entrée. */
function plank(b: MeshBuilder, rnd: () => number, long: number, wide: number, place: { at: [number, number, number]; rot: [number, number, number] }, eaten = 0.5) {
  const tone = ROT[Math.floor(rnd() * ROT.length)], thick = 0.035;
  b.group(place, () => {
    const whole = long * (1 - eaten * 0.45);
    b.box(whole, wide, thick, tone, { at: [-(long - whole) / 2, 0, 0] });
    // Le bout s'effiloche en trois échardes de longueurs différentes.
    for (let i = 0; i < 3; i++) {
      const l = (long - whole) * between(rnd, 0.35, 1.25), w = wide / 3;
      b.add(new THREE.CylinderGeometry(0, w * 0.62, l, 4).rotateZ(-Math.PI / 2), i === 1 ? DAMP : tone, { at: [whole / 2 - (long - whole) / 2 + l / 2 - 0.01, (i - 1) * w, 0], scale: [1, 1, 0.45] });
    }
    // Trou de ver, ou nœud tombé.
    if (rnd() < 0.7) b.box(between(rnd, 0.03, 0.07), 0.03, thick + 0.006, DAMP, { at: [-long * between(rnd, 0.05, 0.35), wide * between(rnd, -0.25, 0.25), 0] });
  });
}

/** Caisse crevée : un coin effondré, le couvercle à terre, un cercle de fer qui se détache. Elle ne servira plus. */
export function buildWreck(seed: number): THREE.BufferGeometry {
  const b = new MeshBuilder(), rnd = createRng(seed * 7919 + 5), jit = (n: number) => between(rnd, -n, n), S = 0.8, h = S / 2;
  // Fond affaissé, plein de terre et de mousse.
  b.box(S * 0.94, 0.06, S * 0.94, '#4b3c2b', { at: [0, 0.03, 0], rot: [0.03, 0, -0.04] });
  b.ball(0.34, '#5f5033', { at: [-0.05, 0.04, -0.06], scale: [1, 0.34, 0.95] }, 1);
  // Deux côtés encore debout, un troisième à moitié, et plus rien devant.
  const sides: [number, number, number][] = [[0, -h, 3], [-h, 0, 3], [h, 0, 2]];
  sides.forEach(([x, z, rows], k) => {
    const turn = x ? Math.PI / 2 : 0, away = k === 2 ? 0.2 : 0.05;
    for (let i = 0; i < rows; i++) {
      const y = 0.1 + i * 0.155, top = i === rows - 1;
      plank(b, rnd, S * (top ? between(rnd, 0.55, 0.8) : 0.96), 0.135, {
        at: [x + (x ? Math.sign(x) * away * y : jit(0.02)), y, z + (z ? -away * y : jit(0.02))],
        rot: [z ? -away : 0, turn + (k === 1 ? Math.PI : 0), jit(top ? 0.12 : 0.03)],
      }, top ? 1 : 0.35);
    }
  });
  // Montants : deux droits, un penché, un cassé net.
  for (const [x, z, tall, lean] of [[-h, -h, 0.56, 0.04], [h, -h, 0.5, 0.12], [-h, h, 0.42, -0.16], [h, h, 0.16, 0.3]] as const) {
    b.box(0.075, tall, 0.075, '#4e4130', { at: [x + lean * tall * 0.4, tall / 2, z], rot: [jit(0.05), jit(0.2), -lean] });
    b.cylinder(0, 0.045, 0.09, 4, DAMP, { at: [x + lean * tall * 0.85, tall + 0.03, z], rot: [jit(0.3), 0.6, -lean] });
  }
  // Devant, les planches sont tombées dans l'herbe.
  plank(b, rnd, 0.72, 0.13, { at: [0.08, 0.035, h + 0.17], rot: [Math.PI / 2 - 0.05, 0.25, 0] }, 0.9);
  plank(b, rnd, 0.5, 0.12, { at: [-0.34, 0.05, h + 0.3], rot: [Math.PI / 2 + 0.1, -0.7, 0.05] }, 1);
  // Le couvercle a glissé sur le côté.
  b.group({ at: [h + 0.16, 0.2, 0.12], rot: [0.05, 0.12, -1.0] }, () => {
    for (let i = 0; i < 3; i++) plank(b, rnd, 0.7, 0.16, { at: [0, 0, (i - 1) * 0.17], rot: [Math.PI / 2, Math.PI / 2 * 0, jit(0.05)] }, i === 1 ? 1 : 0.6);
    b.box(0.07, 0.03, 0.5, '#4e4130', { at: [-0.2, 0.03, 0] });
  });
  // Ses fers : l'un tient encore, tordu ; l'autre pend, bouffé de rouille.
  b.tube([[-h - 0.03, 0.3, h * 0.5], [-h - 0.035, 0.31, -h * 0.6], [-h - 0.02, 0.32, -h - 0.03], [0, 0.33, -h - 0.05], [h * 0.5, 0.3, -h - 0.07]], 0.02, RUST, 14, 4);
  b.tube([[h * 0.5, 0.3, -h - 0.07], [h + 0.04, 0.26, -h - 0.12], [h + 0.2, 0.12, -h - 0.02], [h + 0.18, 0.03, -h + 0.2]], 0.018, '#8f5230', 10, 4);
  // Clous restés dans les montants.
  for (let i = 0; i < 6; i++) b.cylinder(0.014, 0.008, 0.05, 5, '#3f2b20', { at: [i % 2 ? -h - 0.04 : between(rnd, -0.35, 0.3), 0.12 + (i % 3) * 0.15, i % 2 ? between(rnd, -0.35, 0.3) : -h - 0.05], rot: i % 2 ? [0, 0, Math.PI / 2] : [-Math.PI / 2, 0, 0] });
  // La mousse et l'herbe ont pris la place.
  for (let i = 0; i < 8; i++) b.ball(between(rnd, 0.05, 0.1), MOSS[i % 2], { at: [between(rnd, -0.4, 0.36), i < 5 ? between(rnd, 0.08, 0.15) : between(rnd, 0.3, 0.46), i < 5 ? between(rnd, -0.35, 0.3) : -h], scale: [1.3, 0.5, 1] }, 1);
  for (let i = 0; i < 16; i++) {
    const x = between(rnd, -0.33, 0.34), z = between(rnd, -0.3, 0.42), tall = between(rnd, 0.16, 0.42);
    b.cylinder(0, 0.017, tall, 3, ['#8a9a3e', '#a3a24a', '#758a38'][i % 3], { at: [x, 0.08 + tall / 2, z], rot: [jit(0.35), 0, jit(0.35)] });
  }
  return b.build();
}
