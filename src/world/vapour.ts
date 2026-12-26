import * as THREE from 'three';
import { between, createRng } from '@shared/rng';
import { ATMOSPHERE_GLSL, atmosphere } from '../render/atmosphere';

/** Rouleaux de poussière qui passent au loin, au-dessus de la terre sèche. */
export function createVapour(count: number): THREE.Mesh {
  const rng = createRng(404);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => between(rng, 0, 1)), 4));
  g.instanceCount = count;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: atmosphere,
    vertexShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      attribute vec4 aSeed; varying vec2 vQ; varying float vPower; varying float vSeed; varying vec3 vW;
      void main() {
        vQ = position.xy; vSeed = aSeed.w;
        float a = aSeed.x * 6.2831 + uTime * 0.006 * (aSeed.y - 0.5);
        float r = 13.0 + aSeed.y * 17.0;
        // Ancrés dans le monde, mais toujours autour du joueur ; le vent les pousse.
        vec2 home = vec2(cos(a), sin(a)) * r + uTime * vec2(0.5, 0.27) * uWind * 0.4;
        vec2 spot = mod(home - uPlayer.xz + 32.0, 64.0) - 32.0 + uPlayer.xz;
        vec3 at = vec3(spot.x, 0.7 + aSeed.z * 2.6 + sin(uTime * 0.21 + aSeed.x * 50.0) * 0.4, spot.y);
        vPower = vapour(at) * smoothstep(0.02, 0.4, vapour(at));
        float size = (2.6 + aSeed.z * 3.2) * (vPower > 0.01 ? 1.0 : 0.0);
        vec4 v = viewMatrix * vec4(at, 1.0);
        v.xy += position.xy * vec2(size * 1.5, size);
        vW = at;
        vPower *= smoothstep(0.45, 1.0, pocket(at));
        // Pas de rideau collé à l'œil.
        vPower *= smoothstep(2.0, 7.0, -v.z);
        gl_Position = projectionMatrix * v;
      }
    `,
    fragmentShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      varying vec2 vQ; varying float vPower; varying float vSeed; varying vec3 vW;
      void main() {
        float round = 1.0 - smoothstep(0.25, 1.0, length(vQ));
        float n = texture2D(uNoise, vQ * 0.17 + vSeed * 7.0 + uTime * vec2(0.008, -0.005)).r;
        float alpha = round * smoothstep(0.3, 0.72, n + round * 0.25) * vPower * 0.42;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(vapourColor() * (0.92 + n * 0.3), alpha);
      }
    `,
    transparent: true, depthWrite: false,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}
