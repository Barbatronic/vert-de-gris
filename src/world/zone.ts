import * as THREE from 'three';
import { atmosphere } from '../render/atmosphere';
import type { World } from './world';

const RINGS = 7, SPOKES = 40, BLOCKERS = 4;
export interface ZoneView { x: number; z: number; radius: number; ok: boolean; /** Ce qui est trop proche. */ near: { x: number; z: number; r: number }[] }

/** Vert de vessie pour ce qui prendra, terre de Sienne pour ce qui gêne. */
const SAP = new THREE.Color(0.34, 0.66, 0.2), SIENNA = new THREE.Color(0.85, 0.34, 0.2);

/** Un lavis d'aquarelle au sol : jusqu'où la plante nourrirait la terre, ou ce qui l'en empêche. */
export class Zone {
  readonly group = new THREE.Group();
  private main = new Wash();
  private blockers = Array.from({ length: BLOCKERS }, () => new Wash());

  constructor(private world: World) {
    for (const w of [this.main, ...this.blockers]) this.group.add(w.mesh);
  }

  /** `held` : l'appui en cours, de 0 à 1 ; la couleur se charge à mesure. */
  update(dt: number, view: ZoneView | null, held: number) {
    this.main.update(dt, this.world, view && { x: view.x, z: view.z, r: view.ok ? view.radius : 0.45 }, view?.ok ? SAP : SIENNA, view?.ok ? 0.72 + held * 0.28 : 0.8);
    this.blockers.forEach((w, i) => w.update(dt, this.world, view?.near[i] ?? null, SIENNA, 0.9));
  }
}

class Wash {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private power = 0;
  private key = '';

  constructor() {
    const g = new THREE.BufferGeometry(), index: number[] = [], flat: number[] = [0, 0];
    for (let r = 1; r <= RINGS; r++) for (let i = 0; i < SPOKES; i++) {
      const a = (i / SPOKES) * Math.PI * 2;
      flat.push((Math.cos(a) * r) / RINGS, (Math.sin(a) * r) / RINGS);
      const here = 1 + (r - 1) * SPOKES + i, next = 1 + (r - 1) * SPOKES + ((i + 1) % SPOKES);
      if (r === 1) index.push(0, next, here);
      else index.push(here - SPOKES, next - SPOKES, here, here, next - SPOKES, next);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((flat.length / 2) * 3), 3));
    g.setAttribute('aFlat', new THREE.Float32BufferAttribute(flat, 2));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uNoise: atmosphere.uNoise, uPigment: { value: SAP.clone() }, uPower: { value: 0 }, uSeed: { value: Math.random() }, uSize: { value: 1 } },
      vertexShader: `attribute vec2 aFlat; varying vec2 vFlat; void main() { vFlat = aFlat; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      // Le pigment assombrit le papier, ici le sol : on multiplie, comme une vraie couleur transparente.
      fragmentShader: `
        uniform sampler2D uNoise; uniform vec3 uPigment; uniform float uPower, uSeed, uSize; varying vec2 vFlat;
        void main() {
          vec2 uv = vFlat * uSize;
          float broad = texture2D(uNoise, uv * 0.055 + uSeed).r, fine = texture2D(uNoise, uv * 0.31 + uSeed).g;
          // L'eau s'étale d'abord au centre, puis gagne le bord.
          float d = length(vFlat) * (1.0 + (broad - 0.5) * 0.55 + (fine - 0.5) * 0.16) / mix(0.55, 0.9, uPower);
          float body = 1.0 - smoothstep(0.86, 1.0, d);
          float rim = smoothstep(0.72, 0.93, d) * body;
          float stain = body * (0.30 + broad * 0.34 + (fine - 0.5) * 0.22) + rim * 0.42;
          gl_FragColor = vec4(mix(vec3(1.0), uPigment, clamp(stain, 0.0, 1.0) * uPower), 1.0);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  update(dt: number, world: World, at: { x: number; z: number; r: number } | null, pigment: THREE.Color, strength: number) {
    const { uniforms } = this.mesh.material;
    this.power += ((at ? strength : 0) - this.power) * Math.min(1, dt * (at ? 5 : 9));
    this.mesh.visible = this.power > 0.02;
    uniforms.uPower.value = this.power;
    if (!at) return;
    (uniforms.uPigment.value as THREE.Color).lerp(pigment, Math.min(1, dt * 10));
    const key = `${at.x.toFixed(2)},${at.z.toFixed(2)},${at.r}`;
    if (key === this.key) return;
    this.key = key;
    uniforms.uSize.value = at.r;
    const p = this.mesh.geometry.attributes.position as THREE.BufferAttribute, flat = this.mesh.geometry.attributes.aFlat;
    // Un peu plus large que le cercle : le bord ondule à l'intérieur.
    for (let i = 0; i < p.count; i++) {
      const x = at.x + flat.getX(i) * at.r * 1.15, z = at.z + flat.getY(i) * at.r * 1.15;
      p.setXYZ(i, x, world.groundAt(x, z) + 0.05, z);
    }
    p.needsUpdate = true;
  }
}
