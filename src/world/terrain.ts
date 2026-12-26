import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '@shared/math';
import { createNoise, fbm } from '@shared/rng';
import { styledMaterial } from '../render/atmosphere';
import { CLEARING } from './clearing';

export const WORLD_SIZE = 168;
export const WALK_RADIUS = 46;
const CELLS = 210;
const N = CELLS + 1;

/**
 * Relief : collines générées par la graine, et au centre la clairière dessinée à la main.
 * C'est le principe prévu pour tout le jeu : terrain généré, lieux importants fixes.
 */
export class Terrain {
  readonly mesh: THREE.Mesh;
  /** Pour l'herbe : R = hauteur, G = densité, B = humidité. */
  readonly dataMap: THREE.DataTexture;
  readonly colorMap: THREE.DataTexture;
  private heights = new Float32Array(N * N);
  private grass = new Float32Array(N * N);

  constructor(seed: number) {
    const noise = createNoise(seed);
    const color = new THREE.Color(), tmp = new THREE.Color();
    const data = new Uint16Array(N * N * 4);
    const tones = new Uint8Array(N * N * 4);
    const vertexColors = new Float32Array(N * N * 3);

    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const x = (i / CELLS - 0.5) * WORLD_SIZE, z = (j / CELLS - 0.5) * WORLD_SIZE;
      const r = Math.hypot(x, z);
      const rough = fbm(noise, x * 0.045 + 90, z * 0.045 + 40);
      const wild = smoothstep(16, 34, r);
      const rim = smoothstep(36, 78, r + (rough - 0.5) * 26);

      let h = (rough - 0.5) * lerp(1.3, 5.5, wild) + rim * 13;
      const sleeper = Math.hypot(x - CLEARING.sleeper.x, z - CLEARING.sleeper.z);
      h = lerp(h, 0.75, (1 - smoothstep(4, 14, sleeper)) * 0.9);
      const garden = Math.hypot(x - CLEARING.garden.x, (z - CLEARING.garden.z) * 1.25);
      h = lerp(h, 0.1, 1 - smoothstep(3, 7, garden));
      const shore = Math.hypot((x - CLEARING.pond.x) * 0.82, z - CLEARING.pond.z) + (noise(x * 0.3, z * 0.3) - 0.5) * 3.2;
      const pond = 1 - smoothstep(CLEARING.pond.r * 0.35, CLEARING.pond.r + 4.5, shore);
      h = lerp(h, -2.3, pond);
      this.heights[k] = h;

      const trail = distanceToPath(x, z) + (noise(x * 0.6 + 5, z * 0.6) - 0.5) * 1.3;
      const path = (1 - smoothstep(0.5, 1.7, trail)) * (1 - smoothstep(22, 40, r));
      const wet = smoothstep(CLEARING.waterY + 0.75, CLEARING.waterY + 0.05, h);
      const patch = fbm(noise, x * 0.11 + 300, z * 0.11, 3);
      const crate = Math.min(...CLEARING.crates.map(([cx, cz]) => Math.hypot(x - cx, z - cz)));
      const bare = Math.max(path, wet, 1 - smoothstep(2.6, 5.2, sleeper), 1 - smoothstep(1.3, 2.6, crate), 1 - smoothstep(1.7, 2.9, Math.hypot(x - CLEARING.tent.x, z - CLEARING.tent.z)));
      const density = clamp((0.45 + smoothstep(0.3, 0.62, patch) * 0.75) * (1 - bare));
      this.grass[k] = density;

      // Couleurs du sol, reprises à la base de chaque brin d'herbe.
      color.set('#59662a').lerp(tmp.set('#747a34'), smoothstep(0.35, 0.7, patch));
      color.lerp(tmp.set('#3f5a2b'), smoothstep(0.52, 0.3, rough) * 0.7);
      color.lerp(tmp.set('#75624a'), path * 0.92);
      color.lerp(tmp.set('#4c4330'), wet * 0.85);
      color.toArray(vertexColors, k * 3);
      tones[k * 4] = color.r * 255 * 1.6;
      tones[k * 4 + 1] = color.g * 255 * 1.6;
      tones[k * 4 + 2] = color.b * 255 * 1.6;
      tones[k * 4 + 3] = 255;
      data[k * 4] = THREE.DataUtils.toHalfFloat(h);
      data[k * 4 + 1] = THREE.DataUtils.toHalfFloat(density);
      data[k * 4 + 2] = THREE.DataUtils.toHalfFloat(patch);
      data[k * 4 + 3] = THREE.DataUtils.toHalfFloat(1);
    }

    this.dataMap = sampled(new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType));
    this.colorMap = sampled(new THREE.DataTexture(tones, N, N));

    const geometry = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, CELLS, CELLS).rotateX(-Math.PI / 2);
    const position = geometry.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < N * N; k++) position.setY(k, this.heights[k]);
    geometry.setAttribute('color', new THREE.BufferAttribute(vertexColors, 3));
    geometry.computeVertexNormals();
    this.mesh = new THREE.Mesh(geometry, styledMaterial({ grain: 0.2, flat: false, ground: true }));
    this.mesh.receiveShadow = true;
  }

  heightAt(x: number, z: number) {
    return this.sample(this.heights, x, z);
  }

  grassAt(x: number, z: number) {
    return this.sample(this.grass, x, z);
  }

  private sample(field: Float32Array, x: number, z: number) {
    const gx = clamp((x / WORLD_SIZE + 0.5) * CELLS, 0, CELLS - 0.001);
    const gz = clamp((z / WORLD_SIZE + 0.5) * CELLS, 0, CELLS - 0.001);
    const i = Math.floor(gx), j = Math.floor(gz);
    const k = j * N + i;
    return lerp(lerp(field[k], field[k + 1], gx - i), lerp(field[k + N], field[k + N + 1], gx - i), gz - j);
  }
}

/** GLSL : lire les cartes du terrain à une position du monde. */
export const TERRAIN_GLSL = /* glsl */ `
  uniform sampler2D uData, uTones;
  vec2 terrainUv(vec2 p) {
    return (p / ${WORLD_SIZE.toFixed(1)} + 0.5) * ${(CELLS / N).toFixed(6)} + ${(0.5 / N).toFixed(6)};
  }
`;

export const terrainUniforms = (terrain: Terrain) => ({
  uData: { value: terrain.dataMap },
  uTones: { value: terrain.colorMap },
});

function sampled(texture: THREE.DataTexture) {
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function distanceToPath(x: number, z: number) {
  let best = Infinity;
  const path = CLEARING.path;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
