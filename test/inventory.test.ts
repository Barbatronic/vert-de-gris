import { describe, expect, it } from 'vitest';
import { BAG_SLOTS, Bag, CHEST, CHEST_SLOTS, HAND, add, countOf, gather, move, newBag, removeAt, stow, transfer, useOne } from '../src/gameplay/inventory';

describe('malle', () => {
  it('empile les graines et sépare les pièces', () => {
    const bag = newBag();
    add(bag, 'graine', 11);
    add(bag, 'roue', 2);
    expect(bag.slice(0, 5)).toEqual([
      { item: 'graine', count: 9 }, { item: 'graine', count: 2 }, { item: 'roue', count: 1 }, { item: 'roue', count: 1 }, null,
    ]);
  });

  it('signale ce qui ne rentre plus, sans remplir la main', () => {
    const bag = newBag();
    expect(add(bag, 'roue', BAG_SLOTS + 3)).toBe(3);
    expect(bag[HAND]).toBeNull();
  });

  it('déplace, échange et regroupe sans rien perdre', () => {
    const bag = newBag();
    add(bag, 'graine', 12);
    add(bag, 'roue');
    move(bag, 2, HAND);
    expect(bag[HAND]).toEqual({ item: 'roue', count: 1 });
    move(bag, HAND, 0);
    expect(bag[0]?.item).toBe('roue');
    expect(bag[HAND]).toEqual({ item: 'graine', count: 9 });
    move(bag, HAND, 5);
    move(bag, 1, 5);
    expect(countOf(bag, 'graine')).toBe(12);
    move(bag, 3, 4);
    move(bag, 0, 0);
    expect(countOf(bag, 'roue')).toBe(1);
  });

  it('complète la pile en main, puis la malle', () => {
    const bag = newBag();
    expect(gather(bag, 'graine', 2)).toEqual({ inHand: 0, left: 0 });
    expect(bag[HAND]).toBeNull();
    bag[HAND] = { item: 'graine', count: 8 };
    expect(gather(bag, 'graine', 3)).toEqual({ inHand: 1, left: 0 });
    expect(bag[HAND]?.count).toBe(9);
    expect(bag[0]?.count).toBe(4);
    bag[HAND] = { item: 'roue', count: 1 };
    expect(gather(bag, 'graine', 1).inHand).toBe(0);
  });

  it('utilise la main avant la malle', () => {
    const bag = newBag();
    add(bag, 'graine', 9);
    add(bag, 'graine', 1);
    move(bag, 1, HAND);
    expect(useOne(bag, 'graine')).toBe(true);
    expect(bag[HAND]).toBeNull();
    expect(bag[0]?.count).toBe(9);
    expect(useOne(bag, 'bobine')).toBe(false);
    expect(removeAt(bag, 0)?.count).toBe(9);
    expect(countOf(bag, 'graine')).toBe(0);
  });
});

describe('grand coffre', () => {
  const chest = () => Array.from({ length: CHEST_SLOTS }, () => null) as Bag;

  it('échange avec la malle case par case', () => {
    const bag = newBag(), store = chest();
    add(bag, 'branche', 4);
    transfer(bag, store, 0, CHEST + 5);
    expect(bag[0]).toBeNull();
    expect(store[5]).toEqual({ item: 'branche', count: 4 });
    transfer(bag, store, CHEST + 5, HAND);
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
