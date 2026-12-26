/** Crayon, aquarelle et gomme sur une feuille transparente. Ne connaît rien du jeu. */
export type Tool = 'crayon' | 'aquarelle' | 'gomme';
export interface Dab { x: number; y: number; /** Appui du stylet, de 0 à 1. */ force: number }

/** Côté de la feuille, en pixels. */
export const SHEET = 720;
const UNDO = 10, GRAPHITE = [74, 74, 80] as const;
/** Rayon du trait selon l'outil, pour les trois tailles. */
const RADIUS: Record<Tool, readonly number[]> = { crayon: [1.9, 4.2, 11], aquarelle: [10, 22, 44], gomme: [10, 24, 50] };

export class PaintBox {
  tool: Tool = 'crayon';
  color = '#6f8a3a';
  weight = 1;
  private lines = layer();
  private wash = layer();
  /** Coup de pinceau encore mouillé : il sèche quand on lève la main. */
  private wet = layer();
  private grain = speckle();
  private lead: CanvasPattern;
  private past: [ImageData, ImageData][] = [];
  private last: Dab | null = null;
  private rest = 0;
  private marks = 0;

  constructor(private view: CanvasRenderingContext2D) {
    this.lead = this.lines.createPattern(tooth(), 'repeat')!;
  }

  get blank() {
    return this.marks === 0;
  }

  get canUndo() {
    return this.past.length > 0;
  }

  begin(dab: Dab) {
    this.past.push([all(this.lines), all(this.wash)]);
    if (this.past.length > UNDO) this.past.shift();
    if (this.tool !== 'gomme') this.marks++;
    this.last = dab;
    this.rest = 0;
    this.stamp(dab);
    this.show();
  }

  move(dab: Dab) {
    const from = this.last;
    if (!from) return;
    const length = Math.hypot(dab.x - from.x, dab.y - from.y), step = Math.max(0.8, this.radius * (this.tool === 'crayon' ? 0.4 : 0.2));
    let at = this.rest;
    for (; at <= length; at += step) {
      const t = length ? at / length : 0;
      this.stamp({ x: from.x + (dab.x - from.x) * t, y: from.y + (dab.y - from.y) * t, force: from.force + (dab.force - from.force) * t });
    }
    this.rest = at - length;
    this.last = dab;
    this.show();
  }

  end() {
    if (!this.last) return;
    this.last = null;
    if (this.tool === 'aquarelle') this.dry();
    this.show();
  }

  undo() {
    const before = this.past.pop();
    if (!before) return;
    this.last = null;
    this.lines.putImageData(before[0], 0, 0);
    this.wash.putImageData(before[1], 0, 0);
    this.wet.clearRect(0, 0, SHEET, SHEET);
    this.marks = Math.max(0, this.marks - 1);
    this.show();
  }

  clear() {
    for (const c of [this.lines, this.wash, this.wet]) c.clearRect(0, 0, SHEET, SHEET);
    this.past = [];
    this.last = null;
    this.marks = 0;
    this.show();
  }

  /** Dessin seul, sur fond transparent. */
  export(): Promise<Blob | null> {
    this.show();
    return new Promise((resolve) => this.view.canvas.toBlob(resolve, 'image/webp', 0.9));
  }

  private get radius() {
    return RADIUS[this.tool][this.weight];
  }

  private stamp({ x, y, force }: Dab) {
    const r = this.radius * (0.6 + force * 0.8);
    if (this.tool === 'crayon') {
      // Mine : elle n'accroche que les bosses du papier, et noircit quand on repasse.
      this.lines.fillStyle = this.lead;
      const loose = r * 0.45, soft = this.weight === 2 ? 0.16 : this.weight === 1 ? 0.28 : 0.5;
      for (let i = 0; i < 3; i++) {
        this.lines.globalAlpha = soft * (0.35 + force * 1.1) * (0.45 + Math.random() * 0.75);
        dot(this.lines, x + (Math.random() - 0.5) * loose * 2, y + (Math.random() - 0.5) * loose * 2, r * (0.35 + Math.random() * 0.5));
      }
      this.lines.globalAlpha = 1;
    } else if (this.tool === 'aquarelle') {
      // L'eau déborde un peu, jamais pareil.
      this.wet.fillStyle = this.color;
      const wobble = 0.86 + 0.1 * Math.sin(x * 0.09 + y * 0.05) + 0.07 * Math.sin(y * 0.17 - x * 0.03) + Math.random() * 0.04;
      dot(this.wet, x, y, r * wobble);
    } else {
      for (const c of [this.lines, this.wash]) {
        c.globalCompositeOperation = 'destination-out';
        dot(c, x, y, r);
        c.globalCompositeOperation = 'source-over';
      }
    }
  }

  /** En séchant, le pigment se dépose sur le bord et accroche le grain du papier. */
  private dry() {
    const edge = layer(), small = layer(SHEET / 12);
    small.drawImage(this.wet.canvas, 0, 0, SHEET / 12, SHEET / 12);
    edge.drawImage(this.wet.canvas, 0, 0);
    edge.globalCompositeOperation = 'destination-out';
    edge.drawImage(small.canvas, 0, 0, SHEET, SHEET);
    this.wet.globalCompositeOperation = 'destination-out';
    this.wet.drawImage(this.grain, 0, 0);
    this.wet.globalCompositeOperation = 'source-over';
    this.wash.globalCompositeOperation = 'multiply';
    this.wash.globalAlpha = 0.5;
    this.wash.drawImage(this.wet.canvas, 0, 0);
    this.wash.globalAlpha = 0.55;
    this.wash.drawImage(edge.canvas, 0, 0);
    this.wash.globalAlpha = 1;
    this.wash.globalCompositeOperation = 'source-over';
    this.wet.clearRect(0, 0, SHEET, SHEET);
  }

  private show() {
    const { view } = this;
    view.clearRect(0, 0, SHEET, SHEET);
    view.drawImage(this.wash.canvas, 0, 0);
    view.globalAlpha = 0.5;
    view.drawImage(this.wet.canvas, 0, 0);
    view.globalAlpha = 1;
    view.drawImage(this.lines.canvas, 0, 0);
  }
}

function layer(side = SHEET): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  return canvas.getContext('2d', { willReadFrequently: side === SHEET })!;
}

const all = (c: CanvasRenderingContext2D) => c.getImageData(0, 0, SHEET, SHEET);

function dot(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

/** Creux du papier : le pigment y manque par endroits. */
function speckle() {
  const fine = layer(SHEET / 2), data = fine.createImageData(SHEET / 2, SHEET / 2);
  for (let i = 3; i < data.data.length; i += 4) data.data[i] = Math.random() ** 3 * 120;
  fine.putImageData(data, 0, 0);
  const grain = layer();
  grain.drawImage(fine.canvas, 0, 0, SHEET, SHEET);
  return grain.canvas;
}

/** Bosses du papier, couleur de graphite : le crayon ne marque que là. */
function tooth(side = 256) {
  const tile = layer(side), data = tile.createImageData(side, side), rough = Float32Array.from({ length: side * side }, Math.random);
  const at = (x: number, y: number) => rough[((y + side) % side) * side + ((x + side) % side)];
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    // Un peu lissé : des grains d'un ou deux pixels, pas de la neige.
    const v = at(x, y) * 0.4 + (at(x + 1, y) + at(x, y + 1) + at(x - 1, y) + at(x, y - 1)) * 0.15;
    const i = (y * side + x) * 4, high = 0.12 + 0.88 * Math.max(0, Math.min(1, (v - 0.36) / 0.34)), tint = (at(x + 7, y + 3) - 0.5) * 26;
    for (let c = 0; c < 3; c++) data.data[i + c] = GRAPHITE[c] + tint;
    data.data[i + 3] = high * 255;
  }
  tile.putImageData(data, 0, 0);
  return tile.canvas;
}
