import { expect, it } from 'vitest';
import { clearPaper } from '../src/scan';

const image = (pixels: number[][]) => new Uint8ClampedArray(pixels.flat());
const paper = [238, 230, 214, 255];

it('retire le papier et garde le trait', () => {
  const pixels = Array.from({ length: 81 }, () => [...paper]);
  pixels[40] = [60, 55, 50, 255];
  pixels[41] = [230, 120, 70, 255];
  const data = image(pixels);
  clearPaper(data, 9, 9);
  expect(data[3]).toBe(0);
  expect(data[40 * 4 + 3]).toBeGreaterThan(180);
  // La peinture orange reste orange.
  expect(data[41 * 4]).toBeGreaterThan(data[41 * 4 + 2] + 100);
});

it('laisse intact un dessin déjà détouré', () => {
  const data = image([[0, 0, 0, 0], [10, 20, 30, 255], [10, 20, 30, 255], [0, 0, 0, 0]]);
  const before = [...data];
  clearPaper(data, 2, 2);
  expect([...data]).toEqual(before);
});
