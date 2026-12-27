/**
 * Ce que disent le géant et la malle quand ils parlent pour de bon, en bas de l'écran.
 * Que du texte ici : il se réécrit sans toucher au reste du jeu.
 */

/** Nom affiché au-dessus de leurs paroles. */
export const GEANT = 'Le géant', MALLE = 'La malle';

/** Premier réveil, dans sa main. */
export const REVEIL = [
  "Tu ouvres les yeux… J'ai attendu si longtemps que tu te réveilles.",
  "Ici, plus rien ne pousse. À part ce petit bout de terre, que j'ai réussi à maintenir.",
  "Avant, il y avait des choses qui volaient, et d'autres qui couraient. Des voltillons, des gorge-rouilles… C'est toi qui leur donnais ces noms.",
  "C'était joli. Mais on n'a pas fait assez attention.",
  "Malheureusement, je ne peux plus bouger. Mon vieux corps est rouillé.",
  "Ce petit jardin, je l'aime beaucoup. J'aimerais que tu t'en occupes.",
  "Commence par bien le regarder. Il reste une fleur, là-bas : une diodelle. Tu saurais me la dessiner ?",
];

/** On revient le voir sans le dessin. */
export const ATTENTE = ["La diodelle est juste là, entre les touffes. Prends ton temps. Attendre, j'ai l'habitude."];

/** Son dernier courant (idée de Barbatronic) : il voudrait l'envoyer à un autre géant, mais les pylônes ne suivent plus. */
export const COURANT = [
  "Il me reste un peu de courant. Juste assez pour en envoyer à un autre, plus loin. Un grand robot, comme moi.",
  "Mais les pylônes sont vieux. Leur lumière tremble, et ça grésille. Il faudrait les réparer, un par un.",
];

/** Un, deux, puis trois géants réveillés : il les sent dans le fil. */
export const FIL: readonly (readonly string[])[] = [
  ["Oh. J'ai senti quelque chose, dans le fil. Quelqu'un m'a répondu.", "Il m'envoie un peu de son courant. Regarde les lampes : elles tremblent déjà moins."],
  ["Deux. Ils sont deux à me répondre.", "Ça grésille encore un peu, la nuit. Mais on y voit presque clair."],
  ["Ils sont tous là. Tous les trois. Le fil ne tremble plus.", "Tu entends ? Non, il n'y a rien à entendre. Plus un grésillement.", "On était quatre. On est quatre. Merci."],
];

/** On lui montre le dessin : il s'affiche avec les deux premières phrases. */
export const MONTRE = [
  "Oh… C'est elle. C'est tout à fait elle.",
  "Il y a longtemps que personne n'avait regardé cette fleur d'aussi près.",
  "Continue à dessiner, à observer. C'est comme ça que tu comprendras comment ce petit monde tourne.",
  "La terre retournée, là, attend encore des graines. Et au pied de mon bras, il y a un vieux banc, si tu veux t'installer.",
  ...COURANT,
  "Moi, je vais me rendormir un peu. Mais je garde une lampe allumée. Reviens me montrer tes dessins, quand tu veux.",
];

/** Plus tard, quand on revient lui parler. Une phrase à la fois. */
export const PLUS_TARD = [
  "Mmh… C'est toi. Je rêvais qu'il pleuvait des graines.",
  "J'entends la terre, sous mes chenilles. Elle respire mieux.",
  "Tu dessines encore ? Garde tout. Moi, j'ai oublié tellement de choses.",
  "Avant, je semais. Je ne regardais jamais derrière moi.",
  "Je ne sens plus mon bras droit. L'autre te tient compagnie, au moins.",
];

/** Quand la clairière tient toute seule : il parle des autres, et de la route. */
export const ROUTE = [
  "Écoute… Ça bourdonne, ça chante. Il n'y a plus rien à faire ici, et c'est très bien comme ça.",
  "L'autre, dont je te parlais… En vrai, on était quatre. On semait chacun notre côté.",
  "Des pylônes nous reliaient. À chaque fois que tu en répares un, mon courant va un peu plus loin, et il tremble un peu moins.",
  "Suis-les. Un au sud, un à l'ouest, un à l'est. Dis-leur que je suis toujours là.",
];

/** Les autres géants. `reveil` : le courant revient. `attente` : leur terre est encore sèche. `repris` : elle a reverdi. */
export const GEANTS: Record<string, { nom: string; reveil: readonly string[]; attente: readonly string[]; repris: readonly string[]; apres: readonly string[] }> = {
  sud: {
    nom: 'Le géant du sud',
    reveil: ["Oh… Ça picote. Du courant ?", "Je rêvais de jaune. Des champs entiers, jusqu'à l'horizon.", "Tu viens de chez l'autre ? Il sème toujours sans regarder derrière lui ?", "Tiens. J'avais gardé ça dans ma main, au cas où quelqu'un passerait."],
    attente: ["Autour de moi, la terre se souvient un peu. Commence là.", "Il faisait si chaud, ici, que l'air chantait. Je ne sais plus qui chantait.", "Un laitonnier, pour commencer. Après, le reste vient tout seul."],
    repris: ["Tu entends ? Ça chante. C'étaient les cigalvanos, je m'en souviens maintenant.", "Tout est jaune. Je croyais l'avoir inventé.", "Prends des huilettes. Il y en a trop pour moi."],
    apres: ["Reste un peu au soleil. Il est bon, aujourd'hui.", "Je compte les tournevisols. Je me trompe toujours, alors je recommence."],
  },
  ouest: {
    nom: "Le géant de l'ouest",
    reveil: ["Qui est là ? Attends, mes lampes chauffent.", "Le vent s'est arrêté ? Non. C'est toi qui l'arrêtes, avec ces pylônes.", "Ici, je semais du rouge. Le vent faisait le reste, et je le laissais faire.", "Prends ces graines avant qu'elles s'envolent."],
    attente: ["Ne sème pas trop serré. Le vent s'occupera de ranger.", "Les chromeaux poussent vite. Moi, j'étais plutôt lent.", "J'ai du sable jusque dans les coudes. Mais je vois mieux."],
    repris: ["Clic. Clic. Tu entends ? Elles s'ouvrent.", "C'est rouge jusqu'au bout. L'autre, là-bas, il ne me croira jamais.", "Tiens, des boîtelles. Plantes-en une sur le chemin du retour."],
    apres: ["Il y a une coccibille sur mon pouce. Je n'ose plus bouger.", "Quand le vent tourne, je sens les fleurs de chez vous."],
  },
  est: {
    nom: "Le géant de l'est",
    reveil: ["…", "Pardon. Je n'ai parlé à personne depuis l'orage.", "Ici, il fait nuit plus longtemps qu'ailleurs. On finit par aimer ça.", "J'ai gardé des étoiles. Des petites, en feutre. Elles sont à toi."],
    attente: ["Elles n'ont pas besoin d'une bonne terre. Elles la fabriquent.", "Reviens de nuit. C'est là que ça se passe.", "Un paratonnier, et l'orage me laisserait tranquille."],
    repris: ["Elles se sont ouvertes cette nuit. Toutes en même temps.", "Quelque chose est venu tourner autour de ma lampe. J'avais oublié leur bruit d'ailes.", "Prends ces écaillons. Il y a encore des coins trop vides."],
    apres: ["Chut. Écoute le pivolt. Trois coups, puis un silence.", "Je ne dors plus vraiment. Je regarde."],
  },
};

/** On lui montre un dessin du carnet : une plante reconnue (« une diodelle », « un tôlier »), un dessin libre, ou un dessin déjà vu. */
export const RECONNAIT = [
  (nom: string) => `C'est ${nom}… Je croyais qu'il n'y en avait plus.`,
  (nom: string) => `Oh, ${nom}. Tu as bien regardé. Moi, je passais trop vite.`,
  (nom: string) => `Voilà ${nom}. Il y en avait jusqu'à l'horizon, avant.`,
];
export const DEVINE = [
  "Je ne sais pas ce que c'est. Mais je suis content que ça existe.",
  "Tourne-le un peu… Oui. Là, je le vois mieux.",
  "Ça me rappelle quelque chose. Ça me reviendra, dans un siècle ou deux.",
  "Tu l'as vu quelque part, ou tu l'as inventé ? Non, ne me dis pas.",
];
export const DEJA_VU = ["Celui-là, tu me l'as déjà montré. Il me plaît toujours autant."];

/** La malle, quand on s'approche du bord pendant que le temps est arrêté. */
export const DANGER = ["Oula, ça a l'air dangereux là-bas.", "Pas par là. Le géant voulait nous parler, non ?"];

/** Au moment de cueillir le dernier pied d'une espèce : il faut choisir. */
export const DERNIERE = (nom: string) => `Attends… C'est la dernière ${nom} du coin. Si on la cueille, il faudra vite ressemer sa graine, sinon il n'y en aura plus.`;
export const CUEILLIR = 'Cueillir quand même', LAISSER = 'La laisser tranquille';

/** La malle, quand on est assis : un sujet par situation, du plus pressant au plus lointain. */
export const CAMP = {
  toile: ["On est bien, là. Mais quand il pleuvra, on va rouiller tous les deux.", "Il reste un piquet et des bouts de corde. Avec de la filasse et des branches, on tendrait une voile au-dessus du banc."],
  tendre: ["Tu as la toile ! Prends-la en main, et tends-la ici, au-dessus du banc."],
  trappe: ["Tu vois son ventre, sous la mousse ? On dirait une trappe.", "S'il y avait de la place là-dedans, je serais moins lourde."],
  graines: ["Il n'y a presque plus de diodelles. Une sur une butte, et elle en donne trois.", "La nuit, c'est leur lumière qui me garde réveillée."],
  houe: ["Trois buttes, c'est peu. Une houe, et on en creuserait d'autres.", "Deux branches, une touffe de filasse. Je m'occupe du reste."],
  insectes: ["Tout est silencieux. Plus il y aura de fleurs différentes, plus on aura de visite."],
  oiseaux: ["Les insectes sont revenus. Mais rien ne chante encore.", "Quelques graines dans une mangeoire, ça se remarque de loin."],
  melange: ["C'est joli, mais c'est presque toujours la même fleur.", "Je crois que le vert avance mieux quand tout est mélangé. Si on semait un peu de chaque, au bord de la terre sèche ?"],
  bordure: ["Tu as remarqué ? Près du géant, ce sont toujours les mêmes fleurs.", "Les nouvelles, je crois qu'elles attendent plus loin, là où la terre vient juste de reprendre."],
  lumieres: ["De loin, j'ai vu des petites lumières qui attendent, dans la poussière.", "Les pylônes, on peut les réparer : un câble, un fusible. Les autres attendent que le vert revienne autour d'elles."],
  route: ["La clairière se débrouille très bien sans nous, maintenant.", "Trois routes partent d'ici, de pylône en pylône. On pourrait en suivre une, et voir ce qu'il y a au bout."],
  peindre: ["Tu as des pages blanches, tu sais. Assieds-toi face au vert, et peins ce que tu vois.", "En peignant, tu remarqueras ce qui manque. Et ce que tu remarques, on ira le voir."],
  calme: ["Rien ne presse. On peut dessiner, bricoler, ou laisser passer un peu de temps."],
} as const;

/** Les mêmes sujets, assis loin du banc : ce qu'elle montrait du doigt n'est plus sous nos yeux. */
export const AILLEURS: Partial<Record<keyof typeof CAMP, readonly string[]>> = {
  toile: ["On est bien, là. Mais quand il pleuvra, on va rouiller tous les deux.", "Près du géant, il reste un piquet et des bouts de corde. Avec de la filasse et des branches, on tendrait une voile au-dessus du banc."],
  tendre: ["Tu as la toile ! De retour près du géant, prends-la en main, et tends-la au-dessus du banc."],
  trappe: ["Le géant, tu as vu son ventre, sous la mousse ? On dirait une trappe.", "S'il y avait de la place là-dedans, je serais moins lourde."],
  route: ["La clairière se débrouille très bien sans nous, maintenant.", "Trois routes partent de là-bas, de pylône en pylône. On pourrait en suivre une, et voir ce qu'il y a au bout."],
  calme: ["Rien ne presse. On peut dessiner, bricoler, ou juste regarder."],
};

// --- Ce qu'il remarque en peignant : la note dans le carnet, et l'écriteau sur place ---

export const REMARQUES = {
  derniere: (name: string) => ({ note: `Je n'ai compté qu'une seule ${name}. Sans une autre à côté, il n'y en aura plus.`, sign: 'La dernière. Sème la même à côté' }),
  soif: (name: string) => ({ note: `En peignant, j'ai vu qu'une ${name} penchait. La terre sèche autour d'elle.`, sign: 'Elle a soif. Sème quelque chose à côté' }),
  arrivee: (what: string, missing: string) => ({ note: `J'ai laissé un blanc dans le vert, à un endroit où la terre est bonne. ${what} que je ne connais pas y viendrait bien.${missing}`, sign: `${what} viendrait bien ici` }),
  bordure: { note: "Le vert s'arrête là. Un peu plus loin, je suis sûr que d'autres plantes attendent leur tour.", sign: "Amène le vert jusqu'ici" },
  sansInsectes: " Mais trop peu d'insectes passent par là.",
  sansOiseaux: " Mais aucun oiseau ne l'apportera, tant qu'ils sont si rares.",
  presque: 'La terre revient autour de cette petite lumière. Encore un peu.',
};

/** Lieux encore endormis. */
export const ASLEEP = {
  pylone: { note: "Un pylône éteint, au loin. Avec un câble et un fusible, il se rallumerait peut-être.", sign: 'Ce pylône est à réparer' },
  roue: { note: "Une grande roue arrêtée, les godets dans l'eau. À côté, un petit robot immobile. Il n'a plus qu'un bras.", sign: 'Il lui manque un bras' },
  caisse: { note: "Une caisse, prise dans la terre sèche. Les racines la desserreraient.", sign: 'Cette caisse attend du vert' },
  tete: { note: "Une autre machine dort, loin à l'ouest, sous une croûte de terre. Il faudrait amener le vert jusqu'à elle.", sign: 'Elle attend du vert' },
} as const;
