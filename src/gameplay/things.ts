import { layLid } from '../world/log';
import { horn } from '../actors/soft';
import { TWINE, lash, leaf, strand } from './lashing';
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import { buildSpecies } from '../world/species-models';
import { Item, Placeable } from './inventory';
import { Species, isMushroom, speciesOfSeed } from './species';
import { Part } from './progress';

const RUST = '#8a5a3c', COPPER = '#c4783f', IRON = '#6b6964', STEM = '#5f7a3a', LEAF = '#7c9544';

let metal: THREE.Material | undefined;

/** Pièces détachées, aussi reconnaissables dans l'herbe que montées sur un robot. */
export function createPart(part: Part): THREE.Mesh {
  metal ??= styledMaterial({ grain: 0.18, matter: 'metal', px: 60 });
  const b = new MeshBuilder();
  if (part === 'roue') {
    b.add(new THREE.TorusGeometry(0.27, 0.065, 5, 12), '#3a3836');
    for (let i = 0; i < 3; i++) b.box(0.5, 0.05, 0.05, COPPER, { rot: [0, 0, (i * Math.PI) / 3] });
    b.cylinder(0.07, 0.07, 0.14, 6, RUST, { rot: [Math.PI / 2, 0, 0] });
  } else if (part === 'engrenage') {
    b.add(new THREE.TorusGeometry(0.15, 0.05, 4, 10), COPPER);
    b.box(0.27, 0.06, 0.06, RUST).box(0.06, 0.27, 0.06, RUST);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.box(0.085, 0.08, 0.09, COPPER, { at: [Math.cos(a) * 0.215, Math.sin(a) * 0.215, 0], rot: [0, 0, a] });
    }
  } else {
    b.cylinder(0.045, 0.045, 0.5, 6, IRON);
    for (let i = 0; i < 6; i++) b.add(new THREE.TorusGeometry(0.11, 0.028, 4, 9), COPPER, { at: [0, -0.15 + i * 0.06, 0], rot: [Math.PI / 2 + 0.12, 0, 0] });
    b.ball(0.06, '#d9cfae', { at: [0, 0.28, 0] }, 0);
  }
  const mesh = new THREE.Mesh(b.build(), metal);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function createItem(item: Item): THREE.Mesh {
  if (item === 'roue' || item === 'engrenage' || item === 'bobine') return createPart(item);
  if (item === 'graine') return new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 0).scale(0.8, 1.2, 0.8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 1.9, 1.4), fog: false }));
  metal ??= styledMaterial({ grain: 0.18, matter: 'metal', px: 60 });
  const seeds: Partial<Record<Item, [string, number, number]>> = {
    candeline: ['#efe2bd', 1.15, 0.8], braisette: ['#a8501e', 0.85, 1.0], songe: ['#7d79c4', 0.75, 1.1],
    tournevisol: ['#5b4a30', 0.7, 1.35], coqueliclic: ['#3a3430', 0.75, 0.75], edelvis: ['#d9dcd2', 0.95, 0.9],
    bruyere: ['#a8699c', 0.55, 0.6], aigrette: ['#f1efe4', 1.1, 1.2], pissenlit: ['#8a7a58', 0.45, 1.5], argousier: ['#e07f2c', 1.05, 1.25],
    epissure: ['#dcb052', 0.6, 1.3], lavrille: ['#7a5aa6', 0.65, 1.05], romarteau: ['#5f7a4c', 0.45, 1.9], olivis: ['#7f8a3a', 1.05, 1.4],
    framboulon: ['#d8406a', 1.15, 1.35], myrtivet: ['#4c5fb5', 1.2, 1.05], soudemure: ['#4a2146', 1.15, 1.3],
    billotte: ['#c8642e', 1.6, 1.6], huilette: ['#f0c23a', 1.35, 2.1], boitelle: ['#a9dbe2', 1.75, 1.3], ecaillon: ['#8a5a86', 1.45, 2],
    quenouille: ['#b99a6a', 0.55, 1.6], crosse: ['#6b5232', 1, 0.75], ronce: ['#8a5a86', 1, 1.05],
  };
  const shroom = speciesOfSeed(item);
  if (shroom && isMushroom(shroom)) {
    const cap = new THREE.Mesh(buildSpecies(shroom, true).scale(0.72, 0.72, 0.72).translate(0, -0.14, 0), metal);
    cap.castShadow = true;
    return cap;
  }
  const seed = seeds[item];
  const b = new MeshBuilder();
  if (seed) b.ball(0.085, seed[0], { scale: [seed[1], seed[2], seed[1]] }, 0);
  else buildTool(b, item);
  const mesh = new THREE.Mesh(b.build(), metal);
  mesh.castShadow = mesh.receiveShadow = !seed;
  return mesh;
}

const BARK = '#7a5c40', WOOD = '#9a7650';

/** Matériaux et objets fabriqués : du bois noué, rien de lisse. */
function buildTool(b: MeshBuilder, item: Item) {
  const knot = (x: number, y: number, z: number, r = 0.035) => b.add(new THREE.TorusGeometry(r, 0.014, 4, 8), TWINE, { at: [x, y, z], rot: [Math.PI / 2, 0, 0] });
  switch (item) {
    case 'branche':
      b.tube([[0, -0.3, 0], [0.03, -0.05, 0.01], [-0.02, 0.18, 0], [0.05, 0.36, 0.02]], 0.03, BARK, 8, 5);
      b.tube([[0, 0, 0], [0.1, 0.1, 0.02], [0.13, 0.22, 0]], 0.017, BARK, 5, 4).tube([[-0.01, 0.15, 0], [-0.1, 0.25, 0.02]], 0.014, BARK, 4, 4);
      break;
    case 'fibre':
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, r = 0.03 + (i % 3) * 0.012;
        b.tube([[Math.cos(a) * r * 1.8, -0.22, Math.sin(a) * r * 1.8], [Math.cos(a) * r * 0.5, 0, Math.sin(a) * r * 0.5], [Math.cos(a) * r * 2.4, 0.24, Math.sin(a) * r * 2.4]], 0.011, i % 2 ? '#cdb06a' : '#b9964c', 5, 3);
      }
      knot(0, 0, 0, 0.038);
      break;
    case 'cable':
      for (let i = 0; i < 3; i++) b.add(new THREE.TorusGeometry(0.17 - i * 0.012, 0.026, 5, 14), i % 2 ? '#a8653a' : '#c07a45', { at: [0, 0, (i - 1) * 0.045], rot: [0.08 * i, 0.06 * i, 0] });
      b.tube([[0.15, -0.06, 0.05], [0.24, -0.14, 0.02], [0.28, -0.2, 0.08]], 0.022, '#c07a45', 5, 5).box(0.07, 0.1, 0.17, '#3b352e', { at: [-0.165, 0, 0] });
      break;
    case 'fusible':
      b.cylinder(0.07, 0.07, 0.22, 8, '#cfe6e4', { rot: [0, 0, 0.5] }).cylinder(0.012, 0.012, 0.24, 4, '#e0913a', { rot: [0, 0, 0.5] });
      for (const s of [-1, 1]) b.cylinder(0.084, 0.084, 0.085, 8, '#b98a4a', { at: [-Math.sin(0.5) * 0.14 * s, Math.cos(0.5) * 0.14 * s, 0], rot: [0, 0, 0.5] });
      break;
    case 'lentille':
      b.add(new THREE.TorusGeometry(0.17, 0.035, 6, 14), '#5b5752').ball(0.16, '#a9cfd4', { scale: [1, 1, 0.28] });
      for (let i = 0; i < 4; i++) b.box(0.05, 0.05, 0.06, '#7f5238', { at: [Math.cos(i * 1.57 + 0.78) * 0.19, Math.sin(i * 1.57 + 0.78) * 0.19, 0] });
      break;
    case 'houe':
      b.tube([[0, -0.36, 0], [0.012, 0, 0], [0, 0.34, 0]], 0.022, WOOD, 6, 5);
      b.tube([[0, 0.31, -0.03], [0, 0.32, 0.12], [0, 0.24, 0.22]], 0.034, BARK, 6, 5).box(0.13, 0.03, 0.1, BARK, { at: [0, 0.22, 0.22], rot: [0.9, 0, 0] });
      knot(0, 0.28, 0, 0.04);
      knot(0, 0.25, 0, 0.04);
      break;
    case 'pince':
      for (const s of [-1, 1]) b.tube([[s * 0.02, -0.32, 0], [s * 0.09, -0.05, 0], [s * 0.025, 0.34, 0]], 0.022, s > 0 ? BARK : WOOD, 8, 5);
      knot(0, -0.27, 0, 0.045);
      knot(0, -0.24, 0, 0.045);
      break;
    case 'aube':
      // Un bras de cuivre plié, la main sur sa manivelle.
      b.tube([[-0.3, -0.06, 0], [-0.08, 0.12, 0], [0.16, 0, 0]], 0.042, '#8a5a3a', 8, 6).ball(0.062, '#4b4a48', { at: [-0.3, -0.06, 0] }).ball(0.06, '#a06a42', { at: [0.17, 0, 0] });
      b.cylinder(0.026, 0.026, 0.22, 6, '#6b5232', { at: [0.18, 0, 0], rot: [Math.PI / 2, 0, 0] }).box(0.05, 0.27, 0.05, '#4b4a48', { at: [0.18, 0.11, 0.1] });
      break;
    case 'loupe':
      // Une branche fourchue dont on a refermé les bras autour d'un œil de machine.
      horn(b, [[0.02, -0.35, 0], [-0.012, -0.2, 0.01], [0.014, -0.08, 0], [0, 0.01, 0]], 0.033, 0.03, BARK, 8, 6);
      horn(b, [[0, 0, 0], [-0.1, 0.045, 0.012], [-0.172, 0.16, 0], [-0.13, 0.285, -0.012], [-0.02, 0.345, 0.012], [0.085, 0.372, 0.034]], 0.03, 0.013, BARK, 16, 6);
      horn(b, [[0, 0, 0], [0.115, 0.055, -0.012], [0.17, 0.18, 0.006], [0.118, 0.295, 0.004], [0.02, 0.338, -0.012], [-0.075, 0.392, -0.03]], 0.027, 0.012, '#8a6a48', 16, 6);
      horn(b, [[-0.008, -0.17, 0], [0.05, -0.12, 0.015], [0.062, -0.07, 0.02]], 0.016, 0.009, BARK, 4, 5);
      horn(b, [[0.165, 0.2, 0], [0.215, 0.235, 0.01], [0.225, 0.28, 0.005]], 0.012, 0.006, '#8a6a48', 4, 4);
      b.ball(0.138, '#a9cfd4', { at: [0, 0.18, 0], scale: [1, 1, 0.22] }, 2).add(new THREE.TorusGeometry(0.139, 0.011, 5, 16), '#6b4a34', { at: [0, 0.18, 0] });
      // Ce qui tient l'œil dans sa fourche : de la filasse, et rien d'autre.
      lash(b, [0, -0.012, 0], [0, 1, 0], 0.041, 5);
      lash(b, [0.004, 0.341, 0], [1, 0.1, 0], 0.031, 4, 0.009);
      lash(b, [-0.163, 0.165, 0], [-0.05, 1, 0], 0.033, 3, 0.009);
      lash(b, [0.152, 0.235, 0.004], [-0.4, 1, 0], 0.03, 3, 0.009);
      strand(b, [[0.03, -0.03, 0.03], [0.07, -0.08, 0.045], [0.06, -0.14, 0.04]]);
      strand(b, [[0.01, 0.35, 0.03], [0.04, 0.3, 0.045], [0.03, 0.27, 0.05]], 0.006);
      leaf(b, [0.222, 0.27, 0.005], [-0.5, 0.9, 0], 0.075);
      break;
    case 'longuevue': {
      // Un fagot creux roulé dans de l'écorce, plus large devant, ficelé à trois endroits.
      b.add(new THREE.CylinderGeometry(0.062, 0.044, 0.52, 9, 1, true), '#3a2c1f', { at: [0, 0.0, 0] });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, low = -0.285 + ((i * 5) % 7) * 0.008, top = 0.262 + ((i * 3) % 5) * 0.013, turn = 0.16;
        const at = (r: number, y: number, t: number): [number, number, number] => [Math.cos(a + t) * r, y, Math.sin(a + t) * r];
        horn(b, [at(0.05, low, 0), at(0.056, -0.09, turn * 0.4), at(0.066, 0.1, turn * 0.7), at(0.076, top, turn)], 0.02, 0.025, [BARK, '#8a6a48', WOOD, '#6b4f37'][(i * 3) % 4], 7, 5);
      }
      // L'œil est serré dans une badine courbée.
      b.add(new THREE.TorusGeometry(0.082, 0.017, 5, 13), '#6b4f37', { at: [0, 0.287, 0], rot: [Math.PI / 2 + 0.06, 0, 0] }).cylinder(0.07, 0.07, 0.022, 12, '#a9cfd4', { at: [0, 0.296, 0] });
      horn(b, [[0.075, 0.285, 0.03], [0.12, 0.3, 0.05], [0.15, 0.335, 0.045]], 0.013, 0.006, '#6b4f37', 4, 4);
      for (const [y, r, turns] of [[-0.225, 0.075, 5], [-0.01, 0.084, 4], [0.215, 0.099, 5]] as const) lash(b, [0, y, 0], [0.03, 1, 0.02], r, turns, 0.012);
      strand(b, [[0.07, -0.01, 0.05], [0.12, -0.05, 0.06], [0.11, -0.12, 0.065]]);
      horn(b, [[-0.06, 0.09, 0.03], [-0.115, 0.13, 0.045], [-0.13, 0.17, 0.04]], 0.012, 0.007, BARK, 4, 4);
      leaf(b, [-0.13, 0.165, 0.04], [-0.7, -0.8, 0], 0.07);
      break;
    }
    case 'couvercle':
      b.group({ at: [0, 0.02, 0], rot: [1.15, 0, 0], scale: 0.78 }, () => layLid(b));
      break;
    case 'toile':
      b.cylinder(0.11, 0.11, 0.46, 8, '#e2cda0', { rot: [0, 0, Math.PI / 2] });
      for (const x of [-0.13, 0.13]) b.cylinder(0.118, 0.118, 0.035, 8, TWINE, { at: [x, 0, 0], rot: [0, 0, Math.PI / 2] });
      b.box(0.3, 0.02, 0.12, '#c79f66', { at: [0, -0.09, 0.08], rot: [0.5, 0, 0] });
      break;
    case 'mangeoire':
    case 'gite':
      b.group({ at: [0, -0.26, 0], scale: 0.42 }, () => buildShelter(b, item));
      break;
  }
}

/** Mangeoire sur pied, ou fagot de tiges creuses sous un petit toit. Pied à l'origine. */
export function buildShelter(b: MeshBuilder, kind: Placeable) {
  const knot = (x: number, y: number, z: number) => b.add(new THREE.TorusGeometry(0.055, 0.02, 4, 8), TWINE, { at: [x, y, z], rot: [Math.PI / 2, 0, 0] });
  if (kind === 'mangeoire') {
    b.tube([[0, -0.1, 0], [0.03, 0.45, 0.01], [0, 0.95, 0]], 0.045, BARK, 8, 6);
    for (const [x, z] of [[1, 0.5], [-0.8, 0.7], [-0.1, -1]]) b.tube([[x * 0.02, 0.35, z * 0.02], [x * 0.24, -0.05, z * 0.24]], 0.025, BARK, 3, 4);
    b.box(0.62, 0.035, 0.46, WOOD, { at: [0, 0.96, 0] });
    for (const s of [-1, 1]) {
      b.cylinder(0.025, 0.025, 0.66, 5, BARK, { at: [0, 0.995, s * 0.23], rot: [0, 0, Math.PI / 2] }).cylinder(0.025, 0.025, 0.5, 5, BARK, { at: [s * 0.31, 0.995, 0], rot: [Math.PI / 2, 0, 0] });
      b.tube([[s * 0.27, 0.98, 0], [s * 0.29, 1.35, 0]], 0.022, BARK, 3, 4);
      b.box(0.74, 0.03, 0.36, s > 0 ? '#8a6a46' : '#7c5e3e', { at: [0, 1.42, s * 0.14], rot: [s * 0.62, 0, 0] });
    }
    knot(0, 0.86, 0);
  } else {
    for (const s of [-1, 1]) b.tube([[s * 0.24, -0.1, 0], [s * 0.25, 0.5, 0], [s * 0.2, 1.02, 0]], 0.035, BARK, 6, 5);
    for (let row = 0; row < 5; row++) for (let i = 0; i < 6 - (row % 2); i++) {
      const x = (i - 2.5 + (row % 2) * 0.5) * 0.075, y = 0.45 + row * 0.072;
      b.cylinder(0.036, 0.036, 0.32, 6, ['#c2a062', '#a98548', '#b7955a'][(row + i) % 3], { at: [x, y, 0], rot: [Math.PI / 2, 0, 0] });
      b.cylinder(0.02, 0.02, 0.325, 5, '#33261a', { at: [x, y, 0], rot: [Math.PI / 2, 0, 0] });
    }
    for (const s of [-1, 1]) b.box(0.4, 0.03, 0.44, s > 0 ? '#8a6a46' : '#7c5e3e', { at: [s * 0.16, 0.97, 0], rot: [0, 0, -s * 0.55] });
    knot(-0.24, 0.6, 0);
    knot(0.24, 0.6, 0);
  }
}

export interface Aura {
  at: THREE.Vector3;
  /** Discret autour de 0.4, bien visible à partir de 1. */
  power: number;
  /** Hauteur atteinte par les particules. */
  tall: number;
  /** Scintille en plus : réservé aux pièces rares. */
  glint?: boolean;
}

const AURAS = 150, GRAINS = 6;

/** Fines particules qui montent en spirale autour de tout ce qu'on peut prendre ou manipuler. */
export class Auras {
  readonly points: THREE.Points;
  private anchors = new Float32Array(AURAS * GRAINS * 4);
  private shapes = new Float32Array(AURAS * GRAINS * 2);

  constructor(pixel: number) {
    const g = new THREE.BufferGeometry();
    // Le premier grain de chaque groupe sert d'éclat central.
    const seeds = Float32Array.from({ length: AURAS * GRAINS * 3 }, (_, i) => (i % 3 === 2 ? Math.floor(i / 3) % GRAINS : Math.random()));
    g.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    g.setAttribute('aAnchor', new THREE.BufferAttribute(this.anchors, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aShape', new THREE.BufferAttribute(this.shapes, 2).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { ...atmosphere, uPixel: { value: pixel } },
      vertexShader: /* glsl */ `
        attribute vec4 aAnchor; attribute vec2 aShape;
        varying float vPower; varying float vStar;
        uniform float uTime, uPixel;
        void main() {
          vStar = step(position.z, 0.5);
          float life = fract(position.x + uTime * (0.09 + position.y * 0.08));
          float angle = position.x * 40.0 + uTime * (0.7 + position.y) + life * 2.5;
          float radius = mix(0.62, 0.22, life) * (0.75 + position.y * 0.5);
          vec3 p = aAnchor.xyz + vec3(cos(angle) * radius, -0.2 + life * aShape.x, sin(angle) * radius);
          vPower = aAnchor.w * sin(life * 3.1416) * (0.65 + 0.35 * sin(uTime * 5.0 + position.x * 60.0));
          float size = 1.6;
          if (vStar > 0.5) {
            float beat = pow(0.5 + 0.5 * sin(uTime * 2.3 + aAnchor.x), 7.0);
            p = aAnchor.xyz;
            vPower = aAnchor.w * aShape.y * (0.12 + beat * 0.75);
            size = 11.0 + beat * 10.0;
          }
          vec4 view = viewMatrix * vec4(p, 1.0);
          view.xyz *= 1.0 - 0.5 / length(view.xyz);
          gl_Position = projectionMatrix * view;
          gl_PointSize = vPower > 0.005 ? size * uPixel * clamp(22.0 / -view.z, 0.7, 1.7) : 0.0;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vPower; varying float vStar;
        void main() {
          vec2 q = abs(gl_PointCoord - 0.5) * 2.0;
          float shape = 1.0;
          if (vStar > 0.5) {
            float arms = max(0.0, 1.0 - q.x) * max(0.0, 1.0 - q.y * 9.0) + max(0.0, 1.0 - q.y) * max(0.0, 1.0 - q.x * 9.0);
            shape = arms * 0.9 + pow(max(0.0, 1.0 - length(q)), 3.0) * 0.3;
          }
          gl_FragColor = vec4(vec3(1.0, 0.80, 0.42) * vPower * shape * 1.15, 1.0);
        }
      `,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
  }

  update(dt: number, auras: Aura[]) {
    const fade = 1 - Math.exp(-5 * dt);
    for (let i = 0; i < AURAS; i++) {
      const aura = auras[i];
      for (let k = i * GRAINS; k < (i + 1) * GRAINS; k++) {
        const a = k * 4;
        // Chaque emplacement garde son groupe : on fond la puissance au lieu de couper net.
        this.anchors[a + 3] += ((aura?.power ?? 0) - this.anchors[a + 3]) * fade;
        if (!aura) continue;
        aura.at.toArray(this.anchors, a);
        this.shapes[k * 2] = aura.tall;
        this.shapes[k * 2 + 1] = aura.glint ? 1 : 0;
      }
    }
    this.points.geometry.attributes.aAnchor.needsUpdate = true;
    this.points.geometry.attributes.aShape.needsUpdate = true;
  }
}

/** La « lueur » : une plante dont le bulbe s'illumine en mûrissant. C'est le biocarburant. */
export class GlowPlant {
  readonly group = new THREE.Group();
  private bulb: THREE.Mesh;
  private glow = new THREE.MeshBasicMaterial({ fog: false });
  private leaves = styledMaterial({ foliage: true, flutter: false, grain: 0.05 });
  private seed = Math.random() * 10;

  constructor() {
    const b = new MeshBuilder();
    b.tube([[0, -0.05, 0], [0.03, 0.35, 0], [0.12, 0.62, 0.02], [0.3, 0.68, 0.05]], 0.022, STEM, 8, 4);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4, r = 0.16;
      b.box(0.3, 0.018, 0.12, i % 2 ? LEAF : STEM, { at: [Math.cos(a) * r, 0.1 + (i % 3) * 0.05, Math.sin(a) * r], rot: [0, -a, 0.45] });
    }
    b.cylinder(0.02, 0.075, 0.07, 5, STEM, { at: [0.31, 0.63, 0.05] });
    const plant = new THREE.Mesh(b.build(), this.leaves);
    plant.castShadow = plant.receiveShadow = true;
    this.bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0).scale(0.85, 1.15, 0.85), this.glow);
    this.bulb.position.set(0.31, 0.53, 0.05);
    this.group.add(plant, this.bulb);
  }

  /** `growth` et `vigor` de 0 à 1. */
  update(time: number, growth: number, vigor = 1, fresh?: number) {
    if (fresh !== undefined) this.leaves.color.lerpColors(THIRSTY, LUSH, fresh);
    const size = lerp(0.16, 1, Math.sqrt(growth)) * lerp(0.6, 1, vigor);
    this.group.scale.setScalar(size);
    this.group.rotation.z = Math.sin(time * 1.1 + this.seed) * 0.05;
    const ripe = smoothstep(0.7, 1, growth);
    this.bulb.scale.setScalar(0.35 + ripe * 0.75);
    const pulse = (0.82 + Math.sin(time * 1.9 + this.seed) * 0.18) * ripe * (0.55 + 0.45 * vigor);
    const night = 0.55 + atmosphere.uNight.value * 0.9;
    this.glow.color.setRGB(0.10 + pulse * night * 0.75, 0.16 + pulse * night * 1.9, 0.10 + pulse * night * 1.45);
  }
}

export interface Plant { group: THREE.Group; /** `fresh` : 0 assoiffée, 1 bien arrosée ; sans lui, couleur ordinaire. */ update: (time: number, growth: number, vigor?: number, fresh?: number) => void }

/** Assoiffée, une feuille tire sur le jaune ; arrosée, son vert devient plus vif. */
const THIRSTY = new THREE.Color(1.02, 0.86, 0.66), LUSH = new THREE.Color(0.86, 1.32, 0.78);

const shapes = new Map<Species, THREE.BufferGeometry>();

/** Beau pied d'une espèce, qui grandit de 0 à 1. */
export function createPlant(species: Species): Plant {
  if (species === 'lueur') return new GlowPlant();
  const material = styledMaterial({ foliage: true, flutter: false, grain: 0.05 });
  if (!shapes.has(species)) shapes.set(species, buildSpecies(species, true));
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(shapes.get(species)!, material);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  const shift = Math.random() * 10, full = species === 'quenouille' ? 1 : 1.45;
  return {
    group,
    update(time, growth, vigor = 1, fresh) {
      if (fresh !== undefined) material.color.lerpColors(THIRSTY, LUSH, fresh);
      group.scale.setScalar(full * lerp(0.16, 1, Math.sqrt(growth)) * lerp(0.6, 1, vigor));
      group.rotation.z = Math.sin(time * 1.1 + shift) * 0.05;
    },
  };
}

/** Bouffées de poussière, gouttes et éclats : un seul maillage pour toutes les particules. */
export class Puffs {
  readonly mesh: THREE.InstancedMesh;
  private live: { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number; size: number; gravity: number }[] = [];
  private next = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();

  constructor(private count = 140) {
    const g = new MeshBuilder().ball(1, '#ffffff', {}, 0).build();
    this.mesh = new THREE.InstancedMesh(g, styledMaterial({ grain: 0 }), count);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      this.live.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 1, life: 1, size: 0, gravity: 0 });
      this.mesh.setColorAt(i, new THREE.Color('#fff'));
    }
  }

  emit(at: THREE.Vector3, color: THREE.ColorRepresentation, amount: number, options: { size?: number; spread?: number; up?: number; gravity?: number; life?: number } = {}) {
    const { size = 0.09, spread = 0.9, up = 0.8, gravity = 1.2, life = 0.55 } = options;
    const c = new THREE.Color(color);
    for (let i = 0; i < amount; i++) {
      const k = this.next;
      this.next = (this.next + 1) % this.count;
      const a = Math.random() * Math.PI * 2, r = Math.random() * spread;
      const puff = this.live[k];
      puff.p.copy(at);
      puff.v.set(Math.cos(a) * r, up * (0.4 + Math.random() * 0.8), Math.sin(a) * r);
      Object.assign(puff, { age: 0, life: life * (0.7 + Math.random() * 0.6), size: size * (0.6 + Math.random() * 0.8), gravity });
      this.mesh.setColorAt(k, c);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number) {
    this.live.forEach((puff, i) => {
      puff.age += dt;
      const t = puff.age / puff.life;
      if (t < 1) {
        puff.v.y -= puff.gravity * dt;
        puff.v.multiplyScalar(1 - Math.min(1, dt * 1.6));
        puff.p.addScaledVector(puff.v, dt);
      }
      this.s.setScalar(t < 1 ? puff.size * Math.sin(Math.PI * clamp(0.18 + t * 0.82)) : 0);
      this.mesh.setMatrixAt(i, this.m.compose(puff.p, this.q, this.s));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
