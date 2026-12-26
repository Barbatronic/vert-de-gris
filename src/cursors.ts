/** Curseurs dessinés à l'encre : leur forme dit ce que le clic ferait ici. */
export type Pointer = 'marche' | 'main' | 'graine' | 'non' | 'crayon' | 'oeil' | 'houe' | 'malle' | 'assis' | 'poser' | 'lueur' | 'tourner';

type Draw = (c: CanvasRenderingContext2D) => void;
const line = (c: CanvasRenderingContext2D, points: number[][], close = false) => {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (close) c.closePath();
};
const shape = (c: CanvasRenderingContext2D, fill: string | null) => {
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  c.stroke();
};
const round = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string | null, turn = 0) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, 7);
  shape(c, fill);
};

const PAPER = '#f6edd6', GREEN = '#9db35a', CLAY = '#d98a55', GLOW = '#8fdcc8', WOOD = '#b98d5c';

/** Point actif, puis dessin sur 40 × 40. */
const SHAPES: Record<Pointer, [number, number, Draw]> = {
  marche: [6, 5, (c) => (line(c, [[6, 5], [28, 15], [18, 19], [14, 30]], true), shape(c, PAPER))],
  main: [18, 8, (c) => {
    c.beginPath();
    c.moveTo(11, 22);
    c.bezierCurveTo(4, 14, 9, 12, 13, 18);
    c.lineTo(13, 9);
    c.bezierCurveTo(13, 5, 17, 5, 17, 9);
    c.lineTo(17.5, 7);
    c.bezierCurveTo(18, 3, 22, 3, 22, 8);
    c.lineTo(22.5, 9);
    c.bezierCurveTo(23, 5, 27, 6, 26.5, 10);
    c.lineTo(27, 12);
    c.bezierCurveTo(28, 9, 31, 10, 31, 13);
    c.bezierCurveTo(31, 24, 29, 33, 21, 33);
    c.bezierCurveTo(15, 33, 14, 27, 11, 22);
    shape(c, PAPER);
    for (const x of [17, 22, 26.5]) (line(c, [[x, 11], [x, 18]]), c.stroke());
  }],
  graine: [20, 33, (c) => {
    line(c, [[20, 33], [20, 18]]);
    c.stroke();
    round(c, 13.5, 15, 7, 3.6, GREEN, 0.6);
    round(c, 26.5, 12, 7, 3.6, GREEN, -0.6);
    line(c, [[10, 34], [30, 34]]);
    c.stroke();
  }],
  non: [20, 20, (c) => {
    c.strokeStyle = '#a5401c';
    round(c, 20, 20, 11, 11, 'rgba(246,237,214,.75)');
    line(c, [[12, 28], [28, 12]]);
    c.stroke();
  }],
  crayon: [7, 33, (c) => {
    line(c, [[7, 33], [10, 24], [27, 7], [33, 13], [16, 30]], true);
    shape(c, CLAY);
    line(c, [[10, 24], [16, 30]]);
    c.stroke();
    line(c, [[24, 10], [30, 16]]);
    c.stroke();
  }],
  oeil: [20, 20, (c) => {
    c.beginPath();
    c.moveTo(5, 20);
    c.quadraticCurveTo(20, 6, 35, 20);
    c.quadraticCurveTo(20, 34, 5, 20);
    shape(c, PAPER);
    round(c, 20, 20, 5, 5, '#3d342a');
  }],
  houe: [10, 32, (c) => {
    line(c, [[30, 33], [14, 9]]);
    c.lineWidth = 5.5;
    c.stroke();
    c.strokeStyle = WOOD;
    c.lineWidth = 2;
    c.stroke();
    c.strokeStyle = '#3d342a';
    line(c, [[18, 6], [10, 11], [6, 21], [11, 20], [15, 14]], true);
    shape(c, '#a9a08c');
  }],
  malle: [20, 20, (c) => {
    line(c, [[7, 18], [7, 32], [33, 32], [33, 18]], true);
    shape(c, PAPER);
    c.beginPath();
    c.moveTo(7, 18);
    c.quadraticCurveTo(8, 8, 20, 8);
    c.quadraticCurveTo(32, 8, 33, 18);
    c.closePath();
    shape(c, CLAY);
    round(c, 20, 21, 2.4, 2.8, WOOD);
  }],
  assis: [20, 30, (c) => {
    round(c, 15, 9, 4.5, 4.5, PAPER);
    line(c, [[14, 14], [13, 27], [25, 27], [26, 34]]);
    c.stroke();
    line(c, [[14, 18], [22, 21]]);
    c.stroke();
    line(c, [[7, 34], [33, 34]]);
    c.stroke();
  }],
  poser: [20, 34, (c) => {
    line(c, [[20, 6], [20, 24]]);
    c.stroke();
    line(c, [[13, 18], [20, 26], [27, 18]]);
    c.stroke();
    round(c, 20, 33, 12, 3.4, PAPER);
  }],
  lueur: [20, 30, (c) => {
    round(c, 20, 17, 7.5, 9, GLOW);
    for (const [x, y, u, v] of [[6, 16, 9.5, 16.5], [34, 16, 30.5, 16.5], [10, 5, 12, 8], [30, 5, 28, 8]]) (line(c, [[x, y], [u, v]]), c.stroke());
    line(c, [[20, 26], [20, 33]]);
    c.stroke();
  }],
  tourner: [20, 20, (c) => {
    c.beginPath();
    c.arc(20, 20, 11, 0.5, 5.4);
    c.stroke();
    line(c, [[22, 6], [28, 11], [22, 16]]);
    c.stroke();
  }],
};

const made = new Map<Pointer, string>();

/** Valeur CSS du curseur. Dessiné une seule fois, avec un halo clair pour rester lisible partout. */
export function cursorOf(name: Pointer): string {
  let css = made.get(name);
  if (css) return css;
  const [x, y, draw] = SHAPES[name], canvas = document.createElement('canvas');
  canvas.width = canvas.height = 40;
  const c = canvas.getContext('2d')!;
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = PAPER;
  c.lineWidth = 6;
  const { fill } = c;
  // Première passe : le contour clair, sans remplissage.
  c.fill = () => {};
  Object.defineProperty(c, 'strokeStyle', { configurable: true, get: () => PAPER, set: () => {} });
  Object.defineProperty(c, 'lineWidth', { configurable: true, get: () => 6, set: () => {} });
  draw(c);
  delete (c as Partial<CanvasRenderingContext2D>).strokeStyle;
  delete (c as Partial<CanvasRenderingContext2D>).lineWidth;
  c.fill = fill;
  c.strokeStyle = '#3d342a';
  c.lineWidth = 2.2;
  draw(c);
  css = `url(${canvas.toDataURL()}) ${x} ${y}, auto`;
  made.set(name, css);
  return css;
}
