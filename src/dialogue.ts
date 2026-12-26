import type { Game } from './game';
import type { Species } from './gameplay/species';
import type { Talk } from './gameplay/gameplay';
import { pictures } from './settings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** Lettres par seconde ; le géant parle plus lentement que la malle. */
const PACE = { giant: 26, trunk: 42 };

/** Paroles en bas de l'écran : le texte s'écrit, puis attend « Suivant ». */
export class Dialogue {
  private layer = $('dialogue');
  private text = $('dialogue-text');
  private next = $<HTMLButtonElement>('dialogue-next');
  private choice = $<HTMLButtonElement>('dialogue-choice');
  private image = $<HTMLImageElement>('dialogue-image');
  private call = $('call');
  private talk: Talk | null = null;
  private line = 0;
  private shown = 0;

  constructor(private game: Game) {
    // Toucher n'importe où fait avancer, comme le bouton.
    this.layer.addEventListener('click', (e) => {
      if (!['dialogue-skip', 'dialogue-choice'].includes((e.target as HTMLElement).id)) this.advance((e.target as HTMLElement).id === 'dialogue-next');
    });
    this.layer.addEventListener('contextmenu', (e) => e.preventDefault());
    $('dialogue-skip').addEventListener('click', () => game.gameplay.hush(true));
    this.choice.addEventListener('click', () => game.gameplay.choose());
    this.call.addEventListener('click', () => game.approachGiant());
  }

  update(dt: number) {
    const { gameplay, input } = this.game, { talk } = gameplay;
    const call = this.game.callOnScreen();
    this.call.classList.toggle('on', !!call);
    if (call) {
      this.call.style.left = `${call.x * 100}%`;
      this.call.style.top = `${call.y * 100}%`;
    }
    if (talk !== this.talk) this.open(talk);
    if (!talk) return;
    const full = talk.lines[this.line], before = Math.floor(this.shown);
    this.shown = Math.min(full.length, this.shown + dt * (talk.giant ? PACE.giant : PACE.trunk) * (/[….!?]/.test(full[before - 1] ?? '') ? 0.18 : 1));
    const now = Math.floor(this.shown);
    if (now !== before) this.write(full, now);
    this.layer.classList.toggle('done', now >= full.length);
    // Deux réponses possibles : gauche ou droite pour passer de l'une à l'autre.
    const { x } = input.move;
    if (!this.choice.hidden && Math.abs(x) > 0.5) (x < 0 ? this.choice : this.next).focus();
    if (input.take('act') || input.take('jump')) {
      if (!this.choice.hidden && document.activeElement === this.choice) gameplay.choose();
      else this.advance(document.activeElement === this.next);
    }
    input.take('menu');
    input.take('bag');
    input.take('book');
    input.take('sit');
  }

  private open(talk: Talk | null) {
    this.talk = talk;
    this.layer.classList.toggle('on', !!talk);
    this.layer.classList.toggle('giant', !!talk?.giant);
    this.layer.inert = !talk;
    this.layer.classList.toggle('decide', !!talk?.refuse);
    document.body.classList.toggle('cinema', !!talk?.giant || !!talk?.focus);
    if (!talk) return (document.activeElement as HTMLElement | null)?.blur();
    $('dialogue-who').textContent = talk.who;
    $('dialogue-skip').hidden = !talk.skippable;
    this.image.removeAttribute('src');
    // « plante:… » : la planche du personnage ; sinon, un dessin du joueur.
    if (talk.image?.startsWith('plante:')) this.image.src = this.game.drawPlant(talk.image.slice(7) as Species).color;
    else if (talk.image) void pictures.url(talk.image).then((url) => url && this.talk === talk && (this.image.src = url));
    this.start(0);
  }

  private start(line: number) {
    this.line = line;
    this.shown = 0;
    const last = line === this.talk!.lines.length - 1;
    this.choice.hidden = !last || !this.talk!.choice;
    this.choice.textContent = this.talk!.choice?.label ?? '';
    this.next.textContent = last ? this.talk!.refuse ?? 'Fermer' : 'Suivant';
    this.layer.classList.toggle('pictured', !!this.talk!.image && line < 2);
    this.layer.classList.remove('done');
    this.write(this.talk!.lines[line], 0);
    // Pas de voix : seulement son poids qui bouge, au début de chaque bulle.
    if (this.talk!.giant) this.game.giantStirs();
  }

  /** La phrase entière est toujours en place, sa fin transparente : le cadre ne bouge pas pendant qu'elle s'écrit. */
  private write(full: string, count: number) {
    const rest = document.createElement('i');
    rest.textContent = full.slice(count);
    this.text.replaceChildren(full.slice(0, count), rest);
  }

  /** Finit la phrase en cours, sinon passe à la suivante. */
  private advance(sure = true) {
    const { talk } = this;
    if (!talk) return;
    const full = talk.lines[this.line];
    if (this.shown < full.length) {
      this.shown = full.length;
      this.write(full, full.length);
    } else if (this.line < talk.lines.length - 1) this.start(this.line + 1);
    else if (sure || !talk.refuse) this.game.gameplay.hush();
  }
}
