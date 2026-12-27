import { describe, expect, it } from 'vitest';
import { Mornings } from '../src/morning';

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
