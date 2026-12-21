# Space Craft — Spécification des templates (v1)

Version 1.0 · Projet Space Craft · Créateur : Space

Un **template** Space Craft est un dossier autonome qui décrit :

1. ce que l'utilisateur peut personnaliser (`manifest.json`),
2. le code source du site (`src/`),
3. les règles de génération vers le ZIP final.

```
packages/templates/restaurant-classic/
├─ manifest.json        # métadonnées + variables + sections
├─ thumbnail.webp       # aperçu de la galerie (1200×800)
├─ demo/                # site de démonstration statique (généré)
└─ src/
   ├─ index.html        # template Handlebars
   ├─ assets/
   │  ├─ css/style.css
   │  ├─ js/main.js
   │  └─ images/        # images par défaut
   └─ locales/
      ├─ fr.json        # textes par défaut du site en français
      ├─ ht.json
      └─ en.json
```

---

## 1. `manifest.json`

### Structure complète

```json
{
  "schemaVersion": 1,
  "id": "restaurant-classic",
  "version": "1.0.0",
  "name": "Restaurant Classic",
  "description": "Template complet pour restaurant : menu, galerie, réservation WhatsApp.",
  "category": "restaurant",
  "tags": ["food", "menu", "reservation"],
  "thumbnail": "./thumbnail.webp",
  "demoUrl": "https://restaurant-classic.demo.spacecraft.site",
  "languages": ["fr", "ht", "en"],
  "defaultLanguage": "fr",
  "price": { "personal": 39, "commercial": 99 },
  "pages": ["index"],
  "variables": [
    {
      "key": "siteName",
      "type": "text",
      "label": { "fr": "Nom du restaurant", "en": "Restaurant name" },
      "group": "identity",
      "default": "Chez Marie",
      "required": true,
      "maxLength": 40
    },
    {
      "key": "primaryColor",
      "type": "color",
      "label": { "fr": "Couleur principale", "en": "Primary color" },
      "group": "design",
      "default": "#F42902"
    },
    {
      "key": "heroImage",
      "type": "image",
      "label": { "fr": "Photo principale", "en": "Hero image" },
      "group": "identity",
      "required": true,
      "aspectRatio": "16:9",
      "maxSizeMb": 5
    },
    {
      "key": "whatsapp",
      "type": "phone",
      "label": { "fr": "Numéro WhatsApp", "en": "WhatsApp number" },
      "group": "contact",
      "required": false,
      "default": ""
    },
    {
      "key": "menuItems",
      "type": "list",
      "label": { "fr": "Plats du menu", "en": "Menu items" },
      "group": "content",
      "maxItems": 20,
      "item": {
        "fields": [
          { "key": "name", "type": "text", "label": { "fr": "Nom du plat" }, "maxLength": 60 },
          { "key": "price", "type": "text", "label": { "fr": "Prix" }, "maxLength": 20 },
          { "key": "description", "type": "textarea", "label": { "fr": "Description" }, "maxLength": 160 }
        ]
      }
    }
  ],
  "sections": [
    { "id": "hero", "label": { "fr": "Bannière" }, "locked": true },
    { "id": "menu", "label": { "fr": "Menu" }, "optional": true, "defaultEnabled": true },
    { "id": "gallery", "label": { "fr": "Galerie" }, "optional": true, "defaultEnabled": false },
    { "id": "about", "label": { "fr": "À propos" }, "optional": true, "defaultEnabled": true },
    { "id": "contact", "label": { "fr": "Contact" }, "locked": true }
  ]
}
```

### Champs racine

| Champ | Type | Obligatoire | Rôle |
|---|---|---|---|
| `schemaVersion` | entier | oui | Version du format (1 pour l'instant) |
| `id` | slug | oui | Identifiant unique, `[a-z0-9-]` |
| `version` | semver | oui | Version du template |
| `name` | string | oui | Nom affiché dans la galerie |
| `description` | string | oui | 1–2 phrases, max 160 caractères |
| `category` | enum | oui | `restaurant`, `portfolio`, `church`, `beauty`, `shop`, `school`, `realestate`, `event`, `health`, `saas` |
| `tags` | string[] | non | Filtres de recherche |
| `thumbnail` | chemin | oui | Image d'aperçu |
| `demoUrl` | url | non | Démo live |
| `languages` | string[] | oui | Langues du site généré (`fr`, `ht`, `en`, `es`) |
| `defaultLanguage` | string | oui | Doit être dans `languages` |
| `price` | objet | oui | `{ personal, commercial }` en USD |
| `pages` | string[] | oui | Pages générées (`index`, `mentions`, `404`…) |
| `variables` | Variable[] | oui | Champs personnalisables (≥ 1) |
| `sections` | Section[] | oui | Blocs activables (≥ 1) |

---

## 2. Types de variables

| Type | Rendu dans l'éditeur | Stockage | Contraintes |
|---|---|---|---|
| `text` | Champ texte | string | `maxLength` (défaut 80) |
| `textarea` | Zone de texte | string | `maxLength` (défaut 500) |
| `color` | Color picker | string hex `#RRGGBB` | Validé |
| `image` | Upload + recadrage | URL interne | `maxSizeMb` (≤ 5), `aspectRatio` |
| `url` | Champ URL | string | `http(s)://` |
| `phone` | Champ téléphone | string | Format international |
| `email` | Champ email | string | Validé |
| `boolean` | Interrupteur | boolean | — |
| `select` | Liste déroulante | string | `options: [{ value, label }]` |
| `number` | Champ numérique | number | `min`, `max` |
| `list` | Liste répétable | objet[] | `maxItems`, `item.fields` |

### Propriétés communes

```ts
type VariableBase = {
  key: string;                 // unique, camelCase
  type: VariableType;
  label: Record<Locale, string>;
  help?: Record<Locale, string>;
  group: "identity" | "design" | "content" | "contact" | "advanced";
  required?: boolean;          // défaut false
  default?: unknown;
};
```

- Les `key` doivent être uniques dans un manifest.
- Les groupes définissent l'ordre des étapes de l'éditeur.

---

## 3. Sections

```ts
type Section = {
  id: string;                  // unique
  label: Record<Locale, string>;
  locked?: boolean;            // toujours présente, non désactivable
  optional?: boolean;          // peut être désactivée
  defaultEnabled?: boolean;    // état initial
};
```

L'ordre du tableau = l'ordre par défaut dans la page. L'utilisateur peut réordonner
les sections non `locked`.

---

## 4. Syntaxe de template (Handlebars)

Le dossier `src/` est un site statique classique où des placeholders Handlebars sont injectés.

```html
<h1>{{siteName}}</h1>

{{#if sections.gallery}}
<section id="gallery">
  {{#each galleryImages}}
    <img src="{{this}}" alt="" loading="lazy" />
  {{/each}}
</section>
{{/if}}

{{#each menuItems}}
<article class="dish">
  <h3>{{name}}</h3>
  <span>{{price}}</span>
  <p>{{description}}</p>
</article>
{{/each}}
```

### Règles

- Toute variable du manifest est disponible par sa `key` à la racine du contexte.
- `sections.<id>` vaut `true/false` selon l'activation.
- Les textes libres sont **échappés HTML** (`{{var}}`) ; l'utilisateur ne peut pas injecter de HTML/script (`{{{...}}}` interdit par le compilateur).
- Les boucles `list` exposent les champs définis dans `item.fields`.
- Les fichiers de `locales/<lang>.json` fournissent les textes par défaut du site dans la langue choisie (`{{t.heroTitle}}`).

---

## 5. Génération du ZIP

### Pipeline

```
config utilisateur (JSON)
  → validation Zod contre le manifest
  → vérification du paiement (Stripe)
  → compilation Handlebars (pages + locales)
  → traitement des images (redimensionnement, WebP, slug)
  → minification CSS/JS (optionnelle)
  → génération README.md + LICENSE.txt
  → archivage ZIP
  → stockage R2 + lien signé
```

### Structure du ZIP livré

```
mon-site/
├─ index.html
├─ assets/
│  ├─ css/style.css
│  ├─ js/main.js
│  └─ images/
│     ├─ hero.webp
│     └─ gallery-01.webp
├─ README.md          # hébergement + personnalisation, dans la langue de l'acheteur
└─ LICENSE.txt        # licence personnelle ou commerciale
```

### README généré

Contient : nom du site, liste des fichiers, trois options d'hébergement
(Netlify Drop, Cloudflare Pages, GitHub Pages) avec étapes numérotées,
comment modifier le code, et comment changer le domaine.

### LICENSE générée

Texte fixe selon la licence achetée (personnelle ou commerciale),
avec le nom de l'acheteur, la date et l'ID de commande.

---

## 6. Validation & sécurité

- `manifest.json` validé par un schéma Zod au build et au runtime.
- Config utilisateur : types stricts, longueurs maximales, valeurs inconnues rejetées.
- Images : vérification du type réel (magic bytes), taille max 5 Mo, dimensions max 4000 px.
- Noms de fichiers normalisés (`slugify`) ; aucun chemin fourni par l'utilisateur n'est écrit sur le disque.
- Aucune exécution de code fourni par l'utilisateur ; compilation purement textuelle.
- La génération exige un paiement vérifié côté serveur (jamais côté client).

---

## 7. Versionnage

- `schemaVersion` = version du format ; tout changement incompatible passe à 2.
- `version` du template = semver ; les configs sauvegardées gardent la version utilisée.
- L'éditeur avertit si un template a une nouvelle version (re-preview avant achat).
