import type { Game } from './game';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Pause : plus rien ne bouge, plus rien ne s'entend, et l'image pâlit comme un vieux papier. */
export class Pause {
  on = false;
  private layer = $('pause');
  private go = $<HTMLButtonElement>('pause-go');

  constructor(private game: Game, private options: () => void) {
    $('open-pause').onclick = () => this.toggle();
    this.go.onclick = () => this.set(false);
    $('pause-options').onclick = () => this.options();
    // Un clic à côté des boutons reprend aussi : c'est le geste qui vient tout seul.
    // Rien à renvoyer : un `false` ici empêcherait d'envoyer le code d'un ami.
    this.layer.onclick = (e) => {
      if (e.target === this.layer) this.set(false);
    };
    // Onglet quitté, téléphone rangé : la partie attend.
    document.addEventListener('visibilitychange', () => document.hidden && this.set(true));
  }

  toggle() {
    this.set(!this.on);
  }

  set(on: boolean) {
    const { game } = this;
    // L'écran de départ et le réveil ne se mettent pas en pause : rien n'a commencé.
    if (on === this.on || (on && !game.gameplay.awake)) return;
    this.on = on;
    document.body.classList.toggle('paused', on);
    this.layer.inert = !on;
    game.audio.halt(on);
    game.input.flush();
    if (on) this.go.focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur();
  }

  /** Une image de pause : on n'écoute plus que l'envie de reprendre. */
  wait(dt: number, busy: boolean) {
    const { input } = this.game;
    input.poll(dt);
    if (!busy && (input.take('pause') || input.take('menu') || input.take('sit') || input.take('jump'))) return this.set(false);
    if (!busy && input.take('options')) this.options();
    input.flush();
  }
}
