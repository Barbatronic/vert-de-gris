import { describe, expect, it } from 'vitest';
import { newProgress } from '../src/gameplay/progress';
import { chorusOf } from '../src/gameplay/chorus';

describe('Les bruits de la nature', () => {
  it('au début, presque rien : quelques feuilles, pas un oiseau, pas un cigalvano', () => {
    const { eco } = newProgress();
    for (const at of [{ x: 0, z: -4 }, { x: -12, z: 0 }, { x: 60, z: 20 }]) {
      const c = chorusOf(eco, at);
      expect(c.birds).toBe(0);
      expect(c.insects).toBeLessThan(0.02);
      expect(c.leaves).toBeLessThan(0.3);
    }
  });

  it('la prairie vivante bruit de partout, la terre sèche au loin beaucoup moins', () => {
    const { eco } = newProgress();
    eco.life = eco.life.map((_, i) => (i % 96 < 48 ? 0.8 : 0));
    eco.birds = 12;
    eco.insects = 40;
    const here = chorusOf(eco, { x: -40, z: 0 }), far = chorusOf(eco, { x: 60, z: 0 });
    expect(here.birds).toBeGreaterThan(0.9);
    expect(here.insects).toBeGreaterThan(0.9);
    expect(far.insects).toBe(0);
    expect(far.birds).toBeLessThan(0.4);
  });
});
