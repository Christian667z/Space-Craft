# Space Craft · présentation de la plateforme (HTML animé)

## Vidéos générées

| Fichier | Contenu |
|---|---|
| `spacecraft-presentation.mp4` | 1600×900, 30 fps, 2 min 02, **muet** |
| `spacecraft-presentation-voix-off.mp4` | même vidéo + **voix off française** (Remy, voix neuronale multilingue) |
| `spacecraft-presentation-voix-off-vivienne.mp4` | variante de la voix off (Vivienne, voix neuronale multilingue) |

La narration est détaillée dans `narration.md`.

`presentation.html` est un tour complet de **122,5 s en boucle** (16:9), en 18 scènes.
Il mélange **captures réelles** de l'app (pages publiques rendues par le serveur) et
**maquettes de démonstration** clairement étiquetées (données fictives).

| # | Scène | Statut affiché |
|---|---|---|
| 01 | Intro de marque | Pré-lancement |
| 02 | Parcours utilisateur complet (6 étapes détaillées) | Parcours |
| 03 | Accueil public — capture réelle | MVP |
| 04 | Connexion (mot de passe, Google, lien magique) → tableau de bord | MVP · démo |
| 05 | Marketplace (noms et prix réels du catalogue) | MVP · payouts Roadmap |
| 06 | Templates en grand — aperçus réels | Templates · MVP |
| 07 | Espace créateur (revenus 80/20, retraits, soumissions) | Creator Studio MVP · Payouts Roadmap |
| 08 | Profil public créateur & centre d'activité | MVP · démo |
| 09 | Studio · éditeur (sections, SEO, devices, publier/exporter) | MVP |
| 10 | Studio · calques & propriétés (style, responsive) | MVP |
| 11 | Avant / après personnalisation | MVP |
| 12 | La plateforme en bureau / tablette / mobile | MVP |
| 13 | Publication & hébergement (tags MVP / selon plan / v2) | MVP · v2 |
| 14 | Export du code (arborescence réelle, code, ZIP) | MVP |
| 15 | Compte & médiathèque (aperçu futur étiqueté) | Compte MVP · Médias Roadmap |
| 16 | Abonnements, licences & facturation | Roadmap · chiffres illustratifs |
| 17 | Capacités pro (responsive, SEO, animations, etc.) | Étiqueté par carte |
| 18 | Carte finale + rappel des données de démonstration | Pré-lancement |

Les badges **MVP / v1 / v2 / Roadmap / Plus tard** reprennent le phasage des docs
(`PLAN.md`, `PLATFORM-MODEL.md`, `STUDIO-ARCHITECTURE.md`).

## Captures réelles

Les images de `img/` sont des captures du site rendu (serveur de production local) :
`home.png`, `marketplace.png`, `pricing.png`, `signin.png`, `studio.png` et les fiches
templates `template-*.png`. Elles sont utilisées telles quelles dans la scène 03 et
dans la galerie de templates.

Les scènes 04, 07, 08, 09, 10, 11, 13, 15 et 16 sont des **maquettes de démonstration** :
l'espace connecté n'est pas accessible sans session, donc les écrans sont reconstruits
avec des données fictives, signalées à l'écran (`DÉMO · DONNÉES FICTIVES`).

## Utilisation

```
start promo/presentation.html
```

Puis enregistre l'écran en plein écran (OBS, `Win+G`, capture Windows) pour une vidéo `.mp4`.

## Raccourcis

| Touche | Action |
|---|---|
| Espace | pause / reprise |
| R | relancer la boucle |

## Exporter une image fixe

`?t=<secondes>` fige la scène à un instant précis (sans transitions) :

```
?t=2.5   intro                       ?t=60    studio · éditeur
?t=6     parcours                    ?t=68    studio · calques
?t=14    accueil réel                ?t=75    avant / après
?t=19    connexion                   ?t=82    responsive plateforme
?t=22    tableau de bord             ?t=88    publication
?t=28    marketplace                 ?t=94    export
?t=35    templates réels             ?t=100   compte & médias
?t=43    créateur                    ?t=107   abonnements
?t=51    profil & activité           ?t=114   capacités
                                     ?t=119   fin
```

## Personnalisation

- Palette : variables CSS `--red`, `--lime`, `--paper`, `--ink` en haut du fichier.
- Timeline : tableau `TIMELINE` (scènes) + `events` (interactions) dans le `<script>`.
- URLs des maquettes : illustratives (`spacecraft.site`), le domaine n'est pas définitif.
