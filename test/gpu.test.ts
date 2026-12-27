import { expect, it } from 'vitest';
import { gpuHelp, gpuName, isSmall } from '../src/render/gpu';

it('nomme la carte graphique en clair', () => {
  expect(gpuName('ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 (0x00001F08) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('NVIDIA GeForce RTX 2060');
  expect(gpuName('ANGLE (Intel, Intel(R) UHD Graphics (0x0000A788) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('Intel(R) UHD Graphics');
  expect(gpuName('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)')).toBe('Apple M2');
  expect(gpuName('ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 2060/PCIe/SSE2, OpenGL 4.5.0)')).toBe('NVIDIA GeForce RTX 2060');
  expect(gpuName('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)')).toBe('sans carte graphique !');
  expect(gpuName('Mali-G78')).toBe('Mali-G78');
});

it("n'explique le réglage de Windows qu'à ceux qui en ont besoin", () => {
  expect(gpuHelp('Intel(R) UHD Graphics', true).steps).toHaveLength(4);
  expect(gpuHelp('NVIDIA GeForce RTX 2060', true).steps).toHaveLength(0);
  expect(gpuHelp('Intel(R) UHD Graphics', false).steps).toHaveLength(0);
  expect(isSmall('Intel(R) Arc(TM) A770 Graphics')).toBe(false);
});
