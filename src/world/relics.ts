import * as THREE from 'three';
import { damp } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { between, createRng } from '@shared/rng';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import { GIANTS, Giant, Obstacle, PYLONS, Pylon, TROUGH, byWheel } from './clearing';
import { buildPole, insulatorOf, SOCKET, buildSocket, shoulderOf } from './poles';
import { LeafCloud } from './leaf-cloud';
import { Terrain } from './terrain';

const OCHRE = '#9c7a48', CREAM = '#b9aa84', IRON = '#4b4a48', DARK = '#2e2f32', RUST = '#74503a', COPPER = '#8a5a3a';

/** Le Semeur : ancienne machine agricole, endormie assise au bord de la clairière. */
export class Sleeper {
  readonly group = new THREE.Group();
  readonly obstacles: Obstacle[];
  /** Où le dernier fil s'accroche. */
  readonly socket = new THREE.Vector3();
  /** Tout ce qui se laisse viser pour lui parler. */
  readonly body: THREE.Mesh[] = [];
  readonly face = new THREE.Vector3();
  /** Creux de la main ouverte : on peut y grimper. */
  readonly palm = new THREE.Vector3();
  /** À côté de la main, là où attend la malle. */
  readonly beside = { x: 0, z: 0 };
  /** Hublot du ventre : le grand coffre s'ouvre là. */
  readonly belly = new THREE.Group();
  private stirred = 0;
  /** 0 = endormi, 1 = il t'a remarqué. */
  attention = 0;
  private lamps: THREE.MeshBasicMaterial[] = [];
  /** Une seule vraie lumière, celle de la maison : chaque lumière coûte à toute l'image. */
  private glow: THREE.PointLight | null = null;
  /** Éteint tant que le courant n'arrive pas jusqu'à lui. */
  dormant = false;
  private head = new THREE.Group();
  private torso = new THREE.Group();
  /** Visière au-dessus des lampes : elle fait office de paupière. */
  private brow = new THREE.Group();
  /** Il parle ; il attend qu'on l'écoute. */
  speaking = false;
  waiting = false;
  /** Élan au début d'une bulle : ses lampes montent, puis retombent. */
  surge = 0;
  private awake = 0;
  private lookAt = 0;

  constructor(terrain: Terrain, readonly giant: Giant = GIANTS[0]) {
    const { x, z, turn } = giant;
    const metal = styledMaterial({ moss: giant.id === 'maison' ? 1 : 0.8, grain: 0.22 });
    metal.color.set(giant.paint);
    const solid = (b: MeshBuilder, parent: THREE.Object3D) => {
      const mesh = new THREE.Mesh(b.build(), metal);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      this.body.push(mesh);
      return mesh;
    };

    // Bassin et chenilles, à moitié avalés par la terre.
    const base = new MeshBuilder();
    base.cylinder(1.9, 2.2, 1.3, 10, IRON, { at: [0, 0.55, 0] });
    for (const s of [-1, 1]) {
      base.group({ at: [s * 2.05, 0.35, 1.7], rot: [0.05, s * 0.18, s * 0.06] }, () => {
        base.box(1.15, 1.15, 3.9, DARK);
        base.cylinder(0.66, 0.66, 1.25, 10, RUST, { at: [0, 0, 1.9], rot: [0, 0, Math.PI / 2] });
        base.cylinder(0.3, 0.3, 1.4, 6, COPPER, { at: [0, 0, 1.9], rot: [0, 0, Math.PI / 2] });
        for (let i = 0; i < 8; i++) base.box(1.3, 0.16, 0.24, IRON, { at: [0, 0.62, -1.7 + i * 0.48] });
        base.box(0.9, 0.5, 1.3, OCHRE, { at: [0, 0.75, -0.9] });
      });
    }
    solid(base, this.group);

    // Torse : une grande cuve à graines, penchée en avant.
    const body = new MeshBuilder();
    body.lathe([[0, -2.2], [1.7, -2.1], [2.25, -1.2], [2.4, 0]], 12, IRON);
    body.lathe([[2.42, 0], [2.42, 0.45]], 12, CREAM);
    body.lathe([[2.4, 0.45], [2.3, 1.5], [1.85, 2.3], [1.1, 2.7], [0, 2.8]], 12, OCHRE);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      body.box(0.16, 0.16, 0.16, DARK, { at: [Math.sin(a) * 2.42, 0.22, Math.cos(a) * 2.42], rot: [0, a, 0] });
    }
    // Hublot du ventre et plaques rapportées.
    body.cylinder(0.72, 0.8, 0.22, 10, DARK, { at: [0, -0.85, 2.18], rot: [Math.PI / 2 + 0.28, 0, 0] });
    body.box(1.1, 0.9, 0.12, CREAM, { at: [-1.35, 1.0, 1.86], rot: [-0.12, -0.62, 0.08] });
    body.box(0.7, 0.8, 0.12, RUST, { at: [1.5, 0.95, 1.72], rot: [-0.12, 0.72, -0.1] });
    // Cheminée dans le dos, où un arbre a poussé.
    body.cylinder(0.42, 0.5, 1.5, 8, IRON, { at: [0.95, 2.7, -1.0], rot: [-0.16, 0, -0.14] });
    body.cylinder(0.55, 0.55, 0.22, 8, RUST, { at: [1.06, 3.4, -1.12], rot: [-0.16, 0, -0.14] });
    body.tube([[-1.2, 2.0, -1.2], [-1.9, 2.6, -0.4], [-2.2, 1.6, 0.4]], 0.13, COPPER);
    body.tube([[1.6, 1.8, 0.9], [2.3, 2.3, 0.5], [2.6, 1.3, 0.3]], 0.11, DARK);
    this.torso.position.set(0, 3.0, -0.1);
    this.torso.rotation.set(0.17, 0, 0.07);
    solid(body, this.torso);
    this.belly.position.set(0, -0.85, 2.18);
    this.belly.rotation.x = 0.28;
    this.torso.add(this.belly);

    // Bras gauche : la main ouverte posée au sol, une pousse dans la paume.
    const arms = new MeshBuilder();
    arms.ball(0.95, OCHRE, { at: [2.6, 1.15, 0.2], scale: [0.85, 1, 1] });
    arms.tube([[2.85, 1.0, 0.3], [3.75, -0.2, 0.9], [3.55, -1.5, 2.2]], 0.42, IRON, 8, 7);
    arms.cylinder(0.62, 0.74, 2.1, 8, OCHRE, { at: [3.4, -2.1, 3.0], rot: [1.12, 0, -0.1] });
    arms.cylinder(0.78, 0.78, 0.25, 8, CREAM, { at: [3.3, -2.45, 3.85], rot: [1.12, 0, -0.1] });
    // Bras droit : effondré, godet planté dans la terre.
    arms.ball(0.95, OCHRE, { at: [-2.6, 1.05, 0.2], scale: [0.85, 1, 1] });
    arms.tube([[-2.8, 0.9, 0.2], [-3.9, 0.3, 0.2], [-4.2, -1.4, 0.5]], 0.42, IRON, 8, 7);
    arms.cylinder(0.58, 0.72, 1.9, 8, OCHRE, { at: [-4.25, -2.0, 0.7], rot: [0.15, 0, 0.05] });
    // Les géants lointains reçoivent le courant du dernier poteau : un isolateur sur l'épaule.
    const plug: [number, number, number] = [shoulderOf(giant) * 2.55, 2.06, 0.2];
    if (giant.pylon) arms.group({ at: plug }, () => buildSocket(arms));
    solid(arms, this.torso);

    const hands = new MeshBuilder();
    hands.group({ at: [3.15, 0.32, 5.1], rot: [0.05, -0.1, 0] }, () => {
      hands.cylinder(0.85, 0.7, 0.4, 8, DARK);
      for (let i = -1; i <= 1; i++) {
        hands.group({ at: [i * 0.55, 0.05, 0.75], rot: [0, i * 0.3, 0] }, () => {
          hands.box(0.38, 0.32, 1.0, IRON, { at: [0, 0, 0.3], rot: [-0.12, 0, 0] });
          hands.box(0.32, 0.28, 0.7, OCHRE, { at: [0, 0.32, 0.95], rot: [-0.8, 0, 0] });
        });
      }
      hands.box(0.34, 0.3, 0.9, IRON, { at: [-0.95, 0.12, 0.05], rot: [-0.3, -0.9, 0] });
    });
    // Un peu de terre au creux de la main, parfaitement plate : on s'y assoit sans s'y enfoncer.
    hands.cylinder(0.7, 0.74, 0.14, 11, '#54432c', { at: [3.15, 0.53, 5.1] });
    hands.group({ at: [-4.3, 0.2, 1.1], rot: [0.5, 0.2, 0.08] }, () => {
      hands.box(1.7, 1.0, 1.0, RUST);
      for (let i = 0; i < 4; i++) hands.box(0.2, 0.55, 0.2, IRON, { at: [-0.66 + i * 0.44, -0.6, 0.35], rot: [0.3, 0, 0] });
    });
    solid(hands, this.group);

    // Tête : un large tambour, trois lampes, baissée comme quelqu'un qui dort.
    const head = new MeshBuilder();
    head.cylinder(1.0, 1.0, 2.5, 10, OCHRE, { rot: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) {
      head.cylinder(1.08, 1.08, 0.3, 10, CREAM, { at: [s * 1.2, 0, 0], rot: [0, 0, Math.PI / 2] });
      head.cylinder(0.4, 0.5, 0.35, 8, DARK, { at: [s * 1.45, 0, 0], rot: [0, 0, Math.PI / 2] });
    }
    head.box(2.0, 0.72, 0.3, DARK, { at: [0, 0.02, 0.92] });
    head.cylinder(0.05, 0.07, 1.5, 5, IRON, { at: [-0.8, 1.6, -0.2], rot: [0.1, 0, 0.35] });
    solid(head, this.head);
    solid(new MeshBuilder().box(2.2, 0.2, 0.62, RUST, { at: [0, 0, 0.27] }), this.brow);
    this.brow.position.set(0, 0.5, 0.7);
    this.head.add(this.brow);
    [-0.62, 0, 0.62].forEach((lx, i) => {
      const material = new THREE.MeshBasicMaterial({ color: '#000', fog: false });
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(i === 1 ? 0.27 : 0.2, i === 1 ? 0.27 : 0.2, 0.12, 8).rotateX(Math.PI / 2), material);
      lamp.position.set(lx, 0, 1.08);
      this.lamps.push(material);
      this.head.add(lamp);
    });
    if (giant.id === 'maison') {
      this.glow = new THREE.PointLight('#ffb35c', 0, 11, 1.7);
      this.glow.position.set(0, -0.2, 2.2);
      this.head.add(this.glow);
    }
    this.head.position.set(0, 2.75, 1.55);
    this.head.rotation.set(0.42, 0.06, -0.09);
    this.torso.add(this.head);

    // La nature a repris ses droits : arbre du dos, pousse dans la main, lianes.
    const rng = createRng(5);
    const leaves = new LeafCloud(rng);
    const twigs = new MeshBuilder();
    twigs.tube([[1.0, 3.2, -1.1], [1.25, 4.5, -1.3], [0.9, 5.6, -1.1], [1.1, 6.4, -1.2]], 0.13, '#5b4531', 10);
    twigs.tube([[1.2, 4.6, -1.3], [2.0, 5.3, -1.0], [2.3, 5.8, -0.8]], 0.07, '#5b4531', 6);
    const green = ['#7a8430', '#98903a', '#5f7030'];
    leaves.blob(new THREE.Vector3(1.05, 6.5, -1.2), 1.35, 170, green, 0.8, 0.42);
    leaves.blob(new THREE.Vector3(2.35, 5.9, -0.8), 0.9, 90, green, 0.8, 0.4);
    leaves.blob(new THREE.Vector3(0.2, 5.7, -1.0), 0.85, 80, green, 0.8, 0.4);
    leaves.blob(new THREE.Vector3(-1.2, 2.35, -0.6), 0.8, 45, ['#5d7030', '#73823a'], 0.45, 0.4);
    const vine = new THREE.Color();
    for (let v = 0; v < 26; v++) {
      const a = between(rng, -2.6, 2.6), length = between(rng, 0.9, 3.1), r = 2.5;
      const sx = Math.sin(a) * r, sz = Math.cos(a) * r;
      if (Math.abs(a) < 0.5 && rng() < 0.7) continue;
      for (let t = 0; t < length; t += 0.17) {
        vine.set('#4f6a2a').lerp(new THREE.Color('#8c8f3c'), rng() * 0.7);
        const at = new THREE.Vector3(sx + Math.sin(t * 3 + v) * 0.07, 1.6 - t, sz);
        const out = new THREE.Vector3(Math.sin(a), 0.1, Math.cos(a));
        leaves.card(at, out, between(rng, 0.2, 0.36), vine, out.clone().setY(0.5).normalize());
      }
    }
    solid(twigs, this.torso);
    const leafMaterial = styledMaterial({ foliage: true, wither: true, grain: 0.05, cards: true });
    const foliage = new THREE.Mesh(leaves.build(), leafMaterial);
    foliage.castShadow = foliage.receiveShadow = true;
    this.torso.add(foliage);
    this.body.push(foliage);

    // Une pousse contre le poignet, à l'écart de celui qui s'assoit dans la main.
    const sprout = new LeafCloud(rng), stems = new MeshBuilder(), shoot = new THREE.Vector3(4.02, 0.1, 4.42);
    for (const [sx, sy, sz, size] of [[0.02, 0.86, -0.02, 0.15], [0.17, 0.62, 0.1, 0.11], [-0.1, 0.56, 0.12, 0.1]]) {
      stems.tube([[0, 0, 0], [sx * 0.3, sy * 0.5, sz * 0.4], [sx, sy, sz]], 0.018, '#5b4531', 6, 5);
      sprout.blob(new THREE.Vector3(sx, sy, sz), size, 15, ['#a3b944', '#c0c653'], 1, 0.15);
    }
    const twig = new THREE.Group();
    twig.position.copy(shoot);
    solid(stems, twig);
    this.group.add(twig);
    const sproutMesh = new THREE.Mesh(sprout.build(), leafMaterial);
    sproutMesh.position.copy(shoot);
    sproutMesh.castShadow = true;
    this.group.add(sproutMesh, this.torso);

    this.group.position.set(x, terrain.heightAt(x, z) - 0.2, z);
    this.group.rotation.y = turn;
    this.group.updateMatrixWorld(true);
    this.torso.localToWorld(this.socket.set(plug[0], plug[1] + SOCKET, plug[2]));
    this.head.getWorldPosition(this.face);
    this.obstacles = ([[0, 0, 2.3], [2.15, 0.7, 0.95, 1.36], [2.2, 2.0, 0.9, 1.06], [2.35, 3.3, 0.9, 1.06], [-2.15, 0.7, 0.95, 1.36], [-2.2, 2.0, 0.9, 1.06], [-2.35, 3.3, 0.9, 1.06], [3.5, 3.4, 0.7], [3.15, 5.2, 1.2, 0.6], [-4.3, 1.0, 1.15]] as [number, number, number, number?][])
      .map(([ox, oz, r, top]) => {
        const p = this.group.localToWorld(new THREE.Vector3(ox, 0, oz));
        return { x: p.x, z: p.z, r, top: top === undefined ? undefined : this.group.position.y + top };
      });
    this.palm.copy(this.group.localToWorld(new THREE.Vector3(3.15, 0.6, 5.1)));
    const { x: bx, z: bz } = this.group.localToWorld(new THREE.Vector3(0.75, 0, 6.5));
    Object.assign(this.beside, { x: bx, z: bz });
  }

  /** S'éveille un instant, même si personne n'est près de lui. */
  stir() {
    this.stirred = 5;
  }

  /** `near` : 0 à 1 selon la proximité du joueur. */
  update(time: number, dt: number, near: number, player?: THREE.Vector3) {
    const lively = this.speaking || this.waiting;
    this.attention = damp(this.attention, !this.dormant && (near > 0.35 || this.stirred > 0 || lively) ? 1 : 0, 0.9, dt);
    this.awake = damp(this.awake, this.speaking ? 1 : this.waiting ? 0.7 : 0, 1.6, dt);
    this.surge = Math.max(0, this.surge - dt * 0.6);
    this.stirred = Math.max(0, this.stirred - dt);
    const night = atmosphere.uNight.value;
    // Au repos : une seule lampe, qui respire lentement. À l'approche, les trois s'éveillent.
    const breath = this.dormant ? 0 : Math.pow(Math.max(0, Math.sin(time * 0.7)), 3);
    this.lamps.forEach((lamp, i) => {
      const flicker = Math.sin(time * 31 + i * 9) > -0.9 + (1 - this.attention) * 0.4 ? 1 : 0.35;
      const rest = i === 1 && !this.dormant ? 0.3 + breath * 0.9 : 0;
      const power = Math.max(rest, this.attention * (i === 1 ? 3.2 : 2.4) * flicker * (1 + this.surge * 0.9 - (this.speaking ? 0.35 : 0)));
      lamp.color.setRGB(0.05 + power * 1.25, 0.04 + power * 0.72, 0.03 + power * 0.28);
    });
    if (this.glow) this.glow.intensity = (0.4 + night * 1.6) * (breath * 2 + this.attention * 16);
    // Réveillé, il bouge comme un très vieil arbre : lentement, avec de petites reprises.
    const { awake } = this, slow = Math.sin(time * 0.55) + Math.sin(time * 0.93 + 1.3) * 0.6;
    if (player) {
      const to = this.group.worldToLocal(player.clone());
      this.lookAt = damp(this.lookAt, Math.max(-0.55, Math.min(0.55, Math.atan2(to.x, to.z - 1.4))) * awake, 1.1, dt);
    }
    this.head.rotation.set(
      0.42 - this.attention * 0.16 + Math.sin(time * 0.7) * 0.012 + awake * (0.1 + slow * 0.045) - this.surge * 0.05,
      0.06 + this.lookAt + awake * Math.sin(time * 0.41) * 0.05,
      -0.09 + awake * Math.sin(time * 0.33 + 2) * 0.07);
    this.torso.rotation.set(0.17 + awake * Math.sin(time * 0.5) * 0.012, awake * Math.sin(time * 0.29) * 0.018, 0.07 + awake * Math.sin(time * 0.37) * 0.01);
    // La visière tombe sur les lampes quand il dort, se lève quand il écoute, cligne de temps en temps.
    const blink = Math.pow(Math.max(0, Math.sin(time * 0.83)), 60);
    this.brow.rotation.x = 0.62 - this.attention * 0.62 - awake * 0.22 + blink * 0.6 * this.attention;
    this.torso.scale.y = 1 + Math.sin(time * 0.7) * 0.003;
  }
}

/** Pylônes tombés et câbles : traces de ceux d'avant. */
export function createRuins(terrain: Terrain): { mesh: THREE.Mesh; obstacles: Obstacle[] } {
  const b = new MeshBuilder();
  const obstacles: Obstacle[] = [];
  for (const p of PYLONS) {
    buildPole(b, p, terrain.heightAt(p.x, p.z));
    obstacles.push({ x: p.x, z: p.z, r: 0.95 });
  }
  // Câble rompu : il pend de l'isolateur du premier pylône et disparaît dans l'herbe.
  const { x: cx, y: cy, z: cz } = insulatorOf(PYLONS[0], terrain.heightAt(PYLONS[0].x, PYLONS[0].z));
  const gx = cx - 4.4, gz = cz - 1.6;
  b.tube([[cx, cy, cz], [cx - 1.4, cy - 2.3, cz - 0.5], [gx + 1, terrain.heightAt(gx + 1, gz) + 0.4, gz], [gx, terrain.heightAt(gx, gz) - 0.1, gz]], 0.05, DARK, 20, 4);

  // La roue à eau a son propre modèle ; ici, seulement la place qu'elle prend.
  for (let d = -1; d < TROUGH; d += 0.5) obstacles.push({ ...byWheel(d), r: d < 1.6 ? 0.6 : 0.32 });

  const mesh = new THREE.Mesh(b.build(), styledMaterial({ moss: 0.9, grain: 0.22 }));
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, obstacles };
}

/** Un fil qui pend entre deux points. */
export function stretch(a: THREE.Vector3, b: THREE.Vector3) {
  const middle = a.clone().lerp(b, 0.5);
  middle.y -= 0.5 + a.distanceTo(b) * 0.045;
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, middle, b), 14, 0.035, 4), new THREE.MeshBasicMaterial({ color: '#ffcf87', fog: false }));
}

/** Câbles tendus de pylône en pylône. Chacun n'apparaît que quand son pylône est réparé : la route s'allume derrière soi. */
export class PowerLine {
  readonly group = new THREE.Group();
  private spans: { id: string; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }[];

  constructor(terrain: Terrain, home: THREE.Vector3, giants: readonly Sleeper[]) {
    const ground = (p: Pylon) => terrain.heightAt(p.x, p.z);
    const span = (id: string, a: THREE.Vector3, b: THREE.Vector3) => {
      const mesh = stretch(a, b);
      mesh.visible = false;
      this.group.add(mesh);
      return { id, mesh };
    };
    this.spans = PYLONS.map((p) => {
      const from = PYLONS.find((q) => q.id === p.prev);
      return span(p.id, from ? insulatorOf(from, ground(from)) : home, insulatorOf(p, ground(p)));
    });
    // Au bout de la route, le fil finit sur l'épaule du géant qu'il réveille.
    for (const { giant, socket } of giants) {
      const last = PYLONS.find((p) => p.id === giant.pylon);
      if (last) this.spans.push(span(last.id, insulatorOf(last, ground(last)), socket));
    }
  }

  /** `levels` : lumière de chaque pylône. Le fil qui y mène luit d'autant. */
  update(time: number, restored: readonly string[], levels?: ReadonlyMap<string, number>) {
    // Le jour, un simple fil cuivré ; la nuit, il luit, et le courant respire.
    const night = atmosphere.uNight.value, pulse = 0.85 + Math.sin(time * 1.7) * 0.15;
    for (const { id, mesh } of this.spans) {
      mesh.visible = restored.includes(id);
      const glow = night * pulse * (levels?.get(id) ?? 1);
      mesh.material.color.setRGB(0.34 + glow * 1.15, 0.2 + glow * 0.72, 0.1 + glow * 0.3);
    }
  }
}
