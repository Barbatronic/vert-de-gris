import * as THREE from 'three';
import { createRng } from '@shared/rng';
import { MATTERS, Matter, PIXEL, createLeafPixels, createPixelAtlas } from './pixel-art';

/** Valeurs partagées par tous les matériaux : un seul endroit à changer pour toute l'ambiance. */
export const atmosphere = {
  uTime: { value: 0 },
  uFocus: { value: new THREE.Vector3() },
  /** Coins de la voile qui abrite, et si elle est tendue. */
  uSail: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
  uSailUp: { value: 0 },
  uPlayer: { value: new THREE.Vector3() },
  uCompanion: { value: new THREE.Vector3() },
  uCam: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color() },
  uFogColor: { value: new THREE.Color() },
  uFogFar: { value: 60 },
  uMist: { value: 0 },
  uShaft: { value: 0 },
  uNight: { value: 0 },
  uWind: { value: 1 },
  /** Sens où souffle le vent, dans le plan x, z. */
  uWay: { value: new THREE.Vector2(0.9, 0.44) },
  /** Chemin fait par le vent, en secondes : xy à allure constante, zw selon sa force. Ce qui dérive le suit sans saut quand il tourne. */
  uDrift: { value: new THREE.Vector4() },
  uRain: { value: 0 },
  uWet: { value: 0 },
  /** Vent sec autour du personnage, de 0 à 1. */
  uDust: { value: 0 },
  uCover: { value: 0 },
  /** Neige soufflée autour du personnage, de 0 à 1. */
  uSnow: { value: 0 },
  /** Les poêles du Nord : x, z, chaleur de 0 à 1. */
  uHeat: { value: Array.from({ length: 5 }, () => new THREE.Vector3(0, 0, 0)) },
  /** Teinte de la poussière, selon le biome. */
  uAir: { value: new THREE.Vector3(1, 1, 1) },
  uSkyTop: { value: new THREE.Color() },
  /** Vie du sol, case par case. */
  /** Arbre secoué : x, z, force, secondes écoulées. */
  uShake: { value: new THREE.Vector4(0, 0, 0, 9) },
  uLife: { value: null as THREE.Texture | null },
  /** 1 quand le personnage est assis : l'herbe s'ouvre devant la caméra. */
  uRest: { value: 0 },
  /** x, z du champ et épuisement du sol autour (0 à 1). */
  uBlight: { value: new THREE.Vector3() },
  uNoise: { value: createNoiseTexture() },
  uPixels: { value: PIXEL ? createPixelAtlas() : null },
  uLeafPx: { value: PIXEL ? createLeafPixels() : null },
};

/** Fonctions GLSL communes : bruit, brume, ombres de nuages. */
export const ATMOSPHERE_GLSL = /* glsl */ `
  uniform vec4 uShake, uDrift;
  uniform vec2 uWay;
  uniform float uTime, uFogFar, uMist, uNight, uWind, uRain, uWet, uCover, uRest;
  uniform vec3 uFocus, uPlayer, uCompanion, uCam, uSunDir, uSunColor, uFogColor, uBlight, uSkyTop, uAir;
  uniform sampler2D uNoise, uLife;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float cloudShade(vec3 w) {
    vec2 uv = (w.xz + w.y * 0.6) * 0.0055 - uDrift.xy * 0.0018;
    float n = texture2D(uNoise, uv).r * 0.7 + texture2D(uNoise, uv * 2.7).g * 0.3;
    return mix(mix(0.42, 1.0, smoothstep(0.36, 0.56, n)), 1.0, uCover);
  }
  // Vie du sol : 0 terre sèche, 1 prairie. Grille de 96 cases de 2 m.
  float soilLife(vec2 p) {
    vec2 uv = p / 192.0 + 0.5;
    vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
    return texture2D(uLife, uv).r * inside.x * inside.y;
  }
  // Le Nord sous la neige : la même ellipse que dans north.ts.
  uniform vec3 uHeat[5];
  // Autour des poêles allumés, la neige a fondu.
  float heatAt(vec2 p) {
    if (p.y > -50.0 || abs(p.x) > 20.0) return 0.0;
    float heat = 0.0;
    for (int i = 0; i < 5; i++) heat = max(heat, uHeat[i].z * (1.0 - smoothstep(3.4, 5.6, distance(p, uHeat[i].xy) + (texture2D(uNoise, p * 0.11).g - 0.5) * 2.2)));
    return heat;
  }
  float snowAt(vec2 p) {
    if (p.y > -40.0 || abs(p.x) > 50.0) return 0.0;
    float d = length((p - vec2(1.5, -96.0)) / vec2(40.0, 46.0));
    return (1.0 - smoothstep(1.09, 1.22, d + (texture2D(uNoise, p * 0.06).r - 0.5) * 0.16)) * (1.0 - heatAt(p));
  }
  // Poussière au-dessus de la terre sèche : elle cache le lointain, et s'ouvre quand on y marche.
  float vapour(vec3 w) {
    float dry = (1.0 - smoothstep(0.08, 0.45, soilLife(w.xz))) * (1.0 - snowAt(w.xz));
    return dry * smoothstep(8.0, 21.0, distance(w.xz, uPlayer.xz));
  }
  // La lanterne creuse une poche plus claire autour du joueur.
  float pocket(vec3 w) {
    float d = min(distance(w.xz, uCompanion.xz), distance(w.xz, uPlayer.xz));
    // Rien ne doit cacher le joueur : la vapeur s'écarte aussi entre la caméra et lui.
    vec2 line = uCam.xz - uPlayer.xz;
    float along = clamp(dot(w.xz - uPlayer.xz, line) / max(dot(line, line), 0.01), 0.0, 1.0);
    float aside = distance(w.xz, uPlayer.xz + line * along);
    return min(mix(0.42, 1.0, smoothstep(1.5, 7.0, d)), mix(0.3, 1.0, smoothstep(2.0, 8.0, aside)));
  }
  vec3 vapourColor() {
    float light = dot(uFogColor, vec3(0.34)) * 0.75 + dot(uSunColor, vec3(0.05));
    return uAir * vec3(1.14, 0.97, 0.78) * light + vec3(0.014, 0.009, 0.004);
  }
  // L'air devant un point : ce qu'il ajoute (rgb), et la part de la couleur qui passe encore (a).
  vec4 airOf(vec3 w) {
    vec3 ray = normalize(w - uCam);
    float toSun = pow(clamp(dot(normalize(ray.xz), normalize(uSunDir.xz)) * 0.5 + 0.5, 0.0, 1.0), 3.0);
    vec3 air = uFogColor + uSunColor * toSun * 0.09;
    vec2 off = w.xz - uFocus.xz;
    // Rien de brumeux entre la caméra et le personnage : la brume s'épaissit vers le fond.
    float d = length(off) - max(0.0, dot(off, normalize(uCam.xz - uFocus.xz))) * 0.9;
    float far = smoothstep(0.22, 1.0, d / uFogFar);
    float drift = texture2D(uNoise, w.xz * 0.012 - uDrift.xy * 0.0043).b;
    float low = uMist * smoothstep(3.2, -1.2, w.y) * smoothstep(0.28, 0.75, drift + d * 0.008);
    float thick = clamp(max(far, low), 0.0, 1.0);
    vec4 sum = vec4(air * thick, 1.0 - thick);
    float v = vapour(w);
    if (v > 0.002) {
      float roll = texture2D(uNoise, w.xz * 0.03 - uDrift.xy * 0.007 + vec2(0.0, w.y * 0.05)).g;
      float high = smoothstep(9.0, 1.0, w.y + roll * 4.0 - 2.0);
      float veil = clamp(v * (0.35 + roll * 0.75) * high * 1.05, 0.0, 0.94) * pocket(w);
      sum = vec4(mix(sum.rgb, vapourColor() * (0.86 + roll * 0.35), veil), sum.a * (1.0 - veil));
    }
    return sum;
  }
  vec3 applyAir(vec3 c, vec3 w) { vec4 air = airOf(w); return c * air.a + air.rgb; }
`;

export interface StyleOptions {
  /** La texture de pixels, sa finesse (pixels par mètre), et les cartes de feuilles découpées. */
  matter?: Matter; px?: number; cards?: boolean; uvMap?: boolean;
  /** 0 à 1 : mousse sur les faces tournées vers le ciel. */
  moss?: number;
  /** Force du grain peint sur la matière. */
  grain?: number;
  /** Feuillage : lumière qui traverse, balancement au vent, volumes doux. */
  foliage?: boolean;
  /** Feuilles qui frémissent une à une. À couper pour les volumes fins, dont les faces se croiseraient. */
  flutter?: boolean;
  /** Plie avec le vent, comme le feuillage qu'il porte. */
  sway?: boolean;
  /** Feuillage qui s'éclaircit : attribut `aThin` par arbre, de 0 (nu) à 1. */
  thin?: boolean;
  /** Effacé, l'arbre laisse une souche : on sait qu'il est là, et qu'il faut le contourner. */
  stump?: boolean;
  /** Silhouette blanche unie, pour tracer un contour. */
  silhouette?: boolean;
  /** Jaunit quand la terre meurt en dessous. */
  wither?: boolean;
  /** Sol : craquelé et pâle là où rien ne vit. */
  ground?: boolean;
  /** S'efface quand l'objet cache le personnage. */
  seeThrough?: boolean;
  /** Code GLSL ajouté au déplacement des sommets (monde ou objet selon le maillage). */
  vertexPars?: string;
  vertexBody?: string;
  normalBody?: string;
  uniforms?: Record<string, THREE.IUniform>;
  flat?: boolean;
}

/** Matière commune du jeu : facettes, grain rétro, mousse et brume. */
export function styledMaterial(options: StyleOptions = {}): THREE.MeshLambertMaterial {
  const { moss = 0, grain = 0.16, foliage = false, seeThrough = false } = options;
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    flatShading: options.flat ?? !foliage,
    side: foliage || options.stump ? THREE.DoubleSide : THREE.FrontSide,
    shadowSide: options.stump ? THREE.BackSide : null,
    fog: false,
  });
  const matter: Matter = options.matter ?? (options.ground ? 'terre' : moss >= 0.3 ? 'metal' : 'uni'), px = (options.px ?? 28).toFixed(1), cards = PIXEL && !!options.cards && !options.silhouette, painted = PIXEL && !foliage && !options.silhouette;
  // Feuilles et herbes sont petites : la brume et l'ombre des nuages se calculent à leurs coins, pas à chaque pixel.
  const corners = foliage && !options.silhouette;
  const layer = (m: Matter) => `${MATTERS.indexOf(m)}.0`;
  material.customProgramCacheKey = () => JSON.stringify({ ...options, uniforms: Object.keys(options.uniforms ?? {}) });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, atmosphere, options.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec3 vL;
        ${corners ? 'varying vec4 vAir; varying float vClouds;' : ''}
        ${cards ? 'attribute vec2 aCard; varying vec2 vCard;' : ''}
        ${options.uvMap && PIXEL ? 'varying vec2 vMap;' : ''}
        ${ATMOSPHERE_GLSL}
        ${options.thin ? 'attribute float aThin; varying float vThin;' : ''}
        ${options.vertexPars ?? ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${options.normalBody ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vL = position;
        ${cards ? 'vCard = aCard;' : ''}
        ${options.uvMap && PIXEL ? 'vMap = uv;' : ''}
        ${(foliage || options.sway) && !options.vertexBody ? SWAY + (options.flutter === false || !foliage ? '' : FLUTTER) : ''}
        ${options.thin ? 'vThin = aThin;' : ''}
        ${options.vertexBody ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 styleWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          styleWorld = instanceMatrix * styleWorld;
        #endif
        vW = (modelMatrix * styleWorld).xyz;
        ${corners ? 'vAir = airOf(vW); vClouds = cloudShade(vW);' : ''}`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec3 vL;
        ${corners ? 'varying vec4 vAir; varying float vClouds;' : ''}
        ${cards ? 'varying vec2 vCard; uniform sampler2D uLeafPx;' : ''}
        ${options.uvMap && PIXEL ? 'varying vec2 vMap;' : ''}
        ${PIXEL ? PIXELS : ''}
        ${options.thin ? 'varying float vThin;' : ''}
        ${ATMOSPHERE_GLSL}
        ${options.ground ? `uniform sampler2D uData;\n${CRACKS}` : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${seeThrough ? SEE_THROUGH.replace('/*souche*/', options.stump ? STUMP : '') : ''}
        ${options.thin ? 'if (hash31(floor(vL * 1.9 + 0.31)) > vThin) discard;' : ''}
        ${cards ? 'vec4 leafPx = texture2D(uLeafPx, vCard); if (leafPx.a < 0.5) discard; diffuseColor.rgb *= pow(leafPx.rgb * 2.0, vec3(1.25)) * 1.04;' : ''}
        ${options.ground ? GROUND : ''}
        ${painted && options.ground ? GROUND_PIXELS : ''}
        ${painted && !options.ground ? (options.uvMap ? `diffuseColor.rgb *= pixels(vMap, ${layer(matter)});` : `diffuseColor.rgb *= surface(vL, vL * ${px} / 64.0, ${matter === 'metal' ? `woody(diffuseColor.rgb) ? ${layer('planche')} : ${layer(matter)}` : layer(matter)});`) : ''}
        float speck = hash31(floor(vL * 9.0 + 0.013)) * 0.6 + hash31(floor(vL * 3.7 + 0.017)) * 0.4;
        diffuseColor.rgb *= 1.0 + (speck - 0.5) * ${(painted ? grain * 0.5 : grain * 2).toFixed(3)};
        ${moss > 0 ? mossCode(moss) : ''}
        ${options.silhouette ? '' : SNOW(!!options.ground, foliage)}
        ${options.wither ? 'diffuseColor.rgb = mix(dot(diffuseColor.rgb, vec3(0.5)) * vec3(1.25, 0.86, 0.42) + vec3(0.03, 0.02, 0.008), diffuseColor.rgb, smoothstep(0.08, 0.5, soilLife(vW.xz)));' : ''}`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        ${foliage ? 'normal = normalize(vNormal);' : ''}`)
      .replace('#include <opaque_fragment>', `
        float clouds = ${corners ? 'vClouds' : 'cloudShade(vW)'};
        outgoingLight -= reflectedLight.directDiffuse * (1.0 - clouds) * (1.0 - uNight);
        ${foliage ? BACKLIGHT : ''}
        // Mouillé : plus sombre, avec un reflet du ciel sur ce qui regarde vers le haut.
        if (uWet > 0.01) {
          vec3 upView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          float facingSky = max(dot(normal, upView), 0.0);
          float rim = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 2.5);
          outgoingLight *= 1.0 - uWet * 0.26;
          outgoingLight += uFogColor * uWet * facingSky * (0.035 + rim * ${foliage ? '0.10' : '0.42'});
        }
        ${PIXEL && !options.silhouette ? RIM(foliage) : ''}
        ${options.stump ? CUT : ''}
        ${corners || options.silhouette ? '' : 'float ember = heatAt(vW.xz); if (ember > 0.0) outgoingLight += diffuseColor.rgb * vec3(1.5, 0.62, 0.2) * ember * (0.5 + 0.8 * uNight);'}
        ${options.silhouette ? 'outgoingLight = vec3(1.0);' : corners ? 'outgoingLight = outgoingLight * vAir.a + vAir.rgb;' : 'outgoingLight = applyAir(outgoingLight, vW);'}
        // Un pixel sans valeur ferait un carré noir dans le halo.
        outgoingLight = min(max(outgoingLight, vec3(0.0)), vec3(60.0));
        #include <opaque_fragment>`);
  };
  return material;
}

/** Ombre qui plie avec l'arbre. */
export function swayingShadow(cards = false): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  cards &&= PIXEL;
  material.customProgramCacheKey = () => `swaying-shadow${cards}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, atmosphere);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uWind; uniform vec2 uWay; uniform sampler2D uNoise; uniform vec4 uShake, uDrift;' + (cards ? 'attribute vec2 aCard; varying vec2 vCard;' : ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY}${cards ? 'vCard = aCard;' : ''}`);
    if (cards) shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCard; uniform sampler2D uLeafPx;').replace('#include <logdepthbuf_fragment>', 'if (texture2D(uLeafPx, vCard).a < 0.5) discard;\n#include <logdepthbuf_fragment>');
  };
  return material;
}

/** Lit la texture de pixels sur la face la plus proche : pas de fondu, comme sur une vieille console. */
const PIXELS = /* glsl */ `
  uniform highp sampler2DArray uPixels; 
  vec3 pixels(vec2 uv, float layer) { return pow(texture(uPixels, vec3(uv, layer)).rgb * 2.0, vec3(1.45)); }
  vec3 surface(vec3 at, vec3 uv, float layer) {
    vec3 n = abs(cross(dFdx(at), dFdy(at)));
    vec2 st = n.y > n.x && n.y > n.z ? uv.xz : n.x > n.z ? uv.zy : uv.xy;
    return pixels(st, layer);
  }
  // Le bois des machines se reconnaît à sa couleur : brun, ni gris ni orange vif.
  bool woody(vec3 c) { float high = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b)), s = (high - low) / max(high, 0.001); return c.r > c.b * 1.6 && s > 0.45 && s < 0.86 && high < 0.17; }
`;

const GROUND_PIXELS = /* glsl */ `
  {
    vec2 g = vW.xz * 20.0 / 64.0;
    float green = smoothstep(0.1, 0.5, soilLife(vW.xz)), pick = texture2D(uNoise, floor(vW.xz * 20.0) / 20.0 * 0.21).g;
    // La limite entre terre et herbe se fait pixel par pixel.
    vec3 tex = green > pick * 0.75 + 0.12 ? pixels(g, 6.0) : pixels(g, 5.0);
    diffuseColor.rgb *= mix(vec3(1.0), tex, 0.86);
  }
`;

/** Liseré de lumière à contre-jour, et ombres tirées vers le bleu du ciel. */
const RIM = (foliage: boolean) => /* glsl */ `
  {
    vec3 toEye = normalize(uCam - vW);
    vec3 face = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
    float edge = pow(1.0 - max(dot(face, toEye), 0.0), 3.0);
    float back = smoothstep(-0.2, 0.9, dot(-toEye, normalize(uSunDir)));
    outgoingLight += diffuseColor.rgb * uSunColor * edge * back * ${foliage ? '0.35' : '0.9'} * (0.35 + reflectedLight.directDiffuse.g * 2.0);
    float lit = dot(reflectedLight.directDiffuse, vec3(0.33)) / max(dot(outgoingLight, vec3(0.33)), 0.001);
    outgoingLight *= mix(vec3(0.8, 0.9, 1.05), vec3(1.0, 1.0, 0.98), smoothstep(0.05, 0.6, lit));
  }
`;

const SWAY = /* glsl */ `
  #ifdef USE_INSTANCING
    vec3 root = instanceMatrix[3].xyz;
    // Le vent a une direction dans le monde : on la ramène dans le repère de chaque plante.
    vec3 blow = normalize((vec4(uWay.x, 0.0, uWay.y, 0.0) * instanceMatrix).xyz);
    float gale = smoothstep(1.15, 2.4, uWind);
  #else
    vec3 root = vec3(0.0);
    vec3 blow = vec3(1.0, 0.0, 0.0);
    float gale = 0.0;
  #endif
  // Des rafales traversent la clairière : les arbres plient les uns après les autres.
  float gust = texture2D(uNoise, root.xz * 0.012 - (uDrift.xy * 0.7 + uDrift.zw * 0.5) * 0.036).r;
  float surge = smoothstep(0.3, 0.75, gust);
  float reach = max(position.y, 0.0);
  float bend = reach * 0.012 * uWind * (gust * 2.0 + sin(uTime * 1.3 + root.x) * 0.6);
  bend += pow(reach * 0.155, 1.8) * gale * (0.3 + surge * 1.35 + sin(uTime * 2.6 + root.x * 1.7 + root.z) * 0.42 * (0.35 + surge));
  transformed += blow * bend;
  transformed.y -= bend * bend * 0.07;
  #ifdef USE_INSTANCING
    // Une branche vient de céder : le tronc oscille, le feuillage frémit, puis tout se calme.
    float shaken = uShake.z * exp(-uShake.w * 2.4) * step(distance(root.xz, uShake.xy), 0.5);
    if (shaken > 0.002) {
      vec3 side = vec3(-blow.z, 0.0, blow.x);
      float high = pow(reach * 0.3, 1.4);
      transformed += (blow * sin(uShake.w * 17.0) + side * sin(uShake.w * 13.0) * 0.6) * shaken * high * 0.1;
      transformed += vec3(sin(uShake.w * 41.0 + position.y * 6.0), sin(uShake.w * 47.0 + position.x * 6.0), sin(uShake.w * 37.0 + position.z * 6.0)) * shaken * smoothstep(1.2, 2.4, reach) * 0.035;
    }
  #endif
`;

const FLUTTER = /* glsl */ `
  transformed += normal * sin(uTime * (2.4 + gale * 7.0) + position.x * 3.0 + position.y * 2.0) * 0.02 * uWind * (1.0 + gale * 1.2);
`;

/** Craquelures : distance au bord d'un pavage irrégulier. */
const CRACKS = /* glsl */ `
  float cracks(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    float first = 9.0, second = 9.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 h = vec2(hash31(vec3(cell + o, 1.7)), hash31(vec3(cell + o, 8.3)));
      float d = length(o + h - f);
      if (d < first) { second = first; first = d; } else if (d < second) second = d;
    }
    return second - first;
  }
`;

const GROUND = /* glsl */ `
  {
    float n = texture2D(uNoise, vW.xz * 0.045).r, fine = texture2D(uNoise, vW.xz * 0.31).g;
    float alive = smoothstep(0.1, 0.62, soilLife(vW.xz) + (n - 0.5) * 0.3);
    vec3 dust = mix(vec3(0.30, 0.215, 0.135), vec3(0.42, 0.32, 0.205), n) * (0.86 + fine * 0.28);
    // Chaque biome a sa terre : ocre au sud, pâle à l'ouest, noire dans la forêt.
    dust *= mix(vec3(1.0), vec3(1.22, 0.96, 0.62), 1.0 - smoothstep(28.0, 46.0, distance(vW.xz, vec2(-6.0, 81.0))));
    dust *= mix(vec3(1.0), vec3(1.08, 1.16, 1.3), 1.0 - smoothstep(28.0, 46.0, distance(vW.xz, vec2(-75.0, -34.0))));
    dust *= mix(vec3(1.0), vec3(0.5, 0.56, 0.52), 1.0 - smoothstep(28.0, 46.0, distance(vW.xz, vec2(77.0, -34.0))));
    // Sous l'herbe, les craquelures ne se voient pas : inutile de les calculer.
    float line = alive > 0.97 ? 0.0 : 1.0 - smoothstep(0.02, 0.10, cracks(vW.xz * 0.95 + (fine - 0.5) * 0.5));
    dust *= 1.0 - line * 0.42 * smoothstep(0.35, 0.6, texture2D(uNoise, vW.xz * 0.017).b);
    // Le sentier reste lisible sur la terre morte : plus clair, tassé, sans craquelures.
    float trail = texture2D(uData, (vW.xz / 300.0 + 0.5) * (300.0 / 301.0) + 0.5 / 301.0).a;
    dust = mix(dust, vec3(0.56, 0.45, 0.30) * (0.9 + fine * 0.2), trail * 0.95);
    // La terre mouillée, sous l'étang, garde sa couleur.
    float wetland = 1.0 - smoothstep(-1.25, -0.55, vW.y);
    diffuseColor.rgb = mix(dust, diffuseColor.rgb, max(alive, wetland * 0.8));
  }
`;

const BACKLIGHT = /* glsl */ `
  float through = pow(clamp(dot(normalize(vW - uCam), uSunDir) * 0.5 + 0.5, 0.0, 1.0), 3.0);
  outgoingLight += diffuseColor.rgb * diffuseColor.rgb * uSunColor * through * 0.85 * clouds;
`;

/** Coupé net au-dessus des racines ; par le haut, on voit l'intérieur du tronc : du bois clair. */
const STUMP = /* glsl */ `
    if (vL.y + vL.x * 0.16 < 0.55) hide *= 1.0 - smoothstep(1.2, 2.4, distance(vW, uCam));
`;

/** Le bois coupé : clair, avec ses cernes, éclairé comme un dessus. */
const CUT = /* glsl */ `
  if (!gl_FrontFacing) {
    float ring = step(0.55, fract(length(vL.xz) * 13.0));
    outgoingLight = vec3(0.62, 0.43, 0.21) * (1.0 - ring * 0.24) * (uFogColor * 0.55 + uSunColor * 0.16 + 0.02);
  }
`;

const SEE_THROUGH = /* glsl */ `
  {
    vec3 a = uPlayer + vec3(0.0, 0.9, 0.0) - uCam;
    float along = dot(vW - uCam, a) / dot(a, a);
    float off = length(vW - uCam - a * along);
    // Une vraie fenêtre : rien du tout au milieu, et un bord tramé très court.
    // Elle se resserre près de lui, pour ne pas couper en deux les arbres qui sont à ses côtés.
    float wide = mix(1.8, 5.2, smoothstep(0.98, 0.72, along));
    float hide = (1.0 - smoothstep(wide, wide + 1.1, off)) * step(along, 0.98) * step(0.0, along);
    // Et rien ne vient se coller à la caméra.
    hide = max(hide, (1.0 - smoothstep(4.5, 6.0, distance(vW, uCam))) * (1.0 - uRest));
    /*souche*/
    float dots = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    // Assis, la caméra est tout près : ce qui la gêne disparaît tout à fait.
    float close = uRest * (1.0 - smoothstep(0.7, 1.1, distance(vW, uCam)));
    if (dots < max(hide * 1.3, close * 1.3)) discard;
  }
`;

const mossCode = (amount: number) => /* glsl */ `
  {
    vec3 up = normalize(cross(dFdx(vW), dFdy(vW)) + vec3(0.0, 1e-9, 0.0));
    vec2 patchUv = floor(vW.xz * 6.0) / 6.0 + floor(vW.y * 6.0) / 9.0;
    float n = texture2D(uNoise, patchUv * 0.09).r * 0.65 + texture2D(uNoise, patchUv * 0.31).g * 0.35;
    float cover = smoothstep(0.62, 0.74, up.y * 0.55 + n * 0.75 * ${amount.toFixed(2)} - 0.10 + ${(amount * 0.12).toFixed(3)});
    vec3 tone = mix(vec3(0.075, 0.115, 0.022), vec3(0.20, 0.24, 0.04), texture2D(uNoise, patchUv * 0.7).b);
    // Sur la terre morte, il ne reste de la mousse qu'une croûte brune.
    tone = mix(vec3(0.125, 0.088, 0.045) + tone * 0.22, tone, smoothstep(0.08, 0.5, soilLife(vW.xz)));
    diffuseColor.rgb = mix(diffuseColor.rgb, tone * (0.8 + speck * 0.5), cover);
  }
`;

/** La neige tient sur ce qui regarde le ciel ; les parois raides restent nues. */
const SNOW = (ground: boolean, foliage: boolean) => /* glsl */ `
  {
    float fallen = snowAt(vW.xz);
    if (fallen > 0.01) {
      vec3 up = normalize(cross(dFdx(vW), dFdy(vW)) + vec3(0.0, 1e-9, 0.0));
      float grain = texture2D(uNoise, floor(vW.xz * 9.0) / 9.0 * 0.23).g;
      float lies = ${foliage ? 'smoothstep(0.2, 0.75, normalize(cross(dFdx(vW), dFdy(vW)) + vec3(0.0, 1e-9, 0.0)).y * 0.5 + grain * 0.75)' : `smoothstep(${ground ? '0.42, 0.66' : '0.3, 0.52'}, abs(up.y) + (grain - 0.5) * 0.35)`};
      // Des rides creusées par le vent, en travers de sa course.
      float ripple = sin(vW.z * 2.6 + texture2D(uNoise, vW.xz * 0.05).g * 14.0) * 0.5 + 0.5, broad = texture2D(uNoise, vW.xz * 0.035).r;
      vec3 white = mix(vec3(0.17, 0.225, 0.32), vec3(0.37, 0.41, 0.46), smoothstep(0.2, 0.9, broad * 0.75 + grain * 0.3 + ripple * 0.16));
      ${ground ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.21, 0.24) * (0.8 + grain * 0.4), fallen);' : ''}
      diffuseColor.rgb = mix(diffuseColor.rgb, white, lies * fallen);
    }
  }
`;

/** Bruit répétable stocké en texture, bien moins coûteux qu'un calcul par pixel. */
function createNoiseTexture(): THREE.DataTexture {
  const size = 128;
  const rng = createRng(4242);
  const data = new Uint8Array(size * size * 4);
  const layer = () => {
    const out = new Float32Array(size * size);
    for (let cells = 4, amp = 0.5; cells <= 64; cells *= 2, amp *= 0.5) {
      const grid = Float32Array.from({ length: cells * cells }, () => rng());
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const gx = (x / size) * cells, gy = (y / size) * cells;
        const xi = Math.floor(gx), yi = Math.floor(gy);
        const s = (t: number) => t * t * (3 - 2 * t);
        const u = s(gx - xi), v = s(gy - yi);
        const at = (i: number, j: number) => grid[((j + cells) % cells) * cells + ((i + cells) % cells)];
        out[y * size + x] += amp * ((at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v)
          + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v);
      }
    }
    return out;
  };
  for (let c = 0; c < 4; c++) {
    const values = layer();
    for (let i = 0; i < values.length; i++) data[i * 4 + c] = Math.min(255, values[i] * 262);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
