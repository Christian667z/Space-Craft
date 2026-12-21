# Space Craft Studio — Architecture de l'éditeur visuel

Version 0.1 · Projet Space Craft · Créateur : Space

> Vision : Space Craft doit permettre de créer pratiquement n'importe quel type de site
> (vitrine, boutique, marketing, portfolio, blog, agence, immobilier, restaurant, école,
> événement, communauté…) via un éditeur visuel complet, sans être limité à quelques modèles.

---

## 1. Principe directeur : le document JSON est la source de vérité

Un site Space Craft n'est **jamais** stocké comme du HTML. C'est un **document JSON**
arborescent qui décrit chaque élément, son contenu, ses styles, ses animations et ses
réglages responsive. Le HTML/CSS/JS final est un **rendu** de ce document.

```
Document JSON  ──> Renderer ──> Canvas de l'éditeur (avec surcouche interactive)
       │
       └────────> Renderer ──> Export statique (HTML/CSS/JS) ou publication
```

Avantages :
- On peut rouvrir un projet, re-sélectionner chaque élément et continuer à le modifier.
- Un même document peut être rendu pour l'aperçu, l'export, l'impression, un autre thème…
- Les templates ne sont plus des designs figés mais des documents JSON de départ,
  entièrement modifiables après import.
- Les migrations de format sont possibles (version du document).

---

## 2. Modèle de document

```ts
type Project = {
  version: 1;                    // version du format de document
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  pages: Page[];
  theme: Theme;                  // couleurs, polices, réglages globaux
  assets: Asset[];               // images, vidéos, icônes uploadées
  settings: ProjectSettings;     // SEO global, favicon, langue, domaine
};

type Page = {
  id: string;
  name: string;                  // "Accueil", "À propos"…
  path: string;                  // "/", "/about"
  title: string;
  description: string;
  root: Element;                 // élément racine (type "page")
};

type Theme = {
  colors: Record<string, string>;   // { primary: "#F42902", ... }
  fonts: Record<string, string>;    // { display: "Space Grotesk", body: "Inter" }
  spacing: Record<string, string>;
  radius: Record<string, string>;
};

type Asset = {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  width?: number;
  height?: number;
  size?: number;
};
```

### 2.1 Élément

```ts
type Element = {
  id: string;                    // "el_" + nanoid
  type: ElementType;             // "section" | "heading" | "button" | "image"…
  name?: string;                 // nom affiché dans le panneau des calques
  props: Record<string, unknown>; // contenu et attributs propres au type
  styles: ResponsiveStyles;      // styles par breakpoint
  animations?: Animation[];
  children?: Element[];
  locked?: boolean;              // non sélectionnable/déplaçable
  hidden?: Partial<Record<Breakpoint, boolean>>;
};

type Breakpoint = "desktop" | "tablet" | "mobile";

type ResponsiveStyles = {
  base: StyleProps;              // desktop = base
  tablet?: Partial<StyleProps>;   // hérite de base
  mobile?: Partial<StyleProps>;   // hérite de tablet puis base
};
```

### 2.2 Types d'éléments (registry)

| Catégorie | Types |
|---|---|
| Structure | `page`, `section`, `container`, `columns`, `grid` |
| Navigation | `header`, `nav`, `footer`, `breadcrumb` |
| Texte | `heading`, `text`, `link`, `button`, `blockquote`, `list` |
| Médias | `image`, `video`, `gallery`, `icon`, `svg` |
| Composants | `card`, `form`, `menu`, `accordion`, `tabs`, `testimonial`, `pricing-table` |
| Formes | `divider`, `spacer`, `shape` (cercle, rectangle, blob) |
| Intégration | `html`, `css`, `js` (code personnalisé, sandboxé) |

Chaque type est défini une seule fois dans un **registry** :

```ts
type ComponentDefinition = {
  type: ElementType;
  name: string;
  category: "structure" | "text" | "media" | "component" | "shape" | "embed";
  defaultProps: Record<string, unknown>;
  propsSchema: z.ZodType;        // validation du contenu
  styleSchema: StyleKey[];       // quelles propriétés de style sont exposées
  allowedChildren?: ElementType[] | "any";
  render: (element: Element) => ReactNode;   // rendu canvas
  exportHtml: (element: Element, ctx: ExportContext) => string; // rendu export
};
```

### 2.3 Styles

`StyleProps` est un sous-ensemble typé du CSS (camelCase), groupé par catégorie :

| Catégorie | Propriétés |
|---|---|
| Couleurs | `color`, `backgroundColor`, `borderColor`, `backgroundImage`, `gradient` |
| Typographie | `fontFamily`, `fontSize`, `fontWeight`, `fontStyle`, `lineHeight`, `letterSpacing`, `textAlign`, `textTransform`, `textDecoration` |
| Dimensions | `width`, `height`, `minWidth`, `maxWidth`, `minHeight`, `maxHeight` |
| Espacement | `padding`, `paddingTop/Right/Bottom/Left`, `margin*`, `gap` |
| Apparence | `borderWidth`, `borderStyle`, `borderRadius`, `boxShadow`, `opacity`, `overflow` |
| Mise en page | `display`, `flexDirection`, `alignItems`, `justifyContent`, `flexWrap`, `gridTemplateColumns` |
| Position | `position`, `top`, `right`, `bottom`, `left`, `zIndex` |
| Arrière-plan | `backgroundImage`, `backgroundSize`, `backgroundPosition`, `backgroundRepeat` |

Les unités acceptées : `px`, `rem`, `%`, `vw`, `vh`, `auto`, `clamp()` (validées par un parseur).

### 2.4 Animations

```ts
type Animation = {
  trigger: "load" | "scroll" | "hover" | "click";
  preset: "fade" | "slide-up" | "slide-left" | "zoom" | "rotate" | "float" | "custom";
  duration: number;    // ms
  delay: number;       // ms
  easing: string;      // "ease", "cubic-bezier(...)"
  once?: boolean;      // pour scroll
  customCss?: string;  // keyframes personnalisées
};
```

À l'export : classes CSS + petit runtime JS (IntersectionObserver) pour les triggers
`scroll` / `click`.

---

## 3. Architecture en modules

| Module | Package | Responsabilité |
|---|---|---|
| Document Model | `packages/studio-core` | Types, schémas Zod, helpers de l'arbre, migrations |
| Editor Engine | `packages/studio-core` | État de l'éditeur, sélection, commandes, historique undo/redo |
| Style Engine | `packages/studio-core` | Résolution des styles responsive en CSS final |
| Template Engine | `packages/templates` | Templates = documents JSON de départ + métadonnées |
| Component Library | `packages/components` | Registry des composants (définition, rendu, export) |
| Renderer | `packages/renderer` | JSON → React (canvas) et JSON → HTML/CSS/JS (export) |
| Animation Engine | `packages/renderer` | Génération des keyframes et du runtime d'animation |
| Responsive Engine | `packages/renderer` | Génération des media queries |
| Page Manager | `packages/studio-core` | CRUD des pages, navigation |
| Media Manager | `packages/studio-core` + stockage | Upload et références des assets |
| Project Manager | `packages/studio-core` + API | Sauvegarde/chargement (localStorage puis Postgres) |
| Export Engine | `packages/export` | Génération du ZIP final |
| Publishing Engine | `packages/publishing` (plus tard) | Hébergement, domaine, publication |
| Editor UI | `packages/studio-ui` | Panneaux, canvas, outils de l'interface |

### Structure du monorepo mise à jour

```
Asta/
├─ apps/
│  ├─ web/                  # Site marketing + auth + dashboard
│  └─ studio/               # L'éditeur (route /studio de web au début)
├─ packages/
│  ├─ shared/              # Types partagés, schémas communs
│  ├─ studio-core/         # Document model, commandes, historique, style engine
│  ├─ components/          # Registry des composants
│  ├─ renderer/            # Rendu React + export HTML/CSS/JS
│  ├─ export/              # Packaging ZIP
│  ├─ studio-ui/           # Interface de l'éditeur
│  ├─ templates/           # Templates JSON + anciens templates Handlebars (migration)
│  └─ generator/           # Générateur CLI existant (conservé, migré plus tard)
├─ examples/
└─ docs racine : PLAN.md, TEMPLATE-SPEC.md, STUDIO-ARCHITECTURE.md
```

---

## 4. État de l'éditeur et historique

```ts
type EditorState = {
  project: Project;
  activePageId: string;
  selectedId: string | null;
  hoveredId: string | null;
  breakpoint: Breakpoint;
  mode: "edit" | "preview";
  zoom: number;
  panels: { left: boolean; right: boolean };
  history: { past: Project[]; future: Project[] };
  dirty: boolean;
};
```

Toutes les mutations passent par des **commandes** (pattern command) :

```ts
type Command =
  | { type: "add"; parentId: string; index: number; element: Element }
  | { type: "updateProps"; id: string; patch: Record<string, unknown> }
  | { type: "updateStyle"; id: string; breakpoint: Breakpoint; patch: Partial<StyleProps> }
  | { type: "move"; id: string; parentId: string; index: number }
  | { type: "duplicate"; id: string }
  | { type: "delete"; id: string }
  | { type: "reorder"; id: string; direction: "up" | "down" };
```

Chaque commande produit un nouveau document (immutabilité via Immer) et alimente
l'historique → undo/redo fiables, et collaboration possible plus tard.

---

## 5. Interface de l'éditeur

```
┌──────────────────────────────────────────────────────────────┐
│ Topbar : logo · nom du projet · undo/redo · devices · Aperçu · Publish │
├──────────────┬───────────────────────────────┬───────────────┤
│ Panneau      │ Canvas                        │ Panneau       │
│ gauche       │  - page rendue                │ droit         │
│              │  - sélection / hover          │               │
│ [Sections]   │  - drag & drop                │ - Contenu     │
│ [Textes]     │  - redimensionnement          │ - Style       │
│ [Médias]     │  - guides d'alignement        │ - Animations  │
│ [Composants] │  - zoom                       │ - Responsive  │
│ [Formes]     │                               │               │
│ [Code]       │                               │               │
├──────────────┴───────────────────────────────┴───────────────┤
│ Calques : arbre des éléments · visibilité · verrou            │
└──────────────────────────────────────────────────────────────┘
```

Règles d'UX :
- Le panneau droit dépend **toujours** de l'élément sélectionné (un bouton → réglages
  de bouton, pas du header).
- Trois modes d'affichage : desktop / tablette / mobile (les styles saisis se
  stockent dans le breakpoint actif).
- Glisser-déposer depuis le panneau gauche vers le canvas (lib : `dnd-kit`).
- Raccourcis : `Ctrl+Z/Y`, `Ctrl+D` (dupliquer), `Suppr`, `Échap` (désélectionner).
- Autosave (debounce 1–2 s) + indicateur d'état.

---

## 6. Rendu : un renderer, deux cibles

```ts
// Canvas (React)
renderToReact(element: Element, ctx: RenderContext): ReactNode;

// Export (HTML string)
renderToHtml(element: Element, ctx: ExportContext): string;
```

Le rendu canvas ajoute une surcouche interactive (contour de sélection, poignées,
labels) **hors** du HTML rendu, pour ne jamais polluer le document.

### Export statique

Chaque page produit :

```
mon-site/
├─ index.html
├─ about.html
├─ assets/
│  ├─ css/styles.css     # styles utilisés, dédupliqués + media queries
│  ├─ js/main.js         # animations scroll/click
│  └─ images/
├─ README.md
└─ LICENSE.txt
```

Le CSS généré : classes par élément (`#el_abc` → `.el-abc`) ou styles inline ?
→ Classes avec `data-el` pour garder un CSS propre et lisible.

---

## 7. Persistance

| Étape | Stockage |
|---|---|
| v0 (dev) | `localStorage` + import/export `.spacecraft.json` |
| v1 | PostgreSQL : `projects (id, user_id, name, document jsonb, updated_at)` |
| v2 | Versionning : `project_versions` (snapshots), partage, duplication |
| Assets | Cloudflare R2 / S3 |

Le document étant du JSON pur, la sauvegarde en `jsonb` est naturelle et le projet
peut être exporté/importé comme fichier.

---

## 8. Publication (plus tard)

- Export ZIP gratuit (l'utilisateur héberge où il veut).
- Publication managée : stockage statique (R2 + Cloudflare), sous-domaine
  `mon-site.spacecraft.site`, domaine personnalisé via API DNS.
- Abonnement mensuel pour l'hébergement.

---

## 9. E-commerce : honnêteté sur le périmètre

Un vrai e-commerce (panier, commandes, stock, paiements) exige un **back-end à l'exécution** :
ce n'est plus un site statique. Deux approches :
1. **Rapide** : produits générés + paiement via liens externes (Stripe Payment Links,
   Snipcart, Shopify Buy Button) → reste statique.
2. **Complète** (v3+) : vrai module boutique avec base de données et paiements dans
   Space Craft → c'est un second produit.

Recommandation : commencer par l'approche 1, et n'attaquer la 2 qu'une fois le studio mature.

---

## 10. Phasage réaliste (développeur solo)

| Phase | Contenu | Sortie attendue | Durée |
|---|---|---|---|
| **A. Editor core** | Document model, commandes, historique, canvas React, 8 composants de base (section, container, heading, text, button, image, divider, spacer), panneau style (couleurs, typo, espacement, bordure), 3 breakpoints, save localStorage, export HTML/CSS | Un site simple éditable et exportable | 3–4 sem. |
| **B. Bibliothèque & templates** | Drag & drop, composants avancés (nav, footer, form, card, gallery), 3 templates JSON (vitrine, restaurant, portfolio), upload d'images, pages multiples | Un vrai catalogue de départ | 3–4 sem. |
| **C. Animations & SEO** | Animation engine (load/scroll/hover), réglages SEO par page, gestion des pages, responsive avancé | Sites animés et référencés | 2–3 sem. |
| **D. Persistance & publication** | Comptes → projets en Postgres, sauvegarde cloud, export ZIP, publication managée | Produit utilisable en ligne | 3–4 sem. |
| **E. Monétisation** | Stripe checkout, licences, abonnements, templates payants | Revenus | 2 sem. |
| **F. E-commerce complet** | Produits, panier, commandes, paiements intégrés | v3 | À planifier |

**Premier livrable recommandé : la Phase A.** Tout dépend du document model et du renderer :
si cette base est propre, le reste s'ajoute sans tout casser. Si elle est bancale,
chaque nouveau composant coûtera de plus en plus cher.

---

## 11. Décisions techniques à trancher

| Sujet | Options | Recommandation |
|---|---|---|
| État de l'éditeur | Zustand / Redux / useReducer | **Zustand + Immer** (simple, performant) |
| Drag & drop | dnd-kit / react-dnd / custom | **dnd-kit** |
| Validation | Zod | Zod (déjà utilisé) |
| IDs | nanoid / uuid | **nanoid** |
| Rendu canvas | React direct / iframe | **React direct** (iframe réservé au code personnalisé) |
| Stockage des styles | objet typé / CSS strings | **Objet typé** (validation + responsive) |
| Export | classes CSS / inline | **Classes CSS** avec `data-el` |
| Éditeur dans | `apps/studio` / route `/studio` de web | **Route `/studio`** au début, app séparée plus tard |

---

## 12. Risques principaux

| Risque | Parade |
|---|---|
| Périmètre infini (« tous les sites possibles ») | Phasage strict : A → B → C → D, chaque phase livrée et utilisable |
| Canvas difficile (drag, resize, responsive) | Commencer simple : sélection + édition + réordonnancement, drag & drop en B |
| Styles responsive complexes | Modèle base/tablet/mobile dès le départ, media queries générées par le renderer |
| Code personnalisé dangereux | Sandbox iframe pour l'aperçu, échappement à l'export, avertissement utilisateur |
| E-commerce qui explose le périmètre | Liens de paiement externes d'abord, module complet en v3 |
| Performance de l'éditeur sur gros documents | Structure normalisée (flat map + refs) si nécessaire, memoïzation du rendu |
