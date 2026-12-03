# Parcours principaux de Marelle (ex-MG COURS)

Liste de référence pour la QA : un parcours = un objectif de Marie (ou d'un·e étudiant·e) de bout en
bout. Pour chaque parcours : écrans, e2e existants, et un espace pour noter les améliorations
trouvées en QA.

Sources : routes `src/app`, `docs/SPEC.md`, `docs/AUDIT-PARCOURS.md`, `e2e/`.
Statut QA : ⬜ à faire · 📝 prompt de test prêt · 🚧 en cours · 🔧 corrigé, à tester en conditions réelles · ✅ fait.

| #   | Parcours                                    | Qui      | QA |
| --- | ------------------------------------------- | -------- | -- |
| P1  | Se connecter et régler son espace           | Marie    | ⬜ |
| P2  | Alimenter la bibliothèque de ressources     | Marie    | ⬜ |
| P3  | Préparer un module et obtenir une progression pédagogique correcte (inclut l'ancien P11) | Marie | 🚧 lot 1 en cours (9 nov.) |
| P4  | Accueillir les étudiant·es et former les groupes | Marie | ⬜ |
| P5  | Faire cours (séance)                        | Marie    | 🔧 refactoré, reste le test en conditions réelles |
| P6  | ~~Piloter le projet fil rouge~~ → fusionné dans P7 | —  | — |
| P7  | Préparer les évaluations (fil rouge, individuelle, préparation du QCM, oral) | Marie | 🔧 retest en cours (9 nov.) |
| P8  | Corriger et noter                           | Marie    | 🔧 doublons lots 1 et 2 à tester (10 nov.) |
| P9  | QCM en ligne : passation et résultats (la préparation est dans P7) | Marie + étudiant·es | ⬜ |
| P10 | Espace et liens étudiant·es                 | Étudiant·es | 🔧 retest en cours (9 nov.) |
| P11 | ~~Progression pédagogique et envoi à l'école~~ → fusionné dans P3 | — | — |
| P12 | Clôturer le module, rendre les résultats, facturer | Marie | ⬜ |
| P13 | Piloter au quotidien (tableau de bord, recherche, planning) | Marie | ⬜ |
| P14 | Suivre les étudiant·es et écrire les appréciations | Marie | ✅ validé en prod (9 nov.) |

Les numéros restent stables (les prompts de test y font référence). P6 n'a plus de section propre.

## 1er décembre 2026 : organisation des pages

Écrit le 1er décembre, **pas encore vu à l'écran** (typecheck et lint seulement). À vérifier à
2560 × 1440 et à 1366 × 768 : titre, boutons et bord gauche ne bougent pas d'un onglet à l'autre.

- **Cadre commun** (b01f906) : même cadre (160 rem au plus) et mêmes marges partout. **Aucun
  agrandissement** (essayé à 24 px, beaucoup trop zoomé) : le texte garde sa taille, la disposition
  s'adapte. Moins de 1800 px : inchangé. Dès 1800 px (`wide`, écran 1920) : côté et retour plus
  larges, plus de cartes par ligne. Dès 2400 px (`ultra`, écran 2560) : blocs côte à côte ; le réglage « Taille du
  texte » s'y ajoute. La projection et les pages des étudiant·es ne changent pas.
- **Urgences** (b441145) : `lib/modules/urgency.ts`. Ordre : échéance dépassée, copies rendues à
  corriger ou retours à finir, séances passées à clôturer, séance dans les 7 jours, action de la
  page. Les appréciations et les notes n'ont pas de date limite dans la base : pas d'alerte de retard.
- **Cette semaine** (b441145) : alertes, chiffres et frise des séances ; sujets école repliés.
- **Heures en autonomie** : « il manque 9 h » est masqué sur Séances, Cette semaine et la page d'une
  séance (une partie du module peut se faire sans séance). Un dépassement reste signalé. Une vraie
  notion de séance « En autonomie » viendra plus tard (lot R3).
- **Séances** (a22b071) : Plan (heures et tableau), Planning, Attendus, Progression. L'onglet
  Programme disparaît ; les adresses ne changent pas.
- **Corriger** (f1ab490) : copies, document, retour. PDF, images, Word (.docx, converti dans le
  navigateur) et texte s'affichent dans la page ; le reste s'ouvre à part.
- **Blocs page par page** (2f2e283, 5517e81, 0094667, puis les pages globales).
- **Écarts avec le cahier** : Attendus garde deux blocs (tableau de couverture, édition repliée) ;
  l'oral n'a que le nouvel en-tête ; « Archiver » n'est pas ajouté sur un module terminé (terminer
  archive déjà) ; Grilles et Phrases gardent leurs listes ; les formulaires gardent leur en-tête.

## 3 décembre 2026 : « Export impossible : unsupported number » (cours, un seul PDF)

Arnaud n'arrivait plus à télécharger les exports Moodle (lot 2). Reproduit hors appli : l'en-tête
courant était une boîte calculée (`View` + `render`) ; répétée sur des dizaines de pages, elle fait
planter le moteur PDF. Il est maintenant fait de deux textes simples (`lib/pdf/theme.tsx`). Autre
piège trouvé au passage : une même page logique de 180 pages se met en page en 73 s (limite de la
fonction : 60 s) contre 9 s découpée ; chaque fiche d'une séance et chaque thème de la correction
type de QCM ont donc de nouveau leur page de départ. À retester : Progression → « Cours, un seul
PDF », « Un PDF par séance (zip) », « Évaluations (zip) », sur le Fil Rouge (long cours).

## 3 décembre 2026 : progression sans déroulé minuté

Retour d'Arnaud sur la vraie progression : le déroulé heure par heure (« 13:00–13:05 · Accueil… »)
n'a rien à faire dans la progression, qui suit la trame de l'école. `lib/ynov/timetable.ts` retire
des modalités d'animation chaque ligne qui commence par un créneau (« 13:00 », « 9h30 »,
« 9h – 10h »), ses sous-lignes et le titre « Déroulé » resté vide ; le reste du texte est gardé.
Une durée seule (« 2 h de TP ») reste. Sans autre texte, la rubrique affiche « — ». Les notes de
séance ne changent pas. À retester : Progression → « Régénérer la progression », puis l'aperçu.

## 1er décembre 2026 : exports PDF, lot 2 (mise en page)

Écrit le 1er décembre, rendu vérifié hors appli sur des données d'exemple (pas encore sur la prod).
À retester sur le module TEST : Progression → PDF de la progression, « Cours, un seul PDF », « Un PDF
par séance (zip) », « Évaluations (zip) » ; fin de séance → « Télécharger le cours rédigé ». Une
progression déjà envoyée garde son PDF figé : seule une nouvelle génération prend la mise en page.

- **Mise en page commune** (`lib/pdf/theme.tsx`) : papier blanc, titres en Bricolage Grotesque 800
  (celle de l'appli, intégrée), texte en Inter, une seule couleur (lavande foncée #5a46c9, lisible en
  noir et blanc), marges de 2 cm, en-tête courant (matière, repère) et pied « page 3 sur 14 ».
  Piège : le pied est placé par `top` (un texte calculé accroché par `bottom` disparaît avec
  l'interligne de la page).
- **Progression** : intitulés exacts de la trame YNOV (« PROGRESSION PEDAGOGIQUE », « SEANCE n° »,
  « Descriptif d'une phase de face à face intervenant », « Titre de la séance », « Objectifs et
  compétences à acquérir », « Modalités d'animation », « Modalités d'évaluation », « Matériel
  nécessaire (le cas échéant) »), rubrique vide = « — ». Les séances se suivent sans saut de page ;
  une séance ne commence pas en bas de page et, si elle continue, son en-tête est rappelé en haut.
  Dernière page : tableau attendus × séances (liste au-delà de 18 séances).
- **Cours** : couverture avec frise de cases numérotées et sommaire (PDF unique) ; une page de départ
  par séance (case numérotée, objectifs, matériel et diapositives dans un encadré), puis ses fiches à
  la suite. **Corrigés** : choix d'Arnaud, ils suivent les fiches de leur séance avec l'étiquette
  « Corrigé » dans les exports pour l'école (PDF unique et zip) ; le bouton « Corrigés des séances »
  disparaît. Le PDF de fin de séance (pour les étudiant·es) reste sans corrigé.
- **Tableaux** : en-tête teinté répété en haut de chaque page où le tableau continue.
- **Captures en thème sombre** (`lib/pdf/dark-image.ts`) : une image à plus de 55 % sombre est passée
  en clair (couleurs inversées, teinte remise en place) avant d'entrer dans le PDF.
- **Évaluations** : sujet avec bandeau Date / Durée / Rendu / Note ; grille en vrai tableau
  (critère, paliers, points), groupée par axe, total et règle du « sur 20 » ; correction type du QCM
  et contexte du projet dans la même mise en page.

## 1er décembre 2026 : exports PDF, lot 1 (contenu)

Écrit le 1er décembre, rendu vérifié hors appli sur des fiches d'exemple (pas encore sur la prod).
À retester sur le module TEST : Progression → « À envoyer avec la progression (Moodle) » (cours,
un PDF par séance, corrigés des séances, évaluations), puis le PDF de la progression ; sur une
évaluation, « ⋯ Plus » → sujet et corrigé pour Hyperplanning.

- **Place des exports** : les exports pour Moodle quittent Documents (Clôture) pour la page
  Progression : Marie les envoie à l'école avec la progression, AVANT le module. Documents garde
  un renvoi. Les PDF pour Hyperplanning restent sur chaque évaluation (fin de module, avec les notes).

- **Polices intégrées** (`lib/pdf/document-fonts.ts`) : Inter et JetBrains Mono dans tous les PDF
  sauf la facture. Flèches, ≥, ≠, ✓ s'impriment ; les emoji courants deviennent un symbole (✅ → ✓),
  les autres sont retirés (`lib/pdf/pdf-text.ts`). Les titres du texte et les en-têtes de tableaux
  sont en gras ; un titre « # » reste plus petit que le nom de la fiche ; cases à cocher dessinées.
- **Tableaux longs** : un tableau se coupe entre deux pages (avant : toute la page se superposait).
  L'alignement des colonnes est suivi. L'en-tête n'est pas encore répété (lot 2).
- **PDF des cours** : fiches dans l'ordre du déroulé ; plus de corrigés, banques de questions, notes
  ni fiches gardées « Pour moi » (mêmes règles que la projection, « pour aller plus loin » compris).
  Horaires, lien des diapositives et noms des fichiers joints affichés. Nouveau bouton « Corrigés
  des séances (PDF) » : un seul PDF avec les corrigés de chaque séance, pour l'école.
- **Une évaluation** : « ⋯ Plus » → « Sujet pour Hyperplanning (PDF) » (sujet, critères et PDF
  joints réunis en un seul PDF : Hyperplanning n'en prend qu'un) et, pour un QCM, « Corrigé pour
  Hyperplanning (PDF) » (correction type). Le zip complet reste pour Moodle (Documents).
- **Évaluations (zip)** : fichiers joints au sujet dans `fichiers-joints/` de chaque évaluation
  (40 Mo au plus en tout, sinon `fichiers-non-inclus.txt`) ; images citées dans la consigne
  intégrées ; durées en heures (« 1 h 30 ») ; un mail du client long se coupe au lieu d'être tronqué ;
  tous les mails restent (les étudiant·es ne voient ces PDF qu'après le module). Grille : « ramenée
  sur 20, arrondie au demi-point supérieur » quand le barème n'est pas 20, pied de page avec le
  module et le numéro de page.
- **Progression** : mêmes polices (flèches gardées), objectifs à puces. « SEANCE n° » sans accent
  gardé : c'est l'intitulé de la trame YNOV. La version
  envoyée reste le PDF gardé tel quel. Mise en page compacte : lot 2, après accord de Marie.

## Nuit du 30 novembre au 1er décembre 2026 : fin de module

À retester en prod (modules TEST seulement ; SCRUM en lecture seule).

- **Lot A** (P7, P8, P9, P10, P12, P13, P14) :
  - Agenda : une évaluation sans date d'un module terminé ou archivé est dans « passées ».
  - Évaluations du module : tout noté (absences posées comprises) = plus de « Prêt pour le jour J ? »
    ni « Préparer », bouton « Revoir les copies » ; un rattrapage affiche les personnes inscrites.
  - QCM : « Tout est rendu et noté : tu peux clôturer le QCM », avec une confirmation qui dit ce que
    verront les étudiant·es. Clôturer ne recalcule plus une copie déjà relue en entier.
  - Correction : un seul compteur, « 9 notées + 1 absence excusée sur 10 ».
  - Grille : alerte non bloquante quand un palier saute, « Ajouter un palier à 1 ».
  - Appréciations : « Espaces étudiant·es » en haut, raison écrite quand le bouton est grisé ; les
    actions de la fiche (dont « Copier pour Hyperplanning ») restent visibles en bas de l'écran.
  - Documents : « Sujets et corrections (Moodle, Hyperplanning) » en tête de page.
  - Espace : « Mettre à jour les cours publiés » met aussi à jour un rattrapage DÉJÀ publié (jamais
    de première publication) ; la note de rattrapage était déjà reprise sur l'évaluation d'origine.
- **Lot B** (P8, P12) : Évaluations du module → « Notes de la classe » : une ligne par personne, une
  colonne par évaluation (note sur 20, « R » pour un rattrapage, absence excusée en toutes lettres),
  moyennes groupe, individuelle et finale, en-têtes fixes au défilement, « Exporter le tableau (CSV) ».
- **Lot C** (P5, P8, P14 ; migration `20261218000000_private_observations.sql` à appliquer avant le
  push) : case « Privé » sur chaque observation (personne ou groupe) ; une observation privée reste
  visible pour Marie (cadenas, « Privé », italique) mais n'entre jamais dans la base des
  appréciations, les brouillons ni la vue de classe. Oral : « Observations par personne » sous le
  chronomètre, le groupe affiché suit le passage, enregistrement à la sortie du champ, « 2/4
  personnes avec une observation » par groupe.
- **Lot D** (P14, P12 ; migration `20261219000000_appreciation_review.sql` à appliquer avant le push) :
  Classe › Appréciations › une personne, sur un écran : à gauche « Ce que tu sais » déplié (notes et
  paliers, commentaires, observations hors privées, TOUS ses groupes), à droite « Tes souvenirs en
  vrac », le brouillon et Valider / Invalider / Commenter. « Précédente » et « Suivante »
  enregistrent. « Proposer un brouillon » : 2 ou 3 phrases épicènes sans trou à compléter. Contrôles
  non bloquants (accord, phrase transposable, « client »). Modifier un texte validé le garde validé
  (« modifiée après validation, à 9 h 05 »). « Tout copier », le CSV et la publication nomment les
  personnes non validées ; seules les validées sont publiées. Un texte déjà reporté ou publié avant
  ce lot compte comme validé.
- **Lot E** (P8, correction en « questions ouvertes ») :
  - « Proposé » = contour pointillé et mot « proposé » ; « choisi » = plein et « ✓ choisi ». La
    proposition reste affichée après le choix (« proposé : B, d'après … »).
  - Palier proposé seulement d'après une réponse déjà validée et très proche (60 % de mots en
    commun), dans cette évaluation, son rattrapage ou une évaluation dupliquée. « 3 notions de
    l'attendu sur 5 » est un indice, jamais une note. Commentaires déjà écrits pour le même critère
    et le même palier, en un clic.
  - « Comparer » : colonnes A à D, « À comparer » (réponses proches aux paliers différents, ou au
    moins 2 notions de plus et un palier plus bas), « Voir côte à côte ».
  - « Valider les propositions de cette question (n) » : seulement les réponses sans note et les
    propositions non contestées, après confirmation.
  - Réponse à gauche (62 %), paliers, points et commentaire à droite.
  - Correction classique, rendus et oral : aucune réponse écrite à comparer, donc aucune proposition ;
    le palier retenu y porte « ✓ choisi » (cartes de paliers et lettres).

### Direction B « Barre du haut » (même nuit)

Le menu latéral, son bouton et les phases sous le fil d'Ariane disparaissent. Les adresses ne changent pas.

- **B1 · Barre du haut** (tous les parcours, dès 768 px ; le téléphone garde la barre du bas) :
  - rangée 1 : marelle, Aujourd'hui, jetons des modules en cours (4 au plus, puis « + » vers Tous les
    modules), Tous les modules, Étudiant·es, Bibliothèque, Facturation, Rechercher, Réglages (menu
    Réglages / Se déconnecter). Sous 1 280 px utiles, les pages globales passent dans « ⋯ » ;
  - jeton : nom court et compteur (copies à corriger + rattrapages à organiser + séances des
    14 derniers jours à clôturer) ; changer de module garde la section ;
  - rangée 2, dans un module : Cette semaine, Séances, Évaluations (copies à corriger), Classe, Espace
    étudiant·es, Programme, Clôture. Quand la place manque, les trois dernières passent dans « Plus » ;
  - fil d'Ariane seulement sous un objet ou une action, à partir de l'entrée (« Évaluations › Oral de
    fin de projet › Corriger ») ; sous-onglets en petits boutons ;
  - plus de raccourci ni de mention Ctrl K ; le thème se règle dans Réglages › Apparence.
- **B2 · En-tête commun** : un bouton plein, deux secondaires au plus, le reste dans « Plus » ;
  sous-onglets sous le titre.
- **B3 · Aujourd'hui** (P13) : tuile « Prochaine séance » (« demain », « J-3 » ou « aujourd'hui » ;
  Préparer, Commencer le cours ou Clôturer selon le moment, Edusign le jour même), tuile « copies à
  corriger » (ouvre directement la copie à reprendre, durée estimée à 7 min par copie), semaine en
  5 colonnes (évaluations et rattrapages en pointillé), « À faire » (5 lignes ; « Reprendre » y est,
  après les séances à clôturer), modules en cours avec leurs 3 phases, phrase de Margot calculée.
  Retirés de la page : compteurs, « Fait aujourd'hui », imprévus (page Projet fil rouge), groupes et
  trombinoscope (Classe, Faire cours), rappel de la dernière séance (page Faire cours).
- **B3 · Évaluations › Toutes** (P7, P8) : bande de 4 chiffres, projet fil rouge en une ligne,
  tableau (une ligne par évaluation, une action selon l'état : Préparer, Présenter, Corriger ou Faire
  passer l'oral, Envoyer, Voir), frise des séances repliée en bas. « Prêt pour le jour J ? » reste sur
  la page de l'évaluation. Nouvel onglet **Notes** (`/modules/[id]/notes`) : tableau croisé,
  moyennes et CSV du lot B. Couverture des attendus : Programme › Attendus et couverture. « Partir
  d'un projet existant » : Évaluations › Projet fil rouge.
- **B3 · Une évaluation** (P7, P8, P12) : bouton plein selon le moment (Préparer le sujet → Présenter
  le sujet → Corriger (n) ou Faire passer l'oral → Envoyer les résultats → Voir les résultats) ;
  onglets **Copies · Sujet · Grille · Attendus**, une ancienne adresse avec ancre (`#dayj-top`) ouvre
  le bon onglet ; résumé à droite (anneau, moyenne, publication, rattrapages, tableau Hyperplanning
  après publication, jour de fin estimé d'après les jours de correction dès 3 copies notées).
  « Prêt pour le jour J ? » et l'état du sujet : onglet Sujet. Horaires de l'oral, rendus déposés et
  ZIP, rattrapage : onglet Copies. Note bonus : « Modifier ». PDF, e-mail, note de l'école,
  suppression : « Plus ».
- **B3 · Corriger** (P8) : « Précédente » et « Copie suivante » en haut à droite, vues « Par copie »
  et « Par critère », liste des copies à gauche (menu « Copie affichée » sous 1 200 px). Rendus :
  trois zones à hauteur d'écran (copies, document, grille A à D complète, notes privées sous la
  grille). À points : toute la grille d'un coup, avec phrases, attendus, « Déjà noté chez les
  autres » ; « palier moyen » dans « Plus ». Plus de « Critère par critère » ni de « Vue d'ensemble »
  (le fil d'Ariane ramène à l'évaluation).
- **B3 bis · Rendu visuel** : jetons et composants de la maquette (anneaux, barres, sigles, phases,
  bulle et petite Margot au trait, boutons de 36 px, titres). À comparer en prod, en 1366 × 768 et en
  sombre, aux 4 captures `reference-b/` : rien n'a été vu à l'écran.

#### Lots B4 et B5 : les actions rangées page par page

Écrits le 1er décembre, **pas encore vus à l'écran**.

- **Une règle par page** : un bouton plein, deux secondaires au plus, le reste dans « ⋯ Plus ». Les
  « Enregistrer » et « Créer » posés dans une page qui a déjà son bouton plein passent en secondaire.
- **Chemins qui changent** :
  - Réglages en onglets Profil · Écoles · Apparence · Compte ; les anciens liens (« #rules-… »)
    ouvrent le bon onglet. Les phrases d'appréciation sont dans Bibliothèque › Phrases de commentaire.
  - Espace étudiant·es en deux onglets : « Ce qu'ils voient » et « Liens et accès ».
  - Fiche étudiant·e : onglets Notes · Absences · Observations · Rendus ; « Supprimer » est dans Plus.
  - Étudiant·es : onglet Photos. Questions : import et export Moodle dans Plus.
  - QCM : « Publier », « Faire passer en classe » ou « Relire les copies » selon l'état, en haut de
    page ; le QR code se projette depuis « Liens et suivi ».
  - Faire cours : Edusign et le trombinoscope sont à côté du titre. Une ressource : Modifier et
    Présenter en haut, Historique dans Plus.
- **Bande de chiffres** sur Tous les modules, Étudiant·es, Ressources et Questions. Les lignes de ces
  pages restent des listes, pas des tableaux.
- **Absent du code, donc sauté** : « Noter une observation » depuis la fiche d'une personne
  (`sf-obs` : une observation se note pendant une séance).
- **Pas fait** : en Attendus, Progression, Facture et Appréciations, l'en-tête est repris mais les
  actions principales restent dans la page, sans identifiant `data-action` (elles ne seront donc pas
  comptées par le suivi des clics).

#### Lot B6 : suivi des clics

Écrit le 1er décembre, **pas encore essayé**. La migration `20261220000000_ui_event.sql` est à
appliquer avant le déploiement.

- Un seul écouteur, dans l'appli de Marie seulement (ni projection, ni espace étudiant·es). Il note
  l'action (`data-action`), la clé de la page et l'heure. Jamais d'adresse, de nom, de note ni de
  contenu. Envoi toutes les 10 s et quand l'onglet est caché ; un lot perdu n'est pas renvoyé.
- Les lignes de plus de 180 jours sont effacées à chaque envoi. Chaque compte n'écrit et ne lit que
  les siennes. Elles ne sont pas dans l'export.
- Réglages › Compte : l'interrupteur (actif par défaut, réglé **par navigateur**) et « Mes actions les
  plus utilisées » sur 30 jours. Si la table manque, seul ce tableau affiche une erreur.

### Audit du code (nuit du 1er décembre)

- **Lot 0, dépôt d'un rendu** : la date limite était fausse d'une heure pour une heure située juste
  avant ou juste après un changement d'heure (exemple : le 29 mars à 1 h 30). Corrigé.
- **Lot 2, dupliquer un module** : tout est copié, ou rien. À la première erreur (fichier d'évaluation
  compris), la copie commencée est retirée et un message le dit. Si elle n'a pas pu être retirée, le
  message donne son nom. La confirmation et le choix du nom existaient déjà. Pas encore essayé.
- **Lot 2, importer des dates** : si les séances sont créées mais pas les dates du module, un message
  le dit. Les anciennes actions d'archivage, plus appelées nulle part, sont retirées.
- **Lot 3, erreurs visibles** : une écriture qui échoue donne un message, la page d'erreur, ou une
  trace dans les journaux Vercel si l'étape est secondaire. Une liste impossible à lire ouvre la page
  d'erreur au lieu de paraître vide (presque toutes les lectures de `src/lib`, hors pages publiques).
  La page d'erreur ne promet plus que rien n'est perdu. **À revérifier dans l'appli** : ouvrir chaque
  page une fois, car une erreur jusqu'ici cachée s'y verrait maintenant.
- **Lot 3, QCM** : si la réserve de questions ne peut pas être lue, l'appli s'arrête au lieu de
  piocher dans toute la banque.
- **Lot 4, sauvegardes visibles** : si un choix « Pour moi » (caché à la projection) n'est pas
  enregistré, un message le dit et l'écran revient au dernier choix enregistré, s'il y en a un. Au
  démarrage du cours, l'appli prévient sans bloquer : la fenêtre ouverte garde tes choix. Même
  principe pour la taille du texte, la densité, le passage d'un groupe à l'oral et le lien entre une
  question et un critère. Pas encore essayé.
- **Lot 5, dates et e-mails** : les dates affichées sans fuseau passent à l'heure de Paris, et un
  seul calcul de l'heure de Paris sert aux rendus et aux QCM. Tous les e-mails (résultats, liens,
  questionnaire, QCM, facture) passent par la même fonction ; les expéditeurs ne changent pas, et un
  envoi qui plante donne un message au lieu d'une page d'erreur. Aucun e-mail n'a été envoyé pour essayer.
- **Lot 6, envoi de fichiers** : les six écrans qui envoient un fichier depuis le navigateur (documents
  du module, deux écrans de fiche de l'école, ressources, sujets, rendus ajoutés par Marie) partagent la
  même fonction et les mêmes messages. Une fiche en attente n'est retirée qu'une fois la nouvelle envoyée.
- **Lot 8, formulaire de notation** : découpé en fichiers (saisie et enregistrement, critères,
  présences, cartes, état d'enregistrement), sans nouvelle règle. Deux changements visibles prévus :
  « Déjà noté chez les autres » a la même forme dans les deux vues, et le détail du total n'est plus
  dans la page quand il n'y a rien à détailler. **À retester en priorité** (P8) : note de groupe et
  individuelle, vue par critère, absence, deux onglets ouverts, coupure de connexion, note bonus.
- **Lot 9, enregistrer une note** : si le barème bonus, la copie ou les présences ne peuvent pas être
  lus, l'enregistrement s'arrête avec un message. Avant, une note bonus pouvait être vidée et des
  présences posées ailleurs pouvaient être écrasées.
- **Lot 10, tirages de QCM** : un tirage illisible en base affiche une erreur au lieu de donner une
  fausse note. Les autres changements du lot ne touchent que les types.
- **Lot 11, pages à jour** : la plupart des écritures dans un module rafraîchissent maintenant d'un
  coup toutes ses pages, Aujourd'hui, la liste des modules et la facturation (`revalidateModule()`).
  Les images hors projection se chargent quand elles deviennent visibles.
- **Lot 12, documentation** : `docs/architecture.md` réécrit. Dans `AGENTS.md`, seuls les liens vers
  les fichiers déplacés changent : ses règles attendent le vote d'Arnaud. L'ancien suivi des US
  est dans `docs/archive/`, et deux journaux de décisions sont dans `docs/decisions/`. Rien ne
  change dans l'appli.
- **Lot 13, sécurité** : en production, l'appli refuse de s'ouvrir si sa configuration manque. Un
  **nouveau** mot de passe fait au moins 10 caractères (l'actuel reste valable). L'adresse de contact
  des étudiant·es est celle de la personne à qui appartient le lien. **À faire par Arnaud**, dans
  Supabase : fermer les inscriptions et demander 10 caractères au minimum.
- **Lot 14, espace étudiant·es** : les vues sont rangées dans sept fichiers, sans changement prévu à
  l'écran. À ouvrir une fois : accueil, évaluations, cours, documents, projet, notes, et l'aperçu côté
  Marie. L'assistant de groupes et l'écran d'oral n'ont pas été repris.
- **Bandes de chiffres** (1er décembre, après la mise en ligne) : la CI a trouvé un balisage mal lu
  par les lecteurs d'écran. Corrigé ; l'affichage ne doit pas changer.
- **Copies à corriger** (1er décembre, pas encore vu à l'écran) : une copie ne compte dans les
  pastilles, « copies à corriger », Aujourd'hui et Cette semaine que si elle est rendue et pas encore
  corrigée ou commentée. Un fichier ou un lien ajouté par Marie compte comme rendu. QCM et questions
  ouvertes : copie envoyée. Oral, écrit en classe et note de l'école : rien à déposer, rien ne
  change. « Autre » : la règle s'applique dès qu'un premier rendu est déposé.
- **Tests** (écrits, pas lancés ici) : dépôts, fusion de deux saisies, type d'évaluation, point
  d'étape, questions ouvertes, textes d'oral, jour J, brouillon d'appréciation.
- **Tests dans le navigateur** : 8 scénarios gardés (connexion, mot de passe, lien d'évitement, accès
  aux données, QCM et sa sécurité, résultats par lien, accessibilité), 92 anciens retirés (ils restent
  dans l'historique git). Les scénarios gardés n'ont pas été rejoués sur la nouvelle navigation.

## 13 novembre 2026 : nouvelle navigation (lots N1-N4) et « Sujets à voir avec l'école »

Chemins à jour pour la QA (table unique `src/lib/nav/places.ts`) :
- **Menu de gauche** : Aujourd'hui (onglets Aujourd'hui · Agenda des évaluations), « Mes modules en
  cours » (le module ouvert se déplie ; changer de module garde la section), Tous les modules,
  Étudiant·es, Bibliothèque (onglets Ressources · Questions · Grilles · Phrases de commentaire),
  Facturation, Réglages. Plus d'entrée « Évaluations ».
- **Un module** : Cette semaine · Séances (Liste · Planning · Importer des dates) · Évaluations
  (Toutes · Projet fil rouge · Rattrapages) · Classe (Étudiant·es et groupes · Appréciations) ·
  Espace étudiant·es · Programme (Attendus et couverture · Progression) · Clôture (Avis ·
  Documents · Facture · Terminer le module).
- **Fil d'Ariane** jusqu'à l'objet : Modules › module › Évaluations › Étude de cas › Corriger ;
  Modules › module › Séances › Séance 3 · lun. 17 nov. › Clôturer.
- **Phases** « Préparer · Enseigner · Clôturer » sous le fil d'Ariane de chaque page du module ;
  l'accueil du module (« Cette semaine ») montre la liste de la phase choisie. Le contenu de
  « Préparer » est provisoire (étapes actuelles), Arnaud le redéfinit. « Où j'en suis » disparaît.
- **Séances › Liste** : vraie page liste (plus de redirection vers la séance du jour).
- **Sujets à voir avec l'école** : champ libre sur l'accueil du module, repris sur Aujourd'hui tant
  qu'il est rempli (« Tout est vu » le vide). Migration `20261216000000_module_school_topics.sql`.

## Nuit du 12 au 13 novembre 2026 : rebranding Marelle et corrections UX/UI transverses

Changements qui touchent plusieurs parcours (détail et choix : `docs/DECISIONS-NUIT-2026-11-12.md`).
Commits de `34cfb0c` à la fin de la nuit, à retester visuellement en prod à 1366 × 768 et 125 %.

- **Tous** : nouveau nom « Marelle », thème « Studio de nuit · lavande » (sombre par défaut),
  densité compacte par défaut (Réglages > Apparence), Margot la pie, confirmations dans l'appli.
- **P5** : page d'une séance (liste des séances repliée sous 1 400 px utiles, attendus sous la
  séance, « Faire cours » en principal, « Plus »), Modifier la séance (bibliothèque repliée),
  réglage clair / sombre propre à la projection.
- **P7** : page d'une évaluation (sommaire, préparation repliée une fois la date passée, attendus
  évalués repliés et enregistrés à chaque case), « Prêt pour le jour J ? » avec statut.
- **P8** : correction (une seule navigation entre copies, enregistrement automatique seul, Bilan en
  pleine largeur, « Un mot pour » en zone de texte, oral noté en lettres A à D).
- **P3** : étape « attendus » faite sans PDF de fiche ; aperçu de la progression et de la version
  envoyée ; confirmation avant de régénérer une progression envoyée.
- **P9** : confirmation avant de publier le QCM, d'envoyer les liens par e-mail, de créer un
  nouveau lien.
- **P10** : espace étudiant·e au téléphone (en-tête d'une ligne, onglets en bas), aperçu des liens
  avec le nom du module puis « Marelle ».
- **P12** : Dupliquer le module (nom de la copie choisi, confirmation).
- **P13** : « Masquer d'Aujourd'hui » sur un module, filtres sans doublons, liste des modules qui
  montre les modules à préparer.

## Règle de QA : on teste le chemin

Chaque test part d'un point d'entrée réel (connexion, tableau de bord, menu) et formule des
**objectifs de Marie** (« je veux projeter la séance de demain »), pas des adresses d'écran. Ce qu'on
audite : comment on arrive à l'écran, combien de clics, libellés trompeurs, boutons introuvables,
retours qui ne ramènent pas où l'on était. Chaque test est refait sur portable (1366 × 768
d'abord, aussi 1280 × 720 et zoom 125 %) pour voir ce qui est sous le pli. Les seules adresses
directes : les liens reçus par les étudiant·es.

---

## P1 · Se connecter et régler son espace

- **But** : entrer dans l'app, retrouver son mot de passe, régler écoles, règles d'école, export.
- **Écrans** : `/login`, `/login/nouveau`, `/login/oubli`, `/settings`, `/settings/schools/new|[id]/edit`.
- **e2e** : `password-reset`, `settings`, `school-rules`, `export`, `skip-link`, `shell-a11y`, `sidebar-nav`.
- **À regarder en QA** : mot de passe oublié de bout en bout, création d'école, navigation clavier, mobile.
- **Améliorations notées** :
  - 12 nov. (schéma de la base, lots 1 à 7, migrations appliquées en prod) : les règles de notation de Nantes Ynov Campus sont enregistrées en base (×1 / ×3, paliers d'heures, bonus autorisé, note de groupe gardée pour l'excusé·e : valeurs identiques à avant) ; la page Réglages les affiche telles quelles (`e1597af`).
  - 9 nov. (retest « recherche et compte ») : mot de passe actuel demandé pour en changer, menu du compte sur l'adresse en haut de page, e-mail repris sur « Mot de passe oublié », libellés du menu replié (`d6e9c7d`) ; export .zip complet et lisible (`7f1b942`).

## P2 · Alimenter la bibliothèque de ressources

- **But** : créer, classer, retrouver et faire évoluer les fiches de cours.
- **Écrans** : `/resources` (liste, familles, recherche), `/resources/new`, `/resources/[id]`, `/edit`, `/history`.
- **e2e** : `resources`, `resource-autosave`, `resource-files`, `resource-history`, `resource-paste`,
  `resource-picker`, `resource-search`, `library-families`, `global-search`.
- **À regarder en QA** : création par collage, sauvegarde auto, historique et restauration, classement, recherche.
- **Améliorations notées** :
  - Nuit du 9 au 10 nov. : parties d'un cours choisies par séance (`cd2b4be`, migration `20261201000000`) ; « Remettre « À construire » », année dans « Faire plutôt une copie » (`6c1c7f2`).
  - 9 nov. (retest « préparer le contenu de mes cours ») : notes « pour moi seule » (`c055e1c`) ; créer / ouvrir une ressource depuis une séance et y revenir, séance « Prête » avec ressource à construire, « Préparer la séance », Présenter en fenêtre et Aperçu, mini-QCM lié (`7014e56`) ; « Où elle sert », compteurs, avertissement ressource partagée, Dupliquer (`4c08f3f`) ; recherche en direct triée par titre, « Chercher dans la bibliothèque » depuis le déroulé (`45e7519`) ; déroulé lisible à 125 % (`089db8e`).
  - Reste (migration) : parties de cours choisies par séance (point 15), « Copiée de … le … » sur une copie.
  - 9 nov. (suite) : morceaux de cours rangés sous leur cours (`3c97982`), historique détaillé (`9555ffe`), petits défauts du point 14 (`378ac92`), champ « Lien des slides » retiré, liens existants en lecture seule (voir commit suivant).
  - Reste (migration) : statut dans l'historique (« À construire → Prête »), « Remplacer par les parties du cours » (dépend du point 15).

## P3 · Préparer un module et obtenir une progression pédagogique correcte (inclut l'ancien P11)

- **But** : de la fiche module et des attendus jusqu'à la progression envoyée à l'école. **Priorité de
  Marie** : savoir quoi remplir pour que le PDF de progression soit correct et propre. La QA juge donc
  aussi le **document généré** (module complet vs module incomplet : champs vides, texte brut,
  dates, cohérence écran ↔ PDF, mise en page), pas seulement les écrans.
- **Ancien P11 fusionné ici** : génération, téléchargement, dépôt d'un PDF, « Marquer comme envoyée /
  validée », cohabitation avec une progression déposée ; écrans `modules/[id]/outline`, `documents`,
  `planning`, `build` ; e2e `outline`, `outline-deposited`, `documents`.
- **Écrans** : `/modules`, `/modules/new`, `/modules/[id]` (Où j'en suis), `expectations`, `matching`,
  `schedule`, `import-courses`, `courses/new`, `assessments`, `project`, `outline`, `documents`.
- **Doc** : `docs/AUDIT-PARCOURS.md` (déjà audité le 4 oct. 2026), maquettes et spec Notion des 8 écrans.
- **e2e** : `first-module`, `module-create`, `module-agreement`, `hyperplanning`, `expectations`,
  `matching`, `matching-links`, `custom-expectations`, `course-import`, `course-reorder`, `next-step`,
  `journey-links`, `responsive-journey`.
- **À regarder en QA** : import Hyperplanning, rapprochement ressources/attendus, étape courante, reprise après pause.
- **Améliorations notées** :
  - 12 nov. (schéma de la base, lots 1 à 7, migrations appliquées en prod) : « Progression envoyée » a une seule définition partout (progression marquée envoyée, PDF déposé, ou ancienne case) : fiche du module, Où j'en suis, Prochaine étape, facture, tableau de bord (`a8e9f4b`) ; heures CM/TD/TP retirées des formulaires du module (valeurs gardées en base, toujours dans le PDF de progression) (`a8e9f4b`) ; un attendu en double est refusé (« Cet attendu existe déjà. ») et une fiche qui répète un attendu ne le crée qu'une fois ; monter / descendre une séance passe par des rangs provisoires (rang unique par module) ; ajout de séances par planning après le plus grand rang (`f56a327`). À tester : déplacer une séance, ajouter deux fois le même attendu, Où j'en suis d'Agile & Scrum (progression envoyée).
  - 10 nov. : Bibliothèque : onglet « Archivées » (nombre entre parenthèses) qui liste les ressources archivées, dont les 220 morceaux Notion, avec « Désarchiver » sur chaque ligne.
  - 10 nov. : doublons, lot 6 (suite). **D26** : plus d'onglet « QCM » dans la Bibliothèque ; le mini-QCM « QCM — Gestion de projet » reste tel quel dans son déroulé (pas de conversion automatique en questions de la banque) ; « Préparer un QCM » de la banque mène aux évaluations. **D28** : « Ressources retenues » retiré (séance, Séances, « Le module en chiffres ») ; « Ajouter au module… » de la Bibliothèque remplacé par « Ajouter à une séance… » (choix de la séance d'un module en cours) ; dans une séance, « Ajouter une ressource déjà utilisée dans le module » ; `/matching` redirige vers Attendus (Couverture). Aucune donnée supprimée (table `module_resource` gardée). **Morceaux Notion** : migration `20261205000000_archive_morceaux_notion.sql` qui archive (sans supprimer) les morceaux importés de Notion qui ne sont dans aucun déroulé ; désarchivage possible (requête en commentaire). Contrôle : `docs/doublons/lot6-controle.sql` (requêtes 7 à 11).
  - 10 nov. : doublons, lot 6 (partie interface). **D21** : route `/build` gardée en redirection, son code mort supprimé (un seul composant de planning, déjà le cas). **D22** : la vue Planning est gardée ; entrée « Voir le planning » sous l'étape « Construire les séances » d'Où j'en suis (en plus de Séances) ; « ← Retour au module » en double retiré. À retravailler avec Marie pour servir vraiment pendant la préparation (pas de refonte ici). **D23** : en bas d'une séance, « ← Retour au module » et « Séance suivante → » retirés (restent la liste, les flèches du haut, le fil d'Ariane). **D24** : bouton « Carnet » retiré de la séance et « Ouvrir mon carnet » du tableau de bord (le carnet est dans la vue privée de « Faire cours », puis « Modifier la clôture »). **D25** : exports Moodle (cours PDF, évaluations zip, progression PDF) seulement dans Documents, section « Pour Moodle » ; retirés de chaque séance (le bouton de la page Progression reste : il sert à l'envoi à l'école). **D27** : la Couverture est dans la page Attendus (`/couverture` y redirige) ; étape « Rapprocher les ressources » retirée d'Où j'en suis. **En attente des chiffres** (`docs/doublons/lot6-controle.sql`) : D26 (mini-QCM → banque), D28 (« Ressources retenues », 221 morceaux Notion). `quiz/generate` gardé : il tire des questions de la banque dans un QCM existant, ce n'est pas la création d'une évaluation.
  - 9 nov. : 1.3 « Corrigé : … » n'atteint plus le PDF, 1.5 texte propre (puces, markdown, emoji) (`44c0cb4`) ; 1.1 « Avant de générer » = même couverture que la page Couverture et le PDF (`4afe510`).
  - 9 nov. : 1.1, 1.3, 1.5 validés au retest ; titre « ## » plus en puce, espace avant ponctuation après emoji (`e51dd21`).
  - 9 nov. : 1.2 « Attendus traités » cochables sur la séance (`c34d0f0`) et « Traité en séance… » sur la Couverture (`3d10b69`).
  - 9 nov. : 1.4 version envoyée figée et téléchargeable, avertissement avant de régénérer, nom de fichier daté (`ec2f471`).
  - 9 nov. : 1.2 suite : attendus des ressources du déroulé proposés, « Attendus évalués » sur toute évaluation (`9077284`).
  - Reste lot 1 : 1.6 (avec l'aperçu 2.1), 1.7 « Reprise : à relire » (migration) ; puis lots 2 et 3.

## P4 · Accueillir les étudiant·es et former les groupes

- **But** : importer la promo, les photos, créer les groupes, faire connaissance.
- **Écrans** : `/students` (+ import, photos, détail, édition), `modules/[id]/groups` (+ `new`, `wizard`,
  `[groupId]`), `courses/[courseId]/trombinoscope`, `/present/modules/[id]/groups`.
- **e2e** : `students`, `students-views`, `student-photos`, `student-years`, `student-intro`,
  `group-wizard`, `import-groups`.
- **À regarder en QA** : import CSV avec erreurs, doublons, groupes après arrivée tardive, trombinoscope projeté.
- **Améliorations notées** :
  - Nuit du 9 au 10 nov. : inscription au module et « A quitté le module » (`e60ee09`, migration `20261201000100`) ; e-mail différent signalé dans l'aperçu (`f1eecca`).
  - 9 nov. (retest v2) : réimport après changement d'e-mail, fiche reconnue par prénom et nom (voir dernier commit « Import de la liste »).
  - 9 nov. (retest « mise en place de la classe ») : import Hyperplanning tel quel (nom complet coupé, encodage, séparateurs, colonnes modifiables, lignes corrigeables), import depuis le module, arrivant·e créé·e et ajouté·e au groupe, encadré « Ta classe n'est pas encore en place », groupes projetés en fenêtre / Diapositives avec initiales distinctes, nom réel à l'étape 3 de l'assistant, retour sur la fiche créée (`3afdaf1`).
  - Reste (demande une migration) : inscription étudiant·e ↔ module (assistant et liste « Ajouter » limités aux inscrit·es, « Ta classe n'est pas encore là », import sans colonne groupe qui inscrit quand même) et « A quitté le module » (date, annulable, sorti·e des comptes).
  - Reste (touche « Où j'en suis », en cours sur l'autre fil) : étape « Ta classe » avant « Faire cours ».
  - Reste (basse priorité) : trombinoscope, « À qui est cette photo ? » et raison d'une photo écartée.

## P5 · Faire cours (séance)

- **But** : préparer la séance, la projeter, prendre des notes, la clôturer, reprendre à la suivante.
- **Écrans** : `courses/[courseId]` (+ `start`, `edit`, `notebook`, `questions`, `close`, `closed`),
  `/present/modules/[id]/courses/[courseId]` et `/presenter`, mini-QCM de fin de séance.
- **e2e** : `present`, `presenter`, `present-qcm`, `notebook`, `attendance`, `resume`, `surprises`,
  `makeup`.
- **À regarder en QA** : projection sur un écran + vue privée sur le même portable, diapos, présence,
  carnet, clôture « faite / partielle », reprise.
- **Améliorations notées** :
  - …

## P6 · (fusionné dans P7) Piloter le projet fil rouge

- **But** : définir le projet, ses phases et thèmes, suivre les groupes, réutiliser d'un module à l'autre.
- **Écrans** : `modules/[id]/project` (+ `reuse`), `frise`, `/present/modules/[id]/frise`.
- **e2e** : `project`, `project-phases`, `project-themes`, `project-reuse`, `fil-rouge-ecrans`,
  `frise-etudiants`.
- **À regarder en QA** : reprise d'un projet existant, lisibilité de la frise projetée, cohérence phases ↔ évaluations.
- **Améliorations notées** :
  - …

## P7 · Préparer les évaluations (inclut l'ancien P6 « projet fil rouge »)

- **But** : définir le projet fil rouge, les évaluations de groupe et individuelles, leurs sujets et
  grilles, la préparation du QCM de l'évaluation individuelle et de l'oral, et les consignes
  présentées **avant** le jour J. Ancien P6 fusionné ici : `modules/[id]/project` (+ `reuse`), `frise`,
  `/present/modules/[id]/frise` ; e2e `project`, `project-phases`, `project-themes`, `project-reuse`,
  `fil-rouge-ecrans`, `frise-etudiants`, `quiz-generate`, `question-links`, `questions`.
- **Limite** : la passation du QCM côté étudiant·e est dans P10 ; la passation de l'oral dans P8.
- **Écrans** : `/assessments/grids` (+ `new`, `[gridId]/edit`), `/assessments/comments`,
  `modules/[id]/assessments` (+ `new`, `add`, `[assessmentId]/edit`), sujet, grille remise aux étudiant·es,
  suivi des rendus.
- **e2e** : `assessments`, `module-evaluations`, `evaluation-preparation`, `assessment-subject`,
  `grids`, `grid-axes`, `grid-levels`, `grid-handout`, `criterion-expectations`, `submissions`,
  `submission-items`, `individual-prep`.
- **À regarder en QA** : grille → attendus, publication aux étudiant·es, suivi des rendus, évaluation sans groupe.
- **Améliorations notées** :
  - 12 nov. (retest) : en-tête et liste des évaluations au libellé du type unique (l'Étude de cas SCRUM s'affiche « Questions ouvertes tirées au sort ») (`875bc4a`).
  - 12 nov. (après-midi) : le formulaire commence par « Type d'évaluation » (8 types : rendu, oral, point d'étape, QCM en ligne, questions ouvertes, écrit en classe, Note de l'école, autre) qui règle groupe / individuel et n'affiche que les blocs utiles ; la page d'une évaluation masque les blocs hors sujet (Note de l'école : notes et coefficient imposé seulement) ; `assessment.kind` écrit (`78610ad`). À tester : chaque type à la création, une évaluation existante (type pré-coché), une Note de l'école.
  - 12 nov. (schéma de la base, lots 1 à 7, migrations appliquées en prod) : le formulaire d'une évaluation ne demande plus de coefficient (affiche ×1 ou ×3 selon la règle de l'école) ; seule une « Note de l'école » demande un « Coefficient imposé par l'école », qui compte désormais dans la moyenne (`8231775`) ; une évaluation rattachée à une séance datée prend la date de la séance et la suit si la séance change de date (les 6 évaluations existantes non corrigées) ; groupe ↔ individuel bloqué dès qu'une copie existe (« Cette évaluation a déjà des notes ») ; « Comment les rendus arrivent » retiré de « Quelle épreuve ? » (seul « Les étudiant·es rendent » compte) (`a8e9f4b`) ; une note bonus ne peut plus devenir une note de groupe (`2b7483c`) ; type d'évaluation unique `assessment.kind` rempli en base (32 évaluations, « étude de cas » → questions ouvertes), formulaire pas encore branché (`ef6f239`, `8b929b3`). À tester : créer une Note de l'école, modifier une évaluation notée, changer la date d'une séance liée.
  - 10 nov. : lot 4b : un point d'étape rattaché au projet fil rouge s'affiche « Projet fil rouge » (avant : « Hors projet » dès qu'il n'avait pas de rôle jalon/oral/individuelle) et « sans note » au lieu du coefficient quand il n'est pas noté. Migration `20261204000000_points_etape_projet.sql` : les points d'étape non notés sans projet sont rattachés au projet de leur module (lien seulement, ni type ni note). Contrôle : `docs/doublons/lot4b-controle.sql`. Migration `20261204000100_fil_rouge_oral_projet.sql` : l'oral individuel de fin d'année du Fil Rouge FullStack (« phase 1 »), finalité du projet, est rattaché au projet avec le rôle « oral » ; il reste noté (type, notes et coefficient inchangés).
  - 10 nov. : doublons, lot 4 (D15). Une seule notion, « Point d'étape » (case « Noté » décochée par défaut, type gardé). Retirés : la case « Jalon du projet fil rouge » du formulaire d'évaluation (les évaluations déjà rattachées au projet le restent, notes comprises), la ligne « Jalons du projet : N » de la page Évaluations, le code « Noter la phase » (le bouton n'était plus affiché ; le brief n'est pas touché), le mot « Jalon » (une évaluation notée du projet s'appelle « Évaluation du projet »). Les anciennes adresses `/modules/…/jalons…` mènent aux évaluations du module. Pas de migration ; comptage en lecture seule : `docs/doublons/lot4-controle.sql`.
  - 9 nov. : page « QCM en ligne » qui plantait sur tous les QCM (`995d568`).
  - 9 nov. : « Prêt pour le jour J ? » : signaux justes (cadre « Complet », « Où rendre » selon le mode de dépôt, « QCM publié », fichiers facultatifs, « Pas rattachée à une séance », « Publié (à jour) » se décoche) (`1786459`, `55c6ede`) ; replié par défaut (`9302a81`).
  - 9 nov. : squelette du brief aligné sur « Prévues » (`041a0e0`) ; filtre Module avec l'année, « Groupe Groupe », textes (`172c770`) ; « Visible après la mise à jour » (`bd5d486`) ; reprendre un projet sur un module qui en a déjà un, avec confirmation (`22c78f2`).
  - 9 nov. : cadre « Complet » seulement avec date et « Où rendre », coefficient de la carte = règle YNOV (`8b4af49`).
  - 9 nov. : carte « Évaluations à venir » enfin affichée (requête cassée) (`a2b08f6`) ; coefficient de l'en-tête = règle YNOV (`c443013`) ; réglage de durée de l'oral ouvert tant qu'elle manque, aussi dans « Modifier » (`6429645`).
  - 9 nov. : évaluations dans « À venir » de la fiche du module, clic de la carte vers l'évaluation (`cb76443`) ; « Horaires de l'oral » sur la page de l'évaluation, créneaux depuis l'heure de la séance (`6059eb8`).
  - Reste : lenteur à mesurer ; ~~le coefficient saisi n'est jamais utilisé~~ (corrigé, schéma lot 3, 12 nov.) ; essai à blanc : masquer « Vos réponses sont enregistrées ».

## P8 · Corriger et noter

- **But** : saisir les notes, comparer les copies, corriger l'oral, rédiger les retours. Les
  appréciations de fin de module et les observations d'étudiant·es sont dans P14.
- **Écrans** : `assessments/[assessmentId]` (saisie), `/correct` (`?vue=critere` : par critère), `/results`, `/oral`,
  `/phrases`, `/assessments/comments`, `modules/[id]/appreciations(/[studentId])`, `rattrapages`.
- **e2e** : `grading-session`, `grade-compact`, `grade-compare`, `grade-levels`, `grade-similar`,
  `grade-feedback`, `oral`, `phrases`, `appreciations`, `assessment-bonus`, `makeup`.
- **À regarder en QA** : correction sur mobile, oral entre deux groupes, calculs de note, bonus, rattrapage, appréciations.
- **Améliorations notées** :
  - 12 nov. (retest 2) : page Corriger, « Copie x sur y · noté k sur y » au lieu de « Rendu x sur y » quand aucun rendu n'est attendu (`919913e`).
  - 12 nov. (retest) : plus de bande « Rendu », de « Non rendus » ni de « rien reçu » quand aucun rendu n'est attendu (Note de l'école, oral, écrit en classe, QCM) (`875bc4a`).
  - 12 nov. (après-midi) : sans grille, « Total en direct » affiche la note saisie (10/20) au lieu de 0/20, y compris l'aperçu des membres d'une note de groupe (`78610ad`).
  - 12 nov. (schéma de la base, lots 1 à 7, migrations appliquées en prod) : moyennes calculées avec le coefficient appliqué (imposé par l'école, sinon la règle) : aucune moyenne n'a changé (contrôle avant / après identique) ; l'export CSV donne le coefficient appliqué ; base : note ≥ 0, rattrapage et bonus jamais « de groupe » (`2b7483c`, `8231775`). À tester : moyennes et « coef. » affichés dans Notes du module et la fiche étudiant·e.
  - 10 nov. : notes cohérentes partout. « Envoyer les résultats », le CSV Hyperplanning, l'aperçu et les e-mails affichent la note enregistrée sur le barème de l'évaluation (même calcul que les moyennes et la correction) : un QCM à questions ouvertes noté 3/4 donne 15/20 (avant : 9/20, recalcul depuis la grille). Une absence excusée rattrapée affiche la note du rattrapage (« Note du rattrapage » dans Hyperplanning) au lieu de « — · pas de note, rattrapage ». Diagnostic en lecture seule : `docs/doublons/diag-notes-test.sql`.
  - 9 nov. : oral : aucune note privée recopiée par « Proposer » (`d93d214`) ; un seul état « à réécrire » partout (`97770fc`, `7e03333`) ; brouillon visible et conservé après « Modifier » (`fd9fc65`, `7e03333`).
  - 9 nov. : étude de cas : critère sans question = lettre choisie par Marie, plus de « écrite, verrouillée » sur une copie incomplète, réponses à choix affichées, copies non rendues en gris, récapitulatif complet (`f73b106`).
  - 9 nov. : « Faire passer l'oral » affiche la présence enregistrée en correction au lieu de « À poser » (`a5fa02c`). Une observation « [Oral] Absent. » ne pose pas la présence automatiquement (choix à faire par Marie).
  - 9 nov. : « Corriger un rendu » étape 1 : écran deux colonnes (rendu / grille en lettres), même espace que l'oral (`8e0c87e`). Reste : étapes 2 (par critère, écarts) et 3 (dépôt fermé après la note).
  - 9 nov. : questions ouvertes : présence (excusé·e / non prévenu·e) posable sur une copie non rendue depuis la vue d'ensemble (`f398120`).
  - 9 nov. : rendu étape 1, retour du retest : paliers lisibles, date / auteur·e / retard, ajout sans quitter l'écran (`1a7b80d`). SCRUM ouvert en lecture, moyennes identiques (retest).
  - 9 nov. : rendu étape 3 : dépôt fermé une fois la note écrite (`a164dc8`) ; étape 2 : vue « Par critère », adresse par copie et « Ouvrir dans un nouvel onglet » (`b0cda31`). Reste : lettre modifiable depuis « Par critère », « Vérifier mes écarts », bandeau « Nouveau dépôt pendant ta correction ».
  - 9 nov. : rendu à 125 % (critères en sélecteur, présences repliées) et case « Pas reçu (0) » retirée (`c3b5594`) ; dépôt corrigé sans phrase ni champs (`befb186`) ; « Par critère » éditable et « Vérifier mes écarts » (`1c9d4a0`, `b21f7d1`). Bandeau « Nouveau dépôt pendant ta correction » et anciennes versions dans la colonne (`d192b75`). Prompt rendu terminé, à retester.
  - 9 nov. : « Effacer la note » sur une note écrite (oral, rendu) (`a39dc14`).
  - 9 nov. : rattrapages visibles (tableau de bord, « Où j'en suis », fiche du module, page Évaluations, lien depuis la copie excusée, Ctrl K) (`63ed166`, `8787d60`, `bba436f`). Suite : Ctrl K dans son groupe (`a4f9435`), statut « Rattrapé·e · x/y », « rattrapage en attente » à côté des moyennes (`b7cf52e`). Tableau de bord SCRUM à revérifier.
  - 9 nov. : une page restée ouverte n'écrase plus une présence posée ailleurs (groupe `13abd23`, individuelle `51c89a3`) ; Ctrl K rattrapages limité aux modules concernés (`7b2e8a8`).
  - 9 nov. : « Comparer un critère » en lecture pour une note écrite (bloquant) (`2623ab4`). Reste du prompt exigence UX (commentaires multilignes, lettres, aide clavier, accès) → lot UX.
  - 9 nov. : rattrapages 0b (aucune présence posée automatiquement depuis une observation) et 0e (libellés d'absence sur un travail de groupe) (`aa981c3`).
  - 9 nov. : « Voir son rattrapage » (`3d1dfd2`) ; rattrapages lots 2 et 3 : date, groupes des seuls inscrits, retour « Rattrapage créé », « Rattrapages faits », bouton qui passe à la ligne (`44158eb`). Reste : lots 4 (chrono du QCM), 5, 6 (règles par école, migration).
  - 9 nov. : rattrapages v3 : retour à « Présent·e » sans note, rattrapages datés dans « Cette semaine », champ date nommé, « Note remplacée : x/y » (`fb828d1`).
  - 9 nov. : rattrapages : inscription retirée quand on n'est plus excusé·e, retour à présent·e enregistré seul, « ajoutée(s) », rattrapages datés dans « où chacune tombe » (`f94e510`). Reste : lots 4 et 6 (migrations).
  - 9 nov. : rattrapages lot 6, règles de notation par école : coefficients, notes exigées par palier d'heures et bonus de certification réglables dans « Règles par école » (YNOV par défaut, aucune moyenne ne change), « Reprendre les règles de Nantes Ynov Campus », étape « Règles de notation » après « Nouvelle école », coefficient affiché = celui du calcul, « Absence excusée à un travail de groupe », avertissement « École non choisie » sur la fiche du module, rattrapage individuel d'un travail de groupe quand l'école a cette règle (même coefficient que la note de groupe), réglages lisibles à 125 %. Migration `20261126000000_school_grading_rules.sql` (`7317f78`).
  - 10 nov. : doublons, lot 1. **D1** : la présence vit sur la copie seulement ; « Faire passer l'oral » et « Corriger un rendu » la lisent et l'écrivent sur la copie, tout de suite (plus de présence propre à l'espace, plus d'écrasement entre l'oral et la correction de groupe). « À réécrire » ne dépend plus que des lettres. La règle « Tout le groupe reçoit la note, absent·es compris » disparaît : une seule règle, celle de la copie et des résultats (excusé·e garde la note du groupe, non prévenu·e 0). « Effacer la note écrite » garde les absences. **D2** : « Comparer un critère » (`/compare`) retiré, l'adresse mène à la vue par critère de la correction (`/correct?vue=critere`) ; le bouton de la vue d'ensemble devient « Corriger par critère ». **D6** : bloc « Rendus — … » retiré de la page d'une évaluation, seul reste « Rendus déposés ». Migration `20261203000000_doublons_lot1.sql` (copies sans note pour les présences posées avant toute note, anciens rendus avec lien recopiés) et contrôle `docs/doublons/lot1-controle.sql`, à lancer par Arnaud. À retester : oral de groupe (absence posée dans l'oral puis vue en correction, et inversement), rendu, ancien lien `/compare`.
  - 10 nov. : doublons, lot 2. **D3** : sur un oral, un seul bouton principal « Faire passer l'oral », qui sert aussi à corriger après coup ; `/correct` d'un oral y mène dès que chaque groupe a son créneau (sinon « Corriger » reste, en secondaire, pour les groupes sans créneau ; `?vue=critere` reste sur la correction). **D4** : sur un QCM, le bouton principal est « Relire les copies » (suivi du QCM) ; `/correct` d'un QCM reste joignable depuis la vue d'ensemble, car c'est encore là qu'on pose une absence à un QCM (étude de cas : inchangé, relecture par question). **D7** : une seule mise en page pour la page d'une évaluation : « Quelle épreuve ? » (individuelle), une seule « Grille de correction » (avec « Utilisée dans N modules »), un seul « Le cadre pour les étudiant·es » (contenu selon le type), « Ce qu'on évalue » (groupe) ou « Note bonus » (individuelle) ; retirés : « Grille à paliers » en double, encadré « Le jour J » en double, « Pour la correction », « Modifier le cadre » ×2, statut du sujet en double, liens « Phrases » en double (reste celui de la vue d'ensemble). **D5** : « Envoyer les résultats » seulement dans le bandeau du haut, quand tout est corrigé, pour les deux types (avant : rien pour une évaluation individuelle). **D10** : plus de « Moyenne de la classe » dans « Le bilan » ; toutes les moyennes restantes viennent de `moduleStudentAverages` (ramenées sur 20 par `toTwenty`) ; l'autre calcul (`loadModuleMean`) est supprimé. **D11** : retirés la ligne « Évaluations prévues » du « Module en chiffres », le bloc « Évaluations » de la page Étudiant·es et groupes, la liste de gauche d'« Ajouter une évaluation ». Pas de migration. À retester : page d'une évaluation de groupe, individuelle, orale et QCM ; Où j'en suis d'un module terminé.
  - 10 nov. : retouches du retest des lots 1-2 : « Envoyer les résultats » est un bouton de l'en-tête de l'évaluation quand tout est corrigé (plus de bandeau sous le pli) ; une évaluation entièrement corrigée affiche « Relire les copies » au lieu de « Continuer la correction » (étude de cas comprise) ; Hyperplanning : une absence excusée à un travail de groupe s'affiche « Absent·e excusé·e : note du groupe » (aucun rattrapage n'est proposé pour une évaluation de groupe).
  - Note : « Résultats publiés pour une copie incomplète » vient d'un lien de résultats actif (« Publier » ou « Nouveau lien » sur la page Résultats).

## P9 · QCM en ligne : passation et résultats

- **But** : faire passer le QCM (QR de classe, liens personnels), relire les réponses libres, rendre
  les copies. La banque et les tirages sont préparés dans P7 ; ce que voit l'étudiant·e est aussi
  testé dans P10.
- **Écrans** : `/questions` (+ `new`, `import`, `[id]`, `edit`), `assessments/[assessmentId]/quiz`
  (+ `generate`, `links`, `qr`, `results`, `attempts/[attemptId]`), `/present/.../quiz`,
  côté étudiant·e `/q/[token]`, `/q/classe/[token]`.
- **Doc** : `docs/SECURITY-QCM.md`.
- **e2e** : `questions`, `question-links`, `quiz`, `quiz-generate`, `quiz-class-link`, `quiz-security`.
- **À regarder en QA** : import de questions, QR en classe, une copie par étudiant·e, reprise après coupure,
  « À corriger » tant que la relecture n'est pas finie.
- **Améliorations notées** :
  - Nuit du 9 au 10 nov. : projection en nouvel onglet, « Ferme le … », compteur « pas encore » (`fbf5b61`) ; confirmation du nom, suivi en direct, Résultats réorganisés, « À corriger » avec les QCM (`63b27b4`) ; page QCM « Plus… » (`49b1f88`) ; relecture d'une copie (`20d5896`) ; suivi des copies en premier (`093d281`).
  - 10 nov. : QCM chronométré ou non (migration `20261201000300`, voir le commit « QCM chronométré ou non »).
  - Reste : avancement « 7/15 », réponse attendue à côté des réponses libres, « Envoyer par e-mail » désactivé avec sa raison.
  - 9 nov. (« QCM en classe » lot 3) : bandeau rouge « pas encore ouvert » + « Ouvrir maintenant » sur les liens et la projection, « Faire passer en classe (QR) », « Ferme à 18:00 », « Repasser en brouillon » désactivé avec sa raison (`0601d78`).
  - Reste : suivi en direct sur « Donner accès », confirmation du nom, Résultats (Markdown, « Relire les copies »), « À corriger » avec les QCM, mode sans chrono, relecture des copies et mises en page du lot 5.

## P10 · Espace et liens étudiant·es

- **But** : ce que voient les étudiant·es : espace du module, cours, projet, évaluations, résultats, retour sur le module.
- **Écrans** : `/module/[token]` (+ `cours`, `cours/[n]`, `projet`, `evaluation/[n]`), `/espace/[token]/…`,
  `/resultats/[token]`, `modules/[id]/feedback` (côté Marie).
- **e2e** : `result-links`, `quiz-class-link`.
- **À regarder en QA** : liens expirés ou faux, mobile, accessibilité (RGAA), ce qui est visible avant/après évaluation.
- **Améliorations notées** :
  - 26 nov. : un rattrapage reprend les attendus évalués de l'évaluation d'origine (`c0a3842`).
  - 26 nov. : « Terminer le module » : les lignes Hyperplanning et Moodle semblaient sans effet (ancre déjà dans l'adresse) ; elles mènent à l'interrupteur et le surlignent (`44f73f6`).
  - 26 nov. : appréciation du module publiable dans les espaces (photo du texte, retrait possible, aperçu compris ; migration `20261217000000`) (`1796616`).
  - 26 nov. : « Terminer le module » compte les avis reçus même après la fermeture du questionnaire (`f0c3eff`).
  - 25 nov. : bandeau de l'évaluation individuelle affiché seulement à qui doit encore la passer (plus de « Copie rendue le … » ; rattrapage réservé aux inscrit·es ; même règle dans l'aperçu) ; rattrapage publié = une seule ligne dans « Notes et corrigés » (`c3142ee`).
  - 25 nov. : « Voir comme un·e étudiant·e » affiche les résultats publiés de la personne (liste vide codée en dur auparavant) ; bandeau précisé, bouton PDF masqué dans l'aperçu (`734a597`).
  - 10 nov. : doublons, lot 5 (en partie). **D29** : « Publier pour les étudiant·es » publie dans les espaces personnels (« Publier dans les espaces ») sans plus créer ni afficher de lien de la classe ; « Créer un nouveau lien » retiré ; un lien de la classe déjà donné continue de marcher tel quel. **D29/D30** : « Publier les résultats » devient « Publier dans les espaces » : plus d'adresse de résultats à copier ni de « Régénérer » ; « Retirer » enlève la note publiée de l'espace ; les personnes sans espace sont signalées avec un lien vers Espace étudiant·es. Les anciens liens `/resultats/…` et `/q/…` marchent toujours. **Pas fait** : redirection de ces anciens liens vers l'espace (seul le haché du jeton d'espace est gardé : impossible de reconstruire l'adresse) ; retrait des liens de QCM perso (l'espace ne sait pas encore ouvrir le QCM : « Passer le QCM » renvoie au lien du QCM collé par Marie ou au QR) ; retrait de l'aperçu des résultats (« Voir comme un·e étudiant·e » n'affiche pas les notes).
  - 9 nov. : « Copie rendue le … » sur le bandeau QCM (`11baa9b`), heures « 8/11 à 0 h 18 » (`8f74b30`), anciennes versions des dépôts consultables par Marie (`3c7e674`), contact « Une question ? Écris à Marie » d'après l'e-mail de Réglages (`ccdcddb`).
  - 9 nov. : bandeau QCM lu en direct, « Publié le … » rafraîchi après la mise à jour (`74b0c65`).
  - 9 nov. : rattrapage rendu = plus de QCM principal « ouvert » (`37569f7`).
  - 9 nov. : « E-mail de contact pour les étudiant·es » distinct de la facturation, migration `20261124000000_student_contact_email` à appliquer (`adc5fa4`).
  - 9 nov. : rattrapage noté directement = QCM principal masqué (`a8d9fd0`) ; heures du QCM « 11 h 07 » (`fe8a4f2`).
  - 9 nov. : « Rattrapage prévu » pour une personne excusée au QCM principal (`f8a7940`).
  - Reste : « Retirer l'ancienne note ».

## P11 · (fusionné dans P3) Progression pédagogique et envoi à l'école

- **But** : générer la progression, la télécharger, la déposer, confirmer l'envoi, gérer une progression déjà déposée en PDF.
- **Écrans** : `modules/[id]/outline`, `documents`, `planning`, `build`.
- **e2e** : `outline`, `outline-deposited`, `documents`.
- **À regarder en QA** : carte « Avant de générer », échéance dépassée, module déjà réalisé avec PDF déposé.
- **Améliorations notées** :
  - …

## P12 · Clôturer le module, rendre les résultats, facturer

- **But** : finir le module, envoyer résultats (PDF + e-mail), uploader sa facture, suivre envoyée / payée, archiver.
- **Écrans** : `modules/[id]/finish`, résultats PDF + e-mail, `modules/[id]/billing`, `/billing`, archivage / suppression.
- **e2e** : `module-finish`, `billing`, `archive`, `module-delete`, `retained`.
- **À regarder en QA** : cases envoyée / payée, vue globale `/billing`, archivage, suppression (zone sensible).
- **Améliorations notées** :
  - 12 nov. (retest) : décocher « Envoyée » / « Payée » garde la date ; recocher repropose la date connue au lieu de celle du jour (`875bc4a`). Les dates du module TEST restent au 12/11 (non corrigées en base).
  - 12 nov. (après-midi) : « envoyée / payée » lus à une seule source partout (cases de la page Facture), « À faire » du tableau de bord compris (plus de « Facturer » pour un module payé, « Suivre le paiement » quand envoyée) ; une facture numérotée ne peut plus être supprimée (code et base, migration `20261213000000` appliquée) (`5528831`).
  - 10 nov. : doublons, lot 3. **D16** : un seul geste, « Terminer le module » (page Terminer, dernière étape d'Où j'en suis) : il termine ET archive le module. Un seul onglet « Terminés » (modules terminés ou archivés, « Rouvrir » remet en cours) ; l'ancienne adresse `?filter=archived` y mène. Retirés : « Terminer » et « Archiver » de la liste des modules, « Archiver » dans Documents et dans Facture. Un module terminé reste dans Facturation jusqu'à la facture payée. **D17** : « Dupliquer pour l'année » et « Supprimer le module » une seule fois, en bas de « Modifier le module » (avec le retour d'expérience des séances à relire) ; retirés de la Zone sensible d'Où j'en suis, de Documents et de la liste. **D18** : « Ton retour » s'écrit seulement sur la page Terminer (« Enregistrer mon retour » pour un module déjà terminé) ; sur Où j'en suis, il s'affiche en lecture. **D19/D20** : les documents administratifs (Hyperplanning, Moodle…) se cochent dans « Terminer le module » ; retirés de Documents et de Facture ; bloc « Facturation » de Documents retiré. **D12** : le tableau de bord prend, pour chaque module en cours, son étape courante d'Où j'en suis (même calcul que la fiche, la liste et « Prochaine étape »), plus les séances à clôturer ou préparer, les évaluations à compléter et la facture des modules terminés ; plus de calcul propre de la progression, des appréciations, des rattrapages ni de « Terminer ». **D13/D14** : sur Où j'en suis, retirés la grande carte de l'étape, le bouton « Prochaine étape » de l'en-tête (il reste sur les autres pages du module), la carte « Évaluations à venir » (elles sont dans « À venir ») et la carte « Les évaluations ». Pas de migration. À retester : terminer un module, le rouvrir, Facturation d'un module terminé, tableau de bord.
  - Nuit du 9 au 10 nov. : facture simple (PDF manquant, cases immédiates, page Facturation filtrée et repliée, Documents → page Facture, message d'échec d'envoi) (`be04c82`) ; questionnaire d'avis (une réponse par navigateur, tutoiement, QR projeté, lecture résumée) (`06b016d`, migration `20261201000200`).
  - 9 nov. : progression « envoyée » d'après son vrai statut (envoyée / validée / PDF déposé), plus d'après l'iceberg qu'une facture cochée faisait avancer (`0b6c5e6`).
  - 9 nov. : conditions YNOV de la facture alignées sur le vrai statut de la progression (`63f4140`).
  - 9 nov. : vrais états des étapes même pour un module terminé/facturé (`f7bea79`) ; liste « Terminer » avec appréciations, avis, liens, un seul chemin, libellés Terminer/Archiver (`baee74d`). Coefficient du cadre individuel (`3c2461d`).
  - 9 nov. : étape « Terminer le module », vrai décompte d'un module terminé, bilan facture, message 8 s avec Annuler, Facture d'un module rouvert, plus de « ranger » (`02d5afb`).
  - 9 nov. : « Archivé le », étape Facturer d'après le suivi simple, « Rouvrir le module » sur la fiche, ligne Rattrapages dans la liste Terminer (`d5cfc42`).
  - Reste (terminer et facturer) : facture simple d'abord (Factur-X à part), questionnaire (un envoi par navigateur, tutoiement, QR), divers.

## P13 · Piloter au quotidien

- **But** : savoir quoi faire aujourd'hui, retrouver n'importe quoi, voir le calendrier.
- **Écrans** : `/dashboard`, recherche globale, `modules/[id]/planning`, `schedule`, `/modules`.
- **e2e** : `dashboard`, `global-search`, `schedule`, `sidebar-nav`, `route-states`.
- **À regarder en QA** : tableau de bord (à repenser plus tard), prochaine action, états vides, jalons.
- **Améliorations notées** :
  - 12 nov. (retest 2) : « À faire » propose « Facturer » pour un module terminé dont aucune case Envoyée / Payée n'est cochée ; rien pour un module payé (`919913e`).
  - 12 nov. (schéma de la base, lots 1 à 7, migrations appliquées en prod) : l'alerte « progression à envoyer » du tableau de bord suit l'envoi réel (même définition que la fiche du module), et non plus l'état iceberg ; « séance prête » et « sujet à construire » lus par une seule fonction (`a8e9f4b`). À tester : bandeau d'alerte du tableau de bord.
  - 10 nov. : doublons, lot 7. **D8** : une seule page « Phrases » (Bibliothèque), onglets Correction / Appréciation ; les formulations d'appréciation quittent Réglages ; la page « phrases » d'une évaluation redirige ; insertion pendant la correction et dans l'appréciation inchangée. **D9/D35** : plus de boutons Grilles et Phrases ni de filtre « À noter » sur la liste des évaluations. **D32** : « Nouveau groupe » est un bloc de l'assistant de groupes (`/groups/new` y redirige). **D33** : la vue de classe passe dans Appréciations, sous le nom « Observations » (même mot sur la fiche étudiant·e et dans la correction). **D34** : le Carnet ne propose plus « Absent·e ou retard » (les anciennes restent lisibles). **D36** : plus de boutons en bas de la liste des modules (Facturation est dans le menu). **D37** : Appréciations revient vers Étudiant·es et groupes. **D38** : plus de « Tes modules en cours » ni de « À corriger » en double ; « Évaluations à venir » reste. Code mort supprimé. Bilan : `docs/doublons/etat-des-lieux.md`.
  - 10 nov. : tableau de bord : deux modules du même nom (copie d'une année sur l'autre) s'affichent avec l'année scolaire (« Scrum (2025-2026) »), seulement en cas d'homonymie, dans toutes les listes du tableau de bord.
  - Nuit du 9 au 10 nov. : « Pas de séance cette semaine » (`f1eecca`) ; « À faire » avant le prochain cours, « Déroulé vide », message de date d'évaluation (`fbf5b61`) ; tuile du jour avec heure et séance (`49b1f88`).
  - Reste : « Ajouter au déroulé d'aujourd'hui » (le « non traité » est du texte libre : à préciser), jalons dans « Évaluations à venir » (1er fil, point d'étape).
  - 9 nov. (« piloter au quotidien » lot 1 et retest v2) : séances à clôturer, « Clôturer la séance » après l'heure de fin, « Terminer <module> », Edusign et boutons en ligne dans le bandeau (`443c4c5`) ; compteurs sur tous les modules en cours en une ligne, bandeau limité aux modules commencés, « Voir l'autre » (`d96e7e7`) ; export réparé en deux boutons, données puis fichiers construits par le navigateur (`1530a61`).
  - Reste : « Prêt pour aujourd'hui ? » (déroulé vide), « Ajouter au déroulé d'aujourd'hui », tuile du jour, message de date d'évaluation, jalons dans « Évaluations à venir », retrait de « Ctrl K ».
  - 9 nov. (retest « recherche et compte ») : recherche « Aller à », une faute tolérée, contexte des étudiant·es, « Voir les N autres », lenteur (`6b4d8a5`) ; « Facturation » au menu (`d6e9c7d`) ; « À faire » complet, filtres de la liste Étudiant·es, onglet Modules vide sur une année (`caa8b1f`).
  - Reste : compteurs du haut sur tous les modules en cours, bandeau du prochain cours limité aux modules en cours, « Terminer » dans le menu ⋯ de la liste Modules (fichier en cours de modification sur l'autre fil).

## P14 · Suivre les étudiant·es et écrire les appréciations

- **But** : noter des observations en classe (participation, difficulté, absence), les retrouver
  pendant la correction, écrire les appréciations de fin de module (limite d'école, 250 caractères
  par défaut) et les reporter dans Hyperplanning. Observations privées, jamais exportées.
- **Écrans** : carnet de séance `courses/[courseId]/notebook`, `/students/[id]` (journal
  d'observations, absences, notes, rendus), `/students` (liste, tuiles), copie en correction
  (« Observations de cours »), `modules/[id]/appreciations(/[studentId])`, `/settings` (limite par école).
- **e2e** : `notebook`, `appreciations`, `attendance`, `students`, `students-views`.
- **À regarder en QA** : vitesse de saisie en classe dans une fenêtre privée étroite, retrouver les
  observations d'une étudiante, voir la base d'une appréciation à côté du champ, limite de
  caractères, enregistrement automatique, navigation entre étudiant·es, report vers Hyperplanning.
- **Améliorations notées** :
  - 12 nov. (schéma de la base, lots 1 à 7, migrations appliquées en prod) : la recherche globale affiche la promotion de l'année (`student_year`) au lieu de l'ancien champ ; le tableau de bord ne lit plus l'ancienne photo (`a8e9f4b`). À tester : rechercher un·e étudiant·e.
  - 9 nov. (retest « recherche et compte ») : fiche étudiant·e lisible en un écran (résumé, ordre, journal filtrable, tous les modules, photo en un bouton, confirmation de suppression) (`215981b`).
  - 9 nov. : N1 copie de groupe exclue dite dans « Notes du module », N2 commentaires de groupe chez tous les membres (`28fb9ee`) ; N7 tournures (`680b72f`) ; N8 « Tout marquer comme reporté » (`79c7555`) ; N9 retour vers l'appréciation et formulations de l'appli en lecture (`e3b9396`) ; N10 lignes de groupe dans la vue de classe (`85c1aba`).
  - 9 nov. : N5 texte remplacé d'un coup pris en compte et enregistré (`110e72b`).
  - N3 : logique vérifiée (chaque bouton change sa partie) ; le « décalage d'un clic » du retest vient sans doute d'une lecture du champ avant la réponse du serveur : attendre le message « Autre formulation pour … ».
  - 9 nov. : N3 et N5 validés au retest ; N4 boutons « Autre formulation » gardés après rechargement (`4c510f5`) ; N6 observations de groupe dans « Notées pendant cette séance » avec Annuler (`0175d5d`) ; indicateur « Nouvelle formulation… » et vue de classe à 2 décimales (`28d3b30`).
  - Reste : rien du prompt v3 ; à retester N4 et N6.

---

## Méthode QA proposée

1. Un parcours à la fois, dans l'ordre de ta semaine réelle (P3 → P5 → P7/P8 → P14 → P12).
2. Rejouer à la main sur staging avec des données réalistes, sur ton portable et au téléphone si utile.
3. Noter dans « Améliorations notées » : écran, ce qui gêne, ce que tu attendais.
4. On trie ensuite ensemble (bloquant / confort / idée pour plus tard → boîte à idées Notion).
