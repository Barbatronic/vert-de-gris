import { describe, expect, it } from 'vitest';
import { Fidget, POSTURES, RISING, fits, peerAt, raise, stretchAt, type Support } from '../src/actors/postures';

describe('Façons de s\'asseoir', () => {
  it('ne joint jamais les mains', () => {
    for (const p of POSTURES) expect(p.hands[1].distanceTo(p.hands[0])).toBeGreaterThan(0.4);
  });

  it('même en passant d\'une pose à l\'autre', () => {
    for (const on of ['sol', 'banc'] as Support[]) {
      const f = new Fidget();
      f.settle(on);
      const seen = new Set<number>();
      let changes = 0, last = f.index, closest = 9, jump = 0;
      const before = [f.now.hands[0].clone(), f.now.hands[1].clone()];
      for (let i = 0; i < 9000 * 20; i++) {
        f.update(1 / 20, on, true);
        seen.add(f.index);
        if (f.index !== last) { changes++; last = f.index; }
        closest = Math.min(closest, f.now.hands[1].distanceTo(f.now.hands[0]));
        // Jamais de main qui saute d'un endroit à l'autre.
        for (const h of [0, 1] as const) { jump = Math.max(jump, f.now.hands[h].distanceTo(before[h])); before[h].copy(f.now.hands[h]); }
      }
      expect(closest).toBeGreaterThan(0.35);
      expect(jump).toBeLessThan(0.1);
      expect(changes).toBeGreaterThan(90);
      expect(changes).toBeLessThan(180);
      expect(seen.size).toBe(POSTURES.filter((p) => fits(p, on)).length);
    }
  });

  it('garde sa pose tant que ses mains travaillent', () => {
    const f = new Fidget(), at = (f.settle('banc'), f.index);
    for (let i = 0; i < 6000; i++) f.update(1 / 60, 'banc', false);
    expect(f.index).toBe(at);
  });

  it('s\'étire en grand, puis regarde des deux côtés, et finit les mains posées', () => {
    let high = 0, left = 0, right = 0;
    for (let t = 0; t <= RISING.end; t += 0.05) {
      const hands = ([0, 1] as const).map((i) => raise(POSTURES[1].hands[i].clone(), i, stretchAt(t)));
      high = Math.max(high, hands[0].y);
      expect(hands[1].distanceTo(hands[0])).toBeGreaterThan(0.4);
      left = Math.min(left, peerAt(t));
      right = Math.max(right, peerAt(t));
    }
    expect(high).toBeGreaterThan(1);
    expect(left).toBeLessThan(-0.4);
    expect(right).toBeGreaterThan(0.6);
    expect(stretchAt(0)).toBe(0);
    expect(stretchAt(RISING.end)).toBe(0);
  });
});
