import type { Game } from './game';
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
  private image = $<HTMLImageElement>('dialogue-image');
  private call = $('call');
  private talk: Talk | null = null;
  private line = 0;
  private shown = 0;
  private spoken = 0;

  constructor(private game: Game) {
    // Toucher n'importe où fait avancer, comme le bouton.
    this.layer.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).id !== 'dialogue-skip') this.advance();
    });
    this.layer.addEventListener('contextmenu', (e) => e.preventDefault());
    $('dialogue-skip').addEventListener('click', () => game.gameplay.hush(true));
    this.call.addEventListener('click', () => game.gameplay.hearGiant());
  }

  update(dt: number) {
    const { gameplay, input, audio } = this.game, { talk } = gameplay;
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
    // Une syllabe toutes les quelques lettres.
    if (now - this.spoken >= (talk.giant ? 5 : 4) && /\p{L}/u.test(full[now - 1] ?? '')) {
      this.spoken = now;
      if (talk.giant) {
        audio.groan();
        this.game.giantSpeaks();
      } else audio.babble();
    }
    this.layer.classList.toggle('done', now >= full.length);
    if (input.take('act') || input.take('jump')) this.advance();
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
    document.body.classList.toggle('cinema', !!talk?.giant);
    if (!talk) return;
    $('dialogue-who').textContent = talk.who;
    $('dialogue-skip').hidden = !talk.skippable;
    this.image.removeAttribute('src');
    if (talk.image) void pictures.url(talk.image).then((url) => url && this.talk === talk && (this.image.src = url));
    this.start(0);
  }

  private start(line: number) {
    this.line = line;
    this.shown = this.spoken = 0;
    const last = line === this.talk!.lines.length - 1;
    this.next.textContent = last ? 'Fermer' : 'Suivant';
    this.layer.classList.toggle('pictured', !!this.talk!.image && line < 2);
    this.layer.classList.remove('done');
    this.write(this.talk!.lines[line], 0);
  }

  /** La phrase entière est toujours en place, sa fin transparente : le cadre ne bouge pas pendant qu'elle s'écrit. */
  private write(full: string, count: number) {
    const rest = document.createElement('i');
    rest.textContent = full.slice(count);
    this.text.replaceChildren(full.slice(0, count), rest);
  }

  /** Finit la phrase en cours, sinon passe à la suivante. */
  private advance() {
    const { talk } = this;
    if (!talk) return;
    const full = talk.lines[this.line];
    if (this.shown < full.length) {
      this.shown = this.spoken = full.length;
      this.write(full, full.length);
    } else if (this.line < talk.lines.length - 1) this.start(this.line + 1);
    else this.game.gameplay.hush();
  }
}
