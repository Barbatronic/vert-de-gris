/** Ce qui vient de se passer dans la partie, ligne par ligne. Gardé en mémoire seulement. */
const KEPT = 250;

class Chronicle {
  lines: string[] = [];
  /** Moment de la partie, tenu à jour par le jeu. */
  now = '';

  add(what: string) {
    this.lines.push(`${this.now} ${what}`);
    if (this.lines.length > KEPT) this.lines.splice(0, this.lines.length - KEPT);
  }
}

export const chronicle = new Chronicle();
