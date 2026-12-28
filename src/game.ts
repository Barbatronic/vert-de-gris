import { cursorOf } from './cursors';
import * as THREE from 'three';
import { STEPS, Steady } from './render/steady';
import { Input } from '@shared/input';
import { clamp, damp, lerp, smoothstep } from '@shared/math';
import { RetroPipeline } from '@shared/retro-pipeline';
import { hashSeed } from '@shared/rng';
import { Companion } from './actors/companion';
import { Player } from './actors/player';
import { PIXEL } from './render/pixel-art';
import { RISING } from './actors/postures';
import { chorusOf } from './gameplay/chorus';
import { Audio } from './audio';
import { paintScene } from '@shared/sketch';
import type { Animal } from './gameplay/bestiary';
import type { Species } from './gameplay/species';
import { Gameplay } from './gameplay/gameplay';
import { Clicks, MousePlay } from './gameplay/mouse-play';
import { atmosphere } from './render/atmosphere';
import { DayCycle } from './render/day-cycle';
import { Tree, isTree } from './gameplay/trees';
import { Subject, isAnimal } from './gameplay/intro';
import type { Item } from './gameplay/inventory';
import { drawAnimal, drawPlant, drawTree, photographItems } from './render/icons';
import { chronicle } from './chronicle';
import { Meter } from './render/meter';
import { giantAt } from './world/clearing';
import { Climate } from './world/climate';
import { RETURN_OF_RAIN, SKIES, Weather } from './render/weather';
import { GameData, QUALITIES, slim } from './settings';
import { GUEST } from './actors/robe';
import type { Stroll } from './duo/stroll';
import { World } from './world/world';

/** Durée réelle d'une journée complète, en secondes. */
const DAY_SECONDS = 12 * 60;
const PITCH_MIN = 0.12, PITCH_MAX = 1.42;
/** Inclinaison naturelle selon le zoom. */
const slope = (zoom: number) => 0.62 + zoom * 0.2;

export class Game {
  readonly input: Input;
  /** Balade à deux en cours, chez soi ou chez l'autre. */
  stroll: Stroll | null = null;
  readonly audio = new Audio();
  time = 0;
  hour: number;
  moved = 0;

  readonly renderer: THREE.WebGLRenderer;
  private pipeline: RetroPipeline;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.3, 240);
  readonly world: World;
  private cycle: DayCycle;
  readonly player: Player;
  readonly companion: Companion;
  readonly gameplay: Gameplay;
  readonly weather: Weather;
  private climate = new Climate();
  readonly meter = new Meter();
  readonly steady = new Steady();
  readonly icons: ReturnType<typeof photographItems>;
  private mouse: MousePlay;
  private floor = 0;
  private lookIn = 0;
  private rest = 0;
  private rows = 480;
  private lift = -0.08;
  private homing = 0;
  private wasSitting = false;
  private posing = false;
  private pose = 0;
  /** De combien la vue plonge vers la page, par radian tourné. */
  /** Ce qu'il lui reste à baisser les yeux, pour que la page soit dans l'image. */
  private dip = 0;
  private nudge = 0;
  private around = 0;
  private stepBack = 0;
  private spy = 0;
  private prying = 0;
  private torn = false;
  /** Dernier regard dans un verre : la caméra s'en éloigne doucement quand on le range. */
  private glass = { eye: new THREE.Vector3(), to: new THREE.Vector3(), fov: 24 };
  /** Cadrage du géant, de 0 à 1. */
  private cine = 0;
  /** Gros plan sur une plante, de 0 à 1. */
  private near = 0;
  private nearAt = new THREE.Vector3();
  private nearSpot: THREE.Vector3 | null = null;
  private nearTurn = 0;
  /** Première fois debout : la caméra fait le tour et découvre le géant. */
  private unveil = false;
  private swing = 0;
  private eye = new THREE.Vector3();
  private gazeAt = new THREE.Vector3();
  private animals = new Map<Animal, ReturnType<typeof drawAnimal>>();
  private veiled = new THREE.Vector3();
  private plates = new Map<Species | Tree, ReturnType<typeof drawPlant>>();
  private orbit = { turn: 0.12, zoom: 0.45, zoomTo: 0.45, /** Inclinaison choisie par le joueur, en plus de celle du zoom. */ rise: 0, riseTo: 0, focus: new THREE.Vector3() };

  private frost = document.getElementById('frost')!;

  /** `guest` : on est l'invité, dans la clairière d'un autre. */
  constructor(private canvas: HTMLCanvasElement, readonly data: GameData, guest = false) {
    const quality = QUALITIES[data.settings.quality] ?? QUALITIES.normale;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    // Toutes les passes d'une image comptent ensemble.
    this.renderer.info.autoReset = false;
    this.meter.onReport = (line) => chronicle.add(line);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.icons = photographItems(this.renderer);
    this.pipeline = new RetroPipeline(this.renderer);
    this.rows = quality.height;
    // Des pixels francs n'ont pas besoin de lissage.
    this.pipeline.samples = PIXEL ? 0 : quality.samples;
    this.modernize = () => { if (PIXEL) this.pipeline.modern = { light: this.cycle.light, sun: new THREE.Vector3(), tint: new THREE.Color(), shaft: 0 }; };

    this.input = new Input(canvas);
    this.world = new World(hashSeed(data.seed), quality);
    this.cycle = new DayCycle(this.scene, quality.shadow);
    this.modernize();
    this.player = new Player(this.world, guest ? GUEST : undefined);
    this.companion = new Companion(this.world);
    this.gameplay = new Gameplay(this.world, this.player, this.companion, this.audio, structuredClone(data.progress), quality.height / 480);
    this.gameplay.plates = (kind) => (isAnimal(kind) ? this.plateOf(kind) : this.drawPlant(kind));
    this.scene.add(this.world.group, this.player.group, this.player.track.mesh, this.companion.group, this.gameplay.group);
    this.mouse = new MousePlay(this.world, this.player, this.companion, this.gameplay, this.camera);
    this.clicks = data.settings.clicks ?? (data.settings.split ? 'deux' : 'un');
    // Les parties d'avant la météo n'ont pas ce réglage.
    data.settings.sky ??= 'auto';
    this.weather = new Weather(data.settings.sky, quality.drops);
    this.weather.onThunder = (distance) => this.audio.thunder(distance);
    this.scene.add(this.weather.group);
    this.gameplay.onRain = () => {
      this.weather.play(RETURN_OF_RAIN);
      this.audio.thunder(0.9);
    };
    this.gameplay.site.way = this.weather.wind.way;

    this.hour = data.hour;
    this.player.place(data.player.x, data.player.z);
    this.companion.place(this.player.position);
    if (this.gameplay.progress.intro === 'reveil') this.wakeInPalm();
    this.orbit.focus.copy(this.player.position);
    this.audio.enabled = data.settings.sound;
    this.audio.ambience = data.settings.ambience ?? 1;
    this.audio.tune = data.settings.tune ?? 0.6;
    (this.world.motes.material as THREE.ShaderMaterial).uniforms.uPixel.value = quality.height / 480;

    this.resize();
    addEventListener('resize', () => this.resize());
  }

  /** Verre à l'œil : glisser vise, la molette zoome, et la caméra du jeu ne bouge pas. */
  private aimScope(dt: number) {
    const { scope } = this.gameplay, { look, move } = this.input;
    if (!scope) return;
    const fine = scope.tool === 'loupe' ? 1 : lerp(0.75, 0.12, scope.zoom);
    if (!this.gameplay.reading) {
      scope.zoom = clamp(scope.zoom - look.zoom * 0.55);
      // Longue-vue seulement : chacun son sens. Les touches du clavier gardent le leur.
      const { flipX, flipY } = this.data.settings, far = scope.tool === 'longuevue', x = far && flipX ? -1 : 1, y = far && flipY ? -1 : 1, pad = this.input.usingPad;
      scope.yaw += (look.turn * x - move.x * (pad ? x : 1) * dt * 1.1) * fine;
      const [low, high] = scope.tool === 'loupe' ? [-1.25, 0.1] : [-0.8, 0.7];
      scope.pitch = clamp(scope.pitch - (look.tilt * this.input.tiltSense * -1.6 * y + move.y * (pad ? y : 1) * dt * 0.8) * fine, low, high);
    }
    Object.assign(look, { turn: 0, tilt: 0, zoom: 0, rise: 0 });
  }

  /** La malle gêne la vue, assis, de 0 à 1. */
  private crowd = 0;
  /** Secondes avant de réécouter la nature autour de lui. */
  private listening = 0;
  /** Secondes avant le prochain signe de la malle, tant qu'il dort. */
  private patience = 6;
  private modernize!: () => void;

  /** Une partie commence assis dans la main du géant, la malle au pied. */
  private wakeInPalm() {
    const { palm } = this.world.sleeper, { player } = this;
    player.position.copy(palm);
    const { beside } = this.world.sleeper;
    this.companion.place(palm);
    this.companion.position.set(beside.x, this.world.groundAt(beside.x, beside.z), beside.z);
    // Il se réveille tourné vers le petit jardin : le géant n'est pas dans le cadre.
    this.orbit.turn = -0.06 - Math.PI;
    this.unveil = true;
    this.stepBack = 0.52;
    this.rest = 1;
    this.lift = -0.31;
    player.sit(this.orbit.turn + Math.PI);
    player.perch = palm.clone();
    // Dans une paume, on ramène sa tunique autour de soi.
    player.pool = 0.2;
    player.fidget.settle('sol', true);
    player.drowse = 1;
    this.gameplay.rising = -1;
    this.audio.asleep = true;
  }

  /**
   * Il dort jusqu'au premier geste du joueur. Alors la musique commence : il relève la tête, s'étire,
   * regarde autour de lui, puis se lève. En attendant, des feuilles, et la malle qui sautille.
   */
  private stir(dt: number) {
    const { gameplay, input, audio, companion } = this;
    if (gameplay.rising === null || !gameplay.awake) return;
    // La partie a repris ailleurs : il est déjà debout.
    if (!this.player.sitting) {
      gameplay.rising = null;
      audio.asleep = false;
      return;
    }
    if (gameplay.rising < 0) {
      if (((this.patience -= dt) <= 0)) {
        this.patience = 7 + Math.random() * 3;
        audio.leaves();
        companion.call();
      }
      const asked = (['click', 'hold', 'aside', 'act', 'jump', 'sit', 'bag', 'book'] as const).filter((b) => input.take(b)).length > 0;
      if (!asked && Math.hypot(input.move.x, input.move.y) < 0.3) return;
      gameplay.rising = 0;
      audio.greet();
      return;
    }
    for (const b of ['act', 'jump', 'sit', 'bag', 'book'] as const) input.take(b);
    const before = gameplay.rising;
    gameplay.rising += dt;
    // Quand son regard arrive sur elle.
    if (before < 7.3 && gameplay.rising >= 7.3) companion.call();
    if (gameplay.rising < RISING.end) return;
    gameplay.rising = null;
    gameplay.sit();
  }

  /** Mesure le temps des images, et allège le rendu si la machine peine. */
  pace(ms: number, active: boolean) {
    if (!this.steady.measure(ms, active && this.data.settings.adapt !== false)) return;
    const step = STEPS[this.steady.level];
    this.world.thinGrass(step.grass);
    chronicle.add(`Image allégée, cran ${this.steady.level}/3 (${Math.round(this.steady.fps)} images/s)`);
    this.resize();
  }

  /** Mesure une image : durée totale, part des règles, part du rendu. */
  measure(ms: number, rules: number, draw: number) {
    const { x, z } = this.player.position;
    this.meter.frame(ms, rules, draw, () => `${this.pipeline.innerHeight} lignes, ${this.data.settings.quality}, ${giantAt(x, z).id}, ${this.gameplay.progress.eco.plants.length} plantes`);
  }

  /** La carte graphique, telle que le navigateur la nomme. */
  get card(): string {
    const gl = this.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }

  resize() {
    const width = this.canvas.clientWidth || innerWidth, height = this.canvas.clientHeight || innerHeight;
    // Téléphone debout : plus de lignes, sinon l'image n'a presque plus de colonnes.
    this.pipeline.innerHeight = Math.round(this.rows * (width < height ? 1.9 : 1) * STEPS[this.steady.level].rows);
    this.pipeline.resize(width, height);
    this.camera.aspect = width / Math.max(1, height);
    // Fenêtre étroite : on élargit le champ pour garder la scène lisible.
    this.camera.fov = this.camera.aspect < 1 ? 46 : 32;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number) {
    this.time += dt;
    this.input.poll(dt);
    this.stroll?.update(dt, this.time);
    if (!this.gameplay.frozen && (this.data.settings.timeFlows || this.gameplay.pace > 1)) {
      this.hour += (dt * this.gameplay.pace * 24) / DAY_SECONDS;
      if (this.hour >= 24) {
        this.hour -= 24;
        this.gameplay.progress.day++;
      }
    }

    const { orbit, player, companion, input } = this;
    this.aimScope(dt);
    const drift = player.sitting ? this.homing * (1 - Math.exp(-1.6 * dt)) : this.homing;
    this.homing -= drift;
    if (player.sitting) orbit.turn += drift;
    input.tiltSense = player.sitting ? -1 : 1;
    if (this.unveil && !player.sitting) {
      this.unveil = false;
      const gap = 0.12 - orbit.turn;
      this.swing = Math.atan2(Math.sin(gap), Math.cos(gap));
    }
    if (input.look.turn) this.swing = 0;
    const eased = this.swing * (1 - Math.exp(-1.3 * dt));
    this.swing -= eased;
    orbit.turn += eased + input.look.turn;
    if (player.sitting) this.stepBack = clamp(this.stepBack + input.look.zoom);
    else orbit.zoomTo = clamp(orbit.zoomTo + input.look.zoom);
    orbit.zoom = damp(orbit.zoom, orbit.zoomTo, 6, dt);
    // Du ras du sol à la vue presque verticale.
    if (!player.sitting) orbit.riseTo = clamp(orbit.riseTo + input.look.rise, PITCH_MIN - slope(orbit.zoomTo), PITCH_MAX - slope(orbit.zoomTo));
    orbit.rise = damp(orbit.rise, orbit.riseTo, 14, dt);

    const sin = Math.sin(orbit.turn), cos = Math.cos(orbit.turn);
    const { x, y } = input.move;
    // Malle ouverte : les commandes servent à ranger, le personnage attend.
    const { scope } = this.gameplay, sorting = this.gameplay.reading || !this.gameplay.awake || this.gameplay.rising !== null || !!scope;
    this.stir(dt);
    this.mouse.update(dt, input);
    const { hover, walk } = this.mouse;
    this.gameplay.hovered = this.mouse.pursued ?? (hover?.kind === 'target' ? hover.target.at : null);
    this.canvas.style.cursor = cursorOf(input.pointer.turning ? 'tourner' : this.gameplay.rising === -1 ? 'main' : this.mouse.cursor);
    const clicked = this.mouse.active;
    player.asleep = this.gameplay.rising === -1;
    player.rising = player.asleep ? null : this.gameplay.rising;
    player.update(dt, this.time, sorting ? { x: 0, z: 0, run: false, jump: false, jumpHeld: false } : clicked ? {
      x: walk.x, z: walk.z, run: walk.run || input.isHeld('run'), jump: walk.jump || input.take('jump'), jumpHeld: true,
    } : {
      x: x * cos + y * sin, z: y * cos - x * sin,
      run: input.isHeld('run'), jump: input.take('jump'), jumpHeld: input.isHeld('jump'),
    });
    this.moved += Math.hypot(player.velocity.x, player.velocity.z) * dt;

    const { face } = this.world.sleeper, nearTo = (at: THREE.Vector3) => 1 - smoothstep(5.5, 9.5, Math.hypot(player.position.x - at.x, player.position.z - at.z));
    const near = nearTo(face);
    this.world.sleeper.waiting = this.gameplay.calling;
    for (const giant of this.world.giants) {
      giant.speaking = !!this.gameplay.talk?.giant && giant === this.world.speaker;
      // Trop loin pour être vu : il ne bouge plus.
      if (giant === this.world.sleeper || giant.face.distanceToSquared(player.position) < 3600) giant.update(this.time, dt, nearTo(giant.face), player.position);
    }
    this.weather.drought = this.gameplay.drought;
    this.weather.wind.gale = this.gameplay.gale;
    this.weather.update(dt, this.gameplay.pace);
    this.gameplay.update(dt, this.time, this.hour);
    // E gardé appuyé : démonter ce qu'on a posé, jamais par mégarde.
    this.prying = !sorting && input.isHeld('act') ? this.prying + dt : 0;
    if (this.prying > 0.7 && this.prying - dt <= 0.7) {
      this.torn = false;
      this.gameplay.pry();
    }
    // Deux gestes possibles : bref, il se fait en relâchant ; gardé, c'est l'autre.
    if (this.torn && !input.isHeld('act')) {
      this.torn = false;
      this.gameplay.act();
    }
    if (scope && !this.gameplay.reading) {
      if (input.take('act')) this.gameplay.act();
      if (input.take('sit') || input.take('menu') || input.take('bag')) this.gameplay.closeScope();
    }
    if (!sorting) {
      if (input.take('act')) {
        if (this.gameplay.torn && input.isHeld('act')) this.torn = true;
        else this.gameplay.act();
      }
      if (input.take('bag')) this.gameplay.openBag();
      if (input.take('book')) this.gameplay.openNotebook();
      if (input.take('sit')) this.gameplay.sit(orbit.turn + Math.PI);
      // Sous la voile, on s'assoit face à la clairière.
      if (player.sitting && !this.wasSitting && (player.nestled || this.gameplay.home) && !this.gameplay.frozen) {
        const gap = this.gameplay.camp.tentTurn - Math.PI - orbit.turn;
        this.homing = Math.atan2(Math.sin(gap), Math.cos(gap));
      }
      this.wasSitting = player.sitting;
    }
    const lure = this.gameplay.lure ?? (near > 0.35 ? face : null);
    companion.lead = { heading: player.heading, speed: Math.hypot(player.velocity.x, player.velocity.z) };
    companion.update(dt, this.time, player.position, lure, atmosphere.uNight.value);

    // Caméra de maquette : plus on s'approche, plus elle descend vers l'horizon.
    orbit.focus.x = damp(orbit.focus.x, player.position.x + player.velocity.x * 0.35, 3.2, dt);
    // La caméra ne suit pas chaque saut, seulement le sol où l'on se pose.
    if (player.grounded || player.position.y < this.floor) this.floor = player.position.y;
    orbit.focus.y = damp(orbit.focus.y, this.floor + 0.9, 3.2, dt);
    orbit.focus.z = damp(orbit.focus.z, player.position.z + player.velocity.z * 0.35, 3.2, dt);
    // La caméra s'approche quand on regarde dans la malle.
    this.lookIn = damp(this.lookIn, this.gameplay.bagOpen ? 1 : this.gameplay.study && !this.gameplay.study.wide ? 0.62 : 0, this.gameplay.study ? 1.6 : 5, dt);
    const distance = lerp((7.5 + orbit.zoom * 23) * (this.camera.aspect < 1 ? 1.15 : 1), 11.5, this.lookIn);
    // Vue assez plongeante : tout l'écran montre du sol où l'on peut viser.
    const pitch = clamp(slope(orbit.zoom) + orbit.rise, PITCH_MIN, PITCH_MAX);
    this.eye.set(
      orbit.focus.x + sin * Math.cos(pitch) * distance,
      orbit.focus.y + Math.sin(pitch) * distance,
      orbit.focus.z + cos * Math.cos(pitch) * distance,
    );
    this.eye.y = Math.max(this.eye.y, this.world.groundAt(this.eye.x, this.eye.z) + 1);
    this.gazeAt.set(orbit.focus.x, orbit.focus.y - 0.1 + this.lookIn * 2.4, orbit.focus.z);
    this.contemplate(dt);
    this.stage(dt);
    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.gazeAt);
    this.world.flora.refresh(this.gameplay.progress.eco, this.camera, orbit.focus);

    this.veil(dt, hover?.kind === 'target' && hover.target.unknown ? hover.target.at : null);
    atmosphere.uTime.value = this.time;
    atmosphere.uFocus.value.copy(orbit.focus);
    atmosphere.uPlayer.value.copy(player.position);
    atmosphere.uCompanion.value.copy(companion.position);
    atmosphere.uCam.value.copy(this.camera.position);
    const mood = this.cycle.update(this.hour, orbit.focus, { ...this.weather.now, flash: this.weather.flash });
    this.climate.update(dt, player.position, this.cycle.light, this.gameplay.progress.ponds);
    this.world.animate(dt, player.position);
    this.world.grass.follow(this.camera.position, orbit.focus);
    this.pipeline.outline.scene = this.world.flora.silhouette;
    this.pipeline.outline.power = this.gameplay.outlined;
    this.pipeline.exposure = mood.exposure;
    this.pipeline.bloom = mood.bloom;
    if (this.pipeline.modern) {
      const { modern } = this.pipeline;
      modern.sun.copy(atmosphere.uSunDir.value);
      // Des rayons presque blancs : c'est le contraste avec l'ombre bleue qui réchauffe, pas un filtre jaune.
      const c = modern.tint.copy(atmosphere.uSunColor.value), pale = (c.r + c.g + c.b) / 3;
      c.lerp(new THREE.Color(pale, pale * 0.97, pale * 0.9), 0.35);
      this.pipeline.lightTint.setRGB(1.0, 1.0, 0.97);
      this.pipeline.shadowTint.setRGB(0.86, 0.96, 1.12);
      modern.shaft = (0.3 + atmosphere.uShaft.value * 0.75) * (1 - mood.night * 0.55) * (1 - atmosphere.uCover.value * 0.85) * 0.36;
      this.pipeline.exposure = mood.exposure * 1.26;
    }
    const { frost } = this.gameplay;
    this.frost.style.opacity = frost.toFixed(2);
    this.frost.style.setProperty('--full', Math.max(0, frost * 4 - 3).toFixed(2));
    this.audio.calm = !this.gameplay.frozen;
    if ((this.listening -= dt) <= 0) {
      this.listening = 1;
      this.audio.chorus = chorusOf(this.gameplay.progress.eco, player.position);
    }
    this.audio.update(dt, this.time, mood.night, this.world.sleeper.attention, { rain: this.weather.now.rain, wind: this.weather.now.wind + atmosphere.uDust.value * 1.9 + atmosphere.uSnow.value * 2.4 });
  }

  /** Brouille à l'écran la plante inconnue qu'on regarde ; dessiner lève le voile peu à peu. */
  private veil(dt: number, pointed: THREE.Vector3 | null) {
    const { study, target } = this.gameplay;
    const at = this.gameplay.scope ? null : study?.at ?? pointed ?? (target?.unknown ? target.at : null);
    const { veil } = this.pipeline;
    this.pipeline.time = this.time;
    veil.power = damp(veil.power, at ? (study ? 1 - study.clarity : 1) : 0, study || this.gameplay.scope ? 12 : 6, dt);
    if (at) this.veiled.copy(at);
    if (veil.power < 0.004) return;
    this.camera.updateMatrixWorld();
    const p = this.veiled.clone();
    p.y += 0.42;
    const top = p.clone().addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion), 1.05).project(this.camera);
    p.project(this.camera);
    veil.x = p.x * 0.5 + 0.5;
    veil.y = p.y * 0.5 + 0.5;
    veil.radius = Math.abs(top.y - p.y) * 0.5;
  }

  /** Pendant une décision : la caméra descend tout près de la plante dont on parle. */
  private closeUp(dt: number) {
    const spot = this.gameplay.talk?.focus;
    this.near = damp(this.near, spot ? 1 : 0, spot ? 2.4 : 3, dt);
    if (spot && this.nearSpot !== spot) this.nearTurn = this.clearest(spot);
    this.nearSpot = spot ?? null;
    if (spot) this.nearAt.copy(spot);
    const k = smoothstep(0, 1, this.near);
    if (k < 0.002) return;
    const narrow = this.camera.aspect < 1, turn = this.nearTurn, back = narrow ? 5.6 : 6.4, at = this.nearAt;
    const eye = new THREE.Vector3(at.x + Math.sin(turn) * back, at.y + 2.3, at.z + Math.cos(turn) * back);
    eye.y = Math.max(eye.y, this.world.groundAt(eye.x, eye.z) + 0.9);
    this.eye.lerp(eye, k);
    // Un peu sous la plante : elle reste au-dessus du texte.
    this.gazeAt.lerp(new THREE.Vector3(at.x, at.y - (narrow ? 0.5 : 0.1), at.z), k);
  }

  /** Côté d'où rien ne cache la plante : ni le personnage, ni la malle, ni une touffe. */
  private clearest(spot: THREE.Vector3): number {
    const { eco } = this.gameplay.progress, tall = eco.plants.filter((p) => p.g > 0.5 && Math.hypot(p.x - spot.x, p.z - spot.z) > 0.1 && Math.hypot(p.x - spot.x, p.z - spot.z) < 5.5);
    const inWay = [{ x: this.player.position.x, z: this.player.position.z, r: 0.75 }, { x: this.companion.position.x, z: this.companion.position.z, r: 1.05 }, ...tall.map((p) => ({ x: p.x, z: p.z, r: isTree(p.kind as Species) ? 1.1 : 0.55 }))];
    let best = this.orbit.turn, least = Infinity;
    for (let i = 0; i < 24; i++) {
      const turn = this.orbit.turn + (i / 24) * Math.PI * 2, dx = Math.sin(turn), dz = Math.cos(turn);
      let cost = (1 - Math.cos(turn - this.orbit.turn)) * 0.3;
      for (const o of inWay) {
        const along = (o.x - spot.x) * dx + (o.z - spot.z) * dz, aside = Math.abs((o.x - spot.x) * dz - (o.z - spot.z) * dx);
        if (along > 0 && aside < o.r) cost += 1 + (o.r - aside) * 2;
      }
      if (cost < least) {
        least = cost;
        best = turn;
      }
    }
    return best;
  }

  /** Quand le géant parle : la caméra passe derrière le personnage et lève les yeux vers lui. */
  private stage(dt: number) {
    this.closeUp(dt);
    const { cinema } = this.gameplay, p = this.player.position, { face } = this.world.speaker;
    this.cine = damp(this.cine, cinema ? 1 : 0, cinema ? 1.5 : 1.9, dt);
    const k = smoothstep(0, 1, this.cine);
    if (k < 0.002) return;
    const narrow = this.camera.aspect < 1, away = new THREE.Vector3(p.x - face.x, 0, p.z - face.z);
    // De loin, on se rapproche de lui en pensée : le cadre reste le même.
    const gap = clamp(away.length(), 5, 7.5);
    away.normalize();
    const back = gap + (narrow ? 7.5 : 5.6), side = narrow ? 0.6 : 2.1, sway = Math.sin(this.time * 0.35) * 0.12;
    const eye = new THREE.Vector3(face.x + away.x * back + away.z * (side + sway), 0, face.z + away.z * back - away.x * (side + sway));
    eye.y = Math.max(this.world.groundAt(eye.x, eye.z) + 0.9, p.y + 1.5 + sway * 0.4);
    const aim = new THREE.Vector3(face.x + away.x * 2.2, lerp(p.y, face.y, 0.42), face.z + away.z * 2.2);
    this.eye.lerp(eye, k);
    this.gazeAt.lerp(aim, k);
    const fov = lerp(this.camera.fov, narrow ? 58 : 44, k);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.pipeline.tilt = lerp(this.pipeline.tilt, 0.15, k);
  }

  /** Une nouvelle bulle : il remue lourdement, et ses lampes montent. */
  giantStirs() {
    this.audio.heave();
    this.world.speaker.surge = 1;
  }

  /** Va jusqu'au géant pour lui parler. */
  approachGiant() {
    this.mouse.approachGiant();
  }

  /** Où flotte le signe du géant, à l'écran (0 à 1), ou null s'il n'attend rien. */
  callOnScreen() {
    if (!this.gameplay.calling) return null;
    const p = this.world.sleeper.face.clone();
    p.y += 1.7;
    p.project(this.camera);
    const behind = p.z > 1;
    return { x: clamp(behind ? 0.5 - p.x * 0.5 : p.x * 0.5 + 0.5, 0.06, 0.94), y: behind ? 0.9 : clamp(0.5 - p.y * 0.5, 0.1, 0.9) };
  }

  /**
   * Assis, la caméra descend sur l'épaule du personnage. Tant qu'il regarde, il se tourne avec elle ;
   * dès qu'il peint, il garde la pose et la caméra tourne librement autour de lui.
   */
  private contemplate(dt: number) {
    const { player, companion, orbit, input } = this, sitting = player.sitting && !this.gameplay.cinema, { scope } = this.gameplay;
    this.rest = damp(this.rest, sitting ? 1 : 0, sitting ? 1.7 : 2.6, dt);
    const { seated, facing } = this.gameplay, posing = facing !== null || seated === 'peint' || seated === 'fini' || seated === 'bricole';
    if (posing && !this.posing) {
      // La caméra s'écarte d'elle-même pour montrer la page ; la souris garde la main.
      this.pose = facing ?? orbit.turn + Math.PI;
      // Devant une plante, la vue vient d'abord se placer derrière lui.
      const gap = this.pose - Math.PI - orbit.turn;
      const up = this.gameplay.looksUp, aside = up ? 0.46 : facing === null ? 0.72 : 1;
      this.nudge = aside + Math.atan2(Math.sin(gap), Math.cos(gap));
      this.dip = facing === null ? 0.23 : up ? 0.14 : 0.4;
    }
    this.posing = posing;
    this.around = damp(this.around, posing ? 1 : 0, 1.8, dt);
    if (posing) {
      const step = this.nudge * (1 - Math.exp(-1.8 * dt));
      this.nudge -= step;
      orbit.turn += step;
      const down = this.dip * (1 - Math.exp(-1.8 * dt));
      this.dip -= down;
      this.lift -= down;
    }
    const view = orbit.turn + Math.PI, gaze = posing ? this.pose : view;
    if (sitting) {
      player.lookTo(gaze);
      this.gameplay.outlook = gaze;
      // La malle reste où elle s'est installée, tournée comme lui au moment de s'asseoir : la vue peut tourner, pas elle.
      const side = player.seatTurn;
      this.lift = clamp(this.lift + input.look.tilt, posing ? -0.9 : -0.35, 0.5);
      // Elle s'installe à sa gauche.
      const across = 1.25, ahead = posing ? -0.25 : 0.55;
      // Au réveil, elle attend dans la clairière, à côté des doigts du géant et non au travers.
      if (this.gameplay.progress.intro === 'reveil') companion.seatSpot = { ...this.world.sleeper.beside, look: Math.atan2(player.position.x - companion.position.x, player.position.z - companion.position.z) };
      else companion.seatSpot = { x: player.position.x + Math.cos(side) * across + Math.sin(side) * ahead, z: player.position.z - Math.sin(side) * across + Math.cos(side) * ahead, look: side };
    } else {
      this.gameplay.outlook = null;
      companion.seatSpot = null;
      if (this.rest < 0.05) {
        this.lift = -0.08;
        this.stepBack = 0;
      }
    }
    const k = smoothstep(0, 1, this.rest), p = player.position;
    if (k > 0.001) {
      const fx = Math.sin(view), fz = Math.cos(view), breath = Math.sin(this.time * 0.8) * 0.012;
      const back = lerp(1.3, 1.4, this.around) * (this.camera.aspect < 1 ? 1.25 : 1) + this.stepBack * 2.4, upright = this.camera.aspect < 1 ? 0.45 : 1, side = lerp(0.95, 0.6, this.around) * upright;
      // En tournant autour de lui, baisser les yeux fait aussi monter la caméra.
      const height = lerp(1.5, 1.82 + clamp(-0.25 - this.lift, 0, 1) * 1.2, this.around) + this.stepBack * 0.5;
      const seat = new THREE.Vector3(p.x - fx * back - fz * side, p.y + height + breath, p.z - fz * back + fx * side);
      // La malle ne bouge pas : si la vue passe derrière sa lanterne, on se rapproche de l'épaule pour qu'elle reste dans le dos.
      const ahead = (companion.position.x - seat.x) * fx + (companion.position.z - seat.z) * fz, aside = (companion.position.x - seat.x) * -fz + (companion.position.z - seat.z) * fx;
      const crowd = sitting ? smoothstep(-0.7, -0.1, ahead) * (1 - smoothstep(1.5, 2.1, ahead)) * (1 - smoothstep(0.75, 1.25, Math.abs(aside))) : 0;
      this.crowd = damp(this.crowd, crowd, 4, dt);
      if (this.crowd > 0.001) seat.set(lerp(seat.x, p.x - fx * 0.35 - fz * 0.55, this.crowd), seat.y + this.crowd * 0.08, lerp(seat.z, p.z - fz * 0.35 + fx * 0.55, this.crowd));
      seat.y = Math.max(seat.y, this.world.groundAt(seat.x, seat.z) + 0.7);
      this.eye.lerp(seat, k);
      this.gazeAt.lerp(new THREE.Vector3(seat.x + fx * 20, seat.y + Math.tan(this.lift) * 20 + breath * 8, seat.z + fz * 20), k);
    }
    // Un verre devant l'œil : longue-vue pour le lointain, loupe pour le tout petit.
    this.spy = damp(this.spy, scope ? 1 : 0, scope ? 4.5 : 6, dt);
    if (scope) {
      const { glass } = this, look = new THREE.Vector3(Math.sin(scope.yaw) * Math.cos(scope.pitch), Math.sin(scope.pitch), Math.cos(scope.yaw) * Math.cos(scope.pitch));
      const shake = 1 - scope.zoom * 0.55;
      if (scope.tool === 'loupe') {
        const near = lerp(1.5, 0.68, scope.zoom);
        glass.to.copy(scope.subject && scope.zoom > 0.45 ? scope.subject.position : scope.at);
        glass.eye.copy(glass.to).addScaledVector(look, -near);
        glass.eye.y = Math.max(glass.eye.y, this.world.groundAt(glass.eye.x, glass.eye.z) + 0.12);
        glass.fov = lerp(30, 19, scope.zoom);
      } else {
        // Le bras n'est jamais tout à fait immobile.
        glass.eye.copy(p).setY(p.y + 1.45);
        look.x += Math.sin(this.time * 1.3) * 0.0035 * shake;
        look.y += Math.sin(this.time * 1.7) * 0.003 * shake;
        glass.to.copy(glass.eye).addScaledVector(look, 20);
        glass.fov = lerp(26, 3.6, Math.pow(scope.zoom, 0.7));
      }
    }
    if (this.spy > 0.002) {
      const s = Math.min(1, this.spy * 1.6);
      this.eye.lerp(this.glass.eye, s);
      this.gazeAt.lerp(this.glass.to, s);
    }
    this.pipeline.lens.set(Math.min(1, this.spy * 1.4), 0.42 * Math.min(1, this.camera.aspect), scope?.tool === 'loupe' ? 0.34 : 0.14);
    const base = this.camera.aspect < 1 ? 46 : 32;
    const fov = lerp(lerp(base, this.camera.aspect < 1 ? 66 : 52, k), this.glass.fov, this.spy);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    player.group.visible = this.spy < 0.35;
    this.pipeline.tilt = lerp(0.85, 0, Math.max(k, this.spy));
    atmosphere.uRest.value = Math.max(k, this.spy);
  }

  /** Force de la vue à la longue-vue, pour le masque rond de l'interface. */
  get spyglass() {
    return this.spy;
  }

  /** L'appui maintenu prélèverait ou poserait-il quelque chose ici ? */
  get holdable() {
    return this.mouse.ringed;
  }

  /** Texte de l'action sous le curseur, vide s'il n'y a rien à faire. */
  get label() {
    return this.gameplay.reading || this.input.pointer.turning || this.spy > 0.1 ? '' : this.mouse.label;
  }

  /** Peint ce que le personnage a sous les yeux ; ce qui a disparu reste au crayon. */
  private paintLandscape() {
    const w = 640, h = 600, canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d', { willReadFrequently: true })!;
    // La vue du personnage : ses yeux, sans lui ni son compagnon dans le cadre.
    const { camera, player, companion } = this;
    const keep = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov };
    // Assis, son corps ne tourne plus avec la vue : on peint ce que le joueur regarde.
    const gaze = this.gameplay.outlook ?? player.heading, p0 = player.position;
    camera.position.set(p0.x + Math.sin(gaze) * 0.3, p0.y + 1.25, p0.z + Math.cos(gaze) * 0.3);
    camera.lookAt(p0.x + Math.sin(gaze) * 20, p0.y + 2.6, p0.z + Math.cos(gaze) * 20);
    camera.fov = 58;
    camera.updateProjectionMatrix();
    atmosphere.uCam.value.copy(camera.position);
    player.group.visible = companion.group.visible = false;
    this.world.flora.refresh(this.gameplay.progress.eco, camera, player.position, true);
    this.pipeline.outline.power = 0;
    this.pipeline.render(this.scene, camera);
    const from = this.canvas, scale = Math.max(w / from.width, h / from.height);
    const sw = w / scale, sh = h / scale, sx = (from.width - sw) / 2, sy = (from.height - sh) / 2;
    c.imageSmoothingQuality = 'high';
    c.drawImage(from, sx, sy, sw, sh, 0, 0, w, h);
    const { gameplay } = this;
    const painted = paintScene(c.getImageData(0, 0, w, h).data, w, h, 17 + gameplay.progress.day, gameplay.life);
    c.putImageData(painted, 0, 0);

    player.group.visible = companion.group.visible = true;
    camera.position.copy(keep.position);
    camera.quaternion.copy(keep.quaternion);
    camera.fov = keep.fov;
    camera.updateProjectionMatrix();
    atmosphere.uCam.value.copy(camera.position);
    this.world.flora.refresh(this.gameplay.progress.eco, camera, player.position, true);
    this.pipeline.render(this.scene, camera);

    const hour = this.hour, sky = SKIES[this.weather.current].label;
    const done = () => {
      // Réduite pour la sauvegarde : une centaine de kilo-octets par page.
      const small = document.createElement('canvas');
      small.width = 480;
      small.height = 450;
      const s = small.getContext('2d')!;
      s.imageSmoothingQuality = 'high';
      s.drawImage(canvas, 0, 0, 480, 450);
      small.toBlob((image) => image && gameplay.receivePainting(image, hour, sky), 'image/webp', 0.7);
    };
    gameplay.wantsPainting = false;
    done();
  }

  /** Ce qu'on regarde pour dessiner. */
  modelOf(subject: Subject): string {
    return isAnimal(subject) ? this.drawAnimal(subject) : this.drawPlant(subject).color;
  }

  drawAnimal(animal: Animal) {
    return this.plateOf(animal).color;
  }

  private plateOf(animal: Animal) {
    let plate = this.animals.get(animal);
    if (!plate) this.animals.set(animal, (plate = drawAnimal(this.renderer, animal)));
    return plate;
  }

  /** Dessins de l'herbier, faits à la première ouverture de la page. */
  drawPlant(species: Species | Tree) {
    let plate = this.plates.get(species);
    if (!plate) this.plates.set(species, (plate = isTree(species) ? drawTree(this.renderer, species) : drawPlant(this.renderer, species)));
    return plate;
  }

  private frame = 0;

  render() {
    // L'ombre portée est le second plus gros travail de la carte graphique : on peut la refaire moins souvent.
    this.renderer.shadowMap.needsUpdate = this.frame++ % STEPS[this.steady.level].shadows === 0;
    this.renderer.info.reset();
    this.pipeline.render(this.scene, this.camera);
    // La première image est là : le reste du monde se prépare pendant qu'on la regarde.
    if (this.frame === 1) void this.pipeline.prepare(this.scene, this.camera);
    const { triangles, calls } = this.renderer.info.render;
    this.meter.load = { triangles, calls };
    // Juste après le rendu, l'image est encore lisible dans le canvas.
    if (this.gameplay.wantsPainting) this.paintLandscape();
  }

  /** Écriteau au-dessus d'un endroit à rejoindre : place à l'écran (0 à 1), et s'il est hors champ. */
  placeSign(): { x: number; y: number; away: boolean; text: string } | null {
    const { sailSpot, clueSpot } = this.gameplay, spot = sailSpot ?? clueSpot?.at;
    if (!spot) return null;
    const p = spot.clone().setY(spot.y + 1.9).project(this.camera), behind = p.z > 1;
    const x = behind ? 0.5 - p.x * 0.5 : p.x * 0.5 + 0.5, y = behind ? 1 : 0.5 - p.y * 0.5;
    const inX = clamp(x, 0.1, 0.9), inY = clamp(y, 0.12, 0.9);
    const away = Math.hypot(inX - x, inY - y) > 0.02;
    // Hors champ, l'aquarelle ne donne sa direction qu'un moment.
    if (away && !sailSpot && !clueSpot!.fresh) return null;
    return { x: inX, y: inY, away, text: sailSpot ? (away ? 'La voile, par ici' : 'Tendre la voile ici') : clueSpot!.text };
  }

  /** Où est l'ami, à l'écran (0 à 1) : sa tête, ou le bord de l'écran le plus proche s'il est hors champ. */
  friendSign(): { x: number; y: number; away: boolean; silent: boolean } | null {
    const friend = this.stroll?.friend;
    if (!friend?.here) return null;
    const { position } = friend.body, p = position.clone().setY(position.y + 1.9).project(this.camera), behind = p.z > 1;
    const x = behind ? 0.5 - p.x * 0.5 : p.x * 0.5 + 0.5, y = behind ? 1 : 0.5 - p.y * 0.5;
    const inX = clamp(x, 0.08, 0.92), inY = clamp(y, 0.12, 0.9), away = Math.hypot(inX - x, inY - y) > 0.03;
    return away || friend.silent ? { x: inX, y: inY, away, silent: friend.silent } : null;
  }

  /** Bulles au-dessus de ce qu'on a de quoi réparer, à l'écran seulement. */
  mendSigns(): { key: string; items: readonly Item[]; x: number; y: number }[] {
    return this.gameplay.mendable.flatMap(({ key, at, items }) => {
      const p = at.project(this.camera), x = p.x * 0.5 + 0.5, y = 0.5 - p.y * 0.5;
      return p.z > 1 || x < 0.02 || x > 0.98 || y < 0.04 || y > 1 ? [] : [{ key, items, x, y: Math.max(y, 0.14) }];
    });
  }

  /** Où en était la partie, en une ligne : sert au journal des erreurs. */
  summary() {
    const { gameplay } = this, { x, z } = this.player.position;
    return `jour ${gameplay.progress.day}, ${this.hour.toFixed(1)} h, (${x.toFixed(1)}, ${z.toFixed(1)}), ${gameplay.progress.intro}, ${gameplay.seated}, buttes ${gameplay.progress.beds.length}, cible ${gameplay.pointed?.key ?? gameplay.target?.key ?? 'aucune'}`;
  }

  /** Ce que fait chaque bouton de la souris. Glisser tourne toujours la vue. */
  get clicks(): Clicks {
    return this.mouse.clicks;
  }

  set clicks(mode: Clicks) {
    this.mouse.clicks = mode;
    this.input.holdButton = mode === 'inverse' ? 2 : 0;
  }

  /** Photographie de l'état actuel, prête à être sauvegardée. */
  snapshot(): GameData {
    const { x, z } = this.player.position;
    return { ...this.data, hour: this.hour, player: { x, z }, progress: slim(this.gameplay.progress) };
  }

  /** Dessus de la malle à l'écran, de 0 à 1. */
  companionOnScreen() {
    const p = ((this.gameplay.bagOpen && this.gameplay.bagAnchor) || this.companion.position).clone();
    p.y += 1.45;
    p.project(this.camera);
    const row = (q: THREE.Vector3, up: number) => 0.5 - q.clone().setY(q.y + up).project(this.camera).y * 0.5;
    const seated = this.player.sitting;
    // Dans notre dos : sa voix vient du bas de l'écran, de son côté.
    if (p.z > 1) return { x: p.x > 0 ? 0 : 1, y: 0.82, foot: 0, player: 1 };
    return { x: p.x * 0.5 + 0.5, y: 0.5 - p.y * 0.5, foot: seated ? 0 : row(this.companion.position, 0), player: seated ? 1 : row(this.player.position, 0) };
  }

  /** Position à l'écran (0 à 1) de ce avec quoi on peut agir, ou null. */
  hint(): { x: number; y: number; pad: boolean } | null {
    const { target, progress } = this.gameplay;
    if (!target || progress.learned >= 3 || this.player.busy || this.input.usingMouse) return null;
    const p = target.at.clone().setY(target.at.y + 1.15).project(this.camera);
    return { x: p.x * 0.5 + 0.5, y: 0.5 - p.y * 0.5, pad: this.input.usingPad };
  }

  /** Outils de vérification : placer la scène sans jouer. */
  debugPlace(x: number, z: number, turn = this.orbit.turn, zoom = this.orbit.zoom) {
    this.player.place(x, z);
    this.companion.place(this.player.position);
    this.orbit.focus.copy(this.player.position);
    this.orbit.turn = turn;
    this.orbit.zoom = this.orbit.zoomTo = zoom;
  }
}
