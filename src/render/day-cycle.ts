import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '@shared/math';
import { atmosphere } from './atmosphere';
import { PIXEL } from './pixel-art';

/** Une ligne par moment de la journée ; tout le reste est interpolé. */
interface Mood {
  hour: number;
  sun: string; sunPower: number;
  sky: string; ground: string; ambient: number;
  fog: string; fogFar: number;
  mist: number; shaft: number; exposure: number; bloom: number;
}

const MOODS: Mood[] = [
  { hour: 0, sun: '#86a8ff', sunPower: 1.5, sky: '#3a5590', ground: '#1a2338', ambient: 1.35, fog: '#16233f', fogFar: 52, mist: 0.35, shaft: 0.1, exposure: 1.15, bloom: 1.25 },
  { hour: 4.8, sun: '#86a8ff', sunPower: 1.3, sky: '#40588e', ground: '#20283c', ambient: 1.35, fog: '#22304e', fogFar: 48, mist: 0.6, shaft: 0.1, exposure: 1.15, bloom: 1.2 },
  { hour: 6.3, sun: '#ff9d6b', sunPower: 2.2, sky: '#8c98c4', ground: '#5a4a4e', ambient: 1.5, fog: '#b08c92', fogFar: 44, mist: 0.85, shaft: 0.7, exposure: 1.0, bloom: 1.1 },
  { hour: 8, sun: '#ffcf96', sunPower: 4.2, sky: '#a4bada', ground: '#6a6a4c', ambient: 1.6, fog: '#c4c2ae', fogFar: 52, mist: 0.38, shaft: 1, exposure: 0.92, bloom: 1 },
  { hour: 13, sun: '#fff0d2', sunPower: 5.4, sky: '#a6cbec', ground: '#6f7a4c', ambient: 1.7, fog: '#a9c4c4', fogFar: 88, mist: 0.05, shaft: 0.3, exposure: 0.82, bloom: 0.8 },
  { hour: 16.5, sun: '#ffdca6', sunPower: 5.8, sky: '#97b4dc', ground: '#667040', ambient: 1.5, fog: '#c4c3a4', fogFar: 80, mist: 0.1, shaft: 0.8, exposure: 0.86, bloom: 1 },
  { hour: 18.4, sun: '#ffba6a', sunPower: 6.4, sky: '#7f97cc', ground: '#5c5a3a', ambient: 1.45, fog: '#c9a77c', fogFar: 74, mist: 0.12, shaft: 1, exposure: 0.92, bloom: 1.15 },
  { hour: 20, sun: '#ff7038', sunPower: 4.4, sky: '#7480c0', ground: '#4c4a56', ambient: 1.5, fog: '#94707c', fogFar: 70, mist: 0.2, shaft: 0.8, exposure: 1.0, bloom: 1.2 },
  { hour: 21.2, sun: '#c0647a', sunPower: 1.0, sky: '#4c5890', ground: '#2e2c44', ambient: 1.3, fog: '#48446a', fogFar: 48, mist: 0.5, shaft: 0.2, exposure: 1.1, bloom: 1.2 },
  { hour: 22.4, sun: '#86a8ff', sunPower: 1.3, sky: '#3a5590', ground: '#1a2338', ambient: 1.35, fog: '#1b2846', fogFar: 50, mist: 0.35, shaft: 0.1, exposure: 1.15, bloom: 1.25 },
];

// Rendu complet : des fins de journée moins ambrées, une brume plus bleue et plus profonde.
if (PIXEL) for (const m of MOODS) {
  const soften = (hex: string, to: string, k: number) => `#${new THREE.Color(hex).lerp(new THREE.Color(to), k).getHexString()}`;
  if (m.hour > 7 && m.hour < 19) { m.sun = soften(m.sun, '#fff3e0', 0.3); m.fog = soften(m.fog, '#a9c0cc', m.hour > 15 ? 0.28 : 0.5); m.fogFar *= 1.12; m.sky = soften(m.sky, '#8fc0f0', 0.3); }
}

/** Demi-côté du cadre d'ombre, en mètres. */
export const SHADOW_HALF = 30;

const SUNRISE = 5.6, SUNSET = 21.4;

export interface Frame { exposure: number; bloom: number; night: number }

/** Part de nuit à cette heure, de 0 à 1. */
export const nightAt = (hour: number) => clamp(hour < 12 ? 1 - smoothstep(4.8, 6.4, hour) : smoothstep(20, 21.8, hour));

export class DayCycle {
  readonly light = new THREE.DirectionalLight();
  readonly ambient = new THREE.HemisphereLight();
  private a = new THREE.Color();
  private b = new THREE.Color();

  constructor(scene: THREE.Scene, shadowSize: number) {
    this.light.castShadow = shadowSize > 0;
    this.setShadowSize(shadowSize);
    const cam = this.light.shadow.camera;
    cam.left = cam.bottom = -SHADOW_HALF;
    cam.right = cam.top = SHADOW_HALF;
    cam.near = 1;
    cam.far = 130;
    this.light.shadow.bias = -0.0006;
    this.light.shadow.normalBias = 0.06;
    this.light.shadow.radius = 2.5;
    scene.add(this.light, this.light.target, this.ambient);
    scene.background = new THREE.Color();
    this.background = scene.background as THREE.Color;
  }

  private background: THREE.Color;

  setShadowSize(size: number) {
    this.light.shadow.mapSize.set(size, size);
    this.light.shadow.map?.dispose();
    this.light.shadow.map = null;
  }

  update(hour: number, focus: THREE.Vector3, sky: { cover: number; fog: number; flash: number }): Frame {
    hour = ((hour % 24) + 24) % 24;
    let i = MOODS.findIndex((m) => m.hour > hour);
    if (i < 0) i = MOODS.length;
    const from = MOODS[i - 1], to = MOODS[i % MOODS.length];
    const t = (hour - from.hour) / ((to.hour <= from.hour ? 24 : to.hour) - from.hour);
    const num = (k: 'sunPower' | 'ambient' | 'fogFar' | 'mist' | 'shaft' | 'exposure' | 'bloom') => lerp(from[k], to[k], t);
    const mix = (k: 'sun' | 'sky' | 'ground' | 'fog') => this.a.set(from[k]).lerp(this.b.set(to[k]), t);

    // Le soleil reste au fond du décor : les ombres viennent vers nous et l'herbe est à contre-jour.
    const day = hour > SUNRISE && hour < SUNSET;
    const course = day
      ? (hour - SUNRISE) / (SUNSET - SUNRISE)
      : ((hour + 24 - SUNSET) % 24) / (24 - SUNSET + SUNRISE);
    const angle = course * Math.PI;
    const dir = atmosphere.uSunDir.value;
    dir.set(Math.cos(angle), Math.sin(angle) * (day ? 0.95 : 0.7) + (day ? 0.02 : 0.18), -0.5).normalize();
    const horizon = day ? smoothstep(0, 0.045, Math.min(course, 1 - course)) : smoothstep(0, 0.09, Math.min(course, 1 - course));

    this.light.color.copy(mix('sun'));
    this.light.intensity = num('sunPower') * horizon * (1 - sky.cover * 0.82);
    atmosphere.uSunColor.value.copy(this.light.color).multiplyScalar(this.light.intensity / 3);

    // Cadre d'ombre calé sur ses propres pixels, sinon les ombres tremblent en marchant.
    const step = (SHADOW_HALF * 2) / Math.max(1, this.light.shadow.mapSize.x);
    this.light.target.position.set(Math.round(focus.x / step) * step, 0, Math.round(focus.z / step) * step);
    this.light.position.copy(this.light.target.position).addScaledVector(dir, 65);

    this.ambient.color.copy(mix('sky'));
    atmosphere.uSkyTop.value.copy(this.ambient.color).multiplyScalar(0.92 - sky.cover * 0.35);
    this.ambient.groundColor.copy(mix('ground'));
    this.ambient.intensity = num('ambient') * (1 + sky.cover * 0.12) + sky.flash * 5;
    // Ciel couvert : la brume perd sa couleur et fonce.
    const fog = atmosphere.uFogColor.value.copy(mix('fog'));
    const grey = (fog.r + fog.g + fog.b) / 3;
    fog.lerp(this.b.setRGB(grey * 0.86, grey * 0.97, grey * 1.08), sky.cover * 0.75).multiplyScalar(1 - sky.cover * 0.3 + sky.fog * 0.2 + sky.flash * 0.9);
    this.background.copy(atmosphere.uFogColor.value);
    atmosphere.uFogFar.value = num('fogFar') * (1 - sky.fog * 0.6);
    atmosphere.uMist.value = clamp(num('mist') + sky.fog * 0.6);
    atmosphere.uShaft.value = num('shaft') * horizon * (1 - sky.cover);
    const night = nightAt(hour);
    atmosphere.uNight.value = night;
    return { exposure: num('exposure'), bloom: num('bloom'), night };
  }
}
