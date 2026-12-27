import * as THREE from 'three';
import { createRng } from '@shared/rng';
import { PIXEL } from '../render/pixel-art';
import { styledMaterial } from '../render/atmosphere';
import { ORDER } from '../render/draw-order';
import { TERRAIN_GLSL, Terrain, terrainUniforms } from './terrain';

const PATCH = 76;
/** Le tapis est découpé en carrés : on ne calcule que ceux que la caméra voit, et les plus lointains en plus simple. */
const SIDE = 8, TILE = PATCH / SIDE;

/**
 * Hautes herbes : un carré de touffes qui suit le joueur. Le placement, le vent et
 * l'écartement sous les pas sont calculés par la carte graphique.
 */
export class Grass {
  readonly group = new THREE.Group();
  /** Part des touffes gardée, quand la machine peine. */
  share = 1;
  private tiles: { mesh: THREE.Mesh; near: THREE.InstancedBufferGeometry; far: THREE.InstancedBufferGeometry; count: number; i: number; j: number }[] = [];
  private look = new THREE.Vector3();

  /** `living` : l'herbe peut-elle pousser dans ce carré du monde ? Sur la terre morte, inutile de calculer des brins qu'on ne verra pas. */
  constructor(private terrain: Terrain, count: number, private living: (x: number, z: number, side: number) => boolean) {
    const material = grassMaterial(terrain, count), each = Math.round(count / (SIDE * SIDE)), rng = createRng(11), near = tuft(5, 3), far = tuft(3, 1);
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
      const offsets = new Float32Array(each * 2), dice = new Float32Array(each * 4);
      for (let n = 0; n < offsets.length; n++) offsets[n] = rng() * TILE;
      for (let n = 0; n < dice.length; n++) dice[n] = rng();
      const at = new THREE.InstancedBufferAttribute(offsets, 2), die = new THREE.InstancedBufferAttribute(dice, 4);
      const plant = (base: THREE.BufferGeometry) => {
        const g = new THREE.InstancedBufferGeometry();
        for (const [name, attribute] of Object.entries(base.attributes)) g.setAttribute(name, attribute);
        g.setAttribute('aOffset', at);
        g.setAttribute('aDice', die);
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(TILE / 2, 1, TILE / 2), Infinity);
        return g;
      };
      const tile = { near: plant(near), far: plant(far), count: each, i, j, mesh: null as unknown as THREE.Mesh };
      tile.mesh = new THREE.Mesh(tile.near, material);
      tile.mesh.receiveShadow = true;
      tile.mesh.renderOrder = ORDER.grass;
      this.group.add(tile.mesh);
      this.tiles.push(tile);
    }
  }

  /** Le tapis suit le regard ; au loin, trois brins larges valent cinq brins fins. */
  follow(camera: THREE.Vector3, focus: THREE.Vector3) {
    const { look } = this;
    look.copy(focus).sub(camera).setY(0).normalize();
    const mx = focus.x + look.x * 9, mz = focus.z + look.z * 9;
    for (const { mesh, near, far, count, i, j } of this.tiles) {
      const wrap = (at: number, middle: number) => at + Math.floor((middle - at - TILE / 2) / PATCH + 0.5) * PATCH, x = wrap(i * TILE, mx), z = wrap(j * TILE, mz);
      const cx = x + TILE / 2, cz = z + TILE / 2, d = Math.hypot(cx - camera.x, cz - camera.z);
      mesh.visible = Math.hypot(cx - mx, cz - mz) < PATCH / 2 + TILE * 0.4;
      mesh.visible &&= this.living(x, z, TILE);
      if (!mesh.visible) continue;
      if (near.boundingSphere!.radius === Infinity || mesh.position.x !== x || mesh.position.z !== z) {
        mesh.position.set(x, 0, z);
        mesh.updateMatrixWorld();
        this.enclose(x, z, near, far);
      }
      const g = d > 20 ? far : near;
      mesh.geometry = g;
      g.instanceCount = Math.round(count * this.share * (d > 34 ? 0.55 : d > 20 ? 0.8 : 1));
    }
  }

  /** Boule qui contient le carré à sa vraie hauteur : hors de l'image, il n'est pas dessiné. */
  private enclose(x: number, z: number, ...shapes: THREE.BufferGeometry[]) {
    let low = Infinity, high = -Infinity;
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) {
      const h = this.terrain.heightAt(x + (i / 4) * TILE, z + (j / 4) * TILE);
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
    // Un mètre et demi de brin, penché par le vent, et un peu de marge entre deux mesures.
    low -= 0.5;
    high += 2;
    for (const shape of shapes) {
      shape.boundingSphere!.center.y = (low + high) / 2;
      shape.boundingSphere!.radius = Math.hypot(TILE * 0.71 + 1, (high - low) / 2);
    }
  }
}

/** Une touffe : `bend` à 3, chaque brin se plie ; à 1, un simple triangle. */
function tuft(blades: number, bend: number): THREE.BufferGeometry {
  const rng = createRng(11);
  const geometry = new THREE.BufferGeometry();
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
    if (bend === 1) {
      position.push(...root, ...root, ...tip);
      side.push(-1.15, 1.15, 0);
      continue;
    }
    position.push(...root, ...root, ...mid, ...root, ...mid, ...mid, ...mid, ...mid, ...tip);
    side.push(-1, 1, -0.75, 1, 0.75, -0.75, -0.75, 0.75, 0);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(position.map(() => 1), 3));
  geometry.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  return geometry;
}

function grassMaterial(terrain: Terrain, count: number) {
  // Moins de touffes = brins plus larges, pour garder un sol couvert.
  const width = 0.045 * Math.sqrt(52000 / count);
  return styledMaterial({
    foliage: true,
    grain: PIXEL ? 0.17 : 0,
    uniforms: terrainUniforms(terrain),
    vertexPars: /* glsl */ `
      ${TERRAIN_GLSL}
      attribute vec2 aOffset; attribute vec4 aDice; attribute float aSide;
    `,
    vertexBody: /* glsl */ `
      vec2 middle = uFocus.xz + normalize(uFocus.xz - uCam.xz) * 9.0;
      vec2 spot = aOffset + modelMatrix[3].xz;
      // Rien ne pousse ici : on s'arrête avant tous les autres calculs.
      float alive = soilLife(spot);
      if (alive < 0.12) { transformed = vec3(0.0, -99.0, 0.0); } else {
      vec2 tuv = terrainUv(spot);
      vec4 land = texture2D(uData, tuv);
      vec4 toned = texture2D(uTones, tuv);
      vec3 tone = toned.rgb / 1.6;

      // Le tapis d'herbe n'est que le reflet de la vie du sol.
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
      float thick = ${width.toFixed(4)} * mix(0.8, 1.4, aDice.w) * step(0.02, grow) * mix(1.0, 1.75, smoothstep(17.0, 40.0, distance(spot, uCam.xz)));
      transformed = vec3(spot.x, land.r - 0.03, spot.y) + p;
      transformed.xz += across * aSide * thick;
      vL = ${PIXEL ? 'vec3(aDice.x * 40.0 + aSide * 0.13, aDice.y * 40.0, up * 1.5)' : 'vec3(aDice.xyz * 40.0)'};

      vec3 dry = mix(vec3(0.42, 0.36, 0.10), vec3(0.62, 0.47, 0.16), aDice.w);
      vec3 fresh = mix(vec3(0.12, 0.25, 0.05), vec3(0.22, 0.34, 0.07), aDice.y);
      vec3 tipTone = mix(fresh, dry, smoothstep(0.5, 0.86, land.b + (aDice.w - 0.5) * 0.35));
      ${PIXEL ? 'dry = mix(dry, vec3(0.40, 0.42, 0.13), 0.55); fresh = mix(fresh, vec3(0.13, 0.30, 0.07), 0.6); tipTone = mix(fresh, dry, smoothstep(0.6, 0.95, land.b + (aDice.w - 0.5) * 0.35));' : ''}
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
      vColor.rgb = mix(tone * ${PIXEL ? '0.42' : '0.72'}, tipTone${PIXEL ? ' * mix(0.8, 1.22, floor(aDice.x * 4.0) / 3.0)' : ''}, smoothstep(0.0, 0.85, up));
      transformed.xz -= modelMatrix[3].xz;
      }

    `,
  });
}
