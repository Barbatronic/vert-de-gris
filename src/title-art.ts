import { createNoise, createRng } from '@shared/rng';
import { Dot, Sketch } from '@shared/sketch';
import { INK, size } from './sketchbook';

/**
 * Le titre, tel que le personnage le ferait dans son carnet : un croquis au crayon,
 * repassé à l'encre, puis une aquarelle légère. Et une petite plante au bout.
 */
type Rgb = [number, number, number];
const GREEN: Rgb = [112, 142, 58], TEAL: Rgb = [84, 146, 118], GREY: Rgb = [138, 144, 146];
/** Fin de chaque étape, en secondes : crayon, encre, couleur. */
const PENCIL = 1.1, INKED = 2.2, DONE = 4.4;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function paintLogo(canvas: HTMLCanvasElement, w: number, h: number, drawn: string | null = null, /** Sans son bout de papier, pour le poser sur une page. */ bare = false) {
  size(canvas, w, h);
  if (drawn) return void paintDrawn(canvas, w, h, drawn, bare);
  const scale = Math.min(2, devicePixelRatio || 1), layer = () => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * scale);
    c.height = Math.ceil(h * scale);
    return c;
  };
  const sheet = layer(), pencil = layer(), ink = layer(), wash = letters(layer(), w, scale);
  paintSheet(sheet, w, h, scale);
  sketch(pencil, w, scale);
  trace(ink, w, scale);
  canvas.width = sheet.width;
  canvas.height = sheet.height;

  const c = canvas.getContext('2d')!, front = layer(), f = front.getContext('2d')!, drops = seeds(w);
  const frame = (t: number) => {
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (!bare) c.drawImage(sheet, 0, 0);
    // L'aquarelle s'étale goutte après goutte, de gauche à droite.
    if (t > INKED - 0.3) {
      f.globalCompositeOperation = 'source-over';
      f.clearRect(0, 0, front.width, front.height);
      for (const [x, y, r, start] of drops) {
        const k = smooth(start, start + 1.1, t - INKED + 0.3) * r * scale;
        if (k < 1) continue;
        const g = f.createRadialGradient(x * scale, y * scale, 0, x * scale, y * scale, k);
        g.addColorStop(0, '#000');
        g.addColorStop(0.78, '#000');
        g.addColorStop(1, 'transparent');
        f.fillStyle = g;
        f.fillRect(x * scale - k, y * scale - k, k * 2, k * 2);
      }
      f.globalCompositeOperation = 'source-in';
      f.drawImage(wash, 0, 0);
      c.globalCompositeOperation = 'multiply';
      c.drawImage(front, 0, 0);
      // Rien ne déborde du papier déchiré.
      c.globalCompositeOperation = 'destination-in';
      if (!bare) c.drawImage(sheet, 0, 0);
      c.globalCompositeOperation = 'source-over';
    }
    // Le crayon avance en biais, comme une main qui descend.
    for (const [image, from, to] of [[pencil, 0, PENCIL], [ink, PENCIL, INKED]] as const) {
      const reach = smooth(from, to, t) * (w + 120) * scale;
      if (!reach) continue;
      c.save();
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(reach, 0);
      c.lineTo(reach - 90 * scale, canvas.height);
      c.lineTo(0, canvas.height);
      c.clip();
      c.drawImage(image, 0, 0);
      c.restore();
    }
  };

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return frame(DONE);
  let start = 0;
  const run = (now: number) => {
    start ||= now;
    const t = Math.min(DONE, (now - start) / 1000);
    frame(t);
    if (t < DONE) requestAnimationFrame(run);
  };
  requestAnimationFrame(run);
}

/** Logo fait à la main : posé sur le papier, le blanc de la feuille s'efface. */
async function paintDrawn(canvas: HTMLCanvasElement, w: number, h: number, file: string, bare: boolean) {
  const scale = Math.min(2, devicePixelRatio || 1), image = new Image();
  image.src = file;
  await image.decode();
  if (bare) {
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
  } else paintSheet(canvas, w, h, scale);
  const c = canvas.getContext('2d')!, room = w > 540 ? 160 : 112;
  const k = Math.min((w - 70) / image.width, room / image.height);
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'multiply';
  c.drawImage(image, (w - image.width * k) / 2, 24, image.width * k, image.height * k);
  c.globalCompositeOperation = 'source-over';
}

interface Layout { k: number; big: number; small: number; base: number; vert: number; de: number; gris: number; end: number }
let ruler: CanvasRenderingContext2D | null = null;

/** Taille des lettres et place de chaque mot, mesurées pour tenir sur le papier. */
function layout(w: number): Layout {
  ruler ??= document.createElement('canvas').getContext('2d')!;
  const widthOf = (text: string, px: number) => {
    ruler!.font = font(px);
    return ruler!.measureText(text).width;
  };
  const plant = w > 480 ? 92 : 14, room = w - 62 - plant, gap = 0.05;
  const unit = widthOf('Vert', 100) + widthOf('-de-', 44) + widthOf('gris', 100) + gap * 200;
  const big = Math.min(150, (room / unit) * 100), small = big * 0.44, k = big / 142, vert = 36;
  const de = vert + widthOf('Vert', big) + big * gap, gris = de + widthOf('-de-', small) + big * gap;
  return { k, big, small, base: 118 * k + 24, vert, de, gris, end: gris + widthOf('gris', big) };
}
const font = (px: number) => `700 ${px}px Caveat, cursive`;

function write(c: CanvasRenderingContext2D, w: number, part: 'vert' | 'gris', method: 'fillText' | 'strokeText', dx = 0, dy = 0) {
  const l = layout(w);
  if (part === 'vert') {
    c.font = font(l.big);
    c[method]('Vert', l.vert + dx, l.base + dy);
    c.font = font(l.small);
    c[method]('-de-', l.de + dx, l.base - 12 * l.k + dy);
  } else {
    c.font = font(l.big);
    c[method]('gris', l.gris + dx, l.base + dy);
  }
}

function paintSheet(canvas: HTMLCanvasElement, w: number, h: number, scale: number) {
  const s = new Sketch(canvas, w, h, 44, scale);
  const scrap = s.box(12, 12, w - 24, h - 24, 20, 5);
  s.paper(scrap, INK.paper);
  s.wash(scrap, INK.ochre, 0.5, 0.9);
  s.finish();
}

/** Le croquis : des traits de crayon clairs, cherchés, qui dépassent un peu. */
function sketch(canvas: HTMLCanvasElement, w: number, scale: number) {
  const s = new Sketch(canvas, w, 230, 45, scale), l = layout(w), { k, base } = l;
  s.stroke(s.line([[26, base + 2], [l.end + 14, base]], 0.8), { width: 0.9, passes: 1, alpha: 0.32 });
  if (w > 480) sprig(l.end + 48, base, k).lines.forEach((p) => s.stroke(s.line(p, 1.6), { width: 0.9, passes: 2, alpha: 0.4, loose: 2 }));
  s.finish();
  outline(canvas, w, scale, '#6f665a', [[-1.8, 1.2, 0.42, 0.9], [1.7, -1.4, 0.36, 0.9], [0.4, 1.9, 0.22, 0.8]]);
}

/** L'encre : un seul trait net par-dessus. */
function trace(canvas: HTMLCanvasElement, w: number, scale: number) {
  const l = layout(w);
  outline(canvas, w, scale, '#2b2620', [[0, 0, 0.95, 1.7]]);
  if (w <= 480) return;
  const c = canvas.getContext('2d')!;
  c.globalAlpha = 0.95;
  for (const points of sprig(l.end + 48, l.base, l.k).lines) {
    c.beginPath();
    curve(c, points);
    c.stroke();
  }
}

function outline(canvas: HTMLCanvasElement, w: number, scale: number, color: string, passes: number[][]) {
  const c = canvas.getContext('2d')!;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.strokeStyle = color;
  c.lineJoin = c.lineCap = 'round';
  for (const [dx, dy, alpha, width] of passes) {
    c.globalAlpha = alpha;
    c.lineWidth = width;
    write(c, w, 'vert', 'strokeText', dx, dy);
    write(c, w, 'gris', 'strokeText', dx, dy);
  }
  c.globalAlpha = 1;
}

/** Courbe souple qui passe entre les points ; un angle reste vif si le point est doublé. */
function curve(c: CanvasRenderingContext2D, points: Dot[]) {
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i], [nx, ny] = points[i + 1];
    c.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  c.lineTo(...points[points.length - 1]);
}

/** La diodelle : une tige, deux feuilles, une ampoule qui penche. */
function sprig(x: number, y: number, k: number) {
  const at = (points: Dot[]): Dot[] => points.map(([a, b]) => [x + a * k, y + b * k]);
  const right = at([[0, -30], [6, -50], [22, -58], [36, -60], [36, -60], [30, -46], [18, -34], [0, -30]]);
  const left = at([[-1, -14], [-8, -32], [-22, -39], [-33, -40], [-33, -40], [-27, -26], [-15, -16], [-1, -14]]);
  const bulb = at(Array.from({ length: 17 }, (_, i): Dot => [17 + Math.cos((i / 16) * 6.283) * 8.5, -94 + Math.sin((i / 16) * 6.283) * 10.5]));
  const stem = at([[-3, 2], [-1, -16], [0, -32], [-1, -62], [2, -92], [8, -110], [17, -112], [17, -104]]);
  return { right, left, bulb, lines: [stem, right, at([[2, -32], [16, -44], [29, -54]]), left, at([[-3, -16], [-14, -26], [-26, -35]]), bulb] };
}

/** Gouttes qui dévoilent la peinture : x, y, rayon, instant. */
function seeds(w: number): number[][] {
  const rng = createRng(9), l = layout(w);
  return Array.from({ length: 34 }, (_, i) => {
    const x = 10 + (i / 33) * (w - 10);
    return [x, l.base - (10 + rng() * 80) * l.k + (i % 3) * 14, (74 + rng() * 40) * l.k, (x / w) * 1.7 + rng() * 0.35];
  });
}

/** Le lavis : une couleur par mot, transparente, plus chargée au bord, qui déborde à peine. */
function letters(canvas: HTMLCanvasElement, w: number, scale: number): HTMLCanvasElement {
  const c = canvas.getContext('2d', { willReadFrequently: true })!, W = canvas.width, H = Math.min(canvas.height, Math.ceil(232 * scale)), l = layout(w);
  const broad = createNoise(71), fine = createNoise(133), grainy = createNoise(207);
  const maskOf = (part: 'vert' | 'gris') => {
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.clearRect(0, 0, W, canvas.height);
    c.fillStyle = c.strokeStyle = '#000';
    c.lineJoin = 'round';
    c.lineWidth = 5 * l.k;
    write(c, w, part, 'fillText', 1.5, 1.5);
    write(c, w, part, 'strokeText', 1.5, 1.5);
    if (part === 'vert' && w > 480) {
      const plant = sprig(l.end + 50, l.base + 1, l.k);
      for (const shape of [plant.left, plant.right, plant.bulb]) {
        c.beginPath();
        curve(c, shape);
        c.fill();
      }
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    const data = c.getImageData(0, 0, W, H).data, out = new Float32Array(W * H), wobble = 6 * Math.min(1, l.k * 1.15) * scale;
    // Le pinceau ne suit pas tout à fait le trait : on relit le masque avec un léger tremblement.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / scale, v = y / scale;
      const fx = x + (broad(u * 0.06, v * 0.06) - 0.5) * wobble, fy = y + (broad(u * 0.06 + 40, v * 0.06) - 0.5) * wobble;
      const sx = Math.floor(fx), sy = Math.floor(fy), a = fx - sx, b = fy - sy;
      if (sx < 0 || sy < 0 || sx >= W - 1 || sy >= H - 1) continue;
      const q = (sy * W + sx) * 4 + 3, below = q + W * 4;
      out[y * W + x] = ((data[q] * (1 - a) + data[q + 4] * a) * (1 - b) + (data[below] * (1 - a) + data[below + 4] * a) * b) / 255;
    }
    return out;
  };
  const vert = maskOf('vert'), gris = maskOf('gris'), vertNear = blur(vert, W, H, 4 * scale), grisNear = blur(gris, W, H, 4 * scale);
  const image = c.createImageData(W, H), d = image.data;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const u = x / scale, v = y / scale, tone: Rgb = [255, 255, 255];
    const m = broad(u * 0.035, v * 0.035) * 0.65 + fine(u * 0.1, v * 0.1) * 0.35, g = grainy(u * 0.9, v * 0.9) - 0.5;
    const lay = (color: Rgb, inside: number, near: number) => {
      const a = clamp(inside * (0.42 + m * 0.5 + g * 0.16) + clamp((inside - near) * 2) * 0.34);
      for (let n = 0; n < 3; n++) tone[n] *= 1 - a * (1 - color[n] / 255);
    };
    // Le vert vire doucement au bleu, puis « gris » en garde une pointe sur sa première lettre.
    const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    lay(u > l.end + 10 ? (v < l.base - 72 * l.k ? [70, 176, 150] : GREEN) : mix(GREEN, TEAL, smooth(l.vert, l.gris, u + (m - 0.5) * 120)), vert[i], vertNear[i]);
    lay(mix(TEAL, GREY, smooth(l.gris, l.gris + 78 * l.k, u + (m - 0.5) * 60)), gris[i], grisNear[i]);
    const p = i * 4;
    d[p] = tone[0];
    d[p + 1] = tone[1];
    d[p + 2] = tone[2];
    d[p + 3] = 255;
  }
  c.clearRect(0, 0, W, canvas.height);
  c.putImageData(image, 0, 0);
  return canvas;
}

/** Flou rapide, deux passes de moyenne glissante. */
function blur(source: Float32Array, w: number, h: number, radius: number): Float32Array {
  const r = Math.max(1, Math.round(radius)), across = new Float32Array(source.length), out = new Float32Array(source.length), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) sum += source[y * w + x + r];
      if (x - r - 1 >= 0) sum -= source[y * w + x - r - 1];
      if (x >= 0) across[y * w + x] = sum / n;
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) sum += across[(y + r) * w + x];
      if (y - r - 1 >= 0) sum -= across[(y - r - 1) * w + x];
      if (y >= 0) out[y * w + x] = sum / n;
    }
  }
  return out;
}
