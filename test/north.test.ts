import { describe, expect, it } from 'vitest';
import { FREEZE, chill, heaterAt } from '../src/gameplay/cold';
import { countKind, defaultRules, snowbloom, stepEco, suits, uproot } from '../src/gameplay/eco';
import { completeProgress, newProgress } from '../src/gameplay/progress';
import { placeAt } from '../src/morning';
import { GIANTS, PONDS, PYLONS } from '../src/world/clearing';
import { EDELVIS, GATE, HEATERS, INNER, LAST, NORTH, NORTH_POLES, OUTER, galeAt, keepOut, northness, onRidge } from '../src/world/north';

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
    for (const kind of ['herbe', 'tolier', 'lueur', 'veilleur'] as const) expect(suits(kind, NORTH.x, NORTH.z + 10)).toBe(0);
    const p = newProgress();
    p.eco.plants.push({ id: 9999, kind: 'tolier', x: 3, z: -70, g: 1, age: 1, wood: 1 });
    p.dropped.push({ item: 'cable', count: 1, x: 3, z: -70 });
    const q = completeProgress(p);
    expect(q.eco.plants.some((w) => w.id === 9999)).toBe(false);
    expect(northness(q.dropped[0].x, q.dropped[0].z)).toBeGreaterThan(OUTER);
    expect(q.dropped[0].z).toBeGreaterThan(-60);
  });

  it('on va de poêle en poêle sans geler, mais on gèle si on se perd', () => {
    // Le vent de face ralentit : environ deux mètres et demi par seconde.
    const walk = (from: { x: number; z: number }, to: { x: number; z: number }, cold: number) => {
      const long = Math.hypot(to.x - from.x, to.z - from.z), steps = Math.ceil((long / 2.4) * 20);
      let most = 0;
      for (let i = 0; i <= steps; i++) { cold = chill(cold, 0.05, from.x + ((to.x - from.x) * i) / steps, from.z + ((to.z - from.z) * i) / steps); most = Math.max(most, cold); }
      return { cold, most };
    };
    const way = [GATE, ...HEATERS, LAST];
    for (let i = 0; i + 2 < way.length; i++) expect(walk(way[i], way[i + 1], 0).most).toBeLessThan(0.6);
    // Sauter un poteau, en revanche, coûte cher.
    let cold = 0;
    for (let t = 0; t < FREEZE + 1; t += 0.05) cold = chill(cold, 0.05, 25, -96);
    expect(cold).toBe(1);
    for (let t = 0; t < 5; t += 0.05) cold = chill(cold, 0.05, HEATERS[1].x + 1.6, HEATERS[1].z);
    expect(cold).toBe(0);
    expect(chill(0.5, 1, 0, 0)).toBeLessThan(0.5);
    expect(heaterAt(HEATERS[2].x, HEATERS[2].z + 1.5).warmth).toBe(1);
  });

  it('les poteaux restent dans la cuvette, sans boucher le passage', () => {
    for (const p of HEATERS) expect(northness(p.x, p.z)).toBeLessThan(INNER - 0.05);
    expect(HEATERS).toHaveLength(5);
    expect(northness(LAST.x, LAST.z)).toBeLessThan(INNER);
    for (const p of NORTH_POLES.slice(0, 2)) {
      expect(northness(p.x, p.z)).toBeGreaterThan(OUTER);
      expect(Math.abs(p.x - GATE.x)).toBeGreaterThan(2);
    }
  });

  it('l’édelvis ne vit que là, sans terre, et revient', () => {
    const { eco } = newProgress(), rng = () => 0.3;
    snowbloom(eco, 0, () => 1);
    expect(countKind(eco, 'edelvis')).toBe(EDELVIS.length);
    for (const s of EDELVIS) expect(northness(s.x, s.z)).toBeLessThan(INNER - 0.02);
    for (let i = 0; i < 100; i++) stepEco(eco, 0.2, defaultRules(), rng);
    expect(countKind(eco, 'edelvis')).toBe(EDELVIS.length);
    uproot(eco, eco.plants.find((p) => p.kind === 'edelvis')!.id);
    snowbloom(eco, 0.1, () => 1);
    expect(countKind(eco, 'edelvis')).toBe(EDELVIS.length - 1);
    snowbloom(eco, 1, () => 0.1);
    expect(countKind(eco, 'edelvis')).toBe(EDELVIS.length);
    expect(completeProgress({ ...newProgress(), eco }).eco.plants.filter((p) => p.kind === 'edelvis')).toHaveLength(EDELVIS.length);
  });

  it('a son nom', () => expect(placeAt(NORTH.x, NORTH.z)).toBe('nord'));
});
