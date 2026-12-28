import * as THREE from 'three';
import { damp } from '@shared/math';
import { between, createRng } from '@shared/rng';
import { Wind } from '../gameplay/wind';
import { ATMOSPHERE_GLSL, atmosphere } from './atmosphere';

export interface Sky {
  label: string;
  wind: number;
  rain: number;
  /** Brouillard : 0 dégagé, 1 on ne voit qu'à quelques pas. */
  fog: number;
  /** Couverture nuageuse : éteint le soleil et grise les couleurs. */
  cover: number;
  storm: number;
  /** Fréquence en mode automatique. */
  odds: number;
}

export const SKIES = {
  clair: { label: 'Clair', wind: 0.8, rain: 0, fog: 0, cover: 0, storm: 0, odds: 7 },
  vent: { label: 'Grand vent', wind: 3, rain: 0, fog: 0, cover: 0.25, storm: 0, odds: 2 },
  brouillard: { label: 'Brouillard', wind: 0.35, rain: 0, fog: 1, cover: 0.55, storm: 0, odds: 2 },
  pluie: { label: 'Pluie', wind: 1.2, rain: 0.6, fog: 0.25, cover: 0.8, storm: 0, odds: 2 },
  orage: { label: 'Orage', wind: 3, rain: 1, fog: 0.3, cover: 1, storm: 1, odds: 1 },
} satisfies Record<string, Sky>;

export type SkyName = keyof typeof SKIES;
export type SkyChoice = SkyName | 'auto';

/** Le jour où la pluie revient dans un biome : le vent se lève, il pleut longtemps, puis la brume monte de la terre. En secondes. */
export const RETURN_OF_RAIN: readonly [SkyName, number][] = [['vent', 9], ['pluie', 95], ['brouillard', 40]];

/** Météo : passe doucement d'un ciel à l'autre et anime pluie, feuilles et éclairs. */
export class Weather {
  readonly group = new THREE.Group();
  readonly now = { wind: 0.8, rain: 0, fog: 0, cover: 0, storm: 0 };
  readonly wind = new Wind();
  /** 0 à 1, bref éclat pendant un éclair. */
  flash = 0;
  onThunder: (distance: number) => void = () => {};

  /** 1 au-dessus d'une terre où il ne pleut pas encore : les nuages passent, et gardent leur eau. */
  drought = 0;

  /** Le ciel sans la sécheresse du lieu. */
  private readonly air = { wind: 0.8, rain: 0, fog: 0, cover: 0, storm: 0 };
  private dry = 0;
  /** Temps imposés par l'histoire, l'un après l'autre ; ils passent avant le réglage du joueur. */
  private script: [SkyName, number][] = [];
  private sky: SkyName = 'clair';
  private left = 70;
  private wet = 0;
  private nextBolt = 5;

  constructor(public choice: SkyChoice, drops: number) {
    this.group.add(createRain(drops), createLeaves(70), createDust(Math.round(drops * 0.35)), createSnow(Math.round(drops * 0.8)));
    if (choice !== 'auto') {
      this.sky = choice;
      const { wind, rain, fog, cover, storm } = SKIES[choice];
      Object.assign(this.now, { wind, rain, fog, cover, storm });
      Object.assign(this.air, this.now);
      this.wet = rain ? 1 : 0;
    }
  }

  get current(): SkyName {
    return this.sky;
  }

  /** Joue une suite de temps, puis rend la main au beau temps. */
  play(script: readonly [SkyName, number][]) {
    this.script = script.map(([sky, seconds]) => [sky, seconds]);
  }

  /** `pace` : quand le temps file, au repos ou à l'ouvrage, le ciel file avec lui. */
  update(dt: number, pace = 1) {
    const clock = dt * pace, haste = Math.min(pace, 14);
    const act = this.script[0], played = !!act;
    if (act) {
      this.sky = act[0];
      if ((act[1] -= clock) <= 0) this.script.shift();
      if (!this.script.length) [this.sky, this.left] = ['clair', 80];
    } else if (this.choice === 'auto') {
      this.left -= clock;
      if (this.left <= 0) {
        this.sky = pick(this.sky);
        this.left = 60 + Math.random() * 90;
      }
    } else {
      this.sky = this.choice;
    }
    const target = SKIES[this.sky];
    // Choisi à la main : la transition est plus rapide, pour comparer.
    const blend = played || this.choice === 'auto' ? 0.22 : 0.9;
    for (const key of ['wind', 'rain', 'fog', 'cover', 'storm'] as const) this.air[key] = damp(this.air[key], target[key], blend * haste, dt);
    this.dry = damp(this.dry, this.drought, 0.8, dt);
    const { air, now, dry } = this;
    Object.assign(now, { wind: air.wind, rain: air.rain * (1 - dry), storm: air.storm * (1 - dry), fog: air.fog * (1 - dry * 0.7), cover: air.cover * (1 - dry * 0.45) });
    this.wet = damp(this.wet, this.now.rain > 0.08 ? 1 : 0, (this.now.rain > 0.08 ? 0.25 : 0.04) * haste, dt);

    this.flash = Math.max(0, this.flash - dt * 4.5);
    if (this.now.storm > 0.5 && (this.nextBolt -= dt) <= 0) {
      this.nextBolt = 5 + Math.random() * 11;
      this.flash = 1;
      this.onThunder(Math.random());
    }

    atmosphere.uWind.value = this.now.wind;
    this.wind.update(dt);
    const { x, z } = this.wind.way, { uDrift, uWay } = atmosphere, far = this.now.wind * dt;
    uWay.value.set(x, z);
    uDrift.value.set(uDrift.value.x + x * dt, uDrift.value.y + z * dt, uDrift.value.z + x * far, uDrift.value.w + z * far);
    atmosphere.uRain.value = this.now.rain;
    atmosphere.uWet.value = this.wet;
    atmosphere.uCover.value = this.now.cover;
  }
}

function pick(current: SkyName): SkyName {
  // Le beau temps revient toujours entre deux épisodes.
  if (current !== 'clair') return 'clair';
  const names = (Object.keys(SKIES) as SkyName[]).filter((n) => n !== 'clair');
  let dice = Math.random() * names.reduce((sum, n) => sum + SKIES[n].odds, 0);
  return names.find((n) => (dice -= SKIES[n].odds) <= 0) ?? 'pluie';
}

const QUAD = [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0];

function quads(count: number, seed: number) {
  const rng = createRng(seed);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(QUAD, 3));
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => between(rng, 0, 1)), 4));
  geometry.instanceCount = count;
  return geometry;
}

function createRain(count: number) {
  const mesh = new THREE.Mesh(quads(count, 61), new THREE.ShaderMaterial({
    uniforms: atmosphere,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; varying float vFade;
      uniform float uTime, uRain, uWind; uniform vec2 uWay; uniform vec3 uFocus, uCam; uniform vec3 uSail[3]; uniform float uSailUp;
      void main() {
        vec3 fall = normalize(vec3(uWay.x * uWind * 0.143, -1.0, uWay.y * uWind * 0.143));
        float drop = fract(aSeed.y + uTime * (1.15 + aSeed.w * 0.35));
        vec3 p = vec3(aSeed.x * 34.0, 0.0, aSeed.z * 34.0);
        p.xz += floor((uFocus.xz - p.xz) / 34.0 + 0.5) * 34.0;
        p += fall * (drop - 1.0) * 15.0;
        p.y += uFocus.y - 1.0;
        vec3 side = normalize(cross(fall, uCam - p));
        p += side * position.x * 0.011 - fall * position.y * (0.5 + aSeed.w * 0.4);
        vFade = step(aSeed.w, uRain) * (1.0 - smoothstep(12.0, 17.0, distance(p.xz, uFocus.xz)));
        vFade *= smoothstep(0.8, 2.6, distance(p, uCam));
        // La voile arrête la pluie, qui tombe encore au-dessus d'elle.
        if (uSailUp > 0.5) {
          vec3 a = uSail[0], b = uSail[1], c = uSail[2];
          float d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
          float u = ((b.z - c.z) * (p.x - c.x) + (c.x - b.x) * (p.z - c.z)) / d;
          float v = ((c.z - a.z) * (p.x - c.x) + (a.x - c.x) * (p.z - c.z)) / d;
          float w = 1.0 - u - v;
          if (min(u, min(v, w)) > 0.03 && p.y < u * a.y + v * b.y + w * c.y) vFade = 0.0;
        }
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      varying float vFade;
      void main() {
        if (vFade < 0.01) discard;
        gl_FragColor = vec4(uFogColor * 1.5 + vec3(0.05, 0.06, 0.07), vFade * 0.42);
      }
    `,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** Vent sec : des traits de sable filent au ras de la terre morte, jamais sur le vert. */
function createDust(count: number) {
  const mesh = new THREE.Mesh(quads(count, 63), new THREE.ShaderMaterial({
    uniforms: atmosphere,
    vertexShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      attribute vec4 aSeed; varying float vFade; varying float vAlong; varying vec3 vW;
      uniform float uDust;
      void main() {
        vec3 dir = vec3(uWay.x, 0.0, uWay.y);
        float speed = 9.0 + aSeed.w * 7.0, t = uTime * speed;
        vec3 p = vec3(aSeed.x * 30.0 + uDrift.x * speed, 0.0, aSeed.z * 30.0 + uDrift.y * speed);
        p.xz += floor((uFocus.xz - p.xz) / 30.0 + 0.5) * 30.0;
        p.y = uPlayer.y + 0.1 + pow(aSeed.y, 1.8) * 2.4 + sin(t * 0.35 + aSeed.x * 40.0) * 0.16;
        vFade = uDust * (1.0 - smoothstep(9.0, 14.5, distance(p.xz, uFocus.xz))) * (1.0 - smoothstep(0.06, 0.2, soilLife(p.xz))) * (1.0 - snowAt(p.xz));
        vFade *= 0.35 + 0.65 * smoothstep(0.35, 0.6, texture2D(uNoise, p.xz * 0.012 - uDrift.xy * 0.054).r);
        vec3 side = normalize(cross(dir, uCam - p));
        p += side * position.x * (0.012 + aSeed.w * 0.016) - dir * position.y * (0.7 + aSeed.y * 1.5);
        vAlong = position.y; vW = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      varying float vFade; varying float vAlong; varying vec3 vW;
      void main() {
        float a = vFade * sin(vAlong * 3.1416) * 0.62;
        if (a < 0.01) discard;
        gl_FragColor = vec4(applyAir(vec3(0.62, 0.45, 0.27) * (uSunColor * 0.3 + uFogColor * 1.1), vW), a);
      }
    `,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** La neige que le vent du Nord emporte : elle file vers le sud, presque à plat. */
function createSnow(count: number) {
  const mesh = new THREE.Mesh(quads(count, 64), new THREE.ShaderMaterial({
    uniforms: atmosphere,
    vertexShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      attribute vec4 aSeed; varying float vFade; varying vec2 vQ;
      uniform float uSnow;
      void main() {
        float speed = 6.0 + aSeed.w * 7.0;
        vec3 p = vec3(aSeed.x * 32.0 + sin(uTime * (0.7 + aSeed.w) + aSeed.y * 40.0) * 0.8, 0.0, aSeed.z * 32.0 + uTime * speed);
        p.xz += floor((uFocus.xz - p.xz) / 32.0 + 0.5) * 32.0;
        p.y = uPlayer.y + 7.0 * fract(aSeed.y - uTime * (0.10 + aSeed.w * 0.08)) - 0.2;
        // Dehors, elle ne sort que par le passage.
        float jet = smoothstep(-34.0, -48.0, p.z) * (1.0 - smoothstep(3.0, 6.0, abs(p.x - 1.5) - max(0.0, p.z + 50.0) * 0.4));
        vFade = step(aSeed.w * 0.9, uSnow) * smoothstep(0.02, 0.3, uSnow) * max(snowAt(p.xz), jet) * (1.0 - smoothstep(11.0, 16.0, distance(p.xz, uFocus.xz))) * smoothstep(1.0, 3.0, distance(p, uCam));
        vec3 dir = normalize(vec3(sin(uTime * 0.6 + aSeed.x * 9.0) * 0.12, -0.14, 1.0)), side = normalize(cross(dir, uCam - p));
        vQ = position.xy;
        p += side * position.x * (0.022 + aSeed.y * 0.03) - dir * position.y * (0.10 + speed * 0.05 * uSnow);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      varying float vFade; varying vec2 vQ;
      void main() {
        if (vFade < 0.01) discard;
        gl_FragColor = vec4(vec3(0.9, 0.95, 1.0) * (uFogColor * 1.5 + uSunColor * 0.3), vFade * 0.8);
      }
    `,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** Feuilles emportées, visibles seulement par grand vent. */
function createLeaves(count: number) {
  const mesh = new THREE.Mesh(quads(count, 62), new THREE.ShaderMaterial({
    uniforms: atmosphere,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; varying vec3 vTone; varying vec3 vW;
      uniform float uTime, uWind; uniform vec4 uDrift; uniform vec3 uFocus;
      void main() {
        float speed = 0.8 + aSeed.w * 0.6, t = uTime * speed;
        vec3 p = vec3(aSeed.x * 36.0 + uDrift.x * speed * 8.15, 0.4 + aSeed.y * 5.5 + sin(t * 1.9 + aSeed.x * 30.0) * 0.8, aSeed.z * 36.0 + uDrift.y * speed * 8.15);
        p.xz += floor((uFocus.xz - p.xz) / 36.0 + 0.5) * 36.0;
        p.y += uFocus.y - 0.6;
        float a = t * 6.0 + aSeed.x * 40.0, b = t * 4.3 + aSeed.z * 40.0;
        vec3 u = vec3(cos(a), sin(a) * 0.6, sin(b)), v = vec3(-sin(b), cos(a), cos(b) * 0.7);
        float size = 0.12 * smoothstep(1.35, 2.0, uWind) * (1.0 - smoothstep(13.0, 18.0, distance(p.xz, uFocus.xz)));
        p += (u * position.x * 0.6 + v * (position.y - 0.5) * 1.6) * size;
        vTone = mix(vec3(0.30, 0.28, 0.06), vec3(0.45, 0.22, 0.05), aSeed.w);
        vW = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      varying vec3 vTone; varying vec3 vW;
      void main() { gl_FragColor = vec4(applyAir(vTone * (uSunColor * 0.9 + uFogColor * 1.1), vW), 1.0); }
    `,
    side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  return mesh;
}
