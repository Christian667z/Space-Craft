# Space Craft — Plan du projet

> **Mise à jour (déc. 2026)** : la vision s'étend vers un éditeur visuel complet
> (Space Craft Studio). Voir **`STUDIO-ARCHITECTURE.md`** pour le document model JSON,
> les modules et le phasage. Ce plan garde la vue produit/business.

> **Space Craft** : personnalise ton site, récupère ton code.
> Plateforme en ligne où l'utilisateur choisit un template, le personnalise en direct,
> valide sa commande, paie, et reçoit l'intégralité du code statique (HTML/CSS/JS) prêt à héberger.

---

## 1. Vision produit

**Le problème** : les créateurs de sites (Wix, Squarespace…) enferment l'utilisateur dans leur
écosystème et leur facturent un abonnement à vie. Le code ne leur appartient jamais.

**La proposition de Space Craft** :
- Je choisis un template professionnel.
- Je le personnalise en ligne avec un aperçu en temps réel.
- Je paie une fois.
- Je reçois **tout le code** (ZIP propre : HTML, CSS, JS, images optimisées, README).
- Je suis libre : je peux héberger chez qui je veux, modifier le code, le revendre (licence commerciale).

**Positionnement** : « ton site, ton code, ta liberté ».
Sites **100 % statiques** = rapides, sécurisés, hébergement quasi gratuit, faciles à déployer
(Netlify Drop, Cloudflare Pages, GitHub Pages).

**Public cible** (dans l'ordre) :
1. Freelances et agences qui livrent des sites à leurs clients.
2. Petits commerces (restaurants, salons, écoles privées, églises, artisans).
3. Développeurs débutants qui veulent une base propre à modifier.
4. Diaspora qui crée un site pour sa famille ou son entreprise au pays.

**Différenciation** :
- Code livré, pas de lock-in.
- Multilingue : français, créole haïtien, anglais, espagnol.
- Templates légers (adaptés aux connexions faibles et Android bas de gamme).
- Paiement international **et** mobile money (MonCash, NatCash…) là où ça existe.
- Interface simple : pas besoin de savoir coder pour personnaliser.

---
 
## 2. Périmètre

### MVP (v0.1) — 4 à 6 semaines
- [ ] Galerie avec **3 templates** : Restaurant, Portfolio/Freelance, Église/Salon.
- [ ] Éditeur limité : textes, couleurs, images (upload), sections actives/inactives, réordonnancement.
- [ ] Aperçu desktop + mobile en temps réel.
- [ ] Checkout avec Stripe (mode test d'abord).
- [ ] Génération du ZIP et envoi par email automatique après paiement.
- [ ] Page de re-téléchargement (lien sécurisé avec la commande).
- [ ] Admin simple : ajouter un template, voir les commandes.
- [ ] Licences : personnelle vs commerciale.

### v1.0
- [ ] Comptes utilisateurs (magic link).
- [ ] 10 templates, dont 2 en créole et 2 en français.
- [ ] Paiement MonCash / NatCash (via agrégateur de paiement).
- [ ] Espace client : historique des commandes, re-téléchargement.
- [ ] Pages supplémentaires à la carte (mentions légales, blog statique…).
- [ ] Guide d'hébergement intégré (Netlify, Cloudflare Pages, OVH).

### v2.0
- [ ] Option **hébergement managé** (abonnement mensuel, domaine personnalisé).
- [ ] Abonnement « illimité » pour agences.
- [ ] Marketplace : designers vendent leurs templates, Space Craft prend une commission.
- [ ] Assistant IA : génération des textes et de la structure du site à partir de quelques réponses.
- [ ] Thèmes clair/sombre, versions multilingues d'un même site.

### Hors périmètre (au moins au début)
- Site dynamique avec base de données côté client.
- E-commerce intégré au site généré.
- Éditeur de code en ligne complet.

---

## 3. Parcours utilisateur clé

```
Visiteur
  └─> Galerie de templates (filtres : métier, style, langue)
        └─> Aperçu / Démo live
              └─> Éditeur
                    ├─ Formulaires (nom, slogan, textes, couleurs, images)
                    ├─ Sections : activer / désactiver / réordonner
                    ├─ Aperçu iframe (desktop / mobile)
                    └─ Choix de la licence (perso / commerciale)
                          └─> Checkout (Stripe / MonCash)
                                └─> Paiement validé
                                      ├─ Génération du ZIP côté serveur
                                      ├─ Envoi email (lien sécurisé)
                                      └─ Espace commande (re-téléchargement)
```

**Règle d'or** : aucune livraison de code avant paiement confirmé. Un lien de
téléchargement signé, expirable et limité en nombre de téléchargements.

---

## 4. Architecture technique

### Stack proposée
| Couche | Choix | Pourquoi |
|---|---|---|
| Frontend plateforme + éditeur | **Next.js (App Router) + TypeScript** | Un seul framework pour site, éditeur et API, déploiement simple |
| UI | Tailwind CSS + shadcn/ui | Rapide et cohérent |
| État de l'éditeur | Zustand | Simple, prévisible |
| Templates | **Astro** (ou HTML/CSS/JS purs avec placeholders) | Sortie 100 % statique, ultra rapide |
| Moteur de génération | Node.js + Handlebars (ou AST Astro) | Compile template + config → fichiers finaux |
| Base de données | PostgreSQL (Supabase ou Neon) | Commandes, utilisateurs, templates |
| Auth | Magic link (Supabase Auth ou Resend + JWT) | Pas de mots de passe à gérer |
| Paiement | Stripe (+ MonCash via agrégateur ensuite) | Standard international |
| Stockage des ZIP | Cloudflare R2 ou S3 | Fichiers générés, liens signés |
| Emails | Resend | Transactionnels simples |
| Hébergement de la plateforme | Vercel | Déploiement immédiat |

### Structure du repo (monorepo)
```
Asta/
├─ apps/
│  ├─ web/                  # Plateforme Next.js : galerie, éditeur, checkout, admin
│  └─ worker/               # (option) génération de ZIP si asynchrone
├─ packages/
│  ├─ templates/            # Templates Space Craft (un dossier par template)
│  │  └─ restaurant-classic/
│  │     ├─ manifest.json   # variables, options, sections, prix
│  │     ├─ src/           # Astro/HTML + CSS + assets par défaut
│  │     └─ README.md      # instructions d'hébergement générées
│  ├─ generator/            # moteur : template + config → fichiers → ZIP
│  ├─ shared/               # types TypeScript communs, schémas Zod
│  └─ ui/                   # composants partagés
├─ docs/
│  ├─ PLAN.md
│  └─ TEMPLATE-SPEC.md
└─ package.json
```

### Le manifest d'un template (cœur du produit)
```json
{
  "id": "restaurant-classic",
  "name": "Restaurant Classic",
  "category": "restaurant",
  "price": { "personal": 39, "commercial": 99 },
  "languages": ["fr", "ht", "en"],
  "variables": [
    { "key": "siteName", "type": "text", "label": "Nom du restaurant", "max": 40 },
    { "key": "primaryColor", "type": "color", "default": "#e63946" },
    { "key": "heroImage", "type": "image", "ratio": "16:9" },
    { "key": "whatsapp", "type": "phone", "optional": true }
  ],
  "sections": [
    { "id": "hero", "locked": true },
    { "id": "menu", "optional": true },
    { "id": "gallery", "optional": true },
    { "id": "contact", "locked": true }
  ]
}
```

### Flux de génération
1. L'utilisateur soumet sa config (JSON validé par Zod côté serveur).
2. Le serveur vérifie le paiement auprès de Stripe.
3. `generator` : copie le template → injecte les variables → remplace les images →
   minifie CSS/JS → optimise les images (WebP) → écrit le README.
4. Le dossier est zippé et stocké sur R2 avec une clé unique.
5. Un email contient un lien signé (expiration 30 jours, 5 téléchargements max).
6. La commande est enregistrée en base pour le re-téléchargement depuis l'espace client.

### Sécurité & anti-abus
- Validation stricte de toute config entrante (Zod).
- Limite d'upload d'images (taille, type, dimensions).
- Fichier ZIP généré côté serveur, jamais de code arbitraire exécuté (pas d'eval, pas de shell avec entrée utilisateur).
- Lien de téléchargement signé, non devinable.
- Rate limiting sur la génération et le téléchargement.
- Licence affichée dans un fichier LICENSE.txt généré.

---

## 5. Monétisation

| Offre | Prix indicatif | Cible |
|---|---|---|
| Template personnalisé, licence perso | 29–49 $ | Particuliers |
| Licence commerciale (revente au client final) | 79–149 $ | Agences, freelances |
| Abonnement agences (sites illimités) | 39–79 $/mois | Agences |
| Hébergement managé + domaine | 9–19 $/mois | Tous |
| Marketplace de templates | Commission 20–30 % | Designers |

**Leviers de revenu récurrent** : hébergement managé, abonnement agences, marketplace.

**Coûts principaux** : qualité des templates (temps), support client, frais de paiement
(Stripe ≈ 2,9 % + 0,30 $), bande passante/stockage (faibles grâce au statique).

---

## 6. Roadmap

| Phase | Durée | Livrables |
|---|---|---|
| **P0 — Fondations** | Semaine 1 | Monorepo, spec du manifest, 1 template pilote, générateur CLI qui produit un ZIP |
| **P1 — Éditeur** | Semaines 2–3 | Éditeur Next.js avec formule auto-générée depuis le manifest, aperçu iframe |
| **P2 — Commerce** | Semaine 4 | Stripe checkout, commandes en base, génération + email |
| **P3 — Lancement bêta** | Semaines 5–6 | 3 templates, page d'accueil, admin, tests avec 10–20 vrais utilisateurs |
| **P4 — v1.0** | Mois 2–3 | Comptes, 10 templates, MonCash, multilingual, guide d'hébergement |
| **P5 — Croissance** | Mois 4+ | Hébergement managé, abonnements, marketplace, IA d'assistance |

---

## 7. Risques et parades

| Risque | Parade |
|---|---|
| Templates médiocres → aucune vente | La qualité du design est le produit : investir, tester auprès d'utilisateurs |
| Revente du code non autorisée | Licences claires, prix commercial distinct, watermark optionnel |
| Support client lourd (« comment héberger ? ») | Guides pas à pas, vidéo, offre d'hébergement managé |
| Revenus non récurrents | Pousser hébergement + abonnements dès que possible |
| Paiement difficile en Haïti | Stripe d'abord (diaspora/cartes), MonCash ensuite |
| Éditeur trop complexe ou trop limité | Périmètre fermé au départ : textes, couleurs, images, sections |
| Concurrence (Wix, Framers, générateurs IA) | Ne pas rivaliser sur le générique : niche = code livré + marchés francophones/créolophones + mobile money |

---

## 8. KPI à suivre

- Visiteurs → éditeur ouverts → checkouts → ventes (taux de conversion par étape).
- Panier moyen et part des licences commerciales.
- Templates les plus choisis.
- Taux de re-téléchargement et satisfaction (email J+7).
- Revenus récurrents (hébergement, abonnements).

---

## 9. Prochaines étapes immédiates

1. Valider le nom et le domaine (`spacecraft.dev` / `spacecraft.site`).
2. Écrire `docs/TEMPLATE-SPEC.md` (spécification complète du manifest).
3. Construire le template pilote `restaurant-classic`.
4. Coder le générateur CLI : `spacecraft build --template restaurant-classic --config config.json --out ./dist`.
5. Créer l'éditeur avec une première page de preview.
6. Brancher Stripe en mode test.
7. Tests utilisateurs avec 10 personnes, puis itération.

---

## 10. Identité visuelle

### Palette
| Rôle | Couleur | Hex |
|---|---|---|
| Principale (marque, CTA) | Rouge-orange | `#F42902` |
| Hover / pressé | Rouge-orange foncé | `#C91F00` |
| Accent (badges, highlights, hover) | Jaune punk | `#C6FB00` |
| Fond clair | Blanc neige | `#FDFDFF` |
| Encre (texte principal) | Noir doux | `#111114` |
| Texte secondaire | Gris | `#6B6B76` |
| Surface (cartes, sections) | Gris clair | `#F4F4F7` |

### Règles d'usage
- **Rouge-orange** : logo, boutons principaux, liens, éléments de marque. Toujours avec du texte blanc en graisse soutenue (contraste ≈ 4:1 → OK pour gros texte et boutons, pas pour du petit texte).
- **Jaune punk** : uniquement en accent sur fond sombre ou en remplissage (badges « Nouveau », surlignage, état hover, icônes, sections illustrées). Jamais en texte sur blanc (contraste ≈ 1,2:1, illisible).
- **Blanc neige + encre** : le duo de base pour tout le contenu lisible.
- **Mode sombre / hero** : fond encre `#111114` avec rouge et jaune en éclats → l'effet « punk spatial » le plus fort.
- **Erreurs** : la marque étant rouge, ne pas se reposer sur la couleur seule pour les états d'erreur. Toujours icône + message explicite ; réserver éventuellement un rouge plus sombre `#B00020` pour les erreurs de formulaire.

### Typographie
- Titres : **Space Grotesk** (clin d'œil au nom, géométrique et un peu geek).
- Texte : **Inter**.
- Code et extraits : **JetBrains Mono**.

### Tokens CSS de départ
```css
:root {
  --color-primary: #F42902;
  --color-primary-dark: #C91F00;
  --color-accent: #C6FB00;
  --color-bg: #FDFDFF;
  --color-ink: #111114;
  --color-muted: #6B6B76;
  --color-surface: #F4F4F7;
}
```

---

## 11. Spécification des templates

Le format complet du `manifest.json` (types de variables, sections, règles de génération,
structure du ZIP livré) est documenté dans **`TEMPLATE-SPEC.md`**, à la racine du projet.

En résumé :
- Un template = un dossier avec `manifest.json` + `src/` (HTML/CSS/JS/assets par défaut).
- L'éditeur génère ses formulaires automatiquement depuis le manifest.
- Le générateur compile le template + la config validée (Zod) → fichiers finaux → ZIP.

---

## 12. Catalogue initial (10 templates)

| # | ID | Métier | Langues | Vague |
|---|---|---|---|---|
| 1 | `restaurant-classic` | Restaurant | fr, ht, en | MVP |
| 2 | `portfolio-dev` | Portfolio développeur/freelance | fr, en | MVP |
| 3 | `church-light` | Église | fr, ht | MVP |
| 4 | `beauty-salon` | Salon / coiffure | fr, ht, en | v1 |
| 5 | `artisan-shop` | Artisanat / boutique | fr, ht, en | v1 |
| 6 | `private-school` | École privée | fr, ht | v1 |
| 7 | `realestate-agency` | Agence immobilière | fr, en | v1 |
| 8 | `wedding-elegant` | Mariage / événementiel | fr, en | v1 |
| 9 | `clinic-health` | Clinique / santé | fr, ht, en | v1 |
| 10 | `saas-launch` | Landing page SaaS | en, fr | v1 |

**Règle de production** : 1 template excellent par 2–3 semaines, testé sur mobile,
Lighthouse ≥ 95, avant d'en lancer un nouveau.

---

## 13. Juridique & licences

### Types de licence
- **Personnelle** : 1 site, 1 domaine, pour l'acheteur ou une organisation dont il fait partie.
  Interdit de revendre ou redistribuer le code.
- **Commerciale** : l'acheteur peut livrer le site à ses clients (agence/freelance),
  mais ne peut pas revendre le template lui-même comme produit.
- Le code livré appartient à l'acheteur ; le template source reste la propriété de Space Craft.

### Documents à produire
- [ ] `LICENSE.txt` personnalisée, générée dans chaque ZIP.
- [ ] CGV / conditions d'utilisation de la plateforme.
- [ ] Politique de confidentialité (RGPD/CCPA si ventes en Europe/US).
- [ ] Mentions légales (identité de l'éditeur du site).
- [ ] Politique de remboursement : code livré instantanément → pas de remboursement,
  sauf défaut technique majeur constaté. Prévoir une démo publique avant achat.

### Marque
- [ ] Recherche d'antériorité du nom « Space Craft » (USPTO, INPI, registres locaux).
- [ ] Décider du titulaire de la marque (Space en personne ? une société ?) → voir section 20.

---

## 14. Paiements & fiscalité

### Paiements
- **Stripe** en priorité (cartes internationales, Link, Apple/Google Pay) pour la diaspora
  et les clients étrangers. Attention : Stripe n'opère pas directement en Haïti →
  il faudra probablement une entité dans un pays couvert (US, Canada…) ou un agrégateur.
- **MonCash / NatCash** via un agrégateur de paiement (ex. KoloPay), à ajouter en v1.
- Prix affichés en **USD**, éventuellement en gourdes en v1.

### Fiscalité
- Taxes à collecter selon la juridiction de l'entité et du client (Stripe Tax peut automatiser).
- Tenir une comptabilité simple dès la première vente : export des ventes, frais, bénéfice.

### Entité légale (à trancher)
Options typiques : personne physique en Haïti, LLC aux États-Unis (Delaware/Wyoming),
société locale. Chaque option a des conséquences sur Stripe, les taxes et la responsabilité.
→ **À décider avec un avocat/comptable, pas seul.**

---

## 15. Support client

- **Canaux au départ** : email (`support@...`) + WhatsApp du créateur.
- **SLA indicatif** : réponse sous 48 h ouvrées.
- **Ressources** :
  - [ ] FAQ (paiement, licence, hébergement, personnalisation après achat).
  - [ ] Guides pas à pas : Netlify Drop, Cloudflare Pages, GitHub Pages, OVH, cPanel.
  - [ ] Vidéo de 3–5 min « de l'achat à la mise en ligne ».
- **Politique** : pas de personnalisation gratuite après achat ; orienter vers la licence
  commerciale ou l'offre d'hébergement managé.

---

## 16. Go-to-market & lancement

### Les 100 premiers clients
1. **Réseau direct** : 10–20 beta testeurs (amis, développeurs, commerçants) contre feedback.
2. **Communautés** : groupes Facebook de la diaspora haïtienne, r/haiti, r/webdev,
   Discord de développeurs francophones, groupes de freelances.
3. **Contenu organique** : TikTok/Instagram/YouTube courts « je transforme ton template en site en 5 min »,
   avant/après de sites générés.
4. **Partenariats** : agences et freelances qui vendent des sites à des PME → licence commerciale.
5. **SEO** : pages ciblées (« site web restaurant Haïti », « static website template for restaurant »…).
6. **Product Hunt** au lancement de la v1.

### Budget marketing
- Phase 1 : 0 $ (organique uniquement).
- Phase 2 : 200–500 $ de tests publicitaires une fois que la conversion est prouvée.

---

## 17. Budget & coûts

### Coûts mensuels estimés au démarrage
| Poste | Coût |
|---|---|
| Domaine | ~15 $/an |
| Vercel (plateforme) | 0–20 $/mois |
| Supabase (base + auth) | 0–25 $/mois |
| Cloudflare R2 (fichiers ZIP) | ~1–5 $/mois |
| Resend (emails) | 0–20 $/mois |
| Stripe | ~2,9 % + 0,30 $ par vente |
| Total fixe | **≈ 0–50 $/mois** |

### Point mort
À 39 $ par vente : **2 ventes/mois** couvrent les coûts d'infrastructure.
Tout le reste est de la marge (hors support et marketing).

---

## 18. Qualité & tests

- **Tests unitaires** du générateur : snapshot des fichiers produits pour chaque template.
- **Validation** : tout manifest et toute config utilisateur validés par Zod.
- **E2E** (Playwright) : parcours complet éditeur → checkout (Stripe test) → génération → téléchargement.
- **Performance** : Lighthouse ≥ 95 (performance, SEO, accessibilité) sur la plateforme
  et sur chaque site généré ; responsive testé dès 320 px de largeur.
- **CI** : GitHub Actions (lint, types, tests) sur chaque pull request.

---

## 19. Analytics & KPI

- **Outil** : Plausible (léger, respectueux de la vie privée) ou PostHog (funnels détaillés).
- **Événements à tracker** :
  `view_template`, `open_editor`, `edit_variable`, `toggle_device`, `checkout_started`,
  `purchase_completed`, `download_completed`.
- **Objectifs MVP** :
  - Taux éditeur ouvert → achat ≥ 5 %.
  - Email de satisfaction à J+7, objectif ≥ 4/5.
  - 10 ventes le premier mois après lancement.

---

## 20. Décisions ouvertes

| Sujet | Options | À trancher par |
|---|---|---|
| Domaine | `spacecraft.dev`, `spacecraft.site`, autre disponible | Space |
| Orthographe du nom | « Space Craft » vs « SpaceCraft » | Space |
| Entité légale | Personne physique (Haïti), LLC US, société locale | Space + conseil |
| Paiement | Stripe (pays couvert) vs agrégateur MonCash | Space |
| Prix exacts | 29/49/79 $ ? | Space |
| Langues du MVP | fr + en d'abord, ou fr + ht + en | Space |
| Hébergement managé | v1 ou v2 | Space |

---

## 21. Équipe & contact

- **Créateur / fondateur** : Space
- **GitHub** : [Christian667z](https://github.com/Christian667z)
- **Téléphone / WhatsApp** : +509 46 96 6290 *(à ne pas publier sur le site public sans le vouloir : risque de spam)*
- **Rôles initiaux** : développement, design, support, marketing — tout par le créateur au démarrage.
- Les documents du projet sont à la racine du dossier `Asta` : `PLAN.md`, `TEMPLATE-SPEC.md`, `README.md`.

