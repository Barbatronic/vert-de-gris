import { GIANTS, biomeAt } from './world/clearing';

/** Le jour change à minuit, mais on l'annonce quand il se lève ; passé la matinée, c'est trop tard. */
const DAWN = 6, LATE = 11;
/** Durée de l'étiquette à l'écran, en secondes. */
const STAY = 5;
/** Le temps qu'elle s'efface. */
const FADE = 0.9;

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

/** Ce que dit l'étiquette en entrant dans un biome (idée de Barbatronic). */
export const PLACE_NAMES: Record<string, string> = {
  maison: 'Maison - La clairière', sud: 'Sud - Les vieux champs', ouest: 'Ouest - La plaine venteuse', est: 'Est - La forêt', nord: 'Nord - Les montagnes enneigées',
};
/** On est entré quand le biome a pris le dessus. La maison, elle, commence à cette distance de son géant. */
const INSIDE = 0.5, NEAR_HOME = 24;
const HOME = GIANTS.find((g) => g.id === 'maison')!;

/** Le biome où l'on est franchement, ou null entre deux. */
export function placeAt(x: number, z: number): string | null {
  const { id, share } = biomeAt(x, z);
  if (share > INSIDE) return id;
  return Math.hypot(x - HOME.x, z - HOME.z) < NEAR_HOME ? 'maison' : null;
}

/** Dit une fois où l'on entre. Tourner autour de la lisière ne le répète pas. */
export class Arrivals {
  constructor(private at: string | null) {}

  next(place: string | null, free: boolean): string | null {
    if (!place || place === this.at || !free) return null;
    this.at = place;
    return place;
  }
}

/** L'étiquette du matin et des lieux, en haut de l'écran. */
export class MorningTag {
  private el = document.getElementById('morning')!;
  private mornings: Mornings;
  private arrivals: Arrivals;
  private left = 0;
  private gone = FADE + 1;

  constructor(day: number, hour: number, at: { x: number; z: number }) {
    this.arrivals = new Arrivals(placeAt(at.x, at.z) ?? 'maison');
    this.mornings = new Mornings(day, hour);
  }

  update(dt: number, day: number, hour: number, at: { x: number; z: number }, free: boolean) {
    // L'une après l'autre : une étiquette attend que la précédente se soit effacée.
    this.gone += dt;
    const ready = free && this.left <= 0 && this.gone > FADE;
    const next = this.mornings.next(day, hour, ready), place = next === null ? this.arrivals.next(placeAt(at.x, at.z), ready) : null;
    if (next !== null || place) {
      this.el.textContent = place ? PLACE_NAMES[place] : `Jour ${next}`;
      this.left = STAY;
    }
    this.left = free ? Math.max(0, this.left - dt) : 0;
    if (this.left > 0) this.gone = 0;
    this.el.classList.toggle('on', this.left > 0);
  }
}
