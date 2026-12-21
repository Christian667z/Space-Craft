# Space Craft — Modèle de plateforme

Version 0.1 · Projet Space Craft · Créateur : Space

> Ce document formalise le modèle produit : comptes, plans, marketplace, administration,
> rôles et données. Il complète `PLAN.md` (business) et `STUDIO-ARCHITECTURE.md` (éditeur).

---

## 1. Comptes, rôles et permissions

### Rôles utilisateurs
| Rôle | Description |
|---|---|
| `user` | Crée des sites, achète des templates, s'abonne |
| `creator` | `user` + vend des templates sur le marketplace |
| `agency_member` | Membre d'un espace de travail (organisation) |
| `agency_owner` | Crée et gère l'espace de travail |

### Rôles d'administration (jamais côté client)
| Rôle | Pouvoirs |
|---|---|
| `super_admin` | Contrôle total, gestion des admins, plans, finances |
| `moderator` | Validation des templates, signalements, contenu |
| `support` | Assistance utilisateurs, lecture seule sur le financier |

**Règle absolue** : chaque route API sensible vérifie le rôle côté serveur
(`session.role` lu en base, jamais un booléen envoyé par le client). L'UI ne fait que cacher.

### Authentification
- Existant : Auth.js (magic link email + Google).
- Avec le magic link, l'email est vérifié par nature : pas de flux « mot de passe oublié »
  tant qu'il n'y a pas de mots de passe. À ajouter seulement si on ajoute des credentials.
- À prévoir : gestion des sessions en base (au lieu de JWT pur), révocation,
  protection contre le bruteforce (rate limiting), 2FA pour les admins et creators
  qui reçoivent des payouts.

---

## 2. Plans tarifaires

### Proposition actuelle
| Plan | Prix | Cible |
|---|---|---|
| Free | 0 $ | Découverte |
| Personal | 39 $/mois | Particuliers / petites entreprises |
| Commercial | 99 $/mois | Freelances |
| Agency | 200 $/mois | Agences |

### Recommandations
- **Ne pas ajouter de plan.** Quatre niveaux suffisent ; le prochain problème n'est pas
  le nombre de plans mais la valeur perçue du plan Personal.
- **Baisser Personal à ~19 $/mois** (ou 29 $ avec l'export HTML inclus) : la marche
  Free → 39 $ est trop raide face à Wix/Squarespace (16–30 $).
- **Facturation annuelle** avec ~20 % de réduction.
- **Achat unitaire de templates** possible sans abonnement (le modèle d'origine).
- Plus tard : **prix ajustés à la parité de pouvoir d'achat** (Haïti, Afrique francophone).

### Matrice de limites (à valider)
| Fonction | Free | Personal | Commercial | Agency |
|---|---|---|---|---|
| Projets | 1 | 5 | 20 | Illimité* |
| Templates gratuits | ✓ | ✓ | ✓ | ✓ |
| Templates payants | Achat | Achat | Achat | Achat |
| Export HTML/CSS/JS | ✗ | ✓ | ✓ | ✓ |
| Sous-domaine Space Craft | ✓ (branding) | ✓ | ✓ | ✓ |
| Domaine personnalisé | ✗ | ✓ | ✓ | ✓ |
| Licence commerciale | ✗ | ✗ | ✓ | ✓ |
| Sièges d'équipe | 1 | 1 | 1 | 5+ |
| Support | Standard | Standard | Prioritaire | Dédié |

\* « Illimité sous politique d'usage raisonnable » = prévoir du rate limiting.

---

## 3. Tableau de bord utilisateur

Navigation proposée :
`Dashboard · My Projects · Create Website · Marketplace · My Purchases ·
My Templates · Analytics · Billing & Plan · Settings`

Ajouts recommandés :
- **Hosted Sites / Domains** : gérer les sites publiés et les domaines.
- **Notifications** : ventes, validations, paiements, signalements.
- **Support / Help** : FAQ et contact.

---

## 4. Marketplace

### Côté acheteur
- Galerie filtrable : catégories, plage de prix (prédéfinie + min/max libre), note,
  popularité, fonctionnalités (responsive, animations, e-commerce ready, SEO, multi-pages, dark mode).
- Tri : Featured, Newest, Price ±, Top Rated, Best Selling.
- Page produit : démo live, captures, changelog, licence, bouton Achat/Téléchargement.
- Achat → `purchases` + `transactions`; le template devient disponible dans le studio.

### Côté créateur (Creator Studio)
`Overview · My Products · Add Product · Sales · Earnings · Payouts · Reviews · Creator Profile`

Flux d'ajout d'un template :
1. Upload ZIP (structure validée)
2. Métadonnées (nom, description, images, catégorie, fonctionnalités)
3. Prix (gratuit ou payant)
4. Licence
5. Submit for review
6. Publication après approbation

### Modération des templates
Pipeline : `submitted → automated checks → human review → approved / rejected`
- Checks automatiques : structure du manifest, taille, pas de code exécutable caché,
  scan antivirus, images lourdes, doublons.
- Revue humaine : qualité du design, licence des assets, droits d'auteur.
- Un template refusé peut être corrigé puis resoumis.

### Commission
- Proposition : **80 % créateur / 20 % Space Craft**, calculée **après frais de paiement**.
- Attention à la marge réelle : sur un template à 10 $, Stripe (2,9 % + 0,30 $) prend ~0,59 $.
  Il reste 9,41 $ → 1,88 $ pour Space Craft. Prévoir un **prix minimum (~10–15 $)**.
- Seuil de payout (ex. 50 $), vérification d'identité (KYC) du créateur avant paiement.

---

## 5. Administration

`Overview · Users · Subscriptions & Plans · Marketplace Management ·
Products & Templates · Transactions & Payments · Creator Payouts ·
Reports & Moderation · Coupons & Promotions · Analytics & Revenue · Platform Settings`

Ajouts obligatoires :
- **Journal d'audit** (`admin_audit_logs`) : qui a fait quoi, quand.
- **Permissions vérifiées côté serveur** sur chaque opération.
- **Confirmation en deux étapes** pour les actions financières (payouts, remboursements).
- Pas d'accès des admins aux données personnelles au-delà du nécessaire (principe de minimisation).

---

## 6. Modèle de données (PostgreSQL)

### Comptes & organisations
| Table | Rôle |
|---|---|
| `users` | Comptes (id, email, name, role, status, created_at) |
| `accounts` / `sessions` | Tables Auth.js (OAuth, sessions) |
| `profiles` | Infos publiques (avatar, bio, pays, langue) |
| `organizations` | Espaces de travail agences |
| `organization_members` | Membres + rôle (owner, editor, viewer) |

### Produit & éditeur
| Table | Rôle |
|---|---|
| `projects` | Sites (document JSONB, owner, org_id, name, status) |
| `project_versions` | Snapshots / versions d'un projet |
| `hosted_sites` | Déploiements (slug, domain, published_at) |
| `domains` | Domaines personnalisés et statut DNS |

### Marketplace
| Table | Rôle |
|---|---|
| `templates` | Produits (creator_id, name, category, price, status, rating) |
| `template_versions` | Versions du fichier ZIP + changelog |
| `template_files` | Fichiers stockés (clé objet, taille, hash) |
| `categories` | Catégories du marketplace |
| `purchases` | Achats (user_id, template_id, license, price) |
| `reviews` | Avis et notes par achat vérifié |
| `creator_profiles` | Profil public du vendeur |
| `creator_earnings` | Revenus générés (ledger) |
| `payouts` | Versements aux créateurs (statut, montant, date) |
| `payout_accounts` | Comptes de payout (Stripe Connect ou autre) |

### Abonnements & finance
| Table | Rôle |
|---|---|
| `plans` | Plans tarifaires et limites |
| `subscriptions` | Abonnements (user/org, plan, statut, période) |
| `transactions` | Toutes les transactions financières |
| `coupons` | Codes promo |
| `webhook_events` | Événements Stripe (idempotence) |

### Modération & plateforme
| Table | Rôle |
|---|---|
| `reports` | Signalements de contenu/utilisateurs |
| `admin_audit_logs` | Historique des actions administratives |
| `notifications` | Notifications utilisateurs |
| `platform_settings` | Réglages globaux (commission, limites…) |

---

## 7. Architecture technique

```
Next.js (site, dashboard, studio, admin)
        │
        ├── API routes (auth, rôles, permissions)
        ├── PostgreSQL (Supabase / Neon)      ← documents JSONB, marketplace, billing
        ├── Object storage (R2 / S3)          ← templates ZIP, images, exports
        ├── Auth.js                          ← magic link + Google
        ├── Stripe                           ← abonnements, checkout, Connect (payouts)
        └── Resend                           ← emails transactionnels
```

- L'éditeur reste côté client (packages `studio-core`, `components`, `studio-ui`).
- Les documents de site sont sauvegardés en `jsonb` (déjà prévu par notre modèle JSON).
- Le marketplace stocke les templates comme archives validées dans l'object storage.

### Paiements : point critique
Stripe n'opère pas directement en Haïti. Avant de coder le billing :
1. Vérifier la disponibilité de Stripe / Stripe Connect selon le pays de l'entité et des créateurs.
2. Alternative : agrégateur local (MonCash via KoloPay) pour les abonnements haïtiens,
   Stripe pour l'international.
3. Ne jamais supposer que les payouts marchent dans tous les pays : à valider tôt.

---

## 8. Phasage recommandé

| Phase | Contenu | Dépend de |
|---|---|---|
| P1 | Éditeur core (fait) | — |
| P2 | Comptes + dashboard + projets en Postgres | P1 |
| P3 | Marketplace v1 : soumission, revue, achat de templates | P2 |
| P4 | Abonnements & billing (Stripe) | P2 |
| P5 | Payouts créateurs (Stripe Connect / KYC) | P3+P4 |
| P6 | Espaces agences (organisations, équipe) | P2 |
| P7 | Panneau admin complet (rôles, audit) | P3–P6 |

---

## 9. Risques principaux

| Risque | Parade |
|---|---|
| Périmètre énorme (SaaS + marketplace + fintech) | Phaser : éditeur → comptes → marketplace → billing → payouts |
| Réglementation financière / KYC / taxes | Conseil juridique avant les payouts ; rester simple au début |
| Paiements indisponibles selon les pays | Vérifier Stripe/alternatives tôt ; fallback agrégateur local |
| Templates frauduleux ou volés | Revue humaine + scan + DMCA + licence claire |
| Modération chronophage | Règles automatiques d'abord, file de revue ensuite |
| Commission trop faible sur petits prix | Prix minimum, frais calculés avant commission |
| Confiance des créateurs (payouts) | Historique transparent des revenus dans le Creator Studio |
