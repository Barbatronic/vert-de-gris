import * as THREE from 'three';
import { ATMOSPHERE_GLSL, atmosphere } from '../render/atmosphere';

const MARKS = 60, STEP = 0.16, HALF = 0.062;
/** Un simple sillage : il s'efface en quelques secondes, et ne dépasse jamais quelques mètres. */
const FADE = 3.5, NEAR = 1.2, FAR = 4.2;

/** Trace d'une roue, une seule, dans la terre. Le jeu n'en parle jamais. */
export class Track {
  readonly mesh: THREE.Mesh;
  private positions = new Float32Array(MARKS * 18);
  private born = new Float32Array(MARKS * 6).fill(-1e3);
  private next = 0;
  private last: { x: number; z: number; l: [number, number, number]; r: [number, number, number] } | null = null;

  constructor(private groundAt: (x: number, z: number) => number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    g.setAttribute('aBorn', new THREE.BufferAttribute(this.born, 1));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: atmosphere, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: `${ATMOSPHERE_GLSL} attribute float aBorn; varying float vAge; varying vec3 vW; void main() { vAge = uTime - aBorn; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `${ATMOSPHERE_GLSL} varying float vAge; varying vec3 vW; void main() {
        float tread = 0.75 + 0.25 * step(0.5, fract((vW.x + vW.z) * 9.0));
        float fade = (1.0 - smoothstep(${(FADE * 0.2).toFixed(1)}, ${FADE.toFixed(1)}, vAge)) * (1.0 - smoothstep(${NEAR.toFixed(1)}, ${FAR.toFixed(1)}, distance(vW.xz, uPlayer.xz)));
        // Dans l'herbe vivante, elle ne marque presque pas.
        gl_FragColor = vec4(0.03, 0.02, 0.012, 0.3 * tread * fade * mix(1.0, 0.45, soilLife(vW.xz)) * (1.0 - uWet * 0.3));
      }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  /** `down` : la roue touche vraiment la terre, pas un rocher. */
  update(x: number, z: number, heading: number, down: boolean, time: number) {
    if (!down) return void (this.last = null);
    const moved = this.last ? Math.hypot(x - this.last.x, z - this.last.z) : Infinity;
    if (moved < STEP) return;
    const c = Math.cos(heading) * HALF, s = Math.sin(heading) * HALF, y = (px: number, pz: number) => this.groundAt(px, pz) + 0.02;
    const l: [number, number, number] = [x + c, y(x + c, z - s), z - s], r: [number, number, number] = [x - c, y(x - c, z + s), z + s];
    if (this.last && moved < 1) {
      const n = this.next++ % MARKS;
      this.positions.set([...this.last.l, ...this.last.r, ...r, ...this.last.l, ...r, ...l], n * 18);
      this.born.fill(time, n * 6, n * 6 + 6);
      this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.aBorn.needsUpdate = true;
    }
    this.last = { x, z, l, r };
  }
}
