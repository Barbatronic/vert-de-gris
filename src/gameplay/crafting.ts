import { Bag, Item, add, countOf, useOne } from './inventory';

/** Ce que le coffre sait fabriquer. Du bois tombé, des herbes sèches : rien de compliqué. */
export interface Recipe { makes: Item; needs: Partial<Record<Item, number>>; /** Temps de fabrication, assis. */ seconds: number }

export const RECIPES: readonly Recipe[] = [
  { makes: 'houe', needs: { branche: 2, fibre: 1 }, seconds: 7 },
  { makes: 'pince', needs: { branche: 2, fibre: 1 }, seconds: 6 },
  { makes: 'mangeoire', needs: { branche: 3, fibre: 1 }, seconds: 10 },
  { makes: 'gite', needs: { branche: 2, fibre: 2 }, seconds: 10 },
  // Le reste du travail, ce sont les insectes qui le font.
  { makes: 'couvercle', needs: { branche: 4, fibre: 2 }, seconds: 12 },
  { makes: 'toile', needs: { branche: 2, fibre: 6 }, seconds: 16 },
  // Une lentille près du géant : il faut commencer par l'un des deux. L'autre attend loin à l'ouest.
  { makes: 'loupe', needs: { lentille: 1, branche: 1, fibre: 1 }, seconds: 9 },
  { makes: 'longuevue', needs: { lentille: 1, branche: 2, fibre: 1 }, seconds: 12 },
];

export const needsOf = (recipe: Recipe) => Object.entries(recipe.needs) as [Item, number][];
/** `chest` : le grand coffre, quand on bricole au camp. */
export const canCraft = (bag: Bag, recipe: Recipe, chest: Bag = []) =>
  needsOf(recipe).every(([item, n]) => countOf(bag, item) + countOf(chest, item) >= n);

/** Reste-t-il une case pour l'objet fini ? */
export const hasRoom = (bag: Bag, recipe: Recipe, chest: Bag = []) => craft(copy(bag), recipe, copy(chest));

const copy = (bag: Bag): Bag => bag.map((s) => s && { ...s });

/** Se sert d'abord dans la malle, puis dans le grand coffre. L'objet fini suit le même ordre. */
export function craft(bag: Bag, recipe: Recipe, chest: Bag = []): boolean {
  if (!canCraft(bag, recipe, chest)) return false;
  // Essai sur une copie : si l'objet fini n'a pas de place, rien n'est consommé.
  const trial = copy(bag), store = copy(chest);
  for (const [item, n] of needsOf(recipe)) for (let i = 0; i < n; i++) useOne(countOf(trial, item) ? trial : store, item);
  if (add(trial, recipe.makes)) {
    const free = store.findIndex((s) => !s);
    if (free < 0) return false;
    store[free] = { item: recipe.makes, count: 1 };
  }
  trial.forEach((s, i) => (bag[i] = s));
  store.forEach((s, i) => (chest[i] = s));
  return true;
}
