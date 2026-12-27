import { Dot, Sketch } from '@shared/sketch';

export const INK = { paper: '#f6edd6', ochre: '#ecd9a6', sage: '#c3cda0', sky: '#bfd3d0', straw: '#dcc68c', clay: '#e0a072', red: '#b04a26' };

/**
 * Éléments d'interface dessinés une fois, puis utilisés par le CSS sous forme de variables :
 * cadres de boutons, cases à cocher, curseur, étiquettes.
 */
export function paintKit() {
  const root = document.documentElement.style;
  const put = (name: string, w: number, h: number, seed: number, draw: (s: Sketch) => void) => {
    const canvas = document.createElement('canvas');
    // Échelle fixe : le découpage des cadres en CSS dépend de ces dimensions.
    const s = new Sketch(canvas, w, h, seed, 2);
    draw(s);
    s.finish();
    root.setProperty(name, `url(${canvas.toDataURL()})`);
  };
  const frame = (s: Sketch, w: number, h: number, color: string, opaque: boolean, strength: number) => {
    const shape = s.box(5, 5, w - 10, h - 10, 13, 1.6);
    if (opaque) s.paper(shape, INK.paper);
    s.wash(shape, color, strength);
    s.stroke(s.box(6, 5, w - 12, h - 11, 12, 1), { closed: true, width: 1.4, passes: 2 });
  };
  put('--ink-button', 160, 56, 21, (s) => frame(s, 160, 56, INK.straw, false, 0.5));
  put('--ink-button-hover', 160, 56, 22, (s) => frame(s, 160, 56, INK.clay, false, 0.62));
  put('--ink-tag', 160, 56, 23, (s) => frame(s, 160, 56, INK.ochre, true, 0.6));
  put('--ink-check', 40, 40, 24, (s) => {
    s.wash(s.box(6, 6, 28, 28, 6, 1.4), INK.straw, 0.5);
    s.stroke(s.box(6, 6, 28, 28, 4, 1), { closed: true, width: 1.4 });
  });
  put('--ink-checked', 40, 40, 24, (s) => {
    s.wash(s.box(6, 6, 28, 28, 6, 1.4), INK.clay, 0.6);
    s.stroke(s.box(6, 6, 28, 28, 4, 1), { closed: true, width: 1.4 });
    s.stroke(s.line([[10, 20], [18, 29], [36, 4]], 0.8), { color: INK.red, width: 2.8, passes: 3 });
  });
  put('--ink-line', 360, 24, 25, (s) => {
    s.wash(s.box(4, 7, 352, 11, 5, 1.6), INK.sky, 0.6);
    s.stroke(s.line([[3, 13], [357, 12]], 1.1), { width: 1.6, passes: 3 });
    for (let i = 0; i <= 8; i++) s.stroke(s.line([[4 + i * 44, i % 2 ? 9 : 6], [4 + i * 44, i % 2 ? 16 : 19]], 0.4), { width: 1.1, passes: 1 });
  });
  // Le curseur de l'heure est un petit soleil.
  put('--ink-sun', 44, 44, 26, (s) => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.2, at = (r: number): Dot => [22 + Math.cos(a) * r, 22 + Math.sin(a) * r];
      s.stroke(s.line([at(14), at(19)], 0.5), { color: INK.red, width: 1.7, passes: 2 });
    }
    s.paper(s.circle(22, 22, 11, 0.8), INK.paper);
    s.wash(s.circle(22, 22, 11, 1), '#eeb04a', 0.95);
    s.stroke(s.circle(22, 22, 11, 0.8, 1.5), { width: 1.5, passes: 1 });
  });
  put('--ink-key', 52, 52, 27, (s) => {
    const shape = s.box(6, 6, 40, 40, 11, 1.5);
    s.paper(shape, INK.paper);
    s.wash(shape, INK.ochre, 0.6);
    s.stroke(s.box(6, 6, 40, 40, 10, 1), { closed: true, width: 1.6, passes: 3 });
  });
}

/** Hauteur de la spirale, au-dessus de la page. */
const COIL = 46;

/** Carnet à spirale des menus : la spirale est en haut. `turn` reçoit une page nue, celle qu'on voit tourner. */
export function paintPad(canvas: HTMLCanvasElement, turn: HTMLCanvasElement, w: number, h: number) {
  const sheet = (s: Sketch, x: number, y: number, right: number, bottom: number) => {
    const shape = s.line([[x, y], [right, y - 1], [right + 1, bottom], [x - 1, bottom + 1], [x, y]], 1.6);
    s.paper(shape, INK.paper);
    s.wash(shape, INK.ochre, 0.45, 0.9);
    s.stroke(shape, { width: 1.5, passes: 2, loose: 1.2 });
  };
  size(canvas, w, h);
  // Grande surface : une échelle de 1 suffit et reste rapide.
  const s = new Sketch(canvas, w, h, 31, 1);
  // La couverture dépasse, puis quelques pages déjà un peu de travers.
  const cover = s.box(3, COIL - 24, w - 6, h - COIL + 18, 12, 1.4);
  s.paper(cover, '#8c5233');
  s.stroke(cover, { closed: true, width: 1.6, passes: 2 });
  sheet(s, 13, COIL - 14, w - 9, h - 14);
  sheet(s, 11, COIL - 16, w - 13, h - 18);
  s.wash(s.circle(w - 78, h - 86, 48, 10), INK.sky, 0.42, 0.5);
  s.wash(s.circle(80, COIL + 58, 50, 10), INK.sage, 0.38, 0.5);
  // Des anneaux doubles, chacun dans son trou.
  const count = Math.round((w - 60) / 27), step = (w - 60) / count;
  for (let i = 0; i <= count; i++) {
    const x = 30 + i * step;
    s.wash(s.circle(x, COIL, 4.6, 0.6), '#5a4a34', 0.95);
    for (const d of [-2.2, 2.2]) s.stroke(s.line([[x + d, COIL], [x + d - 5, COIL - 15], [x + d - 3, COIL - 33], [x + d + 3, COIL - 34], [x + d + 5, COIL - 24]], 0.6), { width: 1.8, passes: 2 });
  }
  s.finish();

  size(turn, w, h);
  const page = new Sketch(turn, w, h, 33, 1);
  sheet(page, 11, COIL - 16, w - 13, h - 18);
  page.finish();
}

export function size(canvas: HTMLCanvasElement, w: number, h: number) {
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
}

/** Livre ouvert : deux pages côte à côte, ou une seule sur un écran étroit. */
export function paintBook(canvas: HTMLCanvasElement, w: number, h: number, double: boolean) {
  size(canvas, w, h);
  const s = new Sketch(canvas, w, h, 52, 1.25);
  // Couverture, puis pages un peu de travers.
  s.paper(s.box(4, 6, w - 8, h - 10, 14, 1.5), '#8c5233');
  s.stroke(s.box(4, 6, w - 8, h - 10, 14, 1.2), { closed: true, width: 1.6, passes: 2 });
  const sheet = s.box(15, 13, w - 30, h - 27, 10, 2.2);
  s.paper(sheet, INK.paper);
  s.wash(sheet, INK.ochre, 0.45, 0.9);
  if (double) {
    const m = w / 2;
    s.wash(s.box(m - 15, 14, 30, h - 30, 12, 3), '#c9b285', 0.5, 0.3);
    s.stroke(s.line([[m, 13], [m + 1, h - 15]], 1.2), { width: 1.5, passes: 2 });
    s.wash(s.circle(m * 0.98 - w * 0.23, h * 0.4, Math.min(w * 0.15, h * 0.27), 26), INK.sage, 0.34, 0.45);
    s.wash(s.circle(w - 84, 72, 52, 15), INK.sky, 0.42, 0.5);
    for (let y = 104; y < h * 0.7; y += 31) s.stroke(s.line([[m + 36, y], [w - 42, y + 1]], 0.7), { width: 0.8, passes: 1, alpha: 0.2, color: '#5d7f8a' });
  } else {
    s.wash(s.circle(w / 2, h * 0.25, Math.min(w * 0.3, h * 0.17), 20), INK.sage, 0.34, 0.45);
  }
  s.hatch(w - 118, h - 33, 74, 10, 5, 0.35);
  s.finish();
}
