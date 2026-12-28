import { ANIMALS, Animal, animalInfo } from './bestiary';
import type { Progress } from './progress';
import { SPECIES, Species } from './species';
import { TREES, Tree, isTree } from './trees';

type Known = Pick<Progress, 'bestiaire' | 'herbier' | 'arbres'>;

const word = (...forms: string[]) => new RegExp(`(^|[^\\p{L}])(${forms.join('|')})[sx]?(?![\\p{L}])`, 'iu');
const NAMED = ANIMALS.map((animal) => ({ animal, name: word(animalInfo(animal).name) }));
/** Le fruit d'un buisson trahit le buisson : « framboulon » compte comme « framboulonnier ». */
const BERRIES: Partial<Record<Species, string>> = { framboulon: 'framboulon', myrtivet: 'myrtivet', soudemure: 'soudemûre', argousier: 'arcouse', olivis: 'olivis' };
const GROWN = ([...Object.entries(SPECIES), ...Object.entries(TREES)] as [Species | Tree, { name: string }][])
  .map(([kind, { name }]) => ({ kind, name: word(name, ...(BERRIES[kind as Species] ? [BERRIES[kind as Species]!] : [])) }));

const sentences = (text: string) => text.match(/[^.!?…]+[.!?…]*\s*/g) ?? [];

/**
 * Ce que l'herbier peut dire aujourd'hui : on ne nomme pas une bête qu'il n'a jamais dessinée.
 * La phrase qui en parle s'écrit d'elle-même le jour où il la découvre.
 */
export function told(text: string, { bestiaire }: Pick<Known, 'bestiaire'>): string {
  const secret = NAMED.filter(({ animal }) => bestiaire[animal] !== 2);
  const kept = sentences(text).filter((s) => !secret.some(({ name }) => name.test(s))).join('').trim();
  return kept || "Quelqu'un vient souvent la voir. Je n'ai pas encore vu qui.";
}

/** Ce qu'il écrit d'une bête tant qu'il ne connaît pas la plante qu'elle préfère. */
export const VAGUE: Partial<Record<Animal, string>> = {
  luciole: "Elle tourne toujours autour des mêmes petites lumières. Je ne sais pas encore ce que c'est.",
  papillon: "Il transporte une poudre jaune d'une fleur à l'autre. Une livraison, je crois. Il faudrait que je regarde ces fleurs de plus près.",
  abeille: "Elle revient toujours aux mêmes fleurs, et repart toujours plus lourde. Je ne les ai pas encore dessinées.",
  libellule: "Elle reste près de l'étang, posée sur de longues tiges, toujours face au vent.",
  scarabee: "Elle vit au ras du sol, là où c'est sombre et touffu. Elle retourne la terre en passant.",
  cigale: "Il vit dans le sud, sur de grandes fleurs que je n'ai pas encore dessinées. Quand il se tait, c'est qu'un nuage arrive.",
  coccinelle: "Elle vit dans l'ouest, sur des fleurs rouges comme elle. Elle en fait le tour, puis elle passe à la suivante. Très consciencieuse.",
  phalene: "Il ne sort que la nuit. Il va vers tout ce qui luit un peu, et je n'ai pas encore vu quoi.",
  oiseau: "Il vit toujours près des mêmes arbres et mange leurs fruits. Il en laisse tomber en vol. Des arbres arrivent comme ça.",
  pinson: "Il vit dans des arbres couleur de cuivre et boit leurs fruits. Là où il chante, il y a du sucre.",
  mesange: "Elle vit dans des arbres tout pâles et ouvre leurs fruits d'un coup de bec.",
  pic: "Il vit dans de grands arbres sombres. Il coince quelque chose dans l'écorce, et il tape.",
};

/** Même règle dans le bestiaire, pour les plantes et les arbres. */
export function toldOf(animal: Animal, { herbier, arbres }: Pick<Known, 'herbier' | 'arbres'>): string {
  const secret = GROWN.filter(({ kind }) => !(isTree(kind) ? arbres.includes(kind) : herbier[kind]));
  const hides = (s: string) => secret.some(({ name }) => name.test(s)), [first = '', ...rest] = sentences(animalInfo(animal).role);
  if (hides(first)) return VAGUE[animal] ?? animalInfo(animal).role;
  return [first, ...rest.filter((s) => !hides(s))].join('').trim();
}
