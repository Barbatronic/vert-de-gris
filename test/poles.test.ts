import { describe, expect, it } from 'vitest';
import { PYLONS } from '../src/world/clearing';
import { insulatorOf, lampOf } from '../src/world/poles';

describe('poteaux', () => {
  it('le câble tient d\'un côté, la lampe pend de l\'autre', () => {
    for (const p of PYLONS) {
      const wire = insulatorOf(p, 0), lamp = lampOf(p, 0);
      // Écart l'un de l'autre : la longueur des deux branches, jamais du même côté.
      expect(Math.hypot(wire.x - lamp.x, wire.z - lamp.z), p.id).toBeGreaterThan(1.7);
    }
  });

  it('la ligne ne traverse aucun poteau', () => {
    for (const p of PYLONS) {
      const from = PYLONS.find((q) => q.id === p.prev);
      if (!from) continue;
      const a = insulatorOf(from, 0), b = insulatorOf(p, 0), dx = b.x - a.x, dz = b.z - a.z, long = Math.hypot(dx, dz);
      for (const q of [from, p]) {
        // Le bois, à la hauteur du câble : entre l'isolateur et la lampe, car le poteau penche.
        const mast = insulatorOf(q, 0).lerp(lampOf(q, 0), 0.5);
        expect(Math.abs((mast.x - a.x) * dz - (mast.z - a.z) * dx) / long, `${from.id} vers ${p.id}`).toBeGreaterThan(0.4);
      }
    }
  });
});
