/** Lieu dessiné à la main : la clairière du géant endormi. */
export const CLEARING = {
  start: { x: 0.8, z: 3.4 },
  sleeper: { x: -5, z: -7, turn: 0.5 },
  pond: { x: 13, z: -4, r: 6 },
  waterY: -0.95,
  /** Ancien potager : six buttes de terre et un arroseur en panne. */
  garden: { x: -5.2, z: 9.2, r: 3.1 },
  /** Pièces posées sur une caisse, dans un rond d'herbe rase. */
  crates: [[8.4, 11], [14.4, 5]] as [number, number][],
  /** Tête d'une machine éteinte, seule dans la terre sèche. */
  deadHead: { x: 24.5, z: 3.5, turn: -1.9 },
  /** Une autre, bien plus loin à l'ouest : il faut amener le vert jusqu'à elle. */
  farHead: { x: -31, z: 17, turn: 2.1 },
  /** Ancien campement, à la droite du géant, près du vieil arbre : on y voit le jardin, puis l'étang au loin. */
  tent: { x: -9.7, z: -1.3, turn: 1.32 },
  /** Sentier usé qui mène du sud jusqu'au géant. */
  path: [[9, 40], [7, 26], [2.5, 16], [3.2, 7], [0, 1], [-2, -2]] as [number, number][],
  /** Vestiges : x, z, orientation. */
  pylons: [[-15.6, -6.4, 0.9], [19, 4, -0.5], [-21.5, 7.5, 1.2]] as [number, number, number][],
};

/** `top` : hauteur sur laquelle on peut monter ; sans elle, l'obstacle est un mur. */
export interface Obstacle { x: number; z: number; r: number; top?: number }
