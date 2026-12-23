# Contribuer à Space Craft

## Avant de commiter

```bash
pnpm test             # tests unitaires (SQLite)
pnpm test:postgres    # la même suite sur PostgreSQL réel (PGlite)
pnpm --filter @spacecraft/web typecheck
pnpm --filter @spacecraft/web lint
pnpm --filter @spacecraft/web build
```

Le CI exécute les mêmes étapes sur chaque push vers `main`.

## Convention de commits

Messages en anglais, [Conventional Commits](https://www.conventionalcommits.org/) :

```
<type>(<scope>): <résumé au présent>

<corps optionnel>

<footer optionnel>
```

Types utilisés : `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `ci`, `perf`.

Exemples :

```
feat(automation): add native send email action
fix(database): block deleting a referenced record
ci: run the PostgreSQL suite on every push
```

## Style de code

- TypeScript strict, 2 espaces, LF, UTF-8 (voir `.editorconfig`).
- Les studios partagent la couche `Db` asynchrone : ne jamais appeler `node:sqlite` ou `pg` directement dans une page ou un composant.
- Toute écriture de studio passe par les repositories de `apps/web/lib` (permissions vérifiées côté serveur).
- Les migrations PostgreSQL sont versionnées dans `db/migrations/postgres` ; ne jamais modifier une migration déjà appliquée.

## Pull requests

- Un sujet par PR, avec le résultat des tests.
- Les changements d'interface joignent une capture quand c'est possible.
