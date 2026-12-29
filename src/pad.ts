import type { Input } from '@shared/input';
import { paintPad } from './sketchbook';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Les pages du carnet, telles qu'elles sont nommées dans index.html (`data-leaf`). */
export type Leaf = 'depart' | 'pause' | 'niveau' | 'remplacer' | 'duo' | 'options' | 'image' | 'son' | 'commandes' | 'touches' | 'monde' | 'partie' | 'apropos' | 'essai' | 'essai-reglages' | 'essai-dialogues';

/**
 * Carnet à spirale des menus (idée de Barbatronic) : une page courte par sujet, et des boutons
 * qui tournent la page. La spirale est en haut, donc la page se lève et passe par-dessus.
 */
export class Pad {
  private box = $('pad');
  private path: Leaf[] = [];
  private leaves = new Map([...document.querySelectorAll<HTMLElement>('[data-leaf]')].map((el) => [el.dataset.leaf as Leaf, el]));
  private painted = '';
  private leaned = 0;
  /** Appelé quand on quitte la première page. */
  onLeave = () => {};

  constructor() {
    this.box.addEventListener('click', (e) => {
      const to = (e.target as HTMLElement).closest<HTMLElement>('[data-go]')?.dataset.go;
      if (to) this.go(to as Leaf);
    });
    $('pad-back').onclick = () => this.back();
    addEventListener('resize', () => this.path.length && this.paint());
  }

  /** Une page ouverte depuis la première. */
  get deep() {
    return this.path.length > 1;
  }

  get at(): Leaf | undefined {
    return this.path[this.path.length - 1];
  }

  /** Ouvre le carnet à une première page, et au besoin à une page plus loin. */
  open(...path: Leaf[]) {
    this.path = path;
    this.show();
  }

  go(leaf: Leaf) {
    this.path.push(leaf);
    this.show('next');
  }

  back() {
    if (!this.deep) return this.onLeave();
    const from = this.path.pop()!;
    this.show('back', from);
  }

  private show(turn?: 'next' | 'back', from?: Leaf) {
    const now = this.leaves.get(this.at!)!;
    for (const el of this.leaves.values()) el.hidden = el !== now;
    $('pad-back').hidden = !this.deep;
    $('status').textContent = '';
    $('pad-page').scrollTop = 0;
    this.box.dataset.at = this.at;
    this.paint();
    // Relire la largeur entre les deux classes relance l'animation, même si on va vite.
    this.box.classList.remove('next', 'back');
    if (turn) {
      void this.box.offsetWidth;
      this.box.classList.add(turn);
    }
    const last = from && now.querySelector<HTMLElement>(`[data-go=${from}]`);
    (last ?? this.stops()[0])?.focus({ preventScroll: true });
  }

  private stops() {
    return [...this.box.querySelectorAll<HTMLElement>('button, input, select')].filter((el) => el.offsetParent && !(el as HTMLButtonElement).disabled);
  }

  /** Flèches ou stick pour passer d'un bouton à l'autre, A pour choisir, B pour revenir. */
  listen(input: Input) {
    const lean = Math.abs(input.move.y) > 0.5 ? Math.sign(input.move.y) : 0;
    if (lean && lean !== this.leaned) {
      const stops = this.stops(), i = stops.indexOf(document.activeElement as HTMLElement);
      stops[(i + lean + stops.length) % stops.length]?.focus();
    }
    this.leaned = lean;
    // Au clavier, Entrée et Espace appuient déjà sur le bouton choisi.
    if (input.take('jump') && input.usingPad) (document.activeElement as HTMLElement | null)?.click();
    if (input.take('menu') || input.take('pause') || (input.take('sit') && input.usingPad)) this.back();
  }

  private paint() {
    const { offsetWidth: w, offsetHeight: h } = this.box;
    if (!w || `${w}x${h}` === this.painted) return;
    this.painted = `${w}x${h}`;
    paintPad($<HTMLCanvasElement>('pad-art'), $<HTMLCanvasElement>('pad-turn'), w, h);
  }
}
