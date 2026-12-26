import * as THREE from 'three';
import { damp } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { ATMOSPHERE_GLSL, atmosphere, styledMaterial } from '../render/atmosphere';
import { INLET, RILL, WHEEL } from './clearing';
import type { Terrain } from './terrain';

const IRON = '#4b4a48', RUST = '#74503a', COPPER = '#8a5a3a', WOOD = '#6b5232', STONE = '#7d776a';
const PADDLES = 10, RADIUS = 1.42;

/** Ruban posé au sol le long d'un tracé ; `across` donne le côté, `along` la distance parcourue. */
function ribbon(terrain: Terrain, path: readonly (readonly [number, number])[], width: number, lift: number) {
  const curve = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0, z))), long = curve.getLength(), steps = Math.ceil(long * 2.5);
  const position: number[] = [], run: number[] = [], at = (i: number) => {
    const p = curve.getPointAt(i / steps), t = curve.getTangentAt(i / steps);
    return [-1, 1].map((s) => {
      const x = p.x - t.z * s * width, z = p.z + t.x * s * width;
      return { x, y: terrain.heightAt(p.x, p.z) + lift, z, s, d: (i / steps) * long };
    });
  };
  for (let i = 0; i < steps; i++) {
    const [a, b] = at(i), [c, d] = at(i + 1);
    for (const v of [a, b, d, a, d, c]) {
      position.push(v.x, v.y, v.z);
      run.push(v.s, v.d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 2));
  return { geometry: g, long, curve };
}

/** La roue à eau et sa rigole. En panne, elle penche, il lui manque une aube ; réparée, elle tourne et l'eau file jusqu'aux buttes. */
export class WaterWheel {
  readonly group = new THREE.Group();
  /** Où l'eau tombe de la roue : gouttes et bruit partent de là. */
  readonly spout: THREE.Vector3;
  private wheel = new THREE.Group();
  private lost: THREE.Mesh;
  private speed = 0;
  /** Jusqu'où l'eau a coulé, en mètres. */
  private reach = { value: 0 };
  private long: number;

  constructor(terrain: Terrain) {
    const { x, z, turn } = WHEEL, y = terrain.heightAt(x, z), metal = styledMaterial({ moss: 0.55, grain: 0.22 });
    const solid = (b: MeshBuilder, parent: THREE.Object3D) => {
      const mesh = new THREE.Mesh(b.build(), metal);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const base = new THREE.Group();
    base.position.set(x, y, z);
    base.rotation.y = turn;
    this.group.add(base);

    // Deux montants, et l'axe entre eux.
    const frame = new MeshBuilder();
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) frame.tube([[k * 0.8, -0.2, s * 0.55], [k * 0.36, 0.8, s * 0.5], [0, 1.52, s * 0.46]], 0.075, WOOD, 6, 5);
      frame.box(0.95, 0.09, 0.1, WOOD, { at: [0, 0.55, s * 0.52] }).cylinder(0.15, 0.15, 0.12, 8, IRON, { at: [0, 1.46, s * 0.47], rot: [Math.PI / 2, 0, 0] });
    }
    frame.cylinder(0.06, 0.06, 1.25, 7, IRON, { at: [0, 1.46, 0], rot: [Math.PI / 2, 0, 0] });
    solid(frame, base);

    const paddle = (b: MeshBuilder, a: number) => b.group({ rot: [0, 0, a] }, () => {
      // Un godet ouvert vers l'avant : la roue tourne vers les angles décroissants, l'eau repose dessus en montant.
      b.box(0.42, 0.06, 0.62, COPPER, { at: [RADIUS - 0.06, 0, 0], rot: [0, 0, -0.16] });
      b.box(0.07, 0.26, 0.64, RUST, { at: [RADIUS + 0.12, -0.12, 0], rot: [0, 0, -0.28] });
      for (const s of [-1, 1]) b.box(0.3, 0.15, 0.04, COPPER, { at: [RADIUS - 0.01, -0.08, s * 0.3], rot: [0, 0, -0.16] });
    });
    const w = new MeshBuilder();
    for (const s of [-1, 1]) w.add(new THREE.TorusGeometry(RADIUS - 0.2, 0.055, 5, 22), RUST, { at: [0, 0, s * 0.27] });
    w.cylinder(0.2, 0.2, 0.7, 9, IRON, { rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < PADDLES; i++) {
      const a = (i / PADDLES) * Math.PI * 2;
      if (i) paddle(w, a);
      if (i % 2 === 0) for (const s of [-1, 1]) w.box(RADIUS - 0.28, 0.08, 0.06, RUST, { at: [Math.cos(a) * 0.62, Math.sin(a) * 0.62, s * 0.27], rot: [0, 0, a] });
    }
    solid(w, this.wheel);
    const last = new MeshBuilder();
    paddle(last, 0);
    this.lost = solid(last, this.wheel);
    this.wheel.position.set(0, 1.46, 0);
    base.add(this.wheel);

    // Rigole : un lit de pierres, puis l'eau qui avance dedans.
    const { geometry, long, curve } = ribbon(terrain, RILL, 0.2, 0.045), inlet = ribbon(terrain, INLET, 0.24, 0.03);
    this.long = long;
    const stones = new MeshBuilder();
    for (const [line, length] of [[curve, long], [inlet.curve, inlet.long]] as const) for (let d = 0.2; d < length; d += 0.34) {
      const p = line.getPointAt(d / length), t = line.getTangentAt(d / length);
      for (const s of [-1, 1]) {
        const wob = Math.sin(d * 13 + s * 4), px = p.x - t.z * s * (0.3 + wob * 0.03), pz = p.z + t.x * s * (0.3 + wob * 0.03);
        stones.box(0.3 + wob * 0.05, 0.13 + wob * 0.03, 0.15, wob > 0.2 ? STONE : '#6d675b', { at: [px, terrain.heightAt(px, pz) + 0.02, pz], rot: [wob * 0.15, -Math.atan2(t.z, t.x) + wob * 0.18, wob * 0.12] });
      }
    }
    solid(stones, this.group);
    const water = (g: THREE.BufferGeometry, uReach: { value: number }) => {
      const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { ...atmosphere, uReach },
        vertexShader: 'attribute vec2 aRun; varying vec2 vRun; varying vec3 vW; void main() { vRun = aRun; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          ${ATMOSPHERE_GLSL}
          uniform float uReach; varying vec2 vRun; varying vec3 vW;
          void main() {
            float wet = smoothstep(uReach, uReach - 0.7, vRun.y);
            vec2 p = floor(vec2(vRun.x * 3.0, vRun.y * 9.0)) / vec2(3.0, 9.0);
            float flow = texture2D(uNoise, vec2(p.x * 0.09, p.y * 0.12 - uTime * 0.11)).r;
            vec3 bed = vec3(0.085, 0.062, 0.04) * (0.6 + dot(uSunColor, vec3(0.35)));
            vec3 stream = mix(vec3(0.05, 0.12, 0.13), uFogColor, 0.35 + 0.3 * flow) + uSunColor * smoothstep(0.62, 0.8, flow) * 0.28 * (1.0 - uCover);
            gl_FragColor = vec4(applyAir(mix(bed, stream, wet), vW), 1.0);
          }
        `,
        side: THREE.DoubleSide,
      }));
      this.group.add(mesh);
    };
    water(geometry, this.reach);
    water(inlet.geometry, this.reach);
    this.spout = new THREE.Vector3(RILL[0][0], terrain.heightAt(RILL[0][0], RILL[0][1]) + 0.9, RILL[0][1]);
  }

  /** `fixed` : réparée. `now` : l'eau est déjà arrivée partout, au chargement d'une partie. */
  update(dt: number, fixed: boolean, now = false) {
    this.lost.visible = fixed;
    this.speed = now && fixed ? 0.75 : damp(this.speed, fixed ? 0.75 : 0, 0.45, dt);
    // En panne, l'aube manquante la déséquilibre : elle pend, de travers.
    this.wheel.rotation.z = fixed ? this.wheel.rotation.z - dt * this.speed : 1.9 + Math.sin(atmosphere.uTime.value * 0.7) * 0.025 * atmosphere.uWind.value;
    this.wheel.rotation.x = fixed ? 0 : 0.09;
    this.reach.value = now && fixed ? this.long + 1 : fixed ? Math.min(this.long + 1, this.reach.value + dt * this.speed * 1.6) : 0;
  }

  get turning() {
    return this.speed > 0.1;
  }
}
