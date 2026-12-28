import * as THREE from 'three';
import { damp } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { ATMOSPHERE_GLSL, atmosphere, styledMaterial } from '../render/atmosphere';
import type { Obstacle } from './clearing';
import { CLIFF, DAM, FOOT, LAKE, MOUTH, bedAt, byDam } from './dam-place';
import type { Terrain } from './terrain';
import { ribbon } from './wheel';

const WALL = '#8d8674', WALL_DARK = '#7a7465', IRON = '#4b4a48', RUST = '#8a4b2c', WOOD = '#75593a', BARK = '#4d4238', PALE = '#c8cdc8', STONE = '#6d675b';
/** Haut du mur, moitié de la brèche, et d'où l'eau tombe sur la roue une fois le lac plein. */
const TOP = 2.05, GAP = 1.35, CHUTE = 3;
/** Rayon de la roue, et où se tourne la vanne. */
const WHEEL = 0.8;
export const VALVE = byDam(-1.7, -3.1);
/** Où l'on se tient pour boucher la brèche. */
export const BREACH = byDam(-0.5, 0);

/** Le barrage de l'est : un mur crevé, une cascade qui n'arrête jamais, et une roue qui attend son eau. */
export class Dam {
  readonly group = new THREE.Group();
  readonly obstacles: Obstacle[] = [];
  /** Où l'eau s'écrase : l'écume et le bruit partent de là. */
  readonly fall: THREE.Vector3;
  readonly spout: THREE.Vector3;
  private courses: THREE.Mesh[] = [];
  private lake: THREE.Mesh;
  private wheel = new THREE.Group();
  private valve = new THREE.Group();
  private leak: THREE.Mesh;
  private chute: THREE.Mesh;
  private lamp = new THREE.MeshBasicMaterial({ fog: false });
  private reach = { value: 3 };
  private speed = 0;
  /** Le lac : 0 au plus bas, 1 plein. */
  private level = 0;

  constructor(terrain: Terrain) {
    const stone = styledMaterial({ moss: 0.55, grain: 0.22, matter: 'pierre', px: 22, seeThrough: true }), metal = styledMaterial({ moss: 0.15, grain: 0.2, matter: 'metal' }), wood = styledMaterial({ moss: 0.35, grain: 0.2, matter: 'ecorce' });
    // Dans ce groupe, +x remonte le ruisseau et +z va d'une rive à l'autre.
    const base = new THREE.Group();
    base.position.set(DAM.x, 0, DAM.z);
    base.rotation.y = -Math.atan2(DAM.uz, DAM.ux);
    this.group.add(base);
    const solid = (b: MeshBuilder, material: THREE.Material, parent: THREE.Object3D = base) => {
      const mesh = new THREE.Mesh(b.build(), material);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Le mur, par pans ; au milieu, la brèche et ses pierres tombées.
    const wall = new MeshBuilder();
    for (const s of [-1, 1]) {
      wall.box(0.8, TOP + 1, 3.6, WALL, { at: [0, (TOP - 1) / 2, s * (GAP + 1.8)] }).box(1.05, 0.2, 3.7, WALL_DARK, { at: [0, TOP + 0.05, s * (GAP + 1.85)] });
      wall.box(0.7, 0.75, 0.5, WALL_DARK, { at: [0, 0.35, s * (GAP - 0.12)], rot: [s * 0.2, 0.1, 0] }).box(0.6, 0.55, 0.4, WALL, { at: [0.05, 0.95, s * (GAP - 0.02)], rot: [s * -0.25, 0, 0.1] });
      for (const k of [0.9, 2.6]) wall.box(1.5, 1.5, 0.35, WALL_DARK, { at: [-0.45, 0.4, s * (GAP + k)], rot: [0, 0, 0.5] });
    }
    for (const [x, y, z, r] of [[-1.5, 0.2, 1, 0.42], [-2.1, 0.12, -1.15, 0.5], [-1.2, 0.2, -0.95, 0.3], [-2.9, 0.05, 1.3, 0.3]]) wall.box(r * 1.5, r * 1.1, r * 1.3, r > 0.4 ? WALL : WALL_DARK, { at: [x, y, z], rot: [r * 3, r * 9, r * 2] });
    solid(wall, stone);

    // La falaise, en gros blocs, de part et d'autre de la cascade.
    const cliff = new MeshBuilder();
    for (let i = 0; i < 15; i++) {
      const s = i % 2 ? 1 : -1, row = Math.floor(i / 6), side = s * (1.15 + ((i * 7) % 5) * 0.62), size = 1.15 + ((i * 3) % 4) * 0.22;
      cliff.ball(size, i % 3 ? STONE : '#7d776a', { at: [9.9 + row * 0.55 + Math.abs(side) * 0.12, 0.7 + row * 2.1 + (i % 3) * 0.45, side], rot: [i, i * 2, i * 0.7], scale: [0.85, 1.15, 0.9] }, 1);
    }
    cliff.box(1.6, 5.8, 1.9, '#5b564c', { at: [10.35, 2.6, 0], rot: [0, 0, -0.08] });
    solid(cliff, stone);

    // Quatre rangs de troncs, posés l'un après l'autre.
    for (let i = 0; i < 4; i++) {
      const b = new MeshBuilder(), y = 0.32 + i * 0.44;
      for (const [dx, dy, r, lean] of [[-0.14, 0, 0.21, 0.03], [0.2, 0.06, 0.18, -0.05]]) b.cylinder(r, r * 1.12, 3.1, 7, i % 2 ? WOOD : BARK, { at: [dx, y + dy, 0.08 * (i % 2 ? 1 : -1)], rot: [Math.PI / 2 + lean * (i % 2 ? 1 : -1), 0, 0] });
      for (const s of [-0.7, 0.75]) b.tube([[-0.34, y - 0.2, s], [-0.42, y, s + 0.05], [-0.3, y + 0.24, s]], 0.035, '#b59a5e', 3, 4);
      this.courses.push(solid(b, wood));
    }

    // La roue de la génératrice, contre le mur, avec sa cabane de tôle.
    const frame = new MeshBuilder().cylinder(0.06, 0.06, 1.5, 6, IRON, { at: [-1.35, FOOT + 1, CHUTE], rot: [Math.PI / 2, 0, 0] });
    for (const s of [-0.55, 0.55]) frame.box(0.12, 1.3, 0.12, IRON, { at: [-1.35, FOOT + 0.45, CHUTE + s] });
    frame.box(0.9, 1.2, 0.8, PALE, { at: [-1.35, FOOT + 0.65, CHUTE + 1.15] }).box(1.05, 0.08, 0.95, RUST, { at: [-1.35, FOOT + 1.3, CHUTE + 1.15], rot: [0, 0, 0.1] }).cylinder(0.05, 0.05, 0.9, 5, IRON, { at: [-1.35, FOOT + 1.7, CHUTE + 1.3] });
    // Une goulotte porte l'eau du haut du mur jusqu'à la roue.
    frame.box(1.5, 0.06, 0.6, RUST, { at: [-0.6, TOP - 0.12, CHUTE], rot: [0, 0, 0.06] });
    for (const s of [-1, 1]) frame.box(1.5, 0.2, 0.05, IRON, { at: [-0.6, TOP - 0.03, CHUTE + s * 0.3], rot: [0, 0, 0.06] });
    // Le pied de la vanne.
    frame.cylinder(0.09, 0.13, 1.05, 7, IRON, { at: [-1.7, FOOT + 0.5, -3.1] }).box(0.4, 0.12, 0.4, WALL_DARK, { at: [-1.7, FOOT + 0.05, -3.1] });
    solid(frame, metal);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), this.lamp);
    lamp.position.set(-1.35, FOOT + 2.2, CHUTE + 1.3);
    base.add(lamp);
    const w = new MeshBuilder().cylinder(0.12, 0.12, 0.7, 8, IRON, { rot: [Math.PI / 2, 0, 0] });
    for (const s of [-1, 1]) w.add(new THREE.TorusGeometry(WHEEL - 0.12, 0.045, 5, 18), RUST, { at: [0, 0, s * 0.27] });
    for (let i = 0; i < 9; i++) w.group({ rot: [0, 0, (i / 9) * Math.PI * 2] }, () => void w.box(0.34, 0.05, 0.56, i % 3 ? WOOD : RUST, { at: [WHEEL - 0.1, 0, 0] }).box(WHEEL - 0.2, 0.05, 0.05, IRON, { at: [0.36, 0, 0.27] }));
    solid(w, metal, this.wheel);
    this.wheel.position.set(-1.35, FOOT + 1, CHUTE);
    base.add(this.wheel);
    const v = new MeshBuilder().add(new THREE.TorusGeometry(0.3, 0.04, 6, 16), RUST, { rot: [Math.PI / 2, 0, 0] });
    for (const a of [0, 1.05, 2.1]) v.box(0.58, 0.035, 0.05, RUST, { rot: [0, a, 0] });
    solid(v, metal, this.valve);
    this.valve.position.set(-1.7, FOOT + 1.06, -3.1);
    base.add(this.valve);

    // L'eau : la cascade, le lac, la fuite par la brèche, la goulotte, puis le ruisseau.
    const spot = (along: number, y: number, aside = 0) => {
      const p = byDam(along, aside);
      return new THREE.Vector3(p.x, y, p.z);
    };
    const flow = (points: THREE.Vector3[], width: number, foam: number, reach = { value: 99 }) => {
      const mesh = new THREE.Mesh(ribbon(points, width).geometry, waterMaterial(reach, foam, 2));
      this.group.add(mesh);
      return mesh;
    };
    flow([spot(11.4, CLIFF + 0.1), spot(9.7, CLIFF - 0.05), spot(9.2, CLIFF - 0.5), spot(8.9, 4), spot(8.7, 2), spot(8.6, 0.2)], 0.75, 1);
    this.leak = flow([spot(1.6, LAKE.low + 0.02), spot(0, LAKE.low - 0.02), spot(-0.6, FOOT + 0.12), spot(-1.5, bedAt(-1.5) + 0.03)], 0.55, 0.7);
    this.chute = flow([spot(0.4, TOP - 0.02, CHUTE), spot(-1.3, TOP - 0.1, CHUTE), spot(-1.9, TOP - 0.5, CHUTE), spot(-2.15, FOOT + 0.6, CHUTE), spot(-2.2, FOOT + 0.05, CHUTE * 0.95), spot(-2.8, bedAt(-2.8) + 0.05, 0.5)], 0.26, 0.9);
    const bed: THREE.Vector3[] = [];
    // Il descend jusqu'au fond du creux ; quand la mare est pleine, elle le recouvre.
    for (let a = -1.4; a >= MOUTH - 2.6; a -= 0.4) {
      const p = spot(a, 0, Math.sin(a * 0.9) * 0.18);
      bed.push(p.setY(terrain.heightAt(p.x, p.z) + 0.1));
    }
    flow(bed, 0.62, 0.3, this.reach);
    this.lake = new THREE.Mesh(lakeShape(), waterMaterial({ value: 99 }, 0.05, 0.25));
    this.group.add(this.lake);
    this.fall = spot(8.4, LAKE.low + 0.1);
    this.spout = spot(-2.1, FOOT + 0.3, CHUTE);

    const block = (along: number, aside: number, r: number) => this.obstacles.push({ ...byDam(along, aside), r });
    for (let s = -4.8; s <= 4.8; s += 0.8) block(0, s, 0.62);
    block(LAKE.along, 0, LAKE.r - 0.15);
    for (const s of [-3, -1, 1, 3]) block(10.3, s, 1.4);
    block(-1.35, CHUTE, 0.75);
    block(-1.35, CHUTE + 1.2, 0.6);
    block(-1.7, -3.1, 0.25);
  }

  /** `courses` : rangs de troncs posés. `open` : la vanne est ouverte, l'eau pousse la roue. `now` : au chargement d'une partie. */
  update(dt: number, courses: number, open: boolean, now = false) {
    this.courses.forEach((m, i) => (m.visible = i < courses));
    // Le lac monte avec le mur, et l'eau trouve un autre chemin.
    const goal = courses / this.courses.length;
    this.level = now ? goal : this.level + Math.sign(goal - this.level) * Math.min(Math.abs(goal - this.level), dt * 0.07);
    this.lake.position.y = LAKE.low + (LAKE.high - LAKE.low) * this.level;
    this.fall.y = this.lake.position.y + 0.1;
    this.leak.visible = courses < 2;
    this.chute.visible = open && this.level > 0.9;
    const run = this.chute.visible;
    this.speed = now && run ? 1.5 : damp(this.speed, run ? 1.5 : 0, 0.6, dt);
    this.wheel.rotation.z += dt * this.speed;
    this.valve.rotation.y = damp(this.valve.rotation.y, open ? 5 : 0, 1.6, dt);
    // Le ruisseau : un filet qui se perd dans le sable, tari quand le mur est bouché, puis de l'eau jusqu'à la mare.
    const far = run ? 12 : courses < 2 ? 3.4 : 0;
    this.reach.value = now ? far : damp(this.reach.value, far, 0.5, dt);
    this.lamp.color.setStyle('#ffce6e').multiplyScalar(run ? 0.8 + Math.sin(atmosphere.uTime.value * 2) * 0.12 : 0.05);
  }

  get turning() {
    return this.speed > 0.2;
  }
}

/** L'eau du barrage : sombre et lisse quand elle dort, rayée de blanc quand elle court. Elle s'arrête à `uReach`. */
const waterMaterial = (uReach: { value: number }, foam: number, pace: number) => new THREE.ShaderMaterial({
  uniforms: { ...atmosphere, uReach },
  vertexShader: 'attribute vec2 aRun; varying vec2 vRun; varying vec3 vW; void main() { vRun = aRun; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
  fragmentShader: /* glsl */ `
    ${ATMOSPHERE_GLSL}
    uniform float uReach; varying vec2 vRun; varying vec3 vW;
    void main() {
      float edge = texture2D(uNoise, vec2(vRun.y * 0.13, vRun.x * 0.05)).r;
      if (vRun.y > uReach || abs(vRun.x) > 0.72 + edge * 0.5 && ${foam > 0.2 ? 'true' : 'false'}) discard;
      vec2 p = floor(vec2(vRun.x * 9.0, vRun.y * 9.0)) / 9.0;
      float run = texture2D(uNoise, vec2(p.x * 0.31, p.y * 0.07 - uTime * ${(0.11 * pace).toFixed(3)})).r;
      float fine = texture2D(uNoise, vec2(p.x * 0.7 + 0.4, p.y * 0.16 - uTime * ${(0.17 * pace).toFixed(3)})).g;
      float white = smoothstep(${(0.62 - foam * 0.24).toFixed(2)}, ${(0.8 - foam * 0.18).toFixed(2)}, run * 0.6 + fine * 0.4);
      vec3 day = uFogColor * 0.62 + uSunColor * 0.14;
      vec3 deep = mix(vec3(0.012, 0.035, 0.036), uFogColor * vec3(0.42, 0.52, 0.5), 0.08 + 0.3 * run * run);
      gl_FragColor = vec4(applyAir(mix(deep, day * vec3(0.95, 1.05, 1.08), white * ${(0.25 + foam * 0.6).toFixed(2)}), vW), 1.0);
    }
  `,
  side: THREE.DoubleSide,
});

/** Le dessus du lac, un peu plus grand que son creux : les rives le découpent. */
function lakeShape(): THREE.BufferGeometry {
  const position: number[] = [], run: number[] = [], n = 26, at = (i: number) => {
    const a = (i / n) * Math.PI * 2;
    return [Math.cos(a) * LAKE.r * 1.5, Math.sin(a) * LAKE.r * 1.42];
  };
  for (let i = 0; i < n; i++) for (const [along, aside] of [[0, 0], at(i + 1), at(i)]) {
    // Le mur borde le lac : l'eau s'arrête à lui.
    const a = Math.max(0.3, LAKE.along + along), p = byDam(a, aside);
    position.push(p.x, 0, p.z);
    run.push(aside * 0.4, 20 - a);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 2));
  return g;
}
