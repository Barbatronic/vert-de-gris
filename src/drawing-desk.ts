import type { Game } from './game';
import { BUSHES, SPECIES } from './gameplay/species';
import { ITEMS } from './gameplay/inventory';
import type { Desk } from './gameplay/gameplay';
import { isAnimal, isMale, nameOf } from './gameplay/intro';
import { PaintBox, SHEET, Tool } from './paint-box';
import { pictures } from './settings';
import { paintBook } from './sketchbook';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Godets : les couleurs de la prairie, et celles d'une lampe. */
const COLORS: readonly [string, string][] = [
  ['#6f8a3a', 'Vert mousse'], ['#a9bd4c', 'Vert tendre'], ['#4e7a6a', 'Vert-de-gris'], ['#5d86a8', 'Bleu'], ['#8a6b9c', 'Violet'],
  ['#c4543c', 'Rouge'], ['#d98a3d', 'Orange'], ['#ecc548', 'Jaune'], ['#8f5b36', 'Rouille'], ['#5b5a58', 'Gris'],
];
const SIZES = ['Fin', 'Moyen', 'Large'];

/** La page où le joueur dessine lui-même : à gauche le modèle, à droite la feuille. */
export class DrawingDesk {
  private layer = $('desk');
  private book = $('desk-book');
  private sheet = $<HTMLCanvasElement>('desk-sheet');
  private keep = $<HTMLButtonElement>('desk-keep');
  private undo = $<HTMLButtonElement>('desk-undo');
  private box: PaintBox;
  private desk: Desk | null = null;
  private painted = '';
  private pointer: number | null = null;
  private scratch = 0;
  private sure = false;

  constructor(private game: Game) {
    this.sheet.width = this.sheet.height = SHEET;
    this.box = new PaintBox(this.sheet.getContext('2d')!);

    for (const tool of this.layer.querySelectorAll<HTMLButtonElement>('[data-tool]')) tool.onclick = () => this.take(tool.dataset.tool as Tool);
    const juices = BUSHES.map((bush) => [SPECIES[bush].juice, `Jus de ${ITEMS[SPECIES[bush].seed].name.toLowerCase()}`, bush] as const);
    for (const [color, name, bush] of [...COLORS, ...juices]) {
      const cup = document.createElement('button');
      cup.type = 'button';
      cup.dataset.color = color;
      cup.style.setProperty('--cup', color);
      cup.setAttribute('aria-label', name);
      cup.onclick = () => {
        this.box.color = color;
        this.take('aquarelle');
      };
      if (bush) cup.dataset.bush = bush;
      $('desk-colors').append(cup);
    }
    SIZES.forEach((name, i) => {
      const size = document.createElement('button');
      size.type = 'button';
      size.dataset.size = String(i);
      size.setAttribute('aria-label', name);
      size.onclick = () => {
        this.box.weight = i;
        this.refresh();
      };
      $('desk-sizes').append(size);
    });
    this.undo.onclick = () => this.back();
    this.keep.onclick = () => void this.finish();
    $('desk-close').onclick = () => this.leave();
    addEventListener('keydown', (e) => {
      if (this.desk && (e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
        e.preventDefault();
        this.back();
      }
    });

    const at = (e: PointerEvent) => {
      const r = this.sheet.getBoundingClientRect();
      // La souris n'a pas d'appui : un trait moyen.
      return { x: ((e.clientX - r.left) / r.width) * SHEET, y: ((e.clientY - r.top) / r.height) * SHEET, force: e.pointerType === 'pen' ? e.pressure : 0.5 };
    };
    this.sheet.addEventListener('pointerdown', (e) => {
      if (this.pointer !== null || e.button !== 0) return;
      this.pointer = e.pointerId;
      this.sheet.setPointerCapture(e.pointerId);
      this.box.begin(at(e));
      this.sound(true);
      this.refresh();
    });
    this.sheet.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pointer) return;
      const steps = e.getCoalescedEvents?.() ?? [];
      for (const step of steps.length ? steps : [e]) this.box.move(at(step));
      this.sound();
    });
    const lift = (e: PointerEvent) => {
      if (e.pointerId !== this.pointer) return;
      this.pointer = null;
      this.box.end();
    };
    this.sheet.addEventListener('pointerup', lift);
    this.sheet.addEventListener('pointercancel', lift);
    this.layer.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  update() {
    const { gameplay, input } = this.game;
    if (gameplay.desk !== this.desk) this.open(gameplay.desk);
    if (!this.desk) return;
    this.repaint();
    if (input.take('menu')) this.leave();
    for (const button of ['act', 'jump', 'bag', 'book', 'sit'] as const) input.take(button);
  }

  private open(desk: Desk | null) {
    this.desk = desk;
    this.layer.classList.toggle('on', !!desk);
    this.layer.inert = !desk;
    if (!desk) return;
    this.repaint();
    this.box.clear();
    this.sure = false;
    // Un godet vide pour chaque jus qui reste à trouver.
    for (const cup of this.layer.querySelectorAll<HTMLButtonElement>('[data-bush]')) {
      const bush = cup.dataset.bush as (typeof BUSHES)[number];
      cup.disabled = !this.game.gameplay.progress.jus.includes(bush);
      cup.title = cup.disabled ? 'Un godet vide' : `Jus de ${ITEMS[SPECIES[bush].seed].name.toLowerCase()}`;
      cup.setAttribute('aria-label', cup.title);
    }
    const { subject } = desk;
    $('desk-title').textContent = subject ? nameOf(subject) : 'Page blanche';
    $('desk-hint').textContent = desk.asked ? "Regarde-la bien. Le crayon d'abord, puis un peu de couleur. Pas besoin que ce soit parfait."
      : subject ? `Comme je ${isMale(subject) ? 'le' : 'la'} vois, moi. Ce dessin prendra sa place dans ${isAnimal(subject) ? 'le bestiaire' : "l'herbier"}.` : "Ce que j'ai vu, ou ce que j'ai imaginé.";
    const model = $<HTMLImageElement>('desk-model');
    model.hidden = !desk.subject;
    if (desk.subject) model.src = this.game.modelOf(desk.subject);
    this.keep.textContent = desk.asked ? "C'est fini" : 'Garder';
    this.take('crayon');
  }

  private take(tool: Tool) {
    this.box.tool = tool;
    this.refresh();
  }

  private refresh() {
    const { box } = this;
    for (const b of this.layer.querySelectorAll<HTMLElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === box.tool));
    for (const b of this.layer.querySelectorAll<HTMLElement>('[data-color]')) b.setAttribute('aria-pressed', String(box.tool === 'aquarelle' && b.dataset.color === box.color));
    for (const b of this.layer.querySelectorAll<HTMLElement>('[data-size]')) b.setAttribute('aria-pressed', String(Number(b.dataset.size) === box.weight));
    this.undo.disabled = !box.canUndo;
    this.keep.disabled = box.blank;
    this.sure = false;
    $('desk-close').textContent = this.quit;
  }

  /** Devant une plante nouvelle, le crayon reposé, il dessine de lui-même. */
  private get quit() {
    return this.desk?.asked || this.desk?.found ? 'Poser le crayon' : 'Fermer';
  }

  private back() {
    this.box.undo();
    this.refresh();
  }

  /** Un dessin commencé ne se perd pas par mégarde. */
  private leave() {
    if (!this.box.blank && !this.sure) {
      this.sure = true;
      $('desk-close').textContent = 'Vraiment ?';
      return;
    }
    this.game.gameplay.leaveDesk();
  }

  private async finish() {
    if (this.box.blank || this.keep.disabled) return;
    this.keep.disabled = true;
    const image = await this.box.export();
    if (!image) return this.refresh();
    const id = `croquis-${Date.now().toString(36)}`;
    await pictures.put(id, image);
    this.game.gameplay.keepDrawing(id);
  }

  private sound(now = false) {
    const time = performance.now();
    if (!now && time < this.scratch) return;
    this.scratch = time + 110 + Math.random() * 90;
    if (this.box.tool !== 'aquarelle') this.game.audio.scratch();
  }

  private repaint() {
    const w = this.book.offsetWidth, h = this.book.offsetHeight;
    if (`${w}x${h}` === this.painted) return;
    this.painted = `${w}x${h}`;
    paintBook($<HTMLCanvasElement>('desk-art'), w, h, false);
  }
}
