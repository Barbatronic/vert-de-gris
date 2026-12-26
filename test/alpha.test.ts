import { describe, expect, it } from 'vitest';
import { findClue, mark, seen } from '../src/gameplay/clues';
import { OPEN_SITE, bandCells, breakBranch, branchesLeft, falls, inBand, thirstOf } from '../src/gameplay/eco';
import { countOf } from '../src/gameplay/inventory';
import { gritty, needsWater, newProgress, parchedNear, soak, upgradeProgress } from '../src/gameplay/progress';
import { PLACES, isSpent } from '../src/world/beacons';

describe('vent sec', () => {
  it('grippe en moins de dix secondes, et part plus vite dans le vert', () => {
    const p = newProgress();
    for (let i = 0; i < 150; i++) gritty(p, 0.1, 1);
    expect(p.grit).toBe(1);
    for (let i = 0; i < 75; i++) gritty(p, 0.1, 0);
    expect(p.grit).toBe(0);
  });

  it('use pour de bon quand on insiste', () => {
    const p = newProgress();
    for (let i = 0; i < 250; i++) gritty(p, 0.1, 1);
    expect(p.rust).toBeGreaterThan(0.3);
  });
});

describe("l'arroseur", () => {
  it("n'arrose que ce qui pousse et manque d'eau", () => {
    const { beds: [bed] } = newProgress();
    expect(needsWater(bed)).toBe(false);
    Object.assign(bed, { species: 'lueur', growth: 0.4 });
    expect(needsWater(bed)).toBe(true);
    bed.growth = 1;
    expect(needsWater(bed)).toBe(false);
  });

  it('sauve une fleur qui a soif', () => {
    const p = newProgress(), flower = { id: 900, kind: 'candeline' as const, x: 8, z: 14, g: 1, age: 1 };
    p.eco.plants.push(flower);
    expect(parchedNear(p, flower.x, flower.z, 1)).toEqual([flower]);
    soak(p, flower);
    expect(thirstOf(p.eco, flower)).toBe(0);
  });

  it('rend la graine gardée par une version précédente', () => {
    const p = newProgress();
    Object.assign(p.beds[0], { next: 'lueur' });
    const later = upgradeProgress(p);
    expect(countOf(later.chest, 'graine')).toBe(1);
    expect(later.beds[0]).not.toHaveProperty('next');
  });
});

it('un arbre mort ne tombe que dépouillé, un arbre vivant jamais', () => {
  const { rules } = newProgress(), tree = { id: 1, kind: 'tolier' as const, x: 0, z: 0, g: 1, age: 0, wood: 0.7, dead: true };
  expect(falls(tree, rules)).toBe(false);
  while (branchesLeft(tree, rules)) breakBranch(tree, rules);
  expect(falls(tree, rules)).toBe(true);
  expect(falls({ ...tree, dead: false }, rules)).toBe(false);
});

describe('aquarelle', () => {
  const eyes = { x: 0, z: 0, heading: 0 };
  it('ne voit que devant soi', () => {
    expect(seen(eyes, 0, 10)).toBe(true);
    expect(seen(eyes, 0, -10)).toBe(false);
  });

  it("signale d'abord une fleur connue sur le point de disparaître", () => {
    const p = newProgress();
    p.herbier.lueur = 2;
    expect(findClue(p, eyes, OPEN_SITE, 0.5)?.kind).toBe('derniere');
  });

  it("appelle l'espèce attendue à l'endroit peint", () => {
    const p = newProgress();
    p.eco.life.fill(0.8);
    p.places = PLACES.map((q) => q.id);
    const clue = findClue(p, eyes, OPEN_SITE, 0)!;
    expect(clue.kind).toBe('arrivee');
    expect(inBand('candeline', clue.x, clue.z)).toBe(true);
    mark(p, clue);
    expect(p.eco.wish?.kind).toBe('candeline');
    expect(bandCells(p.eco, 'candeline', p.rules).ready.length).toBeGreaterThan(10);
  });

  it('ne répète pas deux fois de suite le même sujet', () => {
    const p = newProgress();
    p.herbier.lueur = 2;
    mark(p, findClue(p, eyes, OPEN_SITE, 0.5));
    expect(findClue(p, eyes, OPEN_SITE, 0.5)?.kind).not.toBe('derniere');
  });
});

it("éteint la lumière d'un lieu qui n'a plus rien à donner", () => {
  const of = (id: string) => PLACES.find((q) => q.id === id)!;
  expect(isSpent(of('caisse-etang'), ['caisse-etang'], [])).toBe(false);
  expect(isSpent(of('caisse-etang'), ['caisse-etang'], ['caisse-etang'])).toBe(true);
  expect(isSpent(of('roue'), ['roue'], [])).toBe(true);
  expect(isSpent(of('pylone-est'), ['pylone-est'], [])).toBe(false);
});
