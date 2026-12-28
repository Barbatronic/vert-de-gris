import { describe, expect, it } from 'vitest';
import { ANIMALS, FAUNA } from '../src/gameplay/bestiary';
import { SPECIES } from '../src/gameplay/species';
import { newProgress } from '../src/gameplay/progress';
import { told, toldOf } from '../src/gameplay/told';
import { TREES } from '../src/gameplay/trees';

const texts = [...Object.values(SPECIES).map((s) => s.wild), ...Object.values(TREES).map((t) => t.gives)];

describe('Ce que dit l\'herbier', () => {
  it('ne nomme jamais une bête inconnue, et ne laisse aucune page vide', () => {
    for (const text of texts) {
      const now = told(text, newProgress());
      expect(now.length).toBeGreaterThan(10);
      for (const a of ANIMALS) expect(now.toLowerCase()).not.toContain(FAUNA[a].name.toLowerCase());
    }
  });
  it('ajoute la phrase le jour de la découverte', () => {
    expect(told(SPECIES.lueur.wild, newProgress())).toBe('Vit près du géant.');
    expect(told(SPECIES.lueur.wild, { bestiaire: { ...newProgress().bestiaire, luciole: 2 } })).toBe(SPECIES.lueur.wild);
    const all = { bestiaire: Object.fromEntries(ANIMALS.map((a) => [a, 2])) as ReturnType<typeof newProgress>['bestiaire'] };
    for (const text of texts) expect(told(text, all)).toBe(text);
  });
  it('le bestiaire ne nomme pas les plantes jamais dessinées', () => {
    const p = newProgress(), names = [...Object.values(SPECIES), ...Object.values(TREES)].map((x) => x.name.toLowerCase());
    for (const a of ANIMALS) for (const name of [...names, 'framboulon', 'soudemûre', 'myrtivet', 'olivis']) expect(toldOf(a, p).toLowerCase()).not.toContain(name);
    p.herbier.braisette = 1 as never;
    expect(toldOf('abeille', p)).toBe('Les bougiettes, encore les bougiettes. Elle repart toujours plus lourde.');
    p.arbres.push(...(Object.keys(TREES) as never[]));
    for (const k of Object.keys(SPECIES)) p.herbier[k as 'lueur'] = 1 as never;
    for (const a of ANIMALS) expect(toldOf(a, p)).toBe(FAUNA[a].role);
  });
});
