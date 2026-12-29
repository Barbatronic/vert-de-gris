/**
 * Statistiques du jeu, sur GoatCounter : des compteurs, sans cookie ni identifiant.
 * On ne parle qu'à l'adresse documentée (goatcounter.com/help/pixel), sans charger de script extérieur.
 * L'adresse de la page ne part jamais : elle peut contenir le code d'invitation d'un ami.
 */
const COUNTER = 'https://vert-de-gris.goatcounter.com/count';
/** Le vrai site seulement : ni l'aperçu, ni les essais, ni une copie du jeu ne comptent. */
const HOSTS = ['barbatronic.github.io', 'barbatronic.fr', 'www.barbatronic.fr'];
const KEY = 'regain/mesures';

/** Jours, puis minutes jouées, qui valent la peine d'être comptés. */
export const DAYS = [2, 3, 5, 10, 20, 50], MINUTES = [5, 15, 30, 60, 120];
/** On juge la fluidité sur une minute de jeu, après le chargement. */
const SETTLE = 10, SAMPLE = 60;

export const smoothness = (fps: number) => (fps < 20 ? 'moins-de-20' : fps < 30 ? '20-a-30' : fps < 45 ? '30-a-45' : '45-et-plus');

export function counterUrl(path: string, { event = true, from = '', screen = 0 } = {}): string {
  const query = new URLSearchParams({ p: path, t: event ? path : 'Vert-de-gris' });
  if (event) query.set('e', 'true');
  if (from) query.set('r', from);
  if (screen) query.set('s', String(screen));
  // Contre les caches, comme le fait le script d'origine.
  query.set('rnd', Math.random().toString(36).slice(2, 7));
  return `${COUNTER}?${query}`;
}

/** D'où l'on vient : le site et la page, jamais ce qui suit le « ? ». Rien si c'est de chez nous. */
export function origin(referrer: string, host: string): string {
  try {
    const { protocol, hostname, pathname } = new URL(referrer);
    return protocol.startsWith('http') && hostname !== host ? hostname + pathname : '';
  } catch {
    return '';
  }
}

export interface Moment { day: number; zone: string; simple: boolean }

/** Suit une partie image après image, et dit ce qu'il y a de nouveau à compter. */
export class Tally {
  private day: number | null = null;
  private played = 0;
  private frames = 0;
  private spent = 0;
  private measured = false;
  private zones = new Set(['maison']);

  /** `ms` : temps depuis l'image précédente. */
  frame(ms: number, now: Moment): string[] {
    const news: string[] = [];
    // Onglet caché ou retour de pause : ce temps-là n'est pas du jeu.
    if (ms <= 0 || ms > 1000) return news;
    const before = this.played / 60;
    this.played += ms / 1000;
    for (const m of MINUTES) if (before < m && this.played / 60 >= m) news.push(`temps/${m}-min`);
    if (!this.measured && this.played > SETTLE) {
      this.frames++;
      this.spent += ms / 1000;
      if (this.spent >= SAMPLE) {
        this.measured = true;
        news.push(`images/${now.simple ? 'simple' : 'complet'}/${smoothness(this.frames / this.spent)}`);
      }
    }
    if (this.day !== null && now.day > this.day) for (const d of DAYS) if (this.day < d && now.day >= d) news.push(`jour/${d}`);
    this.day = now.day;
    if (!this.zones.has(now.zone)) {
      this.zones.add(now.zone);
      news.push(`zone/${now.zone}`);
    }
    return news;
  }
}

class Stats {
  private tally = new Tally();
  /** Une partie d'essai ne dit rien des joueurs. */
  muted = false;

  /** Vrai sauf si le joueur a refusé. */
  get allowed() {
    try {
      return localStorage.getItem(KEY) !== 'non';
    } catch {
      return true;
    }
  }

  /** Faux si le navigateur refuse de retenir le choix. */
  allow(yes: boolean): boolean {
    try {
      if (yes) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, 'non');
      return true;
    } catch {
      return false;
    }
  }

  /** Ouverture du jeu, chez soi ou chez un ami. */
  visit(guest: boolean) {
    this.send(counterUrl(guest ? '/visite' : '/', { event: false, from: origin(document.referrer, location.hostname), screen: screen.width }));
  }

  count(name: string) {
    this.send(counterUrl(name));
  }

  play(ms: number, now: Moment) {
    for (const name of this.tally.frame(ms, now)) this.count(name);
  }

  private send(url: string) {
    // Un navigateur piloté par un programme n'est pas un joueur.
    if (this.muted || !HOSTS.includes(location.hostname) || navigator.webdriver || !this.allowed) return;
    try {
      navigator.sendBeacon(url);
    } catch {
      // Compteur injoignable ou bloqué : le jeu n'en a pas besoin.
    }
  }
}

export const stats = new Stats();
