import { clamp } from '@shared/math';
import { Sketch } from '@shared/sketch';
import type { Game } from './game';
import { INK as PAINT } from './sketchbook';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const INK = '#1d1914';
/** Durée de la tache, en secondes ; la scène apparaît un peu après l'encre. */
const SPREAD = 4.2, BEHIND = 0.17;
/** On retrouve sa partie plus vite qu'on ne se réveille la première fois. */
const RETURN = 1.8;
/** Retenu le temps d'un rechargement : la suite commence sans repasser par l'écran de départ. */
const NEXT = 'regain/suite';
export const skipStart = () => {
  try {
    sessionStorage.setItem(NEXT, '1');
  } catch {
    // Stockage refusé : on repassera par l'écran de départ, sans rien perdre.
  }
};
const skipping = () => {
  try {
    const next = sessionStorage.getItem(NEXT);
    sessionStorage.removeItem(NEXT);
    return !!next;
  } catch {
    return false;
  }
};

interface Drop { a: number; far: number; r: number; at: number; seed: number }

/** Écran de départ : le carnet des menus sur une page, puis une tache d'encre qui s'étale et laisse voir la scène en son cœur. */
export class Waking {
  private canvas = $<HTMLCanvasElement>('wake-ink');
  private c = this.canvas.getContext('2d')!;
  private time = -1;
  private drops: Drop[] = [];
  private page: HTMLCanvasElement | null = null;
  private spread = SPREAD;

  constructor(private game: Game, private onAwake: () => void) {
    const fresh = game.gameplay.progress.intro === 'reveil', skip = skipping();
    if (game.gameplay.visiting || (skip && !fresh)) return;
    if (!fresh) this.spread = RETURN;
    game.gameplay.awake = false;
    document.body.classList.add('waking');
    // Éclaboussures : la plupart près du bord, quelques-unes loin.
    for (let i = 0; i < 26; i++) this.drops.push({ a: Math.random() * 6.283, far: 0.16 + Math.random() ** 1.6 * 0.6, r: 0.006 + Math.random() ** 3 * 0.045, at: 0.03 + Math.random() * 0.3, seed: Math.random() * 9 });
    addEventListener('resize', () => this.time < 0 && this.paint(0));
    this.paint(0);
    if (skip) this.start();
  }

  /** Le carnet est ouvert et rien n'a commencé : le monde attend. */
  get waiting() {
    return !this.game.gameplay.awake && this.time < 0;
  }

  start() {
    if (this.time >= 0) return;
    this.time = 0;
    this.game.audio.start();
    this.game.audio.leaves();
    document.body.classList.add('inking');
  }

  update(dt: number) {
    if (this.game.gameplay.awake) return;
    if (this.time < 0) return;
    this.time += dt;
    this.paint(this.time / this.spread);
    if (this.time < this.spread) return;
    this.game.gameplay.awake = true;
    // Ce qui a été pressé pendant la tache ne le réveille pas.
    this.game.input.flush();
    this.onAwake();
    document.body.classList.remove('waking', 'inking');
  }

  private paint(t: number) {
    const { canvas, c } = this;
    // Demi-définition : l'encre bave un peu, et ça reste léger.
    const w = Math.ceil(innerWidth / 2), h = Math.ceil(innerHeight / 2);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      this.page = null;
    }
    // Une grande feuille, dont on ne voit pas les bords.
    if (!this.page) {
      this.page = document.createElement('canvas');
      const s = new Sketch(this.page, w + 80, h + 80, 61, 1), sheet = s.box(4, 4, w + 72, h + 72, 6, 1);
      s.paper(sheet, PAINT.paper);
      s.wash(sheet, PAINT.ochre, 0.45, 0.9);
      s.wash(s.circle(w * 0.16, h * 0.86, Math.min(w, h) * 0.2, 26), PAINT.sage, 0.34, 0.45);
      s.wash(s.circle(w * 0.95, h * 0.2, Math.min(w, h) * 0.15, 20), PAINT.sky, 0.4, 0.5);
      s.finish();
    }
    c.globalCompositeOperation = 'source-over';
    c.drawImage(this.page, -40, -40);
    if (t <= 0) return;
    const reach = Math.hypot(w, h) * 0.66;
    c.fillStyle = INK;
    this.blot(t, reach);
    c.globalCompositeOperation = 'destination-out';
    this.blot((t - BEHIND) / (1 - BEHIND), reach);
  }

  /** La tache à l'instant `t` : elle tombe vite, hésite, puis gagne toute la page. */
  private blot(t: number, reach: number) {
    if (t <= 0) return;
    const { canvas } = this, x = canvas.width / 2, y = canvas.height / 2;
    const k = clamp(t), size = reach * (0.24 * (1 - Math.exp(-k * 14)) + 1.05 * k ** 2.6);
    this.shape(x, y, size, 1.7, 0.2);
    for (const d of this.drops) {
      const grown = clamp((k - d.at) * 6);
      if (grown <= 0) continue;
      this.shape(x + Math.cos(d.a) * d.far * reach, y + Math.sin(d.a) * d.far * reach, reach * d.r * grown * (1 + k * 2.2), d.seed, 0.12);
    }
  }

  /** Contour irrégulier : de larges lobes, et de fines coulures qui dépassent. */
  private shape(x: number, y: number, r: number, seed: number, rough: number) {
    const { c } = this, n = r > 40 ? 520 : 40;
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const lobes = Math.sin(a * 3 + seed) * 0.5 + Math.sin(a * 5 - seed * 2.1) * 0.35 + Math.sin(a * 11 + seed * 3.7) * 0.16;
      const vein = r > 40 ? Math.pow(Math.max(0, Math.sin(a * 9 + seed * 5 + Math.sin(a * 4))), 20) * 0.4 + Math.pow(Math.max(0, Math.sin(a * 13 - seed + Math.sin(a * 3) * 2)), 34) * 0.6 + Math.sin(a * 23 + seed) * 0.05 + Math.sin(a * 41) * 0.025 : 0;
      const d = r * (1 + rough * (lobes + vein));
      if (i) c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
      else c.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    c.fill();
  }
}
