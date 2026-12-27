import { ANIMALS, Animal, animalInfo } from './bestiary';

const NAMED = ANIMALS.map((animal) => ({ animal, name: new RegExp(`(^|[^\\p{L}])${animalInfo(animal).name.toLowerCase()}s?(?![\\p{L}])`, 'iu') }));

/**
 * Ce que le carnet peut dire aujourd'hui : on ne nomme pas une bête qu'il n'a jamais dessinée.
 * La phrase qui en parle s'écrit d'elle-même le jour où il la découvre.
 */
export function told(text: string, bestiaire: Partial<Record<Animal, number>>): string {
  const secret = NAMED.filter(({ animal }) => bestiaire[animal] !== 2);
  const kept = (text.match(/[^.!?…]+[.!?…]*\s*/g) ?? []).filter((sentence) => !secret.some(({ name }) => name.test(sentence))).join('').trim();
  return kept || "Quelqu'un vient souvent la voir. Je n'ai pas encore vu qui.";
}
