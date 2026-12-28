import { picturesOf } from './gameplay/intro';
import { LEVELS, Level, rulesOf } from './gameplay/level';
import type { Game } from './game';
import type { Pad } from './pad';
import { GameData, download, saves } from './settings';
import { stats } from './stats';
import type { Waking } from './waking';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Écran de départ : continuer, commencer une partie à son niveau, rejoindre un ami, régler le jeu. */
export class StartMenu {
  private level: Level = 'aventure';

  constructor(private game: Game, private pad: Pad, private waking: Waking, private begin: (data: GameData) => void) {
    const { progress } = game.gameplay, { waiting } = waking;
    // Tant que le géant ne l'a pas posé, il n'y a encore rien à retrouver ni à perdre.
    const begun = progress.intro !== 'reveil', label = LEVELS[progress.level ?? 'aventure'].label;
    $('go-on').hidden = !begun;
    $('go-on').onclick = () => {
      stats.count('partie/continuer');
      waking.start();
    };
    $('go-on-day').textContent = `Jour ${progress.day}, ${label}`;

    for (const [name, info] of Object.entries(LEVELS) as [Level, (typeof LEVELS)[Level]][]) {
      const card = document.createElement('button');
      card.type = 'button';
      card.dataset.level = name;
      card.append(Object.assign(document.createElement('strong'), { textContent: info.label }), Object.assign(document.createElement('span'), { textContent: info.text }));
      card.onclick = () => this.choose(name);
      $('levels').append(card);
    }
    $('replace-go').onclick = () => this.replace();
    $('replace-keep').onclick = () => void this.keep();
    if (waiting) pad.open('depart');
  }

  private choose(level: Level) {
    const { progress, awake } = this.game.gameplay;
    this.level = level;
    if (progress.intro === 'reveil' && !awake) {
      progress.level = level;
      Object.assign(progress.rules, rulesOf(level));
      stats.count(`niveau/${level}`);
      return this.waking.start();
    }
    $('replace-text').textContent = `Ta clairière du jour ${progress.day} sera remplacée par une partie neuve, en ${LEVELS[level].label}. On ne pourra pas revenir en arrière.`;
    this.pad.go('remplacer');
  }

  private replace() {
    stats.count(`niveau/${this.level}`);
    const fresh = saves.defaults();
    this.begin({ ...fresh, settings: this.game.data.settings, progress: { ...fresh.progress, level: this.level, rules: rulesOf(this.level) } });
  }

  private async keep() {
    const data = this.game.snapshot();
    // Une page intégrée dans un autre site n'a pas le droit de lancer un téléchargement.
    if (window.self === window.top) {
      await download(data, picturesOf(data.progress));
      return void ($('status').textContent = 'Copie téléchargée.');
    }
    try {
      await navigator.clipboard.writeText(saves.exportText(data));
      $('status').textContent = 'Partie copiée, sans les dessins.';
    } catch {
      $('status').textContent = 'Copie refusée par le navigateur.';
    }
  }
}
