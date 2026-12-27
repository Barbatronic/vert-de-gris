/**
 * Garde le jeu fluide : si les images tardent, il allège le rendu cran par cran.
 * Il ne remonte pas dans la même partie, pour ne pas faire clignoter l'image.
 */
export interface Step { /** Part des lignes de l'image. */ rows: number; /** Part des brins d'herbe. */ grass: number; /** Une ombre recalculée toutes les tant d'images. */ shadows: number }
export const STEPS: readonly Step[] = [
  { rows: 1, grass: 1, shadows: 2 },
  { rows: 0.9, grass: 0.75, shadows: 2 },
  { rows: 0.78, grass: 0.55, shadows: 2 },
  { rows: 0.66, grass: 0.4, shadows: 3 },
];
/** Au-delà de ce temps moyen par image (en ms), on est sous 45 images par seconde. */
const SLOW = 22, WINDOW = 120;

export class Steady {
  level = 0;
  /** Images par seconde, lissées : affichées par le débogage. */
  fps = 60;
  private sum = 0;
  private count = 0;
  private bad = 0;
  /** Les premières secondes compilent les matières : elles ne comptent pas. */
  private warm = 5;

  /** Vrai quand il faut appliquer un nouveau cran. */
  measure(ms: number, active: boolean): boolean {
    // Onglet caché ou menu ouvert : ce temps-là ne dit rien de la machine.
    if (ms > 400 || ms <= 0) return false;
    this.fps += (1000 / ms - this.fps) * 0.05;
    if (this.warm > 0) {
      this.warm -= ms / 1000;
      return false;
    }
    this.sum += ms;
    if (++this.count < WINDOW) return false;
    const mean = this.sum / this.count;
    this.sum = this.count = 0;
    this.bad = mean > SLOW ? this.bad + 1 : 0;
    // Deux mesures lentes d'affilée : ce n'est pas un hoquet.
    if (!active || this.bad < 2 || this.level >= STEPS.length - 1) return false;
    this.bad = 0;
    this.level++;
    return true;
  }
}
