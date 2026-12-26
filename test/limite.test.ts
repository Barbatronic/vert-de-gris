import { expect, it } from 'vitest';
import { MAX_BEDS, checkDig, newProgress } from '../src/gameplay/progress';

it('au maximum de buttes, le jeu donne la vraie raison', () => {
  const p = newProgress();
  while (p.beds.length < MAX_BEDS) p.beds.push({ ...p.beds[0], x: 40, z: 40 });
  expect(checkDig(p, -4, 1)).toBe('limite');
  p.beds.length = 3;
  expect(checkDig(p, p.beds[0].x, p.beds[0].z)).toBe('butte');
});
