import * as THREE from 'three';
import { chronicle } from './chronicle';
import type { Game } from './game';
import { inspectBed, inspectPlace, inspectPlant, inspectShelter, inspectWorld } from './gameplay/inspect';
import { journal } from './journal';
import { gpuName } from './render/gpu';
import { PLACES } from './world/beacons';

const KEY = 'regain/debug', EVERY = 0.25;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Mode débogage : l'état de la prairie, celui de l'objet visé, et ce qui vient de se passer. */
export class Debug {
  private box = $('debug');
  private toggle = $<HTMLInputElement>('debug-on');
  private wait = 0;
  private gpu?: string;
  private eye = new THREE.Vector3();

  constructor(private game: Game) {
    this.toggle.checked = stored();
    this.toggle.onchange = () => this.show(this.toggle.checked);
    addEventListener('keydown', (e) => {
      if (e.key !== 'F3') return;
      e.preventDefault();
      this.show(!this.toggle.checked);
    });
    $('debug-copy').onclick = () => void this.copy();
    this.show(this.toggle.checked);
  }

  private show(on: boolean) {
    this.toggle.checked = on;
    this.box.hidden = !on;
    this.wait = 0;
    try {
      localStorage.setItem(KEY, on ? '1' : '');
    } catch {
      // Sans stockage, le réglage ne vaut que pour cette fois.
    }
  }

  update(dt: number) {
    if (this.box.hidden || (this.wait -= dt) > 0) return;
    this.wait = EVERY;
    $('debug-world').textContent = this.world().join('\n');
    $('debug-thing').textContent = this.thing().join('\n');
    $('debug-log').textContent = chronicle.lines.slice(-9).join('\n') || 'Rien pour le moment.';
  }

  private world() {
    const { game } = this, { gameplay } = game;
    this.gpu ??= gpuName(game.card);
    return [`${Math.round(game.meter.now.fps)} images/s · ${this.gpu}`, `jour ${gameplay.progress.day}, ${game.hour.toFixed(1)} h, ${game.weather.current}`,
      `${game.steady.level ? `allégé ${game.steady.level}/3, ` : ''}jeu ${game.meter.now.rules.toFixed(1)} ms, rendu ${game.meter.now.draw.toFixed(1)} ms, ${Math.round(game.meter.load.triangles / 1000)} k triangles, ${game.meter.load.calls} appels`, ...inspectWorld(gameplay.progress, game.player.position, gameplay.site)];
  }

  /** L'objet le plus proche du curseur à l'écran, même quand on ne peut rien en faire. */
  private thing(): string[] {
    const { game } = this, { progress } = game.gameplay, { pointer } = game.input, ratio = game.camera.aspect;
    let best: (() => string[]) | null = null, least = 0.055;
    const consider = (x: number, z: number, lift: number, tell: () => string[]) => {
      if (Math.hypot(x - game.player.position.x, z - game.player.position.z) > 32) return;
      const p = this.eye.set(x, game.world.groundAt(x, z) + lift, z).project(game.camera);
      if (p.z > 1) return;
      const d = Math.hypot((p.x * 0.5 + 0.5 - pointer.x) * ratio, 0.5 - p.y * 0.5 - pointer.y);
      if (d < least) {
        least = d;
        best = tell;
      }
    };
    for (const w of progress.eco.plants) consider(w.x, w.z, 0.3, () => inspectPlant(progress, w));
    progress.beds.forEach((b, i) => consider(b.x, b.z, 0.2, () => inspectBed(progress, b, i)));
    progress.placed.forEach((s) => consider(s.x, s.z, 0.6, () => inspectShelter(s)));
    PLACES.forEach((q) => consider(q.x, q.z, 0.6, () => inspectPlace(progress, q)));
    return (best as (() => string[]) | null)?.() ?? ['Pose le curseur sur un objet.'];
  }

  private async copy() {
    const text = [journal.text(), this.game.card, `écran ${innerWidth} x ${innerHeight}, zoom ${devicePixelRatio}`, '--- État', ...this.world(), '--- Objet visé', ...this.thing(), '--- Journal', ...chronicle.lines].join('\n');
    const button = $('debug-copy');
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copié';
    } catch {
      button.textContent = 'Copie refusée';
    }
    setTimeout(() => (button.textContent = 'Copier'), 1500);
  }
}

function stored() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}
