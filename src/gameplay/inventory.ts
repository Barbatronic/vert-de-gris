/**
 * La malle du compagnon : des cases, et une case à part pour ce que tu tiens en main.
 * C'est un robot : ses piles comptent en puissances de deux (idée de Barbatronic). Plus c'est petit, plus il en tient.
 */
export const ITEMS = {
  roue: { name: 'Roue', text: "Un pneu plein, encore souple. Il manque à quelqu'un près du champ.", stack: 1 },
  engrenage: { name: 'Engrenage', text: 'Du cuivre bien taillé. Il ferait tourner une petite machine.', stack: 1 },
  bobine: { name: 'Bobine', text: 'Elle vibre quand on la secoue. Une antenne, peut-être.', stack: 1 },
  graine: { name: 'Graine de diodelle', text: "Elle brille encore un peu. À semer sur une butte pour en avoir plus, en pleine terre pour étendre le vert, ou à donner à la lanterne.", stack: 64 },
  candeline: { name: 'Graine de rondeline', text: "Claire et plate, elle colle aux doigts. La terre s'enrichit là où elle pousse.", stack: 64 },
  braisette: { name: 'Graine de bougiette', text: "Petite, brune et tiède. Elle aime le plein jour, et les insectes l'aiment.", stack: 64 },
  songe: { name: "Graine d'arquebleue", text: "Presque invisible en plein jour. Sur une butte, elle ne grandit que la nuit.", stack: 64 },
  quenouille: { name: "Graine d'équevouille", text: "Un duvet qui s'envole pour un rien. En pleine terre, il lui faut le bord de l'eau.", stack: 64 },
  crosse: { name: 'Poudre de ressougère', text: "Une poussière brune, douce comme du velours. En pleine terre, il lui faut l'ombre d'un arbre pour s'étendre.", stack: 64 },
  ronce: { name: 'Graine de barbelonce', text: "Hérissée de crochets. Elle se contente d'une terre presque morte, et la prépare pour les autres.", stack: 64 },
  tournevisol: { name: 'Graine de tournevisol', text: "Rayée, bien pleine. Elle se tourne toute seule dans la main, vers la fenêtre la plus proche.", stack: 64 },
  epissure: { name: "Grain d'épissure", text: "Doré, dur sous la dent. À semer, ou à laisser dans une mangeoire : les pinsondes l'entendent tomber de loin.", stack: 64 },
  lavrille: { name: 'Graine de lavrille', text: "Un petit ressort violet. Quelques pieds au même endroit, et tous les insectes du coin seront là.", stack: 64 },
  romarteau: { name: 'Brin de romarteau', text: "Il sent si bon qu'il couvre l'odeur du métal. En main, au pas, on approche les bêtes de plus près. Planté tel quel, il reprend.", stack: 64 },
  coqueliclic: { name: 'Graine de coqueliclic', text: "Il y en a mille dans une capsule. Elles n'attendent qu'un coup de vent.", stack: 64 },
  bruyere: { name: 'Graine de bruyécrou', text: "Une limaille mauve, presque de la poussière. Une terre à moitié morte lui suffit.", stack: 64 },
  aigrette: { name: 'Houppe de filaigrette', text: "Elle tient dans le creux de la main et se redresse quand on approche du métal. La lanterne aime ça.", stack: 64 },
  pissenlit: { name: 'Graine de dent-de-scie', text: "Un petit parachute, et une pointe au bout. Souffle, elle fera le reste.", stack: 64 },
  edelvis: { name: "Graine d'édelvis", text: "Un petit pas de vis en feutre. Une terre presque morte lui suffit.", stack: 64 },
  framboulon: { name: 'Framboulon', text: "Une baie rose, vissée d'un quart de tour. À planter pour avoir un buisson, ou à laisser dans une mangeoire pour les gorge-rouilles.", stack: 32 },
  myrtivet: { name: 'Myrtivet', text: "Une baie bleue, ronde comme une tête de rivet. Les mésancles en raffolent. À planter à l'ombre d'un arbre, dans l'ouest.", stack: 32 },
  soudemure: { name: 'Soudemûre', text: "Une baie noire, en petites gouttes soudées. Les pinsondes l'adorent. Plantée au bord du vert, elle fait une bonne haie.", stack: 32 },
  argousier: { name: 'Arcouse', text: "Une baie orange, si acide qu'elle pique la langue comme une pile. Les mésancles l'adorent. Plantée au vent, elle fait une bonne haie.", stack: 32 },
  olivis: { name: 'Olivis', text: "Un fruit vert, pressé d'un tour de vis. Garde-le en main quand ça grince : son huile enlève la rouille. Planté, il donne un tout petit arbre.", stack: 32 },
  aimanite: { name: 'Aimanite', text: "Un champignon qui tire vers le métal. En main, il montre de quel côté chercher un câble ou un fusible. Se replante au pied d'un arbre.", stack: 16 },
  roulemelle: { name: 'Roulemelle', text: "Un champignon plat qui tourne tout seul. Quelqu'un, dans la forêt, en raffole. Garde-la en main et assieds-toi.", stack: 16 },
  chantournelle: { name: 'Chantournelle', text: "Un champignon qui luit. La lanterne en fait une très bonne lumière. Se replante au pied d'un arbre, même mort.", stack: 16 },
  billotte: { name: 'Billotte', text: "Le fruit du tôlier. À planter dans une bonne terre pour avoir un arbre, ou à laisser dans une mangeoire pour les gorge-rouilles.", stack: 16 },
  huilette: { name: 'Huilette', text: "Le fruit du laitonnier, plein d'une huile épaisse et sucrée. Les pinsondes en raffolent. Plantée, elle donne un arbre.", stack: 16 },
  boitelle: { name: 'Boîtelle', text: "Le fruit du chromeau : un petit boîtier bien fermé. Les mésancles savent l'ouvrir. Plantée, elle donne un arbre.", stack: 16 },
  ecaillon: { name: 'Écaillon', text: "Le fruit du paratonnier, serré comme un poing. Les pivolts viennent le chercher. Planté, il donne un arbre.", stack: 16 },
  cable: { name: 'Câble', text: "Un rouleau de vieux câble. Le cuivre est encore bon. Il en faut un pour réparer un pylône.", stack: 8 },
  fusible: { name: 'Fusible', text: "Un petit tube de verre, avec un fil dedans qui n'a pas brûlé. Il en faut un pour réparer un pylône.", stack: 8 },
  aube: { name: 'Bras à manivelle', text: "Un petit bras de cuivre, la main encore serrée sur une manivelle. Quelqu'un doit le chercher, du côté de la mare.", stack: 1 },
  branche: { name: 'Branche', text: "Encore solide. Cassée sur un arbre, ou tombée un jour de grand vent.", stack: 16 },
  fibre: { name: 'Filasse', text: "La même qu'autour des raccords, sauf que celle-ci pousse. Tordue, elle fait une bonne ficelle.", stack: 32 },
  lentille: { name: 'Lentille', text: "L'œil d'une machine éteinte. Tout ce qu'on regarde à travers change de taille.", stack: 1 },
  houe: { name: 'Houe', text: "En main, elle creuse une butte là où la terre vit encore. Sur une butte, une fleur rend jusqu'à trois graines. Vide trois jours, la butte s'efface.", stack: 1 },
  pince: { name: 'Pince de bois', text: 'En main, elle permet de saisir ce qui pique sans y laisser les doigts.', stack: 1 },
  loupe: { name: 'Loupe', text: 'En main, on avance à petits pas. Les insectes ne remarquent presque rien.', stack: 1 },
  longuevue: { name: 'Longue-vue', text: "En main, elle rapproche ce qui s'enfuirait. À pointer sur un animal, de loin.", stack: 1 },
  mangeoire: { name: 'Mangeoire', text: "À prendre en main et à poser. Garnie de fruits, elle fait venir les oiseaux de cet arbre. Des graines suffisent aux gorge-rouilles. Ils y restent longtemps, et se laissent regarder.", stack: 4 },
  gite: { name: 'Gîte à insectes', text: "Des tiges creuses bien serrées. À poser près des fleurs : les insectes s'y posent sans bouger, et on peut enfin s'approcher.", stack: 4 },
  couvercle: { name: 'Couvercle', text: "Des baguettes ficelées, et une poignée. Il attend un vieux tronc bien creux : dessous, on pourrait ranger beaucoup de choses.", stack: 4 },
  toile: { name: 'Voile', text: "Un grand triangle de filasse tressée. À prendre en main, et à tendre entre l'épaule du géant et le vieux pylône.", stack: 1 },
} as const;

/** Objets que l'on pose dans le décor. */
export const PLACEABLE = ['mangeoire', 'gite'] as const;
export type Placeable = (typeof PLACEABLE)[number];
export const isPlaceable = (item: string | undefined): item is Placeable => PLACEABLE.includes(item as Placeable);

export type Item = keyof typeof ITEMS;
export interface Stack { item: Item; count: number }
export type Bag = (Stack | null)[];

export const BAG_SLOTS = 8;
/** Dernière case du tableau : la main du personnage. */
export const HAND = BAG_SLOTS;

/** Une rangée de plus par géant rejoint. Elles suivent la main dans le tableau : les cases d'avant gardent leur numéro. */
export const ROW = 4, ROWS_MORE = 3;
/** Agrandit la malle à `rows` rangées en plus. Elle ne rétrécit jamais. */
export function enlarge(bag: Bag, rows: number) {
  while (bag.length < BAG_SLOTS + 1 + Math.min(ROWS_MORE, rows) * ROW) bag.push(null);
}

export const newBag = (): Bag => Array.from({ length: BAG_SLOTS + 1 }, () => null);

/** Malles endormies trop loin : tant qu'une malle est ici, seule la main compte, pour prendre comme pour employer. */
const lone = new WeakSet<Bag>();
export const onlyHand = (bag: Bag, yes: boolean) => void (yes ? lone.add(bag) : lone.delete(bag));

export const countOf = (bag: Bag, item: Item) => bag.reduce((sum, s, i) => sum + (s?.item === item && (i === HAND || !lone.has(bag)) ? s.count : 0), 0);

/** Range dans la malle, jamais dans la main, sauf si la malle est hors d'atteinte. Renvoie ce qui n'a pas trouvé de place. */
export const add = (bag: Bag, item: Item, count = 1): number => (lone.has(bag) ? palm(bag, item, count) : fill(bag, item, count, HAND));

/** Complète les piles semblables, puis les cases vides, sauf la case `skip`. */
function fill(bag: Bag, item: Item, count: number, skip = -1, most = Infinity): number {
  const size = bag.length;
  const max = Math.min(most, ITEMS[item].stack);
  for (let i = 0; i < size && count > 0; i++) {
    const slot = bag[i];
    if (i === skip || slot?.item !== item || slot.count >= max) continue;
    const moved = Math.min(count, max - slot.count);
    slot.count += moved;
    count -= moved;
  }
  for (let i = 0; i < size && count > 0; i++) {
    if (i === skip || bag[i]) continue;
    const moved = Math.min(count, max);
    bag[i] = { item, count: moved };
    count -= moved;
  }
  return count;
}

/** Tout dans la main, rien dans la malle. Renvoie ce qui n'a pas tenu. */
export function palm(bag: Bag, item: Item, count: number): number {
  const hand = bag[HAND];
  if (hand && hand.item !== item) return count;
  const held = hand?.count ?? 0, moved = Math.min(count, ITEMS[item].stack - held);
  if (moved > 0) bag[HAND] = { item, count: held + moved };
  return count - moved;
}

/** Complète d'abord la pile tenue en main si c'est le même objet, puis range le reste dans la malle. */
export function gather(bag: Bag, item: Item, count = 1): { inHand: number; left: number } {
  if (lone.has(bag)) {
    const left = palm(bag, item, count);
    return { inHand: count - left, left };
  }
  const hand = bag[HAND];
  const inHand = hand?.item === item ? Math.min(count, ITEMS[item].stack - hand.count) : 0;
  if (hand && inHand) hand.count += inHand;
  return { inHand, left: add(bag, item, count - inHand) };
}

/** Consomme un exemplaire, en commençant par la main. */
export function useOne(bag: Bag, item: Item): boolean {
  for (let i = bag.length - 1; i >= 0; i--) {
    const slot = bag[i];
    if (slot?.item !== item || (i !== HAND && lone.has(bag))) continue;
    if (--slot.count === 0) bag[i] = null;
    return true;
  }
  return false;
}

/** Déplace une pile : complète une pile semblable, sinon échange les deux cases. */
export function move(bag: Bag, from: number, to: number) {
  const a = bag[from], b = bag[to];
  if (!a || from === to) return;
  if (b?.item === a.item) {
    const moved = Math.min(a.count, ITEMS[a.item].stack - b.count);
    if (moved > 0) {
      b.count += moved;
      a.count -= moved;
      if (a.count === 0) bag[from] = null;
      return;
    }
  }
  bag[to] = a;
  bag[from] = b;
}

// --- Le grand coffre du géant ---

export const CHEST_SLOTS = 24;
/** Le coffre suit la malle et la main dans la numérotation des cases. */
export const CHEST = HAND + 1 + ROWS_MORE * ROW;

/** La mangeoire ouverte, puis la réserve de la lanterne, continuent la numérotation. */
export const FEEDER = CHEST + CHEST_SLOTS, FEEDER_SLOTS = 3;
/** Une mangeoire se regarnit de temps en temps : ses cases sont petites. */
export const FEEDER_STACK = 8;
export const LAMP = FEEDER + FEEDER_SLOTS;
/** Enfin, les cases du tronc creux ouvert. */
export const TRUNK = LAMP + 1;

/** Une case, où qu'elle soit : ce qu'elle accepte, et combien. */
export interface Slot { bag: Bag; index: number; max?: number; accepts?: (item: Item) => boolean }

/**
 * Déplace `count` objets d'une case à l'autre, ou toute la pile. Complète une pile semblable ;
 * une pile entière échange sa place avec un autre objet. Faux si rien n'a bougé.
 */
export function shift(from: Slot, to: Slot, count = Infinity): boolean {
  const a = from.bag[from.index], b = to.bag[to.index];
  if (!a || (from.bag === to.bag && from.index === to.index) || to.accepts?.(a.item) === false) return false;
  const room = (place: Slot, item: Item) => Math.min(ITEMS[item].stack, place.max ?? Infinity);
  const wanted = Math.min(count, a.count);
  if (!b || b.item === a.item) {
    const moved = Math.min(wanted, room(to, a.item) - (b?.count ?? 0));
    if (moved <= 0) return false;
    to.bag[to.index] = { item: a.item, count: (b?.count ?? 0) + moved };
    from.bag[from.index] = a.count > moved ? { item: a.item, count: a.count - moved } : null;
    return true;
  }
  if (wanted < a.count || from.accepts?.(b.item) === false || a.count > room(to, a.item) || b.count > room(from, b.item)) return false;
  to.bag[to.index] = a;
  from.bag[from.index] = b;
  return true;
}

/** Retire `count` objets d'une case. */
export function split(bag: Bag, index: number, count = Infinity): Stack | null {
  const stack = bag[index];
  if (!stack) return null;
  const moved = Math.min(count, stack.count);
  bag[index] = stack.count > moved ? { item: stack.item, count: stack.count - moved } : null;
  return { item: stack.item, count: moved };
}

/** Range dans le grand coffre, dans n'importe quelle case. Renvoie ce qui n'a pas tenu. */
export const stash = (chest: Bag, item: Item, count = 1, most = Infinity): number => fill(chest, item, count, -1, most);

/** Range une pile entière de l'autre côté, sans choisir la case. Renvoie ce qui n'a pas tenu. */
export function stow(bag: Bag, chest: Bag, from: number): number {
  const source = from < CHEST ? bag : chest, index = from < CHEST ? from : from - CHEST, stack = source[index];
  if (!stack) return 0;
  const left = from < CHEST ? fill(chest, stack.item, stack.count) : add(bag, stack.item, stack.count);
  source[index] = left ? { ...stack, count: left } : null;
  return left;
}
