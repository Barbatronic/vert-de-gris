import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { clamp, damp } from '@shared/math';
import { styledMaterial } from '../render/atmosphere';
import { type Ring, bead, horn, skin } from './soft';

export type InsectKind = 'luciole' | 'papillon' | 'abeille' | 'libellule' | 'scarabee' | 'cigale' | 'coccinelle' | 'phalene';

/** `air` : il vole. `home` : accroché à un gîte, il dort presque. `haste` : il s'enfuit. `far` : trop loin pour voir ses pattes. */
export interface InsectPose { air: boolean; home?: boolean; haste?: boolean; far?: boolean }

type Point = readonly [number, number];
type Wing = THREE.Object3D;

/** Matières partagées par tous : un insecte de plus ne coûte presque rien. */
let shared: { body: THREE.Material; wing: THREE.Material; glass: THREE.Material; shell: THREE.Material } | null = null;
const matter = () => {
  if (shared) return shared;
  const glass = styledMaterial({ foliage: true, flutter: false, grain: 0.02 });
  Object.assign(glass, { transparent: true, opacity: 0.5, depthWrite: false });
  const shell = styledMaterial({ grain: 0.04, flat: false });
  shell.side = THREE.DoubleSide;
  return (shared = { body: styledMaterial({ grain: 0.05, flat: false }), wing: styledMaterial({ foliage: true, flutter: false, grain: 0.05 }), glass, shell });
};

/** Tout est dessiné en décimètres, plus facile à lire, puis réduit. */
const UNIT = 0.1;
const mix = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

/** Une aile : son contour, rempli en éventail depuis l'attache. `ink` choisit la couleur selon la distance (0 à 1) et le secteur. */
function wing(b: MeshBuilder, side: number, root: Point, outline: readonly Point[], ink: (far: number, sector: number) => string, steps: readonly number[] = [0, 0.42, 0.7, 0.88, 1]) {
  const by = new Map<string, number[]>(), arch = (t: number) => Math.sin(t * Math.PI) * 0.045;
  const at = (k: number, t: number) => [(root[0] + (outline[k][0] - root[0]) * t) * side, arch(t), root[1] + (outline[k][1] - root[1]) * t];
  for (let k = 0; k < outline.length - 1; k++) for (let i = 0; i < steps.length - 1; i++) {
    const [t, u] = [steps[i], steps[i + 1]], tone = ink((t + u) / 2, k), to = by.get(tone) ?? by.set(tone, []).get(tone)!;
    const p = at(k, t), q = at(k + 1, t), r = at(k + 1, u), s = at(k, u), flip = side > 0;
    for (const v of flip ? [p, r, q, p, s, r] : [p, q, r, p, r, s]) to.push(...v);
  }
  for (const [tone, points] of by) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    b.add(g, tone);
  }
}

/** Un rond de couleur sur l'aile, vu de dessus comme de dessous. */
const dot = (b: MeshBuilder, x: number, z: number, r: number, color: string, lift = 0.05) => {
  for (const y of [lift, -0.012]) b.add(new THREE.CircleGeometry(r, 9).rotateX(-Math.PI / 2), color, { at: [x, y, z] });
};

/** Demi-coque du dos : `u` de l'avant vers l'arrière, `v` du milieu vers le bord. */
function halfShell(b: MeshBuilder, side: number, [rx, ry]: Point, [front, back]: Point, ink: (u: number, v: number) => string, dots: readonly (readonly [number, number, number])[] = [], spot = '#1f1a18') {
  const at = (u: number, v: number) => {
    const w = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u * 2 - 1), 2.4)), 0.5), a = v * 1.72;
    return new THREE.Vector3(side * (0.012 + Math.sin(a) * rx * w), Math.cos(a) * ry * w, front + (back - front) * u);
  };
  const by = new Map<string, number[]>(), U = 10, V = 6;
  for (let i = 0; i < U; i++) for (let k = 0; k < V; k++) {
    const u = i / U, v = k / V, tone = ink(u + 0.5 / U, v + 0.5 / V), to = by.get(tone) ?? by.set(tone, []).get(tone)!;
    const p = at(u, v), q = at(u + 1 / U, v), r = at(u + 1 / U, v + 1 / V), s = at(u, v + 1 / V);
    for (const x of side < 0 ? [p, q, r, p, r, s] : [p, r, q, p, s, r]) to.push(...x.toArray());
  }
  // Une normale de bille suffit, et elle ne montre pas les facettes.
  const round = (points: number[]) => {
    const mid = (front + back) / 2, long = (front - back) / 2, n: number[] = [];
    for (let i = 0; i < points.length; i += 3) n.push(...new THREE.Vector3(points[i] / (rx * rx), points[i + 1] / (ry * ry), (points[i + 2] - mid) / (long * long)).normalize().toArray());
    return n;
  };
  const put = (points: number[], tone: string) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(round(points), 3));
    b.add(g, tone);
  };
  for (const [tone, points] of by) put(points, tone);
  for (const [u, v, r] of dots) {
    // Le point épouse la coque : chaque sommet est reposé dessus.
    const c = at(u, v), e = 0.02, du = at(u + e, v).sub(at(u - e, v)).normalize(), dv = at(u, v + e).sub(at(u, v - e)).normalize(), out = dv.clone().cross(du).multiplyScalar(-side).normalize(), points: number[] = [];
    if (out.y < 0 && c.y > 0.05) out.negate();
    const rim = (k: number) => c.clone().addScaledVector(du, Math.cos((k / 10) * 6.2832) * r).addScaledVector(dv, Math.sin((k / 10) * 6.2832) * r).addScaledVector(out, 0.012);
    for (let k = 0; k < 10; k++) points.push(...c.clone().addScaledVector(out, 0.03).toArray(), ...rim(k).toArray(), ...rim(k + 1).toArray());
    put(points, spot);
  }
}

/** Six pattes : attache, genou, pied. Le corps est posé à `high` au-dessus du sol. */
function sixLegs(b: MeshBuilder, color: string, wide: number, high: number, reach: number, thick = 0.028, z0 = 0.18, spread = 0.26) {
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const z = z0 - i * 0.19, fz = z + (1 - i) * spread;
    horn(b, [[s * wide, -0.04, z], [s * (wide + reach * 0.5), high * 0.35, (z + fz) / 2], [s * (wide + reach * 0.85), -high * 0.75, fz * 0.98], [s * (wide + reach), -high, fz + 0.03 * (1 - i)]], thick, thick * 0.55, color, 6, 4);
  }
}

/** Une paire d'antennes, à part pour qu'elles frémissent. */
function feelers(points: Point3[], thick: number, color: string, more?: (b: MeshBuilder, side: number) => void): MeshBuilder {
  const b = new MeshBuilder();
  for (const s of [-1, 1]) {
    horn(b, points.map(([x, y, z]) => [x * s, y, z] as [number, number, number]), thick, thick * 0.7, color, 6, 4);
    more?.(b, s);
  }
  return b;
}
type Point3 = readonly [number, number, number];

interface Build {
  body: MeshBuilder;
  spark: MeshBuilder;
  legs: MeshBuilder;
  feel: MeshBuilder;
  feelAt: Point3;
  /** Attache des ailes, puis de quoi dessiner celles d'un côté : avant, arrière. */
  hinge: Point3;
  wings: ((b: MeshBuilder, side: number) => void)[];
  glass?: boolean;
  shell?: (b: MeshBuilder, side: number) => void;
  shellAt?: Point3;
  /** Hauteur du corps quand il est posé. */
  high: number;
  /** Inclinaison en vol : positif, le nez monte. */
  nose: number;
  beat: number;
}

const FUR = (b: MeshBuilder, color: string, r: number, [x, y, z]: Point3, n: number, long: number, seed = 1) => {
  // Quelques mèches qui dépassent : on lit le duvet dans la silhouette.
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + seed, h = 1 - ((i + 0.5) / n) * 1.5, w = Math.sqrt(Math.max(0, 1 - h * h)), d = new THREE.Vector3(Math.cos(a) * w, h, Math.sin(a) * w);
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().add(new THREE.Vector3(0, 0, -0.45)).normalize()));
    b.cylinder(0, r * 0.24, long, 4, color, { at: [x + d.x * r * 0.97, y + d.y * r * 0.97, z + d.z * r * 0.97], rot: [e.x, e.y, e.z] });
  }
};
/** Aile de verre : une seule teinte claire, un liseré, et de fines nervures. */
function pane(b: MeshBuilder, side: number, root: Point, outline: readonly Point[], clear: string, line: string, thick = 0.016) {
  wing(b, side, root, outline, (far) => (far > 0.95 ? line : clear), [0, 0.42, 0.7, 0.95, 1]);
  outline.forEach(([x, z], k) => {
    if (k < 2 || k > outline.length - 2) return;
    const dx = x - root[0], dz = z - root[1], long = Math.hypot(dx, dz) * 0.95;
    for (const y of [0.052, -0.004]) b.add(new THREE.PlaneGeometry(long, thick).rotateX(-Math.PI / 2), line, { at: [side * (root[0] + dx * 0.475), y, root[1] + dz * 0.475], rot: [0, Math.atan2(-dz, dx * side), 0] });
  });
}

const BUILDS: Record<InsectKind, (tone: string) => Build> = {
  papillon(tone) {
    const body = new MeshBuilder(), spark = new MeshBuilder(), legs = new MeshBuilder(), dark = '#3b2c24', edge = mix(tone, dark, 0.72), pale = mix(tone, '#fffaf0', 0.55);
    skin(body, [[-0.72, -0.03, 0.02, 0.02], [-0.6, -0.02, 0.06, 0.06], [-0.3, 0, 0.085, 0.085], [-0.1, 0.02, 0.07, 0.07], [0.02, 0.05, 0.13, 0.13], [0.2, 0.06, 0.15, 0.15], [0.34, 0.06, 0.09, 0.09]], (_x, _y, z) => (z > -0.06 ? '#6b5240' : dark), 8);
    FUR(body, '#836850', 0.14, [0, 0.06, 0.14], 14, 0.13);
    body.ball(0.13, '#4d3a2e', { at: [0, 0.08, 0.44] }, 2);
    for (const s of [-1, 1]) bead(body, spark, s, 0.082, 0.95, [0.095, 0.1, 0.48]);
    // Sa trompe, enroulée.
    body.add(new THREE.TorusGeometry(0.045, 0.012, 4, 9).rotateY(Math.PI / 2), dark, { at: [0, -0.02, 0.56] });
    sixLegs(legs, dark, 0.05, 0.3, 0.26, 0.016, 0.2, 0.2);
    const feel = feelers([[0.04, 0, 0], [0.13, 0.16, 0.2], [0.24, 0.26, 0.46]], 0.012, dark, (b, s) => b.ball(0.032, dark, { at: [0.245 * s, 0.265, 0.48], scale: [0.8, 0.8, 1.5] }, 1));
    const front: Point[] = [[0.05, 0.2], [0.42, 0.66], [0.82, 0.95], [1.12, 1.04], [1.27, 0.93], [1.25, 0.68], [1.13, 0.42], [1.02, 0.18], [0.74, 0.04], [0.3, 0.0], [0.05, 0.02]];
    const back: Point[] = [[0.05, 0.12], [0.5, 0.12], [0.88, 0.05], [1.05, -0.16], [1.03, -0.42], [0.88, -0.66], [0.64, -0.8], [0.42, -0.72], [0.24, -0.46], [0.05, -0.14]];
    return { body, spark, legs, feel, feelAt: [0, 0.15, 0.5], hinge: [0.06, 0.13, 0.08], high: 0.3, nose: 0.22, beat: 24, wings: [
      (b, s) => {
        wing(b, s, [0, 0.06], front, (far) => (far > 0.88 ? edge : far < 0.42 ? pale : tone));
        dot(b, 0.74 * s, 0.5, 0.075, edge);
        for (const [x, z] of [[1.13, 0.86], [1.12, 0.62], [1.02, 0.4]]) dot(b, x * s, z, 0.035, pale, 0.03);
      },
      (b, s) => {
        wing(b, s, [0, 0], back, (far) => (far > 0.88 ? edge : far < 0.42 ? pale : tone));
        for (const [x, z] of [[0.93, -0.2], [0.89, -0.42], [0.74, -0.61]]) dot(b, x * s, z, 0.034, pale, 0.03);
      },
    ] };
  },

  phalene(tone) {
    const body = new MeshBuilder(), spark = new MeshBuilder(), legs = new MeshBuilder(), deep = mix(tone, '#4e453c', 0.6), pale = mix(tone, '#fffaf0', 0.5);
    skin(body, [[-0.66, -0.03, 0.03, 0.03], [-0.54, -0.02, 0.1, 0.09], [-0.28, 0, 0.15, 0.14], [-0.04, 0.03, 0.16, 0.16], [0.16, 0.06, 0.21, 0.2], [0.34, 0.07, 0.17, 0.17]], (_x, _y, z) => (z < -0.45 ? deep : z < -0.16 ? tone : pale), 9);
    FUR(body, pale, 0.2, [0, 0.07, 0.2], 24, 0.17);
    body.ball(0.15, tone, { at: [0, 0.07, 0.44] }, 2);
    for (const s of [-1, 1]) bead(body, spark, s, 0.085, 0.85, [0.105, 0.09, 0.49]);
    sixLegs(legs, deep, 0.07, 0.24, 0.24, 0.02, 0.2, 0.2);
    // Antennes en plume.
    const feel = feelers([[0.05, 0, 0], [0.2, 0.09, 0.14], [0.42, 0.1, 0.24]], 0.012, deep, (b, s) => {
      for (let i = 0; i < 7; i++) { const u = 0.2 + i * 0.12, l = 0.15 * Math.sin(u * 2.7); b.box(0.012, 0.008, l, deep, { at: [s * (0.05 + u * 0.36), 0.02 + u * 0.09, u * 0.26], rot: [0, s * 0.35, 0] }); }
    });
    const front: Point[] = [[0.04, 0.2], [0.5, 0.5], [0.95, 0.68], [1.24, 0.66], [1.33, 0.52], [1.26, 0.28], [1.1, 0.04], [0.88, -0.16], [0.5, -0.2], [0.05, -0.08]];
    const back: Point[] = [[0.04, 0.06], [0.5, 0.05], [0.84, -0.06], [0.92, -0.3], [0.8, -0.54], [0.54, -0.64], [0.28, -0.52], [0.05, -0.16]];
    const zones = (far: number) => (far > 0.93 ? pale : far > 0.84 ? deep : far > 0.62 ? tone : far > 0.54 ? deep : far > 0.3 ? pale : tone);
    return { body, spark, legs, feel, feelAt: [0, 0.16, 0.5], hinge: [0.08, 0.14, 0.1], high: 0.22, nose: 0.16, beat: 18, wings: [
      (b, s) => {
        wing(b, s, [0, 0.06], front, zones, [0, 0.3, 0.54, 0.62, 0.84, 0.93, 1]);
        dot(b, 0.83 * s, 0.28, 0.12, deep), dot(b, 0.83 * s, 0.28, 0.085, '#f2ecd6', 0.058), dot(b, 0.83 * s, 0.28, 0.04, '#3a2f28', 0.066);
      },
      (b, s) => wing(b, s, [0, 0], back, (far) => (far > 0.9 ? deep : far > 0.5 ? tone : pale)),
    ] };
  },

  abeille() {
    const body = new MeshBuilder(), spark = new MeshBuilder(), legs = new MeshBuilder(), gold = '#e2a138', dark = '#3d2a1d', cream = '#f4e9d0';
    skin(body, [[-0.8, 0, 0.05, 0.05], [-0.74, 0.01, 0.2, 0.19], [-0.6, 0.02, 0.33, 0.32], [-0.42, 0.04, 0.41, 0.4], [-0.22, 0.06, 0.43, 0.42], [-0.04, 0.08, 0.39, 0.38], [0.08, 0.09, 0.36, 0.36], [0.26, 0.1, 0.39, 0.38], [0.44, 0.09, 0.33, 0.32], [0.54, 0.08, 0.2, 0.2]], (_x, _y, z) => (z < -0.6 ? cream : z < -0.42 ? dark : z < -0.22 ? gold : z < -0.04 ? dark : gold), 12);
    FUR(body, '#efb550', 0.37, [0, 0.1, 0.26], 34, 0.17);
    FUR(body, cream, 0.22, [0, 0.01, -0.68], 9, 0.13, 2.2);
    skin(body, [[0.5, 0.05, 0.18, 0.18], [0.6, 0.05, 0.27, 0.25], [0.76, 0.04, 0.27, 0.25], [0.88, 0.0, 0.18, 0.17], [0.93, -0.02, 0.08, 0.07]], (_x, y, z) => (z > 0.8 && y < 0.1 ? cream : '#c98a34'), 12, true);
    for (const s of [-1, 1]) bead(body, spark, s, 0.125, 0.85, [0.2, 0.09, 0.76]);
    sixLegs(legs, dark, 0.2, 0.4, 0.26, 0.04, 0.24, 0.22);
    // Ses deux paniers de pollen.
    for (const s of [-1, 1]) legs.ball(0.085, '#f3b72f', { at: [0.42 * s, -0.14, -0.34], scale: [0.7, 1.25, 0.9] }, 1);
    const feel = feelers([[0.07, 0, 0], [0.13, 0.17, 0.06], [0.17, 0.2, 0.2], [0.2, 0.15, 0.3]], 0.02, dark);
    const front: Point[] = [[0.02, 0.1], [0.4, 0.26], [0.78, 0.33], [0.98, 0.26], [1.03, 0.1], [0.92, -0.06], [0.6, -0.14], [0.25, -0.1], [0.02, -0.03]];
    const back: Point[] = [[0.02, 0], [0.35, 0.02], [0.62, -0.06], [0.68, -0.22], [0.54, -0.34], [0.26, -0.26], [0.02, -0.08]];
    return { body, spark, legs, feel, feelAt: [0, 0.24, 0.82], hinge: [0.16, 0.4, 0.2], high: 0.38, nose: 0.3, beat: 60, glass: true, wings: [
      (b, s) => pane(b, s, [0, 0.03], front, '#eef3f0', '#8d7a63'),
      (b, s) => pane(b, s, [0, 0], back, '#eef3f0', '#8d7a63'),
    ] };
  },

  libellule() {
    const body = new MeshBuilder(), spark = new MeshBuilder(), legs = new MeshBuilder(), blue = '#3f8fb5', deep = '#234f6b', pale = '#a9d3dc';
    const tail: Ring[] = [];
    for (let i = 0; i <= 18; i++) { const u = i / 18; tail.push([-1.62 + u * 1.62, 0.06 - (1 - u) * 0.05, 0.05 + Math.pow(u, 3) * 0.045 + (u < 0.14 ? 0.018 : 0), 0.05 + Math.pow(u, 3) * 0.045]); }
    skin(body, [[-1.66, 0.01, 0.02, 0.02], ...tail, [0.08, 0.09, 0.15, 0.17], [0.24, 0.11, 0.17, 0.2], [0.4, 0.1, 0.13, 0.15], [0.46, 0.08, 0.07, 0.07]], (x, y, z) => (z > 0 ? (Math.abs(x) > 0.1 && y < 0.14 ? pale : blue) : Math.floor((z + 1.71) / 0.09) % 3 === 0 ? deep : blue), 8, true);
    // Deux yeux qui lui font toute la tête, et une petite face claire.
    body.ball(0.1, pale, { at: [0, 0.03, 0.56], scale: [1.1, 0.8, 0.9] }, 2);
    for (const s of [-1, 1]) {
      body.ball(0.155, '#1f3a44', { at: [0.1 * s, 0.13, 0.55], scale: [0.95, 0.95, 1] }, 2);
      spark.ball(0.034, '#fff6e2', { at: [(s > 0 ? 0.155 : -0.075) , 0.235, 0.635] }, 1);
    }
    sixLegs(legs, '#2b2a2a', 0.05, 0.24, 0.2, 0.016, 0.32, 0.16);
    const feel = feelers([[0.03, 0, 0], [0.06, 0.05, 0.06], [0.08, 0.06, 0.13]], 0.009, '#2b2a2a');
    const front: Point[] = [[0.02, 0.06], [0.5, 0.13], [1.0, 0.14], [1.24, 0.1], [1.34, 0.02], [1.26, -0.07], [0.95, -0.11], [0.5, -0.1], [0.02, -0.04]];
    const back: Point[] = [[0.02, 0.05], [0.5, 0.08], [0.95, 0.07], [1.17, 0.02], [1.24, -0.07], [1.12, -0.18], [0.8, -0.25], [0.4, -0.23], [0.02, -0.07]];
    const tip = (b: MeshBuilder, x: number, z: number) => { for (const y of [0.02, -0.014]) b.add(new THREE.PlaneGeometry(0.12, 0.045).rotateX(-Math.PI / 2), deep, { at: [x, y, z] }); };
    return { body, spark, legs, feel, feelAt: [0, 0.22, 0.62], hinge: [0.07, 0.27, 0.27], high: 0.22, nose: 0, beat: 48, glass: true, wings: [
      (b, s) => (pane(b, s, [0, 0.01], front, '#dcecec', '#5f8794'), tip(b, 1.1 * s, 0.095)),
      (b, s) => (pane(b, s, [0, 0], back, '#dcecec', '#5f8794'), tip(b, 1.02 * s, 0.02)),
    ] };
  },

  coccinelle(tone) {
    const body = new MeshBuilder(), spark = new MeshBuilder(), legs = new MeshBuilder(), dark = '#2a211d', cream = '#f6ecd6', deep = mix(tone, '#6e1410', 0.45);
    skin(body, [[-0.5, 0.0, 0.1, 0.06], [-0.4, 0.02, 0.32, 0.18], [-0.1, 0.02, 0.44, 0.26], [0.18, 0.02, 0.4, 0.24], [0.32, 0.02, 0.26, 0.18]], () => dark, 10);
    // Le collier noir, deux joues blanches, et la tête qui dépasse.
    skin(body, [[0.26, 0.04, 0.38, 0.32], [0.36, 0.03, 0.37, 0.28], [0.47, 0.02, 0.29, 0.21], [0.52, 0.01, 0.18, 0.14]], (x) => (Math.abs(x) > 0.23 ? cream : dark), 14, true);
    skin(body, [[0.44, 0.02, 0.2, 0.15], [0.55, 0.01, 0.22, 0.17], [0.66, -0.01, 0.17, 0.13], [0.71, -0.03, 0.08, 0.06]], () => '#6a4d3c', 12);
    for (const s of [-1, 1]) bead(body, spark, s, 0.085, 0.8, [0.165, 0.045, 0.61]);
    sixLegs(legs, dark, 0.28, 0.24, 0.24, 0.032, 0.2, 0.22);
    const feel = feelers([[0.06, 0, 0], [0.15, 0.03, 0.1], [0.2, 0.06, 0.19]], 0.015, '#6b4a30', (b, s) => b.ball(0.026, '#6b4a30', { at: [0.205 * s, 0.062, 0.2] }, 1));
    const back: Point[] = [[0.02, 0.08], [0.5, 0.2], [0.92, 0.2], [1.06, 0.06], [0.98, -0.12], [0.6, -0.24], [0.02, -0.08]];
    return { body, spark, legs, feel, feelAt: [0, 0.09, 0.66], hinge: [0.1, 0.2, 0.12], high: 0.22, nose: 0.42, beat: 36, glass: true, shellAt: [0, 0.03, 0.3],
      wings: [(b, s) => pane(b, s, [0, 0], back, '#f1ead9', '#a18a6a')],
      // Sept points : trois de chaque côté, et un à cheval sur les deux.
      shell: (b, s) => halfShell(b, s, [0.5, 0.45], [0.02, -0.92], (_u, v) => (v > 0.84 ? deep : tone), [[0.3, 0.52, 0.085], [0.55, 0.36, 0.09], [0.74, 0.62, 0.075], [0.13, 0.05, 0.07]], dark),
    };
  },

  scarabee(tone) {
    const body = new MeshBuilder(), spark = new MeshBuilder(), legs = new MeshBuilder(), dark = '#2b2622', light = mix(tone, '#cfe08a', 0.3), deep = mix(tone, '#16201c', 0.4);
    skin(body, [[-0.72, 0, 0.1, 0.07], [-0.6, 0.02, 0.28, 0.18], [-0.2, 0.02, 0.4, 0.25], [0.16, 0.02, 0.38, 0.25], [0.3, 0.02, 0.28, 0.2]], () => dark, 10);
    skin(body, [[0.2, 0.05, 0.42, 0.34], [0.32, 0.04, 0.41, 0.31], [0.48, 0.02, 0.33, 0.24], [0.58, 0, 0.2, 0.16]], (x, y) => (y > 0.1 && Math.abs(x) < 0.23 ? light : Math.abs(x) > 0.34 ? deep : tone), 14, true);
    skin(body, [[0.52, 0, 0.19, 0.14], [0.64, -0.01, 0.21, 0.15], [0.76, -0.04, 0.17, 0.11], [0.82, -0.06, 0.12, 0.06]], (_x, y) => (y > 0.03 ? tone : deep), 10);
    for (const s of [-1, 1]) bead(body, spark, s, 0.088, 0.85, [0.17, 0.035, 0.68]);
    sixLegs(legs, dark, 0.28, 0.26, 0.3, 0.045, 0.2, 0.26);
    // Trois petites feuilles au bout de chaque antenne.
    const feel = feelers([[0.09, 0, 0], [0.18, 0.05, 0.1], [0.24, 0.08, 0.17]], 0.016, '#7a5230', (b, s) => { for (const a of [-0.45, 0, 0.45]) b.ball(0.05, '#a9703a', { at: [s * (0.27 + Math.abs(a) * 0.01), 0.1 + a * 0.06, 0.22], scale: [0.45, 0.35, 1.3], rot: [a, s * 0.5, 0] }, 1); });
    const back: Point[] = [[0.02, 0.08], [0.55, 0.2], [1.02, 0.2], [1.18, 0.06], [1.08, -0.14], [0.64, -0.26], [0.02, -0.08]];
    return { body, spark, legs, feel, feelAt: [0, 0.05, 0.74], hinge: [0.1, 0.24, 0.08], high: 0.25, nose: 0.5, beat: 38, glass: true, shellAt: [0, 0.03, 0.24],
      wings: [(b, s) => pane(b, s, [0, 0], back, '#efe6d0', '#94744c')],
      shell: (b, s) => halfShell(b, s, [0.46, 0.41], [0.02, -1.06], (u, v) => (v < 0.4 && u > 0.12 && u < 0.72 ? light : v > 0.82 || u > 0.92 ? deep : tone), [[0.62, 0.62, 0.028], [0.72, 0.42, 0.032], [0.8, 0.66, 0.026]], '#ece2c4'),
    };
  },

  luciole(tone) {
    const body = new MeshBuilder(), spark = new MeshBuilder(), legs = new MeshBuilder(), dark = '#4a3a2c', rose = '#e9b98c';
    skin(body, [[-0.6, -0.01, 0.12, 0.1], [-0.44, 0, 0.17, 0.13], [-0.1, 0.01, 0.19, 0.14], [0.2, 0.02, 0.18, 0.14], [0.32, 0.02, 0.12, 0.1]], () => dark, 9);
    // Un col rose et rond, comme un chapeau trop grand, avec la tête dessous.
    skin(body, [[0.2, 0.09, 0.24, 0.1], [0.32, 0.09, 0.27, 0.12], [0.46, 0.08, 0.23, 0.1], [0.55, 0.06, 0.12, 0.06]], (x, y, z) => (Math.abs(x) < 0.07 && y > 0.1 && z < 0.44 ? '#c4755a' : rose), 12, true);
    skin(body, [[0.36, -0.03, 0.13, 0.1], [0.48, -0.035, 0.17, 0.13], [0.6, -0.045, 0.14, 0.11], [0.66, -0.055, 0.07, 0.06]], () => '#6b5340', 9);
    for (const s of [-1, 1]) bead(body, spark, s, 0.09, 0.85, [0.125, -0.02, 0.55]);
    sixLegs(legs, dark, 0.12, 0.24, 0.2, 0.022, 0.2, 0.2);
    const feel = feelers([[0.05, 0, 0], [0.14, 0.08, 0.13], [0.26, 0.09, 0.27]], 0.013, dark);
    const back: Point[] = [[0.02, 0.07], [0.45, 0.17], [0.86, 0.16], [1.0, 0.04], [0.9, -0.12], [0.55, -0.2], [0.02, -0.07]];
    return { body, spark, legs, feel, feelAt: [0, 0.03, 0.6], hinge: [0.07, 0.13, 0.1], high: 0.23, nose: 0.55, beat: 26, glass: true, shellAt: [0, 0.03, 0.24],
      wings: [(b, s) => pane(b, s, [0, 0], back, '#efe6d0', '#8a7458')],
      shell: (b, s) => halfShell(b, s, [0.23, 0.19], [0.02, -0.92], (_u, v) => (v > 0.8 || v < 0.16 ? mix(tone, rose, 0.45) : tone)),
    };
  },

  cigale() {
    const body = new MeshBuilder(), spark = new MeshBuilder(), legs = new MeshBuilder(), gold = '#d0a04a', brown = '#6b4a26', pale = '#efdba4';
    skin(body, [[-0.86, -0.04, 0.04, 0.04], [-0.72, -0.02, 0.14, 0.13], [-0.48, 0.01, 0.26, 0.23], [-0.2, 0.04, 0.33, 0.29], [0.02, 0.06, 0.34, 0.3], [0.24, 0.07, 0.38, 0.31], [0.42, 0.07, 0.38, 0.29], [0.52, 0.06, 0.32, 0.24]], (x, y, z) => (z > 0.02 ? (y > 0.18 && Math.abs(x) > 0.08 && Math.abs(x) < 0.22 ? brown : gold) : Math.floor((z + 2) / 0.12) % 2 ? gold : brown), 12, true);
    // Une tête très large, un œil à chaque bout.
    skin(body, [[0.46, 0.07, 0.34, 0.2], [0.58, 0.06, 0.39, 0.19], [0.7, 0.03, 0.31, 0.17], [0.78, 0, 0.17, 0.11]], (x, y) => (Math.abs(x) < 0.12 && y < 0.1 ? pale : gold), 12, true);
    for (const s of [-1, 1]) bead(body, spark, s, 0.115, 1.0, [0.35, 0.09, 0.62]);
    sixLegs(legs, brown, 0.24, 0.27, 0.22, 0.036, 0.36, 0.2);
    const feel = feelers([[0.1, 0, 0], [0.15, 0.03, 0.08], [0.19, 0.04, 0.16]], 0.011, brown);
    const front: Point[] = [[0.02, 0.08], [0.55, 0.24], [1.1, 0.28], [1.5, 0.18], [1.62, 0.02], [1.48, -0.16], [1.0, -0.28], [0.5, -0.26], [0.02, -0.07]];
    const back: Point[] = [[0.02, 0.04], [0.5, 0.06], [0.86, -0.02], [0.92, -0.2], [0.7, -0.36], [0.35, -0.32], [0.02, -0.08]];
    return { body, spark, legs, feel, feelAt: [0, 0.14, 0.74], hinge: [0.22, 0.26, 0.24], high: 0.26, nose: 0.2, beat: 44, glass: true, wings: [
      (b, s) => pane(b, s, [0, 0.01], front, '#f5edd2', '#a8793a'),
      (b, s) => pane(b, s, [0, 0], back, '#f5edd2', '#a8793a'),
    ] };
  },
};

/** Façons de ranger ses ailes, posé : recul, puis pente. Le papillon et la libellule ne les rangent pas. */
const FOLD: Record<InsectKind, readonly [number, number]> = {
  papillon: [0.12, 1], phalene: [0.62, -0.1], abeille: [1.12, 0.06], libellule: [-0.1, -0.06], coccinelle: [1.3, 0], scarabee: [1.3, 0], luciole: [1.35, 0], cigale: [1.47, -0.5],
};

/** Un vrai petit insecte, sans rien de mécanique : c'est le personnage qui y voit des machines. */
export class InsectBody {
  readonly group = new THREE.Group();
  readonly lamp: THREE.MeshBasicMaterial | null = null;
  private frame = new THREE.Group();
  private legs: THREE.Mesh;
  private feel = new THREE.Group();
  private wings: { at: Wing; side: number; hind: boolean }[] = [];
  private shells: { at: THREE.Object3D; side: number }[] = [];
  private fine: THREE.Object3D[] = [];
  private build: Build;
  private air = 0;
  private open = 0;
  private sleep = 0;
  private phase: number;
  private clock: number;
  private twitch = 0;
  private stretch = 0;

  constructor(readonly kind: InsectKind, tone: string, seed = 0) {
    const m = matter(), made = (this.build = BUILDS[kind](tone));
    this.phase = seed * 3.1;
    this.clock = seed * 7.7;
    this.group.add(this.frame);
    this.frame.scale.setScalar(UNIT);
    const put = (b: MeshBuilder, material: THREE.Material, at?: Point3, into: THREE.Object3D = this.frame) => {
      const mesh = new THREE.Mesh(b.build(), material);
      if (at) mesh.position.set(...at);
      into.add(mesh);
      return mesh;
    };
    put(made.body, m.body);
    this.legs = put(made.legs, m.body);
    this.feel.position.set(...made.feelAt);
    this.frame.add(this.feel);
    put(made.feel, m.body, undefined, this.feel);
    this.fine = [this.legs, this.feel, put(made.spark, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))];
    for (const side of [-1, 1]) {
      made.wings.forEach((draw, i) => {
        const b = new MeshBuilder(), hinge = new THREE.Group();
        draw(b, side);
        const mesh = put(b, made.glass ? m.glass : m.wing, undefined, hinge);
        mesh.renderOrder = made.glass ? 1 : 0;
        hinge.rotation.order = 'ZYX';
        hinge.position.set(made.hinge[0] * side, made.hinge[1] - i * 0.015, made.hinge[2] - i * (kind === 'libellule' ? 0.16 : 0.07));
        this.frame.add(hinge);
        this.wings.push({ at: hinge, side, hind: i > 0 });
      });
      if (made.shell) {
        const b = new MeshBuilder(), hinge = new THREE.Group();
        made.shell(b, side);
        put(b, m.shell, undefined, hinge);
        hinge.position.set(...made.shellAt!);
        this.frame.add(hinge);
        this.shells.push({ at: hinge, side });
      }
    }
    if (kind === 'luciole') {
      this.lamp = new THREE.MeshBasicMaterial({ color: '#d8ff9a', fog: false });
      const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 2), this.lamp);
      bulb.scale.set(1, 0.8, 1.25);
      bulb.position.set(0, -0.02, -0.66);
      this.frame.add(bulb);
    }
  }

  /** Un petit mouvement de vie : il se frotte les antennes, ou étire ses ailes. */
  pose(dt: number, { air, home = false, haste = false, far = false }: InsectPose) {
    const { kind, build } = this, t = (this.clock += dt), shell = this.shells.length > 0;
    // Le dos s'ouvre d'abord, les ailes battent ensuite.
    this.open = damp(this.open, air ? 1 : 0, air ? 16 : 9, dt);
    this.air = damp(this.air, air ? 1 : 0, shell && air ? 7 : 11, dt);
    this.sleep = damp(this.sleep, home ? 1 : 0, 2, dt);
    this.phase += dt * build.beat * (haste ? 1.35 : 1);
    if ((this.twitch -= dt) < -1.6 - ((t * 7) % 3)) this.twitch = 0.7;
    if ((this.stretch -= dt) < -9 - ((t * 3) % 7)) this.stretch = 1.1;
    const fly = this.air, rest = 1 - fly, beat = Math.sin(this.phase), awake = 1 - this.sleep;

    for (const part of this.fine) part.visible = !far;
    // En l'air, les pattes pendent et se replient.
    this.legs.scale.set(1 - fly * 0.35, 1 - fly * 0.25, 1 - fly * 0.2);
    this.legs.rotation.x = -fly * (kind === 'abeille' ? 0.45 : 0.3);
    const busy = this.twitch > 0 ? Math.sin(this.twitch * 22) * 0.16 * awake : 0;
    this.feel.rotation.set(busy + Math.sin(t * 1.7) * 0.05 + this.sleep * 0.3 - fly * 0.25, 0, Math.sin(t * 2.3) * 0.04);

    const [back, slope] = FOLD[kind];
    // Un coup d'ailes pour s'étirer, ou un frisson du dos.
    const flutter = this.stretch > 0 && awake > 0.6 ? Math.sin((1.1 - this.stretch) * Math.PI / 1.1) : 0;
    for (const { at, side, hind } of this.wings) {
      let sweep = back * rest, lift = 0, size = 1;
      const late = hind ? (kind === 'libellule' ? 2.4 : 0.55) : 0, stroke = Math.sin(this.phase - late);
      if (kind === 'papillon') {
        // Il ouvre et referme ses ailes au soleil ; il dort ailes closes.
        const slow = 0.78 - Math.cos(t * 0.9) * 0.62 * awake + this.sleep * 0.72;
        lift = slow * rest + (stroke * 0.92 + 0.32) * fly;
        sweep = (hind ? -0.05 : 0.16) * rest + (hind ? 0 : stroke * 0.1) * fly;
      } else {
        lift = slope * rest + (stroke * (kind === 'phalene' ? 0.85 : 0.72) + 0.2) * fly;
        if (hind && kind !== 'libellule') sweep = (back - (kind === 'phalene' ? 0.25 : 0.1)) * rest;
        if (kind === 'libellule') lift += (hind ? 0.03 : -0.05) * rest - this.sleep * 0.22, sweep += (hind ? 0.12 : -0.02) * rest - this.sleep * 0.35;
        if (kind === 'abeille' || kind === 'cigale' || kind === 'phalene') lift += flutter * Math.sin(t * 46) * 0.12;
        if (kind === 'phalene') sweep -= flutter * 0.4;
      }
      if (shell) size = 0.3 + 0.7 * Math.max(fly, flutter * 0.35);
      at.visible = !shell || this.open > 0.12 || flutter > 0.2;
      at.scale.setScalar(size);
      at.rotation.set(0, sweep * side, lift * side);
    }
    for (const { at, side } of this.shells) {
      const o = Math.max(this.open, flutter * 0.3);
      at.rotation.set(o * 0.42, -side * o * 0.95, side * o * 0.34);
    }

    // Il respire ; le ventre du cigalvano vibre quand il chante.
    const breath = 1 + Math.sin(t * (home ? 1.3 : 3.1)) * 0.012 * rest, hum = kind === 'cigale' ? Math.sin(t * 60) * 0.012 * rest * clamp(Math.sin(t * 0.7) * 3, 0, 1) * awake : 0;
    this.frame.scale.set(UNIT * (breath + hum), UNIT * (breath - hum), UNIT);
    this.frame.rotation.set(-build.nose * fly + Math.sin(t * 2.6) * 0.05 * fly, 0, Math.sin(t * 1.9) * 0.07 * fly);
    const heave = kind === 'papillon' || kind === 'phalene' ? -beat * 0.1 : Math.sin(t * 5.3) * 0.03;
    this.frame.position.y = UNIT * (build.high * rest * awake + 0.1 * this.sleep + heave * fly);
  }
}

/** Patincelle : un corps en fuseau, quatre longues pattes qui creusent l'eau, et deux petites devant pour manger. */
export function createSkater(): THREE.Group {
  const b = new MeshBuilder(), spark = new MeshBuilder(), dark = '#4a4438', group = new THREE.Group();
  skin(b, [[-0.72, 0, 0.02, 0.02], [-0.5, 0.01, 0.08, 0.07], [-0.1, 0.02, 0.12, 0.1], [0.25, 0.02, 0.12, 0.1], [0.42, 0.01, 0.08, 0.07]], (_x, y) => (y < 0 ? '#d9cfae' : dark), 8);
  b.ball(0.11, '#5d5546', { at: [0, 0.02, 0.5], scale: [1.05, 0.85, 1] }, 2);
  for (const s of [-1, 1]) {
    bead(b, spark, s, 0.065, 1, [0.095, 0.05, 0.53]);
    horn(b, [[0.06 * s, 0, 0.12], [0.6 * s, 0.34, 0.42], [1.25 * s, -0.2, 0.92]], 0.022, 0.012, dark, 7, 4);
    horn(b, [[0.06 * s, 0, -0.08], [0.55 * s, 0.32, -0.5], [1.05 * s, -0.2, -1.2]], 0.022, 0.012, dark, 7, 4);
    horn(b, [[0.05 * s, -0.03, 0.34], [0.16 * s, 0.05, 0.56], [0.13 * s, -0.17, 0.74]], 0.02, 0.012, dark, 5, 4);
    horn(b, [[0.03 * s, 0.07, 0.56], [0.1 * s, 0.14, 0.7], [0.16 * s, 0.1, 0.86]], 0.01, 0.007, dark, 5, 4);
  }
  group.add(new THREE.Mesh(b.build(), styledMaterial({ grain: 0.05 })), new THREE.Mesh(spark.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
  for (const part of group.children) part.scale.setScalar(0.15);
  return new THREE.Group().add(group);
}
