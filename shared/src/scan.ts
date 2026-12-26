/**
 * Détoure un dessin scanné ou photographié : le papier devient transparent,
 * le crayon et la peinture gardent leur couleur et leur légèreté.
 * Modifie `data` (RVBA, 0 à 255) sur place.
 */
export function clearPaper(data: Uint8ClampedArray, width: number, height: number) {
  // Un dessin déjà détouré n'a pas besoin de nous.
  if (data[3] < 250 && data[(width * height - 1) * 4 + 3] < 250) return;

  const paper = [0, 1, 2].map((c) => {
    const edge: number[] = [];
    const step = Math.max(1, Math.floor((width + height) / 200));
    for (let x = 0; x < width; x += step) edge.push(data[x * 4 + c], data[((height - 1) * width + x) * 4 + c]);
    for (let y = 0; y < height; y += step) edge.push(data[y * width * 4 + c], data[(y * width + width - 1) * 4 + c]);
    edge.sort((a, b) => a - b);
    // Valeur un peu sous la médiane : absorbe le grain et une ombre légère.
    return Math.max(1, edge[Math.floor(edge.length * 0.4)] * 0.97);
  });

  for (let k = 0; k < data.length; k += 4) {
    const ink = [0, 1, 2].map((c) => Math.min(1, data[k + c] / paper[c]));
    const alpha = 1 - Math.min(...ink);
    if (alpha < 0.03) {
      data[k + 3] = 0;
      continue;
    }
    for (let c = 0; c < 3; c++) data[k + c] = 255 * Math.max(0, (ink[c] - (1 - alpha)) / alpha);
    data[k + 3] = 255 * Math.min(1, alpha * 1.08);
  }
}

/** Charge une image et la rend en carré, papier retiré. */
export async function loadDrawing(url: string, size: number): Promise<string> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  const fit = Math.min(size / image.naturalWidth, size / image.naturalHeight);
  const w = Math.round(image.naturalWidth * fit), h = Math.round(image.naturalHeight * fit);
  const x = Math.floor((size - w) / 2), y = Math.floor((size - h) / 2);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, x, y, w, h);
  const pixels = context.getImageData(x, y, w, h);
  clearPaper(pixels.data, w, h);
  context.putImageData(pixels, x, y);
  return canvas.toDataURL();
}
