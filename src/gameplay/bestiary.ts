/**
 * Le bestiaire, sans aucun affichage : qui existe, ce qu'il aime, et ce que le personnage en écrit.
 * Les fleurs appellent des insectes, chacune les siens ; les arbres et leurs fruits appellent des oiseaux.
 */
import type { Species } from './species';
import type { Tree } from './trees';

export type Family = 'insecte' | 'oiseau' | 'bete';
export interface AnimalInfo {
  family: Family;
  /** Fleurs ou arbre qui l'attirent. */
  likes: readonly (Species | Tree)[];
  /** Pour les articles : « une abobine », « un voltillon ». */
  female?: boolean;
  unknown: string;
  glimpse: string;
  want: string;
  /** Verre qu'il faut pour le dessiner. Sans : à l'œil nu, en s'approchant doucement. */
  tool?: 'loupe' | 'longuevue';
  name: string;
  portrait: string;
  role: string;
}

const FAR_BIRD = { tool: 'longuevue', unknown: 'Un oiseau ?', want: "Il faudrait pouvoir l'observer de loin." } as const;
const SMALL = { tool: 'loupe', unknown: 'Un insecte ?', want: 'Il faudrait pouvoir le regarder de tout près, sans le toucher.' } as const;

export const FAUNA = {
  luciole: {
    ...SMALL, family: 'insecte', likes: ['lueur'], female: true,
    glimpse: 'Un petit point clair, près des diodelles. Le jour, on le voit à peine.',
    name: 'Luciotte',
    portrait: "Une luciotte. Sa loupiote est à l'arrière, et elle l'allume quand elle veut. J'ai cherché l'interrupteur, elle m'a regardé de travers.",
    role: "Elle ne vit que pour les diodelles. Là où il y en a, elle est la première à revenir.",
  },
  papillon: {
    ...SMALL, family: 'insecte', likes: ['candeline', 'songe', 'lavrille', 'romarteau'],
    glimpse: "Quelque chose de léger, qui va de fleur en fleur. Je n'ai vu que du mouvement.",
    name: 'Voltillon',
    portrait: "Un voltillon. Le mot m'est revenu d'un coup. Quatre ailettes poudrées, une charnière minuscule au milieu, et pas la moindre pile.",
    role: "Il aime les rondelines et les arquebleues. Il transporte une poudre jaune de l'une à l'autre. Une livraison, je crois. Pour une lavrille, il traverse tout le pays.",
  },
  abeille: {
    ...SMALL, family: 'insecte', likes: ['braisette', 'ambrier', 'lavrille', 'bruyere', 'pissenlit'], female: true,
    glimpse: 'Ça vrombit, puis ça se pose. Une petite boule rayée.',
    name: 'Abobine',
    portrait: "Une abobine. Rayée comme un fil bien enroulé, et ronde au milieu. Elle vibre tellement que mes doigts la sentent avant de la voir.",
    role: "Les bougiettes, encore les bougiettes. Et les laitonniers, quand elle en trouve. Dans les lavrilles et les bruyécrous, elle en oublie de rentrer. Elle repart toujours plus lourde.",
  },
  libellule: {
    ...SMALL, family: 'insecte', likes: ['quenouille'], female: true,
    glimpse: "Un trait bleu, au-dessus de l'eau. Il s'arrête en l'air, puis il n'est plus là.",
    name: 'Libellame',
    portrait: "Une libellame. Quatre lames transparentes et un corps comme une aiguille. Elle tient en l'air sans bouger. Je n'ai pas compris comment.",
    role: "Elle reste près de l'étang et se pose sur les équevouilles, toujours face au vent.",
  },
  scarabee: {
    ...SMALL, family: 'insecte', likes: ['ronce', 'crosse'], female: true,
    glimpse: 'Un caillou brillant, qui marche. Puis qui vole, assez mal.',
    name: 'Scarabielle',
    portrait: "Une scarabielle. Un capot en deux moitiés, des ailes pliées dessous. Tout se range parfaitement. J'aimerais bien savoir faire ça.",
    role: "Elle vit au ras du sol, sous les barbelonces et les ressougères. Elle retourne la terre en passant.",
  },
  cigale: {
    ...SMALL, family: 'insecte', likes: ['tournevisol'],
    glimpse: "On l'entend avant de le voir. Il s'arrête dès qu'on approche.",
    name: 'Cigalvano',
    portrait: "Un cigalvano. Le dos doré à l'or fin, et deux petites membranes qui vibrent quand il fait chaud. Un transformateur, en plus joyeux.",
    role: "Il vit dans le sud, sur les tournevisols. Quand il se tait, c'est qu'un nuage arrive. La nuit, il se cache dans l'herbe, et on l'entend jusque chez nous.",
  },
  coccinelle: {
    ...SMALL, family: 'insecte', likes: ['coqueliclic', 'pissenlit'], female: true,
    glimpse: 'Une goutte rouge sur une fleur rouge. Elle a bougé.',
    name: 'Coccibille',
    portrait: "Une coccibille. Ronde, rouge, sept points noirs, tous à la même distance. Elle roule un peu avant de s'envoler.",
    role: "Elle vit dans l'ouest, sur les coqueliclics. Elle en fait le tour, puis elle passe au suivant. Très consciencieuse. Une dent-de-scie lui va aussi.",
  },
  phalene: {
    ...SMALL, family: 'insecte', likes: ['aigrette', 'chantournelle'],
    glimpse: 'Une ombre pâle, la nuit, qui tourne autour de la lanterne.',
    name: 'Phalampe',
    portrait: "Un phalampe. Gris comme de la cendre, avec deux ronds clairs sur les ailes. Il préfère ma lanterne à la lune.",
    role: "Il ne sort que la nuit, et va vers tout ce qui luit. Dans l'ouest, il tourne autour des filaigrettes. Dans la forêt de l'est, ce sont les chantournelles.",
  },
  oiseau: {
    ...FAR_BIRD, family: 'oiseau', likes: ['tolier', 'framboulon', 'olivis'],
    glimpse: 'Gris, avec une tache de rouille devant. Il picore au pied des arbres, puis il file.',
    name: 'Gorge-rouille',
    portrait: 'Le dos gris comme une vieille tôle, la gorge couleur de rouille. La sienne ne gratte pas. Il penche la tête avant de picorer.',
    role: "Il vit près des tôliers et mange leurs billottes. Il en laisse tomber en vol. Des arbres arrivent comme ça. Il aime aussi les framboulons. Une olivis, et il chante moins éraillé.",
  },
  pinson: {
    ...FAR_BIRD, family: 'oiseau', likes: ['ambrier', 'soudemure', 'epissure'],
    glimpse: 'Jaune et vif. Il descend du feuillage doré, et on ne les distingue plus.',
    name: 'Pinsonde',
    portrait: "Un pinsonde. Doré dessous, brun dessus, et un bec fin qui mesure tout ce qu'il touche.",
    role: "Il vit dans les laitonniers et boit leurs huilettes. Les soudemûres lui vont bien aussi. Il picore les épissures jusque dans l'herbe. Là où il chante, il y a du sucre.",
  },
  mesange: {
    ...FAR_BIRD, family: 'oiseau', likes: ['blancfut', 'myrtivet', 'argousier'], female: true,
    glimpse: "Toute petite, bleue et blanche. La tête en bas, je crois.",
    name: 'Mésancle',
    portrait: "Une mésancle. Une calotte bleue, les joues blanches. Elle s'accroche n'importe où, dans n'importe quel sens, et ça tient.",
    role: "Elle vit dans les chromeaux et ouvre leurs boîtelles d'un coup de bec. Elle picore les myrtivets sous les arbres. Dans un arcousier, elle se faufile entre les pointes.",
  },
  pic: {
    ...FAR_BIRD, family: 'oiseau', likes: ['veilleur'],
    glimpse: 'Noir et blanc, une tache rouge derrière la tête. Toc, toc, toc.',
    name: 'Pivolt',
    portrait: "Un pivolt. Il frappe le tronc à toute vitesse et n'a jamais mal à la tête. Une étincelle rouge sur la nuque.",
    role: "Il vit près des paratonniers. Il coince leurs écaillons dans l'écorce, et il tape.",
  },
  grenouille: {
    family: 'bete', tool: 'longuevue', likes: [], female: true,
    unknown: 'Une bête ?',
    glimpse: "Un plouf, puis des ronds dans l'eau. C'était assis au bord.",
    want: "Elle saute dès que j'approche de la mare. Il faudrait la regarder de loin.",
    name: 'Grenrouille',
    portrait: "Une grenrouille. Verte dessus, avec des plaques orange sur les cuisses. Ce n'est pas de la rouille, ou alors elle vit très bien avec.",
    role: "Elle reste au bord de l'eau, et sa langue part toute seule. Elle mange les insectes qui passent. S'il n'en passe plus, elle s'en va.",
  },
  poisson: {
    family: 'bete', likes: [],
    unknown: "Une ombre dans l'eau ?",
    glimpse: "Une forme longue, sous la surface. Elle a tourné sans faire de bruit.",
    want: "Il faudrait rester au bord sans bouger, et attendre qu'elle remonte.",
    name: 'Carpiston',
    portrait: "Un carpiston. Il avance d'un coup de queue, puis il se laisse glisser. Trois bandes claires au milieu du corps. Rien ne fuit.",
    role: "Il gobe les insectes à la surface, et parfois il saute pour les avoir. Il faut une mare bien vivante pour le nourrir.",
  },
  gerris: {
    family: 'bete', likes: [], female: true,
    unknown: 'Un insecte ?',
    glimpse: "Des petits ronds sur l'eau, l'un après l'autre. Personne au milieu.",
    want: "Il faudrait s'approcher du bord tout doucement.",
    name: 'Patincelle',
    portrait: "Une patincelle. Six pattes fines comme des fils, et elle marche sur l'eau. J'ai essayé avec mon doigt. Ça ne marche pas.",
    role: "Elle glisse d'un bord à l'autre et sent tout ce qui tombe à la surface. Quand il pleut, elle se cache.",
  },
  herisson: {
    family: 'bete', tool: 'longuevue', likes: ['framboulon', 'myrtivet', 'soudemure', 'argousier'],
    unknown: 'Une bête ?',
    glimpse: "Quelque chose de rond, qui trottine sous les arbres au soir. En me voyant courir, c'est devenu une boule.",
    want: "Il se met en boule dès qu'on approche. Il faudrait le regarder de loin.",
    name: 'Hérivis',
    portrait: "Un hérivis. Des pointes sur tout le dos, un museau mouillé. Quand il a peur, il se referme. Quand il a compris qu'on ne bouge pas, il ressort le nez.",
    role: "Il sort le soir et ramasse les baies tombées au pied des buissons. S'il y en a un chez nous, c'est qu'on y mange bien.",
  },
  ecureuil: {
    family: 'bete', tool: 'longuevue', likes: ['veilleur'],
    unknown: 'Une bête ?',
    glimpse: "Un éclair roux, au pied d'un tronc. Puis plus haut. Puis plus rien.",
    want: "Il est déjà en haut quand j'arrive. Il faudrait le regarder de loin.",
    name: 'Écroureuil',
    portrait: "Un écroureuil. Sa queue est plus grande que lui. Un contrepoids, sûrement. Il se redresse, il écoute, et il recommence.",
    role: "Il vit dans la forêt de l'est. Il enterre des écaillons partout et il oublie où. C'est lui qui replante les arbres, sans le savoir.",
  },
  hibou: {
    family: 'bete', likes: [],
    unknown: 'Deux lumières ?',
    glimpse: 'Deux ronds jaunes, en haut d\'un tronc cassé. Ils ont pivoté vers moi.',
    want: "Il faudrait revenir la nuit, et s'approcher sans courir.",
    name: 'Hiboulon',
    portrait: "Un hiboulon. Sa tête tourne cran par cran, presque jusqu'au tour complet. Pas un bruit quand il s'envole. J'aimerais qu'on m'explique.",
    role: "Il ne sort que la nuit et se pose sur les troncs cassés de la forêt. Il surveille tout, et il ne dit pas grand-chose.",
  },
  renard: {
    family: 'bete', likes: ['roulemelle'],
    unknown: 'Quelqu\'un nous suit ?',
    glimpse: "Une forme couleur de rouille, loin derrière. Quand je me retourne, elle s'assoit.",
    want: "Il faudrait s'asseoir et patienter. Ou tenir quelque chose qui sent bon.",
    name: 'Rouenard',
    portrait: "Un rouenard. Tout en rouille, sauf le bout de la queue. Il me regardait déjà avant que je le voie.",
    role: "Il nous suit dans la forêt, toujours à la même distance. Pour une roulemelle, il oublie d'être prudent.",
  },
  cerf: {
    family: 'bete', tool: 'longuevue', likes: [],
    unknown: 'Une grande ombre ?',
    glimpse: "Quelque chose de très haut, entre les troncs, dans la brume. J'ai cru que c'était une branche.",
    want: "Il faudrait le regarder de très loin, sans bouger. Il ne vient qu'à l'aube, au soir ou dans le brouillard.",
    name: 'Cervo',
    portrait: "Un cervo. Très haut, tout roux, avec deux branches sur la tête qui ne font jamais de feuilles. Il écoute avant de regarder, une oreille de chaque côté.",
    role: "Il ne traverse que les forêts qui vont bien. S'il est revenu, c'est que quelque chose est vraiment réparé.",
  },
} as const satisfies Record<string, AnimalInfo>;

export type Animal = keyof typeof FAUNA;
export const ANIMALS = Object.keys(FAUNA) as Animal[];
export const animalInfo = (a: Animal): AnimalInfo => FAUNA[a];
export const INSECTS = ANIMALS.filter((a) => FAUNA[a].family === 'insecte');
export const BIRDS = ANIMALS.filter((a) => FAUNA[a].family === 'oiseau');
export const likes = (a: Animal, kind: Species | Tree) => animalInfo(a).likes.includes(kind);
/** Les bêtes de la forêt de l'est. */
export const FOREST: readonly Animal[] = ['ecureuil', 'hibou', 'renard', 'cerf'];
/** L'oiseau de cet arbre ; pour des graines, c'est le gorge-rouille qui vient. */
export const birdOf = (kind: Species | Tree): Animal => BIRDS.find((b) => likes(b, kind)) ?? 'oiseau';
