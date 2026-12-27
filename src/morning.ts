/** Le jour change à minuit, mais on l'annonce quand il se lève ; passé la matinée, c'est trop tard. */
const DAWN = 6, LATE = 11;
/** Durée de l'étiquette à l'écran, en secondes. */
const STAY = 5;

/** « Jour 12 » : dit une fois quel jour se lève. */
export class Mornings {
  private told: number;

  constructor(day: number, hour: number) {
    this.told = hour < DAWN ? day - 1 : day;
  }

  /** Le jour à annoncer maintenant, ou null. `free` : rien d'autre n'occupe l'écran, sinon l'annonce attend. */
  next(day: number, hour: number, free: boolean): number | null {
    if (day <= this.told || hour < DAWN) return null;
    if (hour < LATE && !free) return null;
    this.told = day;
    return hour < LATE ? day : null;
  }
}

/** L'étiquette du matin, en haut de l'écran. */
export class MorningTag {
  private el = document.getElementById('morning')!;
  private mornings: Mornings;
  private left = 0;

  constructor(day: number, hour: number) {
    this.mornings = new Mornings(day, hour);
  }

  update(dt: number, day: number, hour: number, free: boolean) {
    const next = this.mornings.next(day, hour, free);
    if (next !== null) {
      this.el.textContent = `Jour ${next}`;
      this.left = STAY;
    }
    this.left = free ? Math.max(0, this.left - dt) : 0;
    this.el.classList.toggle('on', this.left > 0);
  }
}
