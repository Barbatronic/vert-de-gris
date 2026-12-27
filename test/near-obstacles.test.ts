import { describe, expect, it } from 'vitest';
import { createRng } from '@shared/rng';
import { NearObstacles } from '../src/world/near-obstacles';

describe('obstacles rangés par case', () => {
  const rng = createRng(5), list = Array.from({ length: 500 }, () => ({ x: (rng() - 0.5) * 200, z: (rng() - 0.5) * 200, r: 0.3 + rng() * 2.2 }));
  const near = new NearObstacles(list);

  it("n'oublie jamais un obstacle assez proche pour toucher, et garde leur ordre", () => {
    for (let n = 0; n < 2000; n++) {
      const x = (rng() - 0.5) * 210, z = (rng() - 0.5) * 210, touching = list.filter((o) => Math.hypot(x - o.x, z - o.z) < o.r + 1);
      expect(near.at(x, z).filter((o) => Math.hypot(x - o.x, z - o.z) < o.r + 1)).toEqual(touching);
    }
  });

  it('en écarte presque tous les autres', () => {
    expect(near.at(0, 0).length).toBeLessThan(40);
    expect(near.at(900, 900)).toEqual([]);
  });
});
