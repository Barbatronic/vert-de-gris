import type { Game } from './game';
import { ANIMALS } from './gameplay/bestiary';
import { ADVICE, Topic } from './gameplay/field-notes';
import { BIOMES, Biome, FLORA, PRESETS, SPOTS, Step, TRIAL, Trial, makeTrial, opens } from './gameplay/trial';
import { ATTENTE, COURANT, FIL, GEANT, GEANTS, MALLE, MONTRE, PLUS_TARD, REVEIL, ROUTE } from './gameplay/voix';
import type { Pad } from './pad';
import type { Pause } from './pause';
import { GameData, saves, trialNote } from './settings';
import { skipStart } from './waking';
import { GIANTS } from './world/clearing';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const HOURS = { 7: 'Matin', 13: 'Après-midi', 19: 'Soir', 23: 'Nuit' }, STEPS: Record<Step, string> = { non: 'Non', bientot: 'Presque', oui: 'Oui' };
const PLACE: Record<Biome, string> = { maison: 'Vert, maison', sud: 'Vert, sud', ouest: 'Vert, ouest', est: 'Vert, est' };

/** Page d'essai (demande de Barbatronic) : derrière un code, des parties toutes prêtes et les dialogues à la demande. */
export class TrialMenu {
  private wish: Trial = structuredClone(TRIAL);

  constructor(private game: Game, pad: Pad, private pause: Pause, private tryOut: (data: GameData | null, note?: string) => void, say: (text: string) => void) {
    if (trialNote) Object.assign(this.wish, JSON.parse(trialNote) as Trial);
    const code = $<HTMLInputElement>('trial-code');
    $('trial-form').onsubmit = (e) => {
      e.preventDefault();
      if (!opens(code.value)) return say('Ce code n\'ouvre rien.');
      code.value = '';
      pad.go('essai');
    };
    for (const el of document.querySelectorAll<HTMLElement>('[data-leave]')) el.onclick = () => tryOut(null);

    for (const { label, text, set } of PRESETS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.append(Object.assign(document.createElement('strong'), { textContent: label }), Object.assign(document.createElement('span'), { textContent: text }));
      card.onclick = () => this.begin({ ...structuredClone(TRIAL), ...set });
      $('trials').append(card);
    }
    this.knobs();
    $('trial-go').onclick = () => this.begin({ ...this.wish, start: false });
    this.voices();
  }

  private begin(t: Trial) {
    const { game } = this, fresh = saves.defaults();
    const { progress, player, hour } = makeTrial(t, game.gameplay.site, (id) => game.world.relics.find((r) => r.id === id));
    skipStart();
    this.tryOut({ ...fresh, seed: game.data.seed, settings: { ...game.data.settings, sky: 'auto', timeFlows: true }, progress, player, hour }, JSON.stringify(t));
  }

  private knobs() {
    const box = $('trial-knobs'), { wish } = this;
    const row = (label: string, control: HTMLElement, value?: HTMLElement) => {
      const line = document.createElement('label'), name = document.createElement('span');
      name.textContent = label;
      line.append(name, value ?? control);
      box.append(line);
      if (value) {
        control.setAttribute('aria-label', label);
        box.append(control);
      }
    };
    const slide = (label: string, max: number, step: number, now: number, set: (n: number) => void, say: (n: number) => string) => {
      const value = document.createElement('strong'), el = Object.assign(document.createElement('input'), { type: 'range', min: label === 'Jour' ? '1' : '0', max: String(max), step: String(step) });
      el.value = String(now);
      value.textContent = say(now);
      el.oninput = () => {
        set(Number(el.value));
        value.textContent = say(Number(el.value));
      };
      row(label, el, value);
    };
    const pick = (label: string, list: Record<string, string>, now: string, set: (v: string) => void) => {
      const el = document.createElement('select');
      for (const [value, text] of Object.entries(list)) el.add(new Option(text, value));
      el.value = now;
      el.onchange = () => set(el.value);
      row(label, el);
    };
    const tick = (label: string, now: boolean, set: (v: boolean) => void) => {
      const el = Object.assign(document.createElement('input'), { type: 'checkbox', checked: now });
      el.onchange = () => set(el.checked);
      row(label, el);
    };
    for (const id of BIOMES) slide(PLACE[id], 100, 5, wish.green[id], (n) => (wish.green[id] = n), (n) => `${n} %`);
    slide('Plantes dans le carnet', FLORA.length, 1, wish.plants, (n) => (wish.plants = n), (n) => `${n} sur ${FLORA.length}`);
    slide('Animaux dans le carnet', ANIMALS.length, 1, wish.animals, (n) => (wish.animals = n), (n) => `${n} sur ${ANIMALS.length}`);
    pick('Géant du sud réveillé', STEPS, wish.giants.sud, (v) => (wish.giants.sud = v as Step));
    pick("Géant de l'ouest réveillé", STEPS, wish.giants.ouest, (v) => (wish.giants.ouest = v as Step));
    pick("Géant de l'est réveillé", STEPS, wish.giants.est, (v) => (wish.giants.est = v as Step));
    pick('Soleil, vent et eau réparés', STEPS, wish.energies, (v) => (wish.energies = v as Step));
    slide('Jour', 100, 1, wish.day, (n) => (wish.day = n), String);
    const near = Object.keys(HOURS).reduce((a, b) => (Math.abs(+b - wish.hour) < Math.abs(+a - wish.hour) ? b : a));
    wish.hour = Number(near);
    pick('Moment', HOURS as unknown as Record<string, string>, near, (v) => (wish.hour = Number(v)));
    pick('Départ', SPOTS, wish.spot, (v) => (wish.spot = v as Trial['spot']));
    tick('Dialogues encore à entendre', wish.fresh, (v) => (wish.fresh = v));
    tick('Malle bien remplie', wish.stocked, (v) => (wish.stocked = v));
  }

  /** Tous les textes, sans rien changer à la partie. */
  private voices() {
    const talks: { giant: string; who: string; label: string; lines: readonly string[]; image?: string }[] = [
      ...([['Premier réveil', REVEIL], ['Avant le dessin', ATTENTE], ['Devant le dessin', MONTRE], ['Son dernier courant', COURANT], ['Un géant a répondu', FIL[0]], ['Deux géants ont répondu', FIL[1]], ['Les trois ont répondu', FIL[2]], ['La route', ROUTE], ['Plus tard', PLUS_TARD]] as const)
        .map(([label, lines]) => ({ giant: 'maison', who: GEANT, label, lines, ...(lines === MONTRE ? { image: 'plante:lueur' } : {}) })),
      ...Object.entries(GEANTS).flatMap(([giant, v]) => ([['Il se réveille', v.reveil], ['Sa terre est encore sèche', v.attente], ['Sa terre a repris', v.repris], ['Ensuite', v.apres]] as const).map(([label, lines]) => ({ giant, who: v.nom, label, lines }))),
    ];
    const list = $<HTMLSelectElement>('trial-talk'), topics = $<HTMLSelectElement>('trial-topic');
    for (const who of new Set(talks.map((t) => t.who))) {
      const group = Object.assign(document.createElement('optgroup'), { label: who });
      talks.forEach((t, i) => t.who === who && group.append(new Option(t.label, String(i))));
      list.append(group);
    }
    for (const [topic, lines] of Object.entries(ADVICE)) topics.add(new Option(`${topic} : ${lines[0].slice(0, 28)}…`, topic));
    $('trial-hear').onclick = () => {
      const { giant, who, lines, image } = talks[Number(list.value)], g = GIANTS.find((q) => q.id === giant)!, { game } = this;
      this.pause.set(false);
      if (game.gameplay.seated !== 'debout') game.gameplay.sit();
      // Assez près pour que la caméra cadre son visage.
      game.debugPlace(g.x + Math.sin(g.turn) * 6.4, g.z + Math.cos(g.turn) * 6.4);
      game.gameplay.say({ who, lines, image, giant: true, from: giant });
    };
    $('trial-chat').onclick = () => {
      this.pause.set(false);
      this.game.gameplay.say({ who: MALLE, lines: ADVICE[topics.value as Topic], giant: false });
    };
  }
}
