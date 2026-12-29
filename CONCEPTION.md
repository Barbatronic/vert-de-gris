# Vert-de-gris : fiche de jeu

Survie détendue dans un monde de vieilles machines envahies par la nature. Sessions de 10 à 30 minutes, un peu plus si on veut.

## Question centrale

Les anciens ont épuisé la terre pour nourrir leurs machines, puis ont disparu. La nature est revenue. Vas-tu répéter leur erreur ?

## Décidé

- **Vue** : de haut, inclinée, façon maquette. Temps réel, déplacements libres.
- **Esthétique** : low-poly rétro, où la lumière fait l'ambiance.
- **Robots** : pause tactique pour leur donner des ordres.
- **Monde** : terrain généré par une graine ; lieux importants et arènes de boss faits à la main.
- **Personnage** : un humain. Du moins, c'est ce qu'il croit. Sous sa longue tunique bleue à liserés d'or, une seule roue. Le jeu ne le dit jamais : on le devine à sa façon de se pencher et de tenir en équilibre, au saut qui découvre la roue, et à la trace unique qu'il laisse dans la terre. Dans la capuche, du noir.
- **Compagnon** : petit robot présent dès le début. Lumière, inventaire et atelier portable, améliorable.
- **Danger** : léger au quotidien (nuit, quelques créatures), avec des boss pour progresser.
- **Boss** : battables à l'adresse seule, bien plus facilement avec observation et préparation. Vaincus, ils sont réparés et servent la suite. Chacun donne un composant qui débloque des outils et la zone suivante.
- **Ressources** : métal et composants en quantité finie.
- **Champs** : ils produisent du biocarburant ; le mélange de plantes change ses effets.
- **Écologie** : la façon de cultiver enrichit ou appauvrit le biome.
- **Défaite** : conséquences réglées par la difficulté.
- **Technique** : PC clavier/souris et manette, PC modeste compris, sauvegarde dans le navigateur.

- **Affichage** : presque aucun texte ni jauge à l'écran. Tout se lit dans le monde.
- **Style de l'interface** : carnet de croquis, crayon et aquarelle. À terme, les dessins de Barbatronic (personnages, robots, objets) remplacent les croquis automatiques et servent de modèles pour la 3D.
- **Météo** : vent, brouillard, pluie, orage.

## En place dans le prototype

- Saut, y compris sur les rochers, les chenilles et la main du géant.
- Plus tard dans la partie : trois pièces à trouver pour réparer l'arroseur ; le compagnon trottine vers elles, sans bruit, et les range.
- Fines particules autour de tout ce qu'on peut prendre ou manipuler, plus vives à portée.
- Jouable entièrement à la souris : clic pour marcher, agir ou ouvrir la malle, avec contournement des obstacles et saut automatique.
- La récolte complète les graines tenues en main ; sinon elle va dans la malle.
- Malle du compagnon, dessinée au crayon et à l'aquarelle : une bulle de huit cases, plus un objet en main. On range, on prend, on pose au sol à la souris, au clavier ou à la manette.
- Herbier : une plante inconnue est floue au survol. Une seule rencontre suffit : il s'assoit devant elle, la dessine, et la comprend. Cueillir ou cultiver n'apprend rien de plus. Six espèces, aux effets différents sur la lanterne et la terre.
- Carnet de terrain : la clairière, l'herbier, le bestiaire et les liens.
- S'asseoir : la caméra se pose sur l'épaule du personnage, face au paysage. On reste aussi longtemps qu'on veut, et il se tourne avec la vue. Quand elle est belle, on lui demande de la peindre : il garde la pose, et la caméra tourne librement autour de lui. Il lui faut quinze secondes. On voit l'aquarelle se faire sur son carnet : c'est elle qui indique l'avancement et la page s'ouvre quand il se relève. Il peint le paysage et note ce qu'il voit, sans chiffres ni explications. Le carnet a vingt pages, une par jour de jeu : plein, il faut en arracher une pour peindre encore, sauf la première. Chaque page garde l'état du jour où elle a été peinte.
- Liens : un fil entre un animal et une plante n'est tracé que si le joueur l'a vu en étant assis. Il se rompt si la plante s'éteint.
- Insectes et oiseaux s'enfuient à l'approche ; assis, on n'obtient que leur silhouette. La loupe (insectes) et la longue-vue (oiseaux) permettent de les voir vraiment et de les dessiner. Pour dessiner, il s'installe, la bête ne bouge plus, et il relève trois fois son verre pour vérifier (idée de Barbatronic).
- Un dessin fini, de plante, d'arbre ou de bête, ne le fait plus se relever (idée de Barbatronic). Il reste assis, la page sur les genoux, aussi longtemps qu'on veut : observer la page, dessiner soi-même, ou se relever. Pour un paysage, pareil : on observe la page assis, et se relever n'ouvre plus rien.
- Départ, en fin de matinée : le géant, le coffre, un vieil arbre et une seule fleur, la dernière lueur. Autour, une terre craquelée où rien ne pousse, cachée par la poussière jusqu'à ce qu'on y marche.
- Assis (idée de Barbatronic) : jamais les mains jointes au bout des manches, on le croirait menotté. Une main sur l'assise, un bras sur le dossier, le menton dans la main… Il change de pose calmement, toutes les une à deux minutes (`src/actors/postures.ts`). Quand on tourne la vue, seule sa tête suit ; la malle, elle, ne bouge pas.
- Bruits de la nature (idée de Barbatronic) : au début, rien que le vent et deux ou trois feuilles. Les oiseaux ne chantent que s'il y en a, les cigalvanos chantent la nuit et suivent les insectes, les feuillages suivent les arbres et le vert autour de lui (`src/gameplay/chorus.ts`).
- L'herbier ne nomme jamais une bête qu'on n'a pas dessinée (idée de Barbatronic). La phrase qui en parle s'ajoute à la page le jour de la découverte. Le bestiaire fait pareil pour les plantes, avec une version vague en attendant. Les géants, eux, nomment tout : ils s'en souviennent (`src/gameplay/told.ts`).
- Lieux endormis : de petites lumières clignotent dans la poussière. Une grande roue, deux caisses et une tête de machine se réveillent quand la terre revit autour. Les pylônes, eux, se réparent (voir « La route »). Liste dans `src/world/beacons.ts` et `clearing.ts`.
- Rythme visé (simulé) : premier insecte vers 5 min, première fleur nouvelle vers 10, oiseaux et premier jeune arbre vers 12 à 14, puis une espèce toutes les 2 à 4 min jusqu'à 25 min environ.
- Lanterne : une règle simple, **une diodelle par nuit**. Elle se remplit le jour près du vert, et une lanterne pleine tient presque jusqu'au matin. Il manque une diodelle. On la glisse d'avance dans la case de la lanterne, dans la malle : quatre au plus, et elle s'y sert toute seule quand la flamme baisse. En terre sèche, elle rougit, bat de plus en plus vite et se vide même de jour. Vide et sans réserve, la malle s'endort sur place : plus de lumière ni de malle au loin. Une diodelle la réveille aussitôt, le jour plus lentement. Chaque diodelle reste un choix : semer ou éclairer.
- Son état se lit sur elle : la flamme monte et descend dans son verre, ses paupières tombent, une perle pend sous la lanterne pour chaque graine de côté, et elle respire quand elle dort. Dans sa bulle, un tube et une phrase disent si elle passera la nuit. Le soir, elle dit elle-même s'il lui manque quelque chose.
- Piles : clic droit, appui long ou R pour prendre et poser un seul objet à la fois (idée de Barbatronic). La malle est un robot, elle compte en puissances de deux (idée de Barbatronic) : graines 64 ; baies et filasse 32 ; fruits d'arbre, champignons et branches 16 ; câbles et fusibles 8 ; mangeoires et gîtes 4 ; outils et pièces uniques 1.
- Tronc creux, le stockage qui pousse (idée de Barbatronic) : quand un arbre à qui on a tout pris tombe, son tronc reste au sol avec ses racines. Le lendemain, les insectes s'y installent (un nid compte comme un gîte), et le creusent. Vers le quatrième jour, il ne reste que l'écorce. On y pose un couvercle fabriqué (4 branches, 2 filasses) : huit cases, n'importe quoi dedans, et un nom à écrire soi-même. Au survol, on ne lit que ce nom, jamais ce qu'il contient : à chacun de bien l'étiqueter. Sans couvercle, il s'effrite au bout de onze jours et rend la terre meilleure. Quand on montre un tronc, la malle dit où il en est et combien de temps il faudra (idée de Barbatronic). Si elle dort, l'étiquette le dit à sa place. On choisit donc où ranger en choisissant où planter. Règles dans `logs.ts`, dessin dans `log.ts`. L'arbre tombe à l'opposé du personnage ; s'il n'y a pas la place, il se défait comme avant.
- Plus tard : récupérer du matériel sur les vieux robots.
- Objets faits main : jamais trop propres, avec ce qu'il trouve (idée de Barbatronic). Loupe en branche fourchue, longue-vue en fagot creux. Les caisses du décor sont crevées et pourries : on n'y range plus rien.
- Malle endormie : dès qu'on s'en éloigne, la main est le seul inventaire, quel que soit l'objet. On cueille, ramasse, sème et répare avec ce qu'elle tient. Prendre autre chose pose à ses pieds ce qu'on tenait. Près d'elle, les graines qui éclairent restent en main, pour pouvoir la réveiller. Le grand coffre s'ouvre toujours, et sert alors à la main.
- Refuge : autour du géant et de chaque butte, le coffre ne s'épuise jamais plus vite qu'ailleurs, et la terre garde toujours un peu d'herbe rase, même si on a tout cueilli.
- Camp : une natte près du géant, « S'installer ». De là : dessiner, bricoler, ou se reposer jusqu'au soir ou au matin, une journée, deux jours. Une journée passe en neuf secondes ; la nature continue pour de bon, la lanterne est en veille, et sans voile la pluie rouille.
- Butte ou pleine terre : sur une butte, une fleur pousse vite et rend jusqu'à trois graines, mais ne s'étend pas. En pleine terre, elle n'en rend qu'une, mais fait avancer le vert et se ressème seule. On multiplie sur les buttes, on étend dehors. Quelques vieilles buttes au départ, puis une houe pour en creuser. Une butte vide s'aplatit dès le deuxième jour et disparaît au bout de trois.
- Graine, houe ou objet en main : un lavis d'aquarelle au sol montre jusqu'où la plante nourrira la terre ; ce qui gêne se teinte de rouille. La plante qu'on va cueillir est cernée d'un trait blanc, plus franc pendant l'appui. Le curseur change de forme selon ce qui est possible.
- Ordre des arrivées : les diodelles font revenir des insectes ; assez d'insectes, et rondeline, équevouille, bougiette, barbelonce, ressougère et arquebleue arrivent, une par une (depuis, la barbelonce et la ressougère sont dans l'est). Seuils dans `HABITS` (`after`), bandes dans `BANDS`.
- Machines : les trois pièces de l'arroseur n'apparaissent que lorsque les oiseaux sont revenus et que la prairie dépasse 500 m². Le coffre le signale. Réparé, il arrose les buttes, puis les fleurs assoiffées à moins de 12 m du jardin. Récolter et ressemer seront le métier d'un autre robot, plus tard (décidé).
- Tout ce qui pousse est réel et se prélève : fleurs, touffes, branches. Tout prendre laisse un désert, et ça se voit, jusque sur la mousse du géant.
- Équilibre : les plantes nourrissent le sol, la variété, les insectes et les arbres font monter l'équilibre. Passé le point de bascule, la prairie déborde seule sur la terre sèche ; en dessous, il faut semer au bord du vert.
- Arbres : environ cinq branches chacun. Le feuillage s'éclaircit à chaque prise ; nu, l'arbre finit par mourir debout. Les arbres morts donnent aussi du bois, une seule fois. Leur dernière branche prise, ils tombent, et le tronc reste au sol (idée de Barbatronic, voir « Tronc creux »).
- Souris et doigt : un appui court marche ou regarde, un appui maintenu prélève, sème ou pose.
- Pause : P, Échap ou le bouton en haut à droite (Start à la manette). Plus rien ne bouge ni ne s'entend, l'image pâlit comme un vieux papier. Quitter l'onglet met aussi en pause. `pause.ts`.
- Labo de réglage (Options, Le monde, ou adresse terminée par #reglages) : curseurs, joueurs types, courbes et carte, avec le même code que le jeu.
- Ronce-voile : elle pique et renverse, sauf entre 11 h et 14 h ou avec une pince. Elle supporte une terre pauvre et nourrit les oiseaux.
- Le géant sert de maison. Son ventre cache un grand coffre de 24 cases (mousse à arracher), ouvert avec la malle quand on est à son pied. Une voile d'ombrage en triangle, fabriquée, se tend entre son épaule, le pylône et un piquet. Au camp, l'atelier se sert aussi dans le grand coffre.
- Rouille : la pluie raidit le personnage et le compagnon. Léger ralentissement, accrocs, grincements ; ça sèche vite sous la voile, lentement au sec. Le compagnon en parle et se tache ; le personnage, lui, note des excuses.
- Fabriquer prend du temps : le personnage s'assoit avec la malle et l'objet se monte pièce par pièce sur ses genoux (6 à 16 s). S'il se relève avant la fin, rien n'est perdu. Dehors, le temps file pendant l'ouvrage, plus ou moins selon l'objet (idée de Barbatronic) : une demi-heure pour une pince, trois heures pour un couvercle, cinq pour la voile. La lanterne ne se vide pas pendant ce temps, comme au repos.
- Jouable au doigt : toucher pour marcher et agir, glisser pour tourner, pincer pour zoomer. Qualité légère par défaut sur téléphone.
- Atelier dans la malle : branches tombées (davantage par grand vent) et herbes sèches donnent pince, mangeoire et gîte ; avec l'œil d'un robot éteint, loin dans la terre sèche, loupe ou longue-vue.
- Mangeoire : trois cases de huit et une jauge (idée de Barbatronic), qu'on ouvre à côté de la malle. On y mélange graines et fruits, et chaque oiseau vient pour ce qu'il préfère. Ils ressèment parfois l'espèce plus loin. Gîte : plus d'insectes, qui travaillent mieux, même sous la pluie.
- Arbres dans l'herbier : quatre espèces à dessiner. Observation seule pour l'instant.
- Les arbres plient sous le grand vent et l'orage, par rafales.
- Le coffre commente par étapes, rarement, sans répéter.
- Chaque matin, une petite étiquette « Jour 12 » s'affiche quelques secondes en haut de l'écran (idée de Barbatronic). Elle attend le lever du jour, et qu'on ait refermé la malle ou le carnet (`src/morning.ts`).
- En entrant dans un biome, la même étiquette dit où l'on est (idée de Barbatronic) : « Est - La forêt », « Ouest - La plaine venteuse », « Sud - Les vieux champs », « Maison - La clairière ». Elle ne se répète pas quand on tourne autour de la lisière.
- Au survol, une étiquette dit ce que le clic va faire. Le coffre se tient toujours derrière le personnage.
- Disparition : une espèce cueillie jusqu'au dernier pied ne revient que si on la ressème, ou par une rare graine portée par le vent.
- Lueurs : prendre les graines en main, semer, laisser pousser, récolter. Une butte rend une à trois graines selon la terre.
- Sol : chaque récolte l'épuise, le repos le régénère. L'herbe autour pâlit quand on force.
- L'arroseur et la pluie accélèrent la pousse.

## Proposé, à valider

- L'état du biome se lit dans la lumière plutôt que dans une jauge.
- Le carnet appartient au personnage : machines, plantes et souvenirs s'y dessinent peu à peu.
- Personnage : jamais faim, mieux au soleil, reconnu par certaines machines.
- Difficultés : Balade (rien perdu), Aventure (une partie), Survie (tout à récupérer sur place). On choisit en commençant une partie ; réglages dans `src/gameplay/level.ts`, à ajuster avec les testeurs. Balade : lanterne qui passe la nuit, rien ne rouille, sol plus patient. Aventure : le jeu d'origine. Survie : lanterne plus faible, vent sec et pluie plus durs, aucune graine portée par le vent.
- Les menus sont un carnet à spirale, spirale en haut (idée de Barbatronic) : une page courte par sujet, et des boutons qui tournent la page, comme dans Minecraft. Le même carnet sert à l'écran de départ (Continuer, Nouvelle partie, Rejoindre un ami, Options) et à la pause. `src/pad.ts`, `src/start-menu.ts`.

- **Dangereux mais nécessaires** (idée de Barbatronic) : les biomes lointains abritent une faune et une flore dangereuses pour le joueur, mais indispensables au cycle naturel. Il faut composer avec elles, pas les éliminer.
- **S'asseoir pour observer** (idée de Barbatronic) : l'état du biome et sa chaîne alimentaire ne s'affichent jamais directement. Il faut s'asseoir, regarder, prendre des notes, et revenir vérifier.
- **Météo et observation** (idée de Barbatronic) : certaines scènes n'arrivent que par une météo précise.
- **Conseils du compagnon** (idée de Barbatronic) : quand un animal s'enfuit, le coffre réagit et met sur la piste (« Dommage, il s'est envolé. Il faudrait pouvoir l'observer de loin… »).

- **Feuilles rares** (retenu, pour plus tard) : quelques feuilles de papier laissées par les anciens dans les ruines ajoutent des pages au carnet. Un bout de leur histoire est écrit au dos.
- **Suite du camp** : feu, séchoir à graines, lampe ; et un jour, la maison se lève.
- **Fruits** (idée de Barbatronic) : certains arbres en donneront, pour attirer d'autres animaux.
- **Deux êtres** (décidé) : le géant et le personnage sont deux êtres séparés. Le personnage n'est pas son pilote.
- **Les mots du personnage** (idée de Barbatronic) : il ne connaît pas la nature, il la découvre. Il a vaguement entendu les vrais mots, et les répare avec ce qu'il connaît : mécanique, électronique, métal. Règle : jamais le nom d'une vraie pièce, toujours un mot déformé qui sonne comme une plante.
  - Retenus pour le moment : filasse (herbe), rondeline (candeline), bougiette (braisette), équevouille (quenouille), laitonnier (ambrier), gorge-rouille.
  - Retenus aussi, modifiables : diodelle (lueur), arquebleue (songe-bleu), ressougère (crosse), barbelonce (ronce), chromeau (blanc-fût), paratonnier (veilleur), voltillon (papillon). Tôlier inchangé.
- **Lumières des lieux** (idée de Barbatronic, faite) : quand un lieu a servi (caisse vidée, roue repartie, œil ramassé), sa petite lumière s'éteint. Seuls les pylônes restent allumés.
- **Un repo par jeu** (décidé), et une page des jeux sur le site de Barbatronic. Titre retenu : **Vert-de-gris**, le vert qui naît sur le métal.
- Plus tard : la branche cassée tombe au sol, à ramasser ensuite, au lieu de filer dans la malle.

## Étapes

1. **Ambiance** : se promener avec le compagnon dans la clairière. *En cours de validation.*
2. Première version jouable : une zone, trois plantes, un robot à réparer, un boss.

## Les bandes

Près du géant, il ne pousse que de l'herbe et des diodelles. Les autres espèces viennent une par une, dans un ordre fixe, chacune dans sa bande autour de lui, et seulement sur de la terre regagnée. Compter deux à trois jours de jeu entre deux espèces. Le joueur, lui, sème où il veut, mais hors de sa bande une plante ne se ressème pas. Ordre et distances : `BANDS` dans `src/gameplay/eco.ts`.

## Vie des fleurs

Une fleur vit une dizaine de jours de jeu. Quand elle meurt de vieillesse sur une bonne terre, sa graine repart presque toujours au même endroit : on revoit une petite pousse. Une fleur ne se perd vraiment que si la terre sèche autour d'elle, ou si on la cueille. Avant de disparaître, elle prévient : elle penche, jaunit, et sa lumière faiblit.

## Filasse

La filasse se coupe, elle ne s'arrache pas. Le pied reste, ras et vert, et repousse au même endroit en un jour de jeu environ. On ne peut donc pas se retrouver bloqué sans ficelle.

## Observer les bêtes

Dehors, insectes et oiseaux bougent et fuient. Sur un gîte ou une mangeoire garnie, ils se posent longtemps, presque sans bouger, et se laissent approcher en marchant. Seule une course les fait partir. Fabriquer ces abris, c'est se donner le temps de les observer et de les dessiner.

## Le début

1. **Réveil** : une page, « Se réveiller », et une tache d'encre qui laisse apparaître la scène. On est assis dans la main du géant, face au petit jardin, la tête tombée. Pas de musique, juste un peu de vent et deux ou trois feuilles ; la malle attend à côté et sautille de temps en temps. Au premier clic (idée de Barbatronic), la musique commence : il relève la tête, s'étire, regarde autour de lui, puis se lève. La caméra tourne et découvre le géant. On se promène librement, temps arrêté. Peu après, il remue et un signe flotte au-dessus de lui : on va lui parler.
2. **Dessiner** : il demande la diodelle. On ne quitte pas le petit bout de terre, la malle s'y oppose. Devant une plante ou un arbre nouveau, le personnage s'assoit et sort son carnet. Aucune question n'est posée : si on ne fait rien, il dessine de lui-même, sous nos yeux, au crayon puis en couleur. Tant que la page n'est pas finie, un clic dessus (ou E) prend le crayon, et la main est à nous. Le reposer lui rend la page. Se relever avant la fin laisse la plante inconnue.
3. **Montrer** : on revient vers lui, le dessin s'affiche, il répond.
4. **Libre** : le temps se remet en marche.

Personne n'a de voix : la malle est muette, le géant souffle une fois au début de chaque bulle, comme un grand soufflet, sur une note très grave et jamais deux fois pareille.

« Passer l'intro » mène directement à l'étape 4. Les anciennes parties y sont déjà. Tous les textes sont dans `src/gameplay/voix.ts`, les règles dans `src/gameplay/intro.ts`.

Le dessin fait à la main prend la place de la planche dans l'herbier. La section « Croquis » du carnet garde 24 feuilles libres. On peut les montrer au géant quand on veut : il répond, et la partie retient ce qu'il a vu (`shown`), pour plus tard.

Le camp est à la droite du géant : du banc rouillé, on voit le vieil arbre, le jardin, puis l'étang au loin. Le banc attend avant même la voile. Assis, le corps ne bouge pas, seule la tête suit la vue. « Parler à la malle » donne un conseil selon ce qui manque, au banc comme partout où l'on s'assoit (idée de Barbatronic) ; loin du camp, elle ne dit plus « ici » en parlant du géant.

## Le vent sec

Sur la terre morte, un vent sec souffle sans arrêt. Il met du sable dans les rouages : en huit secondes environ, le personnage perd jusqu'à 70 % de sa vitesse et accroche. De retour dans le vert, il se nettoie en cinq secondes. S'il insiste une fois grippé, la rouille monte aussi, et elle met bien plus longtemps à partir. Il n'est jamais bloqué. Un pylône rallumé coupe le vent à dix mètres autour de lui : on avance de l'un à l'autre. Règle : `gritty` dans `progress.ts`.

## La seconde lentille

La première lentille est l'œil d'une machine éteinte, à l'est. L'autre machine dort bien plus loin, à l'ouest, après le dernier pylône. Son œil est pris dans la terre sèche : il se libère quand le vert pousse autour, comme les autres lieux endormis. On a donc un premier outil assez tôt, et le second au bout d'une expédition.

## Peindre le paysage

Peindre fait remarquer une chose, prise d'abord dans la vue : la dernière fleur d'une espèce, une fleur qui a soif, l'endroit où l'espèce suivante viendrait bien, le bord du vert à pousser, un lieu endormi. C'est écrit en premier sur la page, et un écriteau marque l'endroit pendant deux jours, ou jusqu'à ce qu'on y passe. L'espèce attendue arrive plus tôt, et de préférence là où on l'a peinte. Règles : `clues.ts`.

## Mode débogage

F3, ou la case dans les options. Il montre l'état de la prairie, l'objet le plus proche du curseur et les derniers événements (germinations, morts et leur cause, arroseur, lieux). « Copier » prend tout, avec le journal des erreurs. Textes : `src/gameplay/inspect.ts`.

## L'herbier dit les effets

Chaque fleur a trois lignes, toujours dans le même ordre : « Dehors », « Lanterne », « Sur une butte ». Le dessin donne tout, d'un coup, comme pour les arbres. Textes : `species.ts` et `trees.ts`.

## Le monde : quatre géants, quatre biomes

Le monde fait 100 m de rayon. Au bord, le vent repousse. Quatre géants, et autour de chacun un biome qu'on reconnaît de loin à son arbre dominant (idée de Barbatronic). Données dans `clearing.ts` (`GIANTS`, `PYLONS`, `PONDS`).

| Biome | Arbre et fruit | Fleur propre | Insecte | Oiseau |
|---|---|---|---|---|
| La maison | Tôlier, billotte | celles du début | luciotte, voltillon, abobine, libellame, scarabielle | gorge-rouille |
| Sud | Laitonnier, huilette | tournevisol, épissure, lavrille, romarteau, olivisier | cigalvano | pinsonde |
| Ouest | Chromeau, boîtelle | coqueliclic, bruyécrou, dent-de-scie, filaigrette, arcousier, myrtivetier | coccibille | mésancle |
| Est | Paratonnier, écaillon | barbelonce, ressougère, soudemûrier | phalampe | pivolt |

Le sud était pauvre à côté de la maison : des plantes de plus, choisies par Barbatronic (un cactus a été écarté). Elles viennent l'une après l'autre une fois le géant du sud réveillé (`Giant.more` dans `clearing.ts`).

- L'épissure : le blé des vieux champs, redevenu sauvage. Son grain fait venir les pinsondes, dans l'herbe ou à la mangeoire.
- La lavrille : la fleur que les insectes préfèrent à toutes les autres.
- Le romarteau : une herbe qui sent bon (idée de Barbatronic). Un brin en main couvre l'odeur du métal : au pas, les bêtes et les oiseaux se laissent approcher de bien plus près.
- L'olivisier : un arbre en miniature, gris argent, plus haut que le joueur (demande de Barbatronic). Il se cueille comme un buisson. Une olivis en main, un clic sur soi, et la rouille disparaît.

Les arbres se reconnaissent à leur silhouette, pas seulement à leur couleur (demande de Barbatronic) : le tôlier est trapu et large, le laitonnier en parasol, le chromeau en colonne mince.

On parle à un géant en pointant n'importe quelle partie de son corps, sauf son coffre (demande de Barbatronic). La visée suit sa vraie forme (`giantAt` dans `mouse-play.ts`).

Chaque plante reste dans son biome (idée de Barbatronic), fleurs, arbres et buissons, même semée à la main : la malle dit qu'elle n'a pas l'air adaptée, et la graine n'est pas perdue. À la lisière, une bande de huit mètres environ, les deux biomes se mêlent un peu. Trois voyageuses prennent partout, au choix de Barbatronic : la filasse, la diodelle (la lanterne en a besoin) et l'équevouille, au bord de l'eau. L'édelvis est en réserve (`RETIRED`) : elle ne pousse plus nulle part, et l'herbier ne la montre qu'à qui l'a déjà dessinée.

L'ouest a ses plantes à lui, pour sa lande pâle et ventée (demande de Barbatronic) :

- Le bruyécrou : la pionnière de l'ouest, un coussin mauve qui prépare la terre. Les abobines y passent la journée.
- La dent-de-scie : vite poussée, vite partie. Sa boule s'envole au vent. Pour les coccibilles.
- La filaigrette : des houppes blanches, bonne lumière de lanterne. La nuit, les phalampes tournent autour.
- L'arcousier : un buisson piquant, la haie de l'ouest contre le vent sec. Ses baies donnent un jus orange, et plaisent aux mésancles et au hérivis.

L'équilibre a été réglé par Barbatronic dans un outil à part : la prairie reverdit environ trois fois moins vite, la terre laissée seule meurt un peu plus vite, chaque oiseau mange plus d'insectes, les fruits mûrissent en trois jours et les baies en deux, le vent et l'orage soufflent plus fort, la pluie rouille plus vite. L'écroureuil, le hérivis, le cervo et la grenrouille ne se dessinent qu'à la longue-vue ; le hiboulon et le rouenard se laissent approcher de plus près.

## La route

Le courant part du géant de la maison. Chaque pylône demande un câble et un fusible, trouvés en se promenant autour du chemin déjà ouvert. Il ne se répare que si le précédent est allumé. Réparé, il tend son fil, abrite de la nuit et du vent sec sur 10 m, et fait clignoter le suivant. Au bout de chaque route, le dernier pylône réveille un géant : sa terre redevient un refuge, il parle et donne des graines et des fruits. Quand sa terre a reverdi, il parle encore.

Son dernier courant (idée de Barbatronic) : après le premier dessin, le géant dit qu'il lui reste assez d'énergie pour en envoyer à un autre, plus loin, mais que les pylônes sont à réparer. Au début, leurs lampes sont très faibles, rousses, et grésillent de temps en temps, avec quelques étincelles. Chaque pylône réparé éclaircit un peu tout le réseau, et chaque géant réveillé bien plus, parce qu'il rend de son courant. Quand les quatre sont debout, plus rien ne tremble. Force du courant : `currentOf` dans `progress.ts`. Le géant de la maison le sent dans le fil, et le dit quand on vient le voir (`FIL` dans `voix.ts`). La protection autour d'un pylône, elle, ne change pas.

À décider : ce qui change vraiment, ce n'est pas le réveil des quatre géants, c'est d'arriver à 100 % de vert sur toute la zone (idée de Barbatronic). Quoi, on verra plus tard.

Quand la clairière tient toute seule, le géant de la maison raconte les autres et montre la route : la partie ne s'arrête plus à 100 %.

## Qui mange qui

Chaque fleur a ses insectes, chaque arbre son oiseau (`bestiary.ts`). Les insectes sont de vrais insectes, sans rien de mécanique (`actors/insect.ts`) : ils se posent sur leur fleur, en font le tour, frottent leurs antennes, ouvrent leur dos avant de voler, et dorment sur le gîte. Ils sont dessinés pour être vus de tout près, à la loupe. Les fruits mûrissent en trois jours. Trop hauts pour lui, ils tombent quand il secoue l'arbre (idée de Barbatronic) : un clic suffit, où qu'on vise. Maintenir casse une branche. L'étiquette dit les deux, ou si les fruits sont encore verts. On les ramasse au sol : on les plante, ou on les met dans une mangeoire pour appeler l'oiseau de cet arbre.

Des buissons à baies, à sa hauteur : framboulonnier, myrtivetier (à l'ombre d'un arbre) et soudemûrier (dans l'est). On cueille trois baies sans arracher le buisson, et elles reviennent en deux jours. Trois usages, choisis par Barbatronic : leur jus remplit un nouveau godet de la boîte de couleurs (il faut en avoir cueilli : `jus` dans la partie), elles attirent des oiseaux et le hérivis, et trois buissons serrés font une haie qui coupe le vent sec et garde la terre vivante. Trop grands pour une butte.

La pluie se mérite (idée de Barbatronic). Autour d'un géant lointain, il ne pleut pas : les nuages passent et gardent leur eau. Quand le géant est réveillé et que 40 % du terrain autour de lui a reverdi (`RAIN_FROM`), la pluie revient, une seule fois et seulement si le joueur est sur place avec la malle éveillée. Elle dit que le temps change, le vent se lève, il pleut, le creux se remplit, puis la brume monte. Ensuite le biome a le même temps que la maison, un air plus humide, et tout s'y ressème mieux (30 % de plus). Dans la forêt de l'est, les champignons attendent cette première pluie.

Une mare par biome. Celle de la maison est en eau ; les autres se remplissent avec la pluie. Grenrouilles et carpistons viennent avec les insectes, et en mangent ; les oiseaux aussi. Plus il y a d'insectes, plus il vient de bêtes pour les manger. Le hérivis sort le soir sous les arbres.

## Loupe et longue-vue

On regarde vraiment dedans : on vise en glissant, on zoome à la molette ou en pinçant, à travers un verre rayé qui bombe l'image. La loupe sert aussi à regarder dans un gîte. `scope.ts` pour le verre, `peer` dans `gameplay.ts` pour les règles.

Démonter prend trois secondes : un appui maintenu sur un gîte, un bouton dans la bulle d'une mangeoire. On ne le fait plus par erreur.

## Musique

De temps en temps, une petite musique passe : piano feutré, ocarina, gouttes et feuilles, à 50 battements par minute, en la mineur. Elle est composée sur place, dure trois minutes environ, puis laisse cinq à neuf minutes de silence. Volumes séparés dans les options. `music.ts`.

## Fluidité

Seules les plantes visibles sont dessinées, les arbres lointains sont allégés, le sol est découpé en carreaux. Rien n'est chargé en continu : toute la carte tient en mémoire (peu de chose, les formes sont fabriquées par le code), mais on ne dessine que ce que la caméra voit. Ce qui est devant se dessine d'abord, pour ne pas calculer ce qu'il cache (`draw-order.ts`). L'herbe n'est calculée que là où la terre vit, une plante n'entre dans la carte d'ombre que si son ombre peut se voir, et les obstacles sont rangés par case (`near-obstacles.ts`). Les matières se préparent dès la première image, pour ne pas figer le jeu en découvrant un lieu. Si les images tardent quand même, le jeu allège l'image cran par cran (`steady.ts`). F3 donne les images par seconde.

## Quatre biomes, quatre caractères

Idée de Barbatronic : des lieux très marqués. Chacun a son relief, son herbe, sa lumière (`climate.ts`), son décor (`scenery.ts`) et sa règle (`NATURE` dans `eco.ts`).

- **La maison** : la clairière, douce, sans excès.
- **Le sud** : une plaine de blés hauts, dorée et chaude. Pas de bottes de paille : depuis le temps, elles auraient pourri (remarque de Barbatronic). Il en reste les cercles de fer, vides, sur une bosse de terre, du blé redevenu sauvage, et deux carcasses de la presse qui les roulait. Entre les blés, des rangées de vieux panneaux solaires, fendus et arrêtés, tournés vers le même point du ciel (idée de Barbatronic). Ils ne suivront le soleil qu'une fois activés. Tout y pousse plus vite.
- **L'ouest** : une lande rase, pâle, tachée de bruyère, avec des tôles dressées et des éoliennes qui tournent pour personne, face au vent (remarque de Barbatronic). Le vent sème plus loin, et le vent sec y grippe plus vite : les haies y servent vraiment. Les tôles coupent le vent : juste derrière, la terre sèche moins vite et on ne grippe presque plus (`inLee` dans `eco.ts`). Le vent tourne (demande de Barbatronic, `wind.ts`) : le plus souvent autour du vent dominant, de temps en temps de n'importe où. L'abri des tôles tourne avec lui, du côté où il ne souffle pas.
- **L'est** : la forêt. Grands fûts morts serrés, souches, troncs couchés, brume basse. La terre y sèche lentement.

## La forêt : champignons et animaux

Les champignons n'attendent rien de la terre : ils sortent au pied des arbres, même morts, après la pluie, et vivent un jour ou deux. Leurs fils nourrissent les arbres voisins, et luisent la nuit (`threads.ts`). L'aimanite montre les pièces perdues, la roulemelle attire le rouenard, la chantournelle nourrit la lanterne.

Quatre bêtes (`forest-life.ts`) : l'écroureuil enterre des écaillons et en oublie ; le hiboulon veille la nuit sur les troncs cassés ; le rouenard suit de loin, s'assoit quand on s'arrête, flaire, bondit dans l'herbe, et finit par dormir en boule près de qui reste assis (`actors/fox.ts`) ; le cervo ne vient que si la forêt a repris, à l'aube, au soir ou dans le brouillard.

Les animaux sont de vrais animaux, sans aucune pièce mécanique (règle de Barbatronic). C'est le personnage qui leur trouve des noms de mécanique : il décrit ce qu'il voit avec les mots qu'il connaît. Une seule peau souple (`actors/soft.ts`), grosse tête et pattes courtes, trois couleurs au plus, des yeux sombres avec un éclat. Refaits et validés par Barbatronic : le rouenard, les quatre oiseaux (`actors/bird.ts`), la grenrouille (`actors/frog.ts`), le hérivis (`actors/hedgehog.ts`), l'écroureuil (`actors/squirrel.ts`). Le hiboulon (`actors/owl.ts`), le cervo, un cerf tout simple (`actors/stag.ts`), et le carpiston (`actors/fish.ts`) ont suivi.

## Rejoindre un géant

Réveiller un géant ajoute une rangée à la malle (idée de Barbatronic), et on peut ouvrir son coffre. La première fois, on y trouve ce qu'il gardait. Ensuite, les quatre coffres n'en font qu'un.

## La roue à eau

Une noria, les pieds dans la mare (idée de Barbatronic). Ses godets s'ouvrent vers l'avant : ils se remplissent en bas, montent, et versent passé le sommet, dans une gouttière de bois en pente qui mène à la rigole. Rien ne pousse une roue dans une eau calme : c'est un petit robot, sur son ponton, qui tourne la manivelle. Il a perdu son bras au bord de la mare ; c'est lui qu'on répare. L'eau de la rigole (`RILL`) abreuve ensuite les buttes à moins de 2,3 m. L'arroseur garde les autres, et les fleurs qui ont soif.

Une butte est un petit volcan, la plante au creux (idée de Barbatronic). Sèche : rien d'autre que la plante, un peu jaune, qui pousse très lentement. Arrosée (pluie, rigole, arroseur) : la terre fonce, un peu d'eau reste au pied de la plante, son vert est plus vif et elle pousse cinq fois plus vite. Aucune herbe ne pousse sur une butte ni contre elle. Pas d'icône ; en la pointant, on lit si ça pousse vite ou lentement.

Le rendu du jeu (idée de Barbatronic, d'abord en option sous le nom de Rendu ++, par défaut depuis) : des textures peintes pixel par pixel, des feuillages découpés, et une lumière moderne (rayons, ombres des creux). L'image des débuts reste dans les options, « Rendu simple », pour les machines qui peinent : mêmes modèles et même jeu. Dans les deux rendus, une large fenêtre s'ouvre dans les arbres qui cachent le personnage. Leur souche reste toujours visible (idée de Barbatronic) : on sait qu'il y a un arbre, et qu'il faut le contourner.

Dans le carnet, on ne fait jamais défiler un texte : s'il est trop long, on tourne la page (idée de Barbatronic). Dans les options, un petit « ? » dit quelle carte graphique dessine le jeu, et comment donner la bonne au navigateur.

## Se promener à deux

Première étape (demandée par Barbatronic) : l'hôte ouvre « Jouer à deux » dans le menu pause et donne un code de six signes. L'autre l'entre au même endroit, et la clairière de l'hôte s'ouvre dans un second onglet (idée de Barbatronic). L'invité se promène dans sa clairière, en tunique couleur brique, et regarde seulement : ni malle à ouvrir, ni plante à cueillir. Une seule malle pour deux, celle de l'hôte. La partie de l'invité n'est jamais touchée, et rien de la balade n'est gardé chez lui.

L'hôte seul fait vivre la clairière (`src/duo/stroll.ts`). Il envoie quinze fois par seconde sa position, celle de la malle, l'heure et le ciel, et toutes les deux secondes et demie ce qui a changé dans la prairie (`messages.ts`). Le carnet, les dessins et le contenu de la malle ne partent pas. Les insectes, les oiseaux et les bêtes sont inventés de chaque côté : aussi nombreux, mais pas aux mêmes places.

Les deux navigateurs se parlent directement (PeerJS, chargé seulement quand on invite ou qu'on rejoint). Un service gratuit extérieur sert à se trouver. Le code marche tant que le jeu de l'hôte reste ouvert, pour un seul invité à la fois.

Pour la suite, décidé par Barbatronic : une seule malle pour les deux. Quand l'invité pourra cueillir, il ne pourra ni détruire un arbre, ni prendre la dernière fleur d'une espèce.

## Ce que la malle se rappelle

Idée de Barbatronic : si le curseur reste un moment sur une tôle, une éolienne ou un panneau solaire, la malle en raconte un bout. Une phrase à chaque fois qu'on y revient, dans l'ordre, puis au hasard. Textes : `tole`, `eolienne` et `panneau` dans `field-notes.ts`.

## Le Nord enneigé, la fin du jeu (en construction)

Idée de Barbatronic. Un cinquième biome, des forêts et des montagnes enneigées, qu'on n'ouvre qu'à la fin.

- L'entrée est un passage étroit entre deux rochers enneigés. Tant que le Nord n'est pas alimenté, un vent violent en sort et repousse le joueur.
- Au-delà, les poteaux ont une lampe et un chauffage : la neige fond autour, et le personnage s'y réchauffe. Ailleurs il fait trop froid. On avance dans le blizzard en suivant le chemin des câbles.
- Pour allumer lampes et chauffages, il faut toute l'énergie du monde : les quatre géants, les panneaux solaires du sud, les éoliennes de l'ouest, et le barrage de la cascade, dans la forêt de l'est (nouveau). Les trois derniers sont à réparer.
- Rien n'y pousse, sauf l'édelvis, sur les montagnes. On ne la trouve que là.
- Tout en haut, le dernier géant.

C'est donc à cela que servent les éoliennes et les panneaux. Gardé d'avant : de petits robots à rénover près des géants, comme l'arroseur ; pas de réparation au câble et au fusible, ce serait refaire les poteaux ; et la piste de fabriquer des choses avec les fruits.

Les trois énergies (`energies.ts`), chacune avec son geste :

- **Le soleil** : neuf panneaux dans le sud. On essuie le sable avec une filasse ; les trois tombés se redressent et se calent avec deux branches. Réparé, un panneau suit de nouveau le soleil.
- **Le vent** : huit éoliennes dans l'ouest. Elles grincent depuis longtemps : une olivis pressée dans le graisseur de chacune. Graissée, elle file et sa lampe s'allume.
- **L'eau** : le barrage de l'est (`dam.ts`, `dam-place.ts`), au-dessus de la mare. On bouche la brèche en quatre rangs de trois branches, puis on ouvre la vanne : le lac monte, et la roue tourne.

Une fois tout réuni (`north.ts`, `north-land.ts`, `cold.ts`) :

- Le vent du passage tombe, et sept lampes s'allument l'une après l'autre vers le nord. Les cinq dernières ont un poêle à leur pied.
- Dedans, le blizzard freine sans barrer la route. Le froid monte en une vingtaine de secondes loin d'un poêle, givre l'image et raidit la marche ; il s'en va en quelques secondes près du feu. Gelé, on ne perd rien : la malle le ramène au dernier poêle.
- L'édelvis pousse à huit endroits au pied des montagnes, loin du chemin : aller la chercher, c'est risquer le froid. L'herbier n'en dit rien tant qu'on ne l'a pas dessinée. Elle revient en quelques jours.
- Le dernier géant dort sous la neige. Son fil est noir.

La fin, idée de Barbatronic, encore en réflexion et pas codée : le dernier géant était responsable de ce biome. C'est beau, mais peu de choses y poussent. Il n'a jamais pu descendre dans la vallée voir les autres, et personne ne monte jamais, à cause du froid. On lui montre donc notre carnet rempli : toutes les plantes, tous les animaux, et un dessin de chaque biome qui prouve qu'il est sain. Satisfait, il nous apprend ce que nous sommes. Ouvert : ce qui vient ensuite.

## Bricoler, ça se voit

Demandé par Barbatronic : quand il bricole, il regarde ce qu'il fait. Il taille l'écorce au couteau, tape au maillet, puis noue la filasse. À chaque geste, son bruit, et ce qui s'envole : lanières d'écorce, éclats de bois, brins de filasse, qui restent un moment par terre.

## Page d'essai

Demandée par Barbatronic : voir vite n'importe quel moment du jeu, ses dialogues et sa fin, sans tout rejouer. Dans Options, À propos, un code ouvre la page (`trial.ts`, `trial-menu.ts`). Le dépôt est public : seule l'empreinte du code y est écrite.

- Neuf états tout prêts, du tout début au dernier géant.
- « Régler moi-même » : la part de vert de chaque biome, le nombre de plantes et d'animaux dans le carnet, les géants, les énergies, le jour, le moment, le lieu de départ. « Presque » laisse la dernière réparation à faire.
- « Écouter un dialogue » : tous les textes des géants et de la malle, à la demande.
- La partie d'essai vit dans sa propre sauvegarde, le temps de l'onglet. La vraie n'est jamais touchée, ses dessins non plus, et rien n'est compté dans les statistiques.

Un état ou un dialogue ajouté au jeu s'ajoute aussi ici (`PRESETS`, et `voices()` pour les textes).

## Statistiques

Demandées par Barbatronic, sur GoatCounter (`src/stats.ts`). On compte : l'ouverture du jeu (`/`, ou `/visite` chez un ami), `partie/continuer`, `niveau/…`, `jour/2` à `jour/50`, `temps/5-min` à `temps/120-min`, `zone/sud`, `zone/ouest`, `zone/est`, `images/complet/…` ou `images/simple/…` (fluidité sur une minute), `balade/code` et `balade/a-deux`. Un même joueur ne compte qu'une fois par nom en huit heures. Rien ne part de l'aperçu, d'un essai ou d'une copie du jeu, ni l'adresse de la page, qui peut contenir un code d'invitation. Le joueur peut refuser dans Options, À propos.
