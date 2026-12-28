import { GIANTS } from '../src/world/clearing';
import { describe, expect, it } from 'vitest';
import { Arrivals, Mornings, PLACE_NAMES, placeAt } from '../src/morning';

describe('étiquette du matin', () => {
  it('annonce chaque nouveau jour une seule fois, au lever et pas à minuit', () => {
    const m = new Mornings(1, 10);
    expect(m.next(1, 23, true)).toBeNull();
    expect(m.next(2, 0.1, true)).toBeNull();
    expect(m.next(2, 6.01, true)).toBe(2);
    expect(m.next(2, 6.1, true)).toBeNull();
    expect(m.next(3, 7, true)).toBe(3);
  });

  it('ne répète pas le jour en cours quand on reprend sa partie', () => {
    expect(new Mornings(4, 8).next(4, 8.1, true)).toBeNull();
    expect(new Mornings(4, 3).next(4, 6.1, true)).toBe(4);
  });

  it("attend qu'on ait fini de lire, mais pas jusqu'à midi", () => {
    const m = new Mornings(1, 12);
    expect(m.next(2, 6.5, false)).toBeNull();
    expect(m.next(2, 8, true)).toBe(2);
    expect(m.next(3, 7, false)).toBeNull();
    expect(m.next(3, 12, true)).toBeNull();
    expect(m.next(3, 12.1, true)).toBeNull();
  });
});

describe('étiquette des biomes', () => {
  it('nomme chaque biome, et rien entre deux', () => {
    for (const g of GIANTS) {
      expect(placeAt(g.x + 5, g.z + 5)).toBe(g.id);
      expect(PLACE_NAMES[g.id]).toBeTruthy();
      if (g.id !== 'maison') expect(placeAt(g.x * 0.5, g.z * 0.5)).toBeNull();
    }
  });

  it("ne se répète pas à la lisière, et attend qu'on ait fini de lire", () => {
    const a = new Arrivals('maison');
    expect(a.next(null, true)).toBeNull();
    expect(a.next('est', false)).toBeNull();
    expect(a.next('est', true)).toBe('est');
    expect(a.next(null, true)).toBeNull();
    expect(a.next('est', true)).toBeNull();
    expect(a.next('maison', true)).toBe('maison');
  });
});
