import type { Item } from '../gameplay/inventory';
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, smoothstep } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import { World } from '../world/world';
import { COLORS, Drape, Outfit, Robe } from './robe';
import { Hands, Handwork, handsAt } from './handwork';
import { Fidget, RISING, Support, peerAt, raise, stretchAt } from './postures';
import { Track } from './track';

const LEATHER = '#6a4a34';

const WALK = 3.0, RUN = 5.9;
/** Le corps est modelé pour un mètre trente ; il en fait un peu plus. */
const UPPER = 0.2, LOWER = 0.25;
const SCALE = 1.28, NECK = 0.82, WHEEL = 0.195;
const JUMP_SPEED = 7.1, GRAVITY_UP = 19, GRAVITY_DOWN = 31;
const ACT_TIME = 0.62, ACT_CONTACT = 0.3;

export interface Intent { x: number; z: number; run: boolean; jump: boolean; jumpHeld: boolean }

/** Hauteur de la paume dans le repère de l'avant-bras. */
const PALM = -0.25;
/** Prise de chaque outil : point du manche tenu, et inclinaison (0 : le long du bras, π/2 : dressé). */
const GRIPS: Partial<Record<Item, { at: number; tilt: number }>> = {
  loupe: { at: -0.2, tilt: 1.35 },
  longuevue: { at: -0.12, tilt: 1.7 },
  pince: { at: -0.24, tilt: 2.1 },
  houe: { at: -0.16, tilt: 1.75 },
  branche: { at: -0.08, tilt: 1.5 },
  fibre: { at: 0, tilt: 1.5 },
  mangeoire: { at: -0.16, tilt: 1.15 },
  gite: { at: -0.16, tilt: 1.15 },
};

/** Ce qu'un autre joueur a besoin de savoir pour le dessiner. */
export interface Stance { x: number; y: number; z: number; vx: number; vy: number; vz: number; turn: number; look: number; grounded: boolean; sitting: boolean; bench: boolean; painting: boolean }

interface Arm { shoulder: THREE.Group; elbow: THREE.Group; side: number }

/**
 * Le personnage : une longue tunique, une capuche, et du noir dedans. Il se croit humain.
 * Dessous, une seule roue. Personne ne le dit : on le devine à sa façon de se pencher,
 * de tenir en équilibre à l'arrêt, et à la trace qu'il laisse derrière lui.
 */
export class Player {
  readonly group = new THREE.Group();
  readonly velocity = new THREE.Vector3();
  grounded = true;
  /** La roue mord la terre, tous les quelques pas. `weight` : 0 à 1. */
  onRoll: (at: THREE.Vector3, weight: number) => void = () => {};
  onJump: () => void = () => {};
  onLand: (impact: number) => void = () => {};

  private body = new THREE.Group();
  private robe: Robe;
  private wheel = new THREE.Group();
  readonly track: Track;
  private drape: Drape = { neck: NECK, fwd: 0, lag: 0, swing: 0, flare: 0, sit: 0, perch: 0, pool: 0.42, tuckL: 0, tuckR: 0, lift: 0, sway: 0, time: 0 };
  private springs = { lag: 0, swing: 0, lift: 0, sway: 0 };
  private rolled = 0;
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private arms: Arm[] = [];

  private facing = Math.PI;
  private gait = 0;
  private lean = 0;
  /** Assis sur un siège plutôt que par terre, de 0 à 1. */
  private perched = 0;
  /** Vitesse de la roue au sol, de 0 à 1 : c'est son bruit. */
  get rolling() {
    return this.grounded && !this.sitting ? clamp(Math.hypot(this.velocity.x, this.velocity.z) / RUN) : 0;
  }
  private bank = 0;
  private squash = 0;
  private squashSpeed = 0;
  private airTime = 0;
  private wantsJump = 0;
  private stagger = 0;
  private acting = 0;
  private actDone: (() => void) | null = null;
  private actAt = new THREE.Vector3();
  private held: THREE.Object3D | null = null;
  private heldItem: Item | null = null;
  private wasAiming = false;
  private actContact = ACT_CONTACT;
  private drawing = false;
  private kneel = 0;
  private notebook = new THREE.Group();
  private seat = 0;
  private pageImage = '';
  private pageUnder: string | null = null;
  /** Page blanche : la main attend. */
  private idleBrush = false;
  private pageMaterial = new THREE.ShaderMaterial({
    uniforms: { ...atmosphere, uMap: { value: null as THREE.Texture | null }, uDone: { value: 0 }, uUnder: { value: null as THREE.Texture | null }, uLine: { value: 0 }, uClose: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap, uUnder, uNoise; uniform float uDone, uLine, uClose; uniform vec3 uFogColor, uSunColor; varying vec2 vUv;
      void main() {
        // Une plante remplit la page : ses planches ont de larges marges.
        vec2 at = (vUv - 0.5) * uClose + 0.5;
        vec4 paint = texture2D(uMap, at), line = texture2D(uUnder, at);
        // La peinture gagne la page par taches, du haut vers le bas.
        float order = (1.0 - vUv.y) * 0.62 + texture2D(uNoise, vUv * 0.35).r * 0.38;
        float wet = smoothstep(order - 0.02, order + 0.06, uDone * 1.1);
        // Au crayon, le trait avance en biais, d'un coin à l'autre.
        float run = (vUv.x * 0.4 + 1.0 - vUv.y) / 1.4 + (texture2D(uNoise, vUv * 0.5).r - 0.5) * 0.12;
        float traced = line.a * smoothstep(run - 0.03, run + 0.03, uLine * 1.2 - 0.08) * (1.0 - paint.a * wet);
        vec3 light = uFogColor * 0.62 + uSunColor * 0.2 + 0.12;
        gl_FragColor = vec4(mix(mix(vec3(0.93, 0.86, 0.72), pow(paint.rgb, vec3(2.0)), paint.a * wet), pow(line.rgb, vec3(2.0)), traced) * light, 1.0);
      }
    `,
  });
  private page = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.27).rotateX(-Math.PI / 2).rotateY(Math.PI), this.pageMaterial);
  private sprig!: THREE.Object3D;
  private brush = new THREE.Group();
  private painted = 0;
  /** Assis dans l'herbe, carnet sur les genoux. */
  sitting = false;
  /** Assis sur quelque chose plutôt que par terre : l'endroit exact. */
  perch: THREE.Vector3 | null = null;
  /** Vers où il s'est assis. Tourner la vue n'y change rien. */
  seatTurn = 0;
  /** Sur quoi il est assis : dit quelles poses sont possibles. */
  support: Support = 'sol';
  /** Sa façon d'être assis, qui change de loin en loin. */
  readonly fidget = new Fidget();
  /** De combien sa tunique s'étale par terre. */
  pool = 0.42;
  /** Endormi, la tête tombée, de 0 à 1. */
  drowse = 0;
  /** Pas encore éveillé : la tête reste tombée. */
  asleep = false;
  /** Secondes depuis qu'il s'éveille, ou null. */
  rising: number | null = null;
  private stretch = 0;
  /** Mains libres, assis, de 0 à 1. */
  private lounging = 0;
  /** Où la tête regarde, par rapport au corps. */
  private glance = 0;
  private nod = 0;
  /** Assis, carnet sorti. */
  painting = false;
  private easel = 0;
  /** Objet en cours de fabrication, posé sur ses genoux. */
  private piece: THREE.Mesh | null = null;
  private busyHands = 0;
  /** Le geste en cours, et les mains qui le suivent. */
  private handwork: Handwork | null = null;
  private hands: Hands = { work: new THREE.Vector3(-0.17, 0.68, 0.32), hold: new THREE.Vector3(0.13, 0.52, 0.46), aim: new THREE.Vector3(0, 0.66, 0.5) };
  private tools = { taille: new THREE.Group(), frappe: new THREE.Group(), noue: new THREE.Group() };
  /** Freine la marche : loupe en main, ou vapeur. */
  hindrance = 0;
  /** Rouille, de 0 à 1 : des raideurs, jamais un blocage. */
  rust = 0;
  /** Sable dans les rouages, de 0 à 1 : il ralentit beaucoup, sans jamais bloquer. */
  grit = 0;
  /** Il a grincé. */
  onCreak: () => void = () => {};
  /** Sous la voile, au sec. */
  nestled = false;
  private hitch = 3;
  private gaze = 0;
  private aiming = 0;
  private aim = 0;

  constructor(private world: World, colors: Outfit = COLORS) {
    this.robe = new Robe(colors);
    const cloth = styledMaterial({ grain: 0.12, matter: 'tissu', px: 56 });
    const mesh = (b: MeshBuilder, parent: THREE.Object3D) => {
      const m = new THREE.Mesh(b.build(), cloth);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
    };
    const joint = (parent: THREE.Object3D, x: number, y: number, z: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    };

    this.track = new Track((x, z) => world.groundAt(x, z));
    // Une roue, une fourche, un mât. On n'en voit presque jamais rien.
    this.body.scale.setScalar(SCALE);
    this.group.add(this.body);
    const wheel = new MeshBuilder().add(new THREE.TorusGeometry(0.15, 0.045, 7, 16), '#2b2724', { rot: [0, Math.PI / 2, 0] }).cylinder(0.06, 0.06, 0.1, 8, '#b0703c', { rot: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 5; i++) wheel.box(0.02, 0.24, 0.022, '#7a5a3a', { rot: [(i / 5) * Math.PI, 0, 0] });
    mesh(wheel, this.wheel);
    mesh(new MeshBuilder().tube([[-0.09, 0, 0], [-0.09, 0.165, 0], [0, 0.225, 0], [0.09, 0.165, 0], [0.09, 0, 0]], 0.022, '#6b6964', 12, 5), this.wheel);
    this.body.add(this.wheel, this.torso, this.robe.group);

    // Dans la capuche, le noir. Autour du cou, deux tours d'écharpe.
    this.head.position.set(0, 0.17, 0);
    this.torso.add(this.head);
    mesh(new MeshBuilder().ball(0.15, colors.dark, { at: [0, -0.03, -0.03], scale: [1.08, 1.25, 0.86] }, 2), this.head);
    mesh(new MeshBuilder()
      .add(new THREE.TorusGeometry(0.15, 0.055, 6, 12), colors.scarf, { at: [0, -0.015, 0.01], rot: [Math.PI / 2 - 0.12, 0, 0.1] })
      .add(new THREE.TorusGeometry(0.128, 0.048, 6, 12), colors.scarf, { at: [0, 0.012, 0.012], rot: [Math.PI / 2 - 0.02, 0.06, 0] }), this.torso);

    // Manches amples, qui avalent les mains.
    for (const side of [-1, 1]) {
      const shoulder = joint(this.torso, side * 0.15, -0.07, 0), elbow = joint(shoulder, 0, -UPPER, 0);
      mesh(new MeshBuilder().ball(0.082, colors.tunic, {}, 1).cylinder(0.078, 0.082, 0.22, 8, colors.tunic, { at: [0, -0.1, 0] }), shoulder);
      mesh(new MeshBuilder()
        .ball(0.083, colors.tunic, {}, 1)
        .lathe([[0.114, -0.215], [0.094, -0.1], [0.08, 0]], 9, colors.tunic)
        .lathe([[0.122, -0.248], [0.116, -0.205]], 9, colors.gold)
        .lathe([[0.001, -0.17], [0.075, -0.205], [0.121, -0.248]], 9, colors.cuff)
        .ball(0.058, LEATHER, { at: [0, -0.25, 0.008], scale: [0.95, 1.2, 0.8] }, 1), elbow);
      this.arms.push({ shoulder, elbow, side });
    }

    // Carnet : n'apparaît que lorsqu'il dessine.
    this.notebook.position.set(0.12, -0.3, 0.02);
    this.notebook.rotation.set(1.25, 0, 0);
    mesh(new MeshBuilder()
      .box(0.34, 0.03, 0.44, '#8c4a2a')
      .box(0.3, 0.035, 0.4, '#f3e8cc', { at: [0, 0.008, 0] }), this.notebook);
    mesh(new MeshBuilder().box(0.012, 0.012, 0.16, '#4f7a3a', { at: [-0.02, 0.03, 0.02], rot: [0, 0.4, 0] }), this.notebook);
    this.sprig = this.notebook.children[1];
    this.page.position.set(0, 0.032, 0);
    this.page.visible = false;
    this.notebook.add(this.page);
    this.arms[0].elbow.add(this.notebook);
    mesh(new MeshBuilder()
      .cylinder(0.009, 0.013, 0.24, 5, '#8a5a34', { at: [0, 0, 0.17], rot: [Math.PI / 2, 0, 0] })
      .cylinder(0.016, 0.004, 0.06, 5, '#2b2622', { at: [0, 0, 0.03], rot: [-Math.PI / 2, 0, 0] }), this.brush);
    this.group.add(this.brush);

    // Ses outils de bricolage : ils partent de la main, vers +z. La corde est longue de 1, tendue ensuite d'une main à l'autre.
    mesh(new MeshBuilder()
      .cylinder(0.017, 0.02, 0.13, 6, '#8a5a34', { at: [0, 0, 0.01], rot: [Math.PI / 2, 0, 0] })
      .box(0.008, 0.042, 0.15, '#aeb4b2', { at: [0, 0, 0.145] })
      .box(0.03, 0.05, 0.014, '#b0703c', { at: [0, 0, 0.075] }), this.tools.taille);
    mesh(new MeshBuilder()
      .cylinder(0.014, 0.017, 0.28, 6, '#8a5a34', { at: [0, 0, 0.08], rot: [Math.PI / 2, 0, 0] })
      .cylinder(0.046, 0.046, 0.14, 8, '#b98d58', { at: [0, 0, 0.21] })
      .cylinder(0.05, 0.05, 0.02, 8, '#6b6964', { at: [0, -0.045, 0.21] })
      .cylinder(0.05, 0.05, 0.02, 8, '#6b6964', { at: [0, 0.045, 0.21] }), this.tools.frappe);
    mesh(new MeshBuilder().cylinder(0.011, 0.011, 1, 5, '#cbb06a', { at: [0, 0, 0.5], rot: [Math.PI / 2, 0, 0] }), this.tools.noue);
    for (const tool of Object.values(this.tools)) {
      tool.visible = false;
      this.group.add(tool);
    }
  }

  get position() {
    return this.group.position;
  }

  get busy() {
    return this.acting > 0 || this.sitting;
  }

  place(x: number, z: number) {
    this.position.set(x, 0, z);
    this.velocity.set(0, 0, 0);
    this.world.resolve(this.position, 0.3);
    this.position.y = this.world.groundAt(this.position.x, this.position.z);
  }

  get heading() {
    return this.facing;
  }

  /** Aquarelle en cours sur le carnet : `progress` de 0 à 1. */
  showPainting(image: string | null, progress: number) {
    this.page.visible = !!image;
    if (!image) this.painted = 0;
    this.sprig.visible = !image;
    if (!image) return;
    if (this.pageImage !== image) {
      this.pageImage = image;
      this.pageMaterial.uniforms.uMap.value?.dispose();
      this.pageMaterial.uniforms.uMap.value = new THREE.TextureLoader().load(image);
    }
    this.pageMaterial.uniforms.uDone.value = this.painted = progress;
  }

  /** Une plante sur la page : le trait d'abord, puis la couleur, de 0 à 1. Sans dessin, la page redevient vierge. */
  showSketch(pencil: string | null, color = '', line = 0, wash = 0) {
    const { uUnder, uLine, uClose } = this.pageMaterial.uniforms;
    uClose.value = pencil ? 0.66 : 1;
    if (pencil !== this.pageUnder) {
      this.pageUnder = pencil;
      uUnder.value?.dispose();
      uUnder.value = pencil ? new THREE.TextureLoader().load(pencil) : null;
    }
    uLine.value = line;
    this.showPainting(pencil && color, wash);
    this.painted = !pencil ? 0 : wash > 0 ? Math.min(0.99, wash) : line * 0.99;
    this.idleBrush = !line;
  }

  /** Milieu de la page, dans le monde. */
  pageAt(out: THREE.Vector3) {
    return this.page.getWorldPosition(out);
  }

  startWork(piece: THREE.Mesh | null, handwork: Handwork | null = null) {
    this.piece?.removeFromParent();
    this.piece = piece;
    if (handwork) this.handwork = handwork;
    if (!piece) return;
    piece.scale.setScalar(1.25);
    this.group.add(piece);
    this.showWork(0);
  }

  /** Les pièces du modèle apparaissent une à une, dans l'ordre où elles ont été construites. */
  showWork(done: number) {
    if (!this.piece) return;
    const { geometry } = this.piece, total = geometry.index?.count ?? geometry.attributes.position.count;
    geometry.setDrawRange(0, Math.floor((total * clamp(0.06 + done * 0.94)) / 3) * 3);
  }

  workAt() {
    return this.group.localToWorld(new THREE.Vector3(-0.01, 0.62, 0.5));
  }

  handPosition() {
    return this.arms[1].elbow.localToWorld(new THREE.Vector3(0, -0.3, 0.05));
  }

  /** Objet porté dans la main droite, ou rien. `item` choisit la prise. */
  hold(object: THREE.Object3D | null, item: Item | null = null) {
    this.held?.removeFromParent();
    this.held = object;
    this.heldItem = item;
    if (!object) return;
    object.scale.multiplyScalar(1 / SCALE);
    this.gripHeld();
    this.arms[1].elbow.add(object);
  }

  /** Le manche dans la paume, l'outil qui en sort vers l'avant et le haut. */
  private gripHeld() {
    const grip = this.heldItem && GRIPS[this.heldItem];
    if (!this.held) return;
    if (!grip) {
      this.held.position.set(0, -0.36, 0.05);
      this.held.rotation.set(0, 0, 0);
      return;
    }
    const { at, tilt } = grip;
    this.held.position.set(0, PALM - Math.cos(tilt) * at, 0.01 - Math.sin(tilt) * at);
    this.held.rotation.set(tilt, 0, 0);
  }

  /** Longue-vue à l'œil : le tube suit le regard, les deux mains le soutiennent. */
  private poseSpyglass() {
    if (!this.held || this.heldItem !== 'longuevue') return;
    if (this.aim < 0.03) {
      if (this.wasAiming) this.gripHeld();
      this.wasAiming = false;
      return;
    }
    this.wasAiming = true;
    this.group.updateWorldMatrix(true, true);
    const eye = this.group.worldToLocal(this.head.localToWorld(new THREE.Vector3(0, 0.0, 0.2)));
    const tube = eye.clone().add(new THREE.Vector3(0.02, 0, 0.27));
    this.reach(this.arms[1], this.group.localToWorld(tube.clone().add(new THREE.Vector3(0.05, -0.05, -0.12))), this.aim);
    this.reach(this.arms[0], this.group.localToWorld(tube.clone().add(new THREE.Vector3(-0.05, -0.07, 0.06))), this.aim);
    const { elbow } = this.arms[1];
    elbow.updateWorldMatrix(true, false);
    const straight = this.group.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    this.gripHeld();
    this.held.position.lerp(elbow.worldToLocal(this.group.localToWorld(tube)), this.aim);
    this.held.quaternion.slerp(elbow.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(straight), this.aim);
  }

  /** Se penche vers un objet ; `done` est appelé quand la main l'atteint. */
  act(at: THREE.Vector3, done: () => void) {
    this.acting = ACT_TIME;
    this.actContact = ACT_CONTACT;
    this.drawing = false;
    this.actAt.copy(at);
    this.actDone = done;
  }

  /** S'agenouille et dessine pendant `seconds` ; `done` est appelé quand le croquis est fini. */
  sketch(at: THREE.Vector3, seconds: number, done: () => void) {
    this.acting = seconds + 0.45;
    this.actContact = 0.45;
    this.drawing = true;
    this.actAt.copy(at);
    this.actDone = done;
  }

  /** S'assoit face à une direction. */
  sit(direction: number, on: Support = 'sol') {
    this.sitting = true;
    this.seatTurn = direction;
    this.perch = null;
    this.support = on;
    this.pool = 0.42;
    this.fidget.settle(on);
    this.gaze = direction;
  }

  /** Assis, le corps ne bouge pas : seule la tête suit ce que tu regardes, autant qu'un cou le permet. */
  lookTo(direction: number) {
    const gap = direction - this.facing;
    this.glance = clamp(Math.atan2(Math.sin(gap), Math.cos(gap)), -1.05, 1.05);
  }

  /** Lève la longue-vue vers un point. */
  spy(at: THREE.Vector3, seconds: number, done: () => void) {
    this.sketch(at, seconds, done);
    this.drawing = false;
    this.aiming = seconds;
  }

  /** Assis, il lève sa longue-vue un instant. */
  peek(seconds: number) {
    this.aiming = seconds;
  }

  /** Piqué : repoussé en arrière. */
  recoil(from: THREE.Vector3) {
    const away = this.position.clone().sub(from).setY(0).normalize();
    this.velocity.set(away.x * 6.5, 0, away.z * 6.5);
    this.squashSpeed -= 2;
    this.stagger = 0.45;
    this.acting = 0;
    this.drawing = false;
    this.actDone = null;
  }

  update(dt: number, time: number, intent: Intent) {
    const speedBefore = Math.hypot(this.velocity.x, this.velocity.z);
    this.move(dt, intent);
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    this.animate(dt, time, speed, (speed - speedBefore) / Math.max(dt, 0.001));
  }

  /** Où en est ce personnage, pour le montrer chez quelqu'un d'autre. */
  get stance(): Stance {
    const { position: { x, y, z }, velocity, grounded, sitting, support, painting } = this;
    return { x, y, z, vx: velocity.x, vy: velocity.y, vz: velocity.z, turn: this.facing, look: this.glance, grounded, sitting, bench: sitting && support === 'banc', painting };
  }

  /** Suit les gestes d'un autre joueur, au lieu d'obéir au clavier. `age` : secondes depuis ces nouvelles. */
  mimic(dt: number, time: number, to: Stance, age: number) {
    const speedBefore = Math.hypot(this.velocity.x, this.velocity.z), ahead = Math.min(age, 0.25);
    const x = to.x + to.vx * ahead, z = to.z + to.vz * ahead, far = Math.hypot(x - this.position.x, z - this.position.z) > 6;
    this.position.set(far ? x : damp(this.position.x, x, 12, dt), far ? to.y : damp(this.position.y, to.y, 16, dt), far ? z : damp(this.position.z, z, 12, dt));
    // Sans nouvelles, il s'arrête : il ne part pas tout droit.
    const going = age < 0.6 ? 1 : 0;
    this.velocity.set(damp(this.velocity.x, to.vx * going, 14, dt), to.vy * going, damp(this.velocity.z, to.vz * going, 14, dt));
    if (to.sitting !== this.sitting) {
      if (to.sitting) this.sit(to.turn, to.bench ? 'banc' : 'sol');
      else this.sitting = false;
    }
    this.perch = to.bench ? this.position : null;
    this.grounded = to.grounded;
    this.painting = to.painting;
    this.glance = to.look;
    if (this.sitting) this.facing = dampAngle(this.facing, to.turn, 6, dt);
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    this.animate(dt, time, speed, (speed - speedBefore) / Math.max(dt, 0.001));
  }

  private move(dt: number, intent: Intent) {
    let { x, z } = intent;
    if (this.sitting && (Math.hypot(x, z) > 0.1 || intent.jump)) this.sitting = false;
    if (this.sitting) {
      x = z = 0;
      this.facing = dampAngle(this.facing, this.gaze, 2.2, dt);
    }
    if (this.acting > 0) {
      const before = this.acting;
      this.acting = Math.max(0, this.acting - dt);
      // Le croquis est fini : assis ensuite, ses mains sont libres pour le carnet.
      if (!this.acting) this.drawing = false;
      if (before > this.actContact && this.acting <= this.actContact) {
        this.actDone?.();
        this.actDone = null;
      }
      x = z = 0;
      this.facing = dampAngle(this.facing, Math.atan2(this.actAt.x - this.position.x, this.actAt.z - this.position.z), 12, dt);
    }

    if (this.sitting && this.perch) {
      this.velocity.set(0, 0, 0);
      this.position.lerp(this.perch, 1 - Math.exp(-9 * dt));
      this.grounded = true;
      return;
    }

    // Démarrage un peu lourd, arrêt plus franc, peu de contrôle en l'air.
    this.stagger = Math.max(0, this.stagger - dt);
    const top = (intent.run ? RUN : WALK) * (this.stagger > 0 ? 0.45 : 1) * (1 - this.hindrance * 0.55) * (1 - this.rust * 0.2) * (1 - this.grit * 0.7);
    const worn = Math.max(this.rust, this.grit);
    const pushing = Math.hypot(x, z) > 0.05;
    // Rouillé, une articulation accroche de temps en temps.
    if (worn > 0.3 && this.grounded && pushing && (this.hitch -= dt) <= 0) {
      this.hitch = 1.6 + Math.random() * 3.5 * (1.3 - worn);
      this.stagger = Math.max(this.stagger, 0.1 + worn * 0.12);
      this.squashSpeed -= 0.9 * worn;
      this.onCreak();
    }
    const grip = this.grounded ? (pushing ? 6.2 : 8.5) : 2.2;
    this.velocity.x = damp(this.velocity.x, x * top, grip, dt);
    this.velocity.z = damp(this.velocity.z, z * top, grip, dt);

    // Saut tolérant : juste avant d'atterrir ou juste après avoir quitté un bord.
    this.wantsJump = intent.jump && !this.busy ? 0.13 : Math.max(0, this.wantsJump - dt);
    this.airTime = this.grounded ? 0 : this.airTime + dt;
    if (this.wantsJump > 0 && (this.grounded || (this.airTime < 0.1 && this.velocity.y <= 0))) {
      this.velocity.y = JUMP_SPEED;
      this.grounded = false;
      this.airTime = 0.2;
      this.wantsJump = 0;
      this.squashSpeed += 2.4;
      this.onJump();
    }

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.world.resolve(this.position, 0.3);
    const floor = this.world.floorAt(this.position.x, this.position.z, this.position.y);

    if (this.grounded) {
      if (this.position.y - floor > 0.4) {
        this.grounded = false;
        this.velocity.y = 0;
      } else {
        this.position.y = damp(this.position.y, floor, 20, dt);
      }
    } else {
      const cut = this.velocity.y > 0 && !intent.jumpHeld ? 1.9 : 1;
      this.velocity.y -= (this.velocity.y > 0 ? GRAVITY_UP : GRAVITY_DOWN) * cut * dt;
      this.position.y += this.velocity.y * dt;
      if (this.position.y <= floor && this.velocity.y <= 0) {
        const impact = clamp(-this.velocity.y / 10);
        this.position.y = floor;
        this.velocity.y = 0;
        this.grounded = true;
        this.squashSpeed -= 1.6 + impact * 3.2;
        this.stagger = impact > 0.55 ? 0.16 : 0.05;
        this.onLand(impact);
      }
    }
  }

  private animate(dt: number, time: number, speed: number, acceleration: number) {
    if (speed > 0.25 && !this.busy) {
      const before = this.facing;
      this.facing = dampAngle(this.facing, Math.atan2(this.velocity.x, this.velocity.z), this.grounded ? 9.5 : 4, dt);
      const turn = Math.atan2(Math.sin(this.facing - before), Math.cos(this.facing - before)) / Math.max(dt, 0.001);
      this.bank = damp(this.bank, clamp(turn * speed * 0.011, -0.3, 0.3), 7, dt);
    } else {
      this.bank = damp(this.bank, 0, 7, dt);
    }
    this.group.rotation.y = this.facing;

    const moving = smoothstep(0.15, 1.2, speed);
    const run = smoothstep(WALK + 0.3, RUN - 0.4, speed);
    this.gait = damp(this.gait, moving, 10, dt);
    const air = this.grounded ? 0 : 1;

    // Le corps s'enfonce sous son poids, puis remonte : un ressort amorti.
    this.squashSpeed += (-this.squash * 210 - this.squashSpeed * 17) * dt;
    this.squash = clamp(this.squash + this.squashSpeed * dt, -0.24, 0.1);
    this.kneel = damp(this.kneel, this.drawing && this.acting > this.actContact ? 1 : 0, 7, dt);
    const kneel = this.kneel;
    this.seat = damp(this.seat, this.sitting ? 1 : 0, 5, dt);
    const seat = this.seat, draws = kneel;
    this.busyHands = damp(this.busyHands, this.piece ? 1 : 0, 6, dt);
    this.easel = damp(this.easel, this.sitting && this.painting ? 1 : 0, 5, dt);
    this.aiming -= dt;
    this.aim = damp(this.aim, this.aiming > 0 ? 1 : 0, 8, dt);
    const act = this.acting > 0 && !this.drawing && this.aim < 0.05 ? Math.sin(clamp(1 - this.acting / ACT_TIME) * Math.PI) : 0;

    // Il s'éveille : la tête se relève lentement, sans à-coup.
    if (!this.asleep || !this.sitting) this.drowse = Math.max(0, this.drowse - dt / (this.sitting ? RISING.head : 0.6));
    const drowse = smoothstep(0, 1, this.drowse), { rising } = this, peer = rising === null ? 0 : peerAt(rising);
    this.stretch = rising !== null && this.sitting ? stretchAt(rising) : damp(this.stretch, 0, 6, dt);
    const { stretch } = this;
    const idle = this.sitting && !this.painting && !this.piece && this.aiming <= 0;
    this.lounging = damp(this.lounging, idle ? 1 : 0, 5, dt);
    this.fidget.update(dt, this.support, idle);
    const pose = this.fidget.now, lounge = this.lounging * seat;
    const breath = Math.sin(time * 1.7) * (1 - this.gait), still = (1 - this.gait) * (1 - seat) * (1 - air);
    this.perched = damp(this.perched, this.sitting && this.support === 'banc' ? 1 : 0, 6, dt);
    this.lean = damp(this.lean, clamp(acceleration * 0.012, -0.24, 0.2) + (speed / RUN) * 0.23, 8, dt);

    // Tout le corps bascule autour du point où la roue touche terre. À l'arrêt, il cherche sans fin son équilibre.
    const poise = Math.sin(time * 1.7) * 0.02 + Math.sin(time * 2.9) * 0.008;
    this.body.rotation.set(this.lean + (poise + act * 0.1) * (still || act ? 1 : 0) * (1 - seat) + pose.lean * lounge - stretch * 0.07, 0, -this.bank * 0.95 + Math.sin(time * 1.1) * 0.012 * still - pose.tilt * lounge, 'YXZ');
    this.wheel.position.y = WHEEL - air * 0.07 + Math.max(-0.03, this.squash * 0.1);
    this.wheel.children[0].rotation.x += (speed * dt) / (WHEEL * SCALE) + Math.cos(time * 1.7) * 0.034 * still * dt * 5;
    this.wheel.visible = seat < 0.6 || !this.perch;

    // Le tissu suit le corps avec un temps de retard.
    const { drape, springs } = this, step = Math.min(dt, 1 / 30), pull = (speed / RUN) * 1.12, turn = clamp(this.bank / 0.3, -1, 1), rise = clamp(this.velocity.y / JUMP_SPEED, -1.4, 1) * air;
    const spring = (key: keyof typeof springs, to: number, k: number, c: number) => {
      springs[key] += ((to - drape[key]) * k - springs[key] * c) * step;
      drape[key] += springs[key] * step;
    };
    spring('lag', pull, 46, 7);
    spring('swing', turn, 40, 6);
    spring('lift', pull * 0.8 - rise * 0.7, 30, 5);
    spring('sway', turn, 24, 4);
    drape.flare = damp(drape.flare, clamp(-rise, -0.4, 1), 8, dt);
    drape.sit = seat;
    drape.perch = this.perched;
    drape.pool = this.pool;
    drape.tuckL = pose.press[0] * lounge * this.perched;
    drape.tuckR = pose.press[1] * lounge * this.perched;
    drape.time = time;
    drape.neck = NECK + this.squash * 0.75 + breath * 0.005 - act * 0.2 - kneel * 0.2 - seat * lerp(0.25, 0.16, this.perched) - pose.sink * lounge - drowse * seat * 0.035 + stretch * 0.05;
    drape.fwd = act * 0.17 + kneel * 0.11 + Math.max(0, -this.squash) * 0.2;

    this.torso.position.set(0, drape.neck, drape.fwd);
    this.torso.rotation.set(act * 0.55 + kneel * 0.34 + seat * 0.06 + this.busyHands * 0.12 - this.squash * 0.8 + breath * 0.012, 0, 0, 'YXZ');
    // La tête reste stable ; au repos elle observe les alentours.
    const gaze = (Math.sin(time * 0.37) * 0.4 + Math.sin(time * 0.83) * 0.18) * (1 - this.gait) * (1 - act) * (1 - kneel);
    this.nod = damp(this.nod, this.sitting ? this.glance : 0, 3.2, dt);
    this.head.rotation.set(-this.lean * 0.7 - act * 0.15 + kneel * (0.08 + Math.sin(time * 0.9) * 0.14) + seat * Math.max(-0.3, Math.sin(time * 0.5) * 0.35 - 0.05) + this.squash * 0.8 + (pose.nod - pose.lean * 0.7) * lounge + drowse * 0.42 - stretch * 0.16, turn * 0.3 + (gaze + this.nod) * (rising === null ? 1 - drowse : 0) + peer, this.bank * 0.4 + pose.tilt * 0.7 * lounge, 'YXZ');
    if (this.busyHands > 0.01) {
      // Il ne quitte pas son ouvrage des yeux, et suit un peu la main qui travaille.
      const { rotation } = this.head, { work } = this.hands;
      rotation.set(lerp(rotation.x, 0.5 - (work.y - 0.68) * 0.5, this.busyHands), lerp(rotation.y, work.x * 0.45, this.busyHands), lerp(rotation.z, Math.sin(time * 0.6) * 0.07, this.busyHands), 'YXZ');
    }

    this.arms.forEach(({ shoulder, elbow, side }, i) => {
      // Bras tendu sur le siège : la manche s'allonge un rien.
      shoulder.scale.setScalar(1 + 0.16 * pose.press[i] * lounge + 0.1 * stretch);
      const settle = Math.sin(time * 2.1 + side) * 0.03;
      shoulder.rotation.set(0.1 + drape.lag * 0.62 + settle, 0, side * (0.2 + Math.max(0, drape.flare) * 0.7 + Math.abs(drape.swing) * 0.1 - this.squash * 0.9), 'YXZ');
      elbow.rotation.set(-0.35 + drape.lag * 0.2, 0, 0);
      if (this.aim > 0.02) {
        // Longue-vue à l'œil, tenue des deux mains.
        shoulder.rotation.set(lerp(0, -1.75, this.aim), side * -0.35 * this.aim, side * 0.1, 'YXZ');
        elbow.rotation.x = lerp(-0.2, side === 1 ? -1.1 : -0.55, this.aim);
        return;
      }
      // Ce qu'il porte, il le tient devant lui. La loupe, plus haut, presque devant le visage.
      const lens = side === 1 && this.heldItem === 'loupe';
      if (side === 1 && this.held) {
        shoulder.rotation.x = lerp(shoulder.rotation.x, -0.28, 0.75);
        elbow.rotation.x = -(lens ? 1.45 : 1.05);
      }
      if (lens && draws > 0.02) {
        // Penché sur un insecte : la loupe entre l'œil et lui.
        shoulder.rotation.set(lerp(shoulder.rotation.x, -1.0 + Math.sin(time * 0.9) * 0.05, draws), -0.45 * draws, shoulder.rotation.z, 'YXZ');
        elbow.rotation.x = lerp(elbow.rotation.x, -1.0, draws);
        return;
      }
      if (draws > 0.02) {
        // Carnet tenu à gauche, crayon qui court à droite.
        const scribble = side === 1 ? Math.sin(time * 17) * 0.09 + Math.sin(time * 5.3) * 0.13 : 0;
        shoulder.rotation.set(lerp(shoulder.rotation.x, side === 1 ? -0.72 : -0.6, draws), lerp(0, side * -0.5 + scribble, draws), lerp(shoulder.rotation.z, side * 0.12, draws), 'YXZ');
        elbow.rotation.x = lerp(elbow.rotation.x, (side === 1 ? -1.15 : -1.3) + scribble * 0.6, draws);
      }
    });
    if (act > 0.01) {
      // Les deux mains vont à la chose : l'une prend ou plante, l'autre accompagne.
      this.group.updateWorldMatrix(true, true);
      const at = new THREE.Vector3(this.actAt.x, Math.max(this.actAt.y + 0.12, this.position.y + 0.1), this.actAt.z), aside = new THREE.Vector3(Math.cos(this.facing), 0, -Math.sin(this.facing)).multiplyScalar(0.1);
      this.reach(this.arms[1], at.clone().add(aside), smoothstep(0, 0.6, act));
      if (!this.held) this.reach(this.arms[0], at.clone().sub(aside), smoothstep(0, 0.6, act) * 0.85);
    }

    this.notebook.scale.setScalar(Math.max(0.001, draws / SCALE));
    this.poseSeated(dt, time, seat);
    this.poseSpyglass();
    this.notebook.visible = draws > 0.05 || this.easel > 0.05;
    if (this.held) this.held.visible = ((draws < 0.05 || this.heldItem === 'loupe') && seat < 0.05) || (this.heldItem === 'longuevue' && this.aim > 0.15);

    this.torso.updateMatrix();
    this.head.updateMatrix();
    this.robe.update(dt, drape, HEAD.multiplyMatrices(this.torso.matrix, this.head.matrix));

    // La trace, et un peu de poussière de loin en loin.
    const down = this.grounded && !(this.sitting && this.perch) && Math.abs(this.position.y - this.world.groundAt(this.position.x, this.position.z)) < 0.06;
    this.track.update(this.position.x, this.position.z, this.facing, down, atmosphere.uTime.value);
    this.rolled += down ? speed * dt : 0;
    if (this.rolled > 0.9) {
      this.rolled = 0;
      this.onRoll(this.position, 0.3 + run * 0.6);
    }
  }

  /** Assis : mains posées, selon la pose du moment ; quand il peint, carnet dressé devant lui, une main le tient, l'autre court. */
  private poseSeated(dt: number, time: number, seat: number) {
    const out = this.easel, resting = seat > 0.05 && !this.drawing;
    const parent = resting ? this.group : this.arms[0].elbow;
    if (this.notebook.parent !== parent) {
      parent.add(this.notebook);
      this.notebook.position.set(0.12, -0.3, 0.02);
      this.notebook.rotation.set(1.25, 0, 0);
    }
    this.brush.visible = resting && out > 0.6 && this.page.visible && this.painted < 1 && !this.idleBrush && this.aim < 0.1;
    if (!resting) return;
    this.notebook.position.set(-0.04, lerp(0.3, 0.66, out), 0.5);
    this.notebook.rotation.set(-0.9, 0.08, 0, 'YXZ');
    this.notebook.scale.setScalar(Math.max(0.001, out * 1.35));
    this.group.updateWorldMatrix(true, true);

    // Le pinceau suit la peinture : il va et vient, et descend avec elle.
    const working = this.brush.visible, dip = working ? Math.max(0, Math.sin(time * 0.9) - 0.82) * 5 : 0;
    const tip = new THREE.Vector3(
      -0.02 + Math.sin(time * 2.3) * 0.09 + Math.sin(time * 5.9) * 0.025 - dip * 0.12,
      0.035 + dip * 0.05, lerp(0.11, -0.1, this.painted) + Math.sin(time * 3.7) * 0.02);
    const hand = working ? tip.clone().add(new THREE.Vector3(-0.12, 0.13, -0.09)) : new THREE.Vector3(-0.19, 0.02, -0.12);
    this.notebook.localToWorld(tip);
    // Main au repos, ou au travail.
    const rest = (i: 0 | 1) => this.group.localToWorld(raise(this.fidget.now.hands[i].clone(), i, this.stretch));
    // Bricolage : une main tient l'ouvrage, l'autre taille, tape ou noue.
    const { busyHands, handwork, hands } = this;
    if (handwork) {
      const to = handsAt(handwork.task, handwork.beat, NEXT), k = 1 - Math.exp(-24 * dt);
      for (const key of ['work', 'hold', 'aim'] as const) hands[key].lerp(to[key], k);
    }
    if (this.piece && handwork) {
      // L'ouvrage tressaute sous le maillet, et se présente autrement à chaque série.
      const jolt = handwork.task === 'frappe' ? Math.max(0, 1 - Math.abs(handwork.beat - 0.56) * 9) * 0.02 : 0;
      this.piece.position.set(0, 0.54 - jolt, 0.48);
      this.piece.rotation.set(0.25, dampAngle(this.piece.rotation.y, 0.5 + Math.sin(handwork.round * 2.4) * 0.8, 5, dt), 0.1);
    }
    const strike = this.group.localToWorld(hands.work.clone()), grasp = this.group.localToWorld(hands.hold.clone());
    this.reach(this.arms[0], rest(0).lerp(this.notebook.localToWorld(hand), out).lerp(strike, busyHands), seat);
    this.reach(this.arms[1], rest(1).lerp(this.notebook.localToWorld(new THREE.Vector3(0.18, -0.02, -0.1)), out).lerp(grasp, busyHands), seat);
    this.poseTools();
    if (!working) return;
    this.arms[0].elbow.updateWorldMatrix(true, false);
    const grip = this.arms[0].elbow.localToWorld(new THREE.Vector3(0, -0.27, 0.03));
    this.brush.position.copy(this.group.worldToLocal(tip.clone()));
    this.brush.lookAt(grip);
  }

  /** L'outil du moment, dans la main qui travaille. */
  private poseTools() {
    const { handwork, tools, hands } = this, using = this.piece && this.busyHands > 0.5 ? handwork?.task : null;
    for (const key of ['taille', 'frappe', 'noue'] as const) tools[key].visible = key === using;
    if (!using) return;
    const tool = tools[using], palm = ({ elbow }: Arm) => {
      elbow.updateWorldMatrix(true, false);
      return elbow.localToWorld(new THREE.Vector3(0, -0.27, 0.02));
    };
    const from = palm(this.arms[0]), to = using === 'noue' ? palm(this.arms[1]) : this.group.localToWorld(hands.aim.clone());
    if (using === 'noue') tool.scale.z = from.distanceTo(to);
    tool.position.copy(this.group.worldToLocal(from.clone()));
    tool.lookAt(to);
  }

  /** Amène une main vers un point du monde, coude vers le bas. */
  private reach({ shoulder, elbow }: Arm, target: THREE.Vector3, blend: number) {
    const upper = UPPER * shoulder.scale.x, lower = LOWER * shoulder.scale.x;
    const to = this.torso.worldToLocal(target).sub(shoulder.position), d = clamp(to.length(), 0.1, upper + lower - 0.01);
    const fold = Math.PI - Math.acos(clamp((upper * upper + lower * lower - d * d) / (2 * upper * lower), -1, 1));
    const hand = new THREE.Vector3(0, -upper - lower * Math.cos(fold), lower * Math.sin(fold)).normalize();
    shoulder.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(hand, to.normalize()), blend);
    elbow.rotation.x = lerp(elbow.rotation.x, -fold, blend);
  }
}

const HEAD = new THREE.Matrix4();
const NEXT: Hands = { work: new THREE.Vector3(), hold: new THREE.Vector3(), aim: new THREE.Vector3() };
