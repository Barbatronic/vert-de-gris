import { describe, expect, it } from 'vitest';
import { createRng } from '@shared/rng';
import { BANDS, cellOf, thirstOf, countKind, inBand, breakBranch, branchesLeft, defaultRules, isTreeKind, lifeAt, newEco, sowAt, stepEco } from '../src/gameplay/eco';
import { Scenario, simulate } from '../src/gameplay/eco-lab';

const play = (scenario: Scenario, days = 20, seed?: number) => {
  let last;
  for (const run of simulate(defaultRules(), scenario, days, seed)) last = run;
  return last!.samples;
};

describe('prairie', () => {
  it('commence presque vide : une poignée de survivantes, un seul arbre vivant', () => {
    const eco = newEco(createRng(1));
    expect(eco.plants.filter((p) => !isTreeKind(p.kind)).length).toBeLessThan(14);
    expect(eco.plants.filter((p) => isTreeKind(p.kind) && !p.dead)).toHaveLength(1);
  });

  it('refuse une graine en terre stérile, sans la prendre', () => {
    const eco = newEco(createRng(1)), many = eco.plants.length;
    expect(lifeAt(eco, 40, 40)).toBeLessThan(0.05);
    expect(sowAt(eco, 'songe', 40, 40)).toBe('sec');
    expect(eco.plants).toHaveLength(many);
  });

  it("un joueur attentif fait mieux que l'absence, un joueur gourmand vide tout", () => {
    const alone = play('rien', 10).at(-1)!, greed = play('cueilleur', 10).at(-1)!;
    // D'un tirage à l'autre, l'écart va de 1,2 à 1,7 fois, pour 1,5 en moyenne (mesuré sur 32) : on juge sur plusieurs parties.
    const area = (scenario: Scenario) => [7, 8, 9, 10, 11, 12].reduce((sum, seed) => sum + play(scenario, 10, seed).at(-1)!.area, 0);
    expect(area('jardinier')).toBeGreaterThan(area('rien') * 1.35);
    expect(greed.plants).toBeLessThan(alone.plants / 2);
  }, 60000);

  it('des diodelles semées sur une bonne terre durent, même si on ne fait plus rien', () => {
    let before = 0, after = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const eco = newEco(createRng(seed)), rng = createRng(seed), rules = defaultRules();
      for (const [x, z] of [[-3, 2], [-1, 3], [-2, 0], [0, 2], [-4, 3], [-3, 0.5]]) sowAt(eco, 'lueur', x, z);
      before += countKind(eco, 'lueur');
      for (let d = 0; d < 20; d += 0.04) stepEco(eco, 0.04, rules, rng);
      after += countKind(eco, 'lueur');
    }
    expect(after).toBeGreaterThan(before * 0.75);
    expect(after).toBeLessThan(before * 4);
  }, 60000);

  it('une fleur sur une terre qui sèche le montre avant de disparaître', () => {
    const eco = newEco(createRng(3)), flower = eco.plants.find((p) => p.kind === 'lueur')!;
    expect(thirstOf(eco, flower)).toBe(0);
    const k = cellOf(flower.x, flower.z);
    eco.life[k] = 0.2;
    expect(thirstOf(eco, flower)).toBeGreaterThan(0.3);
    expect(thirstOf(eco, flower)).toBeLessThan(1);
    eco.life[k] = 0.05;
    expect(thirstOf(eco, flower)).toBe(1);
  });

  it('les espèces nouvelles viennent une par une, dans leur bande', () => {
    const arrivals: { kind: string; day: number }[] = [];
    let day = 0, eco;
    for (const run of simulate(defaultRules(), 'jardinier', 24)) {
      day++;
      eco = run.eco;
      for (const [kind] of BANDS) if (eco.met!.includes(kind) && !arrivals.some((a) => a.kind === kind)) arrivals.push({ kind, day });
    }
    expect(arrivals.map((a) => a.kind)).toEqual(BANDS.slice(0, arrivals.length).map(([kind]) => kind));
    expect(arrivals.length).toBeGreaterThan(2);
    expect(arrivals.length).toBeLessThan(8);
    expect(new Set(arrivals.map((a) => a.day)).size).toBe(arrivals.length);
    expect(inBand('candeline', -1.6, 1.6)).toBe(false);
    expect(inBand('lueur', -1.6, 1.6)).toBe(true);
  }, 60000);

  it("casser toutes les branches finit par tuer l'arbre", () => {
    const rules = defaultRules(), eco = newEco(createRng(1)), tree = eco.plants.find((p) => isTreeKind(p.kind) && !p.dead)!;
    const first = branchesLeft(tree, rules);
    expect(breakBranch(tree, rules)).toBe(true);
    expect(branchesLeft(tree, rules)).toBe(first - 1);
    for (let day = 0; day < 6; day += 0.05) {
      while (breakBranch(tree, rules));
      stepEco(eco, 0.05, rules, createRng(day * 100));
    }
    expect(tree.dead).toBe(true);
  });
});
