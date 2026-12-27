import * as THREE from 'three';
import { createRng } from '@shared/rng';

const KEY = 'regain/rendu';

/**
 * Le rendu du jeu : textures de pixels et lumière moderne. Le rendu simple, celui des débuts, reste pour
 * les machines qui peinent. Les modèles et le jeu sont les mêmes dans les deux.
 * Lu avant tout le reste, car les matières en dépendent dès leur création : le changer recharge le jeu.
 */
export const PIXEL = (() => {
  try {
    // Vide : le joueur a lui-même choisi le rendu simple.
    return localStorage.getItem(KEY) !== '';
  } catch {
    return true;
  }
})();

/** Faux si le navigateur refuse de retenir le choix. */
export function chooseRendering(simple: boolean): boolean {
  try {
    localStorage.setItem(KEY, simple ? '' : '++');
    return true;
  } catch {
    return false;
  }
}

export const MATTERS = ['metal', 'ecorce', 'planche', 'tissu', 'pierre', 'terre', 'herbe', 'poil', 'uni'] as const;
export type Matter = (typeof MATTERS)[number];
const S = 64;

/** Chaque texel multiplie la couleur peinte sur la forme : 128 ne change rien. */
function draw(matter: Matter, seed: number): Uint8Array {
  const rng = createRng(seed), v = new Float32Array(S * S * 3).fill(1), w = (n: number) => ((n % S) + S) % S;
  const mul = (x: number, y: number, r: number, g = r, b = r) => { const i = (w(y) * S + w(x)) * 3; v[i] *= r; v[i + 1] *= g; v[i + 2] *= b; };
  const noise = (cells: number) => {
    const grid = Array.from({ length: cells * cells }, () => rng());
    return (x: number, y: number) => {
      const gx = (w(x) / S) * cells, gy = (w(y) / S) * cells, i = Math.floor(gx), j = Math.floor(gy), s = (t: number) => t * t * (3 - 2 * t), u = s(gx - i), t = s(gy - j);
      const at = (a: number, b: number) => grid[(b % cells) * cells + (a % cells)];
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - t) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * t;
    };
  };
  const each = (f: (x: number, y: number) => void) => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) f(x, y); };
  // Peu de tons, comme à la main : on arrondit les nuances par paliers.
  const step = (n: number, k: number) => Math.round(n * k) / k;
  const broad = noise(5), mid = noise(12), fine = noise(26);
  if (matter === 'metal') {
    each((x, y) => mul(x, y, 0.88 + step(broad(x, y) * 0.6 + rng() * 0.25, 5) * 0.3));
    // Rouille par plaques, au bord franc, plus orange au cœur.
    each((x, y) => {
      const r = broad(x + 20, y + 9) * 0.6 + mid(x, y) * 0.4 + (rng() - 0.5) * 0.1;
      if (r > 0.68) mul(x, y, 0.9, 0.68, 0.54);
      else if (r > 0.63) mul(x, y, 1.06, 0.84, 0.68);
      else if (r > 0.605) mul(x, y, 0.74, 0.72, 0.7);
    });
    // Tôles assemblées : un joint sombre, un fil de lumière, des rivets.
    for (let t = 0; t < S; t++) {
      for (const at of [0]) { mul(t, at, 0.52); mul(t, at + 1, 1.24); mul(at, t, 0.52); mul(at + 1, t, 1.2); }
      if (t % 32 < 33) { mul(t, 32, 0.62); mul(t, 33, 1.16); }
    }
    for (let i = 0; i < S; i += 8) for (const [x, y] of [[i + 4, 4], [i + 4, 28], [4, i + 4]]) { mul(x, y, 1.42); mul(x + 1, y, 1.15); mul(x, y + 1, 0.55); mul(x + 1, y + 1, 0.5); }
    // Coulures sous les joints, et rayures.
    for (let i = 0; i < 15; i++) { const x = Math.floor(rng() * S), y = rng() < 0.5 ? 34 : 2, l = 4 + rng() * 16; for (let k = 0; k < l; k++) mul(x, y + k, 0.92, 0.76, 0.64); }
    for (let i = 0; i < 9; i++) { let x = rng() * S; const y = rng() * S, l = 3 + rng() * 8; for (let k = 0; k < l; k++) { mul(Math.floor(x), Math.floor(y + k * 0.4), 1.26); x++; } }
  } else if (matter === 'ecorce') {
    const wave = noise(4);
    each((x, y) => {
      const c = (x + wave(x, y) * 9) / 6.4, f = c - Math.floor(c), long = mid(Math.floor(c) * 7, y);
      mul(x, y, f < 0.17 ? 0.5 : f < 0.32 ? 0.76 : f > 0.84 ? 1.26 : 0.92 + step(long, 4) * 0.22);
      if (fine(x, y) > 0.79) mul(x, y, 0.68);
      if (broad(x, y) > 0.72) mul(x, y, 0.92, 1.1, 0.8);
    });
    for (let i = 0; i < 24; i++) { const x = Math.floor(rng() * S), y = Math.floor(rng() * S); for (let k = 0; k < 4; k++) mul(x + k, y, 0.62); }
  } else if (matter === 'planche') {
    each((x, y) => {
      const row = Math.floor(y / 16), f = y % 16, tone = [0.9, 1.08, 0.96, 1.02][row], grain = noiseLine(row * 9 + Math.floor(f / 1.6), x);
      mul(x, y, (f === 0 ? 0.48 : f === 1 ? 1.2 : tone) * (0.88 + step(grain, 4) * 0.24));
    });
    for (let r = 0; r < 4; r++) for (const x of [5, 58]) { mul(x, r * 16 + 5, 0.4); mul(x, r * 16 + 11, 0.4); }
    for (let i = 0; i < 6; i++) { const x = Math.floor(rng() * S), y = Math.floor(rng() * 4) * 16 + 7; mul(x, y, 0.5); mul(x + 1, y, 0.5); mul(x - 1, y, 0.76); mul(x + 2, y, 0.76); mul(x, y - 1, 0.76); mul(x + 1, y + 1, 0.76); }
  } else if (matter === 'tissu') {
    each((x, y) => {
      // Une trame : un fil dessus, un fil dessous.
      const over = (Math.floor(x / 2) + Math.floor(y / 2)) % 2;
      mul(x, y, (over ? 1.05 : 0.95) * (0.9 + step(broad(x, y), 4) * 0.22));
      if (mid(x + 5, y) > 0.78) mul(x, y, 0.86);
    });
    for (let i = 0; i < 22; i++) { const x = Math.floor(rng() * S), y = Math.floor(rng() * S); mul(x, y, 1.18); mul(x + 1, y, 1.14); }
  } else if (matter === 'pierre') {
    each((x, y) => {
      mul(x, y, 0.72 + step(broad(x, y) * 0.55 + mid(x, y) * 0.45, 6) * 0.56);
      if (rng() < 0.1) mul(x, y, rng() < 0.5 ? 0.78 : 1.2);
      if (mid(x + 30, y) > 0.8) mul(x, y, 1.06, 1.12, 0.78);
    });
    for (let i = 0; i < 6; i++) { let x = rng() * S, y = rng() * S; for (let k = 0; k < 18; k++) { mul(Math.floor(x), Math.floor(y), 0.52); mul(Math.floor(x), Math.floor(y) + 1, 1.18); x += rng() * 1.5; y += (rng() - 0.3) * 1.6; } }
  } else if (matter === 'terre') {
    each((x, y) => { mul(x, y, 0.82 + step(broad(x, y) * 0.5 + fine(x, y) * 0.5, 5) * 0.36); if (rng() < 0.13) mul(x, y, 0.8); });
    // Petits cailloux : une face claire, une ombre dessous.
    for (let i = 0; i < 26; i++) { const x = Math.floor(rng() * S), y = Math.floor(rng() * S), l = 1 + Math.floor(rng() * 3); for (let k = 0; k <= l; k++) { mul(x + k, y, 1.34, 1.3, 1.22); mul(x + k, y + 1, 1.12); mul(x + k, y + 2, 0.58); } }
    for (let i = 0; i < 20; i++) { const x = Math.floor(rng() * S), y = Math.floor(rng() * S); for (let k = 0; k < 4; k++) mul(x + k, y + Math.floor(k / 2), 1.22, 1.06, 0.7); }
  } else if (matter === 'herbe') {
    each((x, y) => mul(x, y, 0.62 + step(mid(x, y) * 0.5 + fine(x, y) * 0.5, 5) * 0.5));
    // Des brins couchés, clairs, chacun avec son ombre.
    for (let i = 0; i < 300; i++) {
      let x = rng() * S, y = rng() * S; const dx = (rng() - 0.5) * 1.1, tone = 1.02 + rng() * 0.42, l = 3 + rng() * 4, dry = rng() < 0.16;
      for (let k = 0; k < l; k++) { mul(Math.floor(x), Math.floor(y), dry ? tone * 1.2 : tone, tone, dry ? tone * 0.7 : tone * 0.9); x += dx; y -= 1; }
      mul(Math.floor(x), Math.floor(y + l + 1), 0.72);
    }
  } else if (matter === 'poil') {
    each((x, y) => { const c = Math.floor(x / 2), n = noiseLine(c, Math.floor(y / 1.5)); mul(x, y, 0.88 + step(n, 4) * 0.26); if (rng() < 0.06) mul(x, y, 1.14); });
  } else each((x, y) => mul(x, y, 0.94 + step(fine(x, y), 3) * 0.13));

  function noiseLine(row: number, x: number) { return mid(x * 0.45 + row * 23, row * 11) * 0.6 + fine(x * 0.6 + row * 31, row * 7) * 0.4; }
  const out = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) { for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.max(0, Math.min(255, Math.round(v[i * 3 + c] * 128))); out[i * 4 + 3] = 255; }
  return out;
}

export function createPixelAtlas(): THREE.DataArrayTexture {
  const data = new Uint8Array(S * S * 4 * MATTERS.length);
  MATTERS.forEach((m, i) => data.set(draw(m, 400 + i * 17), i * S * S * 4));
  const t = new THREE.DataArrayTexture(data, S, S, MATTERS.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Un bouquet de feuilles, dessiné pixel par pixel et découpé. */
export function createLeafPixels(): THREE.DataTexture {
  const N = 24, rng = createRng(91), data = new Uint8Array(N * N * 4);
  const put = (x: number, y: number, tone: number) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= N || y >= N) return; const i = (y * N + x) * 4; data[i] = data[i + 1] = data[i + 2] = Math.max(0, Math.min(255, tone * 128)); data[i + 3] = 255; };
  const leaves = Array.from({ length: 21 }, () => { const a = rng() * 6.283, d = Math.sqrt(rng()) * 8.6; return { x: 11.5 + Math.cos(a) * d, y: 11.5 + Math.sin(a) * d, a: a + (rng() - 0.5) * 1.4, tone: 0.7 + rng() * 0.62 }; }).sort((p, q) => p.tone - q.tone);
  for (const { x, y, a, tone } of leaves) for (let l = -3; l <= 3; l += 0.5) {
    const half = 1.7 * (1 - Math.abs(l) / 3.4);
    for (let s = -half; s <= half; s += 0.5) put(x + Math.cos(a) * l - Math.sin(a) * s, y + Math.sin(a) * l + Math.cos(a) * s, tone * (Math.abs(s) < 0.3 ? 1.22 : s > 0 ? 0.78 : 1));
  }
  // Les bords transparents gardent la couleur des feuilles : pas de liseré noir.
  for (let i = 0; i < N * N; i++) if (!data[i * 4 + 3]) data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 118;
  const t = new THREE.DataTexture(data, N, N);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}
