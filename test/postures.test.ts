import { describe, expect, it } from 'vitest';
import { Fidget, POSTURES, fits, type Support } from '../src/actors/postures';

describe('Façons de s\'asseoir', () => {
  it('ne joint jamais les mains', () => {
    for (const p of POSTURES) expect(p.hands[1].distanceTo(p.hands[0])).toBeGreaterThan(0.4);
  });

  it('même en passant d\'une pose à l\'autre', () => {
    for (const on of ['sol', 'banc'] as Support[]) {
      const f = new Fidget();
      f.settle(on);
      const seen = new Set<number>();
      let changes = 0, last = f.index;
      const before = [f.now.hands[0].clone(), f.now.hands[1].clone()];
      for (let i = 0; i < 1200 * 60; i++) {
        f.update(1 / 60, on, true);
        seen.add(f.index);
        if (f.index !== last) { changes++; last = f.index; }
        expect(f.now.hands[1].distanceTo(f.now.hands[0])).toBeGreaterThan(0.35);
        // Jamais de main qui saute d'un endroit à l'autre.
        for (const h of [0, 1] as const) { expect(f.now.hands[h].distanceTo(before[h])).toBeLessThan(0.04); before[h].copy(f.now.hands[h]); }
      }
      expect(changes).toBeGreaterThan(25);
      expect(changes).toBeLessThan(75);
      expect(seen.size).toBe(POSTURES.filter((p) => fits(p, on)).length);
    }
  });

  it('garde sa pose tant que ses mains travaillent', () => {
    const f = new Fidget(), at = (f.settle('banc'), f.index);
    for (let i = 0; i < 6000; i++) f.update(1 / 60, 'banc', false);
    expect(f.index).toBe(at);
  });
});
