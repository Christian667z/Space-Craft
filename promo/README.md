# Space Craft · présentation de la plateforme (HTML animé)

`presentation.html` est un tour complet de **86,5 s en boucle** (16:9), en 14 scènes :

| # | Scène | Statut affiché |
|---|---|---|
| 01 | Intro de marque | Pré-lancement |
| 02 | Parcours utilisateur complet (inscription → publication) | Parcours |
| 03 | Accueil public (hero, templates, marketplace) | MVP |
| 04 | Connexion → tableau de bord (projets, activité, sites) | MVP |
| 05 | Marketplace (filtres, prix, créateurs, commission) | Roadmap |
| 06 | Studio (éditeur réel : sections, SEO, devices, publish) | MVP |
| 07 | La plateforme en bureau / tablette / mobile | MVP |
| 08 | Galerie de sites finis (restaurant, portfolio, église, salon) | Templates · MVP |
| 09 | Publication & hébergement (URL, domaine, HTTPS, versions) | MVP · v2 |
| 10 | Export du code (arborescence, vrai code, ZIP) | MVP |
| 11 | Compte & médiathèque | Compte MVP · Médias Roadmap |
| 12 | Abonnements & facturation (Stripe / MonCash) | Roadmap |
| 13 | Capacités pro (responsive, SEO, animations, etc.) | Étiqueté par carte |
| 14 | Carte finale | Pré-lancement |

Les badges **MVP / v1 / v2 / Roadmap / Plus tard** reprennent le phasage des docs
(`PLAN.md`, `PLATFORM-MODEL.md`, `STUDIO-ARCHITECTURE.md`) : rien n'est présenté
comme disponible s'il ne l'est pas.

## Utilisation

```
start promo/presentation.html
```

Puis enregistre l'écran en plein écran (OBS, `Win+G`, ou capture Windows) pour
obtenir une vidéo `.mp4`.

## Raccourcis

| Touche | Action |
|---|---|
| Espace | pause / reprise |
| R | relancer la boucle |

## Exporter une image fixe

`?t=<secondes>` fige la scène à un instant précis (sans transitions) :

```
?t=2.5    intro
?t=6      parcours utilisateur
?t=12     accueil public
?t=19     inscription
?t=21     tableau de bord
?t=26     marketplace
?t=32.5   studio · sélection
?t=33.5   studio · mobile
?t=36.2   studio · publication
?t=37.5   studio · export HTML
?t=43     vues bureau / tablette / mobile
?t=48     galerie de sites
?t=55.2   publication du site
?t=58     export du code
?t=64     compte & médias
?t=70     abonnements
?t=76     capacités
?t=83     carte finale
```

## Personnalisation

- Palette : variables CSS `--red`, `--lime`, `--paper`, `--ink` en haut du fichier.
- Textes : directement dans le HTML.
- Timeline : tableau `TIMELINE` + `events` dans le `<script>` (millisecondes).
- URLs des maquettes : illustratives (`spacecraft.site`), le domaine n'est pas définitif.
