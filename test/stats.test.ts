import { describe, expect, it } from 'vitest';
import { Moment, Tally, counterUrl, origin, smoothness } from '../src/stats';

const home: Moment = { day: 1, zone: 'maison', simple: false };
/** Joue `seconds` secondes à `fps` images par seconde. */
const play = (t: Tally, seconds: number, fps: number, now = home) => Array.from({ length: Math.round(seconds * fps) }, () => t.frame(1000 / fps, now)).flat();

describe('statistiques', () => {
  it('écrit une adresse de compteur sans rien de la page', () => {
    const url = new URL(counterUrl('niveau/survie'));
    expect(url.origin + url.pathname).toBe('https://vert-de-gris.goatcounter.com/count');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ p: 'niveau/survie', e: 'true' });
    expect(url.searchParams.has('q')).toBe(false);
  });

  it("garde d'où l'on vient, jamais ce qui suit le « ? »", () => {
    expect(origin('https://barbatronic.fr/jeux?visite=K7M2QX#a', 'barbatronic.github.io')).toBe('barbatronic.fr/jeux');
    expect(origin('https://barbatronic.github.io/vert-de-gris/?visite=K7M2QX', 'barbatronic.github.io')).toBe('');
    expect(origin('', 'barbatronic.github.io')).toBe('');
  });

  it('compte un jour quand il arrive, pas quand on reprend une partie', () => {
    const t = new Tally();
    expect(t.frame(16, { ...home, day: 10 })).toEqual([]);
    expect(t.frame(16, { ...home, day: 11 })).toEqual([]);
    expect(t.frame(16, { ...home, day: 20 })).toEqual(['jour/20']);
    expect(t.frame(16, { ...home, day: 20 })).toEqual([]);
  });

  it('compte chaque biome lointain une fois', () => {
    const t = new Tally();
    expect(t.frame(16, home)).toEqual([]);
    expect(t.frame(16, { ...home, zone: 'est' })).toEqual(['zone/est']);
    expect(t.frame(16, { ...home, zone: 'est' })).toEqual([]);
  });

  it('mesure la fluidité une seule fois, et le temps vraiment joué', () => {
    const t = new Tally();
    expect(t.frame(3_600_000, home)).toEqual([]);
    expect(play(t, 80, 25)).toEqual(['images/complet/20-a-30']);
    expect(play(t, 240, 50)).toEqual(['temps/5-min']);
    expect([10, 20, 30, 60].map(smoothness)).toEqual(['moins-de-20', '20-a-30', '30-a-45', '45-et-plus']);
  });
});
