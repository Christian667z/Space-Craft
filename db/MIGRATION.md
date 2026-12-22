# Migration SQLite → PostgreSQL (production)

> État : la couche de données est **convertie** en interface asynchrone unique
> (`apps/web/lib/db.ts`) avec deux drivers - SQLite local en développement/tests,
> PostgreSQL en production (`DATABASE_URL`). Toute la suite de tests est rejouée
> sur PostgreSQL réel (PGlite, WASM) : `pnpm test:postgres`.

## Architecture

```
Repositories (lib/*.ts) ──> Db (async) ──┬─ SqliteDb   (node:sqlite, dev/tests)
                                        └─ PostgresDb (pg en prod, PGlite en tests)
```

- `Db` : `all/get/run/exec/transaction` + helpers portables (`jsonExtract`,
  `jsonParam`, `textExpr`).
- Les placeholders SQLite `?` sont traduits en `$1, $2…` pour PostgreSQL
  (chaînes et commentaires SQL respectés).
- Les transactions PostgreSQL réservent une connexion dédiée du pool.
- Même contrat de données sur les deux moteurs : JSON renvoyé en texte,
  `BIGINT` en nombre, timestamps en ISO.

## Ce qui est prêt

- **Migrations versionnées** : `db/migrations/postgres/*.sql` sont la source de vérité.
  `db/schema.postgres.sql` est généré (`db:export-schema`), ne pas l'éditer à la main.
- **Runner** : verrou consultatif, une transaction par migration, empreinte SHA-256
  (une migration appliquée puis modifiée est refusée).
- **Pool de connexions** : `apps/web/lib/postgres.ts` (`DATABASE_URL`, TLS optionnel,
  `withTransaction` avec COMMIT/ROLLBACK réels).
- **Sauvegarde / restauration** : export JSON complet et restauration transactionnelle.
- **Migration des données** : copie SQLite → PostgreSQL dans l'ordre des clés
  étrangères, conversion JSONB/booléens/timestamps, idempotente (`ON CONFLICT`).
- **Tests PostgreSQL** : `pnpm test:postgres` rejoue les 83 tests sur PGlite.

## Commandes

```bash
# 1. Provisionner la base (Neon / Supabase / RDS) et exporter DATABASE_URL
#    (+ DATABASE_SSL=require si nécessaire)

# 2. Créer / mettre à jour le schéma
pnpm --filter @spacecraft/web db:migrate

# 3. Copier les données locales (répétable, --dry-run pour vérifier)
pnpm --filter @spacecraft/web db:import-sqlite -- --dry-run
pnpm --filter @spacecraft/web db:import-sqlite

# 4. Sauvegarde / restauration
pnpm --filter @spacecraft/web db:backup -- --out=backup.json
pnpm --filter @spacecraft/web db:restore -- --in=backup.json --yes

# 5. Régénérer le schéma complet documentaire
pnpm --filter @spacecraft/web db:export-schema

# 6. Toute la suite de tests sur PostgreSQL réel (WASM, sans serveur)
pnpm test:postgres
```

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | Chaîne de connexion PostgreSQL (active le driver prod) |
| `DATABASE_SSL` | `require` pour activer TLS (bases managées) |
| `DATABASE_POOL_MAX` | Taille du pool (défaut 10) |
| `SPACECRAFT_DB_PATH` | Fichier SQLite utilisé en dev/tests |
| `SPACECRAFT_TEST_DRIVER=postgres` | Force PGlite dans les tests |

## Ce qui reste (hors code)

1. **Base distante réelle** : provisionner Neon/Supabase et vérifier la latence
   (les tests utilisent PGlite, un vrai PostgreSQL mais en WASM local).
2. **Stockage des fichiers** : sites publiés (`data/published/`) et assets vers un
   stockage objet (Vercel Blob, Cloudflare R2, S3).
3. **Sauvegardes automatiques** : snapshots du provider + `db:backup` planifié.

## Tests avant bascule

- `pnpm test` (SQLite) et `pnpm test:postgres` (PostgreSQL) : 83 tests chacun.
- `pnpm --filter @spacecraft/web typecheck`, `lint`, `build`.
- Faire un `db:backup` avant toute restauration.
