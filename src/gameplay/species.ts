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
  /** Pour les articles : « un tournevisol ». */
  male?: boolean;
  /** Buisson : il garde sa place et donne des baies. La couleur est celle de leur jus. */
  juice?: string;
  /** Blesse qui s'approche sans précaution. */
  thorns?: boolean;
}

export const SPECIES = {
  lueur: {
    name: 'Diodelle', seed: 'graine', grow: 75, light: 0.35, soil: -0.34,
    habitat: "On dirait une diode, plantée à l'envers. Diodelle ? Il me semble avoir entendu ça. Son ampoule s'allume quand elle est mûre, et je ne trouve pas les fils.",
    wild: "Vit près du géant. Les luciottes sont les premières à revenir pour elle.",
    lamp: "La meilleure de toutes.",
    use: "Fatigue vite la terre. Il faut la laisser reposer ensuite.",
  },
  candeline: {
    name: 'Rondeline', seed: 'candeline', grow: 55, light: 0.05, soil: 0.35,
    habitat: "Des rondelles blanches, rangées en cercle. Personne ne les a serrées, et pourtant ça tient. Toujours par lots.",
    wild: "La préférée des voltillons.",
    lamp: "Presque rien.",
    use: "Laisse la terre bien plus riche qu'avant. À semer après les autres.",
  },
  braisette: {
    name: 'Bougiette', seed: 'braisette', grow: 42, light: 0.2, soil: -0.2, when: 'jour',
    habitat: "Orange comme une bougie qui chauffe. Elle se tourne vers le soleil toute seule, sans moteur. J'ai cherché.",
    wild: "Pleine de poudre sucrée. Les abobines ne vont presque que là.",
    lamp: "Une bonne lumière.",
    use: "La plus rapide, mais seulement le jour. Fatigue un peu la terre.",
  },
  songe: {
    name: 'Arquebleue', seed: 'songe', grow: 55, light: 0.27, soil: -0.1, when: 'nuit',
    habitat: "Le même bleu qu'un arc à souder, mais on peut la regarder sans masque. Le jour, elle baisse la tête : hors tension, sans doute.",
    wild: "Les voltillons y passent aussi. Demande une terre déjà bonne.",
    lamp: "Une belle lumière, juste après la diodelle.",
    use: "Ne pousse que la nuit. Fatigue à peine la terre.",
  },
  quenouille: {
    name: 'Équevouille', seed: 'quenouille', grow: 50, light: 0.14, soil: 0, thirsty: true,
    habitat: "Ça s'appelle une équevouille, ou presque. Un écouvillon monté sur tige, les pieds dans l'eau. À quoi ça peut bien servir de nettoyer l'étang ?",
    wild: "Dans tous les biomes, mais seulement au bord de l'eau. Les libellames s'y posent.",
    lamp: "Une petite lumière.",
    use: "Boit beaucoup : sans pluie ni arrosage, elle végète. N'abîme pas la terre.",
  },
  crosse: {
    name: 'Ressougère', seed: 'crosse', grow: 65, light: 0, soil: 0.15, shade: true,
    habitat: "Un ressort, au pied des arbres. Il se détend un peu chaque jour. Je l'ai remonté du doigt : il a recommencé.",
    wild: "Dans la forêt de l'est, à l'ombre d'un arbre. Nourrit bien la terre autour. Les scarabielles vivent dessous.",
    lamp: "Rien du tout.",
    use: "Tant qu'elle est là, toutes les buttes gardent leur eau. Enrichit un peu la terre.",
  },
  ronce: {
    name: 'Barbelonce', seed: 'ronce', grow: 60, light: 0, soil: -0.1, thorns: true,
    habitat: "Du barbelé, sans clôture ni piquet. Il s'est posé tout seul, là où rien d'autre ne tient. Et il mord.",
    wild: "Dans la forêt de l'est. Tient presque dans la terre sèche, et la nourrit mieux que toutes les autres. Les scarabielles s'y cachent. Pique, sauf vers midi ou avec une pince.",
    lamp: "Rien du tout.",
    use: "Fatigue un peu la terre. Mieux vaut la semer dehors.",
  },
  tournevisol: {
    name: 'Tournevisol', male: true, seed: 'tournevisol', grow: 58, light: 0.3, soil: -0.15, when: 'jour',
    habitat: "Une grande tête dorée qui suit le soleil, cran par cran. J'ai cherché le moteur. Il n'y a qu'une tige.",
    wild: "Ne pousse seule qu'autour du géant du sud. Elle appelle les cigalvanos, et il en vient de loin.",
    lamp: "Une belle lumière dorée.",
    use: "Ne pousse que le jour. Fatigue un peu la terre.",
  },
  epissure: {
    name: 'Épissure', seed: 'epissure', grow: 45, light: 0.1, soil: -0.2, when: 'jour',
    habitat: "Une tige, puis un épi tressé brin par brin, comme deux câbles qu'on relie. Quelqu'un en semait des champs entiers, ici.",
    wild: "Ne pousse seule qu'autour du géant du sud. Les pinsondes descendent pour son grain, dans l'herbe ou dans une mangeoire.",
    lamp: 'Presque rien. Ça sent le pain chaud.',
    use: "Pousse vite, mais seulement le jour. Fatigue un peu la terre.",
  },
  lavrille: {
    name: 'Lavrille', seed: 'lavrille', grow: 62, light: 0.12, soil: 0.05,
    habitat: "Des vrilles violettes, serrées en touffe. Elles tournent toutes dans le même sens. Mes doigts sentent bon jusqu'au soir.",
    wild: "Ne pousse seule qu'autour du géant du sud. Aucune fleur n'attire autant d'insectes. Les abobines et les voltillons en oublient les autres.",
    lamp: 'Une petite lumière mauve, qui sent bon.',
    use: "N'abîme pas la terre. Prends ton temps, elle prend le sien.",
  },
  romarteau: {
    name: 'Romarteau', male: true, seed: 'romarteau', grow: 66, light: 0.06, soil: 0.12,
    habitat: "Des tiges droites, couvertes de petites aiguilles bien plantées. Je l'ai frôlé. L'odeur est restée sur ma manche toute la journée.",
    wild: "Ne pousse seul qu'autour du géant du sud, même en terre presque sèche. Un brin en main, et mon odeur de métal disparaît : au pas, les bêtes me laissent approcher.",
    lamp: 'Presque rien. Mais ça sent très bon.',
    use: "Pousse lentement, et laisse la terre plus riche.",
  },
  coqueliclic: {
    name: 'Coqueliclic', male: true, seed: 'coqueliclic', grow: 38, light: 0.08, soil: 0.1,
    habitat: "Rouge comme un voyant d'alerte, mais tout va bien. Quand le vent passe, les capsules font clic. Clic.",
    wild: "Ne pousse seul qu'autour du géant de l'ouest. Le vent l'emporte loin : c'est lui qui couvre le plus vite. Il attire les coccibilles.",
    lamp: 'Presque rien.',
    use: "La plus rapide de toutes. Laisse la terre un peu plus riche.",
  },
  bruyere: {
    name: 'Bruyécrou', seed: 'bruyere', grow: 64, light: 0.04, soil: 0.1,
    habitat: "Un coussin mauve, couvert de tout petits écrous qui tintent quand on les frôle. J'en ai compté deux cents. Ils sont tous à la même taille.",
    wild: "Ne pousse qu'autour du géant de l'ouest, là où la terre est presque morte, et la prépare pour les autres. Les abobines y passent la journée.",
    lamp: 'Presque rien.',
    use: "Lente, mais elle enrichit un peu la terre.",
  },
  aigrette: {
    name: 'Filaigrette', seed: 'aigrette', grow: 52, light: 0.26, soil: -0.05,
    habitat: "Des houppes blanches au bout d'un fil. Avant l'orage, elles se dressent toutes d'un coup, et ça crépite un peu.",
    wild: "Ne pousse qu'autour du géant de l'ouest. Le vent emporte ses houppes très loin. La nuit, les phalampes la prennent pour une lampe.",
    lamp: 'Une bonne lumière, blanche et tranquille.',
    use: "Fatigue à peine la terre.",
  },
  pissenlit: {
    name: 'Dent-de-scie', seed: 'pissenlit', grow: 40, light: 0.1, soil: -0.05, when: 'jour',
    habitat: "Un petit soleil jaune sur des feuilles en lame de scie. Ça ne coupe pas, j'ai essayé. Quand elle a fini, elle devient une boule de poussière, et elle part.",
    wild: "Ne pousse qu'autour du géant de l'ouest. Un souffle, et elle va s'installer plus loin. Les coccibilles et les abobines l'aiment bien.",
    lamp: 'Une petite lumière.',
    use: "Pousse vite, mais seulement le jour.",
  },
  edelvis: {
    name: 'Édelvis', male: true, seed: 'edelvis', grow: 70, light: 0.22, soil: 0.05, when: 'nuit',
    habitat: "Une étoile de feutre gris, vissée au ras du sol. On ne la déviderait pas. Elle attend la nuit pour s'ouvrir.",
    wild: "Ne pousse seule qu'autour du géant de l'est. Tient dans une terre presque sèche et la nourrit bien. Les phalampes viennent la voir la nuit.",
    lamp: 'Une bonne lumière, un peu froide.',
    use: "Ne pousse que la nuit. N'abîme pas la terre.",
  },
  framboulon: {
    name: 'Framboulonnier', male: true, seed: 'framboulon', grow: 80, light: 0, soil: 0, juice: '#d8406a',
    habitat: "Un buisson couvert de petits boulons roses, un peu mous. Un quart de tour, et ils viennent.",
    wild: "Ses baies reviennent. Les gorge-rouilles s'y régalent. Trois buissons serrés font une haie : le vent sec ne passe plus.",
    lamp: 'Rien. Mais son jus fait un beau rose.',
    use: 'Trop grand. Une baie se plante en pleine terre.',
  },
  myrtivet: {
    name: 'Myrtivetier', male: true, seed: 'myrtivet', grow: 80, light: 0, soil: 0, juice: '#43529f',
    habitat: "Bas et rond, plein de têtes de rivet bleues. Personne ne les a posées. J'ai la langue bleue, paraît-il.",
    wild: "Dans l'ouest, à l'ombre d'un arbre. Les mésancles raffolent de ses baies. Trois buissons serrés coupent le vent.",
    lamp: 'Rien. Mais son jus fait un bleu de soir.',
    use: "Trop grand. Une baie se plante en pleine terre.",
  },
  soudemure: {
    name: 'Soudemûrier', male: true, seed: 'soudemure', grow: 80, light: 0, soil: 0, juice: '#5d2350', thorns: true,
    habitat: "Des petites gouttes noires, soudées ensemble. Du travail propre. Le vent, il s'en moque.",
    wild: "Dans la forêt de l'est, même en terre presque sèche : idéal pour une haie contre le vent. Les pinsondes aiment ses baies. Pique, sauf vers midi ou avec une pince.",
    lamp: 'Rien. Mais son jus est sombre comme de l\'encre.',
    use: 'Trop grand. Une baie se plante en pleine terre.',
  },
  argousier: {
    name: 'Arcousier', male: true, seed: 'argousier', grow: 80, light: 0, soil: 0, juice: '#d9772b', thorns: true,
    habitat: "Un buisson gris argent, plein de baies orange serrées comme des billes. Il a des pointes partout, et une étincelle au bout de chacune. Je crois.",
    wild: "Ne pousse qu'autour du géant de l'ouest, même en terre presque sèche. Trois buissons serrés, et le vent sec ne passe plus. Les mésancles se posent entre ses pointes. Pique, sauf vers midi ou avec une pince.",
    lamp: 'Rien. Mais son jus fait un bel orange.',
    use: 'Trop grand. Une baie se plante en pleine terre.',
  },
  olivis: {
    name: 'Olivisier', male: true, seed: 'olivis', grow: 80, light: 0, soil: 0, juice: '#7f8433',
    habitat: "Un arbre en miniature, gris argent, au tronc tout tordu. Ses fruits portent un petit filetage. J'en ai pressé un : de l'huile. Mon poignet ne grince plus.",
    wild: "Ne pousse seul qu'autour du géant du sud, même en terre presque sèche. Une olivis en main, et la rouille s'en va. Les gorge-rouilles aiment ses fruits.",
    lamp: 'Rien. Mais son jus fait un vert doré.',
    use: 'Trop grand. Une olivis se plante en pleine terre.',
  },
  aimanite: {
    name: 'Aimanite', seed: 'aimanite', grow: 60, light: 0, soil: 0,
    habitat: "Un chapeau rouge à points blancs, sur un pied tout droit. Elle tire un peu sur mes boutons. Mes vis aussi l'aiment bien.",
    wild: "Dans la forêt de l'est, sur les vieux arbres, après la pluie. Tiens-la en main : elle penche vers les câbles et les fusibles perdus.",
    lamp: 'Rien. Elle colle à la grille.',
    use: "N'en veut pas. Il lui faut le pied d'un arbre, même mort.",
  },
  roulemelle: {
    name: 'Roulemelle', seed: 'roulemelle', grow: 60, light: 0.12, soil: 0,
    habitat: "Un grand chapeau plat, avec des billes tout autour du bord. Je l'ai fait tourner. Elle ne s'est arrêtée qu'au bout d'une minute.",
    wild: "Dans la forêt de l'est, après la pluie. Son odeur porte loin. En main, elle attire le rouenard.",
    lamp: 'Une toute petite lumière.',
    use: "N'en veut pas. Il lui faut le pied d'un arbre, même mort.",
  },
  chantournelle: {
    name: 'Chantournelle', seed: 'chantournelle', grow: 60, light: 0.5, soil: 0,
    habitat: "Un cornet doré, tourné dans un seul copeau. Il est éclairé de l'intérieur. La nuit, on en voit de loin.",
    wild: "Dans la forêt de l'est, après la pluie. Elle luit toute la nuit au pied des troncs.",
    lamp: 'Une lumière chaude, plus forte que celle des diodelles.',
    use: "N'en veut pas. Il lui faut le pied d'un arbre, même mort.",
  },
} as const satisfies Record<string, SpeciesInfo>;

export type Species = keyof typeof SPECIES;
export const SPECIES_NAMES = Object.keys(SPECIES) as Species[];
export const infoOf = (species: Species): SpeciesInfo => SPECIES[species];
export const speciesOfSeed = (item: Item | undefined): Species | null => SPECIES_NAMES.find((s) => SPECIES[s].seed === item) ?? null;

/** Les buissons à baies : on cueille sans les arracher, et ils repartent. */
export const BUSHES = ['framboulon', 'myrtivet', 'soudemure', 'argousier', 'olivis'] as const satisfies readonly Species[];
export type Bush = (typeof BUSHES)[number];
export const isBush = (kind: string): kind is Bush => BUSHES.includes(kind as Bush);

/** Les champignons : ils sortent du bois après la pluie, vivent un jour ou deux, et nourrissent les arbres par en dessous. */
export const MUSHROOMS = ['aimanite', 'roulemelle', 'chantournelle'] as const satisfies readonly Species[];
export type Mushroom = (typeof MUSHROOMS)[number];
export const isMushroom = (kind: string): kind is Mushroom => MUSHROOMS.includes(kind as Mushroom);
/** En réserve : elles ne poussent plus nulle part, et l'herbier ne les attend plus. Qui les a déjà dessinées les garde (choix de Barbatronic). */
export const RETIRED: readonly Species[] = ['edelvis'];
/** Se cultive-t-elle sur une butte ? */
export const fitsBed = (kind: string) => !isBush(kind) && !isMushroom(kind);
