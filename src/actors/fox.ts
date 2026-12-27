import * as THREE from 'three';
import { MeshBuilder } from '@shared/mesh-builder';
import { clamp, damp, lerp, smoothstep } from '@shared/math';
import { along, eye, skin, Soft } from './soft';

const RED = '#c8602c', WHITE = '#f0e0c0', DARK = '#4a2e24';
type V = readonly [number, number, number];
/** Une posture : quatre points du dos, le pivot de la tête, les pattes (gauche, droite en miroir) et la queue. */
interface Pose { back: V[]; head: V; tilt: V; front: V; hind: V; tail: V[]; ears: number; pace: number }

const STAND: Pose = {
  back: [[0, 0.27, -0.25], [0, 0.28, -0.14], [0, 0.295, 0.1], [0, 0.37, 0.23]], head: [0, 0.41, 0.13], tilt: [0, 0, 0],
  front: [0.078, 0.035, 0.125], hind: [0.08, 0.035, -0.15], ears: 0, pace: 7,
  tail: [[0, 0.3, -0.2], [0, 0.31, -0.34], [0, 0.43, -0.47], [0, 0.6, -0.46], [0, 0.68, -0.33], [0, 0.62, -0.23], [0, 0.55, -0.25]],
};
const POSES = {
  debout: STAND,
  /** Au trot, la queue s'allonge derrière. */
  trotte: { ...STAND, head: [0, 0.4, 0.16], tilt: [0.06, 0, 0], ears: -0.15, tail: [[0, 0.3, -0.2], [0, 0.31, -0.34], [0, 0.36, -0.49], [0, 0.45, -0.61], [0, 0.55, -0.66], [0, 0.63, -0.62], [0, 0.67, -0.55]] },
  court: { ...STAND, back: [[0, 0.27, -0.28], [0, 0.275, -0.15], [0, 0.28, 0.12], [0, 0.34, 0.26]], head: [0, 0.36, 0.21], tilt: [0.1, 0, 0], ears: -0.75, tail: [[0, 0.29, -0.23], [0, 0.3, -0.38], [0, 0.31, -0.53], [0, 0.32, -0.68], [0, 0.34, -0.82], [0, 0.38, -0.92], [0, 0.42, -1]] },
  assis: {
    back: [[0, 0.08, -0.17], [0, 0.145, -0.185], [0, 0.335, -0.035], [0, 0.46, 0.055]], head: [0, 0.505, 0.03], tilt: [0, 0, 0],
    front: [0.06, 0.035, 0.1], hind: [0.125, 0.035, 0.015], ears: 0, pace: 5,
    tail: [[0.02, 0.1, -0.2], [0.09, 0.1, -0.32], [0.22, 0.11, -0.33], [0.32, 0.12, -0.2], [0.31, 0.115, -0.03], [0.24, 0.085, 0.1], [0.14, 0.05, 0.17]],
  },
  flaire: { ...STAND, back: [[0, 0.28, -0.25], [0, 0.29, -0.14], [0, 0.265, 0.1], [0, 0.28, 0.24]], head: [0, 0.285, 0.24], tilt: [0.86, 0, 0], ears: 0.15, pace: 4.5, tail: [[0, 0.31, -0.2], [0, 0.33, -0.34], [0, 0.4, -0.48], [0, 0.52, -0.55], [0, 0.63, -0.5], [0, 0.66, -0.4], [0, 0.61, -0.34]] },
  dort: {
    back: [[0.12, 0.1, -0.15], [0.0, 0.12, -0.18], [-0.17, 0.12, -0.05], [-0.16, 0.1, 0.1]], head: [-0.1, 0.075, 0.1], tilt: [0.16, 1.05, -0.1],
    front: [0.03, 0.03, 0.06], hind: [0.05, 0.03, 0.02], ears: -0.35, pace: 2.6,
    tail: [[0.12, 0.1, -0.13], [0.24, 0.1, -0.12], [0.33, 0.115, 0], [0.33, 0.125, 0.15], [0.23, 0.115, 0.27], [0.1, 0.09, 0.32], [0, 0.06, 0.31]],
  },
} satisfies Record<string, Pose>;
export type Mood = 'libre' | 'assis' | 'flaire' | 'dort';

const BACK = [0, 0.18, 0.46, 0.667, 0.88, 1], SEGMENTS = 14;
const vec = (v: V) => new THREE.Vector3(...v);
const legs = [[-1, 1], [1, 1], [-1, 0], [1, 0]] as const;
/** Temps du bond : tapi, en l'air, le nez dans l'herbe, puis il se relève. */
const CROUCH = 0.85, AIR = 0.62, NOSE = 0.55, RISE = 0.7, LEAP = 0.95;

/** Rouenard : une seule peau souple, une grosse tête et une grosse queue. */
export class FoxBody {
  readonly group = new THREE.Group();
  private soft: Soft;
  private head = new THREE.Group();
  private ears: THREE.Group[] = [];
  private lids: THREE.Group[] = [];
  private paws: THREE.Mesh[] = [];
  // Posture du moment, qui glisse vers celle qu'on demande.
  private back = STAND.back.map(vec);
  private neck = vec(STAND.head);
  private tilt = vec(STAND.tilt);
  private feet = legs.map(([s, f]) => vec(f ? STAND.front : STAND.hind).multiply(new THREE.Vector3(s, 1, 1)));
  private tail = STAND.tail.map(vec);
  private sway = STAND.tail.map(() => new THREE.Vector3());
  private push = STAND.tail.map(() => new THREE.Vector3());
  // Tampons de dessin.
  private bend = STAND.back.map(vec);
  private spine = BACK.map(() => new THREE.Vector3());
  private limb = [0, 1, 2, 3, 4].map(() => new THREE.Vector3());
  private curl = STAND.tail.map(vec);
  private plume = Array.from({ length: SEGMENTS + 1 }, () => new THREE.Vector3());
  private time = Math.random() * 10;
  private phase = 0;
  private quick = 0;
  private ear = 0;
  private twitch = [0, 0];
  private blink = 0;
  private lid = 1;
  private glance = new THREE.Vector2();
  private turned = new THREE.Vector2();
  private hop = -1;

  constructor(material: THREE.Material) {
    const solid = (b: MeshBuilder) => {
      const m = new THREE.Mesh(b.build(), material);
      m.castShadow = m.receiveShadow = true;
      return m;
    };
    const fat = [0.04, 0.06, 0.115, 0.135, 0.12, 0.08, 0.012];
    this.soft = new Soft([
      { sides: 10, rings: [[0.065, 0.065], [0.128, 0.128], [0.122, 0.118], [0.135, 0.146], [0.112, 0.128], [0.07, 0.085]] },
      ...legs.map(([, f]) => ({ sides: 7, rings: (f ? [[0.054, 0.054], [0.062, 0.064], [0.049, 0.049], [0.043, 0.043], [0.04, 0.04]] : [[0.064, 0.072], [0.076, 0.094], [0.052, 0.058], [0.043, 0.043], [0.04, 0.04]]) as [number, number][] })),
      { sides: 8, rings: Array.from({ length: SEGMENTS + 1 }, (_, i) => {
        const f = (i / SEGMENTS) * (fat.length - 1), k = Math.min(fat.length - 2, Math.floor(f)), r = lerp(fat[k], fat[k + 1], smoothstep(0, 1, f - k));
        return [r * 0.88, r] as [number, number];
      }) },
    ], material);

    // Tout ce qui suit est mesuré depuis le pivot, à la nuque.
    const y = 0.09, z = 0.07, h = new MeshBuilder();
    skin(h, [[z - 0.165, y + 0.005, 0.045, 0.045], [z - 0.135, y + 0.008, 0.1, 0.092], [z - 0.075, y + 0.01, 0.152, 0.13], [z + 0.02, y, 0.18, 0.14], [z + 0.1, y - 0.02, 0.15, 0.112], [z + 0.145, y - 0.035, 0.085, 0.07], [z + 0.215, y - 0.04, 0.052, 0.045], [z + 0.25, y - 0.035, 0.03, 0.028]],
      (px, py, pz) => ((py < y - 0.022 && pz > z - 0.04) || (pz > z + 0.13 && py < y - 0.02) || (Math.abs(px) > 0.1 && py < y && pz > z) ? WHITE : RED), 12);
    h.ball(0.027, '#1f1612', { at: [0, y - 0.022, z + 0.262] }, 1);
    this.head.add(solid(h));
    this.head.rotation.order = 'YXZ';
    for (const s of [-1, 1]) {
      const ear = new THREE.Group(), lid = new THREE.Group(), e = new MeshBuilder(), o = new MeshBuilder();
      e.cylinder(0, 0.088, 0.17, 4, RED, { at: [0, 0.085, 0], rot: [0, 0.78, 0], scale: [1, 1, 0.6] }).cylinder(0, 0.05, 0.1, 4, DARK, { at: [-s * 0.001, 0.07, 0.034], rot: [0, 0.78, 0], scale: [1, 1, 0.7] }).cylinder(0, 0.034, 0.064, 4, DARK, { at: [0, 0.142, 0], rot: [0, 0.78, 0], scale: [1, 1, 0.62] });
      ear.add(solid(e));
      ear.position.set(s * 0.11, y + 0.08, z - 0.03);
      const spark = new MeshBuilder();
      eye(o, spark, s, 0.029, 0.45);
      lid.add(solid(o), solid(spark));
      lid.position.set(s * 0.085, y + 0.008, z + 0.118);
      this.ears.push(ear);
      this.lids.push(lid);
    }
    this.head.add(...this.ears, ...this.lids);
    this.paws = legs.map(() => solid(new MeshBuilder().ball(0.046, DARK, { at: [0, -0.008, 0.012], scale: [0.95, 0.6, 1.25] }, 1)));
    this.group.add(this.soft.mesh, this.head, ...this.paws);

    this.pose(0, 0, 0);
    this.soft.paint(0, (_x, py, pz) => (pz > 0.115 && py < 0.36 ? WHITE : RED));
    legs.forEach((_, i) => this.soft.paint(i + 1, (_x, _y, _z, t) => (t > 0.5 ? DARK : RED)));
    this.soft.paint(5, (_x, _y, _z, t) => (t > 0.7 ? WHITE : RED));
  }

  get leaping() {
    return this.hop >= 0;
  }

  /** Il a entendu quelque chose sous l'herbe : il se tapit, saute, et retombe le nez dedans. */
  pounce() {
    if (this.hop < 0) this.hop = 0;
  }

  /** Surpris en plein bond : il laisse tout tomber. */
  startle() {
    this.hop = -1;
  }

  /**
   * `speed` et `turn` dans son repère à lui (échelle 1). `look` : lacet et hauteur du regard.
   * Renvoie de combien il avance tout seul pendant un bond.
   */
  pose(dt: number, speed: number, turn: number, mood: Mood = 'libre', look?: { yaw: number; pitch: number }): number {
    this.time += dt;
    const { time } = this, still = speed < 0.05 && !this.leaping, asleep = mood === 'dort' && still;
    const before = this.quick;
    this.quick = damp(this.quick, speed, 9, dt);
    const v = this.quick, trot = smoothstep(1.2, 2.2, v), run = smoothstep(2.9, 3.9, v), going = smoothstep(0.03, 0.35, v);
    const want: Pose = still && mood !== 'libre' ? POSES[mood] : run > 0.5 ? POSES.court : trot > 0.5 ? POSES.trotte : STAND;
    const k = dt ? 1 - Math.exp(-want.pace * dt) : 1, to = O;

    this.back.forEach((p, i) => p.lerp(to.set(...want.back[i]), k));
    this.neck.lerp(to.set(...want.head), k);
    this.tilt.lerp(to.set(...want.tilt), k);
    this.ear = lerp(this.ear, want.ears, k);

    // --- Bond : il porte tout le corps, les pattes suivent.
    let lift = 0, pitch = 0, air = 0, low = 0, wiggle = 0, shake = 0, ahead = 0, tuck = 0;
    if (this.leaping) {
      const h = (this.hop += dt);
      if (h < CROUCH) {
        low = smoothstep(0, 0.35, h);
        pitch = low * 0.1;
        wiggle = low * Math.sin(h * 26) * smoothstep(0.3, 0.5, h);
      } else if (h < CROUCH + AIR) {
        const u = (h - CROUCH) / AIR;
        lift = 0.62 * 4 * u * (1 - u) * (1 - u * 0.25) - 0.03 * u;
        pitch = lerp(-0.75, 1.0, smoothstep(0.02, 0.9, u)) * smoothstep(0, 0.12, u);
        low = 1 - smoothstep(0, 0.15, u);
        air = smoothstep(0, 0.1, u) * (1 - smoothstep(0.9, 1, u));
        tuck = Math.sin(u * Math.PI);
        ahead = (LEAP * dt) / AIR;
      } else if (h < CROUCH + AIR + NOSE) {
        const u = (h - CROUCH - AIR) / NOSE;
        pitch = lerp(1.0, 0.62, smoothstep(0, 0.3, u));
        lift = -0.03 - 0.035 * Math.sin(Math.min(1, u * 3) * Math.PI) * (1 - u);
        wiggle = Math.sin(u * 22) * 0.35;
      } else if (h < CROUCH + AIR + NOSE + RISE) {
        const u = (h - CROUCH - AIR - NOSE) / RISE;
        pitch = 0.62 * (1 - smoothstep(0, 0.45, u));
        lift = -0.03 * (1 - smoothstep(0, 0.45, u));
        shake = Math.sin(u * 34) * smoothstep(0.35, 0.5, u) * (1 - smoothstep(0.8, 1, u));
      } else this.hop = -1;
    }
    const cos = Math.cos(pitch), sin = Math.sin(pitch);
    const carry = (p: THREE.Vector3) => {
      const y = p.y - 0.28;
      return p.set(p.x, 0.28 + lift + y * cos - p.z * sin, y * sin + p.z * cos);
    };

    // --- Allure : marche, trot, galop. Le pied posé ne glisse pas.
    const length = lerp(lerp(0.52, 0.8, trot), 1.25, run), duty = lerp(lerp(0.62, 0.5, trot), 0.3, run);
    this.phase = (this.phase + (v * dt) / length) % 1;
    const beat = this.phase * Math.PI * 2, bob = going * (Math.cos(beat * 2) * lerp(0.007, 0.02, trot) * (1 - run) + Math.sin(beat) * 0.045 * run + 0.015 * run);
    const breath = Math.sin(time * (asleep ? 1.3 : 2.4)) * (asleep ? 0.012 : 0.005) * (1 - going);
    const flex = Math.sin(beat + 1.1) * run * going;
    this.bend.forEach((p, i) => {
      p.copy(this.back[i]);
      const rear = 1 - i / 3;
      p.y += bob + (i === 1 || i === 2 ? breath + flex * 0.035 : -flex * 0.02) + Math.sin(beat + (rear > 0.5 ? 2.4 : 0)) * 0.022 * run * going - low * lerp(0.13, 0.07, rear);
      p.x += Math.sin(beat + rear * 1.6) * 0.012 * going * (1 - run) + wiggle * 0.03 * rear - turn * 0.02 * Math.sin(rear * Math.PI) * going;
      p.z += flex * 0.03 * (rear - 0.5);
      carry(p);
    });
    BACK.forEach((u, i) => along(this.bend, u, this.spine[i]));
    this.soft.lay(0, this.spine, to.set(1, 0, 0).applyAxisAngle(UP, Math.atan2(this.spine[1].x - this.spine[0].x, Math.max(0.001, this.spine[1].z - this.spine[0].z)) * (asleep ? 1 : 0.6)));

    // --- Pattes : deux segments, le jarret vers l'arrière et le poignet vers l'avant.
    const starts = [lerp(lerp(0.25, 0.5, trot), 0.52, run), lerp(lerp(0.75, 1, trot), 0.64, run), 0, lerp(0.5, 0.12, run)];
    const rest = damp(1, 0, 6, dt);
    legs.forEach(([s, f], i) => {
      const foot = this.feet[i], root = this.bend[f ? 2 : 1], home = f ? want.front : want.hind, [, l1, , l3, end] = this.limb, hip = this.limb[0], mid = this.limb[2];
      const curled = asleep ? root.x : 0, curledZ = asleep ? root.z : 0;
      to.set(s * home[0] + curled, home[1], home[2] + curledZ);
      const off = Math.min(1, foot.distanceTo(to) * 6);
      foot.lerp(to, dt ? 1 - rest : 1);
      const p = (this.phase + starts[i]) % 1, reach = length * duty * 0.5;
      const stride = p < duty ? lerp(reach, -reach, p / duty) : lerp(-reach, reach, smoothstep(0, 1, (p - duty) / (1 - duty)));
      const up = p < duty ? 0 : Math.sin(((p - duty) / (1 - duty)) * Math.PI);
      end.copy(foot);
      end.x -= s * 0.022 * going;
      end.z += stride * going;
      end.y += up * lerp(0.05, 0.1, Math.max(trot, run)) * going + off * 0.035 * (1 - going);
      const spread = (asleep ? 0.05 : f ? 0.066 : 0.074) + (still && mood === 'assis' && !f ? 0.02 : 0);
      hip.copy(root);
      hip.x += s * spread;
      hip.y -= 0.03 * cos;
      hip.z += (f ? 0.015 : -0.01) - 0.03 * sin;
      if (air > 0) {
        // En l'air, elles pendent sous lui : repliées à la montée, tendues vers le sol à l'arrivée.
        to.set(s * 0.06, f ? lerp(0.13, 0.05, 1 - tuck) : 0.1, f ? lerp(0.22, 0.12, tuck) : -0.27);
        carry(to);
        end.lerp(to, air);
      }
      const upper = 0.125, lower = 0.125, full = upper + lower - 0.004;
      T2.copy(end).sub(hip);
      let d = T2.length();
      if (d > full) {
        end.copy(hip).addScaledVector(T2, full / d);
        T2.copy(end).sub(hip);
        d = full;
      }
      const sag = Math.sqrt(Math.max(0, upper * upper - d * d * 0.25)) * (f ? 0.75 : 0.95), way = f ? 1 : -1;
      const folded = still && mood !== 'libre' && !f ? -1 : 1;
      T2.divideScalar(d || 1);
      // Perpendiculaire à la patte, dans son plan de marche.
      B.set(0, -T2.z, T2.y).normalize().multiplyScalar(-way * folded * sag);
      mid.copy(hip).add(end).multiplyScalar(0.5).add(B);
      l1.copy(hip).add(mid).multiplyScalar(0.5).addScaledVector(B, 0.12);
      l3.copy(mid).add(end).multiplyScalar(0.5).addScaledVector(B, 0.1);
      // Le haut de la cuisse remonte se fondre dans le flanc.
      const rise = f ? 0.022 : 0.06;
      hip.x -= s * (f ? 0.03 : 0.022);
      hip.y += rise * cos;
      hip.z += rise * sin;
      this.soft.lay(i + 1, this.limb, X);
      const paw = this.paws[i];
      paw.position.copy(end);
      paw.rotation.x = up * going * 0.7 + air * (f ? 0.2 : 1.1);
    });

    // --- Queue : elle suit avec du retard, et déborde un peu.
    const jolt = dt ? clamp((this.quick - before) / dt, -12, 12) : 0;
    this.tail.forEach((p, i) => {
      const n = i / 6;
      p.lerp(to.set(...want.tail[i]), dt ? 1 - Math.exp(-want.pace * lerp(1, 0.55, n) * dt) : 1);
      const swing = asleep ? 0 : mood === 'assis' && still ? 0.02 : lerp(0.045, 0.06, going);
      const s = this.sway[i], q = this.push[i], rate = lerp(1.7, 6.3, going), w = time * rate - n * 1.7;
      const flickTip = mood === 'assis' && still ? Math.max(0, Math.sin(time * 0.9)) ** 6 * Math.sin(time * 7) * 0.05 * n * n : 0;
      to.set(Math.sin(w) * swing * n - turn * 0.075 * n + wiggle * 0.05 * n, Math.sin(w * 0.8 + 1) * 0.012 * n + Math.sin(beat - n * 2.2) * 0.07 * n * run * going + flickTip + tuck * 0.12 * n - low * 0.1 * n, -jolt * 0.012 * n);
      const h = Math.min(dt, 1 / 30), stiff = lerp(150, 60, n);
      q.addScaledVector(T2.copy(to).sub(s), stiff * h).multiplyScalar(Math.exp(-lerp(11, 6.5, n) * h));
      s.addScaledVector(q, h);
      this.curl[i].copy(p).add(s);
      this.curl[i].y += bob * (1 - n * 0.5);
      if (low) this.curl[i].y -= low * lerp(0.08, 0.2, n) * (n < 0.4 ? 1 : 1 + n);
      carry(this.curl[i]);
      this.curl[i].y = Math.max(this.curl[i].y, 0.05 + 0.07 * Math.sin(Math.min(1, n * 1.2) * Math.PI));
    });
    // La base reste dans le corps, quoi qu'il fasse.
    along(this.bend, 0.12, this.curl[0]).y += asleep || (still && mood === 'assis') ? 0 : 0.03;
    this.plume.forEach((p, i) => along(this.curl, i / SEGMENTS, p));
    this.soft.lay(5, this.plume, asleep || (still && mood === 'assis') ? UP : X);
    this.soft.flush();

    // --- Tête : elle reste presque droite quand le corps bouge, regarde, cligne, dresse l'oreille.
    if (Math.random() < dt * 0.45) this.glance.set((Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 0.35);
    const free = !asleep && mood !== 'flaire' && !this.leaping ? 1 : 0, eager = look ?? { yaw: this.glance.x, pitch: this.glance.y };
    this.turned.x = damp(this.turned.x, free * (clamp(eager.yaw, -1.1, 1.1) * (1 - going * 0.7) + turn * 0.25 * going), 6, dt);
    this.turned.y = damp(this.turned.y, free * clamp(eager.pitch, -0.6, 0.5) * (1 - going * 0.7), 6, dt);
    const sniff = mood === 'flaire' && still ? 1 : 0, puff = sniff * Math.max(0, Math.sin(time * 1.1)) * Math.sin(time * 19);
    const { head } = this;
    head.position.copy(this.neck);
    head.position.y += bob * 0.7 + breath * 0.8 - low * 0.12 + sniff * puff * 0.006;
    head.position.x += Math.sin(time * 0.8) * 0.05 * sniff;
    head.position.z += flex * 0.012 + low * 0.05;
    carry(head.position);
    head.rotation.set(
      this.tilt.x + this.turned.y + pitch * (this.hop > CROUCH + AIR * 0.6 ? 0.95 : 0.35) - low * 0.12 + Math.sin(beat * 2 + 0.6) * 0.03 * going + puff * 0.035,
      this.tilt.y + this.turned.x + Math.sin(time * 0.8 + 0.7) * 0.28 * sniff + shake * 0.35,
      this.tilt.z + this.turned.x * -0.12 + shake * 0.4,
    );
    this.ears.forEach((ear, i) => {
      const s = i ? 1 : -1;
      if (Math.random() < dt * (asleep ? 0.12 : 0.3)) this.twitch[i] = 1;
      this.twitch[i] = Math.max(0, this.twitch[i] - dt * 3.2);
      const flick = Math.sin(this.twitch[i] * Math.PI * 3) * this.twitch[i];
      ear.rotation.set((low > 0.2 ? 0.25 : this.ear) + (air ? -0.3 * air : 0), s * flick * 0.5, -s * (0.02 + Math.max(0, -this.ear) * 0.35) - s * flick * 0.25);
    });
    if (Math.random() < dt * 0.28) this.blink = 1;
    this.blink = Math.max(0, this.blink - dt * 6.5);
    this.lid = damp(this.lid, asleep ? 0.2 : 1, 5, dt);
    const open = Math.min(this.lid, 1 - Math.sin(this.blink * Math.PI) * 0.9);
    // Fermé, l'œil n'est plus qu'un trait, sans éclat.
    this.lids.forEach((lid, i) => {
      lid.scale.set(1, open, 1);
      lid.children[1].visible = open > 0.4;
      lid.rotation.z = open < 0.4 ? (i ? 0.25 : -0.25) : 0;
    });
    return ahead;
  }
}
const O = new THREE.Vector3(), T2 = new THREE.Vector3(), B = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
