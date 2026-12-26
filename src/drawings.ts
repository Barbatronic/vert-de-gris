import { loadDrawing } from '@shared/scan';

/** Images déposées dans carnet/, nommées d'après l'objet ou la plante qu'elles représentent. */
const FILES = import.meta.glob<string>('../carnet/*.{png,jpg,jpeg,webp}', { eager: true, query: '?url', import: 'default' });

export async function personalDrawings<T extends string>(names: readonly T[], size: number): Promise<Partial<Record<T, string>>> {
  const own: Partial<Record<T, string>> = {};
  await Promise.all(Object.entries(FILES).map(async ([path, url]) => {
    const name = path.split('/').pop()!.replace(/\.\w+$/, '').toLowerCase() as T;
    if (!names.includes(name)) return;
    try {
      own[name] = await loadDrawing(url, size);
    } catch {
      console.warn(`Dessin illisible : ${path}`);
    }
  }));
  return own;
}

/** Logo dessiné à la main (carnet/logo.png), s'il existe : il remplace le titre automatique. */
export const logoFile: string | null = Object.entries(FILES).find(([path]) => /\/logo\.\w+$/.test(path))?.[1] ?? null;
