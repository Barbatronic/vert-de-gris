import { describe, expect, it } from 'vitest';
import { CLIMB, PathGrid, Point, WALL } from '../src/path-grid';

const length = (from: Point, path: Point[]) => path.reduce((sum, p, i) => sum + Math.hypot(p.x - (path[i - 1] ?? from).x, p.z - (path[i - 1] ?? from).z), 0);

describe('déplacement au clic', () => {
  const from = { x: -8, z: 0 }, to = { x: 8, z: 0 };

  it('va tout droit quand rien ne gêne', () => {
    expect(new PathGrid(12).find(from, to)).toEqual([to]);
  });

  it('contourne un mur sans le traverser', () => {
    const grid = new PathGrid(12);
    grid.mark(0, 0, 3, WALL);
    const path = grid.find(from, to);
    expect(path.at(-1)).toEqual(to);
    [from, ...path].forEach((p, i, all) => i && expect(grid.clear(all[i - 1], p)).toBe(true));
    expect(length(from, path)).toBeLessThan(20);
  });

  it("s'arrête au plus près d'un but inaccessible", () => {
    const grid = new PathGrid(12);
    grid.mark(8, 0, 2, WALL);
    const end = grid.find(from, to).at(-1)!;
    expect(Math.hypot(end.x - 8, end.z)).toBeLessThan(3);
    expect(Math.hypot(end.x - 8, end.z)).toBeGreaterThan(2);
  });

  it('ne grimpe que si le but est en hauteur', () => {
    const grid = new PathGrid(12);
    grid.mark(0, 0, 1.5, CLIMB);
    const around = grid.find(from, to);
    expect(around.every((p) => Math.hypot(p.x, p.z) > 1.4)).toBe(true);
    expect(grid.find(from, { x: 0, z: 0 }).at(-1)).toEqual({ x: 0, z: 0 });
  });
});
