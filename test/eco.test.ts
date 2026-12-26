import { describe, expect, it } from 'vitest';
import { createRng } from '@shared/rng';
import { breakBranch, branchesLeft, defaultRules, isTreeKind, lifeAt, newEco, sowAt, stepEco } from '../src/gameplay/eco';
import { Scenario, simulate } from '../src/gameplay/eco-lab';

const play = (scenario: Scenario, days = 20) => {
  let last;
  for (const run of simulate(defaultRules(), scenario, days)) last = run;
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
    const care = play('jardinier', 10).at(-1)!, alone = play('rien', 10).at(-1)!, greed = play('cueilleur', 10).at(-1)!;
    expect(care.area).toBeGreaterThan(alone.area * 1.5);
    expect(greed.plants).toBeLessThan(alone.plants / 2);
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
