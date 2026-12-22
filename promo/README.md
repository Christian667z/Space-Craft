# Space Craft · vidéo de présentation (HTML animé)

`presentation.html` est une animation de marque de **19 s en boucle** (16:9) :

1. **Intro** — logo animé + wordmark « Space Craft »
2. **Studio** — reproduction du vrai éditeur Space Craft Studio
   (barre d'outils, panneau Add/Sections, canvas « Chez Marie », réglages
   Page/Site settings, devices Desktop/Tablet/Mobile) avec des interactions :
   sélection d'une section, aperçu mobile, publication, survol de Export HTML
3. **Export** — bouton « Télécharger le code », lignes de code, fichiers générés
4. **Fin** — « Personnalise ton site. Récupère ton code. »

## Utilisation

Ouvre le fichier dans un navigateur :

```
start promo/presentation.html
```

Puis enregistre l'écran en plein écran (OBS, Xbox Game Bar `Win+G`, ou capture
d'écran Windows) pour en faire une vidéo `.mp4`.

## Raccourcis

| Touche  | Action |
|---------|--------|
| Espace  | pause / reprise |
| R       | relancer la boucle |

## Exporter une image fixe

Ajoute `?t=<secondes>` à l'URL pour figer la scène à un instant précis
(sans transitions, idéal pour des stills) :

```
promo/presentation.html?t=2.5    → intro
promo/presentation.html?t=5.4    → section Hero sélectionnée
promo/presentation.html?t=6.6    → aperçu mobile
promo/presentation.html?t=9.2    → publication
promo/presentation.html?t=10.5   → survol Export HTML
promo/presentation.html?t=12.3   → export du code
promo/presentation.html?t=15.2   → carte finale
```

## Personnalisation

- Palette : variables CSS `--red`, `--lime`, `--paper`, `--ink` en haut du fichier.
- Textes / slogan : directement dans le HTML.
- Logo : marque SVG recréée (`.s-black`, `.s-red`, `.s-lime1`) ; le symbole
  `#mark` en fin de document est réutilisé dans l'app et sur la carte finale.
- Timeline : tableau `events` dans le `<script>` (millisecondes, boucle `LOOP`).
