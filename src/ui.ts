import type { Clicks } from './gameplay/mouse-play';
import { ITEMS } from './gameplay/inventory';
import { Pause } from './pause';
import { Debug } from './debug';
import { gpuHelp, gpuName } from './render/gpu';
import { PIXEL, chooseRendering } from './render/pixel-art';
import { Lab } from './lab';
import { Scope } from './scope';
import { Bubble } from './bubble';
import { DrawingDesk } from './drawing-desk';
import { journal } from './journal';
import { inviteLink } from './duo/link';
import { Hosting } from './duo/stroll';
import { MorningTag } from './morning';
import { Waking } from './waking';
import { Dialogue } from './dialogue';
import { picturesOf } from './gameplay/intro';
import { Notebook } from './notebook';
import { Game } from './game';
import { paintKit, paintPage } from './sketchbook';
import { paintLogo } from './title-art';
import { logoFile } from './drawings';
import { SKIES, SkyChoice } from './render/weather';
import { GameData, QUALITIES, QualityName, pictures, saves } from './settings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Écran-titre, options et sauvegarde. Aucun calcul de jeu ici. */
export class Ui {
  private mends = new Map<string, HTMLElement>();
  /** Le jeu est-il figé ? */
  readonly pause: Pause;
  private menu = $<HTMLDialogElement>('menu');
  private hour = $<HTMLInputElement>('hour');
  private status = $('status');
  private key = $('key');
  private idle = 0;
  private painted = '';
  private bubble: Bubble;
  private notebook: Notebook;
  private desk: DrawingDesk;
  private dialogue: Dialogue;
  private waking: Waking;
  private morning: MorningTag;
  private speech = $('speech');
  private seat = $('seat');
  private seatState = '';
  private pointed = { x: 0, y: 0 };
  private calm = 0;
  private choosing = false;
  private ring = $('ring');
  private lab = new Lab($<HTMLDialogElement>('lab'));
  private debug: Debug;
  private scope: Scope;
  private tip = $('tip');
  private still = 0;
  private aim = { x: 0, y: 0, label: '' };

  constructor(private game: Game, private restart: (data: GameData) => void) {
    const { settings } = game.data;
    paintKit();
    this.bubble = new Bubble(game, game.icons);
    this.notebook = new Notebook(game);
    this.desk = new DrawingDesk(game);
    this.debug = new Debug(game);
    this.scope = new Scope(game);
    this.dialogue = new Dialogue(game);
    this.morning = new MorningTag(game.gameplay.progress.day, game.hour);
    // Le titre est peint avec l'écriture manuscrite : on attend qu'elle soit chargée.
    const logo = (bare: boolean) => void document.fonts.load('700 104px Caveat').finally(() => {
      const title = $('title');
      paintLogo($<HTMLCanvasElement>('title-art'), title.offsetWidth, title.offsetHeight, logoFile, bare);
    });
    this.waking = new Waking(game, () => logo(false));
    logo(!game.gameplay.awake);

    // Le bouton Options n'apparaît que quand la souris bouge.
    const reveal = () => {
      document.body.classList.add('pointer');
      clearTimeout(this.idle);
      this.idle = window.setTimeout(() => document.body.classList.remove('pointer'), 1800);
    };
    addEventListener('pointermove', reveal);
    addEventListener('pointerdown', reveal);
    addEventListener('resize', () => this.menu.open && this.paintMenu());
    this.pause = new Pause(game, () => this.toggle());
    $('open-menu').onclick = () => this.toggle();
    $('close-menu').onclick = () => this.toggle();
    this.menu.addEventListener('click', (e) => {
      if (e.target === this.menu) this.menu.close();
    });

    $('seat-paint').onclick = (e) => {
      (e.currentTarget as HTMLElement).blur();
      game.gameplay.paint();
    };
    $('seat-bag').onclick = (e) => {
      (e.currentTarget as HTMLElement).blur();
      game.gameplay.openBag();
    };
    // Se reposer : le choix de la durée remplace un instant les autres étiquettes.
    $('seat-rest').onclick = (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.choosing = !this.choosing;
      this.calm = 0;
    };
    const wait = (id: string, hours: () => number) => ($(id).onclick = (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.choosing = false;
      game.gameplay.repose(hours());
    });
    $('seat-talk').onclick = (e) => {
      (e.currentTarget as HTMLElement).blur();
      game.gameplay.askTrunk();
    };
    wait('rest-turn', () => this.untilTurn().hours);
    wait('rest-one', () => 24);
    wait('rest-two', () => 48);
    $('seat-rise').onclick = (e) => {
      (e.currentTarget as HTMLElement).blur();
      if (game.gameplay.seated !== 'debout') game.gameplay.sit();
    };

    this.hour.oninput = () => {
      game.hour = Number(this.hour.value);
      this.showHour();
    };
    const flow = $<HTMLInputElement>('flow');
    flow.checked = settings.timeFlows;
    flow.onchange = () => (settings.timeFlows = flow.checked);

    const sound = $<HTMLInputElement>('sound');
    sound.checked = settings.sound;
    sound.onchange = () => {
      settings.sound = game.audio.enabled = sound.checked;
      game.audio.start();
    };

    const split = $<HTMLSelectElement>('split');
    split.value = document.body.dataset.clicks = game.clicks;
    split.onchange = () => {
      game.clicks = settings.clicks = document.body.dataset.clicks = split.value as Clicks;
    };

    for (const [id, key] of [['flip-x', 'flipX'], ['flip-y', 'flipY']] as const) {
      const flip = $<HTMLInputElement>(id);
      flip.checked = !!settings[key];
      flip.onchange = () => (settings[key] = flip.checked);
    }

    const adapt = $<HTMLInputElement>('adapt');
    adapt.checked = settings.adapt !== false;
    adapt.onchange = () => (settings.adapt = adapt.checked);

    for (const id of ['ambience', 'tune'] as const) {
      const slider = $<HTMLInputElement>(id), show = () => ($(`${id}-text`).textContent = `${Math.round(Number(slider.value) * 100)} %`);
      slider.value = String(game.audio[id]);
      show();
      slider.oninput = () => {
        settings[id] = game.audio[id] = Number(slider.value);
        game.audio.start();
        show();
      };
    }
    $('play-tune').onclick = () => {
      game.audio.start();
      if (!game.audio.tune) return this.say('Monte d\'abord le volume de la musique.');
      game.audio.music?.begin();
    };

    const quality = $<HTMLSelectElement>('quality');
    for (const [name, q] of Object.entries(QUALITIES)) quality.add(new Option(q.label, name));
    quality.value = settings.quality;
    quality.onchange = () => {
      settings.quality = quality.value as QualityName;
      this.restart(game.snapshot());
    };

    const card = gpuName(game.card), help = gpuHelp(card, /windows/i.test(navigator.userAgent)), note = $('gpu-note'), ask = $<HTMLButtonElement>('gpu-help');
    $('gpu-name').textContent = `Carte graphique : ${card}`;
    const line = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text });
    note.append(line('p', help.text));
    if (help.steps.length) {
      const list = document.createElement('ol');
      list.append(...help.steps.map((s) => line('li', s)));
      note.append(list);
    }
    if (help.after) note.append(line('p', help.after));
    ask.onclick = () => ask.setAttribute('aria-expanded', String(!(note.hidden = !note.hidden)));

    const plus = $<HTMLInputElement>('plus');
    plus.checked = PIXEL;
    plus.onchange = () => {
      if (chooseRendering(plus.checked)) return this.restart(game.snapshot());
      plus.checked = PIXEL;
      this.say('Ce navigateur refuse de retenir ce choix.');
    };

    const sky = $<HTMLSelectElement>('sky');
    sky.add(new Option('Changeante', 'auto'));
    for (const [name, s] of Object.entries(SKIES)) sky.add(new Option(s.label, name));
    sky.value = settings.sky;
    sky.onchange = () => (settings.sky = game.weather.choice = sky.value as SkyChoice);

    const seed = $<HTMLInputElement>('seed');
    seed.value = game.data.seed;
    $('new-world').onclick = () => {
      const typed = seed.value.trim();
      const next = typed && typed !== game.data.seed ? typed : Math.random().toString(36).slice(2, 8);
      this.restart({ ...game.snapshot(), seed: next });
    };

    $('copy').onclick = async () => {
      const text = saves.exportText(game.snapshot());
      try {
        await navigator.clipboard.writeText(text);
        this.say('Sauvegarde copiée, sans les dessins.');
      } catch {
        this.say('Copie refusée par le navigateur.');
      }
    };
    $('download').onclick = async () => {
      const data = game.snapshot(), files = await pictures.pack(picturesOf(data.progress));
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([saves.exportText(data, files)], { type: 'application/json' }));
      link.download = 'vert-de-gris-sauvegarde.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };
    // Une page intégrée dans un autre site n'a pas le droit de lancer un téléchargement.
    $('download').hidden = window.self !== window.top;
    const file = $<HTMLInputElement>('import');
    file.onchange = async () => {
      const chosen = file.files?.[0];
      if (!chosen) return;
      try {
        const text = await chosen.text(), data = saves.importText(text);
        await pictures.unpack(saves.importFiles(text));
        this.restart(data);
      } catch (error) {
        this.say(error instanceof Error ? error.message : 'Import impossible.');
      }
      file.value = '';
    };
    const showJournal = () => ($('journal').hidden = !journal.size);
    journal.onNote = showJournal;
    showJournal();
    $('copy-journal').onclick = async () => {
      try {
        await navigator.clipboard.writeText(journal.text());
        this.say('Journal copié.');
      } catch {
        this.say('Copie refusée par le navigateur.');
      }
    };
    $('open-lab').onclick = () => this.openLab();
    this.welcomeFriends();
    if (location.hash === '#reglages' && !game.gameplay.visiting) this.openLab();
    $('reset').onclick = () => this.restart(saves.defaults());
  }

  /** Inviter quelqu'un : un lien à envoyer, valable tant que le jeu reste ouvert. */
  private welcomeFriends() {
    const { game } = this, invite = $('invite'), copy = $('invite-copy'), end = $('invite-end'), link = $<HTMLInputElement>('invite-link'), text = $('duo-text'), usual = text.textContent!;
    let host: Hosting | null = null;
    const show = (open: boolean, words: string) => {
      invite.hidden = open;
      copy.hidden = end.hidden = link.hidden = !open;
      text.textContent = words;
    };
    const WAIT = "Envoie ce lien à ton ami. Il marche tant que ton jeu reste ouvert, et ton ami arrivera à côté de toi.";
    invite.onclick = async () => {
      if (game.gameplay.frozen) return (text.textContent = "D'abord, écoute le géant : tu pourras inviter quelqu'un juste après.");
      if (window.self !== window.top) return (text.textContent = 'Cela ne marche que sur le site du jeu, pas dans cet aperçu.');
      const next = (host = new Hosting(game));
      invite.hidden = true;
      text.textContent = 'Un instant…';
      try {
        await next.open();
      } catch {
        host = null;
        return show(false, "Impossible d'ouvrir la porte pour l'instant. Vérifie ta connexion et réessaie.");
      }
      game.stroll = next;
      link.value = inviteLink(next.code);
      next.onChange = () => (text.textContent = next.friend ? 'Ton ami est là. Bonne balade !' : `Ton ami est reparti. ${WAIT}`);
      show(true, WAIT);
    };
    copy.onclick = async () => {
      link.select();
      try {
        await navigator.clipboard.writeText(link.value);
        copy.textContent = 'Lien copié';
        setTimeout(() => (copy.textContent = 'Copier le lien'), 2000);
      } catch {
        text.textContent = 'Copie refusée par le navigateur : le lien est sélectionné, copie-le à la main.';
      }
    };
    end.onclick = () => {
      host?.close();
      host = game.stroll = null;
      show(false, usual);
    };
  }

  private showFriend() {
    const at = this.game.friendSign(), sign = $('friend-sign');
    sign.classList.toggle('on', !!at);
    if (!at) return;
    sign.textContent = at.silent ? 'Ton ami fait une pause' : 'Ton ami, par ici';
    const half = sign.offsetWidth / 2 + 8;
    sign.style.left = `${Math.max(half, Math.min(innerWidth - half, at.x * innerWidth))}px`;
    sign.style.top = `${at.y * 100}%`;
  }

  get paused() {
    return this.menu.open || this.lab.isOpen;
  }

  toggle() {
    if (this.menu.open) this.menu.close();
    else {
      this.menu.showModal();
      this.paintMenu();
    }
  }

  private paintMenu() {
    const { offsetWidth: w, offsetHeight: h } = this.menu;
    if (`${w}x${h}` === this.painted) return;
    this.painted = `${w}x${h}`;
    paintPage($<HTMLCanvasElement>('menu-art'), w, h);
  }

  update(dt: number) {
    this.bubble.update(dt);
    this.debug.update(dt);
    this.dialogue.update(dt);
    this.desk.update();
    this.notebook.update(dt);
    this.showSpeech();
    this.showRing();
    this.scope.update();
    this.showTip(dt);
    this.showSeat(dt);
    if (this.game.input.take('options')) this.toggle();
    if (this.game.input.take('pause') || (this.game.input.take('menu') && !this.menu.open)) this.pause.toggle();
    this.waking.update(dt);
    this.morning.update(dt, this.game.gameplay.progress.day, this.game.hour, !this.paused && !this.game.gameplay.reading && !this.game.gameplay.scope);
    const { intro } = this.game.gameplay.progress;
    // Dans la main du géant, rien d'autre à l'écran ; les commandes s'affichent une fois debout.
    document.body.classList.toggle('palm', intro === 'reveil' && this.game.gameplay.seated !== 'debout');
    if (this.game.moved > 2.5 || (intro !== 'reveil' && (this.game.gameplay.seated !== 'debout' || (this.game.gameplay.reading && !this.game.gameplay.cinema)))) document.body.classList.add('playing');
    const sail = this.game.placeSign(), sign = $('sail-sign');
    sign.classList.toggle('on', !!sail);
    if (sail) {
      sign.textContent = sail.text;
      sign.classList.toggle('away', sail.away);
      const half = sign.offsetWidth / 2 + 8;
      sign.style.left = `${Math.max(half, Math.min(innerWidth - half, sail.x * innerWidth))}px`;
      sign.style.top = `${sail.y * 100}%`;
    }
    this.showFriend();
    this.showMends();
    const hint = this.game.hint();
    this.key.classList.toggle('on', !!hint);
    if (hint) {
      this.key.textContent = hint.pad ? 'X' : 'E';
      this.key.style.left = `${hint.x * 100}%`;
      this.key.style.top = `${hint.y * 100}%`;
    }
    if (this.menu.open && document.activeElement !== this.hour) this.hour.value = String(this.game.hour);
    this.showHour();
  }

  /** « Tu as de quoi le réparer » : les pièces dessinées dans une bulle, au-dessus de la machine. */
  private showMends() {
    const signs = this.game.mendSigns();
    for (const [key, el] of this.mends) if (!signs.some((s) => s.key === key)) el.classList.remove('on');
    for (const { key, items, x, y } of signs) {
      let el = this.mends.get(key);
      if (!el) {
        this.mends.set(key, (el = document.createElement('span')));
        el.className = 'mend';
        el.setAttribute('role', 'img');
        document.getElementById('sail-sign')!.after(el);
      }
      const holds = items.join();
      if (el.dataset.holds !== holds) {
        el.dataset.holds = holds;
        el.setAttribute('aria-label', `À réparer : ${items.map((i) => ITEMS[i].name).join(', ')}`);
        el.replaceChildren(...items.map((item) => Object.assign(new Image(), { src: this.game.icons[item], alt: '' })));
      }
      el.style.left = `${x * 100}%`;
      el.style.top = `${y * 100}%`;
      el.classList.add('on');
    }
  }

  /** Phrase du coffre, accrochée au-dessus de lui. */
  /** Assis : deux étiquettes, qui s'effacent dès qu'on ne touche plus à rien. */
  /** Prochain grand moment de la journée. */
  private untilTurn() {
    const { hour } = this.game, day = hour >= 6 && hour < 19;
    return day ? { label: "Jusqu'au soir", hours: 20 - hour } : { label: "Jusqu'au matin", hours: (32 - hour) % 24 };
  }

  private showSeat(dt: number) {
    const { gameplay, input } = this.game, state = gameplay.seated;
    const { x, y } = input.pointer, stirred = x !== this.pointed.x || y !== this.pointed.y || !!input.look.turn || !!input.look.tilt || state !== this.seatState;
    this.pointed = { x, y };
    this.seatState = state;
    this.calm = stirred ? 0 : this.calm + dt;
    // Son dessin est fini : les choix restent là, sans hâte.
    const { drawn } = gameplay, on = ((state === 'rencontre' && gameplay.pencilFree) || state === 'regarde' || state === 'fini' || state === 'repose' || drawn) && !gameplay.reading && !gameplay.glancing && gameplay.rising === null && (this.calm < 5 || gameplay.finished);
    this.seat.classList.toggle('on', on);
    this.seat.inert = !on;
    this.seat.classList.toggle('done', state === 'fini');
    if (state !== 'regarde') this.choosing = false;
    const craft = state === 'regarde' && !this.choosing && !gameplay.frozen && !gameplay.visiting;
    $('seat-bag').hidden = !craft && !(drawn && gameplay.pencilFree);
    this.seat.querySelector('#seat-bag span')!.textContent = drawn ? 'Dessiner moi-même' : 'Bricoler';
    $('seat-paint').hidden = state !== 'rencontre' && state !== 'fini' && !craft;
    $('seat-talk').hidden = state !== 'regarde' || gameplay.frozen || gameplay.visiting || gameplay.asleep || this.choosing;
    $('seat-rest').hidden = state !== 'regarde' || !gameplay.home || gameplay.frozen || gameplay.visiting;
    $('seat-rest').textContent = this.choosing ? 'Retour' : 'Se reposer';
    for (const id of ['rest-turn', 'rest-one', 'rest-two']) $(id).hidden = !this.choosing;
    $('seat-rise').hidden = this.choosing;
    $('rest-turn').textContent = this.untilTurn().label;
    this.seat.querySelector('#seat-paint span')!.textContent = gameplay.finished ? 'Observer la page' : state === 'rencontre' ? 'Dessiner moi-même' : { libre: 'Dessiner ce que je vois', refaire: 'Repeindre la page du jour', plein: 'Carnet plein : arracher une page' }[gameplay.paper];
    this.seat.querySelector('#seat-rise span')!.textContent = state === 'repose' ? "S'arrêter là" : 'Se relever';
    const keys = this.seat.querySelectorAll('kbd');
    keys[0].textContent = input.usingPad ? 'X' : 'E';
    keys[1].textContent = input.usingPad ? 'Y' : 'I';
    keys[2].textContent = input.usingPad ? 'B' : 'R';
  }

  /** L'anneau qui se remplit au curseur pendant un appui maintenu. */
  private showRing() {
    const { wreckage } = this.game.gameplay;
    const { pointer } = this.game.input, held = wreckage !== null ? 0.25 + wreckage * 0.75 : pointer.held > 0.25 && this.game.holdable ? pointer.held : 0;
    this.ring.style.opacity = held ? '1' : '0';
    if (!held) return;
    this.ring.style.setProperty('--full', String((held - 0.25) / 0.75));
    this.ring.style.left = `${pointer.x * innerWidth}px`;
    this.ring.style.top = `${pointer.y * innerHeight}px`;
  }

  private openLab() {
    this.menu.close();
    const { gameplay } = this.game;
    this.lab.open({
      rules: gameplay.progress.rules,
      skip: (days) => gameplay.skip(days),
      restart: (rules) => {
        const data = saves.defaults();
        this.restart({ ...data, seed: this.game.data.seed, settings: this.game.data.settings, progress: { ...data.progress, rules } });
      },
    });
  }

  private showSpeech() {
    const { speech, reading } = this.game.gameplay, on = !!speech && !reading && this.game.spyglass < 0.1;
    this.speech.classList.toggle('on', on);
    if (!on) return;
    if (this.speech.textContent !== speech) this.speech.textContent = speech;
    const at = this.game.companionOnScreen(), half = this.speech.offsetWidth / 2 + 10;
    this.speech.style.left = `${Math.max(half, Math.min(innerWidth - half, at.x * innerWidth))}px`;
    // Le coffre est plus près de nous que le personnage : la bulle passe dessous, pour ne pas le cacher.
    const under = at.foot > at.player;
    this.speech.classList.toggle('under', under);
    this.speech.style.top = `${under ? Math.min(innerHeight - 14, at.foot * innerHeight + this.speech.offsetHeight + 16) : Math.max(this.speech.offsetHeight + 12, at.y * innerHeight - 4)}px`;
  }

  /** Étiquette d'action : elle attend que la souris se pose un instant sur quelque chose. */
  private showTip(dt: number) {
    const { pointer } = this.game.input, label = this.game.label;
    const x = pointer.x * innerWidth, y = pointer.y * innerHeight;
    if (label !== this.aim.label || (!this.tip.classList.contains('on') && Math.hypot(x - this.aim.x, y - this.aim.y) > 3)) this.still = 0;
    this.aim = { x, y, label };
    this.still += dt;
    const on = !!label && pointer.over && this.still > 0.4;
    this.tip.classList.toggle('on', on);
    if (!on) return;
    this.tip.textContent = label;
    const half = this.tip.offsetWidth / 2 + 8;
    this.tip.style.left = `${Math.max(half, Math.min(innerWidth - half, x))}px`;
    this.tip.style.top = `${Math.max(this.tip.offsetHeight + 8, y - 14)}px`;
  }

  say(text: string) {
    this.status.textContent = text;
  }

  private showHour() {
    const h = Math.floor(this.game.hour), m = Math.floor((this.game.hour % 1) * 60);
    $('hour-text').textContent = `${h} h ${String(m).padStart(2, '0')}`;
  }
}
