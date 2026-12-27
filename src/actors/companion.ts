import * as THREE from 'three';
import { clamp, damp, dampAngle } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { styledMaterial } from '../render/atmosphere';
import { World } from '../world/world';

const ENAMEL = '#e2d5b4', TRIM = '#c4632b', IRON = '#46474a', DARK = '#1c1d20';

/** Cases explorées au plus pour rejoindre le personnage : il n'est jamais bien loin. */
const REACHABLE = 2600;

export interface Lead { x: number; z: number; turn: number }

/** Le compagnon : une malle sur pattes qui porte la lanterne (et, plus tard, l'inventaire et l'atelier). */
export class Companion {
  readonly group = new THREE.Group();
  readonly light = new THREE.PointLight('#ffb765', 10, 15, 1.5);
  /** Réserve de la lanterne, 0 à 1 : sa lumière est la seule jauge. */
  fuel = 1;

  /** Lanterne vide : il dort sur place, lumière éteinte. */
  asleep = false;
  /** Terre morte sous ses pattes, de 0 à 1 : sa lumière rougit et bat. */
  alarm = 0;
  private throb = 0;

  /** Où va le joueur : il se tient toujours derrière. */
  lead = { heading: 0, speed: 0 };
  private anchor = new THREE.Vector2();
  private anchored = false;
  private route: { x: number; z: number }[] = [];
  private thinkAt = 0;
  private blocked = 0;
  /** Coincé pour de bon : il passe d'un bond, sans tenir compte des obstacles. */
  private leap = 0;

  /** Endroit vers lequel il t'emmène, s'il a repéré quelque chose. */
  guide: THREE.Vector3 | null = null;
  /** Reste contre toi, malle ouverte. */
  attentive = false;
  /** Rouille, de 0 à 1 : lui, ça se voit. */
  rust = 0;
  /** Place exacte à tenir quand le joueur est assis, et direction à regarder. */
  seatSpot: { x: number; z: number; look: number } | null = null;

  /** Chez un invité : place et direction données par l'hôte. */
  led: Lead | null = null;
  /** L'invité, s'il y en a un : la malle lui laisse la place. */
  friend: THREE.Vector3 | null = null;

  private body = new THREE.Group();
  private lid = new THREE.Group();
  private lidOpen = 0;
  private lidTimer = 0;
  private gulp = 0;
  private hopDelay = 0;
  private lantern = new THREE.Group();
  private legs: THREE.Mesh[] = [];
  private eyes: THREE.Mesh[] = [];
  /** Graines de côté : on les voit pendre sous la lanterne. */
  reserve = 0;
  private beads: THREE.Mesh[] = [];
  private bulb!: THREE.Mesh;
  private flame = new THREE.MeshBasicMaterial({ fog: false });
  private speed = 0;
  private facing = 0;
  private stride = 0;
  private idle = 0;
  private jump = 0;
  private hop = 0;
  private blinkAt = 2;
  private slack = 0;
  private curious = false;

  private material = styledMaterial({ grain: 0.1, matter: 'metal', px: 58 });
  private tint = new THREE.Color('#e0935f');

  constructor(private world: World) {
    const { material } = this;
    const mesh = (b: MeshBuilder, parent: THREE.Object3D) => {
      const m = new THREE.Mesh(b.build(), material);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const b = new MeshBuilder();
    b.box(0.6, 0.34, 0.46, ENAMEL, { at: [0, 0, 0] });
    b.box(0.5, 0.02, 0.38, DARK, { at: [0, 0.172, 0] });
    for (const s of [-1, 1]) {
      b.box(0.07, 0.35, 0.5, TRIM, { at: [s * 0.2, 0, -0.005] });
      b.cylinder(0.09, 0.09, 0.05, 7, IRON, { at: [s * 0.32, 0, 0], rot: [0, 0, Math.PI / 2] });
      b.cylinder(0.1, 0.1, 0.05, 8, DARK, { at: [s * 0.115, 0.01, 0.235], rot: [Math.PI / 2, 0, 0] });
    }
    // Fermoir : l'attache sur la caisse, sous le bord, et le moraillon qui se lève avec le couvercle.
    b.box(0.055, 0.05, 0.04, DARK, { at: [0, 0.105, 0.235] });
    b.tube([[-0.33, 0, -0.12], [-0.38, 0.5, -0.2], [-0.2, 0.92, 0], [0.0, 0.93, 0.3]], 0.024, IRON, 12, 5);
    mesh(b, this.body);

    // Couvercle bombé, articulé à l'arrière.
    this.lid.position.set(0, 0.17, -0.23);
    const top = new MeshBuilder();
    top.add(new THREE.CylinderGeometry(0.232, 0.232, 0.6, 7, 1, false, 0, Math.PI), ENAMEL, { at: [0, 0.02, 0.23], rot: [0, 0, Math.PI / 2] });
    top.box(0.63, 0.05, 0.49, TRIM, { at: [0, 0, 0.23] });
    top.box(0.09, 0.1, 0.035, IRON, { at: [0, -0.012, 0.482] });
    for (const s of [-1, 1]) top.add(new THREE.CylinderGeometry(0.245, 0.245, 0.07, 7, 1, false, 0, Math.PI), TRIM, { at: [s * 0.2, 0.02, 0.23], rot: [0, 0, Math.PI / 2] });
    mesh(top, this.lid);
    this.body.add(this.lid);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.CircleGeometry(0.066, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.05, 0.55), fog: false }));
      eye.position.set(s * 0.115, 0.01, 0.263);
      this.eyes.push(eye);
      this.body.add(eye);
      const leg = mesh(new MeshBuilder()
        .cylinder(0.03, 0.03, 0.3, 5, IRON, { at: [0, -0.15, 0] })
        .box(0.13, 0.07, 0.2, TRIM, { at: [0, -0.3, 0.04] }), this.group);
      leg.position.set(s * 0.17, 0.33, 0);
      this.legs.push(leg);
    }
    const cage = new MeshBuilder()
      .cylinder(0.03, 0.1, 0.07, 6, IRON, { at: [0, -0.07, 0] })
      .cylinder(0.09, 0.07, 0.04, 6, IRON, { at: [0, -0.29, 0] });
    // La flamme monte et descend dans son verre : c'est la jauge.
    const bulb = (this.bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.058, 0.17, 6).translate(0, 0.085, 0), this.flame));
    bulb.position.y = -0.27;
    for (const a of [0, 2.1, 4.2]) cage.cylinder(0.008, 0.008, 0.19, 4, IRON, { at: [Math.cos(a) * 0.084, -0.185, Math.sin(a) * 0.084] });
    mesh(cage, this.lantern).castShadow = false;
    // Un fil sous la lanterne, avec une perle par graine de côté.
    const seed = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.25, 0.6), fog: false });
    for (let i = 0; i < 4; i++) {
      const bead = new THREE.Mesh(new THREE.IcosahedronGeometry(0.027, 1), seed);
      bead.position.y = -0.34 - i * 0.056;
      bead.visible = false;
      this.beads.push(bead);
      this.lantern.add(bead);
    }
    this.light.position.y = -0.2;
    this.lantern.add(bulb, this.light);
    this.lantern.position.set(0, 0.93, 0.3);
    this.body.add(this.lantern);
    this.body.position.y = 0.55;
    this.group.add(this.body);
    this.group.scale.setScalar(1.12);
  }

  get position() {
    return this.group.position;
  }

  get turn() {
    return this.facing;
  }

  /** Couvercle levé. */
  get opened() {
    return this.lidTimer > 0;
  }

  place(near: THREE.Vector3) {
    const { heading } = this.lead;
    this.position.set(near.x - Math.sin(heading) * 1.9, 0, near.z - Math.cos(heading) * 1.9);
    this.anchored = false;
    this.route = [];
    this.world.resolve(this.position, 0.3);
    this.position.y = this.world.groundAt(this.position.x, this.position.z);
  }

  /** Un détour s'il le faut : autour des rochers, des troncs, de l'étang. */
  private findWay(time: number, target: THREE.Vector2, straight: number) {
    while (this.route.length && Math.hypot(this.route[0].x - this.position.x, this.route[0].z - this.position.z) < 0.4) this.route.shift();
    if (time < this.thinkAt) return;
    this.thinkAt = time + 0.35;
    const goal = { x: target.x, z: target.y }, { paths } = this.world;
    this.route = this.asleep || straight < 0.5 || paths.clear(this.position, goal) ? [] : paths.find(this.position, goal, REACHABLE);
    // Pas de chemin : inutile de chercher à nouveau tout de suite.
    const end = this.route[this.route.length - 1];
    if (end && Math.hypot(end.x - goal.x, end.z - goal.z) > 3.5) this.thinkAt = time + 1.2;
  }

  /** Répond à l'appel du joueur. */
  call() {
    this.jump = 1;
    this.idle = 0;
  }

  /** Accompagne le saut du joueur, avec un petit temps de retard. */
  hopAlong() {
    if (this.asleep) return;
    this.hopDelay = 0.14;
  }

  open(seconds: number) {
    this.lidTimer = Math.max(this.lidTimer, seconds);
  }

  /** Point d'entrée de la malle, dans le monde. */
  mouth() {
    return this.body.localToWorld(new THREE.Vector3(0, 0.25, 0));
  }

  /** Tremble de l'intérieur : il bricole. */
  shake() {
    this.gulp = 2.2;
  }

  swallow() {
    this.gulp = 1;
  }

  /** Chez un invité : il va où il est chez son hôte. */
  private drift(dt: number, to: Lead) {
    const dx = to.x - this.position.x, dz = to.z - this.position.z, far = Math.hypot(dx, dz), before = { x: this.position.x, z: this.position.z };
    if (far > 8) this.position.set(to.x, this.world.groundAt(to.x, to.z), to.z);
    this.position.x = damp(this.position.x, to.x, 9, dt);
    this.position.z = damp(this.position.z, to.z, 9, dt);
    this.speed = far > 8 ? 0 : damp(this.speed, Math.hypot(this.position.x - before.x, this.position.z - before.z) / Math.max(dt, 0.001), 9, dt);
    return { dx, dz };
  }

  private trot(dt: number, time: number, player: THREE.Vector3) {
    // Toujours dans ton dos : jamais entre toi et ce que tu vises.
    const away = Math.hypot(this.anchor.x - player.x, this.anchor.y - player.z);
    if (!this.anchored || this.lead.speed > 0.6 || away > 3 || away < 1.2) {
      const { heading } = this.lead;
      this.anchor.set(player.x - Math.sin(heading) * 1.9 + Math.cos(heading) * 0.5, player.z - Math.cos(heading) * 1.9 - Math.sin(heading) * 0.5);
      this.anchored = true;
    }
    const target = this.anchor.clone();
    if (this.seatSpot) {
      target.set(this.seatSpot.x, this.seatSpot.z);
    } else if (this.attentive) {
      if (away > 2.6) target.set(player.x + 1.35, player.z + 0.3);
    } else if (this.guide) {
      // Trottine devant toi, dans la bonne direction, sans te distancer.
      const gx = this.guide.x - player.x, gz = this.guide.z - player.z, far = Math.hypot(gx, gz);
      const ahead = clamp(far - 1.1, 0, 3.4) / (far || 1);
      target.set(player.x + gx * ahead, player.z + gz * ahead);
    }
    if (this.asleep) target.set(this.position.x, this.position.z);
    const straight = Math.hypot(target.x - this.position.x, target.y - this.position.z);
    this.findWay(time, target, straight);
    const step = this.route[0] ?? { x: target.x, z: target.y };
    const dx = step.x - this.position.x, dz = step.z - this.position.z;
    const gap = this.route.length > 1 ? Math.max(straight, Math.hypot(dx, dz)) : Math.hypot(dx, dz), near = Math.hypot(dx, dz) || 1;
    const from = { x: this.position.x, z: this.position.z };
    this.slack = gap > 1.7 ? 1 : gap < 0.35 ? 0 : this.slack;
    const wanted = this.slack ? clamp(gap * 2.1, 1.2, 7.6) : 0;
    this.speed = damp(this.speed, wanted, 7, dt);
    if (gap > 0.05) {
      const stride = Math.min(this.speed * dt, near);
      this.position.x += (dx / near) * stride;
      this.position.z += (dz / near) * stride;
    }
    if (gap > 22) this.place(player);
    this.leap = Math.max(0, this.leap - dt);
    if (this.friend) {
      // Jamais dans les pieds de l'invité.
      const ax = this.position.x - this.friend.x, az = this.position.z - this.friend.z, d = Math.hypot(ax, az) || 1;
      if (d < 0.95) {
        this.position.x += (ax / d) * (0.95 - d);
        this.position.z += (az / d) * (0.95 - d);
      }
    }
    if (!this.leap) this.world.resolve(this.position, 0.3);
    const moved = Math.hypot(this.position.x - from.x, this.position.z - from.z);
    this.blocked = wanted > 0 && this.speed > 1 && moved < this.speed * dt * 0.3 ? this.blocked + dt : Math.max(0, this.blocked - dt * 2);
    if (this.blocked > 0.7) {
      this.blocked = 0;
      this.leap = 0.7;
      this.jump = 1;
    }
    return { dx, dz };
  }

  update(dt: number, time: number, player: THREE.Vector3, interest: THREE.Vector3 | null, night: number) {
    const { dx, dz } = this.led ? this.drift(dt, this.led) : this.trot(dt, time, player);

    if (this.speed < 0.25) this.idle += dt;
    else this.idle = 0;
    if (this.asleep) interest = null;
    if (interest && !this.curious) {
      this.jump = 1;
    }
    this.curious = !!interest;

    // Regarde sa route, sinon ce qui l'intrigue, sinon toi.
    const look = this.led ? { x: Math.sin(this.led.turn), z: Math.cos(this.led.turn) }
      : this.seatSpot && this.speed < 0.6 ? { x: Math.sin(this.seatSpot.look), z: Math.cos(this.seatSpot.look) }
      : this.attentive ? { x: 0.25, z: 1 }
      : this.speed > 0.6 ? { x: dx, z: dz }
      : interest ? { x: interest.x - this.position.x, z: interest.z - this.position.z }
      : { x: player.x - this.position.x, z: player.z - this.position.z };
    if (!this.asleep) this.facing = dampAngle(this.facing, Math.atan2(look.x, look.z), 8, dt);
    this.group.rotation.y = this.facing;

    if (this.hopDelay > 0 && (this.hopDelay -= dt) <= 0) this.jump = 1;
    this.lidTimer -= dt;
    this.lidOpen = damp(this.lidOpen, this.lidTimer > 0 ? 1 : 0, 11, dt);
    // Rouillé, le couvercle s'ouvre par à-coups.
    this.lid.rotation.x = -this.lidOpen * (1.25 - this.rust * 0.35) + Math.sin(time * 34) * 0.05 * this.rust * this.lidOpen * (1 - this.lidOpen) * 4;
    this.material.color.set('#fff').lerp(this.tint, this.rust * 0.75);
    this.gulp = Math.max(0, this.gulp - dt * 3.5);
    this.body.scale.set(1 + Math.sin(this.gulp * Math.PI * (this.gulp > 1 ? 3 : 1)) * 0.14, 1 - Math.sin(this.gulp * Math.PI * (this.gulp > 1 ? 3 : 1)) * 0.16, 1);

    const walk = clamp(this.speed / 3);
    this.stride += (this.speed * 3.6 + 0.001) * dt;
    this.jump = Math.max(0, this.jump - dt * 2.1);
    this.hop = Math.sin(this.jump * Math.PI) * 0.45 + Math.abs(Math.sin(this.stride)) * 0.09 * walk;
    const floor = Math.max(this.world.floorAt(this.position.x, this.position.z, this.position.y), -1.3);
    this.position.y = damp(this.position.y, floor, 18, dt);

    const sit = this.asleep ? 1.15 : clamp((this.idle - 3) / 0.6) * (this.jump > 0 ? 0 : 1);
    this.body.position.y = 0.55 - sit * 0.2 + this.hop + Math.sin(time * 2.2) * 0.008;
    this.body.rotation.set(walk * 0.12 - (interest ? 0.16 : 0), 0, Math.sin(this.stride) * (0.1 + this.rust * 0.09) * walk + Math.sin(time * 0.9) * 0.03 * (1 - walk));
    this.legs.forEach((leg, i) => {
      const s = i ? 1 : -1;
      leg.position.y = 0.34 - sit * 0.15 + this.hop * 0.85;
      leg.rotation.x = Math.sin(this.stride) * s * 0.8 * walk - sit * 1.25;
    });

    // Endormi, il respire lentement ; le couvercle suit, à peine.
    const breath = this.asleep ? 0.5 + 0.5 * Math.sin(time * 1.15) : 0;
    this.body.scale.y += breath * 0.035;
    this.lid.rotation.x -= breath * 0.07;
    if (time > this.blinkAt) this.blinkAt = time + 1.5 + Math.random() * 4;
    const closed = this.blinkAt - time > 0 && time < this.blinkAt - 1.4 && this.blinkAt - time < 1.52;
    // Les paupières tombent avec la réserve : à moitié closes, il lui reste peu de temps.
    const awake = clamp(0.28 + this.fuel * 1.7, 0.28, 1);
    this.eyes.forEach((eye) => (eye.scale.y = this.asleep ? 0.05 : closed ? 0.12 : interest ? 1.15 : awake));
    this.bulb.scale.y = this.asleep ? 0.06 : 0.1 + clamp(this.fuel) * 0.9;
    this.beads.forEach((bead, i) => (bead.visible = i < this.reserve));

    this.lantern.rotation.x = Math.sin(time * 2.1) * 0.08 - walk * 0.3 + Math.sin(this.stride) * 0.12 * walk;
    this.lantern.rotation.z = Math.sin(time * 1.5) * 0.08;
    const flicker = 0.94 + Math.sin(time * 11) * 0.03 + Math.sin(time * 17.3) * 0.03;
    // Réserve basse : la flamme rougit, vacille et n'éclaire presque plus.
    const fed = clamp(this.fuel * 2.2);
    const weak = fed < 0.4 ? 0.75 + Math.sin(time * 23) * 0.25 * (1 - fed) : 1;
    // En terre morte : un battement rouge, plus pressé à mesure que la réserve baisse.
    this.throb += dt * (3.2 + (1 - clamp(this.fuel)) * 9);
    const beat = 1 - this.alarm * 0.8 * (0.5 + 0.5 * Math.sin(this.throb)), warm = fed * (1 - this.alarm * 0.9), lit = this.asleep ? 0 : beat;
    const power = (0.55 + night * 0.75) * (0.2 + fed * 0.8) * weak * lit;
    this.flame.color.setRGB(4.2 * power * flicker, (1.2 * (1 - this.alarm * 0.75) + warm * 1.1) * power * flicker, (0.2 * (1 - this.alarm * 0.6) + warm * 0.65) * power * flicker);
    if (this.asleep) this.flame.color.setRGB(0.035, 0.03, 0.03);
    this.light.color.setRGB(1, 0.32 * (1 - this.alarm * 0.7) + warm * 0.15, 0.06 * (1 - this.alarm * 0.6) + warm * 0.07);
    this.light.intensity = (4 + night * 30 + this.alarm * 16) * flicker * (0.12 + fed * 0.88) * weak * lit;
  }
}
