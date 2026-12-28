import { clamp, damp } from '@shared/math';
import { Chorus, SILENCE } from './gameplay/chorus';
import { Music } from './music';

/** Ambiance sonore entièrement synthétisée : vent, oiseaux, grillons, pas, métal et bois. */
export class Audio {
  enabled = true;
  /** Volume de l'ambiance, de 0 à 1. */
  ambience = 1;
  /** Volume de la musique, de 0 à 1 : elle a sa propre sortie. */
  tune = 0.6;
  music?: Music;
  /** La partie a commencé pour de bon : une musique peut passer. */
  calm = false;
  private ctx?: AudioContext;
  private master?: GainNode;
  private wind?: GainNode;
  private crickets?: GainNode;
  private hum?: GainNode;
  private rain?: GainNode;
  private haze?: GainNode;
  private brook?: GainNode;
  private roll?: GainNode;
  private rollTone?: BiquadFilterNode;
  private rollBeat?: OscillatorNode;
  /** Eau qui coule tout près, de 0 à 1. */
  stream = 0;
  /** La roue du personnage sur la terre, de 0 (à l'arrêt) à 1. */
  wheel = 0;
  private level = { wind: 0, crickets: 0, hum: 0 };
  private nextBird = 2;
  /** Dernier mouvement du géant : il s'efface si le suivant commence. */
  private weight?: GainNode;
  private grit?: AudioBuffer;

  /** Ce que la nature a à dire ici : rien au début, puis de plus en plus. */
  chorus: Chorus = SILENCE;
  private nextLeaf = 6;
  /** Il dort encore : rien qu'un peu de vent et quelques feuilles. */
  asleep = false;
  private hush = 1;

  private halted = false;
  /** Pause : tout se tait d'un coup, et reprend où on en était. */
  halt(yes: boolean) {
    this.halted = yes;
    if (this.ctx) void (yes ? this.ctx.suspend() : this.ctx.resume());
  }

  /** Les navigateurs n'autorisent le son qu'après une action du joueur. */
  start() {
    if (this.halted) return;
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      const ctx = (this.ctx = new AudioContext());
      this.master = gain(ctx, 0, ctx.destination);

      const noise = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
      const samples = buffer.getChannelData(0);
      let brown = 0;
      for (let i = 0; i < samples.length; i++) {
        brown = (brown + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        samples[i] = brown * 3.2;
      }
      noise.buffer = buffer;
      this.grit = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const grit = this.grit.getChannelData(0);
      for (let i = 0; i < grit.length; i++) grit[i] = Math.random() * 2 - 1;
      this.music = new Music(ctx, this.grit);
      noise.loop = true;
      const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 420, Q: 0.6 });
      this.wind = gain(ctx, 0, this.master);
      noise.connect(band).connect(this.wind);
      noise.start();

      this.crickets = gain(ctx, 0, this.master);
      for (const [pitch, rhythm] of [[4300, 17], [4720, 21]]) {
        const pulse = gain(ctx, 0, this.crickets);
        oscillator(ctx, 'sine', pitch).connect(pulse);
        const beat = gain(ctx, 0.5, pulse.gain);
        oscillator(ctx, 'sine', rhythm).connect(beat);
      }

      this.rain = gain(ctx, 0, this.master);
      const shower = new AudioBufferSourceNode(ctx, { buffer: this.grit, loop: true });
      shower.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 2600, Q: 0.35 })).connect(this.rain);
      shower.start();

      // Filet d'eau : deux bandes étroites qui ondulent l'une contre l'autre.
      this.brook = gain(ctx, 0, this.master);
      for (const [pitch, wave, rate] of [[720, 3.1, 0.8], [1500, 4.7, 1.1]]) {
        const drip = new AudioBufferSourceNode(ctx, { buffer: this.grit, loop: true, playbackRate: rate }), band2 = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: pitch, Q: 3.2 });
        oscillator(ctx, 'sine', wave).connect(gain(ctx, pitch * 0.22, band2.frequency));
        drip.connect(band2).connect(this.brook);
        drip.start();
      }

      // Roulement feutré : un souffle grave, haché par les petites aspérités du sol.
      this.roll = gain(ctx, 0, this.master);
      const tread = new AudioBufferSourceNode(ctx, { buffer: this.grit, loop: true, playbackRate: 0.62 }), bumps = gain(ctx, 0.75, this.roll);
      this.rollTone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 240, Q: 1.2 });
      this.rollBeat = oscillator(ctx, 'triangle', 5);
      this.rollBeat.connect(gain(ctx, 0.25, bumps.gain));
      tread.connect(this.rollTone).connect(bumps);
      tread.start();

      this.haze = gain(ctx, 0, this.master);
      const breath = new AudioBufferSourceNode(ctx, { buffer: this.grit, loop: true, playbackRate: 0.5 });
      breath.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 190, Q: 4 })).connect(this.haze);
      breath.start();

      this.hum = gain(ctx, 0, this.master);
      for (const pitch of [55, 82.6, 110.4]) oscillator(ctx, 'triangle', pitch).connect(this.hum);
    } catch {
      this.ctx = undefined; // Pas de son disponible : le jeu continue.
    }
  }

  update(dt: number, time: number, night: number, attention: number, sky: { wind: number; rain: number }) {
    if (!this.ctx || !this.master) return;
    const gust = 0.5 + 0.5 * Math.sin(time * 0.23) * Math.sin(time * 0.11 + 2);
    this.level.wind = damp(this.level.wind, (0.12 + gust * 0.22) * (0.4 + sky.wind * 0.7), 1, dt);
    this.level.crickets = damp(this.level.crickets, night * 0.011 * (1 - sky.rain) * this.chorus.insects, 0.5, dt);
    this.level.hum = damp(this.level.hum, attention * 0.05, 1, dt);
    this.master.gain.value = damp(this.master.gain.value, this.enabled ? 0.8 * this.ambience : 0, 4, dt);
    if (this.music) {
      this.music.volume = this.tune;
      this.music.update(dt, this.calm && sky.rain < 0.8, this.enabled);
    }
    // Au réveil, le vent forcit et le reste revient peu à peu.
    this.hush = damp(this.hush, this.asleep ? 0 : 1, this.asleep ? 40 : 0.45, dt);
    this.wind!.gain.value = this.level.wind * (0.5 + this.hush * 0.5);
    this.crickets!.gain.value = this.level.crickets * this.hush;
    this.rain!.gain.value = sky.rain * 0.075 * this.hush;
    this.hum!.gain.value = this.level.hum * this.hush;
    this.roll!.gain.value = damp(this.roll!.gain.value, this.wheel * 0.16, 9, dt);
    this.rollTone!.frequency.value = 200 + this.wheel * 420;
    this.rollBeat!.frequency.value = 3 + this.wheel * 11;
    this.brook!.gain.value = damp(this.brook!.gain.value, this.stream * 0.085 * this.hush, 2, dt);
    if (time > this.nextBird) {
      const { birds } = this.chorus;
      // Un seul oiseau se tait longtemps ; un bosquet ne s'arrête guère.
      this.nextBird = time + (2.5 + Math.random() * 7) / (birds ? Math.max(0.12, birds) : 1);
      if (birds > 0 && night < 0.4 && sky.rain < 0.1 && this.hush > 0.6) this.bird();
    }
    if (time > this.nextLeaf && !this.asleep) {
      const { leaves } = this.chorus;
      this.nextLeaf = time + (7 + Math.random() * 9) / (0.6 + leaves * 0.9);
      if (leaves > 0.02) this.leaves(leaves * (0.6 + gust * 0.5));
    }
  }

  /** Le géant respire, une seule fois par bulle. Jamais une voix. */
  heave() {
    if (!this.ctx || !this.master || !this.enabled || !this.grit) return;
    this.weight?.gain.cancelScheduledValues(this.ctx.currentTime);
    this.weight?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    this.weight = gain(this.ctx, 1.25, this.master);
    heave(this.ctx, this.weight, this.grit);
  }

  /** Pas dans l'herbe et la terre : souffle grave et bref. */
  step(weight: number) {
    if (!this.ctx || !this.master || !this.enabled || !this.grit) return;
    const at = this.ctx.currentTime;
    const source = new AudioBufferSourceNode(this.ctx, { buffer: this.grit, playbackRate: 0.8 + Math.random() * 0.4 });
    const filter = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 500 + weight * 500 });
    const envelope = gain(this.ctx, 0, this.master);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(0.1 * weight, at + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.09 + weight * 0.07);
    source.connect(filter).connect(envelope);
    source.start(at, Math.random() * 0.5, 0.25);
    if (weight > 0.7) this.note(78, 0, 0.07, 0.07 * weight, 0.55, 'sine');
  }

  /** `distance` 0 à 1 : plus c'est loin, plus c'est tardif et sourd. */
  thunder(distance: number) {
    if (!this.ctx || !this.master || !this.enabled || !this.grit) return;
    const at = this.ctx.currentTime + 0.25 + distance * 2;
    const source = new AudioBufferSourceNode(this.ctx, { buffer: this.grit, loop: true, playbackRate: 0.35 });
    const filter = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 260 - distance * 130 });
    const envelope = gain(this.ctx, 0, this.master);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(0.55 - distance * 0.25, at + 0.06 + distance * 0.2);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + 3.2);
    source.connect(filter).connect(envelope);
    source.start(at);
    source.stop(at + 3.3);
  }

  jump() {
    this.step(0.6);
    this.note(150, 0, 0.09, 0.035, 1.5, 'sine');
  }

  pick(kind: 0 | 1 | 2) {
    const notes = [[330, 495, 660], [660, 880, 1320], [220, 330, 440]][kind];
    notes.forEach((f, i) => this.note(f, i * 0.06, 0.16, 0.05, 1, 'triangle'));
  }

  /** Métal qui résonne : `near` de 0 (loin) à 1 (tout près). */
  ping(near: number) {
    this.note(1480, 0, 0.5, 0.008 + near * 0.022, 1, 'sine');
    this.note(2217, 0.02, 0.35, 0.004 + near * 0.012, 1, 'sine');
  }

  /** Un vieux pylône qui grésille : des claquements secs, sur un ronflement très bas. `near` de 0 (loin) à 1. */
  crackle(near: number) {
    if (!this.ctx || !this.master || !this.enabled || !this.grit || near <= 0.02) return;
    const now = this.ctx.currentTime, count = 4 + Math.floor(Math.random() * 6);
    let at = now;
    for (let i = 0; i < count; i++) {
      at += 0.02 + Math.random() * 0.11;
      const length = 0.012 + Math.random() * 0.04, source = new AudioBufferSourceNode(this.ctx, { buffer: this.grit, playbackRate: 1.3 + Math.random() * 0.8 }), envelope = gain(this.ctx, 0, this.master);
      envelope.gain.setValueAtTime(0, at);
      envelope.gain.linearRampToValueAtTime(0.05 * near * near * (0.4 + Math.random() * 0.6), at + 0.004);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
      source.connect(new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: 4200 + Math.random() * 2600, Q: 0.9 })).connect(envelope);
      source.start(at, Math.random() * 0.6, length + 0.05);
    }
    this.note(100, 0, at - now + 0.12, 0.012 * near * near, 1, 'sawtooth');
  }

  /** Crayon sur le papier. */
  scratch() {
    if (!this.ctx || !this.master || !this.enabled || !this.grit) return;
    const at = this.ctx.currentTime, length = 0.05 + Math.random() * 0.12;
    const source = new AudioBufferSourceNode(this.ctx, { buffer: this.grit, playbackRate: 0.9 + Math.random() * 0.5 });
    const envelope = gain(this.ctx, 0, this.master);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(0.028, at + length * 0.3);
    envelope.gain.linearRampToValueAtTime(0, at + length);
    source.connect(new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: 3400 + Math.random() * 1500, Q: 1.4 })).connect(envelope);
    source.start(at, Math.random() * 0.6, length + 0.05);
  }

  /** Envol : quelques battements d'ailes. */
  /** Une grenrouille, au loin. */
  croak() {
    const base = 150 + Math.random() * 60;
    for (let i = 0; i < 3; i++) this.note(base, i * 0.09, 0.06, 0.012, 1.25, 'sawtooth');
  }

  /** Hou… houhou. */
  hoot() {
    for (const [at, long] of [[0, 0.5], [0.85, 0.16], [1.08, 0.55]]) this.note(312, at, long, 0.016, 0.9, 'sine');
  }

  plop(big: boolean) {
    this.note(big ? 260 : 340, 0, 0.12, 0.05, 0.4, 'sine');
    this.note(big ? 520 : 700, 0.05, 0.08, 0.02, 0.5, 'sine');
  }

  wings() {
    for (let i = 0; i < 6; i++) setTimeout(() => this.step(0.28 - i * 0.03), i * 55);
  }

  /** Souffle bref de grain filtré : base des bruits de terre et de feuilles. */
  private brush(delay: number, length: number, type: BiquadFilterType, frequency: number, volume: number, slide = 1) {
    if (!this.ctx || !this.master || !this.enabled || !this.grit) return;
    const at = this.ctx.currentTime + delay;
    const source = new AudioBufferSourceNode(this.ctx, { buffer: this.grit, playbackRate: 0.8 + Math.random() * 0.4 });
    const filter = new BiquadFilterNode(this.ctx, { type, frequency, Q: 0.8 }), envelope = gain(this.ctx, 0, this.master);
    filter.frequency.setValueAtTime(frequency, at);
    filter.frequency.exponentialRampToValueAtTime(frequency * slide, at + length);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(volume, at + length * 0.4);
    envelope.gain.linearRampToValueAtTime(0, at + length);
    source.connect(filter).connect(envelope);
    source.start(at, Math.random() * 0.5, length + 0.05);
  }

  /** Planter : on gratte la terre, on la ramène, deux petites tapes. */
  plant() {
    for (let i = 0; i < 3; i++) this.brush(i * 0.13, 0.12 + Math.random() * 0.04, 'lowpass', 1500 - i * 250, 0.16, 0.6);
    for (const delay of [0.48, 0.64]) {
      this.brush(delay, 0.08, 'lowpass', 420, 0.3, 0.6);
      this.note(92, delay, 0.08, 0.06, 0.6, 'sine');
    }
  }

  /** Cueillir : « frout, frout ». */
  pluck() {
    this.brush(0, 0.15, 'bandpass', 2100, 0.17, 1.7);
    this.brush(0.19, 0.18, 'bandpass', 2600, 0.14, 1.6);
  }

  /** Feuillage secoué : une bouffée de bruissements qui s'éteint. */
  rustle(strength = 1) {
    if (!this.ctx || !this.master || !this.enabled || !this.grit) return;
    const at = this.ctx.currentTime;
    for (let i = 0; i < 9; i++) {
      const start = at + i * 0.085 + Math.random() * 0.05, length = 0.1 + Math.random() * 0.14;
      const source = new AudioBufferSourceNode(this.ctx, { buffer: this.grit, playbackRate: 0.8 + Math.random() * 0.6 });
      const envelope = gain(this.ctx, 0, this.master);
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(0.075 * strength * Math.exp(-i * 0.3), start + length * 0.35);
      envelope.gain.linearRampToValueAtTime(0, start + length);
      source.connect(new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: 2300 + Math.random() * 2200, Q: 0.6 })).connect(envelope);
      source.start(start, Math.random() * 0.5, length + 0.05);
    }
  }

  /** Un souffle dans les feuilles : il monte, frissonne, et s'éteint. `many` : de deux ou trois feuilles à tout un feuillage. */
  leaves(many = 0.1) {
    if (!this.ctx || !this.master || !this.enabled || !this.grit) return;
    const at = this.ctx.currentTime + 0.15, long = 2.6 + Math.random() * 0.8;
    const source = new AudioBufferSourceNode(this.ctx, { buffer: this.grit, loop: true, playbackRate: 0.9 });
    const tone = new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: 2300, Q: 0.5 }), swell = gain(this.ctx, 0, this.master);
    tone.frequency.linearRampToValueAtTime(3100, at + long * 0.4);
    tone.frequency.linearRampToValueAtTime(1900, at + long);
    swell.gain.setValueAtTime(0, at);
    swell.gain.linearRampToValueAtTime(0.004 + clamp(many) * 0.028, at + long * 0.4);
    swell.gain.linearRampToValueAtTime(0, at + long);
    source.connect(tone).connect(swell);
    source.start(at);
    source.stop(at + long + 0.05);
    // Feuille contre feuille, sans ordre.
    for (let i = 0, count = 2 + Math.round(Math.random() + clamp(many) * 15); i < count; i++) {
      const t = Math.random();
      this.brush(0.3 + t * (long - 0.7), 0.05 + Math.random() * 0.09, 'bandpass', 2400 + Math.random() * 2600, 0.055 * Math.sin((0.12 + t * 0.8) * Math.PI));
    }
  }

  /** Premier geste du joueur : le monde se remet à bruire, et la musique commence. */
  greet() {
    this.asleep = false;
    if (this.enabled && this.tune > 0) this.music?.begin();
  }

  /** Articulation qui manque d'huile. */
  creak(strength: number) {
    const low = 230 + Math.random() * 160;
    this.note(low, 0, 0.09 + Math.random() * 0.08, 0.012 + strength * 0.022, 1.5 + Math.random() * 0.5, 'sawtooth');
    this.note(low * 2.7, 0.03, 0.12, 0.006 + strength * 0.012, 0.75, 'triangle');
  }

  /** Porte de métal qui s'ouvre dans le ventre du géant. */
  hatch() {
    this.note(98, 0, 0.5, 0.09, 0.8, 'triangle');
    this.creak(1);
    this.step(1);
  }

  /** Petit coup de maillet sur du bois. */
  tap() {
    this.note(210 + Math.random() * 80, 0, 0.05, 0.05, 0.6, 'triangle');
    this.step(0.35);
  }

  /** Lame qui lève une lanière d'écorce : un raclement qui monte, et le petit clac de la fin. */
  whittle() {
    const length = 0.2 + Math.random() * 0.08;
    this.brush(0, length, 'bandpass', 900 + Math.random() * 300, 0.2, 3);
    this.brush(0.03, length * 0.8, 'highpass', 3600, 0.045, 1.3);
    this.note(520 + Math.random() * 160, length, 0.03, 0.022, 0.7, 'triangle');
  }

  /** Coup de maillet franc : le bois sonne, et chaque pièce a sa note. */
  knock() {
    const low = 165 + Math.random() * 70;
    this.note(low, 0, 0.06, 0.11, 0.62, 'triangle');
    this.note(low * 3.1, 0, 0.025, 0.035, 0.8, 'sine');
    this.brush(0, 0.04, 'bandpass', 1300, 0.16, 0.5);
  }

  /** Filasse qu'on serre : ça frotte, puis ça grince un peu. */
  cinch() {
    this.brush(0, 0.3, 'bandpass', 700 + Math.random() * 200, 0.13, 1.9);
    for (let i = 0; i < 4; i++) this.note(300 + i * 28 + Math.random() * 20, 0.1 + i * 0.05, 0.02, 0.012, 1.1, 'sawtooth');
  }

  /** Une olivis pressée : ça gicle, ça coule, et l'articulation retombe en douceur. */
  gulpOil() {
    this.brush(0, 0.16, 'bandpass', 1500, 0.12, 0.45);
    for (let i = 0; i < 4; i++) this.note(520 - i * 70, 0.12 + i * 0.09, 0.06, 0.03, 0.7, 'sine');
    this.note(300, 0.55, 0.12, 0.03, 0.6, 'triangle');
  }

  /** Bois taillé et noué. */
  craft() {
    for (let i = 0; i < 5; i++) setTimeout(() => {
      this.note(190 + Math.random() * 90, 0, 0.05, 0.07, 0.6, 'triangle');
      this.step(0.45);
    }, i * 170);
    setTimeout(() => this.pick(0), 900);
  }

  hurt() {
    this.note(620, 0, 0.09, 0.07, 0.45, 'sawtooth');
    this.step(1);
  }

  /** Souffle épais de la vapeur, à mesure qu'on s'y enfonce. */
  breathe(density: number) {
    if (this.haze) this.haze.gain.value = density * 0.09;
  }

  page() {
    for (let i = 0; i < 3; i++) setTimeout(() => this.scratch(), i * 45);
  }

  /** Papier qu'on déchire. */
  tear() {
    for (let i = 0; i < 9; i++) setTimeout(() => this.scratch(), i * 38);
  }

  /** Deux notes qui descendent : quelque chose ne va pas. */
  worry() {
    this.note(494, 0, 0.28, 0.05, 0.94, 'triangle');
    this.note(370, 0.3, 0.45, 0.05, 0.9, 'triangle');
  }

  sow() {
    this.step(0.5);
    this.note(440, 0.05, 0.12, 0.035, 0.75, 'sine');
  }

  repaired() {
    [220, 277, 330, 440, 554, 660].forEach((f, i) => this.note(f, 0.25 + i * 0.13, 0.5, 0.05, 1, 'triangle'));
  }

  private bird() {
    const base = 2100 + Math.random() * 1500, count = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < count; i++) {
      this.note(base * (1 + Math.random() * 0.25), i * 0.14 + Math.random() * 0.04, 0.09, 0.012 + Math.random() * 0.012, 0.8 + Math.random() * 0.5, 'sine');
    }
  }

  private note(frequency: number, delay: number, length: number, volume: number, bend: number, type: OscillatorType) {
    if (!this.ctx || !this.master || !this.enabled) return;
    const at = this.ctx.currentTime + delay;
    const envelope = gain(this.ctx, 0, this.master);
    const voice = new OscillatorNode(this.ctx, { type, frequency });
    voice.frequency.setValueAtTime(frequency, at);
    voice.frequency.exponentialRampToValueAtTime(frequency * bend, at + length);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(clamp(volume), at + 0.015);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + length + 0.12);
    voice.connect(envelope);
    voice.start(at);
    voice.stop(at + length + 0.15);
  }
}

function gain(ctx: AudioContext, value: number, to: AudioNode | AudioParam) {
  const node = new GainNode(ctx, { gain: value });
  node.connect(to as AudioNode);
  return node;
}

function oscillator(ctx: AudioContext, type: OscillatorType, frequency: number) {
  const node = new OscillatorNode(ctx, { type, frequency });
  node.start();
  return node;
}

/** Notes du soufflet, en hertz : tout en bas du piano, proches les unes des autres. */
const DEEP = [41.2, 46.2, 49, 55, 61.7];
let before = -1;

/**
 * Le géant respire : l'air entre, puis ressort d'un grand soufflet, porté par une note très grave.
 * Rien n'est jamais pareil deux fois : note, longueur, ampleur, et de rares bruits de métal.
 */
export function heave(ctx: BaseAudioContext, to: AudioNode, grit: AudioBuffer) {
  const at = ctx.currentTime, some = (from: number, till: number) => from + Math.random() * (till - from);
  let pick = Math.floor(Math.random() * (DEEP.length - 1));
  if (pick >= before && before >= 0) pick++;
  before = pick;
  const intake = some(0.5, 1.1), out = some(2, 3.4), size = some(0.75, 1.1);

  /** Enveloppe en cloche : monte jusqu'à `peak`, retombe à la fin. */
  const swell = (level: number, start: number, peak: number, length: number) => {
    const envelope = new GainNode(ctx, { gain: 0 });
    envelope.gain.setValueAtTime(0.0001, at + start);
    envelope.gain.linearRampToValueAtTime(level * size, at + start + peak);
    envelope.gain.setTargetAtTime(0.0001, at + start + peak, (length - peak) / 2.6);
    envelope.connect(to);
    return envelope;
  };
  const air = (type: BiquadFilterType, from: number, till: number, Q: number, level: number, start: number, peak: number, length: number) => {
    const source = new AudioBufferSourceNode(ctx, { buffer: grit, loop: true, playbackRate: some(0.4, 0.6) });
    const filter = new BiquadFilterNode(ctx, { type, frequency: from, Q });
    filter.frequency.setValueAtTime(from, at + start);
    filter.frequency.exponentialRampToValueAtTime(till, at + start + length);
    source.connect(filter).connect(swell(level, start, peak, length));
    // Un départ au hasard dans le souffle : le grain change aussi.
    source.start(at + start, Math.random());
    source.stop(at + start + length + 0.4);
  };

  // Le soufflet se remplit, doucement, puis se vide.
  air('bandpass', some(240, 320), some(480, 680), 0.8, 0.55, 0, intake * 0.8, intake);
  air('lowpass', some(520, 760), some(130, 190), 0.9, 0.62, intake, some(0.35, 0.7), out);
  air('bandpass', some(170, 230), some(100, 130), 2.5, 0.8, intake + 0.05, some(0.5, 0.9), out);

  // La note : une fondamentale très basse, et ses premières harmoniques pour les petites enceintes.
  const note = DEEP[pick], drop = some(0.88, 0.97);
  for (const [ratio, level] of [[1, 0.42], [2, 0.2], [3, 0.09], [4.02, 0.035]]) {
    const voice = new OscillatorNode(ctx, { type: 'sine', frequency: note * ratio });
    voice.frequency.setValueAtTime(note * ratio * drop, at + intake);
    voice.frequency.linearRampToValueAtTime(note * ratio, at + intake + 0.7);
    voice.frequency.linearRampToValueAtTime(note * ratio * drop, at + intake + out);
    voice.connect(swell(level, intake, some(0.5, 0.8), out));
    voice.start(at + intake);
    voice.stop(at + intake + out + 0.4);
  }

  // De temps en temps seulement : un cran qui se cale, ou la tôle qui travaille.
  const extra = Math.random();
  if (extra < 0.3) air('lowpass', some(500, 800), 150, 3, 0.5, intake + out * some(0.5, 0.8), 0.012, 0.4);
  else if (extra < 0.5) air('bandpass', some(280, 420), some(220, 280), 11, 0.55, intake + some(0.2, 0.9), 0.5, 1.4);
}
