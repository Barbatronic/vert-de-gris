import type { Game } from './game';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** « Qui dessine ? » : le joueur, à la main, ou le personnage. */
export class Pencil {
  private layer = $('ask');
  private choices = [$<HTMLButtonElement>('ask-hand'), $<HTMLButtonElement>('ask-him')];
  private open = false;
  private moved = false;

  constructor(private game: Game) {
    this.choices[0].onclick = () => game.gameplay.answer('byHand');
    this.choices[1].onclick = () => game.gameplay.answer('byHim');
    // À côté : on renonce, la plante attendra.
    this.layer.addEventListener('pointerdown', (e) => e.target === this.layer && game.gameplay.answer(null));
    this.layer.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  update() {
    const { gameplay, input } = this.game, on = !!gameplay.ask;
    if (on !== this.open) {
      this.open = on;
      this.layer.classList.toggle('on', on);
      this.layer.inert = !on;
      if (on && !input.usingMouse) this.choices[0].focus();
      else if (!on) (document.activeElement as HTMLElement | null)?.blur();
      return;
    }
    if (!on) return;
    // Clavier et manette : gauche ou droite pour choisir, agir pour valider.
    const x = input.move.x, second = document.activeElement === this.choices[1];
    if (Math.abs(x) > 0.5 && !this.moved) this.choices[x > 0 ? 1 : 0].focus();
    this.moved = Math.abs(x) > 0.5;
    if (input.take('menu')) return gameplay.answer(null);
    if (input.take('act') || input.take('jump')) gameplay.answer(second ? 'byHim' : 'byHand');
    for (const button of ['bag', 'book', 'sit'] as const) input.take(button);
  }
}
