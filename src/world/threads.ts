import * as THREE from 'three';
import { THREAD, Eco, isTreeKind } from '../gameplay/eco';
import { isMushroom } from '../gameplay/species';
import { ATMOSPHERE_GLSL, atmosphere } from '../render/atmosphere';
import type { Terrain } from './terrain';

const STEPS = 9, MAX = 170;

/** Les fils des champignons : la nuit, ils luisent au ras du sol, d'un arbre à l'autre. */
export class Threads {
  readonly mesh: THREE.LineSegments;
  private geometry = new THREE.BufferGeometry();

  constructor(private terrain: Terrain) {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * STEPS * 6), 3));
    this.geometry.setAttribute('aRun', new THREE.BufferAttribute(new Float32Array(MAX * STEPS * 4), 2));
    this.geometry.setDrawRange(0, 0);
    this.mesh = new THREE.LineSegments(this.geometry, new THREE.ShaderMaterial({
      uniforms: atmosphere,
      vertexShader: 'attribute vec2 aRun; varying vec2 vRun; varying vec3 vW; void main() { vRun = aRun; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        ${ATMOSPHERE_GLSL}
        varying vec2 vRun; varying vec3 vW;
        void main() {
          // Une lueur part d'un bout et file vers l'autre, puis attend.
          float beat = fract(uTime * 0.16 + vRun.y) * 2.2;
          float pulse = smoothstep(0.22, 0.0, abs(vRun.x - beat));
          float power = uNight * (0.16 + pulse * 1.5) * (1.0 - smoothstep(20.0, 34.0, distance(vW.xz, uFocus.xz)));
          if (power < 0.01) discard;
          gl_FragColor = vec4(mix(vec3(0.25, 0.62, 0.5), vec3(1.0, 0.72, 0.28), pulse) * power, 1.0);
        }
      `,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  /** Retisse le réseau : chaque champignon mûr tient les arbres proches, et ces arbres se tiennent entre eux. */
  weave(eco: Eco) {
    const caps = eco.plants.filter((p) => isMushroom(p.kind) && p.g >= 1), trees = eco.plants.filter((p) => isTreeKind(p.kind) && p.g > 0.3);
    const links: [number, number, number, number][] = [], fed = new Set<(typeof trees)[number]>();
    for (const c of caps) for (const t of trees) if (Math.hypot(c.x - t.x, c.z - t.z) < THREAD) {
      links.push([c.x, c.z, t.x, t.z]);
      fed.add(t);
    }
    const held = [...fed];
    held.forEach((a, i) => held.slice(i + 1).forEach((b) => Math.hypot(a.x - b.x, a.z - b.z) < 6.2 && links.push([a.x, a.z, b.x, b.z])));
    const at = this.geometry.attributes.position as THREE.BufferAttribute, run = this.geometry.attributes.aRun as THREE.BufferAttribute;
    let k = 0;
    for (const [ax, az, bx, bz] of links.slice(0, MAX)) {
      const seed = ((ax * 12.9 + bz * 7.7) % 1 + 1) % 1, nx = -(bz - az), nz = bx - ax;
      const point = (n: number) => {
        const t = n / STEPS, sway = Math.sin(t * Math.PI) * Math.sin(t * 7 + seed * 9) * 0.13, x = ax + (bx - ax) * t + nx * sway, z = az + (bz - az) * t + nz * sway;
        at.setXYZ(k, x, this.terrain.heightAt(x, z) + 0.07, z);
        run.setXY(k++, t, seed);
      };
      for (let n = 0; n < STEPS; n++) {
        point(n);
        point(n + 1);
      }
    }
    this.geometry.setDrawRange(0, k);
    at.needsUpdate = run.needsUpdate = true;
  }
}
