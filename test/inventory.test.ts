import { describe, expect, it } from 'vitest';
import { BAG_SLOTS, Bag, CHEST, CHEST_SLOTS, HAND, ITEMS, add, countOf, gather, move, newBag, shift, split, stow, useOne } from '../src/gameplay/inventory';

describe('malle', () => {
  it('empile les graines et sépare les pièces', () => {
    const bag = newBag();
    add(bag, 'graine', 66);
    add(bag, 'roue', 2);
    expect(bag.slice(0, 5)).toEqual([
      { item: 'graine', count: 64 }, { item: 'graine', count: 2 }, { item: 'roue', count: 1 }, { item: 'roue', count: 1 }, null,
    ]);
  });

  it('signale ce qui ne rentre plus, sans remplir la main', () => {
    const bag = newBag();
    expect(add(bag, 'roue', BAG_SLOTS + 3)).toBe(3);
    expect(bag[HAND]).toBeNull();
  });

  it('déplace, échange et regroupe sans rien perdre', () => {
    const bag = newBag();
    add(bag, 'graine', 67);
    add(bag, 'roue');
    move(bag, 2, HAND);
    expect(bag[HAND]).toEqual({ item: 'roue', count: 1 });
    move(bag, HAND, 0);
    expect(bag[0]?.item).toBe('roue');
    expect(bag[HAND]).toEqual({ item: 'graine', count: 64 });
    move(bag, HAND, 5);
    move(bag, 1, 5);
    expect(countOf(bag, 'graine')).toBe(67);
    move(bag, 3, 4);
    move(bag, 0, 0);
    expect(countOf(bag, 'roue')).toBe(1);
  });

  it('complète la pile en main, puis la malle', () => {
    const bag = newBag();
    expect(gather(bag, 'graine', 2)).toEqual({ inHand: 0, left: 0 });
    expect(bag[HAND]).toBeNull();
    bag[HAND] = { item: 'graine', count: 63 };
    expect(gather(bag, 'graine', 3)).toEqual({ inHand: 1, left: 0 });
    expect(bag[HAND]?.count).toBe(64);
    expect(bag[0]?.count).toBe(4);
    bag[HAND] = { item: 'roue', count: 1 };
    expect(gather(bag, 'graine', 1).inHand).toBe(0);
  });

  it('utilise la main avant la malle', () => {
    const bag = newBag();
    add(bag, 'graine', 64);
    add(bag, 'graine', 1);
    move(bag, 1, HAND);
    expect(useOne(bag, 'graine')).toBe(true);
    expect(bag[HAND]).toBeNull();
    expect(bag[0]?.count).toBe(64);
    expect(useOne(bag, 'bobine')).toBe(false);
    expect(split(bag, 0)?.count).toBe(64);
    expect(countOf(bag, 'graine')).toBe(0);
  });
});

it('compte en puissances de deux, comme un robot', () => {
  for (const { name, stack } of Object.values(ITEMS)) expect(Number.isInteger(Math.log2(stack)), name).toBe(true);
});

describe('grand coffre', () => {
  const chest = () => Array.from({ length: CHEST_SLOTS }, () => null) as Bag;

  it('échange avec la malle case par case', () => {
    const bag = newBag(), store = chest();
    add(bag, 'branche', 4);
    shift({ bag, index: 0 }, { bag: store, index: 5 });
    expect(bag[0]).toBeNull();
    expect(store[5]).toEqual({ item: 'branche', count: 4 });
    shift({ bag: store, index: 5 }, { bag, index: HAND });
    expect(bag[HAND]).toEqual({ item: 'branche', count: 4 });
    expect(bag).toHaveLength(HAND + 1);
    expect(store).toHaveLength(CHEST_SLOTS);
  });

  it('range une pile entière, et garde ce qui ne tient pas', () => {
    const bag = newBag(), store = chest();
    add(bag, 'fibre', 6);
    expect(stow(bag, store, 0)).toBe(0);
    expect(store[0]).toEqual({ item: 'fibre', count: 6 });
    add(bag, 'roue', 8);
    expect(stow(bag, store, CHEST)).toBe(6);
    expect(store[0]).toEqual({ item: 'fibre', count: 6 });
  });
});

describe('diviser une pile', () => {
  it('déplace le nombre voulu, et laisse le reste', () => {
    const bag = newBag();
    add(bag, 'graine', 5);
    expect(shift({ bag, index: 0 }, { bag, index: HAND }, 1)).toBe(true);
    expect([bag[0]?.count, bag[HAND]?.count]).toEqual([4, 1]);
    expect(shift({ bag, index: 0 }, { bag, index: HAND }, 2)).toBe(true);
    expect([bag[0]?.count, bag[HAND]?.count]).toEqual([2, 3]);
    expect(split(bag, 0, 1)).toEqual({ item: 'graine', count: 1 });
    expect(bag[0]).toEqual({ item: 'graine', count: 1 });
    expect(split(bag, 0)).toEqual({ item: 'graine', count: 1 });
    expect(bag[0]).toBeNull();
  });

  it('respecte ce que la case accepte, et ne perd jamais rien', () => {
    const bag = newBag(), lantern: Bag = [null], to = { bag: lantern, index: 0, max: 3, accepts: (item: string) => item === 'graine' };
    add(bag, 'graine', 5);
    add(bag, 'branche', 2);
    expect(shift({ bag, index: 1 }, to)).toBe(false);
    expect(shift({ bag, index: 0 }, to)).toBe(true);
    expect([bag[0]?.count, lantern[0]?.count]).toEqual([2, 3]);
    expect(shift({ bag, index: 0 }, to)).toBe(false);
    // La branche ne peut pas prendre la place des graines, même en échange.
    expect(shift(to, { bag, index: 1 })).toBe(false);
    // Une partie de pile ne chasse pas un autre objet.
    expect(shift({ bag, index: 0 }, { bag, index: 1 }, 1)).toBe(false);
    expect([bag[0]?.count, bag[1]?.count, lantern[0]?.count]).toEqual([2, 2, 3]);
  });
});
