import { describe, expect, it } from 'vitest';
import { COURSES, ENERGIES, PANELS, TURBINES, WORKS, allPower, canRestore, flows, nextAtDam, restore } from '../src/gameplay/energies';
import { add, countOf } from '../src/gameplay/inventory';
import { completeProgress, newProgress } from '../src/gameplay/progress';
import { GIANTS, PONDS, PYLONS, toRoad } from '../src/world/clearing';
import { DAM, LAKE, byDam, damHeight, fromDam, inDam } from '../src/world/dam-place';
import { Scenery } from '../src/world/scenery';
import { Terrain, WALK_RADIUS } from '../src/world/terrain';

describe('les trois énergies', () => {
  it('chaque réparation prend ce qu’elle demande, une seule fois', () => {
    const p = newProgress();
    expect(restore(p, 'panneau-1')).toBe(false);
    add(p.bag, 'fibre', 2);
    expect(restore(p, 'panneau-1')).toBe(true);
    expect(restore(p, 'panneau-1')).toBe(false);
    expect(countOf(p.bag, 'fibre')).toBe(1);
    add(p.bag, 'branche', 1);
    expect(canRestore(p, 'panneau-0')).toBe(false);
    add(p.bag, 'branche', 1);
    expect(restore(p, 'panneau-0')).toBe(true);
    expect(countOf(p.bag, 'branche')).toBe(0);
  });

  it('la brèche se bouche rang par rang, puis la vanne s’ouvre', () => {
    const p = newProgress();
    add(p.bag, 'branche', 12);
    expect(canRestore(p, 'vanne')).toBe(false);
    for (let i = 0; i < COURSES; i++) expect(restore(p, nextAtDam(p)!)).toBe(true);
    expect(countOf(p.bag, 'branche')).toBe(0);
    expect(flows(p, 'eau')).toBe(false);
    expect(restore(p, 'vanne')).toBe(true);
    expect(flows(p, 'eau')).toBe(true);
    expect(nextAtDam(p)).toBeNull();
  });

  it('le Nord demande les quatre géants et les trois énergies', () => {
    const p = newProgress();
    p.energy = ENERGIES.flatMap((e) => [...WORKS[e]]);
    expect(allPower(p)).toBe(false);
    p.eco.woken = ['sud', 'ouest', 'est'];
    expect(allPower(p)).toBe(true);
    p.energy.pop();
    expect(allPower(p)).toBe(false);
  });

  it('une ancienne partie part de zéro', () => {
    const { energy: _, ...old } = newProgress();
    expect(completeProgress(old as ReturnType<typeof newProgress>).energy).toEqual([]);
  });

  it('le décor a bien tous les panneaux et toutes les éoliennes', () => {
    const { relics } = new Scenery(new Terrain(5)), ids = relics.flatMap((r) => r.id ?? []);
    expect(ids.filter((id) => id.startsWith('panneau'))).toHaveLength(PANELS);
    expect([...ids].sort()).toEqual([...WORKS.soleil, ...WORKS.vent].sort());
    expect(TURBINES).toBe(8);
  });
});

describe('le barrage', () => {
  it('se tient dans le monde, à l’écart du géant, du pylône, de la mare et de la route', () => {
    expect(Math.hypot(DAM.x, DAM.z)).toBeLessThan(WALK_RADIUS - 6);
    for (const g of [...GIANTS, ...PYLONS]) expect(inDam(g.x, g.z, 4)).toBe(false);
    for (const p of PONDS) expect(damHeight(p.x, p.z, -2.3)).toBeCloseTo(-2.3, 1);
    expect(toRoad(DAM.x, DAM.z)).toBeGreaterThan(8);
  });

  it('les rives tiennent le lac plein, et on arrive au pied du mur à sec', () => {
    const t = new Terrain(5), at = (along: number, aside: number) => { const p = byDam(along, aside); return t.heightAt(p.x, p.z); };
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.283, along = LAKE.along + Math.cos(a) * 6.2, aside = Math.sin(a) * 5.6;
      if (along > 1) expect(at(along, aside)).toBeGreaterThan(LAKE.high);
    }
    expect(at(LAKE.along, 0)).toBeLessThan(LAKE.low);
    for (const s of [-3.1, 2.6]) expect(at(-2.4, s)).toBeGreaterThan(-0.4);
    const p = byDam(3, 2), q = fromDam(p.x, p.z);
    expect(q.along).toBeCloseTo(3, 1);
    expect(q.aside).toBeCloseTo(2, 1);
  });
});
