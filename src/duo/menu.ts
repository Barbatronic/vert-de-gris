import type { Game } from '../game';
import { isCode, readCode, spell, visitUrl } from './link';
import { Hosting } from './stroll';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** « Jouer à deux », dans la pause : donner son code, ou entrer celui d'un ami. */
export class DuoMenu {
  private host: Hosting | null = null;
  private text = $('duo-text');
  private usual = this.text.textContent!;

  constructor(private game: Game) {
    const panel = $('duo'), toggle = $('pause-duo');
    toggle.onclick = () => toggle.setAttribute('aria-expanded', String(!(panel.hidden = !panel.hidden)));
    $('duo-open').onclick = () => void this.open();
    $('duo-copy').onclick = () => void this.copy();
    $('duo-end').onclick = () => this.close();
    $<HTMLFormElement>('duo-join').onsubmit = (e) => {
      e.preventDefault();
      this.join($<HTMLInputElement>('duo-other').value);
    };
  }

  private say(words: string) {
    this.text.textContent = words;
  }

  /** Une page intégrée ailleurs, comme l'aperçu, n'a pas le droit de joindre l'extérieur. */
  private get boxed() {
    if (window.self === window.top) return false;
    this.say('Cela ne marche que sur le site du jeu, pas dans cet aperçu.');
    return true;
  }

  private async open() {
    const { game } = this, open = $('duo-open');
    if (game.gameplay.frozen) return this.say("D'abord, écoute le géant : tu pourras inviter quelqu'un juste après.");
    if (this.boxed) return;
    const host = new Hosting(game);
    open.hidden = true;
    this.say('Un instant…');
    try {
      await host.open();
    } catch {
      open.hidden = false;
      return this.say("Impossible d'avoir un code pour l'instant. Vérifie ta connexion et réessaie.");
    }
    this.host = game.stroll = host;
    $('duo-code').textContent = spell(host.code);
    $('duo-mine').hidden = false;
    const wait = "Donne ce code à ton ami. Il marche tant que ton jeu reste ouvert.";
    host.onChange = () => this.say(host.friend ? 'Ton ami est là ! Reprends pour vous promener.' : `Ton ami est reparti. ${wait}`);
    this.say(wait);
  }

  private async copy() {
    const copy = $('duo-copy');
    try {
      await navigator.clipboard.writeText(spell(this.host!.code));
      copy.textContent = 'Copié';
      setTimeout(() => (copy.textContent = 'Copier'), 2000);
    } catch {
      this.say('Copie refusée par le navigateur : note le code à la main.');
    }
  }

  private close() {
    this.host?.close();
    this.host = this.game.stroll = null;
    $('duo-mine').hidden = true;
    $('duo-open').hidden = false;
    this.say(this.usual);
  }

  /** La clairière de l'ami s'ouvre à côté ; la nôtre attend dans cet onglet. */
  private join(typed: string) {
    const code = readCode(typed);
    if (!isCode(code)) return this.say('Un code a six lettres ou chiffres, comme K7M 2QX.');
    if (code === this.host?.code) return this.say("C'est ton propre code : donne-le à ton ami.");
    if (this.boxed) return;
    this.say(window.open(visitUrl(code), '_blank') ? "La clairière de ton ami s'ouvre dans un autre onglet. La tienne t'attend ici." : 'Le navigateur a bloqué le nouvel onglet : autorise-le pour ce site, puis réessaie.');
  }
}
