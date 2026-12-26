/** Espèces d'arbres de l'herbier. On les observe et on les dessine ; leurs fruits viendront plus tard. */
export const TREE_NAMES = ['tolier', 'ambrier', 'blancfut', 'veilleur'] as const;
export type Tree = (typeof TREE_NAMES)[number];

export interface TreeInfo { name: string; portrait: string; /** Ce qu'il apporte, vivant. */ gives: string; /** Ce qu'il reste à comprendre. */ wonder: string }

export const TREES: Record<Tree, TreeInfo> = {
  tolier: {
    name: 'Tôlier',
    portrait: "Sa tôle se soulève par plaques. Il faudrait la riveter, mais elle a l'air de se réparer seule. Ses bras les plus bas touchent presque l'herbe.",
    gives: "Nourrit la terre loin autour de lui. Les oiseaux s'y perchent, et sèment ses graines.",
    wonder: 'De petites billes vertes, tout en haut. Un roulement ? Elles ne sont pas prêtes.',
  },
  ambrier: {
    name: 'Laitonnier',
    portrait: "Tout en copeaux de laiton. Ils ne ternissent pas, même après la pluie. Le soir, on dirait qu'il est allumé.",
    gives: "Ses fleurs attirent plus de voltillons que toutes les autres. Les oiseaux s'y perchent.",
    wonder: 'Une huile épaisse coule du tronc. Elle sent le sucre. Quelque chose doit bien venir la chercher.',
  },
  blancfut: {
    name: 'Chromeau',
    portrait: 'Lisse, pâle, froid sous la main : du chrome, à peine rayé. Il se plaît là où le sol a été remué, autrefois.',
    gives: "Pousse plus vite que les autres arbres, et le vent emporte ses graines très loin. Les oiseaux s'y perchent.",
    wonder: "Des boîtiers vides à son pied, ouverts d'un coup de bec.",
  },
  veilleur: {
    name: 'Paratonnier',
    portrait: "Haut, sombre, tout droit. Il se tient au bord du vert et il attend l'orage. La poussière ne lui fait rien.",
    gives: "Nourrit la terre loin autour de lui, tout au bord du vert. Les oiseaux s'y perchent.",
    wonder: 'Des pièces fermées, tout en écailles. Il faudrait peut-être une bonne chaleur pour les ouvrir.',
  },
};

export const isTree = (name: string): name is Tree => name in TREES;
