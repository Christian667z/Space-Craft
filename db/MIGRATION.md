# Migration SQLite → PostgreSQL (production)

> État actuel : l'application tourne sur **SQLite local** (`node:sqlite`, fichier `apps/web/data/spacecraft.db`),
> parfait pour le développement. Pour un déploiement réel (Vercel…), le système de fichiers
> n'est ni persistant ni partagé : il faut PostgreSQL + un stockage objet.

## Ce qui est déjà prêt

- Toute la persistance passe par des **repositories** isolés :
  `lib/db.ts`, `lib/projects.ts`, `lib/profiles.ts`, `lib/marketplace.ts`, `lib/billing.ts`,
  `lib/payouts.ts`, `lib/organizations.ts`, `lib/admin.ts`, `lib/users.ts`, `lib/preview.ts`.
- Aucune requête SQL n'est écrite dans les pages ou composants React.
- Le schéma cible PostgreSQL est décrit dans **`db/schema.postgres.sql`** (miroir du schéma SQLite).

## Étapes de migration

1. **Provisionner la base** : Neon, Supabase ou RDS → récupérer `DATABASE_URL`.
2. **Créer le schéma** : exécuter `db/schema.postgres.sql` sur la base.
3. **Adapter `lib/db.ts`** : remplacer `node:sqlite` par un client `pg` (pool de connexions),
   en gardant une interface minimale (`prepare`/`run`/`get`/`all`) ou en convertissant les
   repositories un par un vers des requêtes paramétrées `$1, $2…`.
4. **Ajustements SQL** : les requêtes utilisent déjà `ON CONFLICT` (compatible),
   il faut remplacer `PRAGMA`, `INSERT OR IGNORE` (`ON CONFLICT DO NOTHING`) et
   `INSERT OR REPLACE` (`ON CONFLICT … DO UPDATE`).
5. **Migrer les données** : script d'export SQLite → import PostgreSQL
   (les colonnes JSON restent du JSON : `document`, `preferences`…).
6. **Stockage des fichiers** : les sites publiés (`data/published/`) et les assets doivent
   aller vers un stockage objet (Vercel Blob, Cloudflare R2 ou S3), lus par
   `/sites/[slug]/[...file]`.
7. **Sauvegardes** : snapshots automatiques du provider + export périodique.

## Tests avant bascule

- Rejouer la suite (`pnpm test`) en pointant sur une base PostgreSQL de test
  (`SPACECRAFT_DATABASE_URL`).
- Vérifier les parcours critiques : inscription, sauvegarde de projet, achat, publication,
  payout.
- Garder SQLite pour les tests unitaires locaux tant que les deux adapters coexistent.
