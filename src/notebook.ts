import { personalDrawings } from './drawings';
import { Game } from './game';
import { ANIMALS, Animal, FAUNA } from './gameplay/bestiary';
import { SHEETS, isAnimal, nameOf, isMale } from './gameplay/intro';
import { PAGES, canTear } from './gameplay/album';
import { momentOf } from './gameplay/field-notes';
import type { NotebookView, Section } from './gameplay/gameplay';
import { SPECIES, SPECIES_NAMES, Species, isBush, isMushroom } from './gameplay/species';
import { TREES, TREE_NAMES, Tree, isTree } from './gameplay/trees';
import { pictures } from './settings';
import { paintBook } from './sketchbook';

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'clairiere', label: 'La prairie' },
  { id: 'herbier', label: 'Herbier' },
  { id: 'bestiaire', label: 'Bestiaire' },
  { id: 'liens', label: 'Les liens' },
  { id: 'croquis', label: 'Croquis' },
];

/** L'herbier range les plantes, puis les arbres. */
const HERBARIUM: readonly (Species | Tree)[] = [...SPECIES_NAMES, ...TREE_NAMES];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SVG = 'http://www.w3.org/2000/svg';

/** Carnet de terrain : le paysage peint sur place, l'herbier, le bestiaire et les liens entre eux. */
export class Notebook {
  private layer = $('carnet');
  private book = $('book');
  private plate = $('plate');
  private pencil = $<HTMLImageElement>('plate-pencil');
  private color = $<HTMLImageElement>('plate-color');
  private notes = $('notes');
  private web = $('web');
  private pages = $('pages');
  private tabs = new Map<Section, HTMLButtonElement>();
  /** Dessins qui remplacent les planches : fichiers du dossier carnet, puis ceux faits en jeu. */
  private files: Partial<Record<string, string>> = {};
  private mine: Partial<Record<string, string>> = {};
  private sketch = '';
  /** Ouvert pour choisir un dessin à montrer au géant. */
  private showing = false;
  private draw = $<HTMLButtonElement>('draw-own');
  private opened = false;
  private section: Section = 'clairiere';
  private species: Species | Tree = 'lueur';
  private animal: Animal = 'papillon';
  private page = '';
  private sure = false;
  private tear = $<HTMLButtonElement>('tear');
  private painted = '';
  private repeat = 0;

  constructor(private game: Game) {
    void personalDrawings([...HERBARIUM, ...ANIMALS], 640).then((own) => (this.files = own));
    this.draw.addEventListener('click', () => this.showing && this.section === 'croquis' ? game.gameplay.showGiant(this.sketch) : game.gameplay.openDesk(this.section === 'herbier' ? { subject: this.species } : this.section === 'bestiaire' ? { subject: this.animal } : {}));
    for (const { id, label } of SECTIONS) {
      const tab = button(label, () => this.show({ section: id }));
      $('sections').append(tab);
      this.tabs.set(id, tab);
    }
    this.layer.addEventListener('pointerdown', (e) => {
      if (e.target === this.layer) this.close();
    });
    this.layer.addEventListener('contextmenu', (e) => e.preventDefault());
    $('close-carnet').addEventListener('click', () => this.close());
    this.tear.addEventListener('click', () => this.tearOut());
    $('open-carnet').addEventListener('click', () => {
      game.gameplay.bagOpen = false;
      game.gameplay.openNotebook();
    });
  }

  private get own() {
    return { ...this.files, ...this.mine };
  }

  /** Le dernier dessin de chaque plante prend la place de sa planche. */
  private async gather() {
    const mine: Partial<Record<string, string>> = {};
    for (const { id, subject } of this.game.gameplay.progress.croquis) {
      const url = subject && (await pictures.url(id));
      if (url) mine[subject] = url;
    }
    this.mine = mine;
  }

  close() {
    this.game.gameplay.notebook = null;
  }

  update(dt: number) {
    const { gameplay, input } = this.game;
    const wanted = gameplay.notebook;
    if (!!wanted !== this.opened) {
      this.opened = !!wanted;
      this.layer.classList.toggle('on', this.opened);
      this.layer.inert = !this.opened;
      if (wanted) {
        this.showing = !!wanted.show;
        this.repaint();
        void this.gather().then(() => gameplay.notebook === wanted && this.show(wanted));
      }
    }
    if (!this.opened) return;
    this.repaint();
    if (input.take('menu') || input.take('book') || input.take('act') || input.take('jump')) return this.close();
    if (input.take('sit') && !this.tear.hidden) this.tearOut();
    this.navigate(dt);
  }

  /** Gauche/droite : page suivante. Haut/bas : section suivante. */
  private navigate(dt: number) {
    const { x, y } = this.game.input.move;
    this.repeat -= dt;
    if (Math.hypot(x, y) < 0.5) this.repeat = 0;
    else if (this.repeat <= 0) {
      this.repeat = 0.3;
      if (Math.abs(y) > Math.abs(x)) this.show({ section: turn(SECTIONS.map((s) => s.id), this.section, y) });
      else if (this.section === 'clairiere') {
        const { album } = this.game.gameplay.progress;
        if (album.length) this.turnTo(turn(album.map((p) => p.id), this.page, x));
      } else if (this.section === 'croquis') {
        const { croquis } = this.game.gameplay.progress;
        if (croquis.length) this.lookAt(turn(croquis.map((c) => c.id), this.sketch, x));
      } else if (this.section === 'herbier') this.show({ section: 'herbier', ...pageOf(turn(HERBARIUM, this.species, x)) });
      else if (this.section === 'bestiaire') this.show({ section: 'bestiaire', animal: turn(ANIMALS, this.animal, x) });
    }
  }

  private show(view: NotebookView) {
    this.section = view.section ?? this.section;
    this.species = view.species ?? view.tree ?? this.species;
    this.animal = view.animal ?? this.animal;
    this.book.dataset.section = this.section;
    this.tabs.forEach((tab, id) => tab.setAttribute('aria-current', String(id === this.section)));
    this.pages.replaceChildren();
    this.web.replaceChildren();
    this.tear.hidden = this.draw.hidden = true;
    this.plate.className = '';
    if (this.section === 'clairiere') this.showLand(view);
    else if (this.section === 'herbier') this.showPlant(view.fresh);
    else if (this.section === 'bestiaire') this.showAnimal(view.fresh);
    else if (this.section === 'croquis') this.showSketch(view.fresh);
    else this.showLinks();
  }

  // --- Croquis : ce que le joueur dessine lui-même ---

  private showSketch(fresh?: NotebookView['fresh']) {
    const { croquis } = this.game.gameplay.progress;
    if (fresh || !croquis.some((c) => c.id === this.sketch)) this.sketch = croquis[croquis.length - 1]?.id ?? '';
    const page = croquis.find((c) => c.id === this.sketch), room = croquis.length < SHEETS;
    this.sheetThumbs();
    this.askTear(false);
    this.draw.hidden = !room;
    this.draw.textContent = 'Nouveau dessin';
    this.tear.hidden = !page || this.showing;
    if (this.showing) {
      this.draw.hidden = !page;
      this.draw.textContent = 'Montrer au géant';
    }
    if (!page) {
      this.plate.className = 'empty';
      return this.write([['h2', 'Croquis'], ['p', "Des pages pour rien, ou pour tout. Dessiner, c'est encore la meilleure façon de regarder."]]);
    }
    this.plate.className = fresh ? 'known sketch fresh-dessin' : 'known sketch';
    this.pencil.alt = page.subject ? `Mon dessin : ${nameOf(page.subject)}` : 'Mon dessin';
    this.pencil.removeAttribute('src');
    void pictures.url(page.id).then((url) => url && this.sketch === page.id && this.section === 'croquis' && (this.pencil.src = url));
    const name = page.subject ? nameOf(page.subject) : '';
    this.write([
      ['h2', name || 'Croquis'], ['p.when', `Jour ${page.day}`],
      ...(name ? [["p", `D'après nature. Il a sa place dans ${page.subject && isAnimal(page.subject) ? 'le bestiaire' : "l'herbier"}.`] as [string, string]] : []),
      ...(page.shown ? [['p.todo', "Le géant l'a vu."] as [string, string]] : []),
      ...(room ? [] : [['p.lost', "Plus une feuille. Pour dessiner, il faut en arracher une."] as [string, string]]),
    ]);
  }

  private sheetThumbs() {
    this.pages.replaceChildren(...this.game.gameplay.progress.croquis.map(({ id, day }) => {
      const tab = button('', () => this.lookAt(id));
      tab.setAttribute('aria-label', `Dessin du jour ${day}`);
      tab.setAttribute('aria-current', String(id === this.sketch));
      void pictures.url(id).then((url) => {
        if (!url) return;
        const image = document.createElement('img');
        image.src = url;
        image.alt = '';
        tab.append(image);
      });
      return tab;
    }));
  }

  private lookAt(id: string) {
    this.sketch = id;
    this.show({ section: 'croquis' });
  }

  // --- La clairière, telle qu'elle était la dernière fois ---

  private showLand(view: NotebookView) {
    const { album, day } = this.game.gameplay.progress;
    if (view.fresh === 'paysage' || !this.page) this.page = album[album.length - 1]?.id ?? '';
    const index = Math.max(0, album.findIndex((p) => p.id === this.page)), page = album[index];
    this.albumThumbs(index);
    this.askTear(false);
    if (!page) {
      this.plate.className = 'unknown';
      this.write([['h2', 'La prairie'], ['p', `Les ${PAGES} pages sont encore blanches. Il faudrait que je m'assoie, que je trouve une belle vue, et que je la peigne.`], ['p', "En peignant, je remarque des choses : une fleur qui a soif, un endroit où une plante voudrait bien venir."]]);
      return;
    }
    this.page = page.id;
    this.plate.className = view.fresh === 'paysage' ? 'known land fresh-dessin' : 'known land';
    this.pencil.alt = `Aquarelle du jour ${page.day}`;
    this.pencil.removeAttribute('src');
    void pictures.url(page.id).then((url) => {
      if (this.page !== page.id || this.section !== 'clairiere') return;
      if (url) this.pencil.src = url;
      else this.plate.className = 'unknown';
    });
    const age = day - page.day;
    this.write([
      ['h2', `Jour ${page.day}`],
      ['p.when', `${momentOf(page.hour)}, ${page.sky.toLowerCase()}${age > 0 ? `. ${age === 1 ? "C'était hier." : `Il y a ${age} jours.`}` : ''}`],
      ...(view.full ? [['p.lost', "Plus une page blanche. Pour peindre aujourd'hui, il faut en arracher une."] as [string, string]] : []),
      ...page.notes.map((n): [string, string] => ['p.note', n]),
      ...(index === 0 && album.length > 1 ? [['p.todo', "Ma première page. Celle-là, je la garde."] as [string, string]] : []),
    ]);
    this.tear.hidden = !canTear(album, index);
  }

  /** Toutes les pages du carnet, blanches comprises : on voit ce qu'il en reste. */
  private albumThumbs(current: number) {
    const { album } = this.game.gameplay.progress;
    this.pages.replaceChildren(...Array.from({ length: PAGES }, (_, i) => {
      const page = album[i];
      const tab = button('', () => page && this.turnTo(page.id));
      tab.disabled = !page;
      tab.setAttribute('aria-label', page ? `Jour ${page.day}` : 'Page blanche');
      if (!page) return tab;
      tab.setAttribute('aria-current', String(i === current));
      void pictures.url(page.id).then((url) => {
        if (!url) return;
        const image = document.createElement('img');
        image.src = url;
        image.alt = '';
        tab.append(image);
      });
      return tab;
    }));
  }

  private turnTo(page: string) {
    this.page = page;
    this.show({ section: 'clairiere' });
  }

  /** On n'arrache pas une page par mégarde : il faut le dire deux fois. */
  private askTear(sure: boolean) {
    this.sure = sure;
    this.tear.textContent = this.section === 'croquis' ? (sure ? 'Vraiment ?' : 'Arracher') : sure ? 'Vraiment ? Elle sera perdue' : 'Arracher la page';
    this.tear.classList.toggle('sure', sure);
  }

  private tearOut() {
    if (this.tear.hidden) return;
    if (!this.sure) return this.askTear(true);
    const { gameplay } = this.game, { album, croquis } = gameplay.progress;
    if (this.section === 'croquis') {
      const at = croquis.findIndex((c) => c.id === this.sketch);
      if (!gameplay.tearSketch(at)) return;
      this.sketch = croquis[Math.min(at, croquis.length - 1)]?.id ?? '';
      void this.gather();
      return this.show({ section: 'croquis' });
    }
    const index = album.findIndex((p) => p.id === this.page);
    if (!gameplay.tear(index)) return;
    this.turnTo(album[Math.min(index, album.length - 1)].id);
  }

  // --- Herbier ---

  private showPlant(fresh?: NotebookView['fresh']) {
    const species = this.species, { gameplay } = this.game;
    if (isTree(species)) return this.showTree(species, fresh);
    const known = gameplay.progress.herbier[species], info = SPECIES[species];
    this.plate.className = known ? (fresh ? `known fresh-${fresh}` : 'known') : 'unknown';
    this.plate.classList.toggle('colored', known >= 2);
    if (known) {
      const own = this.own[species], drawn = own ? null : this.game.drawPlant(species);
      this.pencil.src = own ?? drawn!.pencil;
      this.color.src = own ?? drawn!.color;
      this.plate.classList.toggle('own', !!own && !this.mine[species]);
      this.draw.hidden = gameplay.progress.croquis.length >= SHEETS;
      this.draw.textContent = `${isMale(species) ? 'Le' : 'La'} ${this.mine[species] ? 'redessiner' : 'dessiner moi-même'}`;
      this.pencil.alt = `Dessin : ${info.name}`;
    }

    const lines: [string, string][] = known ? [['h2', info.name], ['p', info.habitat]] : [['h2', '?'], ['p', "Je n'ai pas encore croisé cette plante, ou pas pris le temps de la regarder."]];
    if (known) {
      // Trois effets, toujours dans le même ordre : on voit aussi ce qu'il reste à apprendre.
      lines.push(['p.use', `Dehors : ${info.wild}`]);
      // D'un buisson, on apprend tout en goûtant ses baies.
      if (isBush(species) && known < 3) lines.push(['p.todo', 'Ses baies : il faudrait en cueillir.']);
      else {
        lines.push(known >= 2 ? ['p.use', `Lanterne : ${info.lamp}`] : ['p.todo', 'Lanterne : il faudrait en cueillir une.']);
        lines.push(known >= 3 ? ['p.use', `Sur une butte : ${info.use}`] : ['p.todo', 'Sur une butte : à essayer.']);
      }
    }
    if (known && !isMushroom(species) && !isBush(species)) {
      const left = gameplay.wildLeft(species);
      if (left === 0) lines.push(['p.lost', gameplay.hasSeed(species) ? "Il n'y en a plus une seule dehors. Mais il me reste une graine. Il suffit d'une." : "Il n'y en a plus une seule dehors."]);
      else if (left < 4 && gameplay.hasSeed(species)) lines.push(['p.todo', "J'ai une graine. Il faudrait la semer au bord du vert, là où la terre commence à vivre."]);
      if (left === 1) lines.push(['p.lost', "C'est la dernière que je vois dehors."]);
    }
    this.write(lines);
    this.herbariumThumbs();
  }

  private showTree(tree: Tree, fresh?: NotebookView['fresh']) {
    const known = this.game.gameplay.progress.arbres.includes(tree), info = TREES[tree];
    this.plate.className = known ? (fresh ? `known colored fresh-${fresh}` : 'known colored') : 'unknown';
    if (known) {
      const own = this.own[tree], drawn = own ? null : this.game.drawPlant(tree);
      this.pencil.src = own ?? drawn!.pencil;
      this.color.src = own ?? drawn!.color;
      this.plate.classList.toggle('own', !!own && !this.mine[tree]);
      this.draw.hidden = this.game.gameplay.progress.croquis.length >= SHEETS;
      this.draw.textContent = this.mine[tree] ? 'Le redessiner' : 'Le dessiner moi-même';
      this.pencil.alt = `Dessin : ${info.name}`;
    }
    this.write(known
      ? [['h2', info.name], ['p', info.portrait], ['p.use', `Ce qu'il apporte : ${info.gives} Il donne du bois et de l'ombre.`], ['p.todo', info.wonder]]
      : [['h2', '?'], ['p', "Un arbre que je n'ai pas encore dessiné. Il faudrait me planter devant, et lever les yeux."]]);
    this.herbariumThumbs();
  }

  private herbariumThumbs() {
    const { herbier, arbres } = this.game.gameplay.progress;
    this.thumbs(HERBARIUM, this.species, (s) => {
      if (isTree(s)) return arbres.includes(s) ? { label: TREES[s].name, image: this.own[s] ?? this.game.drawPlant(s).color } : null;
      return herbier[s] ? { label: SPECIES[s].name, image: this.own[s] ?? this.game.drawPlant(s)[herbier[s] >= 2 ? 'color' : 'pencil'] } : null;
    }, (s) => this.show({ section: 'herbier', ...pageOf(s) }));
    // Les arbres sur leur propre ligne.
    const gap = document.createElement('i');
    this.pages.insertBefore(gap, this.pages.children[SPECIES_NAMES.length]);
  }

  // --- Bestiaire : pour l'instant, seulement des silhouettes ---

  private showAnimal(fresh?: NotebookView['fresh']) {
    const { gameplay } = this.game, seen = gameplay.progress.bestiaire[this.animal], info = FAUNA[this.animal];
    const near = seen === 2;
    this.plate.className = near ? (fresh ? `known fresh-${fresh}` : 'known') : seen ? 'known glimpse' : 'unknown';
    if (seen) {
      this.pencil.src = this.own[this.animal] ?? this.game.drawAnimal(this.animal);
      this.draw.hidden = !near || gameplay.progress.croquis.length >= SHEETS;
      this.draw.textContent = this.mine[this.animal] ? 'Le redessiner' : 'Le dessiner moi-même';
      this.pencil.alt = near ? `Dessin : ${info.name}` : 'Croquis flou';
    }
    this.write(near
      ? [['h2', info.name], ['p', info.portrait], ['p.use', info.role]]
      : seen
      ? [['h2', info.unknown], ['p', info.glimpse], ['p.todo', info.want]]
      : [['h2', '?'], ['p', "J'ai cru voir quelque chose bouger. En restant assis sans bruit, j'en saurais peut-être plus."]]);
    this.thumbs(ANIMALS, this.animal, (a) => (gameplay.progress.bestiaire[a] ? { label: gameplay.progress.bestiaire[a] === 2 ? FAUNA[a].name : FAUNA[a].unknown, image: this.own[a] ?? this.game.drawAnimal(a), blurred: gameplay.progress.bestiaire[a] < 2 } : null),
      (a) => this.show({ section: 'bestiaire', animal: a }));
  }

  // --- Les liens : seulement ce qu'il a vu de ses yeux ---

  private showLinks() {
    this.write([]);
    const { gameplay } = this.game, { links } = gameplay.progress;
    if (!links.length) {
      const empty = document.createElement('p');
      empty.className = 'todo';
      empty.textContent = "Je ne sais encore rien de cet endroit… Peut-être qu'il faudrait que je m'assoie. Que j'attende un peu, pour voir s'il se passe quelque chose.";
      this.web.append(empty);
      return;
    }
    const animals = ANIMALS.filter((a) => links.some((l) => l.startsWith(a)));
    const plants = HERBARIUM.filter((s) => links.some((l) => l.endsWith(`>${s}`)));
    this.web.classList.toggle('crowded', animals.length > 5 || plants.length > 5);
    const place = (i: number, n: number) => ((i + 0.5) / n) * 100;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    this.web.append(svg);
    for (const link of links) {
      const [animal, plant] = link.split('>') as [Animal, Species | Tree];
      const x1 = place(animals.indexOf(animal), animals.length), x2 = place(plants.indexOf(plant), plants.length);
      const broken = gameplay.wildLeft(plant) === 0;
      // Fil repassé deux fois au crayon, rompu en son milieu si la plante a disparu.
      for (let pass = 0; pass < 2; pass++) {
        const path = document.createElementNS(SVG, 'path');
        const bow = (x2 - x1) * 0.18 + (pass ? 1.2 : -0.6);
        path.setAttribute('d', `M${x1} 34 C${x1 + bow} 48 ${x2 - bow} 54 ${x2} 68`);
        path.setAttribute('class', broken ? 'broken' : 'thread');
        svg.append(path);
      }
    }
    animals.forEach((a, i) => this.web.append(this.node(this.own[a] ?? this.game.drawAnimal(a), gameplay.progress.bestiaire[a] === 2 ? FAUNA[a].name : FAUNA[a].unknown, place(i, animals.length), 18, gameplay.progress.bestiaire[a] === 2 ? '' : 'glimpse')));
    plants.forEach((s, i) => {
      const lost = gameplay.wildLeft(s) === 0, seen = isTree(s) ? (gameplay.progress.arbres.includes(s) ? 2 : 0) : gameplay.progress.herbier[s];
      const image = this.own[s] ?? this.game.drawPlant(s)[seen >= 2 && !lost ? 'color' : 'pencil'];
      this.web.append(this.node(image, seen ? (isTree(s) ? TREES[s].name : SPECIES[s].name) : '?', place(i, plants.length), 83, lost ? 'lost' : seen ? '' : 'glimpse'));
    });
  }

  private node(image: string, label: string, x: number, y: number, kind: string) {
    const figure = document.createElement('figure');
    figure.className = kind;
    figure.style.left = `${x}%`;
    figure.style.top = `${y}%`;
    const picture = document.createElement('img');
    picture.src = image;
    picture.alt = '';
    const caption = document.createElement('figcaption');
    caption.textContent = label;
    figure.append(picture, caption);
    return figure;
  }

  // --- Mise en page ---

  private write(lines: [string, string][]) {
    this.notes.replaceChildren(...lines.map(([kind, text]) => {
      const [tag, name] = kind.split('.');
      const element = document.createElement(tag);
      if (name) element.className = name;
      element.textContent = text;
      return element;
    }));
    this.notes.scrollTop = 0;
  }

  private thumbs<T extends string>(list: readonly T[], current: T, look: (item: T) => { label: string; image: string; blurred?: boolean } | null, pick: (item: T) => void) {
    this.pages.replaceChildren(...list.map((item) => {
      const seen = look(item), tab = button(seen ? '' : '?', () => pick(item));
      if (seen) {
        const image = document.createElement('img');
        image.src = seen.image;
        image.alt = '';
        if (seen.blurred) image.className = 'blurred';
        tab.append(image);
      }
      tab.setAttribute('aria-label', seen?.label ?? 'Inconnu');
      tab.setAttribute('aria-current', String(item === current));
      return tab;
    }));
  }

  private repaint() {
    const w = this.book.offsetWidth, h = this.book.offsetHeight;
    if (`${w}x${h}` === this.painted) return;
    this.painted = `${w}x${h}`;
    paintBook($<HTMLCanvasElement>('book-art'), w, h, w > 640);
  }
}

const pageOf = (name: Species | Tree) => (isTree(name) ? { tree: name } : { species: name });

function button(label: string, run: () => void) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.addEventListener('click', run);
  return element;
}

function turn<T>(list: readonly T[], current: T, direction: number): T {
  return list[(list.indexOf(current) + (direction > 0 ? 1 : -1) + list.length) % list.length];
}
