import type { Item } from './inventory';

/**
 * Les plantes du jeu. Ajouter une espèce = une entrée ici, sa forme dans
 * world/species-models.ts et sa graine dans inventory.ts.
 */
export interface SpeciesInfo {
  name: string;
  seed: Item;
  /** Portrait, lisible dès que la plante est dessinée. */
  habitat: string;
  /** Dehors : où elle pousse, et ce qu'elle apporte. Lisible dès le dessin. */
  wild: string;
  /** Dans la lanterne. Lisible après une cueillette. */
  lamp: string;
  /** Sur une butte. Lisible après une première récolte au champ. */
  use: string;
  /** Secondes pour mûrir, en bonne terre. */
  grow: number;
  /** Ce que la récolte rend à la lanterne, sur une bonne terre. */
  light: number;
  /** Effet de la récolte sur la terre : négatif, elle s'épuise ; positif, elle s'enrichit. */
  soil: number;
  /** Moment où elle pousse ; vide = toujours. */
  when?: 'jour' | 'nuit';
  /** Ne pousse bien qu'arrosée. */
  thirsty?: boolean;
  /** Garde l'humidité de tout le champ. */
  shade?: boolean;
  /** Blesse qui s'approche sans précaution. */
  thorns?: boolean;
}

export const SPECIES = {
  lueur: {
    name: 'Diodelle', seed: 'graine', grow: 75, light: 0.35, soil: -0.34,
    habitat: "On dirait une diode, plantée à l'envers. Diodelle ? Il me semble avoir entendu ça. Son ampoule s'allume quand elle est mûre, et je ne trouve pas les fils.",
    wild: "Vit près du géant. Elle fait revenir les premiers voltillons.",
    lamp: "La meilleure de toutes.",
    use: "Fatigue vite la terre. Il faut la laisser reposer ensuite.",
  },
  candeline: {
    name: 'Rondeline', seed: 'candeline', grow: 55, light: 0.05, soil: 0.35,
    habitat: "Des rondelles blanches, rangées en cercle. Personne ne les a serrées, et pourtant ça tient. Toujours par lots.",
    wild: "Attire les voltillons. Les oiseaux picorent ses graines.",
    lamp: "Presque rien.",
    use: "Laisse la terre bien plus riche qu'avant. À semer après les autres.",
  },
  braisette: {
    name: 'Bougiette', seed: 'braisette', grow: 42, light: 0.2, soil: -0.2, when: 'jour',
    habitat: "Orange comme une bougie qui chauffe. Elle se tourne vers le soleil toute seule, sans moteur. J'ai cherché.",
    wild: "La fleur que les voltillons préfèrent. Les oiseaux aiment ses graines.",
    lamp: "Une bonne lumière.",
    use: "La plus rapide, mais seulement le jour. Fatigue un peu la terre.",
  },
  songe: {
    name: 'Arquebleue', seed: 'songe', grow: 55, light: 0.27, soil: -0.1, when: 'nuit',
    habitat: "Le même bleu qu'un arc à souder, mais on peut la regarder sans masque. Le jour, elle baisse la tête : hors tension, sans doute.",
    wild: "Attire bien les voltillons. Demande une terre déjà bonne.",
    lamp: "Une belle lumière, juste après la diodelle.",
    use: "Ne pousse que la nuit. Fatigue à peine la terre.",
  },
  quenouille: {
    name: 'Équevouille', seed: 'quenouille', grow: 50, light: 0.14, soil: 0, thirsty: true,
    habitat: "Ça s'appelle une équevouille, ou presque. Un écouvillon monté sur tige, les pieds dans l'eau. À quoi ça peut bien servir de nettoyer l'étang ?",
    wild: "Seulement au bord de l'eau. Les oiseaux picorent ses graines.",
    lamp: "Une petite lumière.",
    use: "Boit beaucoup : sans pluie ni arrosage, elle végète. N'abîme pas la terre.",
  },
  crosse: {
    name: 'Ressougère', seed: 'crosse', grow: 65, light: 0, soil: 0.15, shade: true,
    habitat: "Un ressort, au pied des arbres. Il se détend un peu chaque jour. Je l'ai remonté du doigt : il a recommencé.",
    wild: "Seulement à l'ombre d'un arbre. Nourrit bien la terre autour.",
    lamp: "Rien du tout.",
    use: "Tant qu'elle est là, toutes les buttes gardent leur eau. Enrichit un peu la terre.",
  },
  ronce: {
    name: 'Barbelonce', seed: 'ronce', grow: 60, light: 0, soil: -0.1, thorns: true,
    habitat: "Du barbelé, sans clôture ni piquet. Il s'est posé tout seul, là où rien d'autre ne tient. Et il mord.",
    wild: "Tient presque dans la terre sèche, et la nourrit mieux que toutes les autres. Pique, sauf vers midi ou avec une pince.",
    lamp: "Rien du tout.",
    use: "Fatigue un peu la terre. Mieux vaut la semer dehors.",
  },
} as const satisfies Record<string, SpeciesInfo>;

export type Species = keyof typeof SPECIES;
export const SPECIES_NAMES = Object.keys(SPECIES) as Species[];
/** Graines que les oiseaux viennent picorer. */
export const BIRD_FOOD: readonly Species[] = ['candeline', 'braisette', 'quenouille', 'ronce'];
export const infoOf = (species: Species): SpeciesInfo => SPECIES[species];
export const speciesOfSeed = (item: Item | undefined): Species | null => SPECIES_NAMES.find((s) => SPECIES[s].seed === item) ?? null;
