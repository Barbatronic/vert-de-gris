import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { damp, dampAngle } from '@shared/math';
import { ATMOSPHERE_GLSL, atmosphere, styledMaterial } from '../render/atmosphere';
import { CLEARING, Pond } from '../world/clearing';
import type { Animal } from './bestiary';
import type { Creature, Threat } from './fauna';

export function createFrog(): { group: THREE.Group; legs: THREE.Object3D; throat: THREE.Object3D } {
  const group = new THREE.Group(), m = styledMaterial({ grain: 0.14 }), skin = '#7f8f3a', rust = '#a35a2e';
  const b = new MeshBuilder();
  b.ball(0.13, skin, { at: [0, 0.09, 0], scale: [0.95, 0.66, 1.15] }).ball(0.1, skin, { at: [0, 0.125, 0.11], scale: [1.05, 0.62, 0.9] }).ball(0.1, '#d6c98e', { at: [0, 0.06, 0.05], scale: [0.95, 0.5, 1.1] });
  for (const s of [-1, 1]) {
    b.ball(0.034, rust, { at: [s * 0.062, 0.185, 0.13] }, 0).box(0.02, 0.02, 0.014, '#17130e', { at: [s * 0.07, 0.19, 0.158] });
    b.tube([[s * 0.09, 0.08, 0.09], [s * 0.13, 0.04, 0.13], [s * 0.12, 0.005, 0.17]], 0.018, skin, 4, 4);
    for (const z of [-0.05, 0.02]) b.box(0.05, 0.012, 0.045, rust, { at: [s * 0.055, 0.17, z - 0.02], rot: [0, 0, -s * 0.4] });
  }
  const c = new MeshBuilder();
  for (const s of [-1, 1]) c.ball(0.06, skin, { at: [s * 0.11, 0.06, -0.05], scale: [0.8, 0.8, 1.6] }).tube([[s * 0.13, 0.05, 0.02], [s * 0.16, 0.015, -0.08], [s * 0.17, 0.006, 0.05]], 0.02, rust, 5, 4);
  const legs = new THREE.Mesh(c.build(), m), throat = new THREE.Mesh(new MeshBuilder().ball(0.055, '#e6dba8').build(), m);
  throat.position.set(0, 0.075, 0.15);
  const body = new THREE.Mesh(b.build(), m);
  body.castShadow = true;
  group.add(body, legs, throat);
  return { group, legs, throat };
}

export function createFish(): { group: THREE.Group; tail: THREE.Object3D } {
  const group = new THREE.Group(), m = styledMaterial({ grain: 0.12 });
  const b = new MeshBuilder().ball(0.12, '#c98a3a', { scale: [0.55, 0.8, 1.9] }).ball(0.1, '#e7cf9a', { at: [0, -0.035, 0.03], scale: [0.5, 0.6, 1.7] });
  // Le piston : trois anneaux de métal clair au milieu du corps.
  for (let i = 0; i < 3; i++) b.box(0.135 - i * 0.012, 0.2 - i * 0.02, 0.026, '#8d9aa0', { at: [0, 0, -0.03 - i * 0.05] });
  b.box(0.012, 0.09, 0.14, '#a0562c', { at: [0, 0.12, -0.02], rot: [-0.25, 0, 0] });
  for (const s of [-1, 1]) b.box(0.014, 0.024, 0.024, '#17130e', { at: [s * 0.05, 0.025, 0.16] }).box(0.09, 0.01, 0.06, '#a0562c', { at: [s * 0.09, -0.04, 0.05], rot: [0, 0, s * 0.5] });
  const tail = new THREE.Group();
  tail.position.z = -0.2;
  tail.add(new THREE.Mesh(new MeshBuilder().box(0.012, 0.17, 0.12, '#a0562c', { at: [0, 0, -0.06] }).build(), m));
  group.add(new THREE.Mesh(b.build(), m), tail);
  return { group, tail };
}

export function createSkater(): THREE.Group {
  const b = new MeshBuilder().ball(0.03, '#3b4046', { scale: [0.7, 0.6, 2.6] }).box(0.02, 0.012, 0.09, '#a9b7bd', { at: [0, 0.018, -0.01] });
  for (const s of [-1, 1]) for (const [z, far] of [[0.05, 0.12], [0, 0.2], [-0.05, 0.17]]) b.tube([[0, 0, z], [s * far * 0.5, 0.055, z * 2.2], [s * far, -0.03, z * 3.4]], 0.005, '#2a2d31', 3, 3);
  return new THREE.Group().add(new THREE.Mesh(b.build(), styledMaterial({ grain: 0.05 })));
}

/** Ombre d'un poisson ou rond dans l'eau, posés juste sur la surface. */
const surface = (ring: boolean) => new THREE.ShaderMaterial({
  uniforms: { ...atmosphere, uPower: { value: 0 } },
  vertexShader: 'varying vec2 vQ; varying vec3 vW; void main() { vQ = position.xz; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
  fragmentShader: `${ATMOSPHERE_GLSL} uniform float uPower; varying vec2 vQ; varying vec3 vW; void main() {
    float d = length(vQ);
    ${ring ? 'float a = smoothstep(0.16, 0.0, abs(d - 0.82)) * uPower * 0.5; gl_FragColor = vec4(applyAir(uFogColor * 1.3 + uSunColor * 0.12, vW), a);'
      : 'float a = (1.0 - smoothstep(0.35, 1.0, d)) * uPower * 0.55; gl_FragColor = vec4(applyAir(vec3(0.02, 0.03, 0.025), vW), a);'}
  }`,
  transparent: true, depthWrite: false,
});
const DISC = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);

interface Swimmer extends Creature { group: THREE.Group; target: THREE.Vector3; rest: number; seed: number; shown: number; leap: number; from: THREE.Vector3 }
interface Frog extends Swimmer { legs: THREE.Object3D; throat: THREE.Object3D; tongue: THREE.Mesh; lick: number; at: THREE.Vector3; hidden: number }
interface Fish extends Swimmer { tail: THREE.Object3D; shade: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> }

/**
 * La vie d'une mare, une fois l'eau revenue. Une seule mare est animée à la fois : la plus proche.
 * Tout le monde y mange des insectes : la grenrouille à la langue, le carpiston en sautant.
 */
export class PondLife {
  readonly group = new THREE.Group();
  /** Un insecte passe à portée : le voici, s'il y en a un. */
  prey: (near: THREE.Vector3, reach: number) => THREE.Vector3 | null = () => null;
  onSplash: (at: THREE.Vector3, big: boolean) => void = () => {};
  onEat: (animal: Animal) => void = () => {};
  onCroak: () => void = () => {};
  private pond: Pond | null = null;
  private frogs: Frog[] = [];
  private fish: Fish[] = [];
  private skaters: Swimmer[] = [];
  private rings: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; age: number; size: number }[] = [];

  constructor(private groundAt: (x: number, z: number) => number) {
    const base = (kind: Animal, i: number, group: THREE.Group): Swimmer => {
      group.visible = false;
      this.group.add(group);
      return { kind, key: `${kind}-${i}`, position: group.position, group, target: new THREE.Vector3(), rest: 1 + i * 2, seed: i * 4.7 + 1, shown: 0, leap: 1, from: new THREE.Vector3() };
    };
    for (let i = 0; i < 4; i++) {
      const { group, legs, throat } = createFrog();
      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: '#d9786a' }));
      tongue.position.set(0, 0.11, 0.17);
      tongue.visible = false;
      group.add(tongue);
      this.frogs.push({ ...base('grenouille', i, group), legs, throat, tongue, lick: 0, at: new THREE.Vector3(), hidden: 0 });
    }
    for (let i = 0; i < 4; i++) {
      const { group, tail } = createFish(), shade = new THREE.Mesh(DISC, surface(false));
      shade.renderOrder = 2;
      this.group.add(shade);
      this.fish.push({ ...base('poisson', i, group), tail, shade });
    }
    for (let i = 0; i < 4; i++) this.skaters.push(base('gerris', i, createSkater()));
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(DISC, surface(true));
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.rings.push({ mesh, age: 9, size: 1 });
    }
  }

  get creatures(): Creature[] {
    return [...this.frogs.filter((f) => f.shown > 0.6 && f.hidden <= 0), ...this.fish.filter((f) => f.shown > 0.6).map((f) => ({ kind: f.kind, key: f.key, position: f.shade.position })), ...this.skaters.filter((s) => s.shown > 0.6)];
  }

  hold(key: string, seconds: number) {
    const all: Swimmer[] = [...this.frogs, ...this.fish, ...this.skaters], one = all.find((s) => s.key === key);
    if (!one) return;
    one.rest = Math.max(one.rest, seconds);
    one.target.copy(one.position);
    one.leap = 1;
  }

  /** Un point sur l'eau, ou au bord. */
  private spot(pond: Pond, shore: boolean, out = new THREE.Vector3()) {
    for (let n = 0; n < 24; n++) {
      const a = Math.random() * 6.283, r = Math.random() * (pond.r + 4), x = pond.x + Math.cos(a) * r, z = pond.z + Math.sin(a) * r, h = this.groundAt(x, z) - CLEARING.waterY;
      if (shore ? h > 0.02 && h < 0.28 : h < -0.35) return out.set(x, shore ? h + CLEARING.waterY : CLEARING.waterY, z);
    }
    return out.set(pond.x, CLEARING.waterY, pond.z);
  }

  private ripple(at: THREE.Vector3, size: number) {
    const ring = this.rings.reduce((a, b) => (a.age > b.age ? a : b));
    ring.mesh.position.copy(at).setY(CLEARING.waterY + 0.025);
    ring.age = 0;
    ring.size = size;
  }

  /** `counts` : bêtes que la mare nourrit en ce moment. */
  update(dt: number, time: number, pond: Pond | null, counts: { frogs: number; fish: number }, threat: Threat) {
    for (const ring of this.rings) {
      ring.age += dt;
      ring.mesh.visible = ring.age < 1.6;
      ring.mesh.scale.setScalar(ring.size * (0.15 + ring.age * 0.75));
      ring.mesh.material.uniforms.uPower.value = Math.max(0, 1 - ring.age / 1.6);
    }
    if (pond !== this.pond) {
      this.pond = pond;
      for (const s of [...this.frogs, ...this.fish, ...this.skaters]) s.shown = 0;
      if (pond) {
        for (const f of this.frogs) f.position.copy(this.spot(pond, true)), f.target.copy(f.position), (f.leap = 1);
        for (const f of [...this.fish, ...this.skaters]) f.position.copy(this.spot(pond, false)), f.target.copy(f.position), (f.leap = 1);
      }
    }
    if (!pond) {
      for (const s of [...this.frogs, ...this.fish, ...this.skaters]) s.group.visible = false;
      for (const f of this.fish) f.shade.visible = false;
      return;
    }
    const night = atmosphere.uNight.value;
    const range = (s: Swimmer) => Math.hypot(s.position.x - threat.at.x, s.position.z - threat.at.z);

    this.frogs.forEach((f, i) => {
      f.hidden -= dt;
      f.shown = damp(f.shown, i < Math.round(counts.frogs) && f.hidden <= 0 ? 1 : 0, f.hidden > 0 ? 9 : 2, dt);
      f.group.visible = f.shown > 0.02;
      f.group.scale.setScalar(1.3 * Math.max(0.01, f.shown));
      if (!f.group.visible) return;
      const jumping = f.leap < 1;
      if (jumping) {
        f.leap = Math.min(1, f.leap + dt / 0.5);
        f.position.lerpVectors(f.from, f.target, f.leap).y += Math.sin(f.leap * Math.PI) * 0.5;
        if (f.leap >= 1 && this.groundAt(f.target.x, f.target.z) < CLEARING.waterY - 0.05) {
          // Plouf : elle attend au fond que ça se calme.
          this.onSplash(f.target, true);
          this.ripple(f.target, 1.1);
          f.hidden = 6 + Math.random() * 6;
          this.spot(pond, true, f.position);
          f.target.copy(f.position);
        }
      } else if (!threat.calm && f.lick <= 0 && range(f) < (threat.speed > 3.6 ? 5 : threat.speed > 1.4 ? 2 : 0)) {
        this.spot(pond, false, f.target);
        f.from.copy(f.position);
        f.target.lerp(f.position, 0.45);
        f.leap = 0;
      } else if ((f.rest -= dt) <= 0) {
        f.rest = 2 + Math.random() * 5;
        const fly = this.prey(f.position, 1.9);
        if (fly && Math.random() < 0.8) {
          f.at.copy(fly);
          f.lick = 0.32;
          this.onEat('grenouille');
        } else if (Math.random() < 0.4) {
          const next = this.spot(pond, true);
          if (next.distanceTo(f.position) < 5) {
            f.from.copy(f.position);
            f.target.copy(next);
            f.leap = 0;
          }
        } else if (Math.random() < 0.25 + night * 0.5) this.onCroak();
      }
      const face = f.lick > 0 ? f.at : f.leap < 1 ? f.target : null;
      if (face) f.group.rotation.y = dampAngle(f.group.rotation.y, Math.atan2(face.x - f.position.x, face.z - f.position.z), 16, dt);
      f.legs.scale.z = f.leap < 1 ? 1 + Math.sin(f.leap * Math.PI) * 1.5 : 1;
      f.throat.scale.setScalar(0.75 + Math.max(0, Math.sin(time * 5 + f.seed)) * (0.35 + night * 0.4));
      f.lick -= dt;
      f.tongue.visible = f.lick > 0;
      if (f.lick > 0) f.tongue.scale.z = Math.sin((1 - f.lick / 0.32) * Math.PI) * Math.min(1.6, f.at.distanceTo(f.position) / 1.3) + 0.01;
    });

    this.fish.forEach((f, i) => {
      f.shown = damp(f.shown, i < Math.round(counts.fish) ? 1 : 0, 1.5, dt);
      const alive = f.shown > 0.02, jumping = f.leap < 1;
      f.shade.visible = alive;
      f.group.visible = alive && jumping;
      if (!alive) return;
      const dx = f.target.x - f.position.x, dz = f.target.z - f.position.z, gap = Math.hypot(dx, dz);
      if (jumping) {
        // Il sort de l'eau, gobe, et retombe un peu plus loin.
        f.leap = Math.min(1, f.leap + dt / 0.75);
        f.position.lerpVectors(f.from, f.target, f.leap);
        f.group.position.y = CLEARING.waterY - 0.25 + Math.sin(f.leap * Math.PI) * 1.15;
        f.group.rotation.x = Math.cos(f.leap * Math.PI) * -1.05;
        f.tail.rotation.y = Math.sin(time * 30) * 0.5;
        if (f.leap >= 1) {
          this.onSplash(f.target, false);
          this.ripple(f.target, 1.3);
        }
      } else {
        f.rest -= dt;
        // Une ombre qui court sur la berge : ils filent.
        const scared = !threat.calm && threat.speed > 3.6 && range(f) < 4.5;
        if (gap < 0.2 || scared) {
          if (f.rest <= 0 || scared) {
            const fly = scared ? null : this.prey(f.position, 2.4);
            f.rest = 1 + Math.random() * 4;
            this.spot(pond, false, f.target);
            if (fly || (!scared && Math.random() < 0.09)) {
              f.from.copy(f.position);
              f.target.lerp(f.position, 0.72);
              f.leap = 0;
              this.ripple(f.position, 0.9);
              if (fly) this.onEat('poisson');
            }
          }
        } else {
          const speed = Math.min(1.6, 0.35 + gap * 0.35) * (threat.speed > 3.6 && range(f) < 6 ? 2.4 : 1);
          f.position.x += (dx / gap) * speed * dt;
          f.position.z += (dz / gap) * speed * dt;
        }
        f.position.y = CLEARING.waterY;
      }
      if (gap > 0.05) f.group.rotation.y = dampAngle(f.group.rotation.y, Math.atan2(dx, dz), 5, dt);
      f.shade.position.set(f.position.x, CLEARING.waterY + 0.02, f.position.z);
      f.shade.rotation.y = f.group.rotation.y + Math.sin(time * 6 + f.seed) * 0.12;
      f.shade.scale.set(0.13, 1, 0.36);
      f.shade.material.uniforms.uPower.value = f.shown * (jumping ? 0.3 : 0.75 + Math.sin(time * 0.7 + f.seed) * 0.2);
    });

    this.skaters.forEach((s, i) => {
      s.shown = damp(s.shown, i < 1 + Math.round(counts.fish * 0.7 + 0.4) && atmosphere.uRain.value < 0.3 ? 1 : 0, 1.5, dt);
      s.group.visible = s.shown > 0.02;
      s.group.scale.setScalar(1.35 * Math.max(0.01, s.shown));
      if (!s.group.visible) return;
      // Une glissade, une pause, une glissade.
      const gap = Math.hypot(s.target.x - s.position.x, s.target.z - s.position.z);
      s.position.x = damp(s.position.x, s.target.x, 5, dt);
      s.position.z = damp(s.position.z, s.target.z, 5, dt);
      s.position.y = CLEARING.waterY + 0.05;
      if (gap > 0.1) s.group.rotation.y = dampAngle(s.group.rotation.y, Math.atan2(s.target.x - s.position.x, s.target.z - s.position.z), 9, dt);
      if ((s.rest -= dt) <= 0) {
        s.rest = 0.5 + Math.random() * 2.2;
        const a = Math.random() * 6.283, x = s.position.x + Math.cos(a) * 0.9, z = s.position.z + Math.sin(a) * 0.9;
        if (this.groundAt(x, z) < CLEARING.waterY - 0.12) {
          s.target.set(x, 0, z);
          this.ripple(s.position, 0.35);
        }
      }
    });
  }
}
