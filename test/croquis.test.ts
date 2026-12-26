import { expect, it } from 'vitest';
import { keepCroquis, oneOf } from '../src/gameplay/intro';
import { newProgress, upgradeProgress } from '../src/gameplay/progress';

it("un dessin montré au géant le reste d'une partie à l'autre", () => {
  const p = newProgress();
  keepCroquis(p, { id: 'a', day: 1 });
  p.croquis[0].shown = true;
  expect(upgradeProgress(JSON.parse(JSON.stringify(p))).croquis[0].shown).toBe(true);
});

it('nomme plantes et arbres avec le bon article', () => {
  expect(oneOf('lueur')).toBe('une diodelle');
  expect(oneOf('tolier')).toBe('un tôlier');
  expect(oneOf('papillon')).toBe('un voltillon');
});
