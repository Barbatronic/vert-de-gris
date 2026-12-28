import * as THREE from 'three';
import { between, createRng } from '@shared/rng';
import { ATMOSPHERE_GLSL, atmosphere } from '../render/atmosphere';
import { CLEARING, PONDS } from './clearing';
import { TERRAIN_GLSL, Terrain, terrainUniforms } from './terrain';

/** Étang : reflets du ciel et du soleil, découpés en petits carreaux rétro. */
export function createWater(terrain: Terrain): THREE.Mesh[] {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...atmosphere, ...terrainUniforms(terrain) },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      ${TERRAIN_GLSL}
      varying vec3 vW;
      void main() {
        vec2 p = floor(vW.xz * 7.0) / 7.0;
        // Le niveau est celui de la nappe elle-même : une mare qui se remplit monte peu à peu.
        float depth = vW.y - texture2D(uData, terrainUv(vW.xz)).r;
        float a = texture2D(uNoise, p * 0.07 + uTime * vec2(0.012, 0.007)).r;
        float b = texture2D(uNoise, p * 0.11 - uTime * vec2(0.009, 0.013)).g;
        vec3 n = normalize(vec3((a - 0.5) * 0.9, 1.0, (b - 0.5) * 0.9));
        vec3 view = normalize(uCam - vW);
        float fresnel = 0.10 + 0.75 * pow(1.0 - max(dot(view, n), 0.0), 2.2);
        vec3 deep = mix(vec3(0.055, 0.075, 0.035), vec3(0.012, 0.035, 0.035), smoothstep(0.1, 1.2, depth));
        vec3 light = mix(uFogColor, vec3(0.20, 0.34, 0.42) * (0.25 + dot(uFogColor, vec3(0.5))), 0.55) + uSunColor * 0.05;
        vec3 c = mix(deep * (0.4 + uSunColor * 0.5 + uFogColor), light * mix(0.55, 1.0, smoothstep(0.35, 0.62, b)), fresnel);
        // Traînée de soleil étirée vers nous, même quand il n'est pas pile en face.
        vec3 h = normalize((view + uSunDir) * vec3(0.42, 1.0, 0.42));
        float glint = pow(max(dot(n, h), 0.0), 70.0);
        glint *= 1.0 - uCover;
        c += uSunColor * step(0.45, glint * (0.6 + 0.8 * hash31(vec3(p * 7.0, floor(uTime * 3.0))))) * 0.55 + uSunColor * glint * 0.15;
        float edge = depth + (a - 0.5) * 0.22 + sin(uTime * 0.8) * 0.015;
        c = mix(c, light * 1.15, (1.0 - smoothstep(0.03, 0.10, edge)) * 0.55);
        // Ronds dans l'eau quand il pleut.
        vec2 cell = floor(vW.xz * 1.6), inside = fract(vW.xz * 1.6) - 0.5;
        float dice = hash31(vec3(cell, 3.0)), beat = fract(uTime * 0.9 + dice);
        float ring = smoothstep(0.05, 0.0, abs(length(inside) - beat * 0.45)) * (1.0 - beat);
        c += light * ring * uRain * 0.8;
        gl_FragColor = vec4(applyAir(c, vW), smoothstep(-0.02, 0.35, depth) * 0.35 + 0.6);
      }
    `,
    transparent: true,
  });
  return PONDS.map(({ id, x, z, r }) => {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(id === 'maison' ? 17 : r + 6, 32).rotateX(-Math.PI / 2), material);
    mesh.position.set(x, CLEARING.waterY, z);
    return mesh;
  });
}

/** Rayons de lumière qui percent entre les arbres. */
export function createShafts(count: number): THREE.Mesh {
  const rng = createRng(21);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) data.set([between(rng, -20, 20), between(rng, -20, 13), between(rng, 0.5, 2.1), rng()], i * 4);
  geometry.setAttribute('aRay', new THREE.InstancedBufferAttribute(data, 4));
  geometry.instanceCount = count;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: atmosphere,
    vertexShader: /* glsl */ `
      attribute vec4 aRay; varying vec2 vQ; varying float vSeed; varying vec3 vW;
      uniform vec3 uSunDir, uCam;
      void main() {
        vQ = position.xy; vSeed = aRay.w;
        vec3 foot = vec3(aRay.x, -1.0, aRay.y);
        vec3 dir = normalize(uSunDir + vec3(0.0, 0.12, 0.0));
        vec3 side = normalize(cross(dir, uCam - foot));
        vW = foot + dir * position.y * 21.0 + side * position.x * aRay.z * (1.0 + position.y * 0.4);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      uniform float uShaft; varying vec2 vQ; varying float vSeed; varying vec3 vW;
      void main() {
        float across = pow(clamp(1.0 - abs(vQ.x), 0.0, 1.0), 1.6);
        float along = smoothstep(0.0, 0.22, vQ.y) * smoothstep(1.0, 0.45, vQ.y);
        float dust = texture2D(uNoise, vec2(vQ.x * 0.2 + vSeed, vQ.y * 0.5 - uTime * 0.006)).r;
        float life = 0.5 + 0.5 * sin(uTime * 0.16 + vSeed * 40.0);
        float power = across * along * smoothstep(0.25, 0.7, dust) * (0.35 + life * 0.65) * uShaft;
        gl_FragColor = vec4(uSunColor * max(power, 0.0) * 0.085 * cloudShade(vW), 1.0);
      }
    `,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

/** Pollen doré le jour, lucioles la nuit. */
export function createMotes(count: number): THREE.Points {
  const rng = createRng(33), box = 38;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: count * 3 }, (_, i) => rng() * (i % 3 === 1 ? 5 : box)), 3));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => rng()), 1));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { ...atmosphere, uPixel: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSeed; varying float vPower; varying float vFly; varying vec3 vW;
      uniform float uTime, uNight, uPixel; uniform vec4 uDrift; uniform vec3 uFocus;
      void main() {
        float t = uTime * (0.25 + aSeed * 0.3) + aSeed * 90.0;
        vec3 p = position + vec3(sin(t) * 1.3, sin(t * 1.7) * 0.4, cos(t * 0.8) * 1.3);
        p.xz += uDrift.xy * 0.18 * (1.0 - uNight);
        p.xz += floor((uFocus.xz - p.xz) / ${box.toFixed(1)} + 0.5) * ${box.toFixed(1)};
        vFly = step(aSeed, 0.32) * uNight;
        p.y = mix(p.y + 0.2, 0.5 + position.y * 0.35, vFly);
        float blink = pow(0.5 + 0.5 * sin(uTime * (0.9 + aSeed * 3.0) + aSeed * 70.0), 3.0);
        vPower = mix((0.35 + 0.65 * fract(aSeed * 17.0)) * (1.0 - uNight), blink * 5.0, vFly);
        vPower *= 1.0 - smoothstep(13.0, 18.5, distance(p.xz, uFocus.xz));
        vW = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = max(1.0, mix(1.4, 2.6, vFly) * uPixel);
      }
    `,
    fragmentShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      varying float vPower; varying float vFly; varying vec3 vW;
      void main() {
        vec3 c = mix(uSunColor * 0.75 * cloudShade(vW), vec3(0.75, 1.0, 0.25) * (1.0 - uRain), vFly);
        gl_FragColor = vec4(c * vPower, 1.0);
      }
    `,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }));
  points.frustumCulled = false;
  return points;
}
