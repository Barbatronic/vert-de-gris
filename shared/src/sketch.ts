import { Rng, createNoise, createRng } from './rng';

export type Dot = [number, number];

const GRAPHITE = '#40382e';

/**
 * Dessin façon carnet : lavis d'aquarelle (bords chargés en pigment, granulation du papier)
 * et trait de crayon (repassé, irrégulier, accroché par le grain).
 * Tout est peint une fois dans un canvas, donc gratuit ensuite à l'affichage.
 */
export class Sketch {
  private paint: CanvasRenderingContext2D;
  private pencil: CanvasRenderingContext2D;
  private rng: Rng;

  constructor(private canvas: HTMLCanvasElement, private width: number, private height: number, private seed = 1, private scale = Math.min(2, devicePixelRatio || 1)) {
    this.rng = createRng(seed);
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    this.paint = this.layer();
    this.pencil = this.layer();
  }

  /** Contour fermé qui tremble un peu autour d'un rectangle arrondi. */
  box(x: number, y: number, w: number, h: number, radius: number, wobble: number): Dot[] {
    const r = Math.min(radius, w / 2, h / 2);
    const corner = (cx: number, cy: number, from: number): Dot[] =>
      Array.from({ length: 5 }, (_, i) => {
        const a = from + (i / 4) * (Math.PI / 2);
        return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
      });
    return this.shake(dense([
      ...corner(x + w - r, y + r, -Math.PI / 2), ...corner(x + w - r, y + h - r, 0),
      ...corner(x + r, y + h - r, Math.PI / 2), ...corner(x + r, y + r, Math.PI),
    ], true), wobble);
  }

  circle(x: number, y: number, r: number, wobble: number, turns = 1): Dot[] {
    const n = Math.round(26 * turns), start = this.rng() * 6.28;
    return this.shake(Array.from({ length: n }, (_, i) => {
      const a = start + (i / (turns === 1 ? n : n - 1)) * Math.PI * 2 * turns;
      return [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.97] as Dot;
    }), wobble);
  }

  line(points: Dot[], wobble: number): Dot[] {
    return this.shake(dense(points, false), wobble);
  }

  /** Tache d'aquarelle : plusieurs couches décalées, plus foncées au bord. */
  wash(shape: Dot[], color: string, strength = 1, rim = 1) {
    const { paint: c } = this;
    for (let pass = 0; pass < 3; pass++) {
      const spread = shape.map(([x, y]): Dot => [x + (this.rng() - 0.5) * 3.2, y + (this.rng() - 0.5) * 3.2]);
      c.save();
      trace(c, spread, true);
      c.globalAlpha = strength * [0.72, 0.4, 0.3][pass];
      c.fillStyle = color;
      c.fill();
      c.clip();
      c.globalCompositeOperation = 'multiply';
      c.strokeStyle = color;
      for (const width of [22, 13, 7, 3]) {
        c.globalAlpha = Math.min(1, 0.11 * strength * rim);
        c.lineWidth = width;
        c.stroke();
      }
      c.restore();
    }
  }

  /** Aplat opaque de papier, sous les lavis. */
  paper(shape: Dot[], color: string) {
    const { paint: c } = this;
    trace(c, shape, true);
    c.globalAlpha = 1;
    c.fillStyle = color;
    c.fill();
  }

  /** Trait de crayon, repassé `passes` fois. */
  stroke(points: Dot[], { closed = false, color = GRAPHITE, width = 1.3, passes = 2, alpha = 0.8, loose = 1.1 } = {}) {
    const { pencil: c } = this;
    c.strokeStyle = color;
    c.lineCap = 'round';
    for (let pass = 0; pass < passes; pass++) {
      const path = points.map(([x, y]): Dot => [x + (this.rng() - 0.5) * loose, y + (this.rng() - 0.5) * loose]);
      if (closed) path.push(...path.slice(0, 2 + pass));
      let pressure = 0.7;
      for (let i = 1; i < path.length; i++) {
        pressure += (0.45 + this.rng() * 0.6 - pressure) * 0.35;
        c.globalAlpha = alpha * pressure * (pass ? 0.6 : 1);
        c.lineWidth = width * (0.55 + pressure * 0.7);
        c.beginPath();
        c.moveTo(...path[i - 1]);
        c.lineTo(...path[i]);
        c.stroke();
      }
    }
  }

  /** Lettres peintes à l'aquarelle puis cernées au crayon, légèrement décalées. */
  lettering(text: string, x: number, y: number, font: string, color: string) {
    const { paint: c, pencil: p } = this;
    c.font = p.font = font;
    c.fillStyle = color;
    for (const [dx, dy, alpha] of [[2, 1.5, 0.55], [3.5, 2.5, 0.35], [1, 3, 0.25]]) {
      c.globalAlpha = alpha;
      c.fillText(text, x + dx, y + dy);
    }
    p.strokeStyle = GRAPHITE;
    p.lineJoin = 'round';
    for (const [dx, dy, alpha, width] of [[0, 0, 0.85, 1.5], [0.9, -0.7, 0.45, 1.1]]) {
      p.globalAlpha = alpha;
      p.lineWidth = width;
      p.strokeText(text, x + dx, y + dy);
    }
  }

  /** Hachures parallèles dans une bande, pour une ombre légère. */
  hatch(x: number, y: number, w: number, h: number, gap = 5, alpha = 0.3) {
    for (let i = 0; i < w; i += gap) {
      const jitter = (this.rng() - 0.5) * 3;
      this.stroke(this.line([[x + i + jitter + h * 0.5, y], [x + i + jitter, y + h]], 0.8), { passes: 1, width: 1, alpha });
    }
  }

  /** Applique le grain du papier et assemble les deux couches. */
  finish() {
    const { canvas, scale } = this;
    const fine = createNoise(this.seed * 31 + 7), wide = createNoise(this.seed * 17 + 3);
    const treat = (c: CanvasRenderingContext2D, edit: (d: Uint8ClampedArray, k: number, grain: number, pool: number) => void) => {
      const image = c.getImageData(0, 0, canvas.width, canvas.height);
      for (let y = 0, k = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++, k += 4) {
        if (!image.data[k + 3]) continue;
        const px = x / scale, py = y / scale;
        edit(image.data, k, fine(px * 0.85, py * 0.85) * 0.6 + fine(px * 0.4 + 50, py * 0.4) * 0.4, wide(px * 0.022, py * 0.022) * 0.65 + wide(px * 0.07 + 9, py * 0.07) * 0.35);
      }
      c.putImageData(image, 0, 0);
    };
    treat(this.paint, (d, k, grain, pool) => {
      // Le pigment s'accumule par endroits et se dépose dans les creux du papier.
      const tone = 1 + (grain - 0.5) * 0.1 - (pool - 0.5) * 0.16;
      d[k] *= tone + 0.008;
      d[k + 1] *= tone;
      d[k + 2] *= tone * (1 - (pool - 0.5) * 0.06);
    });
    treat(this.pencil, (d, k, grain) => {
      d[k + 3] *= Math.min(1, Math.max(0.12, (grain - 0.2) * 2.1));
    });
    const out = canvas.getContext('2d')!;
    out.drawImage(this.paint.canvas, 0, 0);
    out.globalCompositeOperation = 'source-over';
    out.drawImage(this.pencil.canvas, 0, 0);
  }

  private shake(points: Dot[], amount: number): Dot[] {
    const noise = createNoise(Math.floor(this.rng() * 1e9));
    return points.map(([x, y], i) => [
      x + (noise(i * 0.33, 1) - 0.5) * 2 * amount + (this.rng() - 0.5) * amount * 0.35,
      y + (noise(i * 0.33, 9) - 0.5) * 2 * amount + (this.rng() - 0.5) * amount * 0.35,
    ]);
  }

  private layer() {
    const canvas = document.createElement('canvas');
    canvas.width = this.canvas.width;
    canvas.height = this.canvas.height;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.scale(this.canvas.width / this.width, this.canvas.height / this.height);
    return context;
  }
}

/** Ajoute des points intermédiaires, pour que le tremblé soit régulier. */
function dense(points: Dot[], closed: boolean, step = 9): Dot[] {
  const out: Dot[] = [];
  const last = closed ? points.length : points.length - 1;
  for (let i = 0; i < last; i++) {
    const [ax, ay] = points[i], [bx, by] = points[(i + 1) % points.length];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step));
    for (let s = 0; s < n; s++) out.push([ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n]);
  }
  if (!closed) out.push(points[points.length - 1]);
  return out;
}

function trace(c: CanvasRenderingContext2D, points: Dot[], closed: boolean) {
  c.beginPath();
  const n = points.length;
  const middle = (i: number): Dot => [(points[i % n][0] + points[(i + 1) % n][0]) / 2, (points[i % n][1] + points[(i + 1) % n][1]) / 2];
  c.moveTo(...middle(0));
  for (let i = 1; i <= n; i++) c.quadraticCurveTo(...points[i % n], ...middle(i));
  if (closed) c.closePath();
}

/**
 * Transforme une image rendue en 3D en petit dessin : couleurs en lavis,
 * arêtes au crayon, léger décalage entre les deux comme dans un vrai croquis.
 * `pixels` : RVBA de 0 à 255, première ligne en haut.
 */
export function sketchImage(pixels: Uint8ClampedArray, size: number, seed: number, painted = true): ImageData {
  const noise = createNoise(seed), out = new ImageData(size, size);
  const at = (x: number, y: number) => (Math.min(size - 1, Math.max(0, Math.round(y))) * size + Math.min(size - 1, Math.max(0, Math.round(x)))) * 4;
  const light = (x: number, y: number) => {
    const k = at(x, y);
    return ((pixels[k] * 0.3 + pixels[k + 1] * 0.59 + pixels[k + 2] * 0.11) * pixels[k + 3]) / 255 + pixels[k + 3] * 0.45;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const wave = (s: number, o: number) => (noise(x * s + o, y * s) - 0.5);
    const grain = noise(x * 0.6, y * 0.6) * 0.6 + noise(x * 0.27 + 40, y * 0.27) * 0.4;

    // Lavis : couleurs adoucies par moyenne, bord irrégulier et plus chargé.
    const wx = x - 2.5 + wave(0.06, 3) * 7, wy = y - 2 + wave(0.06, 70) * 7;
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const k = at(wx + i * 1.8, wy + j * 1.8), w = pixels[k + 3] / 255;
      r += pixels[k] * w;
      g += pixels[k + 1] * w;
      b += pixels[k + 2] * w;
      a += w;
    }
    const cover = a / 25;
    let paint = 0;
    if (a > 0 && !painted) {
      // Au crayon seul : une ombre légère, en hachures.
      const shade = 1 - (r * 0.3 + g * 0.59 + b * 0.11) / a / 255;
      paint = Math.min(1, cover * 1.7) * Math.max(0, shade - 0.25) * 0.5 * ((x + y * 0.6 + wave(0.05, 8) * 9) % 7 < 3 ? 1 : 0.25) * (0.5 + grain);
      r = g = b = 80;
    } else if (a > 0) {
      r /= a;
      g /= a;
      b /= a;
      const rim = cover < 0.95 ? 1 : 0;
      paint = Math.min(1, cover * 1.7) * (0.74 + rim * 0.16 + wave(0.05, 20) * 0.35 + (grain - 0.5) * 0.16);
    }

    // Crayon : là où la lumière change brusquement.
    const px = x + wave(0.09, 100) * 3, py = y + wave(0.09, 150) * 3;
    const gx = light(px + 1.3, py) - light(px - 1.3, py), gy = light(px, py + 1.3) - light(px, py - 1.3);
    const line = Math.min(1, Math.max(0, Math.hypot(gx, gy) - 16) / 62) * Math.min(1, Math.max(0.1, (grain - 0.16) * 2));

    const k = (y * size + x) * 4;
    const alpha = line + paint * (1 - line);
    if (alpha <= 0) continue;
    const mix = (c: number, graphite: number) => (graphite * line + Math.min(255, c * 1.12 + 14) * paint * (1 - line)) / alpha;
    out.data[k] = mix(r, 58);
    out.data[k + 1] = mix(g, 50);
    out.data[k + 2] = mix(b, 42);
    out.data[k + 3] = Math.min(1, alpha) * 255;
  }
  return out;
}

/**
 * Transforme une vue du jeu en aquarelle : aplats fondus, grandes lignes au crayon,
 * bords irréguliers qui laissent voir le papier. `life` de 0 à 1 : intensité des couleurs.
 */
export function paintScene(pixels: Uint8ClampedArray, w: number, h: number, seed: number, life: number): ImageData {
  const noise = createNoise(seed), out = new ImageData(w, h);
  // Deux flous à partir de sommes cumulées : l'un pour les aplats, l'autre pour les contours.
  const soft = boxBlur(pixels, w, h, 3), wide = boxBlur(pixels, w, h, 7);
  const light = (b: Float32Array, k: number) => b[k] * 0.3 + b[k + 1] * 0.59 + b[k + 2] * 0.11;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const wave = (s: number, o: number) => noise(x * s + o, y * s) - 0.5;
    const grain = noise(x * 0.6, y * 0.6) * 0.6 + noise(x * 0.27 + 40, y * 0.27) * 0.4;
    const sx = Math.min(w - 1, Math.max(0, Math.round(x + wave(0.05, 3) * 11))), sy = Math.min(h - 1, Math.max(0, Math.round(y + wave(0.05, 70) * 11)));
    const s = (sy * w + sx) * 3, k = (y * w + x) * 4, here = (y * w + x) * 3;

    // Couleurs réduites à quelques valeurs, comme des couches successives.
    const l = Math.max(1, light(wide, s));
    const step = (Math.round((l / 255) * 7 + wave(0.09, 20) * 0.9) / 7) * 255;
    const tone = [0, 1, 2].map((c) => {
      const v = (soft[s + c] * 0.5 + wide[s + c] * 0.5) * ((step * 0.55 + l * 0.45) / l);
      const lifted = 255 - (255 - Math.min(255, v * 1.12 + 12)) * 0.92;
      return lifted;
    });
    const grey = tone[0] * 0.3 + tone[1] * 0.59 + tone[2] * 0.11;

    const edge = Math.min(x, w - 1 - x, (y) * 1.1, (h - 1 - y) * 1.1) / Math.min(w, h);
    const reach = Math.min(1, Math.max(0, (edge + wave(0.022, 9) * 0.13 + wave(0.09, 5) * 0.03 - 0.015) * 16));
    const pool = 1 + wave(0.03, 33) * 0.3 + (grain - 0.5) * 0.14;
    const paint = Math.min(1, reach * (0.7 + life * 0.28) * pool);

    const line = Math.min(1, Math.max(0, light(wide, here) - light(soft, here) - 6) / 20) * reach * Math.min(1, Math.max(0.05, (grain - 0.2) * 2));
    const alpha = line + paint * (1 - line);
    if (alpha <= 0.004) continue;
    const vivid = 0.4 + life * 0.95;
    for (let c = 0; c < 3; c++) {
      const color = Math.min(255, Math.max(0, grey + (tone[c] - grey) * vivid));
      out.data[k + c] = ([58, 50, 42][c] * line + color * paint * (1 - line)) / alpha;
    }
    out.data[k + 3] = Math.min(1, alpha) * 255;
  }
  return out;
}

function boxBlur(pixels: Uint8ClampedArray, w: number, h: number, r: number): Float32Array {
  const pass = (from: ArrayLike<number>, stride: number, across: boolean) => {
    const to = new Float32Array(w * h * 3), n = across ? w : h, lines = across ? h : w;
    const at = (line: number, i: number) => (across ? line * w + i : i * w + line);
    for (let line = 0; line < lines; line++) for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += from[at(line, Math.min(n - 1, Math.max(0, i))) * stride + c];
      for (let i = 0; i < n; i++) {
        to[at(line, i) * 3 + c] = sum / (2 * r + 1);
        sum += from[at(line, Math.min(n - 1, i + r + 1)) * stride + c] - from[at(line, Math.max(0, i - r)) * stride + c];
      }
    }
    return to;
  };
  return pass(pass(pixels, 4, true), 3, false);
}
