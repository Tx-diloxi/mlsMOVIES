# Super-prompt : mlsMOVIES, salle privée

## Le site en une phrase
Une salle de cinéma privée en ligne (films, séries, animes, TV en direct, en français) qui, dès l'ouverture, répond à « ce soir, quoi regarder » par un seul film à la une, montré en grand avec sa bande-annonce VF, et qu'on lance en un geste.

## Exigences
E1. Au premier écran, un seul film à la une : son image plein cadre, son logo officiel, son accroche, et un bouton « Regarder ».
E2. La bande-annonce du film à la une s'ouvre depuis l'accueil, en VF quand TMDB en a une (repli VOSTFR, puis VO).
E3. Le défilement mime un geste de cinéma (entrer dans la salle, dérouler la pellicule ou traverser les affiches), choisi parmi trois prototypes.
E4. Au moins trois plans qui bougent à des vitesses différentes au hero et au moment fort.
E5. Les autres films de la semaine restent atteignables depuis l'accueil, chacun avec sa vraie affiche.
E6. La fiche titre garde casting avec photos, synopsis, note, genres, durée, épisodes, favoris, langue VF/VOSTFR et téléchargement.
E7. Recherche, TV en direct, suivi, réglages et lecteur restent des écrans d'application, sans scène de défilement.
E8. Aucune ombre portée, aucune lueur, aucun dégradé de couleur sur l'interface ; la couleur vient des images.
E9. Pas de navigation en pilule blanche.
E10. Mobile composé à part (390 px), pas rétréci ; mouvement réduit : scènes fixes, tout lisible.
E11. Le site fonctionne sans clé TMDB (pages publiques via r.jina.ai) et avec une clé en variable d'environnement.

## Au premier écran
L'image d'un vrai film de la semaine, son logo en lettres d'affiche, une accroche courte. On comprend sans lire qu'on est dans une salle et qu'un film nous attend ce soir.

## Le geste
À trancher sur prototypes :
- A. Entrer dans la salle : le rideau s'ouvre, la salle s'éteint, l'écran grandit jusqu'au plein cadre.
- B. Dérouler la pellicule : une bobine d'affiches défile, l'image au centre se développe jusqu'à remplir l'écran.
- C. Traverser les affiches : on avance en profondeur dans un couloir d'affiches jusqu'au film de ce soir.
Le moment fort finit toujours sur le film à la une, prêt à lancer.

## Ce qui n'existe nulle part ailleurs
La séance de ce soir est mise en scène comme une projection privée : la page ne propose pas un mur d'affiches, elle vous fait entrer dans une salle où un seul film est à l'écran.

## Profondeur et interaction
Hero et moment fort : premier plan (rideau, rangées de fauteuils ou affiches proches), plan moyen (l'écran ou la bobine), fond (l'image du film). Le pointeur décale légèrement les plans. On peut lancer la bande-annonce, ouvrir la fiche, passer au film suivant de la semaine, au clavier comme à la souris.

## Récit (accueil, validé le 29/12/2026)
1. Ouverture : couloir d'affiches des 20 films à la une, chaque affiche ouvre sa fiche · E3, E4, E5 · depth
2. La une : carrousel des 6 films présentés (image qui suit la souris, logo, note, accroche, Regarder vers la fiche, bande-annonce VF), défilement automatique, flèches, points, clavier et glisser · E1, E2 · custom
3. Pellicule : les 20 films à la une sur une bande perforée, l'image du centre grossit, sa légende mène à la fiche ; fin sur « Tout le catalogue » et « TV en direct » · E5 · custom
Mouvement réduit : la une fixe, puis la grille des 20 films.

## Univers et matière
Salle de cinéma : rideau de velours, fauteuils, faisceau du projecteur, pellicule perforée, ticket, affiche. Médias : images, logos, affiches et bandes-annonces de TMDB (sources publiques), données du catalogue de l'app. Aucune image inventée.

## Ce que ce site n'est pas
Pas un clone de Netflix (rangées infinies de vignettes dès l'ouverture). Pas de fond crème ni de serif chaude, pas d'Anybody, d'IBM Plex ni d'Atkinson (déjà vus). Pas de pilule blanche en bas d'écran.

## Direction (choisie le 29/12/2026, révisée)
Habillage sobre, façon Apple. Ordre voulu par l'utilisateur : couloir d'affiches, puis carrousel « À la une », puis pellicule des 20 films. Tout film cliqué ouvre sa fiche, jamais une recherche.

| Police | Échelle et grille | Hero | Navigation | Défilement | Caméra | Couleur | Fin |
|---|---|---|---|---|---|---|---|
| Inter Tight seule | titre d'ouverture en bas à gauche, une en plein cadre, pellicule centrée | couloir d'affiches traversé jusqu'à l'écran de la une | marque à gauche, trois liens texte à droite, aucune pilule | vertical épinglé : profondeur, une fixe, puis pellicule latérale ; chaque panneau monte sur le précédent | travelling avant, parallaxe à la souris, perspective par image | noir, blanc, couleurs des affiches | « Tout le catalogue » et « TV en direct » sous la dernière image |

Prototype : `immersif/protos/` (servi sur le port 5230). Ancienne version (gestes A, B, C) : `immersif/protos-v1/`.
