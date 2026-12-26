import { describe, expect, it } from 'vitest';
import { CIRCLE, SHEETS, campTopics, keepCroquis, keepInside, picturesOf } from '../src/gameplay/intro';
import { OLD_TREE } from '../src/gameplay/eco';
import { newProgress, upgradeProgress } from '../src/gameplay/progress';

describe('début', () => {
  it("retient le joueur dans le petit bout de terre", () => {
    const p = { x: CIRCLE.x + 20, z: CIRCLE.z };
    expect(keepInside(p)).toBe(true);
    expect(p.x).toBeCloseTo(CIRCLE.x + CIRCLE.r);
    expect(keepInside({ x: CIRCLE.x, z: CIRCLE.z + 1 })).toBe(false);
  });

  it('les fleurs et les buttes sont dans le cercle', () => {
    const { eco, beds } = newProgress();
    for (const at of [...eco.plants.filter((w) => !w.dead && w.kind !== 'tolier'), ...beds]) expect(keepInside({ x: at.x, z: at.z })).toBe(false);
  });

  it('une ancienne partie ne revoit pas le réveil', () => {
    const { intro: _, croquis: __, ...old } = newProgress();
    const p = upgradeProgress(old);
    expect(p.intro).toBe('libre');
    expect(p.croquis).toEqual([]);
  });
});

describe('vieil arbre', () => {
  it("suit sa nouvelle place dans une partie déjà commencée", () => {
    const p = newProgress(), tree = p.eco.plants.find((w) => w.kind === 'tolier' && !w.dead)!;
    Object.assign(tree, { x: -6.2, z: 1.7, wood: 0.5 });
    const after = upgradeProgress(p).eco.plants.find((w) => w.id === tree.id)!;
    expect([after.x, after.z, after.wood]).toEqual([OLD_TREE.x, OLD_TREE.z, 0.5]);
  });
});

describe('malle au camp', () => {
  it('parle de la voile tant qu\'elle manque, puis d\'autre chose', () => {
    const p = newProgress();
    expect(campTopics(p)[0]).toBe('toile');
    p.bag[0] = { item: 'toile', count: 1 };
    expect(campTopics(p)[0]).toBe('tendre');
    p.camp.tent = true;
    expect(campTopics(p)).not.toContain('toile');
    expect(campTopics(p).at(-1)).toBe('calme');
  });
});

describe('croquis', () => {
  it('le nombre de feuilles est compté, et les images sont gardées avec la partie', () => {
    const p = newProgress();
    for (let i = 0; i < SHEETS; i++) expect(keepCroquis(p, { id: `c${i}`, day: 1 })).toBe(true);
    expect(keepCroquis(p, { id: 'trop', day: 1 })).toBe(false);
    p.album.push({ id: 'j1', day: 1, hour: 12, sky: '', notes: [] });
    expect(picturesOf(p)).toEqual(['j1', ...p.croquis.map((c) => c.id)]);
  });
});
