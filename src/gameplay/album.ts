/** Les pages d'aquarelle du carnet. Le papier est compté, comme le reste. */

/** Nombre de pages du carnet. */
export const PAGES = 20;

export interface Page {
  /** Nom de l'image, rangée à part de la partie. */
  id: string;
  day: number;
  hour: number;
  sky: string;
  notes: string[];
  /** Anciennes parties seulement : image encore à ranger à part. */
  image?: string;
}

/** Ce que donnerait une nouvelle aquarelle : page blanche, page du jour repeinte, ou carnet plein. */
export function nextPage(album: readonly Page[], day: number): 'libre' | 'refaire' | 'plein' {
  if (album.some((p) => p.day === day)) return 'refaire';
  return album.length < PAGES ? 'libre' : 'plein';
}

/** Une seule page par jour : repeindre remplace celle du jour. */
export function keepPage(album: Page[], page: Page): boolean {
  const state = nextPage(album, page.day);
  if (state === 'plein') return false;
  if (state === 'refaire') album[album.findIndex((p) => p.day === page.day)] = page;
  else album.push(page);
  return true;
}

/** La toute première page ne s'arrache pas : on finit par s'y comparer. */
export const canTear = (album: readonly Page[], index: number) => index > 0 && index < album.length;

export function tearPage(album: Page[], index: number): boolean {
  if (!canTear(album, index)) return false;
  album.splice(index, 1);
  return true;
}
