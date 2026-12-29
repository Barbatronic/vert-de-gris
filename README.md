# Vert-de-gris

Une terre stérile, un géant endormi, une petite malle-lanterne, et une seule fleur. On sème, on observe, on fait revenir les insectes puis les oiseaux, et le vert regagne peu à peu les machines oubliées.

**[Jouer dans le navigateur](https://barbatronic.github.io/vert-de-gris/)** : clavier et souris, manette ou téléphone. Rien à installer.

![Vert-de-gris](public/partage.jpg)

> **Version alpha.** Le jeu change souvent, et une mise à jour peut abîmer une partie. Pense à l'exporter (Pause → Options → Ma partie). Les retours sont bienvenus dans les [tickets](https://github.com/Barbatronic/vert-de-gris/issues).

## Lancer le projet

```bash
npm install
npm run dev      # version de travail
npm test         # tests des règles
npm run build    # version à publier, dans dist/
```

Chaque envoi sur `main` lance les tests, construit le site et le met en ligne. À faire une seule fois : dans **Settings > Pages**, choisir **GitHub Actions** comme source.

| Dossier | Rôle |
| --- | --- |
| `src/` | Le jeu : règles (`gameplay/`), monde (`world/`), personnages (`actors/`), lumière (`render/`), interface |
| `shared/` | Socle réutilisable : hasard, sauvegarde, commandes, recherche de chemin, dessin au crayon et à l'aquarelle, rendu rétro |
| `carnet/` | Dessins faits à la main, qui remplacent les croquis automatiques |
| `test/` | Tests des règles |

## Où modifier Vert-de-gris

| Pour changer… | Fichier |
| --- | --- |
| Les couleurs et la lumière à chaque heure | `src/render/day-cycle.ts` |
| La brume, la mousse, le grain | `src/render/atmosphere.ts` |
| La disposition de la clairière | `src/world/clearing.ts` |
| Le camp (voile, trappe) | `src/world/camp.ts` |
| Le géant et les vestiges | `src/world/relics.ts` |
| Les règles (pousse, sol, lanterne, réparation) | `src/gameplay/progress.ts` |
| Les plantes (effets, textes) | `src/gameplay/species.ts`, formes dans `src/world/species-models.ts` |
| Les arbres de l'herbier | `src/gameplay/trees.ts` |
| Les recettes de l'atelier | `src/gameplay/crafting.ts` |
| Le vent et son sens, qui tourne | `src/gameplay/wind.ts` |
| Ses gestes quand il bricole, et les copeaux | `src/actors/handwork.ts`, `src/gameplay/shavings.ts` |
| L'équilibre de la prairie (toutes les vitesses) | `src/gameplay/eco.ts`, table `RULES` |
| Les poteaux, leurs lampes et où tiennent les câbles | `src/world/poles.ts` |
| Les lieux endormis et leurs lumières | `src/world/beacons.ts` |
| Les géants, les biomes, la route des pylônes, les mares | `src/world/clearing.ts` |
| Les bêtes, ce qu'elles aiment et leurs textes | `src/gameplay/bestiary.ts` |
| La musique | `src/music.ts` |
| Le labo de réglage | `src/lab.ts`, joueurs types dans `src/gameplay/eco-lab.ts` |
| La page d'essai, derrière un code | `src/gameplay/trial.ts` (états tout prêts), `src/trial-menu.ts` |
| Le nombre de pages du carnet | `src/gameplay/album.ts` |
| La faune | `src/gameplay/fauna.ts` |
| Les notes du carnet et les conseils du coffre | `src/gameplay/field-notes.ts` |
| La balade à deux | `src/duo/` : `link.ts` relie les navigateurs, `messages.ts` dit ce qu'on s'envoie, `stroll.ts` mène la balade |
| Les objets et la malle | `src/gameplay/inventory.ts`, bulle dans `src/bubble.ts`, son dessin dans `bubble-art.ts` |
| Le jeu à la souris | `src/gameplay/mouse-play.ts` |
| L'interface en carnet de croquis | `src/sketchbook.ts` |
| Les paroles du géant et de la malle | `src/gameplay/voix.ts` |
| Le réveil, la plante dessinée assis devant elle, les croquis | règles dans `src/gameplay/intro.ts`, page à dessin dans `src/drawing-desk.ts` et `src/paint-box.ts` |
| Tes propres dessins d'objets | à déposer dans `carnet/` |
| La météo | `src/render/weather.ts` |
| Le saut et l'animation du personnage | `src/actors/player.ts` |
| Les statistiques de jeu | `src/stats.ts`, vers GoatCounter, depuis le vrai site seulement |
| Les niveaux de qualité graphique | `src/settings.ts` |

Les intentions de jeu sont dans [`CONCEPTION.md`](CONCEPTION.md).

## Licence

- **Code** : [PolyForm Noncommercial 1.0.0](LICENSE). On peut le lire, le modifier et le partager, mais pas pour un usage commercial.
- **Nom, logo, personnages, textes, dessins et univers** : © 2026 Barbatronic, tous droits réservés.

Police : [Caveat](https://github.com/googlefonts/caveat) (SIL Open Font License). Rendu 3D : [three.js](https://threejs.org) (MIT).
