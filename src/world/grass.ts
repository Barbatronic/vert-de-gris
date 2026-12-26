import * as THREE from 'three';
import { createRng } from '@shared/rng';
import { styledMaterial } from '../render/atmosphere';
import { TERRAIN_GLSL, Terrain, terrainUniforms } from './terrain';

const PATCH = 76;

/**
 * Hautes herbes : un carré de touffes qui suit le joueur. Le placement, le vent et
 * l'écartement sous les pas sont calculés par la carte graphique.
 */
export function createGrass(terrain: Terrain, count: number): THREE.Mesh {
  const rng = createRng(11);
  const geometry = new THREE.InstancedBufferGeometry();
  const blades = 5;
  const position: number[] = [];
  const side: number[] = [];
  for (let b = 0; b < blades; b++) {
    const angle = (b / blades) * Math.PI * 2 + rng();
    const spread = 0.05 + rng() * 0.2, lean = 0.15 + rng() * 0.4, height = 0.6 + rng() * 0.4;
    const cx = Math.cos(angle), cz = Math.sin(angle);
    // Largeur perpendiculaire à la caméra : chaque brin reste visible.
    const root = [cx * spread, 0, cz * spread];
    const mid = [cx * (spread + lean * 0.3), height * 0.55, cz * (spread + lean * 0.3)];
    const tip = [cx * (spread + lean), height, cz * (spread + lean)];
    position.push(...root, ...root, ...mid, ...root, ...mid, ...mid, ...mid, ...mid, ...tip);
    side.push(-1, 1, -0.75, 1, 0.75, -0.75, -0.75, 0.75, 0);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(position.map(() => 1), 3));
  geometry.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  const offsets = new Float32Array(count * 2), dice = new Float32Array(count * 4);
  for (let i = 0; i < offsets.length; i++) offsets[i] = rng() * PATCH;
  for (let i = 0; i < dice.length; i++) dice[i] = rng();
  geometry.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 2));
  geometry.setAttribute('aDice', new THREE.InstancedBufferAttribute(dice, 4));
  geometry.instanceCount = count;

  // Moins de touffes = brins plus larges, pour garder un sol couvert.
  const width = 0.045 * Math.sqrt(52000 / count);
  const material = styledMaterial({
    foliage: true,
    grain: 0,
    uniforms: terrainUniforms(terrain),
    vertexPars: /* glsl */ `
      ${TERRAIN_GLSL}
      attribute vec2 aOffset; attribute vec4 aDice; attribute float aSide;
    `,
    vertexBody: /* glsl */ `
      vec2 middle = uFocus.xz + normalize(uFocus.xz - uCam.xz) * 9.0;
      vec2 spot = aOffset + floor((middle - aOffset) / ${PATCH.toFixed(1)} + 0.5) * ${PATCH.toFixed(1)};
      vec2 tuv = terrainUv(spot);
      vec4 land = texture2D(uData, tuv);
      vec4 toned = texture2D(uTones, tuv);
      vec3 tone = toned.rgb / 1.6;

      // Le tapis d'herbe n'est que le reflet de la vie du sol.
      float alive = soilLife(spot);
      float grow = smoothstep(aDice.x - 0.05, aDice.x + 0.25, land.g * smoothstep(0.16, 0.95, alive));
      grow *= 1.0 - smoothstep(${(PATCH * 0.42).toFixed(1)}, ${(PATCH * 0.5).toFixed(1)}, distance(spot, middle));
      float tall = mix(0.38, 1.18, smoothstep(0.35, 0.72, land.b)) * mix(0.7, 1.3, aDice.y) * grow * mix(0.42, 1.0, smoothstep(0.3, 0.9, alive));

      float ang = aDice.z * 6.2831;
      vec3 p = position;
      p.xz = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * p.xz;
      float up = position.y;
      p *= vec3(max(tall, 0.45), tall, max(tall, 0.45));

      // Vagues de vent qui traversent la clairière.
      float wave = texture2D(uNoise, spot * 0.022 - uTime * vec2(0.055, 0.03)).r;
      float gust = smoothstep(0.35, 0.75, wave) * uWind;
      float flutter = sin(uTime * 3.1 + aDice.w * 6.28 + spot.x) * 0.05;
      p.xz += vec2(0.85, 0.42) * (gust * 0.6 + flutter * uWind) * up * up * tall;
      p.y -= gust * up * up * 0.16 * tall;

      // L'herbe s'écarte sous les pas.
      for (int i = 0; i < 2; i++) {
        vec3 who = i == 0 ? uPlayer : uCompanion;
        vec2 away = spot - who.xz;
        float near = 1.0 - smoothstep(0.15, i == 0 ? 0.95 : 0.7, length(away));
        p.xz += normalize(away + 0.001) * near * up * 0.55;
        p.y *= 1.0 - near * 0.6;
      }

      vec2 across = normalize(vec2(uCam.z - spot.y, spot.x - uCam.x));
      float thick = ${width.toFixed(4)} * mix(0.8, 1.4, aDice.w) * step(0.02, grow);
      transformed = vec3(spot.x, land.r - 0.03, spot.y) + p;
      transformed.xz += across * aSide * thick;
      vL = vec3(aDice.xyz * 40.0);

      vec3 dry = mix(vec3(0.42, 0.36, 0.10), vec3(0.62, 0.47, 0.16), aDice.w);
      vec3 fresh = mix(vec3(0.12, 0.25, 0.05), vec3(0.22, 0.34, 0.07), aDice.y);
      vec3 tipTone = mix(fresh, dry, smoothstep(0.5, 0.86, land.b + (aDice.w - 0.5) * 0.35));
      tipTone = mix(tipTone, tone * mix(1.15, 1.75, aDice.y), toned.a * 0.6);
      tipTone = mix(vec3(0.46, 0.36, 0.15), tipTone, smoothstep(0.2, 0.7, alive));
      tipTone *= 1.0 + gust * 0.35;
      // Sol épuisé : l'herbe pâlit et se couche autour du champ.
      float sick = uBlight.z * (1.0 - smoothstep(3.0, 11.0, distance(spot, uBlight.xy) + (aDice.x - 0.5) * 3.0));
      tipTone = mix(tipTone, vec3(0.30, 0.27, 0.22), sick * 0.9);
      transformed.y -= up * tall * sick * 0.45;
      // Assis : l'herbe s'écarte entre l'œil et le paysage.
      if (uRest > 0.01) {
        float nearEye = 1.0 - smoothstep(1.6, 4.5, distance(spot, uCam.xz));
        float nearSelf = 1.0 - smoothstep(1.0, 3.4, distance(spot, uPlayer.xz));
        transformed.y -= up * tall * uRest * max(nearEye, nearSelf * 0.75) * 0.85;
      }
      vColor.rgb = mix(tone * 0.72, tipTone, smoothstep(0.0, 0.85, up));
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}
