import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import {
  creatorDisplayName,
  creatorHandle,
  getTemplate,
  hasPurchased,
  listTemplates,
} from "@/lib/marketplace";
import type { Element, Project } from "@spacecraft/studio-core";
import "../marketplace-browser.css";
import "./product.css";
import PurchaseActions from "./purchase-actions";
import TemplatePreview from "./template-preview";

export default async function TemplateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const template = await getTemplate(id);
  if (!template || template.status !== "approved") notFound();

  const session = await auth();
  const owner = session?.user?.email ?? null;
  const purchased = owner ? await hasPurchased(owner, id) : false;
  const project = template.document as Project;

  // Specs réelles calculées depuis le document (pas de chiffres inventés).
  let elements = 0;
  let breakpointOverrides = 0;
  let fluidLayout = false;
  const flags = { form: false, gallery: false, animations: false, nav: false, footer: false };
  const hasProps = (style?: Record<string, unknown>) =>
    Boolean(style && Object.keys(style).length > 0);
  const walk = (element: Element) => {
    elements++;
    if (element.type === "form") flags.form = true;
    if (element.type === "gallery") flags.gallery = true;
    if (element.type === "nav") flags.nav = true;
    if (element.type === "footer") flags.footer = true;
    if ((element.animations ?? []).length) flags.animations = true;
    // Responsive réel : seules les propriétés effectivement définies comptent.
    if (hasProps(element.styles.tablet) || hasProps(element.styles.mobile)) {
      breakpointOverrides++;
    }
    const display = element.styles.base.display;
    if (display === "flex" || display === "grid") fluidLayout = true;
    const fontSize = String(element.styles.base.fontSize ?? "");
    if (/(clamp|vw|%|rem)/.test(fontSize)) fluidLayout = true;
    for (const child of element.children ?? []) walk(child);
  };
  for (const page of project.pages) walk(page.root);

  const responsiveLabel =
    breakpointOverrides > 0
      ? `Custom breakpoints (${breakpointOverrides} elements)`
      : fluidLayout
        ? "Fluid layout (flex/grid, relative units)"
        : "Not verified";

  const related = (await listTemplates({ category: template.category }))
    .filter((candidate) => candidate.id !== template.id)
    .slice(0, 3);
  const creatorPublicHandle = await creatorHandle(template.creator);

  return (
    <main className="mkt-page">
      <header className="mkt-header">
        <Link className="mkt-header-logo" href="/">
          <img src="/logo-spacecraft.webp" alt="" width={28} height={28} />
          Space<span>Craft</span>
        </Link>
        <nav className="mkt-header-nav">
          <Link className="mkt-header-link" href="/marketplace">
            ← Marketplace
          </Link>
          <Link className="mkt-header-link" href="/studio">
            Studio
          </Link>
        </nav>
      </header>

      <div className="prod-wrap">
        <p className="prod-breadcrumb">
          <Link href="/marketplace">Marketplace</Link> / {template.name}
        </p>

        <div className="prod-layout">
          <div className="prod-main">
            <div className="prod-badges">
              <span className="prod-badge">Clean HTML/CSS</span>
              <span className="prod-badge">
                Last updated {new Date(template.updatedAt).toLocaleDateString()}
              </span>
              <span className="prod-badge">
                {breakpointOverrides > 0
                  ? "Custom breakpoints"
                  : "Fluid responsive layout"}
              </span>
            </div>

            <TemplatePreview project={project} />

            <section className="prod-section">
              <h2>About this template</h2>
              <p>{template.description}</p>
              <p className="prod-muted">
                A complete {project.pages.length}-page website. Customize every
                element in the studio, then export clean HTML, CSS and JS - or
                publish it directly.
              </p>
            </section>

            <section className="prod-section">
              <h2>Pages included</h2>
              <ul className="prod-pages">
                {project.pages.map((page) => (
                  <li key={page.id}>
                    <span>{page.name}</span>
                    <code>{page.path}</code>
                  </li>
                ))}
              </ul>
            </section>

            <section className="prod-section">
              <h2>What you get</h2>
              <p className="prod-muted">
                The exported ZIP - real files, no lock-in:
              </p>
              <pre className="code-tree">
{`chez-marie.zip
├─ ${project.pages.map((page) => (page.path === "/" ? "index.html" : `${page.path.replace(/^\//, "").replace(/\//g, "-")}.html`)).join("\n├─ ")}
├─ assets/
│  ├─ css/style.css
│  └─ js/main.js
├─ README.md
└─ LICENSE.txt`}
              </pre>
            </section>

            <section className="prod-section">
              <h2>Specs</h2>
              <dl className="prod-specs">
                <div>
                  <dt>Category</dt>
                  <dd>{template.category}</dd>
                </div>
                <div>
                  <dt>Pages</dt>
                  <dd>{project.pages.length}</dd>
                </div>
                <div>
                  <dt>Elements</dt>
                  <dd>{elements}</dd>
                </div>
                <div>
                  <dt>Responsive</dt>
                  <dd>{responsiveLabel}</dd>
                </div>
                <div>
                  <dt>Navigation</dt>
                  <dd>{flags.nav ? "Included" : "—"}</dd>
                </div>
                <div>
                  <dt>Footer</dt>
                  <dd>{flags.footer ? "Included" : "—"}</dd>
                </div>
                <div>
                  <dt>Form block</dt>
                  <dd>{flags.form ? "Included" : "—"}</dd>
                </div>
                <div>
                  <dt>Gallery</dt>
                  <dd>{flags.gallery ? "Included" : "—"}</dd>
                </div>
                <div>
                  <dt>Animations</dt>
                  <dd>{flags.animations ? "Included" : "—"}</dd>
                </div>
                <div>
                  <dt>Output</dt>
                  <dd>HTML · CSS · JS</dd>
                </div>
              </dl>
            </section>

            {related.length > 0 && (
              <section className="prod-section">
                <h2>More in {template.category}</h2>
                <ul className="prod-related">
                  {related.map((candidate) => (
                    <li key={candidate.id}>
                      <Link href={`/marketplace/${candidate.id}`}>
                        <span>{candidate.name}</span>
                        <em>
                          {candidate.price === 0 ? "Free" : `$${candidate.price}`}
                        </em>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="prod-side">
            <div className="prod-buy">
              <p className="prod-price">
                {template.price === 0 ? "Free" : `$${template.price}`}
              </p>
              <p className="prod-license">
                License: {template.license} · full terms shown at purchase
              </p>
              <PurchaseActions
                templateId={template.id}
                price={template.price}
                initialPurchased={purchased}
                signedIn={Boolean(owner)}
              />
              <ul className="prod-facts">
                <li>Full HTML, CSS and JS source code</li>
                <li>Open in the studio and edit everything</li>
                <li>Host anywhere: Netlify, Cloudflare, GitHub Pages</li>
                <li>README with hosting guides</li>
              </ul>
            </div>

            <Link
              className="prod-creator"
              href={`/marketplace/creator/${creatorPublicHandle}`}
            >
              <span className="prod-creator-avatar">
                {(creatorDisplayName(template.creator)[0] ?? "S").toUpperCase()}
              </span>
              <div>
                <p className="prod-creator-name">
                  {creatorDisplayName(template.creator)}
                </p>
                <p className="prod-creator-role">
                  Template creator · view profile →
                </p>
              </div>
            </Link>
          </aside>
        </div>
      </div>
    </main>
  );
}
