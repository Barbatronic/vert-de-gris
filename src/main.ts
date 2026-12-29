import '@fontsource/caveat/latin-600.css';
import '@fontsource/caveat/latin-700.css';
import './style.css';
import { Game } from './game';
import { picturesOf } from './gameplay/intro';
import { fromDataUrl } from '@shared/save';
import { GameData, SLOT, forgetTrial, noteTrial, pictures, saves, trialNote } from './settings';
import { journal } from './journal';
import { paintKit } from './sketchbook';
import { Ui } from './ui';
import { stats } from './stats';
import { PIXEL } from './render/pixel-art';
import { giantAt } from './world/clearing';
import { isCode } from './duo/link';
import { Visit } from './duo/stroll';

const $ = (id: string) => document.getElementById(id)!;

/** Page posée sur la scène : en route vers un ami, ou la balade est finie. */
function gate(text: string, home: boolean) {
  $('gate').hidden = false;
  $('gate-text').textContent = text;
  $('gate-home').hidden = !home;
}

async function start() {
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const params = new URLSearchParams(location.search);
  const own = await saves.load(SLOT);
  document.body.classList.toggle('trial', trialNote !== null);
  // Un ami nous a envoyé son lien : on ouvre sa clairière, la nôtre reste rangée.
  const code = params.get('visite');
  let visit: Visit | null = null;
  if (code !== null) {
    document.body.classList.add('visiting');
    paintKit();
    for (const id of ['gate-home', 'pause-home']) $(id).onclick = () => (location.href = location.pathname);
    if (!isCode(code)) return gate('Ce code n\'est pas complet : il a six lettres ou chiffres.', true);
    gate('En route vers la clairière de ton ami…', false);
    try {
      visit = await Visit.join(code);
    } catch (error) {
      return gate((error as Error).message, true);
    }
  }
  const data = visit?.data(own) ?? own;
  // Avant l'album, l'unique aquarelle était dans la partie elle-même.
  for (const page of data.progress.album) {
    const image = fromDataUrl(page.image);
    delete page.image;
    if (image) await pictures.put(page.id, image);
  }
  // En visite, on ne touche jamais aux dessins ni à la partie de ce navigateur.
  // En essai non plus : ceux de la vraie partie doivent rester.
  if (!visit && trialNote === null) await pictures.keepOnly(picturesOf(data.progress));
  const game = new Game(canvas, data, !!visit);
  if (visit) {
    game.stroll = visit;
    visit.onEnd = () => gate('La balade est finie : ton ami est parti, ou la liaison s\'est coupée.', true);
    $('gate').hidden = true;
    visit.enter(game);
  }

  canvas.addEventListener('webglcontextlost', () => journal.note(new Error('La carte graphique a coupé l\'affichage'), game.summary()));

  let restarting = false;
  const restart = async (data: GameData) => {
    restarting = true;
    if (visit) {
      // Seuls les réglages reviennent avec nous ; l'heure et le ciel étaient ceux de l'hôte.
      const mine = await saves.load(SLOT), { sky, timeFlows } = mine.settings;
      await saves.save({ ...mine, settings: { ...data.settings, sky, timeFlows } }, SLOT);
    } else await saves.save(data, SLOT);
    location.reload();
  };
  /** Ouvre une partie d'essai, ou revient à la vraie (`null`). Celle qu'on quitte est d'abord rangée à sa place. */
  const tryOut = async (data: GameData | null, note = '') => {
    await saves.save(game.snapshot(), SLOT);
    if (data) {
      await saves.save(data, 'essai');
      if (!saves.persistent || !noteTrial(note)) return ui.say('Ce navigateur refuse de ranger ta partie à part : pas d\'essai ici.');
    } else forgetTrial();
    restarting = true;
    location.reload();
  };
  const ui = new Ui(game, (data) => void restart(data), (data, note) => void tryOut(data, note));
  stats.muted = trialNote !== null;
  stats.visit(!!visit);

  const wake = () => game.audio.start();
  addEventListener('pointerdown', wake);
  addEventListener('keydown', wake);
  // Sur iPhone, le son ne se débloque qu'au lever du doigt.
  addEventListener('touchend', wake);

  const save = async () => {
    if (restarting || visit) return;
    await saves.save(game.snapshot(), SLOT);
    if (!saves.persistent) ui.say('Ce navigateur bloque la sauvegarde : pense à copier ta partie.');
  };
  setInterval(save, 5000);
  addEventListener('pagehide', save);
  addEventListener('pagehide', () => game.stroll?.close());
  document.addEventListener('visibilitychange', () => document.hidden && void save());

  // ?test : l'image avance seulement sur demande, pour les captures automatiques.
  if (params.has('test')) {
    Object.assign(window, { game, ui });
    document.body.classList.add('ready');
    return;
  }

  let last = performance.now(), resized = true;
  addEventListener('resize', () => (resized = true));
  const frame = (now: number) => {
    const since = now - last;
    game.pace(since, !ui.paused);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (ui.still) {
      requestAnimationFrame(frame);
      ui.rest(dt);
      // Figé, mais les options changent encore la lumière sous nos yeux.
      // Au départ, une première image prépare la scène derrière la page.
      if (ui.still && (ui.paused || resized)) {
        resized = false;
        game.update(0);
        game.render();
      }
      document.body.classList.add('ready');
      return;
    }
    // Demandée d'abord : une erreur gâche une image, jamais toute la partie.
    requestAnimationFrame(frame);
    try {
      const begun = performance.now();
      game.update(dt);
      ui.update(dt);
      const ready = performance.now();
      game.render();
      game.measure(since, ready - begun, performance.now() - ready);
      const { x, z } = game.player.position;
      if (!visit && game.gameplay.awake) stats.play(since, { day: game.gameplay.progress.day, zone: giantAt(x, z).id, simple: !PIXEL });
    } catch (error) {
      journal.note(error, game.summary());
    }
    document.body.classList.add('ready');
  };
  requestAnimationFrame(frame);
}

start().catch((error) => {
  console.error(error);
  document.body.classList.add('failed');
});
