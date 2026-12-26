import { paintBubble } from './bubble-art';
import { personalDrawings } from './drawings';
import { Game } from './game';
import { RECIPES, canCraft, hasRoom, needsOf } from './gameplay/crafting';
import { CHEST, CHEST_SLOTS, HAND, ITEMS, Item, Stack, countOf } from './gameplay/inventory';

const BOTH = 'Double-clic ou double appui : d\'un coffre à l\'autre.';
const AWAY = 'La malle dort là-bas. Double-clic ou double appui : du grand coffre à la main, ou l\'inverse.';
const HELP = 'Glisse un objet pour le ranger, ou hors de la bulle pour le poser au sol.';

/** Case de la malle elle-même, ni la main, ni le grand coffre. */
const inBag = (i: number) => i >= 0 && i < CHEST && i !== HAND;

/**
 * Bulle de la malle. Souris : glisser, ou cliquer pour prendre puis cliquer pour poser.
 * Clavier et manette : direction pour choisir, saut pour prendre ou poser.
 */
export class Bubble {
  private layer = document.getElementById('bag')!;
  private bubble = document.getElementById('bubble')!;
  private name = document.getElementById('item-name')!;
  private text = document.getElementById('item-text')!;
  private ghost = document.getElementById('ghost')!;
  private slots: HTMLElement[] = [];
  private opened = false;
  private focus = 0;
  private hovered = -1;
  private carried: { from: number; x: number; y: number; dragging: boolean; since: number } | null = null;
  private drawn = '';
  private repeat = 0;
  /** La malle dort ailleurs : ses cases ne servent plus. */
  private away = false;
  /** Atelier : les cases montrent ce que le coffre peut fabriquer. */
  private workshop = false;
  private toggle = document.getElementById('open-atelier')!;
  private painted = '';

  constructor(private game: Game, private icons: Record<Item, string>) {
    // Les dessins du dossier carnet/ passent devant les croquis automatiques.
    void personalDrawings(['roue', 'engrenage', 'bobine'], 320).then((own) => {
      Object.assign(this.icons, own);
      this.drawn = '';
    });
    const grid = document.getElementById('slots')!;
    const store = document.getElementById('store')!;
    for (let i = 0; i < CHEST + CHEST_SLOTS; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.setAttribute('role', 'option');
      slot.dataset.slot = String(i);
      (i === HAND ? document.getElementById('hand')! : i < CHEST ? grid : store).append(slot);
      this.slots.push(slot);
    }
    this.layer.addEventListener('pointerdown', (e) => this.down(e));
    this.layer.addEventListener('pointermove', (e) => this.hover(e));
    this.layer.addEventListener('pointerup', (e) => this.up(e));
    this.layer.addEventListener('pointercancel', () => this.release());
    this.layer.addEventListener('contextmenu', (e) => e.preventDefault());
    this.toggle.addEventListener('click', () => this.setWorkshop(!this.workshop));
    // Peint d'avance, pour que la première ouverture soit immédiate.
    setTimeout(() => this.repaint(), 500);
    document.getElementById('close-bag')!.addEventListener('click', () => this.close());
  }

  get open() {
    return this.opened;
  }

  close() {
    this.release();
    this.game.gameplay.bagOpen = false;
  }

  update(dt: number) {
    const { gameplay, input } = this.game;
    if (gameplay.bagOpen !== this.opened) {
      this.opened = gameplay.bagOpen;
      this.layer.classList.toggle('on', this.opened);
      this.layer.inert = !this.opened;
      // Présélectionne ce dont on a besoin, par exemple les graines devant une butte vide.
      this.focus = Math.max(0, gameplay.progress.bag.findIndex((s) => s?.item === gameplay.suggested));
      this.hovered = -1;
      if (this.opened) {
        this.away = gameplay.bagAway;
        this.bubble.classList.toggle('with-store', gameplay.chestOpen);
        this.bubble.classList.toggle('bag-away', this.away);
        if (this.away) this.focus = HAND;
      }
      this.setWorkshop(false);
      if (!this.opened) this.release();
    }
    if (!this.opened) return;
    this.repaint();

    if (input.take('menu') || input.take('act') || input.take('bag')) {
      this.close();
      return;
    }
    if (input.take('book')) {
      this.close();
      gameplay.openNotebook();
      return;
    }
    this.navigate(dt);
    if (input.take('jump')) this.press(this.focus);
    this.place();
    this.draw();
  }

  private setWorkshop(on: boolean) {
    this.release();
    this.workshop = on;
    if (on) this.focus = HAND;
    this.drawn = '';
    this.hovered = -1;
    this.bubble.classList.toggle('workshop', on);
    this.toggle.textContent = on ? 'Retour à la malle' : 'Atelier';
  }

  private build(index: number) {
    const recipe = RECIPES[index];
    if (!recipe || !this.game.gameplay.make(recipe)) return;
    this.close();
  }

  private drawWorkshop(shown: number) {
    const { progress: { bag }, supplies } = this.game.gameplay;
    this.slots.forEach((slot, i) => {
      if (i >= HAND) return;
      const recipe = RECIPES[i];
      slot.replaceChildren(...(recipe ? this.picture({ item: recipe.makes, count: 1 }) : []));
      slot.classList.toggle('missing', !!recipe && !canCraft(bag, recipe, supplies));
      slot.classList.toggle('focus', shown === i && !!recipe);
      slot.setAttribute('aria-label', recipe ? `Fabriquer : ${ITEMS[recipe.makes].name}` : 'Vide');
    });
    const recipe = RECIPES[shown];
    this.name.textContent = recipe ? ITEMS[recipe.makes].name : "L'atelier";
    if (!recipe) {
      this.text.textContent = supplies.length ? 'Je pioche aussi dans le grand coffre, tant qu\'on est à la maison.' : 'Du bois, un peu de ficelle, et je me débrouille.';
      return;
    }
    // Ingrédients : ce qui manque est barré au crayon rouge.
    this.text.replaceChildren('Il faut ', ...needsOf(recipe).flatMap(([item, n], i) => {
      const part = document.createElement('span'), have = countOf(bag, item) + countOf(supplies, item);
      part.className = have >= n ? 'have' : 'lack';
      part.textContent = `${ITEMS[item].name.toLowerCase()} × ${n} (${have})`;
      return i ? [', ', part] : [part];
    }), !canCraft(bag, recipe, supplies) ? '.' : hasRoom(bag, recipe, supplies) ? `. ${recipe.seconds > 12 ? 'Un bon moment' : 'Un moment'} de travail.` : '. Mais la malle est pleine.');
  }

  /** Le dessin n'est refait que si la bulle change de taille. */
  private repaint() {
    const size = `${this.bubble.offsetWidth}x${this.bubble.offsetHeight}@${devicePixelRatio}`;
    if (size === this.painted) return;
    this.painted = size;
    paintBubble(this.bubble, this.slots);
  }

  /** Accroche la bulle au-dessus de la malle, sans jamais sortir de l'écran. */
  private place() {
    const at = this.game.companionOnScreen();
    const { offsetWidth: w, offsetHeight: h } = this.bubble;
    const x = Math.max(16, Math.min(innerWidth - w - 16, at.x * innerWidth - w / 2));
    const y = Math.max(20, Math.min(innerHeight - h - 36, at.y * innerHeight - h - 30));
    this.bubble.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    this.bubble.style.setProperty('--tail', `${Math.max(46, Math.min(w - 46, at.x * innerWidth - x))}px`);
  }

  private navigate(dt: number) {
    const { x, y } = this.game.input.move;
    this.repeat -= dt;
    if (Math.hypot(x, y) < 0.5) {
      this.repeat = 0;
      return;
    }
    if (this.repeat > 0) return;
    this.repeat = 0.22;
    this.hovered = -1;
    // Case la plus proche dans la direction voulue, quelle que soit la disposition.
    const here = this.slots[this.focus].getBoundingClientRect(), side = Math.abs(x) > Math.abs(y);
    let best = -1, score = Infinity;
    this.slots.forEach((slot, i) => {
      const r = slot.getBoundingClientRect();
      if (i === this.focus || !r.width || (this.workshop && i >= HAND) || (this.away && inBag(i))) return;
      const dx = r.x + r.width / 2 - here.x - here.width / 2, dy = r.y + r.height / 2 - here.y - here.height / 2;
      const along = side ? dx * Math.sign(x) : dy * Math.sign(y), across = Math.abs(side ? dy : dx);
      if (along < 6 || (side && across > r.height * 0.8 && i !== HAND)) return;
      if (along + across * 2 < score) {
        score = along + across * 2;
        best = i;
      }
    });
    if (best >= 0) this.focus = best;
  }

  private draw() {
    const { progress, chestOpen } = this.game.gameplay, bag = [...progress.bag, ...Array.from({ length: CHEST - progress.bag.length }, () => null), ...progress.chest];
    const shown = this.hovered >= 0 ? this.hovered : this.focus;
    const state = JSON.stringify([bag, this.game.gameplay.chestOpen, this.carried?.from, shown, this.hovered, this.workshop]);
    if (state === this.drawn) return;
    this.drawn = state;
    // Les rangées des géants pas encore rejoints ne se montrent pas.
    this.slots.forEach((slot, i) => (slot.hidden = i < CHEST && i >= progress.bag.length));
    this.bubble.classList.toggle('many', progress.bag.length > HAND + 5);
    if (this.workshop) return this.drawWorkshop(shown);
    this.slots.forEach((slot, i) => {
      slot.classList.remove('missing');
      const stack = this.away && inBag(i) ? null : bag[i];
      slot.innerHTML = '';
      if (stack) slot.append(...this.picture(stack));
      slot.classList.toggle('lifted', this.carried?.from === i);
      slot.classList.toggle('focus', shown === i);
      slot.setAttribute('aria-selected', String(shown === i));
      const place = i === HAND ? 'En main' : i < CHEST ? `Case ${i < HAND ? i + 1 : i}` : `Grand coffre, case ${i - CHEST + 1}`;
      slot.setAttribute('aria-label', stack ? `${place} : ${ITEMS[stack.item].name}, ${stack.count}` : `${place} : vide`);
    });
    const about = this.carried ? bag[this.carried.from] : this.away && inBag(shown) ? null : bag[shown];
    this.name.textContent = about ? ITEMS[about.item].name : shown === HAND ? 'En main' : shown >= CHEST ? 'Le grand coffre' : 'La malle';
    this.text.textContent = about ? ITEMS[about.item].text : shown === HAND ? 'Dépose ici ce que tu veux porter toi-même.' : this.away ? AWAY : chestOpen ? BOTH : HELP;
  }

  private picture({ item, count }: Stack): HTMLElement[] {
    const image = document.createElement('img');
    image.src = this.icons[item];
    image.alt = '';
    image.draggable = false;
    if (count < 2) return [image];
    const number = document.createElement('b');
    number.textContent = String(count);
    return [image, number];
  }

  // --- Prendre et poser ---

  private at(index: number) {
    const { bag, chest } = this.game.gameplay.progress;
    return index < CHEST ? bag[index] : chest[index - CHEST];
  }

  /** Un appui prend l'objet, le suivant le pose. */
  private press(index: number, x = 0, y = 0) {
    const { gameplay } = this.game;
    if (this.workshop) {
      if (index < HAND) this.build(index);
      return;
    }
    if (this.carried) {
      const { from } = this.carried;
      this.release();
      gameplay.moveItem(from, index);
      this.focus = index;
    } else if (this.at(index)) {
      this.carried = { from: index, x, y, dragging: false, since: performance.now() };
      this.focus = index;
      gameplay.touchItem();
      const stack = this.at(index)!;
      this.ghost.replaceChildren(...this.picture(stack));
      this.ghost.classList.toggle('on', x > 0);
      this.follow(x, y);
    }
  }

  private down(e: PointerEvent) {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const index = this.slotAt(e);
    if (this.away && inBag(index)) return this.release();
    if (index >= 0) {
      // Au doigt, pas de survol : le premier appui montre la recette, le second la lance.
      if (this.workshop && e.pointerType === 'touch' && this.focus !== index) {
        this.focus = index;
        this.hovered = -1;
        return;
      }
      // Double-clic ou double appui : passe directement de la malle à la main, ou l'inverse.
      if (this.carried?.from === index && performance.now() - this.carried.since < 380) {
        this.release();
        this.game.gameplay.toggleHand(index);
        return;
      }
      this.press(index, e.clientX, e.clientY);
    } else if (!this.inside(e)) {
      if (this.carried) this.drop();
      else this.close();
    }
  }

  private hover(e: PointerEvent) {
    this.hovered = e.pointerType === 'touch' ? -1 : this.slotAt(e);
    if (!this.carried) return;
    if (Math.hypot(e.clientX - this.carried.x, e.clientY - this.carried.y) > 7 && e.buttons) this.carried.dragging = true;
    this.ghost.classList.add('on');
    this.follow(e.clientX, e.clientY);
    this.ghost.classList.toggle('out', !this.inside(e));
  }

  private up(e: PointerEvent) {
    if (!this.carried?.dragging) return;
    const index = this.slotAt(e);
    if (index >= 0) this.press(index);
    else if (this.inside(e)) this.release();
    else this.drop();
  }

  private drop() {
    const from = this.carried!.from;
    this.release();
    this.game.gameplay.dropItem(from);
  }

  private release() {
    this.carried = null;
    this.ghost.classList.remove('on', 'out');
  }

  private follow(x: number, y: number) {
    this.ghost.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  }

  // Au toucher, l'événement reste attaché à la case de départ : on lit donc la position.
  private under(e: PointerEvent) {
    return document.elementFromPoint(e.clientX, e.clientY);
  }

  private slotAt(e: PointerEvent) {
    return Number(this.under(e)?.closest<HTMLElement>('.slot')?.dataset.slot ?? -1);
  }

  private inside(e: PointerEvent) {
    return !!this.under(e)?.closest('#bubble');
  }
}
