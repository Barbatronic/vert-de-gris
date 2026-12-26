import { describe, expect, it } from 'vitest';
import { createNoise, createRng, hashSeed } from '../src/rng';
import { SaveStore } from '../src/save';

describe('hasard reproductible', () => {
  it('redonne la même suite avec la même graine', () => {
    const a = createRng(hashSeed('mousse')), b = createRng(hashSeed('mousse'));
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it('donne un bruit continu entre 0 et 1', () => {
    const noise = createNoise(7);
    for (let i = 0; i < 200; i++) {
      const v = noise(i * 0.37, -i * 0.21);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(Math.abs(noise(i * 0.37 + 0.001, -i * 0.21) - v)).toBeLessThan(0.01);
    }
  });
});

describe('sauvegarde', () => {
  const store = new SaveStore<{ hour: number; name: string }>({
    game: 'test',
    version: 2,
    defaults: () => ({ hour: 12, name: 'neuf' }),
    migrate: (data) => ({ hour: (data as { heure: number }).heure }),
  });
  it('fait un aller-retour par fichier', () => {
    expect(store.importText(store.exportText({ hour: 18, name: 'a' }))).toEqual({ hour: 18, name: 'a' });
  });
  it("convertit une ancienne version et complète ce qui manque", () => {
    const old = JSON.stringify({ game: 'test', version: 1, savedAt: '', data: { heure: 5 } });
    expect(store.importText(old)).toEqual({ hour: 5, name: 'neuf' });
  });
  it("refuse un fichier d'un autre jeu ou trop récent", () => {
    expect(() => store.importText('{"game":"autre","version":1,"data":{}}')).toThrow();
    expect(() => store.importText('{"game":"test","version":9,"data":{}}')).toThrow();
    expect(() => store.importText('pas du json')).toThrow();
  });
  it('garde les valeurs par défaut sans stockage disponible', async () => {
    expect(await store.load()).toEqual({ hour: 12, name: 'neuf' });
    await store.save({ hour: 1, name: 'b' });
    expect(store.persistent).toBe(false);
  });
});
