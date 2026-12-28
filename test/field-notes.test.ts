import { describe, expect, it } from 'vitest';
import { ADVICE, nextAdvice, writeNotes } from '../src/gameplay/field-notes';
import { newProgress } from '../src/gameplay/progress';
import { surveyOf } from '../src/gameplay/field-notes';
import { Kind } from '../src/gameplay/eco';

const balance = { total: 0.5, variety: 0.5, pollination: 0.5, birds: 0.5, excess: 0 };
const scene = { balance, butterflies: 5, birds: 0, rain: 0, night: 0 };
const put = (p: ReturnType<typeof newProgress>, kind: Kind, n: number) => {
  p.eco.plants = p.eco.plants.filter((q) => q.kind !== kind);
  for (let i = 0; i < n; i++) p.eco.plants.push({ id: 8000 + i, kind, x: i, z: 0, g: 1, age: 1 });
};

describe('notes de terrain', () => {
  it('ne signale que ce que le personnage connaît', () => {
    const p = newProgress();
    put(p, 'songe', 0);
    expect(writeNotes(p, scene, null).join(' ')).not.toContain('bleu');
    p.herbier.songe = 1;
    expect(writeNotes(p, scene, null)[0]).toContain('bleu');
  });

  it("remarque l'absence d'insectes, sauf quand la pluie l'explique", () => {
    const p = newProgress();
    expect(writeNotes(p, { ...scene, butterflies: 0 }, null).join(' ')).toContain('Pas une aile');
    expect(writeNotes(p, { ...scene, butterflies: 0, rain: 1 }, null).join(' ')).not.toContain('Pas une aile');
  });

  it('compare avec la page précédente et reste court', () => {
    const p = newProgress();
    put(p, 'lueur', 5);
    const before = surveyOf(p);
    put(p, 'lueur', 1);
    p.herbier.lueur = 1;
    for (const bed of p.beds) bed.soil = 0;
    const notes = writeNotes(p, scene, before);
    expect(notes[0]).toContain('il manque des couleurs');
    expect(notes.length).toBeLessThanOrEqual(4);
  });
});

it('remarque la terre qui avance ou recule, et les arbres perdus', () => {
  const p = newProgress(), now = surveyOf(p);
  expect(writeNotes(p, scene, { ...now, reach: now.reach + 3 })[0]).toContain('terre nue a gagné');
  expect(writeNotes(p, scene, { ...now, reach: now.reach - 3 }).join(' ')).toContain('plus loin');
  expect(writeNotes(p, scene, { ...now, trees: now.trees + 1 })[0]).toContain('séché debout');
});

it('le coffre avance dans ses conseils puis se tait', () => {
  const p = newProgress();
  const said = ADVICE.oiseau.map(() => nextAdvice(p, 'oiseau'));
  expect(said).toEqual([...ADVICE.oiseau]);
  expect(nextAdvice(p, 'oiseau')).toBeNull();
});

it('rouillé, il se trouve des excuses', () => {
  const p = newProgress();
  expect(writeNotes(p, scene, null).join(' ')).not.toMatch(/genoux|épaule|doigts/);
  expect(writeNotes(p, { ...scene, stiff: 0.5 }, null).join(' ')).toMatch(/genoux|épaule|doigts/);
});

it('la nuit, il ne nomme les cigalvanos que lorsqu’il les connaît', () => {
  const p = newProgress(), night = { ...scene, night: 1 };
  p.eco.insects = 0;
  expect(writeNotes(p, night, null).join(' ')).not.toContain('La nuit');
  p.eco.insects = 8;
  expect(writeNotes(p, night, null).join(' ')).toContain("ça chante dans l'herbe");
  p.bestiaire.cigale = 2;
  expect(writeNotes(p, night, null).join(' ')).toContain('cigalvanos');
});
