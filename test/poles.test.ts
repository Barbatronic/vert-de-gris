import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { GIANTS, PYLONS } from '../src/world/clearing';
import { insulatorOf, lampOf, shoulderOf } from '../src/world/poles';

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

  it('le dernier fil va jusqu\'au géant, sur l\'épaule tournée vers le poteau', () => {
    for (const g of GIANTS.slice(1)) {
      const p = PYLONS.find((q) => q.id === g.pylon)!, side = shoulderOf(g);
      const at = (s: number) => new Vector3(g.x + Math.cos(g.turn) * 2.55 * s, 0, g.z - Math.sin(g.turn) * 2.55 * s);
      expect(at(side).distanceTo(new Vector3(p.x, 0, p.z)), g.id).toBeLessThan(at(-side).distanceTo(new Vector3(p.x, 0, p.z)));
      const a = insulatorOf(p, 0), dx = at(side).x - a.x, dz = at(side).z - a.z, mast = insulatorOf(p, 0).lerp(lampOf(p, 0), 0.5);
      expect(Math.abs((mast.x - a.x) * dz - (mast.z - a.z) * dx) / Math.hypot(dx, dz), g.id).toBeGreaterThan(0.4);
    }
  });
});
