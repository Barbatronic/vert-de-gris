import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '@shared/math';
import { createNoise, fbm } from '@shared/rng';
import { styledMaterial } from '../render/atmosphere';
import { ORDER } from '../render/draw-order';
import { damHeight, inDam } from './dam-place';
import { northHeight } from './north';
import { CLEARING, GIANTS, biomeAt, pondAt, toRoad } from './clearing';

export const WORLD_SIZE = 300;
export const WALK_RADIUS = 100;
const CELLS = 300;
/** Le sol est découpé en carrés : seuls ceux qu'on voit sont dessinés. */
const TILES = 10;
const N = CELLS + 1;

/**
 * Relief : collines générées par la graine, et au centre la clairière dessinée à la main.
 * C'est le principe prévu pour tout le jeu : terrain généré, lieux importants fixes.
 */
export class Terrain {
  readonly mesh = new THREE.Group();
  /** Pour l'herbe : R = hauteur, G = densité, B = humidité. */
  readonly dataMap: THREE.DataTexture;
  readonly colorMap: THREE.DataTexture;
  private heights = new Float32Array(N * N);
  private grass = new Float32Array(N * N);
  private mown: number[] = [];

  constructor(seed: number) {
    const noise = createNoise(seed);
    const color = new THREE.Color(), tmp = new THREE.Color();
    const data = new Uint16Array(N * N * 4);
    const tones = new Uint8Array(N * N * 4);
    const vertexColors = new Float32Array(N * N * 3);
    const meadows = GIANTS.map((g) => new THREE.Color(g.meadow));

    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const x = (i / CELLS - 0.5) * WORLD_SIZE, z = (j / CELLS - 0.5) * WORLD_SIZE;
      const r = Math.hypot(x, z);
      const rough = fbm(noise, x * 0.045 + 90, z * 0.045 + 40);
      const wild = smoothstep(16, 34, r);
      const rim = smoothstep(90, 136, r + (rough - 0.5) * 26);

      let h = (rough - 0.5) * lerp(1.3, 5.5, wild) + rim * 13;
      // Le relief a le caractère de son biome : plaine au sud, longues vagues à l'ouest, bosses dans la forêt.
      const { id: land, share } = biomeAt(x, z), road = toRoad(x, z);
      if (land === 'sud') h = lerp(h, h * 0.35 + 0.3, share);
      else if (land === 'ouest') h += share * (Math.sin(x * 0.1 + z * 0.045) + Math.sin(x * 0.05 - z * 0.08 + 2)) * 1.05;
      else if (land === 'est') h += share * smoothstep(0.8, 4, road) * ((noise(x * 0.3 + 7, z * 0.3) - 0.5) * 2.4 + 0.25);
      const away = GIANTS.map((g) => Math.hypot(x - g.x, z - g.z)), sleeper = Math.min(...away);
      h = northHeight(x, z, h, rough);
      h = lerp(h, 0.75, (1 - smoothstep(4, 14, sleeper)) * 0.9);
      const garden = Math.hypot(x - CLEARING.garden.x, (z - CLEARING.garden.z) * 1.25);
      h = lerp(h, 0.1, 1 - smoothstep(3, 7, garden));
      const basin = pondAt(x, z), home = basin.id === 'maison';
      const shore = Math.hypot((x - basin.x) * 0.82, z - basin.z) + (noise(x * 0.3, z * 0.3) - 0.5) * (home ? 3.2 : 1.8);
      const pond = 1 - smoothstep(basin.r * 0.35, basin.r + (home ? 4.5 : 3.4), shore);
      h = lerp(h, -2.3, pond);
      // Ailleurs, pas de creux sous le niveau de l'eau : on y resterait coincé.
      if (pond <= 0) h = Math.max(h, CLEARING.waterY + 0.2);
      h = damHeight(x, z, h);
      this.heights[k] = h;

      const trail = road + (noise(x * 0.6 + 5, z * 0.6) - 0.5) * 1.3;
      const path = 1 - smoothstep(0.5, 1.7, trail);
      const wet = smoothstep(CLEARING.waterY + 0.75, CLEARING.waterY + 0.05, h);
      // Hauteur de l'herbe : hauts blés au sud, lande rase à l'ouest, sous-bois clairsemé à l'est.
      const wildPatch = fbm(noise, x * 0.11 + 300, z * 0.11, 3), lawn = { maison: wildPatch, sud: 0.62 + wildPatch * 0.4, ouest: 0.2 + wildPatch * 0.35, est: 0.16 + wildPatch * 0.45, nord: 0 }[land]!;
      const patch = lerp(wildPatch, lawn, share);
      const crate = Math.min(...CLEARING.crates.map(([cx, cz]) => Math.hypot(x - cx, z - cz)));
      const bare = Math.max(path, wet, inDam(x, z) ? 1 : 0, 1 - smoothstep(2.6, 5.2, sleeper), 1 - smoothstep(1.3, 2.6, crate), 1 - smoothstep(1.7, 2.9, Math.hypot(x - CLEARING.tent.x, z - CLEARING.tent.z)));
      const thick = lerp(1, { maison: 1, sud: 1.15, ouest: 1.5, est: 0.85, nord: 0 }[land]!, share);
      const density = clamp((0.45 + smoothstep(0.3, 0.62, patch) * 0.75) * thick * (1 - bare));
      this.grass[k] = density;

      // Couleurs du sol, reprises à la base de chaque brin d'herbe.
      color.set('#59662a').lerp(tmp.set('#747a34'), smoothstep(0.35, 0.7, patch));
      color.lerp(tmp.set('#3f5a2b'), smoothstep(0.52, 0.3, rough) * 0.7);
      // Chaque biome a son herbe : dorée au sud, pâle à l'ouest, sombre à l'est.
      const biome = away.indexOf(sleeper), tint = biome ? smoothstep(46, 28, sleeper + (rough - 0.5) * 14) : 0;
      if (tint) {
        color.lerp(meadows[biome], tint * 0.85);
        // Taches de bruyère à l'ouest, d'aiguilles brunes dans la forêt.
        if (land === 'ouest') color.lerp(tmp.set('#7d6876'), tint * smoothstep(0.5, 0.64, fbm(noise, x * 0.07 + 60, z * 0.07 + 10, 3)) * 0.7);
        if (land === 'est') color.lerp(tmp.set('#5a4329'), tint * smoothstep(0.46, 0.6, fbm(noise, x * 0.13 + 20, z * 0.13 + 70, 3)) * 0.8);
      }
      color.lerp(tmp.set('#75624a'), path * 0.92);
      color.lerp(tmp.set('#4c4330'), wet * 0.85);
      color.toArray(vertexColors, k * 3);
      tones[k * 4] = color.r * 255 * 1.6;
      tones[k * 4 + 1] = color.g * 255 * 1.6;
      tones[k * 4 + 2] = color.b * 255 * 1.6;
      tones[k * 4 + 3] = 255 * tint;
      data[k * 4] = THREE.DataUtils.toHalfFloat(h);
      data[k * 4 + 1] = THREE.DataUtils.toHalfFloat(density);
      data[k * 4 + 2] = THREE.DataUtils.toHalfFloat(patch);
      data[k * 4 + 3] = THREE.DataUtils.toHalfFloat(path);
    }

    this.dataMap = sampled(new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType));
    this.colorMap = sampled(new THREE.DataTexture(tones, N, N));

    const geometry = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, CELLS, CELLS).rotateX(-Math.PI / 2);
    const position = geometry.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < N * N; k++) position.setY(k, this.heights[k]);
    geometry.setAttribute('color', new THREE.BufferAttribute(vertexColors, 3));
    geometry.computeVertexNormals();
    const material = styledMaterial({ grain: 0.2, flat: false, ground: true, uniforms: { uData: { value: this.dataMap } } });
    const index = geometry.index!, side = CELLS / TILES;
    for (let tj = 0; tj < TILES; tj++) for (let ti = 0; ti < TILES; ti++) {
      const tile = new THREE.BufferGeometry(), faces: number[] = [], box = new THREE.Box3(), p = new THREE.Vector3();
      tile.attributes = geometry.attributes;
      for (let j = tj * side; j < (tj + 1) * side; j++) for (let i = ti * side; i < (ti + 1) * side; i++) {
        const at = (j * CELLS + i) * 6;
        for (let n = 0; n < 6; n++) {
          const v = index.getX(at + n);
          faces.push(v);
          box.expandByPoint(p.fromBufferAttribute(position, v));
        }
      }
      tile.setIndex(faces);
      tile.boundingBox = box;
      tile.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(tile, material);
      mesh.receiveShadow = true;
      mesh.renderOrder = ORDER.ground;
      this.mesh.add(mesh);
    }
  }

  /** Coupe l'herbe autour des buttes, et la laisse repousser où il n'y en a plus. */
  mow(beds: readonly { x: number; z: number }[]) {
    const data = this.dataMap.image.data as unknown as Uint16Array, near = new Map<number, number>();
    for (const { x, z } of beds) {
      const gx = (x / WORLD_SIZE + 0.5) * CELLS, gz = (z / WORLD_SIZE + 0.5) * CELLS;
      for (let j = Math.floor(gz) - 1; j <= gz + 2; j++) for (let i = Math.floor(gx) - 1; i <= gx + 2; i++) {
        const k = j * N + i, keep = smoothstep(1.15, 1.75, Math.hypot(i - gx, j - gz));
        if (this.grass[k] !== undefined) near.set(k, Math.min(near.get(k) ?? 1, keep));
      }
    }
    for (const k of new Set([...this.mown, ...near.keys()])) data[k * 4 + 1] = THREE.DataUtils.toHalfFloat(this.grass[k] * (near.get(k) ?? 1));
    this.mown = [...near.keys()];
    this.dataMap.needsUpdate = true;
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
