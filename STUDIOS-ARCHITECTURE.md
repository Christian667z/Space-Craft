# Space Craft - Architecture des quatre Studios

Version 0.1 · Space Craft

> Objectif : un seul projet Space Craft, quatre environnements de travail
> (Design, Database, Backend, Automation) partageant un identifiant de projet
> unique et une architecture commune.

---

## 1. Audit du dépôt existant

| Zone | Existant | Réutilisé pour les nouveaux studios |
|---|---|---|
| Monorepo | `pnpm` workspaces, `apps/*`, `packages/*` | Oui |
| App web | Next.js 15 (App Router), TypeScript strict | Oui |
| Persistance | SQLite local (`node:sqlite`) via repositories dans `apps/web/lib` | Oui (schéma Postgres prêt dans `db/`) |
| Projets | `projects` (document JSON de design), `preview_html`, `org_id`, permissions | **Oui - même `projectId` partagé** |
| Auth Space Craft | Auth.js v5 (magic link, Google, mot de passe bcrypt), vérification email | Oui |
| Marketplace | templates, achats, favoris, payouts | Oui (templates = documents de design) |
| Design Studio | `packages/studio-core` (document JSON, commandes), `packages/components` (registry, rendu, export) | Oui |
| Tests | Vitest (43 tests), GitHub Actions | Étendus aux nouveaux studios |

Le document JSON de design reste la **source de vérité** du Design Studio.
Les autres studios stockent leurs modules **séparément** (tables dédiées),
reliés par `project_id` - jamais dans un unique méga-document.

---

## 2. Modèle de projet partagé

```
Project (projects.id)
├─ design      → projects.document (JSON, packages/studio-core)
├─ database    → studio_tables / studio_records (par project_id)
├─ backend     → backend_routes / backend_functions (par project_id)
└─ automation  → workflows / workflow_runs (par project_id)
```

Règles :
- Un seul projet par application : `projectId` identique dans les 4 studios.
- Chaque module a son propre stockage et sa propre version.
- Les identifiants de projet ne sont jamais réutilisés entre utilisateurs
  (vérifié côté serveur à chaque opération).
- Aucune donnée d'un projet n'est accessible depuis un autre projet.

### Accès et rôles (déjà en place pour les projets)

| Rôle | Consulter | Éditer | Supprimer |
|---|---|---|---|
| Propriétaire | Oui | Oui | Oui |
| Owner/Admin d'organisation | Oui | Oui | Oui |
| Membre d'organisation | Oui | Non | Non |

Les studios appliquent ces règles côté serveur (`getProject`, `canWriteProject`).

---

## 3. Infrastructure commune (incrémentale)

```
apps/web/lib/
├─ projects.ts          # contexte projet, permissions (existant)
├─ studio-database.ts   # Database Studio (ce passage)
├─ studio-backend.ts    # Backend Studio (phase suivante)
├─ studio-automation.ts # Automation Studio (phase suivante)
├─ jobs.ts              # file de tâches (existant)
└─ db.ts                # accès SQLite / schéma (existant)
```

- **Événements** : les modifications de schéma sont persistées en base ;
  les studios lisent l'état à la source (pas d'événements uniquement en mémoire).
- **Erreurs** : `StudioError` (code + message) → réponses API JSON propres.
- **Validation** : côté serveur, jamais confiance au client.

---

## 4. Database Studio (livré dans ce passage)

- Une base logique par projet (« Main database »).
- Tables logiques avec colonnes typées : `text`, `number`, `boolean`,
  `date`, `json`, `reference` (+ requis, unique, défaut, référence).
- Enregistrements stockés en base avec validation serveur :
  types, champs requis, unicité, clés étrangères, champs inconnus refusés.
- Exploration : recherche, tri, pagination, comptage réel.
- API par projet : `/api/studio/database/[projectId]/tables…`.

Ce qui est encore limité (honnêtement) : l'éditeur SQL exécute uniquement des
SELECT en lecture seule (pas de DDL), et les migrations sont des diffs de schéma
logique prévisualisés puis appliqués - pas encore de génération DDL réversible
vers PostgreSQL.

## 5. Backend Studio (phases suivantes)

- Routes CRUD générées sur les tables du Database Studio.
- Runtime d'exécution réel : `/api/app/[projectId]/[...path]`.
- Fonctions, auth applicative, rôles, middleware, tests d'endpoints.

## 6. Automation Studio (phases suivantes)

- Workflows : déclencheurs persistants (enregistrement créé, manuel,
  planifié), conditions, actions (CRUD base, appel de fonction backend,
  email), moteur d'exécution avec historique et idempotence.

---

## 7. Plan de développement

| Phase | Contenu | État |
|---|---|---|
| 0 | Audit + architecture | Fait (ce document) |
| 1 | Fondations partagées (contexte projet, permissions, persistance) | Fait (étends les libs existantes) |
| 2 | Database Studio | Fait v1 + ERD interactif, édition inline, import avec mapping, aperçu des migrations |
| 3 | Backend Studio | Fait v1 + Function Builder (sandbox réelle), Authentication Builder (identités, sessions, rôles), middleware, docs/OpenAPI, permissions par endpoint |
| 4 | Automation Studio | À venir |
| 5 | Intégration des 4 studios (binding, événements) | Design ↔ Backend fait (bindings API/formulaire, repeater, visibilité conditionnelle, états loading/success/error, contrôle des dépendances) |
| 6 | Runtime et publication dynamique | À venir |

Chaque phase est livrée fonctionnelle et testée avant la suivante.

## 8. État détaillé (dernier passage)

- **Database Studio** : tables typées, enregistrements validés, SQL lecture seule,
  migrations avec historique/rollback et **prévisualisation avant application**,
  ERD interactif (déplacement, zoom, création/modification/suppression de relations),
  édition inline des cellules, import CSV/JSON avec aperçu et mapping, clé primaire
  et index dans les builders.
- **Backend Studio** : routes CRUD, runtime réel avec journal, variables
  d'environnement chiffrées, **fonctions JavaScript en sandbox** (worker + VM,
  timeout, limites mémoire), **authentification applicative** (utilisateurs,
  sessions par jeton, rôles), **middleware** (CORS, en-têtes, rate limit, auth),
  **documentation générée** et export **OpenAPI 3.1**, permissions par endpoint
  (`access` + `requiredRole`).
- **Persistance** : SQLite en développement ; **PostgreSQL en production
  derrière la même interface asynchrone** (`Db`) - pool de connexions,
  transactions, migrations versionnées, sauvegarde / restauration et migration
  des données SQLite → PostgreSQL. Toute la suite de tests est rejouée sur
  PostgreSQL réel (PGlite) - voir `db/MIGRATION.md`.

