import { Dot, Sketch } from '@shared/sketch';
import { CHEST, FEEDER, HAND, LAMP } from './gameplay/inventory';
import { INK, size as resize } from './sketchbook';

/** Marge du dessin autour de la bulle, pour les débords de peinture et de crayon. */
const BLEED = 24;
const { paper: PAPER, ochre: OCHRE, sage: SAGE, sky: SKY, straw: STRAW, clay: CLAY, red: RED } = INK;

/** Peint la bulle, ses cases et sa pointe d'après leur position réelle dans la page. */
export function paintBubble(bubble: HTMLElement, slots: HTMLElement[]) {
  const w = bubble.offsetWidth, h = bubble.offsetHeight;
  const art = canvas('bubble-art', w + BLEED * 2, h + BLEED * 2);
  const s = new Sketch(art, w + BLEED * 2, h + BLEED * 2, 12);

  // Papier, puis lavis qui débordent du trait.
  const sheet = s.box(BLEED, BLEED, w, h, 34, 3.4);
  s.paper(sheet, PAPER);
  s.wash(sheet, OCHRE, 0.55, 0.9);
  s.wash(s.circle(BLEED + w * 0.9, BLEED + h * 0.16, 44, 11), SKY, 0.42, 0.5);
  s.wash(s.box(BLEED + 6, BLEED + h - 62, w * 0.46, 50, 24, 9), SAGE, 0.42, 0.5);
  s.stroke(s.box(BLEED + 4, BLEED + 3, w - 9, h - 7, 30, 2.4), { closed: true, width: 1.7, passes: 3, loose: 1.9 });
  s.hatch(BLEED + w - 92, BLEED + h - 17, 70, 10, 5, 0.4);

  const frame = bubble.getBoundingClientRect();
  slots.forEach((slot, i) => {
    const r = slot.getBoundingClientRect();
    if (!r.width) return;
    const x = r.left - frame.left + BLEED, y = r.top - frame.top + BLEED, size = r.width;
    if (i === HAND) {
      const cx = x + size / 2, cy = y + size / 2;
      s.wash(s.circle(cx + 1, cy + 1, size * 0.49, 3), CLAY, 0.72);
      s.stroke(s.circle(cx, cy, size * 0.5, 1.5, 1.9), { width: 1.4, passes: 1 });
      return;
    }
    s.wash(s.box(x + 2, y + 2, size - 2, size - 2, 9, 2.6), i > LAMP ? (i % 3 ? '#b99a6c' : '#a98658') : i === LAMP ? '#f0bf55' : i >= FEEDER ? '#c3cf9a' : i >= CHEST ? (i % 3 ? '#c9b48c' : '#bda27a') : i % 3 === 1 ? '#d3c795' : STRAW, 0.62);
    // Quatre traits qui dépassent un peu aux angles, comme tracés à main levée.
    const o = 3.5, sides: Dot[][] = [
      [[x - o, y], [x + size + o, y]], [[x + size, y - o], [x + size, y + size + o]],
      [[x + size + o, y + size], [x - o, y + size]], [[x, y + size + o], [x, y - o]],
    ];
    sides.forEach((side, k) => s.stroke(s.line(side, 1.1), { width: k === 1 || k === 2 ? 1.6 : 1.1, passes: 2, alpha: k === 1 || k === 2 ? 0.85 : 0.6 }));
  });

  // Jauges : un tube tracé à la main, que la feuille de style remplit.
  for (const gauge of bubble.querySelectorAll<HTMLElement>('.gauge')) {
    const r = gauge.getBoundingClientRect();
    if (!r.width) continue;
    s.stroke(s.box(r.left - frame.left + BLEED - 1, r.top - frame.top + BLEED - 1, r.width + 2, r.height + 2, r.height / 2, 1.1), { closed: true, width: 1.4, passes: 2 });
  }

  const close = document.getElementById('close-bag')!.getBoundingClientRect();
  const cx = close.left - frame.left + BLEED + close.width / 2, cy = close.top - frame.top + BLEED + close.height / 2;
  s.stroke(s.line([[cx - 9, cy - 9], [cx + 9, cy + 10]], 1), { color: RED, width: 2.3, passes: 2 });
  s.stroke(s.line([[cx + 10, cy - 10], [cx - 9, cy + 9]], 1), { color: RED, width: 2.3, passes: 2 });
  // Petit livre : ouvre le carnet.
  const book = document.getElementById('open-carnet')!.getBoundingClientRect();
  const bx = book.left - frame.left + BLEED + book.width / 2, by = book.top - frame.top + BLEED + 17;
  s.wash([[bx - 21, by - 9], [bx, by - 5], [bx + 21, by - 9], [bx + 21, by + 11], [bx, by + 15], [bx - 21, by + 11]], SAGE, 0.95);
  s.stroke(s.line([[bx, by - 5], [bx - 21, by - 10], [bx - 21, by + 11], [bx, by + 15], [bx + 21, by + 11], [bx + 21, by - 10], [bx, by - 5], [bx, by + 15]], 0.8), { width: 1.4 });
  s.stroke(s.line([[bx - 11, by + 7], [bx - 10, by - 1], [bx - 5, by - 4]], 0.5), { width: 1.1, passes: 1 });
  s.stroke(s.line([[bx + 6, by], [bx + 16, by - 2]], 0.4), { width: 1, passes: 1 });
  s.finish();

  paintTail();
  // Partagé avec le carnet.
  document.documentElement.style.setProperty('--ring', `url(${paintRing(slots[0].offsetWidth * 1.24)})`);
}

/** Pointe vers la malle : elle recouvre le trait du bas, comme dessinée dans la foulée. */
function paintTail() {
  const w = 60, h = 42;
  const s = new Sketch(canvas('bubble-tail', w, h), w, h, 5);
  const shape: Dot[] = [[12, 0], [30, 1], [48, 0], [43, 11], [35, 23], [27, 34], [26, 22], [20, 10]];
  s.paper(shape, PAPER);
  s.wash(shape, OCHRE, 0.55, 0.35);
  s.stroke(s.line([[10, 5], [20, 13], [26, 36]], 1), { width: 1.7, passes: 3, loose: 1.4 });
  s.stroke(s.line([[50, 5], [40, 17], [25, 37]], 1), { width: 1.7, passes: 3, loose: 1.4 });
  s.finish();
}

/** Trois versions du même rond au crayon rouge, jouées en boucle. */
function paintRing(size: number): string {
  const strip = document.createElement('canvas');
  const s = new Sketch(strip, size * 3, size, 8);
  for (let i = 0; i < 3; i++) {
    s.stroke(s.circle(size * (i + 0.5), size / 2, size * 0.46, 1.7, 1.75), { color: RED, width: 2.1, passes: 1, alpha: 0.95 });
  }
  s.finish();
  return strip.toDataURL();
}

function canvas(id: string, w: number, h: number) {
  const element = document.getElementById(id) as HTMLCanvasElement;
  resize(element, w, h);
  return element;
}
