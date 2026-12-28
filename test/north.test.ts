import { describe, expect, it } from 'vitest';
import { suits } from '../src/gameplay/eco';
import { completeProgress, newProgress } from '../src/gameplay/progress';
import { placeAt } from '../src/morning';
import { GIANTS, PONDS, PYLONS } from '../src/world/clearing';
import { GATE, NORTH, OUTER, galeAt, keepOut, northness, onRidge } from '../src/world/north';

describe('le Nord', () => {
  it('ne recouvre ni géant, ni mare, ni pylône', () => {
    for (const p of [...GIANTS, ...PONDS, ...PYLONS]) expect(northness(p.x, p.z)).toBeGreaterThan(OUTER + 0.1);
  });

  it('ne laisse entrer que par le passage, et seulement quand il est ouvert', () => {
    const walk = (x: number, open: boolean) => { const p = { x, z: -30 }; for (let i = 0; i < 400; i++) { p.z -= 0.1; keepOut(p, open); } return p; };
    expect(walk(GATE.x, true).z).toBeLessThan(-65);
    expect(walk(GATE.x + 1, true).z).toBeLessThan(-65);
    expect(walk(GATE.x, false).z).toBeCloseTo(GATE.z, 0);
    for (const x of [-20, -8, 12, 25]) { const p = walk(x, true); expect(onRidge(p.x, p.z)).toBe(false); expect(p.z).toBeGreaterThan(-60); }
  });

  it('son vent repousse même en courant, et ne se sent pas de loin', () => {
    expect(galeAt(GATE.x, -30)).toBe(0);
    expect(galeAt(30, -48)).toBe(0);
    const p = { x: GATE.x, z: -30 };
    for (let i = 0; i < 1200; i++) { const g = galeAt(p.x, p.z); p.z += (g * g * 7.6 - 5.9) / 60; }
    expect(p.z).toBeGreaterThan(-47.5);
    expect(p.z).toBeLessThan(-42);
  });

  it('rien n’y pousse, et les anciennes parties se dégagent devant la crête', () => {
    for (const kind of ['herbe', 'tolier', 'edelvis', 'veilleur'] as const) expect(suits(kind, NORTH.x, NORTH.z + 10)).toBe(0);
    const p = newProgress();
    p.eco.plants.push({ id: 9999, kind: 'tolier', x: 3, z: -70, g: 1, age: 1, wood: 1 });
    p.dropped.push({ item: 'cable', count: 1, x: 3, z: -70 });
    const q = completeProgress(p);
    expect(q.eco.plants.some((w) => w.id === 9999)).toBe(false);
    expect(northness(q.dropped[0].x, q.dropped[0].z)).toBeGreaterThan(OUTER);
    expect(q.dropped[0].z).toBeGreaterThan(-60);
  });

  it('a son nom', () => expect(placeAt(NORTH.x, NORTH.z)).toBe('nord'));
});
