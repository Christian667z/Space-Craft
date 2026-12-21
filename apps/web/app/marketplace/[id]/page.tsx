import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { getTemplate, hasPurchased } from "@/lib/marketplace";
import { exportPageToHtml } from "@spacecraft/components";
import type { Project } from "@spacecraft/studio-core";
import "../../dashboard/dashboard.css";
import "../marketplace.css";
import PurchaseActions from "./purchase-actions";
import TemplatePreview from "./template-preview";

export default async function TemplateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const template = getTemplate(id);
  if (!template || template.status !== "approved") notFound();

  const session = await auth();
  const owner = session?.user?.email ?? null;
  const purchased = owner ? hasPurchased(owner, id) : false;

  // Aperçu : rendu du site uniquement, jamais le document éditable brut.
  const project = template.document as Project;
  const previewHtml = exportPageToHtml(project, project.pages[0].id);

  return (
    <main className="dash">
      <header className="dash-header">
        <div className="dash-header-inner">
          <Link className="dash-logo" href="/">
            Space<span>Craft</span>
          </Link>
          <nav className="dash-nav">
            <Link className="btn btn-ghost btn-sm" href="/marketplace">
              ← Marketplace
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <nav className="tpl-breadcrumb" aria-label="Breadcrumb">
          <Link href="/marketplace">Marketplace</Link>
          <span aria-hidden="true">/</span>
          <span>{template.name}</span>
        </nav>

        <div className="tpl-layout">
          <div className="tpl-main">
            <div className="tpl-head">
              <span className="mkt-category-badge tpl-category-badge">
                {template.category}
              </span>
              <h1>{template.name}</h1>
              <p className="tpl-meta">
                {template.category} · by {template.creator}
              </p>
            </div>
            <TemplatePreview html={previewHtml} />
          </div>

          <aside className="tpl-side">
            <p className="tpl-price">
              {template.price === 0 ? "Free" : `$${template.price}`}
            </p>
            <p className="tpl-desc">{template.description}</p>
            <PurchaseActions
              templateId={template.id}
              price={template.price}
              initialPurchased={purchased}
              signedIn={Boolean(owner)}
            />
            <ul className="tpl-facts">
              <li>Full HTML, CSS and JS</li>
              <li>Responsive (desktop / tablet / mobile)</li>
              <li>Commercial license</li>
              <li>README with hosting guides</li>
            </ul>
          </aside>
        </div>
      </div>
    </main>
  );
}
