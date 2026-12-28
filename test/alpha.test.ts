import { describe, expect, it } from 'vitest';
import { findClue, mark, seen } from '../src/gameplay/clues';
import { OPEN_SITE, bandCells, breakBranch, branchesLeft, expected, falls, inBand, lifeAt, stepEco, suits, thirstOf } from '../src/gameplay/eco';
import { HAND, add, countOf, move } from '../src/gameplay/inventory';
import { createRng } from '@shared/rng';
import { Steady } from '../src/render/steady';
import { GIANTS, PYLONS, homeland } from '../src/world/clearing';
import { PREVAILING, Wind, wayOf } from '../src/gameplay/wind';
import { cellOf, checkSow, hedgeAt, inLee } from '../src/gameplay/eco';
import { RETURN_OF_RAIN, Weather } from '../src/render/weather';
import { isMushroom } from '../src/gameplay/species';
import { completeProgress, oil, rainReturns, repairWheel, tick, openHoard, pickBerries, sow } from '../src/gameplay/progress';
import { dryness, kindInHand, shakeFruit, pylonState, repairPylon, wake, wokenBy, gritty, needsWater, newProgress, parchedNear, soak, upgradeProgress } from '../src/gameplay/progress';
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
    p.herbier.lueur = 1;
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
    p.herbier.lueur = 1;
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

describe('pylônes et géants', () => {
  it('se réparent avec un câble et un fusible, dans l\'ordre de la route', () => {
    const p = newProgress();
    expect(pylonState(p, 'pylone-sud-2')).toBe('sans-courant');
    expect(repairPylon(p, 'pylone-sud-1')).toBe(false);
    add(p.bag, 'cable');
    add(p.bag, 'fusible');
    expect(repairPylon(p, 'pylone-sud-1')).toBe(true);
    expect(countOf(p.bag, 'cable') + countOf(p.bag, 'fusible')).toBe(0);
    p.places.push('pylone-sud-1');
    expect(pylonState(p, 'pylone-sud-2')).toBe('a-reparer');
  });

  it('chaque route est complète, sans trou infranchissable', () => {
    for (const g of GIANTS.slice(1)) {
      const last = PYLONS.find((q) => q.id === g.pylon)!;
      expect(Math.hypot(last.x - g.x, last.z - g.z)).toBeLessThan(17);
      for (let q = last; q.prev; q = PYLONS.find((o) => o.id === q.prev)!) {
        const prev = PYLONS.find((o) => o.id === q.prev)!;
        expect(Math.hypot(q.x - prev.x, q.z - prev.z)).toBeLessThan(21);
      }
      expect(Math.hypot(g.x, g.z)).toBeLessThan(86);
    }
  });

  it('un géant réveillé rend un refuge à sa terre, et son biome a son arbre et sa fleur', () => {
    const p = newProgress(), sud = GIANTS[1];
    p.eco.life.fill(0);
    expect(dryness(p, sud.x, sud.z)).toBe(1);
    expect(wokenBy(p, sud.pylon!)).toBe(sud);
    wake(p, sud);
    expect(wokenBy(p, sud.pylon!)).toBeNull();
    for (let i = 0; i < 40; i++) stepEco(p.eco, 0.1, p.rules, createRng(i));
    expect(lifeAt(p.eco, sud.x, sud.z)).toBeGreaterThan(0.25);
    expect(dryness(p, sud.x, sud.z)).toBe(0);
    expect(inBand('tournevisol', sud.x + 5, sud.z)).toBe(true);
    expect(inBand('tournevisol', 0, 0)).toBe(false);
    expect(inBand('ambrier', 0, 0)).toBe(false);
  });
});

it('le sud a ses plantes à lui, qui viennent une à une', () => {
  const p = newProgress(), sud = GIANTS.find((g) => g.id === 'sud')!, seen: string[] = [];
  wake(p, sud);
  for (const kind of ['epissure', 'lavrille', 'romarteau', 'olivis'] as const) {
    expect(inBand(kind, sud.x + 5, sud.z)).toBe(true);
    expect(inBand(kind, 0, 0)).toBe(false);
  }
  p.eco.met = ['herbe', 'lueur'];
  for (let i = 0; i < 6; i++) {
    const next = expected(p.eco, sud)!;
    seen.push(next);
    p.eco.met.push(next);
  }
  expect(seen).toEqual(['tournevisol', 'ambrier', 'epissure', 'lavrille', 'romarteau', 'olivis']);
});

it('chaque plante reste dans son biome, sauf à la lisière et sauf les voyageuses', () => {
  const p = newProgress(), sud = GIANTS.find((g) => g.id === 'sud')!, ouest = GIANTS.find((g) => g.id === 'ouest')!, est = GIANTS.find((g) => g.id === 'est')!;
  p.eco.life.fill(1);
  // Entre la maison et le géant du sud : 40 m de lui, c'est la lisière.
  const edge = { x: sud.x, z: sud.z - 39 };
  for (const kind of ['candeline', 'framboulon', 'tolier'] as const) {
    expect(checkSow(p.eco, kind, sud.x + 6, sud.z - 6), kind).toBe('exil');
    expect(suits(kind, edge.x, edge.z), kind).toBeGreaterThan(0);
  }
  for (const kind of ['tournevisol', 'olivis', 'ambrier'] as const) {
    expect(checkSow(p.eco, kind, ouest.x + 6, ouest.z + 6), kind).toBe('exil');
    expect(suits(kind, 0, 6), kind).toBe(0);
    expect(suits(kind, sud.x + 6, sud.z - 6), kind).toBe(1);
    expect(suits(kind, edge.x, edge.z), kind).toBeGreaterThan(0);
  }
  for (const kind of ['herbe', 'lueur', 'quenouille'] as const) for (const g of GIANTS) expect(suits(kind, g.x + 8, g.z + 8), kind).toBeGreaterThan(0);
  // Le placement choisi par Barbatronic : une haie par biome, et l'édelvis en réserve.
  for (const kind of ['ronce', 'soudemure', 'crosse'] as const) expect([suits(kind, est.x - 6, est.z + 6), suits(kind, 0, 6)], kind).toEqual([1, 0]);
  for (const kind of ['bruyere', 'aigrette', 'pissenlit', 'argousier', 'myrtivet'] as const) expect([suits(kind, ouest.x + 6, ouest.z + 6), suits(kind, 0, 6)], kind).toEqual([1, 0]);
  for (const g of [{ x: 0, z: 0 }, ...GIANTS]) expect(suits('edelvis', g.x + 8, g.z + 8)).toBe(0);
});

it("l'ouest se repeuple avec ses propres plantes", () => {
  const p = newProgress(), ouest = GIANTS.find((g) => g.id === 'ouest')!;
  wake(p, ouest);
  p.eco.met = ['herbe', 'lueur'];
  const seen: string[] = [];
  for (let i = 0; i < 7; i++) {
    const next = expected(p.eco, ouest);
    if (!next) break;
    seen.push(next);
    p.eco.met!.push(next);
  }
  expect(seen).toEqual(['coqueliclic', 'blancfut', 'bruyere', 'pissenlit', 'aigrette', 'argousier', 'myrtivet']);
});

it('le ciel file avec le temps quand on se repose', () => {
  const sky = new Weather('auto', 10), seen = new Set<string>();
  for (let i = 0; i < 90; i++) {
    sky.update(0.1, 80);
    seen.add(sky.current);
  }
  expect(seen.size).toBeGreaterThan(1);
});

it('la pluie ne revient que chez un géant réveillé et entouré de vert, et une seule fois', () => {
  const p = newProgress(), sud = GIANTS.find((g) => g.id === 'sud')!;
  p.eco.life.fill(1);
  expect(rainReturns(p, sud)).toBe(false);
  wake(p, sud);
  expect(rainReturns(p, sud)).toBe(true);
  p.eco.life.fill(0);
  expect(rainReturns(p, sud)).toBe(false);
  p.eco.life.fill(1);
  p.ponds.push('sud');
  expect(rainReturns(p, sud)).toBe(false);
});

it('un ciel de pluie reste sec au-dessus d’une terre sèche, puis la première averse tombe', () => {
  const sky = new Weather('pluie', 10);
  sky.drought = 1;
  for (let i = 0; i < 300; i++) sky.update(0.1);
  expect(sky.now.rain).toBeLessThan(0.02);
  expect(sky.now.cover).toBeGreaterThan(0.3);
  const next = new Weather('clair', 10);
  next.play(RETURN_OF_RAIN);
  for (let i = 0; i < 400; i++) next.update(0.1);
  expect(next.now.rain).toBeGreaterThan(0.5);
  for (let i = 0; i < 1600; i++) next.update(0.1);
  expect(next.now.rain).toBeLessThan(0.02);
  expect(next.current).toBe('clair');
});

it('une olivis pressée en main enlève la rouille, et une seule suffit', () => {
  const p = newProgress();
  p.bag[HAND] = { item: 'olivis', count: 2 };
  expect(oil(p)).toBe(false);
  p.rust = 0.7;
  expect(oil(p)).toBe(true);
  expect([p.rust, p.bag[HAND]?.count]).toEqual([0, 1]);
  p.rust = 0.7;
  expect(oil(p)).toBe(true);
  expect(p.bag[HAND]).toBeNull();
  expect(oil(p)).toBe(false);
});

it('un arbre secoué perd ses fruits mûrs, et ils se plantent', () => {
  const p = newProgress(), tree = p.eco.plants.find((w) => w.kind === 'tolier' && !w.dead)!;
  expect(shakeFruit(tree)).toBeNull();
  for (let i = 0; i < 90; i++) stepEco(p.eco, 0.05, p.rules, () => 0.99);
  expect(tree.fruit).toBe(1);
  expect(shakeFruit(tree)).toBe('billotte');
  expect(shakeFruit(tree)).toBeNull();
  add(p.bag, 'billotte', 2);
  move(p.bag, p.bag.findIndex((s) => s?.item === 'billotte'), HAND);
  expect(kindInHand(p)).toBe('tolier');
});

it('grenrouilles et carpistons suivent les insectes, et en mangent', () => {
  const run = (ponds: number) => {
    const p = newProgress(), rng = createRng(4);
    p.eco.life.fill(0.8);
    for (let i = 0; i < 40; i++) p.eco.plants.push({ id: 800 + i, kind: 'candeline', x: 12 + (i % 8) * 1.5, z: 8 + Math.floor(i / 8) * 1.5, g: 1, age: 0 });
    for (let i = 0; i < 60; i++) stepEco(p.eco, 0.1, { ...p.rules, seeds: 0 }, rng, undefined, { gites: 0, feeders: 0, beds: 0, ponds });
    return p.eco;
  };
  const alone = run(0), pond = run(1);
  expect(pond.frogs).toBeGreaterThan(1);
  expect(pond.insects).toBeLessThan(alone.insects);
  expect(pond.insects).toBeGreaterThan(alone.insects * 0.6);
});

it('une ancienne partie garde sa prairie au même endroit dans le monde agrandi', () => {
  const old = newProgress(), small = new Array(48 * 48).fill(0);
  // Case (x, z) = (-1, 1) dans la petite grille.
  small[Math.floor((1 + 48) / 2) * 48 + Math.floor((-1 + 48) / 2)] = 0.7;
  const p = upgradeProgress({ ...old, eco: { ...old.eco, life: small }, places: ['pylone-ouest'], bestiaire: { papillon: 2, oiseau: 1 } });
  expect(p.eco.life).toHaveLength(96 * 96);
  expect(lifeAt(p.eco, -1, 1)).toBe(0.7);
  expect(p.places).toContain('pylone-camp');
  expect(p.taken).toContain('cable-pylone-ouest');
  expect(p.bestiaire.papillon).toBe(2);
  expect(p.bestiaire.poisson).toBe(0);
});

it('le jeu ne s\'allège que si la lenteur dure', () => {
  const s = new Steady();
  const run = (ms: number, n: number) => Array.from({ length: n }, () => s.measure(ms, true)).some(Boolean);
  expect(run(16, 1200)).toBe(false);
  expect(run(40, 130)).toBe(false);
  expect(run(40, 240)).toBe(true);
  expect(s.level).toBe(1);
});

it('un buisson donne ses baies sans disparaître, et pas sur une butte', () => {
  const p = newProgress(), bush = { id: 9001, kind: 'framboulon' as const, x: 3, z: 3, g: 1, age: 0, fruit: 1 };
  p.eco.plants.push(bush);
  expect(pickBerries(p, bush)).toBeNull();
  p.herbier.framboulon = 1;
  expect(pickBerries(p, bush)?.seeds).toBe(3);
  expect(p.eco.plants).toContain(bush);
  expect(pickBerries(p, bush)).toBeNull();
  p.bag[HAND] = { item: 'framboulon', count: 1 };
  expect(kindInHand(p)).toBe('framboulon');
  expect(sow(p, 0)).toBe(false);
});

it('derrière une tôle, la terre sèche moins vite ; devant, non', () => {
  const wall = { x: 47, z: 43, size: 1.2 }, walls = [wall], way = wayOf(PREVAILING), other = wayOf(PREVAILING + Math.PI);
  const left = (side: number) => {
    const p = newProgress(), { eco } = p, k = cellOf(wall.x + way.x * 2.4 * side, wall.z + way.z * 2.4 * side);
    eco.plants = [];
    eco.bank = [];
    eco.life[k] = 1;
    for (let i = 0; i < 20; i++) stepEco(eco, 0.02, { ...p.rules, seeds: 0, wind: 0, arrive: 0 }, () => 1, { free: () => true, shore: () => false, walls, way });
    return eco.life[k];
  };
  expect(inLee(walls, way, wall.x + way.x * 2, wall.z + way.z * 2)).toBe(true);
  expect(inLee(walls, way, wall.x - way.x * 2, wall.z - way.z * 2)).toBe(false);
  // Le vent se retourne : l'abri passe de l'autre côté.
  expect(inLee(walls, other, wall.x - way.x * 2, wall.z - way.z * 2)).toBe(true);
  expect(left(1)).toBeGreaterThan(left(-1) + 0.05);
});

it('le vent tourne pour de bon, sans à-coup, et revient surtout du même côté', () => {
  let s = 7;
  const wind = new Wind(() => (s = (s * 16807) % 2147483647) / 2147483647), sides = new Set<number>();
  let jump = 0, usual = 0, last = wind.turn;
  const steps = 2 * 3600 * 10;
  for (let i = 0; i < steps; i++) {
    wind.update(0.1);
    jump = Math.max(jump, Math.abs(Math.atan2(Math.sin(wind.turn - last), Math.cos(wind.turn - last))));
    last = wind.turn;
    sides.add(Math.floor((Math.atan2(wind.way.x, wind.way.z) + Math.PI) / (Math.PI / 2)));
    if (wind.way.x * Math.sin(PREVAILING) + wind.way.z * Math.cos(PREVAILING) > 0.5) usual++;
  }
  expect(sides.size).toBeGreaterThanOrEqual(4);
  expect(jump).toBeLessThan(0.03);
  expect(usual / steps).toBeGreaterThan(0.6);
});

it('trois buissons serrés font une haie, et la terre derrière tient mieux', () => {
  const left = (hedge: boolean) => {
    const p = newProgress(), { eco } = p;
    eco.plants = hedge ? [0, 1, 2].map((i) => ({ id: 9100 + i, kind: 'soudemure' as const, x: 46.3 + i * 0.7, z: 40.4, g: 1, age: 0 })) : [];
    if (hedge) expect(hedgeAt(eco, 47, 42)).toBe(1);
    eco.bank = [];
    const k = cellOf(46, 44.5);
    eco.life[k] = 1;
    for (let i = 0; i < 20; i++) stepEco(eco, 0.02, { ...p.rules, seeds: 0, wind: 0, arrive: 0 }, () => 1);
    return eco.life[k];
  };
  expect(left(true)).toBeGreaterThan(left(false) + 0.1);
});

it('après la pluie, les champignons sortent dans la forêt de l’est, et seulement là', () => {
  const p = newProgress(), { eco } = p, rng = createRng(8);
  const caps = () => eco.plants.filter((w) => isMushroom(w.kind));
  expect(eco.plants.filter((w) => w.kind === 'veilleur' && w.dead).length).toBeGreaterThan(50);
  for (let i = 0; i < 6; i++) stepEco(eco, 0.05, p.rules, rng, OPEN_SITE, { gites: 0, feeders: 0, beds: 0, wet: 1 });
  expect(caps().length).toBeGreaterThan(20);
  expect(caps().every((w) => homeland(w.x, w.z) === 'est')).toBe(true);
  // Au sec, ils disparaissent presque tous.
  const wet = caps().length;
  for (let i = 0; i < 60; i++) stepEco(eco, 0.05, p.rules, rng, OPEN_SITE, { gites: 0, feeders: 0, beds: 0, wet: 0 });
  expect(caps().length).toBeLessThan(wet);
});

it('un champignon se replante au pied d’un arbre mort, pas ailleurs', () => {
  const { eco } = newProgress(), tree = eco.plants.find((w) => w.dead)!;
  expect(checkSow(eco, 'aimanite', tree.x + 1.2, tree.z)).toBe('ok');
  expect(checkSow(eco, 'aimanite', 0, 6)).toBe('souche');
});

it('chaque géant réveillé ajoute une rangée à la malle, et son coffre garde quelque chose', () => {
  const p = newProgress(), [, sud, , est] = GIANTS;
  expect(add(p.bag, 'roue', 9)).toBe(1);
  wake(p, sud);
  expect(p.bag).toHaveLength(13);
  expect(add(p.bag, 'roue', 5)).toBe(1);
  expect(p.bag[HAND]).toBeNull();
  expect(p.bag).toHaveLength(13);
  expect(p.bag[0]?.item).toBe('roue');
  wake(p, est);
  expect(openHoard(p, 'est')).toEqual([]);
  expect(countOf(p.chest, 'fusible')).toBe(2);
  openHoard(p, 'est');
  expect(countOf(p.chest, 'fusible')).toBe(2);
  // Une partie d'avant, avec des géants déjà réveillés, y a droit aussi.
  const old = newProgress();
  old.eco.woken = ['est'];
  expect(upgradeProgress(JSON.parse(JSON.stringify(old))).bag).toHaveLength(13);
});

it('une partie à qui il manque des champs récents se charge quand même', () => {
  const old = JSON.parse(JSON.stringify(newProgress()));
  for (const key of ['hatches', 'ponds', 'healed', 'croquis']) delete old[key];
  delete old.herbier.aimanite;
  delete old.bestiaire.cerf;
  const p = completeProgress(old);
  expect(Object.keys(p).sort()).toEqual(Object.keys(newProgress()).sort());
  expect(p.herbier.aimanite).toBe(0);
  expect(p.bestiaire.cerf).toBe(0);
});

it('la roue se répare avec une aube, puis sa rigole abreuve les buttes voisines', () => {
  const p = newProgress();
  p.beds.push({ ...p.beds[0], x: 14, z: 16 });
  const near = p.beds[1], far = p.beds[p.beds.length - 1];
  expect(repairWheel(p)).toBe(false);
  add(p.bag, 'aube');
  expect(repairWheel(p)).toBe(true);
  expect(countOf(p.bag, 'aube')).toBe(0);
  p.places.push('roue');
  for (let i = 0; i < 300; i++) tick(p, 0.1, 0);
  expect(near.water).toBeGreaterThan(0.5);
  expect(needsWater({ ...near, growth: 0.5 })).toBe(false);
  expect(far.water).toBe(0);
});
