import { expect, it } from 'vitest';
import { RECIPES, canCraft, craft, lengthOf, rushOf } from '../src/gameplay/crafting';
import { BAG_SLOTS, Bag, HAND, add, countOf, newBag } from '../src/gameplay/inventory';

const recipe = (makes: string) => RECIPES.find((r) => r.makes === makes)!;

it('fabrique en consommant les bons matériaux', () => {
  const bag = newBag();
  add(bag, 'branche', 3);
  expect(craft(bag, recipe('pince'))).toBe(false);
  add(bag, 'fibre', 1);
  expect(craft(bag, recipe('pince'))).toBe(true);
  expect([countOf(bag, 'branche'), countOf(bag, 'fibre'), countOf(bag, 'pince')]).toEqual([1, 0, 1]);
});

it("une lentille, un seul outil : il en faut une autre pour le second", () => {
  const bag = newBag();
  add(bag, 'branche', 9);
  add(bag, 'fibre', 9);
  add(bag, 'lentille');
  expect(canCraft(bag, recipe('longuevue'))).toBe(true);
  expect(craft(bag, recipe('loupe'))).toBe(true);
  expect(canCraft(bag, recipe('longuevue'))).toBe(false);
});

it('ne consomme rien si la malle est pleine', () => {
  const bag = newBag();
  add(bag, 'branche', 9);
  add(bag, 'fibre', 9);
  add(bag, 'roue', BAG_SLOTS - 2);
  const before = JSON.stringify(bag);
  expect(craft(bag, recipe('pince'))).toBe(false);
  expect(JSON.stringify(bag)).toBe(before);
  expect(bag[HAND]).toBeNull();
});

it('au camp, puise dans le grand coffre ce qui manque à la malle', () => {
  const bag = newBag(), chest = [{ item: 'branche', count: 5 }, null] as Bag;
  add(bag, 'branche', 1);
  add(bag, 'fibre', 1);
  expect(canCraft(bag, recipe('mangeoire'))).toBe(false);
  expect(craft(bag, recipe('mangeoire'), chest)).toBe(true);
  expect(countOf(bag, 'branche')).toBe(0);
  expect(countOf(chest, 'branche')).toBe(3);
  expect(countOf(bag, 'mangeoire')).toBe(1);
});

it('malle pleine, l\'objet fini va dans le grand coffre', () => {
  const bag = newBag(), chest = [{ item: 'branche', count: 5 }, { item: 'fibre', count: 5 }, null] as Bag;
  add(bag, 'roue', BAG_SLOTS);
  expect(craft(bag, recipe('pince'), chest)).toBe(true);
  expect(chest[2]).toEqual({ item: 'pince', count: 1 });
});

it('le temps passe dehors selon ce qu\'on fabrique', () => {
  const DAY = 720;
  for (const r of RECIPES) {
    let hours = 0;
    for (let t = 0; t < r.seconds; t += 1 / 60) hours += (rushOf(r, t / r.seconds, DAY) * 24) / DAY / 60;
    expect(hours, r.makes).toBeGreaterThan(r.hours * 0.97);
    expect(hours, r.makes).toBeLessThan(r.hours * 1.12 + 0.1);
  }
  expect(lengthOf(recipe('pince'))).toBe('Une demi-heure');
  expect(lengthOf(recipe('toile'))).toBe('Cinq heures');
});
