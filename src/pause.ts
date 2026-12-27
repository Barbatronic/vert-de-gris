import type { Game } from './game';
import type { Leaf, Pad } from './pad';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Pause : plus rien ne bouge, plus rien ne s'entend, et l'image pâlit comme un vieux papier. */
export class Pause {
  on = false;
  private layer = $('pause');

  constructor(private game: Game, private pad: Pad) {
    $('open-pause').onclick = () => this.set(true);
    $('pause-go').onclick = () => this.set(false);
    // Un clic à côté du carnet reprend aussi : c'est le geste qui vient tout seul.
    // Rien à renvoyer : un `false` ici empêcherait d'envoyer le code d'un ami.
    this.layer.onclick = (e) => {
      if (e.target === this.layer && this.on) this.set(false);
    };
    // Onglet quitté, téléphone rangé : la partie attend.
    document.addEventListener('visibilitychange', () => document.hidden && this.set(true));
  }

  /** `to` : page à ouvrir tout de suite, par-dessus la première. */
  set(on: boolean, ...to: Leaf[]) {
    const { game } = this;
    // L'écran de départ et le réveil ne se mettent pas en pause : rien n'a commencé.
    if (on === this.on || (on && !game.gameplay.awake)) return;
    this.on = on;
    document.body.classList.toggle('paused', on);
    game.audio.halt(on);
    game.input.flush();
    if (on) {
      this.pad.onLeave = () => this.set(false);
      this.pad.open('pause', ...to);
    } else (document.activeElement as HTMLElement | null)?.blur();
  }
}
