import { PYLONS } from '../src/world/clearing';
import { PLACES } from '../src/world/beacons';
import { nightAt } from '../src/render/day-cycle';
import { lifeAt, stepEco, defaultRules } from '../src/gameplay/eco';
import { describe, expect, it } from 'vitest';
import { HAND, add, countOf, move, onlyHand, useOne } from '../src/gameplay/inventory';
import { dig, isLost, dryness, readiness, eatSeed, feedLamp, menuOf, dozesAt, discover, pickPlant, pullTuft, upgradeProgress, weather, fieldHealth, fitPart, harvest, isRepaired, isRipe, newProgress, sow as sowFromHand, takePart, tick, currentOf } from '../src/gameplay/progress';

const wait = (p: ReturnType<typeof newProgress>, seconds: number, night = 0) => {
  for (let i = 0; i < seconds * 10; i++) tick(p, 0.1, night);
};

/** Prend des graines en main si besoin, puis sème. */
const sow = (p: ReturnType<typeof newProgress>, bed: number) => {
  if (!p.bag[HAND]) move(p.bag, p.bag.findIndex((s) => s?.item === 'graine'), HAND);
  return sowFromHand(p, bed);
};

describe('culture', () => {
  it('refuse de semer une graine restée dans la malle', () => {
    const p = newProgress();
    add(p.bag, 'graine', 2);
    expect(sowFromHand(p, 0)).toBe(false);
    expect(countOf(p.bag, 'graine')).toBe(2);
    expect(sow(p, 0)).toBe(true);
    expect(countOf(p.bag, 'graine')).toBe(1);
  });

  it('sème, pousse, puis rend des graines, sans remplir la lanterne toute seule', () => {
    const p = newProgress();
    p.lamp = 0;
    expect(sow(p, 0)).toBe(false);
    add(p.bag, 'graine');
    expect(sow(p, 0)).toBe(true);
    expect(harvest(p, 0)).toBeNull();
    wait(p, 180);
    expect(harvest(p, 0)?.seeds).toBe(3);
  });

  it("épuise le sol qu'on cultive sans repos, sans jamais bloquer le joueur", () => {
    const p = newProgress();
    add(p.bag, 'graine', 1);
    for (let i = 0; i < 6; i++) {
      expect(sow(p, 0)).toBe(true);
      wait(p, 520);
      expect(isRipe(p.beds[0])).toBe(true);
      harvest(p, 0);
      expect(countOf(p.bag, 'graine')).toBeGreaterThan(0);
    }
    expect(p.beds[0].soil).toBeLessThan(0.05);
    expect(fieldHealth(p)).toBeLessThan(1);
    wait(p, 110);
    expect(p.beds[0].soil).toBe(1);
  });

  it('la pluie arrose le champ', () => {
    const p = newProgress();
    for (let i = 0; i < 100; i++) tick(p, 0.1, 0, 0.6);
    expect(p.beds[0].water).toBe(1);
  });

  it("pousse plus vite avec de l'eau", () => {
    const p = newProgress();
    add(p.bag, 'graine', 2);
    sow(p, 0);
    sow(p, 1);
    p.beds[1].water = 1;
    wait(p, 10);
    expect(p.beds[1].growth!).toBeGreaterThan(p.beds[0].growth! * 2);
  });
});

describe('objets et lanterne', () => {
  it('ne donne un objet du monde qu\'une fois et répare avec trois pièces', () => {
    const p = newProgress();
    expect(takePart(p, 'a', 'roue')).toBe(true);
    expect(takePart(p, 'a', 'roue')).toBe(false);
    takePart(p, 'b', 'engrenage');
    takePart(p, 'c', 'bobine');
    expect(isRepaired(p)).toBe(false);
    fitPart(p);
    fitPart(p);
    fitPart(p);
    expect(isRepaired(p)).toBe(true);
    expect(fitPart(p)).toBeNull();
  });

  it('la lanterne se recharge au soleil, baisse la nuit et plus encore en terre sèche', () => {
    const p = newProgress();
    wait(p, 60, 0);
    expect(p.lamp).toBe(1);
    wait(p, 66, 1);
    expect(p.lamp).toBeCloseTo(0.7);
    for (let i = 0; i < 200; i++) tick(p, 0.1, 0, 0, 1);
    expect(p.lamp).toBeLessThan(0.5);
  });

  it("vide, le coffre s'endort ; une lueur ou le jour le réveille", () => {
    const p = newProgress();
    wait(p, 240, 1);
    expect(p.asleep).toBe(true);
    p.bag[HAND] = { item: 'graine', count: 2 };
    expect(feedLamp(p)).toBe(true);
    expect([p.asleep, p.bag[HAND]?.count]).toEqual([false, 1]);
    wait(p, 200, 1);
    expect(p.asleep).toBe(true);
    wait(p, 60, 0);
    expect(p.asleep).toBe(false);
  });

  it('la houe creuse une butte dans la terre vivante seulement', () => {
    const p = newProgress(), n = p.beds.length;
    expect(dig(p, 40, 40)).toBe('sec');
    expect(dig(p, p.beds[0].x + 0.5, p.beds[0].z)).toBe('butte');
    expect(dig(p, -2.2, 2.2)).toBe('ok');
    expect(p.beds).toHaveLength(n + 1);
  });
});

it('reprend une partie enregistrée avec l\'ancienne malle', () => {
  const p = upgradeProgress({ ...newProgress(), bag: { parts: ['roue'], seeds: 12 } });
  expect(countOf(p.bag, 'roue')).toBe(1);
  expect(countOf(p.bag, 'graine')).toBe(12);
  expect(p.dropped).toEqual([]);
});

describe('plantes sauvages', () => {
  const plant = (p: ReturnType<typeof newProgress>, kind: 'songe' | 'herbe', g = 1) => {
    const it = { id: 9000 + p.eco.plants.length, kind, x: 0, z: 0, g, age: 1 };
    p.eco.plants.push(it);
    return it;
  };

  it("se cueille seulement adulte et dessinée, et disparaît pour de bon", () => {
    const p = newProgress(), songe = plant(p, 'songe'), young = plant(p, 'songe', 0.3);
    expect(pickPlant(p, songe)).toBeNull();
    discover(p, 'songe');
    expect(pickPlant(p, young)).toBeNull();
    expect(pickPlant(p, songe)).toEqual({ inHand: 0, seeds: 1 });
    expect(p.herbier.songe).toBe(1);
    expect(countOf(p.bag, 'songe')).toBe(1);
    expect(p.eco.plants).not.toContain(songe);
  });

  it('une touffe coupée donne de la filasse, puis repousse sur place en deux jours environ', () => {
    const p = newProgress(), tuft = plant(p, 'herbe');
    expect(pullTuft(p, tuft)).toBe(true);
    expect(countOf(p.bag, 'fibre')).toBe(1);
    expect(pullTuft(p, tuft)).toBe(false);
    Object.assign(tuft, { x: -2.7, z: 0.7 });
    let days = 0;
    while (tuft.g < 1 && days < 5) stepEco(p.eco, 0.05, { ...defaultRules(), seeds: 0, wind: 0 }, () => 1), (days += 0.05);
    expect(p.eco.plants).toContain(tuft);
    expect(days).toBeGreaterThan(1);
    expect(days).toBeLessThan(2.4);
  });
});

describe('espèces au champ', () => {
  const grow = (species: 'candeline' | 'songe' | 'crosse' | 'quenouille', night: number, seconds = 450) => {
    const p = newProgress();
    p.beds[0].soil = 0.4;
    p.bag[HAND] = { item: species, count: 1 };
    sowFromHand(p, 0);
    for (let i = 0; i < seconds * 5; i++) tick(p, 0.2, night);
    return p;
  };
  it('la candeline enrichit la terre', () => {
    const p = grow('candeline', 0);
    expect(harvest(p, 0)?.item).toBe('candeline');
    expect(p.beds[0].soil).toBeGreaterThan(0.7);
    expect(p.herbier.candeline).toBe(1);
  });
  it('le songe-bleu ne pousse que la nuit', () => {
    expect(isRipe(grow('songe', 0).beds[0])).toBe(false);
    expect(isRipe(grow('songe', 1).beds[0])).toBe(true);
  });
  it("la crosse garde l'eau du champ", () => {
    const water = (p: ReturnType<typeof newProgress>) => {
      p.beds[2].water = 1;
      for (let i = 0; i < 50; i++) tick(p, 0.2, 0);
      return p.beds[2].water;
    };
    expect(water(grow('crosse', 0, 1))).toBeGreaterThan(water(newProgress()));
  });
});

it('une mangeoire garnie laisse parfois partir une graine', () => {
  const p = newProgress();
  p.placed.push({ kind: 'mangeoire', x: 0, z: 0, food: [{ item: 'songe', count: 2 }, { item: 'framboulon', count: 1 }, null] });
  expect(menuOf(p.placed[0])).toEqual(['songe', 'framboulon']);
  expect(eatSeed(p, 0, 0.9, 'songe')).toBeNull();
  // Il prend ce qu'il préfère, tant qu'il y en a.
  expect(eatSeed(p, 0, 0.1, 'songe')).toBe('songe');
  expect(menuOf(p.placed[0])).toEqual(['framboulon']);
  expect(eatSeed(p, 0, 0.1, 'songe')).toBe('framboulon');
  expect(eatSeed(p, 0, 0.1)).toBeNull();
});

it('une diodelle de côté suffit à passer la nuit, et la malle le sait d\'avance', () => {
  const p = newProgress();
  p.lamp = 1;
  expect(dozesAt(p, 19, nightAt)).not.toBeNull();
  p.lantern[0] = { item: 'graine', count: 1 };
  expect(dozesAt(p, 19, nightAt)).toBeNull();
  // Une vraie nuit, seconde par seconde.
  for (let t = 0; t < 11.4 * 30; t += 0.1) tick(p, 0.1, nightAt((19 + t / 30) % 24));
  expect([p.asleep, p.lantern[0]]).toEqual([false, null]);
});

it('une mangeoire d\'avant garde ses graines', () => {
  const old = { ...newProgress(), placed: [{ kind: 'mangeoire', x: 1, z: 2, food: { species: 'songe', count: 4 } }, { kind: 'gite', x: 3, z: 4, food: null }] };
  const [feeder, home] = upgradeProgress(old).placed;
  expect(feeder.food).toEqual([{ item: 'songe', count: 4 }, null, null]);
  expect(home.food).toEqual([]);
});

it("ouvre les parties d'avant l'écosystème", () => {
  const { eco: _, rules: __, ...old } = newProgress();
  const p = upgradeProgress({ ...old, taken: ['lueur-0', 'roue'] });
  expect(p.eco.plants.length).toBeGreaterThan(5);
  expect(p.rules.tip).toBeGreaterThan(0);
  expect(p.taken).toEqual(['roue']);
});

describe('rouille', () => {
  it("vient sous la pluie, part vite à l'abri et lentement au sec", () => {
    const p = newProgress();
    weather(p, 50, 1, false);
    const wet = p.rust;
    expect(wet).toBeGreaterThan(0.4);
    weather(p, 10, 1, true);
    const sheltered = wet - p.rust;
    p.rust = wet;
    weather(p, 10, 0, false);
    expect(sheltered).toBeGreaterThan(wet - p.rust);
    expect(p.rust).toBeLessThan(wet);
  });

  it('les anciennes parties reçoivent le camp', () => {
    const { camp: _, chest: __, rust: ___, ...old } = newProgress();
    const p = upgradeProgress(old);
    expect(p.camp).toEqual({ hatch: false, tent: false });
    expect(p.chest).toHaveLength(24);
  });
});

it('le refuge et les buttes restent sûrs, même quand tout a été cueilli', () => {
  const p = newProgress();
  p.eco.plants = [];
  for (let i = 0; i < 200; i++) stepEco(p.eco, 0.05, { ...p.rules, wind: 0 }, () => 0.99);
  expect(lifeAt(p.eco, -2.6, 1.6)).toBeGreaterThan(0.25);
  expect(lifeAt(p.eco, 20, 20)).toBe(0);
  expect(dryness(p, p.beds[0].x, p.beds[0].z)).toBe(0);
  expect(dryness(p, 22, 10)).toBe(1);
});

it('la malle endormie, une lueur cueillie reste en main', () => {
  const p = newProgress(), lueur = p.eco.plants.find((q) => q.kind === 'lueur')!;
  discover(p, 'lueur');
  p.lamp = 0;
  p.asleep = true;
  expect(pickPlant(p, lueur, true)).toEqual({ inHand: 1, seeds: 1 });
  expect(p.bag[HAND]).toEqual({ item: 'graine', count: 1 });
  expect(feedLamp(p)).toBe(true);
  expect(p.asleep).toBe(false);
});

it('un lieu se réveille quand la terre revit autour', () => {
  const p = newProgress(), pylon = PLACES.find((q) => q.id === 'pylone-est')!;
  expect(readiness(p, pylon)).toBe(0);
  p.eco.life.fill(0.5);
  expect(readiness(p, pylon)).toBe(1);
  p.eco.life.fill(0);
  expect(dryness(p, pylon.x, pylon.z)).toBe(1);
  p.places.push(pylon.id);
  expect(dryness(p, pylon.x, pylon.z)).toBe(0);
});

it('une butte vide se perd au bout de trois jours, pas une butte semée', () => {
  const p = newProgress();
  add(p.bag, 'graine');
  sow(p, 0);
  for (let i = 0; i < 3 * 72 + 2; i++) tick(p, 10, 0);
  expect(p.beds.map(isLost)).toEqual([false, true, true]);
});

it("d'une ancienne partie, une plante à moitié apprise est comprise, et les jus déjà pressés restent", () => {
  const old = JSON.parse(JSON.stringify(newProgress()));
  delete old.jus;
  Object.assign(old.herbier, { lueur: 1, songe: 2, candeline: 3, framboulon: 1, myrtivet: 3 });
  const p = upgradeProgress(old);
  expect([p.herbier.lueur, p.herbier.songe, p.herbier.candeline, p.herbier.framboulon, p.herbier.ronce]).toEqual([1, 1, 1, 1, 0]);
  expect(p.jus).toEqual(['myrtivet']);
});

it('sur une butte, on sème la graine de la main, pas celle de la malle', () => {
  const p = newProgress();
  p.bag.push({ item: 'graine', count: 2 }, null);
  p.bag[HAND] = { item: 'graine', count: 1 };
  expect(sowFromHand(p, 0)).toBe(true);
  expect(p.bag[HAND]).toBeNull();
  expect(p.bag[HAND + 1]).toEqual({ item: 'graine', count: 2 });
});

it('malle hors d\'atteinte : seule la main compte, pour prendre comme pour employer', () => {
  const p = newProgress();
  p.bag[0] = { item: 'branche', count: 2 };
  onlyHand(p.bag, true);
  expect(countOf(p.bag, 'branche')).toBe(0);
  expect(add(p.bag, 'branche')).toBe(0);
  expect(p.bag[HAND]).toEqual({ item: 'branche', count: 1 });
  expect(add(p.bag, 'fibre')).toBe(1);
  expect(useOne(p.bag, 'branche')).toBe(true);
  expect(useOne(p.bag, 'branche')).toBe(false);
  onlyHand(p.bag, false);
  expect(countOf(p.bag, 'branche')).toBe(2);
});

it('le courant se renforce à chaque pylône réparé, et surtout à chaque géant réveillé', () => {
  const p = newProgress(), start = currentOf(p);
  expect(start).toBeLessThan(0.2);
  p.places.push('pylone-camp', 'pylone-est');
  const some = currentOf(p);
  expect(some).toBeGreaterThan(start);
  p.eco.woken = ['sud'];
  expect(currentOf(p)).toBeGreaterThan(some + 0.15);
  p.places.push(...PYLONS.map((q) => q.id));
  p.eco.woken = ['sud', 'ouest', 'est'];
  expect(currentOf(p)).toBeCloseTo(1);
});
