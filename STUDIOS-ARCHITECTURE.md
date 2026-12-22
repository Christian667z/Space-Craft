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

Ce qui n'est pas encore là (honnêtement) : éditeur SQL avancé, migrations
automatiques de schéma, ERD drag & drop. Les relations existent au niveau
données (`reference`) et seront visualisées dans une phase suivante.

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
| 2 | Database Studio | Fait (v1 réelle, voir section 4) |
| 3 | Backend Studio | À venir |
| 4 | Automation Studio | À venir |
| 5 | Intégration des 4 studios (binding, événements) | À venir |
| 6 | Runtime et publication dynamique | À venir |

Chaque phase est livrée fonctionnelle et testée avant la suivante.
