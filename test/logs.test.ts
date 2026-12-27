import { expect, it } from 'vitest';
import { HAND, newBag } from '../src/gameplay/inventory';
import { CRUMBLE, HOLLOW, LOG_SLOTS, Log, NEST, ageLogs, closeLog, contentsOf, stageOf, touchesLog } from '../src/gameplay/logs';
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

it("dit ce qu'il contient, et la place qu'il prend", () => {
  expect(contentsOf([null, null])).toBe('Vide');
  expect(contentsOf([{ item: 'branche', count: 2 }, null, { item: 'graine', count: 30 }, { item: 'graine', count: 10 }])).toBe('Graine de diodelle × 40, Branche × 2');
  const lying = [log({ turn: Math.PI / 2 })];
  expect(touchesLog(lying, 1.5, 0.3, 0)).toBe(true);
  expect(touchesLog(lying, 0, 1.5, 0)).toBe(false);
  expect(touchesLog(lying, 3.5, 0, 0)).toBe(false);
});

it("une ancienne partie n'a pas encore de tronc", () => {
  const { logs: _, ...old } = newProgress();
  expect(upgradeProgress(JSON.parse(JSON.stringify(old))).logs).toEqual([]);
});
