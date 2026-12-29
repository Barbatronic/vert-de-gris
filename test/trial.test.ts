import { describe, expect, it } from 'vitest';
import { careOf, rainReturns } from '../src/gameplay/progress';
import { balanceOf } from '../src/gameplay/eco';
import { allPower } from '../src/gameplay/energies';
import { ANIMALS } from '../src/gameplay/bestiary';
import { FLORA, PRESETS, TRIAL, Trial, makeTrial, opens } from '../src/gameplay/trial';
import { isMushroom } from '../src/gameplay/species';
import { GIANTS } from '../src/world/clearing';

const state = (label: string) => makeTrial({ ...TRIAL, ...PRESETS.find((p) => p.label === label)!.set });
const woken = (label: string) => state(label).progress.eco.woken ?? [];

describe("parties d'essai", () => {
  it('refuse les mauvais codes', () => {
    for (const code of ['', 'mousse', '0000']) expect(opens(code)).toBe(false);
  });

  it('rend la part de vert demandée autour de chaque géant', () => {
    const green = { maison: 90, sud: 60, ouest: 30, est: 0 };
    const { progress } = makeTrial({ ...TRIAL, green, giants: { sud: 'oui', ouest: 'oui', est: 'non' } } as Trial);
    for (const g of GIANTS) expect(Math.abs(careOf(progress, g) * 100 - green[g.id as 'sud']), `${g.id} ${careOf(progress, g)}`).toBeLessThan(13);
    expect(progress.eco.plants.length).toBeLessThan(1500);
  });

  it('compte juste dans le carnet', () => {
    const { progress } = makeTrial({ ...TRIAL, plants: 7, animals: 5 });
    expect(Object.values(progress.herbier).filter(Boolean).length + progress.arbres.length).toBe(7);
    expect(Object.values(progress.bestiaire).filter(Boolean)).toHaveLength(5);
  });

  it('ne met dans le carnet que des plantes qui vivent dehors', () => {
    for (const { label } of PRESETS.slice(1)) {
      const { progress } = state(label), known = FLORA.filter((k) => progress.herbier[k as 'lueur'] || progress.arbres.includes(k as 'tolier'));
      const gone = known.filter((k) => !isMushroom(k) && k !== 'edelvis' && !progress.eco.plants.some((w) => w.kind === k && !w.dead));
      expect(gone, label).toEqual([]);
    }
  });

  it('chaque état tout prêt mène bien à son moment', () => {
    expect(state('Tout début').progress.intro).toBe('reveil');
    const home = state('La clairière est sauvée').progress;
    expect(careOf(home, GIANTS[0])).toBeGreaterThan(0.75);
    expect(balanceOf(home.eco, home.rules).total).toBeGreaterThan(0.7);
    expect(woken('Un géant va se réveiller')).toEqual([]);
    const rain = state('La pluie revient').progress;
    expect(rainReturns(rain, GIANTS[1])).toBe(true);
    const three = state('Trois géants réveillés').progress;
    for (const g of GIANTS.slice(1)) expect(careOf(three, g), g.id).toBeGreaterThan(0.55);
    expect(allPower(state('Dernière réparation').progress)).toBe(false);
    expect(allPower(state("Le Nord s'ouvre").progress)).toBe(true);
    const end = state('Devant le dernier géant').progress;
    expect(Object.values(end.herbier).every(Boolean)).toBe(true);
    expect(end.arbres).toHaveLength(4);
    expect(Object.values(end.bestiaire).filter(Boolean)).toHaveLength(ANIMALS.length);
    expect(FLORA.at(-1)).toBe('edelvis');
  });
});
