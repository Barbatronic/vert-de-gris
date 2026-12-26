import { describe, expect, it } from 'vitest';
import { findClue, mark, seen } from '../src/gameplay/clues';
import { OPEN_SITE, bandCells, inBand } from '../src/gameplay/eco';
import { countOf } from '../src/gameplay/inventory';
import { choreOf, gritty, newProgress, tend, tick } from '../src/gameplay/progress';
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
  it('récolte, laisse reposer, puis ressème sans le joueur', () => {
    const p = newProgress(), bed = p.beds[0];
    Object.assign(bed, { species: 'lueur', growth: 1, soil: 0.7 });
    expect(choreOf(p, bed)).toBeNull();
    p.herbier.lueur = 3;
    p.camp.hatch = true;
    expect(tend(p, bed)).toBe('recolter');
    expect(countOf(p.chest, 'graine')).toBe(2);
    expect(choreOf(p, bed)).toBeNull();
    for (let i = 0; i < 700; i++) tick(p, 0.1, 0);
    expect(tend(p, bed)).toBe('ressemer');
    expect(bed.species).toBe('lueur');
    expect(bed.next).toBeUndefined();
  });

  it('ne jette rien : coffre plein, il attend', () => {
    const p = newProgress(), bed = p.beds[0];
    p.herbier.lueur = 3;
    p.camp.hatch = true;
    p.chest = p.chest.map(() => ({ item: 'loupe', count: 1 }));
    Object.assign(bed, { species: 'lueur', growth: 1, soil: 1 });
    expect(tend(p, bed)).toBeNull();
    expect(bed.growth).toBe(1);
  });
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
