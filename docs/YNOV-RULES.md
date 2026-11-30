# Règles métier YNOV

Source : Notion « MG COURS - Documentation Projet COMPLETE » (2026-09-01) + procédure
« FACTURATION INTERVENANTS - NYC » + e-mail YNOV du 25/06/2026.

## 1. Système de notation

| Heures du module | Notes totales | Notes de groupe | Notes individuelles |
| ---------------- | ------------- | --------------- | ------------------- |
| 4 à 16 h         | 2             | 1               | 1                   |
| 20 à 48 h        | 3             | 2               | 1                   |
| 52 à 70 h        | 5             | 3               | 2                   |

- Coefficients : **note de groupe ×1**, **note individuelle ×3**.
- Toute note est d'abord **ramenée sur 20** : barème de l'évaluation = `max_score`, sinon
  total des critères de la grille, sinon 20 (ex. 15/30 → 10/20, oral Moodle 18/24 → 15/20).
  Une grille peut être notée sur un autre barème (grille /30 notée /20 : 24/30 → 16/20).
- Total des points = Σ(note sur 20 × coefficient).
- Exemple (module 21 h) : 2 notes de groupe (14, 16) + 1 individuelle (12)
  → points = 14 + 16 + 36 = 66 ; poids = 5 ; moyenne = 13,2.
- Les notes et appréciations doivent aussi être **saisies sur Pronote** (vérifié par YNOV).

Implémentation : `src/lib/ynov/notation.ts` (testé).

## 2. Workflow « iceberg » (5 étapes obligatoires)

1. Préparation du cours (contenu selon syllabus / compétences).
2. Dépôt du plan de cours sur Moodle — **15 jours avant la 1re séance**.
3. Mise à disposition des supports sur Moodle (section organisée).
4. Dépôt sujets + grilles d'évaluation sur Moodle **+ saisie des notes et appréciations sur Pronote**.
5. Animation du module.

Si une seule étape manque → **facture bloquée / rejetée par YNOV**.

### États suivis dans l'app

`fiche_received → module_created → outline_generated → plan_on_moodle →
materials_on_moodle → outline_sent → subjects_on_moodle → grades_in_hp →
grades_in_mg → admin_docs_ok → invoice_ready → invoice_sent → paid`

`invoice_ready` est **bloqué** tant que :

- la progression pédagogique n'est pas envoyée **ET**
- le nombre de notes saisies < minimum requis (§1) **ET**
- les documents administratifs ne sont pas tous cochés
  (fiche de positionnement, supports Moodle, sujets/grilles Moodle, notes et appréciations sur Pronote).
  La progression pédagogique n'est **pas** une case : c'est la condition « envoyée » ci-dessus,
  déduite du dépôt du PDF ou de « Marquer comme envoyée » (US-70).

Implémentation : `src/lib/ynov/iceberg.ts`.

## 3. Progression pédagogique

**Vocabulaire** (US-78) : la **trame** est le modèle fourni par YNOV pour rédiger la
progression ; le document produit et envoyé par la formatrice est la **progression
pédagogique**. L'interface ne parle que de « progression pédagogique ». Le modèle YNOV n'est pas
stocké : ses règles (J-15, contenu par séance, dates de mise à jour) sont codées dans l'app. Les
identifiants de code (`outline`, `trame.ts`) restent inchangés.

- Document obligatoire **avant** le début des cours, envoyé à l'école 15 j avant la 1re séance.
- `trame_due_date = first_session_date − 15 jours`. Alerte dans l'app à J-15 puis J-7.
- Contenu : nom du module + YCODE, niveau, année, formatrice, **date de dernière MAJ**,
  puis une section par cours (titre, objectifs, modalités d'animation, modalités
  d'évaluation, matériel) avec la **date de dernière MAJ de chaque cours**.
- Statut : `à envoyer → envoyée → validée`.

## 4. Facture — mentions obligatoires

**Prestataire (Marie)** : raison sociale / nom-prénom · adresse · SIRET (14 chiffres) ·
n° TVA intracommunautaire (si applicable) · téléphone · e-mail.

**Client YNOV** : YNOV CAMPUS · SIRET `80442673200033` · e-mail
`fournisseurs-nantes@ynov.com` · identifiant PA `804426732_YZ_YNOV_NAN`.

**Corps** : numéro unique séquentiel (`AA-MM-N`, comme Henrri : compteur continu sur l'année, ex. `26-11-13`) · date d'émission · **référence bon de
commande / convention (obligatoire)** · nom de l'intervenante · désignation
`Prestation d'enseignement – Module [nom] (YCODE : [ycode]) – [h] heures` · quantité (heures)
· prix unitaire HT · montant HT · TVA 0 % (« TVA non applicable, art. 293 B du CGI ») · montant TTC = montant HT · **une ligne par
YCODE** · paiement à 30 jours fin de mois · date d'échéance · mode = virement · **RIB**
(obligatoire pour la 1re facture).

Règles : 1 seule facture par mois après exécution des cours ; pas de paiement en août / décembre (**non confirmée par les documents Ynov**).

## 5. Facturation électronique

- **Réception** d'e-factures obligatoire depuis le **01/09/2026** (plateforme agréée de Marie :
  WeProc).
- **Émission** d'e-factures obligatoire pour une micro-entreprise à partir du **01/09/2027**.
  D'ici là, la **facture PDF simple est acceptée** par Ynov.

Canaux :

- **E-mail** (canal utilisé) : `fournisseurs-nantes@ynov.com`, objet
  `FACTURE – [raison sociale] – [N° facture]`, **1 seul fichier PDF**.
- **Plateforme Agréée (PA)** (optionnel) : facture structurée **Factur-X** (PDF/A-3 + XML CII,
  norme française) déposée vers l'identifiant YNOV `804426732_YZ_YNOV_NAN` (SIRET
  `80442673200033`).

L'app génère du **Factur-X** dès le départ (profil BASIC). Implémentation : `src/lib/ynov/invoice.ts`

- lib CII dédiée.

## Note bonus de certification (ex. Opquast)

Une évaluation **individuelle** peut être marquée « note bonus de certification » (page de
l'évaluation → « Note bonus »). Règles, appliquées par `lib/ynov/notation.ts` (`averageWithBonus`) et
`lib/assessments/score-scale.ts` :

- **Saisie** : à la correction, on saisit le **score** (0 à 1000) ; la note sur 20 se calcule par un
  **barème à bandes** entières inclusives (modifiable ; barème Opquast proposé : 0–99 → 2, 100–199 → 4,
  … 939–1000 → 20, bornes à confirmer avec l'école). Score hors de toutes les bandes : erreur claire.
  Score vide : pas de note. Le serveur recalcule toujours la note depuis le score.
- **Notes exigées** : une note bonus **ne compte pas** dans les notes exigées d'après les heures, ni
  dans « Évaluations prévues ».
- **Moyenne (décision provisoire, à valider par Marie)** : le bonus est **jamais pénalisant**.
  Moyenne finale = le plus élevé de (moyenne **sans** le bonus) et (moyenne pondérée **avec** la note
  bonus, individuelle ×3), puis plafond à **20**. Une note bonus basse ou une absence de certification
  ne baisse donc jamais la moyenne.
- **Affichage** : « Bonus certification : +x,x point(s) sur la moyenne » (effet réel) dans la copie, la
  vue d'ensemble des moyennes, les appréciations, le PDF et la page étudiante ; « sans effet » quand le
  bonus ne remonte pas la moyenne. La note bonus n'entre pas dans le bilan de classe d'un module terminé.

## 6. Contrat 2026-2027 et procédure de facturation du 06/11/2026

Source : convention de prestation + grille tarifaire + planning « Services par [intervenant] »
(signés par Docusign le 08/10/2026, planning édité le 07/10/2026), procédure Ynov du 06/11/2026,
mails de la comptabilité. Données personnelles du prestataire : `config/prestataire.local.json`
(non versionné), jamais ici.

> Les §1, §2, §4 et §5 ont été alignés sur cette procédure le 30/11/2026 (numérotation `AA-MM-N`,
> TVA 0 % art. 293 B, PDF simple par e-mail, notes et appréciations sur Pronote).

### Contrat

- 25 interventions, 80 h, 4 310 € (TVA non applicable). Paiement par virement, 30 jours fin de
  mois à réception d'une facture conforme.
- Modules : Agile & Scrum (21 h × 60 €), Fil Rouge FullStack : Cadrage (10 h × 60 €), Yboost B2INF
  (12 h × 50 €), Accessibilité Web & SEO (16 h × 50 €), Gestion projet & pilotage SI (21 h × 50 €).

### Envoi

- Adresse unique : `fournisseurs-nantes@ynov.com`. Une seule pièce jointe PDF par mail. Objet
  « FACTURE – [raison sociale] – [n° facture] ».
- Un seul canal (doublon = rejet). **Jamais** d'envoi à `comptabilite@ynov.com` (statut d'une
  facture déjà envoyée seulement).
- Plateforme agréée d'Ynov (optionnel) : `804426732_YZ_YNOV_NAN`. Outil interne Ynov : Yooz.
- Paiements reçus par « Avis de virement » (`votre-paiement@ynov.com`).

### Calendrier

- Facture émise seulement après la dernière intervention du mois ; **une seule facture par mois**,
  conditionnée à la réalisation effective de la dernière séance.
- Reçue par Ynov au plus tard le **10 du mois suivant** la prestation, sinon reportée à la
  campagne de paiement suivante.
- Échéance : date de facture + 30 jours, puis fin de mois (facture du 30/11/2026 → 31/12/2026).
- RIB en PDF joint à la première facture.

### Bon de commande (depuis le 06/11/2026)

- N° de BDC **obligatoire**, repris à l'identique ; un seul BDC par facture, jamais de
  regroupement. Sans BDC, facture rejetée.
- Un BDC couvre un périmètre, un montant et une période ; un complément exige une nouvelle
  demande d'achat. Transmis par la coordinatrice de la filière.

### Contenu

- Une ligne par matière : nom du cours + YCode, jours d'intervention, nombre d'heures, promo.
- Prix HT et TTC distincts ; taux de TVA ou « TVA non applicable, art. 293 B du CGI ».
- Coordonnées du prestataire, SIRET, n° de TVA s'il existe ; infos du campus facturé (dont SIREN
  du client) ; n° et date de facture ; nom ; conditions de paiement ; échéance ; IBAN ; référent
  chez Ynov ; total général d'heures.
- Mentions B2B : pénalité de retard (3 × taux d'intérêt légal), indemnité forfaitaire de
  recouvrement 40 € (art. L441-10 C. com.), escompte 0 %, « Entrepreneur individuel », catégorie
  d'opération « prestation de services ». **Pas** de clause de réserve de propriété.

### Validation pédagogique avant paiement

Fiche de positionnement complétée ; documents déposés sur l'espace intervenant ; progression
pédagogique complétée ; supports sur Moodle ; notes et appréciations sur Pronote. Progression,
supports et sujets d'évaluation sur Moodle **au plus tard 15 jours avant** le début de
l'intervention. Retard de dépôt : pénalités contractuelles déduites par note de débit.
