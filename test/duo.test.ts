import { describe, expect, it } from 'vitest';
import { Gazette, pack, readHostPose, readStance, towardHour, unpack, visitOf } from '../src/duo/messages';
import { isCode, newCode, readCode, spell } from '../src/duo/link';
import { newProgress } from '../src/gameplay/progress';

const stance = { x: 1, y: 0, z: 2, vx: 0, vy: 0, vz: 0, turn: 1, look: 0, grounded: true, sitting: false, bench: false, painting: false };

describe('balade à deux', () => {
  it('raconte tout une fois, puis seulement ce qui change', () => {
    const p = newProgress(), gazette = new Gazette(), first = JSON.parse(gazette.next(p)!);
    expect(first.eco.plants).toHaveLength(p.eco.plants.length);
    expect(gazette.next(p)).toBeNull();
    p.lamp = 0.5;
    expect(JSON.parse(gazette.next(p)!)).toEqual({ lamp: 0.5 });
    p.eco.insects = 3;
    expect(JSON.parse(gazette.next(p)!)).toEqual({ eco: { insects: 3 } });
  });

  it("garde chez l'hôte son carnet, ses dessins et sa malle", () => {
    const news = JSON.parse(new Gazette().next(newProgress())!);
    for (const key of ['album', 'croquis', 'bag', 'chest', 'herbier', 'survey']) expect(news).not.toHaveProperty(key);
  });

  it("l'invité ouvre la clairière de l'hôte, histoire déjà commencée", async () => {
    const p = newProgress();
    p.day = 9;
    p.eco.plants = [{ id: 1, kind: 'lueur', x: 1.23456, z: 2, g: 1, age: 0 }];
    const visit = visitOf(await unpack(await pack(new Gazette().next(p)!)));
    expect(visit.day).toBe(9);
    expect(visit.intro).toBe('libre');
    expect(visit.eco.plants).toEqual([{ id: 1, kind: 'lueur', x: 1.235, z: 2, g: 1, age: 0 }]);
    expect(visit.eco.bank).toBeDefined();
  });

  it('ne prend que des nombres sensés dans un message', () => {
    expect(readStance(stance)).toEqual(stance);
    expect(readStance({ ...stance, x: 1e9, vx: NaN, sitting: 'oui' })).toMatchObject({ x: 200, vx: 0, sitting: false });
    expect(readStance(null)).toBeNull();
    expect(readStance({ x: 'ici' })).toBeNull();
    expect(readHostPose({ me: stance, trunk: { x: 0, z: 0, turn: 0 }, hour: 25, sky: 'constructor' })).toMatchObject({ hour: 0, sky: 'clair' });
  });

  it("passe minuit sans revenir en arrière", () => {
    expect(towardHour(23.9, 0.1, 0.5)).toBeCloseTo(0, 5);
    expect(towardHour(10, 12, 0.5)).toBeCloseTo(11);
  });

  it('comprend un code dicté, tapé ou collé avec son lien', () => {
    const code = newCode();
    expect(readCode(spell(code))).toBe(code);
    expect(readCode(` ${spell(code).replace(' ', '-')} `)).toBe(code);
    expect(readCode(`https://exemple.fr/jeu/?visite=${code}#x`)).toBe(code);
  });

  it('donne des codes valides', () => {
    expect(isCode(newCode())).toBe(true);
    expect(newCode()).not.toBe(newCode());
    expect(isCode('../../x')).toBe(false);
    expect(isCode(null)).toBe(false);
  });
});
