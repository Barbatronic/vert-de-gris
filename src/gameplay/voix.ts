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

/** On lui montre le dessin : il s'affiche avec les deux premières phrases. */
export const MONTRE = [
  "Oh… C'est elle. C'est tout à fait elle.",
  "Il y a longtemps que personne n'avait regardé cette fleur d'aussi près.",
  "Continue à dessiner, à observer. C'est comme ça que tu comprendras comment ce petit monde tourne.",
  "La terre retournée, là, attend encore des graines. Et au pied de mon bras, il y a un vieux banc, si tu veux t'installer.",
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

/** La malle, assise au camp : un sujet par situation, du plus pressant au plus lointain. */
export const CAMP = {
  toile: ["On est bien, là. Mais quand il pleuvra, on va rouiller tous les deux.", "Il reste un piquet et des bouts de corde. Avec de la filasse et des branches, on tendrait une voile au-dessus du banc."],
  tendre: ["Tu as la toile ! Prends-la en main, et tends-la ici, au-dessus du banc."],
  trappe: ["Tu vois son ventre, sous la mousse ? On dirait une trappe.", "S'il y avait de la place là-dedans, je serais moins lourde."],
  graines: ["Il n'y a presque plus de diodelles. Une sur une butte, et elle en donne trois.", "La nuit, c'est leur lumière qui me garde réveillée."],
  houe: ["Trois buttes, c'est peu. Une houe, et on en creuserait d'autres.", "Deux branches, une touffe de filasse. Je m'occupe du reste."],
  insectes: ["Tout est silencieux. Plus il y aura de fleurs différentes, plus on aura de visite."],
  oiseaux: ["Les voltillons sont revenus. Mais rien ne chante encore.", "Quelques graines dans une mangeoire, ça se remarque de loin."],
  melange: ["C'est joli, mais c'est presque toujours la même fleur.", "Je crois que le vert avance mieux quand tout est mélangé. Si on semait un peu de chaque, au bord de la terre sèche ?"],
  bordure: ["Tu as remarqué ? Près du géant, ce sont toujours les mêmes fleurs.", "Les nouvelles, je crois qu'elles attendent plus loin, là où la terre vient juste de reprendre."],
  lumieres: ["De loin, j'ai vu des petites lumières qui attendent, dans la poussière.", "Si le vert allait jusque-là, elles se réveilleraient peut-être."],
  peindre: ["Tu as des pages blanches, tu sais. Assieds-toi face au vert, et peins ce que tu vois.", "En peignant, tu remarqueras ce qui manque. Et ce que tu remarques, on ira le voir."],
  calme: ["Rien ne presse. On peut dessiner, bricoler, ou laisser passer un peu de temps."],
} as const;

// --- Ce qu'il remarque en peignant : la note dans le carnet, et l'écriteau sur place ---

export const REMARQUES = {
  derniere: (name: string) => ({ note: `Je n'ai compté qu'une seule ${name}. Sans une autre à côté, il n'y en aura plus.`, sign: 'La dernière. Sème la même à côté' }),
  soif: (name: string) => ({ note: `En peignant, j'ai vu qu'une ${name} penchait. La terre sèche autour d'elle.`, sign: 'Elle a soif. Sème quelque chose à côté' }),
  arrivee: (what: string, missing: string) => ({ note: `J'ai laissé un blanc dans le vert, à un endroit où la terre est bonne. ${what} que je ne connais pas y viendrait bien.${missing}`, sign: `${what} viendrait bien ici` }),
  bordure: { note: "Le vert s'arrête là. Un peu plus loin, je suis sûr que d'autres plantes attendent leur tour.", sign: "Amène le vert jusqu'ici" },
  sansInsectes: ' Mais trop peu de voltillons passent par là.',
  sansOiseaux: " Mais aucun oiseau ne l'apportera, tant qu'ils sont si rares.",
  presque: 'La terre revient autour de cette petite lumière. Encore un peu.',
};

/** Lieux encore endormis. */
export const ASLEEP = {
  pylone: { note: "Un pylône éteint, au loin. Si du vert poussait à son pied, il se rallumerait peut-être.", sign: 'Ce pylône attend du vert' },
  roue: { note: "Une grande roue arrêtée. La terre est sèche tout autour.", sign: 'Cette roue attend du vert' },
  caisse: { note: "Une caisse, prise dans la terre sèche. Les racines la desserreraient.", sign: 'Cette caisse attend du vert' },
  tete: { note: "Une autre machine dort, loin à l'ouest, sous une croûte de terre. Il faudrait amener le vert jusqu'à elle.", sign: 'Elle attend du vert' },
} as const;
