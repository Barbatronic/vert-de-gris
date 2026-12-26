import { describe, expect, it } from 'vitest';
import { PAGES, Page, canTear, keepPage, nextPage, tearPage } from '../src/gameplay/album';
import { newProgress, upgradeProgress } from '../src/gameplay/progress';

const page = (day: number, id = `j${day}`): Page => ({ id, day, hour: 12, sky: 'Clair', notes: [] });
const full = () => Array.from({ length: PAGES }, (_, i) => page(i + 1));

describe('album', () => {
  it('garde une page par jour : repeindre remplace celle du jour', () => {
    const album: Page[] = [];
    keepPage(album, page(1));
    keepPage(album, page(2));
    expect(nextPage(album, 2)).toBe('refaire');
    keepPage(album, page(2, 'mieux'));
    expect(album.map((p) => p.id)).toEqual(['j1', 'mieux']);
  });

  it('plein, il refuse un nouveau jour tant qu\'on n\'arrache rien', () => {
    const album = full();
    expect(keepPage(album, page(99))).toBe(false);
    expect(album).toHaveLength(PAGES);
    expect(tearPage(album, 4)).toBe(true);
    expect(keepPage(album, page(99))).toBe(true);
    expect(album[album.length - 1].day).toBe(99);
  });

  it('protège la première page', () => {
    const album = full();
    expect(canTear(album, 0)).toBe(false);
    expect(tearPage(album, 0)).toBe(false);
    expect(tearPage(album, PAGES)).toBe(false);
    expect(album).toHaveLength(PAGES);
  });

  it("reprend l'unique aquarelle des anciennes parties", () => {
    const { album: _, ...old } = newProgress();
    const survey = { image: 'data:image/webp;base64,AA==', day: 3, hour: 9, sky: 'Clair', notes: ['Du vent.'], counts: {}, reach: 8, trees: 1 };
    const p = upgradeProgress({ ...old, survey });
    expect(p.album).toHaveLength(1);
    expect(p.album[0]).toMatchObject({ day: 3, notes: ['Du vent.'], image: survey.image });
    expect(p.survey).toEqual({ counts: {}, reach: 8, trees: 1 });
  });
});
