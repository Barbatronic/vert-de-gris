/**
 * Ordre de dessin de ce qui est opaque : d'abord ce qui est devant, puis ce qu'il cache.
 * La carte graphique saute alors le calcul de tout ce qui est déjà recouvert. L'image est la même.
 */
export const ORDER = { objects: 0, grass: 1, ground: 2, sky: 3 } as const;
