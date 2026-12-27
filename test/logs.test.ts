import { expect, it } from 'vitest';
import { HAND, newBag } from '../src/gameplay/inventory';
import { CRUMBLE, HOLLOW, LOG_SLOTS, Log, NEST, ageLogs, closeLog, stageOf, stateOf, touchesLog } from '../src/gameplay/logs';
import { newProgress, upgradeProgress } from '../src/gameplay/progress';

const log = (more: Partial<Log> = {}): Log => ({ id: 1, kind: 'tolier', x: 0, z: 0, turn: 0, age: 0, name: '', bag: null, ...more });

it('le tronc devient un nid, puis se vide, puis retourne à la terre', () => {
  const logs = [log()];
  expect(stageOf(logs[0])).toBe('frais');
  ageLogs(logs, NEST);
  expect(stageOf(logs[0])).toBe('nid');
  expect(ageLogs(logs, HOLLOW - NEST)).toEqual([]);
  expect(stageOf(logs[0])).toBe('creux');
  expect(ageLogs(logs, CRUMBLE - HOLLOW)).toEqual(logs);
});

it('un couvercle le garde pour toujours', () => {
  const bag = newBag(), young = log({ age: 1 }), ready = log({ age: HOLLOW });
  expect(closeLog(bag, ready)).toBe(false);
  bag[HAND] = { item: 'couvercle', count: 2 };
  expect(closeLog(bag, young)).toBe(false);
  expect(closeLog(bag, ready)).toBe(true);
  expect(bag[HAND]).toEqual({ item: 'couvercle', count: 1 });
  expect(ready.bag).toHaveLength(LOG_SLOTS);
  expect(closeLog(bag, ready)).toBe(false);
  expect(ageLogs([ready], 100)).toEqual([]);
  expect(stageOf(ready)).toBe('garni');
});

it("garde la place qu'il prend", () => {
  const lying = [log({ turn: Math.PI / 2 })];
  expect(touchesLog(lying, 1.5, 0.3, 0)).toBe(true);
  expect(touchesLog(lying, 0, 1.5, 0)).toBe(false);
  expect(touchesLog(lying, 3.5, 0, 0)).toBe(false);
});

it("une ancienne partie n'a pas encore de tronc", () => {
  const { logs: _, ...old } = newProgress();
  expect(upgradeProgress(JSON.parse(JSON.stringify(old))).logs).toEqual([]);
});

it('la malle dit où il en est quand on le montre', () => {
  const say = (age: number, ready = false) => stateOf(log({ age }), 1, ready).words;
  expect(say(0)).toContain('encore dur');
  expect(say(1)).toContain('trois jours');
  expect(say(2.5)).toContain('la moitié. Encore deux jours');
  expect(say(3.6)).toContain('presque vide. Encore un jour');
  expect(say(5)).toContain('Quatre branches, deux filasses');
  expect(say(5, true)).toContain('en main');
  expect(say(CRUMBLE - 1)).toContain("s'effrite");
});

it('un tronc garni ne montre que son nom', () => {
  expect(stateOf(log({ bag: [{ item: 'graine', count: 4 }], name: 'Graines' }))).toEqual({ label: 'Graines', words: '' });
});
