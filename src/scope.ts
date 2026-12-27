import type { Game } from './game';
import { FAUNA } from './gameplay/bestiary';
import { paintGlass } from './glass-art';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Le verre devant l'œil : longue-vue ou loupe. Rayures, poussières et reflets sont peints une fois. */
export class Scope {
  private layer = $('spyglass');
  private glass = $<HTMLCanvasElement>('glass');
  private bar = $('scope-bar');
  private draw = $<HTMLButtonElement>('scope-draw');
  private name = $('scope-name');
  private painted = '';

  constructor(private game: Game) {
    this.draw.onclick = () => game.gameplay.drawThrough();
    $('scope-close').onclick = () => game.gameplay.closeScope();
  }

  update() {
    const { gameplay, spyglass, input } = this.game, { scope } = gameplay, power = Math.min(1, spyglass * 1.6);
    this.layer.style.opacity = String(power);
    this.bar.classList.toggle('on', !!scope && !gameplay.reading && !gameplay.glancing);
    this.bar.inert = !scope || gameplay.reading || gameplay.glancing;
    if (power < 0.01) return;
    if (scope) this.paint(scope.tool === 'loupe');
    if (!scope) return;
    const c = scope.subject, seen = !!c && gameplay.progress.bestiaire[c.kind] === 2;
    this.name.textContent = c ? (seen ? FAUNA[c.kind].name : FAUNA[c.kind].unknown) : scope.tool === 'loupe' ? 'Personne pour le moment.' : 'Glisse pour regarder, molette pour zoomer';
    this.draw.hidden = !c || seen;
    this.draw.querySelector('kbd')!.textContent = input.usingPad ? 'X' : 'E';
    this.bar.querySelector('#scope-close kbd')!.textContent = input.usingPad ? 'B' : 'R';
  }

  private paint(loupe: boolean) {
    const w = innerWidth, h = innerHeight, key = `${w}x${h}${loupe}`;
    if (key === this.painted) return;
    this.painted = key;
    this.glass.width = w;
    this.glass.height = h;
    paintGlass(this.glass.getContext('2d')!, w, h, loupe);
  }
}
