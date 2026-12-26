import { expect, it } from 'vitest';
import { BPM, compose } from '../src/music';

it('compose des musiques lentes, de deux à quatre minutes, toutes différentes', () => {
  expect(BPM).toBeLessThan(60);
  const all = Array.from({ length: 30 }, (_, i) => compose(i + 1));
  for (const { notes, length } of all) {
    expect(length).toBeGreaterThan(120);
    expect(length).toBeLessThan(240);
    expect(notes.filter((n) => n.voice === 'piano').length).toBeGreaterThan(80);
    expect(notes.filter((n) => n.voice === 'ocarina').length).toBeGreaterThan(10);
    // L'ocarina reste grave : trop haut, il siffle.
    for (const n of notes) if (n.voice === 'ocarina') expect(n.hz).toBeLessThan(700);
    // Elle entre et sort doucement.
    const loud = (from: number, to: number) => notes.filter((n) => n.at >= from && n.at < to).reduce((s, n) => s + n.loud, 0);
    expect(loud(0, 10)).toBeLessThan(loud(length / 2, length / 2 + 10));
    for (const n of notes) expect(n.hz).toBeGreaterThan(50);
  }
  expect(new Set(all.map((s) => s.notes.map((n) => n.hz.toFixed(0)).join())).size).toBe(30);
});
