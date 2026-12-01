# Architecture de Marelle

Mise à jour : 1er décembre 2026. Ce document décrit le code ; il ne fixe pas de règles.

## En bref

Next.js 16 (App Router) sur Vercel, Supabase pour la base, la connexion et les fichiers. Un push sur
`main` met en production. Les pages sont rendues par le serveur et les écritures passent par des
Server Actions : il n'y a pas d'état global côté navigateur.

## Les zones de l'application

| Zone                                                   | Qui                       | Accès                                                  |
| ------------------------------------------------------ | ------------------------- | ------------------------------------------------------ |
| `app/(app)`                                            | Marie                     | Connexion, puis RLS                                    |
| `app/(present)`                                        | Marie, en classe          | Connexion ; une fenêtre projetée et une vue privée     |
| `app/q`, `espace`, `resultats`, `module`, `retour`     | Étudiant·es, sans compte  | Jeton dans l'adresse, seul son haché sert à le vérifier |
| `app/api`                                              | Selon la route            | Vérifié dans chaque route                              |

`proxy.ts` rafraîchit la session et renvoie vers la connexion. Les pages par jeton sont rendues à
chaque visite (`force-dynamic`).

## Les trois couches

1. **Lire** : `lib/**/queries.ts`, ou `page-data.ts` quand une page a besoin de beaucoup de données.
2. **Calculer** : des fonctions pures et testées (`lib/ynov`, `lib/assessments`, `lib/quiz`,
   `lib/deposits`, `lib/dashboard/assemble.ts`…).
3. **Afficher** : des composants qui reçoivent des données prêtes.

La navigation vient d'une seule table, `lib/nav/places.ts` : barre du haut, onglets, fil d'Ariane et
clé de page du suivi des clics.

## Points sensibles

- **Notes** : `grade-actions.ts` fusionne les saisies de deux onglets (`lib/assessments/merge.ts`) et
  n'écrit que les champs changés. Le formulaire s'enregistre seul (`useGradeDraft()`).
- **QCM** : tirage figé par copie et chronomètre sur le serveur. Voir `docs/SECURITY-QCM.md`.
- **Publication** : les étudiant·es voient une copie publiée, pas les données en cours.
- **Fichiers** : stockage privé, rangé par propriétaire.
- **Facture** : Marie dépose la sienne ; la facture électronique reste une option. Voir
  `docs/YNOV-RULES.md`.

## Base de données

Migrations dans `supabase/migrations`, types dans `src/types/database.ts`, modèle dans
`docs/DATA-MODEL.md`. `mg_apply_conventions` ajoute le propriétaire, la RLS et la date de
modification. `ui_event` (suivi des clics) a ses propres règles d'accès.

## Vérifications

La CI lance le lint, le format, le typecheck, les tests et le build, puis quelques parcours dans un
navigateur avec une base locale.
