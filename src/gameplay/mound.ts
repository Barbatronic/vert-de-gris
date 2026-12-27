import * as THREE from 'three';
import { clamp, smoothstep } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { ATMOSPHERE_GLSL, atmosphere, styledMaterial } from '../render/atmosphere';

const SOIL = '#4a3524', CLOD = '#5a432e';
const RICH = new THREE.Color('#ffffff'), POOR = new THREE.Color('#d8d2c8');
/** Le creux : rayon et hauteur du fond, puis du bord. */
const FLOOR = { r: 0.15, y: 0.085 }, RIM = { r: 0.32, y: 0.18 };
let shape: THREE.BufferGeometry | null = null, disc: THREE.BufferGeometry | null = null;

function cone() {
  const b = new MeshBuilder().lathe([[0.62, -0.06], [0.56, 0.03], [0.44, 0.14], [0.37, RIM.y + 0.01], [RIM.r, RIM.y], [FLOOR.r, FLOOR.y], [0.001, FLOOR.y - 0.01]], 13, SOIL);
  for (let i = 0; i < 6; i++) b.ball(0.055 + (i % 3) * 0.016, CLOD, { at: [Math.cos(i * 1.9) * 0.45, 0.12, Math.sin(i * 1.9) * 0.45], scale: [1, 0.7, 1] }, 0);
  return b.build();
}

/** Une butte en petit volcan : la plante au creux, et rien d'autre. Quand la terre a bu, un peu d'eau reste à son pied. */
export class Mound {
  readonly mesh: THREE.Mesh;
  private soil = styledMaterial({ grain: 0.26, matter: 'terre', px: 30 });
  private pool: THREE.Mesh;

  constructor(at: THREE.Vector3, turn: number) {
    shape ??= cone();
    disc ??= new THREE.CircleGeometry(1, 13).rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(shape, this.soil);
    this.mesh.position.copy(at);
    this.mesh.rotation.y = turn;
    this.mesh.receiveShadow = this.mesh.castShadow = true;
    this.pool = new THREE.Mesh(disc, new THREE.ShaderMaterial({
      uniforms: atmosphere,
      vertexShader: 'varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: /* glsl */ `
        ${ATMOSPHERE_GLSL}
        varying vec3 vW;
        void main() {
          float ripple = texture2D(uNoise, floor(vW.xz * 22.0) / 22.0 * 0.35 + uTime * vec2(0.012, 0.008)).r;
          vec3 c = mix(vec3(0.018, 0.045, 0.05) * (0.5 + dot(uSunColor, vec3(0.2))), uFogColor, 0.06 + 0.16 * ripple);
          c += uSunColor * smoothstep(0.6, 0.78, ripple) * 0.035 * (1.0 - uCover);
          gl_FragColor = vec4(applyAir(c, vW), 1.0);
        }
      `,
    }));
    this.mesh.add(this.pool);
  }

  /** `soil` : santé de la terre. `water` : ce qu'elle a bu. `left` : ce qu'il reste d'une butte oubliée. Tous de 0 à 1. */
  update(soil: number, water: number, left: number) {
    const wet = clamp(water / 0.5), level = smoothstep(0, 1, wet), y = FLOOR.y + (RIM.y - FLOOR.y) * 0.62 * level;
    this.soil.color.copy(POOR).multiplyScalar(2.3).lerp(RICH, soil).multiplyScalar(1 - wet * 0.36);
    this.mesh.scale.y = (0.7 + soil * 0.3) * (0.12 + left * 0.88);
    this.pool.visible = wet > 0.03 && left > 0.35;
    this.pool.position.y = y;
    this.pool.scale.setScalar(FLOOR.r + ((RIM.r - FLOOR.r) * (y - FLOOR.y)) / (RIM.y - FLOOR.y) + 0.01);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.soil.dispose();
    (this.pool.material as THREE.Material).dispose();
  }
}
