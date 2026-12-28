import { describe, expect, it } from 'vitest';
import { PYLONS } from '../src/world/clearing';
import { insulatorOf, lampOf } from '../src/world/poles';

const turn = (a: { x: number; z: number }, b: { x: number; z: number }, c: { x: number; z: number }) => Math.sign((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));

describe('poteaux', () => {
  it('les deux câbles ne se croisent jamais', () => {
    for (const p of PYLONS) {
      const from = PYLONS.find((q) => q.id === p.prev);
      if (!from) continue;
      const [a, b, c, d] = [insulatorOf(from, 0, -1), insulatorOf(p, 0, -1), insulatorOf(from, 0, 1), insulatorOf(p, 0, 1)];
      expect(turn(a, b, c) !== turn(a, b, d) && turn(c, d, a) !== turn(c, d, b), p.id).toBe(false);
    }
  });

  it('la lampe est au sommet, plus haut que les câbles', () => {
    for (const p of PYLONS) {
      const lamp = lampOf(p, 0);
      for (const side of [-1, 1]) expect(lamp.y).toBeGreaterThan(insulatorOf(p, 0, side).y);
      // Les deux penchants du poteau, 1 et 0,4 fois `lean`, s'ajoutent au plus : elle reste dans son axe.
      expect(Math.hypot(lamp.x - p.x, lamp.z - p.z)).toBeLessThan((p.h + 0.72) * Math.abs(p.lean) * 1.4 + 0.01);
    }
  });
});
