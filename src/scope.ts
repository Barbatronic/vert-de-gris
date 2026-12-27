import type { Game } from './game';
import { FAUNA } from './gameplay/bestiary';

const TAU = Math.PI * 2;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Le verre devant l'œil : longue-vue ou loupe. Rayures, poussières et reflets sont peints une fois. */
export class Scope {
  private layer = $('spyglass');
  private glass = $<HTMLCanvasElement>('glass');
  private bar = $('scope-bar');
  private draw = $<HTMLButtonElement>('scope-draw');
  private name = $('scope-name');
  private painted = '';

  constructor(private game: Game) {
    this.draw.onclick = () => game.gameplay.drawThrough();
    $('scope-close').onclick = () => game.gameplay.closeScope();
  }

  update() {
    const { gameplay, spyglass, input } = this.game, { scope } = gameplay, power = Math.min(1, spyglass * 1.6);
    this.layer.style.opacity = String(power);
    this.bar.classList.toggle('on', !!scope && !gameplay.reading && !gameplay.glancing);
    this.bar.inert = !scope || gameplay.reading || gameplay.glancing;
    if (power < 0.01) return;
    if (scope) this.paint(scope.tool === 'loupe');
    if (!scope) return;
    const c = scope.subject, seen = !!c && gameplay.progress.bestiaire[c.kind] === 2;
    this.name.textContent = c ? (seen ? FAUNA[c.kind].name : FAUNA[c.kind].unknown) : scope.tool === 'loupe' ? 'Personne pour le moment.' : 'Glisse pour regarder, molette pour zoomer';
    this.draw.hidden = !c || seen;
    this.draw.querySelector('kbd')!.textContent = input.usingPad ? 'X' : 'E';
    this.bar.querySelector('#scope-close kbd')!.textContent = input.usingPad ? 'B' : 'R';
  }

  private paint(loupe: boolean) {
    const w = innerWidth, h = innerHeight, key = `${w}x${h}${loupe}`;
    if (key === this.painted) return;
    this.painted = key;
    this.glass.width = w;
    this.glass.height = h;
    const c = this.glass.getContext('2d')!, x = w / 2, y = h / 2, r = Math.min(w, h) * 0.42;
    let s = loupe ? 7 : 3;
    const rnd = () => ((s = (s * 16807) % 2147483647) % 10000) / 10000;
    // Autour : le tube sombre de la longue-vue, ou le monde flou derrière la loupe.
    c.fillStyle = loupe ? 'rgba(28,22,14,.72)' : '#14100b';
    c.beginPath();
    c.rect(0, 0, w, h);
    c.arc(x, y, r, 0, TAU, true);
    c.fill();

    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.clip();
    const edge = c.createRadialGradient(x, y, r * 0.62, x, y, r);
    edge.addColorStop(0, 'rgba(60,42,16,0)');
    edge.addColorStop(0.75, 'rgba(60,42,16,.22)');
    edge.addColorStop(1, 'rgba(20,14,6,.82)');
    c.fillStyle = edge;
    c.fillRect(0, 0, w, h);
    // Rayures fines, en tous sens : ce verre a beaucoup servi.
    c.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, t = rnd() * 6.283, l = r * (0.03 + rnd() * rnd() * 0.5);
      c.strokeStyle = `rgba(255,246,220,${0.05 + rnd() * 0.15})`;
      c.lineWidth = 0.5 + rnd() * 1.1;
      c.beginPath();
      c.moveTo(px, py);
      c.quadraticCurveTo(px + Math.cos(t + 0.2) * l * 0.5, py + Math.sin(t + 0.2) * l * 0.5, px + Math.cos(t) * l, py + Math.sin(t) * l);
      c.stroke();
    }
    // Un éclat au bord, des poussières, et une vieille trace de doigt.
    const ca = 2.4 + rnd();
    c.strokeStyle = 'rgba(255,250,232,.4)';
    for (let i = 0; i < 5; i++) {
      c.lineWidth = 1.2 - i * 0.15;
      c.beginPath();
      c.moveTo(x + Math.cos(ca) * r, y + Math.sin(ca) * r);
      const t = ca + Math.PI + (i - 2) * 0.34, l = r * (0.1 + rnd() * 0.13);
      c.lineTo(x + Math.cos(ca) * r + Math.cos(t) * l, y + Math.sin(ca) * r + Math.sin(t) * l);
      c.stroke();
    }
    for (let i = 0; i < 60; i++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r;
      c.fillStyle = rnd() < 0.6 ? `rgba(30,22,12,${0.12 + rnd() * 0.25})` : `rgba(255,248,226,${0.1 + rnd() * 0.2})`;
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.6 + rnd() * rnd() * 3.4, 0, TAU);
      c.fill();
    }
    c.save();
    c.translate(x + r * 0.46, y + r * 0.4);
    c.rotate(0.6);
    c.strokeStyle = 'rgba(255,244,214,.075)';
    c.lineWidth = r * 0.012;
    for (let i = 1; i < 8; i++) {
      c.beginPath();
      c.ellipse(0, 0, r * 0.026 * i, r * 0.038 * i, 0, 0.2, 5.9);
      c.stroke();
    }
    c.restore();
    // Reflet en croissant, doux sur les bords.
    c.filter = `blur(${Math.round(r * 0.018)}px)`;
    c.fillStyle = 'rgba(255,252,238,.2)';
    c.beginPath();
    c.arc(x, y, r * 0.93, Math.PI * 1.04, Math.PI * 1.5);
    c.arc(x + r * 0.09, y + r * 0.09, r * 0.93, Math.PI * 1.47, Math.PI * 1.07, true);
    c.fill();
    c.filter = 'none';
    c.restore();

    // La monture : laiton usé pour la longue-vue, bois noué pour la loupe.
    const wide = r * (loupe ? 0.085 : 0.05);
    if (loupe) {
      c.save();
      c.translate(x + Math.cos(0.95) * (r + wide * 0.5), y + Math.sin(0.95) * (r + wide * 0.5));
      c.rotate(0.95 - Math.PI / 2);
      const wood = c.createLinearGradient(-wide, 0, wide, 0);
      wood.addColorStop(0, '#5a4026');
      wood.addColorStop(0.4, '#9a7650');
      wood.addColorStop(1, '#4a331d');
      c.fillStyle = wood;
      c.fillRect(-wide * 0.85, 0, wide * 1.7, Math.max(w, h));
      c.fillStyle = '#c9ab6b';
      for (let i = 0; i < 5; i++) c.fillRect(-wide, wide * (0.35 + i * 0.32), wide * 2, wide * 0.2);
      c.restore();
    }
    const ring = c.createLinearGradient(x - r, y - r, x + r, y + r);
    for (const [at, color] of (loupe ? [[0, '#b08a5c'], [0.45, '#7a5a38'], [1, '#3f2c1a']] : [[0, '#d2aa62'], [0.35, '#8a6a34'], [0.6, '#b08a4a'], [1, '#4a3618']]) as [number, string][]) ring.addColorStop(at, color);
    c.strokeStyle = ring;
    c.lineWidth = wide;
    c.beginPath();
    c.arc(x, y, r + wide * 0.45, 0, TAU);
    c.stroke();
    c.strokeStyle = 'rgba(20,12,4,.65)';
    c.lineWidth = 2;
    for (const k of [-0.05, 0.95]) {
      c.beginPath();
      c.arc(x, y, r + wide * k, 0, TAU);
      c.stroke();
    }
  }
}
