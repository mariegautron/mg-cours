# Marelle (ex-MG COURS)

Application web de gestion pédagogique et de facturation pour Marie Gautron
(ressources, modules, cours, étudiants, évaluations, trames pédagogiques, factures YNOV).

## Démarrage

```bash
nvm use                       # Node 22 (.nvmrc)
pnpm install
cp .env.example .env.local    # renseigner les clés Supabase / Resend
pnpm dev                      # http://localhost:3000
```

Base de données locale (Docker requis) :

```bash
pnpm db:start
pnpm db:reset                 # migrations + seed
pnpm db:types                 # régénère src/types/database.ts
```

## Scripts

| Commande                                 | Rôle                            |
| ---------------------------------------- | ------------------------------- |
| `pnpm dev` / `pnpm build` / `pnpm start` | dev / build / prod              |
| `pnpm lint` / `pnpm format`              | ESLint / Prettier               |
| `pnpm typecheck`                         | `next typegen` + `tsc --noEmit` |
| `pnpm test` / `pnpm test:e2e`            | Vitest / Playwright + axe       |

## Dépendance à suivre à la main

`xlsx` (0.20.3) vient du site de SheetJS et non de npm : c'est l'installation que recommande son
éditeur, qui ne publie plus ses nouvelles versions sur npm. Les outils de mise à jour ne la
surveillent donc pas. Pour en changer, modifie l'adresse dans `package.json`.

## Documentation

`AGENTS.md` (règles), `docs/PARCOURS.md` (parcours et état), `docs/architecture.md`,
`docs/DATA-MODEL.md`, `docs/YNOV-RULES.md`, `docs/DEPLOY.md`. Anciens documents : `docs/archive/`.
