import type { Item } from './inventory';

/** Espèces d'arbres de l'herbier. Une par biome : c'est elle qui dit, de loin, où l'on est. */
export const TREE_NAMES = ['tolier', 'ambrier', 'blancfut', 'veilleur'] as const;
export type Tree = (typeof TREE_NAMES)[number];

export interface TreeInfo { name: string; /** Fruit qu'on y cueille, et qui se replante. */ fruit: Item; portrait: string; /** Ce qu'il apporte, vivant. */ gives: string; /** Ce qu'on dit de ses fruits. */ wonder: string }

export const TREES: Record<Tree, TreeInfo> = {
  tolier: {
    name: 'Tôlier', fruit: 'billotte',
    portrait: "Sa tôle se soulève par plaques. Il faudrait la riveter, mais elle a l'air de se réparer seule. Ses bras les plus bas touchent presque l'herbe.",
    gives: "L'arbre de la clairière. Il nourrit la terre loin autour de lui. Les gorge-rouilles s'y perchent.",
    wonder: 'Ses fruits, les billottes, roulent toujours vers le bas. Plantée, une billotte donne un tôlier.',
  },
  ambrier: {
    name: 'Laitonnier', fruit: 'huilette',
    portrait: "Tout en copeaux de laiton. Ils ne ternissent pas, même après la pluie. Le soir, on dirait qu'il est allumé.",
    gives: "L'arbre du sud. Ses fleurs attirent plus d'insectes que toutes les autres. Les pinsondes nichent dedans.",
    wonder: 'Ses fruits, les huilettes, collent aux doigts et sentent le sucre. Il lui faut des insectes pour en faire beaucoup.',
  },
  blancfut: {
    name: 'Chromeau', fruit: 'boitelle',
    portrait: 'Lisse, pâle, froid sous la main : du chrome, à peine rayé. Il se plaît là où le sol a été remué, autrefois.',
    gives: "L'arbre de l'ouest. Il pousse plus vite que les autres, et le vent emporte ses graines très loin. Les mésancles s'y suspendent.",
    wonder: "Ses fruits, les boîtelles, s'ouvrent d'un coup de bec. Il en reste toujours une ou deux entières.",
  },
  veilleur: {
    name: 'Paratonnier', fruit: 'ecaillon',
    portrait: "Haut, sombre, tout droit. Il se tient au bord du vert et il attend l'orage. La poussière ne lui fait rien.",
    gives: "L'arbre de l'est. Il nourrit la terre loin autour de lui. Les pivolts frappent à son tronc.",
    wonder: 'Ses fruits, les écaillons, sont fermés tout en écailles. En terre, ils finissent par se décider.',
  },
};

export const isTree = (name: string): name is Tree => name in TREES;
export const treeOfFruit = (item: Item | undefined): Tree | null => TREE_NAMES.find((t) => TREES[t].fruit === item) ?? null;
