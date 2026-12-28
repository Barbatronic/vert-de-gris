import * as THREE from 'three';
import { damp, lerp } from '@shared/math';
import { atmosphere } from '../render/atmosphere';
import { biomeAt } from './clearing';

/** L'air d'un biome : tout se multiplie ou s'ajoute à l'heure et au temps qu'il fait. */
interface Air { fog: [number, number, number]; far: number; mist: number; sun: [number, number, number]; shaft: number; wind: number; dust: [number, number, number] }

const HOME: Air = { fog: [1, 1, 1], far: 1, mist: 0, sun: [1, 1, 1], shaft: 0, wind: 1, dust: [1, 1, 1] };
export const AIRS: Record<string, Air> = {
  maison: HOME,
  // Le sud : lumière d'or, air sec et loin.
  sud: { fog: [1.14, 1.02, 0.8], far: 1.15, mist: -0.15, sun: [1.06, 0.99, 0.88], shaft: 0.1, wind: 0.6, dust: [1.16, 1, 0.76] },
  // L'ouest : une lande pâle, balayée, où l'on voit jusqu'au bout.
  ouest: { fog: [0.98, 1.03, 1.14], far: 1.35, mist: -0.3, sun: [0.94, 1, 1.08], shaft: 0, wind: 1.75, dust: [1, 1.03, 1.12] },
  // L'est : sous-bois sombre, brume basse, rayons entre les troncs.
  est: { fog: [0.56, 0.8, 0.78], far: 0.7, mist: 0.24, sun: [0.62, 0.78, 0.74], shaft: 0.6, wind: 0.55, dust: [0.66, 0.9, 0.9] },
  // Le nord : la neige partout, une lumière blanche et froide.
  nord: { fog: [1.04, 1.12, 1.24], far: 0.5, mist: 0.16, sun: [0.86, 0.95, 1.1], shaft: 0, wind: 2.2, dust: [1.1, 1.2, 1.35] },
};

/** Le même air, une fois la pluie revenue : plus de brume, moins de poussière jaune. */
export const HUMID: Record<string, Air> = Object.fromEntries(Object.entries(AIRS).map(([id, air]) => [id, id === 'maison' ? air : { ...air, mist: air.mist + 0.24, far: air.far * 0.92, fog: soften(air.fog), dust: soften(air.dust) }]));
function soften([r, g, b]: [number, number, number]): [number, number, number] {
  return [lerp(r, 1, 0.3), lerp(g, 1, 0.3), lerp(b, 1, 0.3)];
}

/** Fait glisser l'ambiance d'un biome à l'autre pendant qu'on marche. À appeler après le cycle du jour. */
export class Climate {
  private now = structuredClone(HOME);
  private first = true;

  update(dt: number, at: { x: number; z: number }, light: THREE.DirectionalLight, rained: readonly string[] = []) {
    const { id, share } = biomeAt(at.x, at.z), goal = (rained.includes(id) ? HUMID : AIRS)[id], { now } = this;
    const slide = (from: number, a: number, b: number) => (this.first ? lerp(a, b, share) : damp(from, lerp(a, b, share), 1.2, dt));
    for (const key of ['far', 'mist', 'shaft', 'wind'] as const) now[key] = slide(now[key], HOME[key], goal[key]);
    for (const key of ['fog', 'sun', 'dust'] as const) for (let i = 0; i < 3; i++) now[key][i] = slide(now[key][i], HOME[key][i], goal[key][i]);
    this.first = false;

    const { uFogColor, uFogFar, uMist, uShaft, uSunColor, uWind, uAir, uSkyTop } = atmosphere;
    const tint = (c: THREE.Color, [r, g, b]: [number, number, number]) => c.setRGB(c.r * r, c.g * g, c.b * b);
    tint(uFogColor.value, now.fog);
    tint(uSunColor.value, now.sun);
    tint(light.color, now.sun);
    uSkyTop.value.lerp(uFogColor.value, Math.max(0, 1 - now.far) * 0.8);
    uFogFar.value *= now.far;
    uMist.value = Math.min(1, Math.max(0, uMist.value + now.mist));
    uShaft.value *= 1 + now.shaft;
    uWind.value *= now.wind;
    uAir.value.fromArray(now.dust);
  }
}
