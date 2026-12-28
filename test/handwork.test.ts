import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Hands, Handwork, Task, handsAt } from '../src/actors/handwork';
import { RECIPES } from '../src/gameplay/crafting';

const blank = (): Hands => ({ work: new THREE.Vector3(), hold: new THREE.Vector3(), aim: new THREE.Vector3() });

describe('bricolage', () => {
  it('chaque recette se taille, se frappe, puis se noue', () => {
    for (const { makes, needs, seconds } of RECIPES) {
      const { fibre = 0, branche = 0 } = needs, hands = new Handwork(fibre / (fibre + branche), seconds), hits: Task[] = [];
      for (let t = 0; t < seconds; t += 1 / 60) if (hands.update(1 / 60, t / seconds)) hits.push(hands.task);
      expect(new Set(hits), makes).toEqual(new Set(['taille', 'frappe', 'noue']));
      expect(hits.at(-1), makes).toBe('noue');
      // Ni silence, ni mitraillette.
      expect(hits.length / seconds, makes).toBeGreaterThan(0.8);
      expect(hits.length / seconds, makes).toBeLessThan(2.4);
    }
  });

  it('les mains reviennent où le geste a commencé, sans jamais se croiser', () => {
    for (const task of ['taille', 'frappe', 'noue'] as Task[]) {
      const start = handsAt(task, 0, blank()), end = handsAt(task, 1, blank());
      expect(start.work.distanceTo(end.work), task).toBeLessThan(0.001);
      for (let b = 0; b <= 1; b += 0.05) {
        const h = handsAt(task, b, blank());
        expect(h.hold.x - h.work.x, task).toBeGreaterThan(0.15);
      }
    }
  });
});
