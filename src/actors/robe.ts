import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '@shared/math';
import { styledMaterial } from '../render/atmosphere';

/** Bleu de travail délavé, liserés d'or, écharpe orange. */
export const COLORS = { tunic: '#6f8aa6', deep: '#3f5673', gold: '#d9aa52', hood: '#5a7694', scarf: '#d8702c', dark: '#0b0a0e', lining: '#1a1b26', cuff: '#33435c' };
export type Outfit = typeof COLORS;
/** L'invité, dans une balade à deux : la même tunique, couleur brique, qui se voit de loin dans l'herbe. */
export const GUEST: Outfit = { ...COLORS, tunic: '#b0644e', deep: '#70382f', hood: '#96503f', scarf: '#6fa5a0', cuff: '#4f2824' };

/** Ce que le corps dit au tissu, à chaque image. */
export interface Drape {
  /** Hauteur du cou, et de combien il se penche en avant. */
  neck: number; fwd: number;
  /** Retard du bas sur la course, balancement dans les virages, envol pendant un saut. */
  lag: number; swing: number; flare: number;
  /** Assis par terre, et assis sur un siège, de 0 à 1. */
  sit: number; perch: number;
  /** De combien l'ourlet s'étale, assis par terre. */
  pool: number;
  /** Tunique plaquée sous une main posée sur le siège, de chaque côté. */
  tuckL: number; tuckR: number;
  /** Soulèvement et balancement du pan dans le dos. */
  lift: number; sway: number;
  time: number;
}

const ROWS = 8, SIDES = 15;
/** Rayon de la tunique du cou à l'ourlet : épaules étroites, puis elle s'évase. */
const PROFILE = [0.125, 0.185, 0.215, 0.238, 0.262, 0.292, 0.33, 0.375, 0.405];
const HOOD = 15, HEAD_ROWS = 7, AROUND = 14;
/** Capuche, de haut en bas : hauteur, recul, demi-largeur, avant, arrière, ouverture (angle depuis le devant). */
const COWL = [
  [0.287, -0.1, 0.001, 0.001, 0.001, 0], [0.245, -0.068, 0.086, 0.1, 0.082, 0], [0.183, -0.03, 0.15, 0.162, 0.156, 0], [0.095, -0.004, 0.189, 0.19, 0.2, 0.42],
  [0, 0, 0.204, 0.188, 0.22, 0.64], [-0.085, -0.008, 0.204, 0.176, 0.24, 0.68], [-0.15, -0.016, 0.224, 0.176, 0.252, 0.92],
];
/** Longueur du pan dans le dos : il finit en pointe aux hanches. */
const FALL = 0.5;
const LINKS = 12, LINK = 0.066;

/** Une nappe de tissu : une grille de points, dépliée en facettes. Les couleurs ne changent jamais. */
class Sheet {
  readonly mesh: THREE.Mesh;
  readonly grid: Float32Array;
  private flat: THREE.BufferAttribute;
  constructor(private rows: number, private cols: number, material: THREE.Material, color: (row: number, col: number, into: THREE.Color) => void) {
    const faces = rows * cols * 6, colors = new Float32Array(faces * 3), c = new THREE.Color(), geometry = new THREE.BufferGeometry();
    this.grid = new Float32Array((rows + 1) * (cols + 1) * 3);
    for (let r = 0, n = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      color(r, k, c);
      for (let i = 0; i < 6; i++) c.toArray(colors, 3 * n++);
    }
    this.flat = new THREE.BufferAttribute(new Float32Array(faces * 3), 3);
    this.flat.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', this.flat);
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(faces * 3), 3));
    // La trame du tissu suit la robe, pas l'espace : elle ne glisse pas quand il bouge.
    const uv = new Float32Array(faces * 2);
    for (let r = 0, n = 0; r < rows; r++) for (let k = 0; k < cols; k++) for (const [a, b] of [[0, 0], [1, 1], [0, 1], [0, 0], [1, 0], [1, 1]]) { uv[n++] = ((k + a) / cols) * Math.max(0.12, Math.round(cols / 2.2) * 0.42); uv[n++] = ((r + b) / rows) * Math.max(0.6, rows * 0.14); }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }

  set(row: number, col: number, x: number, y: number, z: number) {
    const i = (row * (this.cols + 1) + col) * 3;
    this.grid[i] = x;
    this.grid[i + 1] = y;
    this.grid[i + 2] = z;
  }

  /** Reporte la grille sur les facettes. */
  lay() {
    const { grid, cols, rows } = this, out = this.flat.array as Float32Array, wide = cols + 1;
    let n = 0;
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const a = r * wide + k, b = a + 1, d = a + wide, e = d + 1;
      for (const v of [a, e, d, a, b, e]) {
        out[n++] = grid[v * 3];
        out[n++] = grid[v * 3 + 1];
        out[n++] = grid[v * 3 + 2];
      }
    }
    this.flat.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

const radiusAt = (h: number, d: Drape) => {
  const f = clamp(h) * ROWS, i = Math.min(ROWS - 1, Math.floor(f)), r = lerp(PROFILE[i], PROFILE[i + 1], f - i);
  return r * (1 + d.sit * lerp(d.pool, 0.08, d.perch) * smoothstep(0.35, 1, h) + d.flare * 0.4 * h * h);
};
/** Où passe l'axe du corps à cette hauteur : penché en haut, à la traîne en bas. */
const axisZ = (h: number, d: Drape) => d.fwd * Math.pow(1 - clamp(h), 1.4) - d.lag * 0.21 * Math.pow(clamp(h), 1.7);
const axisX = (h: number, d: Drape) => -d.swing * 0.09 * Math.pow(clamp(h), 1.6);

/** Tunique, capuche et écharpe. Tout se calcule dans le repère du corps : le vent de la course vient de face. */
export class Robe {
  readonly group = new THREE.Group();
  private tunic: Sheet;
  private inside: Sheet;
  private hood: Sheet;
  private lining: Sheet;
  private seam: Sheet;
  private scarf: Sheet;
  private links = Array.from({ length: LINKS }, (_, i) => new THREE.Vector3(-0.2 - i * 0.01, 0.8 - i * 0.05, -0.04));
  private before = this.links.map((p) => p.clone());
  /** Ce dont le dos écarte chaque point de la capuche. */
  private shove = new Float32Array((HOOD + 1) * (AROUND + 1) * 2);
  private p = new THREE.Vector3();
  private q = new THREE.Vector3();
  private side = new THREE.Vector3();

  constructor(colors: Outfit = COLORS) {
    const cloth = styledMaterial({ grain: 0.12, matter: 'tissu', uvMap: true }), shade = (row: number, k: number) => 1 - ((row * 5 + k * 3) % 7) * 0.012;
    cloth.side = THREE.DoubleSide;
    const light = new THREE.Color(colors.tunic), deep = new THREE.Color(colors.deep), hood = new THREE.Color(colors.hood);
    this.tunic = new Sheet(ROWS, SIDES, cloth, (r, k, c) => (r === ROWS - 1 ? c.set(colors.gold) : c.copy(light).lerp(deep, smoothstep(0.25, 0.95, r / ROWS)).multiplyScalar((r * 7 + k * 5) % 11 ? 1 : 0.93)));
    this.inside = new Sheet(ROWS, SIDES, cloth, (_r, _k, c) => c.set(colors.lining));
    this.hood = new Sheet(HOOD, AROUND, cloth, (r, k, c) => c.copy(hood).multiplyScalar(shade(r, k)));
    this.lining = new Sheet(HOOD, AROUND, cloth, (_r, _k, c) => c.set(colors.dark));
    this.seam = new Sheet((HOOD - 2) * 2, 4, cloth, (_r, _k, c) => c.set(colors.gold));
    this.scarf = new Sheet(LINKS - 1, 1, cloth, (r, _k, c) => c.set(r === LINKS - 3 ? colors.gold : colors.scarf));
    this.group.add(...[this.tunic, this.inside, this.hood, this.lining, this.seam, this.scarf].map((s) => s.mesh));
  }

  /** `head` : place de la tête dans le repère du corps. */
  update(dt: number, d: Drape, head: THREE.Matrix4) {
    this.dress(this.tunic, 0, d);
    this.dress(this.inside, 0.016, d);
    this.cowl(this.hood, 0, d, head);
    this.cowl(this.lining, 0.012, d, head);
    this.sew();
    this.blow(Math.min(dt, 1 / 30), d);
    for (const s of [this.tunic, this.inside, this.hood, this.lining, this.seam, this.scarf]) s.lay();
  }

  /** Des anneaux qui traînent d'autant plus qu'ils sont bas, des plis, un ourlet qui flotte. */
  private dress(sheet: Sheet, inset: number, d: Drape) {
    const top = d.neck - 0.015, { lag, sit, perch } = d;
    for (let row = 0; row <= ROWS; row++) {
      const h = row / ROWS, h2 = h * h, r0 = radiusAt(h, d), cx = axisX(h, d), cz = axisZ(h, d);
      for (let k = 0; k <= SIDES; k++) {
        const a = ((k % SIDES) / SIDES) * Math.PI * 2 + 0.1, ahead = Math.sin(a);
        const r = r0 * (1 + Math.cos(a * 5 + 0.6) * 0.075 * h2 + Math.sin(a * 3 + d.time * (2 + lag * 6)) * (0.012 + lag * 0.05) * h2) - inset;
        const flat = Math.cos(a) * r, x = flat * (1 - 0.26 * (flat < 0 ? d.tuckL : d.tuckR) * smoothstep(0.25, 0.9, h)) + cx;
        // Étalé par terre, le tissu est presque à plat : la doublure passe dessous, et non dedans.
        let y = top * (1 - h) - inset * (0.4 + sit * 1.6) * h + 0.05 * h + (Math.sin(a * 5 + 2) * 0.012 + Math.max(0, ahead) * lag * 0.04 + d.flare * 0.12 - sit * 0.03) * h2 * h, z = ahead * r * 0.96 + cz;
        if (perch > 0.01) {
          // Sur un banc : le tissu s'arrête au dossier, et retombe devant le siège.
          const over = Math.max(0, z - 0.2);
          y -= perch * Math.min(0.24, over * 2.2);
          z = lerp(z, Math.max(-0.17 + inset, z - over * 0.45), perch);
        } else y = Math.max(inset ? 0.004 : 0.022, y);
        sheet.set(row, k, x, y, z);
      }
    }
  }

  /** Une seule pièce de tissu : fendue devant, pleine jusqu'à la nuque, puis un pan qui longe le dos et finit en pointe. */
  private cowl(sheet: Sheet, inset: number, d: Drape, head: THREE.Matrix4) {
    const { p, q, shove } = this, lift = clamp(d.lift, -0.2, 1.1) * 0.6;
    for (let i = 0; i <= HOOD; i++) {
      const f = Math.max(0, (i - HEAD_ROWS + 1) / (HOOD - HEAD_ROWS + 1)), gap = i < HEAD_ROWS ? COWL[i][5] : Math.PI - 1.85 * Math.pow(1 - f, 1.22);
      for (let k = 0; k <= AROUND; k++) {
        const a = gap + (k / AROUND) * (Math.PI * 2 - gap * 2), c = Math.cos(a), s = Math.sin(a), fold = 1 + Math.cos(a * 5 + 0.4) * 0.02 * (1 + f);
        if (i < HEAD_ROWS) {
          const [y, z, w, front, back] = COWL[i], brow = i === 2 || i === 3 ? Math.max(0, c - 0.35) * (i === 3 ? 0.07 : 0.045) : 0;
          p.set(s * Math.max(0.001, w - inset) * fold * (c < 0 ? 1 - 0.03 * Math.abs(Math.sin(a * 2)) : 1), y - inset * (i < 2 ? 2.5 : 0.6), z + c * ((c > 0 ? front : back) - inset) * fold + brow).applyMatrix4(head);
        } else {
          // Le pan suit la tête en haut, puis le dos de la tunique.
          const drop = f * FALL, y = d.neck + 0.02 - drop * Math.cos(lift * f), h = clamp((d.neck - y) / d.neck), R = Math.max(0.25, radiusAt(h, d) + 0.045) - inset;
          p.set(s * R * fold + axisX(h, d) - d.sway * 0.13 * f * f, y, c * R * fold + axisZ(h, d) - Math.max(0, drop * Math.sin(lift * f) * 0.75) + Math.sin(d.time * 6 - f * 4 + a) * 0.02 * f * Math.min(1, d.lag * 2));
          const own = 1 - smoothstep(0, 0.4, f);
          if (own > 0) p.lerp(q.set(s * R * fold, -0.15 - drop, c * R * fold - 0.01).applyMatrix4(head), own);
        }
        // Tête renversée, la capuche glisse sur l'écharpe et le dos : elle ne passe pas au travers. La doublure la suit.
        const at = (i * (AROUND + 1) + k) * 2;
        if (!inset) {
          const below = d.neck + 0.075 - p.y, h = clamp((d.neck - p.y) / d.neck), ax = axisX(h, d), az = axisZ(h, d) + 0.005, far = Math.hypot(p.x - ax, p.z - az) || 1e-3;
          const room = below > 0 && c < 0.2 ? Math.max(0.252 * smoothstep(0, 0.035, below) * (1 - smoothstep(0.16, 0.24, below)), radiusAt(h, d) + 0.03) : 0;
          const out = far < room ? (room / far - 1) * smoothstep(0.2, -0.2, c) : 0;
          shove[at] = (p.x - ax) * out;
          shove[at + 1] = (p.z - az) * out;
        }
        p.x += shove[at];
        p.z += shove[at + 1];
        // Adossé, le pan reste entre le dos et le dossier.
        const against = d.perch * (1 - smoothstep(0.5, 0.6, p.y));
        if (against > 0) p.z = lerp(p.z, Math.max(p.z, -0.205 + inset), against);
        sheet.set(i, k, p.x, p.y, p.z);
      }
    }
  }

  /** Ourlet : il part du front, longe les joues, passe derrière les épaules et se referme à la pointe. */
  private sew() {
    const { hood, seam, p, q } = this, wide = AROUND + 1, half = HOOD - 2, r = 0.012;
    for (let n = 0; n <= half * 2; n++) {
      const row = n <= half ? 2 + n : HOOD - (n - half), col = n <= half ? 0 : AROUND, at = (row * wide + col) * 3, near = (row * wide + (col ? AROUND - 1 : 1)) * 3;
      p.fromArray(hood.grid, at);
      // Un petit jonc carré, posé à cheval sur le bord.
      q.fromArray(hood.grid, near).sub(p);
      if (q.lengthSq() < 1e-6) q.set(0, 0, -1);
      q.normalize();
      for (let k = 0; k <= 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.785, out = Math.cos(a) * r, off = Math.sin(a) * r;
        seam.set(n, k, p.x + q.x * out + q.z * off, p.y + q.y * out + (Math.abs(q.y) > 0.7 ? 0 : off * 0.6), p.z + q.z * out - q.x * off + 0.002);
      }
    }
  }

  /** L'écharpe est une chaîne de points tirée par le vent de la course, qui ne traverse pas le corps. */
  private blow(dt: number, d: Drape) {
    if (dt <= 0) return;
    const { links, before, p, q, side } = this, t = d.time;
    const wx = -d.swing * 1.6 + Math.sin(t * 2.3) * 0.35, wy = -4.95 + d.lag * 2.2 + d.flare * 5, wz = -0.8 - d.lag * 13;
    for (let i = 1; i < LINKS; i++) {
      const at = links[i], old = before[i], gust = Math.sin(t * 7 - i * 0.85) * (0.4 + d.lag * 3.6);
      p.copy(at);
      at.x += (at.x - old.x) * 0.9 + (wx + gust * 0.8) * dt * dt;
      at.y += (at.y - old.y) * 0.9 + (wy + gust) * dt * dt;
      at.z += (at.z - old.z) * 0.9 + wz * dt * dt;
      old.copy(p);
    }
    links[0].set(-0.17, d.neck - 0.005, d.fwd - 0.03);
    for (let pass = 0; pass < 5; pass++) for (let i = 1; i < LINKS; i++) {
      const a = links[i - 1], b = links[i];
      q.copy(b).sub(a);
      const l = q.length() || 1e-3;
      q.multiplyScalar((l - LINK) / l);
      if (i > 1) {
        a.addScaledVector(q, 0.5);
        b.addScaledVector(q, -0.5);
      } else b.sub(q);
      if (b.y < d.neck) {
        const h = clamp((d.neck - b.y) / d.neck), cx = axisX(h, d), cz = axisZ(h, d), r = radiusAt(h, d) + 0.03, far = Math.hypot(b.x - cx, b.z - cz) || 1e-3;
        if (far < r) {
          b.x = cx + ((b.x - cx) * r) / far;
          b.z = cz + ((b.z - cz) * r) / far;
        }
      }
      b.y = Math.max(0.03, b.y);
    }
    for (let i = 0; i < LINKS; i++) {
      p.copy(links[Math.min(LINKS - 1, i + 1)]).sub(links[Math.max(0, i - 1)]).normalize();
      side.set(1, 0, 0).applyAxisAngle(p, Math.sin(t * 3 - i * 0.5) * 0.35 * Math.min(1, i / 4) + 0.15);
      side.addScaledVector(p, -side.dot(p)).normalize().multiplyScalar(lerp(0.045, 0.085, i / (LINKS - 1)));
      const at = links[i];
      this.scarf.set(i, 0, at.x - side.x, at.y - side.y, at.z - side.z);
      this.scarf.set(i, 1, at.x + side.x, at.y + side.y, at.z + side.z);
    }
  }
}
