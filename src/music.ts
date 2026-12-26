import { createRng } from '@shared/rng';

/**
 * Une petite musique qui passe de temps en temps : piano feutré, ocarina, quelques sons du dehors.
 * Tout est composé et joué sur place, donc jamais deux fois pareil. Elle vient, elle reste
 * deux ou trois minutes, puis elle s'en va, et le silence dure plus longtemps qu'elle.
 */
export interface Note { /** Secondes depuis le début. */ at: number; hz: number; long: number; loud: number; voice: 'piano' | 'ocarina' | 'goutte' | 'feuilles' }
export interface Score { notes: Note[]; length: number }

/** Battements par minute : très lent. */
export const BPM = 50;
const BEAT = 60 / BPM, BAR = BEAT * 4;
const hz = (semitones: number) => 220 * 2 ** (semitones / 12);

/** Accords en la mineur, en demi-tons depuis le la grave : basse, puis les notes qu'on égrène. */
const CHORDS: Record<string, readonly number[]> = {
  Am: [-12, 0, 3, 7, 12], F: [-16, -4, 0, 3, 8], C: [-9, 3, 7, 10, 15], G: [-14, -2, 2, 5, 10],
  Em: [-17, -5, 2, 7, 10], Dm: [-19, -7, 0, 5, 8], Am9: [-12, 0, 2, 7, 15], Fmaj: [-16, 0, 3, 7, 8],
};
const ROADS = [['Am', 'Fmaj', 'C', 'G'], ['Am', 'Em', 'F', 'C'], ['Dm', 'Am', 'F', 'Em'], ['Am9', 'F', 'C', 'Em'], ['F', 'C', 'Dm', 'Am9']];
/** Gamme de l'ocarina, grave et ronde (220 à 660 Hz) : pentatonique, aucune note ne peut blesser l'accord. */
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19];

export function compose(seed: number): Score {
  const rng = createRng(seed), notes: Note[] = [], bars = 32 + Math.floor(rng() * 3) * 4;
  const some = (a: number, b: number) => a + rng() * (b - a), one = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
  const human = () => some(-0.03, 0.05);
  const verse = one(ROADS), chorus = one(ROADS.filter((r) => r !== verse));
  // Un motif de cinq ou six notes, qui revient à peine changé : c'est lui qu'on retient.
  let degree = 4 + Math.floor(rng() * 3), beat = 0;
  const tune = Array.from({ length: 5 + Math.floor(rng() * 2) }, () => {
    const note = { degree, beat, long: one([1, 1.5, 2, 2, 3]) };
    beat += note.long;
    degree = Math.max(1, Math.min(SCALE.length - 1, degree + one([-2, -1, -1, 1, 1, 2])));
    return note;
  });
  for (let bar = 0; bar < bars; bar++) {
    const part = Math.floor(bar / 8), road = part % 3 === 2 ? chorus : verse, chord = CHORDS[road[bar % 4]], start = 1.5 + bar * BAR;
    // Au début et à la fin, presque rien : la musique entre et sort sur la pointe des pieds.
    const edge = Math.min(1, (bar + 1) / 5, (bars - bar) / 6), dense = 0.35 + edge * 0.45;
    notes.push({ at: start + human(), hz: hz(chord[0]), long: BAR * 1.2, loud: 0.5 * (0.5 + edge * 0.5), voice: 'piano' });
    for (let i = 1; i < 8; i++) {
      if (rng() > dense * (i % 2 ? 0.55 : 0.95)) continue;
      const pick = chord[1 + ((i + (bar % 2)) % (chord.length - 1))];
      notes.push({ at: start + (i * BEAT) / 2 + human(), hz: hz(pick + (rng() < 0.12 ? 12 : 0)), long: some(2.2, 4), loud: some(0.2, 0.36) * (0.55 + edge * 0.45), voice: 'piano' });
    }
    // L'ocarina chante une phrase, puis laisse passer deux ou trois mesures.
    if (bar >= 4 && bar < bars - 4 && bar % 4 === 0 && (bar % 8 === 0 || rng() < 0.45)) {
      const shift = rng() < 0.3 ? 1 : 0, cut = rng() < 0.35 ? 2 : 0;
      for (const n of tune.slice(0, tune.length - cut)) {
        const last = n === tune[tune.length - 1 - cut];
        notes.push({ at: start + n.beat * BEAT + human(), hz: hz(SCALE[Math.min(SCALE.length - 1, n.degree + shift)]), long: (last ? n.long + 1.5 : n.long) * BEAT * 0.94, loud: some(0.19, 0.26), voice: 'ocarina' });
      }
    }
    if (rng() < 0.3) notes.push({ at: start + some(0, BAR), hz: hz(one(SCALE) + 12), long: 0.7, loud: some(0.05, 0.1), voice: 'goutte' });
    if (rng() < 0.22) notes.push({ at: start + some(0, 2), hz: some(1800, 3200), long: some(3, 6), loud: some(0.03, 0.06), voice: 'feuilles' });
  }
  notes.push({ at: 1.5 + bars * BAR, hz: hz(-12), long: 7, loud: 0.3, voice: 'piano' }, { at: 1.5 + bars * BAR + 0.12, hz: hz(7), long: 6, loud: 0.16, voice: 'piano' });
  return { notes: notes.sort((a, b) => a.at - b.at), length: 1.5 + bars * BAR + 9 };
}

const node = (ctx: BaseAudioContext, value: number, to: AudioNode) => {
  const g = new GainNode(ctx, { gain: value });
  g.connect(to);
  return g;
};

/** Joue une note. Les marteaux sont feutrés, et la caisse résonne un peu. */
export function strike(ctx: BaseAudioContext, note: Note, at: number, dry: AudioNode, air: AudioBuffer) {
  const { hz: f, long, loud, voice } = note, end = at + long;
  if (voice === 'piano') {
    const out = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: Math.min(2600, 700 + f * 2.2), Q: 0.3 });
    out.connect(dry);
    // Les harmoniques aigus s'éteignent bien avant la fondamentale, et ne tombent pas tout à fait juste.
    [[1, 1, 1], [2.001, 0.42, 0.62], [3.004, 0.16, 0.42], [4.01, 0.07, 0.3], [1.003, 0.35, 0.9]].forEach(([ratio, amount, life]) => {
      const envelope = node(ctx, 0, out), osc = new OscillatorNode(ctx, { type: 'sine', frequency: f * ratio });
      envelope.gain.setValueAtTime(0, at);
      envelope.gain.linearRampToValueAtTime(loud * amount * 0.3, at + 0.012);
      envelope.gain.exponentialRampToValueAtTime(loud * amount * 0.09 + 1e-5, at + 0.35 * life + 0.1);
      envelope.gain.exponentialRampToValueAtTime(1e-5, at + long * life + 0.2);
      osc.connect(envelope);
      osc.start(at);
      osc.stop(at + long * life + 0.3);
    });
    const tap = new AudioBufferSourceNode(ctx, { buffer: air }), felt = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 420 }), touch = node(ctx, 0, dry);
    touch.gain.setValueAtTime(loud * 0.05, at);
    touch.gain.exponentialRampToValueAtTime(1e-5, at + 0.05);
    tap.connect(felt).connect(touch);
    tap.start(at, Math.random() * 0.5, 0.07);
  } else if (voice === 'ocarina') {
    const body = node(ctx, 0, dry), osc = new OscillatorNode(ctx, { type: 'sine', frequency: f }), second = new OscillatorNode(ctx, { type: 'sine', frequency: f * 2.002 });
    // Le souffle attaque un peu bas, monte, puis tremble doucement quand la note dure.
    osc.frequency.setValueAtTime(f * 0.982, at);
    osc.frequency.linearRampToValueAtTime(f, at + 0.11);
    const wobble = new OscillatorNode(ctx, { type: 'sine', frequency: 4.6 }), depth = new GainNode(ctx, { gain: 0 });
    depth.gain.setValueAtTime(0, at + 0.3);
    depth.gain.linearRampToValueAtTime(f * 0.0055, at + 0.3 + Math.min(0.9, long * 0.5));
    wobble.connect(depth).connect(osc.frequency);
    body.gain.setValueAtTime(0, at);
    body.gain.linearRampToValueAtTime(loud * 0.42, at + 0.13);
    body.gain.linearRampToValueAtTime(loud * 0.34, Math.max(at + 0.14, end - 0.25));
    body.gain.linearRampToValueAtTime(0, end + 0.22);
    osc.connect(body);
    second.connect(node(ctx, 0.07, body));
    const breath = new AudioBufferSourceNode(ctx, { buffer: air, loop: true });
    breath.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: f * 2, Q: 3 })).connect(node(ctx, 0.075, body));
    for (const s of [osc, second, wobble, breath]) {
      s.start(at);
      s.stop(end + 0.3);
    }
  } else if (voice === 'goutte') {
    const drop = node(ctx, 0, dry), osc = new OscillatorNode(ctx, { type: 'sine', frequency: f });
    osc.frequency.setValueAtTime(f * 0.72, at);
    osc.frequency.exponentialRampToValueAtTime(f, at + 0.045);
    drop.gain.setValueAtTime(0, at);
    drop.gain.linearRampToValueAtTime(loud * 0.5, at + 0.006);
    drop.gain.exponentialRampToValueAtTime(1e-5, at + long);
    osc.connect(drop);
    osc.start(at);
    osc.stop(at + long + 0.05);
  } else {
    const swell = node(ctx, 0, dry), rustle = new AudioBufferSourceNode(ctx, { buffer: air, loop: true });
    swell.gain.setValueAtTime(0, at);
    swell.gain.linearRampToValueAtTime(loud * 0.5, at + long * 0.45);
    swell.gain.linearRampToValueAtTime(0, end);
    rustle.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: f, Q: 0.7 })).connect(swell);
    rustle.start(at);
    rustle.stop(end + 0.05);
  }
}

/** Une pièce boisée, calculée une fois : elle colle le piano et l'ocarina au même endroit. */
export function room(ctx: BaseAudioContext): AudioBuffer {
  const seconds = 3.2, buffer = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
  for (let side = 0; side < 2; side++) {
    const data = buffer.getChannelData(side);
    let soft = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      // La queue s'assombrit en s'éteignant.
      soft += ((Math.random() * 2 - 1) - soft) * (0.5 - t * 0.38);
      data[i] = soft * Math.pow(1 - t, 3.2) * (i < 400 ? i / 400 : 1);
    }
  }
  return buffer;
}

/** Secondes de calme avant la première musique, puis entre deux. */
const FIRST = [110, 200], REST = [300, 560];

export class Music {
  volume = 0.6;
  private out?: GainNode;
  private hall?: AudioNode;
  private score: Score | null = null;
  private began = 0;
  private next = 0;
  private wait = FIRST[0] + Math.random() * (FIRST[1] - FIRST[0]);

  constructor(private ctx: AudioContext, private air: AudioBuffer) {}

  get playing() {
    return !!this.score;
  }

  private open() {
    this.out = node(this.ctx, 0, this.ctx.destination);
    const wet = node(this.ctx, 0.5, this.out), hall = new ConvolverNode(this.ctx, { buffer: room(this.ctx) });
    hall.connect(wet);
    const both = node(this.ctx, 1, this.out);
    both.connect(hall);
    this.hall = both;
  }

  /** Lance une musique tout de suite. */
  begin(seed = Math.floor(Math.random() * 1e9)) {
    if (!this.out) this.open();
    this.score = compose(seed);
    this.began = this.ctx.currentTime + 0.2;
    this.next = 0;
  }

  /** `calm` : la partie a commencé, et rien ne gronde. */
  update(dt: number, calm: boolean, heard: boolean) {
    if (this.out) this.out.gain.setTargetAtTime(heard ? this.volume * 1.5 : 0, this.ctx.currentTime, 0.4);
    if (!this.score) {
      if (!heard || this.volume <= 0 || !calm || (this.wait -= dt) > 0) return;
      return this.begin();
    }
    // On ne prépare que les prochaines secondes : le jeu peut s'arrêter à tout moment.
    const now = this.ctx.currentTime - this.began, { notes, length } = this.score;
    while (this.next < notes.length && notes[this.next].at < now + 1.2) {
      const note = notes[this.next++];
      // Onglet resté caché : ce qui est passé est passé.
      if (note.at > now - 0.05) strike(this.ctx, note, this.began + note.at, this.hall!, this.air);
    }
    if (now < length) return;
    this.score = null;
    this.wait = REST[0] + Math.random() * (REST[1] - REST[0]);
  }
}
