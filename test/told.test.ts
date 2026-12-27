import { describe, expect, it } from 'vitest';
import { ANIMALS, FAUNA } from '../src/gameplay/bestiary';
import { SPECIES } from '../src/gameplay/species';
import { told } from '../src/gameplay/told';
import { TREES } from '../src/gameplay/trees';

const texts = [...Object.values(SPECIES).map((s) => s.wild), ...Object.values(TREES).map((t) => t.gives)];

describe('Ce que dit l\'herbier', () => {
  it('ne nomme jamais une bête inconnue, et ne laisse aucune page vide', () => {
    for (const text of texts) {
      const now = told(text, { luciole: 1 });
      expect(now.length).toBeGreaterThan(10);
      for (const a of ANIMALS) expect(now.toLowerCase()).not.toContain(FAUNA[a].name.toLowerCase());
    }
  });
  it('ajoute la phrase le jour de la découverte', () => {
    expect(told(SPECIES.lueur.wild, {})).toBe('Vit près du géant.');
    expect(told(SPECIES.lueur.wild, { luciole: 2 })).toBe(SPECIES.lueur.wild);
    const all = Object.fromEntries(ANIMALS.map((a) => [a, 2]));
    for (const text of texts) expect(told(text, all)).toBe(text);
  });
});
