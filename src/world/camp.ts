import * as THREE from 'three';
import { damp } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { createRng } from '@shared/rng';
import { styledMaterial } from '../render/atmosphere';
import { CLEARING, PYLONS } from './clearing';
import { LeafCloud } from './leaf-cloud';
import type { Sleeper } from './relics';
import type { World } from './world';

const CANVAS = '#e2cda0', CANVAS_DARK = '#c79f66', PATCH = '#7f9099', WOOD = '#5b4531', ROPE = '#a88d5a', DARK = '#1c1a18', COPPER = '#8a5a3a', IRON = '#4b4a48', STRAW = '#b79a58', RUST = '#8a4b2c', RUST_PALE = '#a5663a';
/** Hauteur de l'assise. */
const SEAT = 0.36;

/**
 * Coins de la voile : x, hauteur au-dessus du campement, z. Un coin haut vers l'épaule du géant,
 * un autre vers le pylône, le dernier plus bas, tiré au sol par une corde.
 */
const CORNERS: readonly [number, number, number][] = [[-8.35, 3.55, -4.05], [-12.35, 3.3, -3], [-9.35, 1.45, 1.3]];

/** Le camp au pied du géant : la trappe de son ventre et la voile tendue à côté. */
export class Camp {
  readonly group = new THREE.Group();
  /** Point au sol devant la trappe, et la trappe elle-même. */
  readonly hatchFoot: THREE.Vector3;
  readonly hatchMouth: THREE.Vector3;
  /** Trappes des géants lointains, par nom de géant. */
  readonly far: ReadonlyMap<string, Hatch>;
  private hatch: Hatch;
  readonly tentAt: THREE.Vector3;
  /** Où l'on s'assoit sur le banc. */
  readonly benchAt: THREE.Vector3;
  /** Vue qu'on a en s'asseyant dessous : l'étang et la clairière. */
  readonly tentTurn = CLEARING.tent.turn;
  /** Coins de la voile dans le monde, pour arrêter la pluie. */
  readonly corners: THREE.Vector3[];
  private sail = new THREE.Group();
  private remains: THREE.Mesh;

  constructor(world: World) {
    const { x, z } = CLEARING.tent;
    this.tentAt = new THREE.Vector3(x, world.groundAt(x, z), z);
    const solid = (b: MeshBuilder, parent: THREE.Object3D, options = {}) => {
      const mesh = new THREE.Mesh(b.build(), styledMaterial({ grain: 0.16, matter: 'metal', ...options }));
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    this.corners = CORNERS.map(([cx, cy, cz]) => new THREE.Vector3(cx, this.tentAt.y + cy, cz));
    const [toGiant, toPylon, low] = this.corners;
    // Chaque attache est dans l'axe où le coin tire, et touche vraiment ce qui la retient : c'est ce qui tend la voile.
    const joint = world.sleeper.group.localToWorld(new THREE.Vector3(-2.67, 3.85, 0.27));
    const shoulder = joint.clone().add(toGiant.clone().sub(joint).normalize().multiplyScalar(0.84));
    const post = PYLONS[0], up = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(post.lean * 0.4, post.turn, post.lean));
    const foot = new THREE.Vector3(post.x, world.groundAt(post.x, post.z) - 0.3, post.z);
    const axis = foot.clone().addScaledVector(up, (toPylon.y + 0.55 - foot.y) / up.y);
    const pylon = axis.clone().add(toPylon.clone().sub(axis).setY(0).normalize().multiplyScalar(0.23));
    // La corde du coin bas prolonge la voile en ligne droite : le piquet est là où cette ligne touche terre.
    const pull = low.clone().sub(toGiant.clone().add(toPylon).multiplyScalar(0.5)).normalize(), peg = low.clone();
    while (peg.y > world.groundAt(peg.x, peg.z) + 0.36 && peg.distanceTo(low) < 6) peg.addScaledVector(pull, 0.05);
    peg.y = world.groundAt(peg.x, peg.z);
    const rope = (b: MeshBuilder, from: THREE.Vector3, to: THREE.Vector3, slack: number, r = 0.022) =>
      b.tube([from.toArray(), from.clone().lerp(to, 0.5).setY((from.y + to.y) / 2 - slack).toArray(), to.toArray()], r, ROPE, 8, 4);
    const stake = (b: MeshBuilder) => b.cylinder(0.045, 0.065, 0.6, 5, WOOD, { at: [peg.x, peg.y + 0.18, peg.z], rot: [0.42, 0, 0.1] });
    // Quelques tours de corde autour du pylône.
    const coil = (b: MeshBuilder) => {
      const turn = new THREE.Euler(post.lean * 0.4, post.turn, post.lean);
      for (let i = 0; i < 3; i++) b.group({ at: axis.clone().addScaledVector(up, (i - 1) * 0.05).toArray(), rot: [turn.x, turn.y, turn.z] }, () => b.add(new THREE.TorusGeometry(0.26, 0.028, 4, 10).rotateX(Math.PI / 2), ROPE));
    };

    // Avant la voile : un piquet et deux bouts de corde qui pendent, laissés par d'autres.
    const remains = new MeshBuilder();
    stake(remains);
    coil(remains);
    for (const [from, x2, z2, drop] of [[shoulder, 0.25, 0.1, 1.7], [pylon, -0.2, 0.15, 1.3]] as const) {
      rope(remains, from, from.clone().add(new THREE.Vector3(x2, -drop, z2)), 0.05);
    }
    this.remains = solid(remains, this.group);

    // Cordes et anneaux. Le banc rouillé, lui, attend là depuis longtemps.
    const rig = new MeshBuilder();
    stake(rig);
    coil(rig);
    rope(rig, toGiant, shoulder, 0, 0.028);
    rope(rig, toPylon, pylon, 0, 0.028);
    rope(rig, low, peg.clone().setY(peg.y + 0.36), 0, 0.028);
    rig.add(new THREE.TorusGeometry(0.1, 0.03, 4, 8), IRON, { at: shoulder.toArray(), rot: [0.6, 0.4, 0] });
    for (const c of this.corners) rig.add(new THREE.TorusGeometry(0.085, 0.024, 4, 8), IRON, { at: c.toArray(), rot: [1.1, 0.4, 0] });
    solid(rig, this.sail);
    const rug = new MeshBuilder(), { x: rx, y: ry, z: rz } = this.tentAt;
    rug.cylinder(1.5, 1.56, 0.07, 9, STRAW, { at: [rx, ry + 0.03, rz], scale: [1, 1, 0.92] });
    solid(rug, this.group);
    // Le banc : un vieux siège d'engin sur deux morceaux de châssis, le dossier de travers.
    const bench = new MeshBuilder();
    for (const s of [-1, 1]) {
      bench.box(0.12, SEAT, 0.5, IRON, { at: [s * 0.62, SEAT / 2, 0] });
      bench.box(0.16, 0.06, 0.62, DARK, { at: [s * 0.62, 0.03, 0] });
      bench.box(0.08, 0.62, 0.08, IRON, { at: [s * 0.62, SEAT + 0.28, -0.29], rot: [-0.2, 0, 0] });
      bench.cylinder(0.05, 0.05, 0.06, 6, COPPER, { at: [s * 0.62, SEAT + 0.05, 0.16] });
    }
    for (let i = 0; i < 3; i++) bench.box(1.62, 0.06, 0.15, i === 1 ? RUST_PALE : RUST, { at: [i === 2 ? 0.03 : 0, SEAT, -0.18 + i * 0.18], rot: [0, i === 2 ? 0.02 : 0, 0] });
    bench.box(1.6, 0.17, 0.05, RUST, { at: [0, SEAT + 0.3, -0.31], rot: [-0.2, 0, 0] });
    bench.box(1.5, 0.15, 0.05, RUST_PALE, { at: [0.02, SEAT + 0.52, -0.36], rot: [-0.2, 0, 0.07] });
    const seat = solid(bench, this.group, { moss: 0.35, grain: 0.26 });
    seat.position.set(rx, ry + 0.04, rz);
    seat.rotation.y = CLEARING.tent.turn;
    this.benchAt = new THREE.Vector3(rx, ry + SEAT + 0.05, rz);
    const along = [Math.cos(CLEARING.tent.turn), -Math.sin(CLEARING.tent.turn)];
    for (const s of [-0.5, 0, 0.5]) world.block({ x: rx + along[0] * s, z: rz + along[1] * s, r: 0.3, top: ry + SEAT + 0.07 });
    this.sail.add(shadeSail(this.corners));
    this.group.add(this.sail);

    this.hatch = new Hatch(world, world.sleeper);
    this.hatchFoot = this.hatch.foot;
    this.hatchMouth = this.hatch.mouth;
    this.far = new Map(world.giants.slice(1).map((g) => [g.giant.id, new Hatch(world, g)]));
  }

  /** À l'abri sous la voile ? */
  covers(at: THREE.Vector3, built: boolean) {
    if (!built) return false;
    const [a, b, c] = this.corners;
    const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
    const u = ((b.z - c.z) * (at.x - c.x) + (c.x - b.x) * (at.z - c.z)) / d, v = ((c.z - a.z) * (at.x - c.x) + (a.x - c.x) * (at.z - c.z)) / d;
    return Math.min(u, v, 1 - u - v) > 0.07;
  }

  /** `open` : la trappe ouverte en ce moment, « maison » ou le nom d'un géant. */
  update(dt: number, camp: { hatch: boolean; tent: boolean }, hatches: readonly string[], open: string | null) {
    this.sail.visible = camp.tent;
    this.remains.visible = !camp.tent;
    this.hatch.update(dt, camp.hatch, open === 'maison');
    for (const [id, hatch] of this.far) hatch.update(dt, hatches.includes(id), open === id);
  }
}

/** Trappe d'un géant : l'ancien hublot du ventre, qui bascule sur le côté, sous un bouchon de mousse. */
export class Hatch {
  readonly foot = new THREE.Vector3();
  readonly mouth = new THREE.Vector3();
  private door = new THREE.Group();
  private moss: THREE.Mesh;
  private wide = 0;

  constructor(world: World, sleeper: Sleeper) {
    const { belly, group } = sleeper;
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.5, 10), new THREE.MeshBasicMaterial({ color: DARK }));
    hole.position.z = 0.118;
    this.door.position.set(-0.52, 0, 0.12);
    const lid = new THREE.Mesh(new MeshBuilder().cylinder(0.53, 0.53, 0.09, 10, COPPER, { at: [0.52, 0, 0.05], rot: [Math.PI / 2, 0, 0] })
      .cylinder(0.3, 0.3, 0.05, 8, IRON, { at: [0.52, 0, 0.1], rot: [Math.PI / 2, 0, 0] })
      .box(0.09, 0.3, 0.09, IRON, { at: [0.86, 0, 0.13] })
      .cylinder(0.06, 0.06, 0.5, 5, IRON, { at: [0, 0, 0.03] }).build(), styledMaterial({ grain: 0.16, moss: 0.5 }));
    lid.castShadow = lid.receiveShadow = true;
    this.door.add(lid);
    const cover = new LeafCloud(createRng(31));
    cover.blob(new THREE.Vector3(0, 0.02, 0.2), 0.62, 90, ['#5f7030', '#7a8430', '#4c6428'], 0.35, 0.34);
    this.moss = new THREE.Mesh(cover.build(), styledMaterial({ foliage: true, wither: true, flutter: false, grain: 0.05, cards: true }));
    this.moss.castShadow = true;
    belly.add(hole, this.door, this.moss);
    belly.updateWorldMatrix(true, false);
    belly.getWorldPosition(this.mouth);
    const out = this.mouth.clone().sub(group.position).setY(0).normalize();
    this.foot.copy(group.position).addScaledVector(out, 2.75);
    this.foot.y = world.groundAt(this.foot.x, this.foot.z);
  }

  update(dt: number, cleared: boolean, open: boolean) {
    this.moss.visible = !cleared;
    this.wide = damp(this.wide, open ? 1 : 0, 6, dt);
    this.door.rotation.y = -this.wide * 2.1;
  }
}

/** Voile d'ombrage : trois coins tendus, des bords creusés, un ventre qui respire avec le vent. */
function shadeSail([a, b, c]: THREE.Vector3[]): THREE.Group {
  const center = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3), N = 9;
  const at = (i: number, j: number) => {
    const u = i / N, v = j / N, w = 1 - u - v;
    const p = new THREE.Vector3().addScaledVector(a, u).addScaledVector(b, v).addScaledVector(c, w);
    // Chaque bord se creuse vers le milieu, d'autant moins qu'on s'en éloigne.
    const hollow = 0.62 * (u * v * (1 - w) ** 2 + v * w * (1 - u) ** 2 + w * u * (1 - v) ** 2);
    p.lerp(center, Math.min(0.5, hollow));
    p.y -= u * v * w * 27 * 0.22;
    return { p, loose: Math.min(1, u * v * w * 27) };
  };
  const positions: number[] = [], colors: number[] = [], loose: number[] = [], color = new THREE.Color();
  const face = (corners: [number, number][], shade: number) => {
    const [i, j] = corners[0];
    const patched = i === 2 && j === 2;
    color.set(patched ? PATCH : i > 4 ? '#ead8b0' : CANVAS).multiplyScalar(shade);
    for (const [x, y] of corners) {
      const { p, loose: l } = at(x, y);
      positions.push(p.x, p.y, p.z);
      colors.push(color.r, color.g, color.b);
      loose.push(l);
    }
  };
  for (let i = 0; i < N; i++) for (let j = 0; i + j < N; j++) {
    const shade = 0.95 + ((i * 5 + j * 3) % 4) * 0.025;
    face([[i, j], [i, j + 1], [i + 1, j]], shade);
    if (i + j < N - 1) face([[i + 1, j], [i, j + 1], [i + 1, j + 1]], shade * 0.985);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('aLoose', new THREE.Float32BufferAttribute(loose, 1));
  g.computeVertexNormals();
  const material = styledMaterial({
    grain: 0.12, seeThrough: true, matter: 'tissu', vertexPars: 'attribute float aLoose;',
    vertexBody: 'transformed.y += aLoose * uWind * (0.055 * sin(uTime * 1.7 + position.x * 0.7) + 0.03 * sin(uTime * 4.1 + position.z * 1.6 + position.x));',
  });
  material.side = THREE.DoubleSide;
  const cloth = new THREE.Mesh(g, material);
  cloth.castShadow = cloth.receiveShadow = true;
  // Ourlet : une corde cousue dans le bord.
  const hem = new MeshBuilder();
  for (const side of [(k: number) => at(k, N - k), (k: number) => at(0, k), (k: number) => at(k, 0)]) {
    hem.tube(Array.from({ length: N + 1 }, (_, k) => side(k).p.toArray() as [number, number, number]), 0.042, CANVAS_DARK, 18, 4);
  }
  const border = new THREE.Mesh(hem.build(), styledMaterial({ grain: 0.12, seeThrough: true }));
  border.castShadow = true;
  return new THREE.Group().add(cloth, border);
}
