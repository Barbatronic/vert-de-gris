import '@fontsource/caveat/latin-600.css';
import '@fontsource/caveat/latin-700.css';
import './style.css';
import { Game } from './game';
import { picturesOf } from './gameplay/intro';
import { fromDataUrl } from '@shared/save';
import { GameData, pictures, saves } from './settings';
import { journal } from './journal';
import { Ui } from './ui';

async function start() {
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const params = new URLSearchParams(location.search);
  const data = await saves.load();
  // Avant l'album, l'unique aquarelle était dans la partie elle-même.
  for (const page of data.progress.album) {
    const image = fromDataUrl(page.image);
    delete page.image;
    if (image) await pictures.put(page.id, image);
  }
  await pictures.keepOnly(picturesOf(data.progress));
  const game = new Game(canvas, data);

  canvas.addEventListener('webglcontextlost', () => journal.note(new Error('La carte graphique a coupé l\'affichage'), game.summary()));

  let restarting = false;
  const restart = async (data: GameData) => {
    restarting = true;
    await saves.save(data);
    location.reload();
  };
  const ui = new Ui(game, (data) => void restart(data));

  const wake = () => game.audio.start();
  addEventListener('pointerdown', wake);
  addEventListener('keydown', wake);
  // Sur iPhone, le son ne se débloque qu'au lever du doigt.
  addEventListener('touchend', wake);

  const save = async () => {
    if (restarting) return;
    await saves.save(game.snapshot());
    if (!saves.persistent) ui.say('Ce navigateur bloque la sauvegarde : pense à copier ta partie.');
  };
  setInterval(save, 5000);
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => document.hidden && void save());

  // ?test : l'image avance seulement sur demande, pour les captures automatiques.
  if (params.has('test')) {
    Object.assign(window, { game, ui });
    document.body.classList.add('ready');
    return;
  }

  let last = performance.now(), resized = false;
  addEventListener('resize', () => (resized = true));
  const frame = (now: number) => {
    const since = now - last;
    game.pace(since, !ui.paused);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (ui.pause.on) {
      requestAnimationFrame(frame);
      ui.pause.wait(dt, ui.paused);
      // Figé, mais les options changent encore la lumière sous nos yeux.
      if (ui.pause.on && (ui.paused || resized)) {
        resized = false;
        game.update(0);
        game.render();
      }
      return;
    }
    // Options ouvertes : le monde continue de vivre derrière, pour juger la lumière.
    // Demandée d'abord : une erreur gâche une image, jamais toute la partie.
    requestAnimationFrame(frame);
    try {
      const begun = performance.now();
      game.update(dt);
      ui.update(dt);
      const ready = performance.now();
      game.render();
      game.measure(since, ready - begun, performance.now() - ready);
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
