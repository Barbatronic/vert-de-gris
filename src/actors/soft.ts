import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';

export type Ring = [z: number, y: number, rx: number, ry: number];

/** Une seule peau rigide : des anneaux le long de z, colorés selon l'endroit. `whole` : les taches suivent des carrés entiers, sans dents de scie. */
export function skin(b: MeshBuilder, rings: Ring[], tint: (x: number, y: number, z: number) => string, sides = 10, whole = false) {
  const by = new Map<string, number[]>();
  const pt = ([z, y, rx, ry]: Ring, k: number) => {
    const a = ((k + 0.5) / sides) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * rx, y + Math.sin(a) * ry, z);
  };
  const tri = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, c = p.clone().add(q).add(r).divideScalar(3)) => {
    const t = tint(c.x, c.y, c.z);
    (by.get(t) ?? by.set(t, []).get(t)!).push(...p.toArray(), ...q.toArray(), ...r.toArray());
  };
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) {
    const a = pt(rings[i], k), c = pt(rings[i], k + 1), d = pt(rings[i + 1], k), e = pt(rings[i + 1], k + 1);
    const middle = whole ? a.clone().add(c).add(d).add(e).divideScalar(4) : undefined;
    tri(a, c, e, middle);
    tri(a, e, d, middle);
  }
  for (const [end, back] of [[rings[0], true], [rings[rings.length - 1], false]] as const) for (let k = 0; k < sides; k++) {
    const m = new THREE.Vector3(0, end[1], end[0]), a = pt(end, k), c = pt(end, k + 1);
    if (back) tri(m, c, a);
    else tri(m, a, c);
  }
  for (const [t, at] of by) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.computeVertexNormals();
    b.add(g, t);
  }
}

/** Œil : une bille sombre à fleur de peau, avec un éclat. C'est l'éclat qui le rend vivant. */
export function eye(b: MeshBuilder, spark: MeshBuilder, side: number, r: number, out: number) {
  b.ball(r, '#1f1612', { scale: [0.8 - out * 0.2, 1.12, 0.55 + out * 0.2], rot: [0, side * out, 0] }, 2);
  spark.ball(r * 0.27, '#fff6e2', { at: [r * (side > 0 ? 0.5 : 0.16), r * 0.58, r * 0.5] }, 1);
}

/** Bois, corne ou branche : un tube qui s'affine jusqu'au bout. */
export function horn(b: MeshBuilder, points: [number, number, number][], thick: number, thin: number, color: string, steps = 8, sides = 5) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, steps, 1, sides), at = g.attributes.position;
  for (let i = 0; i <= steps; i++) {
    const c = curve.getPointAt(i / steps), r = thick + (thin - thick) * (i / steps);
    for (let k = 0; k <= sides; k++) {
      const n = i * (sides + 1) + k;
      at.setXYZ(n, c.x + (at.getX(n) - c.x) * r, c.y + (at.getY(n) - c.y) * r, c.z + (at.getZ(n) - c.z) * r);
    }
  }
  g.computeVertexNormals();
  b.add(g, color);
}

/** Petit œil rond tourné vers le côté : l'éclat reste collé à la bille, vu de partout. */
export function bead(dark: MeshBuilder, spark: MeshBuilder, side: number, r: number, out: number, [x, y, z]: [number, number, number]) {
  dark.ball(r, '#1f1612', { at: [side * x, y, z], scale: [0.85, 1.12, 0.6], rot: [0, side * out, 0] }, 2);
  const a = side * (out - 0.35);
  spark.ball(r * 0.27, '#fff6e2', { at: [side * x + Math.sin(a) * r * 0.5, y + r * 0.5, z + Math.cos(a) * r * 0.5] }, 1);
}

interface Part { rings: readonly (readonly [number, number])[]; sides: number; from: number; at: Float32Array }
const T = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), O = new THREE.Vector3();

/** Peau souple : des manchons redessinés à chaque image le long d'une ligne. Dos, pattes et queue, sans os ni couture. */
export class Soft {
  readonly mesh: THREE.Mesh;
  private at: Float32Array;
  private parts: Part[] = [];

  constructor(shapes: { rings: [number, number][]; sides: number }[], material: THREE.Material) {
    let n = 0;
    for (const { rings, sides } of shapes) {
      this.parts.push({ rings, sides, from: n, at: new Float32Array(rings.length * sides * 3) });
      n += rings.length * sides * 6 * 3;
    }
    this.at = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n).fill(0.577), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n).fill(1), 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 1.6);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }

  /** Enfile le manchon `i` sur cette ligne, un point par anneau. `right` oriente le premier, `fat` gonfle chacun. */
  lay(i: number, line: readonly THREE.Vector3[], right: THREE.Vector3, fat?: (ring: number) => number) {
    const { rings, sides, at, from } = this.parts[i], last = rings.length - 1;
    R.copy(right);
    for (let r = 0; r <= last; r++) {
      T.copy(line[Math.min(last, r + 1)]).sub(line[Math.max(0, r - 1)]).normalize();
      R.addScaledVector(T, -R.dot(T)).normalize();
      U.crossVectors(T, R);
      const wide = fat ? fat(r) : 1;
      for (let k = 0; k < sides; k++) {
        const a = ((k + 0.5) / sides) * Math.PI * 2;
        O.copy(line[r]).addScaledVector(R, Math.cos(a) * rings[r][0] * wide).addScaledVector(U, Math.sin(a) * rings[r][1] * wide).toArray(at, (r * sides + k) * 3);
      }
    }
    let w = from;
    const put = (r: number, k: number) => {
      const s = (r * sides + (k % sides)) * 3;
      this.at[w++] = at[s];
      this.at[w++] = at[s + 1];
      this.at[w++] = at[s + 2];
    };
    const mid = (r: number) => {
      this.at[w++] = line[r].x;
      this.at[w++] = line[r].y;
      this.at[w++] = line[r].z;
    };
    for (let r = 0; r < last; r++) for (let k = 0; k < sides; k++) {
      put(r, k), put(r, k + 1), put(r + 1, k + 1);
      put(r, k), put(r + 1, k + 1), put(r + 1, k);
    }
    for (let k = 0; k < sides; k++) {
      mid(0), put(0, k + 1), put(0, k);
      mid(last), put(last, k), put(last, k + 1);
    }
  }

  flush() {
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }

  /** Peint le manchon `i` d'après sa pose du moment. `t` va de 0 à 1 le long de la ligne. */
  paint(i: number, tint: (x: number, y: number, z: number, t: number) => string) {
    const { rings, sides, from } = this.parts[i], color = this.mesh.geometry.attributes.color, c = new THREE.Color();
    const n = rings.length * sides * 2, side = (rings.length - 1) * sides * 2;
    for (let f = 0; f < n; f++) {
      const o = from + f * 9, mean = (a: number) => (this.at[o + a] + this.at[o + 3 + a] + this.at[o + 6 + a]) / 3;
      const t = f < side ? (Math.floor(f / 2 / sides) + 0.5) / (rings.length - 1) : f % 2;
      c.set(tint(mean(0), mean(1), mean(2), t));
      for (let v = 0; v < 3; v++) color.setXYZ(o / 3 + v, c.r, c.g, c.b);
    }
    color.needsUpdate = true;
  }
}

/** Courbe douce qui passe par ces points ; `u` de 0 à 1. */
export function along(points: readonly THREE.Vector3[], u: number, out: THREE.Vector3) {
  const f = u * (points.length - 1), i = Math.min(points.length - 2, Math.floor(f)), t = f - i;
  const a = points[Math.max(0, i - 1)], b = points[i], c = points[i + 1], d = points[Math.min(points.length - 1, i + 2)];
  const mix = (p: number, q: number, r: number, s: number) => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
  return out.set(mix(a.x, b.x, c.x, d.x), mix(a.y, b.y, c.y, d.y), mix(a.z, b.z, c.z, d.z));
}

const D1 = new THREE.Vector3(), D2 = new THREE.Vector3();
/** Plie une patte de `length` entre `from` et `to`, qu'elle rapproche si c'est trop loin. `way` : de quel côté part le genou. */
export function knee(from: THREE.Vector3, to: THREE.Vector3, length: number, way: THREE.Vector3, out: THREE.Vector3) {
  D1.copy(to).sub(from);
  const d = D1.length();
  if (d > length * 0.985) {
    D1.multiplyScalar((length * 0.985) / d);
    to.copy(from).add(D1);
  }
  const sag = Math.sqrt(Math.max(0, length * length - D1.lengthSq())) / 2;
  D1.normalize();
  D2.copy(way).addScaledVector(D1, -way.dot(D1)).normalize();
  return out.copy(from).add(to).multiplyScalar(0.5).addScaledVector(D2, sag);
}
