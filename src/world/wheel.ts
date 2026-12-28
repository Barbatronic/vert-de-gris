import * as THREE from 'three';
import { damp } from '@shared/math';
import { MeshBuilder } from '@shared/mesh-builder';
import { ATMOSPHERE_GLSL, atmosphere, styledMaterial } from '../render/atmosphere';
import { CLEARING, RILL, TROUGH, WHEEL, byWheel } from './clearing';
import type { Terrain } from './terrain';

const IRON = '#4b4a48', RUST = '#74503a', COPPER = '#8a5a3a', WOOD = '#6b5232', STONE = '#7d776a', PAINT = '#7d8a5c', CREAM = '#cdbf98';
/** Godets, rayon jusqu'à leur milieu, hauteur de l'axe au-dessus de l'eau. */
const BUCKETS = 10, RADIUS = 1.3, AXLE = 1.15;
/** Manivelle : sa longueur, et où se tient la poignée devant la roue. */
const CRANK = 0.27, GRIP = -0.74;
/** L'épaule de son bras perdu, puis les deux moitiés de ce bras. */
const SHOULDER = new THREE.Vector3(-0.27, 0.98, -1.2), UPPER = 0.36, LOWER = 0.38;

/** Ruban d'eau ou de pierres le long de points donnés ; `aRun` : le côté, puis la distance parcourue. */
export function ribbon(points: THREE.Vector3[], width: number, from = 0) {
  const position: number[] = [], run: number[] = [], far = [from];
  points.forEach((p, i) => i && far.push(far[i - 1] + p.distanceTo(points[i - 1])));
  const at = (i: number) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, p = points[i];
    return [-1, 1].map((s) => ({ x: p.x - ((b.z - a.z) / l) * s * width, y: p.y, z: p.z + ((b.x - a.x) / l) * s * width, s, d: far[i] }));
  };
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = at(i), [c, d] = at(i + 1);
    for (const v of [a, b, d, a, d, c]) {
      position.push(v.x, v.y, v.z);
      run.push(v.s, v.d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 2));
  return { geometry: g, end: far[far.length - 1] };
}

/** Eau qui avance le long de `aRun` jusqu'à `uReach` ; plus loin, un lit vide, ou rien. */
const streamMaterial = (uReach: { value: number }, bed: boolean) => new THREE.ShaderMaterial({
    uniforms: { ...atmosphere, uReach },
    vertexShader: 'attribute vec2 aRun; varying vec2 vRun; varying vec3 vW; void main() { vRun = aRun; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      ${ATMOSPHERE_GLSL}
      uniform float uReach; varying vec2 vRun; varying vec3 vW;
      void main() {
        float wet = smoothstep(uReach, uReach - 0.7, vRun.y);
        vec2 p = floor(vec2(vRun.x * 3.0, vRun.y * 9.0)) / vec2(3.0, 9.0);
        float flow = texture2D(uNoise, vec2(p.x * 0.09, p.y * 0.12 - uTime * 0.11)).r;
        vec3 mud = vec3(0.085, 0.062, 0.04) * (0.6 + dot(uSunColor, vec3(0.35)));
        vec3 stream = mix(vec3(0.05, 0.12, 0.13), uFogColor, 0.35 + 0.3 * flow) + uSunColor * smoothstep(0.62, 0.8, flow) * 0.28 * (1.0 - uCover);
        ${bed ? '' : 'if (wet < 0.5) discard;'}
        gl_FragColor = vec4(applyAir(mix(mud, stream, wet), vW), 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });

/**
 * La noria : ses godets puisent dans la mare, montent, et versent dans une gouttière qui mène aux buttes.
 * Rien ne la pousse : un petit robot tourne la manivelle. Sans son bras, tout est arrêté.
 */
export class WaterWheel {
  readonly group = new THREE.Group();
  /** Où les godets versent, et où la gouttière tombe dans la rigole : gouttes et bruit partent de là. */
  readonly spout: THREE.Vector3;
  readonly fall: THREE.Vector3;
  private wheel = new THREE.Group();
  private robot = new THREE.Group();
  private head = new THREE.Group();
  private eye = new THREE.MeshBasicMaterial({ fog: false });
  private arm: THREE.Mesh[] = [];
  private crank = new THREE.Group();
  private stump: THREE.Mesh;
  private loads: THREE.InstancedMesh;
  private speed = 0;
  private awake = 0;
  /** Jusqu'où l'eau a coulé, en mètres. */
  private reach = { value: 0 };
  private long: number;

  constructor(terrain: Terrain) {
    const { x, z, turn } = WHEEL, metal = styledMaterial({ moss: 0.4, grain: 0.22 });
    const solid = (b: MeshBuilder, parent: THREE.Object3D) => {
      const mesh = new THREE.Mesh(b.build(), metal);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    // Tout se mesure depuis la surface de l'eau ; +x va vers le potager.
    const base = new THREE.Group();
    base.position.set(x, CLEARING.waterY, z);
    base.rotation.y = turn;
    this.group.add(base);
    const ground = (along: number, aside = 0) => {
      const p = byWheel(along, aside);
      return terrain.heightAt(p.x, p.z) - CLEARING.waterY;
    };

    // Deux montants plantés dans la vase, et l'axe entre eux.
    const frame = new MeshBuilder();
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) frame.tube([[k * 0.85, ground(k * 0.85, s * 0.5) - 0.2, s * 0.5], [k * 0.36, 0.5, s * 0.47], [0, AXLE + 0.06, s * 0.44]], 0.075, WOOD, 6, 5);
      frame.box(1, 0.09, 0.1, WOOD, { at: [0, 0.32, s * 0.48] }).cylinder(0.15, 0.15, 0.12, 8, IRON, { at: [0, AXLE, s * 0.45], rot: [Math.PI / 2, 0, 0] });
    }
    frame.cylinder(0.055, 0.055, 1.1, 7, IRON, { at: [0, AXLE, 0], rot: [Math.PI / 2, 0, 0] });

    // Gouttière : un bec qui reçoit les godets, un canal en pente douce, trois tréteaux.
    const lip = [1.3, AXLE + 0.86], top = [1.68, AXLE + 0.44], low = [TROUGH, ground(TROUGH) + 0.34];
    const plank = (a: number[], b: number[], y: number, side: number, h: number, w: number) => {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      frame.box(Math.hypot(dx, dy) + 0.05, h, w, WOOD, { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + y, side], rot: [0, 0, Math.atan2(dy, dx)] });
    };
    for (const [a, b] of [[lip, top], [top, low]]) {
      plank(a, b, -0.05, 0, 0.05, 0.42);
      for (const s of [-1, 1]) plank(a, b, 0.05, s * 0.21, 0.2, 0.045);
    }
    for (const t of [2, 3.2, 4.35]) {
      const y = top[1] + ((low[1] - top[1]) * (t - top[0])) / (low[0] - top[0]) - 0.1;
      for (const s of [-1, 1]) frame.tube([[t, ground(t, s * 0.34) - 0.15, s * 0.36], [t, y, s * 0.2]], 0.05, WOOD, 3, 5);
      frame.box(0.08, 0.07, 0.56, WOOD, { at: [t, y, 0] });
    }

    // Le ponton du robot.
    for (let i = 0; i < 5; i++) frame.box(0.24, 0.05, 0.95 + Math.sin(i * 5) * 0.06, i % 2 ? WOOD : '#75593a', { at: [-0.52 + i * 0.26, 0.24, -1.28], rot: [0, Math.sin(i * 3) * 0.03, 0] });
    for (const k of [-0.5, 0.5]) for (const q of [-0.92, -1.62]) frame.cylinder(0.05, 0.06, 0.4 - ground(k, q), 6, WOOD, { at: [k, 0.12 + ground(k, q) / 2, q] });
    solid(frame, base);

    // Un godet s'ouvre vers l'avant : il se remplit en bas, garde son eau en montant, et la verse passé le sommet.
    const w = new MeshBuilder();
    for (const s of [-1, 1]) w.add(new THREE.TorusGeometry(RADIUS - 0.2, 0.05, 5, 24), RUST, { at: [0, 0, s * 0.24] });
    w.cylinder(0.17, 0.17, 0.62, 9, IRON, { rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < BUCKETS; i++) {
      const a = (i / BUCKETS) * Math.PI * 2;
      w.group({ rot: [0, 0, a] }, () => {
        w.box(0.38, 0.045, 0.5, COPPER, { at: [RADIUS, 0.14, 0] });
        for (const s of [-1, 1]) {
          w.box(0.045, 0.32, 0.5, s > 0 ? COPPER : RUST, { at: [RADIUS + s * 0.18, 0, 0] });
          w.box(0.36, 0.32, 0.04, COPPER, { at: [RADIUS, 0, s * 0.24] });
        }
      });
      if (i % 2 === 0) for (const s of [-1, 1]) w.box(RADIUS - 0.26, 0.075, 0.055, WOOD, { at: [Math.cos(a) * 0.6, Math.sin(a) * 0.6, s * 0.24], rot: [0, 0, a] });
    }
    solid(w, this.wheel);
    this.wheel.position.set(0, AXLE, 0);
    base.add(this.wheel);
    this.loads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 1, 0.42), new THREE.MeshBasicMaterial({ color: '#27474d' }), BUCKETS);
    this.loads.frustumCulled = false;
    this.wheel.add(this.loads);

    this.build(solid, base);
    this.stump = solid(new MeshBuilder().ball(0.07, IRON, { at: [0, 0, 0] }).cylinder(0.02, 0.02, 0.16, 4, COPPER, { at: [-0.06, -0.05, 0.03], rot: [0.5, 0, -0.9] }), base);
    this.stump.position.copy(SHOULDER);

    // L'eau : du bec à la rigole, puis entre les pierres jusqu'aux dernières buttes.
    const spot = ([along, y]: number[]) => {
      const p = byWheel(along);
      return new THREE.Vector3(p.x, y + CLEARING.waterY, p.z);
    };
    const curve = new THREE.CatmullRomCurve3(RILL.map(([px, pz]) => new THREE.Vector3(px, 0, pz))), length = curve.getLength();
    const bed = curve.getSpacedPoints(Math.ceil(length * 2.5)).map((p) => p.setY(terrain.heightAt(p.x, p.z) + 0.045));
    const down = ribbon([spot([lip[0], lip[1] + 0.01]), spot([top[0], top[1] + 0.03]), spot([low[0], low[1] + 0.03]), spot([low[0] + 0.14, low[1] - 0.04]), spot([low[0] + 0.24, ground(TROUGH + 0.24) + 0.06])], 0.17);
    const along = ribbon(bed, 0.2, down.end);
    this.long = along.end;
    const stones = new MeshBuilder();
    for (let d = 0; d < length; d += 0.34) {
      const p = curve.getPointAt(d / length), t = curve.getTangentAt(d / length);
      for (const s of [-1, 1]) {
        const wob = Math.sin(d * 13 + s * 4), px = p.x - t.z * s * (0.3 + wob * 0.03), pz = p.z + t.x * s * (0.3 + wob * 0.03);
        stones.box(0.3 + wob * 0.05, 0.13 + wob * 0.03, 0.15, wob > 0.2 ? STONE : '#6d675b', { at: [px, terrain.heightAt(px, pz) + 0.02, pz], rot: [wob * 0.15, -Math.atan2(t.z, t.x) + wob * 0.18, wob * 0.12] });
      }
    }
    solid(stones, this.group);
    const water = (g: THREE.BufferGeometry, bed: boolean) => this.group.add(new THREE.Mesh(g, streamMaterial(this.reach, bed)));
    water(down.geometry, false);
    water(along.geometry, true);
    this.spout = spot([lip[0] + 0.05, lip[1] + 0.12]);
    this.fall = spot([low[0] + 0.24, ground(TROUGH + 0.24) + 0.1]);
  }

  /** Le petit robot, face à l'axe. Son bras droit et la manivelle ne font qu'un : c'est ce qu'il a perdu. */
  private build(solid: (b: MeshBuilder, parent: THREE.Object3D) => THREE.Mesh, base: THREE.Object3D) {
    const { robot, head, crank } = this;
    robot.position.set(0, 0.27, -1.28);
    const body = new MeshBuilder();
    body.cylinder(0.24, 0.29, 0.48, 9, PAINT, { at: [0, 0.5, 0] }).cylinder(0.3, 0.3, 0.06, 9, CREAM, { at: [0, 0.32, 0] }).cylinder(0.12, 0.24, 0.08, 9, IRON, { at: [0, 0.77, 0] });
    for (const s of [-1, 1]) body.box(0.09, 0.24, 0.12, IRON, { at: [s * 0.13, 0.15, 0] }).box(0.13, 0.06, 0.22, RUST, { at: [s * 0.13, 0.03, 0.03] });
    // L'autre bras repose sur sa hanche.
    body.tube([[0.25, 0.68, 0], [0.42, 0.5, -0.05], [0.27, 0.38, 0.12]], 0.04, IRON, 8, 5).ball(0.06, COPPER, { at: [0.27, 0.38, 0.13] });
    solid(body, robot);
    head.position.y = 0.86;
    const skull = new MeshBuilder();
    skull.cylinder(0.17, 0.21, 0.24, 8, CREAM, { at: [0, 0.08, 0] }).cylinder(0.05, 0.17, 0.07, 8, PAINT, { at: [0, 0.235, 0] }).cylinder(0.115, 0.115, 0.06, 9, IRON, { at: [0, 0.09, 0.18], rot: [Math.PI / 2, 0, 0] });
    skull.cylinder(0.012, 0.012, 0.2, 4, IRON, { at: [0.09, 0.32, -0.03], rot: [0, 0, -0.25] }).ball(0.03, COPPER, { at: [0.115, 0.42, -0.03] });
    solid(skull, head);
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.08, 9), this.eye);
    eye.position.set(0, 0.09, 0.215);
    head.add(eye);
    robot.add(head);
    base.add(robot);

    solid(new MeshBuilder().box(CRANK + 0.08, 0.07, 0.05, IRON, { at: [CRANK / 2, 0, -0.6] }).cylinder(0.03, 0.03, 0.2, 6, WOOD, { at: [CRANK, 0, GRIP + 0.04], rot: [Math.PI / 2, 0, 0] }).ball(0.065, COPPER, { at: [CRANK, 0, GRIP] }), crank);
    crank.position.set(0, AXLE, 0);
    base.add(crank);
    this.arm = [UPPER, LOWER].map((l) => solid(new MeshBuilder().cylinder(0.042, 0.048, l, 6, COPPER, { at: [0, l / 2, 0] }).ball(0.06, IRON), base));
  }

  /** Le bras plié entre l'épaule et la poignée. */
  private bend() {
    const a = this.crank.rotation.z, hand = new THREE.Vector3(Math.cos(a) * CRANK, AXLE + Math.sin(a) * CRANK, GRIP);
    const from = SHOULDER.clone().add(this.robot.position).sub(new THREE.Vector3(0, 0.27, -1.28)), line = hand.clone().sub(from), d = Math.min(UPPER + LOWER - 0.005, line.length());
    const run = (UPPER * UPPER - LOWER * LOWER + d * d) / (2 * d), out = Math.sqrt(Math.max(0, UPPER * UPPER - run * run));
    line.normalize();
    // Le coude tombe vers le bas et l'extérieur.
    const side = new THREE.Vector3(-0.7, -1, 0).addScaledVector(line, line.x * 0.7 + line.y).normalize();
    const elbow = from.clone().addScaledVector(line, run).addScaledVector(side, out);
    [[from, elbow], [elbow, hand]].forEach(([p, q], i) => {
      this.arm[i].position.copy(p);
      this.arm[i].quaternion.setFromUnitVectors(UP, q.clone().sub(p).normalize());
    });
  }

  /** `fixed` : il a retrouvé son bras. `now` : l'eau est déjà arrivée partout, au chargement d'une partie. `near` : qui le regarde. */
  update(dt: number, fixed: boolean, now = false, near?: THREE.Vector3) {
    this.awake = now && fixed ? 1 : damp(this.awake, fixed ? 1 : 0, 1.4, dt);
    this.speed = now && fixed ? 0.85 : damp(this.speed, fixed && this.awake > 0.6 ? 0.85 : 0, 0.5, dt);
    this.wheel.rotation.z -= dt * this.speed;
    this.crank.rotation.z = this.wheel.rotation.z;
    const { value: time } = atmosphere.uTime, { awake, robot, head } = this, push = Math.sin(this.crank.rotation.z);
    this.crank.visible = this.arm[0].visible = this.arm[1].visible = fixed;
    this.stump.visible = !fixed;
    // Endormi, il pique du nez. Au travail, tout son petit corps suit la manivelle.
    robot.rotation.set(0.16 * (1 - awake) + push * 0.05 * awake, 0, Math.cos(this.crank.rotation.z) * 0.04 * awake);
    robot.position.y = 0.27 + push * 0.018 * awake;
    // Sa tête tourne loin : vers la berge s'il attend, vers toi quand tu passes.
    let look = fixed ? 0 : 1.9;
    if (near && awake > 0.9) {
      const p = robot.worldToLocal(near.clone());
      if (Math.hypot(p.x, p.z) < 5.5) look = Math.max(-2.7, Math.min(2.7, Math.atan2(p.x, p.z)));
    }
    head.rotation.y = damp(head.rotation.y, look, 3, dt);
    head.rotation.x = 0.42 * (1 - awake) + Math.sin(time * 0.9) * 0.03 * awake;
    this.eye.color.setStyle('#ffce6e').multiplyScalar(0.06 + awake * (Math.sin(time * 0.37) > 0.995 ? 0.2 : 1));
    if (fixed) this.bend();
    this.reach.value = now && fixed ? this.long + 1 : fixed ? Math.min(this.long + 1, this.reach.value + dt * Math.max(0, this.speed - 0.3) * 2.6) : 0;

    // Chaque godet garde son eau du creux de la mare jusqu'au sommet.
    for (let i = 0; i < BUCKETS; i++) {
      const own = (i / BUCKETS) * Math.PI * 2, a = own + this.wheel.rotation.z, past = Math.atan2(Math.cos(a), Math.sin(a));
      // `past` : angle depuis le sommet, positif du côté où l'on verse.
      const full = !fixed || this.speed < 0.05 ? 0 : past < -2.7 || past > 2.9 ? 0.6 : past < 0.25 ? 1 : Math.max(0, 1 - (past - 0.25) / 0.6), h = Math.max(0.001, full * 0.2);
      SLOT.makeRotationZ(own).multiply(FILL.makeTranslation(RADIUS, 0.115 - h / 2, 0)).multiply(FILL.makeScale(full ? 1 : 0.001, h, full ? 1 : 0.001));
      this.loads.setMatrixAt(i, SLOT);
    }
    this.loads.instanceMatrix.needsUpdate = true;
  }

  get turning() {
    return this.speed > 0.1;
  }

  /** L'eau a-t-elle déjà traversé la gouttière ? */
  get flowing() {
    return this.reach.value > TROUGH;
  }
}
const UP = new THREE.Vector3(0, 1, 0), SLOT = new THREE.Matrix4(), FILL = new THREE.Matrix4();
