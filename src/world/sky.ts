import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { createNoise, fbm } from '@shared/rng';
import { ATMOSPHERE_GLSL, atmosphere } from '../render/atmosphere';
import { ORDER } from '../render/draw-order';

/** Collé au fond de l'image : le ciel ne se dessine que là où rien d'autre ne l'est. */
const BEHIND = 'gl_Position.z = gl_Position.w * 0.999999;';

/** Ciel, crêtes et colosses lointains : on ne les voit vraiment qu'assis, à hauteur d'œil. */
export function createSky(): THREE.Group {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 16), new THREE.ShaderMaterial({
    uniforms: atmosphere,
    vertexShader: /* glsl */ `
      uniform vec3 uCam; varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + uCam, 1.0); ${BEHIND} }
    `,
    fragmentShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 c = mix(uFogColor * 1.04, uSkyTop, smoothstep(0.0, 0.62, h));
        float s = max(dot(d, uSunDir), 0.0);
        c += uSunColor * (pow(s, 5.0) * 0.16 + pow(s, 60.0) * 0.35) * (1.0 - uCover * 0.9);
        // Disque du soleil, ou de la lune.
        c += uSunColor * smoothstep(0.9987, 0.9992, s) * mix(3.0, 2.2, uNight) * (1.0 - uCover);
        vec2 uv = d.xz / (h + 0.16) * 0.085 + uTime * vec2(0.0011, 0.0006) * (0.6 + uWind);
        float n = texture2D(uNoise, uv).r * 0.62 + texture2D(uNoise, uv * 2.6 + 0.3).g * 0.38;
        float edge = 0.55 - uCover * 0.4;
        float cloud = smoothstep(edge, edge + 0.16, n) * smoothstep(0.015, 0.2, h);
        vec3 lit = uFogColor * 1.12 + uSunColor * (0.10 + 0.16 * pow(s, 3.0)) * (1.0 - uCover * 0.8);
        c = mix(c, mix(lit, uFogColor * 0.86, smoothstep(edge + 0.1, edge + 0.4, n)), cloud * 0.82);
        vec3 cell = floor(d * 150.0);
        float star = step(0.9982, hash31(cell)) * smoothstep(0.08, 0.35, h) * (1.0 - cloud);
        c += vec3(0.8, 0.9, 1.1) * star * uNight * (0.5 + 0.5 * sin(uTime * 2.0 + cell.x));
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    side: THREE.BackSide, depthWrite: false,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = ORDER.sky;
  group.add(dome);

  // Trois rangs de crêtes, de plus en plus pâles.
  const noise = createNoise(501);
  [[104, 13, 17, 0.32], [132, 18, 30, 0.2], [165, 24, 46, 0.1]].forEach(([radius, low, high, dark], rank) => {
    const position: number[] = [], n = 160;
    const top = (i: number) => {
      const a = (i / n) * Math.PI * 2;
      return low + (high - low) * fbm(noise, Math.cos(a) * 3.4 + rank * 20 + 9, Math.sin(a) * 3.4 + 9, 4) * 1.15;
    };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
      const p = (angle: number, y: number) => [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
      position.push(...p(a, -8), ...p(b, -8), ...p(b, top(i + 1)), ...p(a, -8), ...p(b, top(i + 1)), ...p(a, top(i)));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    group.add(silhouette(g, dark, ORDER.sky + 1 + (2 - rank)));
  });

  // Ceux d'avant, immobiles sur l'horizon.
  const b = new MeshBuilder(), c = '#fff';
  const stand = (angle: number, radius: number, scale: number, build: () => void) =>
    b.group({ at: [Math.cos(angle) * radius, 8, Math.sin(angle) * radius], rot: [0, -angle - Math.PI / 2, 0], scale }, build);
  stand(-1.05, 100, 1.5, () => {
    // Moissonneur assis, bras tendu.
    b.cylinder(4, 5, 9, 8, c, { at: [0, 6, 0] }).ball(4.4, c, { at: [0, 11, 0] }).box(4.6, 2.6, 3, c, { at: [0.6, 15.6, 0], rot: [0, 0, 0.12] });
    b.tube([[3.8, 11, 0], [9, 13, 0], [13, 8.5, 0]], 1, c).box(3.4, 1.6, 2, c, { at: [13.6, 7.4, 0], rot: [0, 0, 0.6] });
    b.tube([[-3.8, 11, 0], [-6.5, 7, 0], [-6, 1, 0]], 1, c);
  });
  stand(-2.35, 122, 2, () => {
    // Grue penchée.
    b.box(1.3, 22, 1.3, c, { at: [0, 10, 0], rot: [0, 0, 0.09] }).box(19, 1, 1, c, { at: [4.5, 20.5, 0], rot: [0, 0, 0.2] }).box(0.25, 7, 0.25, c, { at: [12.5, 18.4, 0] });
    b.box(0.3, 13, 0.3, c, { at: [-3.2, 17, 0], rot: [0, 0, 1.1] });
  });
  stand(0.35, 112, 1.6, () => {
    // Cheminées : la machine qui fume encore.
    b.box(16, 6, 6, c, { at: [0, 2, 0] });
    for (const [x, h] of [[-5, 17], [-1, 22], [3.4, 14]]) b.cylinder(1, 1.4, h, 7, c, { at: [x, h / 2 + 4, 0] });
  });
  stand(2.2, 116, 1.4, () => {
    // Arche effondrée.
    b.tube([[-13, 0, 0], [-10, 13, 0], [0, 18, 0], [7, 14, 0]], 1.2, c, 14, 5).cylinder(1.1, 1.6, 9, 6, c, { at: [13, 4, 0], rot: [0, 0, -0.15] });
  });
  group.add(silhouette(b.build(), 0.4, ORDER.sky + 4));
  return group;
}

function silhouette(geometry: THREE.BufferGeometry, dark: number, order: number) {
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { ...atmosphere, uDark: { value: dark } },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); ${BEHIND} }
    `,
    fragmentShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      uniform float uDark; varying vec3 vW;
      void main() {
        vec3 d = normalize(vW - uCam);
        vec3 c = mix(uFogColor, uSkyTop * 0.42, uDark * (1.0 - uCover * 0.5));
        c += uSunColor * pow(max(dot(d, uSunDir), 0.0), 5.0) * 0.10 * (1.0 - uCover);
        // Le pied des reliefs se perd dans la brume.
        c = mix(uFogColor * 1.03, c, smoothstep(2.0, 26.0, vW.y));
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    side: THREE.DoubleSide, depthWrite: false,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return mesh;
}
