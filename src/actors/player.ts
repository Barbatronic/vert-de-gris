import type { Item } from '../gameplay/inventory';
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, smoothstep } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { atmosphere, styledMaterial } from '../render/atmosphere';
import { World } from '../world/world';

const CLOTH = '#4a6076', CLOTH_DARK = '#34475c', SCARF = '#d2762f', LEATHER = '#5a4029', TROUSERS = '#3f372e', SKIN = '#17161a';

const WALK = 3.0, RUN = 5.9;
const THIGH = 0.27, SHIN = 0.27, ANKLE = 0.09, HIP = 0.585;
const JUMP_SPEED = 7.1, GRAVITY_UP = 19, GRAVITY_DOWN = 31;
const ACT_TIME = 0.62, ACT_CONTACT = 0.3;

export interface Intent { x: number; z: number; run: boolean; jump: boolean; jumpHeld: boolean }

interface Leg { hip: THREE.Group; knee: THREE.Group; foot: THREE.Group; side: number; down: boolean }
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

interface Arm { shoulder: THREE.Group; elbow: THREE.Group; side: number }

/**
 * Le personnage : capuche rabattue, visage dans l'ombre. Humain ? On ne sait pas.
 * L'animation est calculée : les pieds restent posés là où ils touchent le sol,
 * et le bassin, le buste et la cape suivent avec leur propre inertie.
 */
export class Player {
  readonly group = new THREE.Group();
  readonly velocity = new THREE.Vector3();
  grounded = true;
  /** `weight` : 0 à 1, force de l'appui. */
  onStep: (at: THREE.Vector3, weight: number) => void = () => {};
  onJump: () => void = () => {};
  onLand: (impact: number) => void = () => {};

  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private cape: THREE.Group[] = [];
  private capeAngle = [0.1, 0.05, 0.05];
  private capeSpeed = [0, 0, 0];
  private legs: Leg[] = [];
  private arms: Arm[] = [];

  private facing = Math.PI;
  private phase = 0;
  private gait = 0;
  private lean = 0;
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
  /** Où la tête regarde, par rapport au corps. */
  private glance = 0;
  private nod = 0;
  /** Assis, carnet sorti. */
  painting = false;
  private easel = 0;
  /** Objet en cours de fabrication, posé sur ses genoux. */
  private piece: THREE.Mesh | null = null;
  private busyHands = 0;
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

  constructor(private world: World) {
    const cloth = styledMaterial({ grain: 0.12 });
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

    // Jambes : hanche, genou, cheville.
    for (const side of [-1, 1]) {
      const hip = joint(this.group, side * 0.115, HIP, 0);
      mesh(new MeshBuilder().cylinder(0.105, 0.085, THIGH + 0.05, 6, TROUSERS, { at: [0, -THIGH / 2, 0] }), hip);
      const knee = joint(hip, 0, -THIGH, 0);
      mesh(new MeshBuilder()
        .cylinder(0.085, 0.075, SHIN, 6, TROUSERS, { at: [0, -SHIN / 2, 0] })
        .cylinder(0.1, 0.09, 0.15, 6, LEATHER, { at: [0, -SHIN + 0.05, 0] }), knee);
      const foot = joint(knee, 0, -SHIN, 0);
      mesh(new MeshBuilder()
        .box(0.17, 0.11, 0.2, LEATHER, { at: [0, -0.035, 0.01] })
        .box(0.16, 0.08, 0.13, LEATHER, { at: [0, -0.05, 0.15] }), foot);
      this.legs.push({ hip, knee, foot, side, down: true });
    }

    // Bassin et jupe de la tunique.
    this.group.add(this.hips);
    mesh(new MeshBuilder()
      .lathe([[0.3, -0.13], [0.275, 0.0], [0.23, 0.12]], 9, CLOTH, { scale: [1, 1, 0.86] })
      .lathe([[0.315, -0.17], [0.302, -0.1]], 9, CLOTH_DARK, { scale: [1, 1, 0.86] })
      .cylinder(0.235, 0.245, 0.075, 9, LEATHER, { at: [0, 0.1, 0], scale: [1.04, 1, 0.92] })
      .box(0.1, 0.12, 0.07, LEATHER, { at: [0.2, 0.05, 0.13], rot: [0, 0.8, 0] }), this.hips);

    // Buste, écharpe, tête.
    this.torso.position.y = 0.1;
    this.hips.add(this.torso);
    mesh(new MeshBuilder()
      .lathe([[0.225, 0], [0.25, 0.2], [0.235, 0.34], [0.12, 0.45]], 9, CLOTH, { scale: [1, 1, 0.82] })
      .add(new THREE.TorusGeometry(0.175, 0.085, 5, 10), SCARF, { at: [0, 0.43, 0.02], rot: [Math.PI / 2 - 0.12, 0, 0] })
      .box(0.12, 0.26, 0.05, SCARF, { at: [0.09, 0.27, 0.215], rot: [-0.1, 0, 0.1] }), this.torso);
    this.head.position.set(0, 0.45, 0);
    this.torso.add(this.head);
    mesh(new MeshBuilder()
      .lathe([[0.2, 0], [0.275, 0.15], [0.25, 0.36], [0.13, 0.5], [0, 0.55]], 9, CLOTH, { at: [0, 0, -0.02] })
      .box(0.13, 0.13, 0.2, CLOTH_DARK, { at: [0, 0.42, -0.2], rot: [0.6, 0, 0] })
      .ball(0.2, SKIN, { at: [0, 0.18, 0.105], scale: [0.95, 1, 0.8] }), this.head);

    // Bras : épaule, coude.
    for (const side of [-1, 1]) {
      const shoulder = joint(this.torso, side * 0.245, 0.33, 0);
      mesh(new MeshBuilder()
        .ball(0.1, CLOTH, { at: [0, 0, 0] })
        .cylinder(0.082, 0.07, 0.24, 6, CLOTH, { at: [0, -0.12, 0] }), shoulder);
      const elbow = joint(shoulder, 0, -0.23, 0);
      mesh(new MeshBuilder()
        .cylinder(0.068, 0.085, 0.2, 6, CLOTH_DARK, { at: [0, -0.1, 0] })
        .box(0.1, 0.11, 0.11, LEATHER, { at: [0, -0.25, 0] }), elbow);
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

    // Cape en trois pans qui traînent derrière le mouvement.
    let parent = joint(this.torso, 0, 0.4, -0.18);
    [[0.4, 0.26], [0.47, 0.25], [0.52, 0.22]].forEach(([width, length], i) => {
      const pan = i === 0 ? parent : joint(parent, 0, -[0.26, 0.25][i - 1], 0);
      mesh(new MeshBuilder().box(width, length + 0.03, 0.035, i === 2 ? '#2c3d50' : CLOTH_DARK, { at: [0, -length / 2, 0] }), pan);
      this.cape.push(pan);
      parent = pan;
    });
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

  startWork(piece: THREE.Mesh | null) {
    this.piece?.removeFromParent();
    this.piece = piece;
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
    return this.group.localToWorld(new THREE.Vector3(0, 0.55, 0.42));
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
    const eye = this.group.worldToLocal(this.head.localToWorld(new THREE.Vector3(0, 0.2, 0.3)));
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
  sit(direction: number) {
    this.sitting = true;
    this.perch = null;
    this.gaze = direction;
  }

  /** Assis, il se tourne doucement vers ce que tu regardes. */
  lookTo(direction: number) {
    // Sur un siège, le corps ne bouge pas : seule la tête suit, autant qu'un cou le permet.
    if (!this.perch) this.gaze = direction;
    else {
      const gap = direction - this.facing;
      this.glance = clamp(Math.atan2(Math.sin(gap), Math.cos(gap)), -1.05, 1.05);
    }
  }

  /** Lève la longue-vue vers un point. */
  spy(at: THREE.Vector3, seconds: number, done: () => void) {
    this.sketch(at, seconds, done);
    this.drawing = false;
    this.aiming = seconds;
  }

  /** Piqué : repoussé en arrière. */
  recoil(from: THREE.Vector3) {
    const away = this.position.clone().sub(from).setY(0).normalize();
    this.velocity.set(away.x * 6.5, 0, away.z * 6.5);
    this.squashSpeed -= 2;
    this.stagger = 0.45;
    this.acting = 0;
    this.actDone = null;
  }

  update(dt: number, time: number, intent: Intent) {
    const speedBefore = Math.hypot(this.velocity.x, this.velocity.z);
    this.move(dt, intent);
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
        this.phase = 0.05;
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

    // Longueur de foulée liée à la vitesse : c'est ce qui empêche les pieds de glisser.
    const stride = lerp(lerp(0.75, 1.42, clamp(speed / WALK)), 2.35, run);
    const contact = lerp(0.6, 0.36, run);
    if (this.grounded) this.phase = (this.phase + (speed * dt) / stride) % 1;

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

    const cycle = this.phase * Math.PI * 2;
    const bob = -Math.cos(2 * (cycle - lerp(0.25, 1.15, run))) * lerp(0.03, 0.062, run) * this.gait * (1 - air);
    const breath = Math.sin(time * 1.7) * 0.007 * (1 - this.gait);
    const shift = Math.sin(time * 0.55) * 0.028 * (1 - this.gait);
    const sway = -Math.cos(cycle - contact * Math.PI) * lerp(0.05, 0.03, run) * this.gait + shift;
    const hipY = HIP - 0.018 - run * 0.03 + bob + breath + this.squash - act * 0.2 - kneel * 0.27 - seat * 0.375;

    this.lean = damp(this.lean, clamp(acceleration * 0.011, -0.24, 0.2) + run * 0.27 + this.gait * 0.055, 8, dt);
    const swing = Math.cos(cycle);
    this.hips.position.set(sway, hipY, -act * 0.06);
    this.hips.rotation.set(this.lean * 0.45, -swing * 0.17 * this.gait, -this.bank + Math.cos(cycle - contact * Math.PI) * 0.055 * this.gait - shift * 0.8, 'YXZ');
    this.torso.rotation.set(
      this.lean * 0.65 + act * 0.72 + kneel * 0.3 + seat * 0.1 - this.squash * 1.3 + air * clamp(-this.velocity.y * 0.018, -0.1, 0.16) + breath * 2,
      swing * 0.32 * this.gait, -shift * 1.4 - sway * 0.5, 'YXZ');
    // La tête reste stable, avec un léger retard ; au repos elle observe les alentours.
    const gaze = (Math.sin(time * 0.37) * 0.35 + Math.sin(time * 0.83) * 0.16) * (1 - this.gait) * (1 - act) * (1 - kneel);
    this.head.rotation.set(-this.lean * 0.8 - act * 0.2 + kneel * (0.12 + Math.sin(time * 0.9) * 0.16) + seat * Math.max(-0.35, Math.sin(time * 0.5) * 0.45 - 0.1) - bob * 1.4 + this.squash * 0.8, -swing * 0.14 * this.gait + gaze, sway * 0.35 + this.bank * 0.5, 'YXZ');

    this.nod = damp(this.nod, this.sitting && this.perch ? this.glance : 0, 3.2, dt);
    this.head.rotation.y += this.nod;
    this.legs.forEach((leg, i) => this.poseLeg(leg, (this.phase + i * 0.5) % 1, stride * contact, contact, run, air, sway, hipY, Math.max(act, kneel * 1.5), seat));

    this.arms.forEach(({ shoulder, elbow, side }, i) => {
      const beat = i === 0 ? swing : -swing;
      const reach = act * (side === 1 ? 1 : 0.35);
      const lift = air * (0.5 + clamp(-this.velocity.y * 0.05, -0.2, 0.6));
      const back = beat * lerp(0.48, 0.85, run) * this.gait * (1 - air) + 0.05 - run * 0.1;
      shoulder.rotation.set(lerp(back - lift * 0.35, -1.05, reach), 0, side * (0.13 + lift * 0.95 + this.squash * -0.9), 'YXZ');
      if (this.aim > 0.02) {
        // Longue-vue à l'œil, tenue des deux mains.
        shoulder.rotation.set(lerp(0, -1.75, this.aim), side * -0.35 * this.aim, side * 0.1, 'YXZ');
        elbow.rotation.x = lerp(-0.2, side === 1 ? -1.1 : -0.55, this.aim);
        return;
      }
      // La loupe se porte plus haut que le reste, presque devant le visage.
      const lens = side === 1 && this.heldItem === 'loupe', carry = side === 1 && this.held ? (lens ? 1.25 : 0.85) : 0;
      if (lens && draws > 0.02) {
        // Penché sur un insecte : la loupe entre l'œil et lui.
        shoulder.rotation.set(lerp(shoulder.rotation.x, -1.0 + Math.sin(time * 0.9) * 0.05, draws), -0.45 * draws, shoulder.rotation.z, 'YXZ');
        elbow.rotation.x = lerp(-0.2 - carry, -1.0, draws);
        return;
      }
      if (draws > 0.02) {
        // Carnet tenu à gauche, crayon qui court à droite.
        const scribble = side === 1 ? Math.sin(time * 17) * 0.09 + Math.sin(time * 5.3) * 0.13 : 0, kneel = draws;
        shoulder.rotation.set(lerp(shoulder.rotation.x, side === 1 ? -0.72 : -0.6, kneel), lerp(0, side * -0.5 + scribble, kneel), lerp(shoulder.rotation.z, side * 0.12, kneel), 'YXZ');
        elbow.rotation.x = lerp(-0.2, (side === 1 ? -1.15 : -1.3) + scribble * 0.6, kneel);
        return;
      }
      elbow.rotation.x = -(0.2 + carry + run * 1.15 * this.gait + Math.max(0, -beat) * 0.4 * this.gait + lift * 0.4) * (1 - reach) - reach * 0.15;
    });

    this.notebook.scale.setScalar(Math.max(0.001, draws));
    this.poseSeated(time, seat);
    this.poseSpyglass();
    this.notebook.visible = draws > 0.05 || this.easel > 0.05;
    if (this.held) this.held.visible = (draws < 0.05 || this.heldItem === 'loupe') && seat < 0.05;
    this.poseCape(dt, time, speed);
  }

  /** Assis : mains sur les genoux ; quand il peint, carnet dressé devant lui, une main le tient, l'autre court. */
  private poseSeated(time: number, seat: number) {
    const out = this.easel, resting = seat > 0.05 && !this.drawing;
    const parent = resting ? this.group : this.arms[0].elbow;
    if (this.notebook.parent !== parent) {
      parent.add(this.notebook);
      this.notebook.position.set(0.12, -0.3, 0.02);
      this.notebook.rotation.set(1.25, 0, 0);
    }
    this.brush.visible = resting && out > 0.6 && this.page.visible && this.painted < 1 && !this.idleBrush;
    if (!resting) return;
    this.notebook.position.set(-0.04, lerp(0.3, 0.6, out), 0.46);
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
    // Main au repos sur le genou, ou au travail.
    const knee = (side: number) => this.group.localToWorld(new THREE.Vector3(side * 0.17, 0.37 + Math.sin(time * 1.7) * 0.004, 0.27));
    // Bricolage : une main tient l'ouvrage et le tourne, l'autre tape dessus par petites séries.
    const { busyHands } = this, knock = Math.max(0, Math.sin(time * 1.1)) * Math.abs(Math.sin(time * 7));
    if (this.piece) {
      this.piece.position.set(0, 0.52 + Math.sin(time * 0.8) * 0.012, 0.42);
      this.piece.rotation.set(0.25, 0.5 + Math.sin(time * 0.55) * 0.6, 0.1);
    }
    const strike = this.group.localToWorld(new THREE.Vector3(-0.12, 0.6 + knock * 0.12, 0.38));
    const grasp = this.group.localToWorld(new THREE.Vector3(0.13, 0.47, 0.4));
    this.reach(this.arms[0], knee(-1).lerp(this.notebook.localToWorld(hand), out).lerp(strike, busyHands), seat);
    this.reach(this.arms[1], knee(1).lerp(this.notebook.localToWorld(new THREE.Vector3(0.18, -0.02, -0.1)), out).lerp(grasp, busyHands), seat);
    if (!working) return;
    this.arms[0].elbow.updateWorldMatrix(true, false);
    const grip = this.arms[0].elbow.localToWorld(new THREE.Vector3(0, -0.27, 0.03));
    this.brush.position.copy(this.group.worldToLocal(tip.clone()));
    this.brush.lookAt(grip);
  }

  /** Amène une main vers un point du monde, coude vers le bas. */
  private reach({ shoulder, elbow }: Arm, target: THREE.Vector3, blend: number) {
    const upper = 0.23, lower = 0.25;
    const to = this.torso.worldToLocal(target).sub(shoulder.position), d = clamp(to.length(), 0.1, upper + lower - 0.01);
    const fold = Math.PI - Math.acos(clamp((upper * upper + lower * lower - d * d) / (2 * upper * lower), -1, 1));
    const hand = new THREE.Vector3(0, -upper - lower * Math.cos(fold), lower * Math.sin(fold)).normalize();
    shoulder.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(hand, to.normalize()), blend);
    elbow.rotation.x = lerp(elbow.rotation.x, -fold, blend);
  }

  /** Pied posé au sol pendant l'appui, puis ramené en arc : la jambe se plie en conséquence. */
  private poseLeg(leg: Leg, p: number, travel: number, contact: number, run: number, air: number, sway: number, hipY: number, act: number, seat: number) {
    let z: number, y: number, pitch: number;
    const planted = p < contact;
    if (planted) {
      const t = p / contact;
      z = lerp(0.5, -0.5, t) * travel + 0.02;
      const heel = smoothstep(0.62, 1, t);
      y = heel * lerp(0.05, 0.09, run);
      pitch = heel * lerp(0.55, 0.85, run) - (1 - smoothstep(0, 0.16, t)) * 0.28;
    } else {
      const t = (p - contact) / (1 - contact), ease = t * t * (3 - 2 * t);
      z = lerp(-0.5, 0.5, ease) * travel + 0.02;
      y = Math.sin(Math.PI * Math.pow(t, 0.8)) * lerp(0.13, 0.3, run) + (1 - t) * lerp(0.05, 0.09, run);
      pitch = lerp(0.75, -0.3, smoothstep(0, 0.75, t));
    }
    z = lerp(leg.side * 0.035, z, this.gait);
    y *= this.gait;
    pitch *= this.gait;

    if (air) {
      // En l'air : une jambe remonte, l'autre traîne, puis les deux cherchent le sol.
      const rise = clamp(this.velocity.y / JUMP_SPEED, -1, 1);
      const tuck = smoothstep(-0.8, 0.5, rise);
      z = leg.side > 0 ? 0.13 + tuck * 0.12 : -0.05 - tuck * 0.2;
      y = leg.side > 0 ? 0.06 + tuck * 0.2 : 0.03 + tuck * 0.12;
      pitch = leg.side > 0 ? 0.15 : 0.55 * tuck + 0.15;
    } else {
      // Le pied épouse la pente.
      const s = Math.sin(this.facing), c = Math.cos(this.facing), x = leg.side * 0.115;
      const ground = this.world.floorAt(this.position.x + x * c + z * s, this.position.z - x * s + z * c, this.position.y);
      y += clamp(ground - this.position.y, -0.16, 0.2);
    }
    if (act) z += leg.side * act * 0.12;
    // Jambes allongées devant lui, une plus repliée que l'autre.
    z = lerp(z, leg.side > 0 ? 0.36 : 0.45, seat);
    pitch = lerp(pitch, -0.45, seat);

    if (planted && !leg.down && this.gait > 0.4 && !air) {
      const s = Math.sin(this.facing), c = Math.cos(this.facing), x = leg.side * 0.115;
      this.onStep(new THREE.Vector3(this.position.x + x * c + z * s, this.position.y, this.position.z - x * s + z * c), 0.35 + run * 0.65);
    }
    leg.down = planted;

    leg.hip.position.set(leg.side * 0.115 + sway, hipY, 0);
    const dy = y + ANKLE - hipY, dz = z;
    const d = clamp(Math.hypot(dy, dz), 0.12, THIGH + SHIN - 0.004);
    const aim = Math.atan2(dz, -dy);
    const open = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
    const fold = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1));
    leg.hip.rotation.set(-(aim + open), 0, -Math.atan2(sway, hipY) * 0.9);
    leg.knee.rotation.x = fold;
    leg.foot.rotation.x = pitch - leg.hip.rotation.x - fold;
  }

  private poseCape(dt: number, time: number, speed: number) {
    const wind = 0.05 + Math.sin(time * 1.9) * 0.035 + Math.sin(time * 3.7) * 0.02;
    const drag = speed * 0.105 + (this.grounded ? 0 : clamp(-this.velocity.y * 0.13, -0.25, 1.1));
    const flutter = Math.sin(time * 13) * 0.05 * clamp(speed / RUN);
    const targets = [wind + drag, wind * 0.6 + drag * 0.22 + flutter, wind * 0.8 - drag * 0.12 - flutter * 1.6];
    this.cape.forEach((pan, i) => {
      const stiffness = [95, 70, 55][i];
      this.capeSpeed[i] += ((targets[i] - this.capeAngle[i]) * stiffness - this.capeSpeed[i] * [9, 7, 5.5][i]) * dt;
      this.capeAngle[i] = clamp(this.capeAngle[i] + this.capeSpeed[i] * dt, -0.15, 1.6);
      pan.rotation.x = this.capeAngle[i] + (i === 0 ? Math.max(0, -this.torso.rotation.x) * 0.5 : 0);
    });
  }
}
