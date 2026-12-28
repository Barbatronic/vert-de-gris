/**
 * Ce que le personnage écrit quand il s'assoit pour observer.
 * Rien n'est chiffré ni expliqué : il note ce qu'il voit, au joueur d'en tirer les causes.
 */
import type { Animal } from './bestiary';
import { Balance, countKind, isTreeKind, livingArea } from './eco';
import { Progress, fieldHealth, isRepaired } from './progress';
import { TREES, Tree } from './trees';
import { PLACES } from '../world/beacons';
import { Mushroom, SPECIES_NAMES, Species, isMushroom } from './species';

/** Ce qu'il retient de sa dernière observation, pour comparer. */
export interface Survey {
  /** Pieds restants par espèce ce jour-là, pour comparer la fois suivante. */
  counts: Record<Species, number>;
  /** Rayon approximatif de la terre vivante, en mètres. */
  reach: number;
  trees: number;
}

/** Ce qui se passe autour au moment de l'observation. */
export interface Scene { balance: Balance; butterflies: number; birds: number; rain: number; night: number; /** Rouille au moment où il s'est assis. */ stiff?: number }

type Lasting = Exclude<Species, Mushroom>;

const ABSENCE: Record<Lasting, string> = {
  lueur: 'Les nuits sont plus noires. Plus une seule ampoule allumée.',
  candeline: "L'herbe claire est restée vide. Il y avait du blanc, avant.",
  braisette: "Aucune tache orange au soleil. J'ai cherché longtemps.",
  songe: "Du bleu, il n'en reste que dans mes pages.",
  quenouille: "La berge est nue. On voit l'eau d'un bout à l'autre.",
  ronce: 'Plus une épine au bord de la terre sèche.',
  crosse: 'Rien ne pousse plus au pied des arbres. La terre y est sèche.',
  tournevisol: 'Plus une tête dorée pour suivre le soleil.',
  coqueliclic: "Le vent passe, et plus rien ne fait clic.",
  epissure: "Plus un épi. L'herbe jaune ne fait plus de bruit quand on la traverse.",
  romarteau: "Ma manche ne sent plus que le métal.",
  lavrille: 'Ça ne sent plus rien, au sud. Et plus rien ne bourdonne.',
  bruyere: "La lande est redevenue grise. Plus rien ne tinte sous mes pas.",
  aigrette: 'Plus une houppe blanche. Le vent passe à vide.',
  pissenlit: "Plus un seul petit soleil dans l'herbe rase.",
  edelvis: 'Les étoiles grises ont disparu du sol.',
  framboulon: 'Plus de buisson à boulons roses. Mes doigts sont propres, et ça me rend triste.',
  myrtivet: 'Sous les arbres, plus un seul rivet bleu.',
  soudemure: "Au bord, plus de haie noire. Le vent est revenu.",
  argousier: "Plus de haie orange, à l'ouest. Le vent a repris toute la place.",
  olivis: "Plus d'olivisier. Il va falloir faire attention à la pluie.",
};

const RARE: Record<Lasting, string> = {
  lueur: 'Il faut chercher pour trouver une diodelle, maintenant.',
  candeline: "Quelques points blancs dans l'herbe, pas plus.",
  braisette: "L'orange se fait rare.",
  songe: 'Une ou deux clochettes bleues, isolées.',
  quenouille: "La berge s'éclaircit.",
  ronce: 'Les barbelonces sont clairsemées.',
  crosse: 'Presque plus de ressorts sous les arbres.',
  tournevisol: 'Un tournevisol ou deux, qui se tiennent compagnie.',
  coqueliclic: 'Quelques taches rouges, très espacées.',
  epissure: 'Trois épis, et beaucoup de vent autour.',
  romarteau: 'Un seul pied de romarteau. Je le frôle sans rien prendre.',
  lavrille: 'Une seule touffe violette. Les insectes font la queue.',
  bruyere: 'Un coussin mauve ici, un autre là-bas. Entre les deux, du vent.',
  aigrette: 'Deux ou trois houppes blanches. Je retiens mon souffle.',
  pissenlit: "Une dent-de-scie, toute seule. Je n'ose pas souffler dessus.",
  edelvis: "Il faut se baisser et chercher pour trouver un édelvis.",
  framboulon: 'Un seul buisson à boulons roses. Je connais le chemin par cœur.',
  myrtivet: "Un buisson bleu à l'ombre, tout seul.",
  soudemure: 'Un seul soudemûrier. Ça ne fait pas une haie.',
  argousier: "Un seul arcousier. Il tient le vent comme il peut.",
  olivis: "Un seul olivisier. J'économise mon huile.",
};

const EXCUSES = [
  "Mes genoux grincent. L'humidité, sûrement.",
  "Encore ce bruit dans l'épaule. J'ai dû mal dormir.",
  'Mes doigts sont raides, avec cette pluie. Ça passera au soleil.',
];

const NEAR = ["Le vert s'arrête à quelques pas du géant. Après, c'est de la terre.", 'Autour de nous, une petite île verte. Et rien derrière.'];

/** Rayon d'un disque de même surface que la terre vivante. */
export const reachOf = (p: Progress) => Math.sqrt(livingArea(p.eco) / Math.PI);

export function surveyOf(p: Progress): Survey {
  return {
    counts: Object.fromEntries(SPECIES_NAMES.map((s) => [s, countKind(p.eco, s)])) as Record<Species, number>,
    reach: reachOf(p),
    trees: p.eco.plants.filter((t) => isTreeKind(t.kind) && !t.dead).length,
  };
}

export function writeNotes(p: Progress, scene: Scene, before: Survey | null): string[] {
  const now = surveyOf(p), left = now.counts, { balance } = scene;
  // Les plus graves d'abord ; on n'en garde que quelques-unes.
  const worries: string[] = [], remarks: string[] = [];

  // On ne regrette que ce qu'on a connu.
  // Les champignons vont et viennent avec la pluie : leur absence ne dit rien.
  const known = SPECIES_NAMES.filter((s): s is Lasting => !isMushroom(s) && p.herbier[s] > 0);
  for (const s of known) if (left[s] === 0) worries.push(ABSENCE[s]);

  // Jusqu'où va le vert : la mesure la plus honnête de l'équilibre.
  if (before && now.reach < before.reach - 0.8) worries.unshift('La terre nue a gagné du terrain. Elle est plus près que la dernière fois.');
  else if (before && now.reach > before.reach + 1) remarks.unshift("Le vert va plus loin qu'avant. J'ai compté mes pas.");
  else if (now.reach < 9) remarks.push(NEAR[p.day % 2]);
  else if (balance.total > 0.65) remarks.push('Au bord, il pousse des choses que je n\'ai pas semées.');

  // Arbres dépouillés.
  const bare = p.eco.plants.find((t) => isTreeKind(t.kind) && !t.dead && t.g > 0.6 && (t.wood ?? 1) < 0.45);
  if (bare && isTreeKind(bare.kind)) worries.push(p.arbres.includes(bare.kind) ? `On voit le ciel à travers le ${TREES[bare.kind].name.toLowerCase()}. Il a trop donné.` : "On voit le ciel à travers l'arbre. Il a trop donné.");
  if (before && now.trees < before.trees) worries.unshift("Un arbre a séché debout. Je crois que c'est notre faute.");
  else if (before && now.trees > before.trees) remarks.unshift('Un jeune arbre ! Pas plus haut que moi.');

  if (balance.excess > 0.35) worries.push("C'est presque toujours la même plante, partout. C'est joli, mais ça sonne creux.");
  for (const s of known) if (left[s] === 1) worries.push(RARE[s]);

  const health = fieldHealth(p);
  if (health < 0.45) worries.push("Autour du champ, l'herbe est couchée et grise. Elle ne l'était pas.");
  else if (health < 0.8) worries.push("L'herbe pâlit un peu du côté du champ.");

  if (scene.rain > 0.3) remarks.push('Il pleut. Rien ne vole.');
  else if (scene.butterflies === 0 && scene.night < 0.5) worries.push("Pas une aile de toute l'observation. Il n'y a pas assez de fleurs.");
  else if (scene.night < 0.5 && scene.butterflies >= 4) remarks.push("Ça va et vient d'une fleur à l'autre, sans arrêt.");
  if (scene.birds > 0) remarks.push("Un oiseau s'est posé pendant que je dessinais.");
  else if (balance.birds < 0.2 && now.trees > 0) remarks.push("Aucun oiseau. Un seul arbre, ce n'est pas une forêt.");
  // Ce qui chante la nuit, ce sont les cigalvanos (idée de Barbatronic). Tant qu'il ne les connaît pas, il cherche.
  if (scene.night > 0.7 && scene.rain < 0.3 && p.eco.insects > 2) {
    const met = p.bestiaire.cigale === 2 || p.eco.woken?.includes('sud');
    remarks.push(met ? "La nuit, on entend surtout les cigalvanos. On n'en voit pas un seul." : "La nuit, ça chante dans l'herbe, sans s'arrêter. J'ai cherché qui. Ça se tait quand j'approche.");
  }
  if (p.lamp < 0.25) worries.push('La lanterne tire sur le rouge.');
  // Il ne comprend pas, ou ne veut pas comprendre.
  if (Math.max(p.rust, scene.stiff ?? 0) > 0.25) remarks.unshift(EXCUSES[p.day % EXCUSES.length]);
  if (p.places.length < PLACES.length) remarks.push(p.places.length ? `Au loin, ${PLACES.length - p.places.length > 1 ? 'des lumières clignotent' : 'une lumière clignote'} encore dans la poussière.` : 'Dans la poussière, des lumières faibles. Personne ne les a éteintes.');
  if (p.machines && !isRepaired(p)) remarks.push("Le petit robot près du champ n'a toujours pas bougé.");

  if (before) {
    const change = SPECIES_NAMES.reduce((sum, s) => sum + left[s] - (before.counts[s] ?? left[s]), 0);
    if (change >= 3) remarks.unshift("Il y a plus de couleurs que sur ma dernière page.");
    else if (change <= -3) worries.unshift("En comparant avec ma dernière page, il manque des couleurs.");
  }
  if (!worries.length && remarks.length < 2) remarks.push('Tout a l\'air à sa place, ce matin comme hier.');
  return [...worries.slice(0, 3), ...remarks].slice(0, 4);
}

export function momentOf(hour: number): string {
  if (hour < 5 || hour >= 22.5) return 'dans la nuit';
  if (hour < 7.5) return "à l'aube";
  if (hour < 11.5) return 'le matin';
  if (hour < 14) return 'vers midi';
  if (hour < 17.5) return "l'après-midi";
  return hour < 20.5 ? "en fin d'après-midi" : 'au crépuscule';
}

/** Un lien vu de ses propres yeux entre un animal et une plante. */
export type Link = `${Animal}>${Species | Tree}`;

// --- Conseils du coffre ----------------------------------------------------

/** Pour chaque sujet, des phrases de plus en plus précises. Une étape par occasion. */
export const ADVICE = {
  insecte: ["Oh… il s'est envolé.", 'Il nous entend arriver, je crois.', "Et si on s'asseyait ? Ils finissent par oublier qu'on est là.", 'Pour voir ses ailes, il faudrait une sorte de verre qui grossit…'],
  oiseau: ["Dommage, il s'est enfui.", 'Celui-là ne laisse approcher personne.', "Assis, sans bouger, on l'aurait peut-être vu picorer.", 'Si seulement on pouvait le regarder de loin…'],
  debut: ["Il n'en reste qu'une. Une seule fleur.", 'La nuit, sans ces petites boules qui brillent, je m\'éteins. Il en faudrait d\'autres.', "Il y a de vieilles buttes, là, dans la terre. On pourrait y semer."],
  sterile: ["Oula… Ici, il n'y a plus rien.", "Ma flamme n'aime pas cet air. Ne traînons pas.", 'Rien ne pousse. Pas même une mauvaise herbe.', "C'est triste, par là. On rentre ?", 'La terre est toute craquelée. Elle attend peut-être quelque chose.'],
  loin: ['Là-bas, dans la poussière… tu vois cette petite lumière ?', "C'est un pylône. Il est vieux, mais il ne lui manque pas grand-chose.", "Un câble et un fusible. Il doit bien en traîner, en cherchant un peu autour."],
  pylone: ['Il s\'est rallumé ! Sous sa lumière, je ne crains plus la nuit, ni le vent.', "Regarde, là-bas : le suivant vient de clignoter. Le courant arrive jusqu'à lui.", "Encore un. Je me demande où mène cette route."],
  tete: ["Regarde, là-bas… la terre a lâché prise. Quelqu'un dormait dessous.", "Son œil est encore entier. Avec lui, on ferait l'outil qui nous manque."],
  vent: ["Ce vent… Il est sec comme de la limaille.", "Tu ralentis. C'est le sable, dans tes rouages. Rentrons dans le vert.", "Moi aussi, ça me gratte partout. Le vert nous nettoiera.", "Au pied d'un pylône allumé, ça ne souffle plus. On pourrait aller de l'un à l'autre."],
  peindre: ["Tu devrais t'asseoir et peindre ce que tu vois. En regardant longtemps, on remarque des choses.", "Là où tu poses ton pinceau, on dirait que les plantes viennent plus volontiers."],
  arroseur: ["Il repart ! Il va s'occuper d'arroser les buttes. Elles pousseront bien plus vite.", "Quand les buttes ont assez bu, il va voir les fleurs qui penchent."],
  aube: ["Oh ! Un petit bras. Il tient encore sa manivelle.", "Quelqu'un doit en avoir besoin, là-bas, près de la roue."],
  roue: ["Il tourne ! Regarde les godets : l'eau monte, et file jusqu'aux buttes. Celles du bord vont boire toutes seules."],
  caisse: ['Le couvercle a bougé. Les racines ont lâché.', 'Une autre caisse. Quelqu\'un avait pensé à nous, on dirait.'],
  cache: ["Des graines ! Quelqu'un les avait gardées au sec.", "Celles-là, je ne les connais pas. On essaie ?"],
  retour: ['Ma lumière baisse. On devrait rentrer.', 'Je vois tout en rouge. Le vert, vite.', "Encore un peu et je m'endors ici."],
  dodo: ['Une diodelle… si tu en trouves une…', 'Je ferme juste… les yeux…'],
  reveil: ["Oh. J'ai dormi ?", 'Me revoilà. Tu es resté tout ce temps ?'],
  merci: ['Mmh. Ça réchauffe.', "J'y vois clair !", 'Garde-en pour semer, quand même.'],
  houe: ['Deux branches et une touffe de filasse : je peux t\'aider à faire une houe. On creuserait d\'autres buttes.'],
  insectes: ['Tu as entendu ? Quelque chose bourdonne.', "Ils reviennent pour les fleurs. Qui sait ce qu'ils transportent."],
  graines: ["S'il y avait des graines à picorer quelque part, des oiseaux viendraient peut-être."],
  limite: ["On a déjà tellement de buttes. Je ne saurais plus les compter.", "Plus de buttes, ça ne fera pas plus de vert. Il faut semer dehors, au bord de la terre sèche."],
  monotone: ["Des diodelles, des diodelles… La terre s'ennuie, je crois.", "Si on semait un peu de tout, au bord ? Le vert irait peut-être plus loin."],
  soif: ["Regarde, elle penche. La terre sèche autour d'elle.", "Toute seule, elle ne tiendra pas longtemps. Si on semait quelque chose à côté ?", "Encore une qui a la tête basse. À plusieurs, elles se protègent."],
  nouvelle: ["Celle-là, on ne l'a pas semée."],
  machines: ['Dis… le petit robot, là-bas. Maintenant que ça va mieux ici, on pourrait l\'aider.'],
  repos: ['Tu dormais ? Moi aussi, un peu.', "Regarde. Ça a poussé, pendant qu'on ne faisait rien.", 'On est restés longtemps, non ?'],
  sec: ["La terre est trop sèche ici. Ça ne prendra pas.", 'Plus près du vert, elle aurait une chance.', "Le bord, juste au bord : c'est là qu'il faut semer."],
  plante: ["Il y a déjà une plante, juste là. Un pas de côté, et ça ira."],
  butte: ['On est contre une butte. Sème dessus, ou écarte-toi un peu.'],
  obstacle: ['Rien ne tiendra ici.'],
  semer: ['Sur une butte, une fleur donne plusieurs graines. Mais elle reste là.', "En pleine terre, elle n'en rend qu'une. Mais le vert avance, et elle se ressème toute seule.", "Multiplier sur les buttes, puis étendre dehors. Qu'est-ce que tu en dis ?"],
  eau: ['Celle-là veut les pieds dans l\'eau. Près de la mare, peut-être.'],
  arbre: ['Doucement… Il en a déjà donné beaucoup.', 'On voit le ciel à travers ses feuilles. Laisse-le souffler.'],
  averse: ["Oh… Regarde. Le temps change enfin, ici. Tout ce vert ramène l'humidité !", "Tu sens cet air ? Il est lourd, il est doux. La terre sèche a fini d'attendre : il va pleuvoir.", "Des nuages, pour de vrai. Après la pluie viendra la brume, et après la brume, du monde."],
  mare: ["Tu entends ? De l'eau, sous la terre. Le creux se remplit !", "Une mare… Si les insectes viennent boire, d'autres viendront pour eux."],
  piece: ["Oh, ça vient d'un pylône. Garde-le, il en manque un pareil quelque part.", "Un câble et un fusible, et un pylône repart. J'ai de la place, ramassons tout."],
  fruit: ["Il est lourd, ce fruit. En terre, il donnerait un arbre.", "Dans une mangeoire, un fruit appelle l'oiseau de son arbre. J'aimerais bien voir ça."],
  baie: ["Tes doigts ! Ils sont tout colorés. On dirait de la peinture.", "Garde ce jus pour ta boîte de couleurs. Tu dessineras avec.", "Dans une mangeoire, des baies feraient venir du monde."],
  olivis: ["Il est plein d'huile ! Garde-en un pour les jours de pluie.", "Quand tu grinces, prends une olivis en main et presse. Tu verras."],
  parfum: ["Mmh. Tu sens bon ! On ne sent plus du tout le métal.", "Garde ce brin en main, et marche doucement. Elles ne se méfieront pas."],
  huile: ["Écoute… Plus rien. Tu ne grinces plus du tout !", "Un peu pour ma charnière aussi ? Merci."],
  haie: ["Tu sens ? Derrière ces buissons, le vent sec ne passe plus."],
  foret: ["Il fait sombre, ici. Et ça sent la terre mouillée. Ça sentait comme ça, avant.", "Regarde tous ces vieux troncs. Morts, peut-être. Mais je crois que quelqu'un s'en sert encore."],
  champignon: ["Ils sont sortis avec la pluie ! Hier, il n'y avait rien.", "Ils poussent sur le bois mort. Rien ne se perd, on dirait.", "Tu vois ces fils, la nuit ? Ils vont d'un arbre à l'autre. Je crois qu'ils se passent quelque chose."],
  aimant: ["Il tire ta main ! Suis-le, pour voir."],
  sudSec: ["Il fait bon, ici. J'ai le cuivre tout chaud.", "Des cercles de fer, vides. Ils devaient tenir quelque chose."],
  ouestVent: ["Tiens-moi bien. Ça souffle, par ici !", "Ces hélices tournent encore. Elles n'ont personne à qui envoyer leur courant.", "Le vent sec est plus méchant ici qu'ailleurs. Une haie nous aiderait bien."],
  tole: ["Ces tôles viennent de grands toits. Le vent les a arrachées, puis il les a plantées là.", "Mets-toi juste derrière. Tu sens ? Plus un souffle. Ce qu'on y sèmerait tiendrait mieux.", "Il reste un numéro, sous la rouille. Quelqu'un les comptait."],
  eolienne: ["Il y en avait des centaines, avant. Elles faisaient de la lumière avec du vent.", "Elle cherche encore d'où il souffle. Personne ne lui a dit d'arrêter.", "Écoute-la grincer. On ne l'a pas graissée depuis… Je ne sais pas compter aussi loin."],
  panneau: ["Ils buvaient le soleil, et des machines tournaient toute la journée.", "Ils regardent tous du même côté. C'est là qu'était le soleil, quand tout s'est arrêté.", "Il y en a qui sont tombés. Les autres font comme si de rien n'était."],
  barrage: ["Écoute… Une cascade ! L'eau ne s'est jamais arrêtée, ici.", "Le mur a cédé au milieu. Toute l'eau file, et la roue ne tourne plus.", "Du bois, bien calé, et ça tiendrait. Des petites bêtes faisaient ça très bien, avant."],
  soleil: ["Regarde ! Ils ont tous tourné la tête. Ils ont retrouvé le soleil."],
  souffle: ["Tu n'entends plus rien ? Moi non plus. Elles ne grincent plus, et leurs lampes sont allumées."],
  ruisseau: ["Elle tourne ! Le lac est plein, et l'eau travaille de nouveau."],
  reparer: ["Il marche ! Un tout petit peu de courant. Il en faudrait d'autres.", "Encore un. Je sens quelque chose dans le fil, très loin."],
  nordOuvert: ["Écoute… Au nord, le vent est tombé entre les deux rochers. Tout le courant du monde vient de partir par là.", "Des lampes s'allument, au nord. L'une après l'autre."],
  froid: ["Tu trembles. Reviens près d'un poteau, vite !", "Il fait trop froid entre les lampes. Ne nous arrêtons pas.", "Suis le câble. Il mène toujours au poteau suivant."],
  poele: ["Oh… Il chauffe ! La neige a fondu tout autour. Restons un peu.", "D'ici, on voit la lampe d'après. On y va d'une traite."],
  gele: ["Je t'ai ramené près du poêle. Tu ne bougeais plus. Ne me refais jamais ça."],
  dernier: ["Il y en avait un autre… Tout seul, là-haut, sous la neige.", "Son fil est noir. Le courant s'arrête à son épaule."],
  exil: ["Cette plante n'a pas l'air adaptée. Ce n'est pas sa terre, ici.", "Elle ne prendra pas. Mais là où les deux pays se touchent, elle aurait une chance.", "Gardons-la pour chez elle. Ici, d'autres plantes attendent leur tour."],
  souche: ["Au pied d'un arbre, tout contre. Même mort, ça lui ira."],
  route: ["Ici, ça tient tout seul, maintenant. Tu as vu ?", "Si on suivait les pylônes ? Le géant dit qu'il n'était pas le seul.", "Il y a trois routes. Au bout de chacune, j'ai cru voir une grande forme assise."],
  bord: ["Ce vent-là, je ne le connais pas. Il nous repousse.", "On n'ira pas plus loin par ici. Pas aujourd'hui."],
  nord: ["Brr ! Il souffle depuis ces montagnes. On n'arrivera pas à passer.", "Il y a des poteaux, derrière. J'en vois un, entre les deux rochers. Tout est éteint, là-haut.", "Ce vent-là n'est pas comme les autres. Il est glacé."],
  tombe: ["Oh. Il ne tenait plus qu'à cette branche.", "Laissons-le couché là. Quelqu'un saura bien quoi en faire."],
  nid: ["Tu entends ? Ça gratte, dans le tronc.", "Ils mangent le bois. Ils ne touchent pas à l'écorce."],
  creux: ["Plus un bruit. Ils ont fini, et ils sont partis.", "Toc, toc. Il sonne creux. Avec un couvercle, on y rangerait bien des choses.", "Encore un tronc vide. Si on ne s'en sert pas, la terre le reprendra."],
  couvercle: ['Il ferme ! Écris donc dessus ce que tu y mets. Moi, je ne retiens rien.'],
  nu: ["Il n'a plus une seule branche. J'espère qu'il s'en remettra."],
  touffe: ['Garde-la. Tressée, la filasse fait de la bonne ficelle.', "Coupée court, elle repart du pied. Demain, on pourra revenir."],
  revient: ['Tu as vu ? Ça pousse tout seul, là-bas.'],
  ronce: ['Aïe ! Elle mord.', "Une pince de bois, et tu pourrais la tenir à distance.", "Vers midi, elle a l'air plus calme."],
  bois: ['Garde ce bois. Il y a un petit atelier au fond de ma malle.', 'Du bois, de la filasse… On peut faire des choses, avec ça.', 'Les arbres morts, dans la poussière, ont encore un peu de bois. Il faudrait faire vite.'],
  lentille: ["Oh. C'était son œil.", "Il n'y en a qu'une, par ici. Loupe ou longue-vue, il faudra commencer par l'une des deux."],
  rouille: ['Hiii… Pardon. Ma charnière prend l\'eau.', "Tu as grincé, toi aussi. Non ? J'ai dû mal entendre."],
  toile: ["Une voile tendue à l'épaule du géant, et on resterait au sec.", "Des cordes pendent encore, là-haut. Mon atelier sait faire une voile."],
  rangee: ["Oh ! Son courant me fait quelque chose. J'ai plus de place qu'avant. Une rangée entière.", "Encore une rangée. À force, je vais porter la prairie.", "Une rangée de plus. Je crois que je ne grandirai plus, maintenant."],
  fil: ["Dis, le géant de chez nous… Il a dû le sentir, dans le fil. On va lui demander ?", "Encore un de réveillé. Les lampes ont changé, tu ne trouves pas ? Le géant saurait nous dire.", "Plus rien ne grésille. Rentrons le voir."],
  coffres: ["C'est le même coffre que chez nous ! Ce qu'on pose ici, on le retrouve là-bas."],
  trappe: ["Oh… Il y a de la place, là-dedans. Bien plus que chez moi."],
  maison: ['Écoute la pluie. On est bien, ici.', "Ça ressemble à une maison, tu ne trouves pas ?"],
  assis: ["On s'en va déjà ? Tu n'avais pas fini ta page."],
  veille: ["La nuit tombe, et je n'ai pas de quoi veiller. Une diodelle dans ma lanterne, et je reste avec toi.", 'Il me manque une petite graine qui brille pour voir le matin.', "Cette nuit, je m'endormirai avant toi. Il me faudrait une diodelle."],
  veillee: ["La nuit peut venir. J'ai de quoi veiller.", 'Ma lanterne est garnie. On restera debout tous les deux.'],
  lampe: ["J'y vois moins bien, tu sais.", 'Ma flamme a faim. Ça brillait, ce que tu as cueilli.', 'Une graine de diodelle, et je repars.'],
  eteinte: ['Il n\'y en a plus une seule dehors.', "S'il te reste une graine, sème-la. Il suffit d'une."],
  oubli: ["Une butte s'est affaissée. Personne n'y avait rien semé.", 'Trois jours sans rien, et la terre reprend sa place.'],
  terre: ['Les buttes sont fatiguées. Elles donnent moins.', 'On pourrait les laisser dormir un peu. Ou y semer autre chose.'],
} as const satisfies Record<string, readonly string[]>;

/** Malle pleine : dit à chaque fois, à tour de rôle, car il faut comprendre pourquoi rien ne se passe. */
export const FULL = [
  "Intéressant… mais je n'ai plus de place.",
  'Ma malle déborde. Pose quelque chose, et je le prends.',
  "J'aimerais bien, mais ça ne rentre plus.",
  "Il faudrait faire du tri là-dedans, d'abord.",
];

export type Topic = keyof typeof ADVICE;

/** Prochaine phrase sur ce sujet, ou null s'il a déjà tout dit. */
export function nextAdvice(p: Progress, topic: Topic): string | null {
  const said = p.advice[topic] ?? 0;
  const line = (ADVICE[topic] as readonly string[])[said];
  if (!line) return null;
  p.advice[topic] = said + 1;
  return line;
}
