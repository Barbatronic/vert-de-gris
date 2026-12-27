import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { between, createRng } from '@shared/rng';
import { horn } from '../actors/soft';
import { LOG, type LogStage } from '../gameplay/logs';
import { lash, strand } from '../gameplay/lashing';
import type { Tree } from '../gameplay/trees';

/** Écorce : sombre dans les creux, claire sur les arêtes. Le bois dessous. */
const SKIN: Record<Tree, [string, string, string]> = {
  tolier: ['#5b4531', '#6d543c', '#4a3828'], ambrier: ['#64492f', '#7a5b3a', '#4d3825'],
  blancfut: ['#a99b82', '#bfb296', '#7d705b'], veilleur: ['#443628', '#57452f', '#362a1f'],
};
const PULP = '#b8925c', PULP_DARK = '#94703f', ROTTEN = '#8a6a44', HOLE = '#1d150e', DUST = '#d3b27a', MOSS = ['#6f7f3a', '#5c6d33'];
const STICKS = ['#7a5c40', '#8a6a48', '#6b4f37', '#947450'];
/** Hauteur du cœur du tronc : il s'est un peu enfoncé en tombant. */
export const HEART = LOG.wide - 0.05;
const RINGS = 9, SIDES = 14;

/** Tronc couché le long de +z, la souche et ses racines à l'origine. */
export function buildLog(kind: Tree, stage: LogStage, seed: number): THREE.BufferGeometry {
  const b = new MeshBuilder(), rnd = createRng(seed * 7919 + 17), [bark, light, deep] = SKIN[kind], hollow = stage === 'creux' || stage === 'garni', old = stage !== 'frais';
  // Mêmes bosses à tous les âges : c'est bien le même tronc qu'on retrouve.
  const knob = Array.from({ length: SIDES }, () => between(rnd, 0.94, 1.07)), wave = Array.from({ length: RINGS + 1 }, () => between(rnd, 0.97, 1.03));
  const sway = (u: number) => Math.sin(u * 2.4 + seed) * 0.035;
  const at = (i: number, k: number, inner = 1): [number, number, number] => {
    const u = i / RINGS, a = (k / SIDES) * Math.PI * 2, flare = 1 + Math.max(0, 0.16 - u) * 1.5, r = LOG.wide * (1 - u * 0.12) * flare * knob[k % SIDES] * wave[i] * inner;
    // Le bout cassé n'est pas droit.
    const torn = i === RINGS ? Math.sin(k * 1.7 + seed) * 0.045 * Math.max(0, inner - 0.35) + (1 - inner) * 0.03 : 0;
    return [Math.cos(a) * r + sway(u), Math.max(-0.06, HEART + Math.sin(a) * r * 0.97), u * LOG.long + torn];
  };
  const faces = new Map<string, number[]>();
  const quad = (p: number[], q: number[], r: number[], s: number[], tone: string) => void (faces.get(tone) ?? faces.set(tone, []).get(tone)!).push(...p, ...q, ...r, ...p, ...r, ...s);
  for (let i = 0; i < RINGS; i++) for (let k = 0; k < SIDES; k++) quad(at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k), (k * 5 + i * 3) % 7 === 0 ? light : (k * 3 + i) % 5 === 0 ? deep : bark);
  const mid = (i: number): [number, number, number] => [sway(i / RINGS), HEART, (i / RINGS) * LOG.long];
  const cap = (i: number, k: number, inner: number, outer: number, tone: string) => quad(at(i, k, inner), at(i, k, outer), at(i, k + 1, outer), at(i, k + 1, inner), tone);
  for (let k = 0; k < SIDES; k++) {
    // La souche reste pleine de terre.
    const [mx, my, mz] = mid(0), p = at(0, k), q = at(0, k + 1);
    (faces.get('#4b3c2b') ?? faces.set('#4b3c2b', []).get('#4b3c2b')!).push(mx, my, mz - 0.05, ...q, ...p);
    if (!hollow) {
      cap(RINGS, k, 0.9, 1, deep);
      for (const [from, to, tone] of [[0.72, 0.9, PULP], [0.6, 0.72, PULP_DARK], [0.4, 0.6, PULP], [0.3, 0.4, PULP_DARK], [0.02, 0.3, old ? HOLE : PULP]] as const) cap(RINGS, k, from, to, tone);
    } else {
      // Il ne reste que l'écorce, et un peu de bois rongé.
      cap(RINGS, k, 0.93, 1, deep);
      cap(RINGS, k, 0.8, 0.93, k % 3 ? ROTTEN : PULP_DARK);
      for (let i = RINGS; i > 2; i--) quad(at(i, k, 0.8), at(i, k + 1, 0.8), at(i - 1, k + 1, 0.8), at(i - 1, k, 0.8), i > RINGS - 2 ? '#5e4529' : i > RINGS - 4 ? '#3a2a1a' : HOLE);
      const [cx, cy, cz] = mid(2), u = at(2, k, 0.8), v = at(2, k + 1, 0.8);
      (faces.get(HOLE) ?? faces.set(HOLE, []).get(HOLE)!).push(cx, cy, cz, ...u, ...v);
    }
  }
  for (const [tone, points] of faces) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.computeVertexNormals();
    b.add(g, tone);
  }

  // Racines arrachées, encore pleines de terre.
  b.ball(0.3, '#5f4a32', { at: [0, HEART * 0.75, -0.08], scale: [1.15, 0.95, 0.5] }, 1);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + between(rnd, -0.2, 0.2), long = between(rnd, 0.32, 0.62), up = Math.sin(a) * long * 0.9;
    const tip: [number, number, number] = [Math.cos(a) * (0.25 + long), Math.max(-0.05, HEART + 0.03 + up), between(rnd, -0.4, -0.12)];
    horn(b, [[Math.cos(a) * 0.2, HEART + Math.sin(a) * 0.2, 0.1], [Math.cos(a) * (0.3 + long * 0.35), Math.max(0, HEART + up * 0.6), -0.1], tip], 0.095, 0.02, i % 2 ? bark : deep, 6, 5);
  }
  // Moignons des branches qu'on a prises.
  for (const [u, a] of [[0.34, 1.1], [0.55, 2.2], [0.78, 0.9]] as const) {
    const r = LOG.wide * 0.9, x = Math.cos(a) * r, y = HEART + Math.sin(a) * r, z = u * LOG.long, l = between(rnd, 0.1, 0.17);
    b.cylinder(0.035, 0.055, l, 6, bark, { at: [x + Math.cos(a) * l * 0.4, y + Math.sin(a) * l * 0.4, z], rot: [0.25, 0, a - Math.PI / 2] });
    b.cylinder(0.033, 0.033, 0.012, 6, old ? ROTTEN : PULP, { at: [x + Math.cos(a) * l * 0.92, y + Math.sin(a) * l * 0.92, z + 0.018], rot: [0.25, 0, a - Math.PI / 2] });
  }
  if (!old) {
    // Tout frais : des éclats de bois clair autour de la cassure.
    for (let i = 0; i < 9; i++) b.box(between(rnd, 0.03, 0.06), 0.014, between(rnd, 0.06, 0.15), i % 2 ? PULP : '#cfae78', { at: [between(rnd, -0.5, 0.5), 0.012, LOG.long + between(rnd, 0.05, 0.55)], rot: [0, between(rnd, 0, 6), between(rnd, -0.2, 0.2)] });
    return b.build();
  }

  const moss = hollow ? 44 : 20;
  for (let i = 0; i < moss; i++) {
    const a = 1.57 + between(rnd, -1, 1) * between(rnd, 0.2, 1.15), z = between(rnd, 0.1, LOG.long - 0.12), r = LOG.wide * 0.93;
    b.ball(between(rnd, 0.035, 0.075), MOSS[i % 2], { at: [Math.cos(a) * r + sway(z / LOG.long), HEART + Math.sin(a) * r, z], scale: [1.2, 0.5, 1.5], rot: [0, 0, a - Math.PI / 2] }, 1);
  }
  if (stage === 'nid') {
    // Les galeries, et la sciure qui en tombe.
    for (let i = 0; i < 16; i++) {
      const a = i % 2 ? between(rnd, 0.25, 1.3) : between(rnd, 1.85, 2.9), z = between(rnd, 0.3, LOG.long - 0.15), r = LOG.wide * 1.0;
      b.cylinder(0.028, 0.028, 0.02, 7, HOLE, { at: [Math.cos(a) * r + sway(z / LOG.long), HEART + Math.sin(a) * r, z], rot: [0, 0, a - Math.PI / 2], scale: [1, 1, between(rnd, 0.9, 1.5)] });
    }
    for (let i = 0; i < 7; i++) b.ball(between(rnd, 0.07, 0.13), i % 3 ? DUST : '#c09a5e', { at: [(i % 2 ? 1 : -1) * between(rnd, 0.36, 0.48), 0.01, between(rnd, 0.35, LOG.long)], scale: [1.2, 0.35, 1.3] }, 1);
    b.ball(0.16, DUST, { at: [0.02, 0.02, LOG.long + 0.12], scale: [1.5, 0.35, 0.9] }, 1);
  }
  // Champignons en étagère, là où le bois est tendre.
  for (let i = 0; i < (hollow ? 6 : 4); i++) {
    const s = i % 2 ? 1 : -1, z = 0.55 + (i % 3) * 0.12 + (i > 2 ? 0.85 : 0), y = HEART + 0.02 + (i % 3) * 0.075, w = 0.09 - (i % 3) * 0.015;
    b.add(new THREE.CylinderGeometry(w, w * 0.7, 0.026, 9, 1, false, 0, Math.PI), i % 3 ? '#d9a765' : '#e8cf9a', { at: [s * (LOG.wide * 0.95), y, z], rot: [0, s > 0 ? 0 : Math.PI, 0] });
  }
  for (let i = 0; i < (hollow ? 20 : 9); i++) {
    const s = i % 2 ? 1 : -1, tall = between(rnd, 0.14, 0.34);
    b.cylinder(0, 0.016, tall, 3, ['#8a9a3e', '#a3a24a', '#758a38'][i % 3], { at: [s * between(rnd, 0.36, 0.47), tall / 2 - 0.02, between(rnd, 0, LOG.long)], rot: [between(rnd, -0.3, 0.3), 0, s * between(rnd, -0.4, 0.1)] });
  }
  return b.build();
}

/** Couvercle : des baguettes côte à côte, deux traverses ficelées, une branche tordue pour poignée. À plat, centre à l'origine. */
export function layLid(b: MeshBuilder, seed = 1, R = LOG.wide * 0.9) {
  const rnd = createRng(seed * 31 + 11), step = R / 4.4;
  for (let i = -4; i <= 4; i++) {
    const x = i * step, half = Math.sqrt(Math.max(0.012, R * R - x * x));
    b.tube([[x, between(rnd, -0.004, 0.004), -half], [x + between(rnd, -0.006, 0.006), 0.006, 0], [x, 0, half + between(rnd, -0.01, 0.02)]], step * 0.54, STICKS[(i + 8) % 4], 5, 5);
  }
  for (const z of [-0.42 * R, 0.42 * R]) {
    b.tube([[-0.82 * R, 0.045, z], [0, 0.052, z + 0.01], [0.82 * R, 0.043, z]], 0.024, STICKS[1], 5, 5);
    for (const x of [-2, 1]) lash(b, [x * step, 0.045, z], [1, 0, 0], 0.036, 3, 0.009);
  }
  b.tube([[-0.02, 0.05, -0.4 * R], [-0.03, 0.14, -0.2 * R], [0.02, 0.16, 0.06 * R], [0, 0.12, 0.3 * R], [0.01, 0.05, 0.42 * R]], 0.022, STICKS[3], 10, 5);
}

/** Étiquette d'écorce, pendue à une ficelle : son nom s'écrit dessus. Attache à l'origine, face vers +z. */
export function buildTag(): THREE.BufferGeometry {
  const b = new MeshBuilder();
  strand(b, [[-0.1, 0.08, -0.02], [-0.04, 0.0, 0.015], [0, -0.02, 0.02]], 0.007);
  strand(b, [[0.1, 0.085, -0.02], [0.05, 0.0, 0.015], [0, -0.02, 0.02]], 0.007);
  b.group({ at: [0, -0.1, 0.02], rot: [0, 0, 0.05] }, () => {
    b.box(0.3, 0.15, 0.014, '#e3cfa0').box(0.31, 0.16, 0.008, '#a78554', { at: [0, 0, -0.008] });
    b.cylinder(0.012, 0.012, 0.02, 6, '#5a4026', { at: [0, 0.062, 0.002], rot: [Math.PI / 2, 0, 0] });
  });
  return b.build();
}

/** Un tronc dans le monde : son corps selon son âge, et son couvercle qui s'écarte. */
export class LogView {
  readonly group = new THREE.Group();
  private body: THREE.Mesh | null = null;
  private lid = new THREE.Group();
  private stage: LogStage | null = null;
  private ajar = 0;

  constructor(private kind: Tree, private seed: number, private matter: (moss: number) => THREE.Material) {
    const b = new MeshBuilder();
    layLid(b, seed);
    const wood = matter(0), door = new THREE.Mesh(b.build(), wood), tag = new THREE.Mesh(buildTag(), wood);
    // Debout devant l'ouverture, la poignée vers l'extérieur ; l'étiquette pend à la poignée.
    door.rotation.x = Math.PI / 2;
    tag.position.set(0, -0.02, 0.19);
    this.lid.add(door, tag);
    this.lid.traverse((o) => (o.castShadow = o.receiveShadow = true));
    this.group.add(this.lid);
  }

  /** Refait le corps s'il a changé d'âge. Vrai si c'est le cas. */
  show(stage: LogStage): boolean {
    if (stage === this.stage) return false;
    this.stage = stage;
    this.body?.removeFromParent();
    this.body?.geometry.dispose();
    this.body = new THREE.Mesh(buildLog(this.kind, stage, this.seed), this.matter(stage === 'frais' ? 0.05 : stage === 'nid' ? 0.3 : 0.55));
    this.body.castShadow = this.body.receiveShadow = true;
    this.group.add(this.body);
    this.lid.visible = stage === 'garni';
    return true;
  }

  update(dt: number, open: boolean) {
    this.ajar += ((open ? 1 : 0) - this.ajar) * (1 - Math.exp(-6 * dt));
    const o = this.ajar, out = Math.sin(o * Math.PI) * 0.18;
    // Il se décolle, puis se pose contre le flanc du tronc.
    this.lid.position.set(o * (LOG.wide + 0.17), HEART - 0.01 * o, LOG.long + 0.05 + out * 1.6 - o * 0.42);
    this.lid.rotation.set(-0.24 * o, o * 1.42, 0, 'YXZ');
  }
}
