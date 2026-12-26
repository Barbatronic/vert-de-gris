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
  /** Sentiers usés. Le premier mène du sud jusqu'au géant ; tous suivent les pylônes. */
  roads: [
    [[-2, -2], [0, 1], [3.2, 7], [2.5, 16], [7, 26], [9, 40], [10.4, 57], [3.6, 70], [-3, 75]],
    [[-9, 3.5], [-19, 6.2], [-37, -0.4], [-50.6, -11.4], [-61, -24], [-69.5, -30.5]],
    [[3.2, 7], [12, 8.4], [18, 5.6], [34.4, -4.4], [50, -14.4], [63, -22.4], [71, -30]],
  ] as [number, number][][],
};

/** Roue à eau, entre la mare et le potager. L'eau y monte par `INLET` et redescend par `RILL`, le long des vieilles buttes. */
export const WHEEL = { x: 8.6, z: 6.2, turn: 0.12 };
export const INLET: readonly (readonly [number, number])[] = [[9.5, 2.6], [9.2, 4], [9.35, 5.4], [9.5, 6.2]];
export const RILL: readonly (readonly [number, number])[] = [[7.6, 6.2], [6.2, 6], [4.4, 6.15], [2.6, 6], [0.6, 6.3], [-1.6, 6.45], [-3.6, 6.2], [-5.2, 5.4]];
/** Distance à la rigole. */
export function toRill(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < RILL.length - 1; i++) {
    const [ax, az] = RILL[i], dx = RILL[i + 1][0] - ax, dz = RILL[i + 1][1] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** Un vieux pylône. `prev` : celui qui doit être rallumé avant, sinon aucun courant n'arrive. */
export interface Pylon { id: string; x: number; z: number; turn: number; lean: number; h: number; prev?: string }
export const PYLONS: readonly Pylon[] = [
  { id: 'pylone-camp', x: -15.6, z: -6.4, turn: 0.9, lean: 0.12, h: 5.2 },
  { id: 'pylone-est', x: 19, z: 4, turn: -0.5, lean: -0.2, h: 4.2 },
  { id: 'pylone-ouest', x: -21.5, z: 7.5, turn: 1.2, lean: 0.3, h: 3.4, prev: 'pylone-camp' },
  { id: 'pylone-sud-1', x: 5.4, z: 22.5, turn: 0.3, lean: 0.08, h: 4.6 },
  { id: 'pylone-sud-2', x: 11, z: 41, turn: -0.2, lean: -0.12, h: 4.9, prev: 'pylone-sud-1' },
  { id: 'pylone-sud-3', x: 12.4, z: 59, turn: 0.4, lean: 0.16, h: 4.4, prev: 'pylone-sud-2' },
  { id: 'pylone-sud-4', x: 5, z: 72, turn: 0.9, lean: -0.06, h: 5, prev: 'pylone-sud-3' },
  { id: 'pylone-ouest-1', x: -38, z: -2, turn: 0.7, lean: -0.1, h: 4.7, prev: 'pylone-ouest' },
  { id: 'pylone-ouest-2', x: -52, z: -13, turn: 1.1, lean: 0.14, h: 4.3, prev: 'pylone-ouest-1' },
  { id: 'pylone-ouest-3', x: -62.5, z: -26, turn: 0.6, lean: -0.05, h: 5, prev: 'pylone-ouest-2' },
  { id: 'pylone-est-1', x: 35, z: -6, turn: -0.4, lean: 0.1, h: 4.6, prev: 'pylone-est' },
  { id: 'pylone-est-2', x: 51, z: -16, turn: -0.8, lean: -0.15, h: 4.8, prev: 'pylone-est-1' },
  { id: 'pylone-est-3', x: 64, z: -24, turn: -0.5, lean: 0.07, h: 5, prev: 'pylone-est-2' },
];

/** Chaque géant veille sur un biome : un arbre qui domine, et une fleur qu'on ne trouve que là. */
export interface Giant { id: string; x: number; z: number; turn: number; tree: 'tolier' | 'ambrier' | 'blancfut' | 'veilleur'; flower?: 'tournevisol' | 'coqueliclic' | 'edelvis'; /** Pylône qui le réveille. */ pylon?: string; /** Teinte de sa peinture, et de l'herbe autour. */ paint: string; meadow: string }
export const GIANTS: readonly Giant[] = [
  { id: 'maison', ...CLEARING.sleeper, tree: 'tolier', paint: '#ffffff', meadow: '#59662a' },
  { id: 'sud', x: -6, z: 81, turn: 0.95, tree: 'ambrier', flower: 'tournevisol', pylon: 'pylone-sud-4', paint: '#ffe2a8', meadow: '#8f7b3c' },
  { id: 'ouest', x: -75, z: -34, turn: 1.05, tree: 'blancfut', flower: 'coqueliclic', pylon: 'pylone-ouest-3', paint: '#d4ecec', meadow: '#8c9a6c' },
  { id: 'est', x: 77, z: -34, turn: -0.95, tree: 'veilleur', flower: 'edelvis', pylon: 'pylone-est-3', paint: '#b9c3da', meadow: '#2c4a36' },
];

/** Une mare par biome. Celle de la maison a gardé son eau ; les autres sont des creux secs, tant que le vert n'est pas revenu autour. */
export interface Pond { id: string; x: number; z: number; r: number }
export const PONDS: readonly Pond[] = [
  { id: 'maison', ...CLEARING.pond },
  { id: 'sud', x: 12.5, z: 82, r: 4.6 },
  { id: 'ouest', x: -64, z: -45, r: 4.8 },
  { id: 'est', x: 65, z: -45, r: 4.6 },
];
export const pondAt = (x: number, z: number): Pond => PONDS.reduce((best, p) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z) ? p : best));

/** Le biome d'un endroit : celui du géant le plus proche. */
export const giantAt = (x: number, z: number): Giant =>
  GIANTS.reduce((best, g) => (Math.hypot(g.x - x, g.z - z) < Math.hypot(best.x - x, best.z - z) ? g : best));

/** Force du caractère d'un biome lointain : 0 à la maison et sur la route, 1 autour de son géant. */
export function biomeAt(x: number, z: number): { id: string; share: number } {
  const g = giantAt(x, z), d = Math.hypot(g.x - x, g.z - z);
  if (g.id === 'maison') return { id: g.id, share: 0 };
  const t = Math.min(1, Math.max(0, (46 - d) / 18));
  return { id: g.id, share: t * t * (3 - 2 * t) };
}
/** Le biome dont un endroit suit les règles ; loin des géants, celles de la maison. */
export const homeland = (x: number, z: number): string => {
  const { id, share } = biomeAt(x, z);
  return share > 0.12 ? id : 'maison';
};

/** Distance au sentier le plus proche. */
export function toRoad(x: number, z: number): number {
  let best = Infinity;
  for (const road of CLEARING.roads) for (let i = 0; i < road.length - 1; i++) {
    const [ax, az] = road[i], [bx, bz] = road[i + 1], dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** `top` : hauteur sur laquelle on peut monter ; sans elle, l'obstacle est un mur. */
export interface Obstacle { x: number; z: number; r: number; top?: number }
