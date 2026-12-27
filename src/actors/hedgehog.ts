import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { clamp, damp, lerp, smoothstep } from '@shared/math';
import { along, bead, skin, Soft } from './soft';

const BARK = '#6a4a34', CREAM = '#ead6ac', PAW = '#b98d62';
type V = readonly [number, number, number];
const vec = (v: V) => new THREE.Vector3(...v);
/** Le dos, de la croupe à la nuque : à plat, puis refermé sur lui-même, l'ouverture devant et en bas. */
const FLAT: V[] = [[0, 0.115, -0.215], [0, 0.15, -0.13], [0, 0.165, -0.01], [0, 0.15, 0.1]];
const BALL: V[] = [-2.5, -1.02, 0.46, 1.94].map((a) => [0, 0.12 + Math.cos(a) * 0.052, Math.sin(a) * 0.056]);
const RINGS: [number, number][] = [[0.045, 0.04], [0.105, 0.092], [0.15, 0.13], [0.168, 0.145], [0.162, 0.142], [0.138, 0.122], [0.098, 0.09]];
/** En boule, la croupe et la nuque s'arrondissent comme le reste. */
const PLUMP = [2.6, 1.28, 0.9, 0.86, 0.88, 0.98, 1.3];
/** Rangées de piquants : place le long du dos, combien, et jusqu'où ils descendent. */
const ROWS: [u: number, n: number, reach: number][] = [[0.04, 4, 1.0], [0.17, 6, 1.3], [0.31, 7, 1.42], [0.46, 8, 1.46], [0.61, 7, 1.44], [0.76, 8, 1.4], [0.91, 7, 1.3]];

export interface HedgehogPose {
  speed: number;
  /** Il se referme. */
  ball?: boolean;
  /** Encore en boule, il ressort le nez. */
  peek?: boolean;
  /** Le museau dans les feuilles. */
  dig?: boolean;
}

/** Hérivis : une châtaigne sur pattes, un museau clair qui dépasse. */
export class HedgehogBody {
  readonly group = new THREE.Group();
  private soft: Soft;
  private head = new THREE.Group();
  private nose: THREE.Mesh;
  private eyes = new THREE.Group();
  private spikes: THREE.InstancedMesh;
  private roots: { u: number; a: number; long: number }[] = [];
  private spine = FLAT.map(vec);
  private line = RINGS.map(() => new THREE.Vector3());
  private leg = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private curl = 0;
  private bristle = 0;
  private out = 1;
  private dig = 0;
  private time = Math.random() * 9;
  private phase = 0;
  private pace = 0;
  private blink = 0;
  private aim = 0;
  private turned = 0;

  constructor(material: THREE.Material) {
    const solid = (b: MeshBuilder, shadow = true) => {
      const m = new THREE.Mesh(b.build(), material);
      m.castShadow = shadow;
      m.receiveShadow = true;
      return m;
    };
    this.soft = new Soft([{ rings: RINGS, sides: 12 }, ...[0, 1, 2, 3].map(() => ({ rings: [[0.038, 0.038], [0.034, 0.036], [0.031, 0.026], [0.017, 0.013]] as [number, number][], sides: 7 }))], material);

    const h = new MeshBuilder();
    // Depuis la nuque : un front rond, puis le museau qui s'affine et se relève au bout.
    skin(h, [[-0.05, 0.0, 0.07, 0.066], [-0.01, 0.002, 0.104, 0.093], [0.05, -0.008, 0.099, 0.084], [0.1, -0.022, 0.074, 0.06], [0.145, -0.03, 0.045, 0.036], [0.185, -0.028, 0.026, 0.022]], () => CREAM, 12, true);
    const dark = new MeshBuilder(), spark = new MeshBuilder();
    for (const s of [-1, 1]) {
      h.ball(0.03, PAW, { at: [s * 0.088, 0.056, 0.022], scale: [0.75, 1, 0.5], rot: [0, s * 0.5, 0] }, 1);
      bead(dark, spark, s, 0.0195, 0.72, [0.062, 0.012, 0.092]);
    }
    this.nose = solid(new MeshBuilder().ball(0.0235, '#1f1612', {}, 2).ball(0.006, '#fff6e2', { at: [0.006, 0.013, 0.012] }, 1), false);
    this.nose.position.set(0, -0.021, 0.197);
    this.eyes.add(solid(dark, false), solid(spark, false));
    this.head.add(solid(h), this.nose, this.eyes);
    this.head.rotation.order = 'YXZ';

    ROWS.forEach(([u, n, reach], j) => {
      for (let i = 0; i < n; i++) {
        this.roots.push({ u: u + (i % 2 ? 0.035 : 0), a: (n > 1 ? i / (n - 1) - 0.5 : 0) * 2 * reach, long: 0.88 + ((i * 7 + j * 3) % 5) * 0.06 });
      }
    });
    // Piquants courts et gras, la pointe claire.
    const spike = new MeshBuilder().cylinder(0.021, 0.037, 0.062, 5, BARK, { at: [0, 0.026, 0] }).cylinder(0, 0.021, 0.05, 5, CREAM, { at: [0, 0.082, 0] }).build();
    this.spikes = new THREE.InstancedMesh(spike, material, this.roots.length);
    this.spikes.castShadow = this.spikes.receiveShadow = true;
    this.spikes.frustumCulled = false;
    this.group.add(this.soft.mesh, this.head, this.spikes);
    this.pose(0, { speed: 0 });
    this.soft.paint(0, () => BARK);
    for (const i of [1, 2, 3, 4]) this.soft.paint(i, () => PAW);
  }

  /** Vrai quand il est assez refermé pour qu'on ne voie plus que des pointes. */
  get closed() {
    return this.curl > 0.5;
  }

  pose(dt: number, { speed, ball = false, peek = false, dig = false }: HedgehogPose) {
    this.time += dt;
    const { time, head } = this;
    // Il se ferme d'un coup, et se rouvre à regret.
    this.curl = dt ? damp(this.curl, ball ? 1 : 0, ball ? 13 : 3.2, dt) : ball ? 1 : 0;
    this.bristle = damp(this.bristle, ball && !peek ? 1 : 0, ball ? 18 : 2.5, dt);
    this.out = dt ? damp(this.out, ball && !peek ? 0 : 1, ball && !peek ? 16 : 3.5, dt) : 1;
    this.dig = damp(this.dig, dig && !ball ? 1 : 0, 5, dt);
    this.pace = damp(this.pace, speed, 8, dt);
    const c = this.curl, go = smoothstep(0.04, 0.3, this.pace) * (1 - c), nib = this.dig * (1 - c);
    this.phase += dt * this.pace * 5.2;
    const beat = this.phase * Math.PI * 2, breath = Math.sin(time * (c > 0.5 ? 3.2 : 2.6)) * 0.014;

    // Le tremblement s'éteint quand il se rassure.
    const shiver = this.bristle * c * Math.sin(time * 46) * 0.0035;
    this.spine.forEach((p, i) => {
      p.set(...FLAT[i]).lerp(A.set(...BALL[i]), smoothstep(0, 1, c));
      p.x += Math.sin(beat - i * 0.7) * 0.011 * go + shiver;
      p.y += Math.abs(Math.sin(beat)) * 0.007 * go - nib * (i > 1 ? 0.026 : -0.012);
      p.z += nib * (i > 1 ? 0.014 : 0);
    });
    this.line.forEach((p, i) => along(this.spine, i / (RINGS.length - 1), p));
    const fat = (r: number) => lerp(1, PLUMP[r], smoothstep(0, 1, c)) * (1 + breath);
    this.soft.lay(0, this.line, X, fat);

    // --- Piquants : couchés vers l'arrière, ils se dressent quand il a peur.
    this.roots.forEach((root, slot) => {
      const f = clamp(root.u, 0, 1) * (RINGS.length - 1), i = Math.min(RINGS.length - 2, Math.floor(f)), k = f - i, wide = lerp(fat(i), fat(i + 1), k);
      along(this.spine, root.u, A);
      T.copy(along(this.spine, Math.min(1, root.u + 0.05), B)).sub(along(this.spine, Math.max(0, root.u - 0.05), N)).normalize();
      N.crossVectors(T, X).normalize();
      const sin = Math.sin(root.a), cos = Math.cos(root.a);
      B.copy(X).multiplyScalar(sin * lerp(RINGS[i][0], RINGS[i + 1][0], k) * wide).addScaledVector(N, cos * lerp(RINGS[i][1], RINGS[i + 1][1], k) * wide);
      A.add(B);
      const lay = lerp(0.95, 0.06, Math.max(this.bristle, c * 0.75)) + Math.sin(beat + root.u * 5) * 0.05 * go;
      // Racine un peu enfoncée, pour qu'aucun ne flotte.
      B.copy(X).multiplyScalar(sin).addScaledVector(N, cos);
      A.addScaledVector(B, -0.012);
      B.addScaledVector(T, -lay).normalize();
      M.compose(A, Q.setFromUnitVectors(Y, B), S.setScalar(root.long * lerp(1, 1.22, c) * lerp(0.96, 1.04, this.bristle)));
      this.spikes.setMatrixAt(slot, M);
    });
    this.spikes.instanceMatrix.needsUpdate = true;

    // --- Pattes : de tout petits pas, rentrées sous le ventre en boule.
    for (let i = 0; i < 4; i++) {
      const s = i % 2 ? 1 : -1, front = i > 1, w = beat + (i === 0 || i === 3 ? 0 : Math.PI), lift = Math.max(0, Math.sin(w)) * 0.03 * go, step = Math.cos(w) * -0.034 * go;
      const scratch = front ? nib * Math.max(0, Math.sin(time * 15 + i * Math.PI)) : 0;
      const [hip, mid, heel, toe] = this.leg, z = front ? 0.082 : -0.112;
      hip.set(s * 0.085, 0.09, z);
      mid.set(s * 0.093, 0.05, z + step * 0.4);
      heel.set(s * 0.094, 0.021 + lift + scratch * 0.022, z + step + scratch * 0.03);
      toe.set(s * 0.1, 0.013 + lift * 0.7, z + step + 0.042 + scratch * 0.045);
      for (const p of this.leg) p.lerp(A.set(s * 0.03, 0.14, front ? 0.03 : -0.03), smoothstep(0.1, 0.8, c));
      this.soft.lay(i + 1, this.leg, X, () => lerp(1, 0.4, c));
    }
    this.soft.flush();

    // --- Tête : rentrée en boule, elle ressort par le nez.
    if (Math.random() < dt * 0.8) this.aim = (Math.random() - 0.5) * 1.1;
    this.turned = damp(this.turned, this.aim * (1 - c) * (1 - nib * 0.6) * (1 - go * 0.6) + (c > 0.5 ? Math.sin(time * 1.7) * 0.25 * this.out : 0), 5, dt);
    const shy = smoothstep(0.15, 0.85, c), hidden = shy * (1 - this.out);
    const nape = this.spine[3];
    head.position.set(nape.x * 0.8, 0.128 + (this.spine[3].y - FLAT[3][1]) * (1 - shy), 0.135 + nib * 0.02).lerp(A.set(0, lerp(0.098, 0.11, hidden), lerp(0.098, 0.0, hidden)), shy);
    head.visible = shy < 0.9 || this.out > 0.12;
    head.scale.setScalar(lerp(1, lerp(0.9, 0.55, hidden), shy));
    const sniff = Math.max(0, Math.sin(time * 1.3)) * Math.sin(time * 17);
    head.rotation.set(lerp(0.12 + nib * (0.27 + Math.sin(time * 5) * 0.09), lerp(0.18, 1.5, hidden), shy) + sniff * 0.025, this.turned, Math.sin(beat) * 0.04 * go);
    this.nose.position.y = -0.021 + sniff * 0.0045;
    this.nose.position.x = Math.sin(time * 13) * 0.0025 * Math.abs(sniff);
    if (Math.random() < dt * 0.3) this.blink = 1;
    this.blink = Math.max(0, this.blink - dt * 7);
    const shut = Math.sin(this.blink * Math.PI);
    this.eyes.scale.y = 1 - shut * 0.82;
    this.eyes.position.y = 0.012 * shut * 0.82;
    this.eyes.children[1].visible = shut < 0.5;
  }
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), S = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), M = new THREE.Matrix4();
