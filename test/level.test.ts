import { describe, expect, it } from 'vitest';
import { Rules, defaultRules } from '../src/gameplay/eco';
import { LEVELS, Level, rulesOf } from '../src/gameplay/level';
import { gritty, newProgress, tick, upgradeProgress, weather } from '../src/gameplay/progress';

const names = Object.keys(LEVELS) as Level[];

describe("niveaux d'expérience", () => {
  it("l'aventure est le jeu d'origine, et les anciennes parties en sont une", () => {
    expect(rulesOf('aventure')).toEqual(defaultRules());
    const { level: _, ...old } = newProgress(), p = upgradeProgress(old);
    gritty(p, 1, 1);
    expect(p.grit).toBeCloseTo(1 / 8);
  });

  it('les règles du niveau survivent à une sauvegarde rechargée', () => {
    for (const level of names) expect(upgradeProgress({ ...newProgress(), level, rules: rulesOf(level) as Rules })).toMatchObject({ level, rules: rulesOf(level) });
  });

  it('rien ne rouille en balade, et la survie use plus vite', () => {
    const [balade, aventure, survie] = names.map((level) => {
      const p = { ...newProgress(), level };
      for (let i = 0; i < 40; i++) {
        gritty(p, 0.1, 1);
        weather(p, 0.1, 1, false);
      }
      return p.grit + p.rust;
    });
    expect(balade).toBe(0);
    expect(survie).toBeGreaterThan(aventure);
  });

  it('la lanterne de la balade passe la nuit, celle de la survie non', () => {
    const left = (level: Level) => {
      const p = { ...newProgress(), level, rules: rulesOf(level), lamp: 1 };
      for (let s = 0; s < 240; s++) tick(p, 1, 1, 0, 0, false);
      return p.lamp;
    };
    expect(left('balade')).toBeGreaterThan(0.2);
    expect(left('survie')).toBe(0);
  });
});
