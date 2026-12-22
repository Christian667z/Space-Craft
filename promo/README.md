# Space Craft · vidéo de présentation (HTML animé)

`presentation.html` est une animation de marque de **16 s en boucle** (16:9) :
intro logo → éditeur de template → export du code → carte finale.

## Utilisation

Ouvre simplement le fichier dans un navigateur :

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
promo/presentation.html?t=5.2    → éditeur de template
promo/presentation.html?t=10.2   → export du code
promo/presentation.html?t=14.2   → carte finale
```

## Personnalisation

- Palette : variables CSS `--red`, `--lime`, `--paper`, `--ink` en haut du fichier.
- Textes / slogan : directement dans le HTML.
- Logo : marque SVG recréée (`.s-black`, `.s-red`, `.s-lime1`) ; le symbole
  `#mark` en fin de document est réutilisé sur la carte finale.
