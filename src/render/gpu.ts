/** « ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 (0x1F08) Direct3D11 vs_5_0 ps_5_0, D3D11) » devient « NVIDIA GeForce RTX 2060 ». */
export function gpuName(card: string): string {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(card)) return 'sans carte graphique !';
  const inside = /^ANGLE \((.*)\)$/.exec(card.trim())?.[1] ?? card, part = inside.split(', ')[1] ?? inside;
  return part.replace(/^ANGLE Metal Renderer: /, '').replace(/^Mesa /, '').replace(/ ?(\(0x[0-9a-f]+\)|Direct3D|OpenGL|\/PCIe).*$/i, '').trim() || card;
}
