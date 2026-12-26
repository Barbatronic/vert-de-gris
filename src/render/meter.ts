/** Relevé de fluidité : une ligne dans le journal toutes les trente secondes de jeu, et l'état du moment pour le débogage. */
export interface Load { triangles: number; calls: number }

const EVERY = 30;

export class Meter {
  /** Dernière demi-seconde : images par seconde, calcul et envoi à la carte, en ms. */
  now = { fps: 60, rules: 0, draw: 0 };
  load: Load = { triangles: 0, calls: 0 };
  onReport: (line: string) => void = () => {};
  private short = { ms: 0, rules: 0, draw: 0, n: 0 };
  private long: number[] = [];
  private spent = { ms: 0, rules: 0, draw: 0, peak: 0 };

  /** `ms` : temps depuis l'image précédente. `rules` : le jeu lui-même. `draw` : préparation du rendu, côté processeur. */
  frame(ms: number, rules: number, draw: number, where: () => string) {
    // Onglet caché : ce temps-là ne dit rien.
    if (ms > 1000 || ms <= 0) return;
    const { short, spent } = this;
    short.ms += ms;
    short.rules += rules;
    short.draw += draw;
    if (++short.n && short.ms > 500) {
      this.now = { fps: (1000 * short.n) / short.ms, rules: short.rules / short.n, draw: short.draw / short.n };
      Object.assign(short, { ms: 0, rules: 0, draw: 0, n: 0 });
    }
    this.long.push(ms);
    spent.ms += ms;
    spent.rules += rules;
    spent.draw += draw;
    spent.peak = Math.max(spent.peak, rules);
    if (spent.ms < EVERY * 1000) return;
    const n = this.long.length, slow = [...this.long].sort((a, b) => b - a)[Math.floor(n * 0.01)];
    this.onReport(`${Math.round((1000 * n) / spent.ms)} images/s (au pire ${Math.round(1000 / slow)}), jeu ${(spent.rules / n).toFixed(1)} ms (pointe ${spent.peak.toFixed(0)}), rendu ${(spent.draw / n).toFixed(1)} ms, ${Math.round(this.load.triangles / 1000)} k triangles, ${this.load.calls} appels, ${where()}`);
    this.long = [];
    Object.assign(spent, { ms: 0, rules: 0, draw: 0, peak: 0 });
  }
}
