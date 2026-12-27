import { paintBubble } from './bubble-art';
import { personalDrawings } from './drawings';
import { Game } from './game';
import { RECIPES, canCraft, hasRoom, needsOf } from './gameplay/crafting';
import { CHEST, FEEDER, HAND, ITEMS, Item, LAMP, Stack, TRUNK, countOf, FEEDER_STACK } from './gameplay/inventory';
import { LOG_SLOTS } from './gameplay/logs';
import { RESERVE, foodIn } from './gameplay/progress';

const BOTH = 'Double-clic ou double appui : d\'un coffre à l\'autre.';
const AWAY = 'La malle dort là-bas. Double-clic ou double appui : du grand coffre à la main, ou l\'inverse.';
const HELP = 'Glisse un objet pour le ranger, ou hors de la bulle pour le poser au sol.';
const ONE = matchMedia('(pointer: coarse)').matches ? 'appui long : un par un' : 'clic droit : un seul';
const TRUNK_HELP = "Les insectes l'ont vidé. Tout y tient, aussi longtemps qu'on veut. Double-clic : de l'autre côté.";
const LANTERN = `Elle s'y sert toute seule quand sa flamme baisse. Jusqu'à ${RESERVE} graines qui brillent, les diodelles sont les meilleures.`;
const FEED = 'Chacun vient pour ce qu\'il aime. Mélange les graines et les fruits, et il en viendra de plusieurs sortes.';
/** Temps d'appui avant de prendre un par un, puis entre deux objets, en secondes. */
const HOLD = 0.38, NEXT = 0.28;
const moment = (hour: number) => (hour < 3 || hour > 22 ? 'en pleine nuit' : hour > 12 ? 'ce soir' : 'avant le matin');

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
  private carried: { from: number; count: number; x: number; y: number; dragging: boolean; since: number } | null = null;
  /** Appui en cours sur la pile portée : au bout d'un moment, on prend un par un. */
  private held: { left: number; counting: boolean } | null = null;
  private drawn = '';
  private repeat = 0;
  /** La malle dort ailleurs : ses cases ne servent plus. */
  private away = false;
  /** Atelier : les cases montrent ce que le coffre peut fabriquer. */
  private workshop = false;
  private toggle = document.getElementById('open-atelier')!;
  private painted = '';
  private label = document.getElementById('trunk-name') as HTMLInputElement;

  constructor(private game: Game, private icons: Record<Item, string>) {
    // Les dessins du dossier carnet/ passent devant les croquis automatiques.
    void personalDrawings(['roue', 'engrenage', 'bobine'], 320).then((own) => {
      Object.assign(this.icons, own);
      this.drawn = '';
    });
    const grid = document.getElementById('slots')!;
    const store = document.getElementById('store')!, feeder = document.getElementById('feeder')!, lamp = document.getElementById('lamp')!, trunk = document.getElementById('trunk')!;
    for (let i = 0; i < TRUNK + LOG_SLOTS; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.setAttribute('role', 'option');
      slot.dataset.slot = String(i);
      if (i > LAMP) trunk.append(slot);
      else if (i === LAMP) lamp.prepend(slot);
      else if (i >= FEEDER) feeder.insertBefore(slot, document.getElementById('feeder-gauge'));
      else (i === HAND ? document.getElementById('hand')! : i < CHEST ? grid : store).append(slot);
      this.slots.push(slot);
    }
    this.layer.addEventListener('pointerdown', (e) => this.down(e));
    this.layer.addEventListener('pointermove', (e) => this.hover(e));
    this.layer.addEventListener('pointerup', (e) => this.up(e));
    this.layer.addEventListener('pointercancel', () => this.release());
    this.layer.addEventListener('contextmenu', (e) => e.preventDefault());
    this.toggle.addEventListener('click', () => this.setWorkshop(!this.workshop));
    document.getElementById('unbuild')!.addEventListener('click', () => {
      this.close();
      this.game.gameplay.dismantleFeeder();
    });
    // Son nom s'écrit à la main. Entrée ou Échap rend le clavier au jeu.
    this.label.addEventListener('input', () => this.game.gameplay.nameLog(this.label.value));
    this.label.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.label.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Escape') this.label.blur();
    });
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
        this.bubble.classList.toggle('with-feeder', !!gameplay.feederOpen);
        this.bubble.classList.toggle('with-trunk', !!gameplay.logOpen);
        this.label.value = gameplay.logOpen?.name ?? '';
        this.bubble.classList.toggle('bag-away', this.away);
        if (this.away) this.focus = HAND;
      }
      this.setWorkshop(false);
      if (!this.opened) {
        this.release();
        this.label.blur();
      }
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
    if (input.take('sit')) this.pinch(this.focus);
    this.count(dt);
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
    const size = `${this.bubble.offsetWidth}x${this.bubble.offsetHeight}@${devicePixelRatio}${this.bubble.className}`;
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
      if (i === this.focus || !r.width || (this.workshop && i >= HAND) || (this.away && (inBag(i) || i === LAMP))) return;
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
    const { gameplay } = this.game, { progress, chestOpen, feederOpen } = gameplay;
    const bag = this.slots.map((_, i) => this.at(i));
    const shown = this.hovered >= 0 ? this.hovered : this.focus;
    this.drawLamp();
    const state = JSON.stringify([bag, chestOpen, this.carried?.from, this.carried?.count, shown, this.hovered, this.workshop]);
    if (state === this.drawn) return;
    this.drawn = state;
    // Les rangées des géants pas encore rejoints ne se montrent pas.
    this.slots.forEach((slot, i) => (slot.hidden = i < CHEST && i >= progress.bag.length));
    this.bubble.classList.toggle('many', progress.bag.length > HAND + 5);
    if (this.workshop) return this.drawWorkshop(shown);
    this.slots.forEach((slot, i) => {
      slot.classList.remove('missing');
      const taken = this.carried?.from === i ? this.carried.count : 0, whole = this.away && (inBag(i) || i === LAMP) ? null : bag[i];
      // Une partie de la pile est déjà au bout des doigts : la case montre ce qui reste.
      const stack = whole && taken && taken < whole.count ? { ...whole, count: whole.count - taken } : whole;
      slot.innerHTML = '';
      if (stack) slot.append(...this.picture(stack));
      slot.classList.toggle('lifted', !!whole && taken >= whole.count);
      slot.classList.toggle('focus', shown === i);
      slot.setAttribute('aria-selected', String(shown === i));
      const place = i > LAMP ? `Tronc creux, case ${i - TRUNK + 1}` : i === HAND ? 'En main' : i === LAMP ? 'Lanterne' : i >= FEEDER ? `Mangeoire, case ${i - FEEDER + 1}` : i < CHEST ? `Case ${i < HAND ? i + 1 : i}` : `Grand coffre, case ${i - CHEST + 1}`;
      slot.setAttribute('aria-label', stack ? `${place} : ${ITEMS[stack.item].name}, ${stack.count}` : `${place} : vide`);
    });
    if (feederOpen) {
      const n = foodIn(feederOpen), full = feederOpen.food.length * FEEDER_STACK;
      document.getElementById('feeder-gauge')!.style.setProperty('--full', String(n / full));
      document.getElementById('feeder-text')!.textContent = n ? `${n} sur ${full}` : 'Vide';
    }
    const about = this.carried ? bag[this.carried.from] : this.away && inBag(shown) ? null : bag[shown];
    const empty = shown === HAND ? 'En main' : shown > LAMP ? 'Le tronc creux' : shown === LAMP ? 'La lanterne' : shown >= FEEDER ? 'La mangeoire' : shown >= CHEST ? 'Le grand coffre' : 'La malle';
    this.name.textContent = about && !(shown === LAMP && !this.carried) ? ITEMS[about.item].name : empty;
    if (about && about.count > 1 && !this.carried) this.name.append(Object.assign(document.createElement('small'), { textContent: ONE }));
    this.text.textContent = shown === LAMP && !this.carried ? LANTERN : about ? ITEMS[about.item].text
      : shown === HAND ? 'Dépose ici ce que tu veux porter toi-même.' : shown > LAMP ? TRUNK_HELP : shown >= FEEDER ? FEED : this.away ? AWAY : chestOpen ? BOTH : HELP;
  }

  /** La lanterne : sa flamme, et ce qu'elle deviendra cette nuit. */
  private drawLamp() {
    const { progress, vigil } = this.game.gameplay, kept = progress.lantern[0]?.count ?? 0;
    const gauge = document.getElementById('lamp-gauge')!, text = document.getElementById('lamp-text')!;
    gauge.style.setProperty('--full', progress.lamp.toFixed(2));
    gauge.classList.toggle('low', progress.lamp < 0.3);
    const line = {
      dort: "Elle dort. Une diodelle la réveille tout de suite, le jour plus lentement.",
      sec: kept ? 'La terre sèche la vide. Elle entamera sa réserve.' : 'La terre sèche la vide. Il lui faut du vert, ou une diodelle.',
      tient: 'Elle veillera toute la nuit.',
      manque: `Elle s'endormira ${moment(vigil.until)}. ${kept ? 'Encore une diodelle' : 'Une diodelle'}, et elle veille.`,
    }[vigil.state];
    if (text.textContent !== line) text.textContent = line;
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

  private at(index: number): Stack | null {
    const { progress: { bag, chest, lantern }, feederOpen, logOpen } = this.game.gameplay;
    return (index > LAMP ? logOpen?.bag?.[index - TRUNK] : index < CHEST ? bag[index] : index < FEEDER ? chest[index - CHEST] : index < LAMP ? feederOpen?.food[index - FEEDER] : lantern[0]) ?? null;
  }

  /** Un appui prend l'objet, le suivant le pose. */
  private press(index: number, x = 0, y = 0) {
    if (this.workshop) {
      if (index < HAND) this.build(index);
      return;
    }
    if (this.carried) {
      const { from, count } = this.carried, stack = this.at(from);
      this.release();
      this.game.gameplay.moveItem(from, index, stack && count < stack.count ? count : undefined);
      this.focus = index;
    } else this.take(index, this.at(index)?.count ?? 0, x, y);
  }

  private take(index: number, count: number, x: number, y: number) {
    if (!count) return;
    this.carried = { from: index, count, x, y, dragging: false, since: performance.now() };
    this.focus = index;
    this.game.gameplay.touchItem();
    this.ghost.classList.toggle('on', x > 0);
    this.follow(x, y);
    this.drawGhost();
  }

  private drawGhost() {
    const { carried } = this, stack = carried && this.at(carried.from);
    if (stack) this.ghost.replaceChildren(...this.picture({ item: stack.item, count: carried.count }));
  }

  /** Un seul à la fois : on en prend un, puis un autre ; au-dessus d'une autre case, on en pose un. */
  private pinch(index: number, x = 0, y = 0) {
    if (this.workshop || index < 0) return;
    const { carried } = this;
    if (!carried) return this.take(index, this.at(index) ? 1 : 0, x, y);
    const stack = this.at(carried.from);
    if (!stack) return this.release();
    if (carried.from === index) {
      if (carried.count < stack.count) this.game.gameplay.touchItem();
      carried.count = Math.min(stack.count, carried.count + 1);
    } else if (this.game.gameplay.moveItem(carried.from, index, 1) && --carried.count <= 0) return this.release();
    this.drawGhost();
  }

  /** Appui long : la pile repart à un, puis monte tant qu'on reste appuyé. */
  private count(dt: number) {
    const { held, carried } = this;
    if (!held || !carried || carried.dragging) return;
    if ((held.left -= dt) > 0) return;
    // Par un d'abord, puis de plus en plus vite : une pile peut en tenir soixante-quatre.
    held.left = NEXT / (1 + (held.counting ? carried.count : 0) / 5);
    const stack = this.at(carried.from);
    if (!stack || stack.count < 2 || (held.counting && carried.count >= stack.count)) return;
    carried.count = held.counting ? carried.count + 1 : 1;
    held.counting = true;
    this.game.gameplay.touchItem();
    this.drawGhost();
  }

  private down(e: PointerEvent) {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const index = this.slotAt(e);
    if (this.away && (inBag(index) || index === LAMP)) return this.release();
    if (e.button === 2) {
      if (index >= 0) this.pinch(index, e.clientX, e.clientY);
      else if (this.carried && !this.inside(e)) this.drop(1);
      return;
    }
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
      const picking = !this.carried;
      this.press(index, e.clientX, e.clientY);
      this.held = picking && this.carried ? { left: HOLD, counting: false } : null;
    } else if (!this.inside(e)) {
      if (this.carried) this.drop();
      else this.close();
    }
  }

  private hover(e: PointerEvent) {
    this.hovered = e.pointerType === 'touch' ? -1 : this.slotAt(e);
    if (!this.carried) return;
    if (Math.hypot(e.clientX - this.carried.x, e.clientY - this.carried.y) > 7 && e.buttons & 1) this.carried.dragging = true;
    this.ghost.classList.add('on');
    this.follow(e.clientX, e.clientY);
    this.ghost.classList.toggle('out', !this.inside(e));
  }

  private up(e: PointerEvent) {
    this.held = null;
    if (!this.carried?.dragging || e.button === 2) return;
    const index = this.slotAt(e);
    if (index >= 0) this.press(index);
    else if (this.inside(e)) this.release();
    else this.drop();
  }

  /** Pose au sol ce qu'on porte, ou seulement `count`. */
  private drop(count = this.carried!.count) {
    const { carried } = this;
    if (!carried) return;
    this.game.gameplay.dropItem(carried.from, count);
    if ((carried.count -= count) <= 0) this.release();
    else this.drawGhost();
  }

  private release() {
    this.carried = this.held = null;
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
