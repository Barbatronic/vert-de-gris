import * as THREE from 'three';

/**
 * Rendu « rétro soigné » : la scène est calculée en basse résolution (léger pour
 * les PC modestes), puis agrandie avec halo lumineux, flou de maquette et étalonnage.
 */
const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const BRIGHT = /* glsl */ `
  uniform sampler2D tScene; uniform float uThreshold; varying vec2 vUv;
  void main() {
    vec3 c = min(texture2D(tScene, vUv).rgb, vec3(8.0));
    float l = max(c.r, max(c.g, c.b));
    gl_FragColor = vec4(c * smoothstep(uThreshold, uThreshold * 2.2, l), 1.0);
  }
`;

const BLUR = /* glsl */ `
  uniform sampler2D tScene; uniform vec2 uStep; varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb * 0.227;
    c += (texture2D(tScene, vUv + uStep * 1.385).rgb + texture2D(tScene, vUv - uStep * 1.385).rgb) * 0.316;
    c += (texture2D(tScene, vUv + uStep * 3.231).rgb + texture2D(tScene, vUv - uStep * 3.231).rgb) * 0.070;
    gl_FragColor = vec4(c, 1.0);
  }
`;

/** Reconstruit un point du monde vu à cet endroit de l'écran. */
const DEPTH = /* glsl */ `
  uniform highp sampler2D tDepth; uniform mat4 uUnproject; uniform vec3 uEye; varying vec2 vUv;
  vec3 worldAt(vec2 uv) { vec4 p = uUnproject * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
  float grainAt(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

/** Ombres douces dans les creux : sous les plantes, entre les tôles, au pied des troncs. */
const HOLLOWS = /* glsl */ `
  ${DEPTH}
  uniform mat4 uProject; uniform vec2 uTexel;
  void main() {
    vec3 p = worldAt(vUv);
    float far = distance(p, uEye);
    if (far > 60.0) { gl_FragColor = vec4(1.0); return; }
    vec3 dx = worldAt(vUv + vec2(uTexel.x, 0.0)) - p, dx2 = p - worldAt(vUv - vec2(uTexel.x, 0.0));
    vec3 dy = worldAt(vUv + vec2(0.0, uTexel.y)) - p, dy2 = p - worldAt(vUv - vec2(0.0, uTexel.y));
    vec3 n = normalize(cross(dot(dx, dx) < dot(dx2, dx2) ? dx : dx2, dot(dy, dy) < dot(dy2, dy2) ? dy : dy2));
    float turn = grainAt(gl_FragCoord.xy) * 6.2831, sum = 0.0, reach = 0.75;
    float radius = min(0.12, reach * uProject[1][1] * 0.5 / far);
    for (int i = 0; i < 8; i++) {
      float f = (float(i) + 0.5) / 8.0, a = turn + float(i) * 2.39996;
      vec3 v = worldAt(vUv + vec2(cos(a) * uTexel.x / uTexel.y, sin(a)) * radius * f) - p;
      float d = length(v);
      sum += max(0.0, dot(v, n) / max(d, 0.001) - 0.12) * smoothstep(reach * 1.6, reach * 0.3, d);
    }
    float ao = 1.0 - clamp(sum / 8.0 * 2.1, 0.0, 0.82);
    gl_FragColor = vec4(vec3(mix(ao, 1.0, smoothstep(22.0, 55.0, far))), 1.0);
  }
`;

/** Rayons du soleil dans l'air : on avance le long du regard, et on demande à l'ombre portée si chaque point est éclairé. */
const RAYS = /* glsl */ `
  ${DEPTH}
  uniform highp sampler2DShadow tShadow; uniform mat4 uShadow; uniform vec3 uSun, uSunTint; uniform float uTime;
  void main() {
    vec3 p = worldAt(vUv), ray = p - uEye;
    float far = min(length(ray), 46.0); ray = normalize(ray);
    float t0 = grainAt(gl_FragCoord.xy), sum = 0.0;
    for (int i = 0; i < 14; i++) {
      vec3 at = uEye + ray * far * (float(i) + t0) / 14.0;
      vec4 s = uShadow * vec4(at, 1.0); s.xyz /= s.w;
      float lit = all(greaterThan(s.xyz, vec3(0.0))) && all(lessThan(s.xyz, vec3(1.0))) ? texture(tShadow, vec3(s.xy, s.z - 0.002)) : 0.75;
      float haze = 0.35 + 0.65 * smoothstep(9.0, 0.0, at.y) + 0.22 * sin(at.x * 0.35 + uTime * 0.22) * sin(at.z * 0.3 - uTime * 0.16);
      sum += lit * haze;
    }
    float toward = max(dot(ray, uSun), 0.0), phase = 0.035 + 0.42 * pow(toward, 3.0) + 0.9 * pow(toward, 14.0);
    gl_FragColor = vec4(uSunTint * sum / 14.0 * phase * far / 46.0, 1.0);
  }
`;

const FINAL = /* glsl */ `
  uniform sampler2D tScene, tSoft, tGlow, tWide;
  uniform vec2 uInner, uOuter;
  uniform float uExposure, uTilt, uBloom;
  uniform vec3 uShadowTint, uLightTint, uVeil;
  uniform float uVeilPower, uTime, uModern;
  uniform sampler2D tHollow, tRays;
  uniform sampler2D tMask; uniform float uOutline;
  /** Verre devant l'œil : force, rayon (en part de la hauteur), bombé. */
  uniform vec3 uLens;
  varying vec2 vUv;

  vec3 filmic(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

  void main() {
    // Agrandissement net : chaque pixel d'origine garde un bord franc mais régulier.
    vec2 at = vUv, round = (vUv - 0.5) * vec2(uOuter.x / uOuter.y, 1.0) / max(uLens.y, 0.01);
    float rim = dot(round, round) * uLens.x;
    // Le verre bombe l'image, de plus en plus vers le bord.
    at = 0.5 + (vUv - 0.5) * (1.0 - uLens.z * uLens.x * (1.0 - rim) * 0.5);
    vec2 p = at * uInner;
    vec2 snapped = (floor(p) + 0.5 + clamp((fract(p) - 0.5) * uOuter / uInner, -0.5, 0.5)) / uInner;
    vec3 c = texture2D(tScene, snapped).rgb;
    if (uLens.x > 0.01) {
      // Vieux verre : les couleurs se séparent sur les bords, et la netteté s'y perd.
      vec2 split = (vUv - 0.5) * rim * 0.014;
      c.r = mix(c.r, texture2D(tScene, snapped + split).r, uLens.x);
      c.b = mix(c.b, texture2D(tScene, snapped - split).b, uLens.x);
      c = mix(c, texture2D(tSoft, at).rgb, smoothstep(0.3, 1.0, rim) * 0.85);
    }

    // Voile sur ce qu'on ne comprend pas encore : un halo flou qui ondule.
    if (uVeilPower > 0.004) {
      vec2 off = (vUv - uVeil.xy) * vec2(uOuter.x / uOuter.y, 1.0) / uVeil.z;
      float a = atan(off.y, off.x);
      float d = length(off) * (1.0 + 0.10 * sin(a * 3.0 + uTime * 1.3) + 0.07 * sin(a * 5.0 - uTime * 0.9));
      float veil = (1.0 - smoothstep(0.42, 1.0, d)) * uVeilPower;
      if (veil > 0.003) {
        vec3 haze = vec3(0.0);
        float spread = uVeil.z * 0.20;
        for (int i = 0; i < 14; i++) {
          float t = float(i) * 2.39996 + uTime * 0.35;
          vec2 o = vec2(cos(t), sin(t)) * sqrt((float(i) + 0.5) / 14.0) * spread;
          haze += texture2D(tSoft, vUv + o * vec2(uOuter.y / uOuter.x, 1.0)).rgb;
        }
        haze /= 14.0;
        float grey = dot(haze, vec3(0.3, 0.59, 0.11));
        haze = mix(haze, vec3(grey) * vec3(1.06, 1.02, 0.94), 0.35) * 1.12 + 0.03;
        c = mix(c, haze, min(1.0, veil * 1.15));
      }
    }

    if (uModern > 0.0) {
      c *= mix(vec3(0.22, 0.27, 0.4), vec3(1.0), texture2D(tHollow, snapped).r);
      c += texture2D(tRays, vUv).rgb;
    }
    float tilt = smoothstep(0.24, 0.62, abs(vUv.y - 0.46)) * uTilt;
    c = mix(c, texture2D(tSoft, vUv).rgb, tilt);
    c += (texture2D(tGlow, vUv).rgb * 0.55 + texture2D(tWide, vUv).rgb * 0.75) * uBloom;

    // Contour clair autour de l'objet désigné, d'un trait un peu irrégulier.
    float edge = 0.0;
    if (uOutline > 0.004) {
      float around = 0.0, inside = texture2D(tMask, vUv).r;
      float wide = 1.7 + 0.5 * sin(vUv.x * 210.0 + vUv.y * 170.0);
      for (int i = 0; i < 12; i++) {
        float t = float(i) * 0.5236;
        around = max(around, texture2D(tMask, vUv + vec2(cos(t), sin(t)) * wide / uInner).r);
      }
      edge = around * (1.0 - inside) * uOutline;
    }

    c = filmic(c * uExposure);
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c *= mix(uShadowTint, uLightTint, smoothstep(0.05, 0.75, l));
    c = mix(vec3(l), c, 1.08 - uModern * 0.02);
    if (uModern > 0.0) {
      // Un peu de contraste, puis des teintes comptées, tramées comme sur une vieille console.
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.34);
      vec2 q = floor(at * uInner);
      vec2 b1 = mod(q, 2.0), b2 = mod(floor(q / 2.0), 2.0);
      float bayer = (mod(b1.x * 2.0 + b1.y * 3.0 - b1.x * b1.y * 4.0, 4.0) * 4.0 + mod(b2.x * 2.0 + b2.y * 3.0 - b2.x * b2.y * 4.0, 4.0) + 0.5) / 16.0;
      vec3 g = pow(max(c, 0.0), vec3(0.4545));
      c = pow(floor(g * 60.0 + bayer) / 60.0, vec3(2.2));
    }
    vec2 v = (vUv - 0.5) * vec2(1.05, 1.2);
    c *= 1.0 - dot(v, v) * 0.62;
    c = mix(c, vec3(0.97, 0.94, 0.86), edge);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
    float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    gl_FragColor.rgb += (dither - 0.5) / 160.0;
  }
`;

export class RetroPipeline {
  exposure = 1;
  bloom = 1;
  tilt = 0.85;
  readonly shadowTint = new THREE.Color(0.93, 0.97, 1.08);
  readonly lightTint = new THREE.Color(1.04, 1.0, 0.93);
  /** Zone voilée : x, y et rayon en fraction de l'écran (y vers le haut), puis force de 0 à 1. */
  readonly veil = { x: 0.5, y: 0.5, radius: 0.1, power: 0 };
  time = 0;
  /** Longue-vue ou loupe devant l'œil : force, rayon, bombé. */
  readonly lens = new THREE.Vector3(0, 0.42, 0.1);
  /** Silhouettes à cerner, dessinées en blanc sur noir, et force du trait. */
  readonly outline: { scene: THREE.Scene | null; power: number } = { scene: null, power: 0 };
  /** Hauteur, en pixels, de l'image de base. */
  innerHeight = 540;
  samples = 4;

  /** Lumière moderne : ombres des creux et rayons du soleil. Nul, le rendu est celui du jeu. */
  modern: { light: THREE.DirectionalLight; sun: THREE.Vector3; tint: THREE.Color; shaft: number } | null = null;
  private hollow: THREE.WebGLRenderTarget[] = [];
  private rays: THREE.WebGLRenderTarget[] = [];
  private depthOnly = { tDepth: null, uUnproject: new THREE.Matrix4(), uEye: new THREE.Vector3() };
  private hollows = pass(HOLLOWS, { ...this.depthOnly, uProject: new THREE.Matrix4(), uTexel: new THREE.Vector2() });
  private raying = pass(RAYS, { ...this.depthOnly, uUnproject: new THREE.Matrix4(), uEye: new THREE.Vector3(), tShadow: null, uShadow: new THREE.Matrix4(), uSun: new THREE.Vector3(), uSunTint: new THREE.Color(), uTime: 0 });
  private scene!: THREE.WebGLRenderTarget;
  private mask!: THREE.WebGLRenderTarget;
  private soft: THREE.WebGLRenderTarget[] = [];
  private glow: THREE.WebGLRenderTarget[] = [];
  private wide: THREE.WebGLRenderTarget[] = [];
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private bright = pass(BRIGHT, { tScene: null, uThreshold: 1.15 });
  private blur = pass(BLUR, { tScene: null, uStep: new THREE.Vector2() });
  private final = pass(FINAL, {
    tScene: null, tSoft: null, tGlow: null, tWide: null, tMask: null, uOutline: 0,
    uInner: new THREE.Vector2(), uOuter: new THREE.Vector2(),
    uModern: 0, tHollow: null, tRays: null,
    uVeil: new THREE.Vector3(), uVeilPower: 0, uTime: 0, uLens: new THREE.Vector3(0, 0.42, 0.1),
    uExposure: 1, uTilt: 0, uBloom: 1, uShadowTint: this.shadowTint, uLightTint: this.lightTint,
  });

  constructor(private renderer: THREE.WebGLRenderer) {
    this.quad.frustumCulled = false;
  }

  get aspect() {
    return innerWidth / Math.max(1, innerHeight);
  }

  /** À rappeler quand la fenêtre ou la qualité change. */
  resize(width: number, height: number) {
    // L'image de base est petite : inutile de l'agrandir au-delà de ce que l'œil distingue.
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.max(1, this.modern ? 1920 / width : 2)));
    this.renderer.setSize(width, height, false);
    const outer = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const h = Math.max(1, Math.min(this.innerHeight, outer.y));
    const w = Math.max(1, Math.round((h * outer.x) / Math.max(1, outer.y)));
    this.dispose();
    this.scene = target(w, h, this.samples, true);
    if (this.modern) {
      this.scene.depthTexture = new THREE.DepthTexture(this.scene.width, this.scene.height, THREE.UnsignedIntType);
      this.hollow = pair(w / 3, h / 3);
      this.rays = pair(w / 5, h / 5);
    }
    this.mask = target(w, h, this.samples);
    this.soft = pair(w / 2, h / 2);
    this.glow = pair(w / 4, h / 4);
    this.wide = pair(w / 12, h / 12);
    this.final.uniforms.uInner.value.set(w, h);
    this.final.uniforms.uOuter.value.copy(outer);
  }

  /** Prépare d'avance les matières de tout ce qui existe, même invisible, sans bloquer l'image : sinon, chacune la fige à sa première apparition. */
  prepare(scene: THREE.Scene, camera: THREE.Camera) {
    const before = this.renderer.getRenderTarget();
    // Une matière est préparée pour l'image où elle sera dessinée.
    this.renderer.setRenderTarget(this.scene);
    const ready = this.renderer.compileAsync(scene, camera);
    this.renderer.setRenderTarget(before);
    return ready;
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer.setRenderTarget(this.scene);
    this.renderer.render(scene, camera);
    const { outline } = this, traced = !!outline.scene && outline.power > 0.004;
    if (traced) {
      this.renderer.setRenderTarget(this.mask);
      this.renderer.render(outline.scene!, camera);
    }

    this.blurInto(this.scene.texture, this.soft);
    this.bright.uniforms.tScene.value = this.scene.texture;
    this.draw(this.bright, this.glow[0]);
    this.blurInto(this.glow[0].texture, this.glow);
    this.blurInto(this.glow[0].texture, this.wide, 2);

    const u = this.final.uniforms;
    u.uModern.value = 0;
    if (this.modern && this.modern.light.shadow.map?.depthTexture) {
      const { light, sun, tint, shaft } = this.modern, back = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
      for (const m of [this.hollows, this.raying]) {
        m.uniforms.tDepth.value = this.scene.depthTexture;
        m.uniforms.uUnproject.value.copy(back);
        m.uniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld);
      }
      this.hollows.uniforms.uProject.value.copy(camera.projectionMatrix);
      this.hollows.uniforms.uTexel.value.set(1 / this.hollow[0].width, 1 / this.hollow[0].height);
      this.draw(this.hollows, this.hollow[0]);
      this.blurInto(this.hollow[0].texture, this.hollow);
      const r = this.raying.uniforms;
      r.tShadow.value = light.shadow.map!.depthTexture;
      r.uShadow.value.copy(light.shadow.matrix);
      r.uSun.value.copy(sun);
      r.uSunTint.value.copy(tint).multiplyScalar(shaft);
      r.uTime.value = this.time;
      this.draw(this.raying, this.rays[0]);
      this.blurInto(this.rays[0].texture, this.rays);
      u.tHollow.value = this.hollow[0].texture;
      u.tRays.value = this.rays[0].texture;
      u.uModern.value = 1;
    }
    u.tScene.value = this.scene.texture;
    u.tSoft.value = this.soft[0].texture;
    u.tGlow.value = this.glow[0].texture;
    u.tWide.value = this.wide[0].texture;
    u.uExposure.value = this.exposure;
    u.uVeil.value.set(this.veil.x, this.veil.y, this.veil.radius);
    u.uVeilPower.value = this.veil.power;
    u.uTime.value = this.time;
    u.uLens.value.copy(this.lens);
    u.tMask.value = this.mask.texture;
    u.uOutline.value = traced ? outline.power : 0;
    u.uTilt.value = this.tilt;
    u.uBloom.value = this.bloom;
    this.draw(this.final, null);
  }

  private blurInto(source: THREE.Texture, [a, b]: THREE.WebGLRenderTarget[], rounds = 1) {
    let from = source;
    for (let i = 0; i < rounds; i++) {
      this.blur.uniforms.tScene.value = from;
      this.blur.uniforms.uStep.value.set(1 / b.width, 0);
      this.draw(this.blur, b);
      this.blur.uniforms.tScene.value = b.texture;
      this.blur.uniforms.uStep.value.set(0, 1 / a.height);
      this.draw(this.blur, a);
      from = a.texture;
    }
  }

  private draw(material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quad, this.quadCamera);
  }

  private dispose() {
    this.scene?.depthTexture?.dispose();
    [this.scene, this.mask, ...this.hollow, ...this.rays, ...this.soft, ...this.glow, ...this.wide].forEach((t) => t?.dispose());
  }
}

function pass(fragmentShader: string, uniforms: Record<string, unknown>) {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader,
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
    depthTest: false,
    depthWrite: false,
  });
}

function target(w: number, h: number, samples = 0, depthBuffer = false) {
  return new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), {
    type: THREE.HalfFloatType, samples, depthBuffer,
  });
}

const pair = (w: number, h: number) => [target(w, h), target(w, h)];
